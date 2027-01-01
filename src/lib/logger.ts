import fs from "node:fs";
import path from "node:path";
import type { NextRequest, NextResponse } from "next/server";
import { getDb, safeJsonParse } from "./db";
import type { AppLogRecord, LogLevel } from "./types";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const MAX_LOG_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
const MAX_ROTATED_FILES = 3; // total max ~15 MB on disk
const MAX_DB_LOG_ROWS = 500;

let writeCountSincePrune = 0;

function getConfiguredLevel(): LogLevel {
  const raw = (process.env.LOG_LEVEL || "info").toLowerCase();
  if (raw === "debug" || raw === "info" || raw === "warn" || raw === "error") {
    return raw;
  }
  return "info";
}

function getLogFormat(): "json" | "pretty" {
  return (process.env.LOG_FORMAT || "json").toLowerCase() === "pretty"
    ? "pretty"
    : "json";
}

function resolveLogFilePath(): string | null {
  const configured = process.env.LOG_FILE?.trim();
  if (!configured) return null;
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(/* turbopackIgnore: true */ process.cwd(), configured);
}

// Strip sensitive keys defensively before logging
const REDACTED_KEY_RE = /(pin|password|secret|token|authorization|apikey|api_key|cookie)/i;

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (REDACTED_KEY_RE.test(k)) {
      clean[k] = "[REDACTED]";
    } else if (v instanceof Error) {
      clean[k] = v.message;
    } else if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

function appendToRotatingFile(line: string): void {
  const filePath = resolveLogFilePath();
  if (!filePath) return;

  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    if (fs.existsSync(/* turbopackIgnore: true */ filePath)) {
      const stat = fs.statSync(/* turbopackIgnore: true */ filePath);
      if (stat.size >= MAX_LOG_FILE_BYTES) {
        // Rotate .2 -> .3, .1 -> .2, current -> .1
        for (let i = MAX_ROTATED_FILES - 1; i >= 1; i--) {
          const src = `${filePath}.${i}`;
          const dst = `${filePath}.${i + 1}`;
          if (fs.existsSync(/* turbopackIgnore: true */ src)) {
            fs.renameSync(src, dst);
          }
        }
        fs.renameSync(filePath, `${filePath}.1`);
      }
    }
    fs.appendFileSync(filePath, `${line}\n`, "utf8");
  } catch {
    // Never crash application due to file log I/O failure
  }
}

