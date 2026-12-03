// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createStore, memoryKv, memoryLock } from '../storage';
import { App } from './App';
import { SettingsView, SPEECH_LOADING, SPEECH_UNSUPPORTED } from './Views';
import { defaultState, derive } from './state';
import type { GameState } from './state';

HTMLCanvasElement.prototype.getContext = (() => null) as never;

type Voice = { voiceURI: string; name: string; lang: string; localService: boolean; default: boolean };
function installSynth(voices: Voice[]) {
  (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
    constructor(public text: string) {}
  };
  Object.defineProperty(window, 'speechSynthesis', {
    configurable: true,
    value: { getVoices: () => voices, speak: vi.fn(), cancel: vi.fn(), addEventListener: () => {}, removeEventListener: () => {} },
  });
}
function removeSynth() {
  delete (window as unknown as { speechSynthesis?: unknown }).speechSynthesis;
  delete (window as unknown as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
}

afterEach(() => {
  cleanup();
  removeSynth();
});

function settings(patch: Partial<GameState['settings']> = {}) {
  const base = defaultState(0);
  const state = { ...base, settings: { ...base.settings, ...patch } };
  const onTestVoice = vi.fn();
  const onSettings = vi.fn();
  render(
    <SettingsView
      state={state}
      d={derive(state, '2025-03-30')}
      today="2025-03-30"
      onSettings={onSettings}
      onPersonality={vi.fn()}
      onTestVoice={onTestVoice}
      onNav={vi.fn()}
      saveFailed={false}
      onBudget={vi.fn()}
      onReset={vi.fn()}
      onDeleteAll={vi.fn(() => Promise.resolve(null))}
      onExport={vi.fn()}
      onReport={vi.fn()}
      hasReport={false}
    />,
  );
  return {
    toggle: screen.getByLabelText(/Creature speaks aloud/) as HTMLInputElement,
    picker: screen.getByLabelText(/^Voice/) as HTMLSelectElement,
    test: screen.getByRole('button', { name: 'Test voice' }) as HTMLButtonElement,
    onTestVoice,
    onSettings,
  };
}

describe('Settings voice controls', () => {
  it('without speechSynthesis: the toggle, voice picker and Test voice are disabled and the reason sits next to them', () => {
    removeSynth();
    const ui = settings({ voice: true });
    expect(ui.toggle.disabled).toBe(true);
    expect(ui.toggle.checked).toBe(false);
    expect(ui.picker.disabled).toBe(true);
    expect(ui.test.disabled).toBe(true);
    const help = document.getElementById(ui.toggle.getAttribute('aria-describedby')!)!;
    expect(help.textContent).toBe(SPEECH_UNSUPPORTED);
    expect(SPEECH_UNSUPPORTED).toBe('This browser does not support speech synthesis, so the goblin stays silent. Text bubbles still work.');
    expect(ui.test.getAttribute('aria-describedby')).toBe(help.id);
    fireEvent.click(ui.test);
    expect(ui.onTestVoice).not.toHaveBeenCalled();
    expect(screen.queryByText(SPEECH_LOADING)).toBeNull();
  });

  it('with speechSynthesis but no voices yet: controls stay enabled and say the browser may still be loading voices', () => {
    installSynth([]);
    const ui = settings({ voice: true, muted: false });
    expect(ui.toggle.disabled).toBe(false);
    expect(ui.toggle.checked).toBe(true);
    expect(ui.picker.disabled).toBe(false);
    expect(ui.test.disabled).toBe(false);
    expect(screen.getByText(SPEECH_LOADING)).toBeTruthy();
    expect(SPEECH_LOADING).toMatch(/may still be loading/);
    expect(screen.queryByText(SPEECH_UNSUPPORTED)).toBeNull();
    fireEvent.click(ui.test);
    expect(ui.onTestVoice).toHaveBeenCalledTimes(1);
  });

  it('a saved voice is the selected option on the very first render', () => {
    installSynth([
      { voiceURI: 'v-a', name: 'Alpha', lang: 'en-US', localService: true, default: true },
      { voiceURI: 'v-b', name: 'Beta', lang: 'en-GB', localService: true, default: false },
    ]);
    const ui = settings({ voice: true, voiceURI: 'v-b' });
    expect(ui.picker.value).toBe('v-b');
  });

  it('with voices: the picker lists them and the toggle works', () => {
    installSynth([{ voiceURI: 'v-a', name: 'Alpha', lang: 'en-US', localService: true, default: true }]);
    const ui = settings({ voice: false });
    expect(ui.toggle.disabled).toBe(false);
    expect([...ui.picker.options].map((o) => o.value)).toEqual(['', 'v-a']);
    expect(ui.test.disabled).toBe(true);
    fireEvent.click(ui.toggle);
    expect(ui.onSettings).toHaveBeenCalledWith({ voice: true });
    expect(screen.queryByText(SPEECH_UNSUPPORTED)).toBeNull();
  });
});

describe('speaking indicator', () => {
  it('shows "voice on" with speech synthesis, and never shows once the browser has none', async () => {
    installSynth([]);
    render(<App store={createStore(memoryKv(), undefined, memoryLock())} />);
    fireEvent.click(screen.getByText(/Quick demo: fictional data/));
    fireEvent.click(screen.getByText('Begin the hatching'));
    fireEvent.click(await screen.findByText(/^Meet /, {}, { timeout: 9000 }));
    await screen.findByText('Ledger status');
    fireEvent.click(screen.getByText('Settings', { selector: '.tab' }));
    fireEvent.click(screen.getByLabelText(/Creature speaks aloud/));
    expect(document.querySelector('.speaking-ind')).not.toBeNull();
    removeSynth();
    fireEvent.click(screen.getByText('Status', { selector: '.tab' }));
    await screen.findByText('Ledger status');
    expect(document.querySelector('.speaking-ind')).toBeNull();
  }, 30000);
});
