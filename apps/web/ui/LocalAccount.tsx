import { useRef, useState, type FormEvent } from 'react';
import {
  authReturnTo,
  localAuthFields,
  type AuthAction,
  type AuthError,
  type AuthSuccess,
  type LocalAuthField,
  type LocalAuthForm,
} from '@muse/contracts';
import { authText, localAccountText, sessionText, type Locale } from '@muse/design';

import { submitWebAuth } from './WebSession';
const empty: LocalAuthForm = { email: '', name: '', password: '', code: '', agreed: false };

export function LocalAccount({
  initial,
  locale,
  go,
  back,
  returnTo,
  onSessionChange,
}: {
  initial: 'login' | 'register' | 'recovery';
  locale: Locale;
  go: (path: string, replace?: boolean) => void;
  back: () => void;
  returnTo?: string;
  onSessionChange: () => void;
}) {
  const t = authText(locale);
  const copy = localAccountText[locale];
  const [action, setAction] = useState<AuthAction>(initial);
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError>();
  const [invalid, setInvalid] = useState<LocalAuthField>();
  const [notice, setNotice] = useState<AuthSuccess>();
  const locked = useRef(false);
  const issue = invalid
    ? invalid === 'password' && action === 'login'
      ? copy.loginPassword
      : copy.fields[invalid]
    : error
      ? copy[error]
      : undefined;
  const title = {
    login: t.login,
    register: t.signup,
    recovery: copy.recover,
    confirm: copy.confirm,
    reset: copy.reset,
  }[action];
  const finished = notice && ['signed_in', 'confirmed', 'password_reset'].includes(notice.status);
  const destination = authReturnTo(returnTo);
  const suffix = destination === '/' ? '' : `?returnTo=${encodeURIComponent(destination)}`;
  const signIn = () => go(`/auth/sign-in${suffix}`);
  function set<K extends LocalAuthField>(key: K, value: LocalAuthForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setInvalid(undefined);
    setError(undefined);
  }
  function move(next: AuthAction) {
    setAction(next);
    setError(undefined);
    setInvalid(undefined);
    setNotice(undefined);
    setShow(false);
    setForm((current) => ({ ...empty, email: current.email }));
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    const valid = localAuthFields(action, form, returnTo);
    if ('field' in valid) {
      setInvalid(valid.field);
      setError(undefined);
      document.getElementById(`account-${valid.field}`)?.focus();
      return;
    }
    locked.current = true;
    setBusy(true);
    setInvalid(undefined);
    setError(undefined);
    const result = await submitWebAuth(action, valid.fields);
    setShow(false);
    setForm((current) => ({ ...current, password: '', code: '' }));
    locked.current = false;
    setBusy(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    if (result.status === 'confirmation_required') move('confirm');
    if (result.status === 'recovery_requested') move('reset');
    if (result.status === 'signed_in' || result.status === 'password_reset') onSessionChange();
    setNotice(result);
  }
  function field(
    key: 'name' | 'email' | 'password' | 'code',
    label: string,
    type: string,
    length: number,
  ) {
    return (
      <div className={key === 'password' ? 'sample-field account-password' : 'sample-field'}>
        <label htmlFor={`account-${key}`}>{label}</label>
        <input
          id={`account-${key}`}
          type={type}
          value={form[key]}
          onChange={(event) => set(key, event.target.value)}
          autoComplete={
            key === 'password'
              ? action === 'login'
                ? 'current-password'
                : 'new-password'
              : key === 'code'
                ? 'one-time-code'
                : 'off'
          }
          inputMode={key === 'code' ? 'numeric' : key === 'email' ? 'email' : undefined}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={invalid === key || undefined}
          aria-describedby={invalid === key ? 'account-error' : undefined}
          maxLength={length}
          readOnly={busy}
        />
        {key === 'password' && (
          <button type="button" aria-pressed={show} disabled={busy} onClick={() => setShow(!show)}>
            {show ? t.hide : t.show}
          </button>
        )}
      </div>
    );
  }
  return (
    <>
      <div className="sheet-head">
        <button type="button" aria-label={locale === 'th' ? 'ปิด' : 'Close'} onClick={back}>
          ×
        </button>
        <h2>{title}</h2>
      </div>
      <small>{copy.scope}</small>
      {action === 'login' && !finished && (
        <>
          {[t.google, t.apple, t.magic].map((label) => (
            <button key={label} type="button" className="outline" disabled>
              {label}
            </button>
          ))}
          <small>{copy.providers}</small>
        </>
      )}
      <div aria-live="polite">{notice && <p>{copy[notice.status]}</p>}</div>
      {finished ? (
        <button
          type="button"
          className="cta"
          onClick={() =>
            notice.status === 'signed_in' ? go(authReturnTo(notice.returnTo), true) : signIn()
          }
        >
          {notice.status === 'signed_in' ? sessionText[locale].proceed : t.login}
        </button>
      ) : (
        <form
          className="account-form"
          onSubmit={(event) => void send(event)}
          noValidate
          aria-busy={busy}
        >
          {action === 'register' && field('name', t.name, 'text', 80)}
          {field('email', t.email, 'email', 254)}
          {(action === 'confirm' || action === 'reset') && field('code', copy.emailCode, 'text', 6)}
          {(action === 'register' || action === 'login' || action === 'reset') &&
            field(
              'password',
              action === 'reset' ? copy.newPassword : t.password,
              show ? 'text' : 'password',
              72,
            )}
          {action === 'register' && (
            <>
              <details>
                <summary>{copy.terms}</summary>
                <p>{copy.termsBody}</p>
              </details>
              <label className="terms">
                <input
                  id="account-agreed"
                  type="checkbox"
                  checked={form.agreed}
                  disabled={busy}
                  aria-invalid={invalid === 'agreed' || undefined}
                  aria-describedby={invalid === 'agreed' ? 'account-error' : undefined}
                  onChange={(event) => set('agreed', event.target.checked)}
                />
                {copy.accept}
              </label>
            </>
          )}
          {action === 'login' && (
            <button
              type="button"
              className="forgot"
              disabled={busy}
              onClick={() => go(`/auth/recovery${suffix}`)}
            >
              {t.forgot}
            </button>
          )}
          {issue && (
            <p role="alert" id="account-error">
              {issue}
            </p>
          )}
          <button type="submit" className="cta" disabled={busy} data-auth="">
            {busy ? copy.waiting : action === 'recovery' ? copy.request : title}
          </button>
          {action === 'register' && (
            <button type="button" disabled={busy} onClick={() => move('confirm')}>
              {copy.enterConfirm}
            </button>
          )}
          {action === 'recovery' && (
            <button type="button" disabled={busy} onClick={() => move('reset')}>
              {copy.enterRecovery}
            </button>
          )}
          {(action === 'confirm' || action === 'reset') && (
            <button type="button" disabled={busy} onClick={() => move(initial)}>
              {copy.again}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={action === 'login' ? () => go(`/auth/sign-up${suffix}`) : signIn}
          >
            {action === 'login' ? t.signup : t.login}
          </button>
        </form>
      )}
      {!finished && (
        <button type="button" onClick={() => go('/', true)}>
          {t.guest}
        </button>
      )}
    </>
  );
}
