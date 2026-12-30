import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Badge, Button, Card, Chips, Empty, ListItem, Muted, Row, Screen } from '../../components/ui';
import { RELATION_LABEL } from '../../components/RequestOptions';
import { useLookups } from '../../lib/hooks';
import { dueLabel, dueOf, isOverdue } from '../../lib/requests';
import { STAGE_LABEL, requestStage, rulesFor, typeNames } from '../../lib/stages';
import { useSession, usePractice, usePracticeRecords, useStore } from '../../lib/store';
import type { VisitRequest } from '../../lib/types';
import { formatDate, formatDateTime } from '../../lib/util';

const WINDOW_LABEL = { any: 'any time', morning: 'morning', afternoon: 'afternoon' } as const;
type Filter = 'open' | 'mine' | 'urgent' | 'overdue' | 'unassigned' | 'scheduled' | 'cancelled';

export default function Requests() {
  const router = useRouter();
  const practice = usePractice();
  const { user } = useSession();
  const { db } = useStore();
  const requests = usePracticeRecords('requests');
  const visits = usePracticeRecords('visits');
  const l = useLookups();
  const [filter, setFilter] = useState<Filter>('open');

  const open = requests.filter((r) => r.status === 'open');
  const count = (f: (r: VisitRequest) => boolean) => open.filter(f).length;
  const match: Record<Filter, (r: VisitRequest) => boolean> = {
    open: (r) => r.status === 'open',
    mine: (r) => r.status === 'open' && r.ownerUserId === user?.id,
    urgent: (r) => r.status === 'open' && r.urgency === 'urgent',
    overdue: (r) => isOverdue(practice, r),
    unassigned: (r) => r.status === 'open' && !r.ownerUserId,
    scheduled: (r) => r.status === 'scheduled',
    cancelled: (r) => r.status === 'cancelled',
  };
  const list = requests.filter(match[filter]).sort((a, b) => {
    if (a.status === 'open' && b.status === 'open') {
      const u = Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent');
      if (u) return u;
      return dueOf(practice, a).localeCompare(dueOf(practice, b));
    }
    return a.preferredDate.localeCompare(b.preferredDate) || a.createdAt.localeCompare(b.createdAt);
  });

  return (
    <Screen>
      <Row wrap style={{ gap: 10, marginBottom: 12 }}>
        <Button title="New request" icon="add" onPress={() => router.push('/request/new')} />
        <Button title="Import from Visit Connect" kind="secondary" icon="cloud-download-outline" onPress={() => router.push('/request/import')} />
        <Button title="Family request form" kind="ghost" icon="people-outline" onPress={() => router.push('/family')} />
      </Row>
      <Chips
        options={[
          { value: 'open', label: `Open (${open.length})` },
          { value: 'mine', label: `Mine (${count((r) => r.ownerUserId === user?.id)})` },
          { value: 'urgent', label: `Urgent (${count((r) => r.urgency === 'urgent')})` },
          { value: 'overdue', label: `Overdue (${count((r) => isOverdue(practice, r))})` },
          { value: 'unassigned', label: `No owner (${count((r) => !r.ownerUserId)})` },
          { value: 'scheduled', label: 'Scheduled' },
          { value: 'cancelled', label: 'Cancelled' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      <Muted style={{ marginBottom: 8 }}>Every request has an owner and a due time. Urgent first, then by due time.</Muted>
      <Card>
        {list.length ? (
          list.map((r) => {
            const visit = r.visitId ? visits.find((v) => v.id === r.visitId) : undefined;
            const owner = db.users.find((u) => u.id === r.ownerUserId);
            const who = r.requester && r.requester.relation !== 'patient' ? ` · asked by ${r.requester.relationship || RELATION_LABEL[r.requester.relation]}` : '';
            const vt = l.visitType(r.visitTypeId);
            const stage = vt ? requestStage(db, r, vt) : 'first';
            const goesTo = vt ? ` · ${vt.followUp ? `${STAGE_LABEL[stage].toLowerCase()}, ` : ''}goes to ${typeNames(db, rulesFor(vt, stage).providerTypeIds)}` : '';
            const subtitle =
              r.status === 'scheduled' && visit
                ? `${l.visitType(r.visitTypeId)?.name} · ${formatDateTime(visit.start)} with ${l.provider(visit.providerId)?.name ?? '—'}`
                : `${vt?.name ?? 'Visit'}${goesTo}\nWants ${formatDate(r.preferredDate, { weekday: true })}, ${WINDOW_LABEL[r.preferredWindow]}${who}\n${owner ? owner.name : 'No owner'} · ${dueLabel(practice, r)}`;
            return (
              <ListItem
                key={r.id}
                title={l.patient(r.patientId)?.name ?? 'Patient'}
                subtitle={subtitle}
                right={
                  <Row wrap style={{ gap: 4, justifyContent: 'flex-end', maxWidth: 170 }}>
                    {r.urgency === 'urgent' ? <Badge text={r.triagedBy ? 'Urgent' : 'Asked as urgent'} tone="danger" /> : null}
                    {isOverdue(practice, r) ? <Badge text="Overdue" tone="warn" /> : null}
                    {r.recurrence || r.seriesId ? <Badge text="Series" /> : null}
                    {r.source === 'visit_connect' ? <Badge text="Visit Connect" tone="info" /> : r.source === 'family_form' ? <Badge text="Family form" tone="info" /> : null}
                  </Row>
                }
                onPress={() => router.push(`/request/${r.id}`)}
              />
            );
          })
        ) : (
          <Empty text={filter === 'open' ? 'No open requests. New requests from Visit Connect or the family form show up here.' : 'Nothing here.'} />
        )}
      </Card>
    </Screen>
  );
}
