import { getDb, mapFeedItemRow } from "./db";
import { isLlmConfigured } from "./collector/llm";
import { getLatestSyncRun, isSyncRunning } from "./collector/sync";
import { isYoutubeApiConfigured } from "./collector/youtube";
import type { FeedItem, FeedStats } from "./types";

/**
 * Pure Read-Only public feed query (zero shared user state in SQLite!).
 * Each visitor's seen/liked/bookmarked/disliked state lives independently in their own browser.
 */
const PUBLIC_SELECT = `
  SELECT
    fi.*,
    NULL AS seen_at,
    0 AS seen_count,
    0 AS liked,
    0 AS bookmarked,
    0 AS disliked,
    0 AS quiz_answered,
    0 AS quiz_correct
  FROM feed_items fi
`;

/**
 * Every enabled item competes for a slot. Long text columns are left out here and loaded only for the
 * few items that win (see withFullContent), so the query stays cheap without hiding low-ranked items.
 */
function loadCandidates(topicSlug: string, kind: string): FeedItem[] {
  const rows = getDb()
    .prepare(
      `SELECT id, topic_slug, source_id, source_name, external_id, kind, tier, title, hook_title, url,
              is_short, language, tags, relevance_score, published_at, collected_at, ai_enriched
       FROM feed_items
       WHERE topic_slug = ? AND disabled = 0 AND (? = 'all' OR kind = ?)`
    )
    .all(topicSlug, kind, kind) as Record<string, unknown>[];
  return rows.map(mapFeedItemRow);
}

function withFullContent(picked: FeedItem[]): FeedItem[] {
  const full = new Map(getItemsByIds(picked.map((it) => it.id)).map((it) => [it.id, it]));
  return picked.flatMap((it) => {
    const item = full.get(it.id);
    return item
      ? [{ ...item, isReminder: it.isReminder, reminderLabel: it.reminderLabel }]
      : [];
  });
}

function scoreItem(item: FeedItem, preferredTags: Set<string>): number {
  let tagBonus = 0;
  if (preferredTags.size > 0 && item.tags.length > 0) {
    const matches = item.tags.filter((t) => preferredTags.has(t)).length;
    if (matches > 0) {
      tagBonus = 2.0 + Math.min(1.5, matches * 0.6);
    }
  }

  let recencyBonus = 0;
  if (item.publishedAt) {
    const ageDays = Math.max(
      0,
      (Date.now() - Date.parse(item.publishedAt)) / (1000 * 60 * 60 * 24)
    );
    if (!Number.isNaN(ageDays)) {
      recencyBonus = Math.max(0, 1.5 - ageDays * 0.08);
    }
  } else if (item.tier === "fresh") {
    // Fresh Shorts scraped without exact timestamp still compete fairly with RSS items
    recencyBonus = 0.65;
  }

  const shortsBonus = item.kind === "youtube" && item.isShort ? 0.85 : 0;
  const jitter = Math.random() * 2.4;

  return item.relevanceScore + tagBonus + recencyBonus + shortsBonus + jitter;
}

/**
 * Ranks a pool while enforcing strong source diversity:
 * the 1st item from each source competes at full score, the 2nd takes a -3.5 penalty,
 * the 3rd takes -7.0, etc. — so one prolific channel/blog can NEVER flood the top!
 */
function rankPool(
  items: FeedItem[],
  preferredTags: Set<string>
): FeedItem[] {
  const scored = items
    .map((item) => ({ item, score: scoreItem(item, preferredTags) }))
    .sort((a, b) => b.score - a.score);

  const perSourceRank = new Map<string, number>();
  const diversified = scored.map((entry) => {
    const key = `${entry.item.kind}:${entry.item.sourceName}`;
    const idx = perSourceRank.get(key) ?? 0;
    perSourceRank.set(key, idx + 1);
    return {
      item: entry.item,
      finalScore: entry.score - idx * 3.5,
    };
  });

  return diversified
    .sort((a, b) => b.finalScore - a.finalScore)
    .map((x) => x.item);
}

