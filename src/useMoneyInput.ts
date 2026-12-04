import {
  type ChangeEvent,
  type ClipboardEvent,
  type CompositionEvent,
  type FocusEvent,
  type KeyboardEvent,
  type RefCallback,
  useCallback,
  useRef,
  useState,
} from 'react';
import { normChar } from './chars.js';
import { formatDigitParts, splitMinor } from './format.js';
import { type LocaleInternals, getLocaleInternals } from './locale.js';
import {
  caretFromRight,
  isSignificant,
  normalizeWith,
  significantAfter,
} from './normalize.js';
import { parseDecimalParts } from './parse.js';

export type MoneyInputError = 'min' | 'max' | 'invalid' | null;

export interface UseMoneyInputOptions {
  /** Value in integer minor units (cents for USD), or null for empty. */
  value: number | null;
  /** Called with the new value in minor units, or null when the input is cleared. */
  onChange: (minor: number | null) => void;
  /** ISO 4217 code. Decides how many decimals can be typed. */
  currency: string;
  /** BCP 47 locale for separators and symbol. Defaults to the runtime locale. */
  locale?: string;
  /** Minimum value in minor units. Reported through `error`, see `clampOnBlur`. */
  min?: number;
  /** Maximum value in minor units. Reported through `error`, see `clampOnBlur`. */
  max?: number;
  /** Allow negative amounts (a typed "-" anywhere makes the value negative). Default false. */
  allowNegative?: boolean;
  /** On blur, move an out-of-range value to `min` or `max` and call onChange. Default false. */
  clampOnBlur?: boolean;
}

/** Props to spread on an `<input>`. */
export interface MoneyInputElementProps {
  ref: RefCallback<HTMLInputElement>;
  type: 'text';
  inputMode: 'decimal';
  autoComplete: 'off';
  autoCorrect: 'off';
  spellCheck: false;
  value: string;
  'aria-invalid': true | undefined;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
  onCompositionStart: (event: CompositionEvent<HTMLInputElement>) => void;
  onCompositionEnd: (event: CompositionEvent<HTMLInputElement>) => void;
  onFocus: (event: FocusEvent<HTMLInputElement>) => void;
  onBlur: (event: FocusEvent<HTMLInputElement>) => void;
}

export interface UseMoneyInputResult {
  inputProps: MoneyInputElementProps;
  /**
   * `'min'` / `'max'` when the value is out of range, `'invalid'` when the
   * last paste could not be read as an amount, otherwise null.
   */
  error: MoneyInputError;
  /** True while the input has focus. */
  focused: boolean;
  /** Currency symbol for the locale, e.g. "$" or "€". */
  symbol: string;
  /** Where the locale puts the symbol. */
  symbolPosition: 'prefix' | 'suffix';
  /** Decimals allowed for the currency. */
  minorUnits: number;
}

function fullText(value: number, info: LocaleInternals): string {
  const { negative, int, frac } = splitMinor(value, info.minorUnits);
  return formatDigitParts(negative, int, frac, info, 'none')
    .map((p) => p.value)
    .join('');
}

function clamp(value: number, min?: number, max?: number): number {
  if (min !== undefined && value < min) return min;
  if (max !== undefined && value > max) return max;
  return value;
}

interface SyncState {
  text: string;
  value: number | null;
  info: LocaleInternals;
}

/**
 * Headless money input. Holds the edit text, keeps the caret where the user
 * expects it while group separators come and go, and reports the value in
 * integer minor units.
 */
