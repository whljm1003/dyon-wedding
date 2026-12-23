# Wedding planner

두 사람이 함께 쓰는 2027 야외 웨딩·신혼집 준비 플래너입니다.
React + Vite, Firebase(Firestore·Authentication), GitHub Pages(GitHub Actions)로 동작합니다.
모노레포의 `apps/planner`이며, 아래 명령은 모두 이 폴더에서 실행합니다(전체 구조는 루트 [README](../../README.md)).
UI는 Tailwind CSS v4 + shadcn/ui(Radix) 컴포넌트를 씁니다(`src/components/ui`, 테마 색은 `src/index.css`).

## 구조

```
src/
  App.tsx              # 로그인 여부에 따라 비밀번호 화면 / 플래너
  Planner.tsx          # 사이드바·헤더·뷰 전환·백업·모달
  components/          # PasswordGate, TaskItem, MonthCard, Modal, ItemEditor
    ui/                # shadcn/ui 컴포넌트 (Button, Select, Dialog …)
    form.tsx           # 금액·정수·날짜·텍스트 입력 + 검증 안내
    status.tsx         # 색 있는 상태 배지·배지형 상태 선택
  views/               # Overview, Monthly, Wedding, Honeymoon, Home, Vendors
  lib/
    defaults.ts        # 기본 데이터(할 일·예산·계약 항목 등)
    firebase.ts        # Firebase 초기화 (환경변수 사용)
    usePlanner.ts      # Firestore 실시간 구독 + 자동 저장
    migrate.ts         # 저장 데이터·백업 파일 보정
    validate.ts        # 입력 검증 (한국어 금액 단위, 범위, 날짜 맥락)
```

- 데이터는 Firestore `planner/main` 문서 하나에 저장되고, 두 사람의 기기에 실시간 반영됩니다.
- 비밀번호 화면은 내부적으로 **공용 계정 1개**(이메일은 환경변수로 숨김)에 로그인합니다.
  Firestore 보안 규칙이 그 계정만 데이터에 접근하도록 막습니다.

## 1. Firebase 설정 (최초 1회)

1. <https://console.firebase.google.com> → **프로젝트 추가** (Google 애널리틱스는 꺼도 됩니다)
2. **Authentication** → 시작하기 → 로그인 방법에서 **이메일/비밀번호** 사용 설정
3. Authentication → **사용자** → 사용자 추가
   - 이메일: 공용 계정용 이메일 (실제 메일함이 없어도 됨, 예: `us@wedding-planner.app`)
   - 비밀번호: 두 사람이 입력할 비밀번호 (8자 이상 권장)
4. Authentication → 설정 → **승인된 도메인**에 `<GitHub 아이디>.github.io` 추가
5. **Firestore Database** → 데이터베이스 만들기 → 위치 `asia-northeast3 (서울)` → 프로덕션 모드
6. Firestore → **규칙** 탭에 `firestore.rules` 내용을 붙여넣고, `REPLACE_WITH_LOGIN_EMAIL` 두 곳을 3번 이메일로 바꾼 뒤 게시 (청첩장 `apps/invitation`의 규칙도 이 파일에 함께 있음)
7. 프로젝트 설정(⚙) → 일반 → 내 앱 → **웹 앱 추가(</>)** → 표시되는 `firebaseConfig` 값 확인

## 2. 로컬 실행

```bash
cp .env.example .env.local   # 값 채우기
npm install                  # 패키지는 루트 node_modules에 설치됨
npm run dev
```

## 테스트

```bash
npm test                 # 계산·마이그레이션 단위 테스트 (vitest)
```

오너 예산표(요구사항 6·7·8장) 재현 테스트는 개인 금액이 담긴 초기값 JSON이 있어야 돌아갑니다.
초기값 파일은 리포 밖에 두고 경로만 넘깁니다(없으면 건너뜀). 기대값도 같은 파일의 `expect`에 두어 리포에는 금액이 없습니다(`expect`가 없으면 이 테스트만 건너뜀).

```bash
SEED_FILE=/리포/밖/경로/wedding-planner-seed.json npm test
```

## 로컬 화면 확인 (Firebase 에뮬레이터 — 운영 데이터에 접속하지 않음)

1. 에뮬레이터용 설정 폴더를 리포 밖에 만들고, `firebase.json`과 `firestore.rules`를 복사한 뒤
   규칙의 `REPLACE_WITH_LOGIN_EMAIL`을 테스트 이메일(예: `test@example.com`)로 바꿉니다.
2. 그 폴더에서 에뮬레이터 실행 (Java 17 필요, firebase-tools는 설치하지 않고 npx로 실행)

   ```bash
   npx -y firebase-tools emulators:start --only auth,firestore --project demo-wedding
   ```

