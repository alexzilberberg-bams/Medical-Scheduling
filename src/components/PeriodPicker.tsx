import React from 'react';
import { View } from 'react-native';
import type { LocalDate } from '../lib/types';
import { addDays, endOfMonth, formatDate, startOfMonth, startOfWeek, today } from '../lib/util';
import { Chips, Muted } from './ui';

export type PeriodKey = 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'last_30';

export function periodRange(key: PeriodKey): { start: LocalDate; end: LocalDate } {
  const t = today();
  switch (key) {
    case 'this_week': {
      const s = startOfWeek(t);
      return { start: s, end: addDays(s, 6) };
    }
    case 'last_week': {
      const s = addDays(startOfWeek(t), -7);
      return { start: s, end: addDays(s, 6) };
    }
    case 'this_month':
      return { start: startOfMonth(t), end: endOfMonth(t) };
    case 'last_month': {
      const prev = addDays(startOfMonth(t), -1);
      return { start: startOfMonth(prev), end: endOfMonth(prev) };
    }
    case 'last_30':
      return { start: addDays(t, -29), end: t };
  }
}

export function PeriodPicker({ value, onChange }: { value: PeriodKey; onChange: (k: PeriodKey) => void }) {
  const { start, end } = periodRange(value);
  return (
    <View>
      <Chips<PeriodKey>
        options={[
          { value: 'this_week', label: 'This week' },
          { value: 'last_week', label: 'Last week' },
          { value: 'this_month', label: 'This month' },
          { value: 'last_month', label: 'Last month' },
          { value: 'last_30', label: 'Last 30 days' },
        ]}
        value={value}
        onChange={onChange}
      />
      <Muted style={{ marginTop: -6, marginBottom: 10 }}>
        {formatDate(start, { weekday: true })} – {formatDate(end, { weekday: true, year: true })}
      </Muted>
    </View>
  );
}
