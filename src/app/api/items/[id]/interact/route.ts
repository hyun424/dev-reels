import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAdminRequest } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { getClientIp, logger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";

const InteractSchema = z.object({
  action: z.enum(["embed_error"]),
});

/**
 * Per-user interactions (seen, like, bookmark, dislike, quiz) are stored purely in each visitor's browser
 * so public users never collide and SQLite stays read-only under heavy traffic.
 * Only broken YouTube embed reports reach this endpoint (admin disables immediately; public reports are logged & rate-limited).
 */
export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const limited = checkRateLimit(req, "embed_report", 15, 5 * 60_000);
  if (limited) return limited;

  const { id } = await context.params;
  const itemId = Number(id);
  if (!Number.isInteger(itemId) || itemId <= 0) {
    return NextResponse.json({ error: "Invalid item id" }, { status: 400 });
  }

  try {
    InteractSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getDb();
  const item = db
    .prepare(`SELECT id, topic_slug, kind FROM feed_items WHERE id = ?`)
    .get(itemId) as { id: number; topic_slug: string; kind: string } | undefined;

  if (!item || item.kind !== "youtube") {
    return NextResponse.json({ error: "Video item not found" }, { status: 404 });
  }

  if (isAdminRequest(req)) {
    db.prepare(`UPDATE feed_items SET disabled = 1 WHERE id = ?`).run(itemId);
    logger.warn("youtube.embed_disabled", `관리자 확인: 재생 불가 영상 비활성화 (#${itemId})`, {
      itemId,
      topicSlug: item.topic_slug,
    });
    return NextResponse.json({ ok: true, disabledGlobally: true });
  }

  logger.warn("youtube.embed_reported", `사용자 재생 불가 영상 신고 (#${itemId})`, {
    itemId,
    topicSlug: item.topic_slug,
    ip: getClientIp(req),
  });
  return NextResponse.json({ ok: true, disabledGlobally: false });
}