export function getMixedReelsFeed(params: {
  topicSlug: string;
  limit?: number;
  excludeIds?: number[];
  seenIds?: number[];
  dislikedIds?: number[];
  reminderIds?: number[];
  preferredTags?: string[];
  kindFilter?: "all" | "youtube" | "blog" | "cs_classic";
  csLevel?: "all" | "basic" | "practical";
}): { items: FeedItem[]; recycled: boolean } {
  const db = getDb();
  const limit = Math.min(30, Math.max(5, params.limit ?? 15));
  const excludeSet = new Set(params.excludeIds ?? []);
  const seenSet = new Set(params.seenIds ?? []);
  const dislikedSet = new Set(params.dislikedIds ?? []);
  const preferredTagSet = new Set(params.preferredTags ?? []);
  const kindFilter = params.kindFilter ?? "all";
  const csLevel = params.csLevel ?? "all";

  const matchesCsLevel = (item: FeedItem): boolean => {
    if (item.kind !== "cs_classic" || csLevel === "all") return true;
    const wanted = csLevel === "basic" ? "기초" : "실무";
    return item.tags.includes(wanted);
  };

  const allCandidates = loadCandidates(params.topicSlug, kindFilter);

  const eligible = allCandidates.filter(
    (it) => !dislikedSet.has(it.id) && !excludeSet.has(it.id) && matchesCsLevel(it)
  );

  // If user selected interest tags, prefer matching items first while keeping variety as fallback
  const unseen = eligible.filter((it) => !seenSet.has(it.id));

  // Client-driven spaced repetition reminders
  const reminderPool: FeedItem[] = [];
  if (params.reminderIds && params.reminderIds.length > 0) {
    const validIds = params.reminderIds
      .filter((id) => !dislikedSet.has(id) && !excludeSet.has(id))
      .slice(0, 6);
    if (validIds.length > 0) {
      const placeholders = validIds.map(() => "?").join(",");
      const remRows = db
        .prepare(
          `${PUBLIC_SELECT}
           WHERE fi.id IN (${placeholders})
             AND fi.topic_slug = ?
             AND fi.disabled = 0`
        )
        .all(...validIds, params.topicSlug) as Record<string, unknown>[];
      for (const r of remRows) {
        const it = mapFeedItemRow(r);
        if (kindFilter !== "all" && it.kind !== kindFilter) continue;
        if (!matchesCsLevel(it)) continue;
        reminderPool.push({
          ...it,
          isReminder: true,
          reminderLabel: "저장 · 좋아요 복습",
        });
      }
    }
  }

  const result: FeedItem[] = [];
  const chosenIds = new Set<number>(excludeSet);
  const batchSourceCounts = new Map<string, number>();

  const recordPick = (item: FeedItem) => {
    chosenIds.add(item.id);
    const key = `${item.kind}:${item.sourceName}`;
    batchSourceCounts.set(key, (batchSourceCounts.get(key) ?? 0) + 1);
    result.push(item);
  };

  /**
   * Pulls the highest-ranked unused item from `pool` while avoiding:
   * 1. Back-to-back items from the exact same channel/blog
   * 2. Over-representing any single source within one feed batch (prefer count 0, then <= 1, then fallback)
   */
  const shiftUnique = (pool: FeedItem[]): FeedItem | null => {
    const lastSource = result.length > 0 ? result[result.length - 1].sourceName : null;

    // Pass 1: brand-new source in this batch (count === 0) & not same as previous card
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (chosenIds.has(c.id)) {
        pool.splice(i--, 1);
        continue;
      }
      const key = `${c.kind}:${c.sourceName}`;
      if ((batchSourceCounts.get(key) ?? 0) === 0 && c.sourceName !== lastSource) {
        pool.splice(i, 1);
        return c;
      }
    }

    // Pass 2: at most 1 prior occurrence in this batch (max 2 total) & not back-to-back
    for (let i = 0; i < pool.length; i++) {
      const c = pool[i];
      if (chosenIds.has(c.id)) {
        pool.splice(i--, 1);
        continue;
      }
      const key = `${c.kind}:${c.sourceName}`;
      if ((batchSourceCounts.get(key) ?? 0) < 2 && c.sourceName !== lastSource) {
        pool.splice(i, 1);
        return c;
      }
    }

    // Pass 3: fallback if pool only contains repeated sources
    while (pool.length > 0) {
      const c = pool.shift()!;
      if (!chosenIds.has(c.id)) return c;
    }
    return null;
  };

  if (kindFilter === "all") {
    // Reels-first mix: ~67% YouTube (6 vertical Shorts + 2 concise videos per 12), ~17% CS (2), ~17% Blogs (2)
    const ytShort = rankPool(
      unseen.filter((i) => i.kind === "youtube" && i.isShort),
      preferredTagSet
    );
    const ytVideo = rankPool(
      unseen.filter((i) => i.kind === "youtube" && !i.isShort),
      preferredTagSet
    );
    const blogPool = rankPool(
      unseen.filter((i) => i.kind === "blog"),
      preferredTagSet
    );
    const csPool = rankPool(
      unseen.filter((i) => i.kind === "cs_classic"),
      preferredTagSet
    );

    const slotPools: Record<string, FeedItem[]> = {
      yt_short: ytShort,
      yt_video: ytVideo,
      blog: blogPool,
      cs: csPool,
      reminder: [...reminderPool],
    };

    // Opens immediately with vertical Shorts Reels; 8/12 videos (6 Shorts + 2 concise), 2/12 CS, 2/12 Blogs
    const pattern = [
      "yt_short",
      "yt_short",
      "cs",
      "yt_video",
      "yt_short",
      "blog",
      "yt_short",
      "yt_video",
      "cs",
      "yt_short",
      "blog",
      "reminder",
    ];
    const fallbackMap: Record<string, string[]> = {
      yt_short: ["yt_video", "cs", "blog"],
      yt_video: ["yt_short", "cs", "blog"],
      blog: ["yt_short", "cs", "yt_video"],
      cs: ["yt_short", "yt_video", "blog"],
      reminder: ["yt_short", "yt_video", "cs", "blog"],
    };

    let step = 0;
    let misses = 0;
    while (result.length < limit && misses < pattern.length) {
      const key = pattern[step % pattern.length];
      step++;
      let picked = shiftUnique(slotPools[key]);
      if (!picked) {
        for (const fb of fallbackMap[key] || []) {
          picked = shiftUnique(slotPools[fb]);
          if (picked) break;
        }
      }
      if (picked) {
        recordPick(picked);
        misses = 0;
      } else {
        misses++;
      }
    }
  } else if (kindFilter === "youtube") {
    // Dedicated Video tab: ~70% vertical Shorts Reels + ~30% concise horizontal dev videos
    const ytShort = rankPool(
      unseen.filter((i) => i.isShort),
      preferredTagSet
    );
    const ytVideo = rankPool(
      unseen.filter((i) => !i.isShort),
      preferredTagSet
    );
    const pools = { short: ytShort, video: ytVideo, reminder: [...reminderPool] };
    const pattern: Array<"short" | "video" | "reminder"> = [
      "short",
      "short",
      "video",
      "short",
      "short",
      "video",
      "short",
      "short",
      "video",
      "reminder",
    ];

    let step = 0;
    let misses = 0;
    while (result.length < limit && misses < pattern.length) {
      const key = pattern[step % pattern.length];
      step++;
      let picked = shiftUnique(pools[key]);
      if (!picked) {
        picked =
          shiftUnique(pools.short) ||
          shiftUnique(pools.video) ||
          shiftUnique(pools.reminder);
      }
      if (picked) {
        recordPick(picked);
        misses = 0;
      } else {
        misses++;
      }
    }
  } else {
    const freshPool = rankPool(
      unseen.filter((i) => i.tier === "fresh"),
      preferredTagSet
    );
    const archivePool = rankPool(
      unseen.filter((i) => i.tier !== "fresh"),
      preferredTagSet
    );
    const pools = { fresh: freshPool, archive: archivePool, reminder: [...reminderPool] };
    const pattern: Array<"fresh" | "archive" | "reminder"> = [
      "fresh",
      "archive",
      "fresh",
      "archive",
      "fresh",
      "reminder",
    ];

    let step = 0;
    let misses = 0;
    while (result.length < limit && misses < 6) {
      const key = pattern[step % pattern.length];
      step++;
      let picked = shiftUnique(pools[key]);
      if (!picked) {
        picked =
          shiftUnique(pools.fresh) ||
          shiftUnique(pools.archive) ||
          shiftUnique(pools.reminder);
      }
      if (picked) {
        recordPick(picked);
        misses = 0;
      } else {
        misses++;
      }
    }
  }

  // Infinite fallback: recycle oldest-seen eligible items for this user so feed never dead-ends
  let recycled = false;
  if (result.length < limit) {
    const remaining = limit - result.length;
    const seenCandidates = rankPool(
      eligible.filter((it) => seenSet.has(it.id) && !chosenIds.has(it.id)),
      preferredTagSet
    ).slice(0, remaining);

    if (seenCandidates.length > 0) {
      recycled = true;
      for (const it of seenCandidates) {
        chosenIds.add(it.id);
        result.push({
          ...it,
          isReminder: true,
          reminderLabel: "다시 보기",
        });
      }
    }
  }

  return { items: withFullContent(result), recycled };
}

