import {
  buttonTone,
  caption,
  invalidEmail,
  copy,
  palettes,
  typography,
  type ButtonState,
  type FieldState,
  type Locale,
} from '@muse/design';
import { createContext, useContext, useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';

export const Display = createContext({ isDark: false, locale: 'en' as Locale, fonts: false });
export function useDisplay() {
  const { isDark, locale, fonts } = useContext(Display);
  return { colors: palettes[isDark ? 'dark' : 'light'], t: copy[locale], locale, fonts, isDark };
}

export function Label({
  children,
  variant = 'Label',
  style,
}: {
  children: ReactNode;
  variant?: keyof typeof typography;
  style?: StyleProp<TextStyle>;
}) {
  const { colors, locale, fonts } = useDisplay();
  const { fontSize, lineHeight, weight } = typography[variant];
  return (
    <Text
      accessibilityRole={variant === 'Title' || variant === 'Section' ? 'header' : undefined}
      style={[
        {
          color: colors.text,
          fontSize,
          lineHeight,
          fontFamily: fonts ? locale + weight : undefined,
          fontWeight: fonts ? undefined : weight,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

export function Button({
  state = 'default',
  children,
  onPress,
}: {
  state?: ButtonState;
  children?: ReactNode;
  onPress: () => void;
}) {
  const { colors, t } = useDisplay();
  const [focused, setFocused] = useState(false);
  const disabled = state === 'disabled' || state === 'loading';
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      accessibilityState={{ disabled, busy: state === 'loading' }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors[buttonTone(pressed && state === 'default' ? 'pressed' : state)],
          borderWidth: focused || state === 'focus' ? 2 : 0,
          borderColor: colors.focus,
          opacity: state === 'disabled' ? 0.5 : 1,
        },
      ]}
    >
      <Label
        style={{
          color:
            state === 'saved'
              ? colors.onSelected
              : state === 'disabled'
                ? colors.text
                : colors.onAccent,
        }}
      >
        {children ?? caption(state, t)}
      </Label>
    </Pressable>
  );
}

export function EmailInput({ state }: { state: FieldState }) {
  const { colors, t, fonts } = useDisplay();
  const [value, setValue] = useState('');
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(state === 'error');
  const error = touched && invalidEmail(value);
  return (
    <View style={{ width: '100%', maxWidth: 304, opacity: state === 'disabled' ? 0.5 : 1 }}>
      <Label>{t.email}</Label>
      <TextInput
        editable={state !== 'disabled'}
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        accessibilityLabel={`${t.email} · ${t[state]}`}
        accessibilityHint={error ? t.invalid : undefined}
        value={value}
        onChangeText={setValue}
        keyboardType="email-address"
        placeholder="you@example.test"
        placeholderTextColor={colors.muted}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          setTouched(true);
        }}
        style={[
          styles.input,
          {
            color: colors.text,
            fontFamily: fonts ? 'en400' : undefined,
            borderColor: error
              ? colors.error
              : focused || state === 'focus'
                ? colors.focus
                : colors.controlBorder,
          },
        ]}
      />
      <View accessibilityLiveRegion="polite" style={{ minHeight: 26, paddingTop: 8 }}>
        {error && (
          <Label variant="Caption" style={{ color: colors.error }}>
            {t.invalid}
          </Label>
        )}
      </View>
    </View>
  );
}

export function Toggle({
  kind,
  initial = false,
  label,
  value,
  disabled,
  onChange,
}: {
  kind: 'switch' | 'checkbox';
  initial?: boolean;
  label: string;
  value?: boolean;
  disabled?: boolean;
  onChange?: (value: boolean) => void;
}) {
  const [internal, setChecked] = useState(initial);
  const checked = value ?? internal;
  const { colors } = useDisplay();
  const isSwitch = kind === 'switch';
  return (
    <Pressable
      accessibilityRole={kind}
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => {
        if (value === undefined) setChecked(!checked);
        onChange?.(!checked);
      }}
      style={styles.target}
    >
      <View
        style={[
          isSwitch ? styles.switch : styles.box,
          {
            backgroundColor: checked ? colors.selected : colors.bg,
            borderColor: colors.controlBorder,
          },
        ]}
      >
        {isSwitch ? (
          <View
            style={{
              width: 18,
              height: 18,
              borderRadius: 9,
              alignSelf: checked ? 'flex-end' : 'flex-start',
              backgroundColor: checked ? colors.onSelected : colors.text,
            }}
          />
        ) : (
          checked && <Label style={{ color: colors.onSelected }}>✓</Label>
        )}
      </View>
    </Pressable>
  );
}

export function Card({ children }: { children: ReactNode }) {
  const { colors } = useDisplay();
  return <View style={[styles.card, { borderColor: colors.border }]}>{children}</View>;
}

export function Skeleton() {
  const { colors, t } = useDisplay();
  return (
    <Card>
      <View accessible accessibilityLabel={t.loading} style={{ gap: 8 }}>
        <View style={{ height: 180, backgroundColor: colors.hover, borderRadius: 8 }} />
        <View style={{ height: 16, backgroundColor: colors.hover, borderRadius: 8 }} />
        <View
          style={{ height: 12, width: '68%', backgroundColor: colors.hover, borderRadius: 8 }}
        />
      </View>
    </Card>
  );
}

export function ConfirmDialog({
  open,
  close,
  confirm,
}: {
  open: boolean;
  close: () => void;
  confirm: () => void;
}) {
  const { colors, t } = useDisplay();
  return (
    <Modal visible={open} transparent onRequestClose={close}>
      <View style={styles.center}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.text, opacity: 0.36 }]} />
        <View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors.bg,
            width: '92%',
            maxWidth: 392,
            padding: 24,
            gap: 16,
            borderRadius: 24,
          }}
        >
          <Label variant="Section">{t.question}</Label>
          <Label variant="BodySmall" style={{ color: colors.muted }}>
            {t.message}
          </Label>
          <View style={[styles.row, { justifyContent: 'flex-end' }]}>
            <Pressable
              accessibilityRole="button"
              onPress={close}
              style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' }}
            >
              <Label>{t.cancel}</Label>
            </Pressable>
            <Button onPress={confirm}>{t.confirm}</Button>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: {
    width: 144,
    maxWidth: '100%',
    minHeight: 48,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  input: {
    fontSize: 14,
    borderWidth: 1,
    borderRadius: 8,
    minHeight: 48,
    paddingHorizontal: 12,
    marginTop: 8,
  },
  target: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  switch: { width: 44, height: 28, borderWidth: 1, borderRadius: 999, padding: 4 },
  box: {
    width: 24,
    height: 24,
    borderWidth: 1,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: { width: '100%', maxWidth: 304, borderRadius: 16, padding: 16, borderWidth: 1, gap: 8 },
});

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
