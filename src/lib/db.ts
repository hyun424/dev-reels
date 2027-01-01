import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CS_CLASSICS_SEED } from "./cs-classics";
import { DEFAULT_SOURCES, DEFAULT_TOPICS } from "./seed";
import type {
  CardSlide,
  FeedItem,
  QuizData,
  SourceRecord,
  SyncRunRecord,
  Topic,
} from "./types";

declare global {
  var __devReelsDb: DatabaseSync | undefined;
}

function resolveDbPath(): string {
  const configured = process.env.DATABASE_PATH || "./data/dev-reels.db";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
}

export function getDb(): DatabaseSync {
  if (globalThis.__devReelsDb) {
    return globalThis.__devReelsDb;
  }

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
  `);

  initSchema(db);
  seedDefaults(db);

  globalThis.__devReelsDb = db;
  return db;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT '📚',
      description TEXT NOT NULL DEFAULT '',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_slug TEXT NOT NULL,
      kind TEXT NOT NULL,
      name TEXT NOT NULL,
      url TEXT NOT NULL,
      channel_id TEXT,
      language TEXT NOT NULL DEFAULT 'ko',
      category_tags TEXT NOT NULL DEFAULT '[]',
      enabled INTEGER NOT NULL DEFAULT 1,
      last_fetched_at TEXT,
      last_status TEXT,
      last_error TEXT,
      item_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(topic_slug, url)
    );

    -- Built-in sources the admin deleted. Seeding skips them so they do not come back on restart.
    CREATE TABLE IF NOT EXISTS deleted_default_sources (
      topic_slug TEXT NOT NULL,
      url TEXT NOT NULL,
      PRIMARY KEY (topic_slug, url)
    );

    CREATE TABLE IF NOT EXISTS feed_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      topic_slug TEXT NOT NULL,
      source_id INTEGER,
      source_name TEXT NOT NULL,
      external_id TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      tier TEXT NOT NULL DEFAULT 'fresh',
      title TEXT NOT NULL,
      hook_title TEXT NOT NULL,
      url TEXT NOT NULL,
      video_id TEXT,
      is_short INTEGER NOT NULL DEFAULT 0,
      duration_sec INTEGER,
      thumbnail_url TEXT,
      language TEXT NOT NULL DEFAULT 'ko',
      tags TEXT NOT NULL DEFAULT '[]',
      summary_bullets TEXT NOT NULL DEFAULT '[]',
      slides TEXT NOT NULL DEFAULT '[]',
      quiz TEXT,
      raw_excerpt TEXT NOT NULL DEFAULT '',
      relevance_score REAL NOT NULL DEFAULT 7.0,
      read_time_min INTEGER,
      published_at TEXT,
      collected_at TEXT NOT NULL DEFAULT (datetime('now')),
      ai_enriched INTEGER NOT NULL DEFAULT 0,
      disabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (source_id) REFERENCES sources(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_feed_items_topic_tier
      ON feed_items(topic_slug, disabled, tier, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_feed_items_kind
      ON feed_items(topic_slug, kind, disabled);

    CREATE TABLE IF NOT EXISTS item_interactions (
      item_id INTEGER PRIMARY KEY,
      seen_at TEXT,
      seen_count INTEGER NOT NULL DEFAULT 0,
      liked INTEGER NOT NULL DEFAULT 0,
      bookmarked INTEGER NOT NULL DEFAULT 0,
      disliked INTEGER NOT NULL DEFAULT 0,
      last_reminded_at TEXT,
      quiz_answered INTEGER NOT NULL DEFAULT 0,
      quiz_correct INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (item_id) REFERENCES feed_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tag_weights (
      topic_slug TEXT NOT NULL,
      tag TEXT NOT NULL,
      weight REAL NOT NULL DEFAULT 1.0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (topic_slug, tag)
    );

    CREATE TABLE IF NOT EXISTS sync_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger TEXT NOT NULL,
      topic_slug TEXT,
      status TEXT NOT NULL DEFAULT 'running',
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      finished_at TEXT,
      items_added INTEGER NOT NULL DEFAULT 0,
      items_enriched INTEGER NOT NULL DEFAULT 0,
      details TEXT NOT NULL DEFAULT '[]',
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS app_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL DEFAULT (datetime('now')),
      level TEXT NOT NULL,
      event TEXT NOT NULL,
      message TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '{}'
    );

    CREATE INDEX IF NOT EXISTS idx_app_logs_level_id
      ON app_logs(level, id DESC);
  `);
}

