import { describe, expect, it, vi } from 'vitest';
import { CAMERA_FAIL_MESSAGE, CameraStartError, cameraFailKind, cameraFailMessage, startPalmWatch } from './gesture';
import type { PalmLandmarker } from './gesture';

function fakeStream() {
  const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }];
  return { stream: { getTracks: () => tracks } as unknown as MediaStream, tracks };
}
function fakeVideo() {
  return { srcObject: null, play: vi.fn(async () => {}) } as unknown as HTMLVideoElement;
}
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('palm watch camera lifecycle (simulated camera and delayed model)', () => {
  it('stops every track immediately while the hand model is still loading, and is idempotent', async () => {
    const { stream, tracks } = fakeStream();
    const model = deferred<PalmLandmarker>();
    const close = vi.fn();
    const video = fakeVideo();
    const session = startPalmWatch(video, () => {}, { getUserMedia: async () => stream, loadLandmarker: () => model.promise, raf: () => {} });
    await flush();
    expect(tracks.every((t) => t.stop.mock.calls.length === 0)).toBe(true);
    session.stop();
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
    session.stop();
    session.stop();
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
    expect(session.stopped).toBe(true);
    // The delayed model finally arrives: it is closed and the video is never attached.
    model.resolve({ detect: () => [], close });
    await session.ready;
    expect(close).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(video.play).not.toHaveBeenCalled();
  });

  it('stops a stream that arrives after stop() while the permission prompt was open', async () => {
    const { stream, tracks } = fakeStream();
    const media = deferred<MediaStream>();
    const session = startPalmWatch(fakeVideo(), () => {}, { getUserMedia: () => media.promise, loadLandmarker: async () => ({ detect: () => [], close: () => {} }), raf: () => {} });
    session.stop();
    media.resolve(stream);
    await session.ready;
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
  });

  it('stops tracks and rejects when the model fails to load', async () => {
    const { stream, tracks } = fakeStream();
    const session = startPalmWatch(fakeVideo(), () => {}, { getUserMedia: async () => stream, loadLandmarker: async () => Promise.reject(new Error('offline')), raf: () => {} });
    await expect(session.ready).rejects.toThrow('offline');
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
    expect(session.stopped).toBe(true);
  });

  it('stops the tracking loop and closes the landmarker when stopped while running', async () => {
    const { stream, tracks } = fakeStream();
    const close = vi.fn();
    const detect = vi.fn(() => []);
    let cb: (() => void) | null = null;
    const session = startPalmWatch(fakeVideo(), () => {}, { getUserMedia: async () => stream, loadLandmarker: async () => ({ detect, close }), raf: (f) => (cb = f), now: () => 1 });
    await session.ready;
    cb!();
    expect(detect).toHaveBeenCalledTimes(1);
    session.stop();
    cb!();
    expect(detect).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
  });

  it('releases everything and reports the error when detect() throws after a successful start', async () => {
    const { stream, tracks } = fakeStream();
    const close = vi.fn();
    const detect = vi.fn(() => {
      throw new Error('detector exploded');
    });
    const raf = vi.fn();
    let cb: (() => void) | null = null;
    const video = fakeVideo();
    const onOpen = vi.fn();
    const onError = vi.fn();
    const session = startPalmWatch(video, onOpen, { getUserMedia: async () => stream, loadLandmarker: async () => ({ detect, close }), raf: (f) => (raf(), (cb = f)), now: () => 1 }, onError);
    await session.ready;
    expect(video.srcObject).toBe(stream);
    const before = raf.mock.calls.length;
    expect(() => cb!()).not.toThrow();
    expect(raf.mock.calls.length).toBe(before);
    expect(session.stopped).toBe(true);
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
    expect(close).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(onOpen).toHaveBeenLastCalledWith(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect((onError.mock.calls[0][0] as Error).message).toBe('detector exploded');
    session.stop();
    cb!();
    expect(detect).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
  });

  it('a throwing track.stop() does not stop cleanup: other tracks stop, landmarker closes, video detaches, fallback is offered', async () => {
    const { stream, tracks } = fakeStream();
    tracks[0].stop.mockImplementation(() => {
      throw new Error('track stop failed');
    });
    const close = vi.fn();
    const detect = vi.fn(() => {
      throw new Error('detector exploded');
    });
    let cb: (() => void) | null = null;
    const video = fakeVideo();
    const onOpen = vi.fn();
    const onError = vi.fn();
    const session = startPalmWatch(video, onOpen, { getUserMedia: async () => stream, loadLandmarker: async () => ({ detect, close }), raf: (f) => (cb = f), now: () => 1 }, onError);
    await session.ready;
    expect(() => cb!()).not.toThrow();
    expect(tracks[0].stop).toHaveBeenCalledTimes(1);
    expect(tracks[1].stop).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(onOpen).toHaveBeenLastCalledWith(false);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(session.stopped).toBe(true);
    expect(() => {
      session.stop();
      session.stop();
    }).not.toThrow();
    cb!();
    expect(detect).toHaveBeenCalledTimes(1);
    expect(tracks[1].stop).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('a throwing landmarker.close() and throwing first track still stop everything on a manual stop', async () => {
    const { stream, tracks } = fakeStream();
    tracks[0].stop.mockImplementation(() => {
      throw new Error('track stop failed');
    });
    const close = vi.fn(() => {
      throw new Error('close failed');
    });
    const video = fakeVideo();
    const session = startPalmWatch(video, () => {}, { getUserMedia: async () => stream, loadLandmarker: async () => ({ detect: () => [], close }), raf: () => {} });
    await session.ready;
    expect(() => session.stop()).not.toThrow();
    expect(tracks[1].stop).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(() => session.stop()).not.toThrow();
  });
});

describe('camera start failure kinds (DOMException names, simulated)', () => {
  const cases: [string, string][] = [
    ['NotAllowedError', 'denied'],
    ['SecurityError', 'denied'],
    ['NotFoundError', 'missing'],
    ['OverconstrainedError', 'missing'],
    ['NotReadableError', 'busy'],
    ['AbortError', 'busy'],
    ['TypeError', 'unknown'],
    ['SomethingNewError', 'unknown'],
  ];
  for (const [name, kind] of cases) {
    it(`getUserMedia rejecting with ${name} is reported as '${kind}' and nothing is left running`, async () => {
      const load = vi.fn();
      const session = startPalmWatch(fakeVideo(), () => {}, { getUserMedia: () => Promise.reject(new DOMException('nope', name)), loadLandmarker: load, raf: () => {} });
      const err = await session.ready.then(() => null, (e: unknown) => e);
      expect(err).toBeInstanceOf(CameraStartError);
      expect(cameraFailKind(err)).toBe(kind);
      expect(load).not.toHaveBeenCalled();
      expect(session.stopped).toBe(true);
    });
  }

  it("a model or runtime load failure is 'model', and the camera tracks are stopped", async () => {
    const { stream, tracks } = fakeStream();
    const session = startPalmWatch(fakeVideo(), () => {}, { getUserMedia: async () => stream, loadLandmarker: () => Promise.reject(new Error('wasm 404')), raf: () => {} });
    const err = await session.ready.then(() => null, (e: unknown) => e);
    expect(cameraFailKind(err)).toBe('model');
    expect((err as Error).message).toBe('wasm 404');
    expect(tracks.every((t) => t.stop.mock.calls.length === 1)).toBe(true);
  });

  it("missing mediaDevices is 'unsupported' with the default dependencies", async () => {
    const md = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    try {
      const session = startPalmWatch(fakeVideo(), () => {}, { loadLandmarker: vi.fn(), raf: () => {} });
      const err = await session.ready.then(() => null, (e: unknown) => e);
      expect(cameraFailKind(err)).toBe('unsupported');
    } finally {
      if (md) Object.defineProperty(navigator, 'mediaDevices', md);
      else delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
    }
  });

  it("an insecure context is 'unsupported' even when getUserMedia exists", async () => {
    const gum = vi.fn();
    const md = Object.getOwnPropertyDescriptor(navigator, 'mediaDevices');
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: gum }, configurable: true });
    vi.stubGlobal('isSecureContext', false);
    try {
      const session = startPalmWatch(fakeVideo(), () => {}, { loadLandmarker: vi.fn(), raf: () => {} });
      const err = await session.ready.then(() => null, (e: unknown) => e);
      expect(cameraFailKind(err)).toBe('unsupported');
      expect(gum).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      if (md) Object.defineProperty(navigator, 'mediaDevices', md);
      else delete (navigator as unknown as { mediaDevices?: unknown }).mediaDevices;
    }
  });

  it('maps every kind to its message, and anything unclassified to the generic text', () => {
    expect(cameraFailMessage('denied')).toBe("Camera permission was denied. You can allow it in the browser's site settings, or use the hold button below.");
    expect(cameraFailMessage('missing')).toBe('No camera was found. Use the hold button below.');
    expect(cameraFailMessage('busy')).toBe('The camera is busy or unavailable (another app may be using it). Use the hold button below.');
    expect(cameraFailMessage('unsupported')).toBe('This browser or connection cannot use the camera. Use the hold button below.');
    expect(cameraFailMessage('model')).toBe('The hand-tracking model could not load. Use the hold button below.');
    expect(cameraFailMessage('unknown')).toBe('The camera or tracker could not start. Use the hold button below instead.');
    expect(cameraFailKind(new Error('plain'))).toBe('unknown');
    expect(cameraFailKind(new DOMException('raw, not from a start', 'NotAllowedError'))).toBe('unknown');
    expect(Object.keys(CAMERA_FAIL_MESSAGE).sort()).toEqual(['busy', 'denied', 'missing', 'model', 'unknown', 'unsupported']);
  });
});
