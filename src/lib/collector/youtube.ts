import Parser from "rss-parser";
import {
  buildHeuristicSummary,
  classifyTagsAndScore,
  computeTier,
  hasTechSignal,
  isNoiseTitle,
} from "./heuristics";
import type { CollectedItemDraft } from "./rss";
import type { SourceRecord } from "../types";

const ytRssParser = new Parser({
  timeout: 10000,
  headers: {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    Accept: "application/atom+xml,application/xml,text/xml,*/*",
  },
  customFields: {
    item: [
      ["yt:videoId", "ytVideoId"],
      ["yt:channelId", "ytChannelId"],
      ["media:group", "mediaGroup"],
    ],
  },
});

function parseClockDurationToSec(text: string): number | null {
  const parts = text.trim().split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function parseRelativeTimeToIso(text: string): string | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  const numMatch = t.match(/(\d+)/);
  if (!numMatch) return null;
  const n = Number(numMatch[1]);
  let ms = 0;
  if (/sec|초/.test(t)) ms = n * 1000;
  else if (/min|분/.test(t)) ms = n * 60 * 1000;
  else if (/hour|\bh\b|시간/.test(t) || /\d+h\s*ago/.test(t)) ms = n * 3600 * 1000;
  else if (/day|\bd\b|일/.test(t) || /\d+d\s*ago/.test(t)) ms = n * 86400 * 1000;
  else if (/week|주/.test(t) || /\d+w\s*ago/.test(t)) ms = n * 7 * 86400 * 1000;
  else if (/month|개월|달/.test(t) || /\d+mo\s*ago/.test(t)) ms = n * 30 * 86400 * 1000;
  else if (/year|년/.test(t) || /\d+y\s*ago/.test(t)) ms = n * 365 * 86400 * 1000;
  else return null;
  return new Date(Date.now() - ms).toISOString();
}

interface RawYtEntry {
  videoId: string;
  title: string;
  description: string;
  publishedAt: string | null;
  thumbnailUrl: string;
  durationSecHint?: number | null;
  isShortHint?: boolean;
}

