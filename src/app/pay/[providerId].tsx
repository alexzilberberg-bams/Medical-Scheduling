import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { PeriodPicker, periodRange, type PeriodKey } from '../../components/PeriodPicker';
import { ProviderPay } from '../../components/ProviderPay';
import { Badge, Body, Button, Card, Empty, Muted, Notice, Row, Screen } from '../../components/ui';
import { completedVisits, createInvoice, payLines, sumLines } from '../../lib/pay';
import { usePractice, useStore } from '../../lib/store';
import { formatDate, formatMoney } from '../../lib/util';

export default function ProviderPayScreen() {
  const params = useLocalSearchParams<{ providerId: string; start?: string; end?: string }>();
  const router = useRouter();
  const { db, transact } = useStore();
  const practice = usePractice();
  const [period, setPeriod] = useState<PeriodKey | null>(params.start && params.end ? null : 'last_30');
  const range = period ? periodRange(period) : { start: params.start!, end: params.end! };
  const provider = db.providers.find((p) => p.id === params.providerId && p.practiceId === practice.id);
  const type = provider ? db.providerTypes.find((t) => t.id === provider.providerTypeId) : undefined;

  if (!provider) {
    return (
      <Screen>
        <Empty text="Provider not found." />
      </Screen>
    );
  }
  const uninvoiced = completedVisits(db, provider.id, range.start, range.end).filter((v) => !v.invoiceId);
  const toInvoice = sumLines(payLines(db, provider.id, uninvoiced));
  const invoices = db.invoices.filter((i) => i.providerId === provider.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Screen>
      <Stack.Screen options={{ title: provider.name }} />
      {period ? (
        <PeriodPicker value={period} onChange={setPeriod} />
      ) : (
        <Row style={{ marginBottom: 10, gap: 10 }}>
          <Body bold>
            {formatDate(range.start, { weekday: true })} – {formatDate(range.end, { weekday: true, year: true })}
          </Body>
          <Button title="Change period" small kind="ghost" onPress={() => setPeriod('last_30')} />
        </Row>
      )}
      <Muted>
        {type ? `${type.name} · ${type.payBasis === 'per_visit' ? 'paid per visit' : 'paid hourly'} at ${formatMoney(provider.rateOverride ?? type.rate)}` : ''}
        {provider.rateOverride !== undefined ? ' (own rate)' : ''}
      </Muted>
      <ProviderPay
        providerId={provider.id}
        start={range.start}
        end={range.end}
        footer={
          uninvoiced.length ? (
            <>
              <Notice tone="warn" text={`${uninvoiced.length} completed visit${uninvoiced.length === 1 ? '' : 's'} (${formatMoney(toInvoice)}) not on an invoice yet.`} />
              <Button
                title="Create invoice"
                icon="receipt-outline"
                onPress={() => {
                  const res = createInvoice(db, practice.id, provider.id, range.start, range.end);
                  if (res.invoice) {
                    transact(() => res.db);
                    router.push(`/invoice/${res.invoice.id}`);
                  }
                }}
                style={{ alignSelf: 'flex-start' }}
              />
            </>
          ) : null
        }
      />
      {invoices.length ? (
        <Card>
          <Body bold>Invoices for {provider.name}</Body>
          {invoices.map((inv) => (
            <Row key={inv.id} style={{ justifyContent: 'space-between', paddingVertical: 8 }}>
              <Button title={`${inv.number} · ${formatMoney(inv.total)}`} kind="ghost" small onPress={() => router.push(`/invoice/${inv.id}`)} />
              <Badge text={inv.status === 'paid' ? 'Paid' : 'Unpaid'} tone={inv.status === 'paid' ? 'ok' : 'info'} />
            </Row>
          ))}
        </Card>
      ) : null}
    </Screen>
  );
}
