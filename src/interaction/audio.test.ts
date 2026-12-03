import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioUnlocked, playSfx, resetAudioForTests, setMuted, setSfxEnabled, startAmbient, unlockAudio } from './audio';

let created = 0;
let oscillators = 0;

class FakeCtx {
  currentTime = 0;
  state = 'running';
  destination = {};
  constructor() {
    created++;
  }
  createGain() {
    return { gain: { value: 1, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }) };
  }
  createOscillator() {
    oscillators++;
    return { type: '', frequency: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => ({ connect() {} }), start() {}, stop() {} };
  }
  resume() {
    return Promise.resolve();
  }
}

beforeEach(() => {
  created = 0;
  oscillators = 0;
  resetAudioForTests();
  vi.stubGlobal('window', { AudioContext: FakeCtx });
});
afterEach(() => vi.unstubAllGlobals());

describe('audio initialization', () => {
  it('creates no AudioContext before a user gesture, even when sounds and ambient are requested', () => {
    playSfx('chime');
    startAmbient();
    expect(created).toBe(0);
    expect(audioUnlocked()).toBe(false);
  });

  it('creates the context on the first gesture and then plays', () => {
    unlockAudio();
    expect(created).toBe(1);
    playSfx('blip');
    startAmbient();
    expect(created).toBe(1);
    expect(oscillators).toBeGreaterThan(0);
  });

  it('mute alone: a gesture while muted creates no context and plays nothing', () => {
    setMuted(true);
    unlockAudio();
    playSfx('good');
    startAmbient();
    expect(created).toBe(0);
    expect(oscillators).toBe(0);
    setMuted(false);
    playSfx('blip');
    expect(created).toBe(1);
  });

  it('sound effects off: no beeps or ambient hum, and turning them back on plays again', () => {
    unlockAudio();
    setSfxEnabled(false);
    playSfx('chime');
    startAmbient();
    expect(oscillators).toBe(0);
    setSfxEnabled(true);
    playSfx('blip');
    expect(oscillators).toBeGreaterThan(0);
  });

  it('is safe when AudioContext is missing', () => {
    vi.stubGlobal('window', {});
    expect(() => {
      unlockAudio();
      playSfx('blip');
    }).not.toThrow();
  });
});
