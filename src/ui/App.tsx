import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateLine, buildIncidentReport } from '../dialogue';
import { rollEvents } from '../events';
import type { GameEvent } from '../events';
import { setMerchantCategory } from '../finance';
import type { Transaction } from '../finance';
import { addDiary, emptyGrimoire } from '../grimoire';
import { startAmbient, playSfx, setMuted, stopAmbient, stopSpeaking, getVoiceProvider, unlockAudio } from '../interaction';
import { applyAction, claimShred, createPet, catchUp, emptyMiniGame, moodBaseline } from '../pet';
import type { CareAction, PetState } from '../pet';
import type { Pact } from '../ritual';
import { browserStore, LockUnavailableError, StaleGenerationError } from '../storage';
import type { AppData, DataStore, ResetOutcome } from '../storage';
import { RecoveryNotice } from './Recovery';
import { PetCanvas } from './PetCanvas';
import { Onboarding } from './Onboarding';
import { AddExpenseForm } from './forms';
import { GrimoireView, InspectView, InteractView, LedgerView, SettingsView, StatusView } from './Views';
import { ParallelView } from './ParallelView';
import { RitualView } from './RitualView';
import { EscapeFx } from './EscapeFx';
import { downloadBlob } from './download';
import { LINES, pickLine, titleOf } from './lines';
import { addTransaction, defaultState, derive, fromAppData, recompute, todayIso, toAppData } from './state';
import type { GameState } from './state';
import './styles.css';

type View = 'status' | 'interact' | 'inspect' | 'grimoire' | 'ritual' | 'add' | 'ledger' | 'parallel' | 'settings';

const TABS: { id: View; label: string }[] = [
  { id: 'status', label: 'Status' },
  { id: 'add', label: 'Add expense' },
  { id: 'ledger', label: 'Ledger' },
  { id: 'parallel', label: 'Parallel Universe' },
  { id: 'settings', label: 'Settings' },
];

interface Notice {
  id: string;
  title: string;
  text: string;
  fictional?: boolean;
}

