import type { CsClassicSeed } from "./cs-classics";

/**
 * 학부 핵심 CS 기초 팩 2/2 (18편): 컴퓨터 구조 · 네트워크 기초 · DB 기초 · 언어/설계 기초
 */
export const CS_CLASSICS_FUNDAMENTALS_2: CsClassicSeed[] = [
  // === 컴퓨터 구조 (1편) ===
  {
    externalId: "cs:arch-endianness-alignment",
    sourceName: "CS 기초 · 컴퓨터 구조",
    title: "Big Endian vs Little Endian & 메모리 패딩",
    hookTitle: "네트워크 패킷은 Big Endian, 내 PC x86 CPU는 Little Endian인 이유",
    url: "https://en.wikipedia.org/wiki/Endianness",
    tags: ["CS", "기초", "컴퓨터구조", "네트워크"],
    summaryBullets: [
      "4바이트 정수 `0x12345678`을 메모리에 저장할 때 큰 자리(`12`)부터 넣으면 **Big Endian**, 작은 자리(`78`)부터 넣으면 **Little Endian**이다.",
      "사람이 읽기 편한 Big Endian은 네트워크 표준(Network Byte Order)이고, x86·ARM CPU는 형변환·연산이 편한 Little Endian을 쓴다.",
      "구조체 필드는 CPU 워드 크기(4·8바이트) 배수 주소에 맞춰 빈 바이트(Padding)가 끼어들므로, 필드 선언 순서만 바꿔도 메모리 사용량이 줄어든다.",
    ],
    slides: [
      {
        heading: "0x12345678의 메모리 배치 비교",
        body: "네트워크로 정수를 보낼 때 `htonl()`(Host to Network Long) 변환을 거치지 않으면 송신 측의 `1`이 수신 측에서 `16777216`으로 완전히 깨져 읽힙니다.",
        code: `주소 증가 →   [+0] [+1] [+2] [+3]\nBig Endian   : 12   34   56   78  (네트워크 표준)\nLittle Endian: 78   56   34   12  (x86-64, Apple Silicon)`,
      },
      {
        heading: "구조체 메모리 정렬(Alignment)과 패딩 절약",
        body: "CPU는 8바이트 정수를 8의 배수 주소에서 읽을 때 1번에 읽습니다. Go/C/Rust에서 `bool → int64 → bool` 순으로 선언하면 중간 패딩 때문에 24바이트를 먹지만, `int64 → bool → bool`로 모으면 16바이트로 33% 절약됩니다!",
        code: `struct Bad  { bool a; /*+7B*/ int64 b; bool c; /*+7B*/ } // 24 Bytes\nstruct Good { int64 b; bool a; bool c; /*+6B*/ }         // 16 Bytes`,
      },
      {
        heading: "실무에서 마주치는 순간",
        body: "바이너리 프로토콜 파싱(PNG·TCP 헤더·Protobuf), JavaScript `DataView.getUint32(offset, false)`(기본 Big Endian), Go 대용량 구조체 메모리 프로파일링(`fieldalignment`)에서 바로 써먹는 기본기입니다.",
      },
    ],
    quiz: {
      question: "TCP/IP 네트워크 패킷 헤더에서 바이트 순서 표준(Network Byte Order)으로 채택된 방식은?",
      options: ["Little Endian", "Big Endian", "Middle Endian", "ASCII Order"],
      answerIndex: 1,
      explanation: "RFC 1700 표준에 따라 네트워크 전송 바이트 순서는 상위 바이트부터 전송하는 Big Endian입니다.",
    },
    relevanceScore: 8.9,
    readTimeMin: 4,
  },

  // === 네트워크 기초 (6편) ===
  {
    externalId: "cs:net-osi-vs-tcpip",
    sourceName: "CS 기초 · 네트워크",
    title: "OSI 7계층 vs TCP/IP 4계층과 캡슐화",
    hookTitle: "왜 네트워크를 굳이 계층으로 쪼개고 헤더를 겹겹이 붙일까?",
    url: "https://en.wikipedia.org/wiki/OSI_model",
    tags: ["CS", "기초", "네트워크"],
    summaryBullets: [
      "네트워크 통신을 계층으로 나누면 하위 계층(Wi-Fi → 유선 랜 → 5G)이 바뀌어도 상위 HTTP 앱 코드는 한 줄도 고칠 필요가 없다.",
      "송신 시 상위에서 하위로 내려가며 각 계층 헤더를 붙이는 과정을 **캡슐화**, 수신 시 벗겨내는 과정을 **역캡슐화**라 한다.",
      "실무에서는 주로 L2(스위치·MAC), L3(라우터·IP), L4(TCP/UDP·포트), L7(HTTP·애플리케이션) 4개 층을 가장 많이 언급한다.",
    ],
    slides: [
      {
        heading: "OSI 7계층 ↔ 실무 프로토콜 매핑",
        body: "계층별 데이터 단위(PDU) 이름과 대표 장비·프로토콜을 묶어두면 장애 원인이 어느 층인지 바로 좁힐 수 있습니다.",
        code: `L7 응용   : HTTP, DNS, gRPC     (데이터)   ← Nginx, ALB\nL4 전송   : TCP, UDP (Port)     (세그먼트) ← NLB, 방화벽\nL3 네트웍 : IP, ICMP (IP 주소)  (패킷)     ← 라우터\nL2 데이터 : Ethernet (MAC 주소) (프레임)   ← L2 스위치\nL1 물리   : 광케이블, 전파      (비트)`,
      },
      {
        heading: "캡슐화: 편지 봉투 안에 또 봉투 넣기",
        body: "HTTP 요청 데이터 앞에 TCP 헤더(포트 번호) → IP 헤더(출발/목적 IP) → Ethernet 헤더(다음 홉 MAC 주소)가 차례로 붙어 랜카드로 나갑니다. 중간 라우터는 L3 IP 헤더까지만 열어 목적지 방향을 정하고 L2 MAC 헤더만 새 홉으로 갈아 끼워 넘깁니다.",
      },
      {
        heading: "장애 진단할 때 아래에서 위로 올라가기",
        body: "서버 접속이 안 될 때 ① `ip link`(L1/L2) → ② `ping`(L3 IP) → ③ `nc -zv host port`(L4 TCP 포트) → ④ `curl -v`(L7 HTTP/TLS) 순으로 계층을 따라 올라가면 1분 안에 범인을 찾을 수 있습니다.",
      },
    ],
    quiz: {
      question: "IP 주소를 기반으로 패킷의 최적 경로를 결정(라우팅)하는 라우터가 동작하는 OSI 계층은?",
      options: ["L1 물리 계층", "L2 데이터링크 계층", "L3 네트워크 계층", "L7 응용 계층"],
      answerIndex: 2,
      explanation: "IP 주소와 라우팅은 L3(네트워크 계층)의 역할이며, MAC 주소 스위칭은 L2, 포트 기반 전송은 L4입니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:net-tcp-handshake",
    sourceName: "CS 기초 · 네트워크",
    title: "TCP 3-Way / 4-Way Handshake와 TIME_WAIT",
    hookTitle: "연결은 3번인데 끊을 땐 왜 4번 인사하고, 종료 후에도 포트를 바로 안 놓을까?",
    url: "https://en.wikipedia.org/wiki/Transmission_Control_Protocol",
    tags: ["CS", "기초", "네트워크"],
    summaryBullets: [
      "TCP는 신뢰성 있는 양방향 연결을 열기 위해 `SYN → SYN+ACK → ACK` **3-Way Handshake**로 양측 시퀀스 번호를 맞춘다.",
      "종료할 때는 한쪽이 다 보냈어도 상대방이 아직 보낼 데이터가 남았을 수 있어 `FIN → ACK → FIN → ACK` **4-Way**로 나눈다.",
      "먼저 종료를 요청한 쪽은 마지막 ACK 유실과 지연 패킷 혼선을 막기 위해 `TIME_WAIT`(약 60초) 상태로 포트를 잠시 붙잡는다.",
    ],
    slides: [
      {
        heading: "3-Way 연결 & 4-Way 종료 흐름",
        body: "연결 시엔 서버가 `SYN`과 `ACK`를 한 패킷에 합쳐 보내 3번으로 줄입니다. 종료 시엔 서버가 먼저 `ACK`로 알았다고 답한 뒤 남은 데이터를 마저 보내고 나서 `FIN`을 보내므로 4단계가 됩니다.",
        code: `[연결 3-Way]            [종료 4-Way]\nC ── SYN ────────→ S    C ── FIN ────────→ S\nC ←─ SYN + ACK ──  S    C ←─ ACK ────────  S (남은 데이터 전송)\nC ── ACK ────────→ S    C ←─ FIN ────────  S\n                        C ── ACK ────────→ S (C는 TIME_WAIT!)`,
      },
      {
        heading: "왜 TIME_WAIT가 꼭 필요할까?",
        body: "① 클라이언트가 보낸 마지막 `ACK`가 중간에 유실되면 서버가 `FIN`을 재전송하는데, 클라이언트가 이미 닫혀 있으면 재전송을 처리 못 합니다. ② 이전 연결의 느린 유령 패킷이 같은 포트로 새 연결에 섞이는 것을 막기 위해 `2×MSL` 동안 대기합니다.",
      },
      {
        heading: "실무 장애: TIME_WAIT 폭증과 Keep-Alive",
        body: "API 서버가 외부 HTTP 호출을 매번 새 TCP 연결로 맺고 끊으면 `TIME_WAIT` 소켓이 수만 개 쌓여 임시 포트(Ephemeral Port)가 고갈됩니다. 반드시 **HTTP Keep-Alive(커넥션 풀)**로 연결을 재사용해야 합니다.",
      },
    ],
    quiz: {
      question: "TCP 연결 종료(4-Way Handshake) 후 먼저 종료를 요청한 측이 잠시 유지하는 `TIME_WAIT` 상태의 주요 목적이 아닌 것은?",
      options: [
        "마지막 ACK 패킷이 유실되었을 때 상대의 FIN 재전송에 응답하기 위해",
        "네트워크에 뒤늦게 떠돌던 이전 연결 패킷이 새 연결에 섞이는 것을 방지하기 위해",
        "DNS 캐시를 영구 삭제하기 위해",
        "양측 연결 종료의 신뢰성을 보장하기 위해",
      ],
      answerIndex: 2,
      explanation: "TIME_WAIT는 마지막 ACK 유실 대비와 지연 패킷 혼선 방지 목적이며, DNS 캐시와는 무관합니다.",
    },
    relevanceScore: 9.7,
    readTimeMin: 4,
  },
  {
    externalId: "cs:net-tcp-flow-congestion",
    sourceName: "CS 기초 · 네트워크",
    title: "TCP 흐름 제어(Flow Control) vs 혼잡 제어(Congestion Control)",
    hookTitle: "수신자가 벅찬 건 흐름 제어, 중간 인터넷 망이 막힌 건 혼잡 제어",
    url: "https://en.wikipedia.org/wiki/TCP_congestion_control",
    tags: ["CS", "기초", "네트워크"],
    summaryBullets: [
      "**흐름 제어(Flow Control)**는 송신자가 너무 빨리 쏴서 **수신자 버퍼**가 넘치지 않도록 수신자가 남은 버퍼 크기(`rwnd`)를 알려주며 속도를 맞춘다.",
      "**혼잡 제어(Congestion Control)**는 중간 **네트워크(라우터)**가 막히지 않도록 송신자가 혼잡 윈도우(`cwnd`)를 스스로 조절한다.",
      "실제 송신량 상한은 항상 `min(rwnd, cwnd)`이며, 현대 리눅스·구글 서버는 패킷 손실 기반(CUBIC)에서 대역폭·RTT 기반(**BBR**)으로 진화했다.",
    ],
    slides: [
      {
        heading: "Sliding Window (흐름 제어)",
        body: "패킷 1개 보내고 ACK 기다리는 Stop-and-Wait는 너무 느립니다. 수신자가 '내 버퍼에 64KB 비어있어(`rwnd`)'라고 알려주면, 송신자는 ACK를 안 기다리고 64KB만큼 연속으로 쏘며 창(Window)을 오른쪽으로 밀어냅니다.",
      },
      {
        heading: "Slow Start & AIMD (혼잡 제어)",
        body: "연결 직후엔 망 상태를 모르므로 `cwnd`를 작게 시작해 ACK마다 2배씩 키우다가(Slow Start), 임계치(`ssthresh`) 이후엔 선형으로 조금씩 늘립니다. 패킷 유실(타임아웃 또는 3중복 ACK)이 감지되면 즉시 속도를 확 줄여 망 붕괴를 막습니다.",
        code: `Slow Start     : 1 → 2 → 4 → 8 (지수 증가)\n임계치 도달 후 : 8 → 9 → 10 → 11 (선형 증가, AIMD)\n패킷 유실 감지 : cwnd 반감(3중복 ACK) 또는 1로 초기화(Timeout)`,
      },
      {
        heading: "실무 팁: TCP BBR이 왜 빠를까?",
        body: "기존 Reno/CUBIC은 패킷이 1%만 유실돼도(무선 Wi-Fi/모바일 흔함) 망이 꽉 막혔다고 오해해 속도를 반 토막 냅니다. Google의 **BBR**은 실제 병목 대역폭과 최소 RTT를 측정해 전송량을 정하므로 모바일 환경에서 훨씬 빠릅니다.",
      },
    ],
    quiz: {
      question: "TCP에서 수신 측의 남은 버퍼 크기(`rwnd`)를 기준으로 송신 속도를 조절해 수신자 오버플로를 막는 메커니즘은?",
      options: ["혼잡 제어(Congestion Control)", "흐름 제어(Flow Control)", "ARP 리졸루션", "DNS 라운드 로빈"],
      answerIndex: 1,
      explanation: "수신자 버퍼 보호는 흐름 제어(rwnd), 중간 네트워크 혼잡 방지는 혼잡 제어(cwnd)입니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:net-ip-subnet-nat",
    sourceName: "CS 기초 · 네트워크",
    title: "IP 주소 · 서브넷 마스크(CIDR) · NAT",
    hookTitle: "`192.168.1.0/24`가 무슨 뜻이고, 전 세계 집 공유기가 왜 같은 IP를 쓸까?",
    url: "https://en.wikipedia.org/wiki/Classless_Inter-Domain_Routing",
    tags: ["CS", "기초", "네트워크", "인프라"],
    summaryBullets: [
      "IPv4는 32비트(약 43억 개)로 고갈되어, 내부망 전용 **사설 IP**(10.x, 172.16~31.x, 192.168.x)와 **NAT**로 수십억 기기를 연결한다.",
      "CIDR 표기 `/24`는 앞 24비트가 네트워크(동네) 주소, 뒤 8비트(2⁸=256개, 사용 가능 254개)가 호스트 주소라는 뜻이다.",
      "NAT(NAPT)는 공유기 뒤 여러 기기의 사설 `IP:Port`를 하나의 공인 `IP:새Port`로 번역해 인터넷과 통신하게 해준다.",
    ],
    slides: [
      {
        heading: "CIDR 서브넷 3초 암산법",
        body: "32에서 슬래시 뒤 숫자를 뺀 값이 호스트 비트 수입니다. 네트워크 주소(첫 IP)와 브로드캐스트 주소(끝 IP) 2개를 빼면 실제 할당 가능한 IP 수가 됩니다.",
        code: `/24 → 남은 8비트  → 2⁸ = 256개  (실사용 254개)\n/26 → 남은 6비트  → 2⁶ = 64개   (실사용 62개)\n/16 → 남은 16비트 → 65,536개   (AWS VPC 기본 크기)\n/32 → 단일 IP 1개 (방화벽 특정 호스트 허용 시)`,
      },
      {
        heading: "NAT(Network Address Translation)의 동작",
        body: "내 노트북(`192.168.55.10:51234`)이 구글로 패킷을 보내면 공유기가 NAT 테이블에 기록하고 출발지를 공인 IP(`1.2.3.4:40001`)로 바꿔 보냅니다. 응답이 `40001` 포트로 돌아오면 테이블을 보고 내 노트북으로 배달합니다.",
      },
      {
        heading: "그래서 홈서버가 외부에서 바로 접속 안 되는 이유",
        body: "공유기 NAT는 내부에서 먼저 나간 요청의 응답만 알고 있습니다. 외부에서 집 홈서버로 들어오려면 포트포워딩을 열거나, **Tailscale / Cloudflare Tunnel**처럼 홈서버가 밖으로 먼저 연결을 열어두는 방식이 안전합니다.",
      },
    ],
    quiz: {
      question: "CIDR 표기 `10.0.1.0/26` 서브넷에 포함된 전체 IP 주소 개수는 몇 개인가?",
      options: ["16개", "32개", "64개", "256개"],
      answerIndex: 2,
      explanation: "32 - 26 = 6비트가 호스트 영역이므로 전체 IP는 2⁶ = 64개(네트워크·브로드캐스트 제외 실사용 62개)입니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:net-arp-dns-flow",
    sourceName: "CS 기초 · 네트워크",
    title: "브라우저에 URL을 치고 엔터를 누르면 벌어지는 일",
    hookTitle: "단골 면접 1위: `https://example.com` 입력 후 화면이 뜨기까지의 6단계 여정",
    url: "https://developer.mozilla.org/en-US/docs/Web/Performance/How_browsers_work",
    tags: ["CS", "기초", "네트워크"],
    summaryBullets: [
      "① **DNS 조회**: 브라우저 → OS → 리졸버 → Root → TLD(`.com`) → 권한 네임서버를 거쳐 도메인을 IP로 바꾼다.",
      "② **ARP**: 같은 랜(공유기 게이트웨이)으로 패킷을 던지기 위해 IP에 해당하는 물리 **MAC 주소**를 브로드캐스트로 알아낸다.",
      "③ **TCP 3-Way + TLS Handshake**로 암호화 통로를 연 뒤 ④ **HTTP 요청/응답** → ⑤ **브라우저 DOM/CSSOM 렌더링**으로 화면을 그린다.",
    ],
    slides: [
      {
        heading: "1~2단계: DNS와 ARP — 이름표에서 물리 주소까지",
        body: "DNS가 '도메인 → 목적지 IP'(전 세계 우편번호)를 찾아준다면, **ARP**는 지금 당장 랜선으로 패킷을 건네줄 옆집 라우터의 'IP → MAC 주소'(실제 문패)를 찾습니다. 둘 다 캐싱(TTL) 덕분에 매번 묻지는 않습니다.",
        code: `도메인(example.com) ─DNS→ 목적지 IP(93.184.216.34)\n게이트웨이 IP(192.168.1.1) ─ARP→ 공유기 MAC(aa:bb:cc:...)`,
      },
      {
        heading: "3~4단계: TCP + TLS 1.3 + HTTP 요청",
        body: "IP를 알면 443 포트로 TCP 3-Way 연결을 맺고, 곧이어 TLS 핸드셰이크로 서버 인증서를 검증하고 대칭 암호화 키를 합의합니다. 그 암호화 파이프 위로 `GET / HTTP/2` 요청이 날아가 HTML이 돌아옵니다.",
      },
      {
        heading: "5단계: 브라우저 렌더링 파이프라인",
        body: "HTML을 파싱해 **DOM 트리**, CSS로 **CSSOM 트리**를 만든 뒤 합쳐 **Render Tree**를 구성합니다. 이후 요소 위치·크기를 계산(Layout/Reflow)하고 픽셀로 칠한(Paint) 뒤 레이어를 합쳐(Composite) 화면에 띄웁니다.",
      },
    ],
    quiz: {
      question: "로컬 네트워크(LAN)에서 알고 있는 IP 주소에 대응하는 물리적 MAC 주소를 알아내기 위해 사용하는 프로토콜은?",
      options: ["DNS", "ARP", "DHCP", "SMTP"],
      answerIndex: 1,
      explanation: "ARP(Address Resolution Protocol)는 동일 네트워크 대역에서 IP 주소에 대응하는 MAC 주소를 브로드캐스트로 질의해 얻어냅니다.",
    },
    relevanceScore: 9.8,
    readTimeMin: 4,
  },
  {
    externalId: "cs:net-http-methods-auth",
    sourceName: "CS 기초 · 네트워크",
    title: "HTTP 메서드(멱등성) · 상태코드 · 쿠키 vs 세션 vs JWT",
    hookTitle: "PUT은 멱등한데 POST는 왜 멱등하지 않을까? 그리고 세션 vs JWT 핵심 차이",
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Methods",
    tags: ["CS", "기초", "네트워크", "백엔드", "보안"],
    summaryBullets: [
      "**멱등성(Idempotency)**은 같은 요청을 1번 보내나 10번 보내나 서버의 최종 상태가 같다는 뜻이다 (`GET`, `PUT`, `DELETE`는 멱등, `POST`는 비멱등).",
      "HTTP는 원래 무상태(Stateless)라서 로그인 유지를 위해 **세션**(서버 저장) 또는 **JWT**(서명된 토큰을 클라이언트가 보관)를 쓴다.",
      "세션은 즉시 강제 로그아웃이 쉽고, JWT는 서버 확장(Stateless)에 유리하지만 만료 전 강제 폐기가 어렵다는 트레이드오프가 있다.",
    ],
    slides: [
      {
        heading: "상태코드 401 vs 403, 그리고 멱등성",
        body: "`401 Unauthorized`는 사실 **인증 실패**(로그인 안 됨/토큰 만료), `403 Forbidden`은 **권한 부족**(로그인은 됐지만 관리자 아님)입니다. 또한 네트워크 타임아웃 시 `GET`/`PUT`은 안전하게 재시도할 수 있지만 `POST /pay`를 그냥 재시도하면 중복 결제가 터집니다.",
        code: `2xx 성공 : 200 OK · 201 Created · 204 No Content\n4xx 클라 : 400 Bad Request · 401 미인증 · 403 권한없음 · 429 과다요청\n5xx 서버 : 500 내부오류 · 502 Bad Gateway · 503 일시불가`,
      },
      {
        heading: "쿠키 vs 세션 vs JWT 정확히 구분하기",
        body: "**쿠키**는 브라우저에 저장되는 '운반 통'일 뿐입니다. 그 통에 **랜덤 세션 ID**를 담아 서버(Redis/DB)에서 조회하면 세션 방식, **서명된 유저 정보(JSON)** 자체를 담아 서버 조회 없이 검증하면 JWT 방식입니다.",
      },
      {
        heading: "실무 보안 기본 수칙",
        body: "JWT payload는 Base64 인코딩일 뿐 암호화가 아니므로 누구나 내용을 열어볼 수 있습니다(비밀번호·민감정보 금지!). 토큰 탈취(XSS)를 막으려면 `localStorage` 대신 **`HttpOnly + Secure + SameSite`** 쿠키가 훨씬 안전합니다.",
      },
    ],
    quiz: {
      question: "로그인은 정상적으로 되어 있으나 일반 사용자가 관리자 전용 API를 호출했을 때 반환하는 가장 적절한 HTTP 상태코드는?",
      options: ["400 Bad Request", "401 Unauthorized", "403 Forbidden", "404 Not Found"],
      answerIndex: 2,
      explanation: "401은 신원 인증(로그인) 자체가 안 된 상태이고, 신원은 확인됐으나 접근 권한이 없을 때는 403 Forbidden을 반환합니다.",
    },
    relevanceScore: 9.6,
    readTimeMin: 4,
  },

  // === 데이터베이스 기초 (6편) ===
  {
    externalId: "cs:db-normalization",
    sourceName: "CS 기초 · 데이터베이스",
    title: "데이터베이스 정규화(1NF~3NF · BCNF)와 반정규화",
    hookTitle: "중복 데이터를 쪼개는 정규화: 왜 무조건 3NF까지 갔다가 다시 합칠까?",
    url: "https://en.wikipedia.org/wiki/Database_normalization",
    tags: ["CS", "기초", "Database"],
    summaryBullets: [
      "정규화는 테이블의 데이터 중복을 제거해 삽입·수정·삭제 이상(Anomaly)을 막고 데이터 무결성을 지키는 설계 과정이다.",
      "실무에서는 대부분 **3NF(이행적 종속 제거)**~**BCNF**까지 깔끔하게 설계하는 것을 기본 원칙으로 삼는다.",
      "하지만 지나친 분할로 JOIN이 너무 무거워지면 읽기 성능을 위해 의도적으로 컬럼을 합치는 **반정규화**를 선택적으로 적용한다.",
    ],
    slides: [
      {
        heading: "1NF → 2NF → 3NF 한 문장 암기법",
        body: "원자값 → 부분 종속 제거 → 이행 종속 제거! 영어권의 유명한 말로 **'키, 전체 키, 그리고 오직 키에만 종속'**이라 외우면 절대 안 잊어버립니다.",
        code: `1NF  : 한 칸에 값 하나만 (배열·쉼표 나열 금지)\n2NF  : 복합 PK의 '일부'에만 의존하는 컬럼 분리 (부분 함수 종속 제거)\n3NF  : PK가 아닌 일반 컬럼에 의존하는 컬럼 분리 (A→B→C 제거)\nBCNF : 모든 결정자가 후보키가 되도록 분리`,
      },
      {
        heading: "정규화를 안 하면 터지는 3대 이상 현상",
        body: "주문 테이블에 고객 주소를 매 행마다 중복 저장하면 ① 고객이 이사할 때 100개 행 중 하나라도 놓쳐 불일치(**갱신 이상**), ② 주문을 아직 안 한 신규 고객을 저장 못 함(**삽입 이상**), ③ 마지막 주문을 지웠더니 고객 정보까지 날아감(**삭제 이상**)이 터집니다.",
      },
      {
        heading: "반정규화는 '측정 후'에 한다",
        body: "처음부터 반정규화하면 데이터 정합성이 무너집니다. 기본은 3NF로 깨끗하게 만들고, 게시글의 `like_count`나 주문 시점의 `snapshot_price`처럼 JOIN 비용이 확실히 병목이거나 과거 스냅샷 보존이 필요할 때만 반정규화합니다.",
      },
    ],
    quiz: {
      question: "기본키(PK)가 아닌 일반 컬럼 B가 또 다른 일반 컬럼 C를 결정하는 '이행적 함수 종속(A → B → C)'을 제거하는 정규형은?",
      options: ["제1정규형 (1NF)", "제2정규형 (2NF)", "제3정규형 (3NF)", "반정규형"],
      answerIndex: 2,
      explanation: "1NF는 원자값, 2NF는 부분 종속 제거, 3NF는 이행적 함수 종속(A→B→C) 제거입니다.",
    },
    relevanceScore: 9.4,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-acid",
    sourceName: "CS 기초 · 데이터베이스",
    title: "트랜잭션 ACID의 진짜 의미",
    hookTitle: "A 계좌 출금 후 정전이 나도 돈이 증발하지 않는 이유: ACID와 WAL",
    url: "https://en.wikipedia.org/wiki/ACID",
    tags: ["CS", "기초", "Database"],
    summaryBullets: [
      "트랜잭션은 DB 상태를 바꾸는 '더 이상 쪼갤 수 없는 작업 단위'이며, 안전을 보장하는 4대 성질이 **ACID**다.",
      "**A(원자성)**는 All-or-Nothing(Undo Log), **D(지속성)**는 커밋 후 정전에도 영구 보존(Redo Log/WAL)을 뜻한다.",
      "**I(격리성)**는 동시 트랜잭션 간 간섭 방지(Lock/MVCC), **C(일관성)**는 앱 제약조건과 DB 규칙(FK, CHECK)이 함께 지키는 결과다.",
    ],
    slides: [
      {
        heading: "ACID 4글자와 DB 내부 구현 매핑",
        body: "단순 암기보다 'DB 엔진이 어떤 자료구조로 이걸 구현하는가'를 연결하면 한 번에 이해됩니다.",
        code: `A (Atomicity)   : 전부 성공 or 전부 롤백 → Undo Log\nC (Consistency) : 잔액 >= 0 등 불변식 유지 → 제약조건 + 앱 로직\nI (Isolation)   : 동시 실행해도 순차 실행처럼 → Lock & MVCC\nD (Durability)  : Commit 직후 전원 뽑아도 생존 → WAL / Redo Log`,
      },
      {
        heading: "Undo Log vs Redo Log (WAL)",
        body: "트랜잭션 도중 에러가 나면 이전 값으로 되돌리기 위해 **Undo Log**를 씁니다. 반대로 Commit이 끝났는데 아직 메모리 버퍼 풀에만 있고 디스크 데이터 파일에 못 썼을 때 정전이 나면, 순차 기록해 둔 **WAL(Redo Log)**을 재생해 데이터를 살려냅니다.",
      },
      {
        heading: "흔한 오해: C(Consistency)는 DB 혼자 못 지킨다",
        body: "A와 I와 D는 DB 엔진의 기능이지만, '이체 후 총합이 같아야 한다' 같은 비즈니스 일관성(C)은 개발자가 트랜잭션 경계를 올바르게 묶고 `CHECK`/`UNIQUE` 제약을 걸어야 완성됩니다.",
      },
    ],
    quiz: {
      question: "트랜잭션이 성공적으로 COMMIT된 직후 서버 전원이 꺼지더라도 데이터가 유실되지 않도록 WAL(Redo Log)로 보장하는 ACID 성질은?",
      options: ["Atomicity (원자성)", "Consistency (일관성)", "Isolation (격리성)", "Durability (지속성)"],
      answerIndex: 3,
      explanation: "Durability(지속성/영속성)는 커밋 완료된 변경 사항이 시스템 장애나 정전 후에도 영구적으로 유지됨을 보장합니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-isolation-anomalies",
    sourceName: "CS 기초 · 데이터베이스",
    title: "트랜잭션 격리 수준 4단계와 읽기 이상 현상",
    hookTitle: "PostgreSQL 기본값은 READ COMMITTED, MySQL은 REPEATABLE READ — 뭐가 다를까?",
    url: "https://en.wikipedia.org/wiki/Isolation_(database_systems)",
    tags: ["CS", "기초", "Database"],
    summaryBullets: [
      "격리 수준을 높일수록 데이터 정합성은 강해지지만 락 경합이 커져 동시 처리량(TPS)이 떨어진다.",
      "낮은 격리 수준에서는 **Dirty Read**(커밋 안 된 값 읽기), **Non-Repeatable Read**(같은 행 재조회 시 값 변경), **Phantom Read**(새 행이 유령처럼 등장)가 생긴다.",
      "MySQL InnoDB의 기본 `REPEATABLE READ`는 MVCC 스냅샷과 Gap Lock 덕분에 Phantom Read까지 대부분 막아준다.",
    ],
    slides: [
      {
        heading: "ANSI SQL 격리 수준 4단계 매트릭스",
        body: "아래로 내려갈수록 안전하지만 느려집니다. 실무 95%는 `READ COMMITTED`(PostgreSQL·Oracle 기본) 또는 `REPEATABLE READ`(MySQL 기본)를 씁니다.",
        code: `격리 수준         Dirty   Non-Repeat   Phantom\nRead Uncommitted   발생      발생        발생\nRead Committed     방지      발생        발생   ← PG 기본\nRepeatable Read    방지      방지       (발생*) ← MySQL 기본\nSerializable       방지      방지        방지`,
      },
      {
        heading: "3가지 이상 현상 3초 구분",
        body: "• **Dirty Read**: 상대가 롤백할 임시 데이터를 읽어버림(치명적).\n• **Non-Repeatable Read**: 내 트랜잭션 안에서 같은 `id=1`을 두 번 읽었는데 그사이 남이 UPDATE 커밋해서 값이 바뀜.\n• **Phantom Read**: `WHERE age >= 20`을 두 번 조회했는데 그사이 남이 INSERT해서 행 개수가 늘어남.",
      },
      {
        heading: "재고 차감 동시성 주의보",
        body: "`REPEATABLE READ`를 써도 일반 `SELECT` 후 `UPDATE`를 하면 두 트랜잭션이 같은 옛 재고(1개)를 보고 둘 다 팔아버리는 **Lost Update**가 터집니다. 반드시 `SELECT ... FOR UPDATE`(비관적 락)나 `UPDATE ... WHERE stock > 0`(원자적 조건 갱신)을 써야 합니다.",
      },
    ],
    quiz: {
      question: "아직 COMMIT되지 않아 롤백될 수도 있는 다른 트랜잭션의 수정 데이터를 읽어들이는 현상은?",
      options: ["Dirty Read", "Phantom Read", "Non-Repeatable Read", "Deadlock"],
      answerIndex: 0,
      explanation: "커밋 전 미확정 데이터를 읽는 현상이 Dirty Read이며, READ COMMITTED 이상에서는 발생하지 않습니다.",
    },
    relevanceScore: 9.6,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-join-algorithms",
    sourceName: "CS 기초 · 데이터베이스",
    title: "DB의 3대 JOIN 알고리즘: Nested Loop · Hash · Sort-Merge",
    hookTitle: "같은 SQL JOIN인데 데이터 양과 인덱스에 따라 DB가 전혀 다른 엔진을 꺼낸다",
    url: "https://en.wikipedia.org/wiki/Hash_join",
    tags: ["CS", "기초", "Database"],
    summaryBullets: [
      "SQL로 `JOIN`을 적으면 DB 옵티마이저는 테이블 크기와 인덱스 유무를 보고 3가지 물리 알고리즘 중 하나를 자동 선택한다.",
      "**Nested Loop Join**: 이중 `for`문. 바깥 테이블이 작고 안쪽 조인 키에 인덱스가 있을 때 OLTP에서 가장 빠르다.",
      "**Hash Join**: 작은 테이블로 메모리에 해시 테이블을 만들어 O(N+M)에 매칭. 대용량 분석이나 인덱스가 없는 등호(`=`) 조인에서 압도적이다.",
    ],
    slides: [
      {
        heading: "3가지 JOIN 알고리즘 비교",
        body: "각 알고리즘마다 빛나는 상황이 뚜렷하게 다릅니다.",
        code: `Nested Loop : for (a in Outer) find(b in Inner via Index)\n              → 소량 OLTP + 인덱스 있을 때 최강\nHash Join   : Build Hash(작은 쪽) → Probe(큰 쪽) = O(N+M)\n              → 대용량 등호(=) 조인, 인덱스 없을 때 최강\nSort-Merge  : 양쪽 정렬 후 투포인터 병합\n              → 이미 정렬돼 있거나 범위(>, <) 조인에 유리`,
      },
      {
        heading: "Nested Loop에서 Driving Table(바깥 테이블)이 중요한 이유",
        body: "바깥 테이블이 10건이고 안쪽이 1,000만 건(인덱스 있음)이면 인덱스 조회 10번으로 끝납니다. 반대로 안쪽 테이블 조인 키에 **외래키 인덱스가 없으면** 10번 × 1,000만 건 풀 스캔이 터져 DB가 뻗습니다!",
      },
      {
        heading: "Hash Join의 한계",
        body: "Hash Join은 해시 키가 정확히 일치해야 하므로 **`=`(동등 조인)**에만 쓸 수 있습니다(`BETWEEN`, `>` 불가). 또한 작은 테이블이 작업 메모리(`work_mem` / `join_buffer_size`)보다 크면 디스크 임시 파일로 넘쳐(Spill) 급격히 느려집니다.",
      },
    ],
    quiz: {
      question: "두 대용량 테이블을 인덱스가 없는 상태에서 등호(`=`) 조건으로 조인할 때 DB 옵티마이저가 주로 선택하는 가장 효율적인 알고리즘은?",
      options: ["Nested Loop Join", "Hash Join", "Bubble Join", "Cross Join"],
      answerIndex: 1,
      explanation: "Hash Join은 작은 쪽을 메모리 해시 테이블로 빌드한 뒤 큰 쪽을 한 번만 스캔(O(N+M))하므로 인덱스 없는 대용량 동등 조인에 최적입니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-clustered-vs-secondary",
    sourceName: "CS 기초 · 데이터베이스",
    title: "Clustered Index(PK) vs Secondary Index",
    hookTitle: "MySQL InnoDB에서 PK로 랜덤 UUIDv4를 쓰면 쓰기 성능이 무너지는 이유",
    url: "https://dev.mysql.com/doc/refman/8.4/en/innodb-index-types.html",
    tags: ["CS", "기초", "Database"],
    summaryBullets: [
      "MySQL InnoDB에서 **Clustered Index(PK)**는 테이블 데이터 행 자체를 PK 순서대로 B+Tree 리프 페이지에 물리적으로 정렬해 저장한다.",
      "**Secondary Index(보조 인덱스)**는 리프에 실제 데이터 주소가 아니라 **PK 값**을 들고 있어, 조회 시 PK 트리를 한 번 더 타는 Lookup이 발생한다.",
      "그래서 PK에 랜덤 `UUIDv4`를 쓰면 새 행이 매번 B+Tree 중간 페이지에 끼어들어 페이지 분할(Page Split)과 단편화가 심해진다.",
    ],
    slides: [
      {
        heading: "Clustered vs Secondary 조회 경로",
        body: "보조 인덱스로 `email`을 찾으면 먼저 이메일 인덱스에서 `id(PK)`를 찾고, 그 `id`로 다시 Clustered Index를 탐색해 나머지 컬럼을 읽어옵니다.",
        code: `Secondary Index(email) : "a@b.com" → PK(42)\n                                      ↓ (1번 더 탐색!)\nClustered Index(PK)    : PK(42)    → {id:42, name:"Kim", ...}`,
      },
      {
        heading: "커버링 인덱스(Covering Index)로 2차 조회 없애기",
        body: "`SELECT id, email FROM users WHERE email = 'a@b.com'`처럼 쿼리에 필요한 컬럼이 보조 인덱스 안에 전부 들어 있으면, 본 테이블(Clustered Index)을 아예 안 읽고 끝납니다(`EXPLAIN`의 `Using index`)!",
      },
      {
        heading: "UUID가 꼭 필요하다면? UUIDv7 또는 ULID!",
        body: "분산 환경에서 전역 유일 ID가 필요하면서도 랜덤 삽입의 페이지 분할을 피하고 싶다면, 앞 48비트가 시간순으로 증가하는 **UUIDv7**이나 **ULID / Snowflake ID**를 쓰는 것이 현대 백엔드 표준입니다.",
      },
    ],
    quiz: {
      question: "MySQL InnoDB의 보조 인덱스(Secondary Index)만으로 쿼리에 필요한 모든 컬럼을 반환해 본 테이블(Clustered Index) 접근을 생략하는 최적화 기법은?",
      options: ["Full Table Scan", "Covering Index", "Sharding", "Deadlock"],
      answerIndex: 1,
      explanation: "SELECT·WHERE에 필요한 컬럼을 인덱스가 모두 포함하고 있으면 본 테이블 Lookup 없이 인덱스만 읽는 커버링 인덱스로 매우 빠르게 처리됩니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-explain-basics",
    sourceName: "CS 기초 · 데이터베이스",
    title: "SQL 실행 계획(EXPLAIN) 읽는 법 기초",
    hookTitle: "인덱스를 걸었는데도 쿼리가 느린 4가지 함정 (`EXPLAIN` 10초 점검법)",
    url: "https://www.postgresql.org/docs/current/using-explain.html",
    tags: ["CS", "기초", "Database"],
    summaryBullets: [
      "슬로우 쿼리를 고칠 때 감으로 튜닝하지 말고 무조건 `EXPLAIN` (또는 `EXPLAIN ANALYZE`)로 옵티마이저가 인덱스를 탔는지 확인해야 한다.",
      "인덱스 컬럼을 함수로 감싸거나(`YEAR(created_at) = 2026`), 앞에 `%`가 붙은 `LIKE '%abc'`, 암묵적 타입 변환이 들어가면 인덱스가 무력화된다.",
      "복합 인덱스 `(a, b)`는 **선두 컬럼 `a` 조건이 빠지면** 사실상 쓰지 못한다(Leftmost Prefix 규칙).",
    ],
    slides: [
      {
        heading: "인덱스를 깨뜨리는 4대 안티패턴",
        body: "인덱스는 원본 컬럼 값이 정렬되어 있으므로, 컬럼을 가공하는 순간 정렬 순서를 쓸 수 없어 Full Table Scan으로 빠집니다.",
        code: `✗ WHERE YEAR(created_at) = 2026\n✓ WHERE created_at >= '2026-01-01' AND created_at < '2027-01-01'\n\n✗ WHERE name LIKE '%kim%'    (선두 와일드카드 → 풀스캔)\n✓ WHERE name LIKE 'kim%'     (접두사 검색 → 인덱스 범위 스캔)`,
      },
      {
        heading: "복합 인덱스 (A, B)의 순서 규칙",
        body: "전화번호부가 `(성, 이름)` 순으로 정렬돼 있을 때 '김'씨 찾기는 빠르지만, 성 없이 이름 '철수'만 찾는 건 처음부터 다 뒤져야 합니다. 그래서 복합 인덱스는 **등호(`=`) 조건 컬럼을 앞에, 범위(`>`, `BETWEEN`) 컬럼을 뒤에** 둡니다.",
      },
      {
        heading: "EXPLAIN에서 딱 3가지만 먼저 보기",
        body: "① 접근 방식이 `ALL / Seq Scan`(풀스캔)인지 `ref / range / Index Scan`인지, ② 예상 스캔 행 수(`rows`), ③ `Using filesort / Using temporary`(디스크 정렬 발생) 여부만 봐도 슬로우 쿼리 80%가 잡힙니다.",
      },
    ],
    quiz: {
      question: "복합 인덱스 `(status, created_at)`가 걸려 있을 때 인덱스를 가장 효율적으로 타는 WHERE 조건은?",
      options: [
        "WHERE YEAR(created_at) = 2026",
        "WHERE status = 'PAID' AND created_at >= '2026-01-01'",
        "WHERE created_at >= '2026-01-01' (status 조건 없음)",
        "WHERE status LIKE '%PAID'",
      ],
      answerIndex: 1,
      explanation: "복합 인덱스의 선두 컬럼(`status`)을 등호(`=`)로 좁힌 뒤 뒤 컬럼(`created_at`)을 가공 없이 범위 조회할 때 최적의 Index Range Scan을 탑니다.",
    },
    relevanceScore: 9.6,
    readTimeMin: 4,
  },

  // === 언어 · 소프트웨어 설계 기초 (5편) ===
  {
    externalId: "cs:lang-compiler-interpreter-jit",
    sourceName: "CS 기초 · 프로그래밍 언어",
    title: "컴파일러 vs 인터프리터 vs JIT (V8 · JVM)",
    hookTitle: "인터프리터 언어라던 JavaScript(V8)와 Java가 C에 근접하게 빨라진 비결: JIT",
    url: "https://en.wikipedia.org/wiki/Just-in-time_compilation",
    tags: ["CS", "기초", "백엔드"],
    summaryBullets: [
      "**AOT 컴파일러**(C, Rust, Go)는 실행 전에 전체 소스를 CPU 기계어로 번역해 실행 속도가 빠르고 바이너리 하나로 배포된다.",
      "**인터프리터**(초기 Python, Bash)는 코드를 한 줄씩 해석하며 실행해 개발이 빠르지만 반복문에서 해석 오버헤드가 크다.",
      "**JIT(Just-In-Time)**는 일단 빠르게 시작하고, 실행 중 자주 호출되는 'Hot 코드'만 골라 런타임에 최적화된 네이티브 기계어로 컴파일한다.",
    ],
    slides: [
      {
        heading: "3가지 실행 파이프라인 비교",
        body: "현대 언어들은 단순 이분법보다 바이트코드 + JIT 하이브리드 방식이 주류입니다.",
        code: `AOT (C/Rust/Go)  : 소스 → 기계어 바이너리 → 즉시 초고속 실행\nInterpreter      : 소스 → 한 줄씩 해석하며 실행 (느리지만 유연)\nJIT (JVM / V8)   : 소스 → 바이트코드 → 인터프리터 실행\n                                         └→ Hot 루프 감지 → 기계어 컴파일!`,
      },
      {
        heading: "JIT의 반전 장점과 단점(Warm-up)",
        body: "JIT는 실행 중 실제 들어오는 타입과 분기 통계를 보고 AOT보다 공격적인 최적화를 할 수 있습니다. 반대로 시작 직후엔 덜 최적화되어 느린 **Warm-up 구간**이 있고, 컴파일러가 메모리를 추가로 먹습니다.",
      },
      {
        heading: "실무 서버리스/컨테이너 선택 포인트",
        body: "오래 켜두는 백엔드 API는 JVM/Node.js의 JIT가 충분히 워밍업되어 엄청 빠릅니다. 반면 0.1초 만에 떴다 사라지는 CLI 도구나 AWS Lambda 콜드스타트엔 Go/Rust 같은 AOT 바이너리가 압도적으로 유리합니다.",
      },
    ],
    quiz: {
      question: "JVM(Java)이나 V8(JavaScript) 엔진이 프로그램 실행 도중 자주 호출되는 'Hot' 함수를 감지해 네이티브 기계어로 변환·최적화하는 기법은?",
      options: ["AOT 컴파일", "JIT (Just-In-Time) 컴파일", "Static Linking", "Garbage Collection"],
      answerIndex: 1,
      explanation: "JIT 컴파일러는 런타임 프로파일링으로 자주 실행되는 코드를 찾아 실시간으로 기계어로 컴파일해 실행 속도를 크게 높입니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:lang-call-by-value-ref",
    sourceName: "CS 기초 · 프로그래밍 언어",
    title: "Call by Value vs Call by Reference",
    hookTitle: "Java·JS·Python은 'Call by Reference'가 아니다: 참조값의 복사",
    url: "https://en.wikipedia.org/wiki/Evaluation_strategy",
    tags: ["CS", "기초", "백엔드"],
    summaryBullets: [
      "**Call by Value**는 인자의 값을 복사해 넘겨 함수 안에서 매개변수를 재할당해도 원본 변수가 바뀌지 않는다.",
      "**Call by Reference**(C++ `int&`)는 변수 자체의 별칭(메모리 주소)을 넘겨 함수 안에서 재할당하면 호출자의 원본 변수 자체가 바뀐다.",
      "Java·JavaScript·Python은 객체의 **참조 주소(포인터)를 값으로 복사**해 넘기므로(Call by Sharing), 내부 속성은 바뀌지만 재할당(`obj = newObj`)은 원본에 영향이 없다.",
    ],
    slides: [
      {
        heading: "코드 5줄로 확인하는 결정적 차이",
        body: "함수 안에서 객체 속성을 수정하는 것과 매개변수 자체를 새 객체로 갈아끼우는 것은 완전히 다릅니다.",
        code: `function test(user) {\n  user.name = "Changed";   // ✓ 원본 객체 내부 수정됨!\n  user = { name: "New" };  // ✗ 복사된 참조 변수만 바뀜 (원본 무관!)\n}`,
      },
      {
        heading: "왜 헷갈릴까? (참조의 복사 = Call by Value of Reference)",
        body: "집 주소가 적힌 포스트잇을 복사해 친구에게 줬다고 생각하세요. 친구가 그 주소로 찾아가 거실 벽지를 바꿀 수 있지만(`user.name = ...`), 친구가 자기 포스트잇에 다른 집 주소를 새로 적는다고(`user = ...`) 내 포스트잇 주소가 바뀌진 않습니다!",
      },
      {
        heading: "실무 버그 예방: 의도치 않은 객체 변이(Mutation)",
        body: "함수에 넘긴 배열이나 객체를 내부에서 `.push()`·`.sort()`로 직접 수정하면 호출자 쪽 상태가 몰래 망가집니다(React 상태 불변성 버그 1위). 원본을 지켜야 할 때는 얕은/깊은 복사(`{ ...obj }`, `structuredClone`)로 새 객체를 반환하세요.",
      },
    ],
    quiz: {
      question: "JavaScript/Java 함수에 객체 `a`를 인자로 넘긴 뒤, 함수 내부에서 `param = { x: 2 }`처럼 매개변수에 새 객체를 재할당했을 때 호출자의 `a`는 어떻게 되는가?",
      options: [
        "`a`가 새 객체 `{ x: 2 }`로 바뀐다",
        "`a`는 변하지 않고 원래 객체를 그대로 가리킨다",
        "런타임 에러가 발생한다",
        "`a`가 null이 된다",
      ],
      answerIndex: 1,
      explanation: "객체 참조 주소가 '값으로 복사'되어 전달되므로, 매개변수 자체를 재할당해도 호출자 변수 `a`의 참조는 바뀌지 않습니다.",
    },
    relevanceScore: 9.1,
    readTimeMin: 4,
  },
  {
    externalId: "cs:lang-gc-basics",
    sourceName: "CS 기초 · 프로그래밍 언어",
    title: "가비지 컬렉션(GC): Reference Counting vs Tracing GC",
    hookTitle: "왜 JVM과 V8은 메모리를 'Young(어린 객체)'과 'Old(오래된 객체)'로 나눌까?",
    url: "https://en.wikipedia.org/wiki/Garbage_collection_(computer_science)",
    tags: ["CS", "기초", "OS", "백엔드"],
    summaryBullets: [
      "**Reference Counting**(Swift, Python 기본)은 객체를 가리키는 참조 수가 0이 되면 즉시 해제하지만, 서로 가리키는 **순환 참조(Cycle)**를 못 지운다.",
      "**Tracing GC(Mark & Sweep)**는 루트(스택·전역변수)에서 도달 가능한 객체만 표시(Mark)하고 나머지를 쓸어(Sweep) 순환 참조도 완벽히 회수한다.",
      "**세대별 가설('대부분의 객체는 생성 직후 금방 죽는다')**에 따라 Young 영역만 아주 자주·빠르게 청소해 Stop-The-World 멈춤을 줄인다.",
    ],
    slides: [
      {
        heading: "순환 참조의 함정 vs Mark & Sweep",
        body: "`A.next = B; B.next = A;` 상태에서 외부 참조를 끊으면 둘 다 참조 카운트가 1로 남아 메모리 누수가 납니다. Tracing GC는 스택(GC Root)에서 그래프 탐색으로 닿지 않는 고립된 섬을 통째로 날려버립니다.",
        code: `GC Root(스택) ─→ [살아있는 객체]    (도달 가능: 유지)\n\n[A] ⇄ [B]  (참조수=1이지만 Root에서 도달 불가 → Tracing GC가 회수!)`,
      },
      {
        heading: "세대별 GC (Generational GC) 동작",
        body: "웹 요청 1건 처리 시 생기는 DTO·문자열의 95%는 응답 직후 쓰레기가 됩니다. 그래서 **Young(Eden/Survivor)** 영역만 수 ms 만에 가볍게 청소(Minor GC)하고, 여러 번 살아남은 객체만 **Old** 영역으로 승격시킵니다.",
      },
      {
        heading: "Stop-The-World(STW)와 현대 저지연 GC",
        body: "GC가 객체 참조 그래프를 추적하는 동안 앱 스레드가 멈추는 현상이 STW입니다. 대용량 힙에서 STW가 1초씩 튀면 API 타임아웃이 나므로, 최근 Java의 **ZGC / Shenandoah**와 Go GC는 앱과 동시에(Concurrent) 청소해 멈춤을 **1ms 이하**로 낮췄습니다.",
      },
    ],
    quiz: {
      question: "세대별 가비지 컬렉션(Generational GC)이 힙 메모리를 Young과 Old 영역으로 분리해 관리하는 핵심 근거('약한 세대 가설')는?",
      options: [
        "오래된 객체일수록 크기가 항상 작다",
        "대부분의 객체는 생성된 직후 아주 짧은 시간 안에 더 이상 쓰이지 않고 죽는다",
        "Young 영역은 디스크에 저장된다",
        "순환 참조는 Old 영역에서만 발생한다",
      ],
      answerIndex: 1,
      explanation: "대부분의 객체가 금방 수명을 다하기 때문에 작은 Young 영역만 자주 청소(Minor GC)하면 전체 힙 스캔 없이 매우 효율적으로 메모리를 회수할 수 있습니다.",
    },
    relevanceScore: 9.4,
    readTimeMin: 4,
  },
  {
    externalId: "cs:design-solid",
    sourceName: "CS 기초 · 소프트웨어 설계",
    title: "객체지향 SOLID 5원칙 실전 해석",
    hookTitle: "기능 하나 고쳤는데 전혀 엉뚱한 곳이 터지지 않게 만드는 5가지 경계선",
    url: "https://en.wikipedia.org/wiki/SOLID",
    tags: ["CS", "기초", "시스템설계", "백엔드"],
    summaryBullets: [
      "SOLID는 암기용 이론이 아니라 **변경의 파급 범위를 좁히고 테스트하기 쉬운 코드**를 만들기 위한 5가지 설계 원칙이다.",
      "가장 실전 체감이 큰 것은 **SRP**(변경 이유는 하나만), **OCP**(기존 코드 수정 대신 확장), **DIP**(구현체 대신 인터페이스에 의존) 세 가지다.",
      "무조건 클래스를 잘게 쪼개는 게 SOLID가 아니다—변경 가능성이 없는 곳까지 과도하게 추상화하면 오히려 가독성만 나빠진다.",
    ],
    slides: [
      {
        heading: "SOLID 5원칙 한 줄 요약",
        body: "각 원칙이 막으려는 '고통'과 짝지어 기억하면 실무 코드 리뷰에서 바로 보입니다.",
        code: `S (단일 책임) : 클래스가 변경되어야 할 이유는 단 하나\nO (개방-폐쇄) : 새 결제수단 추가 시 기존 if-else 안 건드리고 확장\nL (리스코프)  : 자식 클래스는 부모 자리를 대체해도 깨지지 않아야 함\nI (인터페이스): 거대한 만능 인터페이스 말고 필요한 기능별로 분리\nD (의존 역전) : OrderService → PaymentGateway(추상) ← TossPay(구현)`,
      },
      {
        heading: "DIP(의존성 역전)가 테스트를 살리는 이유",
        body: "`OrderService`가 `TossPayClient` 구체 클래스를 직접 `new`하면 단위 테스트마다 실제 결제 API를 찌르게 됩니다. `PaymentGateway` 인터페이스에 의존하고 외부에서 주입(DI)받으면, 테스트에서는 1ms짜리 `FakePayment`로 교체해 검증할 수 있습니다.",
      },
      {
        heading: "주의: 과잉 추상화(Over-engineering) 경계",
        body: "구현체가 평생 1개뿐인 서비스에 습관적으로 `UserService` + `UserServiceImpl` 인터페이스를 다 만들면 코드 점프만 불편해집니다. **두 번째 구현체나 테스트 경계가 실제로 필요할 때** 추상화해도 늦지 않습니다.",
      },
    ],
    quiz: {
      question: "고수준 비즈니스 모듈(`OrderService`)이 저수준 구현체(`MySQLOrderRepo`)에 직접 의존하지 않고, 둘 다 추상 인터페이스(`OrderRepository`)에 의존하게 하는 SOLID 원칙은?",
      options: [
        "SRP (단일 책임 원칙)",
        "LSP (리스코프 치환 원칙)",
        "ISP (인터페이스 분리 원칙)",
        "DIP (의존성 역전 원칙)",
      ],
      answerIndex: 3,
      explanation: "DIP(Dependency Inversion Principle)는 구체적인 구현이 아니라 추상화에 의존하도록 방향을 뒤집어 결합도를 낮추고 테스트 가능성을 높입니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:design-sync-async-blocking",
    sourceName: "CS 기초 · 소프트웨어 설계",
    title: "동기/비동기(Sync/Async) vs 블로킹/논블로킹",
    hookTitle: "매번 헷갈리는 4개 용어: '제어권(Blocking)'과 '결과 관심(Sync)' 2축으로 끝내기",
    url: "https://en.wikipedia.org/wiki/Asynchronous_I/O",
    tags: ["CS", "기초", "OS", "백엔드"],
    summaryBullets: [
      "**블로킹 / 논블로킹**은 호출당한 함수가 **제어권을 바로 돌려주느냐**(다른 일 할 수 있냐)의 관점이다.",
      "**동기 / 비동기**는 호출한 쪽이 작업 완료 여부를 **직접 챙기느냐(Sync)**, 아니면 완료 시 콜백·이벤트로 **통보받느냐(Async)**의 관점이다.",
      "커피 주문으로 치면: 진동벨 받고 자리에서 유튜브 보다가 울리면 가지러 가는 게 **Async + Non-Blocking**이다.",
    ],
    slides: [
      {
        heading: "2×2 매트릭스 (커피 주문 비유)",
        body: "두 축이 완전히 독립적이라는 걸 한 번만 이해하면 다시는 헷갈리지 않습니다.",
        code: `                 │ Blocking (제어권 안 줌)   │ Non-Blocking (제어권 바로 줌)\n─────────────────┼──────────────────────────┼──────────────────────────────\nSync (직접 확인) │ 카운터 앞에서 멍하니 대기 │ 자리 가되 10초마다 "나왔어요?"\nAsync (통보받음) │ (드묾: 비효율적 조합)     │ 진동벨 받고 딴일 → 울리면 수령!`,
      },
      {
        heading: "Sync + Non-Blocking은 실제로 어디에 쓰나?",
        body: "Java `Future.isDone()`을 루프로 계속 확인하거나, 게임 루프에서 논블로킹 소켓을 매 프레임마다 `read()`해 데이터가 왔는지 확인하는 방식이 전형적인 **Sync + Non-Blocking(Polling)**입니다.",
      },
      {
        heading: "Node.js / Netty / Nginx의 핵심 조합",
        body: "수만 동시 접속을 적은 스레드로 처리하는 고성능 서버는 I/O 요청만 OS(`epoll`/`io_uring`)에 던지고 제어권을 즉시 돌려받아 다른 요청을 처리하다가, 완료 이벤트가 오면 콜백/Promise를 이어 실행하는 **Async + Non-Blocking** 모델을 씁니다.",
      },
    ],
    quiz: {
      question: "호출한 함수가 즉시 제어권을 돌려주어 호출자가 다른 작업을 진행하고, 작업 완료 시 콜백이나 이벤트로 결과를 통보받는 조합은?",
      options: [
        "Sync + Blocking",
        "Sync + Non-Blocking",
        "Async + Blocking",
        "Async + Non-Blocking",
      ],
      answerIndex: 3,
      explanation: "제어권을 즉시 반환받으면 Non-Blocking, 완료 결과를 콜백/이벤트로 통보받으면 Async이므로 Async + Non-Blocking입니다.",
    },
    relevanceScore: 9.6,
    readTimeMin: 4,
  },
];
