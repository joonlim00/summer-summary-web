# Summer Summary. — 웹 버전

Claude 아티팩트로 만든 가계부 앱을 **화면·기능 그대로** 웹에 올리는 저장소입니다.
바뀐 것은 저장 위치뿐이에요. 아티팩트에서는 claude.ai 계정 공간에 저장했고, 여기서는 **Supabase**(로그인 + 데이터베이스)에 저장합니다.

- 앱 화면: `src/js*.js`, `src/app.css`, `src/index.html` — 아티팩트와 같은 코드
- 저장 연결: `src/ss-runtime.js` — 앱이 쓰던 저장 방식(`claude.use('db')`)을 Supabase로 바꿔 주는 연결부
- 로그인: `src/login.html` — **이메일 + 비밀번호**(기본), 또는 이메일 링크 · 6자리 코드
- 사용법: 앱 안의 📖 사용법 메뉴 (`#guide`, 체험 화면 `demo.html#guide`에서도 열림)
- 체험: `demo.html` — 로그인 없이 예시 데이터로 둘러보기 (이 브라우저에만 저장)
- AI 분석: `api/assistant.js` — 서버에서만 AI 키를 쓰는 함수 (선택). 캡처 이미지 읽기도 같은 함수가 처리
- AI 보조 기능: `src/js5_ai.js` — 캡처 이미지 스캔, 카테고리 맞춤 생성, 카드 혜택 안내글 자동 입력, 납부 마감 알림·한 줄 등록, 건의사항 보내기
- 건의사항: `api/feedback.js` — 내 메일로 보내고(`FEEDBACK_TO_EMAIL` · Resend) Supabase `feedback` 표에도 보관
- 종가 자동 갱신: `scripts/update-closes.mjs` + 저장소 맨 위 `.github/workflows/update-closes.yml` (선택)
- GitHub Actions(`ci`, `update-closes`)는 저장소 **맨 위** `.github/workflows/`에 있고, 이 폴더(`summer-summary-web/`)에서 실행돼요.

## 개인정보 원칙

- 이 저장소에는 **실제 가계부 데이터가 없습니다.** 기본값은 `예시 은행 A`, `예시 적금`, `예시 체크카드 A`, `운동비 지원 (예시)` 같은 이름이고, 체험 데이터도 모두 지어낸 값입니다.
- 새로 가입한 사용자는 빈 가계부(기본 카테고리만)로 시작합니다. 개인 카드·복지를 한 번에 넣는 기능은 웹 버전에서 뺐어요.
- 데이터는 사용자마다 따로 저장되고, 데이터베이스 규칙(RLS)으로 **본인 것만 읽을 수 있습니다.** 쓰기는 `put_doc()` 함수로만 가능하고, 남의 경로에는 쓸 수 없습니다.
- 브라우저에 들어가는 키는 Supabase **anon 키(공개용)** 하나뿐입니다. service_role 키 · AI 키 · 시세 API 키는 Vercel/GitHub 환경변수에만 둡니다. anon 자리에 service_role 키를 넣으면 빌드가 멈춥니다.
- 카드번호·계좌번호·주민번호를 저장하는 칸은 없습니다. AI 분석에는 요약 숫자만 보냅니다.
- 캡처 스캔·붙여넣기 자동 입력은 사용자가 고른 이미지·글만 그때 한 번 AI에 보내고 저장하지 않습니다. AI에는 카드번호·승인번호를 옮겨 적지 말라고 지시하고, 결과는 항상 미리보기에서 확인한 뒤 저장합니다.
- 올리기 전에 `npm run check:privacy`를 돌리세요. 카드번호·전화번호·계좌번호 모양, 키 모양, 그리고 **저장소 밖** `.private-terms.txt`에 적어 둔 내 단어(실제 카드 이름, 은행 별칭, 회사명 등)를 찾아 줍니다. 이 목록 파일은 커밋하지 않습니다.

## 같은 데이터를 두 곳에서 고칠 때 (충돌 방지)

문서마다 버전 번호가 있어요. 저장할 때 "내가 마지막으로 본 버전"을 함께 보내고, 그사이 다른 기기나 탭에서 먼저 바뀌었으면 서버가 **덮어쓰지 않고 거절**합니다. 거절되면 화면이 최신 내용으로 돌아오고 "다른 기기나 탭에서 먼저 바뀌어…" 안내가 떠요. 오래 열어 둔 탭이 최신 설정을 옛 내용으로 덮어쓰는 일을 막기 위한 장치입니다. 다른 탭·기기의 변경은 실시간으로 반영됩니다.

