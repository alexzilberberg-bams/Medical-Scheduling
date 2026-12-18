import React from 'react';
import { View } from 'react-native';
import { owners, recurrenceLabel, responseHours } from '../lib/requests';
import type { ContactPreference, ID, Practice, Recurrence, Requester, RequesterRelation, Urgency, User } from '../lib/types';
import { Chips, Field, Muted, Notice, NumberField, Row, Toggle } from './ui';

export const RELATION_LABEL: Record<RequesterRelation, string> = {
  patient: 'Patient',
  family: 'Family member',
  caregiver: 'Caregiver',
  clinician: 'Clinician / referral',
  staff: 'Office',
};

export function emptyRequester(relation: RequesterRelation = 'family'): Requester {
  return { relation, name: '', phone: '', email: '', relationship: '', contactPreference: 'call', patientPermission: false, notifyOnArrival: false, remote: false };
}

/** Who asked for the visit. 'staff' means the office entered it for the patient. */
export function RequesterFields({ value, onChange }: { value: Requester; onChange: (r: Requester) => void }) {
  const set = <K extends keyof Requester>(k: K, v: Requester[K]) => onChange({ ...value, [k]: v });
  const thirdParty = value.relation === 'family' || value.relation === 'caregiver';
  return (
    <View>
      <Chips
        label="Who is asking"
        options={(['staff', 'patient', 'family', 'caregiver', 'clinician'] as RequesterRelation[]).map((r) => ({ value: r, label: RELATION_LABEL[r] }))}
        value={value.relation}
        onChange={(r: RequesterRelation) => set('relation', r)}
      />
      {value.relation !== 'staff' && value.relation !== 'patient' ? (
        <>
          <Row wrap style={{ gap: 10 }}>
            <Field label="Their name" value={value.name} onChangeText={(t) => set('name', t)} style={{ flex: 1, minWidth: 160 }} />
            <Field
              label="Relationship"
              value={value.relationship}
              onChangeText={(t) => set('relationship', t)}
              placeholder={value.relation === 'clinician' ? "e.g. Dr. Patel's office" : 'e.g. Daughter, home aide'}
              style={{ flex: 1, minWidth: 160 }}
            />
          </Row>
          <Row wrap style={{ gap: 10 }}>
            <Field label="Phone" value={value.phone} onChangeText={(t) => set('phone', t)} keyboardType="phone-pad" style={{ flex: 1, minWidth: 140 }} />
            <Field label="Email" value={value.email} onChangeText={(t) => set('email', t)} autoCapitalize="none" keyboardType="email-address" style={{ flex: 1, minWidth: 160 }} />
          </Row>
        </>
      ) : null}
      {value.relation !== 'staff' ? (
        <Chips
          label="Best way to reach them"
          options={[
            { value: 'call', label: 'Phone call' },
            { value: 'text', label: 'Text' },
            { value: 'email', label: 'Email' },
          ]}
          value={value.contactPreference}
          onChange={(c: ContactPreference) => set('contactPreference', c)}
        />
      ) : null}
      {thirdParty ? (
        <>
          <Toggle label="Lives away from the patient" hint="e.g. a son or daughter in another state." value={value.remote} onChange={(v) => set('remote', v)} />
          <Toggle
            label="Patient gave permission to share visit status"
            hint="Required before this person sees visit times, the provider's name or arrival. Record how it was given in the notes."
            value={value.patientPermission}
            onChange={(v) => onChange({ ...value, patientPermission: v, notifyOnArrival: v ? value.notifyOnArrival : false })}
          />
          {value.patientPermission ? (
            <Toggle label="Tell them when the provider is on the way and arrives" value={value.notifyOnArrival} onChange={(v) => set('notifyOnArrival', v)} />
          ) : (
            <Muted style={{ marginBottom: 8 }}>Until permission is on file they only see that the request was received.</Muted>
          )}
        </>
      ) : null}
    </View>
  );
}

export function UrgencyFields({
  practice,
  urgency,
  reason,
  triagedBy,
  onChange,
}: {
  practice: Practice;
  urgency: Urgency;
  reason: string;
  triagedBy: string;
  onChange: (v: { urgency: Urgency; reason: string; triagedBy: string }) => void;
}) {
  return (
    <View>
      <Chips
        label="How soon"
        options={[
          { value: 'routine', label: `Routine (within ${responseHours(practice, 'routine')} h)` },
          { value: 'urgent', label: `Urgent (within ${responseHours(practice, 'urgent')} h)` },
        ]}
        value={urgency}
        onChange={(u: Urgency) => onChange({ urgency: u, reason, triagedBy })}
      />
      {urgency === 'urgent' ? (
        <>
          <Row wrap style={{ gap: 10 }}>
            <Field label="Why it's urgent" value={reason} onChangeText={(t) => onChange({ urgency, reason: t, triagedBy })} placeholder="e.g. New fever, wound draining" style={{ flex: 2, minWidth: 200 }} />
            <Field label="Decided by" value={triagedBy} onChangeText={(t) => onChange({ urgency, reason, triagedBy: t })} placeholder="Nurse or provider on call" style={{ flex: 1, minWidth: 150 }} />
          </Row>
          <Notice tone="warn" text="Urgent requests go to the top of the inbox. When no one has room, routine visits that overlap can be moved back to the inbox while booking. Emergencies go to 911." />
        </>
      ) : null}
    </View>
  );
}

const REPEAT_OPTIONS: { value: string; label: string; days: number }[] = [
  { value: 'none', label: 'One visit', days: 0 },
  { value: '1', label: 'Daily', days: 1 },
  { value: '3.5', label: 'Twice a week', days: 3.5 },
  { value: '7', label: 'Weekly', days: 7 },
  { value: '14', label: 'Every 2 weeks', days: 14 },
];

export function RecurrenceFields({ value, onChange }: { value: Recurrence | undefined; onChange: (r: Recurrence | undefined) => void }) {
  return (
    <View>
      <Chips
        label="Repeat"
        options={REPEAT_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
        value={value ? String(value.everyDays) : 'none'}
        onChange={(v: string) => {
          const opt = REPEAT_OPTIONS.find((o) => o.value === v)!;
          onChange(opt.days ? { everyDays: opt.days, count: value?.count ?? 6, sameProvider: value?.sameProvider ?? true } : undefined);
        }}
      />
      {value ? (
        <>
          <Row wrap style={{ gap: 10, alignItems: 'flex-start' }}>
            <NumberField label="Number of visits" value={value.count} onChange={(n) => onChange({ ...value, count: Math.max(2, Math.min(30, Math.round(n ?? 2))) })} style={{ width: 160 }} />
          </Row>
          <Toggle label="Same provider every visit when possible" hint="Booking tries the same provider and time first." value={value.sameProvider} onChange={(v) => onChange({ ...value, sameProvider: v })} />
          <Muted style={{ marginBottom: 8 }}>{recurrenceLabel(value)}. You pick the first visit; the rest are booked for you.</Muted>
        </>
      ) : null}
    </View>
  );
}

export function OwnerChips({ users, practiceId, value, onChange }: { users: User[]; practiceId: ID; value: ID | undefined; onChange: (id: ID | undefined) => void }) {
  const list = owners(users, practiceId);
  return (
    <Chips
      label="Owner (who makes sure it gets scheduled)"
      options={[{ value: '__none', label: 'Unassigned' }, ...list.map((u) => ({ value: u.id, label: u.name }))]}
      value={value ?? '__none'}
      onChange={(v: string) => onChange(v === '__none' ? undefined : v)}
    />
  );
}
