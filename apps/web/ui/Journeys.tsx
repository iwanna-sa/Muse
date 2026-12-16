import { useState, type Dispatch } from 'react';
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
  type Journey,
  type JourneyEvent,
  type Locale,
  type Route,
  type Sheet,
} from '@muse/design';
import { Art } from './Screens';
import '../app/journeys.css';
type Props = {
  state: Journey;
  dispatch: Dispatch<JourneyEvent>;
  locale: Locale;
  go: (url: string) => void;
};
export function ActionSheet({
  state,
  dispatch,
  locale,
  go,
  idea,
  start,
  close,
}: Props & { idea: Idea; start: Sheet; close: () => void }) {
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
    <div className="journey" data-step={step}>
      <h3 id="roles">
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
      </h3>
      <strong>{idea.title}</strong>
      {step === 'template' && (
        <>
          <Art item={idea} />
          <p>{t.source}</p>
          <button type="button" className="chip" data-close-preview="" onClick={close}>
            {copy.close}
          </button>
        </>
      )}
      {step === 'login' && (
        <>
          <p>{t.session}</p>
          <button type="button" className="cta" data-login="" onClick={() => setStep('auth')}>
            {t.login}
          </button>
        </>
      )}
      {step === 'auth' && (
        <>
          <p>{auth.sample}</p>
          <div className="record">nara@example.test</div>
          <button
            type="button"
            className="cta"
            data-auth=""
            onClick={() => {
              dispatch({ type: 'role', role: 'member' });
              setStep('select');
            }}
          >
            {t.auth}
          </button>
        </>
      )}
      {step === 'select' && (
        <>
          {collections(state).map((c) => (
            <button
              type="button"
              data-collection={c}
              key={c}
              className="chip"
              aria-pressed={mark?.collection === c}
              onClick={() => save(c)}
            >
              {mark?.collection === c ? '✓ ' : ''}
              {c}
            </button>
          ))}
          <button type="button" className="cta" data-new="" onClick={() => setStep('new')}>
            {t.fresh}
          </button>
          {mark && (
            <button
              type="button"
              data-remove=""
              onClick={() => {
                dispatch({ type: 'remove', id: idea.id });
                close();
              }}
            >
              {t.remove}
            </button>
          )}
        </>
      )}
      {step === 'new' && (
        <>
          <label className="sample-field">
            {t.name}
            <input
              data-name=""
              autoComplete="off"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="cta"
            data-confirm=""
            disabled={!name.trim()}
            onClick={() => save(name)}
          >
            {t.confirm}
          </button>
          <button type="button" onClick={() => setStep('select')}>
            {t.back}
          </button>
        </>
      )}
      {step === 'saved' && (
        <>
          <output>
            {t.saved} · {mark?.collection}
          </output>
          <button
            type="button"
            className="cta"
            data-library=""
            onClick={() => {
              go(paths.library);
              close();
            }}
          >
            {t.library}
          </button>
        </>
      )}
    </div>
  );
}
export function Product({
  state,
  dispatch,
  locale,
  go,
  route,
  url,
  show,
}: { route: Route; url: string; show: (idea: Idea, step: Sheet) => void } & Props) {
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
      <div className="pills">
        <button type="button" onClick={() => go('/drafts')}>
          {t.drafts} · {state.drafts.length}
        </button>
        <button type="button" onClick={() => go(paths.project)}>
          {copy.project}
        </button>
        <button type="button" onClick={() => go('/collections/quiet')}>
          {locale === 'th' ? 'คอลเลกชัน' : 'Collections'}
        </button>
        {state.saved.length === 0 && <p>{copy.empty}</p>}
      </div>
    );
  if (item?.kind === 'template')
    return (
      <div className="pills">
        <button type="button" data-preview-template="" onClick={() => show(item, 'template')}>
          {t.preview}
        </button>
        <small>{t.source}</small>
      </div>
    );
  if (name === 'results')
    return (
      <div className="journey">
        <div className="pills">
          <button type="button" data-filters="" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t.filters} · {copy[applied]}
          </button>
          <button
            type="button"
            data-reset=""
            onClick={() => {
              setChoice('all');
              setOpen(false);
              go(filterPath(route.query, 'all'));
            }}
          >
            {t.reset}
          </button>
        </div>
        {open && (
          <div className="pills">
            {facets.map((f) => (
              <button
                type="button"
                key={f}
                data-choice={f}
                aria-pressed={choice === f}
                onClick={() => setChoice(f)}
              >
                {copy[f]}
              </button>
            ))}
            <button
              type="button"
              className="cta"
              data-apply=""
              onClick={() => {
                go(filterPath(route.query, choice));
                setOpen(false);
              }}
            >
              {t.apply}
            </button>
          </div>
        )}
      </div>
    );
  if (kind) {
    if (url.includes('draft=') && !draft) return <p>{t.missing}</p>;
    return (
      <div className="blocks illustrated">
        <div className="journey">
          <h3>{form.title}</h3>
          <small>{t.session}</small>
          {form.fields?.map(([label], i) => (
            <label key={label} className="sample-field">
              {label}
              <input
                data-title={i === 0 ? '' : undefined}
                autoComplete="off"
                maxLength={120}
                value={values[i] ?? ''}
                onChange={(e) => setValues(values.map((v, j) => (j === i ? e.target.value : v)))}
              />
            </label>
          ))}
          {!values[0]?.trim() && <output>{t.required}</output>}
          <button
            type="button"
            className="cta"
            data-draft=""
            disabled={!values[0]?.trim()}
            onClick={() => {
              dispatch({ type: 'draft', fields: values, id: draft?.id, kind });
              go('/drafts');
            }}
          >
            {t.draft}
          </button>
        </div>
        <div className="draft-art">
          {fixtures
            .filter((i) => i.kind === kind)
            .slice(0, 1)
            .map((i) => (
              <Art key={i.id} item={i} />
            ))}
          <strong>{values[0]}</strong>
          <p>{values[1]}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="journey">
      <h3>{t.drafts}</h3>
      <small>{t.session}</small>
      {!state.drafts.length && <p>{t.empty}</p>}
      {state.drafts.map((d) => (
        <div key={d.id} className="record">
          <small>{copy[d.kind]}</small>
          <h3>{d.fields[0]}</h3>
          <p>{d.fields[1]}</p>
          <button type="button" className="chip" data-edit={d.id} onClick={() => go(draftPath(d))}>
            {t.edit}
          </button>
        </div>
      ))}
      <button type="button" className="cta" onClick={() => go(paths.create)}>
        {copy.create}
      </button>
    </div>
  );
}
