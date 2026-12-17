import { Stack } from 'expo-router';
import React, { useState } from 'react';
import { Badge, Button, Card, Chips, Field, H2, ListItem, Muted, Notice, Row, Screen } from '../../components/ui';
import { ensureProviderUser } from '../../lib/actions';
import { useSession, usePractice, usePracticeRecords, useStore } from '../../lib/store';
import type { Role } from '../../lib/types';
import { newId } from '../../lib/util';

const ROLE_LABEL: Record<Role, string> = { admin: 'Office admin', scheduler: 'Scheduler', provider: 'Provider' };

export default function Team() {
  const practice = usePractice();
  const { user } = useSession();
  const { upsert, remove, transact, signIn } = useStore();
  const users = usePracticeRecords('users');
  const providers = usePracticeRecords('providers');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'admin' | 'scheduler'>('scheduler');
  const staff = users.filter((u) => u.role !== 'provider');
  const withoutLogin = providers.filter((p) => p.active && !users.some((u) => u.providerId === p.id));

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Team and sign-ins' }} />
      <Notice text="Prototype: sign-in has no password yet. Anyone on this device can switch users from the start screen." />
      <H2>Office staff</H2>
      <Card>
        {staff.map((u) => (
          <ListItem
            key={u.id}
            title={u.name}
            subtitle={`${ROLE_LABEL[u.role]}${u.email ? ` · ${u.email}` : ''}`}
            right={
              u.id === user?.id ? (
                <Badge text="You" tone="primary" />
              ) : (
                <Button title="Remove" small kind="ghost" onPress={() => remove('users', u.id)} />
              )
            }
          />
        ))}
        <Row wrap style={{ gap: 10, marginTop: 12 }}>
          <Field label="Name" value={name} onChangeText={setName} style={{ flex: 1, minWidth: 160 }} />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" style={{ flex: 1, minWidth: 160 }} />
        </Row>
        <Chips options={[{ value: 'scheduler', label: 'Scheduler' }, { value: 'admin', label: 'Office admin' }]} value={role} onChange={setRole} />
        <Button
          title="Add staff member"
          icon="person-add-outline"
          disabled={!name.trim()}
          onPress={() => {
            upsert('users', { id: newId('usr_'), practiceId: practice.id, name: name.trim(), email: email.trim(), role });
            setName('');
            setEmail('');
          }}
          style={{ alignSelf: 'flex-start' }}
        />
      </Card>

      <H2>Provider app access</H2>
      <Card>
        <Muted style={{ marginBottom: 8 }}>Providers see their own day, route, and earnings on their phone.</Muted>
        {users
          .filter((u) => u.role === 'provider')
          .map((u) => (
            <ListItem
              key={u.id}
              title={u.name}
              subtitle="Has provider app access"
              right={<Button title="Preview as" small kind="secondary" onPress={() => signIn(u.id)} />}
            />
          ))}
        {withoutLogin.map((p) => (
          <ListItem
            key={p.id}
            title={p.name}
            subtitle="No access yet"
            right={<Button title="Give access" small kind="secondary" onPress={() => transact((d) => ensureProviderUser(d, p.id).db)} />}
          />
        ))}
        {!providers.length ? <Muted>Add providers in Setup first.</Muted> : null}
      </Card>
    </Screen>
  );
}
