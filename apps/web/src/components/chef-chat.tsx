"use client";

import { Fragment, useEffect, useLayoutEffect, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { dayName, shortDate } from "@/lib/chef/dates";
import { ChefAvatar } from "./chef-avatar";
import { ProduceSticker } from "./produce-sticker";
import type { Brief, Segment } from "@/lib/chef/brief";
import type { ChefTurnResponse, HomeMessage } from "@/lib/chef/home";
import { checkInDinner, loadEarlierMessages } from "@/app/chef-actions";
import { startsConversation } from "@/lib/chef/conversation";
import type { CheckInAction } from "@/lib/chef/check-in";
import { photoForClaude } from "@/lib/shrink-photo";
import { AddRecipesCard, PartnerWelcome, useSetup } from "./chef-onboarding";
import type { Onboarding } from "@/lib/onboarding-server";
import { markWelcomed } from "@/app/onboarding-actions";
import { addSpoken } from "@/lib/dictation";
import { useDictation } from "./use-dictation";

/** The chat box grows with the text up to this height (about 7 lines), then scrolls. */
const INPUT_MAX_HEIGHT = 196;
const INPUT_MAX_LENGTH = 4000;
const NOT_CONNECTED = "I'm not hooked up yet, so I can't act on that. Once the Anthropic key is in, I'll change the week right here.";

type Photo = { data: string; type: string; preview: string };

function Paragraph({ segments }: { segments: Segment[] }) {
  return (
    <p className="m-0">
      {segments.map((s, i) => {
        if (typeof s === "string") return <span key={i}>{s}</span>;
        if ("bold" in s) return <strong key={i}>{s.bold}</strong>;
        return <ProduceSticker key={i} name={s.sticker} className="mx-0.5 text-[15px]" />;
      })}
    </p>
  );
}

/** Chef's replies are plain text with an occasional **bold** dish name. */
function ChefText({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i} className="m-0 [&+p]:mt-2">
          {para.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? <strong key={j}>{part.slice(2, -2)}</strong> : <span key={j}>{part}</span>,
          )}
        </p>
      ))}
    </>
  );
}

/** Chef's link to a week's grocery list, under its reply. */
function GroceryLink({ weekStart }: { weekStart: string }) {
  return (
    <Link
      href={`/groceries?week=${weekStart}`}
      className="group flex items-center gap-3 rounded-[18px] border-2 border-ink bg-paper py-2.5 pl-3 pr-4 text-ink no-underline transition-[translate,box-shadow,background-color] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-lemon hover:shadow-pop motion-reduce:transition-none"
    >
      <span aria-hidden="true" className="flex h-10 w-10 -rotate-6 items-center justify-center rounded-xl border-2 border-ink bg-caper text-xl">
        🛒
      </span>
      <span>
        <span className="block font-display font-extrabold leading-tight">Grocery list</span>
        <span className="block text-[13px] text-muted">Week of {shortDate(weekStart)} · by aisle</span>
      </span>
      <span aria-hidden="true" className="ml-2 text-lg font-bold transition-transform group-hover:translate-x-0.5">
        →
      </span>
    </Link>
  );
}

/** A message's calendar day in the viewer's time zone, as "YYYY-MM-DD". */
function localDay(at: string): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Where an earlier conversation starts: its day, quiet and centered. */
function ConversationDivider({ at }: { at: string }) {
  const day = localDay(at);
  return (
    <div className="flex items-center gap-3 text-[12px] font-bold uppercase tracking-wide text-muted" role="separator">
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
      {dayName(day, "short")} · {shortDate(day)}
      <span className="h-px flex-1 bg-line" aria-hidden="true" />
    </div>
  );
}

// Suggestions are quiet (a soft edge); answers to Chef's questions keep the ink border.
const chip =
  "min-h-9 rounded-full border-[1.5px] border-ink/30 bg-paper px-3.5 text-sm font-semibold transition-colors hover:border-ink hover:bg-lemon disabled:cursor-wait disabled:opacity-60";
const bigChip =
  "min-h-11 rounded-full border-2 border-ink bg-paper px-4 font-bold transition-colors hover:bg-lemon disabled:cursor-wait disabled:opacity-60";

