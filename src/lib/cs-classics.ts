import type { CardSlide, QuizData } from "./types";
import { CS_CLASSICS_EXTRA } from "./cs-classics-extra";
import { CS_CLASSICS_FUNDAMENTALS_1 } from "./cs-classics-fundamentals-1";
import { CS_CLASSICS_FUNDAMENTALS_2 } from "./cs-classics-fundamentals-2";

export interface CsClassicSeed {
  externalId: string;
  sourceName: string;
  title: string;
  hookTitle: string;
  url: string;
  tags: string[];
  summaryBullets: string[];
  slides: CardSlide[];
  quiz: QuizData;
  relevanceScore: number;
  readTimeMin: number;
}

const CORE_CS_CLASSICS: CsClassicSeed[] = [
  // === INFRA / K8S / LINUX ===
  {
    externalId: "cs:k8s-oomkilled",
    sourceName: "CS & Infra Classic",
    title: "Kubernetes OOMKilled(137) vs CPU Throttling",
    hookTitle: "Pod가 갑자기 Exit 137로 죽는 진짜 이유: requests와 limits의 함정",
    url: "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/",
    tags: ["Kubernetes", "인프라", "Linux"],
    summaryBullets: [
      "CPU는 limits를 넘으면 느려질(Throttling) 뿐이지만, 메모리는 압축 불가 자원이라 즉시 OOMKilled(137)된다.",
      "Node.js/JVM은 호스트 전체 RAM을 보고 힙을 잡는 경우가 있어 컨테이너 limits보다 더 써서 터진다.",
      "안정성이 중요한 백엔드는 memory requests == limits(Guaranteed QoS)로 두고, CPU limits는 신중히 잡는다.",
    ],
    slides: [
      {
        heading: "압축 가능 자원 vs 압축 불가 자원",
        body: "Linux cgroups에서 CPU는 100ms 주기(CFS quota)마다 할당 시간만 잘라내어 잠시 대기(Throttling)시킬 수 있습니다. 반면 메모리는 이미 프로세스가 쥐고 있는 페이지를 강제로 줄일 수 없어 한계를 넘는 순간 커널 OOM Killer가 SIGKILL(128+9=137)을 쏘아 프로세스를 즉사시킵니다.",
      },
      {
        heading: "K8s QoS 3단계와 퇴출(Eviction) 우선순위",
        body: "노드 전체 메모리가 부족해지면 kubelet은 가장 먼저 BestEffort(미설정) → Burstable(requests < limits) 순으로 Pod를 쫓아냅니다. DB나 핵심 API는 반드시 requests와 limits를 같게 두어 최상위 Guaranteed 등급을 받아야 합니다.",
        code: `Eviction 순서 (먼저 죽음 → 끝까지 생존)\n1. BestEffort : requests/limits 모두 없음\n2. Burstable  : requests < limits\n3. Guaranteed : memory & cpu requests == limits`,
      },
      {
        heading: "실전 YAML & 런타임 힙 설정",
        body: "컨테이너 limits가 512Mi인데 Node.js가 1.5GB까지 힙을 키우려 하면 GC도 못 돌리고 OOMKilled 됩니다. 런타임 힙 상한을 컨테이너 limits의 70~75% 선으로 맞추고, CPU limits는 오히려 불필요한 CFS Throttling(p99 급등)을 유발할 수 있어 신중히 적용하세요.",
        code: `resources:\n  requests:\n    memory: "512Mi"\n    cpu: "250m"\n  limits:\n    memory: "512Mi"\n# Node.js: NODE_OPTIONS="--max-old-space-size=384"`,
      },
      {
        heading: "장애 발생 시 10초 진단 체크리스트",
        body: "Pod가 반복 재시작(CrashLoopBackOff)하면 `kubectl describe pod`에서 `Last State: Terminated / Reason: OOMKilled / Exit Code: 137`을 먼저 확인하세요. 또한 Page Cache가 cgroup memory에 합산되는 경우도 있어 대용량 파일 I/O 직후 터지는 패턴도 흔합니다.",
      },
    ],
    quiz: {
      question: "Kubernetes에서 컨테이너가 메모리 limits를 초과했을 때 발생하는 현상은?",
      options: [
        "CPU처럼 속도가 점진적으로 느려진다",
        "커널 OOM Killer에 의해 SIGKILL(Exit Code 137)로 종료된다",
        "자동으로 다른 노드로 라이브 마이그레이션된다",
        "Swap 메모리로 무제한 확장된다",
      ],
      answerIndex: 1,
      explanation: "메모리는 비압축 자원이므로 cgroup limits 초과 시 OOM Killer가 SIGKILL(9)을 보내 Exit Code 137로 종료시킵니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:linux-containers",
    sourceName: "CS & Infra Classic",
    title: "컨테이너는 미니 VM이 아니다: Namespaces & cgroups",
    hookTitle: "Docker 컨테이너는 사실 '격리된 일반 리눅스 프로세스'다",
    url: "https://man7.org/linux/man-pages/man7/namespaces.7.html",
    tags: ["Linux", "Docker", "인프라"],
    summaryBullets: [
      "VM은 하이퍼바이저 위에 게스트 OS 커널을 따로 띄우지만, 컨테이너는 호스트 리눅스 커널을 공유한다.",
      "Namespaces는 '무엇을 볼 수 있는가'(PID, NET, MNT, UTS, USER)를 격리한다.",
      "cgroups는 '얼마나 쓸 수 있는가'(CPU, RAM, I/O 상한)를 제한한다.",
    ],
    slides: [
      {
        heading: "왜 VM은 30초 걸리는데 컨테이너는 0.1초 만에 뜰까?",
        body: "Proxmox 같은 KVM 가상머신은 가상 BIOS부터 게스트 커널 전체를 부팅합니다. 반면 컨테이너는 이미 켜져 있는 호스트 리눅스 커널 위에서 `clone()` 시스템 콜에 격리 플래그만 몇 개 붙여서 프로세스를 하나 띄우는 것이 전부입니다.",
      },
      {
        heading: "Namespaces — 시야 격리 (6+종)",
        body: "컨테이너 안에서 `ps aux`를 치면 자기 자신(PID 1)만 보이고, `ip addr`을 치면 독립된 `eth0`가 보입니다. 호스트에서 보면 그저 일반 PID(예: 48210) 프로세스와 `veth` 가상 케이블 한 쌍일 뿐입니다.",
        code: `PID Namespace  → 독립된 프로세스 번호 트리\nNET Namespace  → 독립된 IP · 라우팅 테이블 · 포트\nMNT Namespace  → 독립된 루트 파일시스템 (/)\nUTS Namespace  → 독립된 hostname`,
      },
      {
        heading: "cgroups v2 + OverlayFS = 완성된 컨테이너",
        body: "Namespaces만 있으면 컨테이너 하나가 호스트 RAM을 100% 다 먹어 옆 컨테이너를 죽일 수 있습니다. 여기에 cgroups로 자원 상한을 걸고, OverlayFS(읽기 전용 이미지 레이어 + 얇은 쓰기 레이어)를 얹으면 Docker/containerd 컨테이너가 완성됩니다.",
        code: `Host Linux Kernel (공유!)\n ├─ Namespaces  (시야 격리)\n ├─ cgroups v2  (CPU/RAM/IO 제한)\n └─ OverlayFS   (Lowerdir RO + Upperdir RW)`,
      },
      {
        heading: "실무 보안 함정: 커널 공유의 양날의 검",
        body: "컨테이너 안의 `root(UID 0)`는 기본적으로 호스트 커널 관점에서도 UID 0입니다. 컨테이너 탈출 취약점이 터지면 호스트 전체가 뚫릴 수 있으므로 Dockerfile에서 반드시 일반 유저(`USER node`)로 실행하고, `--privileged` 옵션은 절대 남용하지 마세요.",
      },
    ],
    quiz: {
      question: "컨테이너가 호스트의 CPU와 메모리 사용량을 초과하지 못하도록 제한하는 리눅스 커널 기능은?",
      options: ["Namespaces", "cgroups", "iptables", "systemd"],
      answerIndex: 1,
      explanation: "Namespaces는 자원 가시성을 격리하고, cgroups(Control Groups)가 CPU/메모리/IO 사용량을 제한합니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:k8s-service-ingress",
    sourceName: "CS & Infra Classic",
    title: "K8s Service vs Ingress vs Gateway API",
    hookTitle: "ClusterIP·NodePort·Ingress·Gateway API, 30초 만에 교통정리",
    url: "https://kubernetes.io/docs/concepts/services-networking/gateway/",
    tags: ["Kubernetes", "네트워크", "인프라"],
    summaryBullets: [
      "Service(L4)는 수시로 죽고 바뀌는 Pod IP 앞에 고정 가상 IP(ClusterIP)와 로드밸런싱을 제공한다.",
      "Ingress(L7)는 도메인(/api, /web)과 TLS 종료를 기반으로 여러 Service로 HTTP 트래픽을 라우팅한다.",
      "Gateway API는 Ingress의 벤더별 어노테이션 난립 문제를 해결하기 위해 나온 차세대 공식 표준이다.",
    ],
    slides: [
      {
        heading: "왜 Pod IP를 직접 호출하면 안 될까?",
        body: "Kubernetes에서 Pod는 소모품입니다. 배포하거나 OOM으로 재시작될 때마다 Pod IP가 바뀝니다. Service는 라벨 셀렉터(`app: api`)로 살아있는 Pod IP 목록(EndpointSlice)을 자동 추적해 고정 가상 IP와 내부 DNS(`api.default.svc.cluster.local`)를 제공합니다.",
      },
      {
        heading: "외부 요청이 Pod까지 들어오는 전체 경로",
        body: "클라이언트가 HTTPS 도메인으로 접속하면 먼저 L7 리버스 프록시(Traefik/Nginx)가 TLS를 풀고 도메인·경로를 검사한 뒤, 해당 Service(kube-proxy iptables/IPVS 또는 Cilium eBPF)를 거쳐 최종 Pod로 패킷을 넘깁니다.",
        code: `Client (https://reels.example.com/api)\n  → Traefik Ingress / Gateway (TLS 종료 · L7 라우팅)\n    → ClusterIP Service (L4 가상 IP)\n      → EndpointSlice → Pod A (10.42.0.18:3000)`,
      },
      {
        heading: "ClusterIP vs NodePort vs LoadBalancer",
        body: "ClusterIP는 클러스터 내부 전용(기본값), NodePort는 모든 노드의 30000~32767 포트를 열어 외부 노출, LoadBalancer는 클라우드 LB(홈서버에서는 MetalLB나 k3s Klipper)와 연동해 외부 IP를 바인딩합니다.",
      },
      {
        heading: "Ingress에서 Gateway API로 넘어가는 이유",
        body: "Ingress는 카나리 가중치(90:10), 헤더 기반 라우팅, 리다이렉트를 구현할 때 Nginx/Traefik마다 제각각 비표준 어노테이션을 써야 했습니다. Gateway API는 인프라 팀의 `Gateway`와 개발 팀의 `HTTPRoute`로 역할을 깔끔히 분리한 표준입니다.",
      },
    ],
    quiz: {
      question: "HTTP 경로(/api, /admin)와 호스트명 기준으로 여러 Kubernetes Service에 트래픽을 분배하는 L7 리소스는?",
      options: ["ConfigMap", "Ingress / HTTPRoute", "DaemonSet", "PersistentVolume"],
      answerIndex: 1,
      explanation: "Service는 L4(TCP/UDP) 로드밸런싱을 담당하고, HTTP 호스트/경로 기반 L7 라우팅은 Ingress 또는 Gateway API의 HTTPRoute가 담당합니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:k8s-probes",
    sourceName: "CS & Infra Classic",
    title: "K8s Startup · Readiness · Liveness Probe 차이",
    hookTitle: "Liveness Probe 잘못 걸면 멀쩡한 서버가 무한 재시작 루프에 빠진다",
    url: "https://kubernetes.io/docs/concepts/configure-pod-container/configure-liveness-readiness-startup-probes/",
    tags: ["Kubernetes", "인프라", "장애대응"],
    summaryBullets: [
      "Readiness 실패 → 트래픽만 잠시 끊음 (Pod 재시작 안 함). DB 장애 시 재시작 폭풍 방지!",
      "Liveness 실패 → kubelet이 컨테이너를 강제 재시작. 데드락처럼 '재시작해야만 풀리는' 상태에만 써야 한다.",
      "Startup Probe → 초기 기동이 느린 앱이 뜨기도 전에 Liveness에 죽지 않도록 보호한다.",
    ],
    slides: [
      {
        heading: "가장 흔한 장애 안티패턴: Liveness에서 DB 핑 찍기",
        body: "많은 팀이 `/health` 안에서 DB·Redis 연결까지 체크한 뒤 이를 Liveness에 겁니다. 만약 DB가 10초만 버벅이면 모든 API Pod의 Liveness가 일제히 실패해 전체 서버가 동시에 재시작되고, 복구 시 동시 커넥션 폭탄으로 DB를 다시 죽이는 연쇄 장애(Cascading Failure)가 터집니다.",
      },
      {
        heading: "3가지 Probe의 정확한 역할 분담",
        body: "각 Probe는 실행 타이밍과 실패 시 행동이 완전히 다릅니다. 특히 기동이 30초 이상 걸리는 Spring Boot/Java 앱은 Startup Probe를 두어 초기 부팅 중 Liveness 오탐을 막아야 합니다.",
        code: `Startup   → 부팅 끝났나? (성공 전까지 Readiness/Liveness 대기)\nReadiness → 지금 트래픽 받아도 되나? (실패 시 Service에서 제외)\nLiveness  → 프로세스가 얼었나? (실패 시 컨테이너 강제 재시작)`,
      },
      {
        heading: "실전 엔드포인트 분리 패턴",
        body: "Liveness는 외부 의존성 없이 프로세스 이벤트 루프 생존만 확인하는 초경량 `/healthz`를 두고, Readiness는 DB 커넥션 풀·캐시 워밍업 완료를 확인하는 `/readyz`로 분리하는 것이 SRE 정석입니다.",
      },
      {
        heading: "무중단 배포와 preStop 훅 조합",
        body: "Pod 종료(`SIGTERM`) 시 kube-proxy iptables 갱신보다 컨테이너가 먼저 닫히면 502 에러가 튑니다. `preStop: sleep 5`를 넣어 기존 트래픽이 완전히 빠진 뒤 프로세스를 종료(Graceful Shutdown)하세요.",
      },
    ],
    quiz: {
      question: "외부 DB가 일시적으로 지연될 때 Pod를 재시작하지 않고 트래픽 유입만 잠시 차단하려면 어떤 Probe를 써야 할까요?",
      options: ["Liveness Probe", "Readiness Probe", "Startup Probe", "Init Container"],
      answerIndex: 1,
      explanation: "Readiness Probe가 실패하면 Kubernetes는 Pod를 재시작하지 않고 Service의 Endpoint 목록에서만 제외합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:linux-epoll",
    sourceName: "CS & Infra Classic",
    title: "왜 Nginx와 Node.js는 수만 동시접속을 버틸까? (epoll)",
    hookTitle: "select의 1,024 한계를 부순 Linux epoll과 C10K 문제",
    url: "https://man7.org/linux/man-pages/man7/epoll.7.html",
    tags: ["Linux", "CS", "네트워크", "백엔드"],
    summaryBullets: [
      "예전 select/poll은 매번 '전체 소켓 목록'을 커널에 복사하고 O(N)으로 훑어야 해서 접속이 늘면 CPU가 폭주했다.",
      "epoll은 커널 내부 레드-블랙 트리에 소켓을 등록해두고, 실제 이벤트가 발생한 소켓만 O(1)로 돌려준다.",
      "Nginx, Redis, Node.js(libuv), Netty가 적은 스레드로 수만 커넥션을 버티는 핵심 비결이 바로 epoll이다.",
    ],
    slides: [
      {
        heading: "C10K 문제: 스레드 1만 개 모델의 몰락",
        body: "초기 Apache는 접속 1개당 스레드/프로세스 1개를 붙였습니다. 동시접속이 1만 개만 되어도 스레드 스택 메모리(수십 GB)와 커널 컨텍스트 스위칭 비용 때문에 CPU가 실제 일은 못 하고 스레드 교체만 하다가 뻗어 버렸습니다.",
      },
      {
        heading: "select vs epoll 직관적 비유",
        body: "select는 1만 개 테이블을 웨이터가 매초 전부 돌며 '주문할래요?' 묻는 방식(O(N))이고, epoll은 각 테이블에 호출 벨을 달아두고 벨 누른 테이블 목록만 받아 바로 가는 이벤트 기반 방식(O(1))입니다.",
        code: `epoll_create1() → 커널 내 epoll 인스턴스(RB-Tree + Ready List) 생성\nepoll_ctl()     → 감시할 소켓 FD를 한 번만 등록/수정/삭제\nepoll_wait()    → 실제 패킷이 도착한 FD 목록만 즉시 반환!`,
      },
      {
        heading: "Level-Triggered(LT) vs Edge-Triggered(ET)",
        body: "LT(기본)는 수신 버퍼에 읽지 않은 데이터가 남아있으면 다음 `epoll_wait`에서도 계속 알려줍니다. ET는 '새 데이터가 도착한 순간' 딱 한 번만 알려주므로 시스템 콜 횟수가 줄어 더 빠르지만, 반드시 Non-blocking 소켓으로 `EAGAIN`이 나올 때까지 끝까지 읽어야 합니다.",
      },
      {
        heading: "epoll의 다음 세대: io_uring",
        body: "epoll은 '준비됨 알림'만 줄 뿐 실제 `read()`/`write()` 시스템 콜은 여전히 호출해야 합니다. Linux 5.1+의 `io_uring`은 유저·커널 공유 링 버퍼(SQ/CQ)를 써서 시스템 콜 자체를 배치화하고 디스크·네트워크 I/O 모두 진정한 비동기로 처리합니다.",
      },
    ],
    quiz: {
      question: "epoll이 기존 select/poll 대비 수만 개의 동시 소켓 연결에서 압도적으로 빠른 핵심 이유는?",
      options: [
        "소켓마다 새 커널 스레드를 생성하기 때문",
        "매 호출마다 전체 FD를 순회하지 않고 이벤트가 발생한 FD만 O(1)로 반환하기 때문",
        "TCP 대신 UDP만 사용하기 때문",
        "모든 패킷을 디스크에 캐싱하기 때문",
      ],
      answerIndex: 1,
      explanation: "epoll은 감시 대상 FD를 커널에 한 번 등록해두고 실제 I/O 이벤트가 발생한 FD 목록만 받아오므로 유휴 연결이 많아도 성능 저하가 거의 없습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:linux-virtual-memory",
    sourceName: "CS & Infra Classic",
    title: "가상 메모리, Page Cache, 그리고 free 명령어의 진실",
    hookTitle: "Linux 메모리 90% 찬 것처럼 보여도 괜찮은 이유: Page Cache",
    url: "https://www.linuxatemyram.com/",
    tags: ["Linux", "OS", "CS", "인프라"],
    summaryBullets: [
      "Linux는 남는 RAM을 놀리지 않고 최근 읽은 디스크 파일(Page Cache)로 채워 다음 읽기를 수천 배 빠르게 만든다.",
      "앱이 RAM을 요청하면 커널이 Page Cache를 즉시 비워주므로, 진짜 여유량은 `free`가 아니라 `available`을 봐야 한다.",
      "Page Fault 중 디스크 I/O가 동반되는 Major Fault가 급증하면 메모리 부족(Thrashing) 신호다.",
    ],
    slides: [
      {
        heading: "가상 메모리와 4KB 페이지 매핑",
        body: "모든 프로세스는 실제 물리 RAM 주소를 직접 보지 않고, 0번지부터 시작하는 자기만의 '가상 주소 공간'을 봅니다. CPU의 MMU와 TLB 캐시가 가상 주소를 물리 RAM 프레임(보통 4KB)으로 실시간 변환해 주며, 덕분에 프로세스 간 메모리 격리가 보장됩니다.",
      },
      {
        heading: "free -h 볼 때 착각하기 쉬운 함정",
        body: "리눅스 철학은 '놀고 있는 RAM은 낭비되는 RAM'입니다. `free` 컬럼이 200MB뿐이어도 `buff/cache`가 4GB라면 앱이 필요할 때 커널이 밀리초 만에 비워주므로 `available` 컬럼을 봐야 정확합니다.",
        code: `               total   used   free   buff/cache  available\nMem:            11Gi   1.7Gi  8.2Gi       2.1Gi       10Gi\n                                                       ↑ 실질 여유량!`,
      },
      {
        heading: "Minor Page Fault vs Major Page Fault",
        body: "프로세스가 아직 물리 RAM에 매핑되지 않은 가상 메모리에 접근하면 Page Fault가 납니다. RAM(Page Cache)에 이미 있으면 Minor Fault(마이크로초), 디스크/Swap에서 읽어와야 하면 Major Fault(밀리초 — 수천 배 느림)입니다.",
      },
      {
        heading: "Swap과 홈서버 실무 팁",
        body: "Swap이 0이면 피크 순간 OOM Killer가 바로 프로세스를 죽이지만, Swap이 있어도 계속 스왑 인/아웃이 터지면 시스템이 얼어붙습니다(Thrashing). RAM을 넉넉히 두고 Swap은 안전망으로 2~4GB 두는 것이 정석입니다.",
      },
    ],
    quiz: {
      question: "Linux의 `free -h` 출력에서 새 프로세스가 당장 안전하게 사용할 수 있는 실질적 여유 메모리를 나타내는 컬럼은?",
      options: ["free", "shared", "available", "used"],
      answerIndex: 2,
      explanation: "`available` 컬럼은 순수 free 메모리와 필요 시 즉시 회수 가능한 Page Cache/Slab을 합산한 실질적 가용 메모리입니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:docker-layer-cache",
    sourceName: "CS & Infra Classic",
    title: "Dockerfile 레이어 캐시와 Multi-stage Build",
    hookTitle: "코드 1줄 고쳤는데 npm install이 매번 다시 도는 이유",
    url: "https://docs.docker.com/build/building/best-practices/",
    tags: ["Docker", "인프라", "DevOps"],
    summaryBullets: [
      "Docker 이미지는 각 명령어(RUN, COPY)가 읽기 전용 레이어로 쌓이며, 위 레이어가 바뀌면 아래 캐시가 전부 무효화된다.",
      "`COPY . .`을 `npm install`보다 먼저 쓰면 소스 1글자만 고쳐도 의존성 설치 캐시가 매번 깨진다.",
      "Multi-stage Build로 빌드 도구(컴파일러, devDependencies)를 버리고 실행 바이너리만 복사하면 이미지 크기가 1/5로 준다.",
    ],
    slides: [
      {
        heading: "Copy-on-Write(OverlayFS) 레이어 구조",
        body: "Dockerfile의 `FROM`, `COPY`, `RUN` 한 줄 한 줄이 해시된 불변(Read-Only) 레이어가 됩니다. 빌드 시 이전과 입력(파일 체크섬 + 명령어)이 같으면 레이어를 통째로 재사용하지만, 단 한 줄이라도 바뀌면 그 아래 모든 레이어를 처음부터 다시 실행합니다.",
      },
      {
        heading: "빌드 속도 10배 차이나는 순서",
        body: "변동이 적은 `package.json` + `package-lock.json`만 먼저 복사해 의존성을 설치하고, 자주 바뀌는 소스 코드는 맨 마지막에 `COPY . .` 하세요. `.dockerignore`에 `node_modules`, `.git`, `.next`를 빼는 것도 필수입니다.",
        code: `# GOOD: 소스 고쳐도 npm ci 레이어 캐시 100% 히트\nCOPY package.json package-lock.json ./\nRUN npm ci\nCOPY . .\nRUN npm run build`,
      },
      {
        heading: "Multi-stage Build로 1.2GB → 150MB 다이어트",
        body: "builder 스테이지에서 TypeScript 컴파일과 번들링을 끝내고, 최종 runner 스테이지에는 `node:24-slim`이나 `distroless` 위에 실행 결과물(`standalone`)만 복사하세요. 배포 속도가 빨라지고 공격 표면(보안)도 줄어듭니다.",
        code: `FROM node:24-slim AS builder\n... && npm run build\n\nFROM node:24-slim AS runner\nCOPY --from=builder /app/.next/standalone ./\nCMD ["node", "server.js"]`,
      },
      {
        heading: "숨은 용량 함정: RUN 두 줄로 쪼개서 삭제하기",
        body: "한 `RUN`에서 대용량 패키지를 받고 다음 `RUN`에서 `rm -rf`로 지워도, 앞 레이어에 파일이 그대로 남아 이미지 용량이 전혀 안 줄어듭니다. 설치와 캐시 정리(`rm -rf /var/lib/apt/lists/*`)는 반드시 같은 `RUN` 안에서 `&&`로 묶으세요.",
      },
    ],
    quiz: {
      question: "Dockerfile 빌드 캐시 효율을 높이기 위해 `package.json` 복사와 `npm ci`를 전체 소스 복사(`COPY . .`)보다 먼저 두는 이유는?",
      options: [
        "Docker가 JSON 파일만 먼저 읽을 수 있어서",
        "소스 코드가 변경되어도 의존성 설치 레이어 캐시가 깨지지 않게 하기 위해",
        "컨테이너 실행 시 RAM을 절반으로 줄여주므로",
        "네트워크 포트를 자동으로 열어주므로",
      ],
      answerIndex: 1,
      explanation: "상위 레이어가 변경되면 그 아래 모든 레이어 캐시가 무효화되므로, 덜 바뀌는 의존성 설치를 먼저 배치해야 빌드가 빠릅니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:deploy-strategies",
    sourceName: "CS & Infra Classic",
    title: "Rolling vs Blue-Green vs Canary 무중단 배포",
    hookTitle: "무중단 배포 3대장, 트래픽과 리소스 비용으로 딱 정리",
    url: "https://martinfowler.com/bliki/BlueGreenDeployment.html",
    tags: ["DevOps", "인프라", "시스템설계"],
    summaryBullets: [
      "Rolling: Pod를 하나씩 순차 교체. 추가 리소스가 적지만 구/신 버전이 잠시 공존해 DB 스키마 호환성이 중요하다.",
      "Blue-Green: 신버전 세트를 통째로 띄우고 라우터를 한 방에 전환. 롤백이 1초지만 순간 인프라가 2배 필요하다.",
      "Canary: 전체 트래픽의 1~5%만 신버전으로 흘려보내 에러율·지연을 확인한 뒤 점진 확대한다.",
    ],
    slides: [
      {
        heading: "3가지 전략 한눈에 비교",
        body: "리소스 여유가 적은 소규모·홈서버 환경은 Kubernetes 기본값인 Rolling이 합리적입니다. 반면 즉각 롤백이 핵심인 결제 시스템은 Blue-Green, 대규모 사용자 영향도를 최소화해야 하는 서비스는 Canary가 표준입니다.",
        code: `Rolling    : 리소스 최소 | 롤백 느림 | 구/신 공존 O\nBlue-Green : 리소스 2배  | 롤백 1초  | 구/신 공존 X\nCanary     : 리소스 소폭 | 단계 검증 | 트래픽 비율 제어`,
      },
      {
        heading: "무중단 배포가 실패하는 진짜 이유: DB 스키마",
        body: "Rolling이나 Canary 중에는 구버전 코드와 신버전 코드가 같은 DB를 동시에 바라봅니다. 이때 신버전 배포와 동시에 기존 컬럼을 `DROP`하거나 `RENAME`하면 구버전 서버에서 즉시 500 에러가 폭발합니다.",
      },
      {
        heading: "Expand & Contract 마이그레이션 패턴",
        body: "DB 스키마 변경은 반드시 3단계로 쪼갭니다. ① Expand(새 컬럼 추가 + 이중 쓰기) → ② Migrate(기존 데이터 백필 + 읽기 전환) → ③ Contract(구버전 완전 종료 후 구 컬럼 삭제).",
      },
      {
        heading: "Canary 자동 롤백 (Argo Rollouts)",
        body: "사람이 대시보드를 지켜보는 대신 Prometheus 에러율(5xx > 1%)이나 p99 지연시간을 기준으로 삼아, 이상 감지 시 자동으로 100% 구버전으로 되돌리는 Progressive Delivery가 현대 DevOps의 정석입니다.",
      },
    ],
    quiz: {
      question: "전체 사용자 중 5%의 소수 트래픽에만 신버전을 먼저 노출해 에러율을 검증한 뒤 점진적으로 확대하는 배포 전략은?",
      options: ["Recreate", "Canary", "Blue-Green", "Shadow Copy"],
      answerIndex: 1,
      explanation: "Canary 배포는 광산의 카나리아처럼 소수 트래픽에 먼저 신버전을 노출해 이상 여부를 조기 탐지하는 전략입니다.",
    },
    relevanceScore: 8,
    readTimeMin: 4,
  },

  // === BACKEND / DB / SYSTEM DESIGN ===
  {
    externalId: "cs:postgres-mvcc-vacuum",
    sourceName: "DB & Backend Classic",
    title: "PostgreSQL MVCC와 VACUUM이 필수인 이유",
    hookTitle: "PostgreSQL에서 UPDATE는 사실 'DELETE + INSERT'다",
    url: "https://www.postgresql.org/docs/current/mvcc-intro.html",
    tags: ["Database", "PostgreSQL", "백엔드"],
    summaryBullets: [
      "MVCC 덕분에 읽기(SELECT)가 쓰기(UPDATE)를 막지 않고, 쓰기도 읽기를 막지 않는다.",
      "PostgreSQL은 UPDATE 시 기존 행을 덮어쓰지 않고 새 버전 튜플을 추가하며, 옛 버전은 'Dead Tuple'로 남는다.",
      "VACUUM이 죽은 튜플 공간을 회수하고 트랜잭션 ID 래핑(Wraparound)을 막아주므로 Autovacuum 튜닝이 핵심이다.",
    ],
    slides: [
      {
        heading: "MySQL InnoDB와 다른 PostgreSQL의 MVCC 구현",
        body: "MySQL InnoDB는 기존 행을 제자리에서 덮어쓰고 이전 버전을 별도 Undo Log에 보관합니다. 반면 PostgreSQL은 테이블 본체(Heap) 안에 새 버전 튜플을 계속 Append하고, 각 튜플 헤더에 생성 시점(`xmin`)과 만료 시점(`xmax`)을 기록합니다.",
        code: `[Tuple v1] xmin=100, xmax=105 (Dead!)\n[Tuple v2] xmin=105, xmax=∞   (Live)\n→ Tx 102는 v1을 보고, Tx 108은 v2를 Lock 없이 동시에 읽음!`,
      },
      {
        heading: "Dead Tuple과 Table Bloat 장애",
        body: "UPDATE/DELETE가 잦은 테이블을 청소하지 않으면 실제 살아있는 행은 10만 건인데 디스크에는 500만 건 분량의 죽은 튜플이 쌓여(Table Bloat) 풀스캔과 인덱스 스캔이 극도로 느려집니다.",
        code: `SELECT relname, n_live_tup, n_dead_tup,\n       last_autovacuum\nFROM pg_stat_user_tables\nORDER BY n_dead_tup DESC LIMIT 10;`,
      },
      {
        heading: "Autovacuum을 방해하는 1순위 적: 긴 트랜잭션",
        body: "누군가 `BEGIN`만 열고 커밋 없이 3시간 방치(`idle in transaction`)하면, PostgreSQL은 그 트랜잭션이 옛 버전을 읽을 수도 있다고 판단해 그 이후 생긴 모든 Dead Tuple을 청소하지 못합니다. 반드시 `idle_in_transaction_session_timeout`을 설정하세요.",
      },
      {
        heading: "Transaction ID Wraparound 공포",
        body: "PostgreSQL 트랜잭션 ID(XID)는 32비트 정수(약 40억)입니다. 20억 번 이상 트랜잭션이 돌도록 VACUUM(Freeze)이 안 되면 과거 데이터가 미래 데이터처럼 보이는 대참사를 막기 위해 DB가 스스로 쓰기를 강제 중단합니다.",
      },
    ],
    quiz: {
      question: "PostgreSQL에서 UPDATE가 반복될 때 이전 버전의 행(Dead Tuple)을 정리해 디스크 팽창을 막는 메커니즘은?",
      options: ["REINDEX", "VACUUM", "CHECKPOINT", "ANALYZE"],
      answerIndex: 1,
      explanation: "PostgreSQL의 MVCC는 UPDATE 시 새 튜플을 생성하므로, VACUUM(Autovacuum)이 죽은 튜플 공간을 재사용 가능하게 회수합니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-btree-covering-index",
    sourceName: "DB & Backend Classic",
    title: "B+Tree 인덱스와 커버링 인덱스(Covering Index)",
    hookTitle: "인덱스를 걸었는데도 쿼리가 느린 3가지 이유 + 커버링 인덱스",
    url: "https://use-the-index-luke.com/",
    tags: ["Database", "백엔드", "CS"],
    summaryBullets: [
      "B+Tree는 모든 데이터가 리프 노드에 정렬·연결되어 있어 `=` 조회뿐 아니라 `BETWEEN`, `ORDER BY` 범위 검색에 강하다.",
      "복합 인덱스 `(a, b)`에서 `b`만 조회하거나, 인덱스 컬럼을 함수로 감싸면 B+Tree 정렬을 못 타 풀스캔이 난다.",
      "쿼리에 필요한 모든 컬럼이 인덱스에 포함되면(커버링 인덱스) 테이블 랜덤 I/O를 아예 생략해 극적으로 빨라진다.",
    ],
    slides: [
      {
        heading: "왜 Hash가 아니라 B+Tree가 RDB 표준일까?",
        body: "해시 인덱스는 `=` 조회는 O(1)이지만 정렬이 없어 `>`, `<`, `BETWEEN`, `ORDER BY`에 전혀 못 씁니다. B+Tree는 내부 노드에 분기 키만 담아 팬아웃(분기 수)을 극대화해 1억 건 데이터도 트리 높이 3~4번의 디스크 페이지 읽기로 찾아냅니다.",
      },
      {
        heading: "인덱스가 무력화되는 실무 실수 3가지",
        body: "① 인덱스 컬럼 가공(`DATE(created_at) = ...`) ② 앞쪽 와일드카드(`LIKE '%검색어'`) ③ 묵시적 타입 변환(문자열 컬럼에 숫자 비교). 항상 컬럼은 날것으로 두고 우변 값을 가공하세요.",
        code: `-- BAD (Full Table Scan)\nWHERE DATE(created_at) = '2026-01-01'\n\n-- GOOD (Index Range Scan)\nWHERE created_at >= '2026-01-01'\n  AND created_at <  '2026-01-02'`,
      },
      {
        heading: "커버링 인덱스와 Index-Only Scan",
        body: "일반 인덱스 검색은 인덱스 리프에서 PK를 찾은 뒤 실제 데이터 페이지를 매 건마다 랜덤 I/O로 뒤집니다(Lookup). SELECT와 WHERE에 쓰이는 컬럼을 모두 인덱스에 넣거나 PostgreSQL의 `INCLUDE` 절을 쓰면 테이블에 아예 접근하지 않습니다.",
        code: `CREATE INDEX idx_orders_user_status\nON orders (user_id, created_at DESC)\nINCLUDE (status, total_amount);`,
      },
      {
        heading: "복합 인덱스 컬럼 순서 황금 공식 (ESR)",
        body: "`Equality(=)` 조건 컬럼을 맨 앞에 → `Sort(ORDER BY)` → `Range(>, <, BETWEEN)` 순으로 두는 것이 기본입니다. 앞쪽에 범위 조건이 오면 뒤 컬럼의 정렬이 깨져 인덱스를 온전히 활용하지 못합니다.",
      },
    ],
    quiz: {
      question: "복합 인덱스 `(user_id, created_at)`가 있을 때, 일반적으로 인덱스를 효율적으로 타기 어려운 조건은?",
      options: [
        "WHERE user_id = 42",
        "WHERE user_id = 42 AND created_at > '2026-01-01'",
        "WHERE created_at > '2026-01-01'",
        "WHERE user_id = 42 ORDER BY created_at DESC",
      ],
      answerIndex: 2,
      explanation: "B+Tree 복합 인덱스는 선두 컬럼(`user_id`) 순서로 먼저 정렬되어 있으므로, 선두 컬럼 없이 두 번째 컬럼만 조건에 쓰면 인덱스 범위 스캔이 어렵습니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:db-isolation-levels",
    sourceName: "DB & Backend Classic",
    title: "트랜잭션 격리 수준: Read Committed vs Repeatable Read",
    hookTitle: "MySQL과 PostgreSQL의 기본 격리 수준이 다른 이유와 동시성 버그",
    url: "https://www.postgresql.org/docs/current/transaction-iso.html",
    tags: ["Database", "백엔드", "CS"],
    summaryBullets: [
      "Read Committed(PostgreSQL 기본): 쿼리마다 최신 커밋 스냅샷을 읽어, 같은 트랜잭션 안에서도 값이 달라질 수 있다.",
      "Repeatable Read(MySQL InnoDB 기본): 트랜잭션 시작 시점의 스냅샷을 유지해 일관된 읽기를 보장한다.",
      "재고 차감/잔액 출금처럼 '읽고 계산해서 덮어쓰는' 로직은 격리 수준만으로 부족하며 원자적 UPDATE나 락이 필수다.",
    ],
    slides: [
      {
        heading: "동시성 이상 현상 3가지 정리",
        body: "① Dirty Read: 커밋 안 된 남의 수정값을 읽음(롤백 시 유령 데이터). ② Non-Repeatable Read: 같은 행을 두 번 읽었는데 값이 바뀜. ③ Phantom Read: 범위 조건 조회 시 없던 새 행이 갑자기 나타남.",
      },
      {
        heading: "Lost Update(갱신 분실)는 어떻게 터지나?",
        body: "요청 A, B가 동시에 잔액 10,000원을 읽고 앱 메모리에서 각자 3,000원을 빼서 7,000원으로 `UPDATE`하면 3,000원이 공중분해됩니다. Read Committed는 물론 MySQL 기본 Repeatable Read에서도 일반 SELECT→UPDATE로는 막지 못합니다!",
        code: `-- 안전하게 DB 레벨에서 원자적 차감\nUPDATE accounts\nSET balance = balance - 3000\nWHERE id = 1 AND balance >= 3000;`,
      },
      {
        heading: "비관적 락 vs 낙관적 락 선택 기준",
        body: "선착순 쿠폰·핫한 상품 재고처럼 충돌이 잦으면 `SELECT ... FOR UPDATE`(비관적 락)가 재시도 폭풍을 막아 유리합니다. 충돌이 드문 게시글·프로필 수정은 `WHERE id = ? AND version = ?`(낙관적 락)이 락 대기 없이 훨씬 가볍습니다.",
      },
      {
        heading: "Write Skew(쓰기 스큐) — Snapshot Isolation의 사각지대",
        body: "당직 의사 최소 1명 유지 규칙에서 A, B가 동시에 '현재 당직 2명'을 읽고 각자 자기 행을 휴무로 바꾸면 당직이 0명이 됩니다. 서로 다른 행을 수정해 충돌이 안 나므로 `FOR UPDATE`나 `Serializable` 격리 수준이 필요합니다.",
      },
    ],
    quiz: {
      question: "두 트랜잭션이 동시에 같은 잔액을 읽어 각각 차감한 뒤 덮어써서 한쪽 변경이 사라지는 현상(Lost Update)을 막는 가장 깔끔한 방법은?",
      options: [
        "격리 수준을 Read Uncommitted로 낮춘다",
        "원자적 UPDATE 쿼리 또는 SELECT ... FOR UPDATE(락)를 사용한다",
        "인덱스를 제거한다",
        "커넥션 풀 크기를 1000으로 늘린다",
      ],
      answerIndex: 1,
      explanation: "단순 읽기 후 애플리케이션 계산→저장 패턴은 Lost Update에 취약하므로, DB 레벨의 원자적 연산이나 행 잠금(또는 낙관적 락 version 체크)이 필요합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:redis-single-thread",
    sourceName: "DB & Backend Classic",
    title: "Redis는 왜 싱글 스레드인데 초당 10만 요청을 처리할까?",
    hookTitle: "싱글 스레드 Redis가 빠른 이유와 절대 치면 안 되는 명령어 1개",
    url: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/",
    tags: ["Redis", "백엔드", "시스템설계"],
    summaryBullets: [
      "모든 데이터를 RAM에서 처리 + epoll 기반 비동기 I/O + 스레드 간 락/컨텍스트 스위칭 비용이 0이기 때문이다.",
      "단, 명령어 실행이 싱글 스레드이므로 `KEYS *` 같은 O(N) 명령을 운영에서 치면 그 시간 동안 전체 서비스가 멈춘다!",
      "대신 커서 기반으로 쪼개 읽는 `SCAN`을 쓰고, 영속성이 필요하면 RDB(스냅샷) + AOF(로그)를 조합한다.",
    ],
    slides: [
      {
        heading: "멀티 스레드가 무조건 빠른 게 아닌 이유",
        body: "Redis의 병목은 CPU 연산이 아니라 대부분 메모리 접근과 네트워크 I/O입니다. 해시맵/스킵리스트(Sorted Set)를 싱글 스레드로 돌리면 뮤텍스 락 경합과 CPU 캐시 무효화 비용이 사라지고, Redis 6+는 네트워크 패킷 읽기/쓰기(I/O Thread)만 멀티 스레드로 분리해 처리량을 더 끌어올렸습니다.",
      },
      {
        heading: "운영 장애 단골 1위: O(N) 블로킹 명령어",
        body: "키가 500만 개인 운영 Redis에서 `KEYS user:*`, 거대한 컬렉션의 `HGETALL`, `SMEMBERS`, `FLUSHALL`을 치면 이벤트 루프가 수 초간 얼어붙어 모든 API가 타임아웃 납니다.",
        code: `# BAD (전체 블로킹!)\nKEYS session:*\n\n# GOOD (논블로킹 커서 순회)\nSCAN 0 MATCH session:* COUNT 100\n# 대용량 키 삭제는 DEL 대신 UNLINK (백그라운드 해제)`,
      },
      {
        heading: "RDB vs AOF 영속성과 fork() 메모리 2배 함정",
        body: "RDB 스냅샷(`BGSAVE`)은 자식 프로세스를 `fork()`해 Copy-on-Write로 디스크에 씁니다. 만약 스냅샷 도중 쓰기 트래픽이 몰리면 메모리가 순간 2배까지 치솟아 OOM이 터질 수 있으므로 Redis 메모리는 호스트 RAM의 60~70% 이하로 잡아야 안전합니다.",
      },
      {
        heading: "Eviction Policy 설정 체크",
        body: "`maxmemory`에 도달했을 때 기본 정책(`noeviction`)이면 모든 쓰기가 에러를 뱉습니다. 순수 캐시 용도라면 `allkeys-lru` 또는 `volatile-lru`로 설정해 오래된 키가 자연스럽게 밀려나게 하세요.",
      },
    ],
    quiz: {
      question: "운영 환경의 Redis에서 특정 패턴의 키를 찾을 때 전체 블로킹을 피하기 위해 `KEYS *` 대신 사용해야 하는 명령어는?",
      options: ["FLUSHALL", "SCAN", "MGET", "BGSAVE"],
      answerIndex: 1,
      explanation: "`SCAN`은 커서를 이용해 소량씩 나누어 순회하므로 싱글 스레드 Redis의 이벤트 루프를 오래 점유하지 않습니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:cache-strategies-stampede",
    sourceName: "DB & Backend Classic",
    title: "캐시 전략(Look-Aside)과 Cache Stampede(Thundering Herd)",
    hookTitle: "인기 상품 캐시 TTL이 만료된 1초 뒤, DB가 뻗는 이유",
    url: "https://aws.amazon.com/caching/best-practices/",
    tags: ["시스템설계", "백엔드", "Redis"],
    summaryBullets: [
      "Look-Aside(Cache-Aside): 캐시 조회 → 미스면 DB 조회 후 캐시 저장. 가장 범용적이지만 만료 순간 몰림 현상에 취약하다.",
      "Cache Stampede: 인기 키의 TTL이 끝나는 순간 수천 요청이 동시에 캐시 미스를 겪고 일제히 DB를 때려 장애가 난다.",
      "해결책: TTL에 랜덤 지터(Jitter) 추가, 뮤텍스 락으로 1명만 DB 조회, 또는 만료 전에 백그라운드 미리 갱신(PER).",
    ],
    slides: [
      {
        heading: "캐시 장애 3대 패턴 구분하기",
        body: "① Cache Stampede(핫키 1개 만료에 수천 요청 몰림) ② Cache Avalanche(다수 키 TTL이 같은 시각에 동시 만료) ③ Cache Penetration(존재하지 않는 ID를 계속 조회해 캐시를 뚫고 매번 DB 직행).",
      },
      {
        heading: "실전 방어 3종 세트",
        body: "Avalanche는 `TTL = 300s + random(0~60s)` 지터로 막고, Penetration은 없는 데이터도 짧은 TTL(30초)로 빈 값(`NULL`)을 캐싱하거나 Bloom Filter를 앞단에 둡니다. Stampede는 단일 갱신 락이나 확률적 조기 만료(PER)로 방어합니다.",
        code: `// Probabilistic Early Recomputation (PER) 개념\nif (now - delta * beta * Math.log(Math.random()) >= expiry) {\n  // 만료 직전 소수 요청 1개만 조용히 미리 DB 갱신!\n  refreshCacheInBackground(key);\n}`,
      },
      {
        heading: "Write-Through vs Write-Back vs Evict",
        body: "DB와 캐시 둘 다 수정할 때 'DB 갱신 후 캐시 덮어쓰기'는 동시 요청 순서가 뒤바뀌면 옛 데이터가 캐시에 영구 남을 수 있습니다. 실무에서는 **DB 커밋 후 캐시 삭제(Evict)**가 정합성 버그가 훨씬 적습니다.",
      },
      {
        heading: "로컬 캐시(L1) + Redis(L2) 2계층 캐시",
        body: "초당 수만 번 읽히는 설정·공지 데이터는 Redis 네트워크 왕복조차 아깝습니다. 앱 메모리(Caffeine/LRU, TTL 5~10초)를 L1으로 두고 Redis를 L2로 두면 응답이 0.05ms로 떨어지고 Redis 부하도 95% 줄어듭니다.",
      },
    ],
    quiz: {
      question: "인기 캐시 키가 만료되는 순간 수많은 동시 요청이 한꺼번에 DB로 몰려 부하가 폭증하는 현상은?",
      options: ["Memory Leak", "Cache Stampede (Thundering Herd)", "Split Brain", "Deadlock"],
      answerIndex: 1,
      explanation: "Cache Stampede(Thundering Herd)는 핫키 만료 시 다수의 요청이 동시에 DB를 조회해 장애를 일으키는 현상으로, 지터·단일 갱신 락·사전 갱신으로 막습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:consistent-hashing",
    sourceName: "DB & Backend Classic",
    title: "일관성 해싱(Consistent Hashing)과 가상 노드",
    hookTitle: "캐시 서버 1대 추가했는데 캐시가 90% 다 깨지는 이유와 해법",
    url: "https://en.wikipedia.org/wiki/Consistent_hashing",
    tags: ["시스템설계", "분산시스템", "백엔드"],
    summaryBullets: [
      "단순 모듈러 `hash(key) % N` 방식은 서버 수 `N`이 1대만 바뀌어도 거의 모든 키의 담당 서버가 뒤바뀐다.",
      "일관성 해싱은 서버와 키를 모두 0~2^32 원형 링(Hash Ring) 위에 배치하고, 시계 방향 첫 서버에 매핑한다.",
      "서버를 추가/제거해도 평균 `1/N` 키만 이동하며, 가상 노드(Virtual Nodes)를 두면 데이터 쏠림(Hotspot)까지 균등해진다.",
    ],
    slides: [
      {
        heading: "hash(key) % N 의 대참사",
        body: "서버가 3대일 때 `hash % 3`으로 분산하다가 트래픽이 늘어 4대로 증설하면 `hash % 4`가 됩니다. 기존 키의 약 75%가 엉뚱한 서버로 매핑되어 순간적으로 대규모 캐시 미스(DB 장애)가 발생합니다.",
      },
      {
        heading: "Hash Ring 원리와 1/N 이동",
        body: "0부터 2^32-1까지를 원형 링으로 연결하고, 서버 IP의 해시값과 데이터 키의 해시값을 같은 링 위에 찍습니다. 키에서 시계 방향으로 가장 먼저 만나는 서버가 담당자가 되므로, 새 서버 D가 들어와도 바로 직전 구간(`1/N`)의 키만 이동합니다.",
        code: `        [0]\n    C -------- A\n    |   Ring   |\n    B -------- D (신규: A~D 구간만 이동!)`,
      },
      {
        heading: "가상 노드(Virtual Nodes)가 필수인 이유",
        body: "물리 서버가 3~5대뿐이면 해시값이 우연히 한쪽에 몰려 어떤 서버는 60%를, 어떤 서버는 10%만 맡는 쏠림이 생깁니다. 물리 서버 1대당 100~200개의 가상 노드(`A#1`, `A#2`...)를 링에 골고루 뿌리면 표준편차가 5% 이내로 균일해지고, 고사양 서버엔 가상 노드를 더 많이 주어 가중치 분산까지 가능합니다.",
      },
      {
        heading: "실무 활용처와 복제(Replication)",
        body: "DynamoDB, Cassandra, Memcached 클라이언트, CDN 에지 라우팅, Envoy 로드밸런서에서 쓰입니다. 장애 복제는 시계 방향으로 만나는 서로 다른 물리 서버 N대(예: N=3)에 연속 저장하면 자연스럽게 완성됩니다.",
      },
    ],
    quiz: {
      question: "일관성 해싱(Consistent Hashing)에서 '가상 노드(Virtual Nodes)'를 도입하는 주된 이유는?",
      options: [
        "암호화 강도를 높이기 위해",
        "링 위의 키 분포를 균등하게 만들어 특정 서버로의 쏠림(Hotspot)을 줄이기 위해",
        "TCP 연결 수를 0으로 만들기 위해",
        "SQL 조인 성능을 높이기 위해",
      ],
      answerIndex: 1,
      explanation: "물리 서버 수가 적으면 링 위 간격이 불균등해지는데, 각 물리 서버에 여러 가상 노드를 배치하면 키 분산이 훨씬 고르게 됩니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:kafka-partition-consumer-group",
    sourceName: "DB & Backend Classic",
    title: "Kafka 파티션과 컨슈머 그룹의 황금 법칙",
    hookTitle: "Kafka 컨슈머를 10대로 늘렸는데 왜 4대만 일하고 6대는 놀까?",
    url: "https://kafka.apache.org/documentation/#intro_concepts_and_terms",
    tags: ["Kafka", "백엔드", "시스템설계", "분산시스템"],
    summaryBullets: [
      "Kafka 토픽은 여러 파티션으로 나뉘며, 순서 보장은 오직 같은 파티션 안에서만 성립한다.",
      "같은 컨슈머 그룹 안에서 1개 파티션은 최대 1개 컨슈머만 읽을 수 있다 → 컨슈머 수 > 파티션 수면 초과분은 유휴 상태!",
      "같은 주문 ID 이벤트를 순서대로 처리하려면 반드시 `orderId`를 파티션 키로 지정해야 한다.",
    ],
    slides: [
      {
        heading: "병렬성 상한 = 파티션 개수",
        body: "파티션이 4개면 하나의 컨슈머 그룹이 동시에 처리할 수 있는 최대 병렬도는 4입니다. 처리량이 부족할 때 Pod만 10개로 늘려도 6대는 완전히 놀게 됩니다. 단, 파티션 수를 나중에 늘리면 키 해시 매핑이 바뀌어 기존 키의 순서가 깨질 수 있어 초기 산정이 중요합니다.",
        code: `Topic (Partitions: 4)\n  P0 → Consumer 1\n  P1 → Consumer 2\n  P2 → Consumer 3\n  P3 → Consumer 4\n       Consumer 5 (Idle — 파티션 없음!)`,
      },
      {
        heading: "왜 컨슈머 그룹이 여러 개면 각자 다 읽을까?",
        body: "Kafka는 RabbitMQ처럼 소비하면 메시지를 지우지 않고 디스크 로그에 오프셋(Offset) 단위로 보존합니다. 덕분에 '결제 서비스 그룹', '알림 서비스 그룹', '데이터 분석 그룹'이 같은 토픽을 서로 간섭 없이 독립된 오프셋으로 동시에 소비(Fan-out)할 수 있습니다.",
      },
      {
        heading: "리밸런싱(Rebalancing) 폭풍 주의보",
        body: "컨슈머가 처리 시간이 길어 `max.poll.interval.ms`를 넘기면 브로커가 죽었다고 오판해 그룹 전체 파티션을 재할당(Stop-The-World)합니다. CooperativeStickyAssignor를 쓰고 무거운 작업은 워커나 배치 크기를 조절해 리밸런싱을 최소화하세요.",
      },
      {
        heading: "At-least-once와 멱등성(Idempotency) 설계",
        body: "네트워크 재시도나 오프셋 커밋 직전 크래시로 같은 메시지가 2번 올 수 있습니다. 프로듀서엔 `enable.idempotence=true`를 켜고, 컨슈머는 `event_id` 유니크 키로 중복 처리를 막아 **결과적 멱등성**을 보장하세요.",
      },
    ],
    quiz: {
      question: "파티션이 3개인 Kafka 토픽을 하나의 컨슈머 그룹에 속한 5대의 컨슈머가 구독할 때 실제로 메시지를 소비하는 컨슈머 수는?",
      options: ["1대", "3대", "5대 모두", "0대 (에러 발생)"],
      answerIndex: 1,
      explanation: "동일 컨슈머 그룹 내에서 하나의 파티션은 단 하나의 컨슈머에만 할당되므로, 파티션 3개면 최대 3대만 일하고 2대는 대기합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:rate-limiter",
    sourceName: "DB & Backend Classic",
    title: "API Rate Limiter 4대 알고리즘: Token Bucket vs Sliding Window",
    hookTitle: "트래픽 폭탄을 막는 Rate Limiter, 1분 경계 버그를 아시나요?",
    url: "https://blog.cloudflare.com/counting-things-a-lot-of-different-things/",
    tags: ["시스템설계", "백엔드", "인프라"],
    summaryBullets: [
      "Fixed Window(분당 100회)는 00:59에 100회 + 01:00에 100회가 몰려 2초 만에 200회가 통과하는 경계 폭주 버그가 있다.",
      "Token Bucket은 일정 속도로 토큰이 채워져 짧은 순간 버스트(Burst)를 유연하게 허용한다(AWS·Stripe 등 실무 최다 사용).",
      "분산 환경에서는 Redis Lua 스크립트로 '조회 + 차감'을 원자적으로 실행해야 Race Condition이 안 생긴다.",
    ],
    slides: [
      {
        heading: "4가지 알고리즘 핵심 비교",
        body: "Fixed Window는 구현이 가장 쉽지만 경계 2배 버그가 있습니다. Sliding Window Log는 정확하지만 요청 타임스탬프를 다 저장해 메모리를 많이 씁니다. 실무에서는 **Token Bucket**(버스트 허용)과 **Sliding Window Counter**(가중 평균 근사, 메모리 O(1))가 투톱입니다.",
        code: `Token Bucket   : 순간 버스트 허용, API 게이트웨이 표준\nLeaky Bucket   : 일정 속도로만 배출 (트래픽 평탄화)\nSliding Log    : 100% 정확, Redis ZSET 메모리 큼\nSliding Counter: 이전+현재 윈도우 가중합, 가볍고 정확`,
      },
      {
        heading: "분산 환경 Race Condition과 Redis Lua",
        body: "서버 5대가 각자 `GET count` → `+1` → `SET count`를 하면 동시 요청 시 실제보다 훨씬 많은 요청이 통과해 버립니다. Redis에서 단일 스레드로 원자 실행되는 Lua 스크립트(또는 `INCR` + `EXPIRE`)로 묶어야 정확합니다.",
      },
      {
        heading: "응답 헤더 표준과 클라이언트 배려",
        body: "제한 초과 시 `429 Too Many Requests`와 함께 `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining` 헤더를 내려주어 정상 클라이언트가 우아하게 백오프하도록 유도하세요.",
      },
    ],
    quiz: {
      question: "Fixed Window Counter 방식 Rate Limiter의 가장 대표적인 단점은?",
      options: [
        "구현이 너무 복잡하다",
        "시간 윈도우 경계 직전·직후에 요청이 몰리면 허용량의 최대 2배가 통과할 수 있다",
        "HTTP GET 요청에는 적용할 수 없다",
        "메모리를 기가바이트 단위로 쓴다",
      ],
      answerIndex: 1,
      explanation: "예컨대 분당 100회 제한일 때 59초에 100회, 다음 분 0초에 100회가 들어오면 2초 사이에 200회가 통과하는 경계 버스트 문제가 발생합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 3,
  },
  {
    externalId: "cs:distributed-lock-fencing",
    sourceName: "DB & Backend Classic",
    title: "분산 락의 함정: GC Pause와 Fencing Token",
    hookTitle: "Redis 분산 락을 걸었는데도 중복 결제가 터지는 이유",
    url: "https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html",
    tags: ["분산시스템", "시스템설계", "백엔드", "Redis"],
    summaryBullets: [
      "서버 A가 TTL 10초짜리 Redis 락을 잡고 작업하다가 GC Pause나 네트워크 지연으로 12초 멈추면 락이 자동 만료된다.",
      "그사이 서버 B가 락을 획득해 작업하는데, 깨어난 A가 자기가 락을 쥐고 있는 줄 알고 DB에 구 데이터를 덮어써 버린다!",
      "단순 락만 믿지 말고, 단조 증가하는 Fencing Token을 DB가 검증하거나 DB 유니크 제약/낙관적 락으로 최종 방어해야 한다.",
    ],
    slides: [
      {
        heading: "마틴 클레프만(DDIA 저자)의 유명한 경고",
        body: "분산 시스템에서 모든 노드의 시계는 완벽히 동기화되지 않으며, 어느 프로세스든 GC Pause나 가상머신 스냅샷·패킷 지연으로 갑자기 몇 초간 멈출 수 있습니다. 따라서 TTL 기반 분산 락만으로는 '절대 동시 쓰기 방지(Correctness)'를 보장할 수 없습니다.",
      },
      {
        heading: "Fencing Token으로 만료된 좀비 쓰기 차단",
        body: "락 서비스(ZooKeeper/etcd 등)가 락을 발급할 때마다 1씩 증가하는 번호(Fencing Token)를 함께 줍니다. 저장소는 이전에 처리한 최대 토큰 번호를 기억해 두고, 더 작은 토큰을 들고 온 늦은 요청을 단칼에 거절합니다.",
        code: `Client A (token=33) --[GC Pause 12s]--→ Storage (거절! 현재=34)\nClient B (token=34) ----→ Storage (성공! max_token=34 갱신)`,
      },
      {
        heading: "실무에서의 현실적 구분: 효율성 vs 정합성",
        body: "중복 이메일 발송을 대충 줄이거나 캐시 리빌드를 아끼는 '효율성(Efficiency)' 용도엔 Redis 분산 락(SET NX PX + 소유자 UUID Lua 해제)이 훌륭합니다. 하지만 결제·재고처럼 돈이 걸린 '정합성(Correctness)'은 반드시 DB의 `UNIQUE` 제약, 버전 체크, 멱등키(Idempotency Key)로 최종 방어선을 쳐야 합니다.",
      },
    ],
    quiz: {
      question: "분산 락을 획득한 클라이언트가 GC Pause 등으로 지연되어 락이 만료된 뒤 뒤늦게 저장소에 쓰는 사고를 막는 기법은?",
      options: ["Round Robin", "Fencing Token (단조 증가 토큰 검증)", "Long Polling", "DNS Caching"],
      answerIndex: 1,
      explanation: "락 서비스가 매번 증가하는 Fencing Token을 발급하고, 저장소가 이전보다 작은 토큰의 쓰기를 거절하면 만료된 클라이언트의 오염을 막을 수 있습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:grpc-vs-rest",
    sourceName: "DB & Backend Classic",
    title: "gRPC vs REST: 마이크로서비스 내부 통신의 정석",
    hookTitle: "왜 내부 MSA 통신은 REST 대신 gRPC를 많이 쓸까?",
    url: "https://grpc.io/docs/what-is-grpc/introduction/",
    tags: ["백엔드", "네트워크", "시스템설계"],
    summaryBullets: [
      "REST는 사람이 읽기 좋은 JSON(텍스트) 기반이라 외부 공개 API·브라우저 연동에 최적이다.",
      "gRPC는 HTTP/2 멀티플렉싱 + 바이너리 직렬화(Protobuf)를 사용해 페이로드가 작고 파싱이 훨씬 빠르다.",
      "`.proto` 스키마로 클라이언트·서버 코드를 자동 생성해 강한 타입 계약과 양방향 스트리밍을 제공한다.",
    ],
    slides: [
      {
        heading: "JSON vs Protocol Buffers(Protobuf)",
        body: "JSON은 매 응답마다 `\"user_name\": \"alice\"`처럼 필드 이름 문자열을 반복 전송합니다. Protobuf는 `.proto`에 정의된 필드 번호(`1`, `2`)와 압축된 바이너리(Varint)만 보내므로 페이로드 크기가 30~70% 줄고 직렬화 CPU 비용이 대폭 낮아집니다.",
      },
      {
        heading: "실무 조합 공식: 외부 REST + 내부 gRPC",
        body: "브라우저·모바일 ↔ API Gateway 구간은 캐싱과 디버깅(`curl`)이 쉬운 REST(또는 GraphQL)를 쓰고, 데이터센터 내부의 초당 수만 회 Service ↔ Service 구간은 gRPC로 묶는 하이브리드가 가장 흔합니다.",
      },
      {
        heading: "K8s에서 gRPC 도입 시 가장 많이 겪는 함정",
        body: "gRPC는 HTTP/2 특성상 하나의 TCP 커넥션을 오래 유지하며 그 위로 수천 요청을 흘립니다. Kubernetes 기본 `ClusterIP` Service는 L4(커넥션 단위) 분산이라 Pod를 10개로 스케일아웃해도 기존 커넥션이 붙은 1개 Pod로 트래픽이 몰립니다! 반드시 L7 프록시(Envoy/Istio/Traefik)나 Headless Service + 클라이언트 LB를 써야 합니다.",
      },
    ],
    quiz: {
      question: "gRPC가 HTTP/2 단일 장기 커넥션을 재사용하기 때문에 Kubernetes 환경에서 L4 로드밸런서만 쓸 때 발생할 수 있는 문제는?",
      options: [
        "Protobuf 파일이 깨진다",
        "트래픽이 여러 Pod에 고르게 분산되지 않고 특정 Pod로 쏠릴 수 있다",
        "HTTPS를 사용할 수 없다",
        "DNS 조회가 불가능하다",
      ],
      answerIndex: 1,
      explanation: "L4 LB는 커넥션 단위로 분산하므로 HTTP/2처럼 한 커넥션에 요청을 멀티플렉싱하는 gRPC는 L7 LB(Envoy, Istio, Traefik 등)가 필요합니다.",
    },
    relevanceScore: 8,
    readTimeMin: 3,
  },

  // === CS FUNDAMENTALS / NETWORKING ===
  {
    externalId: "cs:tcp-handshake-timewait",
    sourceName: "CS Classic",
    title: "TCP 3-Way Handshake와 TIME_WAIT 소켓 고갈",
    hookTitle: "트래픽 몰릴 때 TIME_WAIT 소켓이 수만 개 쌓여 포트가 고갈되는 이유",
    url: "https://blog.cloudflare.com/when-tcp-sockets-refuse-to-die/",
    tags: ["네트워크", "CS", "Linux", "인프라"],
    summaryBullets: [
      "TCP 연결 종료(4-Way Handshake) 시 연결을 먼저 끊은 쪽(Active Close)은 2MSL(리눅스 60초) 동안 TIME_WAIT 상태에 머문다.",
      "이유: 네트워크에 늦게 떠돌던 이전 패킷이 새 연결에 섞이는 것을 막고, 마지막 ACK 유실 시 재전송하기 위해서다.",
      "HTTP Keep-Alive(커넥션 풀)를 안 쓰면 초당 수천 개 TIME_WAIT가 쌓여 임시 포트(ephemeral port)가 바닥난다!",
    ],
    slides: [
      {
        heading: "왜 바로 닫지 않고 60초(2MSL)를 기다릴까?",
        body: "① 내가 보낸 마지막 `ACK`가 네트워크에서 유실되면 상대방이 `FIN`을 재전송하는데, 소켓이 이미 닫혀 있으면 `RST` 에러가 납니다. ② 이전 연결의 지연 패킷이 똑같은 `(IP, Port)` 새 연결에 뒤늦게 도착해 데이터를 오염시키는 것을 막기 위해 패킷 최대 수명(MSL)의 2배를 기다립니다.",
      },
      {
        heading: "임시 포트(Ephemeral Port) 고갈 계산",
        body: "리눅스 기본 임시 포트 범위(`32768~60999`)는 약 28,000개입니다. Keep-Alive 없이 백엔드가 외부 API나 DB에 초당 500번 새 TCP 연결을 맺고 끊으면 60초 만에 30,000개 `TIME_WAIT`가 쌓여 `Cannot assign requested address` 장애가 터집니다!",
        code: `# 현재 소켓 상태별 개수 확인\nss -tan | awk 'NR>1 {print $1}' | sort | uniq -c\n# 임시 포트 범위 확인\nsysctl net.ipv4.ip_local_port_range`,
      },
      {
        heading: "정석 해법: Keep-Alive & Connection Pool",
        body: "근본 해결책은 리버스 프록시(Nginx/Traefik `upstream keepalive`)와 HTTP 클라이언트(axios/fetch/Go Transport)에서 **커넥션을 재사용**하는 것입니다. 커널 튜닝으로 `tcp_tw_reuse=1`을 쓰되, 옛날 블로그에 나오는 `tcp_tw_recycle`은 NAT 환경에서 패킷 드롭 장애를 일으켜 최신 리눅스에선 삭제됐으니 절대 쓰지 마세요.",
      },
    ],
    quiz: {
      question: "TCP 연결 종료 후 Active Close 측이 일정 시간 `TIME_WAIT` 상태를 유지하는 핵심 이유가 아닌 것은?",
      options: [
        "지연되어 도착한 이전 연결의 패킷이 새 연결에 혼입되는 것을 방지",
        "마지막 ACK가 유실되었을 때 상대방의 FIN 재전송에 응답하기 위해",
        "커널 메모리를 영구적으로 확보해두기 위해",
        "신뢰성 있는 연결 종료를 보장하기 위해",
      ],
      answerIndex: 2,
      explanation: "TIME_WAIT는 마지막 ACK 유실 대응과 지연 패킷(delayed duplicate) 혼입 방지를 위한 프로토콜 안전장치입니다.",
    },
    relevanceScore: 10,
    readTimeMin: 4,
  },
  {
    externalId: "cs:http1-http2-http3",
    sourceName: "CS Classic",
    title: "HTTP/1.1 → HTTP/2 → HTTP/3(QUIC) 진화사",
    hookTitle: "HTTP/2가 멀티플렉싱을 넣었는데도 굳이 UDP 기반 HTTP/3가 나온 이유",
    url: "https://cloudflare.com/learning/performance/what-is-http3/",
    tags: ["네트워크", "CS", "인프라"],
    summaryBullets: [
      "HTTP/1.1은 한 연결에서 앞 응답이 끝나야 다음 응답을 보내는 HTTP HOL(Head-of-Line) 블로킹이 있었다.",
      "HTTP/2는 1개 TCP 커넥션에서 여러 스트림을 동시에 보내 HTTP HOL을 풀었지만, TCP 패킷 1개만 유실돼도 전체 스트림이 멈추는 TCP HOL이 남았다.",
      "HTTP/3는 UDP 위 QUIC 프로토콜을 써서 스트림별 독립 복구 + TLS 통합 1-RTT/0-RTT 연결 + 와이파이↔LTE 전환을 해결했다!",
    ],
    slides: [
      {
        heading: "HTTP/1.1 → HTTP/2의 혁신",
        body: "HTTP/1.1 시절 브라우저는 동시 다운로드를 위해 도메인당 TCP 연결을 6개씩 뚫고 이미지를 스프라이트로 합치는 꼼수를 썼습니다. HTTP/2는 바이너리 프레이밍 + 헤더 압축(HPACK) + 1개 연결 내 스트림 멀티플렉싱으로 이 문제를 크게 개선했습니다.",
      },
      {
        heading: "그런데 왜 HTTP/2가 불안정한 무선망에서 오히려 느릴까?",
        body: "TCP는 바이트 스트림의 '엄격한 순서'를 보장합니다. HTTP/2가 이미지·JS·API 요청 10개를 한 TCP에 태웠는데 패킷 1개만 유실되면, 재전송이 올 때까지 나머지 9개 스트림도 커널 버퍼에서 전부 대기(TCP HOL Blocking)합니다.",
        code: `HTTP/1.1 : 요청-응답 순차 처리 (TCP, HTTP HOL)\nHTTP/2   : 스트림 멀티플렉싱 (TCP → 패킷 1개 손실 시 전체 정지)\nHTTP/3   : 스트림별 독립 복구 + 내장 TLS 1.3 (UDP/QUIC)`,
      },
      {
        heading: "QUIC의 모바일 킬러 기능: Connection Migration",
        body: "TCP는 `(출발 IP, 포트, 목적 IP, 포트)` 4-Tuple로 연결을 식별하므로, 집 와이파이에서 엘리베이터 타며 5G로 바뀌면 연결이 끊기고 처음부터 다시 맺어야 합니다. QUIC은 **Connection ID**로 식별해 IP가 바뀌어도 영상·통화가 안 끊깁니다.",
      },
      {
        heading: "왜 새 전송 프로토콜을 안 만들고 UDP 위에 얹었을까?",
        body: "전 세계 라우터·방화벽(Middlebox)이 TCP와 UDP 외의 새로운 IP 프로토콜 번호를 대부분 차단하고, OS 커널 업데이트는 수년이 걸립니다. UDP 위 유저 공간에 QUIC을 구현함으로써 브라우저·서버 업데이트만으로 즉시 배포할 수 있었습니다.",
      },
    ],
    quiz: {
      question: "HTTP/3(QUIC)가 TCP 대신 UDP를 기반으로 설계된 가장 핵심적인 이유는?",
      options: [
        "UDP는 패킷 유실이 절대 발생하지 않아서",
        "TCP 계층의 Head-of-Line 블로킹을 없애고 스트림별 독립 전송·빠른 핸드셰이크를 구현하기 위해",
        "방화벽을 무조건 통과하기 위해",
        "암호화를 생략하기 위해",
      ],
      answerIndex: 1,
      explanation: "TCP는 순서 보장 특성 때문에 패킷 1개만 유실돼도 모든 HTTP/2 스트림이 대기하지만, QUIC은 UDP 위에서 스트림별 독립 손실 복구를 구현했습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:tls-1-3",
    sourceName: "CS Classic",
    title: "HTTPS의 심장: TLS 1.3은 어떻게 1-RTT 만에 암호화를 끝낼까?",
    hookTitle: "비대칭키로 시작해서 대칭키로 통신하는 HTTPS 30초 정리",
    url: "https://www.cloudflare.com/learning/ssl/why-use-tls-1.3/",
    tags: ["네트워크", "보안", "CS"],
    summaryBullets: [
      "HTTPS는 느린 비대칭키(ECDHE/인증서)로 처음 '세션 키'만 안전하게 교환하고, 실제 데이터는 초고속 대칭키(AES-GCM/ChaCha20)로 암호화한다.",
      "TLS 1.2는 키 교환에 2-RTT가 걸렸지만, TLS 1.3은 ClientHello에 키 공유 파라미터를 미리 실어 1-RTT로 단축했다.",
      "정적 RSA 키 교환을 퇴출해, 나중에 서버 개인키가 털려도 과거 패킷을 못 푸는 완전 순방향 비밀성(PFS)을 강제한다.",
    ],
    slides: [
      {
        heading: "인증서(CA)가 막아주는 것: 중간자 공격(MITM)",
        body: "공개키만 주고받으면 중간에 해커가 자기 공개키로 바꿔치기할 수 있습니다. 그래서 신뢰된 인증기관(CA: Let's Encrypt 등)이 서버의 도메인과 공개키에 전자서명한 인증서를 발급하고, 브라우저는 OS에 내장된 루트 CA 공개키로 이를 검증합니다.",
      },
      {
        heading: "TLS 1.2 (2-RTT) vs TLS 1.3 (1-RTT / 0-RTT)",
        body: "TLS 1.3은 취약한 암호 스위트(RC4, SHA-1, CBC 등)를 싹 걷어내고 현대적 AEAD(AES-GCM, ChaCha20)만 남겨, 클라이언트가 첫 `ClientHello`에 아예 키 교환용 임시 공개키(`key_share`)를 함께 보내 왕복을 절반으로 줄였습니다.",
        code: `Client ── ClientHello + key_share ──→ Server\nClient ←── ServerHello + key_share + Cert + Finished ── Server\nClient ── Finished + 암호화된 HTTP 요청 즉시 시작! ──→ Server`,
      },
      {
        heading: "완전 순방향 비밀성(PFS: Perfect Forward Secrecy)",
        body: "매 세션마다 일회용(Ephemeral) Diffie-Hellman 키를 만들어 통신이 끝나면 메모리에서 버립니다. 해커가 오늘 암호화 패킷을 다 녹화해 두고 1년 뒤 서버 인증서 개인키를 훔쳐도, 과거 세션 키는 복구할 수 없습니다.",
      },
    ],
    quiz: {
      question: "HTTPS 통신에서 실제 HTTP 본문 데이터를 암호화하는 데 주로 대칭키(AES 등)를 사용하는 이유는?",
      options: [
        "비대칭키보다 연산 속도가 압도적으로 빠르기 때문",
        "대칭키는 키 교환 과정이 아예 필요 없어서",
        "브라우저가 비대칭키를 지원하지 않아서",
        "인증서 비용이 무료라서",
      ],
      answerIndex: 0,
      explanation: "비대칭키는 안전하게 키를 교환하고 신원을 검증하는 데 쓰고, 대량 데이터 암호화는 속도가 훨씬 빠른 대칭키 세션 키를 사용합니다.",
    },
    relevanceScore: 8,
    readTimeMin: 4,
  },
  {
    externalId: "cs:dns-recursive-ttl",
    sourceName: "CS Classic",
    title: "브라우저에 도메인을 치면 벌어지는 일: DNS와 TTL 캐싱",
    hookTitle: "도메인 IP를 바꿨는데 왜 어떤 사람은 옛 서버로 계속 들어갈까?",
    url: "https://www.cloudflare.com/learning/dns/what-is-dns/",
    tags: ["네트워크", "인프라", "CS"],
    summaryBullets: [
      "도메인 조회는 브라우저 캐시 → OS 캐시 → 재귀 리졸버(1.1.1.1/8.8.8.8) → Root → TLD(.com) → 권한 네임서버 순으로 일어난다.",
      "각 단계가 레코드의 TTL(Time To Live) 동안 결과를 캐싱하므로 IP를 바꿔도 TTL 만료 전엔 구 IP로 접속된다.",
      "서버 이전 작업 전에는 미리 TTL을 60초로 낮춰두고 이전 완료 후 다시 늘리는 것이 인프라 정석이다.",
    ],
    slides: [
      {
        heading: "계층적 위임 구조 (전 세계 도메인을 분산 관리하는 법)",
        body: "전 세계 수억 개 도메인을 서버 1대에 다 넣을 수 없습니다. Root(`.`)는 `.com` 서버 위치만, TLD(`.com`)는 `example.com`의 권한 네임서버 위치만 알려주는 트리 구조 덕분에 수십억 기기가 확장성 있게 조회합니다.",
        code: `Client → Recursive Resolver (1.1.1.1)\n           ├─→ Root Server (.)       → ".com은 여기"\n           ├─→ TLD Server (.com)     → "example.com NS는 여기"\n           └─→ Authoritative NS      → "A 레코드: 203.0.113.10"`,
      },
      {
        heading: "핵심 레코드 4종 한눈에 정리",
        body: "`A`(IPv4 주소), `AAAA`(IPv6 주소), `CNAME`(다른 도메인 별칭 — 단, 루트 도메인 `@`엔 원칙적으로 불가해 Cloudflare 등은 CNAME Flattening 지원), `TXT`(SPF/DKIM 메일 인증·도메인 소유권 증명).",
      },
      {
        heading: "Kubernetes CoreDNS와 `ndots:5` 함정",
        body: "K8s Pod의 `/etc/resolv.conf`는 기본 `ndots:5`입니다. 점이 5개 미만인 외부 도메인(`api.openai.com`)을 조회할 때 `svc.cluster.local` 등 내부 도메인 4곳을 먼저 헛질의한 뒤에야 외부 DNS를 물어봐 지연과 CoreDNS 부하가 4~5배 커집니다.",
      },
    ],
    quiz: {
      question: "홈서버나 운영 서버의 도메인 IP를 무중단으로 이전하기 하루 전에 DNS 레코드에 미리 해두어야 할 작업은?",
      options: [
        "TTL 값을 미리 짧게(예: 60초) 낮춰둔다",
        "TTL 값을 1주일로 늘려둔다",
        "A 레코드를 전부 삭제해둔다",
        "SSL 인증서를 미리 폐기한다",
      ],
      answerIndex: 0,
      explanation: "이전 전에 TTL을 짧게 내려두어야 실제 IP 변경 시 전 세계 DNS 리졸버 캐시가 빠르게 새 IP로 갱신됩니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:process-thread-coroutine",
    sourceName: "CS Classic",
    title: "프로세스 vs 스레드 vs 코루틴(고루틴/Virtual Thread)",
    hookTitle: "스레드 1만 개는 터지는데 고루틴/가상 스레드 100만 개가 버티는 이유",
    url: "https://openjdk.org/jeps/444",
    tags: ["OS", "CS", "백엔드"],
    summaryBullets: [
      "프로세스는 독립 메모리 공간을 가져 안전하지만 전환 비용이 크고, OS 커널 스레드는 힙을 공유하지만 스택(1~8MB)과 커널 스위칭 비용이 든다.",
      "코루틴·고루틴·Java Virtual Thread는 유저 공간에서 수 KB 스택으로 스케줄링되는 경량 실행 단위(M:N 모델)다.",
      "I/O 대기 시 OS 스레드를 블로킹하지 않고 다른 작업으로 즉시 갈아타므로 I/O 집약 백엔드에서 압도적 효율을 낸다.",
    ],
    slides: [
      {
        heading: "OS 스레드 컨텍스트 스위칭이 비싼 이유",
        body: "OS 커널 스레드를 교체할 때는 유저 모드 → 커널 모드 전환, CPU 레지스터 저장/복원, 그리고 더 치명적으로 **CPU L1/L2 캐시와 TLB가 오염(Cache Miss 폭증)**됩니다. 스레드가 CPU 코어 수보다 훨씬 많아지면 오버헤드가 본업을 잡아먹습니다.",
      },
      {
        heading: "M:N 스케줄링 — 소수의 캐리어 스레드에 수십만 작업 얹기",
        body: "Go 런타임(GMP 모델)이나 Java 21 Virtual Thread는 물리 CPU 코어 수만큼의 OS 스레드(M)만 띄우고, 수십만 개의 경량 고루틴/가상 스레드(N, 초기 스택 ~2KB)를 유저 공간에서 갈아끼웁니다.",
        code: `OS Thread 1:1 모델  → 10,000 요청 = OS 스레드 10,000개 (~10GB RAM)\nM:N 경량 스레드 모델 → 100,000 요청 = OS 스레드 8개 (~200MB RAM)`,
      },
      {
        heading: "주의할 함정: CPU-bound 작업과 Thread Pinning",
        body: "가상 스레드/비동기(async)는 DB·HTTP 응답을 기다리는 I/O 작업에만 마법처럼 강합니다. 영상 인코딩 같은 순수 CPU 연산은 물리 코어 수 이상 빨라지지 않으며, Java 21에서 `synchronized` 블록 안에서 I/O를 타면 OS 스레드가 묶이는 Pinning 이슈가 생길 수 있습니다(Java 24에서 개선).",
      },
    ],
    quiz: {
      question: "Go의 고루틴이나 Java 21의 Virtual Thread가 OS 스레드보다 훨씬 많이(수십만 개) 생성될 수 있는 핵심 이유는?",
      options: [
        "CPU 코어를 자동으로 늘려주기 때문",
        "커널 컨텍스트 스위칭 없이 유저 공간에서 매우 작은 스택으로 스케줄링되기 때문",
        "메모리를 디스크에만 저장하기 때문",
        "병렬성이 아니라 순차 실행만 해서",
      ],
      answerIndex: 1,
      explanation: "유저 레벨 스케줄러가 수 KB 단위의 경량 스택을 소수의 OS 캐리어 스레드에 멀티플렉싱하므로 메모리와 스위칭 비용이 극도로 적습니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
  {
    externalId: "cs:cap-pacelc",
    sourceName: "CS Classic",
    title: "CAP 정리와 그 너머의 PACELC",
    hookTitle: "분산 시스템에서 'CA 시스템'은 현실에 존재하지 않는다",
    url: "https://en.wikipedia.org/wiki/PACELC_design_principle",
    tags: ["분산시스템", "시스템설계", "CS"],
    summaryBullets: [
      "네트워크 단절(P)은 현실 분산 환경에서 반드시 일어나므로, 실제 선택지는 장애 시 일관성(CP) vs 가용성(AP) 둘 중 하나다.",
      "CP(etcd, ZooKeeper, 금융 원장): 네트워크가 끊기면 틀린 값을 주느니 차라리 에러를 낸다.",
      "PACELC은 한 발 더 나아가 '장애 없을 때(Else)도 지연시간(Latency) vs 일관성(Consistency) 트레이드오프가 있다'고 짚어준다.",
    ],
    slides: [
      {
        heading: "왜 CA 분산 시스템은 불가능한가?",
        body: "노드 A와 B 사이의 랜선이 뽑히거나 스위치 패킷이 유실(Partition)됐을 때, B로 들어온 요청에 ① '최신 동기화가 안 됐으니 에러 반환'(CP)하거나 ② '옛 데이터라도 일단 응답'(AP)할 수밖에 없습니다. 네트워크 단절을 없애는 유일한 방법은 아예 단일 서버(비분산)를 쓰는 것뿐입니다.",
      },
      {
        heading: "Kubernetes etcd는 왜 철저한 CP일까?",
        body: "클러스터 상태를 저장하는 `etcd`(Raft 합의)가 양쪽 파티션 모두 쓰기를 허용(Split Brain)하면 같은 Pod가 중복 생성되거나 볼륨이 두 노드에 동시 마운트되어 데이터가 박살 납니다. 그래서 과반수(Quorum = `N/2 + 1`)가 깨지면 쓰기를 멈추며, 이것이 etcd 노드를 항상 **홀수(3, 5대)**로 두는 이유입니다.",
      },
      {
        heading: "PACELC: 평상시에도 피할 수 없는 선택",
        body: "장애가 전혀 없는 평상시(Else)에도 복제본에 동기 복제(Sync)를 기다리면 일관성(C)은 높지만 지연(L)이 커지고, 비동기 복제(Async)를 하면 빠르지만(L) 복제 지연 동안 구 데이터가 보일 수 있습니다(Eventual Consistency).",
        code: `If Partition (장애 시) : Availability(AP) vs Consistency(CP)\nElse (평상시)          : Latency(EL)      vs Consistency(EC)\n예) DynamoDB/Cassandra = PA/EL | Spanner/etcd = PC/EC`,
      },
    ],
    quiz: {
      question: "Kubernetes의 상태 저장소인 `etcd`(Raft 합의 기반)가 네트워크 단절로 과반수(Quorum)를 잃었을 때 선택하는 동작은?",
      options: [
        "가용성을 위해 양쪽 파티션 모두 쓰기를 허용한다 (AP)",
        "일관성을 지키기 위해 소수 파티션의 쓰기 요청을 거부한다 (CP)",
        "모든 데이터를 초기화한다",
        "자동으로 MySQL로 전환된다",
      ],
      answerIndex: 1,
      explanation: "etcd는 Raft 합의 알고리즘을 사용하는 CP 시스템으로, 과반수 정족수가 확보되지 않으면 데이터 불일치를 막기 위해 쓰기를 거부합니다.",
    },
    relevanceScore: 9,
    readTimeMin: 4,
  },
];

function withDifficultyTag(
  list: CsClassicSeed[],
  levelTag: "기초" | "실무"
): CsClassicSeed[] {
  return list.map((item) => ({
    ...item,
    tags: item.tags.includes(levelTag)
      ? item.tags
      : [levelTag, ...item.tags],
  }));
}

export const CS_CLASSICS_SEED: CsClassicSeed[] = [
  ...withDifficultyTag(
    [...CS_CLASSICS_FUNDAMENTALS_1, ...CS_CLASSICS_FUNDAMENTALS_2],
    "기초"
  ),
  ...withDifficultyTag([...CORE_CS_CLASSICS, ...CS_CLASSICS_EXTRA], "실무"),
];
