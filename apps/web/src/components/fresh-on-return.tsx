"use client";

import { useEffect } from "react";
import { shouldReload } from "@/lib/stale-app";

/**
 * The home-screen app has no reload button, and a phone can bring it back
 * hours later showing yesterday's page. Reload it then. In a browser tab this
 * does nothing.
 */
export function FreshOnReturn() {
  useEffect(() => {
    if (!window.matchMedia("(display-mode: standalone)").matches) return;
    let hiddenAt: number | null = null;
    function onChange() {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      if (hiddenAt === null) return;
      const hiddenMs = Date.now() - hiddenAt;
      hiddenAt = null;
      const boxes = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("textarea, input:not([type=checkbox], [type=radio], [type=file])");
      const hasDraft = [...boxes].some((b) => b.value.trim() !== "");
      if (shouldReload({ path: window.location.pathname, hiddenMs, hasDraft })) window.location.reload();
    }
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return null;
}