export function getItemsByIds(ids: number[], topicSlug?: string): FeedItem[] {
  const cleanIds = Array.from(
    new Set(ids.filter((n) => Number.isInteger(n) && n > 0))
  ).slice(0, 100);
  if (cleanIds.length === 0) return [];

  const db = getDb();
  const placeholders = cleanIds.map(() => "?").join(",");
  const rows = topicSlug
    ? (db
        .prepare(
          `${PUBLIC_SELECT}
           WHERE fi.id IN (${placeholders})
             AND fi.topic_slug = ?
             AND fi.disabled = 0`
        )
        .all(...cleanIds, topicSlug) as Record<string, unknown>[])
    : (db
        .prepare(
          `${PUBLIC_SELECT}
           WHERE fi.id IN (${placeholders})
             AND fi.disabled = 0`
        )
        .all(...cleanIds) as Record<string, unknown>[]);

  const byId = new Map<number, FeedItem>();
  for (const r of rows) {
    const item = mapFeedItemRow(r);
    byId.set(item.id, item);
  }
  // Preserve client bookmark recency order
  return cleanIds
    .map((id) => byId.get(id))
    .filter((it): it is FeedItem => Boolean(it));
}

export function getFeedStats(topicSlug: string): FeedStats {
  const db = getDb();

  const totalRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM feed_items WHERE topic_slug = ? AND disabled = 0`
    )
    .get(topicSlug) as { cnt: number };

  const latestSync = getLatestSyncRun(topicSlug);

  return {
    todayViewed: 0,
    unseenCount: Number(totalRow?.cnt ?? 0),
    totalCount: Number(totalRow?.cnt ?? 0),
    savedCount: 0,
    lastSyncAt: latestSync?.finishedAt ?? latestSync?.startedAt ?? null,
    isSyncing: isSyncRunning(),
    llmConfigured: isLlmConfigured(),
    youtubeApiConfigured: isYoutubeApiConfigured(),
  };
}
