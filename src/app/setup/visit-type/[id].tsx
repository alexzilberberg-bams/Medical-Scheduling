import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { TagPicker } from '../../../components/TagPicker';
import { Button, Card, Chips, Field, H2, Muted, Notice, NumberField, Row, Screen, Toggle } from '../../../components/ui';
import { checkEligibility } from '../../../lib/scheduling';
import { rulesFor } from '../../../lib/stages';
import { usePractice, usePracticeRecords, useStore } from '../../../lib/store';
import type { VisitType } from '../../../lib/types';
import { newId } from '../../../lib/util';

export default function VisitTypeEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const practice = usePractice();
  const { upsert, remove } = useStore();
  const visitTypes = usePracticeRecords('visitTypes');
  const types = usePracticeRecords('providerTypes');
  const providers = usePracticeRecords('providers');
  const visits = usePracticeRecords('visits');
  const requests = usePracticeRecords('requests');
  const existing = visitTypes.find((v) => v.id === id);
  const [v, setV] = useState<VisitType>(
    existing ?? {
      id: newId('vt_'),
      practiceId: practice.id,
      name: '',
      specialty: '',
      providerTypeIds: [],
      requiredQualifications: [],
      description: '',
    },
  );
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = <K extends keyof VisitType>(k: K, val: VisitType[K]) => setV((x) => ({ ...x, [k]: val }));
  const inUse = visits.some((x) => x.visitTypeId === v.id) || requests.some((x) => x.visitTypeId === v.id);
  const matching = providers.filter((p) => p.active && checkEligibility(p, v, types).eligible);

  const followMatching = v.followUp ? providers.filter((p) => p.active && checkEligibility(p, rulesFor(v, 'follow_up'), types).eligible) : [];

  const save = () => {
    if (!v.name.trim()) return setError('Give the visit type a name.');
    upsert('visitTypes', v);
    router.back();
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: existing ? v.name || 'Visit type' : 'New visit type' }} />
      {error ? <Notice tone="danger" text={error} /> : null}
      <Card>
        <Field label="Name" value={v.name} onChangeText={(t) => set('name', t)} placeholder="e.g. Wound care" hint="Bookings from Visit Connect are matched to visit types by this name." />
        <Field label="Description" value={v.description} onChangeText={(t) => set('description', t)} multiline hint="Patients and families see this on the request form." />
        {practice.allowNonMedical || v.category === 'non_medical' ? (
          <Chips
            label="Category"
            options={[
              { value: 'medical', label: 'Medical' },
              { value: 'non_medical', label: 'Non-medical help' },
            ]}
            value={v.category ?? 'medical'}
            onChange={(c: 'medical' | 'non_medical') => set('category', c)}
          />
        ) : null}
        <NumberField
          label="Visit length (min)"
          value={v.durationMinutes}
          onChange={(n) => set('durationMinutes', n)}
          hint="Leave empty to use each provider type's default length."
        />
      </Card>

      <H2>{v.followUp ? 'Who does the first visit' : 'Who can do this visit'}</H2>
      <Card>
        <TagPicker
          label="Default specialty"
          kind="specialties"
          single
          allowNone="Any specialty"
          value={v.specialty ? [v.specialty] : []}
          onChange={(list) => set('specialty', list[0] ?? '')}
        />
        <Chips
          label="Provider types allowed (none selected = any)"
          options={types.map((t) => ({ value: t.id, label: t.name }))}
          value={v.providerTypeIds}
          onChange={(list: string[]) => set('providerTypeIds', list)}
          multi
        />
        <TagPicker label="Required qualifications" kind="qualifications" value={v.requiredQualifications} onChange={(list) => set('requiredQualifications', list)} />
        <Notice
          tone={matching.length ? 'ok' : 'warn'}
          text={
            matching.length
              ? `${matching.length} provider${matching.length === 1 ? '' : 's'} match: ${matching.map((p) => p.name).join(', ')}.`
              : 'No active provider matches these rules yet. Schedulers can still override when booking.'
          }
        />
      </Card>

      <H2>Follow-ups</H2>
      <Card>
        <Toggle
          label="Send follow-ups to different providers"
          hint="For example a physician does the first visit, then a PA, RN or MA does the follow-ups. Each provider type keeps its own pay rate."
          value={!!v.followUp}
          onChange={(on) => set('followUp', on ? { specialty: '', providerTypeIds: [] } : undefined)}
        />
        {v.followUp ? (
          <>
            <Chips
              label="Provider types for follow-ups (none selected = any)"
              options={types.map((t) => ({ value: t.id, label: t.name }))}
              value={v.followUp.providerTypeIds}
              onChange={(list: string[]) => set('followUp', { ...v.followUp!, providerTypeIds: list })}
              multi
            />
            <TagPicker
              label="Specialty for follow-ups"
              kind="specialties"
              single
              allowNone="Any specialty"
              value={v.followUp.specialty ? [v.followUp.specialty] : []}
              onChange={(list) => set('followUp', { ...v.followUp!, specialty: list[0] ?? '' })}
            />
            <Notice
              tone={followMatching.length ? 'ok' : 'warn'}
              text={
                followMatching.length
                  ? `${followMatching.length} provider${followMatching.length === 1 ? '' : 's'} match: ${followMatching.map((p) => p.name).join(', ')}.`
                  : 'No active provider matches the follow-up rules yet.'
              }
            />
          </>
        ) : null}
      </Card>

      <Row wrap style={{ gap: 10, marginTop: 8 }}>
        <Button title="Save" icon="checkmark" onPress={save} />
        <Button title="Cancel" kind="ghost" onPress={() => router.back()} />
        <View style={{ flex: 1 }} />
        {existing ? (
          inUse ? (
            <Muted style={{ alignSelf: 'center' }}>Used by visits or requests, can't delete.</Muted>
          ) : confirmDelete ? (
            <Button
              title="Yes, delete"
              kind="danger"
              onPress={() => {
                remove('visitTypes', v.id);
                router.back();
              }}
            />
          ) : (
            <Button title="Delete" kind="danger" icon="trash-outline" onPress={() => setConfirmDelete(true)} />
          )
        ) : null}
      </Row>
    </Screen>
  );
}
