import React from 'react';
import { View } from 'react-native';
import { Body, Card, H1, H2, Muted, NumberField, Row, Screen, Stat, colors } from '../../components/ui';
import { APP_REDUCED_RATE, monthName } from '../../lib/plan';
import { usePlan } from '../../lib/store';
import { formatMoney } from '../../lib/util';

const dollars = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export default function Results() {
  const { plan, change } = usePlan();
  if (!plan) return null;
  const r = plan.report;
  const hours = r.weeklyHours.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...r.weeklyHours);
  const apps = plan.clinicians.filter((c) => c.kind === 'app').length;
  const fee = (plan.feePerClinician ?? 0) * plan.clinicians.length;
  const perDay = r.visitsSeen / Math.max(1, apps * r.workingDays);
  return (
    <Screen>
      <H1>Results for {monthName(r.month, true)}</H1>
      <Muted style={{ marginBottom: 12 }}>What last month's plan filled. Sample numbers.</Muted>
      <Row wrap style={{ alignItems: 'stretch' }}>
        <Stat label="PA and NP hours filled" value={String(Math.round(hours))} sub={`${r.visitsSeen} visits`} />
        <Stat label="Overdue patients seen" value={String(r.overdueSeen)} sub={`of ${r.visitsSeen} seen`} />
        <Stat label="Collected so far" value={dollars(r.collected)} sub="from the added visits" />
      </Row>

      <H2>Hours filled each week</H2>
      <Card>
        {r.weeklyHours.map((h, i) => (
          <Row key={i} style={{ marginVertical: 4, gap: 10 }}>
            <Muted style={{ width: 54 }}>Week {i + 1}</Muted>
            <View style={{ flex: 1 }}>
              <View style={{ width: `${(h / max) * 100}%`, height: 16, borderRadius: 4, backgroundColor: colors.primary }} />
            </View>
            <Body style={{ width: 44, textAlign: 'right' }}>{h}</Body>
          </Row>
        ))}
      </Card>

      <H2>From invite to visit</H2>
      <Card>
        <Body>
          {r.invited} invited, {r.booked} booked, {r.visitsSeen} seen.
        </Body>
        <Muted style={{ marginTop: 4 }}>
          {r.tookOver} reported something new or worse, so staff took over. That works out to {perDay.toFixed(1)} extra visits per PA or NP per working day.
        </Muted>
      </Card>

      <H2>What an open hour is worth</H2>
      <Card>
        <Row wrap style={{ gap: 10, alignItems: 'flex-start' }}>
          <NumberField label="Payment for a typical follow-up ($)" value={plan.paymentFull} onChange={(v) => change((p) => ({ ...p, paymentFull: Math.max(0, v ?? 0) }))} style={{ flex: 1, minWidth: 200 }} hint="A Medicare starting point for a 30-minute follow-up at the full rate. Use your own." />
          <NumberField label="Monthly fee per clinician ($)" value={plan.feePerClinician} onChange={(v) => change((p) => ({ ...p, feePerClinician: v }))} style={{ flex: 1, minWidth: 200 }} hint="Optional. Compares the fee with what was collected." />
        </Row>
        <Body>
          Two of these visits in one open hour bring in {formatMoney(2 * plan.paymentFull * APP_REDUCED_RATE)} to {formatMoney(2 * plan.paymentFull)}.
        </Body>
        <Muted style={{ marginTop: 4 }}>
          Medicare pays the full rate when a PA or NP follows a physician's plan under the supervision rules, and 85% otherwise. Other insurers set their own rates.
        </Muted>
        {fee > 0 ? (
          <Body bold style={{ marginTop: 10 }}>
            {dollars(r.collected)} collected against a {dollars(fee)} fee: {(r.collected / fee).toFixed(1)} times the cost.
          </Body>
        ) : null}
      </Card>
    </Screen>
  );
}
