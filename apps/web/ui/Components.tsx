import {
  buttonTone,
  caption,
  invalidEmail,
  type Labels,
  type ButtonState,
  type FieldState,
} from '@muse/design';
import { type ReactNode, useId, useState } from 'react';

export function Button({
  state = 'default',
  children,
  t,
  onClick,
}: {
  state?: ButtonState;
  children?: ReactNode;
  t: Labels;
  onClick: () => void;
}) {
  const color = state === 'saved' ? 'onSelected' : state === 'disabled' ? 'text' : 'onAccent';
  return (
    <button
      type="button"
      className="primary"
      data-state={state}
      disabled={state === 'disabled' || state === 'loading'}
      aria-busy={state === 'loading'}
      style={{
        backgroundColor: state === 'default' ? undefined : `var(--${buttonTone(state)})`,
        color: `var(--${color})`,
      }}
      onClick={onClick}
    >
      {children ?? caption(state, t)}
    </button>
  );
}

export function EmailInput({ state = 'default', t }: { state?: FieldState; t: Labels }) {
  const id = useId();
  const [value, setValue] = useState('');
  const [touched, setTouched] = useState(state === 'error');
  const error = touched && invalidEmail(value);
  return (
    <div className="field">
      <label htmlFor={id}>{t.email}</label>
      <input
        id={id}
        type="email"
        autoComplete="off"
        placeholder="you@example.test"
        value={value}
        aria-invalid={error}
        aria-describedby={error ? `${id}-error` : undefined}
        disabled={state === 'disabled'}
        data-state={state}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      <span id={`${id}-error`} aria-live="polite">
        {error ? t.invalid : ''}
      </span>
    </div>
  );
}

export function Toggle({
  kind,
  initial,
  label,
}: {
  kind: 'switch' | 'checkbox';
  initial: boolean;
  label: string;
}) {
  const [checked, setChecked] = useState(initial);
  return (
    <label className="target">
      <input
        type="checkbox"
        role={kind === 'switch' ? 'switch' : undefined}
        checked={checked}
        aria-label={label}
        onChange={(e) => setChecked(e.target.checked)}
      />
      <span className={kind} />
    </label>
  );
}

export function Card({ children }: { children: ReactNode }) {
  return <article className="card">{children}</article>;
}
export function Skeleton({ label }: { label: string }) {
  return (
    <output className="skeleton" aria-label={label}>
      <span />
      <span />
      <span />
    </output>
  );
}
export function ConfirmDialog({
  open,
  close,
  confirm,
  t,
}: {
  open: boolean;
  close: () => void;
  confirm: () => void;
  t: Labels;
}) {
  const title = useId();

  return (
    <dialog
      aria-labelledby={title}
      ref={(el) => {
        if (open && !el?.open) el?.showModal();
        if (!open && el?.open) el.close();
      }}
      onCancel={close}
      onClose={close}
    >
      <h3 id={title}>{t.question}</h3>
      <p>{t.message}</p>
      <div className="options">
        <button type="button" onClick={close}>
          {t.cancel}
        </button>
        <Button t={t} onClick={confirm}>
          {t.confirm}
        </Button>
      </div>
    </dialog>
  );
}
