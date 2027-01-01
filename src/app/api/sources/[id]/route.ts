import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminAuth } from "@/lib/auth";
import { getDb, mapSourceRow } from "@/lib/db";

const PatchSchema = z.object({
  enabled: z.boolean().optional(),
  name: z.string().trim().min(1).max(80).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const sourceId = Number(id);
  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    return NextResponse.json({ error: "Invalid source id" }, { status: 400 });
  }

  let body: z.infer<typeof PatchSchema>;
  try {
    body = PatchSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const db = getDb();
  if (body.enabled !== undefined) {
    db.prepare(`UPDATE sources SET enabled = ? WHERE id = ?`).run(
      body.enabled ? 1 : 0,
      sourceId
    );
  }
  if (body.name !== undefined) {
    db.prepare(`UPDATE sources SET name = ? WHERE id = ?`).run(body.name, sourceId);
  }

  const row = db
    .prepare(`SELECT * FROM sources WHERE id = ?`)
    .get(sourceId) as Record<string, unknown> | undefined;
  if (!row) {
    return NextResponse.json({ error: "Source not found" }, { status: 404 });
  }

  return NextResponse.json({ source: mapSourceRow(row) });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const { id } = await context.params;
  const sourceId = Number(id);
  if (!Number.isInteger(sourceId) || sourceId <= 0) {
    return NextResponse.json({ error: "Invalid source id" }, { status: 400 });
  }

  const db = getDb();
  db.prepare(
    `INSERT OR IGNORE INTO deleted_default_sources (topic_slug, url)
     SELECT topic_slug, url FROM sources WHERE id = ?`
  ).run(sourceId);
  db.prepare(`DELETE FROM sources WHERE id = ?`).run(sourceId);
  return NextResponse.json({ ok: true });
}
