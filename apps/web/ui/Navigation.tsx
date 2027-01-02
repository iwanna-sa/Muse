'use client';

import { ActionSheet, Product } from './Journeys';
import { requestWebProfile, useWebSession } from './WebSession';
import {discoverSearchPath, type DiscoverPlatform} from '@muse/contracts';
import { Published } from './Published';
import { IdeaEditor } from './IdeaEditor';
import { Profile } from './Profile';
import { authReturnTo } from '@muse/contracts';
import {
  initial as initialSession,
  journey,
  authText,
  localAccountText,
  sessionText,
  journeyCopy,
  readFacet,
  filtered,
  isInteractive,
  defaultCollection,
  type Sheet,
} from '@muse/design';
import {
  useReducer,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  access,
  account,
  categories,
  columns,
  copy,
  createKinds,
  detail,
  fallback,
  feed,
  icons,
  navText,
  parsePreferences,
  partition,
  paths,
  rail,
  resolveRoute,
  results,
  roles,
  savePreference,
  tabs,
  themes,
  visibleItems,
  type Destination,
  type Idea,
  type Preferences,
  type Role,
} from '@muse/design';

import { Art, Directory, Auth, Blocks } from './Screens';
import { stageName } from '@muse/design';
function Icon({ name, filled = false }: { name: keyof typeof icons; filled?: boolean }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
function useLocation(initial: string) {
  const [url, setUrl] = useState(initial);
  const positions = useRef(new Map<string, number>());
  const current = useRef(initial);
  const restore = useRef(0);
  useLayoutEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    function pop() {
      positions.current.set(current.current, window.scrollY);
      const to = location.pathname + location.search;
      current.current = to;
      restore.current = positions.current.get(to) ?? 0;
      setUrl(to);
    }
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      history.scrollRestoration = previous;
    };
  }, []);
  useLayoutEffect(() => {
    if (url === current.current) window.scrollTo(0, restore.current);
  }, [url]);
  const go = useCallback((to: string, replace = false) => {
    if (to === current.current) return;
    positions.current.set(current.current, window.scrollY);
    if (replace || history.state?.panel) history.replaceState({ muse: !replace }, '', to);
    else history.pushState({ muse: true }, '', to);
    current.current = to;
    restore.current = positions.current.get(to) ?? 0;
    setUrl(to);
  }, []);
  const back = useCallback(() => {
    if (history.state?.muse) history.back();
    else go(fallback(resolveRoute(url)), true);
  }, [go, url]);
  return { url, go, back };
}

