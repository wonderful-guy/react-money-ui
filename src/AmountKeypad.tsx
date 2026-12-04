import { formatMinor } from './format.js';
import { type KeypadKey, type UseAmountKeypadOptions, useAmountKeypad } from './useAmountKeypad.js';

const LAYOUT: readonly KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

export interface AmountKeypadProps extends UseAmountKeypadOptions {
  currency: string;
  locale?: string;
  /** Accessible name of the keypad. Default "Amount". */
  label?: string;
  /** Show the formatted amount above the keys. Default true. */
  showDisplay?: boolean;
  labels?: { backspace?: string; clear?: string };
  className?: string;
}

/**
 * Unstyled touch keypad that builds an amount cash-register style. Renders a
 * `role="group"` with an `<output data-display>` and twelve
 * `<button data-key="...">` in a 3x4 order: 1-9, clear, 0, backspace.
 */
export function AmountKeypad({
  currency,
  locale,
  label = 'Amount',
  showDisplay = true,
  labels,
  className,
  ...options
}: AmountKeypadProps) {
  const { press, onKeyDown } = useAmountKeypad(options);
  const formatted = formatMinor(options.value, currency, locale);
  const names: Partial<Record<KeypadKey, string>> = {
    backspace: labels?.backspace ?? 'Delete last digit',
    clear: labels?.clear ?? 'Clear',
  };
  const faces: Partial<Record<KeypadKey, string>> = { backspace: '\u232B', clear: 'C' };

  return (
    <div role="group" aria-label={label} data-money-keypad="" className={className} onKeyDown={onKeyDown}>
      {showDisplay ? (
        <output data-display="" aria-live="polite" aria-atomic="true">
          {formatted}
        </output>
      ) : null}
      <div data-keys="">
        {LAYOUT.map((key) => (
          <button
            key={key}
            type="button"
            data-key={key}
            aria-label={names[key]}
            onClick={() => press(key)}
          >
            {faces[key] ?? key}
          </button>
        ))}
      </div>
    </div>
  );
}
