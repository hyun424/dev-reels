import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isAdminRequest, requireAdminAuth } from "@/lib/auth";
import { enrichItemWithLlm, isLlmConfigured } from "@/lib/collector/llm";
import { collectSingleArticleUrl } from "@/lib/collector/rss";
import { runSync } from "@/lib/collector/sync";
import { resolveYoutubeChannel } from "@/lib/collector/youtube";
import { getDb, mapFeedItemRow, mapSourceRow } from "@/lib/db";
import { logger, withApiLogging } from "@/lib/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { assertPublicHttpUrl } from "@/lib/url-safety";

const AddSourceSchema = z.object({
  topicSlug: z.string().trim().min(1).default("dev"),
  kind: z.enum(["rss_blog", "youtube_rss", "youtube_keyword", "article_url"]),
  name: z.string().trim().max(80).optional(),
  url: z.string().trim().min(2).max(500),
  language: z.enum(["ko", "en"]).default("ko"),
  categoryTags: z.array(z.string().trim().min(1).max(24)).max(5).optional(),
});

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, "sources_get", 60, 60_000);
  if (limited) return limited;

  const isAdmin = isAdminRequest(req);
  const topicSlug = req.nextUrl.searchParams.get("topic") || "dev";
  const db = getDb();
  const rows = isAdmin
    ? (db
        .prepare(
          `SELECT * FROM sources WHERE topic_slug = ? ORDER BY enabled DESC, kind ASC, id ASC`
        )
        .all(topicSlug) as Record<string, unknown>[])
    : (db
        .prepare(
          `SELECT * FROM sources WHERE topic_slug = ? AND enabled = 1 ORDER BY kind ASC, id ASC`
        )
        .all(topicSlug) as Record<string, unknown>[]);

  const mapped = rows.map(mapSourceRow);
  const sources = isAdmin
    ? mapped
    : mapped.map((s) => ({
        ...s,
        lastError: null,
        lastStatus: "ok",
      }));

  return NextResponse.json({
    sources,
    isAdmin,
    contactEmail: process.env.PUBLIC_CONTACT_EMAIL?.trim() || null,
  });
}

export async function POST(req: NextRequest) {
  return withApiLogging(req, "api.sources.add", async () => {
    const authError = requireAdminAuth(req);
    if (authError) return authError;

    let input: z.infer<typeof AddSourceSchema>;
    try {
      input = AddSourceSchema.parse(await req.json());
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "잘못된 입력입니다." },
        { status: 400 }
      );
    }

    const db = getDb();

    if (input.kind === "article_url") {
      try {
        await assertPublicHttpUrl(input.url);
        const draft = await collectSingleArticleUrl(input.url, input.topicSlug);
        const res = db
          .prepare(
            `INSERT OR IGNORE INTO feed_items (
              topic_slug, source_id, source_name, external_id, kind, tier,
              title, hook_title, url, thumbnail_url, language, tags,
              summary_bullets, slides, raw_excerpt, relevance_score, read_time_min, published_at, ai_enriched
            ) VALUES (?, NULL, ?, ?, 'blog', 'fresh', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
          )
          .run(
            draft.topicSlug,
            draft.sourceName,
            draft.externalId,
            draft.title,
            draft.hookTitle,
            draft.url,
            draft.thumbnailUrl ?? null,
            draft.language,
            JSON.stringify(draft.tags),
            JSON.stringify(draft.summaryBullets),
            JSON.stringify(draft.slides),
            draft.rawExcerpt,
            draft.relevanceScore,
            draft.readTimeMin,
            draft.publishedAt
          );

        const itemRow = db
          .prepare(`SELECT * FROM feed_items WHERE external_id = ?`)
          .get(draft.externalId) as Record<string, unknown>;

        if (Number(res.changes) > 0 && isLlmConfigured()) {
          const enriched = await enrichItemWithLlm({
            title: draft.title,
            sourceName: draft.sourceName,
            kind: "blog",
            language: draft.language,
            contentText: draft.rawExcerpt,
            existingTags: draft.tags,
          });
          if (enriched) {
            db.prepare(
              `UPDATE feed_items
               SET hook_title = ?, summary_bullets = ?, slides = ?, quiz = ?, tags = ?, ai_enriched = 1
               WHERE id = ?`
            ).run(
              enriched.hookTitle,
              JSON.stringify(enriched.summaryBullets),
              JSON.stringify([]),
              enriched.quiz ? JSON.stringify(enriched.quiz) : null,
              JSON.stringify(enriched.tags),
              Number(itemRow.id)
            );
          }
        }

        const freshRow = db
          .prepare(`SELECT * FROM feed_items WHERE id = ?`)
          .get(Number(itemRow.id)) as Record<string, unknown>;

        logger.info("source.article_added", `단일 글 카드 추가: ${draft.title.slice(0, 60)}`, {
          topicSlug: input.topicSlug,
          url: input.url,
          added: Number(res.changes) > 0,
        });

        return NextResponse.json(
          { item: mapFeedItemRow(freshRow), added: Number(res.changes) > 0 },
          { status: 201 }
        );
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : "글을 불러오지 못했습니다." },
          { status: 400 }
        );
      }
    }

    try {
      let finalUrl = input.url;
      let finalName = input.name?.trim() || "";
      let channelId: string | null = null;

      if (input.kind === "youtube_rss") {
        const resolved = await resolveYoutubeChannel(input.url);
        channelId = resolved.channelId;
        finalUrl = resolved.feedUrl;
        if (!finalName) finalName = resolved.name;
      } else if (input.kind === "youtube_keyword") {
        finalUrl = input.url.startsWith("keyword:") ? input.url : `keyword:${input.url}`;
        if (!finalName) finalName = input.url.replace(/^keyword:/i, "");
      } else {
        if (!/^https?:\/\//i.test(finalUrl)) {
          finalUrl = `https://${finalUrl}`;
        }
        const safeUrl = await assertPublicHttpUrl(finalUrl);
        finalUrl = safeUrl.toString();
        if (!finalName) {
          finalName = safeUrl.hostname.replace(/^www\./, "");
        }
      }

      const res = db
        .prepare(
          `INSERT INTO sources (topic_slug, kind, name, url, channel_id, language, category_tags)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          input.topicSlug,
          input.kind,
          finalName,
          finalUrl,
          channelId,
          input.language,
          JSON.stringify(input.categoryTags || ["트렌드"])
        );

      const sourceId = Number(res.lastInsertRowid);
      logger.info("source.added", `새 소스 등록: ${finalName}`, {
        sourceId,
        topicSlug: input.topicSlug,
        kind: input.kind,
        url: finalUrl,
      });

      const syncResult = await runSync({
        trigger: "source_add",
        topicSlug: input.topicSlug,
        sourceId,
        force: true,
      });

      const createdRow = db
        .prepare(`SELECT * FROM sources WHERE id = ?`)
        .get(sourceId) as Record<string, unknown>;

      return NextResponse.json(
        {
          source: mapSourceRow(createdRow),
          itemsAdded: syncResult.run?.itemsAdded ?? 0,
        },
        { status: 201 }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "소스 추가 실패";
      const isDup = msg.includes("UNIQUE");
      return NextResponse.json(
        { error: isDup ? "이미 등록된 소스입니다." : msg },
        { status: isDup ? 409 : 400 }
      );
    }
  });
}
