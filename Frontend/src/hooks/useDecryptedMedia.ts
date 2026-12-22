import { useCallback, useEffect, useSyncExternalStore } from 'react';
import {
  DecryptState,
  ensureDecrypted,
  getDecryptState,
  subscribeDecryptState,
} from '@/services/media/mediaCrypto';
import { Message } from '@/types/chat';

const NONE: DecryptState = { status: 'ready' };
const noopSubscribe = () => () => {};

export interface DecryptedMedia {
  /** URI to render: the device file, the decrypted cache file, or (legacy) the remote URL. */
  uri: string | undefined;
  /** True only for encrypted attachments that are not available yet. */
  pending: boolean;
  loading: boolean;
  failed: boolean;
  /** Starts (or retries) the download + decryption. */
  load: () => void;
}

/**
 * Resolves the playable source of an attachment.
 *
 * - The sender's own fresh attachment plays from the device file.
 * - Encrypted attachments are downloaded and decrypted once (shared by every bubble showing it)
 *   and then served from the on-disk cache. `autoLoad` starts that immediately; otherwise it
 *   waits for `load()` (large videos, so scrolling a chat does not download them all).
 * - Attachments sent before encryption existed keep using their remote URL.
 */
export function useDecryptedMedia(
  message: Pick<Message, 'attachmentUrl' | 'localUri' | 'mediaKey' | 'mediaMime'>,
  autoLoad: boolean
): DecryptedMedia {
  const { attachmentUrl, localUri, mediaKey, mediaMime } = message;
  const encrypted = !localUri && !!mediaKey && !!attachmentUrl;
  const url = encrypted ? attachmentUrl! : '';

  const subscribe = useCallback(
    (listener: () => void) => (url ? subscribeDecryptState(url, listener) : noopSubscribe()),
    [url]
  );
  const getSnapshot = useCallback(() => (url ? getDecryptState(url, mediaMime) : NONE), [url, mediaMime]);
  const state = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const load = useCallback(() => {
    if (url && mediaKey) ensureDecrypted(url, mediaKey, mediaMime);
  }, [url, mediaKey, mediaMime]);

  useEffect(() => {
    if (autoLoad && state.status === 'idle') load();
  }, [autoLoad, state.status, load]);

  if (!encrypted) {
    return { uri: localUri || attachmentUrl, pending: false, loading: false, failed: false, load };
  }
  return {
    uri: state.status === 'ready' ? state.uri : undefined,
    pending: state.status !== 'ready',
    loading: state.status === 'loading',
    failed: state.status === 'error',
    load,
  };
}
