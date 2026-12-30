import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Badge, Button, Card, H2, ListItem, Muted, Row, Screen } from '../../components/ui';
import { useSession, usePracticeRecords, useStore } from '../../lib/store';
import { formatMoney } from '../../lib/util';

function Section({ title, hint, onAdd, children }: { title: string; hint?: string; onAdd?: () => void; children: React.ReactNode }) {
  return (
    <View>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <H2>{title}</H2>
        </View>
        {onAdd ? <Button title="Add" icon="add" small kind="secondary" onPress={onAdd} style={{ marginBottom: 8 }} /> : null}
      </Row>
      {hint ? <Muted style={{ marginBottom: 8 }}>{hint}</Muted> : null}
      <Card>{children}</Card>
    </View>
  );
}

export default function Setup() {
  const router = useRouter();
  const { practice, user } = useSession();
  const { signOut, resetAll, loadDemo } = useStore();
  const types = usePracticeRecords('providerTypes');
  const providers = usePracticeRecords('providers');
  const visitTypes = usePracticeRecords('visitTypes');
  const patients = usePracticeRecords('patients');
  const [confirmReset, setConfirmReset] = useState(false);
  if (!practice) return null;

  return (
    <Screen>
      <Section title="Practice">
        <ListItem
          title={practice.name}
          subtitle={`${practice.specialties.length} specialties · ${practice.qualifications.length} qualifications · reminders · invoice numbering`}
          onPress={() => router.push('/setup/practice')}
        />
        <ListItem title="Team and sign-ins" subtitle="Office staff and provider app access" onPress={() => router.push('/setup/team')} />
        <ListItem title="Patient and family request form" subtitle="What patients, family and caregivers see when they ask for a visit" onPress={() => router.push('/family')} />
      </Section>

      <Section
        title="Provider types"
        hint="Each type has its own pay rate, visit length and travel allowance, e.g. Physician, Nurse, Medical Assistant."
        onAdd={() => router.push('/setup/provider-type/new')}
      >
        {types.length ? (
          types.map((t) => (
            <ListItem
              key={t.id}
              color={t.color}
              title={`${t.name} (${t.abbreviation})`}
              subtitle={`${formatMoney(t.rate)} ${t.payBasis === 'per_visit' ? 'per visit' : 'per hour'} · ${t.defaultVisitMinutes} min visits · ${formatMoney(t.travel.mileageRate)}/mi${t.travel.flatPerVisit ? ` · ${formatMoney(t.travel.flatPerVisit)} per visit allowance` : ''}${t.travel.payTravelTime ? ' · paid travel time' : ''}`}
              onPress={() => router.push(`/setup/provider-type/${t.id}`)}
            />
          ))
        ) : (
          <Muted>Add your first provider type to get started.</Muted>
        )}
      </Section>

      <Section title="Providers" hint="The people who go on visits: specialty, qualifications, hours and home base." onAdd={() => router.push('/setup/provider/new')}>
        {providers.length ? (
          providers
            .slice()
            .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
            .map((p) => {
              const t = types.find((x) => x.id === p.providerTypeId);
              return (
                <ListItem
                  key={p.id}
                  color={t?.color}
                  title={p.name}
                  subtitle={`${t?.name ?? 'No type'} · ${p.specialties.join(', ') || 'no specialty'}`}
                  right={!p.active ? <Badge text="Inactive" /> : undefined}
                  onPress={() => router.push(`/setup/provider/${p.id}`)}
                />
              );
            })
        ) : (
          <Muted>{types.length ? 'Add the providers on your team.' : 'Add a provider type first.'}</Muted>
        )}
      </Section>

      <Section
        title="Visit types"
        hint="Map each visit type to a default specialty and the provider types allowed. Follow-ups can go to different types than the first visit. Schedulers can override per booking."
        onAdd={() => router.push('/setup/visit-type/new')}
      >
        {visitTypes.length ? (
          visitTypes.filter((v) => practice.allowNonMedical || v.category !== 'non_medical').map((v) => (
            <ListItem
              key={v.id}
              title={v.category === 'non_medical' ? `${v.name} (non-medical)` : v.name}
              subtitle={`${v.specialty || 'Any specialty'} · ${v.providerTypeIds.map((id) => types.find((t) => t.id === id)?.abbreviation).filter(Boolean).join(', ') || 'any provider type'}${v.followUp ? ` · follow-ups: ${v.followUp.providerTypeIds.map((id) => types.find((t) => t.id === id)?.abbreviation).filter(Boolean).join(', ') || 'any provider type'}` : ''}${v.requiredQualifications.length ? ` · needs ${v.requiredQualifications.join(', ')}` : ''}`}
              onPress={() => router.push(`/setup/visit-type/${v.id}`)}
            />
          ))
        ) : (
          <Muted>Add the kinds of visits you offer.</Muted>
        )}
      </Section>

      <Section title="Patients" onAdd={() => router.push('/setup/patient/new')}>
        <ListItem title={`${patients.length} patient${patients.length === 1 ? '' : 's'}`} subtitle="View and edit addresses and contact details" onPress={() => router.push('/setup/patients')} />
      </Section>

      <H2>Account</H2>
      <Card>
        <Muted style={{ marginBottom: 10 }}>
          Signed in as {user?.name}. Prototype data is stored on this device only.
        </Muted>
        <Row wrap style={{ gap: 8 }}>
          <Button title="Sign out" kind="secondary" icon="log-out-outline" onPress={signOut} />
          {practice.id.startsWith('demo') ? <Button title="Reset demo data" kind="secondary" icon="refresh" onPress={() => loadDemo()} /> : null}
          {confirmReset ? (
            <>
              <Button title="Yes, erase everything" kind="danger" onPress={resetAll} />
              <Button title="Keep" kind="ghost" onPress={() => setConfirmReset(false)} />
            </>
          ) : (
            <Button title="Erase all data on this device" kind="danger" icon="trash-outline" onPress={() => setConfirmReset(true)} />
          )}
        </Row>
      </Card>
    </Screen>
  );
}
