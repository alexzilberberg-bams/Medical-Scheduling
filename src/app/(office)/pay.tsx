import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { PeriodPicker, periodRange, type PeriodKey } from '../../components/PeriodPicker';
import { Badge, Card, Empty, H2, ListItem, Muted, Row, Screen, Stat } from '../../components/ui';
import { completedVisits, payLines, sumLines, travelReport } from '../../lib/pay';
import { usePracticeRecords, useStore } from '../../lib/store';
import { formatDate, formatMoney } from '../../lib/util';

export default function Pay() {
  const router = useRouter();
  const { db } = useStore();
  const providers = usePracticeRecords('providers');
  const types = usePracticeRecords('providerTypes');
  const invoices = usePracticeRecords('invoices');
  const [period, setPeriod] = useState<PeriodKey>('last_30');
  const { start, end } = periodRange(period);

  const rows = useMemo(
    () =>
      providers
        .map((p) => {
          const visits = completedVisits(db, p.id, start, end);
          const uninvoiced = visits.filter((v) => !v.invoiceId);
          return {
            provider: p,
            type: types.find((t) => t.id === p.providerTypeId),
            visits: visits.length,
            pay: sumLines(payLines(db, p.id, visits)),
            toInvoice: sumLines(payLines(db, p.id, uninvoiced)),
            travel: travelReport(db, p.id, start, end).total,
          };
        })
        .filter((r) => r.visits > 0)
        .sort((a, b) => b.pay - a.pay),
    [providers, types, db, start, end],
  );
  const totals = rows.reduce((s, r) => ({ pay: s.pay + r.pay, travel: s.travel + r.travel, toInvoice: s.toInvoice + r.toInvoice }), { pay: 0, travel: 0, toInvoice: 0 });
  const unpaid = invoices.filter((i) => i.status === 'issued');

  return (
    <Screen>
      <PeriodPicker value={period} onChange={setPeriod} />
      <Row wrap style={{ marginRight: -10 }}>
        <Stat label="Provider pay" value={formatMoney(totals.pay)} sub={`${rows.reduce((s, r) => s + r.visits, 0)} completed visits`} />
        <Stat label="Not invoiced yet" value={formatMoney(totals.toInvoice)} />
        <Stat label="Travel reimbursement" value={formatMoney(totals.travel)} sub="mileage + allowances" />
      </Row>

      <H2>By provider</H2>
      <Card>
        {rows.length ? (
          rows.map((r) => (
            <ListItem
              key={r.provider.id}
              color={r.type?.color}
              title={r.provider.name}
              subtitle={`${r.visits} visit${r.visits === 1 ? '' : 's'} · pay ${formatMoney(r.pay)} · travel ${formatMoney(r.travel)}`}
              right={r.toInvoice > 0 ? <Badge text={`${formatMoney(r.toInvoice)} to invoice`} tone="warn" /> : <Badge text="Invoiced" tone="ok" />}
              onPress={() => router.push(`/pay/${r.provider.id}?start=${start}&end=${end}`)}
            />
          ))
        ) : (
          <Empty text="No completed visits in this period." icon="cash-outline" />
        )}
      </Card>

      <H2>Invoices</H2>
      <Card>
        {invoices.length ? (
          invoices
            .slice()
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((inv) => (
              <ListItem
                key={inv.id}
                title={`${inv.number} · ${providers.find((p) => p.id === inv.providerId)?.name ?? 'Provider'}`}
                subtitle={`${formatDate(inv.periodStart)} – ${formatDate(inv.periodEnd, { year: true })} · ${formatMoney(inv.total)}`}
                right={<Badge text={inv.status === 'paid' ? 'Paid' : 'Unpaid'} tone={inv.status === 'paid' ? 'ok' : 'info'} />}
                onPress={() => router.push(`/invoice/${inv.id}`)}
              />
            ))
        ) : (
          <Muted>No invoices yet. Open a provider above to create one.</Muted>
        )}
      </Card>
      {unpaid.length ? <Muted>{unpaid.length} unpaid invoice{unpaid.length === 1 ? '' : 's'} totaling {formatMoney(unpaid.reduce((s, i) => s + i.total, 0))}.</Muted> : null}
    </Screen>
  );
}
