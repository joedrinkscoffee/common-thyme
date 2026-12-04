/**
 * First-time setup with Chef: the questions Chef asks in the chat the first
 * time a household opens the app, and how the answers become settings and
 * food preferences. Pure logic, shared by the chat and the server action.
 */
import { MEAL_TYPES, isMealType, type MealType } from "./chef/store";

export type SetupStep = "people" | "skip" | "meals" | "kids" | "recipes";
export const SETUP_STEPS: SetupStep[] = ["people", "skip", "meals", "kids", "recipes"];
/** The questions, not counting the recipes hand-off at the end. */
export const QUESTION_COUNT = 4;

export type SetupAnswers = {
  /** People Chef cooks for: base servings per meal. */
  people: number;
  /** Food preferences, saved as notes on What Chef knows. */
  skip: string[];
  mealTypes: MealType[];
  mealsPerWeek: number;
  /** How many of the week's meals usually work for the kids too. */
  kidsMeals: number;
};

export const DEFAULT_ANSWERS: SetupAnswers = { people: 2, skip: [], mealTypes: ["dinner"], mealsPerWeek: 5, kidsMeals: 0 };

export const PEOPLE_CHOICES = ["1", "2", "3", "4", "5", "6+"];

/** Tap-to-answer foods to skip, and the note each one saves. */
export const SKIP_CHOICES: { label: string; note: string }[] = [
  { label: "Vegetarian", note: "Vegetarian: no meat or fish" },
  { label: "Pescatarian", note: "Pescatarian: fish, but no other meat" },
  { label: "Vegan", note: "Vegan: no meat, fish, dairy or eggs" },
  { label: "Gluten-free", note: "Gluten-free" },
  { label: "Dairy-free", note: "Dairy-free" },
  { label: "Nut allergy", note: "Nut allergy: no nuts" },
  { label: "No pork", note: "No pork" },
  { label: "No shellfish", note: "No shellfish" },
];

const MAX_NOTE = 200;
const MAX_SKIP = 12;

export const mealLabel = (m: MealType) => m[0].toUpperCase() + m.slice(1);

const WORDS: Record<string, number> = {
  none: 0, zero: 0, no: 0, one: 1, two: 2, both: 2, couple: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  all: -1, every: -1, everything: -1,
};

/** The first number in what someone typed ("two of us", "5", "just me"); -1 means "all". */
export function numberIn(text: string): number | null {
  const digits = text.match(/\d+/);
  if (digits) return Number(digits[0]);
  if (/\b(just|only) me\b|\bmyself\b/i.test(text)) return 1;
  for (const w of text.toLowerCase().match(/[a-z]+/g) ?? []) if (w in WORDS) return WORDS[w];
  return null;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export const peopleFromChoice = (label: string) => clamp(numberIn(label) ?? 2, 1, 12);

/** Splits "no mushrooms, cilantro and olives" into separate preferences. */
export function splitPreferences(text: string): string[] {
  return text
    .split(/[,;\n]|\band\b/i)
    .map((s) => s.replace(/\s+/g, " ").trim().replace(/[.!]+$/, ""))
    .filter((s) => s.length > 1)
    .map((s) => (s[0].toUpperCase() + s.slice(1)).slice(0, MAX_NOTE));
}

/** "Nothing", "nope", "we eat anything": no foods to skip. */
export const saysNothing = (text: string) => /^\s*(no+|nope|none|nothing|n\/a|we eat (it all|anything|everything)|anything)\s*[.!]*\s*$/i.test(text);

/** Meal types named in what someone typed ("dinners and weekend lunch"). */
export function mealTypesIn(text: string): MealType[] {
  const t = text.toLowerCase();
  return MEAL_TYPES.filter((m) => t.includes(m));
}

/** Kids share choices for a week of n meals: None, 1, 2 … n (the last one reads "All n"). */
export function kidsChoices(mealsPerWeek: number): { label: string; value: number }[] {
  const out = [{ label: "No kids", value: 0 }];
  for (let i = 1; i <= mealsPerWeek; i++) out.push({ label: i === mealsPerWeek && i > 1 ? `All ${i}` : String(i), value: i });
  return out;
}

/** Checks and tidies answers from the browser before they're saved. */
export function cleanAnswers(raw: unknown): SetupAnswers | null {
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  const people = int(a.people, 1, 12);
  const mealsPerWeek = int(a.mealsPerWeek, 1, 7);
  if (people === null || mealsPerWeek === null) return null;
  const kidsMeals = int(a.kidsMeals, 0, 7);
  if (kidsMeals === null) return null;
  const mealTypes = Array.isArray(a.mealTypes) ? MEAL_TYPES.filter((m) => (a.mealTypes as unknown[]).includes(m)) : [];
  if (!mealTypes.length || !(a.mealTypes as unknown[]).every(isMealType)) return null;
  const skip = Array.isArray(a.skip) ? a.skip : [];
  const seen = new Set<string>();
  const notes: string[] = [];
  for (const s of skip) {
    if (typeof s !== "string") return null;
    const clean = s.replace(/\s+/g, " ").trim().slice(0, MAX_NOTE);
    if (!clean || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    notes.push(clean);
  }
  return { people, skip: notes.slice(0, MAX_SKIP), mealTypes, mealsPerWeek, kidsMeals: Math.min(kidsMeals, mealsPerWeek) };
}

/** The note a food-to-skip answer saves: a tapped choice gets its fuller wording. */
export const noteFor = (skip: string) => SKIP_CHOICES.find((c) => c.label === skip)?.note ?? skip;

function list(items: string[]): string {
  if (items.length <= 2) return items.join(" and ");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** Chef's recap once the questions are answered, kept in the chat. */
export function recap(a: SetupAnswers): string {
  const people = a.people === 1 ? "just you" : `${a.people} people`;
  const meals = a.mealTypes.map((m) => `${m}s`.replace("lunchs", "lunches"));
  const parts = [`Got it: ${people}, ${a.mealsPerWeek} ${a.mealsPerWeek === 1 ? "meal" : "meals"} a week (${list(meals)})`];
  if (a.kidsMeals) parts[0] += `, ${a.kidsMeals === a.mealsPerWeek ? "all" : a.kidsMeals} shared with the kids`;
  parts[0] += ".";
  if (a.skip.length) parts.push(`I'll plan around ${list(a.skip.map((s) => s.toLowerCase()))}.`);
  parts.push("It's all on What Chef knows if anything changes.");
  return parts.join(" ");
}

/** Chef's hand-off to recipes, kept in the chat with the Add recipes card under it. */
export const RECIPES_HANDOFF =
  "Last thing: I plan from **your** recipes. Most people already keep them as browser bookmarks, so start there. Once a few are in, I'll draft your first week.";
