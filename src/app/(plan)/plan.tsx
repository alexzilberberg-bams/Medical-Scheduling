import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Badge, Body, Button, Card, Chips, Divider, H1, H2, Muted, Notice, Row, Screen, Stat, colors } from '../../components/ui';
import { monthName, overdueText, possibleChanges, slotLabel, summarize, type StaffingChange } from '../../lib/plan';
import { usePlan } from '../../lib/store';
import { formatDate, startOfWeek, today } from '../../lib/util';

const hrs = (n: number) => `${Math.round(n)} hour${Math.round(n) === 1 ? '' : 's'}`;

export default function WeeklyPlan() {
  const router = useRouter();
  const { plan, change } = usePlan();
  const [editing, setEditing] = useState<string | null>(null);
  const s = useMemo(() => (plan ? summarize(plan) : undefined), [plan]);
  if (!plan || !s) return null;
  const month = monthName(plan.month);
  const suggested = s.changes.filter((c) => c.status === 'suggested');
  const typeName = (id: string) => plan.visitTypes.find((v) => v.id === id)?.name ?? 'Follow-up';

  const approve = (ids: string[]) => change((p) => ({ ...p, approved: [...p.approved.filter((a) => !ids.includes(a)), ...ids] }));
  const drop = (id: string) => change((p) => ({ ...p, approved: p.approved.filter((a) => a !== id), declined: [...p.declined, id] }));
  const swap = (from: string, to: string) => {
    change((p) => ({ ...p, approved: [...p.approved.filter((a) => a !== from), to], declined: [...p.declined.filter((d) => d !== to), from] }));
    setEditing(null);
  };
  const approveInvites = () => {
    const ids = new Set(s.toApprove.map((p) => p.id));
    change((p) => ({ ...p, patients: p.patients.map((x) => (ids.has(x.id) ? { ...x, invited: true } : x)) }));
  };

  const changeRow = (c: StaffingChange) => {
    const options = editing === c.id ? possibleChanges(plan, s.changes.filter((x) => x.id !== c.id).map((x) => x.id)).filter((x) => x.id !== c.id) : [];
    return (
      <View key={c.id} style={{ paddingVertical: 8 }}>
        <Row wrap style={{ justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Body bold>
              Add {c.clinician.name} ({c.clinician.credential}), {slotLabel(c.slot)}s
            </Body>
            <Muted>
              With a medical assistant and a room · {c.times} times in {month}, {hrs(c.hours)}
            </Muted>
          </View>
          <Row wrap style={{ gap: 6 }}>
            {c.status === 'approved' ? <Badge text="Approved" tone="ok" /> : <Button small title="Approve" icon="checkmark" onPress={() => approve([c.id])} />}
            <Button small kind="secondary" title="Change" onPress={() => setEditing(editing === c.id ? null : c.id)} />
            <Button small kind="ghost" title={c.status === 'approved' ? 'Remove' : 'Skip'} onPress={() => drop(c.id)} />
          </Row>
        </Row>
        {editing === c.id ? (
          <View style={{ marginTop: 8 }}>
            {options.length ? (
              <Chips
                label="Use this half-day instead"
                options={options.map((o) => ({ value: o.id, label: `${o.clinician.name}, ${slotLabel(o.slot)}s` }))}
                value=""
                onChange={(id: string) => swap(c.id, id)}
              />
            ) : (
              <Muted>No other half-day has a free clinician, medical assistant and room.</Muted>
            )}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Screen>
      <H1>Plan for {monthName(plan.month, true)}</H1>
      <Muted style={{ marginBottom: 12 }}>
        Week of {formatDate(startOfWeek(today()))}. Built from the patients who are due back and have nothing booked, early enough to change the staff schedule.
      </Muted>
      <Row wrap style={{ alignItems: 'stretch' }}>
        <Stat label="Due back, nothing booked" value={String(s.due.length)} sub={`${s.overdue} already overdue`} />
        <Stat label="Suit a PA or NP" value={String(s.app.length)} sub={`${hrs(s.appHoursNeeded)} of visits`} />
        <Stat label="Open PA and NP time" value={hrs(s.appHoursOpen)} sub={s.approvedHours ? `plus ${hrs(s.approvedHours)} approved` : `in ${month}`} />
      </Row>

      <H2>1. Care due</H2>
      <Card>
        <Body style={{ marginBottom: 8 }}>
          {s.due.length} follow-ups are due by the end of {month}. {s.app.length} suit a PA or NP, and {s.physician.length} need a physician.
        </Body>
        {s.byType.map(({ type, total, app }) => (
          <View key={type.id} style={{ marginBottom: 10 }}>
            <Row style={{ justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
              <Muted style={{ color: colors.text, flex: 1 }}>{type.name}</Muted>
              <Muted>
                {app} PA/NP · {total - app} physician
              </Muted>
            </Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden', flexDirection: 'row', width: `${(100 * total) / Math.max(1, ...s.byType.map((b) => b.total))}%` }}>
              <View style={{ flex: app, backgroundColor: colors.primary }} />
              <View style={{ flex: total - app, backgroundColor: '#94a3b8' }} />
            </View>
          </View>
        ))}
        <Muted>
          Physicians have {hrs(s.physicianHoursOpen)} open for the {hrs(s.physicianHoursNeeded)} of visits that need them.
          {s.physicianHoursNeeded > s.physicianHoursOpen ? ' That is not enough, so some of these need a longer wait or more physician time.' : ''}
        </Muted>
        <Row wrap style={{ gap: 8, marginTop: 10 }}>
          <Button small kind="secondary" title="Review the patients" icon="people-outline" onPress={() => router.push('/outreach')} />
          <Button small kind="ghost" title="Who suits a PA or NP" onPress={() => router.push('/rules')} />
        </Row>
      </Card>

      <H2>2. Staffing changes</H2>
      <Card>
        <Body style={{ marginBottom: 4 }}>
          Those {s.app.length} visits need about {hrs(s.appHoursNeeded)}. {hrs(s.appHoursOpen)} are already open
          {s.changes.length ? `, and ${s.changes.length} added half-day${s.changes.length === 1 ? '' : 's'} a week would bring ${hrs(s.approvedHours + s.suggestedHours)} more.` : s.uncoveredHours ? '.' : ', which is enough.'}
        </Body>
        {s.changes.map((c, i) => (
          <View key={c.id}>
            {i ? <Divider /> : null}
            {changeRow(c)}
          </View>
        ))}
        {s.uncoveredHours > 0 ? (
          <Notice tone="warn" text={`About ${hrs(s.uncoveredHours)} still aren't covered. No other half-day has a free clinician, medical assistant and room.`} />
        ) : null}
        <Row wrap style={{ gap: 8, marginTop: 4 }}>
          {suggested.length > 1 ? <Button small title={`Approve all ${suggested.length}`} icon="checkmark-done" onPress={() => approve(suggested.map((c) => c.id))} /> : null}
          {plan.declined.length ? <Button small kind="ghost" title="Bring back skipped half-days" onPress={() => change((p) => ({ ...p, declined: [] }))} /> : null}
        </Row>
        <Muted style={{ marginTop: 8 }}>Approving here doesn't change your staff schedule. Make the change in the system you use today.</Muted>
      </Card>

      <H2>3. Patients to invite</H2>
      <Card>
        <Body style={{ marginBottom: 4 }}>
          {s.fits.length} patients fit the open and approved time, most overdue first.
          {s.waiting.length ? ` ${s.waiting.length} more are waiting${suggested.length ? ' for the staffing changes above.' : ' for more time.'}` : ''}
        </Body>
        {(s.toApprove.length ? s.toApprove : s.fits).slice(0, 5).map((p) => (
          <Row key={p.id} style={{ justifyContent: 'space-between', paddingVertical: 6, gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Body>{p.name}</Body>
              <Muted>{typeName(p.visitTypeId)}</Muted>
            </View>
            <Badge text={overdueText(p.dueDate)} tone={p.dueDate < today() ? 'warn' : 'neutral'} />
          </Row>
        ))}
        <Row wrap style={{ gap: 8, marginTop: 8 }}>
          {s.toApprove.length ? (
            <Button title={`Approve ${s.toApprove.length} to invite`} icon="checkmark" onPress={approveInvites} />
          ) : s.fits.length ? (
            <Badge text="Invite list approved" tone="ok" />
          ) : null}
          <Button kind="secondary" title="Open the full list" onPress={() => router.push('/outreach')} />
        </Row>
        <Muted style={{ marginTop: 8 }}>Only visits a clinician already asked for are on this list. Staff contact and book the patients.</Muted>
      </Card>
    </Screen>
  );
}
