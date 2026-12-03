import { useEffect, useRef, useState } from 'react';
import type { Mutation } from '../mutation';
import type { PetState } from '../pet';
import { completeRitual, initialRitual, ritualStep, validIncantation } from '../ritual';
import type { Pact, RitualState } from '../ritual';
import { cameraFailKind, cameraFailMessage, canRecognize, canUseCamera, holdProgress, listen, micFailMessage, playSfx, startPalmWatch } from '../interaction';
import type { GestureSession, Listener } from '../interaction';
import { Icon } from './Icons';
import type { IconName } from './Icons';
import { titleOf } from './lines';

const PHASES: { id: RitualState['phase']; label: string; icon: IconName }[] = [
  { id: 'inspect', label: 'Choose', icon: 'inspect' },
  { id: 'evidence', label: 'Evidence', icon: 'eye' },
  { id: 'action', label: 'Pledge', icon: 'shield' },
  { id: 'incantation', label: 'Words', icon: 'talk' },
  { id: 'gesture', label: 'Palm', icon: 'interact' },
  { id: 'animation', label: 'Banish', icon: 'ritual' },
  { id: 'pact', label: 'Pact', icon: 'star' },
];

/** Where the ritual is. Plain list items, never buttons, so the phase content stays the only set of actions. */
function RitualSteps({ phase }: { phase: RitualState['phase'] }) {
  const at = Math.max(0, PHASES.findIndex((p) => p.id === phase));
  return (
    <ol className="ritual-steps" aria-label={`Ritual progress: step ${at + 1} of ${PHASES.length}`}>
      {PHASES.map((p, i) => (
        <li key={p.id} className={i < at ? 'done' : i === at ? 'here' : ''} aria-current={i === at ? 'step' : undefined}>
          <span className="rs-dot" aria-hidden>
            <Icon name={i < at ? 'check' : p.icon} size={12} />
          </span>
          <span className="rs-label">{p.label}</span>
        </li>
      ))}
    </ol>
  );
}

const SUGGESTIONS = ['Begone spending demon', 'I take back my wallet', 'Return to the ledger'];
const HOLD_MS = 2000;

