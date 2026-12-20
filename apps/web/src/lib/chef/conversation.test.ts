import { describe, expect, it } from "vitest";
import { chatOpening, currentConversation, startsConversation, QUIET_GAP_MS } from "./conversation";
import type { HomeMessage } from "./home";

const NOW = Date.parse("2026-12-20T18:00:00Z");
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();
const msg = (id: string, h: number): HomeMessage => ({ id, role: "user", author: "Joe", body: id, choice: null, changes: [], at: hoursAgo(h) });

describe("startsConversation", () => {
  it("starts one after a quiet gap", () => {
    expect(startsConversation(undefined, msg("a", 1), NOW)).toBe(true);
    expect(startsConversation(msg("a", 30), msg("b", 1), NOW)).toBe(true);
    expect(startsConversation(msg("a", 2), msg("b", 1), NOW)).toBe(false);
  });
  it("counts unsaved messages as now", () => {
    expect(startsConversation(msg("a", 1), { at: "" }, NOW)).toBe(false);
  });
  it("uses a 12 hour gap", () => {
    expect(QUIET_GAP_MS).toBe(12 * 3_600_000);
  });
});

describe("currentConversation", () => {
  it("is empty after a quiet night", () => {
    expect(currentConversation([msg("a", 40), msg("b", 13)], NOW)).toEqual({ messages: [], complete: true });
  });
  it("keeps the messages after the last gap", () => {
    const got = currentConversation([msg("a", 40), msg("b", 39), msg("c", 3), msg("d", 2)], NOW);
    expect(got.messages.map((m) => m.id)).toEqual(["c", "d"]);
    expect(got.complete).toBe(true);
  });
  it("says when the conversation may reach back further", () => {
    const got = currentConversation([msg("a", 3), msg("b", 2)], NOW);
    expect(got.messages.map((m) => m.id)).toEqual(["a", "b"]);
    expect(got.complete).toBe(false);
  });
});

describe("chatOpening", () => {
  it("opens fresh with the history one tap away", () => {
    expect(chatOpening([msg("a", 30), msg("b", 29)], false, NOW)).toEqual({ messages: [], hasEarlier: true, startShown: true, before: new Date(NOW).toISOString() });
  });
  it("has nothing earlier for a brand new household", () => {
    expect(chatOpening([], false, NOW)).toMatchObject({ messages: [], hasEarlier: false, startShown: true });
  });
  it("shows an ongoing conversation and knows where it starts", () => {
    const got = chatOpening([msg("a", 30), msg("b", 2), msg("c", 1)], false, NOW);
    expect(got.messages.map((m) => m.id)).toEqual(["b", "c"]);
    expect(got).toMatchObject({ hasEarlier: true, startShown: true, before: hoursAgo(2) });
  });
  it("caps a long conversation at the newest 30", () => {
    const long = Array.from({ length: 35 }, (_, i) => msg(`m${i}`, 5 - i * 0.1));
    const got = chatOpening(long, false, NOW);
    expect(got.messages).toHaveLength(30);
    expect(got.messages[0].id).toBe("m5");
    expect(got).toMatchObject({ hasEarlier: true, startShown: false });
  });
});
