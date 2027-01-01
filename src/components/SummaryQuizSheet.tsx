"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Loader2,
  X,
} from "lucide-react";
import type { FeedItem } from "@/lib/types";

interface SummaryQuizSheetProps {
  item: FeedItem | null;
  llmConfigured: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onItemUpdated: (item: FeedItem) => void;
  onQuizAnswered: (itemId: number, correct: boolean) => void;
  onEmbedError?: (item: FeedItem) => void;
}

export function SummaryQuizSheet({
  item,
  llmConfigured,
  isAdmin,
  onClose,
  onItemUpdated,
  onQuizAnswered,
  onEmbedError,
}: SummaryQuizSheetProps) {
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState("");

  if (!item) return null;

  const handleSelectOption = (idx: number) => {
    if (selectedOption !== null || !item.quiz) return;
    setSelectedOption(idx);
    onQuizAnswered(item.id, idx === item.quiz.answerIndex);
  };

  const handleEnrich = async () => {
    if (enriching) return;
    setEnriching(true);
    setEnrichError("");
    try {
      const res = await fetch(`/api/items/${item.id}/enrich?force=1`, {
        method: "POST",
      });
      const data = (await res.json()) as { item?: FeedItem; error?: string };
      if (!res.ok) {
        setEnrichError(data.error || "요약 생성에 실패했습니다.");
      } else if (data.item) {
        setSelectedOption(null);
        onItemUpdated(data.item);
      }
    } catch {
      setEnrichError("네트워크 오류가 발생했습니다.");
    } finally {
      setEnriching(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75"
      onClick={onClose}
    >
      <div
        className="pb-safe max-h-[82dvh] w-full max-w-[460px] overflow-y-auto rounded-t-2xl border-t border-zinc-800 bg-[#0d0d0f] p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-9 rounded-full bg-zinc-700" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-zinc-400">
              {item.sourceName}
            </p>
            <h3 className="mt-1 text-[16px] font-semibold leading-snug text-zinc-50">
              {item.hookTitle}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white"
            aria-label="닫기"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clean Editorial Summary */}
        {item.summaryBullets.length > 0 && (
          <div className="mt-4 space-y-2.5 border-l border-zinc-800 pl-3.5">
            {item.summaryBullets.map((b, i) => (
              <p key={i} className="text-[13.5px] leading-relaxed text-zinc-300">
                {b}
              </p>
            ))}
          </div>
        )}

        {/* Admin-only AI summary regeneration (prevents public API quota abuse) */}
        {isAdmin && llmConfigured && !item.aiEnriched && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-3">
            <p className="text-xs text-zinc-400">
              한국어 요약과 확인 퀴즈를 생성할 수 있습니다.
            </p>
            <button
              type="button"
              onClick={handleEnrich}
              disabled={enriching}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-zinc-950 disabled:opacity-50"
            >
              {enriching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              요약 생성
            </button>
          </div>
        )}
        {enrichError && (
          <p className="mt-2 text-xs text-rose-400">{enrichError}</p>
        )}

        {/* Optional 1-Question Check */}
        {item.quiz && (
          <div className="mt-5 border-t border-zinc-800/90 pt-4">
            <p className="font-mono text-[10.5px] uppercase tracking-widest text-zinc-500">
              Quick Check
            </p>
            <p className="mt-1.5 text-sm font-semibold leading-snug text-zinc-100">
              {item.quiz.question}
            </p>
            <div className="mt-3 space-y-2">
              {item.quiz.options.map((opt, idx) => {
                const answered = selectedOption !== null;
                const isCorrect = idx === item.quiz!.answerIndex;
                const isPicked = idx === selectedOption;
                let cls =
                  "border-zinc-800 bg-zinc-900/60 text-zinc-200 hover:bg-zinc-900";
                if (answered) {
                  if (isCorrect) {
                    cls = "border-emerald-600/70 bg-emerald-950/50 text-emerald-200";
                  } else if (isPicked) {
                    cls = "border-rose-600/70 bg-rose-950/50 text-rose-200";
                  } else {
                    cls = "border-zinc-900 bg-zinc-950 text-zinc-500";
                  }
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectOption(idx)}
                    disabled={answered}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs leading-snug transition ${cls}`}
                  >
                    <span>{opt}</span>
                    {answered && isCorrect && (
                      <Check className="h-4 w-4 shrink-0 text-emerald-400" />
                    )}
                    {answered && isPicked && !isCorrect && (
                      <X className="h-4 w-4 shrink-0 text-rose-400" />
                    )}
                  </button>
                );
              })}
            </div>
            {selectedOption !== null && (
              <p className="mt-3 rounded-xl bg-zinc-900 p-3 text-xs leading-relaxed text-zinc-300">
                {item.quiz.explanation}
              </p>
            )}
          </div>
        )}

        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-700/80 bg-zinc-900 py-3 text-sm font-medium text-zinc-100 transition hover:bg-zinc-800 active:scale-[0.99]"
        >
          <span>{item.kind === "youtube" ? "YouTube에서 보기" : "원문 보기"}</span>
          <ArrowUpRight className="h-4 w-4 text-zinc-400" />
        </a>

        {item.kind === "youtube" && onEmbedError && (
          <button
            type="button"
            onClick={() => {
              onEmbedError(item);
              onClose();
            }}
            className="mt-2.5 w-full py-2 text-center text-xs text-zinc-500 hover:text-zinc-300"
          >
            영상이 재생되지 않나요? 피드에서 숨기기
          </button>
        )}
      </div>
    </div>
  );
}
