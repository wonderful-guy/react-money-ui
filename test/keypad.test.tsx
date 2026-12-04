import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, describe, expect, test } from 'vitest';
import { AmountKeypad, type AmountKeypadProps, applyKeypadKey, type KeypadKey } from '../src/index.js';

afterEach(cleanup);

describe('applyKeypadKey', () => {
  test('cash register entry: 1, 2, 3, 4 gives 1234 minor units', () => {
    const keys: KeypadKey[] = ['1', '2', '3', '4'];
    expect(keys.reduce((v, k) => applyKeypadKey(v, k), 0)).toBe(1234);
  });

  test('leading zeros do nothing, backspace shifts right, clear resets', () => {
    expect(applyKeypadKey(0, '0')).toBe(0);
    expect(applyKeypadKey(1234, 'backspace')).toBe(123);
    expect(applyKeypadKey(5, 'backspace')).toBe(0);
    expect(applyKeypadKey(1234, 'clear')).toBe(0);
  });

  test('ignores digits past maxDigits, capped at 15 for safe integers', () => {
    expect(applyKeypadKey(9999, '9', 4)).toBe(9999);
    expect(applyKeypadKey(999, '9', 4)).toBe(9999);
    expect(applyKeypadKey(999999999999999, '9', 99)).toBe(999999999999999);
    expect(() => applyKeypadKey(-1, '1')).toThrow(RangeError);
  });
});

function Harness(props: Partial<AmountKeypadProps>) {
  const [value, setValue] = useState(0);
  return (
    <>
      <AmountKeypad currency="USD" locale="en-US" {...props} value={value} onChange={setValue} />
      <input aria-label="note" />
    </>
  );
}

describe('AmountKeypad', () => {
  test('taps build the amount and the display shows it formatted', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    for (const d of ['1', '2', '3', '4']) await user.click(screen.getByRole('button', { name: d }));
    const display = screen.getByRole('status');
    expect(display.textContent).toBe('$12.34');
    await user.click(screen.getByRole('button', { name: 'Delete last digit' }));
    expect(display.textContent).toBe('$1.23');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(display.textContent).toBe('$0.00');
  });

  test('zero-decimal and three-decimal currencies', async () => {
    const user = userEvent.setup();
    render(<Harness currency="JPY" locale="ja-JP" />);
    for (const d of ['1', '2', '3', '4']) await user.click(screen.getByRole('button', { name: d }));
    expect(screen.getByRole('status').textContent).toBe('￥1,234');
    cleanup();

    render(<Harness currency="KWD" locale="en-US" />);
    for (const d of ['1', '2', '3', '4']) await user.click(screen.getByRole('button', { name: d }));
    expect(screen.getByRole('status').textContent).toBe('KWD\u00A01.234');
  });

  test('physical keyboard works while focus is in the keypad', async () => {
    const user = userEvent.setup();
    render(<Harness maxDigits={5} />);
    await user.click(screen.getByRole('button', { name: '5' }));
    await user.keyboard('0099999');
    // 5, 0, 0, 9, 9 fill five digits; the last two 9s are ignored.
    expect(screen.getByRole('status').textContent).toBe('$500.99');
    await user.keyboard('{Backspace}');
    expect(screen.getByRole('status').textContent).toBe('$50.09');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('status').textContent).toBe('$0.00');
  });

  test('keys typed elsewhere are ignored in focus mode and caught in global mode', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    fireEvent.keyDown(document.body, { key: '7' });
    expect(screen.getByRole('status').textContent).toBe('$0.00');
    cleanup();

    render(<Harness keyboard="global" />);
    fireEvent.keyDown(document.body, { key: '7' });
    expect(screen.getByRole('status').textContent).toBe('$0.07');
    // Typing into a text field on the same page is left alone.
    await user.type(screen.getByRole('textbox', { name: 'note' }), '8');
    expect(screen.getByRole('status').textContent).toBe('$0.07');
  });

  test('is a labelled group with twelve keys', () => {
    render(<Harness label="Charge amount" />);
    const group = screen.getByRole('group', { name: 'Charge amount' });
    expect(group.querySelectorAll('button[data-key]')).toHaveLength(12);
  });
});
