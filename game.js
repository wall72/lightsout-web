const {
    MODES, DEFAULT_MODE, isMode, boardSize,
    createBoard, affectedCells, pressCell, countLit, getStatus, solve,
    ASSIST_LIMIT, normalizeAssistCount, isValidSavedGame, formatSeconds,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode, addLeaderboardEntry
} = LightsLogic;

const RESULT_DELAY_MS = 900;
const REMOTE_TIMEOUT_MS = 10000;

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with summing/fruitsnine/samegame saves.
const STORAGE_PREFIX = 'lightsout.';

// UI strings. English is the default; the language is stored in localStorage ('lightsout.language').
// Static markup uses data-i18n / data-i18n-placeholder / data-i18n-aria with these keys.
const I18N = {
    en: {
        moves: 'Moves',
        time: 'Time',
        best: 'Best',
        mode: 'Mode',
        modeNormal: 'Normal 5×5',
        modeHard: 'Hard 6×6',
        newGame: 'New Game',
        records: 'Records',
        undo: 'Undo',
        hint: 'Hint',
        hintStatus: n =>
            `Hint: press the highlighted light. A shortest solution takes ${n} more presses.`,
        undoStatus: 'Last move undone.',
        leaderboard: 'Leaderboard',
        movesUnit: 'moves',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record',
        saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue',
        close: 'Close',
        language: 'Language',
        howToPlay: 'How to Play',
        htpBoardTitle: 'Board —',
        htpBoard: 'A grid of lights, some on and some off. Every puzzle can be solved.',
        htpPressTitle: 'Press —',
        htpPress: 'Pressing a light toggles it and its up/down/left/right neighbours. On desktop, hovering previews the lights a press would toggle.',
        htpGoalTitle: 'Goal —',
        htpGoal: 'Turn every light off in as few moves as you can. The timer starts on your first press, and records rank by moves, then by time.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal is 5×5, Hard is 6×6. Records are kept separately for each mode.',
        htpAssistTitle: 'Undo & Hint —',
        htpAssist: 'Each can be used 3 times per game. The hint highlights one press from a shortest solution.',
        htpStrategyTitle: 'Strategy (5×5) —',
        htpStrategy: 'Chase the lights down: for each lit light in a row, press the light directly below it, row by row, until only the bottom row may be lit. Then press the first-row columns for that bottom pattern (● = on) and chase down again: ○○●●● → 4 · ○●○●○ → 1+4 · ○●●○● → 1 · ●○○○● → 1+2 · ●○●●○ → 5 · ●●○●● → 3 · ●●●○○ → 2. Press order does not matter; pressing twice cancels out.',
        won: 'Lights Out!',
        inProgress: 'In Progress',
        noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current game and start a new one?',
        confirmMode: 'Switching mode discards the current game. Continue?',
        status: (moves, lit) =>
            `${moves} moves, ${lit} lights on.`,
        cellLabel: (row, col, lit) =>
            `Row ${row + 1}, column ${col + 1}, ${lit ? 'on' : 'off'}`,
        loading: 'Loading server records…',
        submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        moves: '이동',
        time: '시간',
        best: '최고',
        mode: '모드',
        modeNormal: '보통 5×5',
        modeHard: '어려움 6×6',
        newGame: '새 게임',
        records: '기록 보기',
        undo: '되돌리기',
        hint: '힌트',
        hintStatus: n =>
            `힌트: 강조된 불을 누르세요. 가장 짧은 해법은 ${n}번 더 누르면 됩니다.`,
        undoStatus: '마지막 수를 되돌렸습니다.',
        leaderboard: '리더보드',
        movesUnit: '수',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장',
        saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기',
        close: '닫기',
        language: '언어',
        howToPlay: '게임 방법',
        htpBoardTitle: '보드 —',
        htpBoard: '켜진 불과 꺼진 불이 섞인 격자입니다. 모든 퍼즐은 풀 수 있게 만들어집니다.',
        htpPressTitle: '누르기 —',
        htpPress: '불을 누르면 그 불과 상하좌우 이웃이 함께 켜지고 꺼집니다. 데스크톱에서는 마우스를 올리면 바뀔 불이 강조됩니다.',
        htpGoalTitle: '목표 —',
        htpGoal: '모든 불을 끄는 것입니다. 이동 횟수가 적을수록 좋고, 타이머는 첫 수를 둘 때 시작합니다. 기록은 이동 횟수, 그다음 시간 순으로 매겨집니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통은 5×5, 어려움은 6×6입니다. 기록은 모드별로 따로 저장됩니다.',
        htpAssistTitle: '되돌리기·힌트 —',
        htpAssist: '각각 게임당 3회까지 쓸 수 있습니다. 힌트는 가장 짧은 해법 중 한 수를 강조해 보여줍니다.',
        htpStrategyTitle: '공략 (5×5) —',
        htpStrategy: '불을 아래로 모세요. 켜진 칸이 있으면 그 바로 아래 칸을 눌러 행마다 끄면서 내려가면 마지막 행만 남습니다. 남은 패턴(●=켜짐)에 따라 1행에서 해당 칸을 누른 뒤 다시 몰면 전부 꺼집니다: ○○●●● → 4번 · ○●○●○ → 1+4번 · ○●●○● → 1번 · ●○○○● → 1+2번 · ●○●●○ → 5번 · ●●○●● → 3번 · ●●●○○ → 2번. 누르는 순서는 상관없고, 같은 칸을 두 번 누르면 상쇄됩니다.',
        won: '전부 껐어요!',
        inProgress: '진행 중',
        noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 게임을 버리고 새 게임을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 게임이 사라집니다. 계속할까요?',
        status: (moves, lit) =>
            `${moves}수, 켜진 불 ${lit}개.`,
        cellLabel: (row, col, lit) =>
            `${row + 1}행 ${col + 1}열, ${lit ? '켜짐' : '꺼짐'}`,
        loading: '서버 기록을 불러오는 중…',
        submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };

let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try {
            localStorage.removeItem(STORAGE_PREFIX + key);
        } catch (removeError) {
            // storage unavailable
        }
        return null;
    }
}

