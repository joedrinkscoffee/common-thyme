/** How long the home-screen app can sit in the background before it reloads on return. */
export const STALE_AFTER_MS = 60 * 60 * 1000;

/** Pages that go out of date while the phone is away, and hold nothing half-finished but what's typed in a box. */
const LIVE_PAGES = ["/", "/groceries"];

export function shouldReload({ path, hiddenMs, hasDraft }: { path: string; hiddenMs: number; hasDraft: boolean }): boolean {
  return hiddenMs >= STALE_AFTER_MS && LIVE_PAGES.includes(path) && !hasDraft;
}
