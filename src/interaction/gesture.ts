/** Open palm detection from MediaPipe hand landmarks. Pure, so it is unit tested. */
export interface Landmark {
  x: number;
  y: number;
}

// Indices: tip and pip joints for index, middle, ring, pinky. Thumb uses tip 4 vs ip 3 on the x axis.
const FINGERS: [number, number][] = [
  [8, 6],
  [12, 10],
  [16, 14],
  [20, 18],
];

/** True when four fingers are extended (tip above its pip joint) and the thumb is out to the side. */
export function isOpenPalm(lm: Landmark[]): boolean {
  if (lm.length < 21) return false;
  const fingersUp = FINGERS.every(([tip, pip]) => lm[tip].y < lm[pip].y - 0.01);
  const thumbOut = Math.abs(lm[4].x - lm[2].x) > 0.04;
  return fingersUp && thumbOut;
}

/** Accumulates hold time while the palm is open. Resets when it closes. */
export function holdProgress(prev: number, open: boolean, dtMs: number, goalMs: number): number {
  return open ? Math.min(1, prev + dtMs / goalMs) : 0;
}

export interface GestureSession {
  /** Stops every camera track right away, even while the hand model is still loading. Safe to call many times. */
  stop(): void;
  /** True once stop() has run. */
  readonly stopped: boolean;
  /** Resolves when the tracker is running. Rejects if it could not start. Never rejects after stop(). */
  readonly ready: Promise<void>;
}

