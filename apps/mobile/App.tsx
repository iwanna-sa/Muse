import { Inter_400Regular as en400 } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium as en500 } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold as en600 } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold as en700 } from '@expo-google-fonts/inter/700Bold';
import { NotoSansThai_400Regular as th400 } from '@expo-google-fonts/noto-sans-thai/400Regular';
import { NotoSansThai_500Medium as th500 } from '@expo-google-fonts/noto-sans-thai/500Medium';
import { NotoSansThai_600SemiBold as th600 } from '@expo-google-fonts/noto-sans-thai/600SemiBold';
import { NotoSansThai_700Bold as th700 } from '@expo-google-fonts/noto-sans-thai/700Bold';
import { Stack, router } from 'expo-router';
import Feather from '@expo/vector-icons/Feather';
import { Session, useSession } from './ui/Session';
import { LocalSession } from './ui/LocalSession';
import { product } from '@muse/contracts';
import {
  buttonStates,
  fieldStates,
  palettes,
  parsePreferences,
  resolveDark,
  savePreference,
  themes,
  type Preferences,
} from '@muse/design';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useState, useEffect, useContext } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StatusBar,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Button,
  Card,
  ConfirmDialog,
  Display,
  EmailInput,
  Label,
  Skeleton,
  styles,
  Toggle,
  useDisplay,
} from './ui/Components';

void SplashScreen.preventAutoHideAsync().catch(() => {});

export default function App() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const system = useColorScheme();
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      pending = false;
      setReduceMotion(value);
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (pending) setReduceMotion(value);
    }).catch(() => {});
    return () => { pending = false; subscription.remove(); };
  }, []);
  const [fonts, fontError] = useFonts({
    ...Feather.font,
    en400,
    en500,
    en600,
    en700,
    th400,
    th500,
    th600,
    th700,
  });
  useEffect(() => {
    AsyncStorage.multiGet(['muse.theme', 'muse.locale'])
      .then((entries) => {
        const values = Object.fromEntries(entries);
        setPrefs(parsePreferences(values['muse.theme'], values['muse.locale']));
      })
      .catch(() => setPrefs(parsePreferences(null, null)));
  }, []);
  if (!prefs || (!fonts && !fontError)) return null;
  const isDark = resolveDark(prefs.theme, system === 'dark');
  function select<K extends keyof Preferences>(key: K, value: Preferences[K]) {
    setPrefs((current) => current && { ...current, [key]: value });
    void savePreference((k, v) => AsyncStorage.setItem(k, v), key, value);
  }
  return (
    <SafeAreaProvider>
      <Display.Provider value={{ isDark, locale: prefs.locale, fonts }}>
        <Session prefs={prefs} select={select}>
          <LocalSession>
            <Stack screenOptions={({ route }) => {
              const slug = (route.params as { slug?: string[] | string } | undefined)?.slug;
              const path = Array.isArray(slug) ? slug.join('/') : slug;
              const tab = route.name === 'index' || ['explore', 'library', 'me'].includes(path ?? '');
              return {
                headerShown: false,
                gestureEnabled: true,
                contentStyle: { backgroundColor: palettes[isDark ? 'dark' : 'light'].bg },
                animation: reduceMotion ? 'none' : tab ? 'fade' :
                  path === 'create' ? 'slide_from_bottom' : 'default',
                ...(tab ? { animationDuration: 180 } : {}),
              };
            }} />
          </LocalSession>
        </Session>
      </Display.Provider>
    </SafeAreaProvider>
  );
}

