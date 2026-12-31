import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Body, Button, Card, Field, H1, H2, ListItem, Muted, Notice, Row, Screen, Spacer, colors } from '../components/ui';
import { createPractice } from '../lib/actions';
import { useStore } from '../lib/store';

const ROLE_LABEL = { admin: 'Office admin', scheduler: 'Scheduler', provider: 'Provider' } as const;

export default function Welcome() {
  const { db, transact, loadDemo, loadGroupDemo, signIn } = useStore();
  const router = useRouter();
  const [mode, setMode] = useState<'home' | 'create'>('home');
  const [form, setForm] = useState({ practiceName: '', adminName: '', email: '', phone: '', address: '' });
  const [error, setError] = useState('');

  const set = (k: keyof typeof form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    if (!form.practiceName.trim() || !form.adminName.trim()) {
      setError('Practice name and your name are required.');
      return;
    }
    transact((d) => createPractice(d, form));
  };

  return (
    <Screen>
      <View style={{ maxWidth: 520, width: '100%', alignSelf: 'center', paddingTop: 32 }}>
        <Row style={{ marginBottom: 8 }}>
          <View style={{ backgroundColor: colors.primary, borderRadius: 12, padding: 10, marginRight: 12 }}>
            <Ionicons name="medkit" size={26} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <H1>Home Visit Scheduler</H1>
            <Muted>Every home visit request handled: an owner, a due time, and a status the patient and family can see.</Muted>
          </View>
        </Row>
        <Spacer h={16} />

        {mode === 'home' ? (
          <>
            <Card>
              <Body bold>Weekly plan for a large specialty group</Body>
              <Muted style={{ marginTop: 4, marginBottom: 12 }}>
                One screen with the patients due back, the staff time they need and who to invite. The sample cardiology group has 10 physicians and 8 PAs and NPs. All patients and numbers are made up.
              </Muted>
              <Button title="Open weekly plan demo" icon="clipboard-outline" onPress={() => loadGroupDemo()} />
            </Card>
            <Card>
              <Body bold>Home visits: explore the demo practice</Body>
              <Muted style={{ marginTop: 4, marginBottom: 12 }}>
                A sample home health agency with providers, visit types, a schedule and open requests, including family requests, an urgent visit and a repeating wound care series.
              </Muted>
              <Button title="Open demo" icon="play" onPress={() => loadDemo()} />
            </Card>
            <Card>
              <Body bold>See what patients and families see</Body>
              <Muted style={{ marginTop: 4, marginBottom: 12 }}>
                The request form for a patient, a family member in another state, or a caregiver, with larger text and a call-the-office option, and the status page that shows when the provider is on the way and arrives.
              </Muted>
              <Button
                title="Open the family request form"
                kind="secondary"
                icon="people-outline"
                onPress={() => {
                  if (!db.practices.some((p) => !p.weeklyPlan)) loadDemo(false);
                  router.push('/family');
                }}
              />
            </Card>
            <Card>
              <Body bold>Set up your practice</Body>
              <Muted style={{ marginTop: 4, marginBottom: 12 }}>
                Start empty and add your own provider types, rates, visit types and team.
              </Muted>
              <Button title="Create a practice" kind="secondary" icon="add" onPress={() => setMode('create')} />
            </Card>

            {db.users.length ? (
              <>
                <H2>Sign in as</H2>
                <Card>
                  {db.practices.map((p) => (
                    <View key={p.id}>
                      <Text style={{ fontWeight: '700', marginTop: 6, color: colors.text }}>{p.name}</Text>
                      {db.users
                        .filter((u) => u.practiceId === p.id)
                        .map((u) => (
                          <ListItem key={u.id} title={u.name} subtitle={ROLE_LABEL[u.role]} onPress={() => signIn(u.id)} />
                        ))}
                    </View>
                  ))}
                </Card>
              </>
            ) : null}
            <Muted style={{ textAlign: 'center', marginTop: 8 }}>
              Prototype: data is saved on this device only and sign-in has no password yet.
            </Muted>
          </>
        ) : (
          <Card>
            <H2 style={{ marginTop: 0 }}>Create your practice</H2>
            {error ? <Notice tone="danger" text={error} /> : null}
            <Field label="Practice name" value={form.practiceName} onChangeText={set('practiceName')} placeholder="e.g. Lakeside Home Care" />
            <Field label="Your name" value={form.adminName} onChangeText={set('adminName')} />
            <Field label="Email" value={form.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
            <Field label="Office phone" value={form.phone} onChangeText={set('phone')} keyboardType="phone-pad" />
            <Field label="Office address" value={form.address} onChangeText={set('address')} />
            <Row style={{ gap: 10 }}>
              <Button title="Create practice" onPress={submit} />
              <Button title="Back" kind="ghost" onPress={() => setMode('home')} />
            </Row>
          </Card>
        )}
      </View>
    </Screen>
  );
}