/**
 * The Chef home's chat panel: Chef's note about the week, the household's
 * conversation with Chef, one check-in question at a time, suggested prompts
 * and a free-text box (with an optional photo).
 */
export function ChefChat({
  brief,
  initialMessages,
  hasEarlier = false,
  startShown = true,
  earlierBefore,
  sampleEarlier = [],
  connected,
  firstName,
  statusLabel,
  today,
  partnerSlot = null,
  sample = false,
  onboarding = null,
}: {
  brief: Brief;
  /** The conversation going on now (empty after a quiet stretch). */
  initialMessages: HomeMessage[];
  /** Saved messages older than these exist. */
  hasEarlier?: boolean;
  /** The first message given starts the current conversation. */
  startShown?: boolean;
  /** Where loading earlier messages starts. */
  earlierBefore?: string;
  /** The sample page's earlier conversations. */
  sampleEarlier?: HomeMessage[];
  connected: boolean;
  firstName: string | null;
  statusLabel: string;
  /** Dates Chef's note, like a rubber stamp. */
  today: string;
  partnerSlot?: ReactNode;
  sample?: boolean;
  /** First-time setup (a new household) or a partner's welcome. */
  onboarding?: Onboarding;
}) {
  const router = useRouter();
  const [messages, setMessages] = useState(initialMessages);
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkInBusy, startCheckIn] = useTransition();
  const [answeredCheckIn, setAnsweredCheckIn] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const setup = useSetup({ sample, firstName });
  const settingUp = onboarding?.kind === "setup";
  const [welcomeDone, setWelcomeDone] = useState(false);
  const welcome = onboarding?.kind === "welcome" && !welcomeDone ? onboarding.welcome : null;

  const voice = useDictation();
  const speaking = voice.state !== "idle";
  const [keyboardHint, setKeyboardHint] = useState(false);

  function tapMic() {
    setError(null);
    if (voice.mode === "keyboard") {
      // Focusing inside the tap is what brings the phone's keyboard up.
      inputRef.current?.focus();
      setKeyboardHint(true);
      return;
    }
    if (speaking) {
      voice.stop();
      return;
    }
    const before = draft;
    voice.start((spoken) => setDraft(addSpoken(before, spoken, INPUT_MAX_LENGTH)));
  }

  const voiceNote =
    voice.state === "starting"
      ? "Turning on the microphone…"
      : voice.state === "listening"
        ? "Listening… tap the square when you're done."
        : keyboardHint
          ? "Tap the mic on your keyboard and start talking."
          : voice.problem;

  const placeholder = photo
    ? "What's this? (optional)"
    : settingUp
      ? setup.placeholder
      : welcome
        ? "Tell Chef about you, like “I don't eat olives”"
        : "Talk to Chef…"; // short enough for one line beside the mic on a phone

  // Grow the chat box to fit what's typed, up to INPUT_MAX_HEIGHT, then scroll inside it.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const height = Math.min(el.scrollHeight + 4, INPUT_MAX_HEIGHT); // + the 2px border on each side
    el.style.height = `${height}px`;
    el.style.overflowY = el.scrollHeight + 4 > INPUT_MAX_HEIGHT ? "auto" : "hidden";
    if (speaking) el.scrollTop = el.scrollHeight; // keep the newest spoken words in view
  }, [draft, speaking, placeholder, voice.mode]); // the last two change how an empty box wraps

  // Earlier messages, loaded on request above the current conversation.
  const [older, setOlder] = useState<HomeMessage[]>([]);
  const [moreOlder, setMoreOlder] = useState(hasEarlier);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const topSentinel = useRef<HTMLDivElement>(null);
  /** Distance from the bottom to keep while older messages are added above. */
  const keepFromBottom = useRef<number | null>(null);

  // A refresh (after a check-in or a change) brings the saved conversation from the server.
  const [loaded, setLoaded] = useState(initialMessages);
  const [loadedBefore, setLoadedBefore] = useState(earlierBefore);
  if (loaded !== initialMessages) {
    setLoaded(initialMessages);
    setMessages(initialMessages);
    if (loadedBefore !== earlierBefore) {
      // A new conversation started since: begin the history again from it.
      setLoadedBefore(earlierBefore);
      setOlder([]);
      setMoreOlder(hasEarlier);
      setBrowsing(false);
    }
  }

  const all = older.length ? [...older, ...messages] : messages;
  // Where the current conversation starts in `all`, which is where Chef's note sits.
  let noteAt = older.length;
  if (!startShown) {
    noteAt = 0;
    for (let i = all.length - 1; i > 0; i--) {
      if (all[i].at && startsConversation(all[i - 1], all[i])) {
        noteAt = i;
        break;
      }
    }
  }
  const currentStartLoaded = startShown || noteAt > 0 || (!moreOlder && older.length > 0);
  // Scrolling up loads more of a long conversation by itself; earlier conversations wait for a tap.
  const autoLoad = moreOlder && (!currentStartLoaded || browsing);

  async function loadOlder() {
    if (loadingOlder || !moreOlder) return;
    const el = log.current;
    if (sample) {
      if (el) keepFromBottom.current = el.scrollHeight - el.scrollTop;
      setOlder(sampleEarlier);
      setMoreOlder(false);
      return;
    }
    const before = older[0]?.at || all.find((m) => m.at)?.at || earlierBefore;
    if (!before) return;
    setLoadingOlder(true);
    try {
      const result = await loadEarlierMessages(before);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (el) keepFromBottom.current = el.scrollHeight - el.scrollTop;
      setOlder((o) => [...result.messages, ...o]);
      setMoreOlder(result.more);
    } catch {
      setError("Couldn't load earlier messages. Check your connection?");
    } finally {
      setLoadingOlder(false);
    }
  }

  // The panel has a fixed height and the conversation scrolls inside it. Open on the newest
  // message with no animation; follow new messages smoothly; hold still while older ones load above.
  // The ref outlives the page being hidden and shown again, so coming back doesn't scroll.
  const seen = useRef<{ last: string | undefined; thinking: boolean } | null>(null);
  const noteRef = useRef<HTMLDivElement>(null);
  const lastId = messages.at(-1)?.id;
  useLayoutEffect(() => {
    const el = log.current;
    if (!el || settingUp) return;
    if (keepFromBottom.current !== null) {
      el.scrollTop = el.scrollHeight - keepFromBottom.current;
      keepFromBottom.current = null;
    }
    const before = seen.current;
    seen.current = { last: lastId, thinking };
    if (!before) {
      // A fresh conversation opens on the top of Chef's note; an ongoing one on its newest message.
      const opener = noteRef.current;
      el.scrollTop = !messages.length && opener ? el.scrollTop + opener.getBoundingClientRect().top - el.getBoundingClientRect().top - 20 : el.scrollHeight;
    }
    else if (before.last !== lastId || (thinking && !before.thinking)) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    // messages.length matters only on the first run, which reads it directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId, thinking, settingUp, older]);

  // Load more as the top of the conversation comes into view.
  useEffect(() => {
    const el = topSentinel.current;
    if (!el || !autoLoad) return;
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) void loadOlder();
    }, { root: log.current, rootMargin: "200px 0px 0px 0px" });
    watch.observe(el);
    return () => watch.disconnect();
    // loadOlder reads current state each render; re-observe when what it would load changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad, older, loadingOlder]);
  // Setup grows the conversation one question at a time: follow it, but open on Chef's hello.
  const firstStatus = useRef(setup.status);
  useEffect(() => {
    const el = log.current;
    if (el && settingUp && setup.status !== firstStatus.current) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [settingUp, setup.status]);

  const busy = thinking || checkInBusy;
  const last = messages.at(-1);
  const openChoice = !thinking && last?.role === "chef" ? last.choice : null;
  const checkIn = brief.checkIn && brief.checkIn.dinnerId !== answeredCheckIn && !openChoice ? brief.checkIn : null;

  const localId = useRef(0);
  const local = (role: "user" | "chef", body: string): HomeMessage => {
    localId.current += 1;
    return { id: `local-${localId.current}`, role, author: role === "user" ? firstName : null, body, choice: null, changes: [], at: "" };
  };

  async function send(text: string, withPhoto: Photo | null = photo) {
    const clean = text.trim();
    if ((!clean && !withPhoto) || busy) return;
    voice.cancel(); // late words must not land in the emptied box
    setKeyboardHint(false);
    if (settingUp && setup.asking && clean && !withPhoto) {
      setDraft("");
      setup.typed(clean);
      return;
    }
    if (welcome) {
      setWelcomeDone(true);
      if (!sample) void markWelcomed();
    }
    setError(null);
    setDraft("");
    setPhoto(null);
    const shown = withPhoto ? `${clean || "Here's a recipe."} (photo attached)` : clean;
    setMessages((m) => [...m, local("user", shown)]);
    if (!connected) {
      setMessages((m) => [...m, local("chef", sample ? "This is a sample week, so I can't make changes here. Sign in to talk to me for real." : NOT_CONNECTED)]);
      return;
    }
    setThinking(true);
    try {
      const res = await fetch("/api/chef", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: clean, image: withPhoto ? { data: withPhoto.data, type: withPhoto.type } : null }),
      });
      const result = (await res.json().catch(() => ({ ok: false, error: "Something went wrong. Try again?" }))) as ChefTurnResponse;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setMessages((m) => [...m, result.reply]);
      if (result.changed) router.refresh();
    } catch {
      setError("Couldn't reach Chef. Check your connection and try again?");
    } finally {
      setThinking(false);
    }
  }

  function answerCheckIn(action: CheckInAction | "undo", dinnerId: string | undefined = checkIn?.dinnerId) {
    if (!dinnerId) return;
    if (sample) {
      if (action !== "undo") setAnsweredCheckIn(dinnerId);
      return;
    }
    startCheckIn(async () => {
      const result = await checkInDinner(dinnerId, action);
      if (!result.ok) setError(result.error ?? "Couldn't save that.");
      else {
        setError(null);
        setAnsweredCheckIn(action === "undo" ? null : dinnerId);
      }
    });
  }

  // Chef's note about the week opens the current conversation, dated like a stamp.
  const note = (
    <div ref={noteRef} className="relative flex flex-col gap-3.5 rounded-[20px] bg-cream px-4 pb-4 pt-9 text-[17px] leading-relaxed sm:px-5">
      <span className="ink-stamp absolute right-4 top-3 rotate-[5deg] text-tomato/85">
        {dayName(today, "short")} · {shortDate(today)}
      </span>
      {brief.paragraphs.map((p, i) => (
        <Paragraph key={i} segments={p} />
      ))}
      {brief.grocery && <GroceryLink weekStart={brief.grocery} />}
      {partnerSlot}
    </div>
  );

  function renderMessage(m: HomeMessage, isLast: boolean) {
    if (m.role === "user") {
      const partner = m.author && firstName && m.author !== firstName;
      return (
        <div key={m.id} className="flex max-w-[85%] flex-col items-end self-end">
          {partner && <span className="mb-1 text-xs font-semibold text-muted">{m.author}</span>}
          <p className="m-0 whitespace-pre-wrap rounded-[18px] rounded-br-[4px] bg-ink px-4 py-2.5 text-cream">{m.body}</p>
        </div>
      );
    }
    return (
      <div key={m.id} className="flex max-w-[92%] flex-col items-start gap-2 self-start">
        {(m.body || m.choice) && (
          <div className="rounded-[18px] rounded-bl-[4px] bg-sand px-4 py-3 leading-relaxed">
            {m.body && <ChefText text={m.body} />}
            {m.choice && (!m.body || !m.body.includes(m.choice.question)) && (
              <p className={`m-0 font-display text-lg font-extrabold leading-tight ${m.body ? "mt-2" : ""}`}>{m.choice.question}</p>
            )}
            {m.choice && isLast && !thinking && (
              <div role="group" aria-label={m.choice.question} className="mt-3 flex flex-wrap gap-2">
                {m.choice.choices.map((c) => (
                  <button key={c} type="button" disabled={busy} onClick={() => void send(c, null)} className={bigChip}>
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {m.grocery && <GroceryLink weekStart={m.grocery} />}
        {m.addRecipes && <AddRecipesCard />}
        {m.changes.length > 0 && (
          <ul aria-label="What Chef changed" className="m-0 flex list-none flex-wrap items-center gap-1.5 p-0">
            {m.changes.map((c, j) => (
              <li key={j} className="rounded-full border-[1.5px] border-ink bg-caper px-2.5 py-0.5 text-[12px] font-bold">
                ✓ {c}
              </li>
            ))}
            {m.undo && isLast && (
              <li>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => answerCheckIn("undo", m.undo ?? undefined)}
                  className="rounded-full border-[1.5px] border-ink bg-paper px-2.5 py-0.5 text-[12px] font-bold transition-colors hover:bg-lemon disabled:opacity-60"
                >
                  Undo
                </button>
              </li>
            )}
          </ul>
        )}
      </div>
    );
  }

  return (
    <section
      aria-label="Chat with Chef"
      className="flex min-w-0 max-w-[720px] flex-[999_1_600px] flex-col overflow-hidden rounded-[28px] border-2 border-crust bg-paper h-[calc(100dvh-9.5rem-var(--safe-y))] min-h-[480px] sm:h-[calc(100dvh-7rem-var(--safe-y))] lg:sticky lg:top-4 lg:h-[calc(100dvh-6.5rem-var(--safe-y))]"
    >
      <header className="flex flex-none items-center gap-3 border-b-2 border-line px-5 py-4 sm:px-6">
        <ChefAvatar size={44} />
        <div>
          <div className="font-brand text-xl font-normal leading-tight">Chef</div>
          <div className="text-[13px] text-muted">{settingUp ? setup.status : statusLabel}</div>
        </div>
      </header>

      <div ref={log} role="log" aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
        {settingUp ? (
          setup.thread
        ) : (
          <>
        {(moreOlder || loadingOlder) && (
          <div ref={topSentinel} className="flex justify-center">
            {loadingOlder ? (
              <span className="text-[13px] font-semibold text-muted">Loading earlier messages…</span>
            ) : autoLoad ? (
              <span className="h-px" aria-hidden="true" />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setBrowsing(true);
                  void loadOlder();
                }}
                className="rounded-full border-[1.5px] border-ink/30 bg-paper px-3.5 py-1 text-[13px] font-semibold text-muted transition-colors hover:border-ink hover:bg-lemon hover:text-ink"
              >
                Earlier conversations
              </button>
            )}
          </div>
        )}

        {all.map((m, i) => {
          const isCurrent = i >= noteAt;
          const opensEarlier = !isCurrent && m.at && (i > 0 ? startsConversation(all[i - 1], m) : !moreOlder);
          return (
            <Fragment key={m.id}>
              {i === noteAt && note}
              {opensEarlier && <ConversationDivider at={m.at} />}
              {renderMessage(m, i === all.length - 1 && i >= older.length)}
            </Fragment>
          );
        })}
        {noteAt >= all.length && note}

        {checkIn && !thinking && (
          <div className="max-w-[92%] self-start rounded-[18px] rounded-bl-[4px] bg-sand px-4 py-3.5">
            <p className="m-0 font-display text-xl font-extrabold leading-tight">
              Did you make {checkIn.title} {checkIn.when}?
            </p>
            <p className="mb-0 mt-1 text-[15px] text-muted">
              {checkIn.waiting > 1 ? `${checkIn.waiting} meals this week still need a check-in. ` : ""}
              If not, I can move it while the fresh stuff is still good.
            </p>
            <div role="group" aria-label="Check in" className="mt-3 flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => answerCheckIn("cooked")} className={bigChip}>
                We made it
              </button>
              {checkIn.later && (
                <button type="button" disabled={busy} onClick={() => answerCheckIn("later")} className={bigChip}>
                  Later this week
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => answerCheckIn("next_week")} className={bigChip}>
                Next week
              </button>
              <button type="button" disabled={busy} onClick={() => answerCheckIn("skip")} className={bigChip}>
                Skip it
              </button>
            </div>
          </div>
        )}

        {/* A partner's first visit: the newest thing in the chat. */}
        {welcome && <PartnerWelcome welcome={welcome} firstName={firstName} sample={sample} onDone={() => setWelcomeDone(true)} />}
          </>
        )}

        {thinking && (
          <p className="m-0 self-start rounded-[18px] rounded-bl-[4px] bg-sand px-4 py-2.5 text-muted" aria-label="Chef is thinking">
            <span className="inline-flex gap-1" aria-hidden="true">
              <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-muted [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-muted" />
            </span>
          </p>
        )}
        {error && (
          <p role="alert" className="m-0 max-w-[92%] self-start rounded-[18px] rounded-bl-[4px] border-2 border-tomato bg-paper px-4 py-2.5">
            {error}
          </p>
        )}
      </div>

      <footer className="flex-none border-t-2 border-line bg-cream/60 px-4 pb-4 pt-3 sm:px-5">
        {!openChoice && !settingUp && (
          <div className="mb-3 flex flex-wrap gap-2" aria-label="Suggestions">
            {brief.suggestions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={busy}
                onClick={() => (s === "Add a recipe from a link" ? setDraft("Add this recipe: ") : void send(s, null))}
                className={chip}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {photo && (
          <div className="mb-2 flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview */}
            <img src={photo.preview} alt="Photo to send" className="h-14 w-14 rounded-lg border-2 border-ink object-cover" />
            <button type="button" onClick={() => setPhoto(null)} className="rounded-full px-2 py-1 text-sm font-semibold text-muted hover:bg-lemon hover:text-ink">
              Remove photo
            </button>
          </div>
        )}
        <p role="status" className={voiceNote ? "m-0 mb-2 px-1 text-[13px] font-semibold text-muted" : "sr-only"}>
          {voiceNote}
        </p>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <button
            type="button"
            aria-label="Add a photo of a recipe"
            title="Add a photo of a recipe"
            disabled={busy}
            onClick={() => fileInput.current?.click()}
            className="flex min-h-[52px] w-[52px] flex-none items-center justify-center rounded-full border-2 border-crust bg-paper transition-colors hover:border-ink hover:bg-lemon disabled:opacity-60"
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              const prepared = await photoForClaude(file);
              if (prepared) setPhoto(prepared);
              else setError("Couldn't read that photo. Try a JPEG or PNG?");
            }}
          />
          <label htmlFor="chef-input" className="sr-only">
            Tell Chef what&apos;s going on
          </label>
          <div className="relative flex min-w-0 flex-1">
            <textarea
              ref={inputRef}
              id="chef-input"
              rows={1}
              value={draft}
              onChange={(e) => {
                if (speaking || voice.problem) voice.cancel(); // typing takes over from speaking
                setKeyboardHint(false);
                setDraft(e.target.value);
              }}
              onBlur={() => setKeyboardHint(false)}
              onKeyDown={(e) => {
                // Enter sends; Shift+Enter starts a new line. Leave Enter alone while an IME is composing.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              enterKeyHint="send"
              placeholder={placeholder}
              maxLength={INPUT_MAX_LENGTH}
              style={{ maxHeight: INPUT_MAX_HEIGHT }}
              className={`block min-h-[52px] min-w-0 flex-1 resize-none overflow-y-hidden rounded-[26px] border-2 bg-paper py-3 pl-4 text-base leading-6 focus:border-ink sm:pl-5 ${voice.mode === "none" ? "pr-4 sm:pr-5" : "pr-12"} ${speaking ? "border-ink" : "border-crust"}`}
            />
            {voice.mode !== "none" && (
              <button
                type="button"
                aria-label={speaking ? "Stop listening" : "Speak to Chef"}
                title={speaking ? "Stop listening" : "Speak to Chef"}
                disabled={busy || voice.state === "finishing"}
                onClick={tapMic}
                className={`absolute bottom-1 right-1 flex h-11 w-11 items-center justify-center rounded-full transition-colors disabled:opacity-60 ${voice.state === "listening" ? "mic-live bg-ink text-cream" : speaking ? "bg-sand" : "hover:bg-lemon"}`}
              >
                {speaking ? (
                  <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
                    <rect width="14" height="14" rx="3" />
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="9" y="3" width="6" height="11" rx="3" />
                    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
                  </svg>
                )}
              </button>
            )}
          </div>
          <button
            type="submit"
            aria-label="Send"
            disabled={busy}
            className="flex min-h-[52px] w-[52px] flex-none items-center justify-center rounded-full bg-tomato text-white transition-colors hover:bg-tomato-dark disabled:opacity-60"
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 10h11M11 5l5 5-5 5" />
            </svg>
          </button>
        </form>
      </footer>
    </section>
  );
}
