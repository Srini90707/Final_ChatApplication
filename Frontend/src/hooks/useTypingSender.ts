import { useCallback, useEffect, useRef } from 'react';
import { websocketService } from '@/services/websocket/websocketService';

/** While typing, "typing" is re-sent at most this often (the receiver expires it after ~2x). */
export const TYPING_REFRESH_MS = 3000;
/** "Stopped typing" is sent after this long without a keystroke. */
const TYPING_IDLE_MS = 2500;

/**
 * Sends the typing indicator for a 1-to-1 chat, throttled: at most one small frame every
 * TYPING_REFRESH_MS while the user types, one "stopped" frame when they pause, clear the input,
 * send, or leave the chat. Never one frame per keystroke.
 */
export function useTypingSender(receiverId: string | undefined, enabled = true) {
  const typingRef = useRef(false);
  const lastSentAtRef = useRef(0);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (typingRef.current && receiverId) {
      typingRef.current = false;
      lastSentAtRef.current = 0;
      websocketService.sendTyping(receiverId, false);
    }
  }, [receiverId]);

  const onTextChange = useCallback(
    (text: string) => {
      if (!receiverId || !enabled) return;
      if (!text.trim()) {
        stop();
        return;
      }
      const now = Date.now();
      if (!typingRef.current || now - lastSentAtRef.current >= TYPING_REFRESH_MS) {
        typingRef.current = true;
        lastSentAtRef.current = now;
        websocketService.sendTyping(receiverId, true);
      }
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(stop, TYPING_IDLE_MS);
    },
    [receiverId, enabled, stop]
  );

  // Leaving the chat (or switching to another one) ends the indicator.
  useEffect(() => stop, [stop]);
  useEffect(() => {
    if (!enabled) stop();
  }, [enabled, stop]);

  return { onTextChange, stop };
}
