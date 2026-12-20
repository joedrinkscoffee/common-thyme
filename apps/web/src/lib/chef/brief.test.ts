import { describe, expect, it } from "vitest";
import { buildBrief, type HomeDinner, type HomeWeek } from "./brief";

const dinner = (id: string, date: string, status: HomeDinner["status"] = "planned"): HomeDinner => ({
  id,
  date,
  meal: "dinner",
  recipeId: id,
  title: id,
  photoUrl: null,
  sharedWithKids: false,
  status,
  useUp: [],
});
const week = (weekStart: string, dinners: HomeDinner[], status: HomeWeek["status"] = "approved"): HomeWeek => ({ weekStart, label: "", range: "", status, dinners });
const text = (b: ReturnType<typeof buildBrief>) => b.paragraphs.map((p) => p.map((s) => (typeof s === "string" ? s : "bold" in s ? s.bold : s.sticker)).join("")).join("\n");

// Mon Dec 14 2026 … Sun Dec 20.
const THIS = "2026-12-14";
const NEXT = "2026-12-21";

describe("buildBrief", () => {
  it("opens the week with what's next and the grocery list", () => {
    const b = buildBrief({
      today: THIS,
      hour: 8,
      firstName: "Joe",
      thisWeek: week(THIS, [dinner("Tacos", THIS), dinner("Salmon", "2026-12-16")]),
      nextWeek: week(NEXT, []),
      lastWeek: null,
      recipeCount: 10,
    });
    expect(text(b)).toContain("Morning, Joe. Tonight is Tacos, then Salmon on Wednesday.");
    expect(b.grocery).toBe(THIS);
    expect(b.checkIn).toBeNull();
  });

  it("asks about a missed dinner midweek, without a grocery link", () => {
    const b = buildBrief({
      today: "2026-12-17",
      hour: 18,
      firstName: "Joe",
      thisWeek: week(THIS, [dinner("Tacos", THIS, "cooked"), dinner("Stir fry", "2026-12-16"), dinner("Salmon", "2026-12-18")]),
      nextWeek: week(NEXT, []),
      lastWeek: null,
      recipeCount: 10,
    });
    expect(b.checkIn).toMatchObject({ title: "Stir fry", when: "last night" });
    expect(text(b)).toContain("Next up is Salmon tomorrow.");
    expect(b.grocery).toBeNull();
  });

  it("offers to draft next week on the weekend", () => {
    const b = buildBrief({
      today: "2026-12-19",
      hour: 10,
      firstName: "Joe",
      thisWeek: week(THIS, [dinner("Tacos", THIS, "cooked")]),
      nextWeek: week(NEXT, []),
      lastWeek: null,
      recipeCount: 10,
    });
    expect(text(b)).toContain("Next week isn't planned yet. Want me to draft it?");
    expect(b.suggestions[0]).toBe("Plan next week");
  });

  it("links next week's list once it's locked in", () => {
    const b = buildBrief({
      today: "2026-12-19",
      hour: 10,
      firstName: "Joe",
      thisWeek: week(THIS, [dinner("Tacos", THIS, "cooked")]),
      nextWeek: week(NEXT, [dinner("Soup", NEXT)], "approved"),
      lastWeek: null,
      recipeCount: 10,
    });
    expect(b.grocery).toBe(NEXT);
  });
});
