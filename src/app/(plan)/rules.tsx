import React from 'react';
import { View } from 'react-native';
import { Badge, Body, Button, Card, Divider, H2, Muted, NumberField, Row, Screen, Toggle } from '../../components/ui';
import { monthName, openHours, type PlanClinician, type PlanVisitType } from '../../lib/plan';
import { usePlan, useSession, useStore } from '../../lib/store';

export default function Rules() {
  const { plan, change } = usePlan();
  const { practice } = useSession();
  const { signOut, loadGroupDemo } = useStore();
  if (!plan) return null;
  const setType = (id: string, patch: Partial<PlanVisitType>) => change((p) => ({ ...p, visitTypes: p.visitTypes.map((v) => (v.id === id ? { ...v, ...patch } : v)) }));
  const setClinician = (id: string, patch: Partial<PlanClinician>) => change((p) => ({ ...p, clinicians: p.clinicians.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const month = monthName(plan.month);

  const clinicians = (kind: PlanClinician['kind']) => (
    <Card>
      {plan.clinicians
        .filter((c) => c.kind === kind)
        .map((c, i) => (
          <View key={c.id}>
            {i ? <Divider /> : null}
            <Row wrap style={{ gap: 10, alignItems: 'flex-end' }}>
              <View style={{ flex: 2, minWidth: 170, paddingBottom: 14 }}>
                <Body bold>{c.name}</Body>
                <Muted>
                  {c.credential} · {openHours(c)} hours open
                </Muted>
              </View>
              <NumberField label="Available" value={c.availableHours} onChange={(n) => setClinician(c.id, { availableHours: Math.max(0, n ?? 0) })} style={{ flex: 1, minWidth: 90 }} />
              <NumberField label="Booked" value={c.bookedHours} onChange={(n) => setClinician(c.id, { bookedHours: Math.max(0, n ?? 0) })} style={{ flex: 1, minWidth: 90 }} />
            </Row>
          </View>
        ))}
    </Card>
  );

  return (
    <Screen>
      <H2 style={{ marginTop: -8 }}>Who suits a PA or NP</H2>
      <Muted style={{ marginBottom: 8 }}>The group's physicians set these rules. Changing one updates the plan right away.</Muted>
      <Card>
        {['New problem, or feeling worse', 'No treatment plan from a clinician yet', 'Something unstable in the chart'].map((t) => (
          <Row key={t} style={{ justifyContent: 'space-between', gap: 8, paddingVertical: 6 }}>
            <Body style={{ flex: 1 }}>{t}</Body>
            <Badge text="Always a physician" tone="primary" />
          </Row>
        ))}
        <Divider />
        <Toggle label="Hospital stay in the last 30 days goes to a physician" value={plan.rules.hospitalToPhysician} onChange={(v) => change((p) => ({ ...p, rules: { ...p.rules, hospitalToPhysician: v } }))} />
        <NumberField
          label="See a physician at least every (months)"
          value={plan.rules.physicianEveryMonths}
          onChange={(n) => change((p) => ({ ...p, rules: { ...p.rules, physicianEveryMonths: n ? Math.max(1, Math.round(n)) : undefined } }))}
          hint="Leave empty for no limit."
          style={{ maxWidth: 280 }}
        />
      </Card>

      <H2>Visit types</H2>
      <Card>
        {plan.visitTypes.map((v, i) => (
          <View key={v.id}>
            {i ? <Divider /> : null}
            <Toggle label={v.name} hint={v.appAllowed ? 'A PA or NP can do this visit' : 'Physician only'} value={v.appAllowed} onChange={(on) => setType(v.id, { appAllowed: on })} />
            <NumberField label="Minutes" value={v.minutes} onChange={(n) => setType(v.id, { minutes: Math.max(5, n ?? 30) })} style={{ maxWidth: 140 }} />
          </View>
        ))}
      </Card>

      <H2>PA and NP hours in {month}</H2>
      {clinicians('app')}
      <H2>Physician hours in {month}</H2>
      {clinicians('physician')}

      <H2>Data and account</H2>
      <Card>
        <Muted style={{ marginBottom: 10 }}>
          {practice?.name}. This prototype uses sample patients and a sample staff schedule. It isn't connected to an EMR and isn't set up for real patient information. Changes are saved on this device only.
        </Muted>
        <Row wrap style={{ gap: 8 }}>
          <Button kind="secondary" title="Reset sample data" icon="refresh" onPress={loadGroupDemo} />
          <Button kind="secondary" title="Sign out" icon="log-out-outline" onPress={signOut} />
        </Row>
      </Card>
    </Screen>
  );
}
