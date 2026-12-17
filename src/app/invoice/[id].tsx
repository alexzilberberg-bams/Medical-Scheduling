import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Badge, Body, Button, Card, Divider, Empty, Muted, Row, Screen } from '../../components/ui';
import { exportPdf } from '../../lib/files';
import { voidInvoice } from '../../lib/pay';
import { invoiceHtml } from '../../lib/pdf';
import { useSession, useStore } from '../../lib/store';
import { formatDate, formatMoney } from '../../lib/util';

export default function InvoiceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { db, transact, upsert } = useStore();
  const { practice, user } = useSession();
  const [confirmVoid, setConfirmVoid] = useState(false);
  const invoice = db.invoices.find((i) => i.id === id && i.practiceId === practice?.id);
  if (!invoice || !practice) {
    return (
      <Screen>
        <Stack.Screen options={{ title: 'Invoice' }} />
        <Empty text="Invoice not found." />
      </Screen>
    );
  }
  const provider = db.providers.find((p) => p.id === invoice.providerId);
  const type = provider ? db.providerTypes.find((t) => t.id === provider.providerTypeId) : undefined;
  const isOffice = user?.role !== 'provider';

  return (
    <Screen>
      <Stack.Screen options={{ title: invoice.number }} />
      <Card>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View>
            <Body bold style={{ fontSize: 18 }}>
              {formatMoney(invoice.total)}
            </Body>
            <Muted>
              {provider?.name} · {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd, { year: true })}
            </Muted>
          </View>
          <Badge text={invoice.status === 'paid' ? 'Paid' : 'Unpaid'} tone={invoice.status === 'paid' ? 'ok' : 'info'} />
        </Row>
        <Divider />
        {invoice.lines.map((l, i) => (
          <Row key={i} style={{ paddingVertical: 5 }}>
            <View style={{ flex: 1 }}>
              <Body>{l.description}</Body>
              <Muted>
                {formatDate(l.date, { weekday: true })} · {l.quantity} {l.unit} × {formatMoney(l.rate)}
              </Muted>
            </View>
            <Body>{formatMoney(l.amount)}</Body>
          </Row>
        ))}
        <Divider />
        <Row>
          <Body bold style={{ flex: 1 }}>
            Total
          </Body>
          <Body bold>{formatMoney(invoice.total)}</Body>
        </Row>
      </Card>
      <Row wrap style={{ gap: 10 }}>
        {provider ? (
          <Button title="Download PDF" icon="document-outline" onPress={() => exportPdf(invoiceHtml(practice, provider, type, invoice), `invoice-${invoice.number}`)} />
        ) : null}
        {isOffice ? (
          invoice.status === 'issued' ? (
            <Button title="Mark paid" kind="secondary" icon="checkmark-done" onPress={() => upsert('invoices', { ...invoice, status: 'paid', paidAt: new Date().toISOString() })} />
          ) : (
            <Button title="Mark unpaid" kind="secondary" onPress={() => upsert('invoices', { ...invoice, status: 'issued', paidAt: undefined })} />
          )
        ) : null}
        {isOffice && invoice.status === 'issued' ? (
          confirmVoid ? (
            <Button
              title="Yes, void invoice"
              kind="danger"
              onPress={() => {
                transact((d) => voidInvoice(d, invoice.id));
                router.back();
              }}
            />
          ) : (
            <Button title="Void" kind="danger" icon="close" onPress={() => setConfirmVoid(true)} />
          )
        ) : null}
      </Row>
      {confirmVoid ? <Muted style={{ marginTop: 8 }}>Voiding removes the invoice and lets its visits be invoiced again.</Muted> : null}
    </Screen>
  );
}
