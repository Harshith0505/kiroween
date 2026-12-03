import { useEffect, useId, useRef, useState } from 'react';
import { lookupPlace } from '../atlas/gazetteer';
import type { Gazetteer } from '../atlas/gazetteer';
import { MAX_LOCATION } from './state';
import { PlaceDatalist } from './placeNames';

/** What the Atlas will make of a location text, in plain words. */
export function placeHint(g: Gazetteer | null, text: string): string {
  const t = text.trim();
  if (!t) return 'No location. The Atlas counts it as unmapped.';
  if (!g) return 'Checking the bundled map…';
  const r = lookupPlace(g, t);
  if (!r) return 'Not on the bundled map. It stays as text and is counted as unmapped.';
  return r.level === 'city' ? `On the map: ${r.city}, ${r.country.name}.` : `On the map at country level: ${r.country.name}.`;
}

/**
 * Inline editor for one transaction's location on a Ledger slip: Save, Clear and Cancel. It only changes that
 * transaction's `location`. The datalist and the hint use the bundled gazetteer; nothing leaves the browser.
 */
export function LocationEditor({ description, value, gazetteer, onSave, onCancel }: { description: string; value: string; gazetteer: Gazetteer | null; onSave: (text: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(value);
  const [error, setError] = useState('');
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length > MAX_LOCATION) return setError(`Keep it to ${MAX_LOCATION} characters or fewer.`);
    onSave(t);
  };
  return (
    <form className="loc-edit" onSubmit={save} onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onCancel())} aria-label={`Location for ${description}`} noValidate>
      <label htmlFor={`${id}-in`}>
        Location <span className="sr-only">for {description}</span>
      </label>
      <input ref={input} id={`${id}-in`} value={text} onChange={(e) => (setText(e.target.value), setError(''))} list={`${id}-dl`} placeholder="Lisbon, Portugal" autoComplete="off" aria-describedby={`${id}-h`} aria-invalid={!!error || undefined} />
      <PlaceDatalist id={`${id}-dl`} options={gazetteer?.suggestions ?? []} />
      <div className="loc-edit-btns">
        <button type="submit" className="btn tiny">
          Save
        </button>
        <button type="button" className="btn tiny alt" onClick={() => onSave('')} disabled={!value}>
          Clear
        </button>
        <button type="button" className="btn tiny alt" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <p id={`${id}-h`} className={`help loc-hint ${error ? 'error' : ''}`} role={error ? 'alert' : undefined}>
        {error || placeHint(gazetteer, text)}
      </p>
    </form>
  );
}
