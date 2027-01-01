import { z } from "zod";
import { logger } from "../logger";
import type { CardSlide, ItemKind, QuizData } from "../types";

export type LlmProvider = "gemini" | "openai" | "anthropic";

const EnrichedSchema = z.object({
  hookTitle: z.string().min(4).max(160),
  summaryBullets: z.array(z.string().min(4).max(240)).min(2).max(4),
  slides: z
    .array(
      z.object({
        heading: z.string().min(2).max(100),
        body: z.string().min(6).max(420),
        code: z.string().max(400).optional(),
      })
    )
    .max(3)
    .default([]),
  quiz: z
    .object({
      question: z.string().min(6).max(220),
      options: z.array(z.string().min(1).max(140)).length(4),
      answerIndex: z.number().int().min(0).max(3),
      explanation: z.string().min(6).max(260),
    })
    .nullable()
    .optional(),
  tags: z.array(z.string().min(1).max(24)).min(1).max(4),
  relevanceScore: z.number().min(1).max(10),
});

export type EnrichedOutput = z.infer<typeof EnrichedSchema>;

export function getActiveLlmProvider(): {
  provider: LlmProvider;
  apiKey: string;
  model: string;
} | null {
  const preferred = (process.env.LLM_PROVIDER || "gemini").toLowerCase() as LlmProvider;

  const candidates: Array<{ provider: LlmProvider; apiKey?: string; model: string }> = [
    {
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY,
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    },
    {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL || "gpt-4o-mini",
    },
    {
      provider: "anthropic",
      apiKey: process.env.ANTHROPIC_API_KEY,
      model: process.env.ANTHROPIC_MODEL || "claude-3-5-haiku-latest",
    },
  ];

  // Put preferred provider first, then fallback to any configured key
  candidates.sort((a, b) =>
    a.provider === preferred ? -1 : b.provider === preferred ? 1 : 0
  );

  for (const c of candidates) {
    if (c.apiKey && c.apiKey.trim().length > 5) {
      return { provider: c.provider, apiKey: c.apiKey.trim(), model: c.model };
    }
  }
  return null;
}

export function isLlmConfigured(): boolean {
  return getActiveLlmProvider() !== null;
}

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start !== -1 && end > start) {
    return trimmed.slice(start, end + 1);
  }
  return trimmed;
}

