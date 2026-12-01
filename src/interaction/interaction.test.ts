import { afterEach, describe, expect, it, vi } from 'vitest';
import { canRecognize, canSpeak, listen, speak } from './speech';
import { playSfx, setMuted } from './audio';
import { canUseCamera, holdProgress, isOpenPalm, type Landmark } from './gesture';

afterEach(() => vi.unstubAllGlobals());

/** 21 landmarks: fingers curled by default (tip below pip). */
function hand(open: boolean, thumbOut = true): Landmark[] {
  const lm: Landmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.5 }));
  for (const [tip, pip] of [[8, 6], [12, 10], [16, 14], [20, 18]]) {
    lm[pip] = { x: 0.5, y: 0.5 };
    lm[tip] = { x: 0.5, y: open ? 0.3 : 0.7 };
  }
  lm[2] = { x: 0.5, y: 0.6 };
  lm[4] = { x: thumbOut ? 0.7 : 0.51, y: 0.6 };
  return lm;
}

describe('gesture', () => {
  it('classifies synthetic landmarks', () => {
    expect(isOpenPalm(hand(true))).toBe(true);
    expect(isOpenPalm(hand(false))).toBe(false);
    expect(isOpenPalm(hand(true, false))).toBe(false);
    expect(isOpenPalm(hand(true).slice(0, 10))).toBe(false);
  });
  it('accumulates and resets hold progress', () => {
    expect(holdProgress(0.5, true, 250, 1000)).toBeCloseTo(0.75);
    expect(holdProgress(0.9, true, 500, 1000)).toBe(1);
    expect(holdProgress(0.9, false, 100, 1000)).toBe(0);
  });
  it('reports no camera when mediaDevices is absent', () => {
    vi.stubGlobal('navigator', {});
    expect(canUseCamera()).toBe(false);
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => Promise.resolve({}) } });
    expect(canUseCamera()).toBe(true);
  });
});

describe('speech and audio fallbacks', () => {
  it('is a safe no-op without browser APIs', () => {
    expect(canSpeak()).toBe(false);
    expect(canRecognize()).toBe(false);
    expect(() => speak('boo', 'sarcastic' as never)).not.toThrow();
    const onFail = vi.fn();
    expect(listen(vi.fn(), onFail)).toBeNull();
    expect(() => playSfx('blip')).not.toThrow();
    setMuted(true);
    expect(() => playSfx('good')).not.toThrow();
    setMuted(false);
  });
  it('detects prefixed speech recognition and reports start failure', () => {
    class Bad {
      lang = '';
      interimResults = false;
      maxAlternatives = 1;
      onresult = null;
      onerror = null;
      onend = null;
      start() {
        throw new Error('nope');
      }
      stop() {}
    }
    vi.stubGlobal('window', { webkitSpeechRecognition: Bad });
    expect(canRecognize()).toBe(true);
    const onFail = vi.fn();
    expect(listen(vi.fn(), onFail)).toBeNull();
    expect(onFail).toHaveBeenCalledWith('start-failed');
  });
  it('detects speech synthesis when present', () => {
    vi.stubGlobal('window', { speechSynthesis: {} });
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    expect(canSpeak()).toBe(true);
  });
});