function Choice({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useDisplay();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{
        backgroundColor: active ? colors.selected : colors.bg,
        borderRadius: 12,
        paddingHorizontal: 12,
        minWidth: 44,
        minHeight: 44,
        justifyContent: 'center',
      }}
    >
      <Label style={{ color: active ? colors.onSelected : colors.text }}>{label}</Label>
    </Pressable>
  );
}
export function Gallery() {
  const { prefs, select } = useSession();
  const localeName = prefs.locale === 'th' ? 'ย้อนกลับ' : 'Back';
  const [compare, setCompare] = useState(false);
  const display = useContext(Display);
  const { isDark, colors, t } = useDisplay();
  const { width } = useWindowDimensions();
  const split = compare && width >= 1024;
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: colors.surface }}
      onLayout={() => SplashScreen.hide()}
    >
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <ScrollView
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, gap: 16 }}
      >
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={localeName}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          >
            <Feather name="arrow-left" size={24} color={colors.text} />
          </Pressable>
          <Label variant="Title">{product}</Label>
          <Label style={{ color: colors.muted }}>{t.gallery}</Label>
        </View>
        <View style={styles.row}>
          {themes.map((mode) => (
            <Choice
              key={mode}
              label={t[mode]}
              active={prefs.theme === mode}
              onPress={() => select('theme', mode)}
            />
          ))}
        </View>
        <View style={styles.row}>
          {(['en', 'th'] as const).map((code) => (
            <Choice
              key={code}
              label={code.toUpperCase()}
              active={prefs.locale === code}
              onPress={() => select('locale', code)}
            />
          ))}
          <Choice label={t.compare} active={compare} onPress={() => setCompare(!compare)} />
        </View>
        <View
          style={{ gap: 16, flexDirection: split ? 'row' : 'column', justifyContent: 'center' }}
        >
          {(compare ? [false, true] : [isDark]).map((dark, i) => (
            <Display.Provider
              key={compare ? String(dark) : 'current'}
              value={{ ...display, isDark: dark }}
            >
              <Preview title={compare ? (i === 0 ? t.light : t.dark) : t.buttons} split={split} />
            </Display.Provider>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Preview({ title, split }: { title: string; split: boolean }) {
  const { colors, t } = useDisplay();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [width, setWidth] = useState(0);
  const columns = width >= 464 ? 3 : 2;
  return (
    <View
      style={{
        backgroundColor: colors.bg,
        borderRadius: 16,
        padding: 16,
        gap: 16,
        maxWidth: 804,
        width: split ? '49%' : '100%',
        alignSelf: split ? 'stretch' : 'center',
      }}
    >
      <Label variant="Title">{title}</Label>
      <View
        style={[styles.row, { rowGap: 16 }]}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      >
        {buttonStates.map((state) => (
          <View
            key={state}
            style={{
              width: Math.max(0, Math.floor((width - 8 * (columns - 1)) / columns)),
              gap: 8,
            }}
          >
            <Label variant="Caption" style={{ color: colors.muted }}>
              {t[state]}
            </Label>
            <Button state={state} onPress={() => setOpen(true)} />
          </View>
        ))}
      </View>
      <Label variant="Section">{t.fields}</Label>
      <View style={styles.row}>
        {fieldStates.map((state) => (
          <EmailInput key={state} state={state} />
        ))}
      </View>
      <Label variant="Section">{t.selection}</Label>
      <View style={styles.row}>
        {(['switch', 'checkbox'] as const).map((kind) => (
          <View key={kind}>
            <Label variant="Caption" style={{ color: colors.muted }}>
              {kind === 'switch' ? t.switches : t.checks}
            </Label>
            <View style={styles.row}>
              {[false, true].map((initial) => (
                <Toggle
                  key={String(initial)}
                  kind={kind}
                  initial={initial}
                  label={`${initial ? t.second : t.first} · ${kind === 'switch' ? t.switches : t.checks}`}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
      <Label variant="Section">{t.card}</Label>
      <View style={[styles.row, { alignItems: 'flex-start' }]}>
        <Card>
          <View
            style={{
              height: 180,
              backgroundColor: colors.selected,
              borderRadius: 8,
              flexDirection: 'row',
              flexWrap: 'wrap',
              overflow: 'hidden',
            }}
          >
            {['a', 'b', 'c', 'd'].map((key, i) => (
              <View
                key={key}
                style={[
                  { width: '50%', height: '50%' },
                  i === 0 || i === 3
                    ? {
                        backgroundColor: colors.accent,
                        borderTopRightRadius: 999,
                        borderBottomLeftRadius: 999,
                      }
                    : {
                        backgroundColor: colors.surface,
                        borderTopLeftRadius: 999,
                        borderBottomRightRadius: 999,
                      },
                ]}
              />
            ))}
          </View>
          <Label>{t.sample}</Label>
          <Label variant="Caption" style={{ color: colors.muted }}>
            {t.description}
          </Label>
          <Button
            state={saved ? 'saved' : 'default'}
            onPress={() => (saved ? setSaved(false) : setOpen(true))}
          >
            {saved ? t.remove : t.open}
          </Button>
        </Card>
        <Skeleton />
      </View>
      <ConfirmDialog
        open={open}
        close={() => setOpen(false)}
        confirm={() => {
          setOpen(false);
          setSaved(true);
        }}
      />
    </View>
  );
}