3. 테스트 계정 만들기

   ```bash
   curl -s -X POST 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo' \
     -H 'Content-Type: application/json' -d '{"email":"test@example.com","password":"test1234","returnSecureToken":true}'
   ```

4. 리포에서 개발 서버 실행 — 값은 모두 가짜 값이고, 설정 파일 없이 환경변수로 넘깁니다.

   ```bash
   VITE_FIREBASE_API_KEY=demo VITE_FIREBASE_AUTH_DOMAIN=demo-wedding.firebaseapp.com \
   VITE_FIREBASE_PROJECT_ID=demo-wedding VITE_FIREBASE_APP_ID=demo \
   VITE_LOGIN_EMAIL=test@example.com VITE_USE_EMULATOR=true npm run dev
   ```

   로컬 설정 파일로 쓰고 싶다면 위 6개 값을 그대로 적으면 됩니다(실제 Firebase 값과 섞지 마세요).

## UI 깨짐 점검 (에뮬레이터 미리보기 대상)

```bash
npm run audit:ui            # 320~1440px 모든 화면·탭·시트·선택기: 가로 스크롤, 넘침, 글자 잘림, 클릭 영역 겹침, 작은 터치 영역,
                            # 단어 중간 줄바꿈, 한두 글자만 남은 줄, (경고) 화면 높이의 5배를 넘는 긴 화면(--max-screens로 조정)
# 긴 글자·큰 금액·빈 상태 점검 (에뮬레이터 전용, 끝나면 원래 문서로 되돌림)
npx vite-node scripts/ui-audit-fixture.ts -- save /tmp/seed.json
npx vite-node scripts/ui-audit-fixture.ts -- long   # 또는 empty, trip
npm run audit:ui
npx vite-node scripts/ui-audit-fixture.ts -- restore /tmp/seed.json
```

## 예산·자금 초기값 (개인 금액은 리포에 넣지 않음)

이 리포와 배포된 JS 번들은 공개이므로, 예산 금액·보유 자금·저축액·보증금·대출 같은 개인 금액은 코드에 없습니다.
코드에는 예산 구조(대분류·항목명)만 있고, 금액은 리포 밖 JSON을 앱에서 한 번 가져옵니다.

1. 배포 전에 **백업 내보내기**로 현재 데이터를 받아 둡니다.
2. 새 버전이 열리면 기존 예산 항목은 새 구조로 복사됩니다(원본 `wedding`·`venue`·`home` 데이터는 그대로 남음).
3. **결혼식 준비(또는 돈 자세히) 화면 머리 … → 초기값 가져오기**에서 초기값 JSON을 고릅니다. 비어 있는 칸만 채우고, 이미 입력된 값은 바꾸지 않습니다.

`*backup*.json`, `*seed*.json`은 `.gitignore`에 들어 있어 실수로 커밋되지 않습니다.

## 3. GitHub Pages 배포

1. 저장소 **Settings → Secrets and variables → Actions → New repository secret**에 아래 5개 등록

   | 이름 | 값 |
   | --- | --- |
   | `VITE_FIREBASE_API_KEY` | firebaseConfig.apiKey |
   | `VITE_FIREBASE_AUTH_DOMAIN` | firebaseConfig.authDomain |
   | `VITE_FIREBASE_PROJECT_ID` | firebaseConfig.projectId |
   | `VITE_FIREBASE_APP_ID` | firebaseConfig.appId |
   | `VITE_LOGIN_EMAIL` | 공용 계정 이메일 |

2. **Settings → Pages → Build and deployment → Source: GitHub Actions**
3. `main` 브랜치에 push하면 `.github/workflows/deploy.yml`이 빌드·배포합니다.
   (Secrets를 나중에 등록했다면 Actions 탭에서 워크플로를 **Re-run** 하세요.)
4. 주소: `https://<GitHub 아이디>.github.io/dyon-wedding/planner/`

> Firebase 웹 설정값(apiKey 등)은 원래 브라우저에 노출되는 값이라 비밀이 아닙니다.
> 실제 보호는 **비밀번호 + Firestore 보안 규칙**이 담당합니다.

## 비밀번호 변경

Firebase 콘솔 → Authentication → 사용자에서 공용 계정을 삭제하고, **같은 이메일**로 새 비밀번호를 넣어 다시 만드세요.
보안 규칙은 이메일 기준이라 데이터는 그대로 유지됩니다. 기존 기기는 '잠그기' 후 새 비밀번호로 다시 입장하면 됩니다.

## 도메인 연결 (나중에)

커스텀 도메인을 쓰면 `vite.config.ts`의 base를 `'/planner/'`로 바꾸고(또는 워크플로의 planner 빌드 단계에 `VITE_BASE: /planner/` 추가),
Firebase 승인된 도메인에 새 도메인을 추가하세요.
