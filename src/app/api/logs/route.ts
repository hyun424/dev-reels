import { NextResponse, type NextRequest } from "next/server";
import { requireAdminAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { logger, queryAppLogs } from "@/lib/logger";
import type { LogLevel } from "@/lib/types";

export async function GET(req: NextRequest) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const sp = req.nextUrl.searchParams;
  const rawLevel = (sp.get("level") || "all").toLowerCase();
  const level: "all" | LogLevel =
    rawLevel === "debug" ||
    rawLevel === "info" ||
    rawLevel === "warn" ||
    rawLevel === "error"
      ? rawLevel
      : "all";
  const event = sp.get("event") || undefined;
  const limit = Number(sp.get("limit") || "80");

  const logs = queryAppLogs({ level, event, limit });
  return NextResponse.json({
    logs,
    logFile: process.env.LOG_FILE || null,
    logLevel: process.env.LOG_LEVEL || "info",
    logFormat: process.env.LOG_FORMAT || "json",
  });
}

export async function DELETE(req: NextRequest) {
  const authError = requireAdminAuth(req);
  if (authError) return authError;

  const db = getDb();
  db.prepare(`DELETE FROM app_logs`).run();
  logger.info("logs.cleared", "앱 로그 버퍼를 초기화했습니다");
  return NextResponse.json({ ok: true });
}
