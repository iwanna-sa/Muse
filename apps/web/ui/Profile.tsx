'use client';

import { useEffect, useState } from 'react';
import { parseProfile, profileInterests, type AccountProfile, type ProfileError } from '@muse/contracts';
import { profileText, type Locale } from '@muse/design';
import { requestWebProfile } from './WebSession';

type Mode = 'profile' | 'interests' | 'settings';
export function Profile({ locale, mode, accountId, go, apply }: {
  locale: Locale; mode: Mode; accountId: string; go: (path: string) => void;
  apply: (profile: AccountProfile) => void;
}) {
  const t = profileText[locale];
  const [draft, setDraft] = useState<AccountProfile>();
  const [initial, setInitial] = useState<AccountProfile>();
  const [generation, setGeneration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ProfileError>();
  const [saved, setSaved] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: an explicit reload repeats the same request.
  useEffect(() => {
    let active = true;
    void requestWebProfile(accountId)().then((result) => {
      if (!active) return;
      if ('error' in result) setError(result.error);
      else {
        setDraft(result.profile);
        setInitial(result.profile);
      }
    });
    return () => { active = false; };
  }, [accountId, generation]);
  function reload() {
    setError(undefined); setSaved(false); setDraft(undefined); setInitial(undefined);
    setGeneration((value) => value + 1);
  }
  function edit<K extends keyof AccountProfile>(key: K, value: AccountProfile[K]) {
    setDraft((current) => current && ({ ...current, [key]: value }));
    setSaved(false);
    setError((current) => current === 'conflict' ? current : undefined);
  }
  async function save(skip = false) {
    if (!draft || busy || error === 'conflict') return;
    const next = mode === 'interests'
      ? { ...draft, interests: skip ? initial?.interests ?? [] : draft.interests, onboardingComplete: true }
      : { ...draft, displayName: draft.displayName.trim(), handle: draft.handle.trim() };
    if (!parseProfile(next)) { setError('invalid_input'); return; }
    setBusy(true); setSaved(false); setError(undefined);
    const result = await requestWebProfile(accountId)(next);
    setBusy(false);
    if ('error' in result) { setError(result.error); return; }
    setDraft(result.profile); setInitial(result.profile); setSaved(true);
    if (mode === 'settings') apply(result.profile);
    if (mode === 'interests') go('/');
  }
  return <section className="account-profile notice" aria-label={t.title} data-account-profile={mode}>
    <h3>{mode === 'interests' ? t.interestTitle : mode === 'settings' ? t.settingsTitle : t.title}</h3>
    {!draft ? <output>{error ? t[error] : t.loading}</output> :
      <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <fieldset disabled={busy || error === 'conflict'}>
          {mode === 'profile' && <>
            <label>{t.displayName}<input value={draft.displayName} maxLength={80} onChange={(e) => edit('displayName', e.target.value)} /></label>
            <label>{t.handle}<input value={draft.handle} maxLength={32} autoCapitalize="none" onChange={(e) => edit('handle', e.target.value)} /></label>
            <label>{t.bio}<textarea rows={4} maxLength={500} value={draft.bio} onChange={(e) => edit('bio', e.target.value)} /></label>
            <p>{t.hint}</p>
            <label>{t.visibility}<select value={draft.visibility} onChange={(e) => edit('visibility', e.target.value === 'public' ? 'public' : 'private')}>
              <option value="private">{t.private}</option><option value="public">{t.public}</option>
            </select></label>
            <p>{t.privacy}</p>
          </>}
          {mode === 'interests' && <div className="pills">
            {profileInterests.map((key) => <button type="button" key={key} aria-pressed={draft.interests.includes(key)}
              onClick={() => edit('interests', draft.interests.includes(key) ? draft.interests.filter((entry) => entry !== key) : [...draft.interests, key])}>{t[key]}</button>)}
          </div>}
          {mode === 'settings' && <>
            <label>{t.language}<select value={draft.locale} onChange={(e) => edit('locale', e.target.value === 'th' ? 'th' : e.target.value === 'en' ? 'en' : 'system')}>
              <option value="system">{t.system}</option><option value="en">{t.en}</option><option value="th">{t.th}</option>
            </select></label>
            <label>{t.theme}<select value={draft.theme} onChange={(e) => edit('theme', e.target.value === 'light' ? 'light' : e.target.value === 'dark' ? 'dark' : 'system')}>
              <option value="system">{t.system}</option><option value="light">{t.light}</option><option value="dark">{t.dark}</option>
            </select></label>
            <label className="profile-check"><input type="checkbox" checked={draft.alerts} onChange={(e) => edit('alerts', e.target.checked)} /> {t.alerts}</label>
            <p>{t.alertsHint}</p>
            <p>{t.lifecycle}</p>
          </>}
          <div className="pills">
            <button type="submit" className="cta">{busy ? t.saving : mode === 'interests' ? t.continue : t.save}</button>
            {mode === 'interests' && !initial?.onboardingComplete && <button type="button" onClick={() => void save(true)}>{t.skip}</button>}
            {mode === 'profile' && <>
              <button type="button" onClick={() => go('/onboarding')}>{t.interests}</button>
              <button type="button" onClick={() => go('/settings')}>{t.settingsTitle}</button>
            </>}
          </div>
        </fieldset>
      </form>}
    {draft && error && <p role="alert">{t[error]}</p>}
    {saved && <output>{t.saved}</output>}
    {error && <button type="button" onClick={reload} disabled={busy}>{t.reload}</button>}
  </section>;
}
