import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Linking, ScrollView, Switch, View } from 'react-native';
import { FButton, FCard, FText, ScaleContext, useScale } from '../../../components/family';
import { colors } from '../../../components/ui';
import { familyStatus, type FamilyStage } from '../../../lib/requests';
import { useStore } from '../../../lib/store';
import { datePart, formatDate, formatTime } from '../../../lib/util';

const STEPS: { stage: FamilyStage; label: string }[] = [
  { stage: 'received', label: 'Received' },
  { stage: 'scheduled', label: 'Scheduled' },
  { stage: 'on_the_way', label: 'On the way' },
  { stage: 'arrived', label: 'Arrived' },
  { stage: 'completed', label: 'Done' },
];

export default function FamilyStatusPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { db } = useStore();
  const [big, setBig] = useState(false);
  const request = db.requests.find((r) => r.id === id);
  const practice = request ? db.practices.find((p) => p.id === request.practiceId) : undefined;

  if (!request || !practice) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <Stack.Screen options={{ title: 'Visit status' }} />
        <FText bold size={20}>We couldn't find this request.</FText>
        <FText muted>The link may be from another device. Call the office if you need help.</FText>
      </ScrollView>
    );
  }
  const visit = request.visitId ? db.visits.find((v) => v.id === request.visitId) : undefined;
  const provider = visit ? db.providers.find((p) => p.id === visit.providerId) : undefined;
  const patient = db.patients.find((p) => p.id === request.patientId);
  const rq = request.requester;
  const restricted = !!rq && (rq.relation === 'family' || rq.relation === 'caregiver') && !rq.patientPermission;
  const st = familyStatus(practice, request, visit, provider?.name);
  const stage = restricted ? 'received' : st.stage;
  const stepIndex = STEPS.findIndex((s) => s.stage === stage);
  const call = () => Linking.openURL(`tel:${practice.phone.replace(/[^\d+]/g, '')}`).catch(() => {});

  return (
    <ScaleContext.Provider value={big ? 1.3 : 1}>
      <Stack.Screen options={{ title: 'Visit status' }} />
      <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: 48, maxWidth: 620, alignSelf: 'center', width: '100%' }}>
        <FText bold size={22}>{practice.name}</FText>
        <FText muted style={{ marginBottom: 10 }}>
          Home visit for {patient ? patient.name.split(' ')[0] : 'the patient'}
          {rq && rq.relation !== 'patient' && rq.name ? ` · requested by ${rq.name.split(' ')[0]}` : ''}
        </FText>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <FText bold>Larger text</FText>
          <Switch value={big} onValueChange={setBig} trackColor={{ true: colors.primary, false: '#cbd5e1' }} accessibilityLabel="Larger text" />
        </View>

        <FCard>
          <FText bold size={24}>{restricted ? 'Request received' : st.headline}</FText>
          <FText muted style={{ marginTop: 4 }}>
            {restricted
              ? "The office is confirming with the patient that you may see visit details. You'll see the time and the provider here once that's done."
              : st.detail}
          </FText>
          {st.stage !== 'cancelled' && st.stage !== 'missed' ? <Steps index={stepIndex} /> : null}
          {!restricted && visit && st.stage === 'scheduled' ? (
            <FText style={{ marginTop: 8 }}>
              {formatDate(datePart(visit.start), { weekday: true })}, {formatTime(visit.start)}
            </FText>
          ) : null}
          {!restricted && rq?.notifyOnArrival ? <FText muted size={14} style={{ marginTop: 8 }}>You'll also get a {rq.contactPreference === 'email' ? 'email' : rq.contactPreference === 'text' ? 'text' : 'call or text'} when the provider is on the way and when they arrive.</FText> : null}
        </FCard>

        <FCard>
          <FText bold size={18}>Questions or changes?</FText>
          <FText muted style={{ marginBottom: 6 }}>Call the office. Someone will help you.</FText>
          <FButton title={`Call ${practice.phone}`} onPress={call} />
          <FText size={15} style={{ color: colors.danger, marginTop: 6 }}>For a medical emergency, call 911.</FText>
        </FCard>

        {!restricted && request.timeline?.length ? (
          <FCard>
            <FText bold size={18} style={{ marginBottom: 6 }}>Updates</FText>
            {request.timeline
              .slice()
              .reverse()
              .map((e, i) => (
                <FText key={i} size={15} style={{ marginBottom: 4 }}>
                  {new Date(e.at).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}: {e.label}
                </FText>
              ))}
          </FCard>
        ) : null}
        <FText muted size={13}>Demo page with made-up details. In the live version only the patient and the people they approve can open it.</FText>
        {db.session.userId ? <FButton title="Back to the office view" kind="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
      </ScrollView>
    </ScaleContext.Provider>
  );
}

function Steps({ index }: { index: number }) {
  const k = useScale();
  return (
    <View style={{ flexDirection: 'row', marginTop: 16 }}>
      {STEPS.map((s, i) => {
        const done = i <= index;
        return (
          <View key={s.stage} style={{ flex: 1, alignItems: 'center' }}>
            <View style={{ height: 6, alignSelf: 'stretch', backgroundColor: done ? colors.primary : '#e2e8f0', borderRadius: 3, marginHorizontal: 2 }} />
            <FText size={12} bold={i === index} muted={!done} style={{ marginTop: 6 * k, textAlign: 'center' }}>
              {s.label}
            </FText>
          </View>
        );
      })}
    </View>
  );
}
