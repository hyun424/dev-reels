import { NextResponse, type NextRequest } from "next/server";
import { getClientIp } from "./logger";

interface BucketEntry {
  timestamps: number[];
}

declare global {
  var __devReelsRateLimitStore: Map<string, BucketEntry> | undefined;
  var __devReelsRateLimitLastPrune: number | undefined;
}

function getStore(): Map<string, BucketEntry> {
  if (!globalThis.__devReelsRateLimitStore) {
    globalThis.__devReelsRateLimitStore = new Map();
    globalThis.__devReelsRateLimitLastPrune = Date.now();
  }
  return globalThis.__devReelsRateLimitStore;
}

function pruneStore(now: number, maxWindowMs: number) {
  const last = globalThis.__devReelsRateLimitLastPrune ?? 0;
  if (now - last < 60_000) return;
  globalThis.__devReelsRateLimitLastPrune = now;
  const store = getStore();
  for (const [k, entry] of store.entries()) {
    const fresh = entry.timestamps.filter((t) => now - t < maxWindowMs);
    if (fresh.length === 0) store.delete(k);
    else entry.timestamps = fresh;
  }
}

export function checkRateLimit(
  req: NextRequest,
  bucket: string,
  limit: number,
  windowMs: number
): NextResponse | null {
  const now = Date.now();
  pruneStore(now, Math.max(windowMs, 300_000));

  const ip = getClientIp(req);
  const key = `${bucket}:${ip}`;
  const store = getStore();
  const entry = store.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((t) => now - t < windowMs);

  if (entry.timestamps.length >= limit) {
    const retryAfterSec = Math.max(
      1,
      Math.ceil((windowMs - (now - entry.timestamps[0])) / 1000)
    );
    return NextResponse.json(
      { error: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      {
        status: 429,
        headers: { "Retry-After": String(retryAfterSec) },
      }
    );
  }

  entry.timestamps.push(now);
  store.set(key, entry);
  return null;
}
