import {
  type CSSProperties,
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { type Box, useIndicator } from './hooks';

/* Icons: 24px grid, 1.5px stroke, round caps. */

const ICONS = {
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 012-2h9" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5V13M12 16.3v.1" />
    </>
  ),
  code: <path d="M9 7l-5 5 5 5M15 7l5 5-5 5" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="8" fill="#3b5bfd" />
      <circle cx="14" cy="14" r="6.5" fill="none" stroke="#fff" strokeWidth="1.8" />
      <path d="M14 9.5v9M11.5 12h5M11.5 16h5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function indicatorStyle(box: Box | null): CSSProperties | undefined {
  return box ? { width: box.w, height: box.h, transform: `translate(${box.x}px, ${box.y}px)` } : undefined;
}

/* Segmented control: native radios, one sliding indicator. */

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
}) {
  const name = useId();
  const ref = useRef<HTMLFieldSetElement>(null);
  const box = useIndicator(ref, 'label[data-on]', `${String(value)}|${options.map((o) => o.label).join()}`);
  return (
    <fieldset className="seg" ref={ref}>
      <legend className="sr-only">{label}</legend>
      {box ? <span className="seg-ind" style={indicatorStyle(box)} aria-hidden="true" /> : null}
      {options.map((option) => (
        <label key={String(option.value)} data-on={option.value === value ? '' : undefined}>
          <input
            type="radio"
            name={name}
            className="sr-only"
            checked={option.value === value}
            onChange={() => onChange(option.value)}
          />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" className="sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden="true" />
      <code>{label}</code>
    </label>
  );
}

/** A labelled row in a props panel. */
export function Control({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="control">
      <span className="control-name">{name}</span>
      {children}
    </div>
  );
}

/* Toasts */

type ToastTone = 'ok' | 'error';

interface ToastItem {
  id: number;
  text: string;
  tone: ToastTone;
  leaving: boolean;
}

const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => {
    setItems((list) => list.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 220);
  }, []);

  const push = useCallback(
    (text: string, tone: ToastTone = 'ok') => {
      const id = nextId.current++;
      setItems((list) => [...list.slice(-2), { id, text, tone, leaving: false }]);
      window.setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="toast" data-tone={t.tone} data-leaving={t.leaving ? '' : undefined}>
            <Icon name={t.tone === 'ok' ? 'check' : 'alert'} />
            <span>{t.text}</span>
            <button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => dismiss(t.id)}>
              <Icon name="x" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const toast = useToast();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      toast('Copied to the clipboard');
      window.setTimeout(() => setDone(false), 1600);
    } catch {
      toast('Could not copy. Select the text instead.', 'error');
    }
  };
  return (
    <button type="button" className="btn ghost sm" onClick={copy}>
      <Icon name={done ? 'check' : 'copy'} />
      <span>{done ? 'Copied' : label}</span>
    </button>
  );
}

/** The JSX that matches the current controls, with a copy button. */
export function CodeBlock({ code }: { code: string }) {
  const lines = useMemo(() => code.split('\n'), [code]);
  return (
    <div className="code">
      <div className="code-head">
        <span>
          <Icon name="code" />
          Usage
        </span>
        <CopyButton text={code} />
      </div>
      <pre>
        <code>
          {lines.map((line, i) => (
            <span key={i} className="code-line">
              {line}
              {'\n'}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

/** A live card: header, preview stage, props panel, then the code. */
export function Playground({
  id,
  title,
  kind,
  note,
  stage,
  panel,
  code,
}: {
  id: string;
  title: string;
  kind: string;
  note: ReactNode;
  stage: ReactNode;
  panel: ReactNode;
  code: string;
}) {
  return (
    <section className="card play" id={id} aria-labelledby={`${id}-title`}>
      <header className="play-head">
        <div>
          <h2 id={`${id}-title`}>
            {title} <span className="pill">{kind}</span>
          </h2>
          <p>{note}</p>
        </div>
      </header>
      <div className="play-body">
        <div className="stage">{stage}</div>
        <div className="panel">{panel}</div>
      </div>
      <CodeBlock code={code} />
    </section>
  );
}
