'use client';

import { product } from '@muse/contracts';
import {
  buttonStates,
  copy,
  fieldStates,
  parsePreferences,
  savePreference,
  themes,
  type Preferences,
  type Labels,
} from '@muse/design';
import { useLayoutEffect, useState } from 'react';
import { Button, Card, ConfirmDialog, EmailInput, Skeleton, Toggle } from '../../ui/Components';

function Preview({ scheme, t }: { scheme: 'light' | 'dark' | 'current'; t: Labels }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <section data-preview={scheme} className="preview">
      <h2>{scheme === 'current' ? t.buttons : t[scheme]}</h2>
      <div className="buttons">
        {buttonStates.map((state) => (
          <div key={state}>
            <span className="caption">{t[state]}</span>
            <Button state={state} t={t} onClick={() => setOpen(true)} />
          </div>
        ))}
      </div>
      <h3>{t.fields}</h3>
      <div className="fields">
        {fieldStates.map((state) => (
          <EmailInput key={state} state={state} t={t} />
        ))}
      </div>
      <h3>{t.selection}</h3>
      <div className="selection">
        {(['switch', 'checkbox'] as const).map((kind) => (
          <div key={kind}>
            <span className="caption">{kind === 'switch' ? t.switches : t.checks}</span>
            {[false, true].map((initial) => (
              <Toggle
                key={String(initial)}
                kind={kind}
                initial={initial}
                label={`${initial ? t.second : t.first} · ${kind === 'switch' ? t.switches : t.checks}`}
              />
            ))}
          </div>
        ))}
      </div>
      <h3>{t.card}</h3>
      <div className="cards">
        <Card>
          <div aria-hidden="true" className="art">
            <i />
            <i />
            <i />
            <i />
          </div>
          <strong>{t.sample}</strong>
          <span className="caption">{t.description}</span>
          <Button
            state={saved ? 'saved' : 'default'}
            t={t}
            onClick={() => (saved ? setSaved(false) : setOpen(true))}
          >
            {saved ? t.remove : t.open}
          </Button>
        </Card>
        <Skeleton label={t.loading} />
      </div>
      <ConfirmDialog
        open={open}
        close={() => setOpen(false)}
        confirm={() => {
          setOpen(false);
          setSaved(true);
        }}
        t={t}
      />
    </section>
  );
}

export default function Gallery() {
  const [prefs, setPrefs] = useState<Preferences>({ theme: 'system', locale: 'en' });
  const [compare, setCompare] = useState(false);
  const t = copy[prefs.locale];
  useLayoutEffect(() => {
    const root = document.documentElement;
    setPrefs(parsePreferences(root.dataset.theme, root.lang));
  }, []);
  function select<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    const root = document.documentElement;
    if (key === 'theme') root.dataset.theme = value;
    else root.lang = value;
    setPrefs((previous) => ({ ...previous, [key]: value }));
    void savePreference((k, v) => localStorage.setItem(k, v), key, value);
  }
  return (
    <main lang={prefs.locale}>
      <header>
        <div className="brand">
          <a href="/">
            <h1>{product}</h1>
          </a>
          <span>{t.gallery}</span>
        </div>
        <div className="controls">
          <fieldset aria-label={t.theme}>
            {themes.map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={prefs.theme === mode}
                onClick={() => select('theme', mode)}
              >
                {t[mode]}
              </button>
            ))}
          </fieldset>
          <fieldset aria-label={t.language}>
            {(['en', 'th'] as const).map((locale) => (
              <button
                key={locale}
                type="button"
                aria-pressed={prefs.locale === locale}
                onClick={() => select('locale', locale)}
              >
                {locale.toUpperCase()}
              </button>
            ))}
          </fieldset>
          <button
            className="compare"
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            <span aria-hidden="true" />
            {t.compare}
          </button>
        </div>
      </header>
      <div className={compare ? 'panels split' : 'panels'}>
        {compare ? (
          <>
            <Preview scheme="light" t={t} />
            <Preview scheme="dark" t={t} />
          </>
        ) : (
          <Preview scheme="current" t={t} />
        )}
      </div>
    </main>
  );
}
