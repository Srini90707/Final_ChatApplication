import { AppState, Platform, Vibration } from 'react-native';
import { AudioPlayer, AudioSource, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { DEVICE_RINGTONE_URI } from '@/services/notification/callNotifications';

/**
 * In-app call sounds:
 *  - ringtone: the callee's phone rings (looping) while an incoming call is shown in the app,
 *    with a phone-like vibration pattern;
 *  - ringback: the caller hears "ring-ring ... ring-ring" until the call is answered.
 *
 * When the app is in the background or closed, the incoming-call notification plays the same
 * ringtone through its notification channel instead (see callNotifications.ts), so the in-app
 * ringtone only plays while the app is in the foreground and never doubles up with it.
 *
 * On Android the ringtone is the phone's own (the one chosen in its sound settings), as for a
 * normal call. If the phone's ringtone cannot be played (none set, unreadable on some devices),
 * the app's bundled ringtone is used instead.
 */

type Tone = 'ringtone' | 'ringback';

const RINGTONE_SOURCE = require('../../../assets/sounds/call_ringtone.wav');
const RINGBACK_SOURCE = require('../../../assets/sounds/call_ringback.wav');
const DEVICE_RINGTONE_SOURCE: AudioSource = { uri: DEVICE_RINGTONE_URI };
/** The phone's ringtone must be playing within this time, or the bundled one is used. */
const DEVICE_RINGTONE_START_TIMEOUT_MS = 2500;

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
  /** Set once the phone's ringtone failed to play: later calls use the bundled one directly. */
  private deviceRingtoneUnavailable = false;
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private statusSubscription: { remove: () => void } | null = null;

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
    this.clearFallbackWatch();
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
        const useDeviceRingtone =
          tone === 'ringtone' && Platform.OS === 'android' && !this.deviceRingtoneUnavailable;
        if (this.play(useDeviceRingtone ? DEVICE_RINGTONE_SOURCE : tone === 'ringtone' ? RINGTONE_SOURCE : RINGBACK_SOURCE)) {
          if (useDeviceRingtone) this.watchDeviceRingtone(generation);
        } else if (useDeviceRingtone) {
          this.fallBackToBundledRingtone(generation);
        } else {
          this.current = null;
        }
      });
  }

  /** Creates and starts a looping player; false when it could not be created. */
  private play(source: AudioSource): boolean {
    try {
      const player = createAudioPlayer(source);
      player.loop = true;
      player.volume = 1;
      this.player = player;
      player.play();
      return true;
    } catch (err) {
      console.warn('[CallSounds] Unable to play call tone:', err);
      return false;
    }
  }

  /**
   * The phone's ringtone can fail without throwing (no ringtone set, or a device that does not let
   * apps read it): switch to the bundled ringtone on a playback error or if it has not started
   * playing shortly after.
   */
  private watchDeviceRingtone(generation: number): void {
    const player = this.player;
    if (!player) return;
    this.statusSubscription = player.addListener('playbackStatusUpdate', (status) => {
      if (generation !== this.generation) return;
      if (status.error) {
        this.fallBackToBundledRingtone(generation);
      } else if (status.playing) {
        this.clearFallbackWatch(); // it rings: nothing more to watch
      }
    });
    this.fallbackTimer = setTimeout(() => {
      this.fallbackTimer = null;
      if (generation !== this.generation) return;
      if (!this.player?.playing) this.fallBackToBundledRingtone(generation);
    }, DEVICE_RINGTONE_START_TIMEOUT_MS);
  }

  private fallBackToBundledRingtone(generation: number): void {
    if (generation !== this.generation || this.current !== 'ringtone') return;
    console.warn('[CallSounds] Phone ringtone unavailable, using the app ringtone');
    this.deviceRingtoneUnavailable = true;
    this.clearFallbackWatch();
    if (this.player) {
      const failed = this.player;
      this.player = null;
      try {
        failed.pause();
        failed.remove();
      } catch {}
    }
    if (!this.play(RINGTONE_SOURCE)) this.current = null;
  }

  private clearFallbackWatch(): void {
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.statusSubscription) {
      try {
        this.statusSubscription.remove();
      } catch {}
      this.statusSubscription = null;
    }
  }
}

export const callSounds = new CallSounds();
