import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { ProviderPicker } from '../../components/ProviderPicker';
import { OwnerChips, RELATION_LABEL, RecurrenceFields } from '../../components/RequestOptions';
import { Badge, Body, Button, Card, Chips, Divider, Empty, Field, H2, Muted, Notice, Row, Screen, Toggle } from '../../components/ui';
import { scheduleVisit } from '../../lib/actions';
import { useLookups } from '../../lib/hooks';
import { bumpVisits, dueAtFor, dueLabel, familyStatus, isOverdue, recurrenceLabel, scheduleSeries, withEvent } from '../../lib/requests';
import { STAGE_LABEL, lastRelatedVisit, newPatientMonths, requestStage, rulesFor, typeNames } from '../../lib/stages';
import { useSession, usePractice, usePracticeRecords, useStore } from '../../lib/store';
import type { VisitStage } from '../../lib/types';
import { formatDate, formatDateTime, newId, today } from '../../lib/util';

const WINDOW_LABEL = { any: 'Any time', morning: 'Morning', afternoon: 'Afternoon' } as const;
const SOURCE_LABEL = { manual: 'Manual', visit_connect: 'Visit Connect', family_form: 'Family / patient form' } as const;

export default function RequestDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { db, transact, upsert } = useStore();
  const { user } = useSession();
  const practice = usePractice();
  const requests = usePracticeRecords('requests');
  const visits = usePracticeRecords('visits');
  const l = useLookups();
  const request = requests.find((r) => r.id === id);
  const [triage, setTriage] = useState({ reason: request?.urgentReason ?? '', by: request?.triagedBy ?? user?.name ?? '' });
  const [editRepeat, setEditRepeat] = useState(false);
  const [notice, setNotice] = useState('');
  const [editType, setEditType] = useState(false);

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
  const visitTypes = db.visitTypes.filter((v) => v.practiceId === practice.id && (practice.allowNonMedical || v.category !== 'non_medical' || v.id === request.visitTypeId));
  const stage: VisitStage = visitType ? requestStage(db, request, visitType) : 'first';
  const lastSeen = visitType ? lastRelatedVisit(db, request.patientId, visitType, request.preferredDate, request.visitId) : undefined;
  const rules = visitType ? rulesFor(visitType, stage) : undefined;
  const urgent = request.urgency === 'urgent';
  const needsTriage = urgent && !request.triagedBy;
  const rq = request.requester;
  const third = rq && (rq.relation === 'family' || rq.relation === 'caregiver');
  const status = familyStatus(practice, request, visit, visit ? l.provider(visit.providerId)?.name : undefined);
  const overdue = isOverdue(practice, request);
  const owner = db.users.find((u) => u.id === request.ownerUserId);
  const series = request.seriesId ? visits.filter((v) => v.seriesId === request.seriesId).sort((a, b) => a.start.localeCompare(b.start)) : [];
  const seriesOpen = request.seriesId ? requests.filter((r) => r.seriesId === request.seriesId && r.status === 'open' && r.id !== request.id).length : 0;

  const setUrgency = (u: 'routine' | 'urgent') =>
    upsert(
      'requests',
      withEvent(
        {
          ...request,
          urgency: u,
          urgentReason: u === 'urgent' ? triage.reason.trim() || request.urgentReason : undefined,
          triagedBy: triage.by.trim() || user?.name,
          dueAt: dueAtFor(practice, u, request.createdAt),
        },
        u === 'urgent' ? 'The office marked this urgent' : 'The office will schedule this as a routine visit',
      ),
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: patient?.name ?? 'Request' }} />
      {notice ? <Notice tone="ok" text={notice} /> : null}
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Body bold>
            {visitType?.name ?? 'Unknown visit type'}
            {visitType?.followUp ? ` · ${STAGE_LABEL[stage]}` : ''}
          </Body>
          <Row wrap style={{ gap: 6, justifyContent: 'flex-end', flex: 1 }}>
            {urgent ? <Badge text={needsTriage ? 'Asked as urgent' : 'Urgent'} tone="danger" /> : null}
            {request.status === 'open' ? <Badge text={dueLabel(practice, request)} tone={overdue ? 'danger' : 'neutral'} /> : null}
            <Badge text={`${SOURCE_LABEL[request.source]}${request.externalId ? ` ${request.externalId}` : ''}`} tone={request.source === 'manual' ? 'neutral' : 'info'} />
          </Row>
        </Row>
        <Muted>
          Wants {formatDate(request.preferredDate, { weekday: true, year: true })} · {WINDOW_LABEL[request.preferredWindow]}
          {request.recurrence ? ` · ${recurrenceLabel(request.recurrence)}` : ''}
        </Muted>
        {request.reason ? <Body style={{ marginTop: 8 }}>{request.reason}</Body> : null}
        {urgent && request.urgentReason ? <Muted style={{ marginTop: 4 }}>Urgent because: {request.urgentReason}{request.triagedBy ? ` (decided by ${request.triagedBy})` : ''}</Muted> : null}
        {patient ? (
          <>
            <Muted style={{ marginTop: 8 }}>
              {patient.location.address} · {patient.phone}
            </Muted>
            {patient.notes ? <Muted>Note: {patient.notes}</Muted> : null}
          </>
        ) : null}
        {rules ? (
          <Muted style={{ marginTop: 4 }}>
            Goes to: {typeNames(db, rules.providerTypeIds)} · {rules.specialty || 'any specialty'}
            {rules.requiredQualifications.length ? ` · ${rules.requiredQualifications.join(', ')}` : ''}
          </Muted>
        ) : null}
        {request.prefersCall ? <Notice tone="info" text="Prefers a phone call. Call to confirm the time rather than relying on texts." /> : null}
      </Card>

      {rq ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Asked by</H2>
          <Body>
            {rq.relation === 'patient' ? 'The patient' : `${rq.name || 'Unnamed'} · ${rq.relationship || RELATION_LABEL[rq.relation]}`}
            {rq.remote ? ' · lives away' : ''}
          </Body>
          <Muted>
            {[rq.phone, rq.email].filter(Boolean).join(' · ')}
            {` · prefers ${rq.contactPreference === 'call' ? 'a phone call' : rq.contactPreference}`}
          </Muted>
          {third ? (
            <>
              <Toggle
                label="Patient gave permission to share visit status"
                hint="Without it, this person only sees that the request was received."
                value={rq.patientPermission}
                onChange={(v) =>
                  upsert('requests', withEvent({ ...request, requester: { ...rq, patientPermission: v, notifyOnArrival: v ? rq.notifyOnArrival : false } }, v ? 'Patient permission recorded' : 'Patient permission removed'))
                }
              />
              {rq.patientPermission ? (
                <Toggle label="Tell them when the provider is on the way and arrives" value={rq.notifyOnArrival} onChange={(v) => upsert('requests', { ...request, requester: { ...rq, notifyOnArrival: v } })} />
              ) : (
                <Notice tone="warn" text="Permission isn't on file. Confirm with the patient (or their legal representative) before sharing times or the provider's name." />
              )}
            </>
          ) : null}
          <Row wrap style={{ gap: 8, marginTop: 4 }}>
            {rq.phone ? <Button small kind="secondary" icon="call-outline" title={`Call ${rq.name.split(' ')[0] || 'them'}`} onPress={() => Linking.openURL(`tel:${rq.phone.replace(/[^\d+]/g, '')}`)} /> : null}
          </Row>
        </Card>
      ) : null}

      <Card>
        <H2 style={{ marginTop: 0 }}>Handling</H2>
        <OwnerChips
          users={db.users}
          practiceId={practice.id}
          value={request.ownerUserId}
          onChange={(o) => upsert('requests', { ...request, ownerUserId: o })}
        />
        <Muted>
          {owner ? `${owner.name} owns this request.` : 'No one owns this request yet.'} Due {formatDateTime(toLocal(request.dueAt ?? dueAtFor(practice, request.urgency, request.createdAt)))}.
        </Muted>
        {request.status === 'open' ? (
          <>
            <Divider />
            {needsTriage ? <Notice tone="warn" text="The family or patient asked for this to be urgent. Someone clinical should decide." /> : null}
            <Row wrap style={{ gap: 10 }}>
              <Field label="Why urgent" value={triage.reason} onChangeText={(t) => setTriage((x) => ({ ...x, reason: t }))} style={{ flex: 2, minWidth: 180 }} />
              <Field label="Decided by" value={triage.by} onChangeText={(t) => setTriage((x) => ({ ...x, by: t }))} style={{ flex: 1, minWidth: 140 }} />
            </Row>
            <Row wrap style={{ gap: 8 }}>
              {needsTriage || !urgent ? <Button small title="Confirm urgent" kind={urgent ? 'primary' : 'secondary'} icon="alert-circle-outline" onPress={() => setUrgency('urgent')} /> : null}
              {urgent ? <Button small kind="secondary" title="Make routine" onPress={() => setUrgency('routine')} /> : null}
            </Row>
          </>
        ) : null}
      </Card>

      <Card>
        <H2 style={{ marginTop: 0 }}>What the patient and family see</H2>
        <Body bold>{status.headline}</Body>
        <Muted>{third && !rq?.patientPermission ? 'The person who asked sees only "Request received" until permission is on file.' : status.detail}</Muted>
        <Row wrap style={{ gap: 8, marginTop: 8 }}>
          <Button small kind="secondary" icon="eye-outline" title="Open status page" onPress={() => router.push(`/family/status/${request.id}`)} />
        </Row>
      </Card>

      {series.length ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Series</H2>
          {series.map((v) => (
            <Muted key={v.id}>
              Visit {v.seriesIndex} of {v.seriesCount}: {formatDateTime(v.start)} with {l.provider(v.providerId)?.name ?? '—'} ({v.status})
            </Muted>
          ))}
          {seriesOpen ? <Notice tone="warn" text={`${seriesOpen} visit${seriesOpen === 1 ? '' : 's'} in this series couldn't be booked automatically and ${seriesOpen === 1 ? 'is' : 'are'} waiting in Requests.`} /> : null}
        </Card>
      ) : null}

      {request.status === 'scheduled' && visit ? (
        <Card>
          <Notice tone="ok" text={`Scheduled for ${formatDateTime(visit.start)} with ${l.provider(visit.providerId)?.name ?? 'a provider'}.`} />
          <Button title="Open visit" icon="open-outline" onPress={() => router.replace(`/visit/${visit.id}`)} />
        </Card>
      ) : null}

      {request.status === 'cancelled' ? (
        <Card>
          <Notice tone="neutral" text="This request was cancelled." />
          <Button title="Reopen request" kind="secondary" onPress={() => upsert('requests', withEvent({ ...request, status: 'open' }, 'Request reopened'))} />
        </Card>
      ) : null}

      {request.status === 'open' && patient ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Assign to</H2>
          {editType || !visitType ? (
            <Chips
              label="What this visit is for"
              options={visitTypes.map((v) => ({ value: v.id, label: v.name }))}
              value={request.visitTypeId}
              onChange={(v: string) => {
                if (v !== request.visitTypeId) upsert('requests', withEvent({ ...request, visitTypeId: v, visitStage: undefined }, 'The office updated the kind of visit'));
                setEditType(false);
              }}
            />
          ) : (
            <Row wrap style={{ gap: 8, marginBottom: 8, justifyContent: 'space-between' }}>
              <Body>{visitType.name}</Body>
              <Button small kind="secondary" icon="swap-horizontal" title="Change visit type" onPress={() => setEditType(true)} />
            </Row>
          )}
          {visitType?.followUp ? (
            <>
              <Chips
                label="First visit or follow-up"
                options={(['first', 'follow_up'] as VisitStage[]).map((s) => ({ value: s, label: `${STAGE_LABEL[s]} (${typeNames(db, rulesFor(visitType, s).providerTypeIds)})` }))}
                value={stage}
                onChange={(s: VisitStage) => upsert('requests', { ...request, visitStage: s })}
              />
              <Muted>
                {request.visitStage
                  ? 'Chosen by the office.'
                  : stage === 'first'
                    ? lastSeen
                      ? `Set to first visit because this patient was last seen ${formatDate(lastSeen, { year: true })}, ${newPatientMonths(db, practice.id)} months ago or more. Tap to change it.`
                      : 'Set to first visit because this patient has no earlier visit of this kind. Tap to change it.'
                    : 'Set to follow-up because this patient already has a visit of this kind. Tap to change it.'}
              </Muted>
            </>
          ) : rules ? (
            <Muted>Every visit of this type goes to: {typeNames(db, rules.providerTypeIds)}.</Muted>
          ) : null}
        </Card>
      ) : null}

      {request.status === 'open' && patient && visitType && rules ? (
        <>
          {!request.seriesId ? (
            editRepeat ? (
              <Card>
                <RecurrenceFields value={request.recurrence} onChange={(r) => upsert('requests', { ...request, recurrence: r })} />
                <Button small kind="ghost" title="Done" onPress={() => setEditRepeat(false)} />
              </Card>
            ) : (
              <Button small kind="ghost" icon="repeat" title={request.recurrence ? `Repeat: ${recurrenceLabel(request.recurrence)} (change)` : 'Make this a repeating series'} onPress={() => setEditRepeat(true)} style={{ alignSelf: 'flex-start' }} />
            )
          ) : null}
          <H2>Pick a provider{request.recurrence && !request.seriesId ? ' for the first visit' : ''}</H2>
          <ProviderPicker
            key={`${request.visitTypeId}-${stage}`}
            patient={patient}
            visitType={rules}
            initialDate={urgent ? today() : request.preferredDate}
            initialWindow={urgent ? 'any' : request.preferredWindow}
            urgent={urgent}
            bookLabel={request.recurrence && !request.seriesId ? `Book ${request.recurrence.count} visits` : 'Book visit'}
            onBook={(b) => {
              const visitId = newId('vis_');
              let summary = '';
              transact((d) => {
                let next = d;
                if (b.bumpVisitIds?.length) next = bumpVisits(next, b.bumpVisitIds, `urgent visit for ${patient.name}`);
                const input = {
                  id: visitId,
                  practiceId: practice.id,
                  requestId: request.id,
                  patientId: request.patientId,
                  visitTypeId: request.visitTypeId,
                  notes: request.reason,
                  providerId: b.providerId,
                  start: b.start,
                  durationMinutes: b.durationMinutes,
                  overrideReason: b.overrideReason,
                  visitStage: stage,
                };
                if (request.recurrence && !request.seriesId) {
                  const res = scheduleSeries(next, input, request, request.recurrence);
                  const followUpName = d.providers.find((p) => p.id === res.followUpProviderId)?.name;
                  const who = followUpName
                    ? `the first with ${d.providers.find((p) => p.id === b.providerId)?.name} and ${res.sameProvider} follow-up${res.sameProvider === 1 ? '' : 's'} with ${followUpName}`
                    : `${res.sameProvider} with the same provider`;
                  summary = `Booked ${res.booked} of ${request.recurrence.count} visits, ${who}.${res.leftOpen ? ` ${res.leftOpen} left in Requests to place by hand.` : ''}`;
                  return res.db;
                }
                return scheduleVisit(next, input).db;
              });
              if (summary) setNotice(summary);
              else router.replace(`/visit/${visitId}`);
            }}
          />
          <Button
            title="Cancel request"
            kind="danger"
            icon="close"
            style={{ marginTop: 8, alignSelf: 'flex-start' }}
            onPress={() => {
              upsert('requests', withEvent({ ...request, status: 'cancelled' }, 'Request cancelled'));
              router.back();
            }}
          />
        </>
      ) : null}
      {request.status === 'open' && (!patient || !visitType) ? (
        <Notice tone="danger" text="This request is missing its patient or visit type. Check setup." />
      ) : null}
      {request.timeline?.length ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>History</H2>
          {request.timeline.map((e, i) => (
            <View key={i}>
              <Muted>
                {new Date(e.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {e.label}
              </Muted>
            </View>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}

function toLocal(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
