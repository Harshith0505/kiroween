import type { PersonalityId } from '../pet';
import { canSpeak, speak, stopSpeaking } from './speech';
import type { SpeakOptions } from './speech';

/**
 * Pluggable voice output. The default is the browser's SpeechSynthesis, which makes no network
 * calls from app code. Alternative providers (for example Amazon Polly, see docs/aws-optional.md)
 * are opt-in and must only receive generated roast text, never merchant names or amounts.
 */
export interface VoiceProvider {
  readonly id: string;
  canSpeak(): boolean;
  /** Speak a line. A new call interrupts the previous line. `opts.voiceURI` is a hint the provider may ignore. */
  speak(text: string, personality: PersonalityId, opts?: SpeakOptions): void;
  stop(): void;
}

export const browserVoice: VoiceProvider = {
  id: 'browser',
  canSpeak,
  speak,
  stop: stopSpeaking,
};

let active: VoiceProvider = browserVoice;

export function getVoiceProvider(): VoiceProvider {
  return active;
}

/** Opt-in: install a custom provider. Pass undefined to restore the browser default. */
export function setVoiceProvider(provider?: VoiceProvider): void {
  active = provider ?? browserVoice;
}
