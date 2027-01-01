import { afterEach, expect, test, vi } from "vitest";
import { collectRssBlogSource, extractReadableArticle } from "@/lib/collector/rss";
import type { SourceRecord } from "@/lib/types";

// An IP address in the URL skips DNS, so these tests never touch the network.
const FEED = "https://93.184.216.34/feed";
const source = { id: 1, topicSlug: "dev", name: "blog", url: FEED, language: "ko", categoryTags: [] } as unknown as SourceRecord;
const body = "쿠버네티스 운영 경험을 정리한 글입니다. ".repeat(30);
const item = (n: number, date: string) =>
  `<item><title>Kubernetes 운영 ${n}</title><link>https://93.184.216.34/${n}</link><pubDate>${date}</pubDate><description>${body}</description></item>`;
const rss = (...items: string[]) => `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.join("")}</channel></rss>`;

function mockFetch(routes: Record<string, () => Response>) {
  const mock = vi.fn(async (url: string) => routes[url]?.() ?? new Response("", { status: 404 }));
  vi.stubGlobal("fetch", mock);
  return mock;
}
afterEach(() => vi.unstubAllGlobals());

test("one unreadable date does not drop the other posts", async () => {
  mockFetch({ [FEED]: () => new Response(rss(item(1, "Thu, 31 Dec 2026 10:00:00 GMT"), item(2, "2026년 12월 30일"))) });
  const drafts = await collectRssBlogSource(source, new Set());
  expect(drafts.map((d) => d.publishedAt)).toEqual(["2026-12-31T10:00:00.000Z", null]);
});

test("a feed that redirects into the private network is refused before it is requested", async () => {
  const mock = mockFetch({ [FEED]: () => new Response(null, { status: 302, headers: { location: "http://192.168.0.1:8006/" } }) });
  await expect(collectRssBlogSource(source, new Set())).rejects.toThrow("사설");
  expect(mock).toHaveBeenCalledTimes(1);
});

test("a public redirect is followed", async () => {
  mockFetch({
    [FEED]: () => new Response(null, { status: 301, headers: { location: "/new" } }),
    "https://93.184.216.34/new": () => new Response(rss(item(1, "Thu, 31 Dec 2026 10:00:00 GMT"))),
  });
  expect(await collectRssBlogSource(source, new Set())).toHaveLength(1);
});

test("a feed in another charset is decoded", async () => {
  const xml = Buffer.concat([
    Buffer.from('<?xml version="1.0" encoding="euc-kr"?><rss version="2.0"><channel><item><title>Docker '),
    Buffer.from([0xc7, 0xd1, 0xb1, 0xdb]), // "한글" in EUC-KR
    Buffer.from(`</title><link>https://93.184.216.34/k</link><description>${"docker ".repeat(80)}</description></item></channel></rss>`),
  ]);
  mockFetch({ [FEED]: () => new Response(xml) });
  expect((await collectRssBlogSource(source, new Set()))[0].title).toBe("Docker 한글");
});

test("article text and image are extracted from a page", async () => {
  const page = `<html><head><title>글</title><meta property="og:image" content="https://cdn.example/a.png"></head><body><article><h1>글</h1><p>${body}</p><p>${body}</p></article></body></html>`;
  mockFetch({ "https://93.184.216.34/a": () => new Response(page, { headers: { "content-type": "text/html" } }) });
  const article = await extractReadableArticle("https://93.184.216.34/a");
  expect(article?.textContent).toContain("쿠버네티스 운영 경험");
  expect(article?.imageUrl).toBe("https://cdn.example/a.png");
});
