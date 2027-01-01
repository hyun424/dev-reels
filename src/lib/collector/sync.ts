import { getDb, mapSourceRow, mapSyncRunRow } from "../db";
import { log, logger } from "../logger";
import type { SourceKind, SourceRecord, SyncRunRecord } from "../types";
import { collectHackerNewsSource } from "./hackernews";
import { enrichItemWithLlm, isLlmConfigured } from "./llm";
import { collectRssBlogSource, type CollectedItemDraft } from "./rss";
import { collectYoutubeKeywordSource, collectYoutubeRssSource } from "./youtube";

export type SyncTier = "all" | "trends" | "youtube" | "blogs";

declare global {
  var __devReelsActiveSync: Promise<SyncRunRecord> | undefined;
}

export function isSyncRunning(): boolean {
  return Boolean(globalThis.__devReelsActiveSync);
}

export function getLatestSyncRun(topicSlug?: string): SyncRunRecord | null {
  const db = getDb();
  const row = topicSlug
    ? (db
        .prepare(
          `SELECT * FROM sync_runs WHERE topic_slug IS NULL OR topic_slug = ? ORDER BY id DESC LIMIT 1`
        )
        .get(topicSlug) as Record<string, unknown> | undefined)
    : (db
        .prepare(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1`)
        .get() as Record<string, unknown> | undefined);

  return row ? mapSyncRunRow(row) : null;
}

export function shouldAutoTriggerSync(topicSlug?: string, cooldownMinutes = 60): boolean {
  if (isSyncRunning()) return false;
  const latest = getLatestSyncRun(topicSlug);
  if (!latest || !latest.finishedAt) return true;
  const elapsedMs = Date.now() - Date.parse(`${latest.finishedAt.replace(" ", "T")}Z`);
  return Number.isNaN(elapsedMs) || elapsedMs > cooldownMinutes * 60 * 1000;
}

export async function runSync(options: {
  trigger: "cron" | "manual" | "auto_refresh" | "source_add";
  topicSlug?: string;
  sourceId?: number;
  sourceKinds?: SourceKind[];
  tier?: SyncTier;
  backfill?: boolean;
  force?: boolean;
}): Promise<{ started: boolean; alreadyRunning: boolean; cooldown?: boolean; run: SyncRunRecord | null }> {
  if (globalThis.__devReelsActiveSync) {
    return {
      started: false,
      alreadyRunning: true,
      run: getLatestSyncRun(options.topicSlug),
    };
  }

  // Cooldown guard for manual mashing (20 seconds) unless force=true or single source_add
  if (options.trigger === "manual" && !options.force && !options.sourceId) {
    const latest = getLatestSyncRun(options.topicSlug);
    if (latest?.finishedAt) {
      const elapsedSec =
        (Date.now() - Date.parse(`${latest.finishedAt.replace(" ", "T")}Z`)) / 1000;
      if (!Number.isNaN(elapsedSec) && elapsedSec < 20) {
        return { started: false, alreadyRunning: false, cooldown: true, run: latest };
      }
    }
  }

  const promise = executeSyncInternal(options).finally(() => {
    globalThis.__devReelsActiveSync = undefined;
  });
  globalThis.__devReelsActiveSync = promise;

  // For background auto_refresh, don't await; for manual/cron/source_add we await or let caller await
  if (options.trigger === "auto_refresh") {
    return { started: true, alreadyRunning: false, run: getLatestSyncRun(options.topicSlug) };
  }

  const run = await promise;
  return { started: true, alreadyRunning: false, run };
}

/** A few dead feeds are normal; half or more failing usually means we are blocked or offline. */
export function syncLogLevel(failed: number, total: number): "info" | "warn" | "error" {
  if (total > 0 && failed === total) return "error";
  return failed > 0 && failed * 2 >= total ? "warn" : "info";
}

async function executeSyncInternal(options: {
  trigger: "cron" | "manual" | "auto_refresh" | "source_add";
  topicSlug?: string;
  sourceId?: number;
  sourceKinds?: SourceKind[];
  tier?: SyncTier;
  backfill?: boolean;
}): Promise<SyncRunRecord> {
  const db = getDb();
  const insertRun = db
    .prepare(
      `INSERT INTO sync_runs (trigger, topic_slug, status) VALUES (?, ?, 'running')`
    )
    .run(options.trigger, options.topicSlug ?? null);
  const runId = Number(insertRun.lastInsertRowid);
  const startedMs = Date.now();

  const details: string[] = [];
  let totalAdded = 0;
  let totalEnriched = 0;
  let failedSources = 0;

  logger.info("sync.start", "콘텐츠 수집을 시작합니다", {
    runId,
    trigger: options.trigger,
    topicSlug: options.topicSlug ?? "all",
    sourceId: options.sourceId ?? null,
  });

  try {
    // Select enabled sources
    let rows: Record<string, unknown>[];
    if (options.sourceId) {
      rows = db
        .prepare(`SELECT * FROM sources WHERE id = ?`)
        .all(options.sourceId) as Record<string, unknown>[];
    } else if (options.topicSlug) {
      rows = db
        .prepare(`SELECT * FROM sources WHERE enabled = 1 AND topic_slug = ? ORDER BY id ASC`)
        .all(options.topicSlug) as Record<string, unknown>[];
    } else {
      rows = db
        .prepare(`SELECT * FROM sources WHERE enabled = 1 ORDER BY id ASC`)
        .all() as Record<string, unknown>[];
    }

    let sources = rows.map(mapSourceRow);

    // Filter by speed tier or explicit sourceKinds when running tiered crons
    if (!options.sourceId) {
      if (options.sourceKinds && options.sourceKinds.length > 0) {
        const allow = new Set(options.sourceKinds);
        sources = sources.filter((s) => allow.has(s.kind));
      } else if (options.tier && options.tier !== "all") {
        const isTrendSource = (s: SourceRecord) =>
          s.kind === "hacker_news" || /geeknews/i.test(s.name);
        if (options.tier === "trends") {
          sources = sources.filter(isTrendSource);
        } else if (options.tier === "youtube") {
          sources = sources.filter(
            (s) => s.kind === "youtube_rss" || s.kind === "youtube_keyword"
          );
        } else if (options.tier === "blogs") {
          sources = sources.filter(
            (s) => s.kind === "rss_blog" && !isTrendSource(s)
          );
        }
      }
    }

    // Preload existing external IDs for fast dedup
    const existingRows = db
      .prepare(`SELECT external_id FROM feed_items`)
      .all() as Array<{ external_id: string }>;
    const existingIds = new Set(existingRows.map((r) => r.external_id));

    const newItemIdsForLlm: number[] = [];

    const insertItem = db.prepare(`
      INSERT OR IGNORE INTO feed_items (
        topic_slug, source_id, source_name, external_id, kind, tier,
        title, hook_title, url, video_id, is_short, duration_sec, thumbnail_url,
        language, tags, summary_bullets, slides, raw_excerpt,
        relevance_score, read_time_min, published_at, ai_enriched
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    `);

    const updateSourceStatus = db.prepare(`
      UPDATE sources
      SET last_fetched_at = datetime('now'),
          last_status = ?,
          last_error = ?,
          item_count = (SELECT COUNT(*) FROM feed_items WHERE source_id = sources.id AND disabled = 0)
      WHERE id = ?
    `);

    // Process non-YouTube sources in concurrent batches of 4, and pace YouTube RSS gently (2 at a time + 350ms pause) to avoid YouTube 503 bursts
    const nonYtSources = sources.filter((s) => s.kind !== "youtube_rss");
    const ytSources = sources.filter((s) => s.kind === "youtube_rss");

    const processBatch = async (batch: SourceRecord[]) => {
      const results = await Promise.all(
        batch.map(async (source) => {
          try {
            const drafts = await collectFromSingleSource(
              source,
              existingIds,
              Boolean(options.backfill)
            );
            return { source, drafts, error: null as string | null };
          } catch (err) {
            return {
              source,
              drafts: [] as CollectedItemDraft[],
              error: err instanceof Error ? err.message : String(err),
            };
          }
        })
      );

      for (const { source, drafts, error } of results) {
        if (error) {
          failedSources++;
          updateSourceStatus.run("error", error.slice(0, 300), source.id);
          details.push(`⚠ ${source.name}: ${error.slice(0, 80)}`);
          logger.warn("sync.source_error", `소스 수집 실패: ${source.name}`, {
            runId,
            sourceId: source.id,
            sourceName: source.name,
            kind: source.kind,
            url: source.url,
            error: error.slice(0, 200),
          });
          continue;
        }

        let addedFromSource = 0;
        for (const d of drafts) {
          if (existingIds.has(d.externalId)) continue;
          const res = insertItem.run(
            d.topicSlug,
            d.sourceId,
            d.sourceName,
            d.externalId,
            d.kind,
            d.tier,
            d.title,
            d.hookTitle,
            d.url,
            d.videoId ?? null,
            d.isShort ? 1 : 0,
            d.durationSec ?? null,
            d.thumbnailUrl ?? null,
            d.language,
            JSON.stringify(d.tags),
            JSON.stringify(d.summaryBullets),
            JSON.stringify(d.slides),
            d.rawExcerpt,
            d.relevanceScore,
            d.readTimeMin,
            d.publishedAt
          );
          if (Number(res.changes) > 0) {
            existingIds.add(d.externalId);
            addedFromSource++;
            totalAdded++;
            newItemIdsForLlm.push(Number(res.lastInsertRowid));
          }
        }

        updateSourceStatus.run("ok", null, source.id);
        if (addedFromSource > 0) {
          details.push(`✓ ${source.name}: +${addedFromSource}`);
        }
      }
    };

    for (let i = 0; i < nonYtSources.length; i += 4) {
      await processBatch(nonYtSources.slice(i, i + 4));
    }
    for (let i = 0; i < ytSources.length; i += 2) {
      await processBatch(ytSources.slice(i, i + 2));
      if (i + 2 < ytSources.length) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    // Optional bounded LLM enrichment for top new items (max 12 per batch to keep costs tiny)
    if (isLlmConfigured()) {
      const targetIds = newItemIdsForLlm.slice(0, 12);
      // If no brand new items, enrich up to 5 previously un-enriched high-score items
      const toEnrich =
        targetIds.length > 0
          ? (db
              .prepare(
                `SELECT id, title, source_name, kind, language, raw_excerpt, tags
                 FROM feed_items WHERE id IN (${targetIds.map(() => "?").join(",")})`
              )
              .all(...targetIds) as Array<Record<string, unknown>>)
          : (db
              .prepare(
                `SELECT id, title, source_name, kind, language, raw_excerpt, tags
                 FROM feed_items WHERE ai_enriched = 0 AND disabled = 0
                 ORDER BY relevance_score DESC, published_at DESC LIMIT 5`
              )
              .all() as Array<Record<string, unknown>>);

      const updateEnriched = db.prepare(`
        UPDATE feed_items
        SET hook_title = ?,
            summary_bullets = ?,
            slides = ?,
            quiz = ?,
            tags = ?,
            relevance_score = ?,
            ai_enriched = 1
        WHERE id = ?
      `);

      for (const row of toEnrich) {
        const enriched = await enrichItemWithLlm({
          title: String(row.title),
          sourceName: String(row.source_name),
          kind: String(row.kind) as "blog" | "youtube" | "cs_classic",
          language: row.language === "en" ? "en" : "ko",
          contentText: String(row.raw_excerpt || row.title),
          existingTags: JSON.parse(String(row.tags || "[]")),
        });
        if (enriched) {
          const itemKind = String(row.kind);
          const safeSlides = itemKind === "blog" ? [] : enriched.slides;
          updateEnriched.run(
            enriched.hookTitle,
            JSON.stringify(enriched.summaryBullets),
            JSON.stringify(safeSlides),
            enriched.quiz ? JSON.stringify(enriched.quiz) : null,
            JSON.stringify(enriched.tags),
            enriched.relevanceScore,
            Number(row.id)
          );
          totalEnriched++;
        }
      }
    }

    const level = syncLogLevel(failedSources, sources.length);
    db.prepare(
      `UPDATE sync_runs
       SET status = ?,
           finished_at = datetime('now'),
           items_added = ?,
           items_enriched = ?,
           details = ?,
           error_message = ?
       WHERE id = ?`
    ).run(
      level === "error" ? "error" : "success",
      totalAdded,
      totalEnriched,
      JSON.stringify(details.slice(0, 30)),
      level === "error" ? "모든 소스 수집 실패" : null,
      runId
    );

    const failedNote = failedSources > 0 ? `, 소스 ${sources.length}개 중 ${failedSources}개 실패` : "";
    log(level, "sync.complete", `수집 완료 (+${totalAdded}건, AI 요약 ${totalEnriched}건${failedNote})`, {
      runId,
      trigger: options.trigger,
      topicSlug: options.topicSlug ?? "all",
      sourcesTotal: sources.length,
      failedSources,
      itemsAdded: totalAdded,
      itemsEnriched: totalEnriched,
      durationMs: Date.now() - startedMs,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error("sync.error", "수집 파이프라인 예외 발생", {
      runId,
      trigger: options.trigger,
      durationMs: Date.now() - startedMs,
      error: msg,
    });
    db.prepare(
      `UPDATE sync_runs
       SET status = 'error',
           finished_at = datetime('now'),
           items_added = ?,
           items_enriched = ?,
           details = ?,
           error_message = ?
       WHERE id = ?`
    ).run(totalAdded, totalEnriched, JSON.stringify(details), msg, runId);
  }

  const finalRow = db
    .prepare(`SELECT * FROM sync_runs WHERE id = ?`)
    .get(runId) as Record<string, unknown>;
  return mapSyncRunRow(finalRow);
}

async function collectFromSingleSource(
  source: SourceRecord,
  existingIds: Set<string>,
  forceBackfill = false
): Promise<CollectedItemDraft[]> {
  const isFirstFetch = forceBackfill || !source.lastFetchedAt || source.itemCount === 0;
  switch (source.kind) {
    case "rss_blog":
      return collectRssBlogSource(source, existingIds, isFirstFetch ? 25 : 12);
    case "hacker_news":
      return collectHackerNewsSource(source, existingIds, 15);
    case "youtube_rss":
      return collectYoutubeRssSource(source, existingIds, isFirstFetch);
    case "youtube_keyword":
      return collectYoutubeKeywordSource(source, existingIds, 15);
    default:
      return [];
  }
}
