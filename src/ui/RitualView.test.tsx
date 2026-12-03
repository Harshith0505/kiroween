// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const model: { release: (() => void) | null } = { release: null };
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  // The hand model download never finishes until the test releases it.
  HandLandmarker: { createFromOptions: () => new Promise((resolve) => (model.release = () => resolve({ detectForVideo: () => ({ landmarks: [] }), close: () => {} }))) },
}));

import { demoTransactions } from '../finance';
import { Gesture, Incantation, RitualView } from './RitualView';
import { defaultState, derive } from './state';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const tick = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

function stubCamera() {
  const tracks = [{ stop: vi.fn() }];
  const getUserMedia = vi.fn(async () => ({ getTracks: () => tracks }));
  Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
  return tracks;
}

describe('ritual gesture step camera cleanup (simulated camera, delayed model)', () => {
  it('stops the camera tracks as soon as the user leaves while the hand model is loading', async () => {
    const tracks = stubCamera();
    const { unmount } = render(<Gesture onResult={() => {}} />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('Use camera'));
    await tick();
    expect(model.release).not.toBeNull();
    expect(tracks[0].stop).not.toHaveBeenCalled();
    unmount();
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    await act(async () => model.release?.());
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
  });

  it('keeps the typed and button alternatives: skip works without ever starting the camera', () => {
    stubCamera();
    const onResult = vi.fn();
    render(<Gesture onResult={onResult} />);
    expect(screen.getByText(/Hold to raise palm/)).toBeTruthy();
    fireEvent.click(screen.getByText('Skip gesture'));
    expect(onResult).toHaveBeenCalledWith('skipped');
  });

  it('the Stop camera button stops tracks right away', async () => {
    const tracks = stubCamera();
    render(<Gesture onResult={() => {}} />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('Use camera'));
    await tick();
    fireEvent.click(screen.getByText('Stop camera'));
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
  });
});

describe('ritual gesture step camera failure messages (DOMException names, simulated)', () => {
  const cases: [string, string][] = [
    ['NotAllowedError', "Camera permission was denied. You can allow it in the browser's site settings, or use the hold button below."],
    ['SecurityError', "Camera permission was denied. You can allow it in the browser's site settings, or use the hold button below."],
    ['NotFoundError', 'No camera was found. Use the hold button below.'],
    ['OverconstrainedError', 'No camera was found. Use the hold button below.'],
    ['NotReadableError', 'The camera is busy or unavailable (another app may be using it). Use the hold button below.'],
    ['AbortError', 'The camera is busy or unavailable (another app may be using it). Use the hold button below.'],
    ['UnknownError', 'The camera or tracker could not start. Use the hold button below instead.'],
  ];
  for (const [name, text] of cases) {
    it(`${name}: shows its message, resets the camera controls and keeps the hold button`, async () => {
      const getUserMedia = vi.fn(() => Promise.reject(new DOMException('nope', name)));
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
      render(<Gesture onResult={() => {}} />);
      fireEvent.click(screen.getByRole('checkbox'));
      fireEvent.click(screen.getByText('Use camera'));
      expect(await screen.findByText(text)).toBeTruthy();
      expect(getUserMedia).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Stop camera')).toBeNull();
      expect(screen.getByText(/Hold to raise palm/)).toBeTruthy();
    });
  }
});

describe('incantation microphone errors', () => {
  it('keeps the specific blocked message when the engine ends after a permission error', async () => {
    let rec: { onerror: (e: { error: string }) => void; onend: () => void } | null = null;
    class FakeRec {
      onresult = null;
      onerror: (e: { error: string }) => void = () => {};
      onend: () => void = () => {};
      constructor() {
        rec = this;
      }
      start() {}
      stop() {}
    }
    vi.stubGlobal('SpeechRecognition', FakeRec);
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRec;
    render(<Incantation onSpeak={() => {}} />);
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByText('Use microphone'));
    act(() => {
      rec!.onerror({ error: 'not-allowed' });
      rec!.onend();
    });
    expect(screen.getByText('Microphone blocked. Type the words instead.')).toBeTruthy();
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });
});

describe('ritual step focus and announcements', () => {
  const state = { ...defaultState(0), transactions: demoTransactions() };
  const d = derive(state, '2026-12-01');
  const props = { mutations: d.mutations, pet: state.pet, today: '2026-12-01', reduced: true, onComplete: () => {}, onCancel: () => {} };
  const heading = () => document.querySelector<HTMLElement>('h3.ritual-now')!;
  const live = () => document.querySelector('.ritual [aria-live="polite"]')!;

  it('does not steal focus on first mount, even when opened on a chosen mutation', () => {
    const bad = d.mutations.find((m) => !m.benign)!;
    expect(bad).toBeTruthy();
    const before = document.createElement('button');
    document.body.appendChild(before);
    before.focus();
    render(<RitualView {...props} initialMutation={bad.id} />);
    expect(heading().textContent).toBe('Step 2 of 7: Evidence');
    expect(document.activeElement).toBe(before);
    expect(live().textContent).toBe('');
    before.remove();
  });

  it('moves focus to the new step heading without scrolling and announces each user-driven step', () => {
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    render(<RitualView {...props} initialMutation={null} />);
    expect(heading().getAttribute('tabindex')).toBe('-1');
    expect(heading().textContent).toBe('Step 1 of 7: Choose');
    fireEvent.click(document.querySelector('.altar .chip')!);
    expect(heading().textContent).toBe('Step 2 of 7: Evidence');
    expect(document.activeElement).toBe(heading());
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    expect(live().textContent).toBe('Step 2 of 7: Evidence');
    fireEvent.click(screen.getByText('I have seen the evidence'));
    expect(document.activeElement).toBe(heading());
    expect(live().textContent).toBe('Step 3 of 7: Pledge');
    fireEvent.click(screen.getByText('Start over'));
    expect(heading().textContent).toBe('Step 1 of 7: Choose');
    expect(document.activeElement).toBe(heading());
    expect(live().textContent).toBe('Step 1 of 7: Choose');
    focus.mockRestore();
  });
});
