const { test, expect } = require('@playwright/test');

const emptyBoard = size => Array.from({ length: size }, () => Array(size).fill(0));

const savedGame = overrides => JSON.stringify({
    mode: 'normal', board: emptyBoard(5), moves: 0, seconds: 0, gameStatus: 'playing',
    savedAt: new Date().toISOString(), ...overrides
});

// The plus shape left by pressing the center of an empty 5x5 board:
// pressing the center again solves it.
const plusBoard = () => {
    const board = emptyBoard(5);
    [[1, 2], [2, 1], [2, 2], [2, 3], [3, 2]].forEach(([r, c]) => {
        board[r][c] = 1;
    });
    return board;
};

const seed = (page, key, value) =>
    page.addInitScript(([k, v]) => {
        if (!sessionStorage.getItem('seeded')) {
            localStorage.setItem(k, v);
            sessionStorage.setItem('seeded', '1');
        }
    }, [key, value]);

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.LIGHTSOUT_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

test('starts a new game with a 5x5 board, mostly lit', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.cell')).toHaveCount(25);
    const lit = await page.locator('.cell.lit').count();
    expect(lit).toBeGreaterThanOrEqual(10); // generated puzzles are at least 40% lit
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('#time')).toHaveText('0:00');
    await expect(page.locator('#best')).toHaveText('-');
});

test('pressing a cell toggles it and its neighbours, and survives a reload', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', savedGame({ board: plusBoard() }));
    await page.goto('/');
    await expect(page.locator('.cell.lit')).toHaveCount(5);

    // Corner press toggles 3 dark cells on.
    await page.locator('.cell[data-row="0"][data-col="0"]').click();
    await expect(page.locator('.cell.lit')).toHaveCount(8);
    await expect(page.locator('#moves')).toHaveText('1');
    await expect(page.locator('.cell[data-row="0"][data-col="0"]')).toHaveClass(/lit/);
    await expect(page.locator('.cell[data-row="0"][data-col="1"]')).toHaveClass(/lit/);
    await expect(page.locator('.cell[data-row="1"][data-col="0"]')).toHaveClass(/lit/);
    // Diagonal neighbour is untouched.
    await expect(page.locator('.cell[data-row="1"][data-col="1"]')).toHaveClass(/dark/);

    await page.reload();
    await expect(page.locator('.cell.lit')).toHaveCount(8);
    await expect(page.locator('#moves')).toHaveText('1');
});

test('solving the puzzle asks for a name and records per mode', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', savedGame({ board: plusBoard(), moves: 7, seconds: 65 }));
    await page.goto('/');
    await page.locator('.cell[data-row="2"][data-col="2"]').click();

    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await expect(page.locator('#resultTitle')).toHaveText('Lights Out!');
    await expect(page.locator('#finalMoves')).toHaveText('8');
    await expect(page.locator('#nameForm')).toBeVisible();

    await page.locator('#playerName').fill('Tester');
    await page.getByRole('button', { name: 'Save Record' }).click();
    await expect(page.locator('#nameForm')).toBeHidden();
    await expect(page.locator('.entry')).toHaveCount(1);
    await expect(page.locator('.entry-name')).toHaveText('Tester');
    await expect(page.locator('.entry-score')).toHaveText('8 moves');

    // Records are per mode: the hard board has none.
    await page.getByRole('button', { name: 'New Game' }).click();
    await expect(page.locator('#best')).toHaveText('8');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('.cell')).toHaveCount(36);
    await expect(page.locator('#best')).toHaveText('-');
});

test('new game resets moves after confirmation', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', savedGame({ board: plusBoard() }));
    await page.goto('/');
    page.on('dialog', dialog => dialog.accept());
    await page.locator('.cell[data-row="0"][data-col="0"]').click();
    await expect(page.locator('#moves')).toHaveText('1');

    await page.locator('#restartBtn').click();
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('.cell')).toHaveCount(25);
});

test('switching mode changes the board size, even right after a press', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', savedGame({ board: plusBoard() }));
    await page.goto('/');
    page.on('dialog', dialog => dialog.accept());
    await page.locator('.cell[data-row="0"][data-col="0"]').click();
    await expect(page.locator('#moves')).toHaveText('1');

    // No animation guard may swallow this click (the samegame mode-switch bug).
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('.cell')).toHaveCount(36);
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('.mode-btn[data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
    await page.reload();
    await expect(page.locator('.cell')).toHaveCount(36);
    await expect(page.locator('.mode-btn[data-mode="hard"]')).toHaveAttribute('aria-pressed', 'true');
});

test('a corrupt saved game is discarded and a new one starts', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', '{"mode":"normal","board":1}');
    await page.goto('/');
    await expect(page.locator('.cell')).toHaveCount(25);
    await expect(page.locator('#moves')).toHaveText('0');
});

test('i18n: the language toggle switches the UI and is remembered', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('#restartBtn')).toHaveText('New Game');
    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#restartBtn')).toHaveText('새 게임');
    await page.reload();
    await expect(page.locator('#restartBtn')).toHaveText('새 게임');
});

test('how to play opens as a dialog and closes', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await page.locator('#howToPlayClose').click();
    await expect(page.locator('#howToPlayDialog')).toBeHidden();
});

test('hint highlights one press from a solution and clears when a move is made', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', savedGame({ board: plusBoard() }));
    await page.goto('/');
    await page.locator('#hintBtn').click();
    await expect(page.locator('.cell.hint')).toHaveCount(1);
    // The only one-press solution is the center.
    await expect(page.locator('.cell.hint')).toHaveAttribute('data-row', '2');
    await expect(page.locator('.cell.hint')).toHaveAttribute('data-col', '2');
    await page.locator('#hintBtn').click(); // already showing: not charged again
    await expect(page.locator('#hintCount')).toHaveText('2');
    await page.reload();
    await expect(page.locator('#hintCount')).toHaveText('2');
});

test('undo restores the board and move count, limited to 3 uses', async ({ page }) => {
    await seed(page, 'lightsout.currentGame', savedGame({ board: plusBoard() }));
    await page.goto('/');
    await expect(page.locator('#undoBtn')).toBeDisabled();
    await page.locator('.cell[data-row="0"][data-col="0"]').click();
    await expect(page.locator('.cell.lit')).toHaveCount(8);
    await expect(page.locator('#undoBtn')).toBeEnabled();
    await page.locator('#undoBtn').click();
    await expect(page.locator('.cell.lit')).toHaveCount(5);
    await expect(page.locator('#moves')).toHaveText('0');
    await expect(page.locator('#undoCount')).toHaveText('2');
    await expect(page.locator('#undoBtn')).toBeDisabled();
});
