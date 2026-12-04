import { describe, expect, it } from "vitest";
import { cleanAnswers, kidsChoices, mealTypesIn, noteFor, numberIn, peopleFromChoice, recap, saysNothing, splitPreferences } from "./onboarding";

describe("numberIn", () => {
  it("reads digits and words", () => {
    expect(numberIn("2 of us")).toBe(2);
    expect(numberIn("three")).toBe(3);
    expect(numberIn("just me")).toBe(1);
    expect(numberIn("me and my wife")).toBeNull();
    expect(numberIn("all of them")).toBe(-1);
    expect(numberIn("hmm")).toBeNull();
  });
});

describe("setup answers", () => {
  it("maps tapped choices", () => {
    expect(peopleFromChoice("6+")).toBe(6);
    expect(noteFor("Vegetarian")).toBe("Vegetarian: no meat or fish");
    expect(noteFor("No mushrooms")).toBe("No mushrooms");
  });

  it("splits typed preferences", () => {
    expect(splitPreferences("no mushrooms, cilantro and olives.")).toEqual(["No mushrooms", "Cilantro", "Olives"]);
    expect(saysNothing("nope")).toBe(true);
    expect(saysNothing("no mushrooms")).toBe(false);
  });

  it("finds meal types", () => {
    expect(mealTypesIn("5 dinners and a weekend lunch")).toEqual(["lunch", "dinner"]);
  });

  it("offers a kids choice per meal", () => {
    expect(kidsChoices(3).map((c) => c.label)).toEqual(["No kids", "1", "2", "All 3"]);
    expect(kidsChoices(1).map((c) => c.label)).toEqual(["No kids", "1"]);
  });

  it("checks answers from the browser", () => {
    const ok = { people: 2, skip: ["Vegan", " vegan ", "No olives"], mealTypes: ["dinner", "lunch"], mealsPerWeek: 4, kidsMeals: 9 };
    expect(cleanAnswers({ ...ok, kidsMeals: 9 })).toBeNull();
    expect(cleanAnswers({ ...ok, kidsMeals: 6 })).toEqual({ people: 2, skip: ["Vegan", "No olives"], mealTypes: ["lunch", "dinner"], mealsPerWeek: 4, kidsMeals: 4 });
    expect(cleanAnswers({ ...ok, kidsMeals: 1, mealTypes: ["brunch"] })).toBeNull();
    expect(cleanAnswers({ ...ok, kidsMeals: 1, people: 0 })).toBeNull();
    expect(cleanAnswers(null)).toBeNull();
  });

  it("recaps in Chef's words", () => {
    expect(recap({ people: 2, skip: ["Pescatarian", "No mushrooms"], mealTypes: ["lunch", "dinner"], mealsPerWeek: 5, kidsMeals: 1 })).toBe(
      "Got it: 2 people, 5 meals a week (lunches and dinners), 1 shared with the kids. I'll plan around pescatarian and no mushrooms. It's all on What Chef knows if anything changes.",
    );
    expect(recap({ people: 1, skip: [], mealTypes: ["dinner"], mealsPerWeek: 3, kidsMeals: 3 })).toBe(
      "Got it: just you, 3 meals a week (dinners), all shared with the kids. It's all on What Chef knows if anything changes.",
    );
  });
});
