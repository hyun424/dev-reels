"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlignLeft,
  ArrowUpRight,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RotateCw,
  Trash2,
  X,
} from "lucide-react";
import type {
  AppLogRecord,
  FeedItem,
  FeedStats,
  LogLevel,
  SourceRecord,
  SyncRunRecord,
  Topic,
} from "@/lib/types";
import {
  SELECTABLE_INTEREST_TAGS,
  type CsLevelFilter,
} from "@/lib/user-state";

interface SourcesSheetProps {
  open: boolean;
  topicSlug: string;
  stats: FeedStats;
  isAdmin: boolean;
  bookmarkedIds: number[];
  preferredTags: string[];
  csLevel: CsLevelFilter;
  todayViewed: number;
  seenTotal: number;
  onClose: () => void;
  onAdminStatusChange: (nextAdmin: boolean) => void;
  onPreferencesChange: (tags: string[], csLevel: CsLevelFilter) => void;
  onFeedChanged: () => void;
  onRefreshFeed?: () => void;
  onUnbookmark: (itemId: number) => void;
  onOpenSummary: (item: FeedItem) => void;
  onTopicCreated: (topic: Topic) => void;
}

type SheetTab = "prefs" | "saved" | "info" | "admin" | "logs";

export function SourcesSheet({
  open,
  topicSlug,
  stats,
  isAdmin,
  bookmarkedIds,
  preferredTags,
  csLevel,
  todayViewed,
  seenTotal,
  onClose,
  onAdminStatusChange,
  onPreferencesChange,
  onFeedChanged,
  onRefreshFeed,
  onUnbookmark,
  onOpenSummary,
  onTopicCreated,
}: SourcesSheetProps) {
  const [sheetTab, setSheetTab] = useState<SheetTab>("prefs");

  // Local draft for preferences inside sheet
  const [draftTags, setDraftTags] = useState<string[]>(preferredTags);
  const [draftCsLevel, setDraftCsLevel] = useState<CsLevelFilter>(csLevel);

  // Public sources & info
  const [sources, setSources] = useState<SourceRecord[]>([]);
  const [contactEmail, setContactEmail] = useState<string | null>(null);

  // Admin login state
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminSecretInput, setAdminSecretInput] = useState("");
  const [adminLoginError, setAdminLoginError] = useState("");
  const [adminLoggingIn, setAdminLoggingIn] = useState(false);

  // Admin sync & source management
  const [latestSync, setLatestSync] = useState<SyncRunRecord | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState("");
  const [addTab, setAddTab] = useState<"rss_blog" | "youtube_rss" | "article_url">("rss_blog");
  const [urlInput, setUrlInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [langInput, setLangInput] = useState<"ko" | "en">("ko");
  const [adding, setAdding] = useState(false);
  const [addMsg, setAddMsg] = useState("");
  const [showTopicForm, setShowTopicForm] = useState(false);
  const [newTopicName, setNewTopicName] = useState("");

  // Saved state (per-browser private bookmarks via POST /api/feed { mode: "by_ids" })
  const [savedItems, setSavedItems] = useState<FeedItem[]>([]);
  const [savedFilter, setSavedFilter] = useState<"all" | "blog" | "youtube" | "cs_classic">("all");
  const [loadingSaved, setLoadingSaved] = useState(false);

  // Admin logs viewer state
  const [logs, setLogs] = useState<AppLogRecord[]>([]);
  const [logLevelFilter, setLogLevelFilter] = useState<"all" | LogLevel>("all");
  const [logMetaInfo, setLogMetaInfo] = useState<{
    logFile: string | null;
    logLevel: string;
    logFormat: string;
  }>({ logFile: null, logLevel: "info", logFormat: "json" });
  const [loadingLogs, setLoadingLogs] = useState(false);

  const loadPublicSources = useCallback(async () => {
    try {
      const sRes = await fetch(`/api/sources?topic=${encodeURIComponent(topicSlug)}`);
      if (!sRes.ok) return;
      const sData = (await sRes.json()) as {
        sources?: SourceRecord[];
        contactEmail?: string | null;
        isAdmin?: boolean;
      };
      setSources(sData.sources || []);
      setContactEmail(sData.contactEmail ?? null);
      if (typeof sData.isAdmin === "boolean" && sData.isAdmin !== isAdmin) {
        onAdminStatusChange(sData.isAdmin);
      }
    } catch {
      // ignore
    }
  }, [topicSlug, isAdmin, onAdminStatusChange]);

  const loadAdminData = useCallback(async () => {
    try {
      const [sRes, syncRes] = await Promise.all([
        fetch(`/api/sources?topic=${encodeURIComponent(topicSlug)}`),
        fetch(`/api/sync?topic=${encodeURIComponent(topicSlug)}`),
      ]);
      if (sRes.ok) {
        const sData = (await sRes.json()) as { sources?: SourceRecord[] };
        setSources(sData.sources || []);
      }
      if (syncRes.ok) {
        const syncData = (await syncRes.json()) as {
          isSyncing?: boolean;
          latest?: SyncRunRecord | null;
        };
        setLatestSync(syncData.latest ?? null);
        setSyncing(Boolean(syncData.isSyncing));
      }
    } catch {
      // ignore
    }
  }, [topicSlug]);

  const loadSaved = useCallback(async () => {
    if (bookmarkedIds.length === 0) {
      setSavedItems([]);
      return;
    }
    setLoadingSaved(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: topicSlug,
          mode: "by_ids",
          ids: bookmarkedIds,
        }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { items?: FeedItem[] };
      setSavedItems(data.items || []);
    } finally {
      setLoadingSaved(false);
    }
  }, [topicSlug, bookmarkedIds]);

  const loadLogs = useCallback(async (level: "all" | LogLevel) => {
    setLoadingLogs(true);
    try {
      const res = await fetch(`/api/logs?level=${level}&limit=80`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        logs?: AppLogRecord[];
        logFile?: string | null;
        logLevel?: string;
        logFormat?: string;
      };
      setLogs(data.logs || []);
      setLogMetaInfo({
        logFile: data.logFile ?? null,
        logLevel: data.logLevel ?? "info",
        logFormat: data.logFormat ?? "json",
      });
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => {
      setDraftTags(preferredTags);
      setDraftCsLevel(csLevel);
      setSyncNotice("");
      setAddMsg("");
      setAdminLoginError("");
      if (sheetTab === "saved") void loadSaved();
      else if (sheetTab === "info") void loadPublicSources();
      else if (sheetTab === "admin" && isAdmin) void loadAdminData();
      else if (sheetTab === "logs" && isAdmin) void loadLogs(logLevelFilter);
    }, 0);
    return () => clearTimeout(t);
  }, [
    open,
    sheetTab,
    isAdmin,
    logLevelFilter,
    preferredTags,
    csLevel,
    loadSaved,
    loadPublicSources,
    loadAdminData,
    loadLogs,
  ]);

  if (!open) return null;

  const toggleDraftTag = (tag: string) => {
    setDraftTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleApplyPreferences = () => {
    onPreferencesChange(draftTags, draftCsLevel);
    onClose();
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSecretInput.trim() || adminLoggingIn) return;
    setAdminLoggingIn(true);
    setAdminLoginError("");
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: adminSecretInput.trim() }),
      });
      const data = (await res.json()) as { isAdmin?: boolean; error?: string };
      if (!res.ok || !data.isAdmin) {
        setAdminLoginError(data.error || "인증에 실패했습니다.");
      } else {
        setAdminSecretInput("");
        setShowAdminLogin(false);
        onAdminStatusChange(true);
        setSheetTab("admin");
      }
    } catch {
      setAdminLoginError("네트워크 오류가 발생했습니다.");
    } finally {
      setAdminLoggingIn(false);
    }
  };

  const handleAdminLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    onAdminStatusChange(false);
    setSheetTab("prefs");
  };

  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncNotice("소스를 수집하는 중...");
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicSlug }),
      });
      const data = (await res.json()) as {
        alreadyRunning?: boolean;
        cooldown?: boolean;
        run?: SyncRunRecord | null;
        error?: string;
      };
      if (!res.ok) {
        setSyncNotice(data.error || "권한이 없습니다.");
      } else if (data.cooldown) {
        setSyncNotice("방금 수집을 완료했습니다. 잠시 후 다시 시도하세요.");
      } else if (data.alreadyRunning) {
        setSyncNotice("백그라운드 수집이 이미 실행 중입니다.");
      } else if (data.run) {
        setLatestSync(data.run);
        setSyncNotice(
          `완료: 새 항목 +${data.run.itemsAdded}개` +
            (data.run.itemsEnriched > 0 ? ` · 요약 ${data.run.itemsEnriched}개` : "")
        );
        onFeedChanged();
      }
      await loadAdminData();
    } catch {
      setSyncNotice("수집 중 오류가 발생했습니다.");
    } finally {
      setSyncing(false);
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim() || adding) return;
    setAdding(true);
    setAddMsg("");
    try {
      const res = await fetch("/api/sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicSlug,
          kind: addTab,
          url: urlInput.trim(),
          name: nameInput.trim() || undefined,
          language: langInput,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        itemsAdded?: number;
        added?: boolean;
      };
      if (!res.ok) {
        setAddMsg(data.error || "추가하지 못했습니다.");
      } else {
        setUrlInput("");
        setNameInput("");
        setAddMsg(
          addTab === "article_url"
            ? data.added
              ? "피드에 추가했습니다."
              : "이미 등록된 글입니다."
            : `추가 완료 (+${data.itemsAdded ?? 0}개)`
        );
        onFeedChanged();
        await loadAdminData();
      }
    } catch {
      setAddMsg("네트워크 오류가 발생했습니다.");
    } finally {
      setAdding(false);
    }
  };

  const handleToggleSource = async (s: SourceRecord) => {
    setSources((prev) =>
      prev.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x))
    );
    await fetch(`/api/sources/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: !s.enabled }),
    });
  };

  const handleDeleteSource = async (id: number) => {
    setSources((prev) => prev.filter((x) => x.id !== id));
    await fetch(`/api/sources/${id}`, { method: "DELETE" });
  };

  const handleCreateTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTopicName.trim()) return;
    const res = await fetch("/api/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newTopicName.trim(), icon: "" }),
    });
    const data = (await res.json()) as { topic?: Topic };
    if (res.ok && data.topic) {
      setNewTopicName("");
      setShowTopicForm(false);
      onTopicCreated(data.topic);
    }
  };

  const filteredSaved =
    savedFilter === "all"
      ? savedItems
      : savedItems.filter((it) => it.kind === savedFilter);

  const unseenApprox = Math.max(0, stats.totalCount - seenTotal);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
      onClick={onClose}
    >
      <div
        className="pb-safe flex max-h-[88dvh] w-full max-w-[480px] flex-col rounded-t-2xl border-t border-zinc-800 bg-[#0d0d0f] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-zinc-700" />

        <div className="flex items-center justify-between border-b border-zinc-800/80 pb-3">
          <div className="no-scrollbar flex items-center gap-4 overflow-x-auto text-sm">
            <button
              type="button"
              onClick={() => setSheetTab("prefs")}
              className={`shrink-0 font-semibold transition ${
                sheetTab === "prefs" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              관심 · 필터
            </button>
            <button
              type="button"
              onClick={() => setSheetTab("saved")}
              className={`shrink-0 font-semibold transition ${
                sheetTab === "saved" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              저장함{bookmarkedIds.length > 0 ? ` (${bookmarkedIds.length})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setSheetTab("info")}
              className={`shrink-0 font-semibold transition ${
                sheetTab === "info" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              출처 · 안내
            </button>
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setSheetTab("admin")}
                  className={`shrink-0 font-semibold transition ${
                    sheetTab === "admin" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  관리
                </button>
                <button
                  type="button"
                  onClick={() => setSheetTab("logs")}
                  className={`shrink-0 font-semibold transition ${
                    sheetTab === "logs" ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  로그
                </button>
              </>
            )}
          </div>
          <div className="ml-2 flex shrink-0 items-center gap-2">
            {onRefreshFeed && (
              <button
                type="button"
                onClick={onRefreshFeed}
                className="p-1 text-zinc-400 hover:text-white"
                aria-label="피드 새로고침"
                title="피드 새로고침"
              >
                <RotateCw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-zinc-400 hover:text-white"
              aria-label="닫기"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* === TAB 1: PUBLIC INTEREST TAGS & CS DIFFICULTY === */}
        {sheetTab === "prefs" && (
          <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between rounded-xl border border-zinc-800/80 bg-zinc-900/40 px-4 py-3 text-xs">
              <div>
                <p className="font-medium text-zinc-200">
                  오늘 {todayViewed}개 시청 · 저장 {bookmarkedIds.length}개
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  전체 {stats.totalCount}개 중 약 {unseenApprox}개 미시청 (이 기기에만 저장)
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-300">CS 카드 난이도</p>
              <div className="mt-2.5 grid grid-cols-3 gap-2 text-xs">
                {(
                  [
                    ["all", "전체 (76)"],
                    ["basic", "학부 기초"],
                    ["practical", "실무 · 인프라"],
                  ] as const
                ).map(([lv, label]) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setDraftCsLevel(lv)}
                    className={`rounded-xl border py-2 font-medium transition ${
                      draftCsLevel === lv
                        ? "border-zinc-200 bg-zinc-100 text-zinc-950"
                        : "border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-zinc-300">
                  관심 분야 우선 추천 (복수 선택)
                </p>
                {draftTags.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftTags([])}
                    className="text-[11px] text-zinc-500 hover:text-zinc-300"
                  >
                    초기화
                  </button>
                )}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {SELECTABLE_INTEREST_TAGS.map((tag) => {
                  const active = draftTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleDraftTag(tag)}
                      className={`rounded-full border px-3 py-1.5 text-xs transition ${
                        active
                          ? "border-zinc-100 bg-zinc-100 font-semibold text-zinc-950"
                          : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleApplyPreferences}
              className="w-full rounded-xl bg-zinc-100 py-3 text-xs font-semibold text-zinc-950 transition active:scale-[0.99]"
            >
              내 피드에 적용하기
            </button>
          </div>
        )}

        {/* === TAB 2: PRIVATE LOCAL SAVED ITEMS === */}
        {sheetTab === "saved" && (
          <div className="mt-4 flex flex-1 flex-col overflow-hidden">
            <div className="flex items-center gap-4 text-xs">
              {(
                [
                  ["all", "전체"],
                  ["youtube", "영상"],
                  ["blog", "블로그"],
                  ["cs_classic", "CS"],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSavedFilter(k)}
                  className={`font-medium transition ${
                    savedFilter === k
                      ? "text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex-1 divide-y divide-zinc-800/70 overflow-y-auto pr-0.5">
              {loadingSaved ? (
                <p className="py-10 text-center text-xs text-zinc-500">불러오는 중...</p>
              ) : filteredSaved.length === 0 ? (
                <p className="py-12 text-center text-xs text-zinc-500">
                  저장한 콘텐츠가 없습니다. 카드 탭 후 북마크를 눌러 저장해 보세요.
                </p>
              ) : (
                filteredSaved.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-start justify-between gap-2.5 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] text-zinc-500">{it.sourceName}</p>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSummary(it);
                        }}
                        className="mt-0.5 block text-left text-sm font-medium leading-snug text-zinc-100 hover:underline"
                      >
                        {it.hookTitle}
                      </button>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenSummary(it);
                        }}
                        className="p-2 text-zinc-400 hover:text-white"
                        aria-label="요약 보기"
                      >
                        <AlignLeft className="h-3.5 w-3.5" />
                      </button>
                      <a
                        href={it.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-zinc-400 hover:text-white"
                        aria-label="원문 열기"
                      >
                        <ArrowUpRight className="h-4 w-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setSavedItems((prev) => prev.filter((x) => x.id !== it.id));
                          onUnbookmark(it.id);
                        }}
                        className="p-2 text-zinc-500 hover:text-rose-400"
                        aria-label="저장 해제"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* === TAB 3: PUBLIC ATTRIBUTION, TAKEDOWN NOTICE & ADMIN LOGIN === */}
        {sheetTab === "info" && (
          <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-0.5">
            <div className="space-y-2 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 text-xs leading-relaxed text-zinc-400">
              <p className="font-semibold text-zinc-200">Dev Reels 안내 및 출처 정책</p>
              <p>
                비영리 무료 개발 학습 큐레이션 서비스입니다. 외부 테크 블로그는
                공개 RSS의 짧은 핵심 프리뷰와 출처·원문 링크만 제공하며, 영상은
                YouTube 공식 임베드 플레이어를 통해 재생됩니다. CS 카드뉴스는
                자체 작성된 학습 자료입니다.
              </p>
              <p>
                개인 시청 기록과 저장함은 서버로 전송되지 않고 사용자의 브라우저에만
                저장됩니다. (회원가입 및 개인정보 수집 없음)
              </p>
              <p className="text-zinc-300">
                출처 제외 또는 삭제 요청:{" "}
                {contactEmail ? (
                  <a
                    href={`mailto:${contactEmail}`}
                    className="underline underline-offset-2 hover:text-white"
                  >
                    {contactEmail}
                  </a>
                ) : (
                  <span className="text-zinc-500">운영자 문의 채널 준비 중</span>
                )}
              </p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-medium text-zinc-500">
                큐레이션 출처 ({sources.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {sources.map((s) => (
                  <span
                    key={s.id}
                    className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 px-2.5 py-1 text-[11px] text-zinc-400"
                  >
                    {s.name}
                  </span>
                ))}
              </div>
            </div>

            <div className="border-t border-zinc-800/80 pt-3">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>관리자 로그아웃</span>
                </button>
              ) : !showAdminLogin ? (
                <button
                  type="button"
                  onClick={() => setShowAdminLogin(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] text-zinc-600 hover:text-zinc-400"
                >
                  <Lock className="h-3 w-3" />
                  <span>운영자 로그인</span>
                </button>
              ) : (
                <form onSubmit={handleAdminLogin} className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={adminSecretInput}
                      onChange={(e) => setAdminSecretInput(e.target.value)}
                      placeholder="ADMIN_SECRET 입력"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 outline-none focus:border-zinc-600"
                    />
                    <button
                      type="submit"
                      disabled={adminLoggingIn || !adminSecretInput.trim()}
                      className="rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 disabled:opacity-40"
                    >
                      {adminLoggingIn ? "..." : "로그인"}
                    </button>
                  </div>
                  {adminLoginError && (
                    <p className="text-[11px] text-rose-400">{adminLoginError}</p>
                  )}
                </form>
              )}
            </div>
          </div>
        )}

        {/* === TAB 4: ADMIN SOURCE & SYNC MANAGEMENT === */}
        {sheetTab === "admin" && isAdmin && (
          <div className="mt-4 flex-1 space-y-5 overflow-y-auto pr-0.5">
            <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-3.5">
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-200">
                  공용 풀 {stats.totalCount}개 · YT API{" "}
                  {stats.youtubeApiConfigured ? "ON" : "RSS"} · LLM{" "}
                  {stats.llmConfigured ? "ON" : "OFF"}
                </p>
                <p className="mt-0.5 text-[11px] text-zinc-500">
                  최근 수집:{" "}
                  {latestSync?.finishedAt
                    ? new Date(`${latestSync.finishedAt.replace(" ", "T")}Z`).toLocaleString(
                        "ko-KR",
                        { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
                      )
                    : "기록 없음"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleManualSync}
                disabled={syncing}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 transition active:scale-95 disabled:opacity-50"
              >
                <RotateCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
                {syncing ? "수집 중" : "지금 수집"}
              </button>
            </div>
            {syncNotice && <p className="-mt-3 text-xs text-zinc-300">{syncNotice}</p>}

            <div className="flex items-center justify-between text-xs">
              <span className="text-zinc-400">주제 탭 확장</span>
              <button
                type="button"
                onClick={() => setShowTopicForm((v) => !v)}
                className="font-medium text-zinc-200 hover:text-white"
              >
                {showTopicForm ? "취소" : "+ 새 주제"}
              </button>
            </div>
            {showTopicForm && (
              <form onSubmit={handleCreateTopic} className="-mt-2 flex gap-2">
                <input
                  value={newTopicName}
                  onChange={(e) => setNewTopicName(e.target.value)}
                  placeholder="주제 이름"
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-zinc-600"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950"
                >
                  추가
                </button>
              </form>
            )}

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3.5">
              <div className="flex items-center gap-4 border-b border-zinc-800/80 pb-2 text-xs">
                {(
                  [
                    ["rss_blog", "블로그 RSS"],
                    ["youtube_rss", "유튜브 채널"],
                    ["article_url", "글 링크"],
                  ] as const
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setAddTab(k);
                      setAddMsg("");
                    }}
                    className={`font-medium transition ${
                      addTab === k ? "text-white" : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleAddSource} className="mt-3 space-y-2">
                <input
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder={
                    addTab === "youtube_rss"
                      ? "유튜브 채널 URL 또는 @핸들"
                      : addTab === "article_url"
                        ? "https://... 블로그 글 주소"
                        : "https://.../rss.xml"
                  }
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-xs text-white placeholder-zinc-600 outline-none focus:border-zinc-600"
                />
                {addTab !== "article_url" && (
                  <div className="flex gap-2">
                    <input
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      placeholder="표시 이름 (선택)"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs text-white placeholder-zinc-600 outline-none"
                    />
                    <select
                      value={langInput}
                      onChange={(e) => setLangInput(e.target.value as "ko" | "en")}
                      className="rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-2 text-xs text-zinc-200 outline-none"
                    >
                      <option value="ko">한국어</option>
                      <option value="en">영어</option>
                    </select>
                  </div>
                )}
                <button
                  type="submit"
                  disabled={adding || !urlInput.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-800 disabled:opacity-40"
                >
                  {adding ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {adding ? "처리 중..." : "추가"}
                </button>
                {addMsg && <p className="text-xs text-zinc-300">{addMsg}</p>}
              </form>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-medium text-zinc-500">
                등록된 소스 ({sources.length})
              </p>
              <div className="divide-y divide-zinc-800/70">
                {sources.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className={`truncate text-xs font-medium ${
                            s.enabled ? "text-zinc-200" : "text-zinc-600 line-through"
                          }`}
                        >
                          {s.name}
                        </span>
                        <span className="font-mono text-[10px] text-zinc-500">
                          {s.itemCount}
                        </span>
                        {s.lastStatus === "error" && (
                          <span className="text-[10px] text-amber-400">오류</span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleSource(s)}
                        className={`text-[11px] font-medium ${
                          s.enabled ? "text-zinc-300" : "text-zinc-600"
                        }`}
                      >
                        {s.enabled ? "켜짐" : "꺼짐"}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSource(s.id)}
                        className="p-1 text-zinc-600 hover:text-rose-400"
                        aria-label="삭제"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* === TAB 5: ADMIN LOGS VIEWER === */}
        {sheetTab === "logs" && isAdmin && (
          <div className="mt-4 flex flex-1 flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-xs">
                {(["all", "info", "warn", "error"] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    onClick={() => setLogLevelFilter(lv)}
                    className={`font-mono uppercase transition ${
                      logLevelFilter === lv
                        ? "font-semibold text-white"
                        : "text-zinc-500 hover:text-zinc-300"
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void loadLogs(logLevelFilter)}
                  className="p-1.5 text-zinc-400 hover:text-white"
                  aria-label="로그 새로고침"
                >
                  <RotateCw
                    className={`h-3.5 w-3.5 ${loadingLogs ? "animate-spin" : ""}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await fetch("/api/logs", { method: "DELETE" });
                    void loadLogs(logLevelFilter);
                  }}
                  className="p-1.5 text-zinc-500 hover:text-rose-400"
                  aria-label="로그 비우기"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="mt-2 font-mono text-[10px] text-zinc-500 truncate">
              {logMetaInfo.logFormat} · {logMetaInfo.logLevel} ·{" "}
              {logMetaInfo.logFile || "stdout"}
            </p>

            <div className="mt-3 flex-1 divide-y divide-zinc-800/70 overflow-y-auto pr-0.5 font-mono">
              {logs.length === 0 ? (
                <p className="py-12 text-center font-sans text-xs text-zinc-500">
                  기록된 로그가 없습니다.
                </p>
              ) : (
                logs.map((entry) => {
                  const lvColor =
                    entry.level === "error"
                      ? "text-rose-400"
                      : entry.level === "warn"
                        ? "text-amber-400"
                        : "text-zinc-400";
                  const metaKeys = Object.keys(entry.meta);
                  return (
                    <div key={entry.id} className="py-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`text-[10px] font-semibold uppercase ${lvColor}`}>
                            {entry.level}
                          </span>
                          <span className="truncate text-zinc-300">{entry.event}</span>
                        </div>
                        <span className="shrink-0 text-[10px] text-zinc-600">
                          {new Date(entry.timestamp).toLocaleTimeString("ko-KR", {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="mt-0.5 font-sans text-xs text-zinc-300">
                        {entry.message}
                      </p>
                      {metaKeys.length > 0 && (
                        <p className="mt-1 break-all text-[10px] text-zinc-500">
                          {JSON.stringify(entry.meta)}
                        </p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
