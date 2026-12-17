import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, Card, Chips, Field, H2, Muted, Notice, NumberField, Row, Screen, Toggle } from '../../../components/ui';
import { defaultTravel } from '../../../lib/actions';
import { usePractice, usePracticeRecords, useStore } from '../../../lib/store';
import type { PayBasis, ProviderType } from '../../../lib/types';
import { newId } from '../../../lib/util';

const COLORS = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#db2777', '#0891b2', '#dc2626', '#4b5563'];

export default function ProviderTypeEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const practice = usePractice();
  const { upsert, remove } = useStore();
  const types = usePracticeRecords('providerTypes');
  const providers = usePracticeRecords('providers');
  const existing = types.find((t) => t.id === id);
  const [t, setT] = useState<ProviderType>(
    existing ?? {
      id: newId('pt_'),
      practiceId: practice.id,
      name: '',
      abbreviation: '',
      payBasis: 'per_visit',
      rate: 0,
      defaultVisitMinutes: 45,
      bufferMinutes: 10,
      travel: defaultTravel(),
      color: COLORS[types.length % COLORS.length],
    },
  );
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof ProviderType>(k: K, v: ProviderType[K]) => setT((x) => ({ ...x, [k]: v }));
  const setTravel = <K extends keyof ProviderType['travel']>(k: K, v: ProviderType['travel'][K]) =>
    setT((x) => ({ ...x, travel: { ...x.travel, [k]: v } }));
  const inUse = providers.filter((p) => p.providerTypeId === t.id).length;

  const save = () => {
    if (!t.name.trim()) return setError('Give the provider type a name.');
    if (!t.defaultVisitMinutes) return setError('Set the default visit length.');
    upsert('providerTypes', { ...t, abbreviation: t.abbreviation.trim() || t.name.trim().slice(0, 3).toUpperCase() });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? t.name || 'Provider type' : 'New provider type' }} />
      {error ? <Notice tone="danger" text={error} /> : null}
      <Card>
        <Row wrap style={{ gap: 10 }}>
          <Field label="Name" value={t.name} onChangeText={(v) => set('name', v)} placeholder="e.g. Registered Nurse" style={{ flex: 2, minWidth: 200 }} />
          <Field label="Short label" value={t.abbreviation} onChangeText={(v) => set('abbreviation', v)} placeholder="RN" style={{ flex: 1, minWidth: 90 }} />
        </Row>
        <Muted style={{ marginBottom: 6, fontWeight: '600', color: '#334155' }}>Color on the schedule</Muted>
        <Row style={{ gap: 10, marginBottom: 6 }}>
          {COLORS.map((c) => (
            <Pressable
              key={c}
              onPress={() => set('color', c)}
              accessibilityLabel={`Color ${c}`}
              style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: t.color === c ? 3 : 0, borderColor: '#0f172a' }}
            />
          ))}
        </Row>
      </Card>

      <H2>Pay (what the office pays the provider)</H2>
      <Card>
        <Chips<PayBasis>
          label="Pay basis"
          options={[
            { value: 'per_visit', label: 'Per visit' },
            { value: 'per_hour', label: 'Per hour' },
          ]}
          value={t.payBasis}
          onChange={(v) => set('payBasis', v)}
        />
        <NumberField label={t.payBasis === 'per_visit' ? 'Rate per visit' : 'Hourly rate'} prefix="$" value={t.rate} onChange={(v) => set('rate', v ?? 0)} hint="Individual providers can have their own rate." />
      </Card>

      <H2>Scheduling</H2>
      <Card>
        <Row wrap style={{ gap: 10 }}>
          <NumberField label="Default visit length (min)" value={t.defaultVisitMinutes} onChange={(v) => set('defaultVisitMinutes', v ?? 0)} style={{ flex: 1, minWidth: 160 }} />
          <NumberField label="Gap after each visit (min)" value={t.bufferMinutes} onChange={(v) => set('bufferMinutes', v ?? 0)} hint="Charting, cleanup" style={{ flex: 1, minWidth: 160 }} />
        </Row>
        <Muted>Visit types can set their own length, which wins over this default.</Muted>
      </Card>

      <H2>Travel allowance</H2>
      <Card>
        <Row wrap style={{ gap: 10 }}>
          <NumberField label="Mileage rate" prefix="$ per mile" value={t.travel.mileageRate} onChange={(v) => setTravel('mileageRate', v ?? 0)} style={{ flex: 1, minWidth: 160 }} />
          <NumberField label="Miles not reimbursed per day" value={t.travel.dailyFreeMiles} onChange={(v) => setTravel('dailyFreeMiles', v ?? 0)} hint="Commute deduction, 0 for none" style={{ flex: 1, minWidth: 160 }} />
          <NumberField label="Flat allowance per visit" prefix="$" value={t.travel.flatPerVisit} onChange={(v) => setTravel('flatPerVisit', v ?? 0)} style={{ flex: 1, minWidth: 160 }} />
        </Row>
        <Toggle label="Pay for time spent driving" value={t.travel.payTravelTime} onChange={(v) => setTravel('payTravelTime', v)} hint="Added to the provider's invoice." />
        {t.travel.payTravelTime ? (
          <NumberField label="Travel time hourly rate" prefix="$" value={t.travel.travelHourlyRate} onChange={(v) => setTravel('travelHourlyRate', v ?? 0)} />
        ) : null}
        <Muted>Mileage and the flat allowance go on the travel reimbursement PDF the provider uploads to their expenses app.</Muted>
      </Card>

      <Row wrap style={{ gap: 10, marginTop: 8 }}>
        <Button title="Save" icon="checkmark" onPress={save} />
        <Button title="Cancel" kind="ghost" onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        {existing ? (
          inUse ? (
            <Muted style={{ alignSelf: 'center' }}>Used by {inUse} provider{inUse === 1 ? '' : 's'}, can't delete.</Muted>
          ) : confirmDelete ? (
            <Button
              title="Yes, delete"
              kind="danger"
              onPress={() => {
                remove('providerTypes', t.id);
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
