import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { logger } from "@/lib/logger";

export async function GET() {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM feed_items WHERE disabled = 0`)
      .get() as { cnt: number };
    // Lets outside monitoring notice collection that fails while the site itself looks fine.
    const sync = db
      .prepare(
        `SELECT MAX(CASE WHEN status = 'success' THEN finished_at END) AS lastSuccessAt,
                COUNT(CASE WHEN status = 'error' AND started_at >= datetime('now', '-1 day') THEN 1 END) AS failedLast24h
         FROM sync_runs WHERE trigger = 'cron'`
      )
      .get() as { lastSuccessAt: string | null; failedLast24h: number };
    return NextResponse.json({
      status: "ok",
      items: Number(row?.cnt ?? 0),
      sync: {
        lastSuccessAt: sync.lastSuccessAt ? `${sync.lastSuccessAt.replace(" ", "T")}Z` : null,
        failedLast24h: Number(sync.failedLast24h),
      },
    });
  } catch (err) {
    logger.error("health.error", "헬스체크 DB 조회 실패", {
      error: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json(
      { status: "error", message: "Service unavailable" },
      { status: 500 }
    );
  }
}
