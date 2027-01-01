import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import Parser from "rss-parser";
import {
  buildHeuristicSummary,
  classifyTagsAndScore,
  computeTier,
  estimateReadTime,
  isNoiseTitle,
  stripHtml,
  toIsoDate,
} from "./heuristics";
import type { CardSlide, ItemTier, SourceRecord } from "../types";
import { assertPublicHttpUrl } from "../url-safety";

const MAX_ARTICLE_BYTES = 2 * 1024 * 1024; // 2 MB cap against oversized payloads
const MAX_FEED_BYTES = 15 * 1024 * 1024; // full-content feeds can be several MB
const FEED_HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; DevReelsBot/1.0; +https://github.com/hyun424/dev-reels)",
  Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
};
const ARTICLE_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml",
};

export interface CollectedItemDraft {
  topicSlug: string;
  sourceId: number | null;
  sourceName: string;
  externalId: string;
  kind: "blog" | "youtube";
  tier: ItemTier;
  title: string;
  hookTitle: string;
  url: string;
  videoId?: string | null;
  isShort?: boolean;
  durationSec?: number | null;
  thumbnailUrl?: string | null;
  language: "ko" | "en";
  tags: string[];
  summaryBullets: string[];
  slides: CardSlide[];
  rawExcerpt: string;
  relevanceScore: number;
  readTimeMin: number | null;
  publishedAt: string | null;
}

const rssParser = new Parser({
  customFields: {
    item: [
      ["content:encoded", "contentEncoded"],
      ["media:thumbnail", "mediaThumbnail"],
    ],
  },
});

/**
 * Fetches a public URL. Redirects are followed by hand so every hop is checked against
 * private, loopback and Tailscale addresses before it is requested.
 */
async function fetchPublic(
  initialUrl: string,
  options: { headers: Record<string, string>; timeoutMs: number; maxBytes: number }
): Promise<{ contentType: string; body: Uint8Array }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= 5; hop++) {
    await assertPublicHttpUrl(currentUrl);
    const res = await fetch(currentUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(options.timeoutMs),
      headers: options.headers,
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      await res.body?.cancel();
      if (!location) throw new Error(`Status code ${res.status}`);
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }
    if (!res.ok || !res.body) {
      await res.body?.cancel();
      throw new Error(`Status code ${res.status}`);
    }

    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = res.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > options.maxBytes) {
        await reader.cancel();
        throw new Error("응답이 너무 큽니다.");
      }
      chunks.push(value);
    }
    return { contentType: res.headers.get("content-type") || "", body: Buffer.concat(chunks) };
  }
  throw new Error("리다이렉트가 너무 많습니다.");
}

