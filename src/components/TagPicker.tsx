import React, { useState } from 'react';
import { View } from 'react-native';
import { usePractice, useStore } from '../lib/store';
import { Button, Chips, Field, Row } from './ui';

/**
 * Multi-select for the practice's specialties or qualifications, with a way
 * to add a new one to the practice list on the spot.
 */
export function TagPicker({
  label,
  kind,
  value,
  onChange,
  single,
  allowNone,
}: {
  label: string;
  kind: 'specialties' | 'qualifications';
  value: string[];
  onChange: (v: string[]) => void;
  single?: boolean;
  allowNone?: string;
}) {
  const practice = usePractice();
  const { upsert } = useStore();
  const [draft, setDraft] = useState('');
  const options = practice[kind].map((s) => ({ value: s, label: s }));

  const add = () => {
    const name = draft.trim();
    if (!name) return;
    if (!practice[kind].includes(name)) upsert('practices', { ...practice, [kind]: [...practice[kind], name] });
    onChange(single ? [name] : Array.from(new Set([...value, name])));
    setDraft('');
  };

  return (
    <View>
      {single ? (
        <Chips
          label={label}
          options={allowNone ? [{ value: '', label: allowNone }, ...options] : options}
          value={value[0] ?? ''}
          onChange={(v: string) => onChange(v ? [v] : [])}
        />
      ) : (
        <Chips label={label} options={options} value={value} onChange={onChange} multi />
      )}
      <Row style={{ gap: 8, marginTop: -6, marginBottom: 6 }}>
        <Field label="" value={draft} onChangeText={setDraft} placeholder={`Add a new ${kind === 'specialties' ? 'specialty' : 'qualification'}`} style={{ flex: 1, marginBottom: 0 }} onSubmitEditing={add} />
        <Button title="Add" small kind="secondary" onPress={add} disabled={!draft.trim()} style={{ marginTop: 6 }} />
      </Row>
    </View>
  );
}
