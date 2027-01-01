"use client";

import { MAX_SEEN_IDS, type FeedItem } from "./types";

export type CsLevelFilter = "all" | "basic" | "practical";
export type PlaybackSpeed = 1 | 1.25 | 1.5 | 2;

export interface LocalUserState {
  /** itemId -> epoch ms when last viewed (capped at 800 most recent) */
  seen: Record<string, number>;
  liked: number[];
  bookmarked: number[];
  disliked: number[];
  preferredTags: string[];
  csLevel: CsLevelFilter;
  playbackRate: PlaybackSpeed;
  hintDismissed: boolean;
  todayDate: string;
  todayCount: number;
}

const STORAGE_KEY = "dev_reels_user_state_v1";
const MAX_SEEN_ENTRIES = 800;

export const SELECTABLE_INTEREST_TAGS = [
  "CS",
  "기초",
  "실무",
  "백엔드",
  "인프라",
  "Kubernetes",
  "Docker",
  "Linux",
  "Database",
  "네트워크",
  "시스템설계",
  "분산시스템",
  "Redis",
  "Kafka",
  "보안",
  "AI/LLM",
  "트렌드",
] as const;

function getLocalDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

export function createDefaultUserState(): LocalUserState {
  return {
    seen: {},
    liked: [],
    bookmarked: [],
    disliked: [],
    preferredTags: [],
    csLevel: "all",
    playbackRate: 1,
    hintDismissed: false,
    todayDate: getLocalDateKey(),
    todayCount: 0,
  };
}

export function loadLocalUserState(): LocalUserState {
  if (typeof window === "undefined") return createDefaultUserState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultUserState();
    const parsed = JSON.parse(raw) as Partial<LocalUserState>;
    const today = getLocalDateKey();
    const rate = parsed.playbackRate;
    const validRate: PlaybackSpeed =
      rate === 1 || rate === 1.25 || rate === 1.5 || rate === 2 ? rate : 1;
    const level = parsed.csLevel;
    const validLevel: CsLevelFilter =
      level === "basic" || level === "practical" ? level : "all";

    return {
      seen: parsed.seen && typeof parsed.seen === "object" ? parsed.seen : {},
      liked: Array.isArray(parsed.liked)
        ? parsed.liked.filter((n) => Number.isInteger(n))
        : [],
      bookmarked: Array.isArray(parsed.bookmarked)
        ? parsed.bookmarked.filter((n) => Number.isInteger(n))
        : [],
      disliked: Array.isArray(parsed.disliked)
        ? parsed.disliked.filter((n) => Number.isInteger(n))
        : [],
      preferredTags: Array.isArray(parsed.preferredTags)
        ? parsed.preferredTags.filter((s) => typeof s === "string")
        : [],
      csLevel: validLevel,
      playbackRate: validRate,
      hintDismissed: Boolean(parsed.hintDismissed),
      todayDate: today,
      todayCount: parsed.todayDate === today ? Number(parsed.todayCount || 0) : 0,
    };
  } catch {
    return createDefaultUserState();
  }
}

export function saveLocalUserState(state: LocalUserState): void {
  if (typeof window === "undefined") return;
  try {
    // Prune oldest seen entries so localStorage stays compact forever
    const entries = Object.entries(state.seen);
    let seen = state.seen;
    if (entries.length > MAX_SEEN_ENTRIES) {
      entries.sort((a, b) => b[1] - a[1]);
      seen = Object.fromEntries(entries.slice(0, MAX_SEEN_ENTRIES));
    }
    const toStore: LocalUserState = { ...state, seen };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch {
    // ignore storage quota errors
  }
}

/** Most recently viewed first, capped at what the feed API accepts. */
export function getSeenIdsArray(state: LocalUserState): number[] {
  return Object.entries(state.seen)
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => Number(id))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, MAX_SEEN_IDS);
}

/**
 * Liked or bookmarked items that were last viewed >= 3 days ago (client-local spaced repetition!).
 */
export function getLocalReminderIds(state: LocalUserState): number[] {
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  const now = Date.now();
  const candidates = new Set<number>([...state.bookmarked, ...state.liked]);
  const disliked = new Set<number>(state.disliked);
  const due: number[] = [];

  for (const id of candidates) {
    if (disliked.has(id)) continue;
    const ts = state.seen[String(id)];
    if (ts && now - ts >= threeDaysMs) {
      due.push(id);
    }
  }
  return due.slice(0, 12);
}

export function overlayUserState(
  items: FeedItem[],
  state: LocalUserState
): FeedItem[] {
  const likedSet = new Set(state.liked);
  const bookmarkedSet = new Set(state.bookmarked);
  const dislikedSet = new Set(state.disliked);

  return items
    .filter((it) => !dislikedSet.has(it.id))
    .map((it) => {
      const seenTs = state.seen[String(it.id)];
      return {
        ...it,
        liked: likedSet.has(it.id),
        bookmarked: bookmarkedSet.has(it.id),
        disliked: false,
        seenAt: seenTs ? new Date(seenTs).toISOString() : null,
      };
    });
}
