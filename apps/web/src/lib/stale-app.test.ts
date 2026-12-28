import { describe, expect, it } from "vitest";
import { STALE_AFTER_MS, shouldReload } from "./stale-app";

describe("shouldReload", () => {
  const back = { path: "/", hiddenMs: STALE_AFTER_MS, hasDraft: false };

  it("reloads Chef and the grocery list after a long time away", () => {
    expect(shouldReload(back)).toBe(true);
    expect(shouldReload({ ...back, path: "/groceries" })).toBe(true);
  });

  it("leaves a quick switch between apps alone", () => {
    expect(shouldReload({ ...back, hiddenMs: STALE_AFTER_MS - 1 })).toBe(false);
  });

  it("never throws away something half-typed", () => {
    expect(shouldReload({ ...back, hasDraft: true })).toBe(false);
  });

  it("leaves other pages alone, where an edit could be open", () => {
    expect(shouldReload({ ...back, path: "/recipes/abc" })).toBe(false);
  });
});
