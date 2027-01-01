"use client";

import { useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Play,
} from "lucide-react";
import type { FeedItem } from "@/lib/types";

interface ReelCardProps {
  item: FeedItem;
  isActive: boolean;
  showLiveVideo: boolean;
  onTapSurface: () => void;
  onHoldSpeedStart?: () => void;
  onHoldSpeedEnd?: () => void;
}

function formatRelativeTime(iso: string | null): string {
  if (!iso) return "";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "";
  const diffDays = Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "오늘";
  if (diffDays === 1) return "어제";
  if (diffDays < 7) return `${diffDays}일 전`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}주 전`;
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}개월 전`;
  return `${Math.floor(diffDays / 365)}년 전`;
}

function extractDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

export function ReelCard({
  item,
  isActive,
  showLiveVideo,
  onTapSurface,
  onHoldSpeedStart,
  onHoldSpeedEnd,
}: ReelCardProps) {
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isHoldingRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [coverFailed, setCoverFailed] = useState(false);

  const totalSlides = item.kind === "youtube" ? 1 : 1 + item.slides.length;

  const scrollToSlide = (idx: number) => {
    const el = carouselRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(totalSlides - 1, idx));
    el.scrollTo({ left: clamped * el.clientWidth, behavior: "smooth" });
    setSlideIdx(clamped);
  };

  const handleCarouselScroll = () => {
    const el = carouselRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== slideIdx) setSlideIdx(idx);
  };

  const clearHoldTimer = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  // Drag-vs-tap guard + Hold-to-2x gesture on videos (zero lag on normal tap, cancels immediately on swipe!)
  const handlePointerDown = (e: React.PointerEvent) => {
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
    suppressNextClickRef.current = false;
    clearHoldTimer();

    if (item.kind === "youtube" && isActive && onHoldSpeedStart) {
      holdTimerRef.current = setTimeout(() => {
        isHoldingRef.current = true;
        suppressNextClickRef.current = true;
        onHoldSpeedStart();
      }, 280);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const start = pointerDownPosRef.current;
    if (!start) return;
    if (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10) {
      clearHoldTimer();
      if (isHoldingRef.current) {
        isHoldingRef.current = false;
        onHoldSpeedEnd?.();
      }
    }
  };

  const handlePointerRelease = () => {
    clearHoldTimer();
    if (isHoldingRef.current) {
      isHoldingRef.current = false;
      onHoldSpeedEnd?.();
    }
  };

  const handleSurfaceClick = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a, button")) return;
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    const start = pointerDownPosRef.current;
    if (start) {
      const dx = Math.abs(e.clientX - start.x);
      const dy = Math.abs(e.clientY - start.y);
      if (dx > 10 || dy > 10) return;
    }
    onTapSurface();
  };

  const relTime = formatRelativeTime(item.publishedAt);
  const domain = extractDomain(item.url);

  const cleanVideoThumb = item.videoId
    ? `https://i.ytimg.com/vi/${item.videoId}/mqdefault.jpg`
    : item.thumbnailUrl;

  const metaParts: string[] = [];
  if (item.isReminder && item.reminderLabel) {
    metaParts.push(item.reminderLabel);
  } else if (item.kind === "cs_classic") {
    const levelLabel = item.tags.includes("기초")
      ? "CS 기초"
      : item.tags.includes("실무")
        ? "CS 실무"
        : "CS";
    metaParts.push(levelLabel);
  } else if (item.tier === "archive") {
    metaParts.push("아카이브");
  }
  metaParts.push(item.sourceName);
  if (item.kind !== "cs_classic" && relTime) metaParts.push(relTime);
  if (item.kind === "blog" && item.readTimeMin) metaParts.push(`${item.readTimeMin}분`);

  const showCover =
    item.kind === "blog" && Boolean(item.thumbnailUrl) && !coverFailed;

  // === 1. YOUTUBE VIDEO WINDOW SLIDE ===
  // When showLiveVideo is true, the card becomes a transparent window over the z-10 GPU-synced player.
  // While inactive or buffering the next video's first frame, a crisp thumbnail prevents stale-frame flash!
  if (item.kind === "youtube" && item.videoId) {
    return (
      <article
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerRelease}
        onPointerCancel={handlePointerRelease}
        onPointerLeave={handlePointerRelease}
        onContextMenu={(e) => e.preventDefault()}
        onClick={handleSurfaceClick}
        className={`relative flex h-full w-full flex-col overflow-hidden select-none transition-colors duration-150 ${
          showLiveVideo ? "bg-transparent" : "bg-black"
        }`}
      >
        <div
          className={`pointer-events-none absolute inset-0 transition-opacity duration-200 ${
            showLiveVideo ? "opacity-0" : "opacity-100"
          }`}
        >
          {item.isShort ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black">
              {cleanVideoThumb && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={cleanVideoThumb}
                  alt={item.title}
                  className="h-full w-full object-cover opacity-65"
                />
              )}
              {!isActive && (
                <div className="absolute flex h-12 w-12 items-center justify-center rounded-full bg-black/55">
                  <Play className="h-5 w-5 fill-white text-white ml-0.5" />
                </div>
              )}
            </div>
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-black">
              <div className="relative aspect-video w-full overflow-hidden bg-black">
                {cleanVideoThumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cleanVideoThumb}
                    alt={item.title}
                    className="h-full w-full object-cover opacity-85"
                  />
                )}
                {!isActive && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-black/55">
                      <Play className="h-5 w-5 fill-white text-white ml-0.5" />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </article>
    );
  }

  // === 2. OVERFLOW-SAFE PURE OLED EDITORIAL BLOG & CS CARD ===
  return (
    <article
      onPointerDown={handlePointerDown}
      onClick={handleSurfaceClick}
      className="relative h-full w-full overflow-hidden bg-black select-none"
    >
      {showCover && item.thumbnailUrl && (
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[28dvh] overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={item.thumbnailUrl}
            alt=""
            onError={() => setCoverFailed(true)}
            className="h-full w-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/55 to-black" />
        </div>
      )}

      <div className="pt-safe pb-safe relative z-10 flex h-full w-full flex-col justify-center px-6">
        <div className="my-auto pt-10 pb-4">
          {/* Eyebrow */}
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium tracking-wide text-zinc-400">
            {metaParts.map((part, idx) => (
              <span
                key={`${part}-${idx}`}
                className="inline-flex items-center gap-1.5"
              >
                {idx > 0 && <span className="text-zinc-600">·</span>}
                <span
                  className={
                    idx === 0 && item.kind === "cs_classic"
                      ? "font-mono text-[10.5px] tracking-widest text-zinc-300"
                      : idx === 0 && item.isReminder
                        ? "text-zinc-200"
                        : ""
                  }
                >
                  {part}
                </span>
              </span>
            ))}
          </div>

          {/* Horizontal Swipeable Editorial Slides (only scrollable when >1 slide so iOS vertical swipe is never blocked) */}
          <div
            ref={carouselRef}
            onScroll={totalSlides > 1 ? handleCarouselScroll : undefined}
            className={
              totalSlides > 1
                ? "no-scrollbar mt-3.5 flex w-full snap-x snap-mandatory overflow-x-auto"
                : "mt-3.5 w-full"
            }
          >
            <div className="w-full shrink-0 snap-center">
              <h2 className="text-[21px] sm:text-[23px] font-bold leading-[1.32] tracking-[-0.025em] text-zinc-50 line-clamp-3">
                {item.hookTitle}
              </h2>
              {item.hookTitle !== item.title && (
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 line-clamp-1">
                  {item.title}
                </p>
              )}

              {item.summaryBullets.length > 0 && (
                <div className="mt-5 space-y-3 border-l border-zinc-800 pl-4">
                  {item.summaryBullets.slice(0, 3).map((bullet, idx) => (
                    <p
                      key={idx}
                      className="text-[14px] leading-[1.64] text-zinc-300 line-clamp-3"
                    >
                      {bullet}
                    </p>
                  ))}
                </div>
              )}
            </div>

            {item.slides.map((slide, idx) => (
              <div key={idx} className="w-full shrink-0 snap-center">
                <div className="rounded-2xl border border-zinc-800/90 bg-zinc-900/55 p-4.5">
                  <p className="font-mono text-[10.5px] uppercase tracking-widest text-zinc-500">
                    {String(idx + 2).padStart(2, "0")} /{" "}
                    {String(totalSlides).padStart(2, "0")}
                  </p>
                  <h3 className="mt-1.5 text-[16.5px] font-semibold leading-snug tracking-[-0.015em] text-zinc-50">
                    {slide.heading}
                  </h3>
                  <p className="mt-2.5 text-[13.5px] leading-[1.68] text-zinc-300 whitespace-pre-line">
                    {slide.body}
                  </p>
                  {slide.code && (
                    <pre className="no-scrollbar mt-3.5 overflow-x-auto rounded-xl border border-zinc-800 bg-[#060608] p-3 font-mono text-[11px] leading-relaxed text-zinc-200">
                      <code>{slide.code}</code>
                    </pre>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Slide Progress Indicators with clear swipe affordance */}
          {totalSlides > 1 && (
            <div className="mt-4 flex items-center justify-between">
              <div className="flex flex-1 items-center gap-1 max-w-[180px]">
                {Array.from({ length: totalSlides }).map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => scrollToSlide(idx)}
                    aria-label={`슬라이드 ${idx + 1}`}
                    className={`h-[2px] flex-1 rounded-full transition-colors ${
                      slideIdx === idx ? "bg-zinc-100" : "bg-zinc-800"
                    }`}
                  />
                ))}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    scrollToSlide(slideIdx < totalSlides - 1 ? slideIdx + 1 : 0)
                  }
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-500 hover:text-zinc-300"
                >
                  <span className="font-mono">
                    {slideIdx + 1}/{totalSlides}
                  </span>
                  {slideIdx === 0 && <span>· 다음 장</span>}
                  <ChevronRight className="h-3 w-3" />
                </button>
                <div className="hidden sm:flex items-center">
                  <button
                    type="button"
                    onClick={() => scrollToSlide(slideIdx - 1)}
                    disabled={slideIdx === 0}
                    className="rounded-md p-1 text-zinc-500 hover:text-white disabled:opacity-20"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Quiet Inline Source Link & Tags (Clear attribution & original link for copyright safety!) */}
          <div className="mt-6 flex items-center justify-between gap-4">
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-w-0 items-center gap-1 py-1 text-[13px] font-medium text-zinc-300 transition hover:text-white"
            >
              <span className="truncate underline decoration-zinc-700 underline-offset-4 group-hover:decoration-zinc-400">
                {item.kind === "blog"
                  ? `${domain || item.sourceName} 원문 읽기`
                  : domain || "참고 자료"}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-zinc-400 group-hover:text-zinc-100" />
            </a>
            {item.tags.length > 0 && (
              <p className="truncate text-[11px] text-zinc-600">
                {item.tags
                  .slice(0, 3)
                  .map((t) => `#${t}`)
                  .join(" ")}
              </p>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