function seedDefaults(db: DatabaseSync): void {
  const insertTopic = db.prepare(`
    INSERT OR IGNORE INTO topics (slug, name, icon, description, sort_order)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const t of DEFAULT_TOPICS) {
    insertTopic.run(t.slug, t.name, t.icon, t.description, t.sortOrder);
  }

  const insertSource = db.prepare(`
    INSERT OR IGNORE INTO sources (topic_slug, kind, name, url, channel_id, language, category_tags)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const isDeleted = db.prepare(
    `SELECT 1 FROM deleted_default_sources WHERE topic_slug = ? AND url = ?`
  );
  for (const s of DEFAULT_SOURCES) {
    if (isDeleted.get(s.topicSlug, s.url)) continue;
    insertSource.run(
      s.topicSlug,
      s.kind,
      s.name,
      s.url,
      s.channelId ?? null,
      s.language,
      JSON.stringify(s.categoryTags)
    );
  }

  // Clean up any stale "running" sync runs left over from an unexpected server restart
  db.prepare(`
    UPDATE sync_runs
    SET status = 'error',
        finished_at = datetime('now'),
        error_message = 'Interrupted by server restart'
    WHERE status = 'running'
      AND datetime(started_at) < datetime('now', '-5 minutes')
  `).run();

  const upsertClassic = db.prepare(`
    INSERT INTO feed_items (
      topic_slug, source_id, source_name, external_id, kind, tier,
      title, hook_title, url, language, tags, summary_bullets, slides, quiz,
      raw_excerpt, relevance_score, read_time_min, published_at, ai_enriched
    ) VALUES (?, NULL, ?, ?, 'cs_classic', 'cs_classic', ?, ?, ?, 'ko', ?, ?, ?, ?, ?, ?, ?, datetime('now', '-30 days'), 1)
    ON CONFLICT(external_id) DO UPDATE SET
      title = excluded.title,
      hook_title = excluded.hook_title,
      summary_bullets = excluded.summary_bullets,
      slides = excluded.slides,
      quiz = excluded.quiz,
      tags = excluded.tags,
      read_time_min = excluded.read_time_min
  `);

  for (const item of CS_CLASSICS_SEED) {
    upsertClassic.run(
      "dev",
      item.sourceName,
      item.externalId,
      item.title,
      item.hookTitle,
      item.url,
      JSON.stringify(item.tags),
      JSON.stringify(item.summaryBullets),
      JSON.stringify(item.slides),
      JSON.stringify(item.quiz),
      item.summaryBullets.join(" "),
      item.relevanceScore,
      item.readTimeMin
    );
  }
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapTopicRow(row: Record<string, unknown>): Topic {
  return {
    id: Number(row.id),
    slug: String(row.slug),
    name: String(row.name),
    icon: String(row.icon),
    description: String(row.description ?? ""),
    sortOrder: Number(row.sort_order ?? 0),
    createdAt: String(row.created_at),
  };
}

export function mapSourceRow(row: Record<string, unknown>): SourceRecord {
  return {
    id: Number(row.id),
    topicSlug: String(row.topic_slug),
    kind: String(row.kind) as SourceRecord["kind"],
    name: String(row.name),
    url: String(row.url),
    channelId: row.channel_id ? String(row.channel_id) : null,
    language: row.language === "en" ? "en" : "ko",
    categoryTags: safeJsonParse<string[]>(row.category_tags, []),
    enabled: Boolean(row.enabled),
    lastFetchedAt: row.last_fetched_at ? String(row.last_fetched_at) : null,
    lastStatus: row.last_status ? String(row.last_status) : null,
    lastError: row.last_error ? String(row.last_error) : null,
    itemCount: Number(row.item_count ?? 0),
    createdAt: String(row.created_at),
  };
}

export function mapFeedItemRow(row: Record<string, unknown>): FeedItem {
  return {
    id: Number(row.id),
    topicSlug: String(row.topic_slug),
    sourceId: row.source_id !== null && row.source_id !== undefined ? Number(row.source_id) : null,
    sourceName: String(row.source_name),
    externalId: String(row.external_id),
    kind: String(row.kind) as FeedItem["kind"],
    tier: String(row.tier) as FeedItem["tier"],
    title: String(row.title),
    hookTitle: String(row.hook_title),
    url: String(row.url),
    videoId: row.video_id ? String(row.video_id) : null,
    isShort: Boolean(row.is_short),
    durationSec:
      row.duration_sec !== null && row.duration_sec !== undefined
        ? Number(row.duration_sec)
        : null,
    thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : null,
    language: row.language === "en" ? "en" : "ko",
    tags: safeJsonParse<string[]>(row.tags, []),
    summaryBullets: safeJsonParse<string[]>(row.summary_bullets, []),
    slides: safeJsonParse<CardSlide[]>(row.slides, []),
    quiz: safeJsonParse<QuizData | null>(row.quiz, null),
    rawExcerpt: String(row.raw_excerpt ?? ""),
    relevanceScore: Number(row.relevance_score ?? 7),
    readTimeMin:
      row.read_time_min !== null && row.read_time_min !== undefined
        ? Number(row.read_time_min)
        : null,
    publishedAt: row.published_at ? String(row.published_at) : null,
    collectedAt: String(row.collected_at),
    aiEnriched: Boolean(row.ai_enriched),
    seenAt: row.seen_at ? String(row.seen_at) : null,
    seenCount: Number(row.seen_count ?? 0),
    liked: Boolean(row.liked),
    bookmarked: Boolean(row.bookmarked),
    disliked: Boolean(row.disliked),
    quizAnswered: Boolean(row.quiz_answered),
    quizCorrect: Boolean(row.quiz_correct),
  };
}

export function mapSyncRunRow(row: Record<string, unknown>): SyncRunRecord {
  return {
    id: Number(row.id),
    trigger: String(row.trigger),
    topicSlug: row.topic_slug ? String(row.topic_slug) : null,
    status: String(row.status) as SyncRunRecord["status"],
    startedAt: String(row.started_at),
    finishedAt: row.finished_at ? String(row.finished_at) : null,
    itemsAdded: Number(row.items_added ?? 0),
    itemsEnriched: Number(row.items_enriched ?? 0),
    details: safeJsonParse<string[]>(row.details, []),
    errorMessage: row.error_message ? String(row.error_message) : null,
  };
}
