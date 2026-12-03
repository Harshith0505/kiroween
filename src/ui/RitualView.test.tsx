// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const model: { release: (() => void) | null } = { release: null };
vi.mock('@mediapipe/tasks-vision', () => ({
  FilesetResolver: { forVisionTasks: async () => ({}) },
  // The hand model download never finishes until the test releases it.
  HandLandmarker: { createFromOptions: () => new Promise((resolve) => (model.release = () => resolve({ detectForVideo: () => ({ landmarks: [] }), close: () => {} }))) },
}));

import { Gesture, Incantation } from './RitualView';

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
