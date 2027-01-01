# Dev Reels

인스타 릴스 대신 켜는 **나만의 개발 쇼츠 · 테크 블로그 · 고전 CS 릴스 PWA**입니다.
홈서버(24/7)에서 매일 테크 블로그 RSS, Hacker News, 개발 유튜브 채널을 자동 수집하고, 안 본 과거 명작과 고전 CS 핵심 카드를 섞어 0초 로딩 세로 스와이프 피드로 제공합니다.

## 주요 기능
- **릴스형 풀스크린 PWA**: `100dvh` + Safe Area 대응, `overscroll-behavior-y: none`, 커스텀 Pull-to-Refresh, 모바일 홈화면(`standalone`) 최적화
- **4단계 무한 공급 피드**:
  1. **오늘의 신상 (~30%)**: 최근 테크 블로그(토스·우아한·당근·네이버 D2·카카오·올리브영·GeekNews·Cloudflare·Netflix·ByteByteGo·Martin Fowler·HN) & 최신 개발 유튜브
  2. **안 본 오래된 명작 (~35%)**: 과거 발행된 미시청 테크 블로그·유튜브 아카이브
  3. **고전 CS & 시스템 설계 (~25%)**: K8s, Linux, PostgreSQL MVCC, B+Tree, Redis, Kafka, TCP/HTTP3/TLS 등 핵심 카드 24종 기본 내장
  4. **저장/좋아요 복습 리마인드 (~10%)**: 예전에 저장한 명작이 잊을 만할 때 슬쩍 재등장
- **가볍게 소비 + 원문 딥다이브**: 좌우 슬라이드 카드뉴스로 15초 만에 훑고, 관심 가는 글은 `원문 자세히 보기 ↗`로 인앱 브라우저에서 바로 확인 후 복귀
- **2단계 새로고침**: 당겨서 즉시 피드 리필(0.3초) + 마지막 수집 후 1시간 경과 시 백그라운드 자동 재수집 + 설정에서 수동 `지금 수집`
- **API 키 없이도 바로 동작**: YouTube 공식 채널 RSS + 테크 블로그 RSS + HN 공식 API + 고전 CS 24종 내장. 추후 `.env.local`에 `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`나 무료 `YOUTUBE_API_KEY`를 추가하면 AI 한국어 요약·퀴즈 및 유튜브 길이/키워드 필터링이 자동 활성화됩니다.
- **관리 기능 보호**: 피드는 주소를 아는 누구나 볼 수 있습니다. 소스 관리, 수집, 로그, AI 요약은 `ADMIN_SECRET`으로 로그인해야 쓸 수 있고 로그인은 30일 유지됩니다. 피드까지 비공개로 두려면 Tailscale 같은 사설망 안에서만 여세요.
- **구조화 로깅 (Grafana Alloy / Loki 대응)**:
  - `stdout/stderr` JSON(NDJSON) 구조화 로그 출력 (`LOG_FORMAT=json | pretty`, `LOG_LEVEL=debug|info|warn|error`)
  - 선택형 로컬 파일 로테이션 (`LOG_FILE=./data/logs/dev-reels.log`, 5 MB × 3 파일 자동 로테이션)
  - SQLite 최근 500건 링버퍼 + 앱 내 `⚙️ → 로그` 탭에서 모바일 실시간 확인 (`GET /api/logs`)
  - API 키·PIN·쿠키 등 민감 필드는 자동 `[REDACTED]` 마스킹

## 빠른 시작

```bash
cp .env.example .env.local
# (선택) .env.local에 ADMIN_SECRET, GEMINI_API_KEY, YOUTUBE_API_KEY 등을 입력

npm run dev
# 또는 프로덕션 실행
npm run build && npm start
```

## Docker 실행

```bash
docker build -t dev-reels .
docker run -d --name dev-reels \
  -p 3000:3000 \
  -v $(pwd)/data:/app/data \
  --env-file .env.local \
  --restart unless-stopped \
  dev-reels
```

## 배포

`dev`에서 작업하고 `prod`로 합치면 자동으로 배포됩니다.

1. PR마다 타입 검사, lint, 테스트, 이미지 실행 확인을 합니다.
2. `prod`에 합치면 이미지를 `ghcr.io/hyun424/dev-reels:<커밋 번호>`로 올리고 `k8s/overlays/prod`에 그 번호를 적습니다.
3. 운영 서버의 Argo CD가 바뀐 번호를 보고 새 버전으로 교체합니다. 교체하는 동안 몇 초 끊깁니다.

되돌리려면 `chore(deploy)` 커밋을 `git revert`하고 push합니다.

## 단축키 (PC 브라우저)
- `↑` / `↓` (또는 `k` / `j`): 이전/다음 릴스
- `Space`: 요약 & 1문제 퀴즈 시트 열기
- `m`: 유튜브 음소거 토글
- `r`: 피드 새로고침
- `Esc`: 열린 시트 닫기
