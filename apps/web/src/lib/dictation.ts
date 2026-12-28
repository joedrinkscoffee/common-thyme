/** Speaking into the Chef chat box: the parts that don't need a browser. */

/** How the mic button works here: the browser listens, the phone's keyboard does, or there is no button. */
export type VoiceMode = "browser" | "keyboard" | "none";

export function voiceMode(env: { hasRecognition: boolean; iosHomeScreen: boolean; touch: boolean }): VoiceMode {
  // Apple leaves speech recognition out of home screen apps, though the object is still there:
  // it errors or never answers. The keyboard's own mic works. https://bugs.webkit.org/show_bug.cgi?id=225298
  if (env.iosHomeScreen) return "keyboard";
  if (env.hasRecognition) return "browser";
  return env.touch ? "keyboard" : "none";
}

/** Everything heard so far in one listening session, final and still-changing parts together. */
export function heard(results: ArrayLike<ArrayLike<{ transcript: string }>>): string {
  return Array.from(results, (r) => r[0]?.transcript.trim() ?? "")
    .filter(Boolean)
    .join(" ");
}

/** Adds spoken words after what was already in the box. */
export function addSpoken(before: string, spoken: string, max: number): string {
  if (!spoken) return before;
  const gap = before && !/\s$/.test(before) ? " " : "";
  return (before + gap + spoken).slice(0, max);
}

/** What to tell the person when listening fails, or null when there is nothing to say. */
export function voiceProblem(error: string, touch: boolean): string | null {
  const keyboard = touch ? " You can also use the mic on your keyboard." : "";
  switch (error) {
    case "aborted":
      return null;
    case "not-allowed":
      return `The microphone is blocked. Allow it for this site in your browser's settings.${keyboard}`;
    case "audio-capture":
      return "I can't find a microphone.";
    case "network":
      return `Couldn't turn that into text. Check your connection?${keyboard}`;
    case "service-not-allowed":
    case "language-not-supported":
      return touch ? "Voice isn't available here. Use the mic on your keyboard instead." : "Voice isn't available in this browser.";
    default:
      return `I didn't hear anything. Tap the mic to try again.${keyboard}`;
  }
}
