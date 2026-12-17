import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLookups } from '../lib/hooks';
import type { Visit, VisitStatus } from '../lib/types';
import { addMinutes, datePart, formatDate, formatMinutes, formatTime } from '../lib/util';
import { Badge, colors } from './ui';

export const STATUS_LABEL: Record<VisitStatus, string> = {
  scheduled: 'Scheduled',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};
export const STATUS_TONE = { scheduled: 'info', completed: 'ok', cancelled: 'neutral', no_show: 'warn' } as const;

export function VisitRow({
  visit,
  showProvider = true,
  showTravel = false,
  showDate = false,
}: {
  visit: Visit;
  showProvider?: boolean;
  showTravel?: boolean;
  showDate?: boolean;
}) {
  const router = useRouter();
  const l = useLookups();
  const patient = l.patient(visit.patientId);
  const provider = l.provider(visit.providerId);
  const type = l.typeOfProvider(visit.providerId);
  const vt = l.visitType(visit.visitTypeId);
  return (
    <View>
      {showTravel && visit.travelMinutes > 0 ? (
        <Text style={styles.travel}>
          ↓ {formatMinutes(visit.travelMinutes)} drive · {visit.travelMiles} mi{visit.travelEstimated ? ' (estimate)' : ''}
        </Text>
      ) : null}
      <Pressable
        onPress={() => router.push(`/visit/${visit.id}`)}
        style={({ pressed }) => [styles.row, { borderLeftColor: type?.color ?? colors.primary }, pressed && { opacity: 0.8 }]}
      >
        <View style={{ width: showDate ? 96 : 78 }}>
          {showDate ? <Text style={styles.sub}>{formatDate(datePart(visit.start), { weekday: true })}</Text> : null}
          <Text style={styles.time}>{formatTime(visit.start)}</Text>
          {!showDate ? <Text style={styles.sub}>{formatTime(addMinutes(visit.start, visit.durationMinutes))}</Text> : null}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{patient?.name ?? 'Unknown patient'}</Text>
          <Text style={styles.sub}>
            {vt?.name ?? 'Visit'}
            {showProvider && provider ? ` · ${provider.name}${type ? ` (${type.abbreviation})` : ''}` : ''}
          </Text>
          {!showProvider && patient ? <Text style={styles.sub}>{patient.location.address}</Text> : null}
        </View>
        <Badge text={STATUS_LABEL[visit.status]} tone={STATUS_TONE[visit.status]} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    padding: 12,
    marginBottom: 8,
  },
  time: { fontSize: 14, fontWeight: '700', color: colors.text },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  sub: { fontSize: 13, color: colors.muted },
  travel: { fontSize: 12, color: colors.muted, marginLeft: 12, marginBottom: 6 },
});
