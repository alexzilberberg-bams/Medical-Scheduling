import React, { createContext, useContext } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useStore } from '../lib/store';
import type { Practice } from '../lib/types';
import { colors } from './ui';

// Simple, large controls for patients and families: one question at a time,
// big tap targets, optional larger text.

export const ScaleContext = createContext(1);
export const useScale = () => useContext(ScaleContext);

export function FText({ children, size = 17, bold, muted, style }: { children: React.ReactNode; size?: number; bold?: boolean; muted?: boolean; style?: any }) {
  const k = useScale();
  return (
    <Text style={[{ fontSize: size * k, lineHeight: size * k * 1.35, color: muted ? '#475569' : colors.text, fontWeight: bold ? '700' : '400' }, style]}>{children}</Text>
  );
}

export function FButton({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'secondary'; disabled?: boolean }) {
  const k = useScale();
  const primary = kind === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        backgroundColor: primary ? colors.primary : '#fff',
        borderColor: primary ? colors.primary : '#94a3b8',
        borderWidth: 2,
        borderRadius: 14,
        paddingVertical: 14 * k,
        paddingHorizontal: 18,
        alignItems: 'center',
        marginVertical: 6,
        opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ color: primary ? '#fff' : colors.text, fontSize: 18 * k, fontWeight: '700' }}>{title}</Text>
    </Pressable>
  );
}

export function FChoice<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; hint?: string }[]; value: T | undefined; onChange: (v: T) => void }) {
  const k = useScale();
  return (
    <View style={{ marginBottom: 14 }}>
      <FText bold size={18} style={{ marginBottom: 8 }}>
        {label}
      </FText>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={{
              borderWidth: 2,
              borderColor: on ? colors.primary : '#cbd5e1',
              backgroundColor: on ? colors.primarySoft : '#fff',
              borderRadius: 12,
              padding: 12 * k,
              marginBottom: 8,
            }}
          >
            <Text style={{ fontSize: 17 * k, fontWeight: on ? '700' : '500', color: colors.text }}>
              {on ? '● ' : '○ '}
              {o.label}
            </Text>
            {o.hint ? <Text style={{ fontSize: 14 * k, color: '#475569', marginTop: 2 }}>{o.hint}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

export function FField({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const k = useScale();
  return (
    <View style={{ marginBottom: 14 }}>
      <FText bold size={16} style={{ marginBottom: 6 }}>
        {label}
      </FText>
      <TextInput
        placeholderTextColor="#94a3b8"
        {...props}
        style={{ borderWidth: 2, borderColor: '#cbd5e1', borderRadius: 12, padding: 12, fontSize: 17 * k, backgroundColor: '#fff', color: colors.text, minHeight: props.multiline ? 90 : undefined, textAlignVertical: props.multiline ? 'top' : 'center' }}
      />
      {hint ? <FText muted size={14} style={{ marginTop: 4 }}>{hint}</FText> : null}
    </View>
  );
}

export function FCard({ children }: { children: React.ReactNode }) {
  return <View style={{ backgroundColor: '#fff', borderRadius: 16, padding: 18, marginBottom: 14, borderWidth: 1, borderColor: colors.border }}>{children}</View>;
}

/** Practice the family pages belong to: the signed-in practice, else the demo practice, else the first one. */
export function useFamilyPractice(): Practice | undefined {
  const { db } = useStore();
  const user = db.users.find((u) => u.id === db.session.userId);
  return (user && db.practices.find((p) => p.id === user.practiceId && !p.weeklyPlan)) || db.practices.find((p) => p.id === 'demo_prc') || db.practices.find((p) => !p.weeklyPlan);
}
