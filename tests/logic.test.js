const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

// Board from rows of characters: '#' is lit, '.' is dark.
const boardFrom = rows => rows.map(line => [...line].map(ch => (ch === '#' ? 1 : 0)));

const applySolution = (board, solution) =>
    solution.reduce((current, [r, c]) => L.pressCell(current, r, c), board);

test('modes are 5x5 normal and 6x6 hard', () => {
    assert.equal(L.MODES.normal, 5);
    assert.equal(L.MODES.hard, 6);
    assert.equal(L.boardSize('normal'), 5);
    assert.ok(L.isMode('hard'));
    assert.ok(!L.isMode('easy'));
});

test('pressCell toggles the cell and its orthogonal neighbours', () => {
    const empty = L.createEmptyBoard(5);
    // Center press toggles 5 cells in a plus shape.
    const center = L.pressCell(empty, 2, 2);
    assert.equal(L.countLit(center), 5);
    assert.deepEqual(center, boardFrom([
        '.....',
        '..#..',
        '.###.',
        '..#..',
        '.....'
    ]));
    // Corner press toggles 3 cells, edge press toggles 4.
    assert.equal(L.countLit(L.pressCell(empty, 0, 0)), 3);
    assert.equal(L.countLit(L.pressCell(empty, 0, 2)), 4);
    assert.equal(L.countLit(L.pressCell(empty, 4, 4)), 3);
    // Pressing a lit cell turns the plus back off, and the input is not modified.
    assert.ok(L.isSolved(L.pressCell(center, 2, 2)));
    assert.equal(L.countLit(empty), 0);
    // Out-of-board press is a no-op copy.
    assert.deepEqual(L.pressCell(center, -1, 0), center);
});

test('affectedCells lists the toggled cells', () => {
    assert.equal(L.affectedCells(5, 2, 2).length, 5);
    assert.equal(L.affectedCells(5, 0, 0).length, 3);
    assert.equal(L.affectedCells(6, 5, 3).length, 4);
});

test('generated puzzles are always solvable and at least 40% lit', () => {
    for (const mode of Object.keys(L.MODES)) {
        const size = L.MODES[mode];
        for (let i = 0; i < 200; i++) {
            const board = L.createBoard(mode);
            assert.equal(board.length, size);
            board.forEach(line => {
                assert.equal(line.length, size);
                line.forEach(v => assert.ok(v === 0 || v === 1));
            });
            assert.ok(L.countLit(board) >= Math.ceil(size * size * 0.4), 'at least 40% lit');
            assert.ok(!L.isSolved(board));
            const solution = L.solve(board);
            assert.ok(solution, 'generated board must be solvable');
            assert.ok(L.isSolved(applySolution(board, solution)));
        }
    }
});

test('solve finds a smallest solution and rejects unsolvable boards', () => {
    assert.deepEqual(L.solve(L.createEmptyBoard(5)), [], 'already dark');
    // One press away from solved: the solution is that single press.
    const onePress = L.pressCell(L.createEmptyBoard(5), 1, 3);
    assert.deepEqual(L.solve(onePress), [[1, 3]]);
    // A single lit corner on 5x5 cannot be solved.
    const corner = L.createEmptyBoard(5);
    corner[0][0] = 1;
    assert.equal(L.solve(corner), null);
    // Every solution press is distinct and applying it solves the board (both sizes).
    for (const mode of Object.keys(L.MODES)) {
        const board = L.createBoard(mode);
        const solution = L.solve(board);
        assert.equal(new Set(solution.map(([r, c]) => r * 10 + c)).size, solution.length);
        assert.ok(L.isSolved(applySolution(board, solution)));
    }
});

test('findHint returns a press from a solution', () => {
    for (const mode of Object.keys(L.MODES)) {
        const board = L.createBoard(mode);
        const hint = L.findHint(board);
        assert.ok(hint);
        // After pressing the hint, the board is still solvable in one fewer press.
        const solution = L.solve(board);
        assert.ok(solution.some(([r, c]) => r === hint[0] && c === hint[1]));
        const after = L.pressCell(board, hint[0], hint[1]);
        assert.equal(L.solve(after).length, solution.length - 1);
    }
    assert.equal(L.findHint(L.createEmptyBoard(5)), null, 'nothing to hint when solved');
    const corner = L.createEmptyBoard(5);
    corner[0][0] = 1;
    assert.equal(L.findHint(corner), null, 'nothing to hint when unsolvable');
});

