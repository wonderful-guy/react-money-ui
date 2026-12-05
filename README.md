# react-money-ui

[![CI](https://github.com/wonderful-guy/react-money-ui/actions/workflows/ci.yml/badge.svg)](https://github.com/wonderful-guy/react-money-ui/actions/workflows/ci.yml)

Money inputs for React that read and write integer minor units: a currency input, a tip picker and a POS-style keypad.

**Live demo:** https://wonderful-guy.github.io/react-money-ui/

![Screenshot](docs/screenshot.png)

The demo is a playground. Each component sits in a live card with controls for its props, the current value in minor units and the JSX that matches the controls.

Most money inputs are a number input plus `parseFloat`. That breaks in three places: `0.1 + 0.2` style float errors, locales that write `1.234,56`, and the caret jumping to the end every time a thousands separator is added. This library keeps amounts as integers (cents, yen, fils) end to end, reads separators from `Intl`, and treats caret position as part of the job. No runtime dependencies.

## Install

```sh
npm install github:wonderful-guy/react-money-ui
```

(Not published to npm yet.) React 18 or newer.

## Usage

```tsx
import { useState } from 'react';
import { MoneyInput, formatMinor } from 'react-money-ui';

export function ChargeForm() {
  const [amount, setAmount] = useState<number | null>(null); // minor units: 1234 = $12.34

  return (
    <form onSubmit={(e) => { e.preventDefault(); /* send `amount` to your API as is */ }}>
      <label htmlFor="amount">Amount</label>
      <MoneyInput
        id="amount"
        value={amount}
        onChange={setAmount}
        currency="USD"
        locale="en-US"
        min={50}
        max={1_000_000}
        onErrorChange={(error) => console.log(error)} // 'min' | 'max' | 'invalid' | null
      />
      <button disabled={amount === null}>
        Charge {amount === null ? '' : formatMinor(amount, 'USD', 'en-US')}
      </button>
    </form>
  );
}
```

The input renders `<span data-money-input><span data-symbol>$</span><input inputmode="decimal" /></span>`, with the symbol on whichever side the locale puts it. It ships no CSS. Style it through the data attributes.

### Tip picker

```tsx
<TipPicker
  subtotalMinor={4850}            // $48.50
  currency="USD"
  locale="en-US"
  defaultSelection={18}           // presets default to 15, 18, 20, 25
  onChange={({ tipMinor, totalMinor, selection }) => setTotal(totalMinor)}
/>
```

A `role="radiogroup"` of buttons with arrow keys, Home/End and a roving tabindex. "Custom" swaps in a `MoneyInput`. Use `useTipPicker` to render your own markup.

### Keypad

```tsx
const [amount, setAmount] = useState(0);

<AmountKeypad value={amount} onChange={setAmount} currency="USD" locale="en-US" maxDigits={7} />
```

Tapping 1, 2, 3, 4 gives `1234` ($12.34). Physical keys work while the keypad has focus, or anywhere on the page with `keyboard="global"`.

### Without React

```ts
import { formatMinor, parseToMinor } from 'react-money-ui';

formatMinor(123456, 'EUR', 'de-DE');            // "1.234,56 €"
formatMinor(9007199254740993n, 'USD', 'en-US'); // "$90,071,992,547,409.93", exact
parseToMinor('1.234,56 €', 'EUR', 'de-DE');     // 123456
parseToMinor('(¥1,200)', 'JPY', 'ja-JP');       // -1200
parseToMinor('12.345', 'USD', 'en-US');         // null: USD has 2 decimals
```

## API

| Export | What it does |
| --- | --- |
| `formatMinor(minor, currency, locale?, { currencyDisplay? })` | Formats a number or bigint of minor units. Exact at any size. |
| `parseToMinor(input, currency, locale?)` | Reads typed or pasted text into minor units, or `null`. |
| `parseToMinorBigInt(input, currency, locale?)` | Same, as a bigint with no upper limit. |
| `normalizeInput(raw, currency, locale?, { allowNegative? })` | The edit-time rules the input uses: `{ text, minor }`, or `null` to reject the edit. |
| `percentOfMinor(minor, percent)` | Percentage of an amount, rounded half up to the minor unit. |
| `getMinorUnits(currency)`, `CURRENCY_MINOR_UNITS`, `isCurrencyCode` | ISO 4217 minor units for every active code. |
| `getCurrencyLocaleInfo(currency, locale?)` | Group and decimal separators, minus sign, symbol and its side. |
| `useMoneyInput(options)` / `<MoneyInput>` | Headless hook (returns `inputProps`, `error`, `symbol`) and the unstyled component. |
| `useTipPicker(options)` / `<TipPicker>` | Tip state, options and radio props, and the unstyled component. |
| `useAmountKeypad(options)` / `<AmountKeypad>` / `applyKeypadKey` | Cash-register entry as a hook, a component and a pure function. |

`MoneyInput` props: `value`, `onChange`, `currency`, `locale`, `min`, `max`, `allowNegative`, `clampOnBlur`, `onErrorChange`, `showSymbol`, plus any `<input>` prop. The ref goes to the `<input>`.

## Design notes

- **Integer minor units everywhere.** Values in and out are integers of the currency's smallest unit, so there is no float to round. Formatting splits the integer into digits and gives Intl a bigint for the whole part, then puts the fraction digits in by hand. Nothing is ever divided by 100. The exponent comes from ISO 4217 (JPY 0, KWD 3, CLF 4), not from CLDR, which shows IQD with 0 decimals where ISO says 3.
- **The caret is the hard part.** Every keystroke can add or remove a group separator to the left of the caret, so the browser's caret position is wrong after each reformat. The hook counts digits to the right of the caret, reformats, and puts the caret back after the same number of digits. Backspace on a separator deletes the digit next to it instead of doing nothing. The DOM value is written before React re-renders, so React has nothing to change and does not move the caret. IME composition (fullwidth digits in Japanese) is left alone until it ends.
- **Typing is strict, pasting is lenient.** While typing, only digits, the locale's decimal separator and (if allowed) a minus sign count. A paste goes through `parseToMinor`, which also accepts symbols, codes, spaces, `U+2212`, accounting parentheses and the other locale's format: if both `.` and `,` appear, the last one is the decimal point, and a lone separator that cannot be grouping (`12,50` in en-US) is read as one. Extra decimals are refused unless they are zeros. Money input should never round on its own.
- **Cash-register keypad.** On a POS screen a decimal key is one more thing to miss. Each digit shifts the amount one minor unit left, so the display is always a valid amount and the user never wonders whether they typed 12.3 or 12.30. It works the same for 0, 2 and 3 decimal currencies.
- **Tip rounding.** A percentage of a minor-unit amount is rarely whole. `percentOfMinor` reads the percent as an exact decimal (17.5 is 175/1000) and rounds half up once, at the end: 15% of $48.50 is 727.5 cents, which becomes $7.28. Negative amounts round half away from zero. If your processor rounds differently, compute the tip yourself and use the custom option.
- **What it does not do.** No currency conversion, no styling, no rounding modes other than half up. Amounts above `Number.MAX_SAFE_INTEGER` minor units are supported by `formatMinor` and `parseToMinorBigInt`, not by the React components.

## Run it locally

### macOS

Install Node 22 (`brew install node@22` or `nvm install 22`), then:

```sh
git clone https://github.com/wonderful-guy/react-money-ui.git
cd react-money-ui
npm install
npm test
npm run demo        # opens the live demo locally at http://localhost:5173
```

### Windows (PowerShell)

Install Node 22 (`winget install OpenJS.NodeJS.LTS`), then:

```powershell
git clone https://github.com/wonderful-guy/react-money-ui.git
cd react-money-ui
npm install
npm test
npm run demo        # opens the live demo locally at http://localhost:5173
```

### Linux

Install Node 22 (via [nvm](https://github.com/nvm-sh/nvm) or NodeSource), then:

```sh
git clone https://github.com/wonderful-guy/react-money-ui.git
cd react-money-ui
npm install
npm test
npm run demo        # opens the live demo locally at http://localhost:5173
```

## Author

Built by Roman Baranov. [LinkedIn](https://www.linkedin.com/in/deserwantus) · [Portfolio](https://wonderful-guy.github.io) · [GitHub](https://github.com/wonderful-guy)

## License

MIT © Roman Baranov
