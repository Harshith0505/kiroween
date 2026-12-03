import { useEffect, useState } from 'react';
import { loadAtlasData } from '../atlas/gazetteer';
import type { Gazetteer } from '../atlas/gazetteer';

/**
 * The bundled gazetteer for location fields. Its data (places and country shapes) is a lazy chunk of this app, loaded
 * only once a location field is used, so the first load of the app does not fetch it. Nothing is fetched from any other origin.
 */
export function useGazetteer(enabled: boolean): Gazetteer | null {
  const [g, setG] = useState<Gazetteer | null>(null);
  useEffect(() => {
    if (!enabled || g) return;
    let live = true;
    loadAtlasData()
      .then((d) => live && setG(d.gazetteer))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled, g]);
  return g;
}

/** "City, Country" suggestions for a datalist (empty until the data has loaded). */
export function usePlaceSuggestions(enabled: boolean): string[] {
  return useGazetteer(enabled)?.suggestions ?? [];
}

export function PlaceDatalist({ id, options }: { id: string; options: string[] }) {
  return (
    <datalist id={id}>
      {options.map((o) => (
        <option key={o} value={o} />
      ))}
    </datalist>
  );
}
