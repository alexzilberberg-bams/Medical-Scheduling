import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LocationField } from '../../../components/LocationField';
import { TagPicker } from '../../../components/TagPicker';
import { Button, Card, Chips, Field, H2, Muted, Notice, NumberField, Row, Screen, Toggle, colors } from '../../../components/ui';
import { usePractice, usePracticeRecords, useStore } from '../../../lib/store';
import type { Provider, WeeklyAvailability } from '../../../lib/types';
import { formatMoney, newId, WEEKDAYS } from '../../../lib/util';

const DEFAULT_HOURS: WeeklyAvailability = [null, ...Array.from({ length: 5 }, () => ({ start: '08:00', end: '17:00' })), null];
const TIME_RE = /^([01]?\d|2[0-3]):[0-5]\d$/;

export default function ProviderEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const practice = usePractice();
  const { upsert, remove } = useStore();
  const providers = usePracticeRecords('providers');
  const types = usePracticeRecords('providerTypes');
  const visits = usePracticeRecords('visits');
  const existing = providers.find((p) => p.id === id);
  const [p, setP] = useState<Provider>(
    existing ?? {
      id: newId('pr_'),
      practiceId: practice.id,
      name: '',
      credentials: '',
      providerTypeId: types[0]?.id ?? '',
      specialties: [],
      qualifications: [],
      phone: '',
      email: '',
      home: { address: '' },
      availability: DEFAULT_HOURS,
      maxVisitsPerDay: 6,
      active: true,
    },
  );
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof Provider>(k: K, v: Provider[K]) => setP((x) => ({ ...x, [k]: v }));
  const type = types.find((t) => t.id === p.providerTypeId);
  const hasVisits = visits.some((v) => v.providerId === p.id);

  const setDay = (i: number, v: { start: string; end: string } | null) =>
    set(
      'availability',
      p.availability.map((d, j) => (j === i ? v : d)),
    );

  const save = () => {
    if (!p.name.trim()) return setError('Enter the provider name.');
    if (!p.providerTypeId) return setError('Choose a provider type. Add one in Setup first.');
    const bad = p.availability.find((d) => d && (!TIME_RE.test(d.start) || !TIME_RE.test(d.end) || d.start >= d.end));
    if (bad) return setError('Working hours must look like 08:00 to 17:00, with the end after the start.');
    upsert('providers', p);
    router.back();
  };

  if (!types.length) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'New provider' }} />
        <Notice tone="warn" text="Add a provider type (like Physician or Nurse) before adding providers." />
        <Button title="Add provider type" onPress={() => router.replace('/setup/provider-type/new')} />
      </Screen>
    );
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? p.name || 'Provider' : 'New provider' }} />
      {error ? <Notice tone="danger" text={error} /> : null}
      <Card>
        <Row wrap style={{ gap: 10 }}>
          <Field label="Full name" value={p.name} onChangeText={(v) => set('name', v)} style={{ flex: 2, minWidth: 200 }} />
          <Field label="Credentials" value={p.credentials} onChangeText={(v) => set('credentials', v)} placeholder="MD, RN, CMA…" style={{ flex: 1, minWidth: 110 }} />
        </Row>
        <Chips label="Provider type" options={types.map((t) => ({ value: t.id, label: t.name }))} value={p.providerTypeId} onChange={(v: string) => set('providerTypeId', v)} />
        <Row wrap style={{ gap: 10 }}>
          <Field label="Phone" value={p.phone} onChangeText={(v) => set('phone', v)} keyboardType="phone-pad" style={{ flex: 1, minWidth: 160 }} />
          <Field label="Email" value={p.email} onChangeText={(v) => set('email', v)} keyboardType="email-address" autoCapitalize="none" style={{ flex: 1, minWidth: 160 }} />
        </Row>
        <Toggle label="Active" value={p.active} onChange={(v) => set('active', v)} hint="Inactive providers are not offered for new visits." />
      </Card>

      <H2>Specialty and qualifications</H2>
      <Card>
        <TagPicker label="Specialties" kind="specialties" value={p.specialties} onChange={(v) => set('specialties', v)} />
        <TagPicker label="Qualifications and certifications" kind="qualifications" value={p.qualifications} onChange={(v) => set('qualifications', v)} />
      </Card>

      <H2>Hours and capacity</H2>
      <Card>
        {WEEKDAYS.map((label, i) => {
          const d = p.availability[i];
          return (
            <Row key={label} style={{ gap: 10, marginBottom: 6 }}>
              <Pressable
                onPress={() => setDay(i, d ? null : { start: '08:00', end: '17:00' })}
                style={{ width: 70, paddingVertical: 8, borderRadius: 8, alignItems: 'center', backgroundColor: d ? colors.primarySoft : '#f1f5f9' }}
              >
                <Text style={{ fontWeight: '600', color: d ? colors.primary : colors.muted }}>{label}</Text>
              </Pressable>
              {d ? (
                <>
                  <Field label="" value={d.start} onChangeText={(v) => setDay(i, { ...d, start: v })} style={{ flex: 1, marginBottom: 0 }} />
                  <Muted>to</Muted>
                  <Field label="" value={d.end} onChangeText={(v) => setDay(i, { ...d, end: v })} style={{ flex: 1, marginBottom: 0 }} />
                </>
              ) : (
                <Muted>Off (tap to add hours)</Muted>
              )}
            </Row>
          );
        })}
        <Muted style={{ marginBottom: 10 }}>Use 24-hour times, like 08:30 and 16:00.</Muted>
        <NumberField label="Most visits per day" value={p.maxVisitsPerDay} onChange={(v) => set('maxVisitsPerDay', v ?? 0)} />
        <LocationField label="Home base (where the day starts and ends)" value={p.home} onChange={(v) => set('home', v)} />
      </Card>

      <H2>Overrides for this provider</H2>
      <Card>
        <Row wrap style={{ gap: 10 }}>
          <NumberField
            label={type?.payBasis === 'per_hour' ? 'Own hourly rate' : 'Own rate per visit'}
            prefix="$"
            value={p.rateOverride}
            onChange={(v) => set('rateOverride', v)}
            hint={type ? `Leave empty to use the ${type.name} rate (${formatMoney(type.rate)}).` : undefined}
            style={{ flex: 1, minWidth: 180 }}
          />
          <NumberField
            label="Own visit length (min)"
            value={p.visitMinutesOverride}
            onChange={(v) => set('visitMinutesOverride', v)}
            hint={type ? `Leave empty to use ${type.defaultVisitMinutes} min.` : undefined}
            style={{ flex: 1, minWidth: 180 }}
          />
        </Row>
      </Card>

      <Row wrap style={{ gap: 10, marginTop: 8 }}>
        <Button title="Save" icon="checkmark" onPress={save} />
        <Button title="Cancel" kind="ghost" onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        {existing ? (
          hasVisits ? (
            <Muted style={{ alignSelf: 'center' }}>Has visits on record: mark inactive instead of deleting.</Muted>
          ) : confirmDelete ? (
            <Button
              title="Yes, delete"
              kind="danger"
              onPress={() => {
                remove('providers', p.id);
                router.back();
              }}
            />
          ) : (
            <Button title="Delete" kind="danger" icon="trash-outline" onPress={() => setConfirmDelete(true)} />
          )
        ) : null}
      </Row>
    </Screen>
  );
}
