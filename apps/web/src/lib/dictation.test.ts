import { describe, expect, it } from "vitest";
import { addSpoken, heard, voiceMode, voiceProblem } from "./dictation";

describe("voiceMode", () => {
  it("listens in the browser when it can", () => {
    expect(voiceMode({ hasRecognition: true, iosHomeScreen: false, touch: true })).toBe("browser");
  });
  it("uses the keyboard's mic in the iPhone home screen app, even though the API looks present", () => {
    expect(voiceMode({ hasRecognition: true, iosHomeScreen: true, touch: true })).toBe("keyboard");
  });
  it("without the API, points phones to the keyboard and hides the button on computers", () => {
    expect(voiceMode({ hasRecognition: false, iosHomeScreen: false, touch: true })).toBe("keyboard");
    expect(voiceMode({ hasRecognition: false, iosHomeScreen: false, touch: false })).toBe("none");
  });
});

describe("heard and addSpoken", () => {
  it("joins the parts with single spaces", () => {
    expect(heard([[{ transcript: "move the tacos" }], [{ transcript: " to Friday" }], [{ transcript: "" }]])).toBe("move the tacos to Friday");
  });
  it("adds to what was typed, without doubling spaces", () => {
    expect(addSpoken("", "hello", 100)).toBe("hello");
    expect(addSpoken("Also", "hello", 100)).toBe("Also hello");
    expect(addSpoken("Add this recipe: ", "hello", 100)).toBe("Add this recipe: hello");
    expect(addSpoken("Also ", "", 100)).toBe("Also ");
  });
  it("stays within the box's limit", () => {
    expect(addSpoken("abc", "defgh", 6)).toBe("abc de");
  });
});

describe("voiceProblem", () => {
  it("says nothing about a deliberate stop", () => {
    expect(voiceProblem("aborted", true)).toBeNull();
  });
  it("mentions the keyboard's mic only on phones", () => {
    expect(voiceProblem("no-speech", true)).toContain("keyboard");
    expect(voiceProblem("no-speech", false)).not.toContain("keyboard");
  });
});
