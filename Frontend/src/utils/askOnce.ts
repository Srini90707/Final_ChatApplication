import { storageService } from '@/services/storage/storageService';

/**
 * Permission prompts the app shows on its own (not in response to the user tapping something)
 * are shown at most once per install. Without this, every launch re-asked any permission the
 * user had refused or granted "only this time".
 *
 * Features the user actively uses (calling, voice notes, camera) still ask when needed; the
 * system shows nothing when the permission is already granted.
 */
const inFlight = new Map<string, Promise<boolean>>();

export async function hasAskedBefore(key: string): Promise<boolean> {
  try {
    return (await storageService.getItem(`asked_${key}`)) === '1';
  } catch {
    return false;
  }
}

export async function markAsked(key: string): Promise<void> {
  try {
    await storageService.setItem(`asked_${key}`, '1');
  } catch {
    // Worst case the prompt can appear once more.
  }
}

/** Runs `ask` only the first time for `key`; concurrent callers share the same run. */
export function askOnce(key: string, ask: () => Promise<boolean>): Promise<boolean> {
  const running = inFlight.get(key);
  if (running) return running;
  const run = (async () => {
    if (await hasAskedBefore(key)) return false;
    await markAsked(key);
    return ask();
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, run);
  return run;
}
