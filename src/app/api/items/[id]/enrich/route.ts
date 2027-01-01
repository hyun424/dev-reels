import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { enrichItemWithLlm, isLlmConfigured } from "@/lib/collector/llm";
import { getDb, mapFeedItemRow, safeJsonParse } from "@/lib/db";
import { withApiLogging } from "@/lib/logger";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withApiLogging(req, "api.enrich", async () => {
    const authError = requireAdminAuth(req);
    if (authError) return authError;

    const { id } = await context.params;
    const itemId = Number(id);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      return NextResponse.json({ error: "Invalid item id" }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare(`SELECT * FROM feed_items WHERE id = ?`)
      .get(itemId) as Record<string, unknown> | undefined;

    if (!row) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const force = req.nextUrl.searchParams.get("force") === "1";
    if (Boolean(row.ai_enriched) && !force) {
      return NextResponse.json({ item: mapFeedItemRow(row), cached: true });
    }

    if (!isLlmConfigured()) {
      return NextResponse.json(
        {
          error:
            "LLM API 키가 설정되지 않았습니다 (.env.local에 GEMINI_API_KEY, OPENAI_API_KEY 또는 ANTHROPIC_API_KEY를 추가하세요).",
          item: mapFeedItemRow(row),
        },
        { status: 400 }
      );
    }

    const kind = String(row.kind) as "youtube" | "blog" | "cs_classic";
    const enriched = await enrichItemWithLlm({
      title: String(row.title),
      sourceName: String(row.source_name),
      kind,
      language: row.language === "en" ? "en" : "ko",
      contentText: String(row.raw_excerpt || row.title),
      existingTags: safeJsonParse<string[]>(row.tags, []),
    });

    if (!enriched) {
      return NextResponse.json(
        { error: "AI 요약 생성에 실패했습니다. API 키와 모델을 확인해 주세요." },
        { status: 502 }
      );
    }

    // Copyright safe-line: blog cards stay as concise 1-card summary + original link (never multi-slide copy)
    const slidesToSave = kind === "blog" ? [] : enriched.slides;

    db.prepare(
      `UPDATE feed_items
       SET hook_title = ?,
           summary_bullets = ?,
           slides = ?,
           quiz = ?,
           tags = ?,
           relevance_score = ?,
           ai_enriched = 1
       WHERE id = ?`
    ).run(
      enriched.hookTitle,
      JSON.stringify(enriched.summaryBullets),
      JSON.stringify(slidesToSave),
      enriched.quiz ? JSON.stringify(enriched.quiz) : null,
      JSON.stringify(enriched.tags),
      enriched.relevanceScore,
      itemId
    );

    const updated = db
      .prepare(`SELECT * FROM feed_items WHERE id = ?`)
      .get(itemId) as Record<string, unknown>;

    return NextResponse.json({ item: mapFeedItemRow(updated), cached: false });
  });
}
