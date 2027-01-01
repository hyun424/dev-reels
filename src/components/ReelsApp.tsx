"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  ArrowUpRight,
  Bookmark,
  ChevronDown,
  EyeOff,
  Heart,
  Loader2,
  Menu,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { MAX_EXCLUDE_IDS, type FeedItem, type FeedStats, type Topic } from "@/lib/types";
import {
  createDefaultUserState,
  getLocalReminderIds,
  getSeenIdsArray,
  loadLocalUserState,
  overlayUserState,
  saveLocalUserState,
  type CsLevelFilter,
  type LocalUserState,
  type PlaybackSpeed,
} from "@/lib/user-state";
import { ReelCard } from "./ReelCard";
import { SourcesSheet } from "./SourcesSheet";
import { SummaryQuizSheet } from "./SummaryQuizSheet";
import {
  YoutubeSingletonPlayer,
  type PlayerStatus,
  type YoutubePlayerHandle,
} from "./YoutubeSingletonPlayer";

interface ReelsAppProps {
  initialTopics: Topic[];
  initialItems: FeedItem[];
  initialStats: FeedStats;
  initialIsAdmin: boolean;
}

type KindFilter = "all" | "youtube" | "blog" | "cs_classic";

const KIND_LABELS: Record<KindFilter, string> = {
  all: "전체",
  youtube: "영상",
  blog: "블로그",
  cs_classic: "CS",
};

const CS_LEVEL_LABELS: Record<CsLevelFilter, string> = {
  all: "전체",
  basic: "기초",
  practical: "실무",
};

const APPEND_RETRY_MS = 15_000;

