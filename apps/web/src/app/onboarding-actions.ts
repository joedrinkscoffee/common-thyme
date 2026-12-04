"use server";

import { refresh } from "next/cache";
import { getViewer } from "@/lib/household";
import { createClient } from "@/lib/supabase/server";
import { saveMessage } from "@/lib/chef/server";
import { DEFAULT_ANSWERS, RECIPES_HANDOFF, cleanAnswers, noteFor, recap, type SetupAnswers } from "@/lib/onboarding";

type Outcome = { ok: true } | { ok: false; error: string };

async function signedIn() {
  const viewer = await getViewer();
  if (viewer.kind === "sample") return { fail: { ok: false, error: "This is the sample app, so nothing saves." } as Outcome };
  if (viewer.kind !== "signed-in" || !viewer.household) return { fail: { ok: false, error: "Sign in first." } as Outcome };
  return { fail: null, viewer, household: viewer.household, db: await createClient() };
}

/**
 * Saves first-time setup: settings, foods to skip as food preferences, and
 * Chef's recap plus the hand-off to Add recipes in the chat. Only the first
 * answer counts, so a partner opening the app at the same time can't
 * overwrite it.
 */
async function saveSetup(answers: SetupAnswers, opener: string | null): Promise<Outcome> {
  const m = await signedIn();
  if (m.fail) return m.fail;
  const { db, household, viewer } = m;
  const now = new Date().toISOString();
  const { data: claimed, error } = await db
    .from("household_settings")
    .update({
      base_servings: answers.people,
      dinners_per_week: answers.mealsPerWeek,
      meal_types: answers.mealTypes,
      kids_meals_per_week: answers.kidsMeals,
      onboarded_at: now,
      onboarded_by: viewer.userId,
      updated_at: now,
    })
    .eq("household_id", household.id)
    .is("onboarded_at", null)
    .select("household_id");
  if (error) return { ok: false, error: "That didn't save. Try again?" };
  await db.from("profiles").update({ welcomed_at: now }).eq("id", viewer.userId);
  if (!claimed?.length) {
    // Someone in the household already finished setup.
    refresh();
    return { ok: true };
  }

  if (answers.skip.length) {
    const { error: notesError } = await db.from("chef_notes").insert(
      answers.skip.map((s) => ({ household_id: household.id, source: "you_said", category: "tastes", body: noteFor(s), created_by: viewer.userId })),
    );
    if (notesError) console.error("onboarding notes", notesError.message);
  }

  const { count } = await db.from("recipes").select("id", { count: "exact", head: true }).eq("household_id", household.id).is("archived_at", null);
  await saveMessage(db, household.id, { role: "chef", authorId: null, body: opener ?? recap(answers) });
  if (!count) await saveMessage(db, household.id, { role: "chef", authorId: null, body: RECIPES_HANDOFF, payload: { addRecipes: true } });
  refresh();
  return { ok: true };
}

export async function finishSetup(raw: unknown): Promise<Outcome> {
  const answers = cleanAnswers(raw);
  if (!answers) return { ok: false, error: "Something in those answers didn't look right. Try again?" };
  return saveSetup(answers, null);
}

/** "Skip for now": Chef starts from the usual defaults, changeable on What Chef knows. */
export async function skipSetup(): Promise<Outcome> {
  return saveSetup(
    DEFAULT_ANSWERS,
    "No problem. I'll start from 2 people and 5 dinners a week. You can change that on What Chef knows, or just tell me here.",
  );
}

/** A partner's welcome is done: they tapped Looks good or told Chef something. */
export async function markWelcomed(): Promise<Outcome> {
  const m = await signedIn();
  if (m.fail) return m.fail;
  const { error } = await m.db.from("profiles").update({ welcomed_at: new Date().toISOString() }).eq("id", m.viewer.userId);
  if (error) return { ok: false, error: "That didn't save. Try again?" };
  return { ok: true };
}
