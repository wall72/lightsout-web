# Lights Out

켜진 불을 눌러 전부 끄는 브라우저 퍼즐 게임입니다. 1995년 Tiger Electronics의 전자 게임 Lights Out의 웹 버전으로, Palm OS 시절 클론들로 널리 사랑받던 게임입니다. [samegame-web](https://github.com/wall72/samegame-web), [fruitsnine-web](https://github.com/wall72/fruitsnine-web), [summing-web](https://github.com/wall72/summing-web)과 같은 인프라 위에 만들었습니다. 설치나 빌드 없이 정적 HTML/CSS/바닐라 JS로 동작합니다.

**플레이:** https://wall72.github.io/lightsout-web/

## 게임 방법

- 보드는 켜진 불과 꺼진 불이 섞인 격자입니다. 모든 퍼즐은 풀 수 있게 생성됩니다.
- 불을 누르면 그 불과 상하좌우 이웃이 함께 켜지고 꺼집니다. 데스크톱에서는 마우스를 올리면 바뀔 불이 강조됩니다.
- 목표는 **모든 불을 끄는 것**입니다. 이동 횟수가 적을수록 좋고, 동률이면 시간이 짧은 쪽이 위입니다.
- 타이머는 첫 수를 둘 때 시작해 다 풀면 멈춥니다.
- 다 풀면 결과 화면에서 이름을 입력해 기록을 저장합니다. "익명으로 저장"도 가능합니다.
- **모드:** 보통은 5×5, 어려움은 6×6입니다. 헤더의 모드 버튼으로 바꾸며, 기록과 최고 기록은 모드별로 따로 저장됩니다. 진행 중에 모드를 바꾸면 현재 게임이 사라집니다(확인 대화상자).
- 되돌리기와 힌트는 각각 게임당 3회까지 쓸 수 있습니다. 힌트는 가장 짧은 해법 중 한 수를 강조해 보여줍니다.

## 주요 기능

- 세로/가로 화면에 대응하는 반응형 레이아웃
- 켜진 불의 따뜻한 노란 글로우, 호버·포커스 시 바뀔 불 강조 (이미지 에셋 없이 CSS)
- 항상 풀 수 있는 퍼즐 생성 (꺼진 보드에 무작위 누르기를 적용해 생성, 켜진 불 40% 미만이면 다시 딜)
- GF(2) 가우스 소거법 기반 정확 솔버로 힌트 제공 (가장 짧은 해법 중 한 수)
- `localStorage` 에 진행 중인 게임 자동 저장 및 복원 (새로고침해도 이어하기, 푼 게임은 결과 화면 복원)
- 게임 종료 시 사용자명 입력 (최대 12자, 다음 게임에 기억)
- 모드별로 최대 20개까지 저장되는 리더보드: 기본은 기기별 로컬 저장, `config.js` 에 Google Apps Script URL 을 설정하면 서버(Google 스프레드시트) 공유 리더보드 (GitHub Pages/로컬/자체 서버 어디서나 동일, 서버 장애 시 로컬로 대체. 설정 방법: `server/apps-script/README.md`)
- 손상된 저장 데이터는 검증 후 폐기하고 새로 시작
- 키보드 조작과 스크린 리더 지원 (칸이 `button`, 칸별 `aria-label`·`aria-pressed`, `aria-live` 상태 안내, 포커스 시 바뀔 불 강조)
- 모드별 최고 기록(최소 이동 횟수) 표시, 게임 중 새 게임(확인 대화상자)과 기록 보기
- English/한국어 UI (기본 English, 헤더의 EN|KO 토글로 전환) 와 How to Play 팝업
- PWA: 홈 화면에 설치하고 오프라인에서도 실행
- 단위 테스트 + Playwright E2E 테스트, GitHub Pages 자동 배포

## 로컬 실행

`index.html` 을 브라우저에서 바로 열어도 되지만, 로컬 서버로 여는 것을 권장합니다.

```bash
python3 -m http.server 8000
# 또는
npx http-server -p 8000
```

브라우저에서 `http://localhost:8000` 을 엽니다.

## 테스트

```bash
npm test                 # 단위 테스트 (Node 내장 러너, Node 18 이상)
npm ci                   # E2E 준비: 의존성 설치
npx playwright install chromium
npm run test:e2e         # Playwright E2E (모바일/데스크톱)
```

- 단위 테스트(`tests/logic.test.js`): 누르기 토글(모서리·가장자리·중앙), 퍼즐 생성의 풀이 가능성(모드별 200판 솔버 검증), 솔버 정확성·풀 수 없는 보드 판정, 힌트 유효성, 저장 데이터 검증, 리더보드 정렬(이동 횟수·시간·최신 순)과 모드별 상위 20개 유지
- 단위 테스트(`tests/apps-script.test.js`): `Code.gs` 의 제출 검증과 모드별 정렬
- E2E 테스트(`e2e/game.spec.js`): 새 게임 시작, 누르기 토글과 새로고침 복원, 풀이 후 모드별 기록, 새 게임 초기화, 모드 전환(보드 크기 변경), 손상된 저장 데이터 복구, 언어 전환, How to Play 팝업, 힌트·되돌리기 제한

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/pages.yml` 이 단위·E2E 테스트를 실행하고, 모두 통과하면 GitHub Pages 에 배포합니다.
처음 한 번은 저장소 Settings → Pages → Source 를 **GitHub Actions** 로 설정해야 합니다.
서버 리더보드를 쓰려면 저장소 변수 `LEADERBOARD_API_URL` 에 Apps Script 웹 앱 URL 을 등록합니다 (`server/apps-script/README.md` 참고).

## 프로젝트 구조

```text
.
|-- index.html                    게임/결과 화면 마크업
|-- styles.css                    스타일, 반응형, CSS 불빛
|-- sw.js, manifest.webmanifest, icon.svg   PWA
|-- config.js                     배포 설정 (서버 리더보드 URL)
|-- logic.js                      순수 게임 로직 (DOM 미사용, 솔버 포함)
|-- game.js                       렌더링, 입력, 타이머, 저장, 리더보드
|-- server/apps-script/           서버 리더보드 백엔드 (Google Apps Script)
|-- tests/                        node --test 용 단위 테스트
|-- e2e/, playwright.config.js    Playwright E2E 테스트
|-- .github/workflows/pages.yml   테스트 후 Pages 배포
|-- package.json
|-- LICENSE                       MIT 라이선스
|-- README.md
`-- CLAUDE.md                     Claude Code 작업 지침
```

## 제한 사항

- 되돌리기와 힌트는 웹 버전에서 추가한 기능입니다 (원작에는 없음). 되돌리기는 보드·이동 횟수를 직전 상태로 복구하지만 타이머는 계속 갑니다. 두 기능 모두 게임당 3회로 제한됩니다. 효과음은 없습니다.
- 서버 리더보드는 선택 사항이며 `config.js` 에 URL 을 설정해야 동작함. 기록은 서버에서 재현 검증하지 않음(모드와 이동 횟수·시간 범위만 검사)

## 크레딧과 라이선스

- 원작: Lights Out (Tiger Electronics, 1995). Palm OS 클론들로 널리 퍼진 고전 퍼즐의 웹 포팅입니다.
- 불빛은 이미지 없이 CSS 그라디언트와 그림자로 그립니다.
- 코드: [MIT License](LICENSE)
