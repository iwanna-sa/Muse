import { useState } from 'react';
import { View, TextInput } from 'react-native';
import {
  authText,
  collections,
  draftPath,
  editor,
  facets,
  filterPath,
  findDraft,
  fixtures,
  journeyCopy,
  navText,
  paths,
  preview,
  readFacet,
  type Idea,
  type Route,
  type Sheet,
} from '@muse/design';
import { Action } from './Screens';
import { useSession } from './Session';
import { Label, styles, useDisplay } from './Components';
import { Artwork } from './Artwork';

type Props = { go: (url: string) => void; width: number };
function Field({
  label,
  value,
  change,
  maxLength = 120,
}: {
  label: string;
  value: string;
  change: (s: string) => void;
  maxLength?: number;
}) {
  const { colors } = useDisplay();
  return (
    <View
      style={{
        paddingHorizontal: 12,
        paddingTop: 8,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.controlBorder,
      }}
    >
      <Label variant="Caption">{label}</Label>
      <TextInput
        accessibilityLabel={label}
        maxLength={maxLength}
        autoComplete="off"
        style={{ minHeight: 44, color: colors.text, fontSize: 16 }}
        value={value}
        onChangeText={change}
      />
    </View>
  );
}
export function ActionSheet({
  go,
  width,
  idea,
  start,
  close,
}: Props & { idea: Idea; start: Sheet; close: () => void }) {
  const { state, dispatch } = useSession();
  const { locale, colors } = useDisplay();
  const [step, setStep] = useState(start);
  const [name, setName] = useState('');
  const t = journeyCopy(locale),
    copy = navText[locale],
    auth = authText(locale);
  const mark = state.saved.find((m) => m.id === idea.id);
  function save(collection: string) {
    dispatch({ type: 'save', id: idea.id, collection });
    setStep('saved');
  }
  return (
    <View style={{ gap: 12 }}>
      <Label variant="Section">
        {step === 'template'
          ? t.preview
          : step === 'login'
            ? copy.memberOnly
            : step === 'auth'
              ? auth.login
              : step === 'new'
                ? t.fresh
                : step === 'saved'
                  ? copy.saved
                  : t.picker}
      </Label>
      <Label>{idea.title}</Label>
      {step === 'template' && (
        <>
          <Artwork item={idea} width={Math.min(width, 420)} />
          <Label>{t.source}</Label>
        </>
      )}
      {step === 'login' && (
        <>
          <Label>{t.session}</Label>
          <Action primary text={t.login} onPress={() => setStep('auth')} />
        </>
      )}
      {step === 'auth' && (
        <>
          <Label style={{ color: colors.muted }}>{auth.sample}</Label>
          <Label>nara@example.test</Label>
          <Action
            primary
            text={t.auth}
            onPress={() => {
              dispatch({ type: 'role', role: 'member' });
              setStep('select');
            }}
          />
        </>
      )}
      {step === 'select' && (
        <>
          {collections(state).map((c) => (
            <Action key={c} text={c} selected={mark?.collection === c} onPress={() => save(c)} />
          ))}
          <Action primary text={t.fresh} onPress={() => setStep('new')} />
          {mark && (
            <Action
              text={t.remove}
              onPress={() => {
                dispatch({ type: 'remove', id: idea.id });
                close();
              }}
            />
          )}
        </>
      )}
      {step === 'new' && (
        <>
          <Field label={t.name} value={name} maxLength={60} change={setName} />
          <Action primary text={t.confirm} disabled={!name.trim()} onPress={() => save(name)} />
          <Action text={t.back} onPress={() => setStep('select')} />
        </>
      )}
      {step === 'saved' && (
        <>
          <Label>
            {t.saved} · {mark?.collection}
          </Label>
          <Action
            primary
            text={t.library}
            onPress={() => {
              close();
              go(paths.library);
            }}
          />
        </>
      )}
    </View>
  );
}
export function Product({
  go,
  width,
  route,
  url,
  show,
}: { route: Route; url: string; show: (idea: Idea, step: Sheet) => void } & Props) {
  const { state, dispatch } = useSession();
  const { locale, colors } = useDisplay();
  const t = journeyCopy(locale),
    copy = navText[locale];
  const { name, item } = route;
  const kind = editor(name) ? name : undefined;
  const draft = kind ? findDraft(state, url, kind) : undefined;
  const form = preview(route.screen?.id ?? '', locale, name);
  const [values, setValues] = useState(
    () => draft?.fields ?? form.fields?.map((pair) => pair[1]) ?? [],
  );
  const [open, setOpen] = useState(false);
  const applied = readFacet(url);
  const [choice, setChoice] = useState(applied);
  if (name === 'library')
    return (
      <View style={styles.row}>
        <Action text={`${t.drafts} · ${state.drafts.length}`} onPress={() => go('/drafts')} />
        <Action text={copy.project} onPress={() => go(paths.project)} />
        <Action
          text={locale === 'th' ? 'คอลเลกชัน' : 'Collections'}
          onPress={() => go('/collections/quiet')}
        />
        {state.saved.length === 0 && <Label>{copy.empty}</Label>}
      </View>
    );
  if (item?.kind === 'template')
    return (
      <View style={{ gap: 8 }}>
        <Action primary text={t.preview} onPress={() => show(item, 'template')} />
        <Label variant="Caption">{t.source}</Label>
      </View>
    );
  if (name === 'results')
    return (
      <View style={{ gap: 8 }}>
        <View style={styles.row}>
          <Action text={`${t.filters} · ${copy[applied]}`} onPress={() => setOpen(!open)} />
          <Action
            text={t.reset}
            onPress={() => {
              setChoice('all');
              setOpen(false);
              go(filterPath(route.query, 'all'));
            }}
          />
        </View>
        {open && (
          <View style={styles.row}>
            {facets.map((f) => (
              <Action text={copy[f]} key={f} selected={choice === f} onPress={() => setChoice(f)} />
            ))}
            <Action
              primary
              text={t.apply}
              onPress={() => {
                go(filterPath(route.query, choice));
                setOpen(false);
              }}
            />
          </View>
        )}
      </View>
    );
  if (kind) {
    if (url.includes('draft=') && !draft) return <Label>{t.missing}</Label>;
    const image = fixtures.find((i) => i.kind === kind);
    return (
      <View style={{ gap: 12 }}>
        <Label variant="Section">{form.title}</Label>
        <Label variant="Caption">{t.session}</Label>
        {form.fields?.map(([label], i) => (
          <Field
            label={label}
            key={label}
            value={values[i] ?? ''}
            change={(v) => setValues(values.map((value, j) => (j === i ? v : value)))}
          />
        ))}
        {!values[0]?.trim() && <Label style={{ color: colors.error }}>{t.required}</Label>}
        <Action
          primary
          text={t.draft}
          disabled={!values[0]?.trim()}
          onPress={() => {
            dispatch({ type: 'draft', fields: values, id: draft?.id, kind });
            go('/drafts');
          }}
        />
        {image && <Artwork item={image} width={Math.min(width, 420)} />}
        <Label>{values[0]}</Label>
        <Label>{values[1]}</Label>
      </View>
    );
  }
  return (
    <View style={{ gap: 12 }}>
      <Label variant="Section">{t.drafts}</Label>
      <Label variant="Caption">{t.session}</Label>
      {!state.drafts.length && <Label>{t.empty}</Label>}
      {state.drafts.map((d) => (
        <View
          key={d.id}
          style={{ gap: 8, padding: 16, borderRadius: 16, backgroundColor: colors.surface }}
        >
          <Label variant="Caption">{copy[d.kind]}</Label>
          <Label variant="Section">{d.fields[0]}</Label>
          <Label>{d.fields[1]}</Label>
          <Action text={t.edit} onPress={() => go(draftPath(d))} />
        </View>
      ))}
      <Action primary text={copy.create} onPress={() => go(paths.create)} />
    </View>
  );
}
