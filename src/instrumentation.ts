export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const g = globalThis as typeof globalThis & { __devReelsCronRegistered?: boolean };
  if (g.__devReelsCronRegistered) return;
  g.__devReelsCronRegistered = true;

  try {
    const [{ default: cron }, { getDb }, { runSync }, { logger }] = await Promise.all([
      import("node-cron"),
      import("./lib/db"),
      import("./lib/collector/sync"),
      import("./lib/logger"),
    ]);

    const db = getDb();
    const externalCountRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM feed_items WHERE kind != 'cs_classic'`)
      .get() as { cnt: number };

    const timezone = process.env.SYNC_TIMEZONE || "Asia/Seoul";
    const schedules = [
      {
        tier: "trends" as const,
        label: "트렌드(GeekNews · HN)",
        expr: process.env.SYNC_CRON_TRENDS || "30 7,12,18 * * *",
      },
      {
        tier: "youtube" as const,
        label: "개발 유튜브",
        expr: process.env.SYNC_CRON_YOUTUBE || "0 4,17 * * *",
      },
      {
        tier: "blogs" as const,
        label: "기업 테크 블로그",
        expr: process.env.SYNC_CRON_BLOGS || "15 4 * * *",
      },
    ];

    const registered: Record<string, string> = {};
    for (const job of schedules) {
      if (cron.validate(job.expr)) {
        cron.schedule(
          job.expr,
          () => {
            logger.info("cron.trigger", `예약 수집 실행: ${job.label}`, {
              tier: job.tier,
              schedule: job.expr,
              timezone,
            });
            void runSync({ trigger: "cron", tier: job.tier, force: true });
          },
          { timezone }
        );
        registered[job.tier] = job.expr;
      } else {
        logger.warn("cron.invalid", `잘못된 크론 식 (${job.tier}): ${job.expr}`, {
          tier: job.tier,
          schedule: job.expr,
        });
      }
    }

    logger.info("server.boot", "Dev Reels 서버 초기화 및 3단계 수집 크론 등록 완료", {
      timezone,
      schedules: registered,
      existingExternalItems: Number(externalCountRow?.cnt ?? 0),
    });

    if ((externalCountRow?.cnt ?? 0) === 0) {
      logger.info("sync.initial", "신규 DB 감지 — 초기 백그라운드 수집을 시작합니다");
      setTimeout(() => {
        void runSync({ trigger: "auto_refresh", tier: "all" });
      }, 1500);
    }
  } catch (err) {
    // Same JSON shape as logger, which may be the very thing that failed to load.
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "error",
        service: "dev-reels",
        event: "server.boot_failed",
        msg: "예약 수집을 시작하지 못함",
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }
}