export function App({ store: injected }: { store?: DataStore }) {
  const store = useMemo(() => injected ?? browserStore(), [injected]);
  const [game, setGameRaw] = useState<GameState>(() => fromAppData(store.load(), Date.now()));
  const [skippedRows] = useState(() => store.skippedRows());
  const [recovery, setRecovery] = useState(() => store.recovery());
  const [deletedElsewhere, setDeletedElsewhere] = useState(false);
  const skipSave = useRef(false);
  const gameRef = useRef(game);
  const [view, setView] = useState<View>('status');
  const [selected, setSelected] = useState<string | null>(null);
  const [ritualFor, setRitualFor] = useState<string | null>(null);
  const [bubble, setBubble] = useState('');
  const [notices, setNotices] = useState<Notice[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [shaking, setShaking] = useState(false);
  const pokes = useRef<number[]>([]);
  const counter = useRef(0);
  const booted = useRef(false);

  const today = todayIso(Date.now());
  const d = useMemo(() => derive(game, today), [game.transactions, game.config, game.budget, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const txById = useMemo(() => new Map(game.transactions.map((t) => [t.id, t])), [game.transactions]);
  const reduced = game.settings.reducedMotion;

  /** Apply a change, then re-sync the creature with real numbers. Returns what happened. */
  const commit = useCallback((f: (s: GameState) => GameState) => {
    const now = Date.now();
    const r = recompute(f(gameRef.current), todayIso(now), now);
    gameRef.current = r.state;
    setGameRaw(r.state);
    return r;
  }, []);

  const say = useCallback((text: string) => {
    setBubble(text);
    const s = gameRef.current;
    const next = { ...s, dialogueLog: [...s.dialogueLog, text].slice(-60) };
    gameRef.current = next;
    setGameRaw(next);
    if (s.settings.voice && !s.settings.muted) getVoiceProvider().speak(text, s.pet.personality);
  }, []);

  const notify = useCallback((n: Notice) => setNotices((l) => [n, ...l.filter((x) => x.id !== n.id)].slice(0, 4)), []);

  const afterRecompute = useCallback(
    (r: ReturnType<typeof recompute>) => {
      for (const a of r.awarded) {
        notify({ id: `art-${a.id}`, title: `Artifact found: ${a.name}`, text: a.description });
        playSfx('chime');
      }
      for (const b of r.badges) {
        notify({ id: `badge-${b.id}`, title: `Badge earned: ${b.name}`, text: b.description });
        playSfx('chime');
      }
      if (r.evolved) {
        const stage = r.state.pet.stage;
        notify({ id: `evo-${stage}`, title: `${r.state.pet.name} evolved`, text: `Stage: ${stage}. See the Grimoire for the history.` });
        playSfx(stage === 'ghost' ? 'good' : 'creak');
      }
    },
    [notify],
  );

  const runEvents = useCallback(
    (seed: string) => {
      const s = gameRef.current;
      const now = Date.now();
      const dd = derive(s, todayIso(now));
      const evs: GameEvent[] = rollEvents({ ctx: dd.ctx, stage: s.pet.stage, intensity: s.settings.horror, now, lastFired: s.lastFired, seed, allTxs: s.transactions });
      if (evs.length === 0) return;
      const lastFired = { ...s.lastFired };
      for (const e of evs) lastFired[e.kind] = now;
      gameRef.current = { ...s, lastFired };
      setGameRaw(gameRef.current);
      for (const e of evs) notify({ id: e.id, title: e.title, text: e.text, fictional: e.fictional });
      playSfx(evs.some((e) => e.fictional) ? 'glitch' : 'creak');
      if (s.settings.horror >= 2 && !s.settings.reducedMotion) {
        setShaking(true);
        setTimeout(() => setShaking(false), 650);
      }
    },
    [notify],
  );

  // Boot: catch up, sync, greet, maybe haunt.
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    if (!gameRef.current.onboarded) return;
    const r = commit((s) => s);
    afterRecompute(r);
    const s = r.state;
    const away = (Date.now() - new Date(store.peekLastSeen() ?? Date.now()).getTime()) / 3_600_000;
    say(away > 1 ? `You were gone ${Math.round(away)} hours. I waited. I did not mind. Much.` : generateLine({ analysis: r.derived.ctx, stage: s.pet.stage, mutations: r.derived.mutations }, s.pet.personality, `boot|${Date.now()}`, s.recentLines).text);
    runEvents(`boot|${todayIso(Date.now())}|${s.pet.name}`);
  }, [commit, afterRecompute, say, runEvents, store]);

  /** All data was deleted from another tab: go back to onboarding and write nothing. */
  const onDeletedElsewhere = useCallback(() => {
    store.adopt();
    stopAmbient();
    stopSpeaking();
    const fresh = defaultState(Date.now());
    gameRef.current = fresh;
    setGameRaw(fresh);
    setNotices([]);
    setBubble('');
    setRitualFor(null);
    setView('status');
    setRecovery(null);
    setDeletedElsewhere(true);
  }, [store]);

  /** Another tab's changes arrive as merged data. Show them without writing them back. */
  const adoptMerged = useCallback((merged: AppData) => {
    const g = fromAppData(merged, Date.now());
    gameRef.current = g;
    skipSave.current = true;
    setGameRaw(g);
  }, []);

  const differs = (a: AppData, b: AppData) => JSON.stringify({ ...a, lastSeen: null }) !== JSON.stringify({ ...b, lastSeen: null });

  // Persist. A deleted game is never written back until onboarding finishes. A stale tab is rejected at the storage boundary.
  useEffect(() => {
    if (!game.onboarded) return;
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    try {
      const sent = toAppData(game, Date.now());
      const merged = store.save(sent);
      setSaveFailed(false);
      if (differs(merged, sent)) adoptMerged(merged);
    } catch (e) {
      if (e instanceof StaleGenerationError) onDeletedElsewhere();
      else setSaveFailed(true);
    }
  }, [game, store, adoptMerged, onDeletedElsewhere]);

  // Once at startup, remove leftovers of older generations. Needs the cross-tab lock, and is skipped quietly without it.
  useEffect(() => {
    store.sweepStale().catch(() => undefined);
  }, [store]);

  // Cross-tab sync: another tab saved, or deleted everything.
  useEffect(() => {
    const sync = () => {
      const st = store.status();
      if (st === 'deleted') return onDeletedElsewhere();
      if (st !== 'changed') return;
      try {
        if (gameRef.current.onboarded) {
          const sent = toAppData(gameRef.current, Date.now());
          const merged = store.refresh(sent);
          if (differs(merged, sent)) adoptMerged(merged);
        } else {
          const data = store.load();
          if ((data.extras.game as { onboarded?: boolean } | undefined)?.onboarded) {
            adoptMerged(data);
            setDeletedElsewhere(false);
          }
        }
      } catch (e) {
        if (e instanceof StaleGenerationError) onDeletedElsewhere();
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith('debt-goblin:v1')) sync();
    };
    const onVisible = () => document.visibilityState === 'visible' && sync();
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [store, adoptMerged, onDeletedElsewhere]);

  useEffect(() => {
    setMuted(game.settings.muted);
    if (game.settings.muted) stopAmbient();
    if (!game.settings.voice) stopSpeaking();
  }, [game.settings.muted, game.settings.voice]);

  // Audio is created only after an intentional interaction (pointer or key), never at page load or on saved-session startup.
  // The ambient hum then starts only when sound is on, the creature is hatched and scares are not off.
  useEffect(() => {
    const go = () => {
      unlockAudio();
      const g = gameRef.current;
      if (!g.settings.muted && g.settings.horror > 0 && g.onboarded) startAmbient();
    };
    window.addEventListener('pointerdown', go);
    window.addEventListener('keydown', go);
    return () => {
      window.removeEventListener('pointerdown', go);
      window.removeEventListener('keydown', go);
    };
  }, []);

  // Self-initiated chatter and occasional haunting.
  useEffect(() => {
    if (!game.onboarded) return;
    const t = setInterval(() => {
      const s = gameRef.current;
      counter.current++;
      if (s.pet.sleeping) return setBubble('zzz...');
      if (counter.current % 4 === 0) runEvents(`tick|${Date.now()}`);
      const dd = derive(s, todayIso(Date.now()));
      const line = generateLine({ analysis: dd.ctx, stage: s.pet.stage, mutations: dd.mutations }, s.pet.personality, `idle|${Date.now()}|${counter.current}`, s.recentLines);
      gameRef.current = { ...gameRef.current, recentLines: [...s.recentLines, line.id].slice(-8) };
      say(line.text);
    }, 24_000);
    return () => clearInterval(t);
  }, [game.onboarded, say, runEvents]);

  useEffect(() => {
    if (game.pet.stage !== 'possession') setDismissed(false);
  }, [game.pet.stage]);

  const setSettings = (p: Partial<GameState['settings']>) => commit((s) => ({ ...s, settings: { ...s.settings, ...p } }));

  const act = (a: CareAction) => {
    const cur = gameRef.current;
    const now = Date.now();
    if (a === 'poke') {
      pokes.current = [...pokes.current.filter((t) => now - t < 6000), now];
      const annoyed = pokes.current.length >= 4;
      const res = applyAction(cur.pet, annoyed ? 'annoy' : 'poke', now);
      commit((s) => ({ ...s, pet: res.pet }));
      playSfx(annoyed ? 'bad' : 'poke');
      const found = !annoyed ? res.found : undefined;
      if (found) {
        commit((s) => addDiaryState(s, `Found a trinket: ${found.replace('-', ' ')}.`));
        say(`I found a ${found.replace('-', ' ')} in my pocket. It is yours now. Sort of.`);
      } else say(pickLine(annoyed ? LINES.ANNOYED[cur.pet.personality] : LINES.POKE[cur.pet.personality], `${now}`));
      return;
    }
    const res = applyAction(cur.pet, a, now);
    commit((s) => ({ ...s, pet: res.pet }));
    playSfx(a === 'annoy' ? 'bad' : 'good');
    const table = a === 'feed' ? LINES.FEED : a === 'comfort' ? LINES.COMFORT : a === 'sleep' ? LINES.SLEEP : a === 'wake' ? LINES.WAKE : LINES.ANNOYED;
    say(pickLine(table[cur.pet.personality], `${now}|${a}`));
  };

  const shred = (n: number) => {
    const now = Date.now();
    let granted = false;
    const r = commit((s) => {
      const res = claimShred(s.pet, s.minigame, n, todayIso(now), now);
      granted = res.granted;
      return res.granted ? { ...s, pet: res.pet, minigame: res.game } : s;
    });
    afterRecompute(r);
    if (granted) {
      playSfx('good');
      say(n >= 12 ? 'Every receipt gone. I feel full of paper and light.' : `${n} receipts eaten. Crunchy.`);
    }
  };

  const talk = () => {
    const s = gameRef.current;
    const line = generateLine({ analysis: d.ctx, stage: s.pet.stage, mutations: d.mutations }, s.pet.personality, `talk|${Date.now()}`, s.recentLines);
    gameRef.current = { ...gameRef.current, recentLines: [...s.recentLines, line.id].slice(-8) };
    playSfx('blip');
    say(line.text);
  };

  const addTx = (tx: Transaction) => {
    let reaction = '';
    const r = commit((s) => {
      const res = addTransaction(s, tx, Date.now());
      reaction = pickLine(LINES.REACT[res.reaction.kind][s.pet.personality], tx.id);
      return res.state;
    });
    afterRecompute(r);
    playSfx(tx.amountCents < 0 && tx.category !== 'transfer' ? 'bad' : 'good');
    const spendLine = r.derived.ctx.txs.some((t) => t.id === tx.id) ? '' : ' It falls outside the current period.';
    say(`${reaction}${spendLine}`);
    runEvents(`add|${tx.id}`);
    setView('status');
  };

  const openPart = (layer: string) => {
    const m = d.mutations.find((x) => x.layers.includes(layer));
    if (!m) return act('poke');
    setSelected(m.id);
    setView('inspect');
    playSfx('blip');
    say(`${titleOf(m)}. ${m.evidence.summary}.`);
  };

  const onSleep = () => {
    act(game.pet.sleeping ? 'wake' : 'sleep');
    if (!game.pet.sleeping) setBubble('zzz...');
  };

  const onSound = () => {
    const muted = !game.settings.muted;
    setSettings({ muted });
    setMuted(muted);
    if (!muted) {
      unlockAudio();
      playSfx('blip');
      if (game.settings.horror > 0) startAmbient();
    }
  };

  const completeRitualUi = (pet: PetState, pact: Pact) => {
    commit((s) => ({ ...s, pet, pacts: [...s.pacts, pact], ritualsCompleted: s.ritualsCompleted + 1, grimoire: addDiary(s.grimoire, todayIso(Date.now()), `Sealed the pact: ${pact.label}.`) }));
    afterRecompute(commit((s) => s));
    say('The pact is sealed. I feel lighter. Your transactions are untouched.');
    setRitualFor(null);
    setView('status');
    setDismissed(true);
  };

  const exportData = () => {
    try {
      const blob = new Blob([JSON.stringify(toAppData(gameRef.current, Date.now()), null, 2)], { type: 'application/json' });
      downloadBlob(blob, 'debt-goblin-export.json');
    } catch {
      setBubble('Export is not available in this browser.');
    }
  };

  const resetPet = () => {
    commit((s) => {
      const fresh = createPet(s.pet.name, s.pet.personality, Date.now());
      return { ...s, pet: fresh, grimoire: emptyGrimoire(), minigame: emptyMiniGame(), pacts: [], ritualsCompleted: 0, lastFired: {}, dialogueLog: [], recentLines: [] };
    });
    say('A fresh start. I remember nothing. Your ledger remembers everything.');
  };

  const startFresh = () => {
    store.startFresh();
    const fresh = defaultState(Date.now());
    gameRef.current = fresh;
    setGameRaw(fresh);
    setRecovery(null);
  };

  /** Resolves to a message to show in Settings when nothing was deleted or something else is worth saying, else null. */
  const deleteAll = async (): Promise<string | null> => {
    let outcome: ResetOutcome;
    try {
      outcome = await store.reset();
    } catch (e) {
      if (e instanceof LockUnavailableError) return e.message;
      return 'Delete all failed and nothing was confirmed deleted. Your data may still be saved. Try again.';
    }
    const current = outcome === 'already-reset' ? store.load() : null;
    if (current && fromAppData(current, Date.now()).onboarded) {
      // Another tab had already deleted everything and has saved new data since. That newer data is not deleted.
      adoptMerged(current);
      return 'Another tab had already deleted all data, and this tab was behind. Nothing newer was removed. This tab now shows the current data. Choose Delete all data again to delete that too.';
    }
    stopAmbient();
    stopSpeaking();
    const fresh = defaultState(Date.now());
    gameRef.current = fresh;
    setGameRaw(fresh);
    setNotices([]);
    setBubble('');
    setView('status');
    setRecovery(null);
    return null;
  };

  if (!game.onboarded) {
    return (
      <Shell game={game} reduced={reduced}>
      {deletedElsewhere && (
        <div className="notices" role="alert">
          <div className="notice fake">
            All data was deleted in another tab. This tab did not save anything. Start again below.
            <button type="button" className="btn tiny alt" onClick={() => setDeletedElsewhere(false)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {recovery && (
        <RecoveryNotice
          store={store}
          issues={recovery.issues}
          skippedRows={skippedRows}
          onDone={() => (store.acknowledgeRecovery(), setRecovery(null))}
          onStartFresh={startFresh}
        />
      )}
        <Onboarding
          state={game}
          today={today}
          setState={(f) => {
            const n = f(gameRef.current);
            gameRef.current = n;
            setGameRaw(n);
          }}
          onFinish={() => {
            const now = Date.now();
            const base = gameRef.current;
            const dd = derive(base, todayIso(now));
            const pet = catchUp({ ...base.pet, lastUpdated: now }, now, moodBaseline(dd.mutations));
            const r = commit((s) => ({ ...s, onboarded: true, pet }));
            afterRecompute(r);
            const line = generateLine({ analysis: r.derived.ctx, stage: r.state.pet.stage, mutations: r.derived.mutations }, r.state.pet.personality, `hatch|${now}`, []);
            say(`I am ${r.state.pet.name}. ${line.text}`);
            playSfx('chime');
          }}
        />
      </Shell>
    );
  }

  const pet = game.pet;
  const possessed = pet.stage === 'possession' && !dismissed && game.settings.horror > 0;
  const layers = d.mutations.flatMap((m) => m.layers);
  const report = buildIncidentReport({ analysis: d.ctx, stage: pet.stage, mutations: d.mutations });
  const buttons: { label: string; on: () => void; active?: boolean; pressed?: boolean }[] = [
    { label: 'Interact', on: () => setView('interact'), active: view === 'interact' },
    { label: 'Inspect', on: () => setView('inspect'), active: view === 'inspect' },
    { label: 'Grimoire', on: () => setView('grimoire'), active: view === 'grimoire' },
    { label: 'Ritual', on: () => (setRitualFor(null), setView('ritual')), active: view === 'ritual' },
    { label: pet.sleeping ? 'Wake' : 'Sleep', on: onSleep, pressed: pet.sleeping },
    { label: game.settings.muted ? 'Sound: off' : 'Sound: on', on: onSound, pressed: game.settings.muted },
  ];

  return (
    <Shell game={game} reduced={reduced}>
      <header className="title">
        <h1 className="logo">DEBT GOBLIN</h1>
        <p className="tagline">Your spending habits have come back to haunt you.</p>
      </header>
      {deletedElsewhere && (
        <div className="notices" role="alert">
          <div className="notice fake">
            All data was deleted in another tab. This tab did not save anything. Start again below.
            <button type="button" className="btn tiny alt" onClick={() => setDeletedElsewhere(false)}>
              Dismiss
            </button>
          </div>
        </div>
      )}
      {recovery && (
        <RecoveryNotice
          store={store}
          issues={recovery.issues}
          skippedRows={skippedRows}
          onDone={() => (store.acknowledgeRecovery(), setRecovery(null))}
          onStartFresh={startFresh}
        />
      )}
      {saveFailed && (
        <div className="notices" role="alert">
          <div className="notice fake">Your data could not be saved. Browser storage is full or blocked. Export your data now so nothing is lost.</div>
        </div>
      )}
      {notices.length > 0 && (
        <div className="notices" role="region" aria-label="Notices">
          {notices.map((n) => (
            <div key={n.id} className={`notice ${n.fictional ? 'fake' : ''}`} role="status">
              <strong>{n.title}</strong>
              <span>{n.text}</span>
              <button type="button" className="btn tiny" onClick={() => setNotices((l) => l.filter((x) => x.id !== n.id))}>
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}
      {possessed && (
        <section className="possession possession-brief" aria-label="Possession">
          <h2>{pet.name.toUpperCase()} IS POSSESSED</h2>
          <p>
            Your spending has taken hold of it. {d.mutations.filter((m) => !m.benign).length} mutations are active. Click one on the creature, or open the details below.
          </p>
          <details className="incident" open={showReport} onToggle={(e) => setShowReport((e.currentTarget as HTMLDetailsElement).open)}>
            <summary>Incident details</summary>
            <ul className="report">
              {report.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </details>
          <div className="row">
            <button type="button" className="btn" onClick={() => (setRitualFor(null), setView('ritual'))}>
              Begin exorcism
            </button>
            <button type="button" className="btn alt" onClick={() => setDismissed(true)}>
              Dismiss
            </button>
          </div>
        </section>
      )}
      <div className="layout">
        <div className="console-wrap">
          {possessed && <EscapeFx vessel={game.vessel} reduced={reduced} />}
          <div className={`console ${possessed ? 'broken' : ''} ${shaking ? 'shake' : ''}`}>
            <div className="console-top">
              <span className="brand">GOBLINTCHI</span>
              <span className="led" aria-hidden />
            </div>
            <div className="bezel">
              <div className="screen">
                <PetCanvas
                  stage={pet.stage}
                  vessel={game.vessel}
                  layers={layers}
                  sleeping={pet.sleeping}
                  mood={pet.mood}
                  corruption={pet.corruption}
                  reducedMotion={reduced}
                  horror={game.settings.horror}
                  label={`${pet.name}, a ${pet.stage} creature. ${pet.sleeping ? 'Asleep.' : 'Awake.'}`}
                  highlight={view === 'inspect' ? (d.mutations.find((m) => m.id === selected) ?? d.mutations[0])?.layers : undefined}
                  onPart={openPart}
                  onBody={() => act('poke')}
                />
                <div className="bubble" aria-live="polite">
                  {bubble || `${pet.name} stirs.`}
                </div>
                <div className="hud" aria-hidden>
                  HP {d.ctx.health.health} | {pet.stage.toUpperCase()}
                </div>
                <div className="scanlines" aria-hidden />
              </div>
            </div>
            <div className="buttons" role="group" aria-label="Console buttons">
              {buttons.map((b) => (
                <button key={b.label} type="button" className={`cbtn ${b.active ? 'active' : ''}`} aria-pressed={b.pressed} onClick={b.on}>
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <section className="panel" aria-label="Details">
          <nav className="tabs" aria-label="Sections">
            {TABS.map((t) => (
              <button key={t.id} type="button" className={`tab ${view === t.id ? 'on' : ''}`} aria-current={view === t.id ? 'page' : undefined} onClick={() => setView(t.id)}>
                {t.label}
              </button>
            ))}
          </nav>
          <div className="panel-body">
            {view === 'status' && <StatusView state={game} d={d} today={today} onInspect={(id) => (setSelected(id), setView('inspect'))} onNav={(v) => setView(v as View)} />}
            {view === 'interact' && <InteractView state={game} d={d} today={today} onAct={act} onTalk={talk} onShred={shred} />}
            {view === 'inspect' && <InspectView state={game} d={d} today={today} selected={selected} onSelect={setSelected} txById={txById} onRitual={(id) => (setRitualFor(id), setView('ritual'))} />}
            {view === 'grimoire' && <GrimoireView state={game} d={d} today={today} />}
            {view === 'ritual' && <RitualView key={ritualFor ?? 'any'} mutations={d.mutations} pet={pet} today={today} reduced={reduced} initialMutation={ritualFor} onComplete={completeRitualUi} onCancel={() => setView('status')} />}
            {view === 'add' && (
              <div>
                <h3>Add expense</h3>
                <p className="small">{pet.name} will react and may evolve.</p>
                <AddExpenseForm state={game} defaultDate={d.asOf > today ? today : d.asOf} onAdd={addTx} />
              </div>
            )}
            {view === 'ledger' && (
              <LedgerView
                state={game}
                d={d}
                today={today}
                onSetCategory={(id, cat) => {
                  const r = commit((s) => {
                    const t = s.transactions.find((x) => x.id === id);
                    return { ...s, config: t ? setMerchantCategory(s.config, t.description, cat) : s.config, transactions: s.transactions.map((x) => (x.id === id ? { ...x, category: cat } : x)) };
                  });
                  afterRecompute(r);
                  say('Recategorized. I will see it differently now.');
                }}
                onDelete={(id) => afterRecompute(commit((s) => ({ ...s, transactions: s.transactions.filter((t) => t.id !== id) })))}
                onConfig={(config) => afterRecompute(commit((s) => ({ ...s, config })))}
                onImport={(txs, note) => {
                  afterRecompute(commit((s) => ({ ...s, transactions: txs })));
                  say(note);
                }}
              />
            )}
            {view === 'parallel' && <ParallelView state={game} d={d} today={today} />}
            {view === 'settings' && (
              <SettingsView
                state={game}
                d={d}
                today={today}
                onSettings={setSettings}
                onBudget={(budget) => afterRecompute(commit((s) => ({ ...s, budget })))}
                onReset={resetPet}
                onDeleteAll={deleteAll}
                onExport={exportData}
                hasReport={pet.stage === 'possession'}
                onReport={() => (setDismissed(false), setShowReport(true), setView('status'))}
              />
            )}
          </div>
        </section>
      </div>
      <footer className="foot">Debt Goblin is a game. Not financial advice. Your ledger stays in this browser. Optional camera and voice features have their own disclosures in Settings.</footer>
    </Shell>
  );
}

function addDiaryState(s: GameState, text: string): GameState {
  return { ...s, grimoire: addDiary(s.grimoire, todayIso(Date.now()), text) };
}

function Shell({ game, reduced, children }: { game: GameState; reduced: boolean; children: React.ReactNode }) {
  const dark = Math.min(0.6, game.pet.corruption / 150);
  return (
    <div className={`app stage-${game.pet.stage} horror-${game.settings.horror} ${reduced ? 'reduced' : ''}`} style={{ ['--dark' as string]: dark }}>
      {children}
    </div>
  );
}
