import { Message } from '@/types/chat';

/**
 * Call entries: chat messages of type "call" that the server writes when a 1-to-1 call ends.
 * The sender is always the caller, the receiver the callee, and the text is a small JSON object:
 * {"v":1,"callType":"VOICE"|"VIDEO","status":"ENDED"|"MISSED"|"CANCELLED"|"DECLINED"|"BUSY",
 *  "answered":boolean,"durationSec"?:number,"startedAt"?:string}
 * They are not end-to-end encrypted (the server already knows these facts from its call records).
 */
export type CallLogStatus = 'ENDED' | 'MISSED' | 'CANCELLED' | 'DECLINED' | 'BUSY';

export interface CallLogInfo {
  isVideo: boolean;
  status: CallLogStatus;
  answered: boolean;
  durationSec?: number;
}

const STATUSES: CallLogStatus[] = ['ENDED', 'MISSED', 'CANCELLED', 'DECLINED', 'BUSY'];

export function isCallLogMessage(message: Pick<Message, 'messageType'>): boolean {
  return (message.messageType || '').toLowerCase() === 'call';
}

const parsedCache = new Map<string, CallLogInfo | null>();

/** Parses a call entry's text; null when it is not one (or is malformed). */
export function parseCallLog(message: Pick<Message, 'messageType' | 'text'>): CallLogInfo | null {
  if (!isCallLogMessage(message) || !message.text) return null;
  const cached = parsedCache.get(message.text);
  if (cached !== undefined) return cached;
  let info: CallLogInfo | null = null;
  try {
    const raw = JSON.parse(message.text);
    const status = String(raw?.status || '').toUpperCase() as CallLogStatus;
    if (STATUSES.includes(status)) {
      const duration = Number(raw?.durationSec);
      info = {
        isVideo: String(raw?.callType || '').toUpperCase() === 'VIDEO',
        status,
        answered: raw?.answered === true || status === 'ENDED',
        durationSec: Number.isFinite(duration) && duration >= 0 ? Math.floor(duration) : undefined,
      };
    }
  } catch {
    info = null;
  }
  if (parsedCache.size > 500) parsedCache.clear();
  parsedCache.set(message.text, info);
  return info;
}

/** "0:42", "4:05", "1:02:09". */
export function formatCallDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

export interface CallLogLabel {
  /** e.g. "Voice call", "Missed video call". */
  title: string;
  /** e.g. "4:32", "No answer", "Declined"; empty when there is nothing to add. */
  detail: string;
  /** Shown in red: a call the viewer received and did not pick up. */
  missed: boolean;
}

/** Wording from the viewer's side: the caller sees outgoing wording, the callee incoming. */
export function describeCallLog(info: CallLogInfo, isOutgoing: boolean): CallLogLabel {
  const kind = info.isVideo ? 'video call' : 'voice call';
  const Kind = info.isVideo ? 'Video call' : 'Voice call';

  if (info.answered) {
    return {
      title: Kind,
      detail: info.durationSec !== undefined ? formatCallDuration(info.durationSec) : '',
      missed: false,
    };
  }

  if (isOutgoing) {
    switch (info.status) {
      case 'CANCELLED':
        return { title: `Cancelled ${kind}`, detail: '', missed: false };
      case 'DECLINED':
        return { title: Kind, detail: 'Declined', missed: false };
      case 'BUSY':
        return { title: Kind, detail: 'Busy', missed: false };
      default:
        return { title: Kind, detail: 'No answer', missed: false };
    }
  }

  if (info.status === 'DECLINED') {
    return { title: `Declined ${kind}`, detail: '', missed: false };
  }
  // MISSED, CANCELLED (caller hung up while ringing) and BUSY are all calls the viewer missed.
  return { title: `Missed ${kind}`, detail: '', missed: true };
}

/** One-line chat-list preview, e.g. "📞 Missed voice call" or "📹 Video call · 4:32". */
export function callLogPreview(info: CallLogInfo, isOutgoing: boolean): string {
  const label = describeCallLog(info, isOutgoing);
  const icon = info.isVideo ? '📹' : '📞';
  return `${icon} ${label.title}${label.detail ? ` · ${label.detail}` : ''}`;
}
