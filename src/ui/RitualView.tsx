import { useEffect, useRef, useState } from 'react';
import type { Mutation } from '../mutation';
import type { PetState } from '../pet';
import { completeRitual, initialRitual, ritualStep, validIncantation } from '../ritual';
import type { Pact, RitualState } from '../ritual';
import { canRecognize, canUseCamera, holdProgress, listen, playSfx, startPalmWatch } from '../interaction';
import type { GestureSession, Listener } from '../interaction';
import { titleOf } from './lines';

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

  return (
    <div>
      <h3>Exorcism ritual</h3>
      <p className="small">
        Phase: {rs.phase}. A ritual changes only the creature's mood and trust. It never changes your transactions or your real money.
      </p>
      {rs.phase === 'inspect' && (
        <div>
          <p>Choose what to exorcise.</p>
          {bad.length === 0 ? (
            <p>Nothing haunts this wallet. The creature has no malevolent mutations to cast out.</p>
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
          <h4>{titleOf(m)}</h4>
          <p className="evidence">{m.evidence.summary}</p>
          <button type="button" className="btn" onClick={() => step({ type: 'next' })}>
            I have seen the evidence
          </button>
        </div>
      )}
      {rs.phase === 'action' && m && (
        <div>
          <p>Choose a recovery action to pledge.</p>
          <button type="button" className="btn" onClick={() => step({ type: 'chooseAction', actionId: m.recovery.id })}>
            {m.recovery.label}
          </button>
          <p className="small">{m.recovery.description}</p>
        </div>
      )}
      {rs.phase === 'incantation' && <Incantation onSpeak={(text, mode) => step({ type: 'speak', text, mode })} />}
      {rs.phase === 'gesture' && <Gesture onResult={(r) => step({ type: 'gesture', result: r })} />}
      {rs.phase === 'animation' && <Animation reduced={reduced} onDone={() => step({ type: 'next' })} />}
      {rs.phase === 'pact' && m && (
        <div>
          <h4>The pact</h4>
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
      <div className="row">
        <button type="button" className="btn alt" onClick={() => (rs.phase === 'inspect' ? onCancel() : setRs(initialRitual()))}>
          {rs.phase === 'inspect' ? 'Leave' : 'Start over'}
        </button>
      </div>
    </div>
  );
}

function Incantation({ onSpeak }: { onSpeak: (text: string, mode: 'typed' | 'voice') => void }) {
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
        setMsg(reason === 'not-allowed' ? 'Microphone blocked. Type the words instead.' : 'I did not catch that. Try again or type the words.');
      },
    );
    if (!l.current) setListening(false);
  };

  return (
    <div>
      <p>Speak the words of banishment (at least two words). Type them, or use your voice.</p>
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
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> I understand: my browser may send my voice to its speech service to turn it into text. Debt Goblin does not record or store audio.
        </label>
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
      () => {
        if (session.current === started) setCamera(false);
        setStatus('The camera or tracker could not start. Use the hold button below instead.');
      },
    );
  };

  const hold = (on: boolean) => () => {
    holding.current = on;
  };

  return (
    <div>
      <p>Raise your palm to seal the banishment. This step is optional.</p>
      <div className="bar-track" role="progressbar" aria-label="Palm hold" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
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
        <div>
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

function Animation({ reduced, onDone }: { reduced: boolean; onDone: () => void }) {
  const [t, setT] = useState(reduced ? 100 : 0);
  useEffect(() => {
    playSfx('creak');
    if (reduced) return;
    const i = setInterval(() => setT((n) => Math.min(100, n + 5)), 150);
    return () => clearInterval(i);
  }, [reduced]);
  return (
    <div>
      <p>{t < 100 ? 'The mutation recoils...' : 'The air goes still.'}</p>
      <div className="bar-track" role="progressbar" aria-label="Exorcism" aria-valuenow={t} aria-valuemin={0} aria-valuemax={100}>
        <div className="bar-fill red" style={{ width: `${t}%` }} />
      </div>
      <button type="button" className="btn" disabled={t < 100} onClick={onDone}>
        Continue
      </button>
    </div>
  );
}