## 지인 계정 만들기 (임시 비밀번호)

1. Supabase → **Authentication → Sign In / Providers → Email**에서 이메일 로그인이 켜져 있는지 확인합니다 (비밀번호 로그인 포함).
2. **Authentication → Users → Add user → Create new user**에서 지인 이메일과 임시 비밀번호를 넣고 **Auto Confirm User**를 켭니다.
3. 지인에게 배포 주소, 이메일, 임시 비밀번호를 알려 줍니다. 로그인 화면의 기본 방식이 '비밀번호로'예요.
4. 지인은 처음 로그인한 뒤 **설정 → 비밀번호 변경**에서 새 비밀번호로 바꿉니다 (8자 이상).
   - Supabase에서 *Secure password change*를 켜 두었다면 오래된 로그인 상태에서는 다시 로그인한 뒤 바꾸라는 안내가 나와요.
5. 비밀번호를 잊었다면 로그인 화면의 '이메일 링크 · 코드로'로 들어온 뒤 설정에서 새 비밀번호를 정하면 됩니다.

## AI 보조 기능 (v3)
AI 키(`ANTHROPIC_API_KEY` 또는 `GEMINI_API_KEY`)가 없거나 체험 화면이어도 앱은 그대로 돌아가요. 글을 읽는 기능은 기본 규칙으로 읽고 "AI 대신 기본 규칙으로 읽었어요"라고 알려 주며, 이미지는 "직접 입력해 주세요"라고 안내해요(체험 화면은 예시 결과). 설정 → 금융 비서 AI에서 AI 사용을 끄면 모든 AI 호출을 멈춰요.

| 기능 | 어디서 | 하는 일 |
|---|---|---|
| 캡처 이미지로 불러오기 | 기록하기 창 · 지출 탭 · 사용법 | 카드앱 결제내역 캡처(파일 선택 · 끌어 놓기 · 붙여넣기, 최대 3장)에서 날짜·사용처·금액·추천 카테고리를 읽어 미리보기로 보여 줌. 취소 건은 빼고, 같은 날짜·금액이 이미 있으면 선택을 풀어 둠. 고친 뒤 고른 항목만 일괄 등록. 기본 기록은 지금처럼 한 건씩 직접 입력 |
| AI로 카테고리 맞춤 구성 | 설정 · 사용법(첫 시작) | 쓰던 카테고리 목록이나 생활 패턴(자취 · 반려동물 · 차량 …)으로 변동지출·고정지출·수입 목록을 만들어 미리보기 → "이 목록으로 바꾸기"(기록 있는 옛 카테고리는 숨김) 또는 "새 이름만 더하기" |
| 혜택 안내글 붙여넣어 자동 입력 | 카드 등록·수정, 혜택 추가·수정 | 카드사 안내글에서 카드명·전월 실적·대상 업종·할인율·월 한도를 읽어 칸을 채움. 카드 화면에서는 저장할 때 혜택도 함께 추가 |
| 납부 마감 챙기기 | 지출 탭 · 설정 · 알림 종 | 직접 내야 하는 가스비·세금·월세의 마감일(한 번 / 매월 N일)·예상 금액·납부 여부. 마감 3일 전부터, 그리고 기한 지난 미납이 있으면 접속할 때 팝업. 팝업에서 [납부 완료] → 지출 내역에도 기록. "가스비 11월 30일까지 45,000원"처럼 한 줄(고지서 문자 붙여넣기)로 등록 |
| 건의사항 보내기 | 설정 · 사용법 맨 아래 | 유형 · 제목 · 내용 · 답변받을 연락처(선택). 보내지 못하면 쓴 내용을 이 브라우저에 남겨 둠 |

## 설정 화면
- 설정 카드마다 **저장 버튼이 따로** 있어요. 바꾼 카드에는 제목 옆에 '저장 안 된 변경'이 표시되고, 다른 카드를 저장해도 저장하지 않은 입력은 그대로 남아요.
- 위쪽 검색창에 낱말을 넣으면 맞는 설정 카드만 보여요 (예: 예산, 종가, 카드, 비밀번호). Esc로 지워요.
- 시장 데이터 · 가져오기 기본 유형 · 입사 월 · AI 사용은 예전처럼 바꾸자마자 저장되지 않고, 각 카드의 저장 버튼을 눌러야 저장돼요.

