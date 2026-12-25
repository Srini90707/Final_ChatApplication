import { AppState, Platform, Vibration } from 'react-native';
import { AudioPlayer, AudioSource, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import {
  startInAppDeviceRingtone,
  stopInAppDeviceRingtone,
} from '@/services/notification/callNotifications';

/**
 * In-app call sounds:
 *  - ringtone: the callee's phone rings (looping) while an incoming call is shown in the app,
 *    with a phone-like vibration pattern;
 *  - ringback: the caller hears "ring-ring ... ring-ring" until the call is answered.
 *
 * When the app is in the background or closed, the incoming-call notification rings instead (see
 * callNotifications.ts), so the in-app ringtone only plays while the app is in the foreground and
 * never doubles up with it.
 *
 * On Android the ringtone is the phone's own, as for a normal call, played through a quiet
 * notification (startInAppDeviceRingtone): the app's audio player cannot read the phone's ringtone
 * on many phones and played the bundled tone instead. The bundled ringtone is used only when that
 * notification cannot ring (notifications turned off for the app), and on iOS.
 */

type Tone = 'ringtone' | 'ringback';

const RINGTONE_SOURCE = require('../../../assets/sounds/call_ringtone.wav');
const RINGBACK_SOURCE = require('../../../assets/sounds/call_ringback.wav');

/** Phone-like vibration: 1 s on, 1 s off, repeated (index 0 is the initial delay). */
const RING_VIBRATION_PATTERN = Platform.OS === 'android' ? [0, 1000, 1000] : [1000];

export interface RingingCall {
  callId?: string;
  callerName?: string;
  isVideo?: boolean;
}

class CallSounds {
  private player: AudioPlayer | null = null;
  private current: Tone | null = null;
  private vibrating = false;
  /** Increments on every start/stop, so a slow start never resumes a stopped tone. */
  private generation = 0;
  /** A call already answered from its notification: it must not start ringing in-app again. */
  private answeringCallId: string | null = null;
  /** The call whose phone ringtone is ringing through the in-app notification. */
  private ringingNotificationCallId: string | null = null;

  /** Marks a call as being answered (e.g. "Accept" on the notification) and stops ringing. */
  markAnswering(callId: string | undefined): void {
    this.answeringCallId = callId || null;
    this.stop();
  }

  /** Starts the incoming-call ringtone and vibration. No-op if it is already ringing. */
  startRingtone(call: RingingCall = {}): void {
    if (AppState.currentState !== 'active') return; // the notification rings while in background
    if (call.callId && call.callId === this.answeringCallId) return;

    if (this.current !== 'ringtone') {
      if (Platform.OS === 'android' && call.callId) {
        this.ringWithPhoneRingtone(call.callId, call);
      } else {
        this.start('ringtone');
      }
    }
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
    if (this.ringingNotificationCallId) {
      stopInAppDeviceRingtone(this.ringingNotificationCallId);
      this.ringingNotificationCallId = null;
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

  /** Android: the phone's ringtone through the in-app ringing notification, else the bundled one. */
  private ringWithPhoneRingtone(callId: string, call: RingingCall): void {
    this.stop();
    const generation = this.generation;
    this.current = 'ringtone';
    this.ringingNotificationCallId = callId;

    startInAppDeviceRingtone({
      callId,
      callerName: call.callerName || 'Incoming call',
      isVideo: Boolean(call.isVideo),
    })
      .catch((err) => {
        console.warn('[CallSounds] Phone ringtone unavailable:', err);
        return false;
      })
      .then((ringing) => {
        if (generation !== this.generation) {
          // Answered, declined or ended while it was starting: it must not keep ringing.
          if (ringing) stopInAppDeviceRingtone(callId);
          return;
        }
        if (!ringing) {
          this.ringingNotificationCallId = null;
          this.current = null;
          this.start('ringtone'); // bundled ringtone
        }
      });
  }

  /** Plays a bundled tone (looping) with the app's audio player. */
  private start(tone: Tone): void {
    if (this.current === tone && this.player) return;
    const keepVibrating = this.vibrating;
    this.stop();
    if (keepVibrating) {
      this.vibrating = true;
      Vibration.vibrate(RING_VIBRATION_PATTERN, true);
    }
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
        if (!this.play(tone === 'ringtone' ? RINGTONE_SOURCE : RINGBACK_SOURCE)) this.current = null;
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
}

export const callSounds = new CallSounds();
