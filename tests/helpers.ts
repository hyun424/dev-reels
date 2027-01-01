import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

/** Points the app at an empty database in a temp folder and returns a cleanup function. */
export function useTempDb(): () => void {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dev-reels-test-"));
  process.env.DATABASE_PATH = path.join(dir, "test.db");
  closeDb();
  return () => {
    closeDb();
    fs.rmSync(dir, { recursive: true });
  };
}

/** Same effect as restarting the server: the next getDb() opens the file and seeds again. */
export function closeDb(): void {
  globalThis.__devReelsDb?.close();
  globalThis.__devReelsDb = undefined;
}

export function request(url: string, init: { method?: string; headers?: Record<string, string>; body?: unknown } = {}) {
  return new NextRequest(`http://localhost${url}`, {
    method: init.method ?? "GET",
    headers: { "content-type": "application/json", ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

export function addVideos(count: number, score: (i: number) => number): number[] {
  const insert = getDb().prepare(
    `INSERT INTO feed_items (topic_slug, source_name, external_id, kind, title, hook_title, url, relevance_score, raw_excerpt)
     VALUES ('dev', ?, ?, 'youtube', ?, ?, 'https://example.com', ?, 'full text')`
  );
  return Array.from({ length: count }, (_, i) =>
    Number(insert.run(`channel-${i % 40}`, `yt:${i}`, `video ${i}`, `video ${i}`, score(i)).lastInsertRowid)
  );
}
