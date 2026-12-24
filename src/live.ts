import type { ScoreRow } from './store.ts';

/** What the game tells the second screen while someone is playing. */
export interface LiveState {
  name: string;
  score: number;
  streak: number;
  secondsLeft: number;
  prompt: string;
}

export type LiveMessage =
  | { type: 'live'; state: LiveState }
  | { type: 'idle' }
  | { type: 'score'; row: ScoreRow }
  /** Staff changed settings, scores or the day's lock: other windows should read storage again. */
  | { type: 'changed' };

const CHANNEL = 'keybind-rush';

/**
 * Messages between the game window and the board window. Both are pages of the same site
 * in the same browser, so this needs no server and no network at all.
 */
export interface LiveLink {
  send(message: LiveMessage): void;
  listen(handler: (message: LiveMessage) => void): void;
  close(): void;
}

export function openLiveLink(): LiveLink {
  // Very old browsers have no BroadcastChannel; the board then falls back to reading storage.
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
  return {
    send(message) {
      try {
        channel?.postMessage(message);
      } catch {
        // A closed channel must never break the game.
      }
    },
    listen(handler) {
      if (channel) channel.onmessage = (event: MessageEvent<LiveMessage>) => handler(event.data);
    },
    close() {
      channel?.close();
    },
  };
}
