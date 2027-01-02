import { authReturnTo } from '@muse/contracts';
import Feather from '@expo/vector-icons/Feather';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  stageName,
  filtered,
  readFacet,
  authText,
  defaultCollection,
  localAccountText,
  sessionText,
  journeyCopy,
  isInteractive,
  type Sheet,
  access,
  account,
  categories,
  columns,
  createKinds,
  detail,
  fallback,
  feed,
  navText,
  partition,
  paths,
  rail,
  resolveRoute,
  results,
  tabs,
  themes,
  visibleItems,
  type Destination,
  type Idea,
} from '@muse/design';
import { Label, styles, useDisplay } from './Components';
import { useSession } from './Session';
import { publishedOrigin, useLocalSession } from './LocalSession';
import { Directory, Auth, Blocks } from './Screens';
import { ActionSheet, Product } from './Journeys';
import { Artwork } from './Artwork';
import {discoverSearchPath, type DiscoverPlatform} from '@muse/contracts';
import { Published } from './Published';
import { IdeaEditor } from './IdeaEditor';
import { Profile } from './Profile';

const glyphs = {
  home: 'home',
  explore: 'compass',
  create: 'plus',
  library: 'bookmark',
  profile: 'user',
  templates: 'grid',
  resources: 'layers',
  notifications: 'bell',
  settings: 'settings',
} as const;
export default function Navigation() {
  const params = useLocalSearchParams();
  const parts = Array.isArray(params.slug) ? params.slug : [];
  const options = new URLSearchParams();
  for (const key of ['q', 'type', 'platform', 'facet', 'draft', 'returnTo']) {
    const value = params[key];
    if (typeof value === 'string') options.set(key, value);
  }
  const url = `/${parts.map(encodeURIComponent).join('/')}${options.toString() ? `?${options}` : ''}`;
  const publishedId = /^\/published\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.exec(url)?.[1];
  const route = resolveRoute(url);
  const { name, item, screen, review } = route;
  const auth = screen && screen.id <= 'S04';
  const isolated =
    name === 'directory' || auth || review || screen?.stage === 'future' || screen?.internal;

  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const usable = width - insets.left - insets.right;
  const compact = usable < 600;
  const gap = compact ? 12 : 16;
  const inner = usable - (compact ? 32 : isolated ? 48 : 120);
  const { isDark, colors, t: common, locale } = useDisplay();
  const { state, role, changeRole, saved, toggle, offsets, prefs, select } = useSession();
  const t = navText[locale];
  const [panel, setPanel] = useState(false);
  const [pending, setPending] = useState<{ idea: Idea; step: Sheet }>();
  function show(idea: Idea, step: Sheet) {
    setPending({ idea, step });
    setPanel(true);
  }
  function close() {
    setPanel(false);
    setPending(undefined);
  }
  const [query, setQuery] = useState(route.query);
  useEffect(()=>setQuery(route.query),[route.query]);
  const { enabled, session, hasHandle, pending: ending, reload, logout, profile: requestProfile, intent, remember } = useLocalSession();
  const live = enabled && !review && name !== 'directory';
  const signedIn = 'status' in session && session.status === 'authenticated' && !ending;
  const profileMode = live && (screen?.id === 'S05' ? 'interests' : screen?.id === 'S32' ? 'profile' : screen?.id === 'S34' ? 'settings' : undefined);
  const ideaEditor = live && name === 'idea';
  const creation = live && name === 'create';
  const guard = signedIn && (profileMode || ideaEditor || creation) ? 'allow' : access(route, live ? 'guest' : role, 'native');
  const signedAccount = signedIn && 'accountId' in session ? session.accountId : undefined;
  useEffect(() => {
    if (!live || !signedAccount || url !== '/' || intent) return;
    let current = true;
    void requestProfile(signedAccount).then((result) => {
      if (current && 'status' in result && !result.profile.onboardingComplete) router.replace('/onboarding' as Href);
    });
    return () => { current = false; };
  }, [live, signedAccount, url, intent, requestProfile]);

  const labels = sessionText[locale];
  const resume = signedIn && intent && intent.deadline > Date.now() && item &&
    detail(item) === intent.path && authReturnTo(intent.path) === intent.path;
  const [picker, setPicker] = useState<string>();
  useFocusEffect(
    useCallback(() => {
      if (!live) return;
      void reload();
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') void reload();
      });
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void reload();
      }, 30000);
      return () => {
        listener.remove();
        clearInterval(timer);
      };
    }, [live, reload]),
  );
  const requestedPlatform = new URLSearchParams(url.split('?')[1] ?? '').get('platform');
  const platformFilter: DiscoverPlatform = requestedPlatform==='mobile'||requestedPlatform==='web' ? requestedPlatform : 'all';
  const publicPage = live && publishedOrigin && (['home','results','search'].includes(name) || Boolean(publishedId));
  const home = name === 'home' && !review;
  const feedTab = feed.some((x) => x === name);
  const items = filtered(
    visibleItems(route, saved),
    name === 'results' && !review ? readFacet(url) : 'all',
  );
  const count = Math.min(columns(usable), Math.max(items.length, 1));
  const w = Math.floor((inner - (count - 1) * gap) / count);
  function go(path: string, replace = false) {
    setPanel(false);
    setPicker(undefined);
    if (intent && path !== intent.path && !path.startsWith('/auth/')) remember();
    if (path === url) return;
    if (replace) router.replace(path as Href);
    else router.navigate(path as Href);
  }
  const back = useCallback(() => {
    if (intent) remember();
    if (router.canGoBack()) router.back();
    else router.replace(fallback(resolveRoute(url)) as Href);
  }, [intent, remember, url]);
  useFocusEffect(
    useCallback(() => {
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        if (home && !router.canGoBack()) return false;
        back();
        return true;
      });
      return () => listener.remove();
    }, [home, back]),
  );
  function button(label: string, action: () => void, active = false) {
    return (
      <Pressable
        key={label}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        onPress={action}
        style={[s.chip, { backgroundColor: active ? colors.selected : colors.surface }]}
      >
        <Label style={{ color: active ? colors.onSelected : colors.text }}>{label}</Label>
      </Pressable>
    );
  }
  const entry = (key: Destination) => button(t[key], () => go(paths[key]), name === key);
  function icon(key: keyof typeof glyphs, bottom = false) {
    const on = key === 'home' ? feedTab : key === name;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={t[key]}
        onPress={() => {
          const peerTab = bottom && key !== 'create' && name !== 'create' &&
            (feedTab || tabs.some(tab => tab === name));
          go(paths[key], peerTab);
        }}
        style={[
          s.icon,
          bottom
            ? { flex: 1, minHeight: 60 }
            : { width: 48, backgroundColor: on ? colors.surface : colors.bg },
        ]}
      >
        <View style={bottom && { paddingHorizontal: 14, paddingVertical: 3, borderRadius: 14,
          backgroundColor: on ? `${colors.accent}18` : 'transparent' }}>
          <Feather name={glyphs[key]} size={24} color={on ? colors.accent : colors.text} />
        </View>
        {bottom && (
          <Label variant="Caption" style={{ fontSize: usable < 360 ? 11 : 12, color: on ? colors.accent : colors.text }}>
            {t[key]}
          </Label>
        )}
      </Pressable>
    );
  }
  function bookmark(idea: Idea) {
    const on = saved.includes(idea.id);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${on ? t.saved : t.save} ${idea.title}`}
        style={[s.icon, { backgroundColor: colors.surface, width: 44 }]}
        onPress={() => {
          if (live) {
            const path = detail(idea);
            if (authReturnTo(path) !== path) return;
            remember(path);
            go(signedIn ? path : `/auth/sign-in?returnTo=${encodeURIComponent(path)}`);
            return;
          }
          if (role === 'guest') show(idea, 'login');
          else if (item) show(idea, 'select');
          else toggle(idea.id);
        }}
      >
        <Feather
          name={on ? 'check' : 'bookmark'}
          size={22}
          color={on ? colors.accent : colors.text}
        />
      </Pressable>
    );
  }
  const preferences = (
    <View style={styles.row}>
      {themes.map((mode) =>
        button(common[mode], () => select('theme', mode), prefs.theme === mode),
      )}
      {(['en', 'th'] as const).map((code) =>
        button(code.toUpperCase(), () => select('locale', code), locale === code),
      )}
      {entry('gallery')}
    </View>
  );
  const searchBox = (
    <View style={[s.find, { backgroundColor: colors.surface }]}>
      <Pressable
        style={s.icon}
        accessibilityRole="button"
        accessibilityLabel={t.search}
        onPress={() => go(live && publishedOrigin ? discoverSearchPath(query,platformFilter) : results(query))}
      >
        <Feather name="search" size={22} color={colors.text} />
      </Pressable>
      <TextInput
        value={query}
        maxLength={100}
        autoFocus={name === 'search'}
        onChangeText={setQuery}
        returnKeyType="search"
        accessibilityLabel={t.search}
        onSubmitEditing={() => go(live && publishedOrigin ? discoverSearchPath(query,platformFilter) : results(query))}
        placeholder={usable < 360 ? t.short : t.placeholder}
        placeholderTextColor={colors.muted}
        style={{ flex: 1, minHeight: 48, fontSize: 14, color: colors.text }}
      />
    </View>
  );
  const guestLinks = (
    <View style={styles.row}>
      {button(locale === 'th' ? 'ต้อนรับ' : 'Welcome', () => go('/welcome'))}
      {button(authText(locale).login, () => go('/auth/sign-in'))}
    </View>
  );
  function content() {
    if (publicPage && publishedOrigin) return <Published key={url} origin={publishedOrigin} id={publishedId ?? 'latest'} term={route.query} platform={platformFilter} onFilter={value=>go(discoverSearchPath(route.query,value))} go={go} />;
    if (signedIn && ideaEditor && 'accountId' in session) return <IdeaEditor key={session.accountId} account={session.accountId} />;
    if (signedIn && creation) return entry('idea');
    if (signedIn && profileMode && 'accountId' in session)
      return <Profile key={`${session.accountId}:${profileMode}`} mode={profileMode} accountId={session.accountId} go={go}
        apply={(profile) => {
          select('theme', profile.theme);
          select('locale', profile.locale === 'system' ? Intl.DateTimeFormat().resolvedOptions().locale.startsWith('th') ? 'th' : 'en' : profile.locale);
        }} />;

    if (guard === 'signedIn') return entry('home');
    if (guard === 'reviewOnly') return entry('directory');
    if (guard === 'denied') return <Label>{t.noAccess}</Label>;
    if (guard === 'member')
      return (
        <>
          <Label>{t.memberOnly}</Label>
          {live ? (profileMode || creation || ideaEditor) ? guestLinks : <><Label>{labels.privatePreview}</Label>{entry('directory')}</> : <>
            {guestLinks}
            {button(t.continue, () => changeRole('member'))}
          </>}
        </>
      );
    if (name === 'directory') return <Directory go={go} />;
    if (auth)
      return (
        <Auth
          signIn={() => {
            changeRole('member');
            router.replace('/onboarding' as Href);
          }}
          screen={screen}
          go={go}
          localAccount={live}
          returnTo={options.get('returnTo') ?? undefined}
          width={inner}
          review={!!review}
        />
      );
    if (name === 'preview' || name === 'notifications') return null;
    if (item)
      return (
        <View style={{ gap: 16 }}>
          <Artwork item={item} width={Math.min(430, inner)} />
          <Label variant="Section">{item.title}</Label>
          {resume ? (
            <View testID={`resume-save-${item.id}`} style={{ gap: 8 }}>
              {picker === item.id ? (
                <>
                  <Label variant="Section">{labels.demoSave}</Label>
                  <Label>{labels.previewOnly}</Label>
                  <Label>{defaultCollection}</Label>
                  {button(labels.close, () => { setPicker(undefined); remember(); })}
                </>
              ) : button(labels.resume, () => setPicker(item.id))}
            </View>
          ) : (
            <View style={styles.row}>
              {bookmark(item)}
              <Label>{state.saved.find((m) => m.id === item.id)?.collection ?? t.save}</Label>
            </View>
          )}
        </View>
      );
    if (name === 'library' && (review || items.length === 0)) return null;
    if (name === 'search')
      return (
        <>
          <Label variant="Section">{t.popular}</Label>
          <View style={styles.row}>
            {['dark dashboard', 'wellness', 'calendar'].map((q) => button(q, () => go(results(q))))}
          </View>
        </>
      );
    if (name === 'create') return <View style={styles.row}>{createKinds.map(entry)}</View>;
    if (createKinds.some((x) => x === name)) return null;
    if (name === 'settings') return preferences;
    if (name === 'profile')
      return (
        <View style={styles.row}>
          {entry('library')}
          {entry('settings')}
          {entry('notifications')}
        </View>
      );
    if (name === 'missing')
      return (
        <>
          <Label>{t.empty}</Label>
          {entry('home')}
        </>
      );
    return (
      <>
        {name === 'explore' && (
          <View style={styles.row}>
            {entry('screens')}
            {entry('templates')}
            {entry('resources')}
            {entry('search')}
          </View>
        )}
        {(feedTab || name === 'screens' || name === 'mobile' || name === 'web') && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8 }}
          >
            {categories.map((key) => (key === 'home' ? button(t.all, () => go('/')) : entry(key)))}
          </ScrollView>
        )}
        {items.length === 0 ? (
          <>
            <Label>{t.empty}</Label>
            {entry('explore')}
          </>
        ) : (
          <View style={{ flexDirection: 'row', gap }}>
            {partition(items, count).map((col) => (
              <View key={col[0]?.id} style={{ width: w, gap }}>
                {col.map((idea) => (
                  <View key={idea.id} style={{ gap: 8 }}>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={idea.title}
                      onPress={() => go(detail(idea))}
                    >
                      <Artwork item={idea} width={w} />
                    </Pressable>
                    <View style={styles.row}>
                      <Pressable
                        style={{ flex: 1, minHeight: 44 }}
                        accessibilityRole="link"
                        onPress={() => go(detail(idea))}
                      >
                        <Label>{idea.title}</Label>
                        <Label variant="Caption" style={{ color: colors.muted }}>
                          {name === 'library'
                            ? state.saved.find((m) => m.id === idea.id)?.collection
                            : t[idea.kind]}{' '}
                          · Muse Studio
                        </Label>
                      </Pressable>
                      {bookmark(idea)}
                    </View>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}
      </>
    );
  }
  return (
    <SafeAreaView
      onLayout={() => SplashScreen.hide()}
      style={{ backgroundColor: colors.bg, flex: 1 }}
    >
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <View style={{ flexDirection: 'row', flex: 1 }}>
        {!compact && !isolated && (
          <View style={{ width: 72, borderRightWidth: 1, borderColor: colors.border }}>
            <ScrollView contentContainerStyle={{ alignItems: 'center', gap: 8, paddingTop: 12 }}>
              <Label variant="Title">m.</Label>
              {rail.map((key) => icon(key))}
            </ScrollView>
          </View>
        )}
        <ScrollView
          key={url}
          contentOffset={{ x: 0, y: offsets.get(url) ?? 0 }}
          onScroll={(e) => offsets.set(url, e.nativeEvent.contentOffset.y)}
          scrollEventThrottle={64}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
          contentContainerStyle={{ padding: compact ? 16 : 24, gap: 16 }}
        >
          <View style={[styles.row, { flexWrap: 'nowrap' }]}>
            {!home && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={name === 'create' ? t.close : t.back}
                style={s.icon}
                onPress={back}
              >
                <Feather
                  name={name === 'create' ? 'x' : 'arrow-left'}
                  size={22}
                  color={colors.text}
                />
              </Pressable>
            )}
            {isolated ? (
              <View style={{ flex: 1 }}>
                <Label>{review && !screen?.internal ? screen?.id : 'muse.'}</Label>
              </View>
            ) : compact ? (
              <View style={{ flex: 1 }}>
                <Label variant="Section">muse.</Label>
              </View>
            ) : (
              searchBox
            )}
            {!live && button(t.demo, () => {
              setPending(undefined);
              setPanel(true);
            })}
            {isolated
              ? button(locale === 'en' ? 'TH' : 'EN', () =>
                  select('locale', locale === 'en' ? 'th' : 'en'),
                )
              : compact
                ? icon('notifications')
                : account.map((key) => icon(key))}
          </View>
          {live && !isolated && (
            <View style={styles.row} accessibilityLabel={labels.account} accessibilityLiveRegion="polite">
              {signedIn ? <Label>{labels.authenticated}</Label>
                : 'error' in session && session.error === 'session_expired' ? <Label>{labels.expired}</Label>
                : 'error' in session ? <Label>{localAccountText[locale].unavailable}</Label>
                : session.status === 'signed_out' && !session.providerRevoked ? <Label>{labels.unconfirmed}</Label> : null}
              {ending ? <Label>{localAccountText[locale].waiting}</Label>
                : hasHandle ? button(labels.logout, () => void logout())
                : button(authText(locale).login, () => go('/auth/sign-in'))}
              {'error' in session && session.error === 'unavailable' && button(labels.retry, () => void reload())}
            </View>
          )}
          {feedTab && !publicPage && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {feed.map((key) =>
                button(key === 'home' ? t.forYou : t[key], () => go(paths[key]), name === key),
              )}
            </ScrollView>
          )}
          {((compact && !isolated) ||
            (review && ['search', 'results', 'explore'].includes(name))) &&
            searchBox}
          {!publicPage && !auth && !screen?.internal && (!feedTab || review) && (
            <Label variant="Title">
              {name === 'results'
                ? route.query
                : screen && (review || name === 'preview')
                  ? screen[locale]
                  : t[name]}
            </Label>
          )}
          {screen && guard === 'allow' && !publicPage && !profileMode && !ideaEditor && !creation && (
            <View testID={`screen-${screen.id}`} style={{ gap: 12 }}>
              {review && (
                <Label variant="Caption" style={{ color: colors.muted }}>
                  {stageName(screen, locale)}
                </Label>
              )}
              {!review && (
                <Label variant="Caption" style={{ color: colors.muted }}>
                  {journeyCopy(locale).mock}
                </Label>
              )}
              {isInteractive(route) && (
                <Product key={url} route={route} url={url} go={go} width={inner} show={show} />
              )}
              {!auth && !isInteractive(route) && (
                <Blocks variant={name} screen={screen} go={go} review={!!review} width={inner} />
              )}
            </View>
          )}
          {content()}
        </ScrollView>
      </View>
      {!isolated && compact && (
        <View style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border }}>
          {tabs.map((key) => icon(key, true))}
        </View>
      )}
      <Modal visible={panel} transparent onRequestClose={close}>
        <SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: 16 }}>
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.text, opacity: 0.32 }]}
          />
          <ScrollView
            style={{ flexGrow: 0, backgroundColor: colors.bg, borderRadius: 16 }}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
            contentContainerStyle={{ gap: 16, padding: 20 }}
          >
            {pending ? (
              <ActionSheet
                idea={pending.idea}
                start={pending.step}
                go={go}
                close={close}
                width={usable - 72}
              />
            ) : (
              <>
                <Label variant="Section">{t.roles}</Label>
                <View style={styles.row}>
                  {(['guest', 'member'] as const).map((key) =>
                    button(
                      t[key],
                      () => {
                        changeRole(key);
                        setPanel(false);
                      },
                      role === key,
                    ),
                  )}
                </View>
                {role === 'guest' && guestLinks}
                <Label variant="Section">{t.prefs}</Label>
                {preferences}
                {entry('directory')}
              </>
            )}
            {button(t.close, close)}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: 48,
    minWidth: 44,
    borderRadius: 12,
  },
  chip: {
    minHeight: 48,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 12,
  },
  find: {
    flex: 1,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingRight: 12,
  },
});
