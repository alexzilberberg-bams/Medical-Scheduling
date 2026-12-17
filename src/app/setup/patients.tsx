import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Button, Card, Empty, Field, ListItem, Screen } from '../../components/ui';
import { hasCoords } from '../../lib/travel';
import { usePracticeRecords } from '../../lib/store';

export default function Patients() {
  const router = useRouter();
  const patients = usePracticeRecords('patients');
  const [q, setQ] = useState('');
  const list = patients
    .filter((p) => `${p.name} ${p.location.address} ${p.phone}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Patients' }} />
      <Field label="Search" value={q} onChangeText={setQ} placeholder="Name, address or phone" />
      <Button title="Add patient" icon="add" kind="secondary" onPress={() => router.push('/setup/patient/new')} style={{ alignSelf: 'flex-start', marginBottom: 12 }} />
      <Card>
        {list.length ? (
          list.map((p) => (
            <ListItem
              key={p.id}
              title={p.name}
              subtitle={`${p.location.address}${hasCoords(p.location) ? '' : ' · not mapped'}`}
              onPress={() => router.push(`/setup/patient/${p.id}`)}
            />
          ))
        ) : (
          <Empty text="No patients found." />
        )}
      </Card>
    </Screen>
  );
}
