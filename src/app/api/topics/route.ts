import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/auth";
import { getDb, mapTopicRow } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";

const CreateTopicSchema = z.object({
  name: z.string().trim().min(1).max(30),
  slug: z.string().trim().min(1).max(30).optional(),
  icon: z.string().trim().max(8).optional(),
  description: z.string().trim().max(140).optional(),
});

export async function GET(req: NextRequest) {
  const limited = checkRateLimit(req, "topics_get", 60, 60_000);
  if (limited) return limited;

  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM topics ORDER BY sort_order ASC, id ASC`)
    .all() as Record<string, unknown>[];
  return NextResponse.json({ topics: rows.map(mapTopicRow) });
}

export async function POST(req: NextRequest) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  try {
    const data = CreateTopicSchema.parse(await req.json());
    const rawSlug = (data.slug || data.name)
      .toLowerCase()
      .replace(/[^a-z0-9가-힣_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const slug = rawSlug || `topic-${Date.now()}`;

    const db = getDb();
    const maxOrder = db
      .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS m FROM topics`)
      .get() as { m: number };

    db.prepare(
      `INSERT INTO topics (slug, name, icon, description, sort_order) VALUES (?, ?, ?, ?, ?)`
    ).run(slug, data.name, data.icon || "", data.description || "", Number(maxOrder.m) + 1);

    const created = db
      .prepare(`SELECT * FROM topics WHERE slug = ?`)
      .get(slug) as Record<string, unknown>;

    return NextResponse.json({ topic: mapTopicRow(created) }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to create topic";
    const status = msg.includes("UNIQUE") ? 409 : 400;
    return NextResponse.json(
      { error: status === 409 ? "이미 같은 이름의 주제가 있습니다." : msg },
      { status }
    );
  }
}
