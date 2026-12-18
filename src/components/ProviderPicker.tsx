import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { estimatedVisitPay } from '../lib/pay';
import { conflictsFor, suggestProviders, type Suggestion } from '../lib/scheduling';
import { usePractice, useStore } from '../lib/store';
import type { ID, Patient, PreferredWindow, VisitType } from '../lib/types';
import { addDays, formatDate, formatMinutes, formatMoney, formatTime, hhmmToMinutes, minutesToHhmm, today } from '../lib/util';
import { Badge, Body, Button, Card, Chips, Field, Muted, Notice, NumberField, Row, Toggle, colors } from './ui';

export interface BookInput {
  providerId: ID;
  start: string;
  durationMinutes: number;
  overrideReason?: string;
  /** Visits to move back to the inbox to make room (urgent requests). */
  bumpVisitIds?: ID[];
}

export function ProviderPicker({
  patient,
  visitType,
  initialDate,
  initialWindow,
  excludeVisitId,
  bookLabel = 'Book visit',
  urgent = false,
  onBook,
}: {
  patient: Patient;
  visitType: VisitType;
  initialDate: string;
  initialWindow: PreferredWindow;
  excludeVisitId?: ID;
  bookLabel?: string;
  /** Urgent: sort by soonest arrival and allow moving overlapping routine visits. */
  urgent?: boolean;
  onBook: (input: BookInput) => void;
}) {
  const { db } = useStore();
  const practice = usePractice();
  const [date, setDate] = useState(initialDate < today() ? today() : initialDate);
  const [window, setWindow] = useState<PreferredWindow>(initialWindow);
  // undefined = visit type default, '' = any specialty, other = chosen specialty
  const [specialty, setSpecialty] = useState<string | undefined>(undefined);
  const [showAll, setShowAll] = useState(false);
  const [selected, setSelected] = useState<ID | null>(null);

  const required = specialty === undefined ? visitType.specialty : specialty;
  // Specialties used only by non-medical help stay out of the list while non-medical help is off.
  const practiceVisitTypes = db.visitTypes.filter((v) => v.practiceId === practice.id);
  const nonMedicalOnly = new Set(
    practiceVisitTypes
      .filter((v) => v.category === 'non_medical')
      .map((v) => v.specialty)
      .filter((sp) => sp && !practiceVisitTypes.some((v) => v.category !== 'non_medical' && v.specialty === sp)),
  );
  const suggestions = useMemo(
    () =>
      suggestProviders(db, practice.id, visitType, patient.location, {
        date,
        window,
        requiredSpecialty: required,
        excludeVisitId,
      }),
    [db, practice.id, visitType, patient.location, date, window, required, excludeVisitId],
  );
  const sorted = urgent
    ? suggestions.slice().sort((a, b) => {
        const rank = (s: Suggestion) => (s.eligibility.eligible ? 0 : 2) + (s.slot ? 0 : 1);
        if (rank(a) !== rank(b)) return rank(a) - rank(b);
        if (a.slot && b.slot) return a.slot.start.localeCompare(b.slot.start) || a.slot.travelInMinutes - b.slot.travelInMinutes;
        return 0;
      })
    : suggestions;
  const eligible = sorted.filter((s) => s.eligibility.eligible);
  const shown = showAll ? sorted : eligible;
  const specialtyOverridden = specialty !== undefined && specialty !== visitType.specialty;

  return (
    <View>
      <Card>
        <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <Button title="" icon="chevron-back" kind="secondary" small onPress={() => setDate(addDays(date, -1))} disabled={date <= today()} />
          <View style={{ alignItems: 'center' }}>
            <Body bold>{formatDate(date, { weekday: true, year: true })}</Body>
            <Muted>Earliest date to look from</Muted>
          </View>
          <Button title="" icon="chevron-forward" kind="secondary" small onPress={() => setDate(addDays(date, 1))} />
        </Row>
        <Chips
          label="Time of day"
          options={[
            { value: 'any', label: 'Any time' },
            { value: 'morning', label: 'Morning' },
            { value: 'afternoon', label: 'Afternoon' },
          ]}
          value={window}
          onChange={setWindow}
        />
        <Chips
          label={`Specialty${visitType.specialty ? ` (default: ${visitType.specialty})` : ''}`}
          options={[
            ...(visitType.specialty ? [{ value: visitType.specialty, label: visitType.specialty }] : []),
            { value: '__any', label: 'Any specialty' },
            ...practice.specialties.filter((s) => s !== visitType.specialty && (practice.allowNonMedical || !nonMedicalOnly.has(s))).map((s) => ({ value: s, label: s })),
          ]}
          value={required === '' ? '__any' : required}
          onChange={(v: string) => setSpecialty(v === '__any' ? '' : v === visitType.specialty ? undefined : v)}
        />
        {specialtyOverridden ? <Notice tone="warn" text="You're overriding the visit type's default specialty for this booking." /> : null}
        <Toggle
          label="Show providers who don't match"
          hint="Lets you book someone outside the usual rules, with a reason."
          value={showAll}
          onChange={setShowAll}
        />
      </Card>

      <Muted style={{ marginBottom: 8 }}>
        {eligible.length} matching provider{eligible.length === 1 ? '' : 's'}.{' '}
        {urgent
          ? 'Urgent: sorted by who can get there soonest. To fit someone in today, open a provider, type a time and move the visits that overlap.'
          : 'Sorted by earliest day, then least extra driving.'}
      </Muted>
      {shown.length ? (
        shown.map((s) => (
          <SuggestionCard
            key={s.provider.id}
            s={s}
            selected={selected === s.provider.id}
            onSelect={() => setSelected(selected === s.provider.id ? null : s.provider.id)}
            forceReason={specialtyOverridden}
            bookLabel={bookLabel}
            excludeVisitId={excludeVisitId}
            urgent={urgent}
            onBook={onBook}
          />
        ))
      ) : (
        <Card>
          <Notice
            tone="warn"
            text={
              suggestions.length
                ? 'No provider matches this visit type. Turn on "Show providers who don\'t match" or check the visit type and provider setup.'
                : 'No providers set up yet. Add providers in Setup.'
            }
          />
        </Card>
      )}
    </View>
  );
}

