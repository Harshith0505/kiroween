// Copies the MediaPipe WASM runtime from node_modules into public/mediapipe so it is self-hosted.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const src = 'node_modules/@mediapipe/tasks-vision/wasm';
const dest = 'public/mediapipe';
if (!existsSync(src)) {
  console.warn('copy-mediapipe: tasks-vision is not installed, skipping');
} else {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log(`copy-mediapipe: copied ${src} to ${dest}`);
}
