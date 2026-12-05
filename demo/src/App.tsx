import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import {
  AmountKeypad,
  CURRENCY_MINOR_UNITS,
  formatMinor,
  getMinorUnits,
  keypadKeyFromEvent,
  MoneyInput,
  type MoneyInputError,
  parseToMinor,
  percentOfMinor,
  TipPicker,
  type TipResult,
} from 'react-money-ui';
import { pulse, useActiveSection, useAnimatedNumber, useIndicator } from './hooks';
import { Control, CopyButton, Icon, indicatorStyle, Logo, Playground, Segmented, Switch, ToastProvider, useToast } from './ui';

const REPO = 'https://github.com/wonderful-guy/react-money-ui';
const INSTALL = 'npm install github:wonderful-guy/react-money-ui';

const SECTIONS = [
  { id: 'money-input', label: 'MoneyInput' },
  { id: 'tip-picker', label: 'TipPicker' },
  { id: 'keypad', label: 'AmountKeypad' },
  { id: 'parse', label: 'Parse and format' },
] as const;
const SECTION_IDS = SECTIONS.map((s) => s.id);

const CURRENCIES = [
  { value: 'USD', label: 'USD', locale: 'en-US' },
  { value: 'EUR', label: 'EUR', locale: 'de-DE' },
  { value: 'JPY', label: 'JPY', locale: 'ja-JP' },
  { value: 'KWD', label: 'KWD', locale: 'en-US' },
  { value: 'INR', label: 'INR', locale: 'en-IN' },
] as const;
type Currency = (typeof CURRENCIES)[number]['value'];

const LOCALES = ['en-US', 'en-GB', 'de-DE', 'fr-FR', 'ja-JP', 'en-IN'] as const;

const localeFor = (currency: Currency) => CURRENCIES.find((c) => c.value === currency)?.locale ?? 'en-US';
const decimalsNote = (currency: string) => {
  const n = getMinorUnits(currency);
  return n === 0 ? 'no decimals' : `${n} decimals`;
};

const ERROR_TEXT: Record<Exclude<MoneyInputError, null>, string> = {
  min: 'Below the minimum',
  max: 'Above the maximum',
  invalid: 'That paste is not an amount',
};

function LocaleSelect({ id, value, onChange }: { id: string; value: string; onChange: (locale: string) => void }) {
  return (
    <select id={id} className="select" aria-label="locale" value={value} onChange={(e) => onChange(e.target.value)}>
      {LOCALES.map((l) => (
        <option key={l} value={l}>
          {l}
        </option>
      ))}
    </select>
  );
}

/** Amount that tweens when it changes. */
function Money({ minor, currency, locale }: { minor: number; currency: string; locale: string }) {
  const shown = useAnimatedNumber(minor);
  return <>{formatMinor(Math.round(shown), currency, locale)}</>;
}

