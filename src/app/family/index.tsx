import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, ScrollView, Switch, View } from 'react-native';
import { FButton, FCard, FChoice, FField, FText, ScaleContext, useFamilyPractice } from '../../components/family';
import { colors } from '../../components/ui';
import { dueAtFor, responseHours, withEvent } from '../../lib/requests';
import { useStore } from '../../lib/store';
import type { ContactPreference, Patient, PreferredWindow, Recurrence, VisitRequest } from '../../lib/types';
import { addDays, formatDate, newId, today } from '../../lib/util';

type Who = 'me' | 'family' | 'caregiver';
const REPEATS: Record<string, Recurrence | undefined> = {
  no: undefined,
  weekly: { everyDays: 7, count: 4, sameProvider: true },
  twice: { everyDays: 3.5, count: 8, sameProvider: true },
  unsure: undefined,
};

export default function FamilyRequest() {
  const router = useRouter();
  const { db, transact, loadDemo } = useStore();
  const practice = useFamilyPractice();
  const [big, setBig] = useState(false);
  const [who, setWho] = useState<Who | undefined>(undefined);
  const [patient, setPatient] = useState({ name: '', phone: '', dob: '', address: '', notes: '' });
  const [me, setMe] = useState({ name: '', relationship: '', phone: '', email: '', remote: false, permission: false, notify: true });
  const [visitTypeId, setVisitTypeId] = useState<string | undefined>(undefined);
  const [urgent, setUrgent] = useState<'no' | 'yes' | undefined>(undefined);
  const [when, setWhen] = useState<'soon' | string>('soon');
  const [window, setWindow] = useState<PreferredWindow>('any');
  const [repeat, setRepeat] = useState<string>('no');
  const [contact, setContact] = useState<ContactPreference>('call');
  const [details, setDetails] = useState('');
  const [error, setError] = useState('');

  if (!practice) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20, maxWidth: 560, alignSelf: 'center', width: '100%' }}>
        <Stack.Screen options={{ title: 'Request a home visit' }} />
        <FCard>
          <FText bold size={20}>No practice is set up on this device yet.</FText>
          <FText muted style={{ marginTop: 6, marginBottom: 10 }}>Load the demo practice to try the family request form.</FText>
          <FButton title="Load demo practice" onPress={() => loadDemo(false)} />
        </FCard>
      </ScrollView>
    );
  }

  const visitTypes = db.visitTypes.filter((v) => v.practiceId === practice.id && (practice.allowNonMedical || v.category !== 'non_medical'));
  const forOther = who === 'family' || who === 'caregiver';
  const call = () => Linking.openURL(`tel:${practice.phone.replace(/[^\d+]/g, '')}`).catch(() => {});

  const submit = () => {
    if (!who) return setError('Tell us who the visit is for.');
    if (!patient.name.trim() || !patient.address.trim()) return setError("Enter the patient's name and home address.");
    if (!patient.phone.trim()) return setError("Enter the patient's phone number.");
    if (forOther && (!me.name.trim() || (!me.phone.trim() && !me.email.trim()))) return setError('Enter your name and a phone number or email so the office can reach you.');
    if (!visitTypeId) return setError('Choose the kind of visit.');
    if (!urgent) return setError('Tell us whether this is urgent.');
    const digits = (s: string) => s.replace(/\D/g, '');
    const existing = db.patients.find(
      (p) => p.practiceId === practice.id && ((digits(p.phone) && digits(p.phone) === digits(patient.phone)) || p.name.trim().toLowerCase() === patient.name.trim().toLowerCase()),
    );
    const newPatient: Patient | undefined = existing
      ? undefined
      : { id: newId('pat_'), practiceId: practice.id, name: patient.name.trim(), phone: patient.phone.trim(), email: '', dateOfBirth: patient.dob.trim(), location: { address: patient.address.trim() }, notes: patient.notes.trim() };
    const createdAt = new Date().toISOString();
    const isUrgent = urgent === 'yes';
    const req: VisitRequest = withEvent(
      {
        id: newId('req_'),
        practiceId: practice.id,
        source: 'family_form',
        patientId: existing?.id ?? newPatient!.id,
        visitTypeId,
        preferredDate: when === 'soon' ? today() : when,
        preferredWindow: window,
        reason: [details.trim(), repeat === 'unsure' ? 'Not sure whether repeat visits are needed.' : ''].filter(Boolean).join(' '),
        status: 'open',
        createdAt,
        urgency: isUrgent ? 'urgent' : 'routine',
        urgentReason: isUrgent ? details.trim() || 'Asked as urgent on the request form' : undefined,
        dueAt: dueAtFor(practice, isUrgent ? 'urgent' : 'routine', createdAt),
        recurrence: REPEATS[repeat],
        prefersCall: contact === 'call' ? true : undefined,
        requester: forOther
          ? {
              relation: who === 'caregiver' ? 'caregiver' : 'family',
              name: me.name.trim(),
              relationship: me.relationship.trim(),
              phone: me.phone.trim(),
              email: me.email.trim(),
              contactPreference: contact,
              patientPermission: me.permission,
              notifyOnArrival: me.permission && me.notify,
              remote: me.remote,
            }
          : { relation: 'patient', name: patient.name.trim(), relationship: '', phone: patient.phone.trim(), email: '', contactPreference: contact, patientPermission: true, notifyOnArrival: false, remote: false },
      },
      'Request received',
      createdAt,
    );
    transact((d) => ({ ...d, patients: newPatient ? [...d.patients, newPatient] : d.patients, requests: [...d.requests, req] }));
    router.replace(`/family/status/${req.id}`);
  };

  const dates = [1, 2, 3, 4, 5, 6, 7].map((n) => addDays(today(), n));

  return (
    <ScaleContext.Provider value={big ? 1.3 : 1}>
      <Stack.Screen options={{ title: 'Request a home visit' }} />
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 620, alignSelf: 'center', width: '100%' }} keyboardShouldPersistTaps="handled">
        <FText bold size={24}>{practice.name}</FText>
        <FText muted style={{ marginBottom: 12 }}>Request a visit at home for yourself or someone you care for. The office answers every request.</FText>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <FText bold>Larger text</FText>
          <Switch value={big} onValueChange={setBig} trackColor={{ true: colors.primary, false: '#cbd5e1' }} accessibilityLabel="Larger text" />
        </View>

        <FCard>
          <FText bold size={18}>Rather talk to someone?</FText>
          <FText muted style={{ marginBottom: 6 }}>Call the office at {practice.phone}. You don't have to use this form.</FText>
          <FButton title={`Call ${practice.phone}`} kind="secondary" onPress={call} />
          <FText size={15} style={{ color: colors.danger, marginTop: 6 }}>For a medical emergency, call 911.</FText>
        </FCard>

        <FCard>
          <FChoice<Who>
            label="Who is the visit for?"
            value={who}
            onChange={setWho}
            options={[
              { value: 'me', label: 'Me' },
              { value: 'family', label: 'A family member', hint: 'For example your mother or father, even if you live in another state.' },
              { value: 'caregiver', label: 'Someone I care for as a caregiver or aide' },
            ]}
          />
        </FCard>

        {who ? (
          <>
            <FCard>
              <FText bold size={18} style={{ marginBottom: 10 }}>{forOther ? 'About the patient' : 'About you'}</FText>
              <FField label="Full name" value={patient.name} onChangeText={(t) => setPatient((p) => ({ ...p, name: t }))} />
              <FField label="Phone number" value={patient.phone} onChangeText={(t) => setPatient((p) => ({ ...p, phone: t }))} keyboardType="phone-pad" />
              <FField label="Date of birth" value={patient.dob} onChangeText={(t) => setPatient((p) => ({ ...p, dob: t }))} placeholder="MM/DD/YYYY" />
              <FField label="Home address for the visit" value={patient.address} onChangeText={(t) => setPatient((p) => ({ ...p, address: t }))} />
              <FField label="Anything the provider should know to get in" value={patient.notes} onChangeText={(t) => setPatient((p) => ({ ...p, notes: t }))} placeholder="Gate code, ring twice, dog in the yard" />
            </FCard>

            {forOther ? (
              <FCard>
                <FText bold size={18} style={{ marginBottom: 10 }}>About you</FText>
                <FField label="Your name" value={me.name} onChangeText={(t) => setMe((m) => ({ ...m, name: t }))} />
                <FField label={who === 'caregiver' ? 'Your role' : 'How you are related'} value={me.relationship} onChangeText={(t) => setMe((m) => ({ ...m, relationship: t }))} placeholder={who === 'caregiver' ? 'Home aide, neighbor, friend' : 'Daughter, son, spouse'} />
                <FField label="Your phone" value={me.phone} onChangeText={(t) => setMe((m) => ({ ...m, phone: t }))} keyboardType="phone-pad" />
                <FField label="Your email" value={me.email} onChangeText={(t) => setMe((m) => ({ ...m, email: t }))} keyboardType="email-address" autoCapitalize="none" />
                <ToggleRow label="I live in another city or state" value={me.remote} onChange={(v) => setMe((m) => ({ ...m, remote: v }))} />
                <ToggleRow
                  label="The patient agrees that I can see visit times and updates"
                  hint="The office confirms this with the patient. Until then you'll only see that the request was received."
                  value={me.permission}
                  onChange={(v) => setMe((m) => ({ ...m, permission: v }))}
                />
                {me.permission ? <ToggleRow label="Let me know when the provider is on the way and when they arrive" value={me.notify} onChange={(v) => setMe((m) => ({ ...m, notify: v }))} /> : null}
              </FCard>
            ) : null}

            <FCard>
              <FChoice
                label="What kind of visit?"
                value={visitTypeId}
                onChange={setVisitTypeId}
                options={visitTypes.map((v) => ({ value: v.id, label: v.name, hint: v.description || (v.category === 'non_medical' ? 'Non-medical help' : undefined) }))}
              />
              <FChoice
                label="Is it urgent?"
                value={urgent}
                onChange={setUrgent}
                options={[
                  { value: 'no', label: 'No, it can be scheduled normally' },
                  { value: 'yes', label: 'Yes, it needs someone soon', hint: `A nurse or provider at the office decides how soon. They aim to call within ${responseHours(practice, 'urgent')} hours. For an emergency, call 911.` },
                ]}
              />
              <FField label="What's going on" value={details} onChangeText={setDetails} multiline placeholder="For example: wound dressing needs changing, new cough, follow-up after hospital stay" />
            </FCard>

            <FCard>
              <FChoice
                label="When would you like the visit?"
                value={when}
                onChange={setWhen}
                options={[{ value: 'soon', label: 'As soon as possible' }, ...dates.map((d) => ({ value: d, label: formatDate(d, { weekday: true }) }))]}
              />
              <FChoice<PreferredWindow>
                label="Time of day"
                value={window}
                onChange={setWindow}
                options={[
                  { value: 'any', label: 'Any time' },
                  { value: 'morning', label: 'Morning' },
                  { value: 'afternoon', label: 'Afternoon' },
                ]}
              />
              <FChoice
                label="Will this need repeat visits?"
                value={repeat}
                onChange={setRepeat}
                options={[
                  { value: 'no', label: 'No, just one visit' },
                  { value: 'weekly', label: 'Yes, about once a week', hint: 'The office will confirm how many and try to send the same person.' },
                  { value: 'twice', label: 'Yes, about twice a week' },
                  { value: 'unsure', label: "I'm not sure" },
                ]}
              />
            </FCard>

            <FCard>
              <FChoice<ContactPreference>
                label="How should the office reach you?"
                value={contact}
                onChange={setContact}
                options={[
                  { value: 'call', label: 'Phone call' },
                  { value: 'text', label: 'Text message' },
                  { value: 'email', label: 'Email' },
                ]}
              />
            </FCard>

            {error ? <FText style={{ color: colors.danger, marginBottom: 8 }} bold>{error}</FText> : null}
            <FButton title="Send request" onPress={submit} />
            <FText muted size={14} style={{ marginTop: 8 }}>
              Demo: use made-up details only. In the live version this form and the status page are private to the patient and the people they approve.
            </FText>
          </>
        ) : null}
      </ScrollView>
    </ScaleContext.Provider>
  );
}

function ToggleRow({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <FText bold size={16}>{label}</FText>
        {hint ? <FText muted size={14}>{hint}</FText> : null}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.primary, false: '#cbd5e1' }} accessibilityLabel={label} />
    </View>
  );
}
