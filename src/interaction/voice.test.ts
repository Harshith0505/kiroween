import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserVoice, getVoiceProvider, setVoiceProvider, type VoiceProvider } from './voice';

afterEach(() => {
  setVoiceProvider();
  vi.unstubAllGlobals();
});

describe('VoiceProvider', () => {
  it('defaults to the browser provider and makes no network calls', () => {
    const fetchMock = vi.fn(() => {
      throw new Error('network call attempted');
    });
    vi.stubGlobal('fetch', fetchMock);
    const speakSpy = vi.fn();
    vi.stubGlobal('window', { speechSynthesis: { cancel: vi.fn(), speak: speakSpy } });
    vi.stubGlobal('SpeechSynthesisUtterance', class { rate = 1; pitch = 1; constructor(public text: string) {} });

    const provider = getVoiceProvider();
    expect(provider).toBe(browserVoice);
    expect(provider.id).toBe('browser');
    expect(() => provider.speak('Your latte habit haunts me.', 'sarcastic-accountant')).not.toThrow();
    provider.stop();
    expect(speakSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is a silent no-op without speech support', () => {
    const fetchMock = vi.fn(() => {
      throw new Error('network call attempted');
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(() => getVoiceProvider().speak('hi', 'sarcastic-accountant')).not.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows opt-in replacement and restoring the default', () => {
    const custom: VoiceProvider = { id: 'custom', canSpeak: () => true, speak: vi.fn(), stop: vi.fn() };
    setVoiceProvider(custom);
    expect(getVoiceProvider()).toBe(custom);
    setVoiceProvider();
    expect(getVoiceProvider()).toBe(browserVoice);
  });
});
