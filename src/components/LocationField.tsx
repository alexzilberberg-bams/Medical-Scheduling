import React, { useState } from 'react';
import { View } from 'react-native';
import { geocodeAddress, hasCoords } from '../lib/travel';
import type { Location } from '../lib/types';
import { Button, Field, Muted, NumberField, Row } from './ui';

/**
 * Address with optional coordinates. Coordinates make travel estimates
 * accurate; without them the app uses a flat 20 minute / 8 mile estimate.
 */
export function LocationField({ label, value, onChange }: { label: string; value: Location; onChange: (l: Location) => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState(false);

  const lookup = async () => {
    setBusy(true);
    setMsg('');
    const res = await geocodeAddress(value.address);
    setBusy(false);
    if (res) {
      onChange({ ...value, ...res });
      setMsg('Found on the map.');
    } else {
      setMsg("Couldn't find that address. Enter coordinates by hand, or travel will be estimated.");
      setManual(true);
    }
  };

  return (
    <View>
      <Field
        label={label}
        value={value.address}
        onChangeText={(address) => onChange({ address })}
        placeholder="Street, city, state"
      />
      <Row wrap style={{ gap: 8, marginTop: -4, marginBottom: 8 }}>
        <Button small kind="secondary" icon="location-outline" title={busy ? 'Looking up…' : 'Find on map'} disabled={busy || !value.address.trim()} onPress={lookup} />
        <Button small kind="ghost" title={manual ? 'Hide coordinates' : 'Enter coordinates'} onPress={() => setManual(!manual)} />
      </Row>
      <Muted style={{ marginBottom: 8 }}>
        {msg ||
          (hasCoords(value)
            ? `Mapped at ${value.lat.toFixed(4)}, ${value.lng.toFixed(4)}.`
            : 'Not mapped yet: travel time will be estimated.')}
      </Muted>
      {manual ? (
        <Row style={{ gap: 10 }}>
          <NumberField label="Latitude" value={value.lat} onChange={(lat) => onChange({ ...value, lat })} style={{ flex: 1 }} />
          <NumberField label="Longitude" value={value.lng} onChange={(lng) => onChange({ ...value, lng: lng === undefined ? undefined : -Math.abs(lng) })} hint="Saved as west longitude (US)" style={{ flex: 1 }} />
        </Row>
      ) : null}
    </View>
  );
}
