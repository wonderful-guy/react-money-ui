import { type KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useRef } from 'react';

export type KeypadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'backspace' | 'clear';

/** Largest digit count that stays inside Number.MAX_SAFE_INTEGER. */
const SAFE_DIGITS = 15;

/**
 * Cash-register entry: each digit shifts the amount one minor unit to the
 * left. In USD, pressing 1, 2, 3, 4 gives 1234 minor units ($12.34). Backspace
 * shifts right, clear goes to 0. A digit that would exceed `maxDigits` is
 * ignored.
 */
export function applyKeypadKey(value: number, key: KeypadKey, maxDigits = 9): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Keypad value must be a non-negative safe integer, got ${String(value)}`);
  }
  if (key === 'clear') return 0;
  if (key === 'backspace') return Math.floor(value / 10);
  const limit = Math.min(Math.max(1, Math.floor(maxDigits)), SAFE_DIGITS);
  const next = value * 10 + Number(key);
  return String(next).length > limit ? value : next;
}

/** Maps a physical key to a keypad key, or null. */
export function keypadKeyFromEvent(event: { key: string }): KeypadKey | null {
  const { key } = event;
  if (key.length === 1 && key >= '0' && key <= '9') return key as KeypadKey;
  if (key === 'Backspace') return 'backspace';
  if (key === 'Delete' || key === 'Escape') return 'clear';
  return null;
}

export interface UseAmountKeypadOptions {
  /** Amount in minor units. */
  value: number;
  onChange: (minor: number) => void;
  /** Maximum number of digits (of the minor-unit integer). Default 9, capped at 15. */
  maxDigits?: number;
  /**
   * Where physical keys are read. `'focus'` (default): while focus is inside
   * the keypad, via the returned `onKeyDown`. `'global'`: anywhere on the
   * page except text fields, for a dedicated POS screen. `'off'`: never.
   */
  keyboard?: 'focus' | 'global' | 'off';
}

export interface UseAmountKeypadResult {
  press: (key: KeypadKey) => void;
  /** Attach to the keypad container when `keyboard` is `'focus'`. */
  onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void;
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}

export function useAmountKeypad(options: UseAmountKeypadOptions): UseAmountKeypadResult {
  const { value, onChange, maxDigits = 9, keyboard = 'focus' } = options;

  const latest = useRef({ value, onChange, maxDigits });
  latest.current = { value, onChange, maxDigits };

  const press = useCallback((key: KeypadKey) => {
    const { value: v, onChange: change, maxDigits: limit } = latest.current;
    const next = applyKeypadKey(v, key, limit);
    if (next !== v) change(next);
  }, []);

  const handle = useCallback(
    (event: { key: string; metaKey: boolean; ctrlKey: boolean; altKey: boolean; preventDefault(): void }) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = keypadKeyFromEvent(event);
      if (!key) return;
      event.preventDefault();
      press(key);
    },
    [press],
  );

  useEffect(() => {
    if (keyboard !== 'global') return;
    const listener = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isEditable(event.target)) return;
      handle(event);
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [keyboard, handle]);

  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      if (keyboard === 'focus') handle(event);
    },
    [keyboard, handle],
  );

  return { press, onKeyDown };
}
