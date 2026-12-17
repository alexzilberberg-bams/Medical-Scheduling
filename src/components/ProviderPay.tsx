import React from 'react';
import { View } from 'react-native';
import { exportPdf } from '../lib/files';
import { completedVisits, payLines, sumLines, travelReport } from '../lib/pay';
import { travelHtml } from '../lib/pdf';
import { usePractice, useStore } from '../lib/store';
import type { ID, LocalDate } from '../lib/types';
import { formatDate, formatMinutes, formatMoney } from '../lib/util';
import { Body, Button, Card, Divider, H2, Muted, Row } from './ui';

/** Pay lines and travel for one provider over a period. Used by the office and the provider app. */
export function ProviderPay({ providerId, start, end, footer }: { providerId: ID; start: LocalDate; end: LocalDate; footer?: React.ReactNode }) {
  const { db } = useStore();
  const practice = usePractice();
  const provider = db.providers.find((p) => p.id === providerId);
  if (!provider) return null;
  const visits = completedVisits(db, providerId, start, end);
  const lines = payLines(db, providerId, visits);
  const travel = travelReport(db, providerId, start, end);

  return (
    <View>
      <H2>Pay for visits</H2>
      <Card>
        {lines.length ? (
          lines.map((l, i) => (
            <Row key={i} style={{ paddingVertical: 6 }}>
              <View style={{ flex: 1 }}>
                <Body>{l.description}</Body>
                <Muted>
                  {formatDate(l.date, { weekday: true })} · {l.quantity} {l.unit} × {formatMoney(l.rate)}
                </Muted>
              </View>
              <Body bold>{formatMoney(l.amount)}</Body>
            </Row>
          ))
        ) : (
          <Muted>No completed visits in this period.</Muted>
        )}
        <Divider />
        <Row>
          <Body bold style={{ flex: 1 }}>
            Total
          </Body>
          <Body bold>{formatMoney(sumLines(lines))}</Body>
        </Row>
        {footer}
      </Card>

      <H2>Travel reimbursement</H2>
      <Card>
        {travel.days.map((d) => (
          <Row key={d.date} style={{ paddingVertical: 6 }}>
            <View style={{ flex: 1 }}>
              <Body>{formatDate(d.date, { weekday: true })}</Body>
              <Muted>
                {d.visits} visit{d.visits === 1 ? '' : 's'} · {d.totalMiles} mi driven, {d.reimbursableMiles} reimbursable
                {d.allowanceAmount ? ` · ${formatMoney(d.allowanceAmount)} allowance` : ''}
              </Muted>
            </View>
            <Body bold>{formatMoney(d.total)}</Body>
          </Row>
        ))}
        {!travel.days.length ? <Muted>No travel in this period.</Muted> : null}
        <Divider />
        <Row>
          <Body bold style={{ flex: 1 }}>
            Total ({travel.totalMiles} mi, {formatMinutes(travel.travelMinutes)} driving)
          </Body>
          <Body bold>{formatMoney(travel.total)}</Body>
        </Row>
        <Button
          title="Travel reimbursement PDF"
          kind="secondary"
          icon="document-text-outline"
          disabled={!travel.days.length}
          style={{ marginTop: 12, alignSelf: 'flex-start' }}
          onPress={() =>
            exportPdf(travelHtml(practice, provider, travel, start, end), `travel-${provider.name.replace(/\W+/g, '-').toLowerCase()}-${start}-to-${end}`)
          }
        />
        <Muted style={{ marginTop: 6 }}>Upload this PDF to your expenses app.</Muted>
      </Card>
    </View>
  );
}
