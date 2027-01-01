import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { getLatestSyncRun, isSyncRunning, runSync } from "@/lib/collector/sync";
import { getDb, mapSyncRunRow } from "@/lib/db";
import { withApiLogging } from "@/lib/logger";
import type { SourceKind } from "@/lib/types";

export async function GET(req: NextRequest) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const db = getDb();
  const topicSlug = req.nextUrl.searchParams.get("topic") || undefined;
  const recentRows = db
    .prepare(`SELECT * FROM sync_runs ORDER BY id DESC LIMIT 10`)
    .all() as Record<string, unknown>[];

  return NextResponse.json({
    isSyncing: isSyncRunning(),
    latest: getLatestSyncRun(topicSlug),
    history: recentRows.map(mapSyncRunRow),
  });
}

export async function POST(req: NextRequest) {
  return withApiLogging(req, "api.sync", async () => {
    const authError = requireAdminAuth(req);
    if (authError) return authError;

    let body: {
      topicSlug?: string;
      sourceId?: number;
      sourceKinds?: SourceKind[];
      tier?: "all" | "trends" | "youtube" | "blogs";
      backfill?: boolean;
      force?: boolean;
      async?: boolean;
    } = {};
    try {
      body = (await req.json()) as typeof body;
    } catch {
      // empty body allowed
    }

    const trigger = body.async ? "auto_refresh" : "manual";
    const result = await runSync({
      trigger,
      topicSlug: body.topicSlug,
      sourceId: body.sourceId,
      sourceKinds: body.sourceKinds,
      tier: body.tier,
      backfill: body.backfill,
      force: body.force,
    });

    return NextResponse.json(result);
  });
}
