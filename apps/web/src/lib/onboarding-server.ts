import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { firstNames } from "@/lib/supabase/rows";
import { isMealType, type MealType } from "@/lib/chef/store";

/** What a partner sees on their first visit: what Chef already knows about the household. */
export type Welcome = {
  /** Who set the household up, by first name. */
  setUpBy: string | null;
  people: number;
  mealsPerWeek: number;
  mealTypes: MealType[];
  kidsMeals: number;
  preferences: string[];
  recipeCount: number;
};

export type Onboarding = { kind: "setup" } | { kind: "welcome"; welcome: Welcome } | null;

/**
 * Whether this person sees first-time setup (a household that isn't set up
 * yet), a partner's welcome (they joined a household that is) or nothing.
 * Before the onboarding migration runs, the columns are missing: nothing.
 */
export async function loadOnboarding(db: SupabaseClient, householdId: string, userId: string): Promise<Onboarding> {
  const [{ data: settings, error }, { data: profile, error: profileError }] = await Promise.all([
    db
      .from("household_settings")
      .select("onboarded_at, onboarded_by, base_servings, dinners_per_week, meal_types, kids_meals_per_week")
      .eq("household_id", householdId)
      .maybeSingle(),
    db.from("profiles").select("welcomed_at").eq("id", userId).maybeSingle(),
  ]);
  if (error || profileError || !settings) return null;
  if (!settings.onboarded_at) return { kind: "setup" };
  if (!profile || profile.welcomed_at) return null;

  const [{ data: notes }, { count }, names] = await Promise.all([
    db
      .from("chef_notes")
      .select("body")
      .eq("household_id", householdId)
      .eq("active", true)
      .eq("source", "you_said")
      .eq("category", "tastes")
      .order("created_at")
      .limit(6),
    db.from("recipes").select("id", { count: "exact", head: true }).eq("household_id", householdId).is("archived_at", null),
    firstNames(db, [settings.onboarded_by]),
  ]);
  const mealTypes = (Array.isArray(settings.meal_types) ? settings.meal_types : []).filter(isMealType);
  return {
    kind: "welcome",
    welcome: {
      setUpBy: settings.onboarded_by && settings.onboarded_by !== userId ? (names.get(settings.onboarded_by) ?? null) : null,
      people: settings.base_servings,
      mealsPerWeek: settings.dinners_per_week,
      mealTypes: mealTypes.length ? mealTypes : ["dinner"],
      kidsMeals: settings.kids_meals_per_week ?? 0,
      preferences: (notes ?? []).map((n) => n.body as string),
      recipeCount: count ?? 0,
    },
  };
}