function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }

    get enabled() {
        return this.url !== '';
    }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }
            const data = await response.json();
            if (!data || data.ok !== true) {
                throw new Error('Unexpected leaderboard response');
            }
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, moves, seconds }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, moves, seconds })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }

    load() {
        return normalizeEntries(readStorage('leaderboard'));
    }

    addEntry(name, mode, moves, seconds) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode,
            moves,
            seconds,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }

    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class LightsOutGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.board = [];
        this.moves = 0;
        this.gameStatus = 'playing';
        // Timer: baseSeconds banked so far plus, while startedAt is set, the running stretch.
        // It starts on the first press and freezes when the puzzle is solved.
        this.baseSeconds = 0;
        this.startedAt = null;
        this.timerId = null;
        this.lastSavedSecond = -1;
        // Snapshots taken before each move (in memory only). Undo restores board and moves.
        this.history = [];
        // Remaining uses per game; saved so a reload cannot refill them.
        this.undoLeft = ASSIST_LIMIT;
        this.hintLeft = ASSIST_LIMIT;
        this.hintCell = null;
        this.highlightCells = [];
        this.generation = 0;
        // A won game waits for a player name (submitted === false); a running game counts as submitted.
        this.submitted = true;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.LIGHTSOUT_CONFIG || {}).leaderboardApiUrl);
        // Lets a newer server request win over an older one that is still in flight.
        this.remoteToken = 0;

        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        this.loadOrStartGame();
    }

    get size() {
        return boardSize(this.mode);
    }

    initElements() {
        this.gameScreen = document.getElementById('gameScreen');
        this.leaderboardScreen = document.getElementById('leaderboardScreen');

        this.boardElement = document.getElementById('board');
        this.movesElement = document.getElementById('moves');
        this.timeElement = document.getElementById('time');
        this.bestElement = document.getElementById('best');
        this.statusElement = document.getElementById('status');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];

        this.resultTitle = document.getElementById('resultTitle');
        this.finalMode = document.getElementById('finalMode');
        this.finalMoves = document.getElementById('finalMoves');
        this.finalTime = document.getElementById('finalTime');
        this.topRecordsTitle = document.getElementById('topRecordsTitle');
        this.leaderboardEntries = document.getElementById('leaderboardEntries');
        this.leaderboardStatus = document.getElementById('leaderboardStatus');
        this.nameForm = document.getElementById('nameForm');
        this.playerNameInput = document.getElementById('playerName');
        this.skipScoreBtn = document.getElementById('skipScoreBtn');

        this.newGameBtn = document.getElementById('newGameBtn');
        this.continueBtn = document.getElementById('continueBtn');
        this.restartBtn = document.getElementById('restartBtn');
        this.recordsBtn = document.getElementById('recordsBtn');
        this.undoBtn = document.getElementById('undoBtn');
        this.hintBtn = document.getElementById('hintBtn');
        this.undoCount = document.getElementById('undoCount');
        this.hintCount = document.getElementById('hintCount');

        this.newGameBtn.addEventListener('click', () => this.startNewGame());
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.restartBtn.addEventListener('click', () => this.confirmNewGame());
        this.recordsBtn.addEventListener('click', () => this.showResult());
        this.undoBtn.addEventListener('click', () => this.undo());
        this.hintBtn.addEventListener('click', () => this.showHint());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitScore(this.playerNameInput.value);
        });
        this.skipScoreBtn.addEventListener('click', () => this.submitScore(''));

        // Delegated board input; the cells themselves are rebuilt per board size.
        this.boardElement.addEventListener('click', event => {
            const cell = event.target.closest('.cell');
            if (cell) {
                this.pressAt(Number(cell.dataset.row), Number(cell.dataset.col));
            }
        });
        // Hover (mouse/pen) and keyboard focus preview the lights a press would toggle.
        this.boardElement.addEventListener('pointerover', event => {
            if (event.pointerType === 'touch') {
                return;
            }
            const cell = event.target.closest('.cell');
            if (cell) {
                this.setHighlight(Number(cell.dataset.row), Number(cell.dataset.col));
            }
        });
        this.boardElement.addEventListener('pointerleave', () => this.clearHighlight());
        this.boardElement.addEventListener('focusin', event => {
            const cell = event.target.closest('.cell');
            if (cell) {
                this.setHighlight(Number(cell.dataset.row), Number(cell.dataset.col));
            }
        });
        this.boardElement.addEventListener('focusout', () => this.clearHighlight());
    }

    initLanguage() {
        const saved = readStorage('language');
        language = I18N[saved] ? saved : DEFAULT_LANGUAGE;
        this.howToPlayDialog = document.getElementById('howToPlayDialog');

        document.addEventListener('click', event => {
            const langBtn = event.target.closest('.lang-btn');
            if (langBtn) {
                this.setLanguage(langBtn.dataset.lang);
            } else if (event.target.closest('[data-action="howToPlay"]')) {
                this.howToPlayDialog.showModal();
            }
        });
        document.getElementById('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        // A click on the backdrop targets the dialog element itself.
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) {
                this.howToPlayDialog.close();
            }
        });
        this.applyLanguage();
    }

    setLanguage(lang) {
        if (!I18N[lang] || lang === language) {
            return;
        }
        language = lang;
        writeStorage('language', lang);
        this.applyLanguage();
    }

    // Translates the static markup, then everything the game renders itself.
    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => {
            el.textContent = t(el.dataset.i18n);
        });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
            el.placeholder = t(el.dataset.i18nPlaceholder);
        });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => {
            el.setAttribute('aria-label', t(el.dataset.i18nAria));
        });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });

        if (!this.cells) {
            return; // first call, before the board exists
        }
        this.cells.forEach((cell, index) => {
            const value = this.shown[index];
            if (value !== undefined) {
                cell.setAttribute('aria-label',
                    t('cellLabel', Math.floor(index / this.size), index % this.size, value === 1));
            }
        });
        this.renderResultTitle();
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
    }

    // Build the cells for the current board size; render() only updates them.
    buildBoard() {
        const size = this.size;
        this.cells = [];
        // What each cell currently shows, so render() only touches cells that changed.
        this.shown = new Array(size * size).fill(undefined);
        this.boardElement.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
        this.boardElement.style.gridTemplateRows = `repeat(${size}, 1fr)`;
        this.boardElement.replaceChildren();
        for (let row = 0; row < size; row++) {
            for (let col = 0; col < size; col++) {
                const cell = document.createElement('button');
                cell.type = 'button';
                cell.className = 'cell dark';
                cell.dataset.row = row;
                cell.dataset.col = col;
                this.boardElement.appendChild(cell);
                this.cells.push(cell);
            }
        }
        this.hintCell = null;
        this.highlightCells = [];
    }

    loadOrStartGame() {
        const saved = readStorage('currentGame');

        if (isValidSavedGame(saved)) {
            this.mode = saved.mode;
            this.board = saved.board;
            this.moves = saved.moves;
            this.baseSeconds = saved.seconds;
            this.startedAt = null; // the timer resumes on the next press
            this.gameStatus = saved.gameStatus;
            // Only a won game can be waiting for a name.
            this.submitted = saved.gameStatus === 'playing' || saved.submitted !== false;
            this.history = [];
            this.undoLeft = normalizeAssistCount(saved.undoLeft);
            this.hintLeft = normalizeAssistCount(saved.hintLeft);
            this.buildBoard();
            this.render();

            if (this.gameStatus === 'playing') {
                this.showGameScreen();
            } else {
                this.showResult();
            }
            return;
        }

        this.startNewGame();
    }

    startNewGame(mode = this.mode) {
        // A won game whose name was never entered is still recorded, anonymously and only on this device.
        if (this.gameStatus === 'won' && !this.submitted && this.moves >= 1) {
            this.leaderboard.addEntry('', this.mode, this.moves, this.baseSeconds);
        }
        // Invalidates a pending result screen from the previous game.
        this.generation += 1;
        this.mode = mode;
        this.submitted = true;
        this.board = createBoard(mode);
        this.moves = 0;
        this.baseSeconds = 0;
        this.stopTimer();
        this.gameStatus = 'playing';
        this.history = [];
        this.undoLeft = ASSIST_LIMIT;
        this.hintLeft = ASSIST_LIMIT;
        this.buildBoard();
        this.showGameScreen();
        this.render();
        this.saveGameState();
    }

    isInProgress() {
        return this.gameStatus === 'playing' && this.moves > 0;
    }

    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) {
            return;
        }
        this.startNewGame();
    }

    changeMode(mode) {
        if (!isMode(mode) || mode === this.mode) {
            return;
        }
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) {
            return;
        }
        this.startNewGame(mode);
    }

    elapsedSeconds() {
        const running = this.startedAt === null ? 0 : Math.floor((Date.now() - this.startedAt) / 1000);
        return this.baseSeconds + running;
    }

    startTimer() {
        if (this.startedAt !== null) {
            return;
        }
        this.startedAt = Date.now();
        this.timerId = setInterval(() => {
            this.renderTime();
            // Persist the clock about once a second so a reload keeps the elapsed time.
            const seconds = this.elapsedSeconds();
            if (seconds !== this.lastSavedSecond) {
                this.lastSavedSecond = seconds;
                this.saveGameState();
            }
        }, 250);
    }

    stopTimer() {
        if (this.timerId !== null) {
            clearInterval(this.timerId);
            this.timerId = null;
        }
        this.startedAt = null;
    }

    renderTime() {
        const text = formatSeconds(this.elapsedSeconds());
        if (this.timeElement.textContent !== text) {
            this.timeElement.textContent = text;
        }
    }

    setHighlight(row, col) {
        this.clearHighlight();
        if (this.gameStatus !== 'playing') {
            return;
        }
        this.highlightCells = affectedCells(this.size, row, col)
            .map(([r, c]) => this.getCellElement(r, c));
        this.highlightCells.forEach(cell => cell.classList.add('highlight'));
    }

    clearHighlight() {
        this.highlightCells.forEach(cell => cell.classList.remove('highlight'));
        this.highlightCells = [];
    }

    // Applies a press immediately; there is no animation guard, so mode switches and
    // new games are never blocked by a move in flight.
    async pressAt(row, col) {
        if (this.gameStatus !== 'playing') {
            return;
        }
        this.clearHint();
        this.clearHighlight();
        this.history.push({
            board: this.board.map(line => [...line]),
            moves: this.moves
        });
        this.startTimer();
        this.board = pressCell(this.board, row, col);
        this.moves += 1;
        this.gameStatus = getStatus(this.board);
        if (this.gameStatus === 'won') {
            this.baseSeconds = this.elapsedSeconds();
            this.stopTimer();
            this.submitted = false;
        }
        this.saveGameState();
        this.render();

        if (this.gameStatus === 'won') {
            const generation = this.generation;
            await delay(RESULT_DELAY_MS);
            if (generation === this.generation) {
                this.showResult();
            }
        }
    }

    // Takes back the last move (limited uses), restoring board and move count.
    // The clock keeps running.
    undo() {
        if (this.gameStatus !== 'playing' || this.history.length === 0 || this.undoLeft === 0) {
            return;
        }
        this.undoLeft -= 1;
        const { board, moves } = this.history.pop();
        this.board = board;
        this.moves = moves;
        this.clearHint();
        this.clearHighlight();
        this.saveGameState();
        this.render();
        this.statusElement.textContent = t('undoStatus');
    }

    showHint() {
        // A hint that is already showing is not charged again.
        if (this.gameStatus !== 'playing' || this.hintCell || this.hintLeft === 0) {
            return;
        }
        const solution = solve(this.board);
        if (!solution || solution.length === 0) {
            return;
        }
        this.hintLeft -= 1;
        this.saveGameState();
        this.updateAssistButtons();
        const [row, col] = solution[0];
        this.hintCell = this.getCellElement(row, col);
        this.hintCell.classList.add('hint');
        this.statusElement.textContent = t('hintStatus', solution.length);
    }

    updateAssistButtons() {
        const locked = this.gameStatus !== 'playing';
        this.undoBtn.disabled = locked || this.history.length === 0 || this.undoLeft === 0;
        this.hintBtn.disabled = locked || this.hintLeft === 0;
        this.undoCount.textContent = this.undoLeft;
        this.hintCount.textContent = this.hintLeft;
    }

    clearHint() {
        if (this.hintCell) {
            this.hintCell.classList.remove('hint');
            this.hintCell = null;
        }
    }

    getCellElement(row, col) {
        return this.cells[row * this.size + col];
    }

    showResult() {
        this.renderResultTitle();
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalMoves.textContent = this.moves;
        this.finalTime.textContent = formatSeconds(this.elapsedSeconds());
        this.renderLeaderboard();

        const awaitingName = this.gameStatus === 'won' && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }

        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        // During a game the records screen can be closed; after a win only a new game is offered.
        this.continueBtn.classList.toggle('hidden', this.gameStatus !== 'playing');
        if (awaitingName) {
            this.playerNameInput.focus();
        } else {
            (this.gameStatus === 'playing' ? this.continueBtn : this.newGameBtn).focus();
        }
        this.refreshRemote();
    }

    renderResultTitle() {
        const keys = { won: 'won', playing: 'inProgress' };
        this.resultTitle.textContent = t(keys[this.gameStatus]);
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
    }

    // Takes a translation key (or '' to clear) so the text can be re-translated when the language changes.
    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) {
            this.leaderboardStatus.textContent = text;
        }
    }

    // Loads the server leaderboard; on failure the local records stay on screen.
    async refreshRemote() {
        if (!this.remote.enabled) {
            return;
        }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) {
                return;
            }
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) {
                return;
            }
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
        this.renderBest();
    }

    // Records the won game under the entered name: always locally, and on the server when configured.
    async submitScore(rawName) {
        if (this.gameStatus !== 'won' || this.submitted) {
            return;
        }
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name,
            mode: this.mode,
            moves: this.moves,
            seconds: this.baseSeconds
        };
        if (name !== DEFAULT_PLAYER_NAME) {
            writeStorage('playerName', name);
        }

        this.submitted = true;
        if (result.moves >= 1) {
            this.leaderboard.addEntry(result.name, result.mode, result.moves, result.seconds);
        }
        this.saveGameState();
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();
        this.renderBest();

        if (!this.remote.enabled || result.moves < 1) {
            return;
        }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) {
            this.renderLeaderboard();
            this.renderBest();
        }
    }

    // Best (fewest moves) record for the current mode, or '-'.
    renderBest() {
        const [topEntry] = this.leaderboard.getTopEntries(this.mode, 1);
        this.bestElement.textContent = topEntry ? topEntry.moves : '-';
    }

    renderLeaderboard() {
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();

        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }

        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;

            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;

            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;

            const details = document.createElement('div');
            details.className = 'entry-details';

            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;

            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = `${entry.moves} ${t('movesUnit')}`;

            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = `${dateStr} · ${formatSeconds(entry.seconds)}`;

            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    render() {
        this.cells.forEach((cell, index) => {
            const row = Math.floor(index / this.size);
            const col = index % this.size;
            const value = this.board[row][col];
            if (this.shown[index] === value) {
                return;
            }
            this.shown[index] = value;
            cell.classList.toggle('lit', value === 1);
            cell.classList.toggle('dark', value === 0);
            cell.setAttribute('aria-pressed', String(value === 1));
            cell.setAttribute('aria-label', t('cellLabel', row, col, value === 1));
        });

        this.updateAssistButtons();
        this.movesElement.textContent = this.moves;
        this.renderTime();
        this.renderBest();
        this.modeButtons.forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.mode === this.mode));
        });

        const status = t('status', this.moves, countLit(this.board));
        if (this.statusElement.textContent !== status) {
            this.statusElement.textContent = status;
        }
    }

    saveGameState() {
        writeStorage('currentGame', {
            mode: this.mode,
            board: this.board,
            moves: this.moves,
            seconds: this.elapsedSeconds(),
            gameStatus: this.gameStatus,
            submitted: this.submitted,
            undoLeft: this.undoLeft,
            hintLeft: this.hintLeft,
            savedAt: new Date().toISOString()
        });
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new LightsOutGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
