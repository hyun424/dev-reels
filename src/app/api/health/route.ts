import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { logger } from "@/lib/logger";

export async function GET() {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT COUNT(*) AS cnt FROM feed_items WHERE disabled = 0`)
      .get() as { cnt: number };
    return NextResponse.json({ status: "ok", items: Number(row?.cnt ?? 0) });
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