async function callLlmJson(systemPrompt: string, userPrompt: string): Promise<string | null> {
  const cfg = getActiveLlmProvider();
  if (!cfg) return null;

  if (cfg.provider === "gemini") {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      cfg.model
    )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.4,
          responseMimeType: "application/json",
        },
      }),
    });
    if (!res.ok) {
      throw new Error(`Gemini API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  }

  if (cfg.provider === "openai") {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? null;
  }

  // Anthropic
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": cfg.apiKey,
      "anthropic-version": "2023-06-01",
    },
    signal: AbortSignal.timeout(20000),
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: 1024,
      temperature: 0.4,
      system: systemPrompt,
      messages: [{ role: "user", content: userPrompt }],
    }),
  });
  if (!res.ok) {
    throw new Error(`Anthropic API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  return data.content?.find((c) => c.type === "text")?.text ?? null;
}

export async function enrichItemWithLlm(params: {
  title: string;
  sourceName: string;
  kind: ItemKind;
  language: "ko" | "en";
  contentText: string;
  existingTags: string[];
}): Promise<EnrichedOutput | null> {
  if (!isLlmConfigured()) return null;

  const isExternalBlog = params.kind === "blog";
  const systemPrompt = `너는 한국 개발자를 위한 '릴스형 테크 큐레이션' 에디터다.
사용자는 15초 만에 핵심 인사이트만 가볍게 훑고, 관심 있는 글은 원문 사이트로 이동해 직접 읽는다.
반드시 순수 JSON 객체 하나만 출력하라. 모든 텍스트는 자연스럽고 군더더기 없는 한국어로 직접 재작성하라(원문 문장을 그대로 복붙하지 말 것).
${isExternalBlog ? "외부 블로그 글은 저작권 보호를 위해 원문을 대체하지 않는 짧은 핵심 요약(2~3줄)만 작성하고 slides는 반드시 빈 배열 []로 반환하라." : ""}

JSON 스키마:
{
  "hookTitle": "호기심을 끄는 한국어 한 줄 요약 제목 (최대 55자)",
  "summaryBullets": ["핵심 인사이트 1 (간결한 한 문장)", "핵심 인사이트 2", "핵심 인사이트 3"],
  "slides": ${isExternalBlog ? "[]" : '[{ "heading": "소제목", "body": "2~3문장 설명", "code": "선택: 짧은 코드" }]'},
  "quiz": {
    "question": "핵심 개념을 확인하는 1문제",
    "options": ["보기1", "보기2", "보기3", "보기4"],
    "answerIndex": 0,
    "explanation": "한 줄 해설"
  },
  "tags": ["최대 3개 태그: 예) Kubernetes, 인프라, 백엔드, Database, 네트워크, 시스템설계, CS, Linux, Redis, 트렌드"],
  "relevanceScore": 8.5
}
개발 실무·CS 가치가 높을수록 relevanceScore를 7~10점으로 매겨라.`;

  const userPrompt = `출처: ${params.sourceName} (${params.kind}, 원문 언어: ${params.language})
원제: ${params.title}
기존 태그: ${params.existingTags.join(", ")}
본문/설명 발췌:
${params.contentText.slice(0, 3200)}

위 내용을 15초 만에 훑는 한국어 릴스 카드뉴스 + 선택형 1문제 퀴즈로 요약해줘.`;

  const cfg = getActiveLlmProvider();
  const startedMs = Date.now();
  try {
    const raw = await callLlmJson(systemPrompt, userPrompt);
    if (!raw) return null;
    const parsed = JSON.parse(extractJsonObject(raw));
    const validated = EnrichedSchema.safeParse(parsed);
    if (!validated.success) {
      logger.warn("llm.invalid_schema", "LLM 응답 JSON 스키마 검증 실패", {
        provider: cfg?.provider,
        model: cfg?.model,
        title: params.title.slice(0, 80),
        durationMs: Date.now() - startedMs,
      });
      return null;
    }
    logger.info("llm.enrich_ok", `AI 요약 생성 완료: ${params.sourceName}`, {
      provider: cfg?.provider,
      model: cfg?.model,
      title: params.title.slice(0, 80),
      durationMs: Date.now() - startedMs,
    });
    return validated.data;
  } catch (err) {
    logger.error("llm.enrich_error", "AI 요약 호출 실패", {
      provider: cfg?.provider,
      model: cfg?.model,
      title: params.title.slice(0, 80),
      durationMs: Date.now() - startedMs,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function generateDynamicStudyCard(params: {
  topicName: string;
  preferredTags: string[];
  avoidTitles: string[];
}): Promise<{
  title: string;
  hookTitle: string;
  summaryBullets: string[];
  slides: CardSlide[];
  quiz: QuizData | null;
  tags: string[];
  referenceUrl: string;
} | null> {
  if (!isLlmConfigured()) return null;

  const systemPrompt = `너는 한국 개발자를 위한 '릴스형 CS & 시스템 설계 카드' 크리에이터다.
반드시 순수 JSON 객체 하나만 출력하라. 실무에서 자주 부딪히는 고전 CS, 인프라, DB, 네트워크, 분산시스템 핵심 개념 1가지를 골라 15초 릴스 카드로 만들어라.

JSON 스키마:
{
  "title": "주제 공식 명칭",
  "hookTitle": "흥미를 유발하는 한국어 한 줄 제목 (최대 55자)",
  "summaryBullets": ["핵심 1", "핵심 2", "핵심 3"],
  "slides": [
    { "heading": "실전 포인트", "body": "2~3문장 직관적 설명", "code": "짧은 예시/도식 (선택)" }
  ],
  "quiz": {
    "question": "가벼운 1문제",
    "options": ["보기1", "보기2", "보기3", "보기4"],
    "answerIndex": 0,
    "explanation": "한 줄 해설"
  },
  "tags": ["태그1", "태그2", "태그3"],
  "referenceUrl": "공식 문서 또는 위키백과 URL (https://...)"
}`;

  const userPrompt = `주제 카테고리: ${params.topicName}
선호 태그: ${params.preferredTags.join(", ") || "Kubernetes, 백엔드, Database, 네트워크, CS"}
이미 존재하는 제목(중복 금지): ${params.avoidTitles.slice(0, 25).join(" | ")}

위 제목들과 겹치지 않는 알짜 고전 CS 또는 실무 인프라/백엔드 개념 1개를 만들어줘.`;

  try {
    const raw = await callLlmJson(systemPrompt, userPrompt);
    if (!raw) return null;
    const obj = JSON.parse(extractJsonObject(raw));
    const schema = EnrichedSchema.extend({
      title: z.string().min(3).max(120),
      referenceUrl: z.string().url().optional(),
    }).omit({ relevanceScore: true });

    const validated = schema.safeParse(obj);
    if (!validated.success) return null;
    return {
      title: validated.data.title,
      hookTitle: validated.data.hookTitle,
      summaryBullets: validated.data.summaryBullets,
      slides: validated.data.slides,
      quiz: validated.data.quiz ?? null,
      tags: validated.data.tags,
      referenceUrl: validated.data.referenceUrl || "https://developer.mozilla.org/",
    };
  } catch (err) {
    logger.error("llm.generate_error", "동적 CS 카드 생성 실패", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}
