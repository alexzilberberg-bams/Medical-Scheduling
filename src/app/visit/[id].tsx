import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { ProviderPicker } from '../../components/ProviderPicker';
import { STATUS_LABEL, STATUS_TONE } from '../../components/VisitRow';
import { Badge, Body, Button, Card, Divider, Empty, Field, H2, Muted, Notice, NumberField, Row, Screen } from '../../components/ui';
import { moveVisit, scheduleVisit, setVisitProgress, setVisitStatus } from '../../lib/actions';
import { fillCandidates } from '../../lib/requests';
import { googleCalendarLink, reminderMessage, visitsToIcs } from '../../lib/calendar';
import { saveTextFile } from '../../lib/files';
import { useLookups } from '../../lib/hooks';
import { estimatedVisitPay, travelTimePay, visitBasePay } from '../../lib/pay';
import { STAGE_LABEL, requestStage, rulesFor, visitStageOf } from '../../lib/stages';
import { useSession, usePractice, usePracticeRecords, useStore } from '../../lib/store';
import type { Database, VisitRequest } from '../../lib/types';
import { mapsLink } from '../../lib/travel';
import { addMinutes, datePart, formatDateTime, formatMinutes, formatMoney, formatTime } from '../../lib/util';

export default function VisitDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { db, transact, upsert } = useStore();
  const { user } = useSession();
  const practice = usePractice();
  const visits = usePracticeRecords('visits');
  const l = useLookups();
  const visit = visits.find((v) => v.id === id);
  const [mode, setMode] = useState<'view' | 'complete' | 'move'>('view');
  const [actual, setActual] = useState<number | undefined>(visit?.durationMinutes);
  const [notes, setNotes] = useState(visit?.notes ?? '');
  const [confirmCancel, setConfirmCancel] = useState(false);

  if (!visit) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Visit' }} />
        <Empty text="This visit no longer exists." />
      </Screen>
    );
  }
  const isProvider = user?.role === 'provider';
  const patient = l.patient(visit.patientId);
  const provider = l.provider(visit.providerId);
  const type = l.typeOfProvider(visit.providerId);
  const visitType = l.visitType(visit.visitTypeId);
  const stage = visitType ? visitStageOf(db, visit, visitType) : 'first';
  const reminder = reminderMessage(practice, visit, patient, provider, visitType);
  const pay = provider && type ? (visit.status === 'completed' ? visitBasePay(visit, provider, type) + travelTimePay(visit, type) : estimatedVisitPay(visit, provider, type)) : 0;

  const sendReminder = (channel: 'sms' | 'email') => {
    if (!patient) return;
    const url =
      channel === 'sms'
        ? `sms:${patient.phone.replace(/[^\d+]/g, '')}${Platform.OS === 'ios' ? '&' : '?'}body=${encodeURIComponent(reminder)}`
        : `mailto:${patient.email}?subject=${encodeURIComponent(`Your home visit with ${practice.name}`)}&body=${encodeURIComponent(reminder)}`;
    Linking.openURL(url).catch(() => {});
    upsert('visits', { ...visit, remindedAt: new Date().toISOString() });
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: visitType?.name ?? 'Visit' }} />
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Body bold style={{ fontSize: 18 }}>
              {patient?.name ?? 'Unknown patient'}
            </Body>
            <Muted>
              {formatDateTime(visit.start)} – {formatTime(addMinutes(visit.start, visit.durationMinutes))} ({formatMinutes(visit.durationMinutes)})
            </Muted>
          </View>
          <Badge text={STATUS_LABEL[visit.status]} tone={STATUS_TONE[visit.status]} />
        </Row>
        <Divider />
        <Muted>Provider</Muted>
        <Row style={{ gap: 6 }}>
          <Body>{provider?.name ?? '—'}</Body>
          {type ? <Badge text={type.abbreviation} color={type.color} /> : null}
          {visitType?.followUp ? <Badge text={STAGE_LABEL[stage]} /> : null}
        </Row>
        {visit.overrideReason ? <Notice tone="warn" text={`Booked outside the usual match: ${visit.overrideReason}`} /> : null}
        {visit.seriesIndex && visit.seriesCount ? <Muted style={{ marginTop: 4 }}>Visit {visit.seriesIndex} of {visit.seriesCount} in a series</Muted> : null}
        {visit.arrivedAt ? (
          <Notice tone="ok" text={`Arrived at ${new Date(visit.arrivedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Family with permission can see this.`} />
        ) : visit.enRouteAt ? (
          <Notice tone="info" text={`On the way since ${new Date(visit.enRouteAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`} />
        ) : null}
        <Muted style={{ marginTop: 8 }}>Where</Muted>
        <Body>{patient?.location.address ?? '—'}</Body>
        {patient?.notes ? <Muted>Note: {patient.notes}</Muted> : null}
        <Muted style={{ marginTop: 8 }}>Travel to this visit</Muted>
        <Body>
          {formatMinutes(visit.travelMinutes)} · {visit.travelMiles} mi{visit.travelEstimated ? ' (estimate: address not mapped)' : ''}
        </Body>
        <>
            <Muted style={{ marginTop: 8 }}>{visit.status === 'completed' ? 'Provider pay' : 'Estimated provider pay'}</Muted>
            <Body>
              {formatMoney(pay)}
              {type ? ` (${type.payBasis === 'per_visit' ? 'per visit' : 'hourly'}${type.travel.payTravelTime ? ' + travel time' : ''})` : ''}
            </Body>
        </>
        {visit.actualMinutes && visit.status === 'completed' ? <Muted>Actual time: {formatMinutes(visit.actualMinutes)}</Muted> : null}
        {visit.invoiceId ? <Muted>On an invoice</Muted> : null}
        <Row wrap style={{ gap: 8, marginTop: 12 }}>
          {patient ? <Button small kind="secondary" icon="map-outline" title="Map" onPress={() => Linking.openURL(mapsLink(patient.location))} /> : null}
          {patient?.phone ? <Button small kind="secondary" icon="call-outline" title="Call patient" onPress={() => Linking.openURL(`tel:${patient.phone.replace(/[^\d+]/g, '')}`)} /> : null}
          {visit.requestId && !isProvider ? <Button small kind="ghost" title="Original request" onPress={() => router.push(`/request/${visit.requestId}`)} /> : null}
        </Row>
      </Card>

      {visit.status === 'scheduled' && mode === 'view' ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Actions</H2>
          <Row wrap style={{ gap: 8 }}>
            {!visit.enRouteAt ? <Button title="On my way" kind="secondary" icon="car-outline" onPress={() => transact((d) => setVisitProgress(d, visit.id, 'en_route'))} /> : null}
            {!visit.arrivedAt ? <Button title="Arrived" kind="secondary" icon="location-outline" onPress={() => transact((d) => setVisitProgress(d, visit.id, 'arrived'))} /> : null}
            <Button title="Mark complete" icon="checkmark-circle-outline" onPress={() => setMode('complete')} />
            {!isProvider ? <Button title="Reschedule / reassign" kind="secondary" icon="swap-horizontal" onPress={() => setMode('move')} /> : null}
            <Button title="No-show" kind="secondary" icon="person-remove-outline" onPress={() => transact((d) => setVisitStatus(d, visit.id, 'no_show'))} />
            {!isProvider ? (
              confirmCancel ? (
                <>
                  <Button title="Yes, cancel visit" kind="danger" onPress={() => transact((d) => setVisitStatus(d, visit.id, 'cancelled'))} />
                  <Button title="Keep" kind="ghost" onPress={() => setConfirmCancel(false)} />
                </>
              ) : (
                <Button title="Cancel visit" kind="danger" icon="close" onPress={() => setConfirmCancel(true)} />
              )
            ) : null}
          </Row>
          <Muted style={{ marginTop: 8 }}>On my way and Arrived update the status page that the patient and approved family see.</Muted>
          {!isProvider && visit.requestId ? <Muted style={{ marginTop: 4 }}>Cancelling puts the request back in the inbox to rebook.</Muted> : null}
        </Card>
      ) : null}

      {visit.status === 'cancelled' && !isProvider && visit.start > toLocalNow() ? <FillTime visitId={visit.id} /> : null}

      {mode === 'complete' ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Complete visit</H2>
          <NumberField
            label="Time spent with patient (minutes)"
            value={actual}
            onChange={setActual}
            hint={type?.payBasis === 'per_hour' ? 'Hourly pay uses this time.' : 'Recorded for reporting. Pay is per visit.'}
          />
          <Field label="Visit notes" value={notes} onChangeText={setNotes} multiline />
          <Row style={{ gap: 8 }}>
            <Button
              title="Save as completed"
              icon="checkmark"
              disabled={!actual}
              onPress={() => {
                transact((d) => setVisitStatus(d, visit.id, 'completed', { actualMinutes: actual, notes }));
                setMode('view');
              }}
            />
            <Button title="Back" kind="ghost" onPress={() => setMode('view')} />
          </Row>
        </Card>
      ) : null}

      {mode === 'move' && patient && visitType ? (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <H2>Reschedule or reassign</H2>
            <Button title="Back" kind="ghost" small onPress={() => setMode('view')} />
          </Row>
          <ProviderPicker
            patient={patient}
            visitType={rulesFor(visitType, stage)}
            initialDate={datePart(visit.start)}
            initialWindow="any"
            excludeVisitId={visit.id}
            bookLabel="Move visit here"
            onBook={(b) => {
              transact((d) => moveVisit(d, visit.id, b));
              setMode('view');
            }}
          />
        </>
      ) : null}

      {visit.status !== 'completed' && visit.status !== 'cancelled' && !isProvider ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Reminders</H2>
          <Body style={{ marginBottom: 8 }}>{reminder}</Body>
          <Row wrap style={{ gap: 8 }}>
            <Button small kind="secondary" icon="chatbubble-outline" title="Text patient" disabled={!patient?.phone} onPress={() => sendReminder('sms')} />
            <Button small kind="secondary" icon="mail-outline" title="Email patient" disabled={!patient?.email} onPress={() => sendReminder('email')} />
          </Row>
          <Muted style={{ marginTop: 6 }}>
            {visit.remindedAt ? `Reminder sent ${new Date(visit.remindedAt).toLocaleString()}.` : 'Opens your texting or email app with the message filled in. Edit the wording in Setup.'}
          </Muted>
        </Card>
      ) : null}

      {visit.status === 'scheduled' ? (
        <Card>
          <H2 style={{ marginTop: 0 }}>Add to calendar</H2>
          <Row wrap style={{ gap: 8 }}>
            <Button
              small
              kind="secondary"
              icon="calendar-outline"
              title="Calendar file (.ics)"
              onPress={() =>
                saveTextFile(`visit-${datePart(visit.start)}.ics`, 'text/calendar', visitsToIcs([{ visit, patient, provider, visitType }], practice, isProvider ? 'provider' : 'patient'))
              }
            />
            <Button
              small
              kind="secondary"
              icon="logo-google"
              title="Google Calendar"
              onPress={() =>
                Linking.openURL(
                  googleCalendarLink(
                    visit,
                    isProvider ? `${visitType?.name}: ${patient?.name}` : `${visitType?.name ?? 'Home visit'} with ${provider?.name ?? practice.name}`,
                    patient?.location.address ?? '',
                    isProvider ? patient?.notes ?? '' : `Questions: ${practice.phone}`,
                  ),
                )
              }
            />
          </Row>
          <Muted style={{ marginTop: 6 }}>Works with Outlook, Apple Calendar and Google Calendar. Send the file to the patient or provider.</Muted>
        </Card>
      ) : null}

      {visit.status !== 'scheduled' && !visit.invoiceId && !isProvider && !(visit.status === 'cancelled' && visit.requestId) ? (
        <Button title="Reopen as scheduled" kind="ghost" onPress={() => transact((d) => setVisitStatus(d, visit.id, 'scheduled', { actualMinutes: undefined }))} />
      ) : null}
    </Screen>
  );
}

