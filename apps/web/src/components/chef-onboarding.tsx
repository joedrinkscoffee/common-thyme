"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { finishSetup, markWelcomed, skipSetup } from "@/app/onboarding-actions";
import {
  DEFAULT_ANSWERS,
  PEOPLE_CHOICES,
  QUESTION_COUNT,
  RECIPES_HANDOFF,
  SETUP_STEPS,
  SKIP_CHOICES,
  kidsChoices,
  mealLabel,
  mealTypesIn,
  numberIn,
  peopleFromChoice,
  recap,
  saysNothing,
  splitPreferences,
  type SetupAnswers,
  type SetupStep,
} from "@/lib/onboarding";
import { MEAL_TYPES, type MealType } from "@/lib/chef/store";
import type { Welcome } from "@/lib/onboarding-server";

const bigChip =
  "min-h-11 rounded-full border-2 border-ink bg-paper px-4 font-bold transition-colors hover:bg-lemon disabled:cursor-wait disabled:opacity-60";
/** A chip you toggle: lemon with a shadow when picked. */
const toggleChip = (on: boolean) =>
  `min-h-11 rounded-full border-2 border-ink px-4 font-bold transition-colors hover:bg-lemon disabled:cursor-wait disabled:opacity-60 ${on ? "bg-lemon shadow-pop-sm" : "bg-paper"}`;
const nextButton =
  "min-h-11 rounded-full bg-ink px-5 font-bold text-cream transition-colors hover:bg-tomato disabled:cursor-wait disabled:opacity-60";

function ChefBubble({ children }: { children: React.ReactNode }) {
  return <div className="max-w-[92%] flex-none self-start rounded-[18px] rounded-bl-[4px] bg-sand px-4 py-3 leading-relaxed">{children}</div>;
}

function MyAnswer({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex max-w-[85%] flex-col items-end self-end">
      <p className="m-0 rounded-[18px] rounded-br-[4px] bg-ink px-4 py-2.5 text-cream">{children}</p>
    </div>
  );
}

function Question({ children }: { children: React.ReactNode }) {
  return <p className="m-0 font-display text-lg font-extrabold leading-tight">{children}</p>;
}

/** Chef's card pointing at Add recipes, with the bookmarks import first. */
export function AddRecipesCard() {
  return (
    <div className="w-full max-w-[420px] flex-none overflow-hidden rounded-[18px] border-2 border-ink bg-paper shadow-pop-sm">
      <div className="flex items-center gap-2 border-b-2 border-ink bg-lemon px-4 py-2.5">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
          <path d="M6 3h12v18l-6-4-6 4z" />
        </svg>
        <span className="font-display font-extrabold">Bring your bookmarks</span>
        <span className="ml-auto rounded-full border-[1.5px] border-ink bg-paper px-2 py-0.5 text-[11px] font-extrabold">Fastest</span>
      </div>
      <ol className="m-0 flex list-none flex-col gap-1.5 px-4 py-3 text-[15px] leading-snug">
        <li>
          <b>1</b>&nbsp; On a computer, export your bookmarks from Chrome, Safari, Edge or Firefox
        </li>
        <li>
          <b>2</b>&nbsp; Upload the file on Add recipes
        </li>
        <li>
          <b>3</b>&nbsp; Pick your recipe folders. Chef copies each recipe and its photo
        </li>
      </ol>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-4">
        <Link
          href="/recipes/import#bookmarks"
          className="inline-flex min-h-11 items-center rounded-full bg-tomato px-5 font-bold text-white no-underline transition-colors hover:bg-tomato-dark"
        >
          Upload bookmarks
        </Link>
        <Link href="/recipes/import#links" className="inline-flex min-h-11 items-center rounded-full border-2 border-ink px-4 text-sm font-bold text-ink no-underline transition-colors hover:bg-lemon">
          Paste links
        </Link>
        <Link href="/recipes/import#photos" className="inline-flex min-h-11 items-center rounded-full border-2 border-ink px-4 text-sm font-bold text-ink no-underline transition-colors hover:bg-lemon">
          Snap photos
        </Link>
      </div>
    </div>
  );
}

