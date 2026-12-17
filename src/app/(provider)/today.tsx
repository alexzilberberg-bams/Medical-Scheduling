import React, { useState } from 'react';
import { Linking, View } from 'react-native';
import { VisitRow } from '../../components/VisitRow';
import { Body, Button, Card, Empty, H1, Muted, Row, Screen } from '../../components/ui';
import { visitsToIcs } from '../../lib/calendar';
import { saveTextFile } from '../../lib/files';
import { providerDayVisits, returnLeg } from '../../lib/scheduling';
import { useSession, useStore } from '../../lib/store';
import { directionsLink } from '../../lib/travel';
import type { Location } from '../../lib/types';
import { addDays, formatDate, formatMinutes, formatTime, today, weekday } from '../../lib/util';

export default function MyDay() {
  const { db } = useStore();
  const { user, practice } = useSession();
  const [date, setDate] = useState(today());
  const provider = db.providers.find((p) => p.id === user?.providerId);
  if (!provider || !practice) return <Empty text="Your provider profile isn't set up yet. Ask the office." />;

  const visits = providerDayVisits(db, provider.id, date);
  const hours = provider.availability[weekday(date)];
  const back = returnLeg(db, provider.id, date);
  const drive = visits.reduce((s, v) => s + v.travelMinutes, 0) + (back?.minutes ?? 0);
  const miles = Math.round((visits.reduce((s, v) => s + v.travelMiles, 0) + (back?.miles ?? 0)) * 10) / 10;
  const stops: Location[] = [
    provider.home,
    ...visits.map((v) => db.patients.find((p) => p.id === v.patientId)?.location).filter((l): l is Location => !!l),
    provider.home,
  ];
  const upcoming = visits.filter((v) => v.status === 'scheduled');

  return (
    <Screen>
      <H1>Hi {provider.name.replace(/^Dr\.\s*/, '').split(' ')[0]}</H1>
      <Card style={{ marginTop: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Button title="" icon="chevron-back" kind="secondary" small onPress={() => setDate(addDays(date, -1))} />
          <View style={{ alignItems: 'center' }}>
            <Body bold>{date === today() ? 'Today' : formatDate(date, { weekday: true })}</Body>
            <Muted>{hours ? `${formatTime(hours.start)} – ${formatTime(hours.end)}` : 'Day off'}</Muted>
          </View>
          <Button title="" icon="chevron-forward" kind="secondary" small onPress={() => setDate(addDays(date, 1))} />
        </Row>
        {visits.length ? (
          <>
            <Muted style={{ textAlign: 'center', marginTop: 8 }}>
              {visits.length} visit{visits.length === 1 ? '' : 's'} · {formatMinutes(drive)} driving · {miles} mi
            </Muted>
            <Row wrap style={{ gap: 8, marginTop: 10, justifyContent: 'center' }}>
              <Button title="Start route" icon="navigate" onPress={() => Linking.openURL(directionsLink(stops))} />
              {upcoming.length ? (
                <Button
                  title="Add day to calendar"
                  kind="secondary"
                  icon="calendar-outline"
                  onPress={() =>
                    saveTextFile(
                      `visits-${date}.ics`,
                      'text/calendar',
                      visitsToIcs(
                        upcoming.map((v) => ({
                          visit: v,
                          patient: db.patients.find((p) => p.id === v.patientId),
                          provider,
                          visitType: db.visitTypes.find((t) => t.id === v.visitTypeId),
                        })),
                        practice,
                        'provider',
                      ),
                    )
                  }
                />
              ) : null}
            </Row>
          </>
        ) : null}
      </Card>
      {visits.length ? (
        <>
          <Muted style={{ marginLeft: 12, marginBottom: 6 }}>Start from home base · {provider.home.address}</Muted>
          {visits.map((v) => (
            <VisitRow key={v.id} visit={v} showProvider={false} showTravel />
          ))}
          {back ? (
            <Muted style={{ marginLeft: 12 }}>
              ↓ {formatMinutes(back.minutes)} back to home base · {back.miles} mi
            </Muted>
          ) : null}
        </>
      ) : (
        <Card>
          <Empty text="No visits this day." icon="sunny-outline" />
        </Card>
      )}
    </Screen>
  );
}