test('getStatus reports won and playing', () => {
    assert.equal(L.getStatus(L.createEmptyBoard(6)), 'won');
    assert.equal(L.getStatus(L.createBoard('normal')), 'playing');
});

test('isValidSavedGame checks mode, board size, cells, moves, seconds and status', () => {
    const base = () => ({
        mode: 'normal', board: L.createBoard('normal'), moves: 3, seconds: 42, gameStatus: 'playing'
    });
    assert.ok(L.isValidSavedGame(base()));
    assert.ok(!L.isValidSavedGame(null));
    assert.ok(!L.isValidSavedGame({ ...base(), mode: 'easy' }));
    assert.ok(!L.isValidSavedGame({ ...base(), moves: -1 }));
    assert.ok(!L.isValidSavedGame({ ...base(), moves: 1.5 }));
    assert.ok(!L.isValidSavedGame({ ...base(), seconds: -1 }));
    assert.ok(!L.isValidSavedGame({ ...base(), gameStatus: 'won' }), 'lit board is not won');
    assert.ok(L.isValidSavedGame({
        mode: 'hard', board: L.createEmptyBoard(6), moves: 9, seconds: 60, gameStatus: 'won'
    }));
    const wrongSize = base();
    wrongSize.board = L.createEmptyBoard(6);
    wrongSize.gameStatus = 'won';
    assert.ok(!L.isValidSavedGame(wrongSize), '6x6 board is not a normal game');
    const badCell = base();
    badCell.board[0][0] = 2;
    assert.ok(!L.isValidSavedGame(badCell));
});

test('formatSeconds renders m:ss', () => {
    assert.equal(L.formatSeconds(0), '0:00');
    assert.equal(L.formatSeconds(9), '0:09');
    assert.equal(L.formatSeconds(65), '1:05');
    assert.equal(L.formatSeconds(3600), '60:00');
});

test('sanitizePlayerName strips controls, collapses spaces and caps the length', () => {
    assert.equal(L.sanitizePlayerName('  a\u0001b   c '), 'a b c');
    assert.equal(L.sanitizePlayerName('x'.repeat(40)).length, L.PLAYER_NAME_MAX);
    assert.equal(L.sanitizePlayerName(5), '');
});

const entry = (mode, moves, seconds, timestamp, extra) => ({
    name: 'p', mode, moves, seconds,
    date: new Date(timestamp).toISOString(), timestamp, ...extra
});

test('normalizeEntries drops invalid items, defaults names and sorts by moves, seconds, newest', () => {
    const list = [
        entry('normal', 12, 90, 1),
        entry('normal', 10, 120, 2),
        entry('normal', 10, 80, 3, { name: '' }),
        entry('normal', 10, 80, 4),
        entry('easy', 1, 1, 5),
        entry('normal', 0, 10, 6),
        entry('normal', 501, 10, 7),
        entry('normal', 10, 86401, 8),
        { bad: true }
    ];
    const result = L.normalizeEntries(list);
    assert.deepEqual(result.map(e => [e.moves, e.seconds, e.timestamp]),
        [[10, 80, 4], [10, 80, 3], [10, 120, 2], [12, 90, 1]]);
    assert.equal(result[1].name, L.DEFAULT_PLAYER_NAME);
    assert.deepEqual(L.normalizeEntries('nope'), []);
});

test('addLeaderboardEntry keeps the best 20 per mode', () => {
    let entries = [];
    for (let i = 0; i < 25; i++) entries = L.addLeaderboardEntry(entries, entry('normal', 30 - i, 60, i + 1));
    entries = L.addLeaderboardEntry(entries, entry('hard', 15, 60, 99));
    assert.equal(L.entriesForMode(entries, 'normal').length, 20);
    assert.equal(L.entriesForMode(entries, 'normal')[0].moves, 6, 'fewest moves first');
    assert.equal(L.entriesForMode(entries, 'hard').length, 1);
});

test('normalizeAssistCount keeps valid remaining counts and refills invalid ones', () => {
    assert.equal(L.ASSIST_LIMIT, 3);
    assert.equal(L.normalizeAssistCount(0), 0);
    assert.equal(L.normalizeAssistCount(2), 2);
    for (const bad of [undefined, null, -1, 4, 1.5, '2']) {
        assert.equal(L.normalizeAssistCount(bad), 3);
    }
});
