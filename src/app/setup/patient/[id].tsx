import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { PatientForm } from '../../../components/PatientForm';
import { VisitRow } from '../../../components/VisitRow';
import { Button, Card, H2, Muted, Notice, Row, Screen } from '../../../components/ui';
import { recomputeDayTravel } from '../../../lib/scheduling';
import { usePractice, usePracticeRecords, useStore } from '../../../lib/store';
import type { Patient } from '../../../lib/types';
import { datePart, newId } from '../../../lib/util';

export default function PatientEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const practice = usePractice();
  const { transact } = useStore();
  const patients = usePracticeRecords('patients');
  const visits = usePracticeRecords('visits');
  const existing = patients.find((p) => p.id === id);
  const [p, setP] = useState<Patient>(
    existing ?? { id: newId('pat_'), practiceId: practice.id, name: '', phone: '', email: '', dateOfBirth: '', location: { address: '' }, notes: '' },
  );
  const [error, setError] = useState('');
  const history = visits.filter((v) => v.patientId === p.id).sort((a, b) => b.start.localeCompare(a.start));

  const save = () => {
    if (!p.name.trim()) return setError('Enter the patient name.');
    transact((d) => {
      let next = { ...d, patients: existing ? d.patients.map((x) => (x.id === p.id ? p : x)) : [...d.patients, p] };
      // An address change moves this patient's visits, so refresh travel for those days.
      if (existing && JSON.stringify(existing.location) !== JSON.stringify(p.location)) {
        const days = new Set(next.visits.filter((v) => v.patientId === p.id).map((v) => `${v.providerId}|${datePart(v.start)}`));
        days.forEach((k) => {
          const [pid, date] = k.split('|');
          next = recomputeDayTravel(next, pid, date);
        });
      }
      return next;
    });
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? p.name || 'Patient' : 'New patient' }} />
      {error ? <Notice tone="danger" text={error} /> : null}
      <Card>
        <PatientForm value={p} onChange={setP} />
      </Card>
      <Row style={{ gap: 10 }}>
        <Button title="Save" icon="checkmark" onPress={save} />
        <Button title="Cancel" kind="ghost" onPress={() => router.back()} />
      </Row>
      {existing ? (
        <>
          <H2>Visits</H2>
          {history.length ? history.map((v) => <VisitRow key={v.id} visit={v} showDate />) : <Muted>No visits yet.</Muted>}
        </>
      ) : null}
    </Screen>
  );
}
