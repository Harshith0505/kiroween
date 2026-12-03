import { PERSONALITIES } from '../dialogue';
import type { PersonalityId } from '../pet';

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** A browser or operating-system voice, as reported by speechSynthesis.getVoices(). Never a custom or AI voice. */
export interface VoiceInfo {
  uri: string;
  name: string;
  lang: string;
  /** True when the browser says the voice runs on this device (no network). */
  local: boolean;
  isDefault: boolean;
}

export interface SpeakOptions {
  /** voiceURI chosen in Settings. Falls back to the automatic pick when missing or no longer installed. */
  voiceURI?: string;
}

/**
 * Per-personality delivery on top of the rate and pitch in PERSONALITIES: a pause between sentences and a
 * small tuning nudge so the five creatures sound different even when the browser offers a single voice.
 */
export const VOICE_STYLE: Record<PersonalityId, { pauseMs: number; rate: number; pitch: number }> = {
  'sarcastic-accountant': { pauseMs: 320, rate: 1, pitch: 1 },
  'chaotic-goblin': { pauseMs: 120, rate: 0.92, pitch: 0.95 },
  'passive-aggressive-ghost': { pauseMs: 520, rate: 1, pitch: 1 },
  'dramatic-victorian-demon': { pauseMs: 650, rate: 1, pitch: 1 },
  'corporate-lich': { pauseMs: 380, rate: 1, pitch: 1.05 },
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Final rate and pitch for a personality, kept inside the range every browser accepts comfortably. */
export function voiceParams(personality: PersonalityId): { rate: number; pitch: number; pauseMs: number } {
  const base = PERSONALITIES[personality]?.voice ?? { rate: 1, pitch: 1 };
  const style = VOICE_STYLE[personality] ?? { pauseMs: 300, rate: 1, pitch: 1 };
  return { rate: clamp(base.rate * style.rate, 0.6, 1.4), pitch: clamp(base.pitch * style.pitch, 0.4, 1.6), pauseMs: style.pauseMs };
}

type SynthVoice = { voiceURI?: string; name?: string; lang?: string; localService?: boolean; default?: boolean };

function synth(): (SpeechSynthesis & { getVoices?: () => SynthVoice[] }) | null {
  return canSpeak() ? (window.speechSynthesis as SpeechSynthesis & { getVoices?: () => SynthVoice[] }) : null;
}

function rawVoices(): SynthVoice[] {
  const s = synth();
  try {
    return typeof s?.getVoices === 'function' ? s.getVoices() ?? [] : [];
  } catch {
    return [];
  }
}

/** Installed voices, sorted by name so the list and the automatic pick are stable. Empty when unsupported. */
export function listVoices(): VoiceInfo[] {
  return rawVoices()
    .filter((v) => !!v && typeof v.name === 'string')
    .map((v) => ({ uri: v.voiceURI || v.name || '', name: v.name ?? '', lang: v.lang ?? '', local: v.localService !== false, isDefault: !!v.default }))
    .sort((a, b) => a.name.localeCompare(b.name) || a.uri.localeCompare(b.uri));
}

/**
 * Many browsers load voices asynchronously and announce them with `voiceschanged`. Calls `cb` once now and on
 * every change. Returns an unsubscribe function. Safe without speech support.
 */
export function onVoicesChanged(cb: (voices: VoiceInfo[]) => void): () => void {
  cb(listVoices());
  const s = synth() as (EventTarget & { onvoiceschanged?: unknown }) | null;
  if (!s) return () => undefined;
  const h = () => cb(listVoices());
  if (typeof s.addEventListener === 'function') {
    s.addEventListener('voiceschanged', h);
    return () => s.removeEventListener('voiceschanged', h);
  }
  s.onvoiceschanged = h;
  return () => {
    if (s.onvoiceschanged === h) s.onvoiceschanged = null;
  };
}

const ORDER: PersonalityId[] = ['sarcastic-accountant', 'chaotic-goblin', 'passive-aggressive-ghost', 'dramatic-victorian-demon', 'corporate-lich'];

/**
 * Deterministic voice choice. A saved choice wins while it is still installed. Otherwise prefer English voices that
 * run on this device, then any English voice, then anything local, then anything. Each personality takes a different
 * entry from that list when several exist, so the creatures do not all share one voice.
 */
export function pickVoice(voices: VoiceInfo[], personality: PersonalityId, preferredUri?: string): VoiceInfo | null {
  if (voices.length === 0) return null;
  if (preferredUri) {
    const chosen = voices.find((v) => v.uri === preferredUri);
    if (chosen) return chosen;
  }
  const en = (v: VoiceInfo) => /^en([-_]|$)/i.test(v.lang);
  const tiers = [voices.filter((v) => en(v) && v.local), voices.filter(en), voices.filter((v) => v.local), voices];
  const pool = tiers.find((t) => t.length > 0) ?? voices;
  const sorted = [...pool].sort((a, b) => a.name.localeCompare(b.name) || a.uri.localeCompare(b.uri));
  const i = Math.max(0, ORDER.indexOf(personality));
  return sorted[i % sorted.length];
}

/**
 * Split a line into short spoken chunks: one per sentence, and long sentences again at commas, semicolons or
 * dashes, finally by words, so no chunk is longer than `max` characters. Empty input yields no chunks.
 */
export function chunkLine(text: string, max = 110): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  // Split after sentence punctuation followed by a space, so amounts like $4.50 stay whole.
  const sentences = clean.split(/(?<=[.!?…]["')\]]?)\s+/);
  const out: string[] = [];
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length <= max) {
      out.push(s);
      continue;
    }
    let cur = '';
    for (const part of s.split(/(?<=[,;:])\s+|\s+(?=[-–—]\s)/)) {
      for (const word of part.split(' ')) {
        const next = cur ? `${cur} ${word}` : word;
        if (next.length > max && cur) {
          out.push(cur);
          cur = word;
        } else cur = next;
      }
      if (cur.length > max * 0.6) {
        out.push(cur);
        cur = '';
      }
    }
    if (cur) out.push(cur);
  }
  return out;
}

/** Longest a chunk may take before the line counts as stalled even if the browser never says so. */
const STALL_BASE_MS = 3000;
const STALL_PER_CHAR_MS = 120;

let token = 0;
let gap: ReturnType<typeof setTimeout> | null = null;
let speakingNow = false;
const speakingListeners = new Set<(on: boolean) => void>();

function setSpeaking(on: boolean) {
  if (speakingNow === on) return;
  speakingNow = on;
  for (const l of speakingListeners) l(on);
}

/** True between the first chunk starting and the last chunk ending (or being cancelled). */
export function isSpeaking(): boolean {
  return speakingNow;
}

/** Subscribe to speaking start and stop. Returns an unsubscribe function. */
export function onSpeakingChange(cb: (on: boolean) => void): () => void {
  speakingListeners.add(cb);
  return () => speakingListeners.delete(cb);
}

/**
 * Speak a line with per-personality voice, rate, pitch and pauses. Cancels whatever was being said first, so a
 * new line always interrupts the old one. No-op when unsupported.
 */
export function speak(text: string, personality: PersonalityId, opts: SpeakOptions = {}): void {
  const s = synth();
  if (!s) return;
  const mine = ++token;
  if (gap) clearTimeout(gap);
  gap = null;
  try {
    s.cancel();
  } catch {
    // A broken engine must never break the game: the line still shows in the speech bubble.
  }
  const chunks = chunkLine(text);
  if (chunks.length === 0) return setSpeaking(false);
  const { rate, pitch, pauseMs } = voiceParams(personality);
  const pick = pickVoice(listVoices(), personality, opts.voiceURI);
  const native = pick ? rawVoices().find((v) => (v.voiceURI || v.name) === pick.uri) : undefined;
  const say = (i: number) => {
    if (mine !== token) return;
    const u = new SpeechSynthesisUtterance(chunks[i]);
    u.rate = rate;
    u.pitch = pitch;
    if (native) u.voice = native as SpeechSynthesisVoice;
    if (native?.lang) u.lang = native.lang;
    u.onstart = () => mine === token && setSpeaking(true);
    // Some engines never fire onend or onerror (a stalled or killed voice). A watchdog sized to the chunk ends the
    // whole line, so the speaking indicator cannot stay on.
    let finished = false;
    const watchdog = setTimeout(() => {
      finished = true;
      if (mine === token) setSpeaking(false);
    }, STALL_BASE_MS + chunks[i].length * STALL_PER_CHAR_MS);
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      if (mine !== token) return;
      if (i + 1 < chunks.length) gap = setTimeout(() => say(i + 1), pauseMs);
      else setSpeaking(false);
    };
    u.onend = done;
    u.onerror = () => {
      if (finished) return;
      finished = true;
      clearTimeout(watchdog);
      if (mine === token) setSpeaking(false);
    };
    try {
      s.speak(u);
    } catch {
      finished = true;
      clearTimeout(watchdog);
      if (mine === token) setSpeaking(false);
    }
  };
  say(0);
}

