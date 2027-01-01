import type { CsClassicSeed } from "./cs-classics";

/**
 * 학부 핵심 CS 기초 팩 1/2 (18편): 자료구조 · 알고리즘 · 운영체제 · 컴퓨터 구조
 */
export const CS_CLASSICS_FUNDAMENTALS_1: CsClassicSeed[] = [
  // === 자료구조 & 알고리즘 (8편) ===
  {
    externalId: "cs:ds-array-vs-linkedlist",
    sourceName: "CS 기초 · 자료구조",
    title: "배열(Array) vs 연결 리스트(Linked List)",
    hookTitle: "이론상 삽입은 O(1)인데 왜 실무에선 연결 리스트보다 배열이 훨씬 빠를까?",
    url: "https://en.wikipedia.org/wiki/Array_(data_structure)",
    tags: ["CS", "기초", "자료구조"],
    summaryBullets: [
      "배열은 메모리에 연속 배치되어 인덱스 조회가 O(1)이지만, 중간 삽입·삭제 시 뒤 원소를 밀어야 해 O(n)이다.",
      "연결 리스트는 노드마다 다음 주소를 포인터로 들고 있어 포인터만 바꾸면 삽입·삭제가 O(1)이지만 탐색이 O(n)이다.",
      "하지만 현대 CPU는 연속 메모리를 한 번에 L1 캐시로 퍼오는(공간 지역성) 덕에 순회 속도는 배열이 압도적으로 빠르다.",
    ],
    slides: [
      {
        heading: "메모리 배치의 결정적 차이",
        body: "배열은 시작 주소 + `index × 원소 크기` 한 번의 덧셈으로 바로 점프합니다. 반면 연결 리스트의 각 노드는 힙(Heap) 메모리 곳곳에 흩어져 있어 다음 노드를 찾아갈 때마다 포인터를 역참조해야 합니다.",
        code: `Array       : [10][20][30][40]  (연속 메모리 → 캐시 적중률 99%)\nLinked List : [10|•] ─→ (저 멀리) [20|•] ─→ (또 멀리) [30|null]`,
      },
      {
        heading: "동적 배열(ArrayList / Vec)의 분할 상환 O(1)",
        body: "크기가 고정된 정적 배열의 단점을 해결한 동적 배열은 공간이 꽉 차면 용량을 1.5~2배 늘린 새 배열로 복사합니다. 가끔 O(n) 복사가 일어나지만 전체 평균(Amortized)으로는 끝 삽입이 O(1)입니다.",
      },
      {
        heading: "그럼 연결 리스트는 언제 쓰나?",
        body: "노드 포인터를 이미 쥐고 있는 상태에서 중간 삭제·이동이 빈번한 **LRU 캐시(HashMap + Doubly Linked List)**, OS 스케줄러 대기열, 또는 대용량 원소 재할당 복사를 피해야 할 때 진가를 발휘합니다.",
      },
    ],
    quiz: {
      question: "현대 CPU 환경에서 순차 탐색 속도가 연결 리스트보다 배열이 훨씬 빠른 가장 큰 이유는?",
      options: [
        "배열은 메모리를 전혀 사용하지 않아서",
        "원소가 메모리에 연속 배치되어 CPU 캐시 적중률(공간 지역성)이 높아서",
        "연결 리스트는 O(log n)으로 탐색해서",
        "배열은 포인터 크기가 64바이트라서",
      ],
      answerIndex: 1,
      explanation: "배열은 연속된 주소에 저장되어 CPU 캐시 라인 프리페칭 효율이 극대화되지만, 연결 리스트는 힙 곳곳에 흩어져 캐시 미스가 잦습니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:ds-stack-queue-deque",
    sourceName: "CS 기초 · 자료구조",
    title: "스택(Stack) · 큐(Queue) · 덱(Deque)",
    hookTitle: "함수 호출 스택부터 메시지 큐까지: 가장 단순한 세 자료구조가 세상을 돌린다",
    url: "https://en.wikipedia.org/wiki/Stack_(abstract_data_type)",
    tags: ["CS", "기초", "자료구조"],
    summaryBullets: [
      "스택(LIFO)은 나중에 넣은 것이 먼저 나오며, 함수 호출(Call Stack)·DFS·실행취소(Undo)·괄호 검사에 쓰인다.",
      "큐(FIFO)는 먼저 넣은 것이 먼저 나오며, BFS·작업 대기열·CPU 스케줄링·네트워크 버퍼의 기본이다.",
      "덱(Deque)은 양쪽 끝에서 모두 O(1) 삽입·삭제가 가능해 스택과 큐를 모두 대체하며 슬라이딩 윈도우에 강하다.",
    ],
    slides: [
      {
        heading: "원형 큐(Circular Queue)가 필요한 이유",
        body: "일반 배열로 큐를 구현하면 앞에서 꺼낼(`shift`) 때마다 뒤 원소를 다 당겨야 해 O(n)이 됩니다. `head`와 `tail` 인덱스가 배열 끝에 닿으면 0으로 되감는 **원형 버퍼(Ring Buffer)**를 쓰면 삽입·삭제 모두 O(1)입니다.",
        code: `enqueue: buf[tail] = x; tail = (tail + 1) % CAP\ndequeue: x = buf[head]; head = (head + 1) % CAP`,
      },
      {
        heading: "스택 2개로 큐 만들기 & 콜 스택 오버플로",
        body: "면접 단골인 '스택 2개로 큐 구현'은 입력 스택에 쌓다가 꺼낼 때 출력 스택으로 한 번에 뒤집어 분할 상환 O(1)을 만듭니다. 한편 재귀 함수가 종료 조건 없이 깊어지면 스레드당 1~8MB로 제한된 콜 스택을 넘겨 `StackOverflowError`가 납니다.",
      },
      {
        heading: "실무에서의 선택",
        body: "Java에서는 레거시 `Stack` 클래스(불필요한 `synchronized` 락) 대신 `ArrayDeque`를 쓰는 것이 공식 권장입니다. Python 역시 `list.pop(0)`(O(n)) 대신 `collections.deque.popleft()`(O(1))를 써야 합니다.",
      },
    ],
    quiz: {
      question: "일반 동적 배열의 맨 앞 원소를 꺼내는 `pop(0)` / `shift()` 연산의 시간복잡도와 이를 O(1)로 개선하는 구조는?",
      options: [
        "O(1) / 이진 트리",
        "O(n) / 원형 버퍼(Circular Queue) 또는 Deque",
        "O(log n) / 스택",
        "O(n²) / 해시 테이블",
      ],
      answerIndex: 1,
      explanation: "배열 맨 앞을 지우면 나머지 원소를 한 칸씩 이동해야 해 O(n)이지만, head/tail 포인터를 쓰는 원형 큐나 덱은 O(1)입니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:ds-hash-table",
    sourceName: "CS 기초 · 자료구조",
    title: "해시 테이블(Hash Table)과 충돌 해결",
    hookTitle: "평균 O(1)인 해시맵이 최악에 O(n)으로 망가지는 이유와 HashDoS 방어",
    url: "https://en.wikipedia.org/wiki/Hash_table",
    tags: ["CS", "기초", "자료구조"],
    summaryBullets: [
      "해시 테이블은 키(Key)를 해시 함수에 넣어 배열 인덱스(버킷)로 바로 매핑하므로 조회·삽입·삭제가 평균 O(1)이다.",
      "서로 다른 키가 같은 버킷에 떨어지는 '해시 충돌'은 Separate Chaining 또는 Open Addressing으로 해결한다.",
      "적재율(Load Factor, 보통 0.75)을 넘으면 버킷 배열을 2배로 키우고 전체 키를 다시 배치(Rehashing)한다.",
    ],
    slides: [
      {
        heading: "충돌 해결 2대 방식: Chaining vs Open Addressing",
        body: "**Separate Chaining**(Java HashMap)은 같은 버킷에 연결 리스트(길어지면 트리)를 매답니다. **Open Addressing**(Python dict, Go map)은 충돌 시 빈 칸이 나올 때까지 옆 칸을 탐색(Linear/Quadratic Probing)해 캐시 효율이 높습니다.",
        code: `Chaining        : bucket[3] → (k1,v1) → (k2,v2)\nOpen Addressing : [k1] [k2(충돌→옆칸)] [빈칸]`,
      },
      {
        heading: "Java 8 HashMap의 트릭: Treeify",
        body: "공격자가 의도적으로 같은 해시값을 내는 키를 수만 개 보내면(HashDoS) 체인이 길어져 O(n)으로 서버 CPU가 100% 뻗습니다. 그래서 Java 8+는 한 버킷에 8개 이상 쌓이면 연결 리스트를 **Red-Black 트리**로 자동 전환해 최악을 O(log n)으로 방어합니다.",
      },
      {
        heading: "언어별 Hash Map 실무 상식",
        body: "Python `dict`와 Rust `HashMap`은 프로세스 시작 시 랜덤 시드를 섞어(SipHash) HashDoS를 막습니다. 또한 객체를 키로 쓸 때 `equals`를 재정의하고 `hashCode`를 안 맞추면 맵에서 영영 못 찾는 치명적 버그가 생깁니다.",
      },
    ],
    quiz: {
      question: "Java 8 이상의 HashMap에서 한 버킷에 충돌하는 키가 일정 개수(8개) 이상 쌓였을 때 최악 시간복잡도를 O(n)에서 O(log n)으로 낮추기 위해 바꾸는 자료구조는?",
      options: ["원형 큐", "Red-Black 트리", "배열 스택", "단일 연결 리스트"],
      answerIndex: 1,
      explanation: "버킷 체인이 길어지면 Red-Black 트리로 변환(Treeify)해 최악의 경우에도 O(log n) 조회 성능을 보장합니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:ds-heap-priority-queue",
    sourceName: "CS 기초 · 자료구조",
    title: "힙(Heap)과 우선순위 큐",
    hookTitle: "최솟값만 매번 O(1)에 뽑으면서 정렬 비용을 아끼는 완전 이진 트리의 마법",
    url: "https://en.wikipedia.org/wiki/Binary_heap",
    tags: ["CS", "기초", "자료구조"],
    summaryBullets: [
      "힙은 '부모가 항상 자식보다 작거나(Min-Heap) 크다(Max-Heap)'는 규칙만 지키는 완전 이진 트리다.",
      "전체 정렬(O(n log n)) 대신 최댓값·최솟값 확인은 O(1), 삽입과 꺼내기(extract)는 O(log n)에 끝낸다.",
      "포인터 없이 배열 인덱스의 간단한 수식만으로 부모·자식을 오갈 수 있어 메모리 효율이 뛰어나다.",
    ],
    slides: [
      {
        heading: "포인터 없이 배열 하나로 트리 표현하기",
        body: "힙은 빈틈없이 왼쪽부터 채우는 완전 이진 트리라서 일반 배열에 쭉 펼쳐 담을 수 있습니다. 0-index 기준 현재 노드 `i`에서 부모와 자식은 비트 연산 수준의 간단한 수식으로 바로 계산됩니다.",
        code: `       [10]          배열: [10, 20, 15, 40, 50]\n      /    \\         parent(i) = (i - 1) >> 1\n   [20]    [15]      left(i)   = 2*i + 1\n   /  \\              right(i)  = 2*i + 2\n[40]  [50]`,
      },
      {
        heading: "삽입(Sift-Up)과 삭제(Sift-Down)",
        body: "새 원소는 배열 맨 끝에 넣고 부모와 비교하며 위로 올립니다(Sift-Up). 루트(최솟값)를 꺼낼 때는 맨 끝 원소를 루트로 옮긴 뒤 더 작은 자식과 바꾸며 아래로 내립니다(Sift-Down). 트리 높이가 `log₂ n`이므로 둘 다 O(log n)입니다.",
      },
      {
        heading: "실무와 알고리즘의 핵심 활용처",
        body: "다익스트라 최단 경로, OS 타이머/작업 스케줄러, K개 정렬 리스트 병합, '실시간 상위 K개(Top-K) 인기 검색어' 추출에 필수입니다. 특히 배열 전체를 한 번에 힙으로 만드는 `heapify`는 O(n log n)이 아니라 **O(n)**입니다!",
      },
    ],
    quiz: {
      question: "N개의 원소가 들어있는 일반 배열을 Bottom-Up 방식의 `heapify`로 이진 힙으로 변환하는 시간복잡도는?",
      options: ["O(1)", "O(log n)", "O(n)", "O(n²)"],
      answerIndex: 2,
      explanation: "리프 노드 절반은 내려갈 곳이 없고 상위 노드로 갈수록 노드 수가 절반씩 줄어들어 급수 합이 O(n)으로 수렴합니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:ds-bst-balanced-tree",
    sourceName: "CS 기초 · 자료구조",
    title: "이진 탐색 트리(BST)와 균형 트리(AVL · Red-Black)",
    hookTitle: "정렬된 데이터를 BST에 넣으면 탐색이 O(log n)에서 O(n)으로 추락하는 이유",
    url: "https://en.wikipedia.org/wiki/Red%E2%80%93black_tree",
    tags: ["CS", "기초", "자료구조"],
    summaryBullets: [
      "이진 탐색 트리(BST)는 '왼쪽 < 부모 < 오른쪽' 규칙 덕분에 중위 순회(Inorder) 시 정렬된 결과를 얻는다.",
      "하지만 `1, 2, 3, 4, 5`를 순서대로 넣으면 한쪽으로 길게 쏠린 편향 트리(연결 리스트)가 되어 탐색이 O(n)으로 망가진다.",
      "이를 막기 위해 삽입·삭제 시 스스로 회전(Rotation)해 높이를 O(log n)으로 유지하는 것이 AVL과 Red-Black 트리다.",
    ],
    slides: [
      {
        heading: "편향 트리(Skewed Tree)의 비극",
        body: "균형이 잡힌 BST는 100만 개 데이터도 최대 20번 비교(`log₂ 1,000,000 ≈ 20`)로 찾습니다. 하지만 정렬된 키를 그대로 넣으면 높이가 100만이 되어 최악의 연결 리스트와 다를 바 없어집니다.",
        code: `균형 BST (높이 3)     편향 BST (높이 5 → O(n)!)\n      3                1\n     / \\                \\ \n    2   4                2 → 3 → 4 → 5`,
      },
      {
        heading: "AVL 트리 vs Red-Black 트리",
        body: "**AVL 트리**는 왼쪽·오른쪽 높이 차이를 최대 1로 엄격히 맞춰 **조회**가 가장 빠르지만 삽입·삭제 시 회전이 잦습니다. **Red-Black 트리**는 높이 차이를 최대 2배까지 느슨하게 허용해 **삽입·삭제가 빠르고** 회전 비용이 적습니다.",
      },
      {
        heading: "어디에 쓰일까? (인메모리 vs 디스크)",
        body: "C++ `std::map`, Java `TreeMap`, Linux 커널 CFS 스케줄러 등 **메모리 안 정렬 맵**은 Red-Black 트리가 표준입니다. 반면 **디스크 기반 DB 인덱스**는 디스크 I/O 횟수를 줄이기 위해 한 노드에 수백 개 키를 담는 B+Tree를 씁니다.",
      },
    ],
    quiz: {
      question: "일반 이진 탐색 트리(BST)에 이미 오름차순으로 정렬된 N개의 값을 순서대로 삽입했을 때의 탐색 시간복잡도는?",
      options: ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
      answerIndex: 2,
      explanation: "모든 새 노드가 계속 오른쪽 자식으로만 붙어 높이 N의 편향 트리가 되므로 탐색 시간이 O(n)으로 저하됩니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:algo-bfs-vs-dfs",
    sourceName: "CS 기초 · 알고리즘",
    title: "BFS(너비 우선 탐색) vs DFS(깊이 우선 탐색)",
    hookTitle: "미로 최단 경로는 왜 DFS가 아니라 무조건 BFS로 풀어야 할까?",
    url: "https://en.wikipedia.org/wiki/Breadth-first_search",
    tags: ["CS", "기초", "알고리즘"],
    summaryBullets: [
      "BFS는 큐(Queue)를 써서 시작점에서 가까운 거리(1칸 → 2칸 → 3칸) 순으로 물결처럼 퍼지며 탐색한다.",
      "DFS는 스택(또는 재귀)을 써서 한 갈래 끝까지 파고든 뒤 막히면 되돌아오는(Backtracking) 방식이다.",
      "간선 가중치가 모두 같은 그래프에서 BFS가 목표에 처음 도달한 경로는 수학적으로 항상 최단 거리다.",
    ],
    slides: [
      {
        heading: "두 탐색의 동작 비교 (시간복잡도 O(V + E))",
        body: "인접 리스트 기준 정점 `V`개와 간선 `E`개를 한 번씩만 방문하면 둘 다 시간복잡도는 O(V + E)로 같습니다. 핵심 차이는 **방문 순서**와 **메모리 사용 패턴**입니다.",
        code: `BFS (Queue) : 거리 1 전부 → 거리 2 전부 → 거리 3...\nDFS (Stack) : 한 길 끝까지 ↓ 막히면 Backtrack ↑`,
      },
      {
        heading: "실전에서 BFS를 고를 때 vs DFS를 고를 때",
        body: "**BFS**: 최단 거리(가중치 동일), 최소 환승 횟수, 촌수 계산, 네트워크 홉 수. **DFS**: 모든 경로/조합 탐색(백트래킹), 사이클 검출, 위상 정렬, 연결 요소(섬 개수) 파악, 메모리 제한이 빡빡할 때(넓은 트리에서 BFS 큐 폭발 방지).",
      },
      {
        heading: "자주 하는 치명적 실수: 방문 체크 타이밍",
        body: "BFS에서 `visited[next] = true`를 큐에서 **꺼낼 때** 체크하면 같은 노드가 큐에 수십 번 중복 삽입되어 시간 초과·메모리 초과가 납니다. 반드시 **큐에 넣기 직전**에 방문 표시를 해야 합니다!",
      },
    ],
    quiz: {
      question: "BFS 구현 시 같은 정점이 큐에 중복 삽입되어 시간/메모리 초과가 발생하는 것을 막으려면 방문(`visited`) 체크는 언제 해야 하는가?",
      options: [
        "큐에서 정점을 꺼낸(pop) 직후",
        "큐에 정점을 넣기(push) 직전",
        "탐색이 모두 끝난 뒤",
        "재귀 함수가 반환될 때",
      ],
      answerIndex: 1,
      explanation: "큐에 넣는 시점에 즉시 visited 표시를 해야 다른 인접 노드가 같은 정점을 또 큐에 넣는 중복을 막을 수 있습니다.",
    },
    relevanceScore: 9.3,
    readTimeMin: 4,
  },
  {
    externalId: "cs:algo-dijkstra",
    sourceName: "CS 기초 · 알고리즘",
    title: "다익스트라(Dijkstra) 최단 경로 알고리즘",
    hookTitle: "내비게이션의 핵심 다익스트라: 왜 음수 가중치 간선이 하나만 있어도 틀릴까?",
    url: "https://en.wikipedia.org/wiki/Dijkstra%27s_algorithm",
    tags: ["CS", "기초", "알고리즘"],
    summaryBullets: [
      "다익스트라는 가중치가 있는 그래프에서 출발점으로부터 모든 정점까지의 최단 거리를 구하는 그리디(Greedy) 알고리즘이다.",
      "우선순위 큐(Min-Heap)에서 '현재까지 거리가 가장 짧은 정점'을 꺼내 인접 거리를 갱신하며 O((V+E) log V)에 동작한다.",
      "'한 번 확정된 최단 거리는 앞으로 더 짧아지지 않는다'는 전제가 깔려 있어, 음수 간선이 있으면 이 전제가 깨진다.",
    ],
    slides: [
      {
        heading: "왜 음수 간선에서 실패할까?",
        body: "A→B 비용이 2, A→C 비용이 5인데 C→B 비용이 -10이라면? 다익스트라는 더 가까운 B(거리 2)를 먼저 확정해 버려서, 나중에 C를 거쳐 B로 가는 거리 -5를 반영하지 못합니다.",
        code: `A ──(2)──→ B      1) B 확정 (dist=2)\n│          ↑      2) 나중에 C(5) → B(-10) = -5 발견!\n└─(5)→ C ─(-10)─┘    → 그리디 전제 붕괴!`,
      },
      {
        heading: "상황별 최단 경로 알고리즘 선택 지도",
        body: "간선 가중치가 없으면 **BFS**, 양수 가중치 단일 출발점이면 **다익스트라**, 음수 간선·음수 사이클 탐지가 필요하면 **벨만-포드 O(VE)**, 모든 정점 쌍 최단 거리는 **플로이드-워셜 O(V³)**, 게임·지도 길찾기는 휴리스틱을 더한 **A***를 씁니다.",
      },
      {
        heading: "우선순위 큐 구현 핵심 한 줄",
        body: "큐에서 `(d, u)`를 꺼냈을 때 이미 더 짧은 거리로 갱신되어 `d > dist[u]`라면 즉시 `continue`로 버려야(Lazy Deletion) 중복 확장 없이 깔끔하게 O(E log V)를 유지합니다.",
      },
    ],
    quiz: {
      question: "그래프에 음수 가중치 간선이 포함되어 있을 때 최단 경로를 구하고 음수 사이클까지 검출할 수 있는 알고리즘은?",
      options: ["BFS", "다익스트라(Dijkstra)", "벨만-포드(Bellman-Ford)", "크루스칼(Kruskal)"],
      answerIndex: 2,
      explanation: "벨만-포드 알고리즘은 모든 간선을 V-1번 완화(Relaxation)해 음수 가중치를 처리하며, V번째에도 갱신되면 음수 사이클을 탐지합니다.",
    },
    relevanceScore: 9.0,
    readTimeMin: 4,
  },
  {
    externalId: "cs:algo-dp-and-bigo",
    sourceName: "CS 기초 · 알고리즘",
    title: "Big-O 시간복잡도와 동적 계획법(DP)",
    hookTitle: "피보나치 O(2ⁿ)을 O(n)으로 줄이는 한 줄의 생각: 중복 부분 문제 기억하기",
    url: "https://en.wikipedia.org/wiki/Dynamic_programming",
    tags: ["CS", "기초", "알고리즘"],
    summaryBullets: [
      "Big-O는 입력 크기 N이 커질 때 연산량의 증가 추세를 나타내며, 상수항과 낮은 차수는 버린다.",
      "동적 계획법(DP)은 '큰 문제를 작은 부분 문제로 쪼갤 수 있고(최적 부분 구조), 같은 부분 문제가 반복될 때' 답을 저장해 재사용한다.",
      "Top-Down(재귀 + 메모이제이션)과 Bottom-Up(반복문 테이블 채우기) 두 방식으로 구현한다.",
    ],
    slides: [
      {
        heading: "실전 코딩에서 N 크기로 감 잡는 Big-O 치트시트",
        body: "보통 CPU가 1초에 약 1억(10⁸)번 연산한다고 가정하면, 입력 N에 따라 통과 가능한 알고리즘 상한이 바로 보입니다.",
        code: `O(1) < O(log N) < O(N) < O(N log N) < O(N²) < O(2ⁿ)\nN ≤ 10만  → O(N log N) 이하 필요 (정렬, 힙, 이분탐색)\nN ≤ 5,000 → O(N²) 가능\nN ≤ 20    → O(2ⁿ) 백트래킹/비트마스크 가능`,
      },
      {
        heading: "DP vs 분할 정복(Divide & Conquer)",
        body: "병합 정렬(Merge Sort) 같은 분할 정복은 쪼갠 부분 문제들이 서로 **겹치지 않습니다**. 반면 피보나치나 배낭 문제(Knapsack)는 `f(3)`을 수십 번씩 다시 계산하므로 결과를 배열에 캐싱(Memoization)하는 순간 지수 시간이 다항 시간으로 급감합니다.",
      },
      {
        heading: "공간복잡도 최적화 팁 (Sliding Window DP)",
        body: "`dp[i]`가 직전 `dp[i-1]`, `dp[i-2]`만 참조한다면 전체 배열 O(n)을 잡을 필요 없이 변수 2개만으로 공간복잡도를 **O(1)**까지 줄일 수 있습니다.",
      },
    ],
    quiz: {
      question: "단순 재귀로 구현한 피보나치 수열(O(2ⁿ))에 동적 계획법(DP)을 적용해 O(n)으로 개선할 수 있는 핵심 성질은?",
      options: [
        "부분 문제가 서로 완전히 독립적이다",
        "동일한 부분 문제가 반복적으로 호출된다 (Overlapping Subproblems)",
        "입력이 항상 정렬되어 있다",
        "해시 충돌이 발생하지 않는다",
      ],
      answerIndex: 1,
      explanation: "같은 하위 계산이 중복 호출되는 성질(Overlapping Subproblems) 덕분에 한 번 계산한 결과를 저장해 재사용하면 O(n)으로 줄어듭니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },

  // === 운영체제 기초 (6편) ===
  {
    externalId: "cs:os-process-vs-thread",
    sourceName: "CS 기초 · 운영체제",
    title: "프로세스(Process) vs 스레드(Thread)와 메모리 구조",
    hookTitle: "스레드는 왜 Stack만 따로 갖고 Code · Data · Heap은 공유할까?",
    url: "https://en.wikipedia.org/wiki/Thread_(computing)",
    tags: ["CS", "기초", "OS"],
    summaryBullets: [
      "프로세스는 OS로부터 독립된 가상 메모리 공간을 할당받는 '자원 소유의 단위', 스레드는 프로세스 안에서 실행되는 'CPU 실행 단위'다.",
      "같은 프로세스의 스레드들은 Code·Data·Heap 영역은 공유하고, 각자의 실행 흐름에 필요한 Stack과 레지스터(PC)만 따로 가진다.",
      "덕분에 스레드 간 통신이 빠르지만, 공유 Heap을 동시 수정할 때 Race Condition이 생기고 한 스레드의 크래시가 프로세스 전체를 죽일 수 있다.",
    ],
    slides: [
      {
        heading: "프로세스 메모리 4영역 한눈에 보기",
        body: "프로세스가 뜰 때 가상 메모리는 크게 4구역으로 나뉩니다. 스레드를 늘려도 Code·Data·Heap은 복제되지 않고 **Stack만 스레드 개수만큼** 따로 할당됩니다.",
        code: `┌───────────────────────┐  높은 주소\n│ Stack (스레드별 독립!) │  지역변수, 매개변수, 복귀 주소\n│   ↓                   │\n│   ↑                   │\n│ Heap  (스레드 공유)    │  new/malloc 동적 객체\n│ Data  (스레드 공유)    │  전역변수, static 변수\n│ Code  (스레드 공유)    │  실행 기계어 명령어\n└───────────────────────┘  낮은 주소`,
      },
      {
        heading: "왜 Stack은 공유할 수 없을까?",
        body: "스레드 A는 `login()`을, 스레드 B는 `pay()`를 동시에 실행 중입니다. 각자 현재 어느 줄을 실행 중인지(Program Counter)와 함수의 지역변수가 완전히 다르기 때문에 독립된 Stack과 CPU 레지스터 세트가 필수입니다.",
      },
      {
        heading: "멀티 프로세스 vs 멀티 스레드 트레이드오프",
        body: "Chrome 브라우저가 탭마다 별도 **프로세스**를 띄우는 이유는 한 탭이 죽거나 해킹돼도 다른 탭을 격리·보호하기 위해서입니다. 반면 웹 서버 워커는 빠른 공유 메모리와 적은 생성 비용을 위해 **스레드 풀**을 주로 씁니다.",
      },
    ],
    quiz: {
      question: "같은 프로세스 내의 여러 스레드가 공유하지 않고 각자 독립적으로 가지는 메모리 영역은?",
      options: ["Code 영역", "Data 영역", "Heap 영역", "Stack 영역"],
      answerIndex: 3,
      explanation: "각 스레드는 독립된 함수 호출 흐름과 지역변수를 유지해야 하므로 Stack(및 레지스터)을 개별 할당받고, Code·Data·Heap은 공유합니다.",
    },
    relevanceScore: 9.8,
    readTimeMin: 4,
  },
  {
    externalId: "cs:os-cpu-scheduling",
    sourceName: "CS 기초 · 운영체제",
    title: "CPU 스케줄링: FCFS · SJF · Round Robin · MLFQ",
    hookTitle: "코어가 4개뿐인데 수백 개 프로그램이 동시에 돌아가는 것처럼 보이는 비밀",
    url: "https://en.wikipedia.org/wiki/Scheduling_(computing)",
    tags: ["CS", "기초", "OS"],
    summaryBullets: [
      "OS 스케줄러는 준비 상태(Ready)의 스레드들에 CPU 시간을 수 ms 단위로 쪼개 번갈아 배분한다.",
      "FCFS는 긴 작업 하나가 뒤를 다 막는 Convoy Effect가 생기고, SJF는 긴 작업이 영원히 굶는 기아(Starvation) 문제가 있다.",
      "현대 OS는 응답성과 처리량을 동시에 잡기 위해 타임 슬라이스 기반의 Round Robin과 다단계 피드백 큐(MLFQ), Linux CFS를 사용한다.",
    ],
    slides: [
      {
        heading: "선점형(Preemptive) vs 비선점형(Non-Preemptive)",
        body: "비선점형은 실행 중인 프로세스가 스스로 끝날 때까지 기다려 무한 루프 하나에 시스템이 멈춥니다. 현대 OS는 모두 **선점형**으로, 타이머 인터럽트가 울리면 OS가 CPU를 강제로 회수해 다음 스레드에 넘깁니다.",
      },
      {
        heading: "핵심 스케줄링 4종 비교",
        body: "응답 시간(대화형 UX)과 처리량(배치 작업) 사이의 줄다리기가 스케줄링의 본질입니다.",
        code: `FCFS : 먼저 온 순서대로 (긴 작업에 막히는 Convoy Effect)\nSJF  : 짧은 작업 우선   (평균 대기 최소, 긴 작업 기아 발생)\nRR   : 정해진 시간(Quantum)씩 공평 순환 (대화형 응답 우수)\nMLFQ : I/O 위주 작업은 높은 우선순위, CPU 독점은 강등 + Aging`,
      },
      {
        heading: "기아(Starvation) 해결사: Aging과 Linux CFS",
        body: "우선순위가 낮은 작업이 영원히 실행 못 되는 기아 현상은 오래 기다릴수록 우선순위를 점차 올려주는 **Aging**으로 해결합니다. Linux 커널의 **CFS(Completely Fair Scheduler)**는 각 태스크의 가상 실행 시간(`vruntime`)을 Red-Black 트리로 관리해 가장 덜 실행된 태스크에 CPU를 줍니다.",
      },
    ],
    quiz: {
      question: "우선순위 스케줄링에서 우선순위가 낮은 프로세스가 무한정 대기하는 기아(Starvation) 현상을 해결하기 위해 대기 시간에 비례해 우선순위를 점차 높여주는 기법은?",
      options: ["Paging", "Aging", "Swapping", "Thrashing"],
      answerIndex: 1,
      explanation: "Aging(에이징)은 오래 기다린 프로세스의 우선순위를 점진적으로 올려 결국 CPU를 할당받도록 보장합니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:os-deadlock",
    sourceName: "CS 기초 · 운영체제",
    title: "교착상태(Deadlock)의 4가지 필요조건과 해결",
    hookTitle: "서로 상대방이 쥔 락을 영원히 기다리는 데드락: 딱 1개 조건만 끊으면 사라진다",
    url: "https://en.wikipedia.org/wiki/Deadlock",
    tags: ["CS", "기초", "OS", "Database"],
    summaryBullets: [
      "데드락은 두 개 이상의 스레드(또는 DB 트랜잭션)가 서로가 가진 자원을 놓아주길 무한정 기다리며 멈추는 상태다.",
      "상호 배제 · 점유 대기 · 비선점 · 순환 대기 4가지 조건이 **모두 동시에** 만족할 때만 발생한다.",
      "실무에서 가장 쉽고 강력한 예방법은 '순환 대기'를 깨는 것—즉 모든 코드가 항상 **같은 순서**로 락을 획득하게 통일하는 것이다.",
    ],
    slides: [
      {
        heading: "Coffman의 데드락 4가지 필요조건",
        body: "네 가지 중 **단 하나만 깨뜨려도** 데드락은 수학적으로 절대 발생할 수 없습니다.",
        code: `1. 상호 배제 (Mutual Exclusion) : 자원은 한 번에 한 명만\n2. 점유 대기 (Hold and Wait)    : 하나 쥔 채로 다른 걸 대기\n3. 비선점    (No Preemption)    : 남의 자원을 강제로 못 뺏음\n4. 순환 대기 (Circular Wait)    : T1→LockB 대기, T2→LockA 대기`,
      },
      {
        heading: "실무 1순위 해결책: Lock Ordering (락 획득 순서 고정)",
        body: "계좌 A→B 이체와 B→A 이체가 동시에 돌면 데드락이 터집니다. 이때 항상 **`account_id`가 작은 계좌부터 락을 잡도록** 한 줄만 바꾸면 순환 대기가 원천 봉쇄됩니다.",
        code: `// 데드락 원천 차단 패턴\nconst [first, second] = fromId < toId ? [fromId, toId] : [toId, fromId];\nlock(first); lock(second); // 방향이 항상 한쪽!`,
      },
      {
        heading: "DB와 OS는 데드락을 어떻게 다룰까?",
        body: "은행원 알고리즘 같은 사전 회피는 오버헤드가 너무 큽니다. 그래서 MySQL InnoDB나 PostgreSQL은 데드락을 허용하되 **Wait-For Graph로 사이클을 즉시 탐지**해 한쪽 트랜잭션을 강제 롤백(Victim)시키고 앱이 재시도하도록 합니다.",
      },
    ],
    quiz: {
      question: "두 계좌 간 송금 시 항상 계좌 ID가 작은 쪽부터 락을 획득하도록 강제하는 방식은 데드락 4가지 조건 중 무엇을 깨뜨리는가?",
      options: ["상호 배제", "점유 대기", "비선점", "순환 대기"],
      answerIndex: 3,
      explanation: "모든 스레드가 일관된 순서로만 자원을 요청하면 A→B→A 형태의 고리(순환 대기)가 절대 만들어지지 않습니다.",
    },
    relevanceScore: 9.6,
    readTimeMin: 4,
  },
  {
    externalId: "cs:os-mutex-vs-semaphore",
    sourceName: "CS 기초 · 운영체제",
    title: "뮤텍스(Mutex) vs 세마포어(Semaphore) vs 스핀락",
    hookTitle: "이진 세마포어와 뮤텍스가 '절대 같지 않은' 결정적 이유: 소유권(Ownership)",
    url: "https://en.wikipedia.org/wiki/Semaphore_(programming)",
    tags: ["CS", "기초", "OS", "백엔드"],
    summaryBullets: [
      "임계 구역(Critical Section)에 여러 스레드가 동시 진입해 데이터가 꼬이는 Race Condition을 막기 위해 동기화 도구를 쓴다.",
      "뮤텍스(Mutex)는 화장실 열쇠 1개: **잠근 스레드 본인만** 풀 수 있는 '소유권' 개념이 있다.",
      "세마포어(Semaphore)는 카운터(주차장 빈 자리 N개): 최대 N개 동시 접근을 허용하며, 다른 스레드가 신호(signal)로 해제할 수도 있다.",
    ],
    slides: [
      {
        heading: "소유권(Ownership)과 시그널링 차이",
        body: "뮤텍스는 A가 `lock()`했으면 반드시 A만 `unlock()`할 수 있어 상호 배제 보호에 안전합니다. 반면 세마포어는 생산자 스레드가 `post()`(신호)하고 소비자 스레드가 `wait()`하는 **실행 순서 동기화**에도 쓸 수 있습니다.",
        code: `Mutex      : 열쇠 1개 · 잠근 스레드만 해제 가능 (상호 배제)\nSemaphore  : 허가증 N개 · 다른 스레드도 해제 가능 (동시성 제한/신호)\nSpinlock   : 잠들지 않고 while 루프로 계속 확인 (짧은 대기용)`,
      },
      {
        heading: "스핀락(Spinlock)은 언제 뮤텍스보다 빠를까?",
        body: "뮤텍스는 락을 못 얻으면 스레드를 재우고(Sleep) 컨텍스트 스위칭이 일어납니다. 락 보유 시간이 몇 나노초~마이크로초로 극도로 짧다면 차라리 잠들지 않고 CPU에서 살짝 맴도는(Busy-Wait) 스핀락이 더 빠릅니다. 단, 싱글 코어나 긴 작업에 쓰면 CPU만 100% 태웁니다.",
      },
      {
        heading: "우선순위 역전(Priority Inversion) 함정",
        body: "낮은 우선순위 스레드가 뮤텍스를 쥔 채 밀려나면, 그 락을 기다리는 높은 우선순위 스레드까지 멈춥니다. 뮤텍스는 '소유자'를 알기 때문에 OS가 락 소유자의 우선순위를 임시로 올려주는 **Priority Inheritance**가 가능합니다.",
      },
    ],
    quiz: {
      question: "카운트가 1인 이진 세마포어(Binary Semaphore)와 뮤텍스(Mutex)의 가장 핵심적인 차이점은?",
      options: [
        "세마포어는 멀티스레드에서 쓸 수 없다",
        "뮤텍스는 락을 획득한 스레드만 해제할 수 있는 소유권(Ownership)을 가진다",
        "뮤텍스는 최대 10개 스레드가 동시 진입 가능하다",
        "세마포어는 CPU 캐시를 비활성화한다",
      ],
      answerIndex: 1,
      explanation: "뮤텍스는 소유권 개념이 있어 잠근 스레드만 해제할 수 있고 우선순위 상속도 지원하지만, 세마포어는 소유권 없이 다른 스레드도 해제할 수 있습니다.",
    },
    relevanceScore: 9.5,
    readTimeMin: 4,
  },
  {
    externalId: "cs:os-paging-tlb-lru",
    sourceName: "CS 기초 · 운영체제",
    title: "가상 메모리 · 페이징 · TLB · 페이지 교체(LRU)",
    hookTitle: "RAM이 8GB인데 16GB 게임이 실행되는 원리와 Page Fault의 정체",
    url: "https://en.wikipedia.org/wiki/Paging",
    tags: ["CS", "기초", "OS"],
    summaryBullets: [
      "가상 메모리는 각 프로세스에 '너 혼자 거대한 연속 메모리를 쓴다'는 환상을 주고, 실제로는 4KB 단위 페이지(Page)로 쪼개 물리 RAM에 흩어 저장한다.",
      "가상 주소 → 물리 주소 변환은 MMU가 페이지 테이블을 보고 처리하며, 최근 변환 결과를 **TLB** 하드웨어 캐시에 저장해 속도를 유지한다.",
      "필요한 페이지가 RAM에 없으면 Page Fault가 발생해 디스크에서 불러오며, RAM이 꽉 차면 LRU 같은 알고리즘으로 덜 쓴 페이지를 내쫓는다.",
    ],
    slides: [
      {
        heading: "주소 변환의 고속도로: TLB (Translation Lookaside Buffer)",
        body: "페이지 테이블도 메모리에 있으므로 매번 테이블을 읽으면 메모리 접근이 2배 느려집니다. CPU 안의 초고속 캐시 **TLB**에서 적중(Hit, 보통 99%)하면 즉시 물리 주소를 얻습니다.",
        code: `CPU(가상주소) → TLB Hit? ──Yes──→ 물리 RAM 바로 접근!\n                    │No\n                    ↓\n              페이지 테이블 조회 → RAM에 없으면 Page Fault (디스크 I/O)`,
      },
      {
        heading: "페이지 교체 알고리즘과 스래싱(Thrashing)",
        body: "RAM이 가득 찼을 때 가장 오래 안 쓴 페이지를 내보내는 **LRU(Least Recently Used)**가 이상적이며, 실제 Linux 커널은 이를 저렴하게 근사한 Clock(Second-Chance) 변형을 씁니다. 동시에 너무 많은 프로세스가 메모리를 요구해 CPU가 일은 안 하고 Page Fault 처리만 반복하는 마비 상태를 **스래싱(Thrashing)**이라 합니다.",
      },
      {
        heading: "내부 단편화 vs 외부 단편화",
        body: "고정 크기(4KB)로 자르는 페이징은 메모리 사이에 애매한 빈 틈이 남는 **외부 단편화**를 완전히 없앱니다. 대신 마지막 페이지의 남는 몇 바이트(내부 단편화)만 아주 작게 허용합니다.",
      },
    ],
    quiz: {
      question: "가상 주소를 물리 주소로 변환하는 페이지 테이블 조회 비용을 줄이기 위해 MMU 내부에 두는 초고속 주소 변환 캐시는?",
      options: ["ALU", "TLB", "DMA", "IRQ"],
      answerIndex: 1,
      explanation: "TLB(Translation Lookaside Buffer)는 최근 참조된 가상 페이지 → 물리 프레임 매핑을 캐싱해 주소 변환을 1사이클 수준으로 가속합니다.",
    },
    relevanceScore: 9.4,
    readTimeMin: 4,
  },
  {
    externalId: "cs:os-context-switch",
    sourceName: "CS 기초 · 운영체제",
    title: "컨텍스트 스위칭(Context Switching)의 진짜 비용",
    hookTitle: "스레드를 무작정 1,000개 띄우면 오히려 서버가 느려지는 숨은 범인",
    url: "https://en.wikipedia.org/wiki/Context_switch",
    tags: ["CS", "기초", "OS", "백엔드"],
    summaryBullets: [
      "컨텍스트 스위칭은 CPU가 현재 실행하던 프로세스/스레드의 레지스터 상태를 PCB/TCB에 저장하고 다음 작업 상태를 복원하는 과정이다.",
      "직접 저장·복원 비용은 몇 마이크로초지만, 진짜 무서운 간접 비용은 **CPU L1/L2 캐시와 TLB가 싹 식어버리는(Cache Pollution)** 현상이다.",
      "프로세스 전환은 주소 공간(CR3)이 바뀌어 TLB까지 비워지므로, 같은 주소 공간을 공유하는 스레드 전환보다 훨씬 비싸다.",
    ],
    slides: [
      {
        heading: "프로세스 스위칭 vs 스레드 스위칭",
        body: "스레드 간 전환은 같은 가상 메모리(페이지 테이블)를 공유해 TLB를 비우지 않아도 되지만, 다른 프로세스로 전환하면 페이지 테이블 레지스터가 바뀌어 TLB가 무효화(Flush)됩니다.",
        code: `프로세스 전환: 레지스터 저장 + 페이지 테이블 교체 + TLB Flush + 캐시 미스\n스레드 전환  : 레지스터·스택포인터 저장 (페이지 테이블/TLB 유지!)`,
      },
      {
        heading: "코어 수 대비 적정 스레드 수",
        body: "CPU 연산 위주 작업은 스레드를 CPU 코어 수(예: 4~8개)보다 많이 만들어봤자 일은 똑같이 하고 컨텍스트 스위칭 비용만 늘립니다. I/O 대기가 많은 웹 서버도 무제한 스레드 대신 **비동기 이벤트 루프(Node.js/Nginx)**나 **가상 스레드(Go/Java 21)**로 전환하는 이유입니다.",
      },
      {
        heading: "리눅스에서 내 서버 스위칭 횟수 보기",
        body: "리눅스에서 `vmstat 1`의 `cs` 컬럼이나 `pidstat -w 1`을 보면 초당 자발적(`cswch`, I/O 대기) vs 비자발적(`nvcswch`, 타임 슬라이스 강탈) 스위칭 횟수를 바로 확인할 수 있습니다.",
      },
    ],
    quiz: {
      question: "일반적으로 스레드 간 컨텍스트 스위칭이 서로 다른 프로세스 간 컨텍스트 스위칭보다 빠른 핵심 이유는?",
      options: [
        "스레드는 CPU 레지스터를 사용하지 않아서",
        "같은 프로세스의 스레드들은 가상 주소 공간(페이지 테이블·TLB)을 공유하기 때문",
        "프로세스는 디스크에서만 실행되기 때문",
        "스레드는 인터럽트를 받지 않아서",
      ],
      answerIndex: 1,
      explanation: "같은 프로세스의 스레드끼리는 페이지 테이블이 동일하므로 주소 공간 전환과 TLB 무효화 비용이 들지 않습니다.",
    },
    relevanceScore: 9.3,
    readTimeMin: 4,
  },

  // === 컴퓨터 구조 (4편) ===
  {
    externalId: "cs:arch-twos-complement-float",
    sourceName: "CS 기초 · 컴퓨터 구조",
    title: "2의 보수와 IEEE 754 부동소수점 (`0.1 + 0.2 !== 0.3`)",
    hookTitle: "왜 자바스크립트·파이썬·C 전부 `0.1 + 0.2 === 0.30000000000000004`일까?",
    url: "https://en.wikipedia.org/wiki/IEEE_754",
    tags: ["CS", "기초", "컴퓨터구조"],
    summaryBullets: [
      "컴퓨터는 음수를 표현할 때 뺄셈 회로 없이 덧셈기 하나로 계산하기 위해 **2의 보수(비트 반전 + 1)**를 사용한다.",
      "10진수 `0.1`은 2진수로 바꾸면 `0.0001100110011...`처럼 끝없이 반복되는 무한소수라 64비트(IEEE 754)에 딱 맞게 담을 수 없다.",
      "그래서 금액·정산·좌표 계산에는 절대 `float`/`double`을 쓰지 않고 정수(원/센트 단위)나 `Decimal`/`BigDecimal`을 써야 한다.",
    ],
    slides: [
      {
        heading: "2의 보수가 천재적인 이유",
        body: "부호 비트만 따로 두면 `+0`과 `-0`이 두 개 생기고 뺄셈 회로가 따로 필요합니다. 2의 보수는 `5 + (-5)`를 그냥 이진 덧셈하면 자리올림이 버려지며 정확히 `0`이 됩니다. (8비트 범위: `-128 ~ +127`)",
        code: ` 5 = 0000 0101\n-5 = 1111 1011  (반전 1111 1010 + 1)\n합 = 0000 0000  (덧셈기 하나로 뺄셈 끝!)`,
      },
      {
        heading: "IEEE 754 64비트 부동소수점 구조",
        body: "부호(1비트) + 지수부(11비트) + 가수부(52비트)로 나눕니다. 10진수에서 `1/3 = 0.3333...`이 무한소수듯, 2진수에선 `1/10(0.1)`이 무한소수라 52비트에서 반올림 오차가 필연적으로 생깁니다.",
        code: `0.1 (10진) = 0.00011001100110011... (2진 무한순환!)\n0.1 + 0.2  = 0.30000000000000004`,
      },
      {
        heading: "실무 결제·비교 안전 패턴",
        body: "돈은 원화 정수(`1000`)나 센트 정수(`1099`), 소수점이 꼭 필요하면 Java `BigDecimal` / Python `Decimal` / DB `DECIMAL(12,2)`를 씁니다. 부동소수점 비교는 `===` 대신 `Math.abs(a - b) < 1e-9` 허용 오차를 두세요.",
      },
    ],
    quiz: {
      question: "대부분의 프로그래밍 언어에서 `0.1 + 0.2 === 0.3`이 `false`가 되는 근본적인 이유는?",
      options: [
        "JavaScript 엔진의 고유한 버그라서",
        "10진수 0.1과 0.2가 2진 부동소수점(IEEE 754)에서 무한소수가 되어 반올림 오차가 생기기 때문",
        "CPU가 덧셈을 왼쪽에서 오른쪽으로만 해서",
        "32비트 정수 오버플로 때문",
      ],
      answerIndex: 1,
      explanation: "2진수 체계에서 1/10과 2/10은 유한 소수로 표현할 수 없어 52비트 가수부에 저장할 때 미세한 반올림 오차가 누적됩니다.",
    },
    relevanceScore: 9.6,
    readTimeMin: 4,
  },
  {
    externalId: "cs:arch-cpu-pipeline",
    sourceName: "CS 기초 · 컴퓨터 구조",
    title: "CPU 명령어 사이클 · 파이프라이닝 · 분기 예측",
    hookTitle: "정렬된 배열의 if문이 정렬 안 된 배열보다 3배 빠른 이유: 분기 예측 실패",
    url: "https://en.wikipedia.org/wiki/Instruction_pipelining",
    tags: ["CS", "기초", "컴퓨터구조"],
    summaryBullets: [
      "CPU는 명령어 하나를 Fetch(인출) → Decode(해석) → Execute(실행) → Writeback(저장) 단계로 처리한다.",
      "파이프라이닝은 공장 컨베이어 벨트처럼 여러 명령어를 단계별로 겹쳐 실행해 클럭당 처리량(Throughput)을 끌어올린다.",
      "하지만 `if` 문에서 어느 쪽으로 갈지 CPU가 찍은 예측(Branch Prediction)이 틀리면 파이프라인에 올려둔 명령어를 싹 비워야(Flush) 해 큰 페널티가 난다.",
    ],
    slides: [
      {
        heading: "명령어 파이프라이닝 (공장 조립 라인)",
        body: "명령어 1이 끝나길 기다렸다 명령어 2를 시작하면 부품 대부분이 놀게 됩니다. 1번이 실행(EX)될 때 2번은 해석(ID), 3번은 인출(IF)을 동시에 돌려 매 클럭마다 1개씩 완료되게 만듭니다.",
        code: `Clock  1    2    3    4    5\n명령1 [IF] [ID] [EX] [MEM][WB]\n명령2      [IF] [ID] [EX] [MEM][WB]\n명령3           [IF] [ID] [EX] [MEM]`,
      },
      {
        heading: "유명한 StackOverflow 명문제: 정렬 배열이 3배 빠른 이유",
        body: "`if (arr[i] >= 128) sum += arr[i];` 루프에서 배열이 랜덤이면 CPU 분기 예측기가 50% 확률로 계속 틀려 매번 15~20사이클씩 파이프라인을 날립니다. 정렬된 배열은 앞 절반은 계속 False, 뒤 절반은 계속 True라 예측 적중률이 99.9%가 됩니다!",
      },
      {
        heading: "해저드(Hazard) 3종",
        body: "파이프라인을 멈추게(Stall) 하는 원인은 ① **구조적 해저드**(자원 충돌) ② **데이터 해저드**(앞 명령 결과를 뒤 명령이 바로 필요) ③ **제어 해저드**(분기 예측 실패) 세 가지이며, 현대 CPU는 Out-of-Order 실행과 포워딩으로 이를 극한까지 숨깁니다.",
      },
    ],
    quiz: {
      question: "CPU 파이프라이닝에서 `if` 분기 조건의 결과를 잘못 예측했을 때 발생하는 가장 큰 성능 손실 원인은?",
      options: [
        "하드디스크가 재부팅된다",
        "이미 파이프라인에 미리 올려 실행하던 명령어들을 전부 폐기(Flush)하고 다시 채워야 한다",
        "RAM 용량이 절반으로 줄어든다",
        "운영체제가 프로세스를 종료한다",
      ],
      answerIndex: 1,
      explanation: "분기 예측이 실패하면 추측 실행하던 파이프라인 단계 전체를 비우고 올바른 분기 주소부터 다시 인출해야 해 15~20사이클 이상 손실됩니다.",
    },
    relevanceScore: 9.3,
    readTimeMin: 4,
  },
  {
    externalId: "cs:arch-interrupt-syscall",
    sourceName: "CS 기초 · 컴퓨터 구조",
    title: "인터럽트(Interrupt)와 시스템 콜(System Call)",
    hookTitle: "무한 루프에 빠진 앱을 OS가 강제 종료할 수 있는 이유: 타이머 인터럽트",
    url: "https://en.wikipedia.org/wiki/Interrupt",
    tags: ["CS", "기초", "컴퓨터구조", "OS"],
    summaryBullets: [
      "CPU는 보안과 안정성을 위해 권한이 제한된 **User Mode**와 하드웨어에 직접 접근하는 **Kernel Mode** 두 모드로 나뉜다.",
      "앱이 파일 읽기·네트워크 송신·메모리 할당을 하려면 반드시 **시스템 콜(System Call)**이라는 소프트웨어 트랩을 통해 커널에 부탁해야 한다.",
      "키보드 입력, 패킷 도착, 타이머 만료 같은 하드웨어 이벤트는 **인터럽트(IRQ)**로 CPU에 신호를 보내 OS 커널이 즉시 처리하게 한다.",
    ],
    slides: [
      {
        heading: "User Mode → Kernel Mode 전환 흐름",
        body: "일반 앱이 디스크 섹터나 다른 프로세스 메모리를 함부로 덮어쓰면 시스템이 망가집니다. 그래서 `read()`, `write()`, `fork()` 같은 시스템 콜을 호출할 때만 CPU가 특권 모드(Ring 0)로 올라갔다가 결과를 돌려주고 내려옵니다.",
        code: `User App: fs.readFile() → libc read() → [syscall 명령어]\n                                              ↓ (Trap!)\nKernel  : 권한 검사 → 디스크/페이지캐시 읽기 → [sysret 복귀]`,
      },
      {
        heading: "Polling vs Interrupt",
        body: "CPU가 키보드나 NIC에 '데이터 왔어?'를 무한 반복으로 물어보는 Polling은 CPU를 낭비합니다. 평소엔 다른 일을 하다가 장치가 전기 신호(Interrupt)를 보낼 때만 인터럽트 벡터 테이블(IVT)의 핸들러를 실행하는 것이 효율적입니다.",
      },
      {
        heading: "타이머 인터럽트가 멀티태스킹의 심장",
        body: "어떤 프로그램이 `while (true) {}` 무한 루프에 빠져도 멈추지 않는 이유는, 수 밀리초마다 하드웨어 타이머 인터럽트가 울려 CPU 제어권을 OS 스케줄러에게 강제로 되돌려 주기 때문입니다.",
      },
    ],
    quiz: {
      question: "User Mode에서 실행 중인 일반 응용 프로그램이 파일 읽기나 소켓 전송 같은 하드웨어 자원을 OS 커널에 안전하게 요청하는 인터페이스는?",
      options: ["System Call", "DNS Query", "Garbage Collector", "Branch Predictor"],
      answerIndex: 0,
      explanation: "응용 프로그램은 직접 하드웨어를 제어할 수 없으며, 시스템 콜(System Call)을 통해 Kernel Mode로 전환해 OS 서비스를 요청합니다.",
    },
    relevanceScore: 9.2,
    readTimeMin: 4,
  },
  {
    externalId: "cs:arch-cache-locality",
    sourceName: "CS 기초 · 컴퓨터 구조",
    title: "캐시 지역성(Temporal & Spatial Locality)",
    hookTitle: "같은 2차원 배열 순회인데 행 우선과 열 우선의 속도가 10배 차이나는 이유",
    url: "https://en.wikipedia.org/wiki/Locality_of_reference",
    tags: ["CS", "기초", "컴퓨터구조"],
    summaryBullets: [
      "CPU 캐시가 비싼데도 95% 이상 적중하는 이유는 프로그램의 메모리 접근 패턴이 극도로 편향되어 있기 때문이다.",
      "**시간 지역성(Temporal)**: 방금 쓴 데이터(루프 카운터, 핫 키)를 곧 다시 쓸 가능성이 높다.",
      "**공간 지역성(Spatial)**: 방금 쓴 주소의 바로 옆 데이터(`arr[i]` 다음 `arr[i+1]`)를 곧 쓸 가능성이 높다.",
    ],
    slides: [
      {
        heading: "행 우선(Row-Major) vs 열 우선(Column-Major) 10배 차이",
        body: "C/Java/JS/Python의 2차원 배열 `arr[row][col]`은 메모리에 행 단위로 이어져 저장됩니다. 안쪽 루프에서 `col`을 증가시키면 64B 캐시 라인 하나를 퍼올 때 다음 8~16개 원소가 공짜로 딸려오지만, `row`를 증가시키면 매번 수 KB씩 건너뛰어 캐시 미스가 폭발합니다.",
        code: `// 빠름 (공간 지역성 100%)\nfor (r=0; r<N; r++) for (c=0; c<N; c++) sum += a[r][c];\n\n// 최대 10배 느림 (매 반복 캐시 미스!)\nfor (c=0; c<N; c++) for (r=0; r<N; r++) sum += a[r][c];`,
      },
      {
        heading: "캐시 지역성은 CPU를 넘어 웹·DB까지 똑같이 적용된다",
        body: "Redis 캐시(시간 지역성: 인기 상품 재조회), DB B+Tree 리프 페이지 16KB 선읽기(공간 지역성: 범위 스캔), CDN 엣지 캐시까지 컴퓨터 과학 전체의 성능 최적화는 결국 지역성 원리의 확장입니다.",
      },
      {
        heading: "Write-Through vs Write-Back 캐시 쓰기 정책",
        body: "캐시에 값을 수정할 때 RAM까지 즉시 같이 쓰는 **Write-Through**는 안전하지만 느리고, 캐시만 수정해 두었다가 쫓겨날 때 한꺼번에 RAM에 쓰는 **Write-Back**은 매우 빠르며 현대 CPU 캐시와 OS 페이지 캐시의 기본 전략입니다.",
      },
    ],
    quiz: {
      question: "메모리에 행(Row) 단위로 연속 저장된 2차원 배열 `a[r][c]`를 행 순서대로 순회할 때 성능이 월등히 빨라지는 원리는?",
      options: [
        "공간 지역성(Spatial Locality)으로 인한 캐시 라인 적중",
        "재귀 깊이 감소",
        "가비지 컬렉션 비활성화",
        "TCP 혼잡 제어",
      ],
      answerIndex: 0,
      explanation: "인접한 메모리 주소를 순차 접근하면 한 번 읽어온 64B 캐시 라인 안의 다음 원소들이 연속으로 캐시 히트(공간 지역성)됩니다.",
    },
    relevanceScore: 9.3,
    readTimeMin: 4,
  },
];