/** MediaPipe WASM is self-hosted. scripts/copy-mediapipe.mjs copies it from node_modules into public/mediapipe. */
export const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe`;
/** The hand model (7.8 MB) is the only remote asset. It is fetched only after an explicit click and consent. */
export const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export function canUseCamera(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * Why the camera could not start, only where the cause is reliably known. `getUserMedia` reports a DOMException name;
 * the hand-model or runtime load is tagged separately. Everything else stays 'unknown' and gets the generic message.
 */
export type CameraFailKind = 'denied' | 'missing' | 'busy' | 'unsupported' | 'model' | 'unknown';

/** A start failure tagged with its kind. The message is the original one, so logs and tests still see it. */
export class CameraStartError extends Error {
  constructor(
    readonly kind: CameraFailKind,
    readonly original?: unknown,
  ) {
    super(original instanceof Error ? original.message : typeof original === 'string' ? original : `camera start failed: ${kind}`);
    this.name = 'CameraStartError';
  }
}

const MEDIA_KIND: Record<string, CameraFailKind> = {
  NotAllowedError: 'denied',
  SecurityError: 'denied',
  NotFoundError: 'missing',
  OverconstrainedError: 'missing',
  NotReadableError: 'busy',
  AbortError: 'busy',
};

/** The kind of a camera start failure. A getUserMedia rejection is classified by its DOMException name only. */
export function cameraFailKind(e: unknown): CameraFailKind {
  if (e instanceof CameraStartError) return e.kind;
  return 'unknown';
}

function mediaKind(e: unknown): CameraFailKind {
  const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '';
  return MEDIA_KIND[name] ?? 'unknown';
}

export const CAMERA_FAIL_MESSAGE: Record<CameraFailKind, string> = {
  denied: "Camera permission was denied. You can allow it in the browser's site settings, or use the hold button below.",
  missing: 'No camera was found. Use the hold button below.',
  busy: 'The camera is busy or unavailable (another app may be using it). Use the hold button below.',
  unsupported: 'This browser or connection cannot use the camera. Use the hold button below.',
  model: 'The hand-tracking model could not load. Use the hold button below.',
  unknown: 'The camera or tracker could not start. Use the hold button below instead.',
};

export const cameraFailMessage = (kind: CameraFailKind): string => CAMERA_FAIL_MESSAGE[kind] ?? CAMERA_FAIL_MESSAGE.unknown;

export interface PalmLandmarker {
  detect(video: HTMLVideoElement, now: number): Landmark[][];
  close(): void;
}

export interface PalmDeps {
  getUserMedia: () => Promise<MediaStream>;
  loadLandmarker: () => Promise<PalmLandmarker>;
  raf: (cb: () => void) => void;
  now: () => number;
}

async function loadMediaPipe(): Promise<PalmLandmarker> {
  const vision = await import('@mediapipe/tasks-vision');
  const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
  const lm = await vision.HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: MODEL_URL }, runningMode: 'VIDEO', numHands: 1 });
  return { detect: (v, t) => lm.detectForVideo(v, t).landmarks, close: () => lm.close() };
}

const defaultDeps = (): PalmDeps => ({
  getUserMedia: () => {
    // No camera API at all, or a page served over plain HTTP: the browser cannot offer the camera here.
    const insecure = (globalThis as { isSecureContext?: boolean }).isSecureContext === false;
    if (insecure || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return Promise.reject(new CameraStartError('unsupported'));
    return navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
  },
  loadLandmarker: loadMediaPipe,
  raf: (cb) => requestAnimationFrame(cb),
  now: () => performance.now(),
});

/**
 * Start webcam open-palm detection. Called only from a user click. MediaPipe is loaded lazily with a
 * dynamic import. Frames are analyzed in memory and never recorded, stored or uploaded. The WASM
 * runtime is served from this app. Only the hand model is fetched from a public host, which the UI discloses.
 *
 * The session is returned synchronously so the caller can stop the camera at any moment: while the
 * permission prompt is open, while the hand model downloads, or while tracking. A stream that arrives
 * after stop() is stopped on arrival, a detector error while tracking stops everything and calls onError, and a landmarker that finishes loading after stop() is closed.
 */
export function startPalmWatch(video: HTMLVideoElement, onOpen: (open: boolean) => void, overrides: Partial<PalmDeps> = {}, onError?: (e: unknown) => void): GestureSession {
  const deps = { ...defaultDeps(), ...overrides };
  let stopped = false;
  let stream: MediaStream | null = null;
  let landmarker: PalmLandmarker | null = null;
  /** Give every track its own stop attempt so one throwing track cannot leave another one live. */
  const stopTracks = (st: MediaStream | null) => {
    let tracks: MediaStreamTrack[] = [];
    try {
      tracks = st ? [...st.getTracks()] : [];
    } catch {
      /* a stream that cannot list its tracks has nothing more to stop */
    }
    for (const t of tracks) {
      try {
        t.stop();
      } catch {
        /* keep going: the remaining tracks must still be stopped */
      }
    }
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    // Each step is isolated, so no failure can skip a later one or escape to the caller.
    const s = stream;
    const lm = landmarker;
    stream = null;
    landmarker = null;
    stopTracks(s);
    try {
      video.srcObject = null;
    } catch {
      /* element already gone */
    }
    try {
      lm?.close();
    } catch {
      /* already closed or failed, nothing more to release */
    }
  };
  const run = async () => {
    let s: MediaStream;
    try {
      s = await deps.getUserMedia();
    } catch (e) {
      throw e instanceof CameraStartError ? e : new CameraStartError(mediaKind(e), e);
    }
    if (stopped) {
      stopTracks(s);
      return;
    }
    stream = s;
    let lm: PalmLandmarker;
    try {
      lm = await deps.loadLandmarker();
    } catch (e) {
      throw new CameraStartError('model', e);
    }
    if (stopped) {
      try {
        lm.close();
      } catch {
        /* nothing more to release */
      }
      return;
    }
    landmarker = lm;
    video.srcObject = s;
    await video.play();
    if (stopped) return;
    const tick = () => {
      if (stopped || !landmarker) return;
      try {
        const res = landmarker.detect(video, deps.now());
        onOpen(res.length > 0 && isOpenPalm(res[0]));
      } catch (e) {
        // A detector failure after startup releases the camera and tracker, and lets the UI offer the typed fallback.
        stop();
        try {
          onOpen(false);
        } finally {
          onError?.(e);
        }
        return;
      }
      deps.raf(tick);
    };
    deps.raf(tick);
  };
  const ready = run().catch((e) => {
    const wasStopped = stopped;
    stop();
    if (!wasStopped) throw e;
  });
  return {
    stop,
    get stopped() {
      return stopped;
    },
    ready,
  };
}