export function stopSpeaking(): void {
  token++;
  if (gap) clearTimeout(gap);
  gap = null;
  setSpeaking(false);
  try {
    if (canSpeak()) window.speechSynthesis.cancel();
  } catch {
    // ignore: nothing left to stop
  }
}

interface RecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}

type RecognitionCtor = new () => RecognitionLike;

function recognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function canRecognize(): boolean {
  return recognitionCtor() !== undefined;
}

/** The message shown to the user for a speech recognition failure code. */
export function micFailMessage(reason: string): string {
  switch (reason) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone blocked. Type the words instead.';
    case 'audio-capture':
      return 'No microphone found. Type the words instead.';
    case 'network':
      return 'The speech service is unreachable. Type the words instead.';
    default:
      return 'I did not catch that. Try again or type the words.';
  }
}

export interface Listener {
  stop(): void;
}

/**
 * Start one-shot speech recognition. The browser may send audio to its speech service, which the
 * UI discloses before calling this. Nothing is recorded or stored by the app.
 */
export function listen(onText: (text: string) => void, onFail: (reason: string) => void): Listener | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const r = new Ctor();
  r.lang = 'en-US';
  r.interimResults = false;
  r.maxAlternatives = 1;
  // The first result or failure wins. Browsers fire onend after onerror and after onresult, and that
  // later event must not overwrite the specific outcome.
  let settled = false;
  r.onresult = (e) => {
    if (settled) return;
    settled = true;
    onText(e.results[0][0].transcript);
  };
  r.onerror = (e) => {
    if (settled) return;
    settled = true;
    onFail(e.error ?? 'error');
  };
  r.onend = () => {
    if (settled) return;
    settled = true;
    onFail('no-speech');
  };
  try {
    r.start();
  } catch {
    settled = true;
    onFail('start-failed');
    return null;
  }
  return {
    stop: () => {
      try {
        r.stop();
      } catch {
        // already stopped
      }
    },
  };
}