async function fetchChannelTabFromHtml(
  channelId: string,
  tab: "videos" | "shorts",
  language: "ko" | "en"
): Promise<RawYtEntry[]> {
  const url = `https://www.youtube.com/channel/${channelId}/${tab}`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(10000),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      "Accept-Language":
        language === "ko" ? "ko-KR,ko;q=0.9,en;q=0.5" : "en-US,en;q=0.9",
    },
  });
  if (!res.ok) return [];
  const html = await res.text();
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match) return [];

  let data: Record<string, unknown>;
  try {
    data = JSON.parse(match[1]) as Record<string, unknown>;
  } catch {
    return [];
  }

  const out: RawYtEntry[] = [];
  const seen = new Set<string>();

  // Walk selected tab's richGridRenderer contents
  const contents = (
    data as {
      contents?: {
        twoColumnBrowseResultsRenderer?: {
          tabs?: Array<{
            tabRenderer?: {
              selected?: boolean;
              content?: {
                richGridRenderer?: {
                  contents?: Array<{
                    richItemRenderer?: { content?: Record<string, unknown> };
                  }>;
                };
              };
            };
          }>;
        };
      };
    }
  ).contents?.twoColumnBrowseResultsRenderer?.tabs
    ?.find((t) => t.tabRenderer?.selected)
    ?.tabRenderer?.content?.richGridRenderer?.contents;

  if (!Array.isArray(contents)) return [];

  for (const wrapper of contents) {
    const c = wrapper?.richItemRenderer?.content;
    if (!c) continue;

    // 1. Shorts card (shortsLockupViewModel)
    const shortsVm = c.shortsLockupViewModel as
      | {
          onTap?: {
            innertubeCommand?: { reelWatchEndpoint?: { videoId?: string } };
          };
          overlayMetadata?: { primaryText?: { content?: string } };
          accessibilityText?: string;
        }
      | undefined;
    if (shortsVm?.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId) {
      const vid = shortsVm.onTap.innertubeCommand.reelWatchEndpoint.videoId;
      if (seen.has(vid)) continue;
      seen.add(vid);
      const title = (
        shortsVm.overlayMetadata?.primaryText?.content ||
        (shortsVm.accessibilityText || "").split(",")[0] ||
        ""
      )
        .replace(/\s+/g, " ")
        .trim();
      if (!title) continue;
      out.push({
        videoId: vid,
        title,
        description: "",
        publishedAt: null,
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSecHint: 60,
        isShortHint: true,
      });
      continue;
    }

    // 2. New YouTube lockupViewModel
    const lockup = c.lockupViewModel as
      | {
          contentId?: string;
          metadata?: {
            lockupMetadataViewModel?: {
              title?: { content?: string };
              metadata?: {
                contentMetadataViewModel?: {
                  metadataRows?: Array<{
                    metadataParts?: Array<{ text?: { content?: string } }>;
                  }>;
                };
              };
            };
          };
          contentImage?: {
            thumbnailViewModel?: {
              overlays?: Array<{
                thumbnailBottomOverlayViewModel?: {
                  badges?: Array<{
                    thumbnailBadgeViewModel?: { text?: string };
                  }>;
                };
              }>;
            };
          };
        }
      | undefined;
    if (lockup?.contentId) {
      const vid = lockup.contentId;
      if (seen.has(vid)) continue;
      seen.add(vid);
      const title = (lockup.metadata?.lockupMetadataViewModel?.title?.content || "")
        .replace(/\s+/g, " ")
        .trim();
      if (!title) continue;
      const badgeText =
        lockup.contentImage?.thumbnailViewModel?.overlays?.[0]
          ?.thumbnailBottomOverlayViewModel?.badges?.[0]?.thumbnailBadgeViewModel
          ?.text || "";
      const durationSecHint = parseClockDurationToSec(badgeText);
      const metaTexts = (
        lockup.metadata?.lockupMetadataViewModel?.metadata
          ?.contentMetadataViewModel?.metadataRows || []
      ).flatMap((r) =>
        (r.metadataParts || []).map((p) => p.text?.content || "")
      );
      const relStr = metaTexts.find((s) => /ago|전/i.test(s)) || "";
      out.push({
        videoId: vid,
        title,
        description: "",
        publishedAt: parseRelativeTimeToIso(relStr),
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSecHint,
        isShortHint:
          tab === "shorts" ||
          (durationSecHint !== null && durationSecHint <= 65),
      });
      continue;
    }

    // 3. Classic videoRenderer fallback
    const vr = c.videoRenderer as
      | {
          videoId?: string;
          title?: { runs?: Array<{ text?: string }>; simpleText?: string };
          lengthText?: { simpleText?: string };
          publishedTimeText?: { simpleText?: string };
        }
      | undefined;
    if (vr?.videoId) {
      const vid = vr.videoId;
      if (seen.has(vid)) continue;
      seen.add(vid);
      const title = (vr.title?.runs?.[0]?.text || vr.title?.simpleText || "")
        .replace(/\s+/g, " ")
        .trim();
      if (!title) continue;
      const durationSecHint = vr.lengthText?.simpleText
        ? parseClockDurationToSec(vr.lengthText.simpleText)
        : null;
      out.push({
        videoId: vid,
        title,
        description: "",
        publishedAt: vr.publishedTimeText?.simpleText
          ? parseRelativeTimeToIso(vr.publishedTimeText.simpleText)
          : null,
        thumbnailUrl: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
        durationSecHint,
        isShortHint:
          tab === "shorts" ||
          (durationSecHint !== null && durationSecHint <= 65),
      });
    }
  }

  return out;
}

export function isYoutubeApiConfigured(): boolean {
  return Boolean(process.env.YOUTUBE_API_KEY && process.env.YOUTUBE_API_KEY.trim().length > 10);
}

function parseIsoDurationToSec(iso: string): number | null {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return null;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  return h * 3600 + min * 60 + sec;
}

