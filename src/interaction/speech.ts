import { PERSONALITIES } from '../dialogue';
import type { PersonalityId } from '../pet';

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** Speak a line with per-personality rate and pitch. No-op when unsupported. */
export function speak(text: string, personality: PersonalityId): void {
  if (!canSpeak()) return;
  const v = PERSONALITIES[personality].voice;
  const u = new SpeechSynthesisUtterance(text);
  u.rate = v.rate;
  u.pitch = v.pitch;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(u);
}

export function stopSpeaking(): void {
  if (canSpeak()) window.speechSynthesis.cancel();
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
  let got = false;
  r.onresult = (e) => {
    got = true;
    onText(e.results[0][0].transcript);
  };
  r.onerror = (e) => onFail(e.error ?? 'error');
  r.onend = () => {
    if (!got) onFail('no-speech');
  };
  try {
    r.start();
  } catch {
    onFail('start-failed');
    return null;
  }
  return { stop: () => r.stop() };
}
