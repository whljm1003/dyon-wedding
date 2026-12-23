# 청첩장

봉투를 손가락으로 뜯으면 접힌 편지가 나와 펼쳐지는 모바일 청첩장입니다. React + Vite로 만들고, 플래너와 같은 Firebase 프로젝트를 씁니다.

| 화면 | 주소 | 누가 보나 |
| --- | --- | --- |
| 청첩장 | `/dyon-wedding/invitation/` | 하객 |
| 받는 분 이름을 적은 청첩장 | `/dyon-wedding/invitation/?to=홍길동` | 하객 |
| 사진 모으기 | `/dyon-wedding/invitation/album/?k=<열쇠>` | QR을 찍은 사람 |
| 관리 | `/dyon-wedding/invitation/admin/` | 신랑·신부 (플래너와 같은 비밀번호) |
| 디자인 시안 4개 (고르면 지움) | `/dyon-wedding/invitation/designs/` | 신랑·신부 |

**이 저장소와 배포된 파일은 공개입니다.** 이름·계좌·전화번호·사진은 코드에 넣지 않고 관리 화면에서 입력합니다(Firestore에 저장).
코드에 있는 이몽룡·성춘향은 화면 확인용 가짜 내용(`src/lib/sample.ts`)이고, `src/lib/sample/`의 사진과 영상은 Codex로 만든 가상의 인물입니다. 하객용 화면에는 둘 다 나오지 않고, 디자인 시안에서만 사진 자리가 비어 있을 때 가상 인물 사진을 씁니다. 시안에서 보낸 답장은 저장되지 않습니다.

## 바로 체험하기

루트에서 실행합니다. Firebase 설정이 없으면 체험 상태로 떠서, 입력한 내용이 그 브라우저에만 저장됩니다.

```bash
npm install
npm run dev:invitation   # http://localhost:5174/ , /admin/
```

실제 이름으로 보고 싶으면 `src/lib/my-wedding.local.json`에 바꿀 항목만 적습니다(모양은 `src/lib/content.ts`의 `Content`). 깃과 배포본에는 들어가지 않습니다.

## 실제로 쓰기 (최초 1회)

1. **보안 규칙 게시**: `apps/planner/firestore.rules`에 청첩장 규칙을 더해 두었습니다. 파일 안의 `REPLACE_WITH_LOGIN_EMAIL` 두 곳을 공용 계정 이메일로 바꿔,
   Firebase 콘솔 → Firestore → 규칙에 붙여넣고 게시합니다. 게시하기 전에는 청첩장이 열리지 않습니다.
2. **배포**: `main`에 푸시하면 배포됩니다. GitHub Secrets는 플래너에 등록한 값을 그대로 씁니다.
3. **내용 입력**: 관리 화면에서 이름·날짜·장소·사진·동영상·교통·주차·계좌를 넣습니다. 이름·날짜·시간·예식장 이름이 모두 있어야 하객에게 보입니다.
4. **QR 만들기**: 관리 화면 → 사진 모으기 QR에서 만들고 카드를 인쇄합니다. **반드시 배포된 주소의 관리 화면에서** 만들어 인쇄하세요. 로컬에서 인쇄하면 QR이 `localhost`를 가리킵니다.

## 알아 둘 점

- **사진 저장**: Firebase Storage는 유료 요금제가 필요해서, 휴대폰에서 줄인 사진(긴 쪽 2048px, 780KB 이하)을 Firestore에 저장합니다. 원본 화질이 아니고 동영상은 받지 않습니다.
  무료 한도는 저장 1GiB, 하루 읽기 5만 건입니다. 한 장을 0.5MB로 보면 약 2,000장까지 들어갑니다.
- **흑백 사진**: 컬러 사진을 그대로 올리면 됩니다. 화면에서 흑백으로 바꿔 보여 주고, 누른 자리만 원래 색이 돌아옵니다. 관리 화면에서 끌 수 있습니다.
- **봉투 우표**: 첫 번째 사진이 우표 그림으로도 쓰입니다.
- **동영상**: 파일을 올리지 않고 주소를 넣습니다. 유튜브에 '일부 공개'로 올린 주소를 권합니다(비메오와 mp4 주소도 됩니다). 하객이 재생을 눌러야 플레이어를 불러옵니다.
- **누가 볼 수 있나**: 청첩장은 주소를 아는 누구나, 참석 답장은 신랑·신부만, 모은 사진은 QR을 받은 사람만 봅니다.
- **사진 지우기**: 하객은 올리기만 할 수 있습니다. 지우기와 사진 받기 멈추기는 관리 화면에서 합니다.
- **지도**: API 키 없이 구글 지도를 끼워 넣고, 네이버 지도·카카오맵·티맵은 버튼으로 엽니다.

## 구조

```
index.html, album/, admin/   # 화면별 HTML (하객은 관리 화면 코드를 받지 않음)
src/
  designs/  # 디자인 시안 4개와 목록. 하나를 고르면 guest/로 옮기고 lib/store.trial.ts, lib/sample/thumb/와 함께 지운다
  guest/    # 청첩장: Envelope(뜯기), paint(봉투 그리기), openLetter(편지 펼치기), Gallery(흑백 사진집), Film(동영상), sections, ReplyCard
  album/    # QR 사진 모으기
  admin/    # 내용 편집, 참석 답장, 보낼 주소, QR 카드
  ui/       # 화면끼리 함께 쓰는 사진 목록·올리기·버튼
  lib/      # 저장소(store), 내용 모양(content), 날짜, 사진 줄이기, 찢긴 선 계산
```

## 시험

```bash
npm test -w apps/invitation        # 단위 시험 (보안 규칙 시험은 건너뜀)
cd apps/invitation && npm run test:rules   # 보안 규칙 시험. firebase-tools와 Java 21 필요
```

## 주소가 바뀌면

도메인을 연결하면 `vite.config.ts`의 base와 `index.html`의 `og:image` 주소를 함께 바꾸세요. 이미 인쇄한 QR은 예전 주소를 가리킵니다.
