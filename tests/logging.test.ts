import { NextResponse } from "next/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { runSync, syncLogLevel } from "@/lib/collector/sync";
import { getDb } from "@/lib/db";
import { withApiLogging } from "@/lib/logger";
import { request, useTempDb } from "./helpers";

let cleanup: () => void;
beforeEach(() => {
  cleanup = useTempDb();
  vi.stubEnv("LOG_LEVEL", "info");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const savedLogs = () => getDb().prepare("SELECT level, event FROM app_logs ORDER BY id").all().map((r) => ({ ...r }));

test("normal feed reads are not logged, slow ones and failures are", async () => {
  const call = (status: number) =>
    withApiLogging(request("/api/feed"), "api.feed", async () => NextResponse.json({}, { status }));
  const stdout = vi.spyOn(console, "log");
  await call(200);
  expect(stdout).not.toHaveBeenCalled();
  expect(savedLogs()).toEqual([]);

  const now = vi.spyOn(Date, "now").mockReturnValueOnce(0).mockReturnValueOnce(900);
  await call(200);
  now.mockRestore();
  await call(400);
  expect(savedLogs()).toEqual([
    { level: "info", event: "api.feed" },
    { level: "warn", event: "api.feed" },
  ]);
});

test("log level follows how many sources failed", () => {
  expect([syncLogLevel(0, 0), syncLogLevel(1, 10), syncLogLevel(5, 10), syncLogLevel(10, 10)]).toEqual([
    "info",
    "info",
    "warn",
    "error",
  ]);
});

test("a sync where every source fails is recorded as an error", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  const { id } = getDb().prepare("SELECT id FROM sources WHERE kind = 'rss_blog' LIMIT 1").get() as { id: number };
  const { run } = await runSync({ trigger: "cron", sourceId: id, force: true });
  expect(run).toMatchObject({ status: "error", errorMessage: "모든 소스 수집 실패" });
  expect(savedLogs()).toContainEqual({ level: "error", event: "sync.complete" });
  expect((await (await health()).json()).sync).toEqual({ lastSuccessAt: null, failedLast24h: 1 });
});
