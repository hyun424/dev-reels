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
} from "./heuristics";
import type { CardSlide, ItemTier, SourceRecord } from "../types";
import { assertPublicHttpUrl } from "../url-safety";

const MAX_ARTICLE_BYTES = 2 * 1024 * 1024; // 2 MB cap against oversized payloads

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
  timeout: 10000,
  headers: {
    "User-Agent": "Mozilla/5.0 (compatible; DevReelsBot/1.0; +https://github.com/dev-reels)",
    Accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
  },
  customFields: {
    item: [
      ["content:encoded", "contentEncoded"],
      ["media:thumbnail", "mediaThumbnail"],
    ],
  },
});

async function safeFetchPublicHtml(initialUrl: string): Promise<string | null> {
  let currentUrl = initialUrl;

  // Manually follow up to 3 redirects, re-validating every hop against SSRF (private/loopback/Tailscale IPs)
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHttpUrl(currentUrl);
    const res = await fetch(currentUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(7000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return null;
      currentUrl = new URL(location, currentUrl).toString();
      continue;
    }

    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html")) return null;

    const declaredLen = Number(res.headers.get("content-length") || "0");
    if (declaredLen > MAX_ARTICLE_BYTES) return null;

    if (!res.body) return null;
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_ARTICLE_BYTES) {
          await reader.cancel();
          return null;
        }
        chunks.push(value);
      }
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder("utf-8", { fatal: false }).decode(merged);
  }

  return null;
}

export async function extractReadableArticle(url: string): Promise<{
  title?: string;
  textContent: string;
  excerpt: string;
  imageUrl: string | null;
} | null> {
  try {
    const html = await safeFetchPublicHtml(url);
    if (!html) return null;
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
  const feed = await rssParser.parseURL(source.url);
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

    const publishedAt = entry.isoDate || entry.pubDate || null;
    const normalizedPub = publishedAt ? new Date(publishedAt).toISOString() : null;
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
