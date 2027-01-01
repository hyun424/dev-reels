export type SourceKind =
  | "rss_blog"
  | "hacker_news"
  | "youtube_rss"
  | "youtube_keyword";

export type ItemKind = "youtube" | "blog" | "cs_classic";
export type ItemTier = "fresh" | "archive" | "cs_classic";

export interface CardSlide {
  heading: string;
  body: string;
  code?: string;
}

export interface QuizData {
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface Topic {
  id: number;
  slug: string;
  name: string;
  icon: string;
  description: string;
  sortOrder: number;
  createdAt: string;
}

export interface SourceRecord {
  id: number;
  topicSlug: string;
  kind: SourceKind;
  name: string;
  url: string;
  channelId: string | null;
  language: "ko" | "en";
  categoryTags: string[];
  enabled: boolean;
  lastFetchedAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  itemCount: number;
  createdAt: string;
}

/** Feed request limits shared by the browser and the API, so the browser never sends a list the API rejects. */
export const MAX_EXCLUDE_IDS = 5000;
export const MAX_SEEN_IDS = 1000;

export interface FeedItem {
  id: number;
  topicSlug: string;
  sourceId: number | null;
  sourceName: string;
  externalId: string;
  kind: ItemKind;
  tier: ItemTier;
  title: string;
  hookTitle: string;
  url: string;
  videoId: string | null;
  isShort: boolean;
  durationSec: number | null;
  thumbnailUrl: string | null;
  language: "ko" | "en";
  tags: string[];
  summaryBullets: string[];
  slides: CardSlide[];
  quiz: QuizData | null;
  rawExcerpt: string;
  relevanceScore: number;
  readTimeMin: number | null;
  publishedAt: string | null;
  collectedAt: string;
  aiEnriched: boolean;
  // User interaction state
  seenAt: string | null;
  seenCount: number;
  liked: boolean;
  bookmarked: boolean;
  disliked: boolean;
  quizAnswered: boolean;
  quizCorrect: boolean;
  isReminder?: boolean;
  reminderLabel?: string;
}

export interface SyncRunRecord {
  id: number;
  trigger: string;
  topicSlug: string | null;
  status: "running" | "success" | "error";
  startedAt: string;
  finishedAt: string | null;
  itemsAdded: number;
  itemsEnriched: number;
  details: string[];
  errorMessage: string | null;
}

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface AppLogRecord {
  id: number;
  timestamp: string;
  level: LogLevel;
  event: string;
  message: string;
  meta: Record<string, unknown>;
}

export interface FeedStats {
  todayViewed: number;
  unseenCount: number;
  totalCount: number;
  savedCount: number;
  lastSyncAt: string | null;
  isSyncing: boolean;
  llmConfigured: boolean;
  youtubeApiConfigured: boolean;
}
