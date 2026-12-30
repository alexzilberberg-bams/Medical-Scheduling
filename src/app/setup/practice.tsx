import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { LocationField } from '../../components/LocationField';
import { Button, Card, Chips, Field, H2, Muted, Notice, NumberField, Row, Screen, Toggle, colors } from '../../components/ui';
import { DEFAULT_ROUTINE_HOURS, DEFAULT_URGENT_HOURS } from '../../lib/requests';
import { DEFAULT_NEW_PATIENT_MONTHS } from '../../lib/stages';
import { usePractice, useStore } from '../../lib/store';
import type { OrganizationType, Practice } from '../../lib/types';

function TagList({ items, onRemove }: { items: string[]; onRemove: (s: string) => void }) {
  return (
    <Row wrap style={{ gap: 8, marginBottom: 10 }}>
      {items.map((s) => (
        <Pressable key={s} onPress={() => onRemove(s)} style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}>
          <Text style={{ color: colors.text, fontSize: 13 }}>{s}</Text>
          <Text style={{ color: colors.muted, marginLeft: 6 }}>✕</Text>
        </Pressable>
      ))}
      {!items.length ? <Muted>None yet.</Muted> : null}
    </Row>
  );
}

export default function PracticeEditor() {
  const router = useRouter();
  const practice = usePractice();
  const { upsert } = useStore();
  const [p, setP] = useState<Practice>(practice);
  const [newSpecialty, setNewSpecialty] = useState('');
  const [newQual, setNewQual] = useState('');
  const set = <K extends keyof Practice>(k: K, v: Practice[K]) => setP((x) => ({ ...x, [k]: v }));
  const addTo = (k: 'specialties' | 'qualifications', v: string, clear: () => void) => {
    const t = v.trim();
    if (t && !p[k].includes(t)) set(k, [...p[k], t]);
    clear();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Practice details' }} />
      <Card>
        <Field label="Practice name" value={p.name} onChangeText={(v) => set('name', v)} />
        <Row wrap style={{ gap: 10 }}>
          <Field label="Phone" value={p.phone} onChangeText={(v) => set('phone', v)} style={{ flex: 1, minWidth: 160 }} />
          <Field label="Email" value={p.email} onChangeText={(v) => set('email', v)} autoCapitalize="none" style={{ flex: 1, minWidth: 160 }} />
        </Row>
        <LocationField label="Office address" value={p.location} onChange={(v) => set('location', v)} />
      </Card>

      <H2>Who you are</H2>
      <Card>
        <Chips
          label="Type of organization"
          options={[
            { value: 'house_call_practice', label: 'Medical practice that makes house calls' },
            { value: 'home_health_agency', label: 'Home health agency' },
            { value: 'home_care_agency', label: 'Non-medical home care company' },
          ]}
          value={p.organizationType ?? 'home_health_agency'}
          onChange={(v: OrganizationType) => set('organizationType', v)}
        />
        <Toggle
          label="Offer non-medical help"
          hint="Rides to appointments, errands, light housekeeping. These use different staff and are usually paid differently, so they show as their own category."
          value={!!p.allowNonMedical}
          onChange={(v) => set('allowNonMedical', v)}
        />
      </Card>

      <H2>Response times</H2>
      <Card>
        <Muted style={{ marginBottom: 8 }}>Every request gets a due time from these. Overdue requests are flagged in the inbox.</Muted>
        <Row wrap style={{ gap: 10 }}>
          <NumberField label="Urgent: schedule within (hours)" value={p.urgentResponseHours ?? DEFAULT_URGENT_HOURS} onChange={(v) => set('urgentResponseHours', Math.max(1, v ?? DEFAULT_URGENT_HOURS))} style={{ flex: 1, minWidth: 180 }} />
          <NumberField label="Routine: schedule within (hours)" value={p.routineResponseHours ?? DEFAULT_ROUTINE_HOURS} onChange={(v) => set('routineResponseHours', Math.max(1, v ?? DEFAULT_ROUTINE_HOURS))} style={{ flex: 1, minWidth: 180 }} />
        </Row>
      </Card>

      <H2>Returning patients</H2>
      <Card>
        <NumberField
          label="Treat a patient as new after this many months without a visit"
          value={p.newPatientAfterMonths}
          onChange={(v) => set('newPatientAfterMonths', v ? Math.max(1, Math.round(v)) : undefined)}
          hint={`Their next request is set to a first visit, so it goes to whoever does first visits. Leave empty for ${DEFAULT_NEW_PATIENT_MONTHS} months.`}
        />
      </Card>

      <H2>Specialties</H2>
      <Card>
        <Muted style={{ marginBottom: 8 }}>Tap one to remove it. Providers and visit types pick from this list.</Muted>
        <TagList items={p.specialties} onRemove={(s) => set('specialties', p.specialties.filter((x) => x !== s))} />
        <Row style={{ gap: 8 }}>
          <Field label="" value={newSpecialty} onChangeText={setNewSpecialty} placeholder="Add a specialty" style={{ flex: 1, marginBottom: 0 }} />
          <Button title="Add" small kind="secondary" onPress={() => addTo('specialties', newSpecialty, () => setNewSpecialty(''))} />
        </Row>
      </Card>

      <H2>Qualifications</H2>
      <Card>
        <TagList items={p.qualifications} onRemove={(s) => set('qualifications', p.qualifications.filter((x) => x !== s))} />
        <Row style={{ gap: 8 }}>
          <Field label="" value={newQual} onChangeText={setNewQual} placeholder="Add a qualification or certification" style={{ flex: 1, marginBottom: 0 }} />
          <Button title="Add" small kind="secondary" onPress={() => addTo('qualifications', newQual, () => setNewQual(''))} />
        </Row>
      </Card>

      <H2>Patient reminders</H2>
      <Card>
        <Field label="Reminder message" value={p.reminderTemplate} onChangeText={(v) => set('reminderTemplate', v)} multiline />
        <Muted>Placeholders: {'{patient} {practice} {provider} {date} {time} {visitType} {phone}'}</Muted>
      </Card>

      <H2>Provider invoices</H2>
      <Card>
        <Row wrap style={{ gap: 10 }}>
          <Field label="Invoice number prefix" value={p.invoicePrefix} onChangeText={(v) => set('invoicePrefix', v)} style={{ flex: 1, minWidth: 140 }} />
          <NumberField label="Next invoice number" value={p.nextInvoiceNumber} onChange={(v) => set('nextInvoiceNumber', Math.max(1, Math.round(v ?? 1)))} style={{ flex: 1, minWidth: 140 }} />
        </Row>
      </Card>

      {!p.name.trim() ? <Notice tone="danger" text="Practice name is required." /> : null}
      <Row style={{ gap: 10 }}>
        <Button
          title="Save"
          icon="checkmark"
          disabled={!p.name.trim()}
          onPress={() => {
            upsert('practices', p);
            router.back();
          }}
        />
        <Button title="Cancel" kind="ghost" onPress={() => router.back()} />
      </Row>
    </Screen>
  );
}
