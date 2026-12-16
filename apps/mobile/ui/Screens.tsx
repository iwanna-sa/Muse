import { useState } from 'react';
import { View, Pressable, TextInput } from 'react-native';
import {
  authText,
  demoPath,
  groups,
  fixtures,
  preview,
  samplePath,
  stageName,
  type Screen,
} from '@muse/design';
import { Artwork } from './Artwork';
import { useDisplay, Label, styles } from './Components';

type PageProps = {
  screen: Screen;
  review: boolean;
  variant?: string;
  go: (url: string) => void;
  width: number;
};
type ActionProps = {
  text: string;
  onPress: () => void;
  selected?: boolean;
  primary?: boolean;
  disabled?: boolean;
};
export function Action({ text, onPress, selected, primary, disabled }: ActionProps) {
  const { colors } = useDisplay();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        minHeight: 48,
        maxWidth: '100%',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 14,
        borderWidth: primary || selected ? 0 : 1,
        borderColor: colors.controlBorder,
        backgroundColor: disabled
          ? colors.surface
          : primary
            ? colors.accent
            : selected
              ? colors.selected
              : colors.bg,
      }}
    >
      <Label
        style={{
          color: disabled
            ? colors.muted
            : primary
              ? colors.onAccent
              : selected
                ? colors.onSelected
                : colors.text,
          textAlign: 'center',
        }}
      >
        {text}
      </Label>
    </Pressable>
  );
}

