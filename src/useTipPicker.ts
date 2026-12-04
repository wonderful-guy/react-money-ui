import {
  type KeyboardEvent,
  type MouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { formatMinor } from './format.js';
import { percentOfMinor } from './percent.js';

/** A preset percentage (15 means 15%), a custom amount, or no tip. */
export type TipSelection = number | 'custom' | 'none';

export interface TipResult {
  /** Tip in minor units. 0 when nothing is selected, "none", or an empty custom amount. */
  tipMinor: number;
  /** Subtotal plus tip, in minor units. */
  totalMinor: number;
  /** Current selection, or null if the user has not picked anything. */
  selection: TipSelection | null;
}

export interface TipOption {
  selection: TipSelection;
  /** Stable key for React lists. */
  key: string;
  /** "18%", "No tip", "Custom". Percent labels are localized ("18 %" in fr-FR). */
  label: string;
  /** Tip this option gives, in minor units. Null for "custom". */
  amountMinor: number | null;
  /** The amount formatted for display, or null for "custom". */
  amountLabel: string | null;
}

export interface UseTipPickerOptions {
  /** Bill amount the percentages apply to, in minor units. */
  subtotalMinor: number;
  currency: string;
  locale?: string;
  /** Percentages to offer. Default [15, 18, 20, 25]. */
  presets?: readonly number[];
  /** Offer a "No tip" option. Default true. */
  includeNone?: boolean;
  /** Offer a custom amount option. Default true. */
  includeCustom?: boolean;
  /** Controlled selection. */
  selection?: TipSelection | null;
  /** Initial selection when uncontrolled. Default null (nothing picked). */
  defaultSelection?: TipSelection | null;
  onSelectionChange?: (selection: TipSelection) => void;
  /** Controlled custom amount in minor units. */
  customMinor?: number | null;
  defaultCustomMinor?: number | null;
  onCustomMinorChange?: (minor: number | null) => void;
  /** Called when the tip, total or selection changes (not on mount). */
  onChange?: (result: TipResult) => void;
  labels?: { none?: string; custom?: string };
}

export interface TipOptionProps {
  ref: (node: HTMLButtonElement | null) => void;
  type: 'button';
  role: 'radio';
  'aria-checked': boolean;
  tabIndex: 0 | -1;
  'data-checked': '' | undefined;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
}

export interface UseTipPickerResult extends TipResult {
  options: TipOption[];
  customMinor: number | null;
  select: (selection: TipSelection) => void;
  setCustomMinor: (minor: number | null) => void;
  /** Props for the element that wraps the options. */
  getGroupProps: (props?: { 'aria-label'?: string }) => { role: 'radiogroup'; 'aria-label'?: string };
  /** Props for the button of `options[index]`. Implements a roving tabindex. */
  getOptionProps: (index: number) => TipOptionProps;
}

function useControllable<T>(
  controlled: T | undefined,
  initial: T,
  onChange: ((value: T) => void) | undefined,
): [T, (value: T) => void] {
  const [inner, setInner] = useState(initial);
  const isControlled = controlled !== undefined;
  const value = isControlled ? controlled : inner;
  const set = useCallback(
    (next: T) => {
      if (!isControlled) setInner(next);
      onChange?.(next);
    },
    [isControlled, onChange],
  );
  return [value, set];
}

/**
 * Headless tip picker: preset percentages, a custom amount and "no tip", with
 * WAI-ARIA radio group keyboard behavior. Percentages are rounded half up to
 * the minor unit (see {@link percentOfMinor}).
 */
export function useTipPicker(options: UseTipPickerOptions): UseTipPickerResult {
  const {
    subtotalMinor,
    currency,
    locale,
    presets = [15, 18, 20, 25],
    includeNone = true,
    includeCustom = true,
    labels,
    onChange,
  } = options;

  const { onSelectionChange } = options;
  const [selection, setSelection] = useControllable<TipSelection | null>(
    options.selection,
    options.defaultSelection ?? null,
    useCallback(
      (next: TipSelection | null) => {
        if (next !== null) onSelectionChange?.(next);
      },
      [onSelectionChange],
    ),
  );
  const [customMinor, setCustomMinor] = useControllable<number | null>(
    options.customMinor,
    options.defaultCustomMinor ?? null,
    options.onCustomMinorChange,
  );

  const noneLabel = labels?.none ?? 'No tip';
  const customLabel = labels?.custom ?? 'Custom';
  const presetKey = presets.join(',');

  const tipOptions = useMemo<TipOption[]>(() => {
    const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 });
    const list: TipOption[] = presets.map((p) => {
      const amount = percentOfMinor(subtotalMinor, p);
      return {
        selection: p,
        key: `percent-${p}`,
        label: percent.format(p / 100),
        amountMinor: amount,
        amountLabel: formatMinor(amount, currency, locale),
      };
    });
    if (includeNone) {
      list.push({
        selection: 'none',
        key: 'none',
        label: noneLabel,
        amountMinor: 0,
        amountLabel: formatMinor(0, currency, locale),
      });
    }
    if (includeCustom) {
      list.push({ selection: 'custom', key: 'custom', label: customLabel, amountMinor: null, amountLabel: null });
    }
    return list;
    // presetKey stands in for presets so an inline array literal does not recompute every render.
  }, [presetKey, subtotalMinor, currency, locale, includeNone, includeCustom, noneLabel, customLabel]);

  let tipMinor = 0;
  if (typeof selection === 'number') tipMinor = percentOfMinor(subtotalMinor, selection);
  else if (selection === 'custom') tipMinor = customMinor ?? 0;
  const totalMinor = subtotalMinor + tipMinor;

  const prev = useRef<TipResult>({ tipMinor, totalMinor, selection });
  useEffect(() => {
    const p = prev.current;
    if (p.tipMinor !== tipMinor || p.totalMinor !== totalMinor || p.selection !== selection) {
      prev.current = { tipMinor, totalMinor, selection };
      onChange?.({ tipMinor, totalMinor, selection });
    }
  }, [tipMinor, totalMinor, selection, onChange]);

  const nodes = useRef<(HTMLButtonElement | null)[]>([]);
  const selectedIndex = tipOptions.findIndex((o) => o.selection === selection);
  const focusIndex = selectedIndex >= 0 ? selectedIndex : 0;

  const select = useCallback((next: TipSelection) => setSelection(next), [setSelection]);

  const getOptionProps = (index: number): TipOptionProps => {
    const option = tipOptions[index];
    const checked = option !== undefined && option.selection === selection;
    return {
      ref: (node) => {
        nodes.current[index] = node;
      },
      type: 'button',
      role: 'radio',
      'aria-checked': checked,
      tabIndex: index === focusIndex ? 0 : -1,
      'data-checked': checked ? '' : undefined,
      onClick: () => {
        if (option) select(option.selection);
      },
      onKeyDown: (event) => {
        const last = tipOptions.length - 1;
        let target: number;
        switch (event.key) {
          case 'ArrowRight':
          case 'ArrowDown':
            target = index === last ? 0 : index + 1;
            break;
          case 'ArrowLeft':
          case 'ArrowUp':
            target = index === 0 ? last : index - 1;
            break;
          case 'Home':
            target = 0;
            break;
          case 'End':
            target = last;
            break;
          default:
            return;
        }
        event.preventDefault();
        const next = tipOptions[target];
        if (next) select(next.selection);
        nodes.current[target]?.focus();
      },
    };
  };

  return {
    tipMinor,
    totalMinor,
    selection,
    options: tipOptions,
    customMinor,
    select,
    setCustomMinor,
    getGroupProps: (props) => ({ role: 'radiogroup', ...props }),
    getOptionProps,
  };
}
