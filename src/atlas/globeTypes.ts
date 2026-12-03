import type { CountryFeature } from './gazetteer';
import type { Hotspot } from './scene';

/** What the Atlas can ask of either globe (WebGL or Lite) for keyboard control and the reveal. */
export interface GlobeHandle {
  rotateBy(dLng: number, dLat: number): void;
  zoomBy(factor: number): void;
  reset(): void;
  /** Turn to a point. `ms` 0 jumps (reduced motion, Calm). */
  flyTo(lat: number, lng: number, ms: number): void;
  /** Current view centre. */
  center(): { lat: number; lng: number };
}

export interface GlobeProps {
  features: CountryFeature[];
  hotspots: Hotspot[];
  /** Country display key (normalized shape name) to share of the largest country. */
  countryShare: Map<string, number>;
  /** Shape name to the country key used for selection. */
  countryKeyByShape: Map<string, string>;
  selected: string | null;
  onSelect: (key: string) => void;
  /** Reduced motion or Calm: no idle rotation, no pulsing, no animated reveal, static rings. */
  still: boolean;
  /** Idle rotation asked for (ignored when still). */
  spin: boolean;
  /** Stop rendering (Wrapped mode is showing). The tab being hidden is handled inside. */
  paused: boolean;
  onReady?: () => void;
  onError?: (e: unknown) => void;
}
