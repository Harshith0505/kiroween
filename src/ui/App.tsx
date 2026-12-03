import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { generateLine, buildIncidentReport, PERSONALITIES } from '../dialogue';
import { rollEvents } from '../events';
import type { GameEvent } from '../events';
import { setMerchantCategory } from '../finance';
import type { Transaction } from '../finance';
import { addDiary, emptyGrimoire } from '../grimoire';
import { audioUnlocked, canSpeak, startAmbient, playSfx, setMuted, setSfxEnabled, stopAmbient, stopSpeaking, getVoiceProvider, onSpeakingChange, unlockAudio } from '../interaction';
import { applyAction, claimShred, createPet, catchUp, emptyMiniGame, moodBaseline } from '../pet';
import type { CareAction, PetState, Stage } from '../pet';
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
import { PossessionLunge } from './PossessionLunge';
import { NoticeDock } from './Notices';
import { IncidentFile } from './CaseFile';
import type { Notice } from './Notices';
import { Icon } from './Icons';
import { Backdrop, BezelDrips, DeviceDeco, LogoDrips, PanelSpider, Peeker } from './Haunt';
import type { HauntPoke } from './Haunt';
import type { IconName } from './Icons';
import { claimLunge, lungeLine, lungeMode, lungeReason } from './lunge';
import { downloadBlob } from './download';
import { formatMoney } from '../util';
import { LINES, pickLine, titleOf } from './lines';
import { addTransaction, defaultState, derive, fromAppData, recompute, setTransactionLocation, todayIso, toAppData } from './state';
import type { GameState } from './state';
import './styles.css';
import './console.css';
import './screens.css';
import './haunt.css';

type View = 'status' | 'interact' | 'inspect' | 'grimoire' | 'ritual' | 'add' | 'ledger' | 'parallel' | 'atlas' | 'settings';

/** The Haunted Atlas and its globe are a separate chunk, loaded only when the tab is opened. */
const AtlasView = lazy(() => import('../atlas/AtlasView'));

const TABS: { id: View; label: string; icon: IconName; tip: string }[] = [
  { id: 'status', label: 'Status', icon: 'status', tip: 'Status: this month in numbers and what the creature is reacting to' },
  { id: 'add', label: 'Add expense', icon: 'add', tip: 'Add expense: type in one purchase or refund by hand' },
  { id: 'ledger', label: 'Ledger', icon: 'ledger', tip: 'Ledger: every transaction, categories and CSV import' },
  { id: 'parallel', label: 'Parallel Universe', icon: 'parallel', tip: 'Parallel Universe: a hypothetical creature if you spent less' },
  { id: 'atlas', label: 'Haunted Atlas', icon: 'atlas', tip: 'Haunted Atlas: a globe of the places named in your recorded spending, and Goblin Wrapped, your year in review' },
  { id: 'settings', label: 'Settings', icon: 'settings', tip: 'Settings: creature, audio, accessibility, budget and your data' },
];

/** Panel heading per view, used by the "you are here" trail. */
/** Lines for the decorative backdrop Easter eggs. Flavour only: they never mention or change real numbers. */
const SCENERY_LINES = {
  moon: ['Stop poking the moon. It has a lease.', 'The moon saw your receipts too.', 'Shh. The moon is counting your subscriptions.', 'You woke the moon. It wants a refund.'],
  cabinet: ['INSERT DEBT TO CONTINUE. Kidding. Mostly.', 'That cabinet ate my last coin in 1994.', 'HIGH SCORE: whoever spent the least. Not you.', 'Player 2 has been waiting since the last payday.'],
};

const VIEW_TITLE: Record<View, string> = { status: 'Status', interact: 'Interact', inspect: 'Inspect', grimoire: 'Grimoire', ritual: 'Ritual', add: 'Add expense', ledger: 'Ledger', parallel: 'Parallel Universe', atlas: 'Haunted Atlas', settings: 'Settings' };

/** Each personality speaks in its own bubble style and label. */
const BUBBLE_LABEL: Record<string, string> = {
  'sarcastic-accountant': 'Ledger note',
  'chaotic-goblin': 'Goblin screech',
  'passive-aggressive-ghost': 'A gentle reminder',
  'dramatic-victorian-demon': 'A proclamation',
  'corporate-lich': 'Memo from the Lich',
};