## 예산 계산 기준
- 월별 예산의 **전체 지출 목표**가 0보다 크면, 카테고리별 예산을 넣었든 안 넣었든 이 금액이 주간 · 일일 · 남은 예산의 기준이에요.
  주간 예산은 변동지출을 재는 것이라 전체 목표에서 고정지출 몫(고정지출 예산 합계, 없으면 이 달 기록된 고정지출)을 뺀 금액을 날짜로 나눠요.
- 전체 지출 목표가 비었거나 0원이면 지금처럼 변동지출 카테고리 예산 합계를 써요.
- '주간 변동지출 목표'를 직접 넣었다면 그 값이 가장 먼저예요.

## 올리는 순서 (무료 플랜으로 충분)

### 1. Supabase
1. https://supabase.com 에서 새 프로젝트를 만듭니다.
2. **SQL Editor**에 `supabase/01_app_docs.sql` 전체를 붙여 넣고 실행합니다.
3. **Authentication → Sign In / Providers → Email**이 켜져 있는지 확인합니다.
4. **Authentication → URL Configuration**
   - Site URL: 배포 주소 (예: `https://summer-summary.vercel.app`) — 3단계 뒤에 다시 넣어도 됩니다
   - Redirect URLs: `https://배포주소/**`
5. (권장) **Authentication → Emails → Magic Link** 템플릿에 `{{ .Token }}`을 넣어 6자리 코드도 메일에 보이게 합니다. 메일 앱이 다른 브라우저로 링크를 열어도 코드로 로그인할 수 있어요.
6. 나만 쓸 거라면 가입을 막으세요: **Authentication → Sign In / Providers**에서 새 가입을 끄고, **Users → Invite user**로 내 이메일만 초대하거나, 아래 '지인 계정 만들기'처럼 임시 비밀번호로 계정을 만듭니다. (Vercel에 `SS_SIGNUP=off`도 넣으면 로그인 화면에서 새 계정을 만들지 않아요.)
7. **Project Settings → API**에서 Project URL과 **anon public** 키를 복사합니다.

### 2. GitHub
새 **비공개** 저장소를 만들고 이 폴더를 올립니다. `.env`, `public/`, `.private-terms.txt`는 `.gitignore`에 들어 있어 올라가지 않습니다.

### 3. Vercel
1. https://vercel.com → Add New → Project → 위 저장소 선택 (설정은 `vercel.json`에 있어서 바꿀 것 없음)
2. Environment Variables
   | 이름 | 값 | 필수 |
   |---|---|---|
   | `SUPABASE_URL` | Project URL | 예 |
   | `SUPABASE_ANON_KEY` | anon public 키 | 예 |
   | `ANTHROPIC_API_KEY` | Anthropic API 키 | 아니요 — 없으면 규칙 기반 분석 |
   | `ANTHROPIC_MODEL` / `ANTHROPIC_MODEL_QUICK` | 모델 이름 | 아니요 |
   | `GEMINI_API_KEY` | Google Gemini API 키 (Google AI Studio) | 아니요 — Anthropic 키 대신 이것만 넣어도 캡처 인식·붙여넣기 읽기·AI 분석이 모두 동작 |
   | `GEMINI_MODEL` | 모델 이름 (기본 `gemini-2.5-flash`) | 아니요 |
   | `AI_PROVIDER` | `gemini` 또는 `anthropic` | 아니요 — 두 키가 다 있을 때만. 기본은 Anthropic 우선 |
   | `SS_SIGNUP` | `off` | 아니요 — 새 계정 만들기 막기 |
   | `SS_CLOSES` | `on` | 아니요 — 아래 5단계를 했을 때 |
   | `FEEDBACK_TO_EMAIL` | 건의사항을 받을 내 메일 주소 | 아니요 — 아래 6단계 |
   | `RESEND_API_KEY` | Resend API 키 | 아니요 — 없으면 Supabase에만 저장 |
   | `FEEDBACK_FROM_EMAIL` | 보내는 사람 (예: `Summer Summary <feedback@내도메인>`) | 아니요 |
3. Deploy → 나온 주소를 Supabase Site URL / Redirect URLs에 넣습니다.

### 4. 확인
배포 주소를 열면 로그인 화면이 나옵니다. 이메일을 넣고 메일의 링크(또는 6자리 코드)로 들어가면 빈 가계부가 열립니다. 로그인 없이 보려면 `/demo.html`.

