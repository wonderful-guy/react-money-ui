import { useState } from 'react';
import {
  AmountKeypad,
  formatMinor,
  MoneyInput,
  type MoneyInputError,
  TipPicker,
  type TipResult,
} from 'react-money-ui';

const REPO = 'https://github.com/wonderful-guy/react-money-ui';

interface FieldConfig {
  id: string;
  title: string;
  note: string;
  currency: string;
  locale: string;
  initial: number | null;
}

const FIELDS: FieldConfig[] = [
  { id: 'usd', title: 'USD', note: 'en-US, 2 decimals', currency: 'USD', locale: 'en-US', initial: 123456 },
  { id: 'eur', title: 'EUR', note: 'de-DE, symbol after', currency: 'EUR', locale: 'de-DE', initial: 123456 },
  { id: 'jpy', title: 'JPY', note: 'ja-JP, no decimals', currency: 'JPY', locale: 'ja-JP', initial: 4800 },
  { id: 'kwd', title: 'KWD', note: 'en-US, 3 decimals', currency: 'KWD', locale: 'en-US', initial: 12500 },
];

const ERROR_TEXT: Record<Exclude<MoneyInputError, null>, string> = {
  min: 'Below the minimum',
  max: 'Above the maximum',
  invalid: 'That paste is not an amount',
};

function MoneyField({ config }: { config: FieldConfig }) {
  const [value, setValue] = useState<number | null>(config.initial);
  const [error, setError] = useState<MoneyInputError>(null);
  return (
    <div className="field">
      <label htmlFor={config.id}>
        <span className="field-title">{config.title}</span>
        <span className="field-note">{config.note}</span>
      </label>
      <MoneyInput
        id={config.id}
        value={value}
        onChange={setValue}
        onErrorChange={setError}
        currency={config.currency}
        locale={config.locale}
        max={100_000_000}
        placeholder="0"
      />
      <dl className="readout">
        <div>
          <dt>value</dt>
          <dd>
            <code>{value === null ? 'null' : value}</code>
          </dd>
        </div>
        <div>
          <dt>formatMinor</dt>
          <dd>{value === null ? 'empty' : formatMinor(value, config.currency, config.locale)}</dd>
        </div>
      </dl>
      <p className="error" role="status">
        {error ? ERROR_TEXT[error] : ''}
      </p>
    </div>
  );
}

function TipDemo() {
  const subtotal = 4850;
  const [result, setResult] = useState<TipResult>({ tipMinor: 873, totalMinor: 5723, selection: 18 });
  const money = (minor: number) => formatMinor(minor, 'USD', 'en-US');
  return (
    <div className="tip-demo">
      <div className="bill-line">
        <span>Subtotal</span>
        <span>{money(subtotal)}</span>
      </div>
      <TipPicker
        subtotalMinor={subtotal}
        currency="USD"
        locale="en-US"
        defaultSelection={18}
        onChange={setResult}
        label="Add a tip"
      />
      <div className="bill-line">
        <span>Tip</span>
        <span>{money(result.tipMinor)}</span>
      </div>
      <div className="bill-line total">
        <span>Total</span>
        <span>{money(result.totalMinor)}</span>
      </div>
    </div>
  );
}

function KeypadDemo() {
  const [amount, setAmount] = useState(0);
  const [charged, setCharged] = useState<number | null>(null);
  return (
    <div className="pos">
      <AmountKeypad value={amount} onChange={setAmount} currency="USD" locale="en-US" label="Charge amount" />
      <button
        type="button"
        className="charge"
        disabled={amount === 0}
        onClick={() => {
          setCharged(amount);
          setAmount(0);
        }}
      >
        {amount === 0 ? 'Enter an amount' : `Charge ${formatMinor(amount, 'USD', 'en-US')}`}
      </button>
      <p className="hint" role="status">
        {charged === null
          ? 'Tap the keys, or type digits, Backspace and Escape while the keypad has focus.'
          : `Charged ${formatMinor(charged, 'USD', 'en-US')} (${charged} minor units). Demo only, no money moves.`}
      </p>
    </div>
  );
}

export function App() {
  return (
    <main>
      <header>
        <h1>react-money-ui</h1>
        <p className="lead">
          Money inputs for React that store integer minor units. A currency input with a stable caret, a tip picker and
          a POS keypad. Zero runtime dependencies.
        </p>
        <p className="links">
          <a href={REPO}>Source on GitHub</a>
          <span aria-hidden="true">·</span>
          <code>npm install github:wonderful-guy/react-money-ui</code>
        </p>
      </header>

      <section aria-labelledby="money-input">
        <h2 id="money-input">MoneyInput</h2>
        <p className="section-note">
          Type, paste <code>$1,234.56</code> or <code>1.234,56 €</code>, delete across a separator. The caret stays put
          while separators come and go. Decimals stop at what the currency allows. Blur to see the full format.
        </p>
        <div className="grid">
          {FIELDS.map((f) => (
            <MoneyField key={f.id} config={f} />
          ))}
        </div>
      </section>

      <div className="columns">
        <section aria-labelledby="tip-picker">
          <h2 id="tip-picker">TipPicker</h2>
          <p className="section-note">
            A $48.50 bill. 15% is $7.275, which rounds half up to $7.28. Arrow keys move between options.
          </p>
          <TipDemo />
        </section>

        <section aria-labelledby="keypad">
          <h2 id="keypad">AmountKeypad</h2>
          <p className="section-note">Cash register entry: 1, 2, 3, 4 gives $12.34. No decimal key to miss.</p>
          <KeypadDemo />
        </section>
      </div>

      <footer>
        <p>
          MIT licensed. Built by Roman Baranov. <a href={REPO}>Read the code</a>.
        </p>
      </footer>
    </main>
  );
}
