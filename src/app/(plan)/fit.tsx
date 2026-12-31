import React from 'react';
import { View } from 'react-native';
import { Badge, Body, Button, Card, Divider, Field, H1, H2, Muted, NumberField, Row, Screen } from '../../components/ui';
import { checkFit, emptyFit, type FitCheck } from '../../lib/plan';
import { usePlan } from '../../lib/store';
import { newId } from '../../lib/util';

export default function Fit() {
  const { plan, change } = usePlan();
  if (!plan) return null;
  const f = plan.fit;
  const r = checkFit(f);
  const set = (patch: Partial<FitCheck>) => change((p) => ({ ...p, fit: { ...p.fit, ...patch } }));
  const week = (i: number, patch: FitCheck['weeks'][number]) => set({ weeks: f.weeks.map((w, j) => (j === i ? { ...w, ...patch } : w)) });
  const due = (id: string, patch: Partial<FitCheck['due'][number]>) => set({ due: f.due.map((d) => (d.id === id ? { ...d, ...patch } : d)) });
  const pos = (n: number | undefined) => (n === undefined ? undefined : Math.max(0, n));

  const verdict = (ok: boolean, title: string, detail: string) => (
    <Row style={{ alignItems: 'flex-start', gap: 10, paddingVertical: 6 }}>
      <Badge text={ok ? 'Yes' : 'No'} tone={ok ? 'ok' : 'danger'} />
      <View style={{ flex: 1 }}>
        <Body bold>{title}</Body>
        <Muted>{detail}</Muted>
      </View>
    </Row>
  );

  return (
    <Screen>
      <H1>Is there room to fill?</H1>
      <Muted style={{ marginBottom: 12 }}>Enter four weeks of totals to see whether a group has open PA and NP time, and enough patients due back to fill it. Use totals only, with no patient information.</Muted>

      <Card>
        <H2 style={{ marginTop: -8 }}>Answer</H2>
        {r.ready ? (
          <>
            {verdict(r.hasRoom, 'Room for one extra visit per PA or NP per working day', `${Math.round(r.openHours)} open hours fit about ${r.roomVisits} visits. The goal is ${r.target}.`)}
            {verdict(r.hasPatients, 'Enough patients due back to fill it', `${r.suited} patients due back suit a PA or NP. The goal is ${r.target}.`)}
            <Divider />
            <Body bold>
              {r.hasRoom && r.hasPatients
                ? `Worth a closer look: about ${r.perAppPerDay.toFixed(1)} extra visits per PA or NP per working day.`
                : r.hasRoom
                  ? 'There is open time, but not enough patients due back.'
                  : r.hasPatients
                    ? 'Patients are due back, but PAs and NPs are already close to full.'
                    : 'Not a fit right now: little open time and few patients due back.'}
            </Body>
          </>
        ) : (
          <Muted>Fill in the number of PAs and NPs, all four weeks, and at least one visit type with its share.</Muted>
        )}
      </Card>

      <H2>PA and NP time</H2>
      <Card>
        <NumberField label="PAs and NPs" value={f.apps} onChange={(n) => set({ apps: pos(n) })} style={{ maxWidth: 180 }} />
        {f.weeks.map((w, i) => (
          <Row key={i} wrap style={{ gap: 10 }}>
            <NumberField label={`Week ${i + 1}: hours available`} value={w.available} onChange={(n) => week(i, { available: pos(n) })} style={{ flex: 1, minWidth: 130 }} />
            <NumberField label="Hours booked" value={w.booked} onChange={(n) => week(i, { booked: pos(n) })} style={{ flex: 1, minWidth: 130 }} />
          </Row>
        ))}
      </Card>

      <H2>Patients due back with nothing booked</H2>
      <Card>
        {f.due.map((d, i) => (
          <View key={d.id}>
            {i ? <Divider /> : null}
            <Field label="Visit type" value={d.name} onChangeText={(name) => due(d.id, { name })} />
            <Row wrap style={{ gap: 10 }}>
              <NumberField label="Patients" value={d.patients} onChange={(n) => due(d.id, { patients: pos(n) })} style={{ flex: 1, minWidth: 90 }} />
              <NumberField label="Suit a PA/NP (%)" value={d.appShare} onChange={(n) => due(d.id, { appShare: pos(n) })} style={{ flex: 1, minWidth: 90 }} />
              <NumberField label="Minutes each" value={d.minutes} onChange={(n) => due(d.id, { minutes: pos(n) })} style={{ flex: 1, minWidth: 90 }} />
            </Row>
            {f.due.length > 1 ? <Button small kind="ghost" title="Remove" onPress={() => set({ due: f.due.filter((x) => x.id !== d.id) })} style={{ alignSelf: 'flex-start' }} /> : null}
          </View>
        ))}
        <Button small kind="secondary" icon="add" title="Add a visit type" onPress={() => set({ due: [...f.due, { id: newId('fit_'), name: '' }] })} style={{ alignSelf: 'flex-start', marginTop: 8 }} />
        <Muted style={{ marginTop: 8 }}>The share that suits a PA or NP is the group's own judgment. Visits count as 30 minutes unless you enter a length.</Muted>
      </Card>

      <H2>How it works today</H2>
      <Card>
        <Field label="How far ahead is the staff schedule set, and who can change it?" value={f.scheduleLead} onChangeText={(scheduleLead) => set({ scheduleLead })} />
        <Field label="What brings patients back today, and what does it cost?" value={f.currentTool} onChangeText={(currentTool) => set({ currentTool })} />
      </Card>
      <Button kind="secondary" title="Clear and start blank" icon="refresh" onPress={() => set({ apps: undefined, ...emptyFit() })} style={{ alignSelf: 'flex-start' }} />
    </Screen>
  );
}