export function useMoneyInput(options: UseMoneyInputOptions): UseMoneyInputResult {
  const {
    value,
    onChange,
    currency,
    locale,
    min,
    max,
    allowNegative = false,
    clampOnBlur = false,
  } = options;
  const info = getLocaleInternals(currency, locale);

  const [state, setState] = useState<SyncState>(() => ({
    text: value === null ? '' : fullText(value, info),
    value,
    info,
  }));
  const [focused, setFocused] = useState(false);
  const [pasteRejected, setPasteRejected] = useState(false);

  // Keep the text in sync with the value prop. When the parent echoes back
  // what we just reported, the user's text ("12." or "0.5") is kept as is.
  // Anything else (a reset, a different currency) reformats.
  let text = state.text;
  if (state.value !== value || state.info !== info) {
    const current = normalizeWith(state.text, info, allowNegative)?.minor ?? null;
    text = state.info === info && current === value ? state.text : value === null ? '' : fullText(value, info);
    setState({ text, value, info });
  }

  const inputRef = useRef<HTMLInputElement | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  const write = (nextText: string, caret: number) => {
    const el = inputRef.current;
    if (!el) return;
    // Writing the DOM ourselves (before React re-renders with the same text)
    // is what lets the caret survive: React sees no difference to apply.
    if (el.value !== nextText) el.value = nextText;
    if (el.ownerDocument.activeElement === el) el.setSelectionRange(caret, caret);
  };

  const apply = (raw: string, caret: number) => {
    const prev = textRef.current;
    const result = normalizeWith(raw, info, allowNegative);
    if (!result) {
      // Rejected edit (too many decimals, second separator, too large): put
      // back the previous text and the caret where the edit started.
      const pos = Math.min(prev.length, Math.max(0, caret - (raw.length - prev.length)));
      write(prev, pos);
      return;
    }
    const pos = caretFromRight(result.text, significantAfter(raw, caret, info), info);
    write(result.text, pos);
    textRef.current = result.text;
    setState((s) => ({ ...s, text: result.text }));
    setPasteRejected(false);
    if (result.minor !== value) onChange(result.minor);
  };

  const composing = useRef(false);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const el = event.currentTarget;
    if (composing.current) {
      // An IME (Japanese, Chinese) is mid-composition. Reformatting now would
      // break it, so mirror the raw text and normalize on compositionend.
      textRef.current = el.value;
      setState((s) => ({ ...s, text: el.value }));
      return;
    }
    apply(el.value, el.selectionStart ?? el.value.length);
  };

  const handleCompositionStart = () => {
    composing.current = true;
  };

  const handleCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    composing.current = false;
    const el = event.currentTarget;
    apply(el.value, el.selectionStart ?? el.value.length);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Backspace' && event.key !== 'Delete') return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const el = event.currentTarget;
    const start = el.selectionStart;
    if (start === null || start !== el.selectionEnd) return;
    const current = el.value;
    const forward = event.key === 'Delete';
    const neighbour = forward ? current.charAt(start) : current.charAt(start - 1);
    if (neighbour === '' || isSignificant(neighbour, info) || normChar(neighbour) === '-') return;

    // The caret is next to a group separator. Deleting it would be undone by
    // the formatter, so delete the digit on the other side of it instead.
    let i = forward ? start + 1 : start - 2;
    while (i >= 0 && i < current.length && !isSignificant(current.charAt(i), info)) {
      i += forward ? 1 : -1;
    }
    if (i < 0 || i >= current.length) return;
    event.preventDefault();
    apply(current.slice(0, i) + current.slice(i + 1), i);
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData('text');
    const el = event.currentTarget;
    event.preventDefault();
    const parts = parseDecimalParts(pasted, info);
    const tooPrecise =
      parts !== null && parts.frac.length > info.minorUnits && /[^0]/.test(parts.frac.slice(info.minorUnits));
    if (!parts || tooPrecise || (parts.negative && !allowNegative)) {
      setPasteRejected(true);
      return;
    }
    const frac = parts.frac.slice(0, info.minorUnits);
    const canonical =
      (parts.int || '0') + (frac.length > 0 ? info.decimal + frac : '');
    const start = el.selectionStart ?? el.value.length;
    const end = el.selectionEnd ?? start;
    const replacesAll = start === 0 && end === el.value.length;
    if (replacesAll) {
      apply((parts.negative ? '-' : '') + canonical, canonical.length + (parts.negative ? 1 : 0));
    } else {
      // Pasting into the middle of an amount inserts the digits only.
      const insert = canonical.replace(/^0(?=\D)/, '');
      apply(el.value.slice(0, start) + insert + el.value.slice(end), start + insert.length);
    }
  };

  const handleFocus = () => setFocused(true);

  const handleBlur = () => {
    setFocused(false);
    const result = normalizeWith(textRef.current, info, allowNegative);
    if (!result || result.minor === null) {
      setState((s) => ({ ...s, text: '' }));
      if (value !== null) onChange(null);
      return;
    }
    const next = clampOnBlur ? clamp(result.minor, min, max) : result.minor;
    setState((s) => ({ ...s, text: fullText(next, info) }));
    if (next !== value) onChange(next);
  };

  const ref = useCallback<RefCallback<HTMLInputElement>>((node) => {
    inputRef.current = node;
  }, []);

  let error: MoneyInputError = null;
  if (pasteRejected) error = 'invalid';
  else if (value !== null && min !== undefined && value < min) error = 'min';
  else if (value !== null && max !== undefined && value > max) error = 'max';

  return {
    inputProps: {
      ref,
      type: 'text',
      inputMode: 'decimal',
      autoComplete: 'off',
      autoCorrect: 'off',
      spellCheck: false,
      value: text,
      'aria-invalid': error ? true : undefined,
      onChange: handleChange,
      onKeyDown: handleKeyDown,
      onPaste: handlePaste,
      onCompositionStart: handleCompositionStart,
      onCompositionEnd: handleCompositionEnd,
      onFocus: handleFocus,
      onBlur: handleBlur,
    },
    error,
    focused,
    symbol: info.symbol,
    symbolPosition: info.symbolPosition,
    minorUnits: info.minorUnits,
  };
}