export function Directory({ go }: { go: (path: string) => void }) {
  const { locale, colors } = useDisplay();
  const [filter, setFilter] = useState('');
  const sections = groups('native', filter);
  const placeholder = locale === 'th' ? 'ค้นหาด้วยรหัสหรือชื่อหน้าจอ' : 'Find a screen by ID or name';
  return (
    <View style={{ gap: 16 }}>
      <TextInput
        value={filter}
        onChangeText={setFilter}
        maxLength={80}
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        placeholderTextColor={colors.muted}
        style={{
          color: colors.text,
          backgroundColor: colors.surface,
          minHeight: 48,
          borderRadius: 16,
          padding: 12,
        }}
      />
      {!sections.length && <Label>{locale === 'th' ? 'ไม่พบหน้าจอ' : 'No matching screens'}</Label>}
      {sections.map((section) => (
        <View key={section.en} style={{ gap: 8 }}>
          <Label variant="Section">{section[locale]}</Label>
          <View style={styles.row}>
            {section.entries.map((screen) => (
              <Pressable
                accessibilityRole="link"
                key={screen.id}
                testID={`entry-${screen.id}`}
                style={{
                  width: '100%',
                  maxWidth: 344,
                  padding: 16,
                  backgroundColor: colors.surface,
                  gap: 6,
                  borderRadius: 16,
                }}
                onPress={() => go(demoPath(screen.id))}
              >
                <Label variant="Caption" style={{ color: colors.muted }}>
                  {screen.id} · {stageName(screen, locale)}
                </Label>
                <Label>{screen[locale]}</Label>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
function Collage({ width }: { width: number }) {
  const height = Math.min(width, 390);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width, height, overflow: 'hidden', alignSelf: 'center' }}
    >
      {(
        [
          [0, -0.13, -0.12, 0.43],
          [1, 0.69, -0.2, 0.43],
          [4, -0.16, 0.64, 0.43],
          [7, 0.76, 0.58, 0.38],
          [3, 0.23, 0.12, 0.54],
        ] as const
      ).map(([index, x, y, scale]) => {
        const item = fixtures[index];
        return (
          item && (
            <View key={item.id} style={{ position: 'absolute', left: x * width, top: y * height }}>
              <Artwork item={item} width={width * scale} />
            </View>
          )
        );
      })}
    </View>
  );
}
export function Auth({ screen, review, go, width, signIn }: PageProps & { signIn: () => void }) {
  const { locale, colors } = useDisplay();
  const t = authText(locale);
  const login = screen.id === 'S02',
    signup = screen.id === 'S03',
    recovery = screen.id === 'S04';
  const [show, setShow] = useState(false);
  const [agree, setAgree] = useState(false);
  const [sent, setSent] = useState(false);
  function to(id: string) {
    go(review ? demoPath(id) : samplePath(id));
  }
  const enter = () => (review ? to('S05') : signIn());
  const muted = { color: colors.muted, textAlign: 'center' } as const;
  const field = (label: string, value: string, toggle = false) => (
    <View
      style={{
        borderWidth: 1,
        borderColor: colors.controlBorder,
        borderRadius: 16,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ flex: 1 }}>
        <Label variant="Caption">{label}</Label>
        <Label style={{ color: colors.muted }}>{value}</Label>
      </View>
      {toggle && (
        <Action text={show ? t.hide : t.show} selected={show} onPress={() => setShow(!show)} />
      )}
    </View>
  );
  return (
    <View style={{ alignSelf: 'center', width: '100%', maxWidth: 520, gap: 12 }}>
      {screen.id === 'S01' ? (
        <>
          <Collage width={Math.min(width, 520)} />
          <Label variant="Title" style={{ textAlign: 'center' }}>
            muse.
          </Label>
          <Label variant="Title" style={{ textAlign: 'center' }}>
            {t.tag}
          </Label>
          <Action primary text={t.signup} onPress={() => to('S03')} />
          <Action text={t.login} onPress={() => to('S02')} />
          <Label variant="Caption" style={muted}>
            {t.terms}
          </Label>
          <Action text={t.guest} onPress={() => to('S06')} />
        </>
      ) : (
        <>
          <Label variant="Section" style={{ textAlign: 'center' }}>
            {login ? t.login : signup ? t.signup : t.forgot}
          </Label>
          {login && (
            <>
              <Action text={t.google} onPress={enter} />
              <Action text={t.apple} onPress={enter} />
              <Action text={t.magic} onPress={() => to('S04')} />
              <Label style={muted}>{t.or}</Label>
            </>
          )}
          {signup && field(t.name, 'Nara Studio')}
          {field(t.email, 'nara@example.test')}
          {!recovery && field(t.password, show ? 'muse-demo' : '•••••••••', true)}
          {signup && (
            <Action
              text={(agree ? '✓ ' : '') + t.consent}
              selected={agree}
              onPress={() => setAgree(!agree)}
            />
          )}
          {login && <Action text={t.forgot} onPress={() => to('S04')} />}
          <Action
            primary
            disabled={signup && !agree}
            text={login ? t.login : signup ? t.signup : t.send}
            onPress={() => (recovery ? setSent(true) : enter())}
          />
          <Label variant="Caption" style={muted}>
            {sent ? t.sent : t.sample}
          </Label>
          <Label variant="Caption" style={muted}>
            {t.terms}
          </Label>
          <Action text={login ? t.signup : t.login} onPress={() => to(login ? 'S03' : 'S02')} />
        </>
      )}
    </View>
  );
}

export function Blocks({ variant, screen, review, width, go }: PageProps) {
  const { locale, colors } = useDisplay();
  const data = preview(screen.id, locale, variant);
  const [done, setDone] = useState(false);
  const [checked, setChecked] = useState<number[]>([]);
  const [zoom, setZoom] = useState<number>();
  const [values, setValues] = useState<Record<number, string>>({});
  if (!Object.keys(data).length) return null;
  const size = Math.min(340, data.art?.length === 1 ? width : Math.floor((width - 16) / 2));
  return (
    <View style={{ gap: 12 }}>
      {data.title && <Label variant="Section">{data.title}</Label>}
      {data.note && <Label style={{ color: colors.muted }}>{data.note}</Label>}
      {data.rows?.map((row) => (
        <View key={row} style={{ backgroundColor: colors.surface, padding: 16, borderRadius: 12 }}>
          <Label>{row}</Label>
        </View>
      ))}
      {data.palette && (
        <View style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden' }}>
          {['#F6F6F3', '#294D37', '#E6EEDC', '#DD5C3E', '#33332E'].map((color) => (
            <View key={color} style={{ height: 56, flex: 1, backgroundColor: color }} />
          ))}
        </View>
      )}
      {data.fields?.map(([label, value], i) => (
        <View
          key={label}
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
            maxLength={100}
            autoComplete="off"
            style={{ minHeight: 44, color: colors.text, fontSize: 16 }}
            value={values[i] ?? value}
            onChangeText={(text) => {
              setValues({ ...values, [i]: text });
              setDone(false);
            }}
          />
        </View>
      ))}
      {data.choices && (
        <View style={styles.row}>
          {data.choices.map((label, i) => (
            <Action
              key={label}
              text={label}
              selected={checked.includes(i)}
              onPress={() => {
                setChecked(checked.includes(i) ? checked.filter((x) => x !== i) : [...checked, i]);
                setDone(false);
              }}
            />
          ))}
        </View>
      )}
      {data.actions && (
        <View style={styles.row}>
          {data.actions.map(([label, to]) => (
            <Action
              key={label}
              text={label}
              onPress={() => go(review ? demoPath(to) : samplePath(to))}
            />
          ))}
        </View>
      )}
      {data.primary && (
        <Action
          primary
          text={(done ? '✓ ' : '') + data.primary}
          selected={done}
          onPress={() => setDone(!done)}
        />
      )}
      {done && (
        <Label>
          {locale === 'th' ? 'ตัวอย่างเท่านั้น · ไม่ได้ส่งข้อมูล' : 'Preview only · No data sent'}{' '}
          {Object.values(values).join(' · ')}
        </Label>
      )}
      {data.art && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {data.art.map((i) => {
            const item = fixtures[i];
            return (
              item && (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={item.title}
                  accessibilityState={{ expanded: zoom === i }}
                  onPress={() => setZoom(zoom === i ? undefined : i)}
                >
                  <Artwork item={item} width={zoom === i ? Math.min(width, 580) : size} />
                </Pressable>
              )
            );
          })}
        </View>
      )}
    </View>
  );
}
