import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Badge, Button, Card, Chips, Empty, ListItem, Row, Screen } from '../../components/ui';
import { useLookups } from '../../lib/hooks';
import { usePracticeRecords } from '../../lib/store';
import type { RequestStatus } from '../../lib/types';
import { formatDate, formatDateTime } from '../../lib/util';

const WINDOW_LABEL = { any: 'any time', morning: 'morning', afternoon: 'afternoon' } as const;

export default function Requests() {
  const router = useRouter();
  const requests = usePracticeRecords('requests');
  const visits = usePracticeRecords('visits');
  const l = useLookups();
  const [status, setStatus] = useState<RequestStatus>('open');

  const list = requests
    .filter((r) => r.status === status)
    .sort((a, b) => a.preferredDate.localeCompare(b.preferredDate) || a.createdAt.localeCompare(b.createdAt));

  return (
    <Screen>
      <Row wrap style={{ gap: 10, marginBottom: 12 }}>
        <Button title="New request" icon="add" onPress={() => router.push('/request/new')} />
        <Button title="Import from Visit Connect" kind="secondary" icon="cloud-download-outline" onPress={() => router.push('/request/import')} />
      </Row>
      <Chips
        options={[
          { value: 'open', label: `Open (${requests.filter((r) => r.status === 'open').length})` },
          { value: 'scheduled', label: 'Scheduled' },
          { value: 'cancelled', label: 'Cancelled' },
        ]}
        value={status}
        onChange={setStatus}
      />
      <Card>
        {list.length ? (
          list.map((r) => {
            const visit = r.visitId ? visits.find((v) => v.id === r.visitId) : undefined;
            const subtitle =
              status === 'scheduled' && visit
                ? `${l.visitType(r.visitTypeId)?.name} · ${formatDateTime(visit.start)} with ${l.provider(visit.providerId)?.name ?? '—'}`
                : `${l.visitType(r.visitTypeId)?.name ?? 'Visit'} · wants ${formatDate(r.preferredDate, { weekday: true })}, ${WINDOW_LABEL[r.preferredWindow]}`;
            return (
              <ListItem
                key={r.id}
                title={l.patient(r.patientId)?.name ?? 'Patient'}
                subtitle={subtitle}
                right={r.source === 'visit_connect' ? <Badge text="Visit Connect" tone="info" /> : <Badge text="Manual" />}
                onPress={() => router.push(`/request/${r.id}`)}
              />
            );
          })
        ) : (
          <Empty text={status === 'open' ? 'No open requests. New bookings from Visit Connect will show up here.' : 'Nothing here yet.'} />
        )}
      </Card>
    </Screen>
  );
}
