import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { MoneyInput, type MoneyInputProps } from '../src/index.js';

afterEach(cleanup);

type HarnessProps = Partial<MoneyInputProps> & {
  initial?: number | null;
  onValue?: (minor: number | null) => void;
};

function Harness({ initial = null, onValue, ...props }: HarnessProps) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <>
      <MoneyInput
        aria-label="Amount"
        currency="USD"
        locale="en-US"
        {...props}
        value={value}
        onChange={(minor) => {
          setValue(minor);
          onValue?.(minor);
        }}
      />
      <output data-testid="value">{value === null ? 'null' : String(value)}</output>
      <button type="button" onClick={() => setValue(null)}>
        reset
      </button>
    </>
  );
}

function setup(props: HarnessProps = {}) {
  const user = userEvent.setup();
  const onValue = vi.fn<(minor: number | null) => void>();
  render(<Harness onValue={onValue} {...props} />);
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Amount' });
  const value = () => screen.getByTestId('value').textContent;
  return { user, input, onValue, value };
}

describe('MoneyInput typing', () => {
  test('inserts group separators as you type and reports minor units', async () => {
    const { user, input, value } = setup();
    await user.type(input, '1234567.8');
    expect(input.value).toBe('1,234,567.8');
    expect(value()).toBe('123456780');
    expect(input.getAttribute('inputmode')).toBe('decimal');
  });

  test('keeps the caret next to the typed digit when a separator is inserted to its left', async () => {
    const { user, input } = setup();
    await user.type(input, '123456');
    expect(input.value).toBe('123,456');
    input.setSelectionRange(3, 3); // 123|,456
    await user.keyboard('7');
    expect(input.value).toBe('1,237,456');
    expect(input.selectionStart).toBe(5); // 1,237|,456
  });

  test('keeps the caret in place when a separator disappears', async () => {
    const { user, input } = setup();
    await user.type(input, '1234');
    input.setSelectionRange(1, 1); // 1|,234
    await user.keyboard('{Backspace}');
    expect(input.value).toBe('234');
    expect(input.selectionStart).toBe(0);
  });

  test('backspace right after a group separator deletes the digit before it', async () => {
    const { user, input, value } = setup();
    await user.type(input, '12345');
    input.setSelectionRange(3, 3); // 12,|345
    await user.keyboard('{Backspace}');
    expect(input.value).toBe('1,345');
    expect(input.selectionStart).toBe(1); // 1|,345
    expect(value()).toBe('134500');
  });

  test('delete right before a group separator deletes the digit after it', async () => {
    const { user, input } = setup();
    await user.type(input, '1234');
    input.setSelectionRange(1, 1); // 1|,234
    await user.keyboard('{Delete}');
    expect(input.value).toBe('134');
    expect(input.selectionStart).toBe(1);
  });

  test('limits decimals to the currency minor units', async () => {
    const usd = setup();
    await usd.user.type(usd.input, '9.999');
    expect(usd.input.value).toBe('9.99');
    expect(usd.input.selectionStart).toBe(4);
    cleanup();

    const kwd = setup({ currency: 'KWD' });
    await kwd.user.type(kwd.input, '1.23456');
    expect(kwd.input.value).toBe('1.234');
    expect(kwd.value()).toBe('1234');
    cleanup();

    const jpy = setup({ currency: 'JPY', locale: 'ja-JP' });
    await jpy.user.type(jpy.input, '1500.5');
    expect(jpy.input.value).toBe('15,005');
    expect(jpy.value()).toBe('15005');
  });

  test('uses the locale decimal separator (de-DE)', async () => {
    const { user, input, value } = setup({ currency: 'EUR', locale: 'de-DE' });
    await user.type(input, '1234,5');
    expect(input.value).toBe('1.234,5');
    expect(value()).toBe('123450');
  });

  test('a bare decimal point becomes "0." and leading zeros go away', async () => {
    const { user, input } = setup();
    await user.type(input, '.5');
    expect(input.value).toBe('0.5');
    await user.clear(input);
    await user.type(input, '007');
    expect(input.value).toBe('7');
  });

  test('negative values only with allowNegative', async () => {
    const plain = setup();
    await plain.user.type(plain.input, '-12');
    expect(plain.input.value).toBe('12');
    cleanup();

    const signed = setup({ allowNegative: true });
    await signed.user.type(signed.input, '-12');
    expect(signed.input.value).toBe('-12');
    expect(signed.value()).toBe('-1200');
  });

  test('waits for an IME composition to end, then reads fullwidth digits (ja-JP)', () => {
    const { input, value } = setup({ currency: 'JPY', locale: 'ja-JP' });
    act(() => input.focus());
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: '１２３４' } });
    expect(input.value).toBe('１２３４');
    expect(value()).toBe('null');
    fireEvent.compositionEnd(input);
    expect(input.value).toBe('1,234');
    expect(value()).toBe('1234');
  });

  test('clearing the input reports null', async () => {
    const { user, input, value } = setup({ initial: 500 });
    await user.clear(input);
    expect(value()).toBe('null');
  });
});

