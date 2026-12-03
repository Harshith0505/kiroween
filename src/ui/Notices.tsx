import { useRef } from 'react';
import { Icon } from './Icons';

export interface Notice {
  id: string;
  title: string;
  text: string;
  fictional?: boolean;
  /** Set once the tray has been opened while this notice was in it. Display only. */
  read?: boolean;
}

/** One haunted notice: a pinned paper slip. Keeps the .notice[role=status] > strong + Dismiss structure. */
export function NoticeSlip({ n, onDismiss, compact }: { n: Notice; onDismiss: (id: string) => void; compact?: boolean }) {
  return (
    <div className={`notice slip-notice ${n.fictional ? 'fake' : ''} ${compact ? 'compact' : ''}`} role="status">
      <i className="nail" aria-hidden />
      <strong>{n.title}</strong>
      <span className="notice-text">{n.text}</span>
      <button type="button" className="btn tiny" aria-label={`Dismiss notice: ${n.title}`} onClick={() => onDismiss(n.id)}>
        Dismiss
      </button>
    </div>
  );
}

/**
 * The notice dock. A fixed-height bar with one reserved toast slot and a bell that opens the tray. It sits in its
 * own grid cell (above the panel on desktop, above the device on mobile), so it never floats over the device
 * buttons, the possession plate, the tabs or panel headings. Older notices stay in the tray until dismissed.
 */
export function NoticeDock({
  notices,
  toastId,
  open,
  onToggle,
  onDismiss,
  onDismissAll,
  alerts,
}: {
  notices: Notice[];
  toastId: string | null;
  open: boolean;
  onToggle: () => void;
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
  alerts?: React.ReactNode;
}) {
  const bell = useRef<HTMLButtonElement>(null);
  // A dismissed slip takes its button with it; hand keyboard focus back to the bell instead of losing it.
  const refocus = () => requestAnimationFrame(() => {
    if (!document.activeElement || document.activeElement === document.body) bell.current?.focus({ preventScroll: true });
  });
  const dismiss = (id: string) => (onDismiss(id), refocus());
  const unread = notices.filter((n) => !n.read).length;
  const toast = !open ? notices.find((n) => n.id === toastId) : undefined;
  return (
    <div className="dock">
      {alerts}
      <div className="dock-bar">
        <div className="dock-slot">
          {toast ? (
            <NoticeSlip key={toast.id} n={toast} onDismiss={dismiss} compact />
          ) : (
            <p className="dock-quiet" aria-hidden>
              {notices.length === 0 ? 'No haunted notices.' : unread > 0 ? `${unread} unread in the tray.` : 'All notices read.'}
            </p>
          )}
        </div>
        <button ref={bell} type="button" className={`dock-bell ${unread > 0 ? 'has-unread' : ''}`} aria-expanded={open} aria-controls="notice-tray" aria-label={`Notices, ${unread} unread`} onClick={onToggle} title={open ? 'Close the notice tray' : 'Open the notice tray'}>
          <Icon name="bell" size={16} />
          <span>Notices</span>
          <span className="dock-count num" aria-hidden>
            {unread}
          </span>
        </button>
      </div>
      {open && (
        <section id="notice-tray" className="tray" role="region" aria-label="Haunted notices">
          <div className="tray-head">
            <h2 className="tray-title">Haunted notices</h2>
            {notices.length > 1 && (
              <button type="button" className="btn tiny alt" onClick={() => (onDismissAll(), refocus())}>
                Dismiss all
              </button>
            )}
          </div>
          {notices.length === 0 ? (
            <p className="tray-empty">Nothing pinned. The house is quiet.</p>
          ) : (
            <ul className="tray-list">
              {notices.map((n) => (
                <li key={n.id}>
                  <NoticeSlip n={n} onDismiss={dismiss} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