function Readout({ rows }: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl className="readout" aria-live="polite">
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* MoneyInput */

const PASTES = ['$1,234.56', '1.234,56', '12,50', '12.345'];

function MoneyPlayground() {
  const toast = useToast();
  const [currency, setCurrency] = useState<Currency>('USD');
  const [locale, setLocale] = useState('en-US');
  const [value, setValue] = useState<number | null>(123456);
  const [error, setError] = useState<MoneyInputError>(null);
  const [limits, setLimits] = useState(true);
  const [allowNegative, setAllowNegative] = useState(false);
  const [clampOnBlur, setClampOnBlur] = useState(false);
  const [showSymbol, setShowSymbol] = useState(true);

  const unit = 10 ** getMinorUnits(currency);
  const min = limits ? unit : undefined;
  const max = limits ? 5000 * unit : undefined;

  const code = [
    '<MoneyInput',
    `  value={${value === null ? 'null' : value}}`,
    '  onChange={setValue}',
    `  currency="${currency}"`,
    `  locale="${locale}"`,
    ...(limits ? [`  min={${min}}`, `  max={${max}}`] : []),
    ...(allowNegative ? ['  allowNegative'] : []),
    ...(clampOnBlur ? ['  clampOnBlur'] : []),
    ...(showSymbol ? [] : ['  showSymbol={false}']),
    '  onErrorChange={setError}',
    '/>',
  ].join('\n');

  const tryPaste = (text: string) => {
    const parsed = parseToMinor(text, currency, locale);
    if (parsed === null) toast(`"${text}" is not an amount in ${currency}`, 'error');
    else setValue(parsed);
  };

  return (
    <Playground
      id="money-input"
      title="MoneyInput"
      kind="component"
      note="Type, paste, or delete across a separator. The caret stays put while separators come and go, and decimals stop at what the currency allows."
      code={code}
      stage={
        <div className="money-stage">
          <label htmlFor="amount" className="field-label">
            <span>Amount</span>
            <span className="muted">
              {locale}, {decimalsNote(currency)}
            </span>
          </label>
          <MoneyInput
            key={`${currency}|${locale}`}
            id="amount"
            value={value}
            onChange={setValue}
            onErrorChange={setError}
            currency={currency}
            locale={locale}
            min={min}
            max={max}
            allowNegative={allowNegative}
            clampOnBlur={clampOnBlur}
            showSymbol={showSymbol}
            placeholder="0"
            aria-describedby="amount-help"
            wrapperClassName="lg"
          />
          <p id="amount-help" className="field-help" data-error={error ?? undefined} role="status">
            {error ? (
              <>
                <Icon name="alert" />
                {ERROR_TEXT[error]}
              </>
            ) : limits ? (
              `Between ${formatMinor(min ?? 0, currency, locale)} and ${formatMinor(max ?? 0, currency, locale)}`
            ) : (
              'No limits set'
            )}
          </p>
          <div className="chips" role="group" aria-label="Try a pasted value">
            <span className="muted">Try a paste</span>
            {PASTES.map((text) => (
              <button key={text} type="button" className="chip" onClick={() => tryPaste(text)}>
                {text}
              </button>
            ))}
          </div>
        </div>
      }
      panel={
        <>
          <h3>Props</h3>
          <Control name="currency">
            <Segmented
              label="currency"
              options={CURRENCIES}
              value={currency}
              onChange={(next) => {
                setCurrency(next);
                setLocale(localeFor(next));
              }}
            />
          </Control>
          <Control name="locale">
            <LocaleSelect id="money-locale" value={locale} onChange={setLocale} />
          </Control>
          <div className="switches">
            <Switch label="min / max" checked={limits} onChange={setLimits} />
            <Switch label="clampOnBlur" checked={clampOnBlur} onChange={setClampOnBlur} />
            <Switch label="allowNegative" checked={allowNegative} onChange={setAllowNegative} />
            <Switch label="showSymbol" checked={showSymbol} onChange={setShowSymbol} />
          </div>
          <h3>Current value</h3>
          <Readout
            rows={[
              ['value', <code key="v">{value === null ? 'null' : value}</code>],
              ['formatMinor', value === null ? <span className="muted">empty</span> : formatMinor(value, currency, locale)],
              ['error', error ? <span className="pill neg">{error}</span> : <span className="pill pos">none</span>],
            ]}
          />
        </>
      }
    />
  );
}

/* TipPicker */

const PRESET_SETS = [
  { value: 'a', label: '15 18 20 25', presets: [15, 18, 20, 25] },
  { value: 'b', label: '10 15 20', presets: [10, 15, 20] },
  { value: 'c', label: '18 20 22', presets: [18, 20, 22] },
] as const;
type PresetKey = (typeof PRESET_SETS)[number]['value'];

function tipFor(subtotal: number, percent: number): TipResult {
  const tipMinor = percentOfMinor(subtotal, percent);
  return { tipMinor, totalMinor: subtotal + tipMinor, selection: percent };
}

function TipPlayground() {
  const [subtotalInput, setSubtotalInput] = useState<number | null>(4850);
  const subtotal = subtotalInput ?? 0;
  const [presetKey, setPresetKey] = useState<PresetKey>('a');
  const [includeNone, setIncludeNone] = useState(true);
  const [includeCustom, setIncludeCustom] = useState(true);
  const presets = PRESET_SETS.find((p) => p.value === presetKey)?.presets ?? PRESET_SETS[0].presets;
  const defaultSelection = presets[1] ?? presets[0] ?? 15;
  const [result, setResult] = useState<TipResult>(() => tipFor(4850, 18));

  // The picker is uncontrolled here, so a new option set starts from a fresh mount.
  const pickerKey = `${presetKey}|${includeNone}|${includeCustom}`;
  const remount = (apply: () => void, nextPresets: readonly number[] = presets) => {
    apply();
    setResult(tipFor(subtotal, nextPresets[1] ?? nextPresets[0] ?? 15));
  };

  const wrap = useRef<HTMLDivElement>(null);
  const box = useIndicator(wrap, '[role="radio"][data-checked]', `${pickerKey}|${String(result.selection)}`);

  const selectionLabel =
    result.selection === null || result.selection === 'none'
      ? 'no tip'
      : result.selection === 'custom'
        ? 'custom'
        : `${result.selection}%`;

  const code = [
    '<TipPicker',
    `  subtotalMinor={${subtotal}}`,
    '  currency="USD"',
    '  locale="en-US"',
    ...(presetKey === 'a' ? [] : [`  presets={[${presets.join(', ')}]}`]),
    ...(includeNone ? [] : ['  includeNone={false}']),
    ...(includeCustom ? [] : ['  includeCustom={false}']),
    `  defaultSelection={${defaultSelection}}`,
    '  onChange={({ tipMinor, totalMinor }) => setTotal(totalMinor)}',
    '/>',
  ].join('\n');

  return (
    <Playground
      id="tip-picker"
      title="TipPicker"
      kind="component"
      note="A radio group with arrow keys, Home and End. Percentages round half up once, at the end: 15% of $48.50 is 727.5 cents, shown as $7.28."
      code={code}
      stage={
        <div className="receipt">
          <div className="bill-line">
            <span>Subtotal</span>
            <span>
              <Money minor={subtotal} currency="USD" locale="en-US" />
            </span>
          </div>
          <div className="tip-wrap" ref={wrap}>
            {box ? <span className="tip-ind" style={indicatorStyle(box)} aria-hidden="true" /> : null}
            <TipPicker
              key={pickerKey}
              subtotalMinor={subtotal}
              currency="USD"
              locale="en-US"
              presets={presets}
              includeNone={includeNone}
              includeCustom={includeCustom}
              defaultSelection={defaultSelection}
              onChange={setResult}
              label="Add a tip"
            />
          </div>
          <div className="bill-line">
            <span>
              Tip <span className="pill accent">{selectionLabel}</span>
            </span>
            <span>
              <Money minor={result.tipMinor} currency="USD" locale="en-US" />
            </span>
          </div>
          <div className="bill-line total">
            <span>Total</span>
            <span>
              <Money minor={result.totalMinor} currency="USD" locale="en-US" />
            </span>
          </div>
        </div>
      }
      panel={
        <>
          <h3>Props</h3>
          <Control name="subtotalMinor">
            <MoneyInput
              aria-label="Subtotal"
              value={subtotalInput}
              onChange={setSubtotalInput}
              currency="USD"
              locale="en-US"
              max={1_000_000}
              clampOnBlur
              placeholder="0"
            />
          </Control>
          <Control name="presets">
            <Segmented
              label="presets"
              options={PRESET_SETS}
              value={presetKey}
              onChange={(next) =>
                remount(
                  () => setPresetKey(next),
                  PRESET_SETS.find((p) => p.value === next)?.presets,
                )
              }
            />
          </Control>
          <div className="switches">
            <Switch label="includeNone" checked={includeNone} onChange={(on) => remount(() => setIncludeNone(on))} />
            <Switch label="includeCustom" checked={includeCustom} onChange={(on) => remount(() => setIncludeCustom(on))} />
          </div>
          <h3>Current value</h3>
          <Readout
            rows={[
              ['selection', <code key="s">{JSON.stringify(result.selection)}</code>],
              ['tipMinor', <code key="t">{result.tipMinor}</code>],
              ['totalMinor', <code key="o">{result.totalMinor}</code>],
            ]}
          />
        </>
      }
    />
  );
}

/* AmountKeypad */

const KEYPAD_CURRENCIES = [
  { value: 'USD', label: 'USD' },
  { value: 'JPY', label: 'JPY' },
  { value: 'KWD', label: 'KWD' },
] as const;
const DIGITS = [
  { value: 5, label: '5' },
  { value: 7, label: '7' },
  { value: 9, label: '9' },
] as const;
const KEYBOARD = [
  { value: 'focus', label: 'focus' },
  { value: 'global', label: 'global' },
  { value: 'off', label: 'off' },
] as const;

function KeypadPlayground() {
  const toast = useToast();
  const [currency, setCurrency] = useState<(typeof KEYPAD_CURRENCIES)[number]['value']>('USD');
  const [maxDigits, setMaxDigits] = useState<(typeof DIGITS)[number]['value']>(7);
  const [keyboard, setKeyboard] = useState<(typeof KEYBOARD)[number]['value']>('focus');
  const [amount, setAmount] = useState(0);
  const [charged, setCharged] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const locale = currency === 'JPY' ? 'ja-JP' : 'en-US';
  const wrap = useRef<HTMLDivElement>(null);

  // A small bump on the display each time the amount changes.
  useEffect(() => {
    pulse(wrap.current?.querySelector('[data-display]') ?? null, [{ transform: 'scale(1.045)' }, { transform: 'scale(1)' }]);
  }, [amount]);

  // Physical keys light up the matching button, the same way a tap does.
  useEffect(() => {
    if (keyboard === 'off') return;
    const onKey = (event: KeyboardEvent) => {
      const root = wrap.current;
      if (!root || event.metaKey || event.ctrlKey || event.altKey) return;
      if (keyboard === 'focus' && !(event.target instanceof Node && root.contains(event.target))) return;
      const key = keypadKeyFromEvent(event);
      if (!key) return;
      pulse(root.querySelector(`[data-key="${key}"]`), [
        { transform: 'scale(.94)', background: '#e3e8ff', borderColor: '#b9c5ff' },
        { transform: 'scale(1)' },
      ]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keyboard]);

  const charge = () => {
    setPending(true);
    // Demo only: stands in for a request to a payment API.
    window.setTimeout(() => {
      setPending(false);
      setCharged(amount);
      setAmount(0);
      toast(`Charged ${formatMinor(amount, currency, locale)}. Demo only, no money moves.`);
    }, 700);
  };

  const code = [
    '<AmountKeypad',
    `  value={${amount}}`,
    '  onChange={setAmount}',
    `  currency="${currency}"`,
    `  locale="${locale}"`,
    `  maxDigits={${maxDigits}}`,
    ...(keyboard === 'focus' ? [] : [`  keyboard="${keyboard}"`]),
    '/>',
  ].join('\n');

  return (
    <Playground
      id="keypad"
      title="AmountKeypad"
      kind="component"
      note="Cash register entry: 1, 2, 3, 4 gives $12.34. There is no decimal key to miss, and the display is always a valid amount."
      code={code}
      stage={
        <div className="terminal" ref={wrap}>
          <AmountKeypad
            value={amount}
            onChange={setAmount}
            currency={currency}
            locale={locale}
            maxDigits={maxDigits}
            keyboard={keyboard}
            label="Charge amount"
          />
          <button type="button" className="btn lg block" disabled={amount === 0 || pending} aria-busy={pending || undefined} onClick={charge}>
            {pending ? <span className="spinner" aria-hidden="true" /> : null}
            {amount === 0 ? 'Enter an amount' : `Charge ${formatMinor(amount, currency, locale)}`}
          </button>
          <p className="hint">
            {keyboard === 'focus'
              ? 'Tap the keys, or type digits, Backspace and Escape while the keypad has focus.'
              : keyboard === 'global'
                ? 'Digits, Backspace and Escape work anywhere on the page, except in text fields.'
                : 'Physical keys are off. Tap or click the keys.'}
          </p>
        </div>
      }
      panel={
        <>
          <h3>Props</h3>
          <Control name="currency">
            <Segmented
              label="currency"
              options={KEYPAD_CURRENCIES}
              value={currency}
              onChange={(next) => {
                setCurrency(next);
                setAmount(0);
              }}
            />
          </Control>
          <Control name="maxDigits">
            <Segmented
              label="maxDigits"
              options={DIGITS}
              value={maxDigits}
              onChange={(next) => {
                setMaxDigits(next);
                setAmount(0);
              }}
            />
          </Control>
          <Control name="keyboard">
            <Segmented label="keyboard" options={KEYBOARD} value={keyboard} onChange={setKeyboard} />
          </Control>
          <h3>Current value</h3>
          <Readout
            rows={[
              ['value', <code key="v">{amount}</code>],
              ['formatMinor', formatMinor(amount, currency, locale)],
              [
                'last charge',
                charged === null ? <span className="muted">none yet</span> : formatMinor(charged, currency, locale),
              ],
            ]}
          />
        </>
      }
    />
  );
}

/* parseToMinor and formatMinor */

const PARSE_EXAMPLES = ['$1,234.56', '1.234,56 €', '(¥1,200)', '12,50', '12.345', 'abc'];

function ParsePlayground() {
  const [text, setText] = useState('1.234,56 €');
  const [currency, setCurrency] = useState<Currency>('EUR');
  const [locale, setLocale] = useState('de-DE');
  const parsed = useMemo(() => parseToMinor(text, currency, locale), [text, currency, locale]);
  const quoted = JSON.stringify(text);

  const code = [
    "import { formatMinor, parseToMinor } from 'react-money-ui';",
    '',
    `parseToMinor(${quoted}, '${currency}', '${locale}'); // ${parsed === null ? 'null' : parsed}`,
    ...(parsed === null ? [] : [`formatMinor(${parsed}, '${currency}', '${locale}'); // "${formatMinor(parsed, currency, locale)}"`]),
  ].join('\n');

  return (
    <Playground
      id="parse"
      title="Parse and format"
      kind="functions"
      note="The same rules without React. Parsing accepts symbols, codes, accounting parentheses and the other locale's separators. It refuses extra decimals instead of rounding."
      code={code}
      stage={
        <div className="money-stage">
          <label htmlFor="raw" className="field-label">
            <span>Text to parse</span>
            <span className="muted">
              {currency}, {decimalsNote(currency)}
            </span>
          </label>
          <input id="raw" className="input lg" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoComplete="off" />
          <div className="chips" role="group" aria-label="Examples">
            <span className="muted">Examples</span>
            {PARSE_EXAMPLES.map((example) => (
              <button key={example} type="button" className="chip" onClick={() => setText(example)}>
                {example}
              </button>
            ))}
          </div>
          <div className="flow" aria-live="polite">
            <div className="flow-step">
              <code className="flow-name">parseToMinor()</code>
              <span className="kpi" data-tone={parsed === null ? 'neg' : undefined}>
                {parsed === null ? 'null' : parsed}
              </span>
            </div>
            <Icon name="arrow" />
            <div className="flow-step">
              <code className="flow-name">formatMinor()</code>
              <span className="kpi">{parsed === null ? <span className="muted">nothing to format</span> : formatMinor(parsed, currency, locale)}</span>
            </div>
          </div>
        </div>
      }
      panel={
        <>
          <h3>Arguments</h3>
          <Control name="currency">
            <Segmented
              label="currency"
              options={CURRENCIES}
              value={currency}
              onChange={(next) => {
                setCurrency(next);
                setLocale(localeFor(next));
              }}
            />
          </Control>
          <Control name="locale">
            <LocaleSelect id="parse-locale" value={locale} onChange={setLocale} />
          </Control>
          <h3>Result</h3>
          <Readout
            rows={[
              ['minor units', <code key="m">{parsed === null ? 'null' : parsed}</code>],
              ['status', parsed === null ? <span className="pill neg">rejected</span> : <span className="pill pos">parsed</span>],
            ]}
          />
        </>
      }
    />
  );
}

/* Page */

function TopBar() {
  const active = useActiveSection(SECTION_IDS);
  const nav = useRef<HTMLElement>(null);
  const box = useIndicator(nav, 'a[aria-current]', active);

  // On narrow screens the tabs scroll sideways, so keep the active one in view.
  useEffect(() => {
    const root = nav.current;
    const link = root?.querySelector<HTMLElement>('a[aria-current]');
    if (root && link && root.scrollWidth > root.clientWidth) root.scrollTo({ left: link.offsetLeft - 16 });
  }, [active]);
  return (
    <header className="top">
      <div className="bar">
        <a className="brand" href="#top">
          <Logo />
          <span>react-money-ui</span>
        </a>
        <nav className="tabs" aria-label="Sections" ref={nav}>
          {box ? <span className="tabs-ind" style={indicatorStyle(box)} aria-hidden="true" /> : null}
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} aria-current={active === s.id ? 'true' : undefined}>
              {s.label}
            </a>
          ))}
        </nav>
        <a className="btn secondary sm" href={REPO}>
          GitHub
        </a>
      </div>
    </header>
  );
}