const SPEED_STEPS: readonly PlaybackSpeed[] = [1, 1.25, 1.5, 2];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function ReelsApp({
  initialTopics,
  initialItems,
  initialStats,
  initialIsAdmin,
}: ReelsAppProps) {
  const [topics, setTopics] = useState<Topic[]>(initialTopics);
  const [activeTopic, setActiveTopic] = useState<string>(
    initialTopics[0]?.slug || "dev"
  );
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [items, setItems] = useState<FeedItem[]>(initialItems);
  const [stats, setStats] = useState<FeedStats>(initialStats);
  const [isAdmin, setIsAdmin] = useState<boolean>(initialIsAdmin);
  const [activeIndex, setActiveIndex] = useState(0);

  // Per-browser isolated user state (no login required, zero PII, zero cross-user collisions!)
  const [userState, setUserState] = useState<LocalUserState>(createDefaultUserState);
  const [showFirstHint, setShowFirstHint] = useState(false);
  const userStateRef = useRef<LocalUserState>(userState);

  // Video playback state (controlled synchronously via playerHandleRef)
  const [muted, setMuted] = useState(true);
  const [baseRate, setBaseRate] = useState<PlaybackSpeed>(1);
  const [holding2x, setHolding2x] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>("idle");
  const [loadedVideoId, setLoadedVideoId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; duration: number }>({
    current: 0,
    duration: 0,
  });

  const effectiveRate = holding2x ? 2 : baseRate;

  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  // "ended": no new cards left. "failed": wait before asking again. Either one stops prefetching.
  const [appendPause, setAppendPause] = useState<"ended" | "failed" | null>(null);

  // Filter dropdown, on-demand HUD, and Undo toast for Dislike
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [hudVisible, setHudVisible] = useState(false);
  const [undoToast, setUndoToast] = useState<{ item: FeedItem; index: number } | null>(
    null
  );

  const hudTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const playerHandleRef = useRef<YoutubePlayerHandle | null>(null);
  const itemsRef = useRef<FeedItem[]>(items);
  const activeIndexRef = useRef<number>(activeIndex);

  const [pullDistance, setPullDistance] = useState(0);
  const pullStartYRef = useRef<number | null>(null);

  const [summaryItem, setSummaryItem] = useState<FeedItem | null>(null);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const seenSentRef = useRef<Set<number>>(new Set());

  const updateUserState = useCallback(
    (updater: (prev: LocalUserState) => LocalUserState) => {
      setUserState((prev) => {
        const next = updater(prev);
        userStateRef.current = next;
        saveLocalUserState(next);
        return next;
      });
    },
    []
  );

  const dismissFirstHint = useCallback(() => {
    if (!showFirstHint) return;
    setShowFirstHint(false);
    updateUserState((prev) => ({ ...prev, hintDismissed: true }));
  }, [showFirstHint, updateUserState]);

  // Hydrate visitor's local state on client mount and apply personal preferences
  useEffect(() => {
    const t = setTimeout(() => {
      const loaded = loadLocalUserState();
      userStateRef.current = loaded;
      setUserState(loaded);
      setBaseRate(loaded.playbackRate);
      if (!loaded.hintDismissed) {
        setShowFirstHint(true);
      }

      // Overlay saved likes/bookmarks and filter out locally disliked items from SSR initial items
      setItems((prev) => overlayUserState(prev, loaded));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
    const el = feedContainerRef.current;
    if (el) {
      const offsetY = activeIndex * el.clientHeight - el.scrollTop;
      playerHandleRef.current?.setScrollOffsetY(offsetY);
    }
  }, [activeIndex]);

  // Pure 60fps DOM scroll sync (zero React setState!) so the playing video glides naturally with your thumb!
  const handleFeedScroll = () => {
    const el = feedContainerRef.current;
    if (!el || el.clientHeight === 0) return;
    const offsetY = activeIndexRef.current * el.clientHeight - el.scrollTop;
    playerHandleRef.current?.setScrollOffsetY(offsetY);
    if (showFirstHint && el.scrollTop > 40) {
      dismissFirstHint();
    }
  };

  const handlePlayerStatusChange = useCallback(
    (status: PlayerStatus, vid: string | null) => {
      setPlayerStatus(status);
      setLoadedVideoId(vid);
    },
    []
  );

  const activeItem = items[activeIndex] ?? null;
  const anySheetOpen = Boolean(summaryItem) || sourcesOpen;
  const isVideoActive = activeItem?.kind === "youtube" && Boolean(activeItem.videoId);
  const isPlaying = playerStatus === "playing";

  const itemIdsKey = items.map((i) => i.id).join(",");

  const revealHudTemporarily = useCallback((ms = 4500) => {
    setHudVisible(true);
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    hudTimerRef.current = setTimeout(() => {
      setHudVisible(false);
      setFilterMenuOpen(false);
    }, ms);
  }, []);

  const toggleHud = useCallback(() => {
    if (filterMenuOpen) {
      setFilterMenuOpen(false);
      return;
    }
    if (hudVisible) {
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      setHudVisible(false);
    } else {
      revealHudTemporarily(5000);
    }
  }, [hudVisible, filterMenuOpen, revealHudTemporarily]);

  // Reset HUD, pause state, and progress when switching reels
  useEffect(() => {
    if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
    const t = setTimeout(() => {
      setHudVisible(false);
      setFilterMenuOpen(false);
      setUserPaused(false);
      setHolding2x(false);
      setProgress({ current: 0, duration: 0 });
    }, 0);
    return () => clearTimeout(t);
  }, [activeIndex, activeTopic, kindFilter, userState.csLevel]);

  // Synchronous play/pause & mute handlers (preserve iOS WebKit user-gesture stack!)
  const handleTogglePlayPause = () => {
    if (playerStatus === "playing" || playerStatus === "buffering") {
      setUserPaused(true);
      playerHandleRef.current?.pause();
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      setHudVisible(true);
    } else {
      setUserPaused(false);
      playerHandleRef.current?.play();
      if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
      setHudVisible(false);
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    playerHandleRef.current?.setMuted(nextMuted);
    if (!nextMuted && playerStatus !== "playing") {
      setUserPaused(false);
      playerHandleRef.current?.play();
    }
  };

  const handleCycleSpeed = () => {
    const idx = SPEED_STEPS.indexOf(baseRate);
    const nextRate = SPEED_STEPS[(idx + 1) % SPEED_STEPS.length];
    setBaseRate(nextRate);
    updateUserState((prev) => ({ ...prev, playbackRate: nextRate }));
    playerHandleRef.current?.setPlaybackRate(nextRate);
    revealHudTemporarily(4000);
  };

  const handleHoldSpeedStart = useCallback(() => {
    if (playerStatus !== "playing") return;
    setHolding2x(true);
    playerHandleRef.current?.setPlaybackRate(2);
  }, [playerStatus]);

  const handleHoldSpeedEnd = useCallback(() => {
    setHolding2x(false);
    playerHandleRef.current?.setPlaybackRate(baseRate);
  }, [baseRate]);

  const handleCardSurfaceTap = useCallback(() => {
    dismissFirstHint();
    if (filterMenuOpen) {
      setFilterMenuOpen(false);
      return;
    }
    if (isVideoActive) {
      if (playerStatus === "playing" || playerStatus === "buffering") {
        setUserPaused(true);
        playerHandleRef.current?.pause();
        if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
        setHudVisible(true);
      } else {
        setUserPaused(false);
        playerHandleRef.current?.play();
        if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
        setHudVisible(false);
      }
      return;
    }
    toggleHud();
  }, [dismissFirstHint, filterMenuOpen, isVideoActive, playerStatus, toggleHud]);

  const fetchFeed = useCallback(
    async (opts: {
      topic?: string;
      kind?: KindFilter;
      csLevel?: CsLevelFilter;
      preferredTags?: string[];
      append?: boolean;
    }) => {
      const targetTopic = opts.topic ?? activeTopic;
      const targetKind = opts.kind ?? kindFilter;
      const st = userStateRef.current;
      const targetCsLevel = opts.csLevel ?? st.csLevel;
      const targetTags = opts.preferredTags ?? st.preferredTags;
      const excludeIds = opts.append
        ? itemsRef.current.map((it) => it.id).slice(-MAX_EXCLUDE_IDS)
        : [];

      if (opts.append) setLoadingMore(true);
      else {
        setRefreshing(true);
        setAppendPause(null);
      }

      try {
        const res = await fetch("/api/feed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: targetTopic,
            mode: "reels",
            kind: targetKind,
            csLevel: targetCsLevel,
            limit: 14,
            excludeIds,
            seenIds: getSeenIdsArray(st),
            dislikedIds: st.disliked,
            reminderIds: getLocalReminderIds(st),
            preferredTags: targetTags,
          }),
        });
        if (!res.ok) {
          if (opts.append) setAppendPause("failed");
          return;
        }
        const data = (await res.json()) as {
          items: FeedItem[];
          stats: FeedStats;
        };

        setStats(data.stats);
        const hydrated = overlayUserState(data.items, userStateRef.current);
        if (opts.append) {
          const shown = new Set(itemsRef.current.map((x) => x.id));
          if (!hydrated.some((x) => !shown.has(x.id))) setAppendPause("ended");
          setItems((prev) => {
            const existing = new Set(prev.map((x) => x.id));
            const unique = hydrated.filter((x) => !existing.has(x.id));
            return [...prev, ...unique];
          });
        } else {
          setItems(hydrated);
          setActiveIndex(0);
          feedContainerRef.current?.scrollTo({ top: 0, behavior: "auto" });
        }
      } catch {
        // Offline or connection dropped: keep the cards already on screen.
        if (opts.append) setAppendPause("failed");
      } finally {
        setLoadingMore(false);
        setRefreshing(false);
      }
    },
    [activeTopic, kindFilter]
  );

  useEffect(() => {
    if (appendPause !== "failed") return;
    const timer = setTimeout(() => setAppendPause(null), APPEND_RETRY_MS);
    return () => clearTimeout(timer);
  }, [appendPause]);

  // Stable IntersectionObserver
  useEffect(() => {
    const container = feedContainerRef.current;
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.72) {
            const idx = Number((entry.target as HTMLElement).dataset.index);
            if (!Number.isNaN(idx)) setActiveIndex(idx);
          }
        }
      },
      { root: container, threshold: 0.72 }
    );

    const children = container.querySelectorAll("[data-index]");
    children.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, [itemIdsKey]);

  // Mark seen locally in browser storage + infinite prefetch
  useEffect(() => {
    const current = itemsRef.current[activeIndex];
    if (!current) return;

    let prefetchTimer: ReturnType<typeof setTimeout> | undefined;
    if (
      activeIndex >= itemsRef.current.length - 3 &&
      !loadingMore &&
      appendPause === null &&
      itemsRef.current.length > 0
    ) {
      prefetchTimer = setTimeout(() => {
        void fetchFeed({ append: true });
      }, 0);
    }

    let seenTimer: ReturnType<typeof setTimeout> | undefined;
    if (!seenSentRef.current.has(current.id)) {
      seenTimer = setTimeout(() => {
        seenSentRef.current.add(current.id);
        updateUserState((prev) => {
          const alreadySeen = Boolean(prev.seen[String(current.id)]);
          return {
            ...prev,
            seen: { ...prev.seen, [String(current.id)]: Date.now() },
            todayCount: alreadySeen ? prev.todayCount : prev.todayCount + 1,
          };
        });
      }, 1400);
    }

    return () => {
      if (prefetchTimer) clearTimeout(prefetchTimer);
      if (seenTimer) clearTimeout(seenTimer);
    };
  }, [activeIndex, itemIdsKey, loadingMore, appendPause, fetchFeed, updateUserState]);

  // Keyboard shortcuts for PC
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === "Escape") {
        setSummaryItem(null);
        setSourcesOpen(false);
        setFilterMenuOpen(false);
        setHudVisible(false);
        return;
      }
      if (anySheetOpen) return;

      const container = feedContainerRef.current;
      if (!container) return;

      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        const next = Math.min(itemsRef.current.length - 1, activeIndex + 1);
        container.scrollTo({ top: next * container.clientHeight, behavior: "smooth" });
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        const prev = Math.max(0, activeIndex - 1);
        container.scrollTo({ top: prev * container.clientHeight, behavior: "smooth" });
      } else if (e.key === "m") {
        const next = !muted;
        setMuted(next);
        playerHandleRef.current?.setMuted(next);
      } else if (e.key === "r") {
        void fetchFeed({});
      } else if (e.key === " " && itemsRef.current[activeIndex]) {
        e.preventDefault();
        setSummaryItem(itemsRef.current[activeIndex]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, muted, anySheetOpen, fetchFeed]);

  const handleLike = (item: FeedItem) => {
    const nextVal = !item.liked;
    setItems((prev) =>
      prev.map((x) =>
        x.id === item.id ? { ...x, liked: nextVal, disliked: false } : x
      )
    );
    updateUserState((prev) => ({
      ...prev,
      liked: nextVal
        ? Array.from(new Set([item.id, ...prev.liked]))
        : prev.liked.filter((id) => id !== item.id),
      disliked: nextVal
        ? prev.disliked.filter((id) => id !== item.id)
        : prev.disliked,
    }));
  };

  const handleBookmark = (item: FeedItem) => {
    const nextVal = !item.bookmarked;
    setItems((prev) =>
      prev.map((x) => (x.id === item.id ? { ...x, bookmarked: nextVal } : x))
    );
    updateUserState((prev) => ({
      ...prev,
      bookmarked: nextVal
        ? Array.from(new Set([item.id, ...prev.bookmarked]))
        : prev.bookmarked.filter((id) => id !== item.id),
    }));
  };

  const handleUnbookmarkById = (itemId: number) => {
    setItems((prev) =>
      prev.map((x) => (x.id === itemId ? { ...x, bookmarked: false } : x))
    );
    updateUserState((prev) => ({
      ...prev,
      bookmarked: prev.bookmarked.filter((id) => id !== itemId),
    }));
  };

  const handleDislike = (item: FeedItem) => {
    const removedIdx = items.findIndex((x) => x.id === item.id);
    setHudVisible(false);
    setItems((prev) => prev.filter((x) => x.id !== item.id));
    if (removedIdx >= 0 && removedIdx >= items.length - 1) {
      setActiveIndex(Math.max(0, items.length - 2));
    }

    setUndoToast({ item, index: Math.max(0, removedIdx) });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setUndoToast(null), 3500);

    updateUserState((prev) => ({
      ...prev,
      disliked: Array.from(new Set([item.id, ...prev.disliked])).slice(0, 500),
      liked: prev.liked.filter((id) => id !== item.id),
    }));
  };

  const handleUndoDislike = () => {
    if (!undoToast) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const { item, index } = undoToast;
    setUndoToast(null);
    setItems((prev) => {
      if (prev.some((x) => x.id === item.id)) return prev;
      const copy = [...prev];
      copy.splice(Math.min(index, copy.length), 0, item);
      return copy;
    });
    updateUserState((prev) => ({
      ...prev,
      disliked: prev.disliked.filter((id) => id !== item.id),
    }));
  };

  const handleEmbedErrorByItem = useCallback(
    (item: FeedItem) => {
      void fetch(`/api/items/${item.id}/interact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "embed_error" }),
      });
      updateUserState((prev) => ({
        ...prev,
        disliked: Array.from(new Set([item.id, ...prev.disliked])).slice(0, 500),
      }));
      setItems((prev) => prev.filter((x) => x.id !== item.id));
    },
    [updateUserState]
  );

  const handleEmbedErrorByVideoId = useCallback(
    (videoId: string) => {
      const target = itemsRef.current.find((x) => x.videoId === videoId);
      if (target) handleEmbedErrorByItem(target);
    },
    [handleEmbedErrorByItem]
  );

  const handleItemUpdated = (updated: FeedItem) => {
    const overlaid = overlayUserState([updated], userStateRef.current)[0] ?? updated;
    setItems((prev) => prev.map((x) => (x.id === overlaid.id ? overlaid : x)));
    setSummaryItem(overlaid);
  };

  const handleQuizAnswered = () => {
    // Quiz state is self-contained per session without mutating shared DB
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if ((feedContainerRef.current?.scrollTop ?? 0) <= 2) {
      pullStartYRef.current = e.touches[0].clientY;
    } else {
      pullStartYRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (pullStartYRef.current === null) return;
    const delta = e.touches[0].clientY - pullStartYRef.current;
    if (delta > 12 && (feedContainerRef.current?.scrollTop ?? 0) <= 2) {
      setPullDistance(Math.min(90, delta * 0.55));
    } else {
      setPullDistance(0);
    }
  };

  const handleTouchEnd = () => {
    if (pullDistance >= 56 && !refreshing) {
      void fetchFeed({});
    }
    pullStartYRef.current = null;
    setPullDistance(0);
  };

  const handleSwitchTopic = (slug: string) => {
    if (slug === activeTopic) return;
    setActiveTopic(slug);
    setActiveIndex(0);
    setFilterMenuOpen(false);
    void fetchFeed({ topic: slug });
  };

  const handleSwitchKind = (kind: KindFilter, nextCsLevel?: CsLevelFilter) => {
    setFilterMenuOpen(false);
    const resolvedLevel = nextCsLevel ?? userStateRef.current.csLevel;
    if (nextCsLevel !== undefined) {
      updateUserState((prev) => ({ ...prev, csLevel: nextCsLevel }));
    }
    if (kind === kindFilter && resolvedLevel === userState.csLevel) return;
    setKindFilter(kind);
    setActiveIndex(0);
    void fetchFeed({ kind, csLevel: resolvedLevel });
  };

  const handlePreferencesChange = (tags: string[], csLevel: CsLevelFilter) => {
    updateUserState((prev) => ({
      ...prev,
      preferredTags: tags,
      csLevel,
    }));
    void fetchFeed({ preferredTags: tags, csLevel });
  };

  const handleProgress = useCallback((current: number, duration: number) => {
    setProgress({ current, duration });
  }, []);

  const activeTopicName =
    topics.find((t) => t.slug === activeTopic)?.name || "개발";
  const progressPct =
    progress.duration > 0
      ? Math.min(100, Math.max(0, (progress.current / progress.duration) * 100))
      : 0;

  const filterLabel =
    kindFilter === "cs_classic" && userState.csLevel !== "all"
      ? `CS · ${CS_LEVEL_LABELS[userState.csLevel]}`
      : KIND_LABELS[kindFilter];

  return (
    <div className="fixed inset-0 flex h-full w-full items-center justify-center bg-black">
      <div className="relative h-full w-full overflow-hidden bg-black md:max-w-[480px] md:border-x md:border-zinc-900">
        {/* === CONSISTENT ULTRA-MINIMAL 2-ELEMENT TOP BAR === */}
        <header className="pt-safe pointer-events-none absolute inset-x-0 top-0 z-40 px-5 pb-2">
          <div className="pointer-events-auto flex items-center justify-between">
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => setFilterMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 py-1 text-[13px] font-medium text-zinc-400 transition hover:text-zinc-100 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
              >
                <span>
                  {topics.length > 1
                    ? `${activeTopicName} · ${filterLabel}`
                    : filterLabel}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
              </button>

              {userState.preferredTags.length > 0 && (
                <span className="h-1.5 w-1.5 rounded-full bg-zinc-300" title="관심 태그 적용됨" />
              )}

              {refreshing && (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-400" />
              )}

              {filterMenuOpen && (
                <div className="absolute left-0 top-9 z-50 min-w-[164px] rounded-xl border border-zinc-800 bg-zinc-950/95 p-1.5 shadow-2xl backdrop-blur-md">
                  {(["all", "youtube", "blog", "cs_classic"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        handleSwitchKind(k, k === "cs_classic" ? "all" : undefined)
                      }
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                        kindFilter === k && (k !== "cs_classic" || userState.csLevel === "all")
                          ? "bg-zinc-900 font-semibold text-white"
                          : "text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-200"
                      }`}
                    >
                      <span>{k === "cs_classic" ? "CS 전체" : KIND_LABELS[k]}</span>
                      {kindFilter === k &&
                        (k !== "cs_classic" || userState.csLevel === "all") && (
                          <span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />
                        )}
                    </button>
                  ))}

                  <div className="my-1 h-px bg-zinc-800/80" />
                  {(
                    [
                      ["basic", "CS · 학부 기초"],
                      ["practical", "CS · 실무 심화"],
                    ] as const
                  ).map(([lv, label]) => {
                    const active =
                      kindFilter === "cs_classic" && userState.csLevel === lv;
                    return (
                      <button
                        key={lv}
                        type="button"
                        onClick={() => handleSwitchKind("cs_classic", lv)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs transition ${
                          active
                            ? "bg-zinc-900 font-semibold text-white"
                            : "text-zinc-500 hover:bg-zinc-900/60 hover:text-zinc-200"
                        }`}
                      >
                        <span>{label}</span>
                        {active && (
                          <span className="h-1.5 w-1.5 rounded-full bg-zinc-200" />
                        )}
                      </button>
                    );
                  })}

                  {topics.length > 1 && (
                    <>
                      <div className="my-1 h-px bg-zinc-800" />
                      {topics.map((t) => (
                        <button
                          key={t.slug}
                          type="button"
                          onClick={() => handleSwitchTopic(t.slug)}
                          className={`flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-xs transition ${
                            activeTopic === t.slug
                              ? "font-semibold text-white"
                              : "text-zinc-500 hover:text-zinc-200"
                          }`}
                        >
                          <span>{t.name}</span>
                        </button>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-3">
              {isVideoActive && (
                <button
                  type="button"
                  onClick={handleToggleMute}
                  aria-label={muted ? "소리 켜기" : "소리 끄기"}
                  title={muted ? "소리 켜기" : "소리 끄기"}
                  className="p-1 text-zinc-300 transition hover:text-white active:scale-90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
                >
                  {muted ? (
                    <VolumeX strokeWidth={1.8} className="h-[19px] w-[19px] text-zinc-400" />
                  ) : (
                    <Volume2 strokeWidth={1.8} className="h-[19px] w-[19px] text-white" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setFilterMenuOpen(false);
                  setSourcesOpen(true);
                }}
                aria-label="메뉴"
                className="p-1 text-zinc-400 transition hover:text-zinc-100 active:scale-90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
              >
                <Menu strokeWidth={1.7} className="h-[19px] w-[19px]" />
              </button>
            </div>
          </div>
        </header>

        {/* === PULL-TO-REFRESH / HOLD-2X / UNDO TOAST === */}
        {pullDistance > 18 && (
          <div
            className="pointer-events-none absolute left-1/2 top-16 z-40 rounded-full border border-zinc-800 bg-zinc-950/95 px-3.5 py-1 text-[11px] font-medium text-zinc-200"
            style={{ transform: `translate(-50%, ${pullDistance * 0.35}px)` }}
          >
            {pullDistance >= 56 ? "놓으면 새로고침" : "당겨서 새로고침"}
          </div>
        )}

        {holding2x && isVideoActive && (
          <div className="pointer-events-none absolute left-1/2 top-14 z-40 -translate-x-1/2 rounded-full bg-black/75 px-3 py-1 font-mono text-[11px] font-semibold tracking-wider text-white backdrop-blur-sm">
            2x ▸▸
          </div>
        )}

        {/* First-visit 1-time quiet gesture hint */}
        {showFirstHint && !hudVisible && !anySheetOpen && !undoToast && (
          <button
            type="button"
            onClick={dismissFirstHint}
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 56px)" }}
            className="absolute left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded-full border border-zinc-800 bg-zinc-950/90 px-3.5 py-1.5 text-[11px] text-zinc-400 backdrop-blur-sm"
          >
            위아래 넘기기 · 탭: 컨트롤 · 꾹: 2배속 · 좌우: CS 카드
          </button>
        )}

        {undoToast && (
          <div
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 20px)" }}
            className="absolute left-1/2 z-50 -translate-x-1/2 flex items-center gap-3 rounded-full border border-zinc-800 bg-zinc-950/95 px-4 py-2 text-xs text-zinc-200 shadow-2xl"
          >
            <span>덜 보기 처리됨</span>
            <button
              type="button"
              onClick={handleUndoDislike}
              className="font-semibold text-white underline underline-offset-2"
            >
              되돌리기
            </button>
          </div>
        )}

        {/* === PERSISTENT SINGLETON YOUTUBE PLAYER (z-10 GPU-synced with scroll!) === */}
        <YoutubeSingletonPlayer
          ref={playerHandleRef}
          videoId={isVideoActive ? activeItem.videoId : null}
          isShort={Boolean(activeItem?.isShort)}
          visible={isVideoActive && !anySheetOpen}
          muted={muted}
          playbackRate={effectiveRate}
          userPaused={userPaused}
          onStatusChange={handlePlayerStatusChange}
          onProgress={handleProgress}
          onEmbedError={handleEmbedErrorByVideoId}
        />

        {/* === VERTICAL FULLSCREEN SNAP REELS CONTAINER (z-20 IN FRONT OF z-10 player!) === */}
        <div
          ref={feedContainerRef}
          onScroll={handleFeedScroll}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          className="reels-scroller no-scrollbar relative z-20 h-full w-full snap-y snap-mandatory overflow-y-scroll bg-transparent"
        >
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center bg-black px-8 text-center">
              <p className="text-sm font-medium text-zinc-200">
                표시할 콘텐츠가 없습니다.
              </p>
              <button
                type="button"
                onClick={() => void fetchFeed({})}
                className="mt-4 rounded-xl bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950"
              >
                피드 새로고침
              </button>
            </div>
          ) : (
            items.map((item, idx) => (
              <div
                key={`${item.id}-${idx}`}
                data-index={idx}
                className="h-full w-full shrink-0 snap-start snap-always"
              >
                <ReelCard
                  item={item}
                  isActive={idx === activeIndex}
                  showLiveVideo={
                    idx === activeIndex &&
                    !anySheetOpen &&
                    item.kind === "youtube" &&
                    loadedVideoId === item.videoId
                  }
                  onTapSurface={handleCardSurfaceTap}
                  onHoldSpeedStart={handleHoldSpeedStart}
                  onHoldSpeedEnd={handleHoldSpeedEnd}
                />
              </div>
            ))
          )}
        </div>

        {/* Compact centered Play trigger ONLY when video is paused/idle */}
        {isVideoActive &&
          (playerStatus === "idle" || playerStatus === "paused") &&
          !anySheetOpen && (
            <button
              type="button"
              onClick={() => {
                setUserPaused(false);
                if (hudTimerRef.current) clearTimeout(hudTimerRef.current);
                setHudVisible(false);
                playerHandleRef.current?.play();
              }}
              aria-label="재생"
              className="absolute left-1/2 top-1/2 z-30 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-sm transition active:scale-90"
            >
              <Play className="h-6 w-6 fill-white ml-0.5" />
            </button>
          )}

        {/* === QUIET MINIMAL VIDEO CAPTION + 2PX PROGRESS BAR === */}
        {isVideoActive && activeItem && !hudVisible && !anySheetOpen && (
          <>
            <div
              style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 14px)" }}
              className="pointer-events-none absolute inset-x-0 z-30 px-5"
            >
              <div className="min-w-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
                <p className="text-[11px] font-medium text-zinc-400 truncate">
                  {activeItem.sourceName}
                  {progress.duration > 0 ? ` · ${formatTime(progress.duration)}` : ""}
                  {baseRate !== 1 ? ` · ${baseRate}x` : ""}
                </p>
                <p className="mt-0.5 text-[13.5px] font-medium text-zinc-200 truncate">
                  {activeItem.hookTitle}
                </p>
              </div>
            </div>

            {progress.duration > 0 && (
              <div
                style={{ bottom: "env(safe-area-inset-bottom, 0px)" }}
                className="pointer-events-none absolute inset-x-0 z-30 h-[2px] bg-white/15"
              >
                <div
                  className="h-full bg-white/80 transition-[width] duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}
          </>
        )}

        {/* === ON-DEMAND INTERACTIVE HUD === */}
        {activeItem && hudVisible && !anySheetOpen && (
          <div className="pb-safe absolute inset-x-0 bottom-0 z-40 px-5 pt-10 bg-gradient-to-t from-black via-black/95 to-transparent">
            <p className="text-[11px] font-medium text-zinc-400">
              {activeItem.sourceName}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-zinc-100 line-clamp-2">
              {activeItem.hookTitle}
            </p>

            {isVideoActive && (
              <div className="mt-3 space-y-2">
                {progress.duration > 0 && (
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[10.5px] text-zinc-400 w-9">
                      {formatTime(progress.current)}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, Math.floor(progress.duration))}
                      value={Math.floor(progress.current)}
                      onChange={(e) => {
                        playerHandleRef.current?.seekTo(Number(e.target.value));
                        revealHudTemporarily(4500);
                      }}
                      aria-label="재생 위치"
                      className="h-1 flex-1 accent-white cursor-pointer"
                    />
                    <span className="font-mono text-[10.5px] text-zinc-500 w-9 text-right">
                      {formatTime(progress.duration)}
                    </span>
                  </div>
                )}

                <div className="flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      playerHandleRef.current?.seekBy(-10);
                      revealHudTemporarily(4000);
                    }}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-white active:scale-95"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>10s</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleTogglePlayPause}
                    className="inline-flex items-center gap-1.5 font-semibold text-zinc-100 hover:text-white active:scale-95"
                  >
                    {isPlaying || playerStatus === "buffering" ? (
                      <>
                        <Pause className="h-3.5 w-3.5" />
                        <span>일시정지</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>재생</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playerHandleRef.current?.seekBy(10);
                      revealHudTemporarily(4000);
                    }}
                    className="inline-flex items-center gap-1 text-zinc-400 hover:text-white active:scale-95"
                  >
                    <span>10s</span>
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCycleSpeed}
                    aria-label="재생 속도 변경"
                    className="ml-auto rounded-md border border-zinc-800 bg-zinc-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-200 hover:text-white active:scale-95"
                  >
                    {baseRate}x
                  </button>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2">
              <a
                href={activeItem.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 text-xs font-medium text-zinc-300 hover:text-white"
              >
                <span>
                  {activeItem.kind === "youtube" ? "YouTube에서 보기" : "원문 보기"}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" />
              </a>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    handleLike(activeItem);
                    revealHudTemporarily(3500);
                  }}
                  aria-label="좋아요"
                  className="p-2 text-zinc-300 hover:text-white"
                >
                  <Heart
                    strokeWidth={1.7}
                    className={`h-[18px] w-[18px] ${
                      activeItem.liked ? "fill-rose-500 text-rose-500" : ""
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleBookmark(activeItem);
                    revealHudTemporarily(3500);
                  }}
                  aria-label="저장"
                  className="p-2 text-zinc-300 hover:text-white"
                >
                  <Bookmark
                    strokeWidth={1.7}
                    className={`h-[18px] w-[18px] ${
                      activeItem.bookmarked ? "fill-zinc-100 text-zinc-100" : ""
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHudVisible(false);
                    setSummaryItem(activeItem);
                  }}
                  aria-label="요약 및 퀴즈"
                  className="p-2 text-zinc-300 hover:text-white"
                >
                  <AlignLeft strokeWidth={1.7} className="h-[18px] w-[18px]" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDislike(activeItem)}
                  aria-label="덜 보기"
                  className="p-2 text-zinc-500 hover:text-zinc-200"
                >
                  <EyeOff strokeWidth={1.6} className="h-[17px] w-[17px]" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* === BOTTOM SHEETS === */}
        <SummaryQuizSheet
          item={summaryItem}
          llmConfigured={stats.llmConfigured}
          isAdmin={isAdmin}
          onClose={() => setSummaryItem(null)}
          onItemUpdated={handleItemUpdated}
          onQuizAnswered={handleQuizAnswered}
          onEmbedError={handleEmbedErrorByItem}
        />

        <SourcesSheet
          open={sourcesOpen}
          topicSlug={activeTopic}
          stats={stats}
          isAdmin={isAdmin}
          bookmarkedIds={userState.bookmarked}
          preferredTags={userState.preferredTags}
          csLevel={userState.csLevel}
          todayViewed={userState.todayCount}
          seenTotal={Object.keys(userState.seen).length}
          onClose={() => setSourcesOpen(false)}
          onAdminStatusChange={setIsAdmin}
          onPreferencesChange={handlePreferencesChange}
          onFeedChanged={() => void fetchFeed({})}
          onRefreshFeed={() => {
            setSourcesOpen(false);
            void fetchFeed({});
          }}
          onUnbookmark={handleUnbookmarkById}
          onOpenSummary={(it) => setSummaryItem(it)}
          onTopicCreated={(newTopic) => {
            setTopics((prev) => [...prev, newTopic]);
            setActiveTopic(newTopic.slug);
            void fetchFeed({ topic: newTopic.slug });
          }}
        />
      </div>
    </div>
  );
}
