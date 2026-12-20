import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { parseProfile, profileInterests, type AccountProfile, type ProfileError } from '@muse/contracts';
import { profileText } from '@muse/design';
import { Label, Button, styles, useDisplay } from './Components';
import { useLocalSession } from './LocalSession';

export function Profile({ mode, accountId, go, apply }: {
  mode: 'profile' | 'interests' | 'settings'; accountId: string; go: (path: string) => void;
  apply: (profile: AccountProfile) => void;
}) {
  const { locale, colors } = useDisplay();
  const t = profileText[locale];
  const { profile: request } = useLocalSession();
  const [draft, setDraft] = useState<AccountProfile>();
  const [initial, setInitial] = useState<AccountProfile>();
  const [generation, setGeneration] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ProfileError>();
  const [saved, setSaved] = useState(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: an explicit reload repeats the same request.
  useEffect(() => {
    let active = true;
    void request(accountId).then((result) => {
      if (!active) return;
      if ('error' in result) setError(result.error);
      else { setDraft(result.profile); setInitial(result.profile); }
    });
    return () => { active = false; };
  }, [accountId, request, generation]);
  function reload() {
    setError(undefined); setDraft(undefined); setInitial(undefined); setSaved(false);
    setGeneration((value) => value + 1);
  }
  function edit<K extends keyof AccountProfile>(key: K, value: AccountProfile[K]) {
    setDraft((current) => current && ({ ...current, [key]: value }));
    setSaved(false);
    setError((current) => current === 'conflict' ? current : undefined);
  }
  const disabled = busy || error === 'conflict';
  async function save(skip = false) {
    if (!draft || disabled) return;
    const next = mode === 'interests'
      ? { ...draft, interests: skip ? initial?.interests ?? [] : draft.interests, onboardingComplete: true }
      : { ...draft, displayName: draft.displayName.trim(), handle: draft.handle.trim() };
    if (!parseProfile(next)) { setError('invalid_input'); return; }
    setBusy(true); setSaved(false); setError(undefined);
    const result = await request(accountId, next);
    setBusy(false);
    if ('error' in result) { setError(result.error); return; }
    setDraft(result.profile); setInitial(result.profile); setSaved(true);
    if (mode === 'settings') apply(result.profile);
    if (mode === 'interests') go('/');
  }
  const chip = (label: string, onPress: () => void, selected = false) => (
    <Pressable key={label} onPress={onPress} disabled={disabled} accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      style={{ minHeight: 44, padding: 12, borderRadius: 12, justifyContent: 'center',
        backgroundColor: selected ? colors.selected : colors.surface, opacity: disabled ? 0.6 : 1 }}>
      <Label style={{ color: selected ? colors.onSelected : colors.text }}>{label}</Label>
    </Pressable>
  );
  const field = (key: 'displayName' | 'handle' | 'bio', limit: number) => (
    <View style={{ gap: 6 }}>
      <Label>{t[key]}</Label>
      <TextInput accessibilityLabel={t[key]} value={draft?.[key] ?? ''} maxLength={limit}
        editable={!disabled} autoCapitalize={key === 'handle' ? 'none' : 'sentences'}
        multiline={key === 'bio'} onChangeText={(value) => edit(key, value.replace(/\r\n/g, '\n'))}
        style={{ borderColor: colors.controlBorder, borderWidth: 1, borderRadius: 8,
          padding: 12, color: colors.text, backgroundColor: colors.bg, minHeight: key === 'bio' ? 100 : 48 }} />
    </View>
  );
  return <View testID={`account-profile-${mode}`} style={{ gap: 12, padding: 16, borderRadius: 16, backgroundColor: colors.surface }}>
    <Label variant="Section">{mode === 'interests' ? t.interestTitle : mode === 'settings' ? t.settingsTitle : t.title}</Label>
    {!draft ? <Label>{error ? t[error] : t.loading}</Label> : <>
      {mode === 'profile' && <>
        {field('displayName', 80)}{field('handle', 32)}{field('bio', 500)}
        <Label variant="Caption">{t.hint}</Label><Label>{t.visibility}</Label>
        <View style={styles.row}>
          {(['private','public'] as const).map((choice) => chip(t[choice], () => edit('visibility', choice), choice === draft.visibility))}
        </View>
        <Label variant="Caption">{t.privacy}</Label>
      </>}
      {mode === 'interests' && <View style={styles.row}>
        {profileInterests.map((key) => chip(t[key], () => edit('interests', draft.interests.includes(key)
          ? draft.interests.filter((entry) => entry !== key) : [...draft.interests, key]), draft.interests.includes(key)))}
      </View>}
      {mode === 'settings' && <>
        <Label>{t.language}</Label><View style={styles.row}>{(['system','en','th'] as const).map((choice) => chip(t[choice], () => edit('locale', choice), choice === draft.locale))}</View>
        <Label>{t.theme}</Label><View style={styles.row}>{(['system','light','dark'] as const).map((choice) => chip(t[choice], () => edit('theme', choice), choice === draft.theme))}</View>
        {chip(t.alerts, () => edit('alerts', !draft.alerts), draft.alerts)}
        <Label variant="Caption">{t.alertsHint}</Label>
        <Label variant="Caption">{t.lifecycle}</Label>
      </>}
      <Button state={busy ? 'loading' : disabled ? 'disabled' : 'default'} onPress={() => void save()}>{busy ? t.saving : mode === 'interests' ? t.continue : t.save}</Button>
      <View style={styles.row}>
        {mode === 'interests' && !initial?.onboardingComplete && chip(t.skip, () => void save(true))}
        {mode === 'profile' && <>{chip(t.interests, () => go('/onboarding'))}{chip(t.settingsTitle, () => go('/settings'))}</>}
      </View>
    </>}
    {draft && error && <View accessibilityLiveRegion="polite"><Label style={{ color: colors.error }}>{t[error]}</Label></View>}
    {saved && <View accessibilityLiveRegion="polite"><Label style={{ color: colors.success }}>{t.saved}</Label></View>}
    {error && <Button state={busy ? 'disabled' : 'default'} onPress={reload}>{t.reload}</Button>}
  </View>;
}
