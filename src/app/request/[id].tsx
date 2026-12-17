import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { ProviderPicker } from '../../components/ProviderPicker';
import { Badge, Body, Button, Card, Empty, H2, Muted, Notice, Row, Screen } from '../../components/ui';
import { scheduleVisit } from '../../lib/actions';
import { useLookups } from '../../lib/hooks';
import { usePractice, usePracticeRecords, useStore } from '../../lib/store';
import { formatDate, formatDateTime, newId } from '../../lib/util';

const WINDOW_LABEL = { any: 'Any time', morning: 'Morning', afternoon: 'Afternoon' } as const;

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { transact, upsert } = useStore();
  const practice = usePractice();
  const requests = usePracticeRecords('requests');
  const visits = usePracticeRecords('visits');
  const l = useLookups();
  const request = requests.find((r) => r.id === id);

  if (!request) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Request' }} />
        <Empty text="This request no longer exists." />
      </Screen>
    );
  }
  const patient = l.patient(request.patientId);
  const visitType = l.visitType(request.visitTypeId);
  const visit = request.visitId ? visits.find((v) => v.id === request.visitId) : undefined;

  return (
    <Screen>
      <Stack.Screen options={{ title: patient?.name ?? 'Request' }} />
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Body bold>{visitType?.name ?? 'Unknown visit type'}</Body>
          {request.source === 'visit_connect' ? <Badge text={`Visit Connect ${request.externalId ?? ''}`} tone="info" /> : <Badge text="Manual" />}
        </Row>
        <Muted>
          Wants {formatDate(request.preferredDate, { weekday: true, year: true })} · {WINDOW_LABEL[request.preferredWindow]}
        </Muted>
        {request.reason ? <Body style={{ marginTop: 8 }}>{request.reason}</Body> : null}
        {patient ? (
          <>
            <Muted style={{ marginTop: 8 }}>
              {patient.location.address} · {patient.phone}
            </Muted>
            {patient.notes ? <Muted>Note: {patient.notes}</Muted> : null}
          </>
        ) : null}
        {visitType ? (
          <Muted style={{ marginTop: 4 }}>
            Needs: {visitType.specialty || 'any specialty'}
            {visitType.requiredQualifications.length ? ` · ${visitType.requiredQualifications.join(', ')}` : ''}
          </Muted>
        ) : null}
      </Card>

      {request.status === 'scheduled' && visit ? (
        <Card>
          <Notice tone="ok" text={`Scheduled for ${formatDateTime(visit.start)} with ${l.provider(visit.providerId)?.name ?? 'a provider'}.`} />
          <Button title="Open visit" icon="open-outline" onPress={() => router.replace(`/visit/${visit.id}`)} />
        </Card>
      ) : null}

      {request.status === 'cancelled' ? (
        <Card>
          <Notice tone="neutral" text="This request was cancelled." />
          <Button title="Reopen request" kind="secondary" onPress={() => upsert('requests', { ...request, status: 'open' })} />
        </Card>
      ) : null}

      {request.status === 'open' && patient && visitType ? (
        <>
          <H2>Pick a provider</H2>
          <ProviderPicker
            patient={patient}
            visitType={visitType}
            initialDate={request.preferredDate}
            initialWindow={request.preferredWindow}
            onBook={(b) => {
              const visitId = newId('vis_');
              transact((d) => {
                const res = scheduleVisit(d, {
                  id: visitId,
                  practiceId: practice.id,
                  requestId: request.id,
                  patientId: request.patientId,
                  visitTypeId: request.visitTypeId,
                  notes: request.reason,
                  ...b,
                });
                return res.db;
              });
              router.replace(`/visit/${visitId}`);
            }}
          />
          <Button
            title="Cancel request"
            kind="danger"
            icon="close"
            style={{ marginTop: 8, alignSelf: 'flex-start' }}
            onPress={() => {
              upsert('requests', { ...request, status: 'cancelled' });
              router.back();
            }}
          />
        </>
      ) : null}
      {request.status === 'open' && (!patient || !visitType) ? (
        <Notice tone="danger" text="This request is missing its patient or visit type. Check setup." />
      ) : null}
    </Screen>
  );
}
