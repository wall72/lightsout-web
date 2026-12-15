# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Lights Out web: 고전 퍼즐 Lights Out(Tiger Electronics, 1995. Palm OS 클론들로 유명)의 브라우저 포팅. github.com/wall72/samegame-web, fruitsnine-web, summing-web 과 같은 인프라 위에 만들었다: 빌드 단계 없는 정적 HTML/CSS/바닐라 JS, `localStorage` 저장, 선택적 Google Apps Script(Sheets) 리더보드, 자체 백엔드 없음.

## 언어 지침

- 세션 응답은 모두 한글로 한다.
- 문서(README, CLAUDE.md 등)와 commit 메시지도 모두 한글로 작성한다. (UI 문구의 영어/한국어 이중 언어 정책은 별개로 유지)
- 코드 주석은 영어로 유지한다.

## 작업 방식

- 브랜치와 PR 을 만들지 않고 `main` 에 직접 커밋·푸시한다. (`main` 푸시 시 테스트 후 자동 배포되므로 푸시 전에 `npm test` 와 `npm run test:e2e` 를 통과시킬 것)

## 명령어

- 실행: `python3 -m http.server 8000` 후 `http://localhost:8000` 접속
- 단위 테스트: `npm test` (Node 내장 러너. `tests/logic.test.js` 는 `logic.js` 를, `tests/apps-script.test.js` 는 `server/apps-script/Code.gs` 의 순수 함수를 검증). 파일 하나만: `node --test tests/logic.test.js`
- E2E: `npm run test:e2e` (Playwright, 모바일 + 데스크톱 프로젝트, 포트 4173 정적 서버 자동 실행). 브라우저 설치는 `npx playwright install chromium`, 이미 설치된 것은 `PW_CHROMIUM_PATH=/경로/chromium` 으로 사용. 테스트 하나만: `npx playwright test -g "<제목>"`
- 배포: `main` 푸시 시 `.github/workflows/pages.yml` 이 단위·E2E 테스트 후 GitHub Pages 에 배포 (Pages 소스는 "GitHub Actions"). 저장소 변수 `LEADERBOARD_API_URL` 이 있으면 배포 시 `config.js` 에 주입
- 번들러 없음, 런타임 의존성 없음 (devDependency 는 `@playwright/test` 뿐). 의존성 추가 전에 사용자에게 확인

## 구조

- `logic.js` - 순수 게임 규칙 (퍼즐 생성, 누르기 토글, GF(2) 솔버·힌트, 종료 판정, 저장 데이터 검증, 리더보드 정렬, 이름 정제, 시간 포맷). DOM/localStorage 사용 금지. 브라우저에서는 전역 `LightsLogic`, Node 에서는 `module.exports`
- `game.js` - `RemoteLeaderboard`(Apps Script fetch), `LeaderboardManager`(로컬 + 서버 기록), `LightsOutGame`(DOM 렌더링, 입력, 타이머, 저장, `I18N` 기반 다국어). 규칙은 `logic.js` 에 둘 것
- `config.js` - `window.LIGHTSOUT_CONFIG.leaderboardApiUrl`. 저장소에는 비워 둘 것 (포크가 우리 시트에 쓰지 못하게). `logic.js` 보다 먼저 로드. 테스트는 이 파일을 빈 URL 로 라우트
- 불빛은 이미지 에셋 없이 CSS(`styles.css` 의 `.cell.lit` / `.cell.dark`)로 그림. 색을 바꾸면 `icon.svg` 와 `manifest.webmanifest` 의 테마 색도 함께 맞출 것. 보드 격자 트랙은 보드 크기에 따라 `game.js` 가 인라인으로 설정
- `server/apps-script/` - 리더보드 백엔드 (`Code.gs`, 배포 방법은 해당 README). 정적 사이트에는 배포하지 않음. API 를 바꾸면 `game.js` 의 `RemoteLeaderboard` 와 테스트도 함께 수정
- `sw.js`, `manifest.webmanifest`, `icon.svg` - PWA. 버전 단위 캐시 우선이므로 캐시 대상 파일을 바꾸면 `sw.js` 의 `CACHE` 를 올리고 `SHELL` 과 `pages.yml` 의 복사 목록도 함께 수정 (새 에셋은 양쪽 모두)
- `styles.css` - 반응형 스타일, 불빛 글로우. 누르기에는 애니메이션 가드가 없음 (모드 전환·새 게임이 이동 중에도 막히지 않게 유지할 것)

