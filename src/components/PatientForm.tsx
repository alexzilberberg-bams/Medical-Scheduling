import React from 'react';
import { View } from 'react-native';
import type { Patient } from '../lib/types';
import { LocationField } from './LocationField';
import { Field, Row } from './ui';

export function PatientForm({ value, onChange }: { value: Patient; onChange: (p: Patient) => void }) {
  const set = <K extends keyof Patient>(k: K) => (v: Patient[K]) => onChange({ ...value, [k]: v });
  return (
    <View>
      <Field label="Patient name" value={value.name} onChangeText={set('name')} />
      <Row wrap style={{ gap: 10 }}>
        <Field label="Phone" value={value.phone} onChangeText={set('phone')} keyboardType="phone-pad" style={{ flex: 1, minWidth: 160 }} />
        <Field label="Email" value={value.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" style={{ flex: 1, minWidth: 160 }} />
        <Field label="Date of birth" value={value.dateOfBirth} onChangeText={set('dateOfBirth')} placeholder="YYYY-MM-DD" style={{ flex: 1, minWidth: 140 }} />
      </Row>
      <LocationField label="Home address (where the visit happens)" value={value.location} onChange={set('location')} />
      <Field label="Access notes" value={value.notes} onChangeText={set('notes')} placeholder="Gate code, parking, pets…" multiline />
    </View>
  );
}
