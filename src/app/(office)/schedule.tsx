import React, { useMemo, useState } from 'react';
import { Linking, View } from 'react-native';
import { VisitRow } from '../../components/VisitRow';
import { Badge, Body, Button, Card, Chips, Empty, Muted, Row, Screen } from '../../components/ui';
import { providerDayVisits, returnLeg } from '../../lib/scheduling';
import { usePracticeRecords, useStore } from '../../lib/store';
import { directionsLink } from '../../lib/travel';
import type { Location } from '../../lib/types';
import { addDays, formatDate, formatMinutes, formatTime, today, weekday } from '../../lib/util';

export default function Schedule() {
  const { db } = useStore();
  const providers = usePracticeRecords('providers');
  const types = usePracticeRecords('providerTypes');
  const patients = usePracticeRecords('patients');
  const [date, setDate] = useState(today());
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [hideEmpty, setHideEmpty] = useState(false);

  const rows = useMemo(
    () =>
      providers
        .filter((p) => p.active && (typeFilter === 'all' || p.providerTypeId === typeFilter))
        .map((p) => ({ provider: p, type: types.find((t) => t.id === p.providerTypeId), visits: providerDayVisits(db, p.id, date) }))
        .filter((r) => !hideEmpty || r.visits.length)
        .sort((a, b) => b.visits.length - a.visits.length || a.provider.name.localeCompare(b.provider.name)),
    [providers, types, db, date, typeFilter, hideEmpty],
  );
  const total = rows.reduce((s, r) => s + r.visits.length, 0);

  return (
    <Screen>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <Button title="" icon="chevron-back" kind="secondary" small onPress={() => setDate(addDays(date, -1))} />
          <View style={{ alignItems: 'center' }}>
            <Body bold>{formatDate(date, { weekday: true, year: true })}</Body>
            <Muted>
              {total} visit{total === 1 ? '' : 's'}
            </Muted>
          </View>
          <Button title="" icon="chevron-forward" kind="secondary" small onPress={() => setDate(addDays(date, 1))} />
        </Row>
        <Row style={{ justifyContent: 'center', marginTop: 8 }}>
          {date !== today() ? <Button title="Jump to today" kind="ghost" small onPress={() => setDate(today())} /> : null}
          <Button title={hideEmpty ? 'Show everyone' : 'Hide empty days'} kind="ghost" small onPress={() => setHideEmpty(!hideEmpty)} />
        </Row>
        <Chips
          options={[{ value: 'all', label: 'All types' }, ...types.map((t) => ({ value: t.id, label: t.abbreviation || t.name }))]}
          value={typeFilter}
          onChange={setTypeFilter}
        />
      </Card>

      {rows.length ? (
        rows.map(({ provider, type, visits }) => {
          const hours = provider.availability[weekday(date)];
          const driveMin = visits.reduce((s, v) => s + v.travelMinutes, 0);
          const miles = visits.reduce((s, v) => s + v.travelMiles, 0);
          const back = returnLeg(db, provider.id, date);
          const stops: Location[] = [
            provider.home,
            ...visits.map((v) => patients.find((p) => p.id === v.patientId)?.location).filter((l): l is Location => !!l),
            provider.home,
          ];
          return (
            <Card key={provider.id}>
              <Row style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <View style={{ flex: 1 }}>
                  <Row style={{ gap: 6 }}>
                    <Body bold>{provider.name}</Body>
                    {type ? <Badge text={type.abbreviation} color={type.color} /> : null}
                  </Row>
                  <Muted>
                    {hours ? `${formatTime(hours.start)} – ${formatTime(hours.end)}` : 'Not working'}
                    {visits.length ? ` · ${formatMinutes(driveMin + (back?.minutes ?? 0))} driving · ${Math.round((miles + (back?.miles ?? 0)) * 10) / 10} mi` : ''}
                  </Muted>
                </View>
                {visits.length ? (
                  <Button title="Route" small kind="secondary" icon="navigate-outline" onPress={() => Linking.openURL(directionsLink(stops))} />
                ) : null}
              </Row>
              {visits.length ? visits.map((v) => <VisitRow key={v.id} visit={v} showProvider={false} showTravel />) : <Muted>No visits.</Muted>}
              {back && visits.length ? (
                <Muted style={{ marginLeft: 12 }}>
                  ↓ {formatMinutes(back.minutes)} back to home base · {back.miles} mi
                </Muted>
              ) : null}
            </Card>
          );
        })
      ) : (
        <Card>
          <Empty text="No providers to show." />
        </Card>
      )}
    </Screen>
  );
}
