import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { PeriodPicker, periodRange, type PeriodKey } from '../../components/PeriodPicker';
import { ProviderPay } from '../../components/ProviderPay';
import { Badge, Card, Empty, H2, ListItem, Screen } from '../../components/ui';
import { useSession, useStore } from '../../lib/store';
import { formatDate, formatMoney } from '../../lib/util';

export default function Earnings() {
  const router = useRouter();
  const { db } = useStore();
  const { user } = useSession();
  const [period, setPeriod] = useState<PeriodKey>('last_30');
  const { start, end } = periodRange(period);
  const provider = db.providers.find((p) => p.id === user?.providerId);
  if (!provider) return <Empty text="Your provider profile isn't set up yet." />;
  const invoices = db.invoices.filter((i) => i.providerId === provider.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <Screen>
      <PeriodPicker value={period} onChange={setPeriod} />
      <ProviderPay providerId={provider.id} start={start} end={end} />
      <H2>Invoices</H2>
      <Card>
        {invoices.length ? (
          invoices.map((inv) => (
            <ListItem
              key={inv.id}
              title={`${inv.number} · ${formatMoney(inv.total)}`}
              subtitle={`${formatDate(inv.periodStart)} – ${formatDate(inv.periodEnd, { year: true })}`}
              right={<Badge text={inv.status === 'paid' ? 'Paid' : 'Unpaid'} tone={inv.status === 'paid' ? 'ok' : 'info'} />}
              onPress={() => router.push(`/invoice/${inv.id}`)}
            />
          ))
        ) : (
          <Empty text="No invoices yet. The office creates them from your completed visits." />
        )}
      </Card>
    </Screen>
  );
}
