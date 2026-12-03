/**
 * Visual encoding of the Atlas, shared by the WebGL globe, the Lite map and the legend. Pure functions only.
 * Every effect is driven by the amounts on screen: size and colour come from a place's share of the largest place
 * in the selected period. Colour means amount only, never good or bad.
 */
import type { AtlasAggregate, PlaceAgg } from './aggregate';

export interface Hotspot {
  key: string;
  label: string;
  lat: number;
  lng: number;
  netCents: number;
  count: number;
  /** netCents / largest netCents in the period, in [0, 1]. */
  share: number;
  tier: Tier;
  color: string;
}

export type Tier = 'low' | 'mid' | 'high';

export const PALETTE = {
  midnight: '#090716',
  sphere: '#150d29',
  land: '#2a1f45',
  landStroke: '#8a76c0',
  atmosphere: '#7a56e0',
  low: '#6dff9e',
  mid: '#ff9a3c',
  high: '#ff3b55',
  selected: '#f4f0ff',
} as const;

export const tierOf = (share: number): Tier => (share >= 2 / 3 ? 'high' : share >= 1 / 3 ? 'mid' : 'low');

export const TIER_LABEL: Record<Tier, string> = { low: 'Smaller amount', mid: 'Middle amount', high: 'Largest amounts' };

export function hotspotsOf(agg: AtlasAggregate): Hotspot[] {
  const shown = agg.places.filter((p) => p.netCents > 0);
  const max = shown.reduce((m, p) => Math.max(m, p.netCents), 0);
  return shown.map((p: PlaceAgg) => {
    const share = max > 0 ? p.netCents / max : 0;
    const tier = tierOf(share);
    return { key: p.key, label: p.label, lat: p.lat, lng: p.lon, netCents: p.netCents, count: p.count, share, tier, color: PALETTE[tier] };
  });
}

/** Country fill: dark land, tinted towards green by the country's share of the largest country. */
export function countryFill(share: number, selected: boolean): string {
  if (selected) return 'rgba(182, 255, 59, 0.55)';
  if (share <= 0) return 'rgba(42, 31, 69, 0.92)';
  const a = 0.28 + 0.5 * Math.min(1, share);
  return `rgba(66, ${Math.round(120 + 80 * share)}, 110, ${a.toFixed(2)})`;
}

/** Ring radius in degrees of arc for a hotspot (WebGL rings and the Lite map's rings). */
export const ringDegrees = (share: number): number => 1.6 + 5.5 * Math.sqrt(share);

/** Hotspot dot radius in degrees. */
export const dotDegrees = (share: number): number => 0.45 + 0.9 * Math.sqrt(share);

export const hexToRgba = (hex: string, a: number): string => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;
};

/** A circle of `radiusDeg` around a point, as lat/lng vertices (for static rings). */
export function circleAround(lat: number, lng: number, radiusDeg: number, steps = 48): { lat: number; lng: number }[] {
  const r = (radiusDeg * Math.PI) / 180;
  const la = (lat * Math.PI) / 180;
  const lo = (lng * Math.PI) / 180;
  const out: { lat: number; lng: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const b = (i / steps) * 2 * Math.PI;
    const lat2 = Math.asin(Math.sin(la) * Math.cos(r) + Math.cos(la) * Math.sin(r) * Math.cos(b));
    const lng2 = lo + Math.atan2(Math.sin(b) * Math.sin(r) * Math.cos(la), Math.cos(r) - Math.sin(la) * Math.sin(lat2));
    out.push({ lat: (lat2 * 180) / Math.PI, lng: (((lng2 * 180) / Math.PI + 540) % 360) - 180 });
  }
  return out;
}

/** Great-circle distance in degrees. */
export function arcDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const r = Math.PI / 180;
  const c = Math.sin(lat1 * r) * Math.sin(lat2 * r) + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lng2 - lng1) * r);
  return (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
}

/** The hotspot nearest the view centre, if one is within `maxDeg` of it (for Enter on the globe). */
export function nearestHotspot(hotspots: readonly Hotspot[], lat: number, lng: number, maxDeg = 50): Hotspot | null {
  let best: Hotspot | null = null;
  let bd = Infinity;
  for (const h of hotspots) {
    const d = arcDegrees(lat, lng, h.lat, h.lng);
    if (d < bd) {
      bd = d;
      best = h;
    }
  }
  return best && bd <= maxDeg ? best : null;
}
