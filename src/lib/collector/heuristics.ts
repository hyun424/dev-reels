import type { CardSlide, ItemTier } from "../types";

const NOISE_PATTERNS = [
  /채용\s*(공고|안내|모집)/i,
  /인턴\s*모집/i,
  /정기\s*점검/i,
  /hiring|we(?:'| a)re hiring|open roles?/i,
  /press release/i,
  /딩크|브이로그|vlog|결혼\s*생활|신혼|연봉\s*\d+억|부자\s*되는|퇴사\s*브이로그/i,
  /구독자\s*(감사|이벤트|기념)|강의\s*(오픈|출시|런칭|할인)|채널\s*공지|leaving\s+inflearn|인프런.*떠나/i,
  /\b(masterclass|webinar|live\s*stream|livestream|announcing|bootcamp|podcast\s*ep|giveaway|merch)\b|웨비나|특강\s*모집|부트캠프\s*모집/i,
];

const PROMO_OR_INTRO_RE = new RegExp(
  [
    // URLs & promos
    "https?:\\/\\/",
    "subscribe|newsletter|sponsor(?:ed)?|patreon|discord\\.gg|merch|coupon|promo\\s*code|affiliate",
    "use\\s+code\\s+[A-Z0-9]+|free\\s+credits|brought\\s+to\\s+you\\s+by",
    "^(?:try|build\\s+with|start\\s+building|get\\s+started\\s+with|sign\\s+up|visit|download|learn\\s+more|check\\s+out)\\b",
    "구독과\\s*좋아요|알림\\s*설정|강의\\s*링크|할인\\s*코드|유료\\s*광고",
    // Blog boilerplate / author greetings
    "^ai\\s+generated\\s+image",
    "^(?:hi|hello|hey)[,!\\s]+(?:i(?:'|’)m|my\\s+name\\s+is|welcome)",
    "^(?:안녕하세요|반갑습니다|들어가며|들어가기\\s*앞서|시작하며|목차)",
    "(?:개발하고\\s*있는|근무하고\\s*있는|담당하고\\s*있는|맡고\\s*있는|맡았던|일하고\\s*있는).{0,25}(?:입니다|예요|에요)\\.?$",
    "^hacker\\s+news\\s*인기\\s*글",
    "^(?:it\\s+works\\s+with|message\\s+body\\s+text)",
  ].join("|"),
  "i"
);

const TAG_RULES: Array<{ tag: string; boost: number; pattern: RegExp }> = [
  { tag: "Kubernetes", boost: 2.2, pattern: /\b(k8s|k3s|kubernetes|kube|helm|argo\s*cd|istio|cilium|pod|ingress|etcd)\b|쿠버네티스/i },
  { tag: "Docker", boost: 1.6, pattern: /\b(docker|containerd|dockerfile|oci|podman|compose)\b|도커|컨테이너/i },
  { tag: "인프라", boost: 2.0, pattern: /\b(infra|proxmox|terraform|ansible|nginx|traefik|envoy|cloudflare|aws|gcp|cloud|cdn|load\s*balanc|observability|prometheus|grafana|ebpf|devops|sre)\b|인프라|장애\s*회고|무중단|트래픽/i },
  { tag: "DevOps", boost: 1.5, pattern: /\b(devops|ci\/cd|github\s*actions|gitops|sre|deployment|canary|monitoring)\b|배포|모니터링/i },
  { tag: "Linux", boost: 1.8, pattern: /\b(linux|kernel|ubuntu|systemd|cgroup|namespace|epoll|tcp|socket|shell|bash|ssh)\b|리눅스|커널/i },
  { tag: "Database", boost: 2.0, pattern: /\b(postgres|postgresql|mysql|sqlite|innodb|mvcc|vacuum|b\+?-?tree|sql|index|sharding|replication|wal|transaction|isolation|nosql|dynamodb|opensearch|elasticsearch|documentdb)\b|데이터베이스|인덱스|트랜잭션|쿼리\s*튜닝/i },
  { tag: "Redis", boost: 1.6, pattern: /\b(redis|valkey|memcached|cache|caching|stampede)\b|레디스|캐시|캐싱/i },
  { tag: "Kafka", boost: 1.5, pattern: /\b(kafka|rabbitmq|nats|message\s*queue|event[- ]driven|cdc|debezium)\b|카프카|메시지\s*큐/i },
  { tag: "시스템설계", boost: 2.1, pattern: /\b(system\s*design|architecture|microservice|msa|scalab|high\s*availability|rate\s*limit|consistent\s*hash|idempoten|cqrs|saga)\b|아키텍처|시스템\s*설계|대규모\s*트래픽|설계/i },
  { tag: "분산시스템", boost: 1.9, pattern: /\b(distributed|consensus|raft|paxos|cap\s*theorem|fencing|leader\s*election|quorum|split\s*brain)\b|분산\s*(시스템|락|트랜잭션)/i },
  { tag: "백엔드", boost: 1.8, pattern: /\b(backend|api|grpc|rest|graphql|spring|node\.?js|golang|go\b|rust|java|python|fastapi|concurrency|worker|queue|typescript|react|next\.?js|javascript|code|coding|programming|developer|software|framework|git|github)\b|백엔드|서버|개발자|코딩|프로그래밍|프레임워크/i },
  { tag: "네트워크", boost: 1.8, pattern: /\b(http\/?[23]|quic|tls|ssl|dns|bgp|tcp|udp|websocket|proxy|vpn|wireguard|tailscale|zero\s*trust|oauth)\b|네트워크|프로토콜/i },
  { tag: "보안", boost: 1.3, pattern: /\b(security|oauth|jwt|auth|xss|csrf|ddos|encryption|cve|vulnerability)\b|보안|인증/i },
  { tag: "CS", boost: 1.8, pattern: /\b(algorithm|data\s*structure|operating\s*system|compiler|memory|gc|garbage\s*collect|thread|coroutine|cpu|gpu|tpu|cache\s*line|lock[- ]free|binary|computer)\b|자료구조|알고리즘|운영체제|메모리|동시성/i },
  { tag: "AI/LLM", boost: 1.2, pattern: /\b(llm|ai\s*agent|rag|mcp|claude|gemini|openai|gpt|transformer|vector\s*db|inference|model)\b|에이전트|인공지능|\bAI\b/i },
  { tag: "트렌드", boost: 0.6, pattern: /\b(release|open\s*source|2025|2026|2027|benchmark|migration|postmortem)\b|오픈소스|벤치마크|회고|전환/i },
];

export function isNoiseTitle(title: string): boolean {
  return NOISE_PATTERNS.some((re) => re.test(title));
}

export function hasTechSignal(title: string, text: string): boolean {
  const combined = `${title} ${text.slice(0, 600)}`;
  return TAG_RULES.some((r) => r.tag !== "트렌드" && r.pattern.test(combined));
}

/** Feeds sometimes carry unreadable dates. One bad date must not fail the whole source. */
export function toIsoDate(raw: string | null | undefined): string | null {
  const ms = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

export function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<(?:br|\/p|\/li|\/div|\/h[1-6])[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

export function classifyTagsAndScore(
  title: string,
  text: string,
  seedTags: string[] = []
): { tags: string[]; relevanceScore: number } {
  const combined = `${title} ${text.slice(0, 1200)}`;
  const matched: Array<{ tag: string; boost: number }> = [];

  for (const rule of TAG_RULES) {
    if (rule.pattern.test(combined)) {
      matched.push({ tag: rule.tag, boost: rule.boost });
    }
  }

  matched.sort((a, b) => b.boost - a.boost);

  const tagSet = new Set<string>();
  for (const m of matched.slice(0, 4)) {
    tagSet.add(m.tag);
  }
  for (const st of seedTags) {
    if (tagSet.size >= 4) break;
    tagSet.add(st);
  }
  if (tagSet.size === 0) {
    tagSet.add("트렌드");
  }

  const rawScore =
    5.5 +
    matched.slice(0, 3).reduce((acc, m) => acc + m.boost * 0.75, 0) +
    (title.length > 18 ? 0.3 : 0);

  return {
    tags: Array.from(tagSet).slice(0, 4),
    relevanceScore: Math.round(Math.min(9.8, Math.max(4.0, rawScore)) * 10) / 10,
  };
}

export function computeTier(publishedAt: string | null): ItemTier {
  if (!publishedAt) return "fresh";
  const ts = Date.parse(publishedAt);
  if (Number.isNaN(ts)) return "fresh";
  const ageDays = (Date.now() - ts) / (1000 * 60 * 60 * 24);
  return ageDays <= 14 ? "fresh" : "archive";
}

export function estimateReadTime(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const koreanChars = (text.match(/[가-힣]/g) || []).length;
  const effectiveMinutes = Math.max(words / 220, koreanChars / 500);
  return Math.max(2, Math.min(18, Math.round(effectiveMinutes) || 3));
}

function splitCleanSentences(text: string, title: string): string[] {
  const withoutUrls = text.replace(/https?:\/\/\S+/gi, " ");
  // Split by newlines, bullet symbols, OR sentence-ending punctuation (including Korean ~함/~임/~됨)
  const rawChunks = withoutUrls
    .split(/\n+|(?<=[.!?])\s+|(?<=[다요죠함임됨음])\s+(?=[가-힣A-Z0-9"'(])|\s*[•·▪]\s+/)
    .map((s) =>
      s
        .replace(/^(?:[-*•·▪]+\s*|\d+[.)]\s+)/, "")
        .replace(/\s+/g, " ")
        .trim()
    );

  const titleLower = title.toLowerCase().trim();
  const seen = new Set<string>();
  const valid: string[] = [];

  for (const chunk of rawChunks) {
    if (chunk.length < 22 || chunk.length > 260) continue;
    const lower = chunk.toLowerCase();
    if (lower === titleLower || titleLower.includes(lower)) continue;
    if (PROMO_OR_INTRO_RE.test(chunk)) continue;
    // Skip chunks that are mostly punctuation/symbols
    if ((chunk.match(/[가-힣a-zA-Z0-9]/g) || []).length < 15) continue;
    if (seen.has(lower)) continue;
    seen.add(lower);
    valid.push(chunk);
  }

  return valid;
}

export function buildHeuristicSummary(
  title: string,
  cleanText: string,
  language: "ko" | "en",
  kind: "blog" | "youtube"
): { hookTitle: string; summaryBullets: string[]; slides: CardSlide[] } {
  const sentences = splitCleanSentences(cleanText, title);

  // Copyright safe-line for public curation: keep external blog previews to 2-3 concise lines
  // (no multi-slide verbatim reproduction of external articles — drive readers to the original link!).
  const bullets: string[] = sentences
    .slice(0, 3)
    .map((s) => (s.length > 155 ? `${s.slice(0, 152)}...` : s));

  if (bullets.length === 0) {
    const flat = cleanText
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/\s+/g, " ")
      .trim();

    if (kind === "blog") {
      if (flat.length >= 24 && !PROMO_OR_INTRO_RE.test(flat)) {
        bullets.push(flat.length > 180 ? `${flat.slice(0, 177)}...` : flat);
      } else {
        bullets.push(
          language === "ko"
            ? "원문 글에서 핵심 배경과 상세 구현 내용을 확인할 수 있습니다."
            : "원문 영문 아티클에서 상세 아키텍처와 배경을 확인할 수 있습니다."
        );
      }
    } else {
      bullets.push(
        language === "en"
          ? "영문 개발 영상입니다. YouTube에서 자막과 함께 자세히 볼 수 있습니다."
          : "짧은 개발 영상입니다."
      );
    }
  }

  return {
    hookTitle: title.trim(),
    summaryBullets: bullets,
    slides: [],
  };
}
