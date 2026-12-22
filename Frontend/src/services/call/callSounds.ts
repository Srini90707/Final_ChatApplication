import { AppState, Platform, Vibration } from 'react-native';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

/**
 * In-app call sounds:
 *  - ringtone: the callee's phone rings (looping) while an incoming call is shown in the app,
 *    with a phone-like vibration pattern;
 *  - ringback: the caller hears "ring-ring ... ring-ring" until the call is answered.
 *
 * When the app is in the background or closed, the incoming-call notification plays the same
 * ringtone through its notification channel instead (see callNotifications.ts), so the in-app
 * ringtone only plays while the app is in the foreground and never doubles up with it.
 */

type Tone = 'ringtone' | 'ringback';

const RINGTONE_SOURCE = require('../../../assets/sounds/call_ringtone.wav');
const RINGBACK_SOURCE = require('../../../assets/sounds/call_ringback.wav');

/** Phone-like vibration: 1 s on, 1 s off, repeated (index 0 is the initial delay). */
const RING_VIBRATION_PATTERN = Platform.OS === 'android' ? [0, 1000, 1000] : [1000];

class CallSounds {
  private player: AudioPlayer | null = null;
  private current: Tone | null = null;
  private vibrating = false;
  /** Increments on every start/stop, so a slow audio-mode change never resumes a stopped tone. */
  private generation = 0;
  /** A call already answered from its notification: it must not start ringing in-app again. */
  private answeringCallId: string | null = null;

  /** Marks a call as being answered (e.g. "Accept" on the notification) and stops ringing. */
  markAnswering(callId: string | undefined): void {
    this.answeringCallId = callId || null;
    this.stop();
  }

  /** Starts the incoming-call ringtone and vibration. No-op if it is already playing. */
  startRingtone(callId?: string): void {
    if (AppState.currentState !== 'active') return; // the notification rings while in background
    if (callId && callId === this.answeringCallId) return;
    this.start('ringtone');
    if (!this.vibrating) {
      this.vibrating = true;
      Vibration.vibrate(RING_VIBRATION_PATTERN, true);
    }
  }

  /** Starts the caller's ringback tone. No-op if it is already playing. */
  startRingback(): void {
    this.start('ringback');
  }

  /** Stops any call tone and vibration. Safe to call at any time and repeatedly. */
  stop(): void {
    this.generation += 1;
    this.current = null;
    if (this.vibrating) {
      this.vibrating = false;
      Vibration.cancel();
    }
    if (this.player) {
      const player = this.player;
      this.player = null;
      try {
        player.pause();
        player.remove();
      } catch {}
      // Give audio focus back so other apps (music, video) resume normally.
      setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: true }).catch(() => {});
    }
  }

  private start(tone: Tone): void {
    if (this.current === tone && this.player) return;
    this.stop();
    const generation = this.generation;
    this.current = tone;

    // An incoming ringtone obeys silent/vibrate mode like a real phone ringtone (vibration still
    // runs). The ringback is call feedback for the caller and always plays.
    setAudioModeAsync({
      playsInSilentMode: tone === 'ringback',
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    })
      .catch(() => {})
      .then(() => {
        if (generation !== this.generation) return; // stopped or replaced meanwhile
        try {
          const player = createAudioPlayer(tone === 'ringtone' ? RINGTONE_SOURCE : RINGBACK_SOURCE);
          player.loop = true;
          player.volume = 1;
          this.player = player;
          player.play();
        } catch (err) {
          console.warn('[CallSounds] Unable to play call tone:', err);
          this.current = null;
        }
      });
  }
}

export const callSounds = new CallSounds();