function list(items: string[]) {
  return items.length <= 2 ? items.join(" and ") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

const mealsText = (types: MealType[]) => list(types.map((m) => (m === "lunch" ? "lunches" : `${m}s`)));

/**
 * First-time setup, run by Chef inside the chat: four questions answered
 * with a tap (or typed in the chat box), then the hand-off to recipes.
 * Nothing saves until the last answer.
 */
export function useSetup({ sample, firstName }: { sample: boolean; firstName: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<SetupStep>("people");
  const [answers, setAnswers] = useState<SetupAnswers>(DEFAULT_ANSWERS);
  const [custom, setCustom] = useState<string[]>([]);
  const [hint, setHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const index = SETUP_STEPS.indexOf(step);

  const set = (patch: Partial<SetupAnswers>) => setAnswers((a) => ({ ...a, ...patch }));
  const go = (next: SetupStep) => {
    setHint(null);
    setStep(next);
  };

  function save(final: SetupAnswers) {
    setError(null);
    if (sample) {
      go("recipes");
      return;
    }
    start(async () => {
      const r = await finishSetup(final);
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  function skip() {
    setError(null);
    if (sample) {
      go("recipes");
      return;
    }
    start(async () => {
      const r = await skipSetup();
      if (!r.ok) setError(r.error);
      else router.refresh();
    });
  }

  const toggleSkip = (label: string) =>
    setAnswers((a) => ({ ...a, skip: a.skip.includes(label) ? a.skip.filter((s) => s !== label) : [...a.skip, label] }));

  function toggleMeal(m: MealType) {
    setAnswers((a) => {
      const has = a.mealTypes.includes(m);
      if (has && a.mealTypes.length === 1) return a; // at least one
      return { ...a, mealTypes: MEAL_TYPES.filter((x) => (x === m ? !has : a.mealTypes.includes(x))) };
    });
  }

  function answerKids(value: number) {
    const final = { ...answers, kidsMeals: Math.min(value, answers.mealsPerWeek) };
    setAnswers(final);
    save(final);
  }

  /** What's typed in the chat box during setup. Returns false when it isn't an answer. */
  function typed(text: string): boolean {
    const n = numberIn(text);
    if (step === "people") {
      if (n === null || n < 1) setHint("Just a number is fine, like 2.");
      else {
        set({ people: Math.min(12, n) });
        go("skip");
      }
      return true;
    }
    if (step === "skip") {
      if (saysNothing(text)) go("meals");
      else {
        const added = splitPreferences(text);
        setCustom((c) => [...c, ...added.filter((x) => !c.includes(x))]);
        setAnswers((a) => ({ ...a, skip: [...a.skip, ...added.filter((x) => !a.skip.includes(x))] }));
        setHint("Added. Anything else? Tap Done when that's everything.");
      }
      return true;
    }
    if (step === "meals") {
      const types = mealTypesIn(text);
      if (!types.length && (n === null || n < 1)) {
        setHint("Try something like “5 dinners” or tap below.");
        return true;
      }
      set({ ...(types.length ? { mealTypes: types } : {}), ...(n !== null && n >= 1 ? { mealsPerWeek: Math.min(7, n) } : {}) });
      go("kids");
      return true;
    }
    if (step === "kids") {
      if (n === null) setHint("Tap a number below, or No kids.");
      else answerKids(n < 0 ? answers.mealsPerWeek : n);
      return true;
    }
    return false;
  }

  const status = step === "recipes" ? "All set up" : `Getting to know you · ${index + 1} of ${QUESTION_COUNT}`;
  const placeholder =
    step === "people" ? "Or type it, like “2 of us”" : step === "skip" ? "Type your own, like “no mushrooms”" : step === "meals" ? "Or type it, like “5 dinners”" : step === "kids" ? "Or type a number" : "Tell Chef what's going on this week…";

  const thread = (
    <>
      <ChefBubble>
        <p className="m-0">
          Hi{firstName ? ` ${firstName}` : ""}, I&apos;m Chef. Every week I plan your meals so the groceries carry across nights, then I write the shopping list.
        </p>
        <p className="mb-0 mt-2">Four quick questions and I&apos;ll be ready. Tap an answer, or type it below.</p>
      </ChefBubble>

      <ChefBubble>
        <Question>How many people do you usually cook for?</Question>
        {step === "people" && (
          <>
            <p className="mb-0 mt-1 text-[15px] text-muted">Grown-ups. I&apos;ll ask about kids in a sec.</p>
            <div role="group" aria-label="How many people" className="mt-3 flex flex-wrap gap-2">
              {PEOPLE_CHOICES.map((c) => (
                <button
                  key={c}
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    set({ people: peopleFromChoice(c) });
                    go("skip");
                  }}
                  className={bigChip}
                >
                  {c}
                </button>
              ))}
            </div>
          </>
        )}
      </ChefBubble>

      {index > 0 && (
        <>
          <MyAnswer>{answers.people === 1 ? "Just me" : `${answers.people} of us`}</MyAnswer>
          <ChefBubble>
            <Question>Anything I should skip or plan around?</Question>
            {step === "skip" && (
              <>
                <p className="mb-0 mt-1 text-[15px] text-muted">Diets, allergies, foods you don&apos;t like. Pick any, or type your own below.</p>
                <div role="group" aria-label="Foods to skip" className="mt-3 flex flex-wrap gap-2">
                  {[...SKIP_CHOICES.map((c) => c.label), ...custom].map((label) => {
                    const on = answers.skip.includes(label);
                    return (
                      <button key={label} type="button" aria-pressed={on} disabled={saving} onClick={() => toggleSkip(label)} className={toggleChip(on)}>
                        {on ? "✓ " : ""}
                        {label}
                      </button>
                    );
                  })}
                </div>
                <button type="button" disabled={saving} onClick={() => go("meals")} className={`${nextButton} mt-3`}>
                  {answers.skip.length ? "Done" : "Nothing to skip"}
                </button>
              </>
            )}
          </ChefBubble>
        </>
      )}

      {index > 1 && (
        <>
          <MyAnswer>{answers.skip.length ? list(answers.skip) : "Nothing to skip"}</MyAnswer>
          <ChefBubble>
            <Question>Which meals should I plan, and how many a week?</Question>
            {step === "meals" && (
              <>
                <p className="mb-0 mt-1 text-[15px] text-muted">Most people start with weeknight dinners.</p>
                <div role="group" aria-label="Which meals" className="mt-3 flex flex-wrap gap-2">
                  {MEAL_TYPES.map((m) => {
                    const on = answers.mealTypes.includes(m);
                    return (
                      <button key={m} type="button" aria-pressed={on} disabled={saving} onClick={() => toggleMeal(m)} className={toggleChip(on)}>
                        {on ? "✓ " : ""}
                        {mealLabel(m)}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1" role="group" aria-label="Meals a week">
                    <button
                      type="button"
                      aria-label="Fewer meals a week"
                      disabled={answers.mealsPerWeek <= 1}
                      onClick={() => set({ mealsPerWeek: answers.mealsPerWeek - 1 })}
                      className="grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-paper text-lg font-bold transition-colors hover:bg-lemon disabled:opacity-40"
                    >
                      −
                    </button>
                    <output aria-live="polite" className="min-w-[2.5rem] text-center font-display text-xl font-extrabold">
                      {answers.mealsPerWeek}
                    </output>
                    <button
                      type="button"
                      aria-label="More meals a week"
                      disabled={answers.mealsPerWeek >= 7}
                      onClick={() => set({ mealsPerWeek: answers.mealsPerWeek + 1 })}
                      className="grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-paper text-lg font-bold transition-colors hover:bg-lemon disabled:opacity-40"
                    >
                      +
                    </button>
                    <span className="ml-1 text-[15px] text-muted">a week</span>
                  </div>
                  <button type="button" disabled={saving} onClick={() => go("kids")} className={nextButton}>
                    Next
                  </button>
                </div>
              </>
            )}
          </ChefBubble>
        </>
      )}

      {index > 2 && (
        <>
          <MyAnswer>
            {answers.mealsPerWeek} a week: {mealsText(answers.mealTypes)}
          </MyAnswer>
          <ChefBubble>
            <Question>How many of those should work for the kids too?</Question>
            {step === "kids" && (
              <>
                <p className="mb-0 mt-1 text-[15px] text-muted">I&apos;ll make that many kid friendly and add extra servings.</p>
                <div role="group" aria-label="Meals shared with kids" className="mt-3 flex flex-wrap gap-2">
                  {kidsChoices(answers.mealsPerWeek).map((c) => (
                    <button key={c.label} type="button" disabled={saving} onClick={() => answerKids(c.value)} className={bigChip}>
                      {c.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </ChefBubble>
        </>
      )}

      {step === "recipes" && (
        <>
          <MyAnswer>{answers.kidsMeals ? `${answers.kidsMeals === answers.mealsPerWeek ? "All" : answers.kidsMeals} with the kids` : "No kids"}</MyAnswer>
          <ChefBubble>
            <p className="m-0">{recap(answers)}</p>
          </ChefBubble>
          <ChefBubble>
            <p className="m-0">{RECIPES_HANDOFF.replace(/\*\*/g, "")}</p>
          </ChefBubble>
          <AddRecipesCard />
        </>
      )}

      {saving && <p className="m-0 self-start text-[15px] text-muted">Saving…</p>}
      {hint && <p className="m-0 max-w-[92%] self-start rounded-[14px] border-2 border-dash bg-paper px-3 py-2 text-[15px]">{hint}</p>}
      {error && (
        <p role="alert" className="m-0 max-w-[92%] self-start rounded-[18px] border-2 border-tomato bg-paper px-4 py-2.5">
          {error}
        </p>
      )}
      {step !== "recipes" && (
        <button type="button" disabled={saving} onClick={skip} className="self-start rounded-full px-2 py-1 text-sm font-semibold text-muted underline transition-colors hover:bg-lemon hover:text-ink">
          Skip setup for now
        </button>
      )}
    </>
  );

  return { thread, typed, status, placeholder, asking: step !== "recipes" };
}

/** A partner's first visit to a household that's already set up: what Chef knows, and one optional question. */
export function PartnerWelcome({ welcome, firstName, sample, onDone }: { welcome: Welcome; firstName: string | null; sample: boolean; onDone: () => void }) {
  const [busy, start] = useTransition();
  const facts = [
    `${welcome.people === 1 ? "1 person" : `${welcome.people} people`} · ${welcome.mealsPerWeek} ${welcome.mealsPerWeek === 1 ? "meal" : "meals"} a week (${mealsText(welcome.mealTypes)})`,
    welcome.preferences.length ? `Plans around: ${list(welcome.preferences.map((p) => p.split(":")[0]))}` : "No foods to skip yet",
    welcome.kidsMeals ? `${welcome.kidsMeals} ${welcome.kidsMeals === 1 ? "meal" : "meals"} a week shared with the kids` : null,
    `${welcome.recipeCount} ${welcome.recipeCount === 1 ? "recipe" : "recipes"} so far`,
  ].filter(Boolean) as string[];
  return (
    <>
      <ChefBubble>
        <p className="m-0">
          Welcome{firstName ? `, ${firstName}` : ""}! I&apos;m Chef. {welcome.setUpBy ? `${welcome.setUpBy} already set things up` : "Your household is already set up"}, so there&apos;s nothing to fill in.
          Here&apos;s what I know:
        </p>
        <ul className="mb-0 mt-2 flex list-none flex-col gap-1 rounded-[14px] border-2 border-ink bg-cream p-3 text-[15px]">
          {facts.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <p className="mb-0 mt-3">
          Anything I should know about <b>you</b>? Foods you skip or love? Tell me below. And any time, things like &ldquo;Thursday needs to be quick&rdquo; work too.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              start(async () => {
                if (!sample) await markWelcomed();
                onDone();
              })
            }
            className={bigChip}
          >
            Looks good
          </button>
          <Link href="/what-chef-knows" className={`${bigChip} inline-flex items-center text-ink no-underline`}>
            See What Chef knows
          </Link>
        </div>
      </ChefBubble>
    </>
  );
}