/** The exorcism. Only mood, trust and calm change on the creature. Transactions are never an input. */
export function RitualView({ mutations, pet, today, reduced, initialMutation, onComplete, onCancel }: { mutations: Mutation[]; pet: PetState; today: string; reduced: boolean; initialMutation: string | null; onComplete: (pet: PetState, pact: Pact) => void; onCancel: () => void }) {
  const [rs, setRs] = useState<RitualState>(() => {
    const s = initialRitual();
    return initialMutation ? ritualStep(s, { type: 'select', mutationId: initialMutation }, mutations) : s;
  });
  const step = (e: Parameters<typeof ritualStep>[1]) => setRs((s) => ritualStep(s, e, mutations));
  const bad = mutations.filter((m) => !m.benign);
  const m = mutations.find((x) => x.id === rs.mutationId);
  const at = Math.max(0, PHASES.findIndex((p) => p.id === rs.phase));
  const stepTitle = `Step ${at + 1} of ${PHASES.length}: ${PHASES[at].label}`;
  const headRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);
  const [announce, setAnnounce] = useState('');

  // Each step change moves focus to the new step heading (never on first mount, never scrolling) and is announced politely.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headRef.current?.focus({ preventScroll: true });
    setAnnounce(stepTitle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rs.phase]);

  return (
    <div className={`ritual phase-${rs.phase}`}>
      <h2>Exorcism ritual</h2>
      <RitualSteps phase={rs.phase} />
      <p className="small">
        Changes only the creature's mood and trust. Your money is never touched.
      </p>
      {m && rs.phase !== 'inspect' && (
        <p className="ritual-target">
          <Icon name="eye" size={14} /> Exorcising <strong>{titleOf(m)}</strong> from the {m.bodyPart}
        </p>
      )}
      <h3 className="ritual-now" tabIndex={-1} ref={headRef}>
        {stepTitle}
      </h3>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <div className="altar" key={rs.phase}>
      {rs.phase === 'inspect' && (
        <div>
          <p className="altar-k">Choose what to exorcise.</p>
          {bad.length === 0 ? (
            <div className="empty">
              <span className="empty-icon" aria-hidden>
                <Icon name="star" size={28} />
              </span>
              <p className="empty-title">Nothing haunts this wallet.</p>
              <p className="empty-text">The creature has no malevolent mutations to cast out. Come back if spending grows something.</p>
            </div>
          ) : (
            <div className="chips">
              {bad.map((x) => (
                <button key={x.id} type="button" className="chip" onClick={() => step({ type: 'select', mutationId: x.id })}>
                  {titleOf(x)}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {rs.phase === 'evidence' && m && (
        <div>
          <h3>{titleOf(m)}</h3>
          <p className="evidence">{m.evidence.summary}</p>
          <p className="small">Why it grew: {m.reason}</p>
          <button type="button" className="btn" onClick={() => step({ type: 'next' })}>
            I have seen the evidence
          </button>
        </div>
      )}
      {rs.phase === 'action' && m && (
        <div>
          <p className="altar-k">Choose a recovery action to pledge.</p>
          <button type="button" className="btn" onClick={() => step({ type: 'chooseAction', actionId: m.recovery.id })}>
            {m.recovery.label}
          </button>
          <p className="small">{m.recovery.description}</p>
        </div>
      )}
      {rs.phase === 'incantation' && <Incantation onSpeak={(text, mode) => step({ type: 'speak', text, mode })} />}
      {rs.phase === 'gesture' && <Gesture onResult={(r) => step({ type: 'gesture', result: r })} />}
      {rs.phase === 'animation' && <Animation reduced={reduced} name={m ? titleOf(m) : ''} onDone={() => step({ type: 'next' })} />}
      {rs.phase === 'pact' && m && (
        <div>
          <span className="pact-seal" aria-hidden>
            <Icon name="shield" size={34} />
          </span>
          <h3>The pact</h3>
          <p>
            {pet.name} will watch while you try: <strong>{m.recovery.label}</strong>. {m.recovery.description}
          </p>
          <p className="small">Pacts are observed from your real transactions. Nothing is enforced.</p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              const done = ritualStep(rs, { type: 'next' }, mutations);
              const out = completeRitual(pet, done, mutations, today, Date.now());
              if (out) {
                playSfx('chime');
                onComplete(out.pet, out.pact);
              }
            }}
          >
            Seal the pact
          </button>
        </div>
      )}
      </div>
      <div className="row ritual-foot">
        <button type="button" className="btn alt" onClick={() => (rs.phase === 'inspect' ? onCancel() : setRs(initialRitual()))}>
          {rs.phase === 'inspect' ? 'Leave' : 'Start over'}
        </button>
      </div>
    </div>
  );
}

export function Incantation({ onSpeak }: { onSpeak: (text: string, mode: 'typed' | 'voice') => void }) {
  const [text, setText] = useState('');
  const [consent, setConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [msg, setMsg] = useState('');
  const l = useRef<Listener | null>(null);
  useEffect(() => () => l.current?.stop(), []);
  const mic = canRecognize();

  const startListen = () => {
    setMsg('Listening...');
    setListening(true);
    l.current = listen(
      (t) => {
        setListening(false);
        setText(t);
        setMsg(`Heard: "${t}". Press Speak to confirm, or edit it.`);
      },
      (reason) => {
        setListening(false);
        setMsg(micFailMessage(reason));
      },
    );
    if (!l.current) setListening(false);
  };

  return (
    <div>
      <p className="altar-k">Speak the words of banishment (at least two words). Type them, or use your voice.</p>
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" className="chip" onClick={() => setText(s)}>
            {s}
          </button>
        ))}
      </div>
      <label>
        Incantation
        <input value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="row">
        <button type="button" className="btn" disabled={!validIncantation(text)} onClick={() => onSpeak(text, listening || msg.startsWith('Heard') ? 'voice' : 'typed')}>
          Speak
        </button>
        {mic ? (
          <button type="button" className="btn alt" disabled={!consent || listening} onClick={startListen}>
            {listening ? 'Listening...' : 'Use microphone'}
          </button>
        ) : (
          <span className="small">Voice input is not available in this browser. Typing works the same.</span>
        )}
      </div>
      {mic && (
        <div className="consent">
          <p className="consent-k">
            <Icon name="voice" size={14} /> Optional: speak instead of typing
          </p>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I understand: my browser may send my voice to its speech service to turn it into text. Debt Goblin does not record or store audio.
          </label>
        </div>
      )}
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
    </div>
  );
}

/** Exported for tests. */
export function Gesture({ onResult }: { onResult: (r: 'done' | 'skipped') => void }) {
  const [progress, setProgress] = useState(0);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState('');
  const [camera, setCamera] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const session = useRef<GestureSession | null>(null);
  const open = useRef(false);
  const holding = useRef(false);
  const prog = useRef(0);

  useEffect(() => {
    let last = performance.now();
    const t = setInterval(() => {
      const now = performance.now();
      prog.current = holdProgress(prog.current, open.current || holding.current, now - last, HOLD_MS);
      last = now;
      setProgress(prog.current);
      if (prog.current >= 1) {
        clearInterval(t);
        session.current?.stop();
        onResult('done');
      }
    }, 100);
    // Leaving the page also releases the camera, even if React never gets to unmount.
    const release = () => session.current?.stop();
    window.addEventListener('pagehide', release);
    return () => {
      window.removeEventListener('pagehide', release);
      clearInterval(t);
      release();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCamera = () => {
    setStatus('Loading the hand tracker...');
    session.current?.stop();
    // The session exists immediately, so leaving the ritual stops the camera even while the model loads.
    const started = startPalmWatch(
      video.current as HTMLVideoElement,
      (o) => (open.current = o),
      {},
      () => {
        // Detector failed mid-session: the camera is already released, so offer the typed fallback.
        if (session.current === started) setCamera(false);
        setStatus('The camera or tracker stopped working. Use the hold button below instead.');
      },
    );
    session.current = started;
    setCamera(true);
    started.ready.then(
      () => {
        if (!started.stopped) setStatus('Show an open palm to the camera and hold it still.');
      },
      (e: unknown) => {
        if (session.current === started) setCamera(false);
        // A specific message only when the cause is known (permission, no camera, busy, unsupported, model load).
        setStatus(cameraFailMessage(cameraFailKind(e)));
      },
    );
  };

  const hold = (on: boolean) => () => {
    holding.current = on;
  };

  return (
    <div>
      <p className="altar-k">Raise your palm to seal the banishment. This step is optional.</p>
      <div className="bar-track palm-track" role="progressbar" aria-label="Palm hold" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
        <div className="bar-fill purple" style={{ width: `${progress * 100}%` }} />
      </div>
      <div className="row">
        <button
          type="button"
          className="btn"
          onPointerDown={hold(true)}
          onPointerUp={hold(false)}
          onPointerLeave={hold(false)}
          onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && (holding.current = true)}
          onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && (holding.current = false)}
          onBlur={hold(false)}
        >
          Hold to raise palm (2 seconds)
        </button>
        <button type="button" className="btn alt" onClick={() => onResult('skipped')}>
          Skip gesture
        </button>
      </div>
      {canUseCamera() && !camera && (
        <div className="consent">
          <p className="consent-k">
            <Icon name="eye" size={14} /> Optional: hold your palm up to the camera instead
          </p>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Use my camera for the open palm. Video stays on this device, is analyzed live, and is never recorded or stored. The hand model (about 8 MB) is downloaded from storage.googleapis.com (Google Cloud Storage) when you start. Your ledger is not part of that request. Your browser will ask for camera permission.
          </label>
          <button type="button" className="btn alt" disabled={!consent} onClick={startCamera}>
            Use camera
          </button>
        </div>
      )}
      {camera && (
        <button
          type="button"
          className="btn alt"
          onClick={() => {
            session.current?.stop();
            setCamera(false);
            setStatus('Camera stopped. Use the hold button instead.');
          }}
        >
          Stop camera
        </button>
      )}
      <video ref={video} className={camera ? 'cam' : 'cam hidden'} muted playsInline aria-label="Camera preview" />
      {status && (
        <p className="note" role="status">
          {status}
        </p>
      )}
    </div>
  );
}

function Animation({ reduced, name, onDone }: { reduced: boolean; name: string; onDone: () => void }) {
  const [t, setT] = useState(reduced ? 100 : 0);
  useEffect(() => {
    playSfx('creak');
    if (reduced) return;
    const i = setInterval(() => setT((n) => Math.min(100, n + 5)), 150);
    return () => clearInterval(i);
  }, [reduced]);
  return (
    <div className={`banish ${t >= 100 ? 'still-air' : ''}`} style={{ ['--t' as string]: t / 100 }}>
      <div className="sigil" aria-hidden>
        <span className="sigil-ring" />
        <span className="sigil-ring inner" />
        <span className="sigil-name">{name}</span>
        <span className="sigil-wisps">
          <i />
          <i />
          <i />
          <i />
        </span>
      </div>
      <p className="altar-k">{t < 100 ? 'The mutation recoils...' : 'The air goes still.'}</p>
      <div className="bar-track" role="progressbar" aria-label="Exorcism" aria-valuenow={t} aria-valuemin={0} aria-valuemax={100}>
        <div className="bar-fill red" style={{ width: `${t}%` }} />
      </div>
      <button type="button" className="btn" disabled={t < 100} onClick={onDone}>
        Continue
      </button>
    </div>
  );
}
