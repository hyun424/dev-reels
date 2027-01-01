import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getFeedStats, getItemsByIds, getMixedReelsFeed } from "@/lib/feed";
import { withApiLogging } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_EXCLUDE_IDS, MAX_SEEN_IDS } from "@/lib/types";

const FeedQuerySchema = z.object({
  topic: z.string().trim().min(1).max(40).default("dev"),
  mode: z.enum(["reels", "by_ids"]).default("reels"),
  kind: z.enum(["all", "youtube", "blog", "cs_classic"]).default("all"),
  csLevel: z.enum(["all", "basic", "practical"]).default("all"),
  limit: z.number().int().min(1).max(30).default(15),
  excludeIds: z.array(z.number().int().positive()).max(MAX_EXCLUDE_IDS).default([]),
  seenIds: z.array(z.number().int().positive()).max(MAX_SEEN_IDS).default([]),
  dislikedIds: z.array(z.number().int().positive()).max(500).default([]),
  reminderIds: z.array(z.number().int().positive()).max(30).default([]),
  preferredTags: z.array(z.string().trim().min(1).max(32)).max(20).default([]),
  ids: z.array(z.number().int().positive()).max(100).default([]),
});

function parseIdCsv(raw: string | null, max = 300): number[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, max);
}

export async function GET(req: NextRequest) {
  return withApiLogging(req, "api.feed", async () => {
    const limited = checkRateLimit(req, "feed", 90, 60_000);
    if (limited) return limited;

    const sp = req.nextUrl.searchParams;
    const topicSlug = sp.get("topic") || "dev";
    const mode = sp.get("mode") || "reels";
    const kindFilter = (sp.get("kind") || "all") as
      | "all"
      | "youtube"
      | "blog"
      | "cs_classic";
    const csLevel = (sp.get("csLevel") || "all") as "all" | "basic" | "practical";
    const limit = Number(sp.get("limit") || "15");
    const excludeIds = parseIdCsv(sp.get("exclude"), 300);
    const seenIds = parseIdCsv(sp.get("seen"), 500);
    const dislikedIds = parseIdCsv(sp.get("disliked"), 300);
    const preferredTags = (sp.get("tags") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);

    if (mode === "by_ids") {
      const ids = parseIdCsv(sp.get("ids"), 100);
      const items = getItemsByIds(ids, topicSlug);
      return NextResponse.json({
        items,
        recycled: false,
        stats: getFeedStats(topicSlug),
      });
    }

    const { items, recycled } = getMixedReelsFeed({
      topicSlug,
      limit,
      excludeIds,
      seenIds,
      dislikedIds,
      preferredTags,
      kindFilter,
      csLevel,
    });

    return NextResponse.json({
      items,
      recycled,
      stats: getFeedStats(topicSlug),
    });
  });
}

export async function POST(req: NextRequest) {
  return withApiLogging(req, "api.feed", async () => {
    const limited = checkRateLimit(req, "feed", 90, 60_000);
    if (limited) return limited;

    let body: z.infer<typeof FeedQuerySchema>;
    try {
      body = FeedQuerySchema.parse(await req.json());
    } catch {
      return NextResponse.json({ error: "잘못된 피드 요청입니다." }, { status: 400 });
    }

    if (body.mode === "by_ids") {
      const items = getItemsByIds(body.ids, body.topic);
      return NextResponse.json({
        items,
        recycled: false,
        stats: getFeedStats(body.topic),
      });
    }

    const { items, recycled } = getMixedReelsFeed({
      topicSlug: body.topic,
      limit: body.limit,
      excludeIds: body.excludeIds,
      seenIds: body.seenIds,
      dislikedIds: body.dislikedIds,
      reminderIds: body.reminderIds,
      preferredTags: body.preferredTags,
      kindFilter: body.kind,
      csLevel: body.csLevel,
    });

    return NextResponse.json({
      items,
      recycled,
      stats: getFeedStats(body.topic),
    });
  });
}
