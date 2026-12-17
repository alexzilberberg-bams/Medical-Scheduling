import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { VisitRow } from '../../components/VisitRow';
import { Button, Card, Empty, H1, H2, ListItem, Muted, Notice, Row, Screen, Stat } from '../../components/ui';
import { useLookups } from '../../lib/hooks';
import { useSession, usePracticeRecords } from '../../lib/store';
import { datePart, formatDate, today, weekday } from '../../lib/util';

export default function Dashboard() {
  const router = useRouter();
  const { user, practice } = useSession();
  const visits = usePracticeRecords('visits');
  const requests = usePracticeRecords('requests');
  const providers = usePracticeRecords('providers');
  const types = usePracticeRecords('providerTypes');
  const visitTypes = usePracticeRecords('visitTypes');
  const l = useLookups();

  const t = today();
  const todays = useMemo(
    () => visits.filter((v) => datePart(v.start) === t && v.status !== 'cancelled').sort((a, b) => a.start.localeCompare(b.start)),
    [visits, t],
  );
  const open = requests.filter((r) => r.status === 'open');
  const working = providers.filter((p) => p.active && p.availability[weekday(t)]);
  const uninvoiced = visits.filter((v) => v.status === 'completed' && !v.invoiceId).length;
  const setupMissing = [
    !types.length && 'provider types',
    !providers.length && 'providers',
    !visitTypes.length && 'visit types',
  ].filter(Boolean) as string[];

  return (
    <Screen>
      <H1>Good day{user ? `, ${user.name.split(' ')[0]}` : ''}</H1>
      <Muted>
        {practice?.name} · {formatDate(t, { weekday: true, year: true })}
      </Muted>

      {setupMissing.length ? (
        <Card style={{ marginTop: 14 }}>
          <Notice tone="warn" text={`Finish setup: add ${setupMissing.join(', ')} so visits can be matched to providers.`} />
          <Button title="Go to setup" icon="settings-outline" onPress={() => router.push('/setup')} />
        </Card>
      ) : null}

      <Row wrap style={{ marginTop: 14, marginRight: -10 }}>
        <Stat label="Visits today" value={String(todays.length)} sub={`${todays.filter((v) => v.status === 'completed').length} completed`} />
        <Stat label="Open requests" value={String(open.length)} sub={`${open.filter((r) => r.source === 'visit_connect').length} from Visit Connect`} />
        <Stat label="Providers working" value={String(working.length)} sub={`of ${providers.filter((p) => p.active).length} active`} />
        <Stat label="Ready to invoice" value={String(uninvoiced)} sub="completed visits" />
      </Row>

      <Row wrap style={{ gap: 10, marginTop: 4 }}>
        <Button title="New request" icon="add" onPress={() => router.push('/request/new')} />
        <Button title="Import from Visit Connect" kind="secondary" icon="cloud-download-outline" onPress={() => router.push('/request/import')} />
      </Row>

      <H2>Today's visits</H2>
      {todays.length ? todays.map((v) => <VisitRow key={v.id} visit={v} />) : <Card><Empty text="No visits scheduled today." icon="calendar-clear-outline" /></Card>}

      <H2>Waiting to be scheduled</H2>
      <Card>
        {open.length ? (
          open.slice(0, 5).map((r) => (
            <ListItem
              key={r.id}
              title={l.patient(r.patientId)?.name ?? 'Patient'}
              subtitle={`${l.visitType(r.visitTypeId)?.name ?? 'Visit'} · wants ${formatDate(r.preferredDate, { weekday: true })}`}
              onPress={() => router.push(`/request/${r.id}`)}
            />
          ))
        ) : (
          <Empty text="All requests are scheduled." icon="checkmark-done-outline" />
        )}
        {open.length > 5 ? (
          <View style={{ paddingTop: 8 }}>
            <Button title={`See all ${open.length}`} kind="ghost" onPress={() => router.push('/requests')} />
          </View>
        ) : null}
      </Card>
    </Screen>
  );
}
