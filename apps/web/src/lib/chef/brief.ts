/**
 * Chef's note at the top of the home page: what's happening this week, what
 * still needs using up, and the one thing to ask. Written in code, not by the
 * model, so opening the app costs nothing and is instant.
 */
import { addDays, relativeDay, weekDates, weekRangeLabel, weekStartOf, weekdayIndex } from "./dates";
import type { DinnerStatus, MealType, PlanStatus } from "./store";
import { holidayWeekName } from "./holidays";

export type HomeDinner = {
  /** Breakfast, lunch or dinner. */
  meal: MealType;
  id: string;
  date: string;
  recipeId: string;
  title: string;
  photoUrl: string | null;
  sharedWithKids: boolean;
  status: DinnerStatus;
  useUp: string[];
};

export type HomeWeek = {
  weekStart: string;
  label: string;
  range: string;
  status: PlanStatus | null;
  dinners: HomeDinner[];
};

/** A paragraph: plain text, bold dish names and ingredient stickers. */
export type Segment = string | { bold: string } | { sticker: string; count: number };

export type Brief = {
  paragraphs: Segment[][];
  /** One unmarked dinner to ask about; `later` is false when the week has no nights left. */
  checkIn: { dinnerId: string; title: string; when: string; later: boolean; waiting: number } | null;
  /** The week whose grocery list the note links to, when shopping is what's next. */
  grocery: string | null;
  suggestions: string[];
};

/** Ingredients more than one of these meals uses up, with how many use each, most-shared first. */
export function sharedIngredients(dinners: HomeDinner[]): { name: string; n: number }[] {
  const c = new Map<string, number>();
  for (const d of dinners) for (const p of new Set(d.useUp)) c.set(p, (c.get(p) ?? 0) + 1);
  return [...c.entries()]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, n]) => ({ name, n }));
}

function sharedLeft(dinners: HomeDinner[]): { name: string; n: number }[] {
  return sharedIngredients(dinners).slice(0, 3);
}

function stickerList(items: { name: string; n: number }[]): Segment[] {
  const out: Segment[] = [];
  items.forEach((s, i) => {
    if (i > 0) out.push(i === items.length - 1 ? " and " : ", ");
    out.push({ sticker: s.name, count: s.n });
  });
  return out;
}

export function greeting(hour: number, firstName: string | null): string {
  const part = hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  return firstName ? `${part}, ${firstName}.` : `${part}.`;
}

/** The weeks the home page shows: this one, and the next once it matters. */
export function homeWeekStarts(today: string): string[] {
  const thisWeek = weekStartOf(today);
  return [thisWeek, addDays(thisWeek, 7)];
}

export function weekLabel(weekStart: string, today: string): string {
  const diff = (Date.parse(weekStart) - Date.parse(weekStartOf(today))) / (7 * 86_400_000);
  return diff === 0 ? "This week" : diff === 1 ? "Next week" : diff === -1 ? "Last week" : `Week of ${weekRangeLabel(weekStart)}`;
}

export function buildBrief(opts: {
  today: string;
  hour: number;
  firstName: string | null;
  thisWeek: HomeWeek;
  nextWeek: HomeWeek;
  lastWeek: { cooked: number; total: number } | null;
  recipeCount: number;
}): Brief {
  const { today, thisWeek, nextWeek } = opts;
  const paragraphs: Segment[][] = [];
  const suggestions: string[] = [];
  const day = weekdayIndex(today); // 0 Monday … 6 Sunday
  const lateWeek = day >= 4;
  let grocery: string | null = null;

  if (opts.recipeCount === 0) {
    return {
      paragraphs: [[greeting(opts.hour, opts.firstName), " Once there are some recipes in, I can plan your week. The fastest way in is your browser bookmarks: Add recipes takes a whole folder at once. Or paste me a link."]],
      checkIn: null,
      grocery: null,
      suggestions: ["Add a recipe from a link"],
    };
  }

  // This week.
  const live = thisWeek.dinners.filter((d) => d.status !== "moved");
  const cooked = live.filter((d) => d.status === "cooked").length;
  const upcoming = live.filter((d) => d.status === "planned" && d.date >= today);
  const tonight = upcoming.find((d) => d.date === today && d.meal === "dinner");
  const first: Segment[] = [greeting(opts.hour, opts.firstName), " "];
  if (opts.lastWeek && day <= 1 && opts.lastWeek.total > 0) {
    first.push(`Last week you cooked ${opts.lastWeek.cooked} of ${opts.lastWeek.total}. `);
  }
  if (!live.length) {
    first.push("Nothing's planned for this week yet.");
    if (!lateWeek) suggestions.push("Plan the rest of this week");
  } else {
    // What's cooking next, so the note reads like a follow-up on the week, not a summary of it.
    const after = upcoming.filter((d) => d !== tonight && d.meal === "dinner" && d.date > today).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (tonight && after) first.push("Tonight is ", { bold: tonight.title }, `, then `, { bold: after.title }, ` ${relativeDay(after.date, today)}. `);
    else if (tonight) first.push("Tonight is ", { bold: tonight.title }, ". ");
    else if (after) first.push("Next up is ", { bold: after.title }, ` ${relativeDay(after.date, today)}. `);
    // Early in the week the shopping is still ahead: the list is one tap away.
    if (day <= 2 && upcoming.length) grocery = thisWeek.weekStart;
    if (cooked > 0) first.push(`You've cooked ${cooked} of ${live.length} so far.`);
    else if (!tonight) first.push(`${live.length} ${live.length === 1 ? "dinner is" : "dinners are"} planned this week.`);
  }
  const left = sharedLeft(upcoming);
  if (left.length && upcoming.length > 1) first.push(" Still to use up: ", ...stickerList(left), ".");
  paragraphs.push(first);

  // The one thing to ask: the most recent dinner nobody checked in on.
  const missed = live
    .filter((d) => d.status === "planned" && d.date < today && d.date >= addDays(today, -6))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const waiting = live.filter((d) => d.status === "planned" && d.date < today).length;
  const openNights = weekDates(thisWeek.weekStart).filter((n) => n >= today && !live.some((d) => d.date === n && d.status !== "skipped"));
  const checkIn = missed
    ? { dinnerId: missed.id, title: missed.title, when: relativeDay(missed.date, today), later: openNights.length > 0, waiting }
    : null;

  // Next week, once it's close.
  if (lateWeek || !upcoming.length) {
    const next = nextWeek.dinners.filter((d) => d.status !== "moved");
    if (!next.length) {
      paragraphs.push(["Next week isn't planned yet. Want me to draft it?"]);
      suggestions.unshift("Plan next week");
    } else if (nextWeek.status === "approved") {
      paragraphs.push([`Next week is locked in: ${next.length} dinners. Your grocery list is ready when you are.`]);
      grocery = nextWeek.weekStart;
    } else {
      const shared = sharedLeft(next);
      const holiday = holidayWeekName(nextWeek.weekStart);
      paragraphs.push([
        holiday ? `Next week is ${holiday}, so the draft has just ${next.length} dinners` : `Next week's draft has ${next.length} dinners`,
        ...(shared.length ? [" built around ", ...stickerList(shared)] : []),
        ". Tell me what to change, or say the word and I'll lock it in.",
      ]);
      suggestions.unshift("Lock in next week");
      suggestions.push("Swap a dinner");
    }
  } else if (upcoming.length) {
    suggestions.push("Move a dinner");
  }
  suggestions.push("Add a recipe from a link");

  return { paragraphs, checkIn, grocery, suggestions: [...new Set(suggestions)].slice(0, 3) };
}
