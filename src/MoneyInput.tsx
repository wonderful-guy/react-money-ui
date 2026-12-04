import {
  type ForwardedRef,
  type InputHTMLAttributes,
  type ReactNode,
  forwardRef,
  useCallback,
  useEffect,
  useRef,
} from 'react';
import { type MoneyInputError, useMoneyInput } from './useMoneyInput.js';

type NativeInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'defaultValue' | 'onChange' | 'type' | 'min' | 'max' | 'inputMode'
>;

export interface MoneyInputProps extends NativeInputProps {
  /** Value in integer minor units, or null for empty. */
  value: number | null;
  /** Called with the new value in minor units, or null. */
  onChange: (minor: number | null) => void;
  /** ISO 4217 code. */
  currency: string;
  /** BCP 47 locale. Defaults to the runtime locale. */
  locale?: string;
  min?: number;
  max?: number;
  allowNegative?: boolean;
  clampOnBlur?: boolean;
  /** Called when the validation state changes. */
  onErrorChange?: (error: MoneyInputError) => void;
  /** Render the currency symbol before or after the input, as the locale does. Default true. */
  showSymbol?: boolean;
  /** Class for the wrapping `<span>`. `className` goes on the `<input>`. */
  wrapperClassName?: string;
  /** Class for the symbol `<span>`. */
  symbolClassName?: string;
}

function assignRef<T>(ref: ForwardedRef<T>, node: T | null) {
  if (typeof ref === 'function') ref(node);
  else if (ref) ref.current = node;
}

function chain<E>(ours: (e: E) => void, theirs: ((e: E) => void) | undefined) {
  return (event: E) => {
    theirs?.(event);
    ours(event);
  };
}

/**
 * Unstyled money input built on {@link useMoneyInput}. Renders
 * `<span data-money-input><span data-symbol>$</span><input /></span>` with the
 * symbol on the side the locale uses. All other props go to the `<input>`.
 */
export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  {
    value,
    onChange,
    currency,
    locale,
    min,
    max,
    allowNegative,
    clampOnBlur,
    onErrorChange,
    showSymbol = true,
    wrapperClassName,
    symbolClassName,
    onKeyDown,
    onPaste,
    onFocus,
    onBlur,
    onCompositionStart,
    onCompositionEnd,
    ...rest
  },
  forwardedRef,
) {
  const money = useMoneyInput({
    value,
    onChange,
    currency,
    locale,
    min,
    max,
    allowNegative,
    clampOnBlur,
  });
  const { inputProps, error, symbol, symbolPosition } = money;

  const inputRef = inputProps.ref;
  const ref = useCallback(
    (node: HTMLInputElement | null) => {
      inputRef(node);
      assignRef(forwardedRef, node);
    },
    [inputRef, forwardedRef],
  );

  const lastError = useRef<MoneyInputError>(null);
  useEffect(() => {
    if (lastError.current !== error) {
      lastError.current = error;
      onErrorChange?.(error);
    }
  }, [error, onErrorChange]);

  const adornment: ReactNode = showSymbol ? (
    <span data-symbol={symbolPosition} className={symbolClassName}>
      {symbol}
    </span>
  ) : null;

  return (
    <span data-money-input="" data-error={error ?? undefined} className={wrapperClassName}>
      {symbolPosition === 'prefix' ? adornment : null}
      <input
        {...rest}
        {...inputProps}
        aria-invalid={rest['aria-invalid'] ?? inputProps['aria-invalid']}
        ref={ref}
        onKeyDown={chain(inputProps.onKeyDown, onKeyDown)}
        onPaste={chain(inputProps.onPaste, onPaste)}
        onFocus={chain(inputProps.onFocus, onFocus)}
        onBlur={chain(inputProps.onBlur, onBlur)}
        onCompositionStart={chain(inputProps.onCompositionStart, onCompositionStart)}
        onCompositionEnd={chain(inputProps.onCompositionEnd, onCompositionEnd)}
      />
      {symbolPosition === 'suffix' ? adornment : null}
    </span>
  );
});