function SuggestionCard({
  s,
  selected,
  onSelect,
  forceReason,
  bookLabel,
  excludeVisitId,
  urgent,
  onBook,
}: {
  s: Suggestion;
  selected: boolean;
  onSelect: () => void;
  forceReason: boolean;
  bookLabel: string;
  excludeVisitId?: ID;
  urgent?: boolean;
  onBook: (input: BookInput) => void;
}) {
  const { db } = useStore();
  const [bump, setBump] = useState(false);
  const [time, setTime] = useState(s.slot ? minutesToHhmm(s.slot.startMinutes) : '09:00');
  const [duration, setDuration] = useState<number | undefined>(s.duration);
  const [reason, setReason] = useState('');
  const date = s.slot?.date ?? '';
  const [bookDate, setBookDate] = useState(date);

  React.useEffect(() => {
    if (s.slot) {
      setTime(minutesToHhmm(s.slot.startMinutes));
      setBookDate(s.slot.date);
    }
  }, [s.slot?.start]); // eslint-disable-line react-hooks/exhaustive-deps

  const needsReason = !s.eligibility.eligible || forceReason;
  const validTime = /^\d{1,2}:\d{2}$/.test(time) && hhmmToMinutes(time) < 24 * 60;
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(bookDate);
  const start = validTime && validDate ? `${bookDate}T${minutesToHhmm(hhmmToMinutes(time))}` : '';
  const conflicts = start && duration ? conflictsFor(db, s.provider.id, start, duration, excludeVisitId) : [];
  const pay = s.type && duration ? estimatedVisitPay({ durationMinutes: duration, travelMinutes: s.slot?.travelInMinutes ?? 0 }, s.provider, s.type) : 0;

  return (
    <Card style={selected ? { borderColor: colors.primary, borderWidth: 2 } : undefined}>
      <Pressable onPress={onSelect} style={{ flexDirection: 'row', alignItems: 'flex-start' }} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Row wrap style={{ gap: 6 }}>
            <Body bold>{s.provider.name}</Body>
            {s.type ? <Badge text={s.type.abbreviation} color={s.type.color} /> : null}
            {!s.eligibility.eligible ? <Badge text="Doesn't match" tone="warn" /> : null}
          </Row>
          <Muted>{s.provider.specialties.join(', ') || 'No specialties'}</Muted>
          {s.eligibility.issues.length ? <Text style={{ color: colors.warn, fontSize: 13, marginTop: 2 }}>{s.eligibility.issues.join(' · ')}</Text> : null}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          {s.slot ? (
            <>
              <Body bold>
                {formatDate(s.slot.date, { weekday: true })} {formatTime(s.slot.start)}
              </Body>
              <Muted>
                {formatMinutes(s.slot.travelInMinutes)} drive · +{formatMinutes(s.slot.addedTravelMinutes)} to day
                {s.slot.estimated ? ' (est.)' : ''}
              </Muted>
            </>
          ) : (
            <Muted>{s.reason ?? 'No open time this week'}</Muted>
          )}
          {s.type ? <Muted>Pay ≈ {formatMoney(pay)}</Muted> : null}
        </View>
      </Pressable>

      {selected ? (
        <View style={{ marginTop: 12 }}>
          <Row wrap style={{ gap: 10 }}>
            <Field label="Date" value={bookDate} onChangeText={setBookDate} placeholder="YYYY-MM-DD" style={{ flex: 1, minWidth: 130 }} />
            <Field label="Start time (24h)" value={time} onChangeText={setTime} placeholder="09:30" style={{ flex: 1, minWidth: 110 }} />
            <NumberField label="Minutes" value={duration} onChange={setDuration} style={{ flex: 1, minWidth: 90 }} />
          </Row>
          {conflicts.length ? <Notice tone="danger" text={`Overlaps ${conflicts.length} other visit${conflicts.length > 1 ? 's' : ''} for ${s.provider.name}.`} /> : null}
          {urgent && conflicts.length ? (
            <View style={{ marginBottom: 8 }}>
              {conflicts.map((c) => {
                const p = db.patients.find((x) => x.id === c.patientId);
                const vt = db.visitTypes.find((x) => x.id === c.visitTypeId);
                return (
                  <Muted key={c.id}>
                    · {formatTime(c.start)} {p?.name ?? 'Patient'}, {vt?.name ?? 'visit'}
                  </Muted>
                );
              })}
              <Toggle
                label="Move these visits back to the inbox"
                hint="Each one is cancelled and goes back to Requests to rebook. Call those patients; their status page says the office will call."
                value={bump}
                onChange={setBump}
              />
            </View>
          ) : null}
          {needsReason ? (
            <Field label="Reason for override (required)" value={reason} onChangeText={setReason} placeholder="e.g. Patient asked for this provider" />
          ) : null}
          <Button
            title={bookLabel}
            icon="checkmark"
            disabled={!start || !duration || (needsReason && !reason.trim())}
            onPress={() =>
              onBook({
                providerId: s.provider.id,
                start,
                durationMinutes: duration!,
                overrideReason: needsReason ? reason.trim() : undefined,
                bumpVisitIds: urgent && bump ? conflicts.map((c) => c.id) : undefined,
              })
            }
          />
        </View>
      ) : null}
    </Card>
  );
}