export default function Navigation({ initial, localAccounts = false, publishedEnabled = false }: { initial: string; localAccounts?: boolean; publishedEnabled?: boolean }) {
  const { url, go, back } = useLocation(initial);
  const publishedId = /^\/published\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(url)?.[1];
  const route = resolveRoute(url);
  const { name, item, screen, review } = route;
  const auth = screen && screen.id <= 'S04';
  const index = name === 'directory';
  const isolated =
    index || auth || review || screen?.stage === 'future' || screen?.stage === 'proposed';
  const [prefs, setPrefs] = useState<Preferences>({ locale: 'en', theme: 'system' });
  const [state, dispatch] = useReducer(journey, initialSession);
  const { role } = state;
  const saved = state.saved.map((m) => m.id);
  const [pending, setPending] = useState<{ idea: Idea; step: Sheet }>();
  const [intent, setIntent] = useState<{ path: string; deadline: number }>();
  const [showPicker, setShowPicker] = useState(false);
  const [width, setWidth] = useState(1440);
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState(route.query);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const t = navText[prefs.locale];
  const mode = copy[prefs.locale];
  const live = localAccounts && !review && !index;
  const localAccount = live && Boolean(auth);
  const { session, reload, logout, hasHandle, pending: ending } = useWebSession(live);
  const signedIn = 'status' in session && session.status === 'authenticated' && !ending;
  const labels = sessionText[prefs.locale];
  const profileMode = live && (screen?.id === 'S05' ? 'interests' : screen?.id === 'S32' ? 'profile' : screen?.id === 'S34' ? 'settings' : undefined);
  const ideaEditor = live && name === 'idea';
  const creation = live && name === 'create';
  const guard = signedIn && (profileMode || ideaEditor || creation) ? 'allow' : access(route, live ? 'guest' : role, 'web');
  const signedAccount = signedIn && 'accountId' in session ? session.accountId : undefined;
  useEffect(() => {
    if (!live || !signedAccount || url !== '/' || intent) return;
    let current = true;
    void requestWebProfile(signedAccount)().then((result) => {
      if (current && 'status' in result && !result.profile.onboardingComplete) go('/onboarding', true);
    });
    return () => { current = false; };
  }, [live, signedAccount, url, intent, go]);

  const resume = signedIn && intent && intent.deadline > Date.now() && item &&
    detail(item) === intent.path && authReturnTo(intent.path) === intent.path;
  useEffect(() => {
    if (!auth && intent && url !== intent.path) setIntent(undefined);
    setShowPicker(false);
  }, [url, auth, intent]);
  const requestedPlatform = new URLSearchParams(url.split('?')[1] ?? '').get('platform');
  const platformFilter: DiscoverPlatform = requestedPlatform==='mobile'||requestedPlatform==='web' ? requestedPlatform : 'all';
  const publicPage = live && publishedEnabled && (['home','results','search'].includes(name) || Boolean(publishedId));
  const activeFeed = feed.some((x) => x === name);
  const compact = width < 600;
  useLayoutEffect(() => {
    const root = document.documentElement;
    setPrefs(parsePreferences(root.dataset.theme, root.lang));
    const resize = () => setWidth(window.innerWidth);
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);
  useEffect(() => {
    dialog.current?.close();
    setQuery(route.query);
    if (name === 'search') search.current?.focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !dialog.current?.open && (name !== 'home' || review)) back();
    }
    const closePanel = () => dialog.current?.close();
    window.addEventListener('popstate', closePanel);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('popstate', closePanel);
    };
  }, [name, review, route.query, back]);
  function choose<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    if (key === 'theme') document.documentElement.dataset.theme = value;
    else document.documentElement.lang = value;
    setPrefs((p) => ({ ...p, [key]: value }));
    void savePreference((k, v) => localStorage.setItem(k, v), key, value);
  }
  function link(
    href: string,
    children: ReactNode,
    style = 'chip',
    label?: string,
    active = url === href,
  ) {
    return (
      <a
        key={href}
        href={href}
        className={style}
        aria-label={label}
        title={label}
        aria-current={active ? 'page' : undefined}
        onClick={(e) => {
          if (
            e.button !== 0 ||
            e.metaKey ||
            e.ctrlKey ||
            e.shiftKey ||
            e.altKey ||
            href === paths.gallery
          )
            return;
          e.preventDefault();
          dialog.current?.close();
          go(href);
        }}
      >
        {children}
      </a>
    );
  }
  function entry(key: Destination) {
    return link(paths[key], t[key]);
  }
  function openDemo() {
    history.pushState({ panel: true }, '', location.href);
    dialog.current?.showModal();
  }
  function show(idea: Idea, step: Sheet) {
    setPending({ idea, step });
    openDemo();
  }
  function toggle(idea: Idea) {
    if (live) {
      const path = detail(idea);
      if (authReturnTo(path) !== path) return;
      setIntent({ path, deadline: Date.now() + 10 * 60 * 1000 });
      go(signedIn ? path : `/auth/sign-in?returnTo=${encodeURIComponent(path)}`);
      return;
    }
    if (role === 'guest') show(idea, 'login');
    else if (item) show(idea, 'select');
    else if (saved.includes(idea.id)) dispatch({ type: 'remove', id: idea.id });
    else dispatch({ type: 'save', id: idea.id, collection: defaultCollection });
  }
  function changeRole(next: Role) {
    dispatch({ type: 'role', role: next });
    dialog.current?.close();
  }
  function saveButton(idea: Idea) {
    const on = saved.includes(idea.id);
    return (
      <button
        type="button"
        data-save={idea.id}
        className={item ? 'save-text cta' : 'square'}
        aria-label={`${on ? t.saved : t.save} ${idea.title}`}
        aria-pressed={on}
        onClick={() => toggle(idea)}
      >
        <Icon name="library" filled={on} />
        {item && (on ? t.saved : t.save)}
      </button>
    );
  }
  const items = filtered(
    visibleItems(route, saved),
    name === 'results' && !review ? readFacet(url) : 'all',
  );
  const group = (destinations: readonly Destination[]) => (
    <div className="pills">{destinations.map(entry)}</div>
  );
  const preferences = (
    <>
      <div className="pills">
        {themes.map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={prefs.theme === key}
            onClick={() => choose('theme', key)}
          >
            {mode[key]}
          </button>
        ))}
      </div>
      <div className="pills">
        {(['en', 'th'] as const).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={prefs.locale === key}
            onClick={() => choose('locale', key)}
          >
            {key.toUpperCase()}
          </button>
        ))}
      </div>
      {entry('gallery')}
    </>
  );
  const guestLinks = (
    <div className="pills guest-links">
      {link('/welcome', prefs.locale === 'th' ? 'ต้อนรับ' : 'Welcome')}
      {link('/auth/sign-in', authText(prefs.locale).login)}
    </div>
  );
  const sessionControls = (
    <section className="pills guest-links" aria-label={labels.account}>
      {signedIn ? <output>{labels.authenticated}</output>
        : 'error' in session && session.error === 'session_expired' ? <output>{labels.expired}</output>
        : 'error' in session ? <output>{localAccountText[prefs.locale].unavailable}</output>
        : session.status === 'signed_out' && !session.providerRevoked ? <output>{labels.unconfirmed}</output> : null}
      {hasHandle || ending ? (
        <button type="button" className="chip" disabled={ending} onClick={() => {
          setIntent(undefined);
          void logout();
        }}>{labels.logout}</button>
      ) : null}
      {!signedIn && !ending && link('/auth/sign-in', authText(prefs.locale).login)}
      {'error' in session && session.error === 'unavailable' && (
        <button type="button" className="chip" onClick={() => void reload()}>{labels.retry}</button>
      )}
    </section>
  );
  function content() {
    if (publicPage) return <Published key={url} id={publishedId ?? 'latest'} term={route.query} platform={platformFilter} onFilter={value=>go(discoverSearchPath(route.query,value))} locale={prefs.locale} />;
    if (signedIn && ideaEditor && 'accountId' in session) return <IdeaEditor key={session.accountId} account={session.accountId} locale={prefs.locale} />;
    if (signedIn && creation) return group(['idea']);
    if (signedIn && profileMode && 'accountId' in session)
      return <Profile key={`${session.accountId}:${profileMode}`} mode={profileMode} locale={prefs.locale} accountId={session.accountId}
        go={go} apply={(profile) => {
          choose('theme', profile.theme);
          choose('locale', profile.locale === 'system' ? navigator.language.startsWith('th') ? 'th' : 'en' : profile.locale);
        }} />;

    if (guard === 'signedIn')
      return (
        <div className="notice" data-guard={guard}>
          {t[role]} · {entry('home')}
        </div>
      );
    if (guard === 'reviewOnly')
      return (
        <div className="notice" data-guard={guard}>
          {t.demo} · {entry('directory')}
        </div>
      );
    if (guard !== 'allow')
      return (
        <div className="notice" data-guard={guard}>
          <h2>{guard === 'denied' ? t.denied : t.memberOnly}</h2>
          {guard === 'member' ? (
            <>
              {' '}
              {live ? (profileMode || creation || ideaEditor) ? guestLinks : <p>{labels.privatePreview} {entry('directory')}</p> : <>
                {guestLinks}
                <button type="button" className="cta" onClick={() => changeRole('member')}>
                  {t.continue}
                </button>
              </>}
            </>
          ) : (
            <p>{t.noAccess}</p>
          )}
          <button type="button" onClick={back}>
            {t.back}
          </button>
        </div>
      );
    if (index)
      return <Directory locale={prefs.locale} go={go} filter={filter} setFilter={setFilter} />;
    if (auth)
      return (
        <Auth
          key={url}
          screen={screen}
          locale={prefs.locale}
          go={go}
          review={!!review}
          back={back}
          localAccounts={localAccount}
          onSessionChange={() => void reload()}
          returnTo={new URLSearchParams(url.split('?')[1]).get('returnTo') ?? undefined}
          signIn={() => {
            changeRole('member');
            go('/onboarding', true);
          }}
        />
      );
    if (item)
      return (
        <article className="detail" data-idea={item.id}>
          <Art item={item} />
          <div>
            <h2>{item.title}</h2>
            <p>{item.subtitle}</p>
            {resume ? (
              <section data-resume-save={item.id}>
                {showPicker ? (
                  <>
                    <h3>{labels.demoSave}</h3>
                    <p>{labels.previewOnly}</p>
                    <button type="button" disabled>{defaultCollection}</button>
                    <button type="button" onClick={() => setIntent(undefined)}>{labels.close}</button>
                  </>
                ) : <button type="button" className="cta" onClick={() => setShowPicker(true)}>{labels.resume}</button>}
              </section>
            ) : saveButton(item)}
            {!review && saved.includes(item.id) && (
              <p>{state.saved.find((m) => m.id === item.id)?.collection}</p>
            )}
          </div>
        </article>
      );
    if (name === 'missing')
      return (
        <div className="notice">
          <h2>{t.missing}</h2>
          {entry('home')}
        </div>
      );
    if (name === 'library' && (review || items.length === 0)) return null;
    if (name === 'search')
      return (
        <div className="notice">
          <h2>{t.popular}</h2>
          <div className="pills">
            {['dark dashboard', 'wellness', 'calendar'].map((q) => link(results(q), q))}
          </div>
        </div>
      );
    if (name === 'create') return <div className="notice">{group(createKinds)}</div>;
    if (name === 'preview' || name === 'notifications' || name === 'moderation') return null;
    if (createKinds.some((key) => key === name)) return null;
    if (name === 'settings') return <div className="notice">{preferences}</div>;
    if (name === 'profile') return group(['library', 'settings', 'notifications']);
    return (
      <>
        {name === 'explore' && group(['screens', 'templates', 'resources', 'search'])}
        {(activeFeed || name === 'mobile' || name === 'web' || name === 'screens') && (
          <div className="pills filters">
            {categories.map((key) =>
              link(
                paths[key],
                key === 'home' ? t.all : t[key],
                'chip',
                undefined,
                key !== 'home' && name === key,
              ),
            )}
          </div>
        )}
        {name === 'results' && (
          <div className="pills">
            <p>
              {items.length} · {t.sample}
            </p>
            {link(paths.search, t.reset)}
          </div>
        )}
        {items.length === 0 ? (
          <div className="notice">
            <h2>{t.empty}</h2>
            {entry('explore')}
          </div>
        ) : (
          <div className="masonry">
            {partition(items, columns(width))
              .filter((c) => c.length > 0)
              .map((col) => (
                <div className="stack" key={col[0]?.id}>
                  {col.map((idea) => (
                    <article key={idea.id} data-idea={idea.id}>
                      {link(
                        detail(idea),
                        <>
                          <Art item={idea} />
                          <strong>{idea.title}</strong>
                          <small>
                            {name === 'library'
                              ? state.saved.find((m) => m.id === idea.id)?.collection
                              : t[idea.kind]}{' '}
                            · Muse Studio
                          </small>
                        </>,
                        'idea',
                      )}
                      {saveButton(idea)}
                    </article>
                  ))}
                </div>
              ))}
          </div>
        )}
      </>
    );
  }
  const home = name === 'home';
  const backButton = (
    <button
      type="button"
      className="square"
      data-back=""
      aria-label={name === 'create' ? t.close : t.back}
      onClick={back}
    >
      <Icon name={name === 'create' ? 'close' : 'back'} />
    </button>
  );
  return (
    <div className={isolated ? 'shell standalone' : 'shell'} lang={prefs.locale}>
      {!isolated && (
        <nav data-nav={compact ? 'bottom' : 'rail'} aria-label={t.menu}>
          {!compact && link('/', 'm.', 'mark', 'm. Muse', false)}
          {(compact ? tabs : rail).map((key) =>
            link(
              paths[key],
              <>
                <Icon name={key} />
                {compact && <span>{t[key]}</span>}
              </>,
              'nav-link',
              t[key],
              key === 'home' ? activeFeed : key === name,
            ),
          )}
        </nav>
      )}
      <main>
        <h1>Muse</h1>
        {isolated ? (
          <div className="review-tools">
            {backButton}
            <strong>{screen && review ? screen.id : 'muse.'}</strong>
            <button
              type="button"
              className="chip"
              aria-label={`${t.prefs} · ${mode[prefs.theme]}`}
              onClick={() =>
                choose(
                  'theme',
                  prefs.theme === 'light' ? 'dark' : prefs.theme === 'dark' ? 'system' : 'light',
                )
              }
            >
              {mode[prefs.theme]}
            </button>
            <button
              type="button"
              className="chip"
              onClick={() => choose('locale', prefs.locale === 'en' ? 'th' : 'en')}
            >
              {prefs.locale === 'en' ? 'TH' : 'EN'}
            </button>
            {!live && <button type="button" data-demo={role} className="chip" onClick={() => openDemo()}>
              {t.demo}
            </button>}
          </div>
        ) : (
          <header>
            <div className="tools">
              {compact && (
                <>
                  {!home && backButton}
                  {link('/', 'muse.', 'mark', 'muse. Muse', false)}
                </>
              )}
              {!compact && renderSearch()}
              {live ? sessionControls : <button
                className="demo-chip"
                type="button"
                data-demo={role}
                onClick={() => openDemo()}
              >
                {t.demo} · {t[role]}
              </button>}
              {account
                .filter((key) => !compact || key === 'notifications')
                .map((key) => link(paths[key], <Icon name={key} />, 'square', t[key]))}
            </div>
            {activeFeed && !publicPage && (
              <div className="pills streams">
                {feed.map((key) => link(paths[key], key === 'home' ? t.forYou : t[key]))}
              </div>
            )}
            {compact && renderSearch()}
          </header>
        )}
        {!publicPage && !auth && (!activeFeed || review) && (
          <div className="heading">
            {!compact && !isolated && backButton}
            <h2>
              {name === 'results'
                ? route.query
                : screen && (review || name === 'preview')
                  ? screen[prefs.locale]
                  : t[name]}
            </h2>
          </div>
        )}
        <div data-screen={guard === 'allow' ? screen?.id : undefined}>
          {screen && (review || screen.stage !== 'mock') && (
            <small className="badge">{stageName(screen, prefs.locale)}</small>
          )}
          {!review && !publicPage && !profileMode && !ideaEditor && !creation && <small data-mock="">{journeyCopy(prefs.locale).mock}</small>}
          {guard === 'allow' && !publicPage && !profileMode && !ideaEditor && !creation && isInteractive(route) && (
            <Product
              key={url}
              url={url}
              state={state}
              dispatch={dispatch}
              go={go}
              route={route}
              show={show}
              locale={prefs.locale}
            />
          )}
          {screen && guard === 'allow' && !publicPage && !profileMode && !ideaEditor && !creation && !auth && !isInteractive(route) && (
            <Blocks
              variant={name}
              key={url}
              screen={screen}
              locale={prefs.locale}
              go={go}
              review={!!review}
            />
          )}
          {review && activeFeed && group(feed)}
          {review && ['search', 'results', 'explore'].includes(name) && renderSearch()}
          {content()}
        </div>
      </main>
      <dialog
        ref={dialog}
        aria-labelledby="roles"
        onClose={() => {
          setPending(undefined);
          if (history.state?.panel) history.back();
        }}
      >
        <button
          type="button"
          className="square close"
          onClick={() => dialog.current?.close()}
          aria-label={t.close}
        >
          <Icon name="close" />
        </button>
        {pending ? (
          <ActionSheet
            idea={pending.idea}
            start={pending.step}
            state={state}
            dispatch={dispatch}
            locale={prefs.locale}
            go={go}
            close={() => dialog.current?.close()}
          />
        ) : (
          <>
            <h3 id="roles">{t.roles}</h3>
            <div className="pills">
              {roles.map((key) => (
                <button
                  key={key}
                  type="button"
                  data-role={key}
                  aria-pressed={role === key}
                  onClick={() => changeRole(key)}
                >
                  {t[key]}
                </button>
              ))}
            </div>
            {role === 'guest' && guestLinks}
            <h3>{t.prefs}</h3>
            {preferences}
            {entry('directory')}
            {role === 'admin' && entry('moderation')}
          </>
        )}
      </dialog>
    </div>
  );
  function renderSearch() {
    return (
      <search>
        <form
          className="find"
          onSubmit={(e) => {
            e.preventDefault();
            go(live && publishedEnabled ? discoverSearchPath(query,platformFilter) : results(query));
          }}
        >
          <button type="submit" className="square" aria-label={t.search}>
            <Icon name="search" />
          </button>
          <input
            ref={search}
            type="search"
            maxLength={100}
            placeholder={width < 360 ? t.short : t.placeholder}
            aria-label={t.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
      </search>
    );
  }
}
