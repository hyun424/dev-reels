import { isServerAdmin } from "@/lib/auth";
import { getDb, mapTopicRow } from "@/lib/db";
import { getFeedStats, getMixedReelsFeed } from "@/lib/feed";
import { ReelsApp } from "@/components/ReelsApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = getDb();
  const topicRows = db
    .prepare(`SELECT * FROM topics ORDER BY sort_order ASC, id ASC`)
    .all() as Record<string, unknown>[];
  const topics = topicRows.map(mapTopicRow);
  const initialTopic = topics[0]?.slug || "dev";

  const [{ items }, stats, isAdmin] = await Promise.all([
    Promise.resolve(getMixedReelsFeed({ topicSlug: initialTopic, limit: 14 })),
    Promise.resolve(getFeedStats(initialTopic)),
    isServerAdmin(),
  ]);

  return (
    <ReelsApp
      initialTopics={topics}
      initialItems={items}
      initialStats={stats}
      initialIsAdmin={isAdmin}
    />
  );
}
