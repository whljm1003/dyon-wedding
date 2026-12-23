# dyon wedding

결혼 준비에 쓰는 앱들을 모은 저장소입니다. npm workspaces로 묶고, GitHub Pages 한 곳에 앱별 하위 경로로 배포합니다.

## 구조

| 폴더 | 내용 | 주소 |
| --- | --- | --- |
| [`apps/planner`](apps/planner/README.md) | 웨딩·신혼집 준비 플래너 (React + Vite, Firebase) | <https://whljm1003.github.io/dyon-wedding/planner/> |
| [`apps/invitation`](apps/invitation/README.md) | 봉투를 뜯어 여는 청첩장, 참석 답장, QR 사진 모으기 (React + Vite, Firebase) | <https://whljm1003.github.io/dyon-wedding/invitation/> |
| [`apps/qr`](apps/qr/README.md) | QR (준비 중) | `/dyon-wedding/qr/` 예정 |
| [`packages`](packages/README.md) | 앱들이 함께 쓰는 코드 (비어 있음) | - |
| `site` | 사이트 첫 화면. 플래너로 넘겨 줌 | <https://whljm1003.github.io/dyon-wedding/> |

## 실행

설치는 루트에서 한 번만 합니다. `package-lock.json`도 루트에 하나만 둡니다.

```bash
npm install
npm run dev:planner   # 플래너 개발 서버 (먼저 apps/planner/README.md의 환경변수 설정 필요)
npm run dev:invitation   # 청첩장 개발 서버 (환경변수가 없으면 체험 상태로 뜸)
npm test              # 모든 앱 테스트
npm run build         # 모든 앱 빌드
```

앱 하나에만 패키지를 넣을 때: `npm install <패키지> -w apps/planner`

## 배포

`main`에 푸시하면 `.github/workflows/deploy.yml`이 테스트 → 앱별 빌드 → `_site/<앱>/`으로 모으기 → GitHub Pages 배포를 합니다.
`package.json`이 없는 앱은 건너뜁니다.

## 앱 추가하기

`apps/qr`은 빌드 단계가 워크플로에 이미 있습니다. 아래만 맞추면 배포됩니다.

1. `apps/<앱>/package.json`에 `build` 스크립트를 두고, 결과를 `apps/<앱>/dist`에 만든다.
2. 빌드 base 경로를 `/dyon-wedding/<앱>/`으로 맞춘다.
3. 루트에서 `npm install`을 실행해 `package-lock.json`을 갱신한다.

환경변수(Secrets)가 필요하면 워크플로에서 **그 앱의 빌드 단계에만** 넣습니다. `VITE_`로 시작하는 값은 공개되는 JS 번들에 들어갈 수 있기 때문입니다.
다른 이름의 앱을 새로 만들면 `deploy.yml`에 빌드 단계를 하나 더 추가합니다.
