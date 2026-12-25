import { BadRequestException, ConflictException } from '@nestjs/common';

export type Point = { lat: number; lng: number };
export type Fare = {
  baseXaf: number;
  includedMeters: number;
  includedSeconds: number;
  perKmXaf: number;
  perMinuteXaf: number;
  roundXaf: number;
};
export type Route = { meters: number; seconds: number };
export type Zone = {
  id: string;
  label: string;
  active: boolean;
  boundary: Point[];
  stops: { id: string; label: string; point: Point; priceXaf: number }[];
};
export type Settings = {
  origin: Point;
  maxMeters: number;
  maxWeight: number;
  maxVolume: number;
  fare: Fare;
  zones: Zone[];
};

function requireValid(ok: boolean): asserts ok {
  if (!ok) throw new BadRequestException('Paramètres de livraison invalides.');
}
const whole = (n: number, min = 0, max = 1000000) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const validPoint = (p: Point) =>
  !!p &&
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lng) &&
  Math.abs(p.lat) <= 90 &&
  Math.abs(p.lng) <= 180;
const name = (s: string) =>
  typeof s === 'string' && s.trim().length > 0 && s.length <= 120;
const identifier = (s: string) =>
  typeof s === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(s);
function assertFare(f: Fare) {
  requireValid(
    !!f &&
      whole(f.baseXaf, 1) &&
      whole(f.includedMeters) &&
      whole(f.includedSeconds) &&
      whole(f.perKmXaf) &&
      whole(f.perMinuteXaf) &&
      whole(f.roundXaf, 1, 10000),
  );
}
// Keep the entire calculation in 1/3000 XAF, then round only the final result.
export function deliveryPrice(f: Fare, r: Route) {
  assertFare(f);
  requireValid(whole(r.meters, 1) && whole(r.seconds, 1));
  const units =
    3000 * f.baseXaf +
    3 * Math.max(0, r.meters - f.includedMeters) * f.perKmXaf +
    50 * Math.max(0, r.seconds - f.includedSeconds) * f.perMinuteXaf;
  const price = Math.ceil(units / (3000 * f.roundXaf)) * f.roundXaf;
  requireValid(whole(price, 1, 2147483647));
  return price;
}
export function inZone(p: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng
    )
      inside = !inside;
  }
  return inside;
}
export function validateSettings(s: Settings) {
  requireValid(
    !!s &&
      validPoint(s.origin) &&
      whole(s.maxMeters, 1) &&
      Number.isFinite(s.maxWeight) &&
      s.maxWeight > 0 &&
      Number.isFinite(s.maxVolume) &&
      s.maxVolume > 0,
  );
  assertFare(s.fare);
  requireValid(Array.isArray(s.zones) && s.zones.length <= 100);
  const ids = new Set<string>();
  for (const zone of s.zones) {
    requireValid(
      !!zone &&
        identifier(zone.id) &&
        !ids.has(zone.id) &&
        name(zone.label) &&
        typeof zone.active === 'boolean',
    );
    ids.add(zone.id);
    requireValid(
      Array.isArray(zone.boundary) &&
        zone.boundary.length >= 3 &&
        zone.boundary.length <= 200 &&
        zone.boundary.every(validPoint),
    );
    requireValid(Array.isArray(zone.stops) && zone.stops.length <= 100);
    for (const stop of zone.stops) {
      requireValid(
        !!stop &&
          identifier(stop.id) &&
          !ids.has(stop.id) &&
          name(stop.label) &&
          validPoint(stop.point) &&
          inZone(stop.point, zone.boundary) &&
          whole(stop.priceXaf, 1),
      );
      ids.add(stop.id);
    }
  }
}
export async function routeMoto(
  origin: Point,
  destination: Point,
): Promise<Route> {
  const key = process.env.GRAPHHOPPER_KEY;
  const unavailable = () =>
    new ConflictException(
      'Trajet indisponible. Choisissez un carrefour ou le retrait.',
    );
  if (!key || !validPoint(origin) || !validPoint(destination))
    throw unavailable();
  try {
    const url = new URL('https://graphhopper.com/api/1/route');
    url.searchParams.set('key', key);
    const response = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5500),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        points: [
          [origin.lng, origin.lat],
          [destination.lng, destination.lat],
        ],
        profile: 'scooter',
        instructions: false,
        calc_points: false,
      }),
    });
    if (!response.ok) throw unavailable();
    const path = (await response.json()).paths?.[0];
    if (
      !Number.isFinite(path?.distance) ||
      !Number.isFinite(path?.time) ||
      path.distance <= 0 ||
      path.time <= 0
    )
      throw unavailable();
    return {
      meters: Math.ceil(path.distance),
      seconds: Math.ceil(path.time / 1000),
    };
  } catch {
    throw unavailable();
  }
}
export type Destination = {
  kind: 'PICKUP' | 'STOP' | 'ADDRESS';
  zoneId?: string;
  stopId?: string;
  point?: Point;
  landmark?: string;
};
export async function priceShipping(
  s: Settings,
  dest: Destination,
  items: { poids: number | null; volume: number | null; quantite: number }[],
  route = routeMoto,
) {
  validateSettings(s);
  const zone = s.zones.find((z) => z.id === dest.zoneId && z.active);
  if (!zone) throw new ConflictException('Zone non desservie.');
  let weight = 0,
    volume = 0;
  for (const item of items) {
    if (
      !whole(item.quantite, 1) ||
      !Number.isFinite(item.poids) ||
      !Number.isFinite(item.volume) ||
      !(Number(item.poids) > 0 && Number(item.volume) > 0)
    )
      throw new ConflictException(
        'Gabarit non vérifié. Choisissez le retrait.',
      );
    weight += item.poids! * item.quantite;
    volume += item.volume! * item.quantite;
  }
  if (!items.length || weight > s.maxWeight || volume > s.maxVolume)
    throw new ConflictException('Colis hors gabarit moto.');
  if (dest.kind === 'STOP') {
    const stop = zone.stops.find((t) => t.id === dest.stopId);
    if (!stop) throw new ConflictException('Point de remise indisponible.');
    return {
      kind: dest.kind,
      zoneId: zone.id,
      stopId: stop.id,
      point: stop.point,
      label: zone.label + ' • ' + stop.label,
      priceXaf: stop.priceXaf,
    };
  }
  const point = dest.point;
  requireValid(
    dest.kind === 'ADDRESS' &&
      !!point &&
      validPoint(point) &&
      inZone(point, zone.boundary) &&
      name(dest.landmark ?? ''),
  );
  const trip = await route(s.origin, point);
  if (trip.meters > s.maxMeters)
    throw new ConflictException('Trajet hors zone.');
  return {
    kind: dest.kind,
    zoneId: zone.id,
    point: { lat: point.lat, lng: point.lng },
    label: zone.label + ' • ' + dest.landmark!.trim(),
    priceXaf: deliveryPrice(s.fare, trip),
    ...trip,
  };
}
