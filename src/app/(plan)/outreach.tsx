import React, { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Badge, Body, Button, Card, Chips, Divider, Empty, Muted, Notice, Row, Screen } from '../../components/ui';
import { overdueText, physicianReasons, summarize, type DuePatient, type OutreachStatus } from '../../lib/plan';
import { usePlan } from '../../lib/store';
import { today } from '../../lib/util';

type Filter = 'invite' | 'approve' | 'contacted' | 'booked' | 'physician' | 'waiting' | 'declined';
const PAGE = 25;

export default function Outreach() {
  const { plan, change } = usePlan();
  const [picked, setPicked] = useState<Filter | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const s = useMemo(() => (plan ? summarize(plan) : undefined), [plan]);
  if (!plan || !s) return null;

  const lists: Record<Filter, DuePatient[]> = {
    invite: s.fits.filter((p) => p.invited && p.status === 'open'),
    approve: s.toApprove.filter((p) => p.status === 'open'),
    contacted: s.fits.filter((p) => p.status === 'contacted'),
    booked: s.fits.filter((p) => p.status === 'booked'),
    // Patients whose condition changed come first: staff need to call them.
    physician: s.physician.slice().sort((a, b) => Number(b.status === 'staff') - Number(a.status === 'staff')),
    waiting: s.waiting,
    declined: plan.patients.filter((p) => p.status === 'declined'),
  };
  const label: Record<Filter, string> = { invite: 'To invite', approve: 'Not approved yet', contacted: 'Contacted', booked: 'Booked', physician: 'Physician', waiting: 'Waiting for time', declined: 'Declined' };
  // Before anyone is approved, show who is waiting for approval.
  const filter = picked ?? (s.fits.some((p) => p.invited) ? 'invite' : 'approve');
  const list = lists[filter];
  const set = (id: string, patch: Partial<DuePatient>) => {
    change((p) => ({ ...p, patients: p.patients.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
    setOpen(null);
  };
  const move = (p: DuePatient, status: OutreachStatus) => set(p.id, { status });
  const pick = (f: Filter) => {
    setPicked(f);
    setLimit(PAGE);
    setOpen(null);
  };

  const actions = (p: DuePatient, reasons: string[]) => {
    if (p.status === 'staff') return <Button small kind="secondary" title="Undo, nothing new" onPress={() => move(p, 'open')} />;
    if (p.sentToPhysician) return <Button small kind="secondary" title="Put back with PAs and NPs" onPress={() => set(p.id, { sentToPhysician: false })} />;
    if (p.status === 'declined') return <Button small kind="secondary" title="Put back on the list" onPress={() => move(p, 'open')} />;
    if (reasons.length) return <Muted>Book this patient with a physician in the system you use today.</Muted>;
    return (
      <>
        {filter === 'invite' ? <Button small title="Contacted" icon="call-outline" onPress={() => move(p, 'contacted')} /> : null}
        {filter === 'invite' || filter === 'contacted' ? <Button small title="Booked" icon="calendar-outline" onPress={() => move(p, 'booked')} /> : null}
        {p.status !== 'open' ? <Button small kind="secondary" title="Undo" onPress={() => move(p, 'open')} /> : null}
        <Button small kind="secondary" title="Something new or worse" icon="alert-circle-outline" onPress={() => move(p, 'staff')} />
        <Button small kind="secondary" title="Needs a physician" onPress={() => set(p.id, { sentToPhysician: true })} />
        <Button small kind="ghost" title="Declined" onPress={() => move(p, 'declined')} />
      </>
    );
  };

  return (
    <Screen>
      <Chips options={(Object.keys(label) as Filter[]).map((f) => ({ value: f, label: `${label[f]} (${lists[f].length})` }))} value={filter} onChange={pick} />
      {lists.approve.length && (filter === 'approve' || (filter === 'invite' && !list.length)) ? <Notice tone="info" text="Approve the invite list on the Weekly plan tab, and these patients move to To invite for staff to contact." /> : null}
      {filter === 'physician' ? <Muted style={{ marginBottom: 8 }}>These stay off the PA and NP invite list. The reason is shown for each patient.</Muted> : null}
      <Card>
        {list.length ? (
          list.slice(0, limit).map((p, i) => {
            const reasons = physicianReasons(p, plan);
            return (
              <View key={p.id}>
                {i ? <Divider /> : null}
                <Pressable onPress={() => setOpen(open === p.id ? null : p.id)} accessibilityRole="button" style={{ paddingVertical: 4 }}>
                  <Row style={{ justifyContent: 'space-between', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Body bold>{p.name}</Body>
                      <Muted>
                        {plan.visitTypes.find((v) => v.id === p.visitTypeId)?.name} · asked for by {plan.clinicians.find((c) => c.id === p.orderedById)?.name ?? 'their clinician'}
                      </Muted>
                      {reasons.length ? <Muted>Why a physician: {reasons.join(', ').toLowerCase()}</Muted> : null}
                    </View>
                    {p.status === 'staff' ? <Badge text="Staff to call" tone="danger" /> : <Badge text={overdueText(p.dueDate)} tone={p.dueDate < today() ? 'warn' : 'neutral'} />}
                  </Row>
                </Pressable>
                {open === p.id ? (
                  <View style={{ paddingVertical: 8 }}>
                    <Muted style={{ marginBottom: 8 }}>{p.phone}</Muted>
                    <Row wrap style={{ gap: 6 }}>{actions(p, reasons)}</Row>
                  </View>
                ) : null}
              </View>
            );
          })
        ) : (
          <Empty text="No patients here." />
        )}
        {list.length > limit ? <Button kind="ghost" title={`Show more (${list.length - limit} left)`} onPress={() => setLimit(limit + PAGE)} /> : null}
      </Card>
      <Muted>Tap a patient to record what happened. If they report something new or worse, they come off the PA and NP list and staff take over.</Muted>
    </Screen>
  );
}
