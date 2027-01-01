import { afterEach, beforeEach, expect, test } from "vitest";
import { POST } from "@/app/api/feed/route";
import { getMixedReelsFeed } from "@/lib/feed";
import { MAX_SEEN_IDS } from "@/lib/types";
import { createDefaultUserState, getSeenIdsArray } from "@/lib/user-state";
import { addVideos, request, useTempDb } from "./helpers";

let cleanup: () => void;
beforeEach(() => {
  cleanup = useTempDb();
  globalThis.__devReelsRateLimitStore = undefined;
});
afterEach(() => cleanup());

test("low-ranked videos are reachable after the top ones were shown", () => {
  const ids = addVideos(1500, (i) => (i < 1400 ? 9 : 1));
  const { items } = getMixedReelsFeed({ topicSlug: "dev", kindFilter: "youtube", limit: 14, excludeIds: ids.slice(0, 1400) });
  expect(items).toHaveLength(14);
  expect(items.every((it) => ids.indexOf(it.id) >= 1400)).toBe(true);
});

test("picked cards carry their full content", () => {
  addVideos(20, () => 5);
  const { items } = getMixedReelsFeed({ topicSlug: "dev", kindFilter: "youtube", limit: 5 });
  expect(items.map((it) => it.rawExcerpt)).toEqual(Array(5).fill("full text"));
});

test("already seen cards come back labelled as a repeat", () => {
  const ids = addVideos(6, () => 5);
  const { items, recycled } = getMixedReelsFeed({ topicSlug: "dev", kindFilter: "youtube", limit: 5, seenIds: ids });
  expect(recycled).toBe(true);
  expect(items[0]).toMatchObject({ isReminder: true, reminderLabel: "다시 보기" });
});

test("the feed keeps working after more than 500 cards in one sitting", async () => {
  const ids = addVideos(700, () => 5);
  const res = await POST(request("/api/feed", { method: "POST", body: { kind: "youtube", excludeIds: ids.slice(0, 600) } }));
  expect(res.status).toBe(200);
  expect((await res.json()).items.length).toBeGreaterThan(0);
});

test("seen list sends the most recent entries within the API limit", () => {
  const seen = Object.fromEntries(Array.from({ length: 1200 }, (_, i) => [String(i + 1), i]));
  const ids = getSeenIdsArray({ ...createDefaultUserState(), seen });
  expect(ids).toHaveLength(MAX_SEEN_IDS);
  expect(ids[0]).toBe(1200);
});
