import { useEffect, useState } from 'react';
import type { Gazetteer, Resolved } from '../atlas/gazetteer';

export interface PlaceBook {
  gazetteer: Gazetteer;
  lookup: (text: string) => Resolved | null;
}

/**
 * The bundled gazetteer for location fields. The lookup code and its data (places and country shapes) are lazy chunks
 * of this app, loaded only once a location field is used, so the first load of the app does not include them.
 * Nothing is fetched from any other origin.
 */
export function usePlaceBook(enabled: boolean): PlaceBook | null {
  const [book, setBook] = useState<PlaceBook | null>(null);
  useEffect(() => {
    if (!enabled || book) return;
    let live = true;
    import('../atlas/gazetteer')
      .then((m) => m.loadAtlasData().then((d) => ({ gazetteer: d.gazetteer, lookup: (t: string) => m.lookupPlace(d.gazetteer, t) })))
      .then((b) => live && setBook(b))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [enabled, book]);
  return book;
}

/** "City, Country" suggestions for a datalist (empty until the data has loaded). */
export function usePlaceSuggestions(enabled: boolean): string[] {
  return usePlaceBook(enabled)?.gazetteer.suggestions ?? [];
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
