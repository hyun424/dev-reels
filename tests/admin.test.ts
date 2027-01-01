import { afterEach, beforeEach, expect, test } from "vitest";
import { POST as login } from "@/app/api/auth/route";
import { GET as getLogs } from "@/app/api/logs/route";
import { DELETE as removeSource } from "@/app/api/sources/[id]/route";
import { createAdminToken } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { DEFAULT_SOURCES } from "@/lib/seed";
import { closeDb, request, useTempDb } from "./helpers";

let cleanup: () => void;
beforeEach(() => {
  cleanup = useTempDb();
  globalThis.__devReelsRateLimitStore = undefined;
});
afterEach(() => cleanup());

const withKey = (key: string, ip = "1.1.1.1") =>
  getLogs(request("/api/logs", { headers: { "x-admin-key": key, "cf-connecting-ip": ip } }));
const tryLogin = (secret: string, ip: string) =>
  login(request("/api/auth", { method: "POST", body: { secret }, headers: { "cf-connecting-ip": ip } }));

test("the right secret works as a header and as a login", async () => {
  expect((await withKey("correct-secret")).status).toBe(200);
  expect((await tryLogin("correct-secret", "1.1.1.1")).status).toBe(200);
});

test("guessing through the header is blocked, and login from that address too", async () => {
  for (let i = 0; i < 10; i++) await withKey(`wrong-${i}`);
  expect((await withKey("correct-secret")).status).toBe(401);
  expect((await tryLogin("correct-secret", "1.1.1.1")).status).toBe(429);
  expect((await withKey("correct-secret", "2.2.2.2")).status).toBe(200);
});

test("changing the address does not allow endless guesses, and signed-in admins keep access", async () => {
  for (let i = 0; i < 50; i++) await tryLogin("wrong", `10.0.0.${i}`);
  expect((await tryLogin("correct-secret", "3.3.3.3")).status).toBe(429);
  const signedIn = await getLogs(request("/api/logs", { headers: { cookie: `dev_reels_admin=${createAdminToken()}` } }));
  expect(signedIn.status).toBe(200);
});

test("a removed built-in source stays removed after a restart", async () => {
  const target = DEFAULT_SOURCES[0];
  const find = () => getDb().prepare("SELECT id FROM sources WHERE topic_slug = ? AND url = ?").get(target.topicSlug, target.url) as { id: number } | undefined;
  const count = () => (getDb().prepare("SELECT COUNT(*) AS n FROM sources").get() as { n: number }).n;
  const before = count();
  const id = String(find()!.id);
  await removeSource(request(`/api/sources/${id}`, { method: "DELETE", headers: { "x-admin-key": "correct-secret" } }), { params: Promise.resolve({ id }) });
  closeDb();
  expect(find()).toBeUndefined();
  expect(count()).toBe(before - 1);
});
