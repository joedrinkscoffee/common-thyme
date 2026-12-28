"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { heard, voiceMode, voiceProblem, type VoiceMode } from "@/lib/dictation";

// TypeScript's DOM types don't include the recognizer itself, which Chrome and Safari still prefix.
type Recognizer = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: (() => void) | null;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechWindow = Window & { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer };

// iOS can stop answering without an error (https://bugs.webkit.org/show_bug.cgi?id=321436), so nothing waits forever.
/** Long enough to answer the browser's microphone question. */
const START_WAIT_MS = 30_000;
/** Listening with nothing heard yet. */
const FIRST_WORDS_WAIT_MS = 10_000;
/** After words were heard, how long a silence ends the session. */
const QUIET_WAIT_MS = 15_000;
/** After a stop, for the last words to settle. */
const FINISH_WAIT_MS = 2_000;

const recognizerClass = () => (window as SpeechWindow).SpeechRecognition ?? (window as SpeechWindow).webkitSpeechRecognition;
const isTouch = () => window.matchMedia("(pointer: coarse)").matches;
const readMode = (): VoiceMode =>
  voiceMode({
    hasRecognition: Boolean(recognizerClass()),
    iosHomeScreen: (navigator as Navigator & { standalone?: boolean }).standalone === true,
    touch: isTouch(),
  });
const noChanges = () => () => {};

export type DictationState = "idle" | "starting" | "listening" | "finishing";

/**
 * Turns speech into text with the browser's own recognizer. `onHeard` gets the whole
 * session's words each time they change, so the caller replaces rather than appends.
 */
export function useDictation() {
  const mode = useSyncExternalStore<VoiceMode>(noChanges, readMode, () => "none");
  const [state, setState] = useState<DictationState>("idle");
  const [problem, setProblem] = useState<string | null>(null);
  const session = useRef<{ recognizer: Recognizer; finish: () => void } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  /** Drop the session now. Anything it still reports is ignored. */
  const cancel = useCallback(() => {
    clearTimeout(timer.current);
    const current = session.current;
    session.current = null;
    setState("idle");
    setProblem(null);
    current?.recognizer.abort();
  }, []);

  /** Stop listening, but keep the last words as they settle. */
  const stop = useCallback(() => session.current?.finish(), []);

  const start = useCallback(
    (onHeard: (spoken: string) => void) => {
      const Recognition = recognizerClass();
      if (!Recognition) return;
      cancel();
      const recognizer = new Recognition();
      let gotWords = false;
      let began = false;
      let finishing = false;
      let error: string | null = null;

      const end = (reason: string | null) => {
        if (session.current?.recognizer !== recognizer) return;
        clearTimeout(timer.current);
        session.current = null;
        setState("idle");
        setProblem(reason ? voiceProblem(reason, isTouch()) : null);
      };
      const giveUpAfter = (ms: number, reason: string | null) => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          end(reason);
          recognizer.abort();
        }, ms);
      };
      const finish = () => {
        // Stopped before it began (say, while the browser asks for the microphone): nothing to wait for.
        if (!began) return cancel();
        finishing = true;
        setState("finishing");
        giveUpAfter(FINISH_WAIT_MS, null);
        recognizer.stop();
      };

      recognizer.lang = navigator.language || "en-US";
      recognizer.interimResults = true;
      // Android repeats earlier words when continuous, so there a pause ends the session instead.
      recognizer.continuous = !/Android/i.test(navigator.userAgent);
      recognizer.onstart = () => {
        if (session.current?.recognizer !== recognizer) return;
        began = true;
        setState("listening");
        giveUpAfter(FIRST_WORDS_WAIT_MS, "no-speech");
      };
      recognizer.onresult = (e) => {
        if (session.current?.recognizer !== recognizer) return;
        const spoken = heard(e.results);
        if (!spoken) return;
        gotWords = true;
        onHeard(spoken);
        if (!finishing) giveUpAfter(QUIET_WAIT_MS, null);
      };
      recognizer.onerror = (e) => {
        error = e.error;
      };
      recognizer.onend = () => end(gotWords && error === "no-speech" ? null : (error ?? (gotWords || finishing ? null : "no-speech")));

      session.current = { recognizer, finish };
      setState("starting");
      giveUpAfter(START_WAIT_MS, "service-not-allowed");
      try {
        recognizer.start();
      } catch {
        end("service-not-allowed");
      }
    },
    [cancel],
  );

  // Leaving the page (it may only be hidden, not unmounted) turns the microphone off.
  useEffect(() => cancel, [cancel]);

  return { mode, state, problem, start, stop, cancel };
}
