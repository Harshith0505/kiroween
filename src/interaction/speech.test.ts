import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chunkLine, isSpeaking, listen, listVoices, micFailMessage, onSpeakingChange, onVoicesChanged, pickVoice, speak, stopSpeaking, voiceParams } from './speech';
import type { VoiceInfo } from './speech';
import { PERSONALITY_IDS } from '../pet';

/** A fake speechSynthesis that records utterances and lets the test fire their start and end events. */
class FakeUtterance {
  rate = 1;
  pitch = 1;
  lang = '';
  voice: unknown = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

function fakeSynth(voices: { voiceURI: string; name: string; lang: string; localService: boolean; default?: boolean }[]) {
  const listeners: Record<string, (() => void)[]> = {};
  const spoken: FakeUtterance[] = [];
  const s = {
    spoken,
    cancel: vi.fn(),
    speak: vi.fn((u: FakeUtterance) => spoken.push(u)),
    getVoices: vi.fn(() => voices),
    addEventListener: (k: string, f: () => void) => (listeners[k] ??= []).push(f),
    removeEventListener: (k: string, f: () => void) => (listeners[k] = (listeners[k] ?? []).filter((x) => x !== f)),
    fire: (k: string) => (listeners[k] ?? []).forEach((f) => f()),
  };
  vi.stubGlobal('window', { speechSynthesis: s });
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return s;
}

const V = (name: string, lang: string, local = true): VoiceInfo => ({ uri: `uri:${name}`, name, lang, local, isDefault: false });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  stopSpeaking();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('chunkLine', () => {
  it('splits sentences, keeps amounts like $4.50 whole, and drops empty input', () => {
    expect(chunkLine('That latte cost $4.50. Again!  Why?')).toEqual(['That latte cost $4.50.', 'Again!', 'Why?']);
    expect(chunkLine('   ')).toEqual([]);
    expect(chunkLine('One line only')).toEqual(['One line only']);
  });

  it('never returns a chunk longer than the limit, and loses no words', () => {
    const long = 'Your subscriptions, all eleven of them, have formed a committee; the committee has voted, unanimously, to haunt your wallet until the end of the quarter and possibly beyond';
    const chunks = chunkLine(long, 40);
    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(40);
    expect(chunks.join(' ').split(/\s+/)).toEqual(long.split(/\s+/));
  });
});

describe('pickVoice', () => {
  const voices = [V('Zed', 'en-GB'), V('Anna', 'de-DE'), V('Bea', 'en-US'), V('Cloud Carl', 'en-US', false), V('Dora', 'en-AU')];

  it('prefers local English voices, deterministically, with different voices per personality when possible', () => {
    const picks = PERSONALITY_IDS.map((p) => pickVoice(voices, p)?.name);
    expect(picks.every((n) => ['Bea', 'Dora', 'Zed'].includes(n ?? ''))).toBe(true);
    expect(new Set(picks.slice(0, 3)).size).toBe(3);
    expect(PERSONALITY_IDS.map((p) => pickVoice([...voices].reverse(), p)?.name)).toEqual(picks);
  });

  it('uses a saved voice while it is installed, falls back when it is gone, and returns null with no voices', () => {
    expect(pickVoice(voices, 'corporate-lich', 'uri:Anna')?.name).toBe('Anna');
    expect(pickVoice(voices, 'corporate-lich', 'uri:Removed')?.lang).toMatch(/^en/);
    expect(pickVoice([V('Anna', 'de-DE', false)], 'chaotic-goblin')?.name).toBe('Anna');
    expect(pickVoice([], 'chaotic-goblin')).toBeNull();
  });

  it('gives each personality its own rate and pitch within safe bounds', () => {
    const params = PERSONALITY_IDS.map(voiceParams);
    expect(new Set(params.map((p) => `${p.rate}/${p.pitch}`)).size).toBe(PERSONALITY_IDS.length);
    for (const p of params) {
      expect(p.rate).toBeGreaterThanOrEqual(0.6);
      expect(p.rate).toBeLessThanOrEqual(1.4);
      expect(p.pitch).toBeGreaterThanOrEqual(0.4);
      expect(p.pitch).toBeLessThanOrEqual(1.6);
    }
  });
});

describe('speak with a mocked speechSynthesis', () => {
  const voices = [{ voiceURI: 'v-en', name: 'English Local', lang: 'en-US', localService: true }, { voiceURI: 'v-fr', name: 'French', lang: 'fr-FR', localService: true }];

  it('lists voices and reacts to voiceschanged', () => {
    const s = fakeSynth(voices);
    const seen: number[] = [];
    const off = onVoicesChanged((v) => seen.push(v.length));
    s.fire('voiceschanged');
    off();
    s.fire('voiceschanged');
    expect(seen).toEqual([2, 2]);
    expect(listVoices().map((v) => v.name)).toEqual(['English Local', 'French']);
  });

  it('speaks chunk by chunk with a pause, reports the speaking state, and uses the picked voice', () => {
    const s = fakeSynth(voices);
    const states: boolean[] = [];
    const off = onSpeakingChange((on) => states.push(on));
    speak('First. Second.', 'dramatic-victorian-demon');
    expect(s.cancel).toHaveBeenCalledTimes(1);
    expect(s.spoken.map((u) => u.text)).toEqual(['First.']);
    expect((s.spoken[0].voice as { name: string }).name).toBe('English Local');
    s.spoken[0].onstart?.();
    expect(isSpeaking()).toBe(true);
    s.spoken[0].onend?.();
    expect(s.spoken.length).toBe(1);
    vi.advanceTimersByTime(voiceParams('dramatic-victorian-demon').pauseMs);
    expect(s.spoken.map((u) => u.text)).toEqual(['First.', 'Second.']);
    s.spoken[1].onend?.();
    expect(isSpeaking()).toBe(false);
    expect(states).toEqual([true, false]);
    off();
  });

  it('a new line cancels the old one, and stopSpeaking ends everything', () => {
    const s = fakeSynth(voices);
    speak('Old one. Still old.', 'chaotic-goblin');
    s.spoken[0].onstart?.();
    speak('New line.', 'chaotic-goblin', { voiceURI: 'v-fr' });
    expect(s.cancel).toHaveBeenCalledTimes(2);
    s.spoken[0].onend?.(); // the cancelled utterance ends late: it must not queue "Still old."
    vi.advanceTimersByTime(2000);
    expect(s.spoken.map((u) => u.text)).toEqual(['Old one.', 'New line.']);
    expect((s.spoken[1].voice as { name: string }).name).toBe('French');
    s.spoken[1].onstart?.();
    stopSpeaking();
    expect(isSpeaking()).toBe(false);
    expect(s.cancel).toHaveBeenCalledTimes(3);
  });

  it('the speaking state clears by itself when the engine never fires onend or onerror', () => {
    const s = fakeSynth(voices);
    speak('Stalled voice.', 'chaotic-goblin');
    s.spoken[0].onstart?.();
    expect(isSpeaking()).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(isSpeaking()).toBe(false);
  });

  it('a stalled chunk ends the whole line, and a late onend cannot revive it', () => {
    const s = fakeSynth(voices);
    speak('First. Second.', 'chaotic-goblin');
    s.spoken[0].onstart?.();
    vi.advanceTimersByTime(60_000);
    expect(isSpeaking()).toBe(false);
    s.spoken[0].onend?.();
    vi.advanceTimersByTime(5000);
    expect(s.spoken.map((u) => u.text)).toEqual(['First.']);
    expect(isSpeaking()).toBe(false);
  });

  it('survives speechSynthesis.speak and cancel throwing, and never leaves the indicator on', () => {
    const s = fakeSynth(voices);
    s.speak.mockImplementation(() => {
      throw new Error('engine boom');
    });
    s.cancel.mockImplementation(() => {
      throw new Error('cancel boom');
    });
    expect(() => speak('Anything at all.', 'chaotic-goblin')).not.toThrow();
    expect(isSpeaking()).toBe(false);
    expect(() => stopSpeaking()).not.toThrow();
  });
});

class FakeRecognition {
  static last: FakeRecognition;
  lang = '';
  interimResults = false;
  maxAlternatives = 1;
  onresult: ((e: { results: { transcript: string }[][] }) => void) | null = null;
  onerror: ((e: { error?: string }) => void) | null = null;
  onend: (() => void) | null = null;
  stopCalls = 0;
  constructor() {
    FakeRecognition.last = this;
  }
  start() {}
  stop() {
    this.stopCalls += 1;
  }
}

describe('listen failure reporting', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { SpeechRecognition: FakeRecognition });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each(['not-allowed', 'service-not-allowed', 'audio-capture', 'network', 'no-speech', 'aborted'])(
    'keeps the %s error when onend follows',
    (code) => {
      const onText = vi.fn();
      const onFail = vi.fn();
      listen(onText, onFail);
      FakeRecognition.last.onerror?.({ error: code });
      FakeRecognition.last.onend?.();
      expect(onFail).toHaveBeenCalledTimes(1);
      expect(onFail).toHaveBeenCalledWith(code);
      expect(onText).not.toHaveBeenCalled();
    },
  );

