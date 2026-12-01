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
  stop(): void;
}

/** MediaPipe WASM is self-hosted. scripts/copy-mediapipe.mjs copies it from node_modules into public/mediapipe. */
export const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe`;
/** The hand model (7.8 MB) is the only remote asset. It is fetched only after an explicit click and consent. */
export const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export function canUseCamera(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
}

/**
 * Start webcam open-palm detection. Called only from a user click. MediaPipe is loaded lazily with a
 * dynamic import. Frames are analyzed in memory and never recorded, stored or uploaded. The WASM
 * runtime is served from this app. Only the hand model is fetched from a public host, which the UI discloses.
 */
export async function startPalmWatch(video: HTMLVideoElement, onOpen: (open: boolean) => void): Promise<GestureSession> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
  let stopped = false;
  const stop = () => {
    stopped = true;
    stream.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
  };
  try {
    const vision = await import('@mediapipe/tasks-vision');
    const fileset = await vision.FilesetResolver.forVisionTasks(WASM_PATH);
    const landmarker = await vision.HandLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: MODEL_URL }, runningMode: 'VIDEO', numHands: 1 });
    video.srcObject = stream;
    await video.play();
    const tick = () => {
      if (stopped) {
        landmarker.close();
        return;
      }
      const res = landmarker.detectForVideo(video, performance.now());
      onOpen(res.landmarks.length > 0 && isOpenPalm(res.landmarks[0]));
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  } catch (e) {
    stop();
    throw e;
  }
  return { stop };
}
