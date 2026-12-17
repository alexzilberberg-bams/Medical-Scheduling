import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const colors = {
  bg: '#f4f6fa',
  card: '#ffffff',
  text: '#0f172a',
  muted: '#64748b',
  border: '#e2e8f0',
  primary: '#0f766e',
  primarySoft: '#ccfbf1',
  danger: '#b91c1c',
  dangerSoft: '#fee2e2',
  warn: '#b45309',
  warnSoft: '#fef3c7',
  ok: '#15803d',
  okSoft: '#dcfce7',
  info: '#1d4ed8',
  infoSoft: '#dbeafe',
};

export function Screen({
  children,
  scroll = true,
  padded = true,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const inner = <View style={[styles.inner, padded && styles.padded]}>{children}</View>;
  if (!scroll) return <View style={[styles.screen]}>{inner}</View>;
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: 32 + insets.bottom }}
      keyboardShouldPersistTaps="handled"
    >
      {inner}
    </ScrollView>
  );
}

export function Loading() {
  return (
    <View style={[styles.screen, { alignItems: 'center', justifyContent: 'center' }]}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

export function H1({ children }: { children: React.ReactNode }) {
  return <Text style={styles.h1}>{children}</Text>;
}

export function H2({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style}>
      <Text style={styles.h2}>{children}</Text>
    </View>
  );
}

export function Muted({ children, style }: { children: React.ReactNode; style?: any }) {
  return <Text style={[styles.muted, style]}>{children}</Text>;
}

export function Body({ children, style, bold }: { children: React.ReactNode; style?: any; bold?: boolean }) {
  return <Text style={[styles.body, bold && { fontWeight: '600' }, style]}>{children}</Text>;
}

export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Row({ children, style, wrap }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; wrap?: boolean }) {
  return <View style={[styles.row, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>;
}

export function Spacer({ h = 12 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'ghost';

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  small,
  style,
}: {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: keyof typeof Ionicons.glyphMap;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const palette = {
    primary: { bg: colors.primary, fg: '#fff', border: colors.primary },
    secondary: { bg: '#fff', fg: colors.text, border: colors.border },
    danger: { bg: '#fff', fg: colors.danger, border: '#fecaca' },
    ghost: { bg: 'transparent', fg: colors.primary, border: 'transparent' },
  }[kind];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: palette.bg, borderColor: palette.border, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 },
        style,
      ]}
    >
      {icon ? <Ionicons name={icon} size={small ? 14 : 16} color={palette.fg} style={{ marginRight: 6 }} /> : null}
      <Text style={[styles.buttonText, small && { fontSize: 13 }, { color: palette.fg }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  style,
  ...props
}: TextInputProps & { label: string; hint?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.field, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <TextInput
        placeholderTextColor="#94a3b8"
        {...props}
        style={[styles.input, props.multiline && { minHeight: 72, textAlignVertical: 'top' }]}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Numeric field that keeps the raw text while typing. */
export function NumberField({
  label,
  value,
  onChange,
  hint,
  prefix,
  style,
}: {
  label: string;
  value: number | undefined;
  onChange: (n: number | undefined) => void;
  hint?: string;
  prefix?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [text, setText] = React.useState(value === undefined ? '' : String(value));
  React.useEffect(() => {
    const parsed = text.trim() === '' ? undefined : Number(text);
    if (parsed !== value && !(Number.isNaN(parsed as number) && value === undefined)) {
      setText(value === undefined ? '' : String(value));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return (
    <Field
      label={prefix ? `${label} (${prefix})` : label}
      hint={hint}
      style={style}
      value={text}
      keyboardType="decimal-pad"
      onChangeText={(t) => {
        const clean = t.replace(/[^0-9.]/g, '');
        setText(clean);
        if (clean === '') onChange(undefined);
        else if (!Number.isNaN(Number(clean))) onChange(Number(clean));
      }}
    />
  );
}

export function Chips<T extends string>({
  label,
  options,
  value,
  onChange,
  multi,
}: {
  label?: string;
  options: { value: T; label: string }[];
  value: T | T[];
  onChange: (v: any) => void;
  multi?: boolean;
}) {
  const selected = Array.isArray(value) ? value : [value];
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.row, { flexWrap: 'wrap', gap: 8 }]}>
        {options.map((o) => {
          const on = selected.includes(o.value);
          return (
            <Pressable
              key={o.value}
              onPress={() => {
                if (multi) onChange(on ? selected.filter((s) => s !== o.value) : [...selected, o.value]);
                else onChange(o.value);
              }}
              style={[styles.chip, on && styles.chipOn]}
            >
              {multi && on ? <Ionicons name="checkmark" size={13} color={colors.primary} style={{ marginRight: 4 }} /> : null}
              <Text style={[styles.chipText, on && { color: colors.primary, fontWeight: '600' }]}>{o.label}</Text>
            </Pressable>
          );
        })}
        {!options.length ? <Muted>None set up yet.</Muted> : null}
      </View>
    </View>
  );
}

export function Toggle({ label, value, onChange, hint }: { label: string; value: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <View style={[styles.field, styles.row, { justifyContent: 'space-between' }]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[styles.body, { fontWeight: '500' }]}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: '#cbd5e1' }} />
    </View>
  );
}

type Tone = 'neutral' | 'ok' | 'warn' | 'danger' | 'info' | 'primary';

export function Badge({ text, tone = 'neutral', color }: { text: string; tone?: Tone; color?: string }) {
  const map: Record<Tone, [string, string]> = {
    neutral: ['#f1f5f9', colors.muted],
    ok: [colors.okSoft, colors.ok],
    warn: [colors.warnSoft, colors.warn],
    danger: [colors.dangerSoft, colors.danger],
    info: [colors.infoSoft, colors.info],
    primary: [colors.primarySoft, colors.primary],
  };
  const [bg, fg] = color ? [color + '22', color] : map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>{text}</Text>
    </View>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <Card style={styles.stat}>
      <Muted>{label}</Muted>
      <Text style={styles.statValue}>{value}</Text>
      {sub ? <Muted>{sub}</Muted> : null}
    </Card>
  );
}

export function Empty({ text, icon = 'file-tray-outline' }: { text: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={28} color="#94a3b8" />
      <Muted style={{ marginTop: 6, textAlign: 'center' }}>{text}</Muted>
    </View>
  );
}

export function ListItem({
  title,
  subtitle,
  right,
  onPress,
  color,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
  color?: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.listItem, pressed && { backgroundColor: '#f8fafc' }]}>
      {color ? <View style={[styles.dot, { backgroundColor: color }]} /> : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.body, { fontWeight: '600' }]}>{title}</Text>
        {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
      </View>
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color="#94a3b8" style={{ marginLeft: 6 }} /> : null}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 8 }} />;
}