async function checkIsYoutubeShortViaHead(videoId: string): Promise<boolean> {
  try {
    const res = await fetch(`https://www.youtube.com/shorts/${videoId}`, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(3500),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    return res.status === 200;
  } catch {
    return false;
  }
}

interface VideoDetailMeta {
  durationSec: number | null;
  embeddable: boolean;
  viewCount: number;
}

async function fetchVideoDetailsBatch(
  videoIds: string[]
): Promise<Map<string, VideoDetailMeta>> {
  const map = new Map<string, VideoDetailMeta>();
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || videoIds.length === 0) return map;

  for (let i = 0; i < videoIds.length; i += 50) {
    const chunk = videoIds.slice(i, i + 50);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,status,statistics&id=${chunk.join(
      ","
    )}&key=${encodeURIComponent(apiKey)}`;

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const data = (await res.json()) as {
        items?: Array<{
          id: string;
          contentDetails?: { duration?: string };
          status?: { embeddable?: boolean };
          statistics?: { viewCount?: string };
        }>;
      };
      for (const item of data.items || []) {
        map.set(item.id, {
          durationSec: item.contentDetails?.duration
            ? parseIsoDurationToSec(item.contentDetails.duration)
            : null,
          embeddable: item.status?.embeddable !== false,
          viewCount: Number(item.statistics?.viewCount || 0),
        });
      }
    } catch {
      // ignore batch error and fallback gracefully
    }
  }
  return map;
}

async function fetchChannelBackfillViaApi(
  channelId: string,
  maxResults = 35
): Promise<
  Array<{
    videoId: string;
    title: string;
    description: string;
    publishedAt: string | null;
    thumbnailUrl: string;
  }>
> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey || !channelId.startsWith("UC")) return [];

  // Uploads playlist ID is always channelId with leading "UC" replaced by "UU" (1 quota unit!)
  const uploadsPlaylistId = `UU${channelId.slice(2)}`;
  const url = `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet&playlistId=${encodeURIComponent(
    uploadsPlaylistId
  )}&maxResults=${Math.min(50, maxResults)}&key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      items?: Array<{
        snippet?: {
          title?: string;
          description?: string;
          publishedAt?: string;
          resourceId?: { videoId?: string };
          thumbnails?: { high?: { url?: string }; medium?: { url?: string } };
        };
      }>;
    };

    const list: Array<{
      videoId: string;
      title: string;
      description: string;
      publishedAt: string | null;
      thumbnailUrl: string;
    }> = [];

    for (const item of data.items || []) {
      const s = item.snippet;
      const vid = s?.resourceId?.videoId;
      if (!vid || !s?.title) continue;
      list.push({
        videoId: vid,
        title: s.title,
        description: s.description || "",
        publishedAt: s.publishedAt || null,
        thumbnailUrl:
          s.thumbnails?.high?.url ||
          s.thumbnails?.medium?.url ||
          `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
      });
    }
    return list;
  } catch {
    return [];
  }
}

export async function collectYoutubeRssSource(
  source: SourceRecord,
  existingExternalIds: Set<string>,
  enableBackfill = false
): Promise<CollectedItemDraft[]> {
  const feedUrl =
    source.channelId && !source.url.includes("feeds/videos.xml")
      ? `https://www.youtube.com/feeds/videos.xml?channel_id=${source.channelId}`
      : source.url;

  const rawEntries: RawYtEntry[] = [];
  const seenIds = new Set<string>();
  const channelId =
    source.channelId ||
    source.url.match(/channel_id=(UC[a-zA-Z0-9_-]{22})/)?.[1] ||
    null;
  const strictOfficialApi = process.env.YOUTUBE_STRICT_OFFICIAL_API === "1";

  // 1. Official YouTube Data API v3 FIRST when YOUTUBE_API_KEY is configured (1 quota unit/channel, zero 503!)
  let officialFetched = false;
  if (channelId && isYoutubeApiConfigured()) {
    const apiItems = await fetchChannelBackfillViaApi(
      channelId,
      enableBackfill ? 45 : 20
    );
    if (apiItems.length > 0) {
      officialFetched = true;
      for (const item of apiItems) {
        if (!seenIds.has(item.videoId)) {
          seenIds.add(item.videoId);
          rawEntries.push(item);
        }
      }
    }
  }

  // 2. Official YouTube RSS feed (always used when no API key, or if API returned empty)
  let rssSucceeded = officialFetched;
  if (!officialFetched) {
    try {
      const feed = await ytRssParser.parseURL(feedUrl);
      rssSucceeded = true;
      for (const entry of feed?.items || []) {
        const raw = entry as unknown as Record<string, unknown>;
        const videoId =
          typeof raw.ytVideoId === "string"
            ? raw.ytVideoId
            : (entry.link || "").match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] || "";
        if (!videoId || seenIds.has(videoId)) continue;
        seenIds.add(videoId);

        const mediaGroup = raw.mediaGroup as
          | { "media:description"?: string[]; "media:thumbnail"?: Array<{ $?: { url?: string } }> }
          | undefined;
        const desc =
          (Array.isArray(mediaGroup?.["media:description"])
            ? mediaGroup?.["media:description"]?.[0]
            : "") ||
          entry.contentSnippet ||
          "";
        const thumb =
          mediaGroup?.["media:thumbnail"]?.[0]?.$?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        rawEntries.push({
          videoId,
          title: (entry.title || "").replace(/\s+/g, " ").trim(),
          description: String(desc).replace(/\s+/g, " ").trim(),
          publishedAt: entry.isoDate || entry.pubDate || null,
          thumbnailUrl: thumb,
        });
      }
    } catch {
      rssSucceeded = false;
    }
  }

  // 3. Public channel HTML fallback ONLY when no API key AND YOUTUBE_STRICT_OFFICIAL_API != "1"
  if (
    channelId &&
    !isYoutubeApiConfigured() &&
    !strictOfficialApi &&
    (!rssSucceeded || enableBackfill)
  ) {
    const shortsLimit = enableBackfill ? 35 : 15;
    const videosLimit = enableBackfill ? 20 : 12;
    const [shortsList, videosList] = await Promise.all([
      fetchChannelTabFromHtml(channelId, "shorts", source.language).catch(() => []),
      !rssSucceeded || enableBackfill
        ? fetchChannelTabFromHtml(channelId, "videos", source.language).catch(() => [])
        : Promise.resolve([]),
    ]);
    for (const item of [
      ...shortsList.slice(0, shortsLimit),
      ...videosList.slice(0, videosLimit),
    ]) {
      if (!seenIds.has(item.videoId)) {
        seenIds.add(item.videoId);
        rawEntries.push(item);
      }
    }
  }

  if (!rssSucceeded && rawEntries.length === 0) {
    throw new Error(
      strictOfficialApi
        ? "YouTube 공식 RSS 503 (YOUTUBE_API_KEY 설정을 권장합니다)"
        : "YouTube RSS 503 및 채널 페이지 파싱 실패"
    );
  }

  const newEntries = rawEntries.filter(
    (e) => e.title && !existingExternalIds.has(`yt:${e.videoId}`)
  );
  if (newEntries.length === 0) return [];

  const detailsMap = isYoutubeApiConfigured()
    ? await fetchVideoDetailsBatch(newEntries.map((e) => e.videoId))
    : new Map<string, VideoDetailMeta>();

  // If no YouTube API key & isShortHint unknown, probe Shorts status via lightweight HEAD requests (max 15)
  const shortsCheckMap = new Map<string, boolean>();
  if (!isYoutubeApiConfigured()) {
    const toProbe = newEntries
      .filter((e) => e.isShortHint === undefined)
      .slice(0, 15);
    await Promise.all(
      toProbe.map(async (e) => {
        const isShort =
          /#shorts?\b/i.test(`${e.title} ${e.description}`) ||
          (await checkIsYoutubeShortViaHead(e.videoId));
        shortsCheckMap.set(e.videoId, isShort);
      })
    );
  }

  const drafts: CollectedItemDraft[] = [];

  for (const e of newEntries) {
    if (isNoiseTitle(e.title)) continue;
    // Filter out off-topic personal vlogs when description is available (curated dev channels' HTML grid has no description)
    if (e.description.length > 40 && !hasTechSignal(e.title, e.description)) continue;

    const meta = detailsMap.get(e.videoId);
    if (meta && !meta.embeddable) continue;
    const knownDurationSec = meta?.durationSec ?? e.durationSecHint ?? null;
    // Skip long lectures/podcasts (> 15 min) so Reels stay snappy
    if (knownDurationSec && knownDurationSec > 900) continue;

    const isShort =
      e.isShortHint === true ||
      (knownDurationSec !== null ? knownDurationSec <= 95 : false) ||
      (shortsCheckMap.get(e.videoId) ?? /#shorts?\b/i.test(e.title));

    const normalizedPub = e.publishedAt ? new Date(e.publishedAt).toISOString() : null;
    const { tags, relevanceScore } = classifyTagsAndScore(
      e.title,
      e.description,
      source.categoryTags
    );
    // Boost actual Shorts & concise videos (< 5 min) for Reels feel
    let finalScore = relevanceScore;
    if (isShort) finalScore += 0.9;
    else if (knownDurationSec && knownDurationSec <= 300) finalScore += 0.5;

    const { hookTitle, summaryBullets, slides } = buildHeuristicSummary(
      e.title,
      e.description,
      source.language,
      "youtube"
    );

    drafts.push({
      topicSlug: source.topicSlug,
      sourceId: source.id,
      sourceName: source.name,
      externalId: `yt:${e.videoId}`,
      kind: "youtube",
      tier: computeTier(normalizedPub),
      title: e.title,
      hookTitle,
      url: isShort
        ? `https://www.youtube.com/shorts/${e.videoId}`
        : `https://www.youtube.com/watch?v=${e.videoId}`,
      videoId: e.videoId,
      isShort,
      durationSec: knownDurationSec ?? (isShort ? 60 : null),
      thumbnailUrl: e.thumbnailUrl,
      language: source.language,
      tags,
      summaryBullets,
      slides,
      rawExcerpt: e.description.slice(0, 2500),
      relevanceScore: Math.round(Math.min(10, finalScore) * 10) / 10,
      readTimeMin: knownDurationSec ? Math.max(1, Math.round(knownDurationSec / 60)) : 1,
      publishedAt: normalizedPub,
    });
  }

  return drafts;
}

export async function collectYoutubeKeywordSource(
  source: SourceRecord,
  existingExternalIds: Set<string>,
  maxResults = 10
): Promise<CollectedItemDraft[]> {
  const apiKey = process.env.YOUTUBE_API_KEY?.trim();
  if (!apiKey) return [];

  const query = source.url.replace(/^keyword:/i, "").trim() || source.name;
  const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=short&videoEmbeddable=true&order=relevance&maxResults=${maxResults}&q=${encodeURIComponent(
    query
  )}&key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(searchUrl, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`YouTube Search API error: ${res.status}`);
  }
  const data = (await res.json()) as {
    items?: Array<{
      id?: { videoId?: string };
      snippet?: {
        title?: string;
        description?: string;
        channelTitle?: string;
        publishedAt?: string;
        thumbnails?: { high?: { url?: string } };
      };
    }>;
  };

  const candidates = (data.items || [])
    .map((item) => ({
      videoId: item.id?.videoId || "",
      title: item.snippet?.title || "",
      description: item.snippet?.description || "",
      channelTitle: item.snippet?.channelTitle || source.name,
      publishedAt: item.snippet?.publishedAt || null,
      thumbnailUrl:
        item.snippet?.thumbnails?.high?.url ||
        (item.id?.videoId ? `https://i.ytimg.com/vi/${item.id.videoId}/hqdefault.jpg` : ""),
    }))
    .filter((c) => c.videoId && c.title && !existingExternalIds.has(`yt:${c.videoId}`));

  if (candidates.length === 0) return [];
  const detailsMap = await fetchVideoDetailsBatch(candidates.map((c) => c.videoId));

  const drafts: CollectedItemDraft[] = [];
  for (const c of candidates) {
    const meta = detailsMap.get(c.videoId);
    if (meta && !meta.embeddable) continue;
    const isShort = meta?.durationSec ? meta.durationSec <= 95 : true;
    const normalizedPub = c.publishedAt ? new Date(c.publishedAt).toISOString() : null;
    const { tags, relevanceScore } = classifyTagsAndScore(
      c.title,
      c.description,
      source.categoryTags
    );
    const { hookTitle, summaryBullets, slides } = buildHeuristicSummary(
      c.title,
      c.description,
      source.language,
      "youtube"
    );

    drafts.push({
      topicSlug: source.topicSlug,
      sourceId: source.id,
      sourceName: c.channelTitle,
      externalId: `yt:${c.videoId}`,
      kind: "youtube",
      tier: computeTier(normalizedPub),
      title: c.title,
      hookTitle,
      url: isShort
        ? `https://www.youtube.com/shorts/${c.videoId}`
        : `https://www.youtube.com/watch?v=${c.videoId}`,
      videoId: c.videoId,
      isShort,
      durationSec: meta?.durationSec ?? 60,
      thumbnailUrl: c.thumbnailUrl,
      language: source.language,
      tags,
      summaryBullets,
      slides,
      rawExcerpt: c.description.slice(0, 2000),
      relevanceScore: Math.min(9.9, relevanceScore + 0.5),
      readTimeMin: 1,
      publishedAt: normalizedPub,
    });
  }

  return drafts;
}

export async function resolveYoutubeChannel(input: string): Promise<{
  channelId: string;
  feedUrl: string;
  name: string;
}> {
  const trimmed = input.trim();

  // Direct channel ID or RSS URL
  const directMatch = trimmed.match(/(UC[a-zA-Z0-9_-]{22})/);
  if (directMatch) {
    const channelId = directMatch[1];
    const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
    const res = await fetch(feedUrl, { signal: AbortSignal.timeout(6000) });
    const xml = res.ok ? await res.text() : "";
    const titleMatch = xml.match(/<title>([^<]+)<\/title>/);
    return {
      channelId,
      feedUrl,
      name: titleMatch?.[1]?.trim() || channelId,
    };
  }

  // Handle @username or full YouTube channel URL
  const targetUrl = trimmed.startsWith("http")
    ? trimmed
    : `https://www.youtube.com/${trimmed.startsWith("@") ? trimmed : `@${trimmed}`}`;

  const res = await fetch(targetUrl, {
    signal: AbortSignal.timeout(8000),
    headers: {
      "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36",
      "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
    },
  });
  if (!res.ok) {
    throw new Error(`유튜브 채널 페이지를 열 수 없습니다 (HTTP ${res.status})`);
  }

  const html = await res.text();
  // Match primary channel ID strictly via canonical URL or externalId (never sidebar recommendations!)
  const cidMatch =
    html.match(/<link\s+rel="canonical"\s+href="https:\/\/www\.youtube\.com\/channel\/(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/"externalId":"(UC[a-zA-Z0-9_-]{22})"/) ||
    html.match(/<meta\s+itemprop="identifier"\s+content="(UC[a-zA-Z0-9_-]{22})"/);

  if (!cidMatch) {
    throw new Error("유튜브 채널 ID를 찾을 수 없습니다. 채널 URL 또는 @핸들을 확인해 주세요.");
  }

  const channelId = cidMatch[1];
  const feedUrl = `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
  const rssRes = await fetch(feedUrl, { signal: AbortSignal.timeout(6000) });
  const xml = rssRes.ok ? await rssRes.text() : "";
  const titleMatch = xml.match(/<title>([^<]+)<\/title>/);

  return {
    channelId,
    feedUrl,
    name: titleMatch?.[1]?.trim() || trimmed,
  };
}
