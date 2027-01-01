import {
  buildHeuristicSummary,
  classifyTagsAndScore,
  computeTier,
  estimateReadTime,
  isNoiseTitle,
} from "./heuristics";
import { extractReadableArticle, type CollectedItemDraft } from "./rss";
import type { SourceRecord } from "../types";

interface HnItem {
  id: number;
  type?: string;
  title?: string;
  url?: string;
  score?: number;
  time?: number;
  descendants?: number;
}

export async function collectHackerNewsSource(
  source: SourceRecord,
  existingExternalIds: Set<string>,
  maxItems = 12
): Promise<CollectedItemDraft[]> {
  const res = await fetch(
    source.url || "https://hacker-news.firebaseio.com/v0/topstories.json",
    { signal: AbortSignal.timeout(8000) }
  );
  if (!res.ok) {
    throw new Error(`Hacker News API error: ${res.status}`);
  }

  const ids = (await res.json()) as number[];
  const slice = ids.slice(0, 35);

  const stories = await Promise.all(
    slice.map(async (id) => {
      try {
        const r = await fetch(
          `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
          { signal: AbortSignal.timeout(5000) }
        );
        if (!r.ok) return null;
        return (await r.json()) as HnItem;
      } catch {
        return null;
      }
    })
  );

  const drafts: CollectedItemDraft[] = [];
  let fetchedBodyCount = 0;

  for (const story of stories) {
    if (drafts.length >= maxItems) break;
    if (!story || story.type !== "story" || !story.title || !story.url) continue;
    if ((story.score ?? 0) < 70) continue;
    if (isNoiseTitle(story.title)) continue;
    // Skip PDFs or video links in HN blog stream
    if (/\.(pdf|zip|tar\.gz)$/i.test(story.url)) continue;

    const externalId = `blog:${story.url}`;
    if (existingExternalIds.has(externalId)) continue;

    let bodyText = `Hacker News 인기 글 (${story.score} points, 댓글 ${story.descendants ?? 0}개). ${story.title}`;
    let imageUrl: string | null = null;

    if (fetchedBodyCount < 5) {
      fetchedBodyCount++;
      const extracted = await extractReadableArticle(story.url);
      if (extracted && extracted.textContent.length > 120) {
        bodyText = extracted.textContent;
        imageUrl = extracted.imageUrl;
      }
    }

    const publishedAt = story.time
      ? new Date(story.time * 1000).toISOString()
      : new Date().toISOString();

    const { tags, relevanceScore } = classifyTagsAndScore(
      story.title,
      bodyText,
      source.categoryTags
    );
    // Keep only tech-relevant stories
    if (relevanceScore < 6.0 && (story.score ?? 0) < 200) continue;

    const { hookTitle, summaryBullets, slides } = buildHeuristicSummary(
      story.title,
      bodyText,
      "en",
      "blog"
    );

    const hostname = (() => {
      try {
        return new URL(story.url).hostname.replace(/^www\./, "");
      } catch {
        return "Hacker News";
      }
    })();

    drafts.push({
      topicSlug: source.topicSlug,
      sourceId: source.id,
      sourceName: `HN · ${hostname}`,
      externalId,
      kind: "blog",
      tier: computeTier(publishedAt),
      title: story.title,
      hookTitle,
      url: story.url,
      thumbnailUrl: imageUrl,
      language: "en",
      tags,
      summaryBullets,
      slides,
      rawExcerpt: bodyText.slice(0, 3500),
      relevanceScore: Math.min(9.8, relevanceScore + ((story.score ?? 0) > 300 ? 0.5 : 0)),
      readTimeMin: estimateReadTime(bodyText),
      publishedAt,
    });
  }

  return drafts;
}
