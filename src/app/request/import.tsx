import { Stack, useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Badge, Body, Button, Card, Chips, Field, H2, Muted, Notice, Row, Screen, colors } from '../../components/ui';
import { usePractice, usePracticeRecords, useStore } from '../../lib/store';
import { importBookings, parseBookings, previewBookings, sampleBookings, type PreviewRow } from '../../lib/visitConnect';
import { formatDate } from '../../lib/util';

export default function ImportVisitConnect() {
  const router = useRouter();
  const practice = usePractice();
  const { db, transact } = useStore();
  const visitTypes = usePracticeRecords('visitTypes');
  const [text, setText] = useState('');
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [done, setDone] = useState<number | null>(null);

  const parsed = useMemo(() => (text.trim() ? parseBookings(text) : { bookings: [] }), [text]);
  const rows: PreviewRow[] = useMemo(() => {
    const base = previewBookings(db, practice.id, parsed.bookings);
    return base.map((r, i) => (overrides[i] ? { ...r, visitTypeId: overrides[i] } : r));
  }, [db, practice.id, parsed.bookings, overrides]);
  const ready = rows.filter((r) => !r.errors.length && !r.duplicate && r.visitTypeId).length;

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Import from Visit Connect' }} />
      <Notice
        text="Until Visit Connect is connected directly, paste its bookings export here (JSON). Each booking becomes an open request, and new patients are added automatically."
      />
      {done !== null ? (
        <Card>
          <Notice tone="ok" text={`Imported ${done} request${done === 1 ? '' : 's'}.`} />
          <Button title="Go to requests" icon="arrow-forward" onPress={() => router.replace('/requests')} />
        </Card>
      ) : null}
      <Card>
        <Field
          label="Bookings JSON"
          value={text}
          onChangeText={(t) => {
            setText(t);
            setOverrides({});
            setDone(null);
          }}
          multiline
          placeholder='[{"bookingId":"VC-1001","patient":{...},"service":"Wound care","requestedDate":"2026-12-18"}]'
        />
        <Row wrap style={{ gap: 10 }}>
          <Button
            title="Load sample bookings"
            kind="secondary"
            icon="flask-outline"
            onPress={() => {
              setText(JSON.stringify(sampleBookings(visitTypes, practice.location), null, 2));
              setOverrides({});
              setDone(null);
            }}
          />
          {text ? <Button title="Clear" kind="ghost" onPress={() => setText('')} /> : null}
        </Row>
        {parsed.error ? <Notice tone="danger" text={parsed.error} /> : null}
      </Card>

      {rows.length ? (
        <>
          <H2>Preview</H2>
          {rows.map((r, i) => {
            const b = r.booking;
            return (
              <Card key={i}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Body bold>
                      {b?.patient?.firstName} {b?.patient?.lastName}
                    </Body>
                    <Muted>
                      {b?.service} · {b?.requestedDate ? formatDate(b.requestedDate, { weekday: true }) : '—'} · {b?.bookingId}
                    </Muted>
                    <Muted>{b?.patient?.address}</Muted>
                  </View>
                  {r.duplicate ? (
                    <Badge text="Already imported" tone="neutral" />
                  ) : r.errors.length ? (
                    <Badge text="Error" tone="danger" />
                  ) : r.visitTypeId ? (
                    <Badge text={r.existingPatientId ? 'Existing patient' : 'New patient'} tone="ok" />
                  ) : (
                    <Badge text="Needs visit type" tone="warn" />
                  )}
                </Row>
                {r.errors.length ? <Text style={{ color: colors.danger, marginTop: 6 }}>{r.errors.join(' · ')}</Text> : null}
                {!r.duplicate && !r.errors.length ? (
                  <View style={{ marginTop: 8 }}>
                    <Chips
                      label={r.visitTypeId && !overrides[i] ? 'Visit type (matched by name)' : 'Visit type'}
                      options={visitTypes.map((v) => ({ value: v.id, label: v.name }))}
                      value={r.visitTypeId ?? ''}
                      onChange={(v: string) => setOverrides((o) => ({ ...o, [i]: v }))}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}
          <Button
            title={`Import ${ready} booking${ready === 1 ? '' : 's'}`}
            icon="cloud-download-outline"
            disabled={!ready}
            onPress={() => {
              const res = importBookings(db, practice.id, rows);
              transact(() => res.db);
              setDone(res.imported);
              setText('');
            }}
          />
        </>
      ) : null}
    </Screen>
  );
}
