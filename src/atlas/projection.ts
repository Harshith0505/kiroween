/**
 * Orthographic projection for the Lite map (canvas 2D, no WebGL). Own code, no projection library.
 * The view is centred on (lng0, lat0). A point is on the visible hemisphere when its cosine to the centre is >= 0.
 */
const R = Math.PI / 180;

export interface View {
  lng0: number;
  lat0: number;
}

export interface Projected {
  /** Unit-disc coordinates, y up. */
  x: number;
  y: number;
  visible: boolean;
}

export function project(lng: number, lat: number, v: View): Projected {
  const l = (lng - v.lng0) * R;
  const p = lat * R;
  const p0 = v.lat0 * R;
  const cosp = Math.cos(p);
  const x = cosp * Math.sin(l);
  const y = Math.cos(p0) * Math.sin(p) - Math.sin(p0) * cosp * Math.cos(l);
  const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * cosp * Math.cos(l);
  return { x, y, visible: cosc >= 0 };
}

/** Like `project`, but a point on the far side is pushed out to the rim, so polygons hug the horizon instead of folding over. */
export function projectClamped(lng: number, lat: number, v: View): { x: number; y: number } {
  const p = project(lng, lat, v);
  if (p.visible) return p;
  const n = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / n, y: p.y / n };
}

/** Inverse: unit-disc point to [lng, lat], or null outside the disc. */
export function invert(x: number, y: number, v: View): [number, number] | null {
  const rho = Math.hypot(x, y);
  if (rho > 1) return null;
  if (rho === 0) return [v.lng0, v.lat0];
  const c = Math.asin(rho);
  const p0 = v.lat0 * R;
  const lat = Math.asin(Math.cos(c) * Math.sin(p0) + (y * Math.sin(c) * Math.cos(p0)) / rho);
  const lng = v.lng0 * R + Math.atan2(x * Math.sin(c), rho * Math.cos(c) * Math.cos(p0) - y * Math.sin(c) * Math.sin(p0));
  return [(((lng / R + 540) % 360) - 180), lat / R];
}

export const clampLat = (lat: number): number => Math.max(-80, Math.min(80, lat));
export const wrapLng = (lng: number): number => ((((lng + 180) % 360) + 360) % 360) - 180;