  it('does not fail when onend follows a result', () => {
    const onText = vi.fn();
    const onFail = vi.fn();
    listen(onText, onFail);
    FakeRecognition.last.onresult?.({ results: [[{ transcript: 'hello goblin' }]] });
    FakeRecognition.last.onend?.();
    expect(onText).toHaveBeenCalledWith('hello goblin');
    expect(onFail).not.toHaveBeenCalled();
  });

  it('reports no-speech once when onend fires alone', () => {
    const onFail = vi.fn();
    listen(vi.fn(), onFail);
    FakeRecognition.last.onend?.();
    FakeRecognition.last.onend?.();
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('no-speech');
  });

  it('allows repeated stop() calls, even if the engine throws', () => {
    const l = listen(vi.fn(), vi.fn());
    l?.stop();
    l?.stop();
    expect(FakeRecognition.last.stopCalls).toBe(2);
    FakeRecognition.last.stop = () => {
      throw new Error('already stopped');
    };
    expect(() => l?.stop()).not.toThrow();
  });
});

describe('micFailMessage', () => {
  it('maps each code to a distinct message', () => {
    expect(micFailMessage('not-allowed')).toBe('Microphone blocked. Type the words instead.');
    expect(micFailMessage('service-not-allowed')).toBe(micFailMessage('not-allowed'));
    expect(micFailMessage('audio-capture')).toMatch(/no microphone found/i);
    expect(micFailMessage('network')).toMatch(/unreachable.*type/i);
    expect(micFailMessage('no-speech')).toMatch(/try again/i);
    expect(micFailMessage('aborted')).toMatch(/try again/i);
  });
});
