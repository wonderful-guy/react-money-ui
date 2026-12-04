import { cleanup, render, renderHook, act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { TipPicker, type TipResult, useTipPicker } from '../src/index.js';

afterEach(cleanup);

function renderPicker(props: Partial<Parameters<typeof TipPicker>[0]> = {}) {
  const user = userEvent.setup();
  const onChange = vi.fn<(result: TipResult) => void>();
  render(<TipPicker subtotalMinor={4850} currency="USD" locale="en-US" onChange={onChange} {...props} />);
  const radios = () => screen.getAllByRole('radio');
  const radio = (name: RegExp) => screen.getByRole('radio', { name });
  return { user, onChange, radios, radio };
}

describe('TipPicker', () => {
  test('shows default presets with amounts rounded half up on a $48.50 bill', () => {
    const { radios } = renderPicker();
    expect(radios().map((r) => r.textContent)).toEqual([
      '15%$7.28', // 727.5 cents rounds up
      '18%$8.73',
      '20%$9.70',
      '25%$12.13', // 1212.5 cents rounds up
      'No tip',
      'Custom',
    ]);
    expect(screen.getByRole('radiogroup', { name: 'Tip' })).toBeTruthy();
  });

  test('clicking a preset reports tip, total and selection', async () => {
    const { user, onChange, radio } = renderPicker();
    await user.click(radio(/18%/));
    expect(onChange).toHaveBeenLastCalledWith({ tipMinor: 873, totalMinor: 5723, selection: 18 });
    expect(radio(/18%/).getAttribute('aria-checked')).toBe('true');
    expect(radio(/15%/).getAttribute('aria-checked')).toBe('false');
  });

  test('"No tip" gives zero', async () => {
    const { user, onChange, radio } = renderPicker({ defaultSelection: 20 });
    await user.click(radio(/No tip/));
    expect(onChange).toHaveBeenLastCalledWith({ tipMinor: 0, totalMinor: 4850, selection: 'none' });
  });

  test('custom amount uses a money input that gets focus', async () => {
    const { user, onChange, radio } = renderPicker();
    await user.click(radio(/Custom/));
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Custom tip amount' });
    expect(document.activeElement).toBe(input);
    expect(onChange).toHaveBeenLastCalledWith({ tipMinor: 0, totalMinor: 4850, selection: 'custom' });
    await user.type(input, '6.5');
    expect(onChange).toHaveBeenLastCalledWith({ tipMinor: 650, totalMinor: 5500, selection: 'custom' });
  });

  test('roving tabindex: one tab stop, on the checked option or the first', async () => {
    const { user, radios, radio } = renderPicker();
    expect(radios().map((r) => r.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
    await user.click(radio(/20%/));
    expect(radios().map((r) => r.tabIndex)).toEqual([-1, -1, 0, -1, -1, -1]);
  });

  test('arrow keys move focus and selection, wrapping at both ends', async () => {
    const { user, onChange, radio } = renderPicker();
    await user.tab();
    expect(document.activeElement).toBe(radio(/15%/));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(radio(/18%/));
    expect(radio(/18%/).getAttribute('aria-checked')).toBe('true');
    await user.keyboard('{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith({ tipMinor: 970, totalMinor: 5820, selection: 20 });
    await user.keyboard('{ArrowLeft}{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(radio(/Custom/));
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(radio(/15%/));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(radio(/Custom/));
    await user.keyboard('{Home}');
    expect(radio(/15%/).getAttribute('aria-checked')).toBe('true');
  });

  test('tabbing out and back returns to the checked option', async () => {
    const { user, radio } = renderPicker({ includeCustom: false });
    await user.click(radio(/25%/));
    await user.tab();
    expect(document.activeElement).toBe(document.body);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(radio(/25%/));
  });

  test('custom presets and localized labels', () => {
    renderPicker({ presets: [10, 12.5], locale: 'fr-FR', currency: 'EUR', subtotalMinor: 1000, includeNone: false, labels: { custom: 'Autre' } });
    expect(screen.getAllByRole('radio').map((r) => r.querySelector('[data-label]')?.textContent)).toEqual([
      '10\u00A0%',
      '12,5\u00A0%',
      'Autre',
    ]);
  });
});

describe('useTipPicker', () => {
  test('controlled selection and totals', () => {
    const { result, rerender } = renderHook((props: { selection: 15 | 'custom' }) =>
      useTipPicker({ subtotalMinor: 1005, currency: 'USD', locale: 'en-US', selection: props.selection, customMinor: 200 }),
    { initialProps: { selection: 15 } });
    expect(result.current.tipMinor).toBe(151); // 150.75 rounds up
    expect(result.current.totalMinor).toBe(1156);
    rerender({ selection: 'custom' });
    expect(result.current.tipMinor).toBe(200);
  });

  test('nothing selected means no tip yet', () => {
    const onSelectionChange = vi.fn();
    const { result } = renderHook(() =>
      useTipPicker({ subtotalMinor: 4850, currency: 'JPY', locale: 'ja-JP', onSelectionChange }),
    );
    expect(result.current.selection).toBeNull();
    expect(result.current.tipMinor).toBe(0);
    act(() => result.current.select(20));
    expect(onSelectionChange).toHaveBeenCalledWith(20);
    expect(result.current.tipMinor).toBe(970);
    expect(result.current.options[0]?.amountLabel).toBe('￥728');
  });
});
