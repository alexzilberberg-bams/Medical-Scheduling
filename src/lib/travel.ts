import type { Location } from './types';

// Travel estimates for the prototype. Straight-line distance is scaled by a
// road factor and converted with an average urban driving speed. A routing
// service (Google, Mapbox, OSRM) can replace estimateTravel later without
// changing callers.

const ROAD_FACTOR = 1.3;
const AVG_MPH = 28;
const PARKING_MINUTES = 5;
/** Used when an address has no coordinates yet. */
const FALLBACK = { miles: 8, minutes: 20 };

export interface TravelEstimate {
  miles: number;
  minutes: number;
  estimated: boolean; // true when coordinates were missing
}

export function hasCoords(loc?: Location): loc is Location & { lat: number; lng: number } {
  return !!loc && typeof loc.lat === 'number' && typeof loc.lng === 'number';
}

export function haversineMiles(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function estimateTravel(from?: Location, to?: Location): TravelEstimate {
  if (!hasCoords(from) || !hasCoords(to)) {
    return { ...FALLBACK, estimated: true };
  }
  const straight = haversineMiles(from, to);
  if (straight < 0.05) return { miles: 0, minutes: 0, estimated: false };
  const miles = Math.round(straight * ROAD_FACTOR * 10) / 10;
  const minutes = Math.round((miles / AVG_MPH) * 60 + PARKING_MINUTES);
  return { miles, minutes, estimated: false };
}

/**
 * Looks up coordinates for an address with OpenStreetMap's public geocoder.
 * Fine for a prototype; swap for a paid geocoder before production.
 * Returns null when the lookup fails or is blocked.
 */
export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  if (!address.trim()) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { lat: string; lon: string }[];
    if (!data.length) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  } catch {
    return null;
  }
}

export function mapsLink(loc: Location): string {
  const q = hasCoords(loc) ? `${loc.lat},${loc.lng}` : loc.address;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function directionsLink(stops: Location[]): string {
  const parts = stops.map((s) => encodeURIComponent(hasCoords(s) ? `${s.lat},${s.lng}` : s.address));
  if (parts.length < 2) return parts.length ? mapsLink(stops[0]) : '';
  const origin = parts[0];
  const destination = parts[parts.length - 1];
  const waypoints = parts.slice(1, -1).join('%7C');
  return `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${
    waypoints ? `&waypoints=${waypoints}` : ''
  }&travelmode=driving`;
}
