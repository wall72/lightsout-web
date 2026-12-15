(function (root) {
    // Board size per mode: Normal is the classic 5x5, Hard is 6x6.
    const MODES = { normal: 5, hard: 6 };
    const DEFAULT_MODE = 'normal';
    const LEADERBOARD_LIMIT = 20;
    // Undo and hint can each be used this many times per game.
    const ASSIST_LIMIT = 3;
    const PLAYER_NAME_MAX = 12;
    const DEFAULT_PLAYER_NAME = '익명';
    // Random presses applied to an all-off board to generate a puzzle (always solvable).
    const GENERATION_PRESSES = { normal: [8, 14], hard: [12, 20] };
    // Generated puzzles must end up with at least this fraction of lights on.
    const MIN_LIT_FRACTION = 0.4;
    // Generated puzzles are re-dealt until their minimum solution (par) falls in
    // this range, so leaderboard move counts compare skill, not the luck of the deal.
    const PAR_RANGE = { normal: [9, 11], hard: [15, 17] };
    const MAX_MOVES = 500;
    const MAX_SECONDS = 86400;

    function isMode(mode) {
        return Object.prototype.hasOwnProperty.call(MODES, mode);
    }

    function boardSize(mode) {
        return MODES[mode];
    }

    // Board cells are 1 (lit) or 0 (dark).
    function createEmptyBoard(size) {
        return Array.from({ length: size }, () => Array(size).fill(0));
    }

    function isInside(size, row, col) {
        return row >= 0 && row < size && col >= 0 && col < size;
    }

    // The cells toggled by pressing (row, col): itself plus its orthogonal neighbours.
    function affectedCells(size, row, col) {
        const cells = [[row, col], [row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]];
        return cells.filter(([r, c]) => isInside(size, r, c));
    }

    // Returns a new board with the press applied. The input board is not modified.
    function pressCell(board, row, col) {
        const size = board.length;
        const next = board.map(line => [...line]);
        if (!isInside(size, row, col)) {
            return next;
        }
        affectedCells(size, row, col).forEach(([r, c]) => {
            next[r][c] = next[r][c] ? 0 : 1;
        });
        return next;
    }

    function countLit(board) {
        return board.reduce((total, line) => total + line.filter(v => v === 1).length, 0);
    }

    function isSolved(board) {
        return countLit(board) === 0;
    }

    function getStatus(board) {
        return isSolved(board) ? 'won' : 'playing';
    }

    // Generates a puzzle by pressing random distinct cells on an all-off board, so the
    // same presses always solve it. Puzzles that end up solved or too dark are re-dealt.
    function createBoard(mode, rng = Math.random) {
        const size = MODES[mode];
        const [minPresses, maxPresses] = GENERATION_PRESSES[mode];
        const minLit = Math.ceil(size * size * MIN_LIT_FRACTION);
        for (;;) {
            const presses = minPresses + Math.floor(rng() * (maxPresses - minPresses + 1));
            const order = Array.from({ length: size * size }, (_, i) => i);
            // Fisher-Yates shuffle; the first `presses` cells are pressed once each.
            for (let i = order.length - 1; i > 0; i--) {
                const j = Math.floor(rng() * (i + 1));
                [order[i], order[j]] = [order[j], order[i]];
            }
            let board = createEmptyBoard(size);
            for (let i = 0; i < presses; i++) {
                board = pressCell(board, Math.floor(order[i] / size), order[i] % size);
            }
            if (countLit(board) < minLit) {
                continue;
            }
            const [minPar, maxPar] = PAR_RANGE[mode];
            const par = solve(board).length;
            if (par >= minPar && par <= maxPar) {
                return board;
            }
        }
    }

    // Exact solver: Gaussian elimination over GF(2). Each cell gives one equation
    // (the presses affecting it must toggle it an odd number of times iff it is lit).
    // Returns a smallest set of presses that turns every light off, as [row, col] pairs,
    // or null when the board cannot be solved. An already-dark board returns [].
    function solve(board) {
        const size = board.length;
        const n = size * size;
        // Augmented matrix rows: n coefficients + 1 constant, as 0/1 arrays.
        const rows = [];
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                const row = new Array(n + 1).fill(0);
                affectedCells(size, r, c).forEach(([pr, pc]) => {
                    row[pr * size + pc] = 1;
                });
                row[n] = board[r][c] ? 1 : 0;
                rows.push(row);
            }
        }

        // Reduced row echelon form; pivotColumnOfRow[i] is the pivot of row i, or -1.
        const pivotColumnOfRow = new Array(n).fill(-1);
        const isPivotColumn = new Array(n).fill(false);
        let rank = 0;
        for (let col = 0; col < n && rank < n; col++) {
            let pivot = -1;
            for (let r = rank; r < n; r++) {
                if (rows[r][col]) {
                    pivot = r;
                    break;
                }
            }
            if (pivot === -1) {
                continue;
            }
            [rows[rank], rows[pivot]] = [rows[pivot], rows[rank]];
            for (let r = 0; r < n; r++) {
                if (r !== rank && rows[r][col]) {
                    for (let k = col; k <= n; k++) {
                        rows[r][k] ^= rows[rank][k];
                    }
                }
            }
            pivotColumnOfRow[rank] = col;
            isPivotColumn[col] = true;
            rank += 1;
        }

        // A row of 0 = 1 means the board has no solution.
        for (let r = rank; r < n; r++) {
            if (rows[r][n]) {
                return null;
            }
        }

        const freeColumns = [];
        for (let col = 0; col < n; col++) {
            if (!isPivotColumn[col]) {
                freeColumns.push(col);
            }
        }

        // One solution per assignment of the free variables; keep the one with fewest
        // presses. The null space is tiny for 5x5/6x6, but cap the search just in case.
        const combos = Math.min(1 << freeColumns.length, 1 << 20);
        let best = null;
        for (let mask = 0; mask < combos; mask++) {
            const x = new Array(n).fill(0);
            freeColumns.forEach((col, i) => {
                x[col] = (mask >> i) & 1;
            });
            for (let r = 0; r < rank; r++) {
                const col = pivotColumnOfRow[r];
                let value = rows[r][n];
                for (const free of freeColumns) {
                    value ^= rows[r][free] & x[free];
                }
                x[col] = value;
            }
            const presses = [];
            x.forEach((value, i) => {
                if (value) {
                    presses.push([Math.floor(i / size), i % size]);
                }
            });
            if (!best || presses.length < best.length) {
                best = presses;
            }
        }
        return best;
    }

    // Suggests one press from a smallest solution, as [row, col], or null when the
    // board is already solved or cannot be solved.
    function findHint(board) {
        const solution = solve(board);
        return solution && solution.length > 0 ? solution[0] : null;
    }

    // Remaining undo/hint count from saved data; anything invalid (e.g. an older save) gets the full limit.
    function normalizeAssistCount(value) {
        return Number.isInteger(value) && value >= 0 && value <= ASSIST_LIMIT ? value : ASSIST_LIMIT;
    }

    function isValidSavedGame(game) {
        if (!game || typeof game !== 'object' || !isMode(game.mode)) {
            return false;
        }
        const { board, moves, seconds, mode } = game;
        const size = MODES[mode];
        return Array.isArray(board)
            && board.length === size
            && board.every(line => Array.isArray(line) && line.length === size
                && line.every(v => v === 0 || v === 1))
            && Number.isInteger(moves) && moves >= 0 && moves <= MAX_MOVES * 10
            && Number.isInteger(seconds) && seconds >= 0 && seconds <= MAX_SECONDS
            && ['playing', 'won'].includes(game.gameStatus)
            && getStatus(board) === game.gameStatus;
    }

    // Seconds as m:ss (hours are shown as large minutes; games are short).
    function formatSeconds(totalSeconds) {
        const seconds = Math.max(0, Math.floor(totalSeconds));
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    }

    // Strips control characters, collapses whitespace and caps the length. May return ''.
    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') {
            return '';
        }
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
            .slice(0, PLAYER_NAME_MAX).trim();
    }

    // Only solved games are recorded; fewer moves is better, then a shorter time.
    // `name` is optional so records without a name stay valid.
    function isValidLeaderboardEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && isMode(entry.mode)
            && Number.isInteger(entry.moves) && entry.moves >= 1 && entry.moves <= MAX_MOVES
            && Number.isInteger(entry.seconds) && entry.seconds >= 0 && entry.seconds <= MAX_SECONDS
            && Number.isFinite(entry.timestamp)
            && (entry.name === undefined || typeof entry.name === 'string')
            && typeof entry.date === 'string'
            && Number.isFinite(Date.parse(entry.date));
    }

    function withPlayerName(entry) {
        return { ...entry, name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME };
    }

    // Fewest moves first, then shortest time, then newest.
    function compareEntries(a, b) {
        return (a.moves - b.moves) || (a.seconds - b.seconds) || (b.timestamp - a.timestamp);
    }

    // Validates and orders a list received from the server (or storage): invalid items are dropped.
    // The list holds every mode; callers pick one with `entriesForMode`.
    function normalizeEntries(list) {
        if (!Array.isArray(list)) {
            return [];
        }
        return list.filter(isValidLeaderboardEntry).map(withPlayerName).sort(compareEntries);
    }

    function entriesForMode(entries, mode) {
        return entries.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT);
    }

    // Keeps the best LEADERBOARD_LIMIT entries of each mode.
    function addLeaderboardEntry(entries, entry) {
        const all = [...entries, entry];
        return Object.keys(MODES).flatMap(mode => entriesForMode(all.sort(compareEntries), mode));
    }

    const api = {
        MODES, DEFAULT_MODE, LEADERBOARD_LIMIT, GENERATION_PRESSES, MIN_LIT_FRACTION, PAR_RANGE,
        MAX_MOVES, MAX_SECONDS,
        isMode, boardSize, createEmptyBoard, createBoard, affectedCells, pressCell,
        countLit, isSolved, getStatus, solve, findHint,
        ASSIST_LIMIT, normalizeAssistCount, isValidSavedGame, formatSeconds,
        PLAYER_NAME_MAX, DEFAULT_PLAYER_NAME, sanitizePlayerName,
        normalizeEntries, entriesForMode, isValidLeaderboardEntry, compareEntries, addLeaderboardEntry
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        root.LightsLogic = api;
    }
})(typeof globalThis !== 'undefined' ? globalThis : this);
