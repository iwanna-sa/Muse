import { LocalAccount } from './LocalAccount';
import { useState } from 'react';
import {
  demoPath,
  groups,
  authText,
  preview,
  stageName,
  fixtures,
  samplePath,
  type Idea,
  type Screen,
  type Locale,
} from '@muse/design';
import '../app/screens.css';
export function Art({ item }: { item: Idea }) {
  // Only local static fixture artwork is encoded, never the search query or a remote URL.
  return (
    <span
      aria-hidden="true"
      className="artwork"
      style={{
        aspectRatio: `250/${item.height}`,
        backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(item.svg)}")`,
      }}
    />
  );
}
type Props = { locale: Locale; go: (path: string) => void };
type PageProps = Props & { screen: Screen; review: boolean; variant?: string };
export function Directory({
  locale,
  go,
  filter,
  setFilter,
}: Props & { filter: string; setFilter: (value: string) => void }) {
  const sections = groups('web', filter);
  const placeholder = locale === 'th' ? 'ค้นหาด้วยรหัสหรือชื่อหน้าจอ' : 'Find a screen by ID or name';
  return (
    <>
      <div className="directory-tools">
        <input
          type="search"
          data-filter=""
          maxLength={80}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          aria-label={placeholder}
          placeholder={placeholder}
        />
        <output>{sections.reduce((sum, s) => sum + s.entries.length, 0)} / 53</output>
      </div>
      {sections.length === 0 && <p>{locale === 'th' ? 'ไม่พบหน้าจอ' : 'No matching screens'}</p>}
      {sections.map((section) => (
        <section className="directory-group" key={section.en}>
          <h3>{section[locale]}</h3>
          <div className="directory">
            {section.entries.map((screen) => (
              <a
                key={screen.id}
                data-entry={screen.id}
                href={demoPath(screen.id)}
                onClick={(e) => {
                  if (!e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
                    e.preventDefault();
                    go(demoPath(screen.id));
                  }
                }}
              >
                <small>
                  {screen.id} · {stageName(screen, locale)}
                </small>
                <strong>{screen[locale]}</strong>
              </a>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
function Gallery({ indices }: { indices: number[] }) {
  const [zoom, setZoom] = useState<number>();
  const slides = Array.from(new Set(indices));
  return (
    <div className="samples">
      {indices.map((index, i) => {
        const item = fixtures[index];
        return (
          item && (
            <button
              type="button"
              key={i === 0 ? 'first' : item.id}
              aria-label={item.title}
              aria-pressed={zoom === index}
              onClick={() => setZoom(zoom === index ? undefined : index)}
            >
              <Art item={item} />
            </button>
          )
        );
      })}
      {zoom !== undefined && slides.includes(zoom) && fixtures[zoom] && (
        <button
          type="button"
          className="enlarged"
          aria-label={fixtures[zoom].title}
          onClick={() => setZoom(undefined)}
        >
          <Art item={fixtures[zoom]} />
        </button>
      )}
    </div>
  );
}
export function Blocks({ variant, locale, go, screen, review }: PageProps) {
  const data = preview(screen.id, locale, variant);
  const [done, setDone] = useState(false);
  const [checked, setChecked] = useState<number[]>([]);
  const [values, setValues] = useState<Record<number, string>>({});
  const th = locale === 'th';
  if (!Object.keys(data).length) return null;
  return (
    <section className={`blocks${data.art ? ' illustrated' : ''}`}>
      <div className="story">
        {data.title && <h3>{data.title}</h3>}
        {data.note && <p>{data.note}</p>}
        {data.rows?.map((row) => (
          <p className="record" key={row}>
            {row}
          </p>
        ))}
        {data.palette && (
          <div className="palette-strip">
            {['#F6F6F3', '#294D37', '#E6EEDC', '#DD5C3E', '#33332E'].map((color) => (
              <span key={color} title={color} style={{ backgroundColor: color }} />
            ))}
          </div>
        )}
        {data.fields?.map(([label, value], i) => (
          <label className="sample-field" key={label}>
            {label}
            <input
              maxLength={100}
              autoComplete="off"
              value={values[i] ?? value}
              onChange={(e) => {
                setValues({ ...values, [i]: e.target.value });
                setDone(false);
              }}
            />
          </label>
        ))}
        {data.choices && (
          <div className="pills">
            {data.choices.map((label, i) => (
              <button
                type="button"
                key={label}
                aria-pressed={checked.includes(i)}
                onClick={() => {
                  setChecked(
                    checked.includes(i) ? checked.filter((x) => x !== i) : [...checked, i],
                  );
                  setDone(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {data.actions && (
          <div className="pills">
            {data.actions.map(([label, to]) => (
              <button
                key={label}
                type="button"
                onClick={() => go(review ? demoPath(to) : samplePath(to))}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {data.primary && (
          <button type="button" className="cta" aria-pressed={done} onClick={() => setDone(!done)}>
            {done ? '✓ ' : ''}
            {data.primary}
          </button>
        )}
        {done && (
          <output>
            {th ? 'ตัวอย่างเท่านั้น · ไม่ได้ส่งข้อมูล' : 'Preview only · No data sent'}{' '}
            {Object.values(values).join(' · ')}
          </output>
        )}
      </div>
      {data.art && <Gallery indices={data.art} />}
    </section>
  );
}
export function Auth({
  locale,
  screen,
  go,
  review,
  back,
  signIn,
  localAccounts,
  returnTo,
  onSessionChange,
}: PageProps & { back: () => void; signIn: () => void; localAccounts: boolean; returnTo?: string; onSessionChange: () => void }) {
  const t = authText(locale);
  const { id } = screen;
  const welcome = id === 'S01',
    login = id === 'S02',
    signup = id === 'S03',
    recovery = id === 'S04';
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [sent, setSent] = useState(false);
  const to = (id: string) => go(review ? demoPath(id) : samplePath(id));
  const enter = () => (review ? to('S05') : signIn());
  return (
    <div className={welcome ? 'auth welcome' : 'auth'}>
      <div className="collage">
        {[0, 1, 4, 7, 3].map((i) => fixtures[i] && <Art key={fixtures[i].id} item={fixtures[i]} />)}
      </div>
      <div className="sheet">
        {welcome ? (
          <>
            <strong>muse.</strong>
            <h2>{t.tag}</h2>
            <button type="button" className="cta" onClick={() => to('S03')}>
              {t.signup}
            </button>
            <button type="button" className="chip" onClick={() => to('S02')}>
              {t.login}
            </button>
            {!localAccounts && <small>{t.terms}</small>}
            <button type="button" onClick={() => to('S06')}>
              {t.guest}
            </button>
          </>
        ) : localAccounts ? (
          <LocalAccount initial={login ? 'login' : signup ? 'register' : 'recovery'} locale={locale}
            go={go} back={back} returnTo={returnTo} onSessionChange={onSessionChange} />
        ) : (
          <>
            <div className="sheet-head">
              <button type="button" aria-label={locale === 'th' ? 'ปิด' : 'Close'} onClick={back}>
                ×
              </button>
              <h2>{login ? t.login : signup ? t.signup : t.forgot}</h2>
            </div>
            {login && (
              <>
                <button type="button" className="outline" onClick={enter}>
                  {t.google}
                </button>
                <button type="button" className="outline" onClick={enter}>
                  {t.apple}
                </button>
                <button type="button" className="outline" onClick={() => to('S04')}>
                  {t.magic}
                </button>
                <small>{t.or}</small>
              </>
            )}
            {signup && (
              <div className="sample-field">
                {t.name}
                <span>Nara Studio</span>
              </div>
            )}
            <div className="sample-field">
              {t.email}
              <span>nara@example.test</span>
            </div>
            {!recovery && (
              <div className="sample-field">
                {t.password}
                <span>{show ? 'muse-demo' : '•••••••••'}</span>
                <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>
                  {show ? t.hide : t.show}
                </button>
              </div>
            )}
            {signup && (
              <label className="terms">
                <input type="checkbox" checked={agree} onChange={() => setAgree(!agree)} />
                {t.consent}
              </label>
            )}
            {login && (
              <button type="button" className="forgot" onClick={() => to('S04')}>
                {t.forgot}
              </button>
            )}
            <button
              type="button"
              data-auth=""
              disabled={signup && !agree}
              className="cta"
              onClick={() => (recovery ? setSent(true) : enter())}
            >
              {login ? t.login : signup ? t.signup : t.send}
            </button>
            <output>
              <small>{sent ? t.sent : t.sample}</small>
            </output>
            <small>{t.terms}</small>
            <button type="button" onClick={() => to(login ? 'S03' : 'S02')}>
              {login ? t.signup : t.login}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