describe('MoneyInput paste', () => {
  test('pasting "$1,234.56" over the whole value', async () => {
    const { user, input, value } = setup({ initial: 100 });
    await user.click(input);
    input.select();
    await user.paste('$1,234.56');
    expect(input.value).toBe('1,234.56');
    expect(value()).toBe('123456');
  });

  test('pasting "1.234,56" in de-DE', async () => {
    const { user, input, value } = setup({ currency: 'EUR', locale: 'de-DE' });
    await user.click(input);
    await user.paste('1.234,56 €');
    expect(input.value).toBe('1.234,56');
    expect(value()).toBe('123456');
  });

  test('pasting digits into the middle of an amount', async () => {
    const { user, input, value } = setup();
    await user.type(input, '15');
    input.setSelectionRange(1, 1);
    await user.paste('00');
    expect(input.value).toBe('1,005');
    expect(value()).toBe('100500');
  });

  test('garbage paste is refused and reported as invalid', async () => {
    const { user, input, value } = setup({ initial: 1000 });
    await user.click(input);
    input.select();
    await user.paste('twelve dollars');
    expect(input.value).toBe('10.00');
    expect(value()).toBe('1000');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(input.closest('[data-money-input]')?.getAttribute('data-error')).toBe('invalid');
    await user.type(input, '{Backspace}');
    expect(input?.hasAttribute('aria-invalid')).toBe(false);
  });
});

describe('MoneyInput focus and blur', () => {
  test('blur formats fully, focus keeps the edit text', async () => {
    const { user, input } = setup();
    await user.type(input, '1234.5');
    await user.tab();
    expect(input.value).toBe('1,234.50');
    await user.click(input);
    expect(input.value).toBe('1,234.50');
    await user.type(input, '{Backspace}{Backspace}{Backspace}');
    expect(input.value).toBe('1,234');
  });

  test('shows the initial value fully formatted', () => {
    const { input } = setup({ initial: 4850 });
    expect(input.value).toBe('48.50');
  });

  test('blur with only a minus sign clears the input', async () => {
    const { user, input, value } = setup({ allowNegative: true });
    await user.type(input, '-');
    expect(input.value).toBe('-');
    await user.tab();
    expect(input.value).toBe('');
    expect(value()).toBe('null');
  });

  test('external value changes replace the text', async () => {
    const { user, input } = setup({ initial: 2500 });
    expect(input.value).toBe('25.00');
    await user.click(screen.getByRole('button', { name: 'reset' }));
    expect(input.value).toBe('');
  });
});

describe('MoneyInput validation', () => {
  test('reports min and max without changing the value', async () => {
    const onErrorChange = vi.fn();
    const { user, input, value } = setup({ min: 100, max: 10000, onErrorChange });
    await user.type(input, '0.5');
    expect(input.closest('[data-money-input]')?.getAttribute('data-error')).toBe('min');
    await user.clear(input);
    await user.type(input, '250');
    expect(value()).toBe('25000');
    expect(input?.getAttribute('aria-invalid')).toBe('true');
    expect(onErrorChange).toHaveBeenLastCalledWith('max');
    await user.type(input, '{Backspace}');
    expect(onErrorChange).toHaveBeenLastCalledWith(null);
  });

  test('clampOnBlur moves the value into range', async () => {
    const { user, input, value } = setup({ max: 10000, clampOnBlur: true });
    await user.type(input, '250');
    await user.tab();
    expect(value()).toBe('10000');
    expect(input.value).toBe('100.00');
  });
});

describe('MoneyInput rendering', () => {
  test('symbol goes before or after the input as the locale does', () => {
    const { container, rerender } = render(
      <MoneyInput aria-label="a" value={100} onChange={() => {}} currency="USD" locale="en-US" />,
    );
    let wrapper = container.querySelector('[data-money-input]');
    expect(wrapper?.firstElementChild?.textContent).toBe('$');
    expect(wrapper?.firstElementChild?.getAttribute('data-symbol')).toBe('prefix');

    rerender(<MoneyInput aria-label="a" value={100} onChange={() => {}} currency="EUR" locale="de-DE" />);
    wrapper = container.querySelector('[data-money-input]');
    expect(wrapper?.lastElementChild?.textContent).toBe('€');
    expect(wrapper?.lastElementChild?.getAttribute('data-symbol')).toBe('suffix');
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('1,00');
  });

  test('forwards the ref and passes input props through', async () => {
    const ref = createRef<HTMLInputElement>();
    const onFocus = vi.fn();
    render(
      <MoneyInput
        ref={ref}
        id="tip"
        name="tip"
        placeholder="0.00"
        className="field"
        aria-label="Tip"
        onFocus={onFocus}
        value={null}
        onChange={() => {}}
        currency="USD"
        locale="en-US"
      />,
    );
    expect(ref.current).toBeInstanceOf(HTMLInputElement);
    expect(ref.current?.getAttribute('name')).toBe('tip');
    expect(ref.current?.getAttribute('placeholder')).toBe('0.00');
    expect(ref.current?.className).toBe('field');
    act(() => ref.current?.focus());
    expect(onFocus).toHaveBeenCalled();
  });
});
