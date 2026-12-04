import { useEffect, useRef, useState } from 'react';
import { MoneyInput } from './MoneyInput.js';
import { type UseTipPickerOptions, useTipPicker } from './useTipPicker.js';

export interface TipPickerProps extends UseTipPickerOptions {
  /** Accessible name of the radio group. Default "Tip". */
  label?: string;
  /** Accessible name of the custom amount input. Default "Custom tip amount". */
  customInputLabel?: string;
  /** Upper bound for the custom amount, in minor units. */
  customMax?: number;
  className?: string;
}

/**
 * Unstyled tip picker. Renders a `role="radiogroup"` of buttons, one per
 * option, each with a `data-label` and `data-amount` span, and a
 * {@link MoneyInput} when "Custom" is selected. Style it with the
 * `data-tip-picker`, `data-checked` and `data-key` attributes.
 */
export function TipPicker({
  label = 'Tip',
  customInputLabel = 'Custom tip amount',
  customMax,
  className,
  ...options
}: TipPickerProps) {
  const tip = useTipPicker(options);
  const customRef = useRef<HTMLInputElement>(null);
  const [focusCustom, setFocusCustom] = useState(false);

  useEffect(() => {
    if (focusCustom && tip.selection === 'custom') {
      customRef.current?.focus();
      setFocusCustom(false);
    }
  }, [focusCustom, tip.selection]);

  return (
    <div data-tip-picker="" className={className}>
      <div {...tip.getGroupProps({ 'aria-label': label })} data-options="">
        {tip.options.map((option, index) => {
          const props = tip.getOptionProps(index);
          return (
            <button
              key={option.key}
              {...props}
              data-key={option.key}
              onClick={(event) => {
                props.onClick(event);
                // A click on "Custom" means the user wants to type an amount.
                if (option.selection === 'custom') setFocusCustom(true);
              }}
            >
              <span data-label="">{option.label}</span>
              {option.amountLabel !== null && option.selection !== 'none' ? (
                <span data-amount="">{option.amountLabel}</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {tip.selection === 'custom' ? (
        <MoneyInput
          ref={customRef}
          aria-label={customInputLabel}
          value={tip.customMinor}
          onChange={tip.setCustomMinor}
          currency={options.currency}
          locale={options.locale}
          min={0}
          max={customMax}
        />
      ) : null}
    </div>
  );
}