### 5. (선택) 평일 종가 자동 갱신
1. SQL Editor에서 `supabase/02_closes.sql` 실행
2. GitHub 저장소 Settings → Secrets → Actions에 `MARKET_DATA_PROVIDER`(=`alpha-vantage`), `MARKET_DATA_API_KEY`, `DATA_GO_KR_SERVICE_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`
3. Vercel에 `SS_CLOSES=on` 넣고 다시 배포
4. Actions → `update-closes` → Run workflow로 한 번 실행해 결과 확인

앱이 내 보유 종목 **코드만**(수량·매입가 없이) `user_symbols`에 맞춰 두고, 예약 작업이 평일 하루 한 번 종가를 받아 옵니다. 실시간 시세가 아니라 **최근 거래일 종가**예요. 무료 키 한도 때문에 사용자당 40종목, 미국 종목은 전체 20개 안팎을 권장합니다.

### 6. (선택) 건의사항을 내 메일로 받기 — 새 메일 계정 없이
1. SQL Editor에서 `supabase/03_feedback.sql` 실행 → 메일 키를 넣기 전에 온 건의사항도 **Table Editor → feedback**에 남아요.
2. https://resend.com 에 **평소 쓰는 내 메일**로 가입 → API Keys에서 키를 만듭니다.
3. Vercel에 `RESEND_API_KEY`(키)와 `FEEDBACK_TO_EMAIL`(내 메일) 넣고 다시 배포.
   - 기본 보내는 주소(Resend 테스트 주소)로는 **Resend에 가입한 메일로만** 보낼 수 있어요. 받는 주소를 그 메일로 두면 따로 도메인을 연결하지 않아도 돼요.
   - 다른 주소로 받고 싶으면 Resend에서 내 도메인을 인증하고 `FEEDBACK_FROM_EMAIL`을 그 도메인 주소로 넣어요.
4. 받는 주소를 바꾸려면 `FEEDBACK_TO_EMAIL`만 바꾸고 다시 배포하면 돼요. 코드는 고치지 않아요.

## 개발

```bash
node scripts/build.mjs            # src → public (환경변수가 없으면 '이 브라우저에만 저장' 빌드)
npm test                          # 빌드 · AI 함수 · 종가 작업 테스트 (외부 호출 없음)
npm run check:privacy             # 개인정보 검사
npm install && npm run typecheck  # 타입 검사 (서버 함수 · 빌드 스크립트 · Supabase 연결부)
# 브라우저 검사 (가짜 Supabase · Playwright 필요)
SUPABASE_URL=http://localhost:8765 SUPABASE_ANON_KEY=anon-test node scripts/build.mjs
python3 -m http.server 8765 -d public &
python3 tests/browser/run_browser_tests.py
python3 tests/browser/run_ai_tests.py   # AI 보조 기능 (AI 없음 · 가짜 AI 응답 · 체험 화면)
# 데이터베이스 규칙 검사 (로컬 Postgres)
psql -d 테스트DB -f tests/sql/supabase_stub.sql -f supabase/01_app_docs.sql -f supabase/02_closes.sql -f supabase/03_feedback.sql -f tests/sql/app_docs_test.sql -f tests/sql/feedback_test.sql
```

`src/js*.js`는 아티팩트 버전과 같은 순서로 이어 붙여 `public/app.js`가 됩니다 (`scripts/build.mjs`의 `ORDER`). 아티팩트 쪽 코드를 고쳤다면 같은 파일을 `src/`에 덮어쓰기 전에, 실제 이름·금액이 들어가지 않았는지 `npm run check:privacy`로 꼭 확인하세요.

## 아티팩트 버전과 다른 점
| | 아티팩트 (개인용) | 웹 버전 |
|---|---|---|
| 저장 | claude.ai 계정 공간 | Supabase (RLS · 버전 확인) |
| 로그인 | claude.ai | 이메일 + 비밀번호 (기본) / 이메일 링크 · 코드 |
| 비밀번호 변경 | — | 설정 → 비밀번호 변경 |
| AI | 아티팩트 내장 Claude | `/api/assistant` (서버 키 — Anthropic 또는 Gemini, 선택) |
| 건의사항 | — (웹 버전에서 보내기) | `/api/feedback` → 내 메일 + Supabase |
| 종가 | 직접 입력 · CSV | 직접 입력 · CSV + 평일 자동 갱신(선택) |
| 기본값 | 내 카드·복지 일괄 등록 | 예시 이름만, 일괄 등록 없음 |
| 데이터 | 내 실제 기록 | 비어 있음 (내 기록은 옮기지 않음) |
