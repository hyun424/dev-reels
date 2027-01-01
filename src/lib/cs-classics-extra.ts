import type { CsClassicSeed } from "./cs-classics";

export const CS_CLASSICS_EXTRA: CsClassicSeed[] = [
  {
    externalId: "cs:lsm-tree-vs-btree",
    sourceName: "DB & Storage Classic",
    title: "LSM-Tree vs B+Tree: RocksDB·Cassandra가 쓰기에 미친 듯이 빠른 이유",
    hookTitle: "랜덤 디스크 쓰기를 순차 Append로 바꾼 LSM-Tree의 비밀",
    url: "https://en.wikipedia.org/wiki/Log-structured_merge-tree",
    tags: ["Database", "CS", "시스템설계"],
    summaryBullets: [
      "B+Tree는 수정할 때마다 디스크의 해당 4KB 페이지를 찾아 덮어써야 해(랜덤 I/O) 대량 쓰기에 한계가 있다.",
      "LSM-Tree는 메모리(MemTable)와 WAL에 순차 기록(Append-only)한 뒤, 꽉 차면 정렬된 불변 파일(SSTable)로 디스크에 덤프한다.",
      "쓰기는 압도적으로 빠르지만 읽을 때 여러 SSTable을 뒤져야 하므로 Bloom Filter와 백그라운드 Compaction이 핵심이다.",
    ],
    slides: [
      {
        heading: "쓰기 경로: 랜덤 I/O 제거",
        body: "쓰기 요청이 오면 ① 장애 복구용 WAL에 순차 Append ② 메모리 정렬 트리(MemTable: Red-Black/SkipList)에 삽입하면 끝입니다. 디스크 헤드 이동이나 페이지 분할 없이 즉각 응답하므로 초당 수십만 건 로그·시계열·채팅 쓰기를 소화합니다.",
        code: `Write → WAL (순차 Append) + MemTable (RAM)\n         └─ 가득 차면 Flush → L0 SSTable (디스크, 불변)\n                                └─ Compaction → L1 → L2 ...`,
      },
      {
        heading: "읽기 증폭을 막는 비밀 병기: Bloom Filter",
        body: "최신 키를 찾으려면 MemTable → L0 → L1 → L2 SSTable을 차례로 찾아야 합니다. 각 SSTable 앞에 메모리 몇 KB짜리 Bloom Filter를 두어 '이 파일엔 해당 키가 절대 없음'을 즉시 걸러내 불필요한 디스크 읽기를 99% 없앱니다.",
      },
      {
        heading: "공짜는 없다: Compaction과 Write Amplification",
        body: "삭제도 바로 지우지 않고 'Tombstone(묘비)' 마커를 쓸 뿐이며, 백그라운드 Compaction이 겹치는 키와 묘비를 합쳐 새 SSTable로 병합합니다. Compaction이 몰리면 디스크 I/O 대역폭을 크게 먹어 읽기 p99가 튈 수 있습니다.",
      },
      {
        heading: "언제 B+Tree, 언제 LSM-Tree?",
        body: "읽기 비중이 높고 예측 가능한 지연시간·트랜잭션이 중요하면 B+Tree(PostgreSQL, MySQL). 로그·메트릭·채팅·센서처럼 쓰기 폭탄이 쏟아지는 워크로드는 LSM-Tree(RocksDB, Cassandra, ScyllaDB, ClickHouse 계열)가 압도적입니다.",
      },
    ],
    quiz: {
      question: "LSM-Tree 기반 DB에서 존재하지 않는 키를 조회할 때 수많은 SSTable을 불필요하게 디스크에서 읽지 않도록 앞단에서 걸러주는 자료구조는?",
      options: ["Linked List", "Bloom Filter", "Min Heap", "Trie"],
      answerIndex: 1,
      explanation: "Bloom Filter는 '확실히 없음(False Negative 0%)'을 빠르게 판별해 불필요한 SSTable 디스크 읽기를 생략하게 해줍니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:cpu-cache-false-sharing",
    sourceName: "CS & Systems Classic",
    title: "CPU 캐시 라인(64B)과 False Sharing",
    hookTitle: "같은 배열의 옆 칸을 수정했을 뿐인데 멀티스레드가 5배 느려지는 이유",
    url: "https://en.wikipedia.org/wiki/False_sharing",
    tags: ["CS", "OS", "백엔드"],
    summaryBullets: [
      "CPU가 메인 RAM에서 데이터를 가져올 때는 1바이트가 아니라 64바이트 묶음(Cache Line) 단위로 L1/L2 캐시에 올린다.",
      "서로 다른 CPU 코어의 스레드가 논리적으론 다른 변수(예: `a`, `b`)를 수정해도 같은 64B 캐시 라인에 붙어 있으면 캐시 일관성(MESI) 무효화가 연쇄 발생한다.",
      "이게 바로 False Sharing이며, 고성능 카운터나 링 버퍼(Disruptor)에서는 64바이트 패딩(`@Contended`)으로 변수를 떼어놓는다.",
    ],
    slides: [
      {
        heading: "메모리 계층 속도 차이 (체감 비유)",
        body: "L1 캐시 접근이 1초(약 1ns)라면, L2는 4초, L3는 15초, 메인 RAM은 무려 100초(100ns), NVMe SSD는 1.5일입니다. 그래서 현대 CPU 성능의 절반은 '얼마나 캐시 친화적으로 데이터를 배치했는가'에서 결정됩니다.",
        code: `L1 Cache : ~1 ns    (코어 전용, 32~64KB)\nL2 Cache : ~4 ns    (코어 전용, 256KB~1MB)\nL3 Cache : ~15 ns   (코어 공유, 16~64MB)\nMain RAM : ~100 ns  (L1 대비 100배 느림!)`,
      },
      {
        heading: "False Sharing이 터지는 구조",
        body: "스레드 1은 `counters[0]`만, 스레드 2는 `counters[1]`만 증가시켜도 두 정수는 8바이트씩 붙어 있어 같은 64바이트 캐시 라인에 들어갑니다. 코어 1이 쓰면 코어 2의 캐시 라인 전체가 무효화(Invalidate)되어 매번 L3/RAM에서 다시 퍼와야 합니다.",
      },
      {
        heading: "실전 해결: 캐시 라인 패딩 & 순차 접근",
        body: "Java의 `LongAdder` / `@Contended`, Rust의 `#[repr(align(64))]`, C++의 `alignas(64)`로 핫 변수를 별도 64바이트 라인에 격리합니다. 또한 LinkedList보다 메모리에 연속 배치된 Array/Vec 순회가 CPU 프리페처 덕에 수배~수십 배 빠릅니다.",
      },
    ],
    quiz: {
      question: "서로 다른 스레드가 독립된 두 변수를 각각 수정하는데도, 두 변수가 CPU의 같은 64바이트 캐시 라인에 위치해 캐시 무효화가 반복되며 성능이 급락하는 현상은?",
      options: ["Memory Leak", "False Sharing", "Thrashing", "Race Condition"],
      answerIndex: 1,
      explanation: "논리적으로는 공유하지 않지만 물리적 64바이트 캐시 라인을 공유해 MESI 프로토콜 무효화가 빈발하는 현상을 False Sharing이라고 합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:zero-copy-sendfile",
    sourceName: "OS & Backend Classic",
    title: "Zero-Copy(sendfile) — Kafka와 Nginx가 미친 듯이 빠른 비결",
    hookTitle: "디스크 파일을 소켓으로 보낼 때 데이터 복사를 4번에서 2번으로 줄이는 법",
    url: "https://developer.ibm.com/articles/j-zerocopy/",
    tags: ["Linux", "Kafka", "OS", "백엔드"],
    summaryBullets: [
      "일반 `read()` + `write()`로 파일을 전송하면 디스크 → 커널 버퍼 → 유저 앱 버퍼 → 소켓 버퍼 → NIC로 4번 복사 + 4번 컨텍스트 스위칭이 발생한다.",
      "Linux `sendfile()`(Zero-Copy)은 데이터를 유저 공간으로 아예 올리지 않고 커널 Page Cache에서 바로 NIC(DMA)로 쏜다.",
      "Kafka가 메시지를 브로커 메모리에서 가공하지 않고 디스크 로그 그대로 컨슈머에 초당 기가바이트 단위로 쏘는 핵심 비결이다.",
    ],
    slides: [
      {
        heading: "기존 read() + write()의 낭비",
        body: "정적 파일 서빙이나 Kafka 메시지 전송처럼 내용을 바꿀 필요가 없는데도, 일반 I/O는 커널 버퍼의 데이터를 굳이 유저 공간으로 복사했다가 곧바로 다시 커널 소켓 버퍼로 복사해 CPU와 메모리 대역폭을 낭비합니다.",
        code: `[일반 I/O: 복사 4회 · 전환 4회]\nDisk ─DMA→ Kernel ─CPU→ User ─CPU→ Socket ─DMA→ NIC\n\n[Zero-Copy sendfile + SG-DMA: CPU 복사 0회!]\nDisk ─DMA→ Kernel Page Cache ───DMA───→ NIC`,
      },
      {
        heading: "Scatter-Gather DMA까지 합치면 CPU 복사 0회",
        body: "NIC가 Scatter-Gather DMA를 지원하면 커널은 Page Cache의 메모리 주소(포인터)와 길이만 소켓 버퍼에 넘기고, 실제 바이트 전송은 DMA 엔진이 CPU 개입 없이 직접 NIC로 옮깁니다.",
      },
      {
        heading: "주의점: TLS 암호화와의 관계",
        body: "유저 공간에서 OpenSSL로 TLS 암호화를 직접 해야 한다면 데이터가 유저 공간으로 올라와야 해 Zero-Copy 이점이 줄어듭니다. 그래서 최신 Nginx/Linux는 커널 안에서 암호화까지 처리하는 `kTLS` + `sendfile`을 조합합니다.",
      },
    ],
    quiz: {
      question: "Linux의 `sendfile()` 기반 Zero-Copy가 대용량 파일 전송이나 Kafka 브로커 성능을 크게 높이는 핵심 원리는?",
      options: [
        "디스크를 아예 사용하지 않고 RAM에만 영구 저장해서",
        "데이터를 유저 공간 버퍼로 복사하지 않고 커널 Page Cache에서 네트워크 장치로 직접 전달해서",
        "TCP 체크섬 검증을 생략해서",
        "파일을 자동으로 10배 압축해서",
      ],
      answerIndex: 1,
      explanation: "Zero-Copy는 커널↔유저 공간 간의 불필요한 CPU 메모리 복사와 컨텍스트 스위칭을 제거해 처리량을 극대화합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-connection-pool-sizing",
    sourceName: "DB & Backend Classic",
    title: "DB Connection Pool(HikariCP) 적정 크기 공식",
    hookTitle: "DB 커넥션 풀을 100개로 늘렸더니 오히려 서버가 더 느려지는 이유",
    url: "https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing",
    tags: ["Database", "백엔드", "시스템설계"],
    summaryBullets: [
      "PostgreSQL/MySQL은 커넥션 1개당 메모리와 OS 프로세스/스레드를 점유한다. 커넥션이 너무 많으면 DB CPU가 컨텍스트 스위칭과 락 경합에 질식한다.",
      "HikariCP 공식 권장 공식은 `connections = (core_count * 2) + effective_spindle_count` — 4코어 DB면 의외로 10~20개가 최적이다!",
      "트래픽이 1만 명이어도 짧은 쿼리(5ms)를 커넥션 15개로 빠르게 회전시키면 초당 3,000 TPS를 안정적으로 뽑는다.",
    ],
    slides: [
      {
        heading: "커넥션 풀을 크게 잡으면 벌어지는 참사",
        body: "4코어 DB에 API Pod 10대가 각자 커넥션 풀 50개씩 열면 DB 커넥션이 500개입니다. 트래픽이 몰리면 500개 쿼리가 동시에 4개 CPU 코어와 버퍼 풀 락을 놓고 싸우면서 전체 응답 속도가 수 초로 무너집니다.",
      },
      {
        heading: "작은 풀이 빠른 수학적 이유 (Little's Law)",
        body: "쿼리 1개가 평균 2ms 걸린다면 커넥션 단 1개로 초당 500건, 10개면 초당 5,000건을 처리합니다. 10,000명이 동시 접속해도 실제로 '바로 이 밀리초에 DB 쿼리를 실행 중인' 사람은 극소수입니다.",
        code: `# HikariCP 경험 공식 (SSD 기준)\n전체 DB 적정 커넥션 수 ≈ (DB CPU 코어 수 × 2) + 1\n\n# 예: DB 8코어, API Pod 4대라면\n→ Pod당 maximumPoolSize = 4 ~ 8 (총 16 ~ 32개)`,
      },
      {
        heading: "커넥션 풀 고갈(Leak)을 막는 3가지 습관",
        body: "① `@Transactional` 안에서 외부 HTTP API 호출(결제/LLM 등) 금지 — 외부 응답 5초 동안 DB 커넥션을 쥐고 놓지 않습니다! ② `connectionTimeout`을 짧게(예: 3~5초) 둬서 빠른 실패 유도 ③ PostgreSQL 앞단엔 PgBouncer(트랜잭션 풀링) 검토.",
      },
    ],
    quiz: {
      question: "애플리케이션에서 DB 커넥션 풀 크기를 DB CPU 코어 수 대비 과도하게(예: 수백 개) 늘렸을 때 흔히 발생하는 문제는?",
      options: [
        "SQL 문법 오류가 발생한다",
        "DB 서버의 컨텍스트 스위칭과 락 경합, 메모리 점유가 급증해 오히려 처리량이 떨어진다",
        "인덱스가 자동으로 삭제된다",
        "네트워크 패킷 크기가 2배가 된다",
      ],
      answerIndex: 1,
      explanation: "DB의 물리 코어와 디스크 I/O 처리 능력은 한정되어 있으므로, 적정 수를 넘긴 동시 커넥션은 스위칭과 경합 비용만 키워 성능을 저하시킵니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:orm-n-plus-1",
    sourceName: "DB & Backend Classic",
    title: "ORM N+1 쿼리 문제와 실전 해결 패턴",
    hookTitle: "게시글 20개 조회했는데 DB 쿼리가 21번 나가는 이유 (N+1)",
    url: "https://en.wikipedia.org/wiki/Object%E2%80%93relational_mapping",
    tags: ["Database", "백엔드"],
    summaryBullets: [
      "부모 목록(1번 쿼리)을 가져온 뒤, 각 부모의 연관 자식(댓글·작성자)을 지연 로딩(Lazy)으로 루프마다 조회하면 총 N+1번 쿼리가 터진다.",
      "로컬에선 데이터가 5건이라 멀쩡하지만 운영에서 100건만 되어도 DB 왕복 101회로 API가 몇 초씩 느려진다.",
      "해결: ToOne 관계는 JOIN(Fetch Join), 1:N 컬렉션+페이징은 `IN` 절 배치 페칭(`batch_size`)이나 2단계 쿼리로 푼다.",
    ],
    slides: [
      {
        heading: "눈에 안 띄게 터지는 N+1 구조",
        body: "ORM(JPA, Prisma, Drizzle, Django)에서 목록을 가져온 뒤 직렬화 단계에서 `post.author.name`을 접근하는 순간, 20개 게시글에 대해 `SELECT * FROM users WHERE id = ?`가 20번 연속 발사됩니다.",
        code: `-- 1번: 게시글 20개 조회\nSELECT * FROM posts LIMIT 20;\n-- +20번: 각 작성자마다 개별 쿼리 폭발!\nSELECT * FROM users WHERE id = 1;\nSELECT * FROM users WHERE id = 2; ...`,
      },
      {
        heading: "1:N Fetch Join + LIMIT(페이징)의 치명적 함정",
        body: "게시글 1개에 댓글이 50개 달렸을 때 `LEFT JOIN comments LIMIT 20`을 걸면 SQL은 '조인된 20행'을 자르므로 게시글 1개조차 다 못 가져옵니다. JPA는 이를 피하려 **테이블 전체를 앱 메모리에 다 올려서 페이징**해 OOM 장애를 냅니다!",
      },
      {
        heading: "실무 정석 해결법: 2-Step IN 쿼리 (Batch Fetching)",
        body: "① 먼저 부모 테이블만 `LIMIT 20`으로 깔끔히 조회해 `postIds` 20개를 뽑고 ② 자식 테이블은 `WHERE post_id IN (1, 2, ..., 20)` 딱 1번으로 묶어와 앱 메모리에서 매핑하세요. 총 쿼리 2번, 카테시안 곱 0, 페이징 100% 정확!",
      },
    ],
    quiz: {
      question: "1:N 관계(게시글-댓글)를 페이지네이션(`LIMIT 20`)과 함께 조회할 때 N+1 문제와 메모리 과다 적재를 모두 피하는 가장 안전한 패턴은?",
      options: [
        "게시글 1건마다 루프를 돌며 댓글을 개별 조회한다",
        "부모 20건을 먼저 페이징 조회한 뒤, 얻은 ID 목록으로 자식을 `WHERE post_id IN (...)` 1번의 쿼리로 일괄 조회한다",
        "모든 테이블을 CROSS JOIN 한다",
        "인덱스를 모두 제거한다",
      ],
      answerIndex: 1,
      explanation: "1:N 조인에 LIMIT을 걸면 행 뻥튀기로 페이징이 깨지므로, 부모 ID를 먼저 페이징하고 자식을 IN 절 배치 쿼리로 가져오는 2-step 방식이 정석입니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:oauth2-jwt-refresh-rotation",
    sourceName: "Backend & Security Classic",
    title: "JWT의 환상과 Refresh Token Rotation",
    hookTitle: "JWT는 Stateless라는데, 왜 로그아웃·탈취 대응엔 결국 DB/Redis가 필요할까?",
    url: "https://datatracker.ietf.org/doc/html/rfc9700",
    tags: ["보안", "백엔드", "네트워크"],
    summaryBullets: [
      "JWT는 서버 저장소 조회 없이 서명만 검증하는 장점이 있지만, 한 번 발급하면 만료 전까지 서버가 강제 폐기할 수 없다.",
      "그래서 Access Token은 수명을 짧게(5~15분) 두고, 장기 유지용 Refresh Token은 HttpOnly 쿠키 + DB/Redis에 보관한다.",
      "Refresh Token Rotation은 갱신 때마다 새 토큰을 발급하고 이전 토큰을 폐기해, 탈취된 구 토큰이 재사용되면 즉시 전체 세션을 무효화한다.",
    ],
    slides: [
      {
        heading: "JWT 페이로드는 암호화가 아니다!",
        body: "JWT의 Header와 Payload는 단순 Base64Url 인코딩이라 누구나 1초 만에 디코딩해 내용을 볼 수 있습니다. 비밀번호·주민번호 같은 민감정보는 절대 넣지 말고, 서명(Signature)은 '위변조 방지' 용도일 뿐임을 기억하세요.",
      },
      {
        heading: "어디에 저장할까? localStorage vs HttpOnly Cookie",
        body: "`localStorage`에 토큰을 두면 XSS 취약점 1줄로 해커가 토큰을 통째로 훔쳐갑니다. Refresh Token은 JS로 접근 불가능한 `HttpOnly; Secure; SameSite=Lax` 쿠키에 저장하는 것이 웹 보안 표준입니다.",
      },
      {
        heading: "Refresh Token Rotation과 재사용 탐지",
        body: "해커가 Refresh Token T1을 훔쳐 갱신(→ T2 발급)한 뒤, 정상 사용자가 T1으로 갱신을 시도하면 서버는 '이미 폐기된 T1이 또 왔다!'는 탈취 신호를 감지해 해당 토큰 패밀리(T1, T2 모두)를 즉시 강제 로그아웃시킵니다.",
        code: `정상 갱신: T1 제출 → T1 폐기, T2 발급\n탈취 감지: 이미 폐기된 T1 재제출 → T2 포함 세션 전체 폐기!`,
      },
    ],
    quiz: {
      question: "JWT 기반 인증에서 Access Token의 만료 시간을 짧게(예: 15분) 유지하고 별도의 Refresh Token을 두는 주된 이유는?",
      options: [
        "JWT 문자열 길이를 줄이기 위해",
        "발급된 JWT는 만료 전 강제 폐기가 어렵기 때문에 탈취 시 피해 창구를 최소화하기 위해",
        "HTTPS 없이 통신하기 위해",
        "브라우저 쿠키 크기 제한을 우회하기 위해",
      ],
      answerIndex: 1,
      explanation: "Stateless Access Token은 만료 전 즉각 무효화가 어려우므로 수명을 짧게 두고, 서버가 제어 가능한 Refresh Token으로 세션을 연장·폐기합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:circuit-breaker-backoff-jitter",
    sourceName: "Distributed Systems Classic",
    title: "Circuit Breaker와 Retry + Exponential Backoff + Jitter",
    hookTitle: "무작정 재시도(Retry)를 걸면 장애 난 서버에 DDoS를 쏘게 된다",
    url: "https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/",
    tags: ["분산시스템", "시스템설계", "백엔드", "인프라"],
    summaryBullets: [
      "하위 서비스가 느려졌을 때 모든 호출자가 즉시 3번씩 재시도하면 트래픽이 4배로 불어나는 Retry Storm이 터진다.",
      "재시도는 반드시 Exponential Backoff(1s→2s→4s)에 랜덤 Jitter를 섞어 재시도 시점을 분산시켜야 한다.",
      "에러율이 임계치를 넘으면 Circuit Breaker가 회로를 열어(Open) 아예 호출을 차단하고 빠른 실패/Fallback으로 전체 장애 전파를 막는다.",
    ],
    slides: [
      {
        heading: "왜 Jitter(랜덤 지연)가 필수일까?",
        body: "1,000대의 클라이언트가 동시에 타임아웃을 겪고 똑같이 '1초 후, 2초 후, 4초 후'에 재시도하면, 1초 뒤·2초 뒤마다 1,000개 요청이 파도처럼 동시에 꽂혀 복구 중인 서버를 계속 눕힙니다. 대기 시간에 랜덤값을 섞는 Full Jitter가 AWS Builders' Library 권장 표준입니다.",
        code: `// Exponential Backoff + Full Jitter\nconst cap = Math.min(maxDelayMs, baseMs * 2 ** attempt);\nconst sleepMs = Math.random() * cap;`,
      },
      {
        heading: "Circuit Breaker 3가지 상태 머신",
        body: "집 두꺼비집(차단기)과 같습니다. 정상일 땐 `Closed`, 최근 N건 중 실패율이 50%를 넘으면 `Open`(요청을 하위 서버에 안 보내고 즉시 Fallback 응답), 일정 시간 뒤 `Half-Open`으로 소수 요청만 흘려 복구 여부를 시험합니다.",
        code: `Closed (정상) ──[실패율 초과]──→ Open (즉시 차단)\n   ↑                                  │ [쿨다운 만료]\n   └──[시험 요청 성공]── Half-Open ←──┘`,
      },
      {
        heading: "타임아웃 설정의 기본 원칙",
        body: "타임아웃 없는 외부 HTTP 호출은 시한폭탄입니다. 연결 타임아웃(Connect, 예: 1~2초)과 읽기 타임아웃(Read, 예: 3~5초)을 반드시 분리 설정하고, 재시도는 **멱등한 요청(GET, 멱등키가 있는 POST)**에만 허용하세요.",
      },
    ],
    quiz: {
      question: "분산 환경에서 실패한 요청을 지수 백오프(Exponential Backoff)로 재시도할 때 Jitter(무작위 지연)를 추가하는 주된 이유는?",
      options: [
        "암호화 난수를 생성하기 위해",
        "다수의 클라이언트가 동일한 시점에 일제히 재시도해 서버에 부하가 몰리는 현상을 분산시키기 위해",
        "HTTP 상태 코드를 200으로 바꾸기 위해",
        "메모리 사용량을 절반으로 줄이기 위해",
      ],
      answerIndex: 1,
      explanation: "Jitter 없이 고정된 백오프만 쓰면 동시에 실패한 클라이언트들이 같은 순간에 몰려 Retry Storm을 일으킵니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:transactional-outbox-cdc",
    sourceName: "Distributed Systems Classic",
    title: "이중 쓰기(Dual Write) 문제와 Transactional Outbox 패턴",
    hookTitle: "DB 저장은 성공했는데 Kafka 발행이 실패하면? — Outbox & CDC",
    url: "https://microservices.io/patterns/data/transactional-outbox.html",
    tags: ["분산시스템", "Kafka", "Database", "시스템설계"],
    summaryBullets: [
      "하나의 요청에서 'DB 주문 저장'과 'Kafka 이벤트 발행'을 동시에 호출하면(Dual Write), 한쪽만 성공하고 다른 쪽이 실패해 데이터 불일치가 생긴다.",
      "Transactional Outbox는 이벤트를 Kafka에 바로 쏘지 않고, 같은 DB 트랜잭션 안에서 `outbox` 테이블에 함께 `INSERT`한다.",
      "별도 Relay 워커나 CDC(Debezium)가 `outbox` 테이블(또는 WAL/Binlog)을 읽어 Kafka로 안전하게 전달(At-least-once)한다.",
    ],
    slides: [
      {
        heading: "Dual Write가 왜 반드시 깨지는가?",
        body: "① DB 커밋 후 Kafka 발행 → 커밋 직후 서버가 죽으면 이벤트 영구 유실. ② Kafka 발행 후 DB 커밋 → DB 커밋이 실패하면 존재하지 않는 주문의 유령 이벤트가 전파됨. 서로 다른 두 저장소 간에는 2PC 없이 원자성이 깨집니다.",
      },
      {
        heading: "Transactional Outbox 구조",
        body: "같은 RDB 안의 두 테이블(`orders`, `outbox_events`)은 단일 ACID 트랜잭션으로 100% 함께 성공하거나 함께 롤백됩니다. 이후 백그라운드 릴레이나 Debezium이 DB 트랜잭션 로그(WAL/Binlog)를 tailing해 Kafka에 발행합니다.",
        code: `BEGIN;\n  INSERT INTO orders (...) VALUES (...);\n  INSERT INTO outbox_events (topic, payload) VALUES ('order.created', '...');\nCOMMIT; -- 둘 다 원자적으로 보장!\n\n[Debezium CDC] ──WAL/Binlog 읽기──→ Kafka 발행`,
      },
      {
        heading: "Polling Relay vs Log-tailing CDC (Debezium)",
        body: "초기엔 1초마다 `outbox` 테이블을 폴링하는 워커로 시작해도 충분합니다. 규모가 커져 DB 폴링 부하가 부담되면 WAL/Binlog를 비침투적으로 읽는 Debezium CDC로 전환하는 것이 실무 진화 경로입니다.",
      },
    ],
    quiz: {
      question: "Transactional Outbox 패턴이 DB 저장과 메시지 브로커(Kafka) 발행 사이의 데이터 불일치를 해결하는 핵심 원리는?",
      options: [
        "Kafka 대신 이메일로 이벤트를 보낸다",
        "비즈니스 데이터와 발행할 이벤트를 같은 DB의 단일 트랜잭션으로 함께 저장한 뒤 비동기로 브로커에 전달한다",
        "DB 트랜잭션을 아예 끄고 Auto-commit으로 바꾼다",
        "메시지를 클라이언트 브라우저 로컬스토리지에 보관한다",
      ],
      answerIndex: 1,
      explanation: "동일 RDB의 ACID 트랜잭션으로 비즈니스 상태와 Outbox 레코드의 원자성을 보장한 뒤, 별도 프로세스(Relay/CDC)가 안전하게 브로커로 전달합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:deadlock-gap-lock",
    sourceName: "OS & DB Classic",
    title: "교착 상태(Deadlock) 4가지 조건 & DB 락 순서 규칙",
    hookTitle: "서로 상대방 락을 기다리며 영원히 멈추는 Deadlock, 1가지 규칙으로 예방하기",
    url: "https://dev.mysql.com/doc/refman/8.4/en/innodb-deadlocks.html",
    tags: ["OS", "Database", "CS", "백엔드"],
    summaryBullets: [
      "Deadlock은 ① 상호 배제 ② 점유 대기 ③ 비선점 ④ 순환 대기 4가지 조건이 모두 동시에 성립할 때만 발생한다.",
      "실무에서 가장 쉽고 강력한 예방책은 4번(순환 대기)을 깨는 것 — 모든 트랜잭션이 항상 **동일한 순서(예: ID 오름차순)**로 락을 잡게 만든다.",
      "MySQL InnoDB에서는 존재하지 않는 레코드 사이 간격까지 잠그는 Gap Lock 때문에 예상치 못한 Deadlock이 자주 터진다.",
    ],
    slides: [
      {
        heading: "계좌 이체에서 1초 만에 재현되는 Deadlock",
        body: "트랜잭션 1이 계좌 A→B 송금(A 락 → B 대기), 동시에 트랜잭션 2가 계좌 B→A 송금(B 락 → A 대기)하면 순환 대기가 완성됩니다. 모든 송금 로직이 `min(A, B)`를 먼저 잠그고 `max(A, B)`를 나중에 잠그면 순환 대기가 수학적으로 불가능해집니다.",
        code: `// 순환 대기 원천 차단: 항상 ID 오름차순으로 락 획득\nconst [first, second] = fromId < toId ? [fromId, toId] : [toId, fromId];\nSELECT * FROM accounts WHERE id IN (first, second) ORDER BY id FOR UPDATE;`,
      },
      {
        heading: "MySQL InnoDB의 숨은 복병: Gap Lock",
        body: "Repeatable Read 격리 수준에서 InnoDB는 Phantom Read를 막기 위해 레코드 자체(Record Lock)뿐 아니라 인덱스 사이의 빈 구간(Gap Lock)을 함께 잠급니다(Next-Key Lock). `INSERT ... ON DUPLICATE KEY UPDATE`나 `DELETE WHERE non_unique_col = ?`에서 의외의 데드락이 자주 발생합니다.",
      },
      {
        heading: "데드락이 발생했을 때 DB의 대응과 앱 설계",
        body: "InnoDB와 PostgreSQL은 데드락 감지기(Wait-for Graph)가 사이클을 감지하면 변경량이 적은 트랜잭션 하나를 즉시 강제 롤백(Victim)시킵니다. 애플리케이션은 데드락 에러 코드(MySQL 1213, PG 40P01)를 잡았을 때 짧게 백오프 후 재시도하도록 짜두는 게 안전합니다.",
      },
    ],
    quiz: {
      question: "교착 상태(Deadlock)의 4가지 필요조건 중, 모든 트랜잭션이 항상 `ID 오름차순`으로 락을 획득하도록 강제함으로써 깨뜨리는 조건은?",
      options: ["상호 배제 (Mutual Exclusion)", "순환 대기 (Circular Wait)", "비선점 (No Preemption)", "기아 상태 (Starvation)"],
      answerIndex: 1,
      explanation: "모든 자원에 전역 순서를 부여하고 항상 같은 순서대로 락을 잡으면 A→B→A 형태의 순환 대기 고리가 절대 형성되지 않습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:bloom-filter-hll",
    sourceName: "CS & Data Structures Classic",
    title: "Bloom Filter & HyperLogLog — 메모리 수 KB로 수억 건 처리하기",
    hookTitle: "1억 명 방문자 중복 카운트를 RAM 12KB로 끝내는 확률적 자료구조",
    url: "https://redis.io/docs/latest/develop/data-types/probabilistic/",
    tags: ["CS", "시스템설계", "Redis", "백엔드"],
    summaryBullets: [
      "1억 개 유저 ID를 Set에 담으면 수 GB 메모리가 들지만, 약간의 오차(1% 미만)를 허용하면 메모리를 수천 분의 1로 줄일 수 있다.",
      "Bloom Filter: '없다'는 100% 확실, '있다'는 아주 낮은 오탐(False Positive) 가능 → DB 조회 전 빠른 필터링에 최적.",
      "HyperLogLog: 단 12KB 메모리로 수십억 개의 고유 원소 개수(UV, 카디널리티)를 오차율 0.81% 이내로 계산한다.",
    ],
    slides: [
      {
        heading: "Bloom Filter 동작 원리",
        body: "0으로 초기화된 비트 배열과 k개의 해시 함수를 씁니다. 원소를 넣을 때 k개 해시 위치 비트를 1로 켭니다. 조회 시 k개 중 하나라도 0이면 **100% 확실히 없는 데이터**입니다! (단, 일반 Bloom Filter는 비트 공유 때문에 삭제가 불가합니다.)",
        code: `insert("alice") → hash1=2, hash2=5, hash3=9 → 비트 [2,5,9]=1\ncheck("bob")    → hash1=2(1), hash2=7(0)   → 100% 없음!`,
      },
      {
        heading: "HyperLogLog(HLL) — 동전 던지기 직관",
        body: "해시값 이진수에서 '앞에 0이 연속 몇 개 나왔는가'를 봅니다. 동전을 던져 앞면이 10번 연속 나왔다면 대략 `2^10 = 1,024`번쯤 시도했을 거라 추정할 수 있죠. HLL은 수천 개 버킷의 조화평균을 취해 12KB 고정 메모리로 일간 순방문자(UV)를 셉니다.",
        code: `# Redis 내장 HyperLogLog (메모리 최대 12KB 고정!)\nPFADD uv:2026-01-01 "user:1001" "user:1002"\nPFCOUNT uv:2026-01-01`,
      },
      {
        heading: "실무 활용 사례",
        body: "Bloom Filter는 Chrome 유해 URL 검사, RocksDB/Cassandra SSTable 필터, 크롤러 중복 URL 차단에 쓰이고, HyperLogLog는 웹 분석 UV 집계, 검색어 고유 쿼리 수 카운팅에 광범위하게 쓰입니다.",
      },
    ],
    quiz: {
      question: "Bloom Filter의 판별 결과에 대한 설명으로 옳은 것은?",
      options: [
        "'있다'고 답하면 100% 확실하고, '없다'고 답하면 틀릴 수 있다",
        "'없다'고 답하면 100% 확실하고, '있다'고 답하면 낮은 확률로 오탐(False Positive)일 수 있다",
        "원소 삭제가 O(1)로 항상 가능하다",
        "원본 문자열 전체를 압축 없이 저장한다",
      ],
      answerIndex: 1,
      explanation: "Bloom Filter는 False Negative(있는데 없다고 함)는 0%이지만, 다른 원소들과 비트가 겹쳐 False Positive(없는데 있다고 함)가 낮은 확률로 발생할 수 있습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:websocket-sse-polling",
    sourceName: "Network & Backend Classic",
    title: "WebSocket vs SSE vs Long Polling — LLM 스트리밍이 SSE인 이유",
    hookTitle: "ChatGPT는 왜 WebSocket 대신 SSE(Server-Sent Events)를 쓸까?",
    url: "https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events",
    tags: ["네트워크", "백엔드", "AI/LLM", "시스템설계"],
    summaryBullets: [
      "WebSocket은 양방향(Full-duplex) 저지연 통신에 최적이지만, 프로토콜 업그레이드와 별도 상태 관리·로드밸런싱 비용이 든다.",
      "SSE는 일반 HTTP 위에서 서버 → 클라이언트 단방향 스트리밍을 제공해 HTTP/2 멀티플렉싱, 방화벽 통과, 자동 재연결(`Last-Event-ID`)이 공짜다.",
      "채팅·게임처럼 양방향 실시간 입력이 쏟아지면 WebSocket, LLM 토큰 스트리밍·알림·시세 피드는 SSE가 훨씬 단순하고 튼튼하다.",
    ],
    slides: [
      {
        heading: "3가지 실시간 전송 방식 비교",
        body: "Long Polling은 응답 올 때까지 HTTP를 잡고 있다가 받으면 다시 요청하는 방식이라 단순하지만 오버헤드가 큽니다. SSE는 `Content-Type: text/event-stream` 일반 HTTP 응답을 끊지 않고 텍스트 청크를 흘려보냅니다.",
        code: `Long Polling : 단방향 | 매번 재요청 | 레거시 호환\nSSE          : 서버→클라 단방향 | 순수 HTTP + 자동 재연결\nWebSocket    : 양방향(바이너리 지원) | 게임·협업툴·채팅`,
      },
      {
        heading: "LLM 스트리밍에 SSE가 딱 맞는 이유",
        body: "프롬프트 전송(클라→서버)은 일반 POST 1번이면 끝나고, 나머지 99%는 서버가 생성하는 토큰을 클라이언트로 흘려보내는 단방향 흐름입니다. SSE를 쓰면 기존 HTTP 인증 헤더, Nginx/Cloudflare 프록시, HTTP/2 멀티플렉싱을 별도 인프라 없이 그대로 씁니다.",
      },
      {
        heading: "SSE 실무 주의점 2가지",
        body: "① Nginx/Traefik 앞단에서 버퍼링(`X-Accel-Buffering: no`)을 안 끄면 토큰이 실시간으로 안 오고 뭉쳐서 한꺼번에 도착합니다. ② HTTP/1.1 환경에선 브라우저 도메인당 최대 동시 연결이 6개로 제한되므로 반드시 HTTPS + HTTP/2 이상을 쓰세요.",
      },
    ],
    quiz: {
      question: "AI 토큰 스트리밍이나 실시간 알림처럼 '서버 → 클라이언트' 단방향 푸시가 주력일 때 WebSocket 대비 SSE(Server-Sent Events)의 장점이 아닌 것은?",
      options: [
        "기존 HTTP 인프라·방화벽·로드밸런서와 자연스럽게 호환된다",
        "브라우저 기본 `EventSource`가 자동 재연결과 `Last-Event-ID`를 지원한다",
        "클라이언트에서 서버로 바이너리 프레임을 초저지연 양방향 스트리밍할 수 있다",
        "HTTP/2 환경에서 단일 커넥션 멀티플렉싱 이점을 누릴 수 있다",
      ],
      answerIndex: 2,
      explanation: "SSE는 UTF-8 텍스트 기반의 서버→클라이언트 단방향 스트리밍 프로토콜입니다. 양방향 바이너리 통신이 필요하면 WebSocket을 써야 합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:l4-l7-load-balancing-dsr",
    sourceName: "Infra & Network Classic",
    title: "L4 vs L7 로드밸런싱과 DSR(Direct Server Return)",
    hookTitle: "영상·파일 트래픽이 터질 때 로드밸런서가 병목이 안 되게 하는 DSR",
    url: "https://www.cloudflare.com/learning/performance/types-of-load-balancing-algorithms/",
    tags: ["네트워크", "인프라", "시스템설계"],
    summaryBullets: [
      "L4 로드밸런서(IPVS/NLB)는 IP와 포트만 보고 패킷을 넘겨 초고속이지만 HTTP 경로·헤더 기반 라우팅은 못 한다.",
      "L7 로드밸런서(Nginx/Traefik/Envoy/ALB)는 HTTP 내용을 해석해 경로 분기·TLS 종료·캐싱·WAF가 가능하지만 CPU 비용이 더 든다.",
      "DSR(Direct Server Return)은 요청만 L4를 거치고 대용량 응답은 백엔드 서버가 클라이언트에 직접 쏴서 LB 병목을 없앤다.",
    ],
    slides: [
      {
        heading: "L4와 L7의 결정적 차이: 커넥션 종료",
        body: "L4는 패킷 헤더(IP/Port)만 바꿔치기해 클라이언트와 백엔드 사이에 사실상 하나의 TCP 세션을 이어줍니다. 반면 L7은 클라이언트와 TCP/TLS를 한 번 끊고, HTTP 요청을 다 읽은 뒤 백엔드와 새 TCP 세션을 맺어 전달합니다.",
      },
      {
        heading: "DSR이 동영상/CDN 트래픽을 살리는 원리",
        body: "웹 트래픽은 보통 요청(1KB)보다 응답(10MB 영상/이미지)이 수천 배 큽니다. 일반 프록시 모드는 응답 10MB도 LB를 다시 거쳐야 하지만, DSR은 L4가 MAC 주소만 바꿔 요청을 넘기고 백엔드가 Loopback VIP로 클라이언트에 바로 응답합니다.",
        code: `[일반 Inline] Client ⇄ LB (10MB 응답도 통과 → 병목!) ⇄ Server\n[DSR 모드]    Client ─1KB 요청→ L4 LB ──→ Server\n              Client ←──────10MB 직접 응답──────┘`,
      },
      {
        heading: "실무 계층 조합: L4 앞단 + L7 클러스터",
        body: "대규모 인프라는 최전방에 초고속 L4(Anycast/BGP/IPVS)를 두어 수백 Gbps를 여러 대의 L7 프록시(Envoy/Traefik)로 분산하고, L7에서 TLS·인증·경로 라우팅을 처리하는 2단 구성을 표준으로 삼습니다.",
      },
    ],
    quiz: {
      question: "요청 패킷만 로드밸런서를 거치고, 대용량 응답 패킷은 백엔드 서버가 클라이언트에게 직접 전송해 로드밸런서 병목을 없애는 구성은?",
      options: ["NAT Loopback", "DSR (Direct Server Return)", "Split Brain", "Sticky Session"],
      answerIndex: 1,
      explanation: "DSR은 비대칭 라우팅을 이용해 요청 대비 응답 크기가 압도적으로 큰 미디어·파일 트래픽에서 L4 로드밸런서의 대역폭 한계를 극복합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:linux-load-average",
    sourceName: "Linux & Infra Classic",
    title: "Linux Load Average의 진짜 의미 (CPU + Uninterruptible I/O)",
    hookTitle: "CPU 사용률은 15%인데 서버 Load Average가 12로 치솟는 이유",
    url: "https://www.brendangregg.com/blog/2017-08-08/linux-load-averages.html",
    tags: ["Linux", "OS", "인프라"],
    summaryBullets: [
      "Linux의 Load Average(1분·5분·15분)는 'CPU 사용률'이 아니라, 실행 중이거나 실행 대기 중인 작업(R) + 디스크 등 I/O 대기 작업(D)의 평균 개수다.",
      "4코어 서버에서 Load 4.0이면 100% 포화, 16코어 서버에서 Load 4.0이면 25% 여유 상태다(항상 코어 수로 나눠 판단!).",
      "CPU는 한가한데 Load만 폭등하면 십중팔구 디스크/NFS/스왑 I/O 병목(Uninterruptible Sleep, D 상태)이다.",
    ],
    slides: [
      {
        heading: "다른 OS와 다른 Linux만의 디테일",
        body: "브렌든 그레그가 밝힌 리눅스 Load Average는 CPU 실행 큐(`TASK_RUNNING`)뿐만 아니라 디스크 I/O 등을 기다리며 시그널도 못 받는 상태(`TASK_UNINTERRUPTIBLE`, `ps`의 `D` 상태)까지 포함합니다.",
      },
      {
        heading: "CPU 병목 vs I/O 병목 10초 감별법",
        body: "서버가 느려졌을 때 `uptime`으로 Load가 코어 수를 넘겼다면 즉시 `vmstat 1` 또는 `top`의 `%us`(앱 연산) vs `%wa`(I/O Wait)를 확인하세요.",
        code: `Load 높음 + %us 높음 → 앱 CPU 연산 과부하 (코드/GC/루프 확인)\nLoad 높음 + %wa 높음 → 디스크/스왑 I/O 병목 (iostat -xz 1 확인)`,
      },
      {
        heading: "1분 · 5분 · 15분 추세 읽기",
        body: "`load average: 8.50, 3.20, 1.10`이면 방금 막 부하가 급등하는 중(주의!), 반대로 `1.20, 4.50, 7.80`이면 피크가 지나고 안정화되는 중입니다. 숫자 1개보다 코어 수 대비 비율과 추세가 핵심입니다.",
      },
    ],
    quiz: {
      question: "4코어 Linux 서버에서 CPU 사용률(`%us + %sy`)은 20%로 낮은데 Load Average가 10 이상으로 치솟고 있을 때 가장 먼저 의심해야 할 원인은?",
      options: [
        "CPU 클럭이 너무 높아서",
        "디스크 I/O 또는 스왑 지연으로 인한 Uninterruptible Sleep(D 상태) 프로세스 누적",
        "RAM 용량이 너무 커서",
        "SSH 접속 세션이 2개 열려 있어서",
      ],
      answerIndex: 1,
      explanation: "Linux Load Average는 CPU 실행 대기뿐 아니라 디스크 I/O 대기(D 상태) 프로세스도 포함하므로, 저 CPU + 고 Load는 전형적인 I/O 병목 신호입니다.",
    },
    relevanceScore: 9,
    readTimeMin: 3,
  },
  {
    externalId: "cs:gc-stw-g1-zgc",
    sourceName: "CS & Runtime Classic",
    title: "Garbage Collection과 Stop-The-World(STW) — 왜 p99가 튈까?",
    hookTitle: "평균 응답은 20ms인데 1% 요청이 갑자기 800ms 걸리는 범인: GC STW",
    url: "https://openjdk.org/jeps/439",
    tags: ["CS", "백엔드", "OS"],
    summaryBullets: [
      "대부분의 객체는 생성 직후 금방 죽는다(Weak Generational Hypothesis) → 메모리를 Young/Old 세대로 나눠 Young만 자주 청소해 효율을 극대화한다.",
      "GC가 살아있는 객체 참조를 추적·이동하는 동안 앱 스레드를 잠시 멈추는 현상이 Stop-The-World(STW)이며, Full GC가 터지면 p99 지연이 폭증한다.",
      "현대 저지연 GC(ZGC, Go GC)는 대부분 작업을 앱 스레드와 동시에(Concurrent) 수행해 STW를 1ms 이하로 줄였다.",
    ],
    slides: [
      {
        heading: "세대별 가설과 Minor GC vs Major/Full GC",
        body: "HTTP 요청 하나를 처리하며 생긴 DTO·문자열의 95%는 응답이 끝나는 10ms 뒤 쓰레기가 됩니다. Young 영역(Eden)에서 살아남은 소수 객체만 복사(Copying)하는 Minor GC는 수 ms로 끝나지만, Old 영역이 꽉 차 Full GC가 돌면 전체 힙을 훑느라 수백 ms~수 초가 멈춥니다.",
      },
      {
        heading: "G1GC vs ZGC(Java) · Go GC · Node.js V8",
        body: "G1GC는 힙을 작은 Region으로 쪼개 목표 멈춤 시간(`MaxGCPauseMillis`)에 맞춰 처리량과 지연의 균형을 잡습니다. ZGC(Generational ZGC)는 Colored Pointer와 Load Barrier로 힙이 수백 GB여도 STW를 1ms 미만으로 유지합니다.",
      },
      {
        heading: "실무에서 GC 튜닝보다 먼저 잡아야 할 것",
        body: "GC 옵션 수십 개를 만지기 전에 ① 대용량 리스트를 불필요하게 메모리에 올리는 코드(OOM/Old 승격 주범) ② 힙 크기를 컨테이너 limits보다 크게 잡는 실수 ③ 메모리 누수(무한 성장하는 static Map/캐시)부터 힙 덤프로 잡는 것이 10배 효과적입니다.",
      },
    ],
    quiz: {
      question: "세대별(Generational) 가비지 컬렉터가 힙 메모리를 Young과 Old 영역으로 나누어 관리하는 핵심 전제(Weak Generational Hypothesis)는?",
      options: [
        "오래된 객체일수록 더 빨리 삭제된다",
        "대부분의 객체는 생성된 직후 매우 짧은 시간 안에 쓰레기가 된다",
        "객체는 절대 메모리를 차지하지 않는다",
        "Young 영역은 디스크에만 저장된다",
      ],
      answerIndex: 1,
      explanation: "대다수 객체가 단명한다는 경험적 법칙 덕분에, 작은 Young 영역만 자주 빠르게 정리해도 대부분의 메모리를 회수할 수 있습니다.",
    },
    relevanceScore: 8,
    readTimeMin: 4,
  },
  {
    externalId: "cs:k8s-hpa-pdb",
    sourceName: "CS & Infra Classic",
    title: "Kubernetes HPA · VPA · PDB — 노드 점검에도 안 끊기는 설계",
    hookTitle: "노드 1대 업그레이드했는데 서비스가 통째로 내려간 이유: PDB 누락",
    url: "https://kubernetes.io/docs/tasks/run-application/configure-pdb/",
    tags: ["Kubernetes", "인프라", "DevOps"],
    summaryBullets: [
      "HPA는 CPU·메모리·커스텀 메트릭에 따라 Pod 개수(수평 확장)를 자동 조절하고, VPA는 Pod당 requests/limits(수직 확장)를 조절한다.",
      "PDB(PodDisruptionBudget)는 노드 드레인·클러스터 업그레이드 같은 자발적 중단 시 '최소 몇 개 Pod는 무조건 살아있어야 한다'를 강제한다.",
      "PodAntiAffinity로 복제본을 서로 다른 노드에 흩어놓지 않으면, 1개 노드 장애 시 모든 Pod가 한 번에 죽는다.",
    ],
    slides: [
      {
        heading: "HPA + VPA를 같은 CPU 메트릭에 같이 걸면 안 되는 이유",
        body: "HPA는 CPU가 높으면 Pod 수를 늘리고, VPA는 Pod당 CPU를 늘립니다. 둘을 같은 CPU 메트릭에 동시에 켜두면 서로 경쟁하며 스케일링이 출렁입니다. 보통 웹 서버는 HPA, DB/단일 워커는 VPA(또는 추천 모드)를 씁니다.",
      },
      {
        heading: "PDB(PodDisruptionBudget)로 업그레이드 무중단 보장",
        body: "`minAvailable: 2` 또는 `maxUnavailable: 1`을 선언해 두면, 노드 유지보수(`kubectl drain`)가 실행될 때 K8s가 새 노드에 대체 Pod가 Ready 될 때까지 기존 Pod 퇴출을 안전하게 대기시킵니다.",
        code: `apiVersion: policy/v1\nkind: PodDisruptionBudget\nmetadata:\n  name: api-pdb\nspec:\n  minAvailable: 2\n  selector:\n    matchLabels:\n      app: api`,
      },
      {
        heading: "고가용성 3종 세트",
        body: "① `replicas >= 2` ② `topologySpreadConstraints`(또는 `podAntiAffinity`)로 서로 다른 물리 노드/AZ에 분산 배치 ③ `PDB` + `Readiness Probe` + `preStop`으로 배포·점검 시 다운타임 제로!",
      },
    ],
    quiz: {
      question: "Kubernetes 클러스터 노드 업그레이드(`kubectl drain`) 같은 자발적 중단 작업 중에도 애플리케이션의 최소 가동 Pod 수를 보장해 주는 리소스는?",
      options: ["ConfigMap", "PodDisruptionBudget (PDB)", "LimitRange", "CronJob"],
      answerIndex: 1,
      explanation: "PDB는 노드 드레인 등 자발적 중단 시 최소 가용 Pod 수(`minAvailable`) 또는 최대 동시 중단 수(`maxUnavailable`)를 강제해 무중단 운영을 지킵니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:tcp-congestion-slow-start",
    sourceName: "CS & Network Classic",
    title: "TCP 혼잡 제어와 Slow Start — 첫 요청이 유독 느린 이유",
    hookTitle: "기가비트 인터넷인데 새 TCP 연결의 첫 응답은 왜 느리게 출발할까?",
    url: "https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/Understanding_latency",
    tags: ["네트워크", "CS", "인프라"],
    summaryBullets: [
      "TCP는 네트워크 대역폭을 처음부터 알 수 없으므로, 작은 혼잡 윈도우(cwnd, 보통 10 MSS ≈ 14KB)로 조심스럽게 출발해 지수적으로 늘린다(Slow Start).",
      "따라서 100KB 페이지를 새 TCP 연결로 받으면 패킷이 한 번에 못 나가고 여러 번 왕복(RTT)이 걸린다.",
      "이것이 웹 최적화에서 Keep-Alive 커넥션 재사용, 초기 HTML 14KB 이내 압축, 그리고 Google의 BBR 혼잡 제어가 중요한 이유다.",
    ],
    slides: [
      {
        heading: "Flow Control(흐름 제어) vs Congestion Control(혼잡 제어)",
        body: "흐름 제어(`rwnd`)는 '수신자 버퍼가 넘치지 않게' 조절하고, 혼잡 제어(`cwnd`)는 '중간 인터넷 라우터가 막히지 않게' 조절합니다. 실제 전송량은 항상 `min(rwnd, cwnd)`로 결정됩니다.",
      },
      {
        heading: "Slow Start와 '첫 14KB의 법칙'",
        body: "초기 혼잡 윈도우(IW10)는 약 14.6KB입니다. 첫 응답 HTML+핵심 CSS가 14KB 이내에 들어오면 추가 RTT 없이 단 1왕복 만에 첫 화면을 그릴 수 있지만, 15KB가 되는 순간 1 RTT(모바일 50~150ms)를 더 기다려야 합니다.",
        code: `RTT 1: 10 패킷 (~14KB) 전송 → ACK 수신\nRTT 2: 20 패킷 (~29KB) 전송 → ACK 수신\nRTT 3: 40 패킷 (~58KB) 전송 ... (지수 증가 후 임계치부터 선형 증가)`,
      },
      {
        heading: "CUBIC에서 BBR로",
        body: "기존 리눅스 기본 알고리즘(CUBIC)은 '패킷 유실'을 혼잡 신호로 삼아 무선망에서 1%만 유실돼도 속도를 반 토막 냈습니다. Google의 BBR은 실제 대역폭과 최소 RTT를 측정해 유실이 잦은 모바일/장거리망에서 처리량을 크게 끌어올립니다.",
      },
    ],
    quiz: {
      question: "TCP 연결 직후 초기 전송 속도를 작게 시작해 ACK를 받을 때마다 혼잡 윈도우(cwnd)를 지수적으로 키우는 메커니즘은?",
      options: ["Nagle Algorithm", "Slow Start", "ARP Spoofing", "Subnet Masking"],
      answerIndex: 1,
      explanation: "TCP Slow Start는 네트워크 용량을 탐색하며 패킷 폭주를 막기 위해 작은 cwnd(보통 10 MSS ≈ 14KB)에서 시작해 지수적으로 증가시킵니다.",
    },
    relevanceScore: 8,
    readTimeMin: 4,
  },
];
