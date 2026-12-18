import { useRef, useState } from 'react';
import { AccessibilityInfo, TextInput, View } from 'react-native';
import {
  authReturnTo,
  localAuthFields,
  type AuthAction,
  type AuthError,
  type AuthSuccess,
  type LocalAuthField,
  type LocalAuthForm,
} from '@muse/contracts';
import { authText, localAccountText, sessionText } from '@muse/design';
import { Action, Label, styles, Toggle, useDisplay } from './Components';
import { useLocalSession } from './LocalSession';

const empty: LocalAuthForm = { email: '', name: '', password: '', code: '', agreed: false };

export function LocalAccount({
  initial,
  go,
  returnTo,
}: {
  initial: 'login' | 'register' | 'recovery';
  go: (path: string, replace?: boolean) => void;
  returnTo?: string;
}) {
  const { locale, colors } = useDisplay();
  const { submit } = useLocalSession();
  const t = authText(locale);
  const copy = localAccountText[locale];
  const [action, setAction] = useState<AuthAction>(initial);
  const [form, setForm] = useState(empty);
  const [show, setShow] = useState(false);
  const [terms, setTerms] = useState(false);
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
    setTerms(false);
    setForm((current) => ({ ...empty, email: current.email }));
  }
  async function send() {
    if (locked.current) return;
    const valid = localAuthFields(action, form, returnTo);
    if ('field' in valid) {
      setInvalid(valid.field);
      AccessibilityInfo.announceForAccessibility(
        valid.field === 'password' && action === 'login'
          ? copy.loginPassword
          : copy.fields[valid.field],
      );
      return;
    }
    locked.current = true;
    setBusy(true);
    setInvalid(undefined);
    setError(undefined);
    const result = await submit(action, valid.fields);
    setShow(false);
    setForm((current) => ({ ...current, password: '', code: '' }));
    locked.current = false;
    setBusy(false);
    if ('error' in result) {
      setError(result.error);
      AccessibilityInfo.announceForAccessibility(copy[result.error]);
      return;
    }
    if (result.status === 'confirmation_required') move('confirm');
    if (result.status === 'recovery_requested') move('reset');
    setNotice(result);
    AccessibilityInfo.announceForAccessibility(copy[result.status]);
  }
  function field(key: 'name' | 'email' | 'password' | 'code', label: string, maxLength: number) {
    return (
      <View
        style={{
          borderWidth: 1,
          borderColor: invalid === key ? colors.error : colors.controlBorder,
          borderRadius: 16,
          paddingHorizontal: 12,
          paddingTop: 8,
        }}
      >
        <Label variant="Caption">{label}</Label>
        <View style={[styles.row, { flexWrap: 'nowrap' }]}>
          <TextInput
            accessibilityLabel={label}
            accessibilityHint={invalid === key ? issue : undefined}
            value={form[key]}
            onChangeText={(value) => set(key, value)}
            editable={!busy}
            style={{ flex: 1, color: colors.text, minHeight: 48, fontSize: 16 }}
            maxLength={maxLength}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry={key === 'password' && !show}
            autoComplete={
              key === 'password'
                ? action === 'login'
                  ? 'current-password'
                  : 'new-password'
                : key === 'code'
                  ? 'one-time-code'
                  : 'off'
            }
            keyboardType={
              key === 'email' ? 'email-address' : key === 'code' ? 'number-pad' : 'default'
            }
          />
          {key === 'password' && (
            <Action
              text={show ? t.hide : t.show}
              selected={show}
              disabled={busy}
              onPress={() => setShow(!show)}
            />
          )}
        </View>
      </View>
    );
  }
  return (
    <>
      <Label variant="Section" style={{ textAlign: 'center' }}>
        {title}
      </Label>
      <Label variant="Caption" style={{ color: colors.muted }}>
        {copy.scope}
      </Label>
      {action === 'login' && !finished && (
        <>
          {[t.google, t.apple, t.magic].map((label) => (
            <Action key={label} disabled text={label} onPress={() => {}} />
          ))}
          <Label variant="Caption" style={{ color: colors.muted }}>
            {copy.providers}
          </Label>
        </>
      )}
      {notice && <Label>{copy[notice.status]}</Label>}
      {finished ? (
        <Action
          primary
          text={notice.status === 'signed_in' ? sessionText[locale].proceed : t.login}
          onPress={() =>
            notice.status === 'signed_in' ? go(authReturnTo(notice.returnTo), true) : signIn()
          }
        />
      ) : (
        <>
          {action === 'register' && field('name', t.name, 80)}
          {field('email', t.email, 254)}
          {(action === 'confirm' || action === 'reset') && field('code', copy.emailCode, 6)}
          {(action === 'register' || action === 'login' || action === 'reset') &&
            field('password', action === 'reset' ? copy.newPassword : t.password, 72)}
          {action === 'register' && (
            <>
              <Action
                text={copy.terms}
                disabled={busy}
                selected={terms}
                onPress={() => setTerms(!terms)}
              />
              {terms && <Label>{copy.termsBody}</Label>}
              <View style={[styles.row, { flexWrap: 'nowrap' }]}>
                <Toggle
                  kind="checkbox"
                  label={copy.accept}
                  value={form.agreed}
                  disabled={busy}
                  onChange={(value) => set('agreed', value)}
                />
                <Label style={{ flex: 1 }}>{copy.accept}</Label>
              </View>
            </>
          )}
          {action === 'login' && (
            <Action text={t.forgot} disabled={busy} onPress={() => go(`/auth/recovery${suffix}`)} />
          )}
          {issue && <Label style={{ color: colors.error }}>{issue}</Label>}
          <Action
            primary
            disabled={busy}
            text={busy ? copy.waiting : action === 'recovery' ? copy.request : title}
            onPress={() => void send()}
          />
          {action === 'register' && (
            <Action text={copy.enterConfirm} disabled={busy} onPress={() => move('confirm')} />
          )}
          {action === 'recovery' && (
            <Action text={copy.enterRecovery} disabled={busy} onPress={() => move('reset')} />
          )}
          {(action === 'confirm' || action === 'reset') && (
            <Action text={copy.again} disabled={busy} onPress={() => move(initial)} />
          )}
          <Action
            text={action === 'login' ? t.signup : t.login}
            disabled={busy}
            onPress={action === 'login' ? () => go(`/auth/sign-up${suffix}`) : signIn}
          />
          <Action text={t.guest} onPress={() => go('/', true)} />
        </>
      )}
    </>
  );
}