async function fetchFeedXml(url: string): Promise<string> {
  const { contentType, body } = await fetchPublic(url, {
    headers: FEED_HEADERS,
    timeoutMs: 10_000,
    maxBytes: MAX_FEED_BYTES,
  });
  const prolog = new TextDecoder("latin1").decode(body.subarray(0, 200));
  const charset =
    contentType.match(/charset=["']?([\w-]+)/i)?.[1] ||
    prolog.match(/encoding=["']([\w-]+)["']/i)?.[1] ||
    "utf-8";
  return new TextDecoder(charset).decode(body);
}

export async function extractReadableArticle(url: string): Promise<{
  title?: string;
  textContent: string;
  excerpt: string;
  imageUrl: string | null;
} | null> {
  try {
    const page = await fetchPublic(url, {
      headers: ARTICLE_HEADERS,
      timeoutMs: 7000,
      maxBytes: MAX_ARTICLE_BYTES,
    });
    if (!page.contentType.includes("text/html")) return null;
    const html = new TextDecoder("utf-8").decode(page.body);
    const { document } = parseHTML(html);

    const ogImage =
      document
        .querySelector('meta[property="og:image"]')
        ?.getAttribute("content") ||
      document
        .querySelector('meta[name="twitter:image"]')
        ?.getAttribute("content") ||
      null;

    // Set documentURI-like base if possible
    const reader = new Readability(document as unknown as Document);
    const article = reader.parse();

    if (!article || !article.textContent) {
      return null;
    }

    const clean = article.textContent.replace(/\s+/g, " ").trim();
    return {
      title: article.title || undefined,
      textContent: clean.slice(0, 6000),
      excerpt: (article.excerpt || clean.slice(0, 600)).trim(),
      imageUrl: ogImage && ogImage.startsWith("http") ? ogImage : null,
    };
  } catch {
    return null;
  }
}

export async function collectRssBlogSource(
  source: SourceRecord,
  existingExternalIds: Set<string>,
  maxItems = 15
): Promise<CollectedItemDraft[]> {
  const feed = await rssParser.parseString(await fetchFeedXml(source.url));
  const items = (feed.items || []).slice(0, maxItems);
  const drafts: CollectedItemDraft[] = [];

  let fullFetchCount = 0;

  for (const entry of items) {
    const link = (entry.link || entry.guid || "").trim();
    const title = (entry.title || "").replace(/\s+/g, " ").trim();
    if (!link || !title || !link.startsWith("http")) continue;
    if (isNoiseTitle(title)) continue;

    const externalId = `blog:${link}`;
    if (existingExternalIds.has(externalId)) continue;

    const rawRecord = entry as unknown as Record<string, unknown>;
    const encodedHtml =
      typeof rawRecord.contentEncoded === "string"
        ? rawRecord.contentEncoded
        : entry.content || entry.contentSnippet || entry.summary || "";

    let fullText = stripHtml(String(encodedHtml));
    let imageUrl: string | null = null;

    // Extract first image from HTML if available
    const imgMatch = String(encodedHtml).match(/<img[^>]+src=["'](https?:\/\/[^"']+)["']/i);
    if (imgMatch) {
      imageUrl = imgMatch[1];
    }

    // If RSS only has a short snippet, politely fetch full readable text for up to 5 new items per source
    if (fullText.length < 380 && fullFetchCount < 5) {
      fullFetchCount++;
      const extracted = await extractReadableArticle(link);
      if (extracted) {
        if (extracted.textContent.length > fullText.length) {
          fullText = extracted.textContent;
        }
        if (!imageUrl && extracted.imageUrl) {
          imageUrl = extracted.imageUrl;
        }
      }
    }

    const normalizedPub = toIsoDate(entry.isoDate || entry.pubDate);
    const { tags, relevanceScore } = classifyTagsAndScore(
      title,
      fullText,
      source.categoryTags
    );
    const { hookTitle, summaryBullets, slides } = buildHeuristicSummary(
      title,
      fullText,
      source.language,
      "blog"
    );

    drafts.push({
      topicSlug: source.topicSlug,
      sourceId: source.id,
      sourceName: source.name,
      externalId,
      kind: "blog",
      tier: computeTier(normalizedPub),
      title,
      hookTitle,
      url: link,
      thumbnailUrl: imageUrl,
      language: source.language,
      tags,
      summaryBullets,
      slides,
      rawExcerpt: fullText.slice(0, 3500),
      relevanceScore,
      readTimeMin: estimateReadTime(fullText),
      publishedAt: normalizedPub,
    });
  }

  return drafts;
}

export async function collectSingleArticleUrl(
  url: string,
  topicSlug: string
): Promise<CollectedItemDraft> {
  const extracted = await extractReadableArticle(url);
  const hostname = new URL(url).hostname.replace(/^www\./, "");
  const title = extracted?.title || hostname;
  const fullText = extracted?.textContent || extracted?.excerpt || "";
  const isKorean = /[가-힣]/.test(`${title} ${fullText.slice(0, 300)}`);
  const language: "ko" | "en" = isKorean ? "ko" : "en";

  const { tags, relevanceScore } = classifyTagsAndScore(title, fullText, ["내 자료"]);
  const { hookTitle, summaryBullets, slides } = buildHeuristicSummary(
    title,
    fullText,
    language,
    "blog"
  );

  return {
    topicSlug,
    sourceId: null,
    sourceName: hostname,
    externalId: `blog:${url}`,
    kind: "blog",
    tier: "fresh",
    title,
    hookTitle,
    url,
    thumbnailUrl: extracted?.imageUrl ?? null,
    language,
    tags,
    summaryBullets,
    slides,
    rawExcerpt: fullText.slice(0, 3500),
    relevanceScore: Math.max(relevanceScore, 8.5),
    readTimeMin: estimateReadTime(fullText),
    publishedAt: new Date().toISOString(),
  };
}