function Hero() {
  const float = String(0.1 + 0.2);
  const currencyCount = Object.keys(CURRENCY_MINOR_UNITS).length;
  return (
    <div className="hero" id="top">
      <div>
        <h1>Money inputs for React that count in minor units</h1>
        <p className="lead">
          A currency input with a stable caret, a tip picker and a POS keypad. Values go in and out as integers, so
          there is no float to round.
        </p>
        <div className="install">
          <code>{INSTALL}</code>
          <CopyButton text={INSTALL} />
        </div>
        <ul className="facts">
          <li>0 runtime dependencies</li>
          <li>{currencyCount} ISO 4217 currencies</li>
          <li>React 18 or newer</li>
        </ul>
      </div>
      <div className="card why" aria-label="Why minor units">
        <span className="kpi-label">Floats</span>
        <p className="sum">
          <code>0.1 + 0.2</code>
          <span className="neg">{float}</span>
        </p>
        <span className="kpi-label">Minor units</span>
        <p className="sum">
          <code>10 + 20</code>
          <span className="pos">
            {10 + 20}, shown as {formatMinor(10 + 20, 'USD', 'en-US')}
          </span>
        </p>
      </div>
    </div>
  );
}

export function App() {
  return (
    <ToastProvider>
      <TopBar />
      <main>
        <Hero />
        <div className="plays">
          <MoneyPlayground />
          <TipPlayground />
          <KeypadPlayground />
          <ParsePlayground />
        </div>
        <footer>
          <p>
            MIT licensed. Built by Roman Baranov. <a href={REPO}>Read the code</a>.
          </p>
        </footer>
      </main>
    </ToastProvider>
  );
}
