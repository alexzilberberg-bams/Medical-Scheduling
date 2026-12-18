import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { PatientForm } from '../../components/PatientForm';
import { OwnerChips, RecurrenceFields, RequesterFields, UrgencyFields, emptyRequester } from '../../components/RequestOptions';
import { Button, Card, Chips, Field, H2, ListItem, Muted, Notice, Screen, Toggle } from '../../components/ui';
import { dueAtFor, withEvent } from '../../lib/requests';
import { useSession, usePractice, usePracticeRecords, useStore } from '../../lib/store';
import type { Patient, PreferredWindow, Recurrence, Requester, Urgency, VisitRequest } from '../../lib/types';
import { addDays, formatDate, newId, today } from '../../lib/util';

export default function NewRequest() {
  const router = useRouter();
  const practice = usePractice();
  const { db, transact } = useStore();
  const { user } = useSession();
  const patients = usePracticeRecords('patients');
  const visitTypes = usePracticeRecords('visitTypes').filter((v) => practice.allowNonMedical || v.category !== 'non_medical');

  const [mode, setMode] = useState<'existing' | 'new'>(patients.length ? 'existing' : 'new');
  const [search, setSearch] = useState('');
  const [patientId, setPatientId] = useState<string | null>(null);
  const [patient, setPatient] = useState<Patient>({
    id: newId('pat_'),
    practiceId: practice.id,
    name: '',
    phone: '',
    email: '',
    dateOfBirth: '',
    location: { address: '' },
    notes: '',
  });
  const [visitTypeId, setVisitTypeId] = useState(visitTypes[0]?.id ?? '');
  const [date, setDate] = useState(addDays(today(), 1));
  const [window, setWindow] = useState<PreferredWindow>('any');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [requester, setRequester] = useState<Requester>(emptyRequester('staff'));
  const [urgency, setUrgency] = useState<{ urgency: Urgency; reason: string; triagedBy: string }>({ urgency: 'routine', reason: '', triagedBy: user?.name ?? '' });
  const [recurrence, setRecurrence] = useState<Recurrence | undefined>(undefined);
  const [ownerUserId, setOwnerUserId] = useState<string | undefined>(user && user.role !== 'provider' ? user.id : undefined);
  const [prefersCall, setPrefersCall] = useState(false);

  const matches = patients
    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8);

  const save = () => {
    const pid = mode === 'existing' ? patientId : patient.id;
    if (!pid || (mode === 'new' && !patient.name.trim())) return setError('Choose a patient or enter a new one.');
    if (!visitTypeId) return setError('Choose a visit type. Add visit types in Setup first.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Preferred date must look like 2026-12-31.');
    const third = requester.relation !== 'staff' && requester.relation !== 'patient';
    if (third && !requester.name.trim()) return setError("Enter the name of the person asking for the visit.");
    if (third && !requester.phone.trim() && !requester.email.trim()) return setError('Enter a phone number or email for the person asking.');
    if (urgency.urgency === 'urgent' && !urgency.reason.trim()) return setError("Say why the visit is urgent, so the provider knows what they're walking into.");
    const createdAt = new Date().toISOString();
    const request: VisitRequest = withEvent(
      {
        id: newId('req_'),
        practiceId: practice.id,
        source: 'manual',
        patientId: pid,
        visitTypeId,
        preferredDate: date,
        preferredWindow: window,
        reason,
        status: 'open',
        createdAt,
        requester: requester.relation === 'staff' ? undefined : requester,
        urgency: urgency.urgency,
        urgentReason: urgency.urgency === 'urgent' ? urgency.reason.trim() : undefined,
        triagedBy: urgency.urgency === 'urgent' ? urgency.triagedBy.trim() || user?.name : undefined,
        ownerUserId,
        dueAt: dueAtFor(practice, urgency.urgency, createdAt),
        recurrence,
        prefersCall: prefersCall || requester.contactPreference === 'call' ? true : undefined,
      },
      'Request received',
      createdAt,
    );
    transact((d) => ({
      ...d,
      patients: mode === 'new' ? [...d.patients, patient] : d.patients,
      requests: [...d.requests, request],
    }));
    router.replace(`/request/${request.id}`);
  };

  const quickDates = [0, 1, 2, 3, 7].map((n) => addDays(today(), n));

  return (
    <Screen>
      <Stack.Screen options={{ title: 'New visit request' }} />
      {error ? <Notice tone="danger" text={error} /> : null}
      <Card>
        <H2 style={{ marginTop: 0 }}>Patient</H2>
        <Chips
          options={[
            { value: 'existing', label: 'Existing patient' },
            { value: 'new', label: 'New patient' },
          ]}
          value={mode}
          onChange={setMode}
        />
        {mode === 'existing' ? (
          <>
            <Field label="Search" value={search} onChangeText={setSearch} placeholder="Type a name" />
            {matches.map((p) => (
              <ListItem
                key={p.id}
                title={p.name}
                subtitle={p.location.address}
                right={patientId === p.id ? <Muted style={{ color: '#0f766e', fontWeight: '700' }}>Selected</Muted> : undefined}
                onPress={() => setPatientId(p.id)}
              />
            ))}
            {!matches.length ? <Muted>No patients found.</Muted> : null}
          </>
        ) : (
          <PatientForm value={patient} onChange={setPatient} />
        )}
      </Card>

      <Card>
        <H2 style={{ marginTop: 0 }}>Who asked</H2>
        <RequesterFields value={requester} onChange={setRequester} />
        <Toggle label="Patient prefers a phone call" hint="The office calls to confirm instead of relying on texts or the status page." value={prefersCall} onChange={setPrefersCall} />
      </Card>

      <Card>
        <H2 style={{ marginTop: 0 }}>Visit</H2>
        <Chips
          label="Visit type"
          options={visitTypes.map((v) => ({ value: v.id, label: v.category === 'non_medical' ? `${v.name} (non-medical)` : v.name }))}
          value={visitTypeId}
          onChange={setVisitTypeId}
        />
        <UrgencyFields practice={practice} urgency={urgency.urgency} reason={urgency.reason} triagedBy={urgency.triagedBy} onChange={setUrgency} />
        <Chips
          label="Preferred date"
          options={quickDates.map((d) => ({ value: d, label: formatDate(d, { weekday: true }) }))}
          value={date}
          onChange={setDate}
        />
        <Field label="Or type a date" value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
        <Chips
          label="Time of day"
          options={[
            { value: 'any', label: 'Any time' },
            { value: 'morning', label: 'Morning' },
            { value: 'afternoon', label: 'Afternoon' },
          ]}
          value={window}
          onChange={setWindow}
        />
        <Field label="Reason / notes" value={reason} onChangeText={setReason} multiline />
        <RecurrenceFields value={recurrence} onChange={setRecurrence} />
      </Card>

      <Card>
        <H2 style={{ marginTop: 0 }}>Handling</H2>
        <OwnerChips users={db.users} practiceId={practice.id} value={ownerUserId} onChange={setOwnerUserId} />
        <Muted>Due {urgency.urgency === 'urgent' ? 'within the urgent response time' : 'within the routine response time'} set in Practice details.</Muted>
      </Card>
      <Button title="Save and pick a provider" icon="arrow-forward" onPress={save} />
    </Screen>
  );
}