## 게임 규칙 (변경 시 `logic.js` 와 `tests/` 도 함께 수정)

- 모드: 보통 = 5×5, 어려움 = 6×6 (`logic.js` 의 `MODES` 가 보드 크기)
- 불을 누르면 그 칸과 상하좌우 이웃이 토글됨. 전부 꺼지면 승리. 데스크톱 호버/키보드 포커스 시 바뀔 칸 강조 (터치에서는 강조 없이 바로 누름)
- 퍼즐 생성: 꺼진 보드에 서로 다른 칸을 무작위로 눌러 생성 (보통 8~14회, 어려움 12~20회, `GENERATION_PRESSES`)하므로 항상 풀 수 있음. 켜진 불이 40%(`MIN_LIT_FRACTION`) 미만이면 다시 딜
- 기록: 이동 횟수 적은 순 -> 시간 짧은 순 -> 최신 순. 푼 게임만 기록. 타이머는 첫 수에 시작해 풀면 멈추고, 새로고침하면 다음 수부터 이어감
- 되돌리기/힌트는 웹 추가 기능. 되돌리기는 직전 보드·이동 횟수 스냅샷으로 복구 (스냅샷은 메모리에만 보관해 새로고침하면 초기화, 타이머는 계속 감). 되돌리기·힌트는 각각 게임당 `ASSIST_LIMIT`(3)회로 제한하며 남은 횟수는 `currentGame` 의 `undoLeft`, `hintLeft` 로 저장 (없거나 유효하지 않으면 3). 힌트는 `logic.js` 의 `solve` (GF(2) 가우스 소거, 최소 해) 중 한 수이며 턴은 소모하지 않음 (이미 표시 중인 힌트를 다시 눌러도 횟수 차감 없음). 오디오 없음

## 저장 데이터 (`localStorage`, 키 접두사 `lightsout.`)

GitHub Pages 는 wall72 의 모든 게임을 한 origin 에서 서빙하므로 키 충돌을 피하려고 접두사를 붙인다.

- `lightsout.currentGame`: `mode, board, moves, seconds, gameStatus, submitted, undoLeft, hintLeft, savedAt`. 유효하지 않으면 폐기하고 새 게임 시작. `submitted === false` 는 이름 입력을 기다리는 푼 게임
- `lightsout.leaderboard`: `{name, mode, moves, seconds, date, timestamp}`, 모드별 상위 20개, 이동 횟수 적은 순 -> 시간 짧은 순 -> 최신 순. 서버 사용 여부와 관계없이 항상 기록 (오프라인 폴백)
- `lightsout.language` (`'en'`|`'ko'`, 기본 `'en'`), `lightsout.playerName` (마지막에 쓴 이름)
- `config.js` 에 URL 이 있으면 서버 기록을 로컬 대신 표시 (10초 타임아웃 후 로컬 기록과 안내 문구). POST 는 CORS preflight 를 피하려고 `text/plain` 사용

## 코딩 컨벤션

- 4칸 들여쓰기, 작은따옴표, 세미콜론. 프레임워크 없이 바닐라 JS 만 사용
- UI 문구는 영어/한국어 이중 언어: `game.js` 의 `I18N` 에서 `en`, `ko` 양쪽에 키를 함께 추가. 정적 HTML 은 `data-i18n`, `data-i18n-placeholder`, `data-i18n-aria` 사용, 동적 문구는 `t(key, ...args)` 사용. 파일은 UTF-8 (BOM 없음)