interface LungeState {
  line: string;
  mode: 'full' | 'still';
  origin: DOMRect | null;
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
  const [toastId, setToastId] = useState<string | null>(null);
  const [trayOpen, setTrayOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [lunge, setLunge] = useState<LungeState | null>(null);
  const [speaking, setSpeakingUi] = useState(false);
  const [chatty, setChatty] = useState(false);
  const [reactKey, setReactKey] = useState(0);
  const [celebrate, setCelebrate] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);
  /** The claim-form stamp: a short "filed" mark on the panel after a transaction is added. Presentational only. */
  const [filed, setFiled] = useState<{ key: number; text: string } | null>(null);
  const filedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelBodyRef = useRef<HTMLDivElement>(null);
  const chattyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const celebrateTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const prevStage = useRef<Stage | null>(null);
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
    if (s.settings.voice && !s.settings.muted) getVoiceProvider().speak(text, s.pet.personality, { voiceURI: s.settings.voiceURI });
    // The mouth flaps briefly for every new line, spoken aloud or not.
    setChatty(true);
    if (chattyTimer.current) clearTimeout(chattyTimer.current);
    chattyTimer.current = setTimeout(() => setChatty(false), Math.min(2600, 500 + text.length * 22));
  }, []);

  /** Easter egg: poking the moon or the DEBT-MAN cabinet in the backdrop. A squeak and a line, nothing else changes. */
  const pokes2 = useRef(0);
  const pokeScenery = useCallback(
    (what: HauntPoke) => {
      const i = pokes2.current++;
      playSfx(what === 'moon' ? 'creak' : 'blip');
      say(what === 'moon' ? SCENERY_LINES.moon[i % SCENERY_LINES.moon.length] : SCENERY_LINES.cabinet[i % SCENERY_LINES.cabinet.length]);
    },
    [say],
  );

  /** Short celebration on the device for artifacts, badges and good evolutions. Presentational only. */
  const party = useCallback(() => {
    setCelebrate(true);
    if (celebrateTimer.current) clearTimeout(celebrateTimer.current);
    celebrateTimer.current = setTimeout(() => setCelebrate(false), 1600);
  }, []);

  /** Possession Lunge. Gated by horror, motion settings and a 90 s in-memory cooldown. Never touches game state. */
  const requestLunge = useCallback((seed: string) => {
    const s = gameRef.current;
    if (!s.onboarded) return;
    const mode = lungeMode(s.settings);
    if (mode === 'off' || !claimLunge(Date.now())) return;
    const line = lungeLine(seed);
    setLunge({ line, mode, origin: screenRef.current?.getBoundingClientRect() ?? null });
    playSfx('glitch');
    if (mode === 'full') setTimeout(() => playSfx('bad'), 1500);
    if (s.settings.voice && !s.settings.muted) getVoiceProvider().speak(line, s.pet.personality, { voiceURI: s.settings.voiceURI });
  }, []);

  /** New notices go to the top of the tray (newest first, the last 12 kept) and the newest one shows in the toast slot. */
  const notify = useCallback((n: Notice) => {
    setNotices((l) => [{ ...n, read: false }, ...l.filter((x) => x.id !== n.id)].slice(0, 12));
    setToastId(n.id);
  }, []);
  // The toast slot is brief: after 9 s the notice retires to the tray (still unread there).
  useEffect(() => {
    if (!toastId) return;
    const t = setTimeout(() => setToastId(null), 9000);
    return () => clearTimeout(t);
  }, [toastId]);
  const dismissNotice = useCallback((id: string) => setNotices((l) => l.filter((x) => x.id !== id)), []);
  const toggleTray = useCallback(() => {
    setTrayOpen((o) => !o);
    setNotices((l) => (l.some((x) => !x.read) ? l.map((x) => ({ ...x, read: true })) : l));
  }, []);

  const afterRecompute = useCallback(
    (r: ReturnType<typeof recompute>) => {
      if (r.awarded.length > 0 || r.badges.length > 0 || (r.evolved && r.state.pet.stage !== 'possession')) party();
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
    [notify, party],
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
      if (lungeReason({ stage: s.pet.stage, events: evs.map((e) => e.kind) })) requestLunge(`event|${evs[0].id}`);
    },
    [notify, requestLunge],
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
    if (!game.settings.voice || game.settings.muted) stopSpeaking();
  }, [game.settings.muted, game.settings.voice]);

  // Sound effects switch, separate from mute. Turning it back on resumes the hum only if audio was already unlocked.
  const sfxOn = game.settings.sfx !== false;
  useEffect(() => {
    setSfxEnabled(sfxOn);
    const g = gameRef.current;
    if (sfxOn && audioUnlocked() && !g.settings.muted && g.settings.horror > 0 && g.onboarded) startAmbient();
  }, [sfxOn]);

  useEffect(() => onSpeakingChange(setSpeakingUi), []);
  useEffect(
    () => () => {
      if (chattyTimer.current) clearTimeout(chattyTimer.current);
      if (celebrateTimer.current) clearTimeout(celebrateTimer.current);
      if (filedTimer.current) clearTimeout(filedTimer.current);
    },
    [],
  );

  // Lunge trigger (a): the stage moves into possession during this session. The first stage seen after boot or
  // hatching is only a baseline, so loading a possessed save or hatching never lunges.
  useEffect(() => {
    if (!game.onboarded) {
      prevStage.current = null;
      return;
    }
    const prev = prevStage.current;
    prevStage.current = game.pet.stage;
    if (prev === null) {
      prevStage.current = gameRef.current.pet.stage;
      return;
    }
    if (lungeReason({ prevStage: prev, stage: game.pet.stage })) requestLunge(`stage|${game.pet.name}|${Date.now()}`);
  }, [game.onboarded, game.pet.stage, game.pet.name, requestLunge]);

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
      if (s.settings.chatter === false) return;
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

  // The panel scrolls inside itself on desktop: start each view at its top.
  useEffect(() => {
    if (panelBodyRef.current) panelBodyRef.current.scrollTop = 0;
  }, [view]);

  const setSettings = (p: Partial<GameState['settings']>) => commit((s) => ({ ...s, settings: { ...s.settings, ...p } }));

  const act = (a: CareAction) => {
    const cur = gameRef.current;
    const now = Date.now();
    if (a !== 'sleep' && a !== 'wake') setReactKey((k) => k + 1);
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
    const before = gameRef.current.pet.stage;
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
    // Lunge trigger (b): feeding it while it is already possessed. Moving into possession is trigger (a).
    if (lungeReason({ prevStage: before, stage: r.state.pet.stage, added: true }) === 'fed') requestLunge(`fed|${tx.id}`);
    runEvents(`add|${tx.id}`);
    setView('status');
    setFiled({ key: Date.now(), text: `${tx.description} · ${formatMoney(tx.amountCents)}` });
    if (filedTimer.current) clearTimeout(filedTimer.current);
    filedTimer.current = setTimeout(() => setFiled(null), 2200);
  };

  /** Navigate from a button. On narrow screens the panel sits below the console, so bring it into view. */
  const go = (v: View) => {
    setCsvOpen(false);
    setView(v);
    const narrow = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 860px)').matches;
    if (narrow) requestAnimationFrame(() => panelRef.current?.scrollIntoView?.({ block: 'start', behavior: reduced ? 'auto' : 'smooth' }));
  };

  const backToConsole = () => {
    setView('status');
    const narrow = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 860px)').matches;
    if (narrow) requestAnimationFrame(() => screenRef.current?.scrollIntoView?.({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }));
  };

  const testVoice = () => {
    const s = gameRef.current;
    unlockAudio();
    getVoiceProvider().speak(`I am ${s.pet.name}. This is how I sound. Try not to feed me.`, s.pet.personality, { voiceURI: s.settings.voiceURI });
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
      {deletedElsewhere && <DeletedElsewhere onDismiss={() => setDeletedElsewhere(false)} />}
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
  const buttons: { label: string; icon: IconName; tip: string; on: () => void; active?: boolean; pressed?: boolean; kind: 'view' | 'toggle' }[] = [
    { label: 'Interact', icon: 'interact', tip: 'Feed, comfort, poke or play with the creature', on: () => go('interact'), active: view === 'interact', kind: 'view' },
    { label: 'Inspect', icon: 'inspect', tip: 'See each mutation, the body part it grew on and the transactions behind it', on: () => go('inspect'), active: view === 'inspect', kind: 'view' },
    { label: 'Grimoire', icon: 'grimoire', tip: 'The journal: evidence, evolutions, pacts, artifacts, badges and the share card', on: () => go('grimoire'), active: view === 'grimoire', kind: 'view' },
    { label: 'Ritual', icon: 'ritual', tip: 'Exorcise a mutation by pledging a real recovery action', on: () => (setRitualFor(null), go('ritual')), active: view === 'ritual', kind: 'view' },
    { label: pet.sleeping ? 'Wake' : 'Sleep', icon: pet.sleeping ? 'wake' : 'sleep', tip: pet.sleeping ? 'Wake the creature up' : 'Put the creature to sleep (it stops walking and talking)', on: onSleep, pressed: pet.sleeping, kind: 'toggle' },
    { label: game.settings.muted ? 'Sound: off' : 'Sound: on', icon: game.settings.muted ? 'soundOff' : 'soundOn', tip: game.settings.muted ? 'All sound is muted. Press to turn sound on' : 'Sound is on. Press to mute everything', on: onSound, pressed: game.settings.muted, kind: 'toggle' },
  ];
  // Without speech synthesis the goblin stays silent, so the speaking indicator never shows.
  const voiceOn = game.settings.voice && !game.settings.muted && canSpeak();
  const personalityName = PERSONALITIES[pet.personality]?.name ?? pet.personality;

  return (
    <Shell game={game} reduced={reduced} onPoke={pokeScenery}>
      <header className="topbar">
        <div className="title">
          <h1 className="logo">
            DEBT GOB<span className="flick hx">L</span>IN
            <LogoDrips />
          </h1>
          <Peeker className="peek-logo" />
          <p className="tagline">Your spending habits have come back to haunt you.</p>
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <button key={t.id} type="button" title={t.tip} className={`tab ${view === t.id ? 'on' : ''}`} aria-current={view === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
              <Icon name={t.icon} />
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main id="main" className={`layout ${view === 'atlas' ? 'atlas-open' : ''}`}>
        <NoticeDock
          notices={notices}
          toastId={toastId}
          open={trayOpen}
          onToggle={toggleTray}
          onDismiss={dismissNotice}
          onDismissAll={() => (setNotices([]), setTrayOpen(false))}
          alerts={
            (deletedElsewhere || recovery || saveFailed) && (
              <div className="dock-alerts">
                {deletedElsewhere && <DeletedElsewhere onDismiss={() => setDeletedElsewhere(false)} />}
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
                    <div className="notice fake notice-system">
                      <Icon name="warn" size={18} />
                      <span>Your data could not be saved. Browser storage is full or blocked. Export your data now so nothing is lost.</span>
                      <button type="button" className="btn tiny" onClick={exportData}>
                        Export now
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          }
        />
        <div className="console-wrap">
          <div className="aura" aria-hidden />
          {possessed && <EscapeFx vessel={game.vessel} reduced={reduced} />}
          <div className={`console ${possessed ? 'broken' : ''} ${shaking ? 'shake' : ''} ${celebrate ? 'celebrate' : ''}`}>
            <DeviceDeco />
            <div className="console-top">
              <span className="brand">GOBLINTCHI</span>
              <span className="persona" title={`Personality: ${personalityName}. Change it in Settings, Creature.`}>
                {personalityName}
              </span>
              <span className="led" aria-hidden />
            </div>
            <div className="bezel">
              <span className="model-mark" aria-hidden>
                DG-13 <b>·</b> CURSED DOT MATRIX
              </span>
              <BezelDrips />
              <div ref={screenRef} className={`screen ${lunge ? 'lunging' : ''}`}>
                <PetCanvas
                  stage={pet.stage}
                  vessel={game.vessel}
                  layers={layers}
                  sleeping={pet.sleeping}
                  mood={pet.mood}
                  energy={pet.energy}
                  calm={game.settings.effects === 'calm'}
                  corruption={pet.corruption}
                  reducedMotion={reduced}
                  horror={game.settings.horror}
                  label={`${pet.name}, a ${pet.stage} creature. ${pet.sleeping ? 'Asleep.' : 'Awake.'}`}
                  highlight={view === 'inspect' ? (d.mutations.find((m) => m.id === selected) ?? d.mutations[0])?.layers : undefined}
                  onPart={openPart}
                  onBody={() => act('poke')}
                  speaking={!pet.sleeping && (speaking || chatty)}
                  paused={!!lunge}
                  reactKey={reactKey}
                />
                <div className="hud" aria-hidden>
                  HP {d.ctx.health.health} | {pet.stage.toUpperCase()}
                </div>
                <div className="scanlines" aria-hidden />
                {celebrate && (
                  <div className="sparkles" aria-hidden>
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                  </div>
                )}
              </div>
              <div className={`bubble voice-${pet.personality} ${speaking ? 'speaking' : ''}`} aria-live="polite">
                <span className="bubble-who" aria-hidden>
                  {BUBBLE_LABEL[pet.personality] ?? personalityName}
                  {voiceOn && (
                    <span className="speaking-ind" title={speaking ? 'Speaking aloud with your browser voice' : 'Voice on: lines are read aloud by your browser'}>
                      <Icon name="voice" size={12} />
                      {speaking ? 'speaking' : 'voice on'}
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </span>
                {bubble || `${pet.name} stirs.`}
              </div>
            </div>
            <div className="buttons" role="group" aria-label="Console buttons">
              {buttons.map((b) => (
                <button key={b.label} type="button" title={b.tip} className={`cbtn cbtn-${b.kind} ${b.active ? 'active' : ''}`} aria-pressed={b.pressed} onClick={b.on}>
                  <Icon name={b.icon} />
                  {b.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {possessed && (
          <section className="possession possession-brief" aria-label="Possession">
            <h2>{pet.name.toUpperCase()} IS POSSESSED</h2>
            <p>
              {d.mutations.filter((m) => !m.benign).length} mutations active. Tap one on the creature to see why.
            </p>
            <details className="incident" open={showReport} onToggle={(e) => setShowReport((e.currentTarget as HTMLDetailsElement).open)}>
              <summary>Incident details</summary>
              <IncidentFile lines={report} name={pet.name} stage={pet.stage} corruption={d.ctx.health.corruption} health={d.ctx.health.health} />
            </details>
            <div className="row">
              <button type="button" className="btn" onClick={() => (setRitualFor(null), go('ritual'))}>
                Begin exorcism
              </button>
              <button type="button" className="btn alt" onClick={() => setDismissed(true)}>
                Dismiss
              </button>
            </div>
          </section>
        )}
        <section ref={panelRef} className="panel" aria-label="Details">
          <div className="panel-head">
            <p className="trail">
              <span className="trail-root">Console</span>
              <span aria-hidden> / </span>
              <span className="trail-here">{VIEW_TITLE[view]}</span>
            </p>
            {view !== 'status' && (
              <button type="button" className="btn tiny alt back" onClick={backToConsole} title="Return to the status overview next to the creature">
                <Icon name="back" size={14} />
                Back to console
              </button>
            )}
          </div>
          <i className="panel-light hx" aria-hidden />
          <PanelSpider horror={game.settings.horror} still={reduced || game.settings.effects === 'calm'} />
          {filed && (
            <p key={filed.key} className="filed-stamp" aria-hidden>
              <b>Filed</b>
              <span>{filed.text}</span>
            </p>
          )}
          <div className="panel-body" ref={panelBodyRef}>
            <div className="view" key={view}>
            {view === 'status' && <StatusView state={game} d={d} today={today} onInspect={(id) => (setSelected(id), setView('inspect'))} onNav={(v) => (v === 'csv' ? (go('ledger'), setCsvOpen(true)) : go(v as View))} />}
            {view === 'interact' && <InteractView state={game} d={d} today={today} onAct={act} onTalk={talk} onShred={shred} />}
            {view === 'inspect' && <InspectView state={game} d={d} today={today} selected={selected} onSelect={setSelected} txById={txById} onRitual={(id) => (setRitualFor(id), setView('ritual'))} onNav={(v) => go(v as View)} />}
            {view === 'grimoire' && <GrimoireView state={game} d={d} today={today} onNav={(v) => (v === 'ritual' && setRitualFor(null), go(v as View))} />}
            {view === 'ritual' && <RitualView key={ritualFor ?? 'any'} mutations={d.mutations} pet={pet} today={today} reduced={reduced} initialMutation={ritualFor} onComplete={completeRitualUi} onCancel={() => setView('status')} />}
            {view === 'add' && (
              <div className="add-view">
                <h2>Add expense</h2>
                <p className="small">File a claim by hand. {pet.name} will react and may evolve.</p>
                <div className="claim-sheet">
                  <div className="claim-head" aria-hidden>
                    <span className="claim-form-no">Form DG-13</span>
                    <span className="claim-title">Claim of expense</span>
                    <span className="claim-no">No. {String(game.transactions.length + 1).padStart(4, '0')}</span>
                    <span className="claim-for">Filed for: {pet.name}</span>
                  </div>
                  <AddExpenseForm state={game} defaultDate={d.asOf > today ? today : d.asOf} onAdd={addTx} claim />
                </div>
                <p className="help add-notes">
                  Tick Money in for a refund or income. Many at once?{' '}
                  <button type="button" className="linkish" onClick={() => (go('ledger'), setCsvOpen(true))}>
                    Use your own CSV
                  </button>
                  .
                </p>
              </div>
            )}
            {view === 'ledger' && (
              <LedgerView
                state={game}
                d={d}
                today={today}
                onNav={(v) => go(v as View)}
                csvOpen={csvOpen}
                onSetCategory={(id, cat) => {
                  const r = commit((s) => {
                    const t = s.transactions.find((x) => x.id === id);
                    return { ...s, config: t ? setMerchantCategory(s.config, t.description, cat) : s.config, transactions: s.transactions.map((x) => (x.id === id ? { ...x, category: cat } : x)) };
                  });
                  afterRecompute(r);
                  say('Recategorized. I will see it differently now.');
                }}
                onSetLocation={(id, text) => {
                  // Same path as a category edit: replace that transaction by id. Only its location changes.
                  afterRecompute(commit((s) => setTransactionLocation(s, id, text) ?? s));
                  say(text ? 'Noted where the merchant is. The Haunted Atlas will pin it.' : 'Location cleared. That receipt is unmapped again.');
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
            {view === 'atlas' && (
              <Suspense fallback={<p className="small atlas-loading-note">Unrolling the haunted map…</p>}>
                <AtlasView state={game} d={d} onNav={(v) => (v === 'csv' ? (go('ledger'), setCsvOpen(true)) : go(v as View))} />
              </Suspense>
            )}
            {view === 'settings' && (
              <SettingsView
                state={game}
                d={d}
                today={today}
                onSettings={setSettings}
                onPersonality={(personality) => {
                  commit((s) => ({ ...s, pet: { ...s.pet, personality } }));
                  say(pickLine(LINES.WAKE[personality], `persona|${Date.now()}`));
                }}
                onTestVoice={testVoice}
                onNav={(v) => go(v as View)}
                saveFailed={saveFailed}
                onBudget={(budget) => afterRecompute(commit((s) => ({ ...s, budget })))}
                onReset={resetPet}
                onDeleteAll={deleteAll}
                onExport={exportData}
                hasReport={pet.stage === 'possession'}
                onReport={() => (setDismissed(false), setShowReport(true), setView('status'))}
              />
            )}
            </div>
          </div>
        </section>
      </main>
      <footer className="foot">Debt Goblin is a game. Not financial advice. Your ledger stays in this browser. Optional camera and voice features have their own disclosures in Settings.</footer>
      {lunge && (
        <PossessionLunge name={pet.name} stage={pet.stage} vessel={game.vessel} layers={layers} line={lunge.line} mode={lunge.mode} origin={lunge.origin} onDone={() => setLunge(null)} />
      )}
    </Shell>
  );
}

function DeletedElsewhere({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div className="notices" role="alert">
      <div className="notice fake notice-system">
        <Icon name="warn" size={18} />
        <span>All data was deleted in another tab. This tab did not save anything. Start again below.</span>
        <button type="button" className="btn tiny alt" onClick={onDismiss}>
          Dismiss
        </button>
      </div>
    </div>
  );
}

function addDiaryState(s: GameState, text: string): GameState {
  return { ...s, grimoire: addDiary(s.grimoire, todayIso(Date.now()), text) };
}

function Shell({ game, reduced, onPoke, children }: { game: GameState; reduced: boolean; onPoke?: (what: HauntPoke) => void; children: React.ReactNode }) {
  const dark = Math.min(0.6, game.pet.corruption / 150);
  const st = game.settings;
  const cls = ['app', `stage-${game.pet.stage}`, `horror-${st.horror}`, reduced ? 'reduced' : '', st.effects === 'calm' ? 'fx-calm' : '', st.largeText ? 'text-large' : ''].filter(Boolean).join(' ');
  return (
    <div className={cls} style={{ ['--dark' as string]: dark }}>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <Backdrop stage={game.pet.stage} horror={st.horror} still={reduced || st.effects === 'calm'} onPoke={onPoke} />
      {children}
    </div>
  );
}
