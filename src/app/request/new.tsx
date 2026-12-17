import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { PatientForm } from '../../components/PatientForm';
import { Button, Card, Chips, Field, H2, ListItem, Muted, Notice, Screen } from '../../components/ui';
import { usePractice, usePracticeRecords, useStore } from '../../lib/store';
import type { Patient, PreferredWindow, VisitRequest } from '../../lib/types';
import { addDays, formatDate, newId, today } from '../../lib/util';

export default function NewRequest() {
  const router = useRouter();
  const practice = usePractice();
  const { transact } = useStore();
  const patients = usePracticeRecords('patients');
  const visitTypes = usePracticeRecords('visitTypes');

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

  const matches = patients
    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 8);

  const save = () => {
    const pid = mode === 'existing' ? patientId : patient.id;
    if (!pid || (mode === 'new' && !patient.name.trim())) return setError('Choose a patient or enter a new one.');
    if (!visitTypeId) return setError('Choose a visit type. Add visit types in Setup first.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return setError('Preferred date must look like 2026-12-31.');
    const request: VisitRequest = {
      id: newId('req_'),
      practiceId: practice.id,
      source: 'manual',
      patientId: pid,
      visitTypeId,
      preferredDate: date,
      preferredWindow: window,
      reason,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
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
        <H2 style={{ marginTop: 0 }}>Visit</H2>
        <Chips label="Visit type" options={visitTypes.map((v) => ({ value: v.id, label: v.name }))} value={visitTypeId} onChange={setVisitTypeId} />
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
      </Card>
      <Button title="Save and pick a provider" icon="arrow-forward" onPress={save} />
    </Screen>
  );
}