function toLocalNow(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Filling a late cancellation: offer open requests that fit the freed time with the same provider. */
function FillTime({ visitId }: { visitId: string }) {
  const router = useRouter();
  const { db, transact } = useStore();
  const practice = usePractice();
  const l = useLookups();
  const visit = db.visits.find((v) => v.id === visitId)!;
  const stageFor = (d: Database, r: VisitRequest) => {
    const vt = d.visitTypes.find((v) => v.id === r.visitTypeId);
    return vt ? requestStage(d, r, vt) : undefined;
  };
  const stageText = (r: VisitRequest) => {
    const s = stageFor(db, r);
    return s && l.visitType(r.visitTypeId)?.followUp ? ` (${STAGE_LABEL[s].toLowerCase()})` : '';
  };
  const candidates = fillCandidates(db, practice, visit);
  const provider = l.provider(visit.providerId);
  return (
    <Card>
      <H2 style={{ marginTop: 0 }}>Fill this time</H2>
      <Muted style={{ marginBottom: 8 }}>
        {formatDateTime(visit.start)} with {provider?.name ?? 'this provider'} is free again. These open requests fit the time and the provider's qualifications, urgent first.
      </Muted>
      {candidates.length ? (
        candidates.map((c) => (
          <Row key={c.request.id} wrap style={{ justifyContent: 'space-between', alignItems: 'center', paddingVertical: 6, gap: 8 }}>
            <View style={{ flex: 1, minWidth: 180 }}>
              <Body bold>
                {l.patient(c.request.patientId)?.name ?? 'Patient'}
                {c.request.urgency === 'urgent' ? ' · urgent' : ''}
              </Body>
              <Muted>
                {l.visitType(c.request.visitTypeId)?.name}{stageText(c.request)} · {formatMinutes(c.durationMinutes)} · {formatMinutes(c.travelMinutes)} from the cancelled stop{c.estimated ? ' (est.)' : ''}
              </Muted>
            </View>
            <Button
              small
              title="Book into this time"
              icon="checkmark"
              onPress={() => {
                const id = `vis_fill_${Date.now().toString(36)}`;
                transact(
                  (d) =>
                    scheduleVisit(d, {
                      id,
                      practiceId: practice.id,
                      requestId: c.request.id,
                      patientId: c.request.patientId,
                      visitTypeId: c.request.visitTypeId,
                      providerId: visit.providerId,
                      start: visit.start,
                      durationMinutes: c.durationMinutes,
                      visitStage: stageFor(d, c.request),
                      notes: `Filled a cancelled time. ${c.request.reason}`.trim(),
                    }).db,
                );
                router.replace(`/visit/${id}`);
              }}
            />
          </Row>
        ))
      ) : (
        <Muted>No open request fits this time with {provider?.name ?? 'this provider'}.</Muted>
      )}
    </Card>
  );
}