function persistToDbRingBuffer(
  timestamp: string,
  level: LogLevel,
  event: string,
  message: string,
  meta: Record<string, unknown>
): void {
  // Skip ultra-noisy debug logs from SQLite buffer
  if (level === "debug") return;
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO app_logs (timestamp, level, event, message, meta) VALUES (?, ?, ?, ?, ?)`
    ).run(timestamp, level, event, message, JSON.stringify(meta));

    writeCountSincePrune++;
    if (writeCountSincePrune >= 25) {
      writeCountSincePrune = 0;
      db.prepare(
        `DELETE FROM app_logs
         WHERE id NOT IN (SELECT id FROM app_logs ORDER BY id DESC LIMIT ?)`
      ).run(MAX_DB_LOG_ROWS);
    }
  } catch {
    // Avoid recursive failures during DB boot
  }
}

export function log(
  level: LogLevel,
  event: string,
  message: string,
  meta?: Record<string, unknown>,
  options?: { persistDb?: boolean }
): void {
  const minLevel = getConfiguredLevel();
  if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[minLevel]) return;

  const timestamp = new Date().toISOString();
  const safeMeta = sanitizeMeta(meta);

  const entry = {
    ts: timestamp,
    level,
    service: "dev-reels",
    event,
    msg: message,
    ...safeMeta,
  };

  const jsonLine = JSON.stringify(entry);

  if (getLogFormat() === "pretty") {
    const metaStr =
      Object.keys(safeMeta).length > 0 ? ` ${JSON.stringify(safeMeta)}` : "";
    const formatted = `[${timestamp}] ${level.toUpperCase().padEnd(5)} [${event}] ${message}${metaStr}`;
    if (level === "error") console.error(formatted);
    else if (level === "warn") console.warn(formatted);
    else console.log(formatted);
  } else {
    if (level === "error") console.error(jsonLine);
    else if (level === "warn") console.warn(jsonLine);
    else console.log(jsonLine);
  }

  // Always write structured JSON to file for Grafana Alloy / Loki ingestion
  appendToRotatingFile(jsonLine);
  if (options?.persistDb !== false) {
    persistToDbRingBuffer(timestamp, level, event, message, safeMeta);
  }
}

export const logger = {
  debug: (event: string, message: string, meta?: Record<string, unknown>) =>
    log("debug", event, message, meta),
  info: (event: string, message: string, meta?: Record<string, unknown>) =>
    log("info", event, message, meta),
  warn: (event: string, message: string, meta?: Record<string, unknown>) =>
    log("warn", event, message, meta),
  error: (event: string, message: string, meta?: Record<string, unknown>) =>
    log("error", event, message, meta),
};

export function getClientIp(req: NextRequest): string {
  // Trust Cloudflare edge header first so spoofed X-Forwarded-For cannot bypass rate limits
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim().slice(0, 64);

  return "local";
}

export async function withApiLogging(
  req: NextRequest,
  event: string,
  handler: () => Promise<NextResponse>
): Promise<NextResponse> {
  const start = Date.now();
  const method = req.method;
  const pathWithQuery = `${req.nextUrl.pathname}${req.nextUrl.search}`;

  try {
    const res = await handler();
    const durationMs = Date.now() - start;
    const status = res.status;

    if (status >= 500) {
      logger.error(event, `${method} ${req.nextUrl.pathname} -> ${status}`, {
        method,
        path: pathWithQuery,
        status,
        durationMs,
        ip: getClientIp(req),
      });
    } else if (status >= 400) {
      logger.warn(event, `${method} ${req.nextUrl.pathname} -> ${status}`, {
        method,
        path: pathWithQuery,
        status,
        durationMs,
        ip: getClientIp(req),
      });
    } else {
      // Keep public read-only endpoints (api.feed) out of SQLite app_logs on normal 200s
      // so high visitor traffic never triggers SQLite write contention or evicts real alerts!
      const isPublicRead = event === "api.feed" && durationMs < 800;
      log(
        "info",
        event,
        `${method} ${req.nextUrl.pathname} -> ${status}`,
        {
          method,
          path: pathWithQuery,
          status,
          durationMs,
        },
        { persistDb: !isPublicRead }
      );
    }

    return res;
  } catch (err) {
    const durationMs = Date.now() - start;
    logger.error(event, `${method} ${req.nextUrl.pathname} unhandled error`, {
      method,
      path: pathWithQuery,
      durationMs,
      ip: getClientIp(req),
      error: err instanceof Error ? err.message : String(err),
    });
    throw err;
  }
}

export function queryAppLogs(params: {
  level?: "all" | LogLevel;
  event?: string;
  limit?: number;
}): AppLogRecord[] {
  const db = getDb();
  const limit = Math.min(200, Math.max(10, params.limit ?? 80));

  const conditions: string[] = [];
  const args: Array<string | number> = [];

  if (params.level && params.level !== "all") {
    conditions.push("level = ?");
    args.push(params.level);
  }
  if (params.event && params.event.trim()) {
    conditions.push("event LIKE ?");
    args.push(`%${params.event.trim()}%`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db
    .prepare(`SELECT * FROM app_logs ${where} ORDER BY id DESC LIMIT ?`)
    .all(...args, limit) as Record<string, unknown>[];

  return rows.map((r) => ({
    id: Number(r.id),
    timestamp: String(r.timestamp),
    level: String(r.level) as LogLevel,
    event: String(r.event),
    message: String(r.message),
    meta: safeJsonParse<Record<string, unknown>>(r.meta, {}),
  }));
}
