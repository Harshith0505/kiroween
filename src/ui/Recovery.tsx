import type { DataStore } from '../storage';

export function downloadText(name: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** All preserved raw payloads as one JSON file the owner can keep or inspect. */
export function downloadBackups(store: DataStore, extraRaw?: string | null) {
  const copies = store.rawBackups().map((b) => ({ label: b.label, key: b.key, raw: b.raw }));
  if (extraRaw) copies.unshift({ label: 'Saved data at the time of the problem', key: 'current', raw: extraRaw });
  downloadText('debt-goblin-raw-backup.json', JSON.stringify(copies, null, 2));
}

/** Shown when saved data had invalid parts. The valid parts were kept and the original was backed up. */
export function RecoveryNotice({ store, issues, skippedRows, onDone, onStartFresh }: { store: DataStore; issues: string[]; skippedRows: number; onDone: () => void; onStartFresh: () => void }) {
  const shown = issues.slice(0, 5);
  return (
    <div className="notices" role="alert" aria-label="Saved data recovery">
      <div className="notice fake notice-recovery">
        <strong>Some saved data was damaged.</strong> Everything valid was kept
        {skippedRows > 0 ? `, and ${skippedRows} unreadable transaction${skippedRows === 1 ? ' was' : 's were'} skipped` : ''}. The original is preserved in browser storage and cannot be overwritten by saving.
        <ul className="recovery-issues">
          {shown.map((i) => (
            <li key={i}>{i}</li>
          ))}
          {issues.length > shown.length && <li>and {issues.length - shown.length} more</li>}
        </ul>
        <div className="row">
        <button type="button" className="btn tiny" onClick={() => downloadBackups(store)}>
          Download original data
        </button>
        <button type="button" className="btn tiny alt" onClick={onDone}>
          Dismiss
        </button>
        <button type="button" className="btn tiny alt" onClick={onStartFresh}>
          Start fresh (backups are kept)
        </button>
        </div>
      </div>
    </div>
  );
}