export function Notice({ text, tone = 'info' }: { text: string; tone?: Tone }) {
  const map: Record<string, [string, string]> = {
    info: [colors.infoSoft, colors.info],
    warn: [colors.warnSoft, colors.warn],
    danger: [colors.dangerSoft, colors.danger],
    ok: [colors.okSoft, colors.ok],
    neutral: ['#f1f5f9', colors.muted],
    primary: [colors.primarySoft, colors.primary],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: 10, padding: 12, marginBottom: 12 }}>
      <Text style={{ color: fg, fontSize: 14, lineHeight: 20 }}>{text}</Text>
    </View>
  );
}

/** Simple confirm that works on web and native without alerts. */
export function useConfirm() {
  const [pending, setPending] = React.useState<string | null>(null);
  const ask = (key: string) => setPending(key);
  const isPending = (key: string) => pending === key;
  const clear = () => setPending(null);
  return { ask, isPending, clear };
}

export const isWeb = Platform.OS === 'web';

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  inner: { width: '100%', maxWidth: 980, alignSelf: 'center' },
  padded: { padding: 16 },
  h1: { fontSize: 24, fontWeight: '700', color: colors.text, marginBottom: 4 },
  h2: { fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 8 },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  buttonSmall: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  buttonText: { fontSize: 15, fontWeight: '600' },
  field: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  hint: { fontSize: 12, color: colors.muted, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.text,
    backgroundColor: '#fff',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#fff',
  },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  chipText: { fontSize: 13, color: colors.text },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '600' },
  stat: { flex: 1, minWidth: 150, marginRight: 10 },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.text, marginVertical: 2 },
  empty: { alignItems: 'center', padding: 24 },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 10 },
});
