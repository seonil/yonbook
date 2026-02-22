# 감상 아카이브 (책/영화)

책/영화 감상문과 진행상황을 기록하는 로컬 웹앱입니다.

## 기능
- 책/영화 작품 등록, 수정, 삭제
- 진행상태(`진행중/완료/중단`) + 진행률(0~100)
- 시작일/완료일 관리
- 기분(좋음/괜찮음/보통/아쉬움) + 감상문 기록
- 표지 카드형 목록 + 타입/상태/검색 필터
- 장르 입력(쉼표 구분) + 장르 필터 검색
- 책 바코드(ISBN) 스캔/조회로 자동 입력
  - 카메라 스캔(브라우저 지원 시)
  - ISBN 수동 입력 조회
- 리뷰 품질 기능
  - 별점(1~5), 인상 문장/장면 하이라이트, 스포일러 토글
  - 회고 템플릿 자동 생성
- 개인화 워크플로우
  - 위시리스트 상태 관리
  - 리마인더 날짜 관리
  - 작품별 집중 타이머 + 누적 집중 시간 기록
- 로컬 저장(`localStorage`)으로 새로고침 후 데이터 유지
- 작품 자동 검색 입력
  - 책: OpenLibrary 검색
  - 영화: 위키백과 검색
- 인사이트 탭
  - 연도/월 필터로 완료한 책/영화 수 확인
  - 특정 연도 기준 월별 완료 현황(책/영화 분리)
  - 이번달 완료 수, 전체 감상 수, 가장 많은 기분, 평균 완주일
  - 월별 캘린더(시작/완료/감상 기록 점 표시)
  - 캘린더 날짜 클릭 상세 기록
- 기분 분포 차트(막대형)

## 실행
`npm run dev`로 실행합니다.

```bash
cd /Users/seonil/Projects/younseok
npm install
npm run dev
```

브라우저에서 `http://localhost:5173` 접속.

## 서버 관리
문제 재발 방지를 위해 아래 명령을 사용하세요.

```bash
npm run up      # 백그라운드 실행
npm run doctor  # 포트/HTTP 상태 점검
npm run down    # 서버 종료
```

## 모바일 접속(스캔 테스트)
같은 Wi-Fi에서 폰으로 접속해 카메라 스캔 테스트를 할 수 있습니다.

```bash
npm run mobile
```

출력되는 `http://<내맥 IP>:5173` 주소를 모바일 브라우저에서 열면 됩니다.

## 개인 배포 (Oracle Free Tier + Cloudflare)
현재 앱은 정적 파일로 배포되고, 서버에는 향후 연동용 PostgreSQL도 함께 구성합니다.

사전 준비:
- Oracle VM(Ubuntu) 1대 생성
- Cloudflare에서 구매한 도메인
- 도메인 A 레코드를 VM 공인 IP로 연결

### 1) 서버 1회 초기화 (Nginx + HTTPS + PostgreSQL + 백업)
아래 명령을 로컬에서 실행합니다.

```bash
cd /Users/seonil/Projects/younseok
npm run deploy:setup -- <SERVER_IP> <SSH_USER> <DOMAIN> <TLS_EMAIL>
```

예시:

```bash
npm run deploy:setup -- 132.226.10.10 ubuntu archive.example.com me@example.com
```

이 작업으로 자동 설정됩니다.
- Nginx 정적 서비스
- UFW(22/80/443), fail2ban
- Let's Encrypt 인증서(certbot)
- PostgreSQL 컨테이너(서버 내부 `127.0.0.1:5432`만 노출)
- DB 일일 백업(cron 03:30, 14일 보관)

### 2) 앱 배포 (반복 실행)

```bash
npm run deploy:push -- <SERVER_IP> <SSH_USER>
```

예시:

```bash
npm run deploy:push -- 132.226.10.10 ubuntu
```

이 명령은 `npm ci && npm run build` 후, `dist`를 서버에 업로드하고 원자적으로 릴리스 전환합니다.

### 3) DB 접속/복구
SSH 터널(로컬 `5433` 포트 예시):

```bash
npm run db:tunnel -- <SERVER_IP> <SSH_USER> 5433
```

복구(`.sql.gz`):

```bash
npm run db:restore -- <SERVER_IP> <SSH_USER> <BACKUP_FILE.sql.gz>
```

참고:
- 현재 코드 저장소는 `localStorage` 기반입니다.
- 실제 DB 사용을 위해서는 다음 단계로 백엔드(API) 추가 후 프론트 저장 로직을 DB API 연동으로 전환해야 합니다.

## 파일 구조
- `index.html`: 화면 구조
- `styles.css`: 스타일 및 반응형 레이아웃
- `src/main.js`: 앱 시작점, 이벤트 바인딩
- `src/state/store.js`: 데이터 저장/조회(localStorage)
- `src/render/archive.js`: 아카이브 렌더
- `src/render/insights.js`: 인사이트/캘린더/차트 렌더
- `src/services/lookup.js`: 외부 검색 API 호출
- `src/utils.js`, `src/constants.js`, `src/dom.js`: 공통 유틸/상수/DOM 매핑
