/**
 * Chef's chat comes in conversations. After a quiet stretch with no messages,
 * the next visit starts a new one: the page opens on Chef's fresh note, and
 * the earlier conversations stay one tap away. Nothing is deleted, and Chef's
 * memory (What Chef knows, the week plan) carries over.
 */
import type { HomeMessage } from "./home";

/** How long the chat has to be quiet before the next visit starts a new conversation. */
export const QUIET_GAP_MS = 12 * 60 * 60 * 1000;

/** When a message was sent; messages added on this page (not saved yet) count as now. */
function sentAt(m: { at: string }, now: number): number {
  const t = m.at ? Date.parse(m.at) : NaN;
  return Number.isNaN(t) ? now : t;
}

/** True when `next` opens a new conversation after `prev` (oldest first). */
export function startsConversation(prev: { at: string } | undefined, next: { at: string }, now = Date.now()): boolean {
  if (!prev) return true;
  return sentAt(next, now) - sentAt(prev, now) >= QUIET_GAP_MS;
}

/**
 * The conversation still going on, from messages ordered oldest first.
 * `complete` is false when every message given belongs to it, so it may
 * reach back further than what was loaded.
 */
export function currentConversation<T extends { at: string }>(messages: T[], now = Date.now()): { messages: T[]; complete: boolean } {
  const last = messages.at(-1);
  if (!last || now - sentAt(last, now) >= QUIET_GAP_MS) return { messages: [], complete: true };
  for (let i = messages.length - 1; i > 0; i--) {
    if (startsConversation(messages[i - 1], messages[i], now)) return { messages: messages.slice(i), complete: true };
  }
  return { messages, complete: false };
}

/** What the home page shows of the chat: the current conversation, newest last. */
export type ChatOpening = {
  messages: HomeMessage[];
  /** Saved messages older than the ones shown. */
  hasEarlier: boolean;
  /** Whether the oldest message shown starts the current conversation. */
  startShown: boolean;
  /** Where loading earlier messages starts: the oldest message shown, or the time the page opened. */
  before: string;
};

/** How many messages the page shows at first; older ones load as you scroll up. */
export const OPENING_LIMIT = 30;

/**
 * Picks the current conversation out of the newest saved messages (oldest
 * first). `more` says whether anything older than `recent` was saved.
 */
export function chatOpening(recent: HomeMessage[], more: boolean, now = Date.now()): ChatOpening {
  const current = currentConversation(recent, now);
  const shown = current.messages.slice(-OPENING_LIMIT);
  const cut = shown.length < current.messages.length;
  return {
    messages: shown,
    hasEarlier: shown.length < recent.length || more,
    startShown: current.complete && !cut,
    before: shown[0]?.at || new Date(now).toISOString(),
  };
}
