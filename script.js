const SIZE = 4;
const STORAGE_KEY = "game2048-state";
const LEADERBOARD_KEY = "game2048-leaderboard";
const LEADERBOARD_LIMIT = 10;
const MOVE_MS = 160;
const POP_MS = 180;

const boardEl = document.getElementById("game-board");
const scoreEl = document.getElementById("score");
const overlayEl = document.getElementById("game-over-overlay");
const overlayMessageEl = document.getElementById("game-over-message");
const scoreFormEl = document.getElementById("score-form");
const playerNameEl = document.getElementById("player-name");
const mobileControlsEl = document.getElementById("mobile-controls");
const restartBtn = document.getElementById("restart-btn");
const overlayRestartBtn = document.getElementById("overlay-restart-btn");
const undoBtn = document.getElementById("undo-btn");
const leaderboardEl = document.getElementById("leaderboard");
const leaderboardBodyEl = document.getElementById("leaderboard-body");
const leaderboardBtn = document.getElementById("leaderboard-btn");
const closeLeaderboardBtn = document.getElementById("close-leaderboard-btn");

/** @type {number[][]} */
let grid = [];
let score = 0;
let moveLocked = false;
let isGameOver = false;
let scoreSaved = false;
/** @type {{ grid: number[][], score: number } | null} */
let previousState = null;

function createEmptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneGrid(source) {
  return source.map((row) => row.slice());
}

function snapshotState() {
  return {
    grid: cloneGrid(grid),
    score,
  };
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function buildBoard() {
  boardEl.innerHTML = "";

  for (let i = 0; i < SIZE * SIZE; i += 1) {
    const cell = document.createElement("div");
    cell.className = "cell";
    boardEl.appendChild(cell);
  }

  const tiles = document.createElement("div");
  tiles.className = "tiles";
  tiles.id = "tiles";
  boardEl.appendChild(tiles);
}

function getEmptyCells() {
  const empty = [];

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r][c] === 0) {
        empty.push({ r, c });
      }
    }
  }

  return empty;
}

function randomTileValue() {
  return Math.random() < 0.9 ? 2 : 4;
}

/** Добавляет плитки и возвращает их координаты */
function spawnTiles(minCount, maxCount) {
  const empty = getEmptyCells();
  if (empty.length === 0) return [];

  const maxPossible = Math.min(maxCount, empty.length);
  const minPossible = Math.min(minCount, maxPossible);
  const count =
    minPossible + Math.floor(Math.random() * (maxPossible - minPossible + 1));

  const spawned = [];

  for (let i = 0; i < count; i += 1) {
    const index = Math.floor(Math.random() * empty.length);
    const { r, c } = empty.splice(index, 1)[0];
    grid[r][c] = randomTileValue();
    spawned.push({ r, c });
  }

  return spawned;
}

function tileClass(value) {
  if (value <= 2048) return `tile-${value}`;
  return "tile-super";
}

function cellKey(r, c) {
  return `${r}-${c}`;
}

function createTileElement(value, r, c, extraClass = "") {
  const tile = document.createElement("div");
  tile.className = `tile ${tileClass(value)}${extraClass ? ` ${extraClass}` : ""}`;
  tile.style.setProperty("--r", String(r));
  tile.style.setProperty("--c", String(c));
  tile.textContent = String(value);
  return tile;
}

/**
 * @param {{ appearCells?: { r: number, c: number }[], mergeCells?: Set<string> | string[] }} [options]
 */
function render(options = {}) {
  const appearCells = options.appearCells || [];
  const mergeCells = options.mergeCells || [];
  const appearSet = new Set(appearCells.map(({ r, c }) => cellKey(r, c)));
  const mergeSet =
    mergeCells instanceof Set ? mergeCells : new Set(mergeCells);

  const tilesEl = document.getElementById("tiles");
  tilesEl.innerHTML = "";

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const value = grid[r][c];
      if (value === 0) continue;

      const key = cellKey(r, c);
      let extra = "";
      if (appearSet.has(key)) extra = "tile-appear";
      else if (mergeSet.has(key)) extra = "tile-merge";

      tilesEl.appendChild(createTileElement(value, r, c, extra));
    }
  }

  scoreEl.textContent = String(score);
}

function getTileStep() {
  const tilesEl = document.getElementById("tiles");
  const styles = getComputedStyle(tilesEl);
  const gap = parseFloat(styles.gap) || 10;
  const cell = (tilesEl.clientWidth - gap * (SIZE - 1)) / SIZE;
  return cell + gap;
}

/**
 * Слияние с трассировкой исходных индексов — для анимации.
 */
function mergeLineWithTrace(line) {
  let tiles = [];

  line.forEach((value, index) => {
    if (value !== 0) {
      tiles.push({ value, origins: [index], merged: false });
    }
  });

  let scoreGain = 0;
  let changed = true;

  while (changed) {
    changed = false;
    const next = [];
    let i = 0;

    while (i < tiles.length) {
      if (i + 1 < tiles.length && tiles[i].value === tiles[i + 1].value) {
        const value = tiles[i].value * 2;
        scoreGain += value;
        next.push({
          value,
          origins: tiles[i].origins.concat(tiles[i + 1].origins),
          merged: true,
        });
        changed = true;
        i += 2;
      } else {
        next.push(tiles[i]);
        i += 1;
      }
    }

    tiles = next;
  }

  const result = Array(SIZE).fill(0);
  tiles.forEach((tile, toIndex) => {
    result[toIndex] = tile.value;
  });

  return { line: result, scoreGain, items: tiles };
}

function mergeLine(line) {
  const { line: result, scoreGain } = mergeLineWithTrace(line);
  return { line: result, scoreGain };
}

/** Движения плиток из исходной сетки в направлении хода */
function collectMotions(sourceGrid, direction) {
  const motions = [];
  const horizontal = direction === "left" || direction === "right";
  const reverse = direction === "right" || direction === "down";

  for (let fixed = 0; fixed < SIZE; fixed += 1) {
    const line = [];

    for (let i = 0; i < SIZE; i += 1) {
      line.push(horizontal ? sourceGrid[fixed][i] : sourceGrid[i][fixed]);
    }

    const working = reverse ? line.slice().reverse() : line.slice();
    const { items } = mergeLineWithTrace(working);

    items.forEach((item, toPacked) => {
      item.origins.forEach((fromPacked) => {
        const fromIndex = reverse ? SIZE - 1 - fromPacked : fromPacked;
        const toIndex = reverse ? SIZE - 1 - toPacked : toPacked;

        const fromR = horizontal ? fixed : fromIndex;
        const fromC = horizontal ? fromIndex : fixed;
        const toR = horizontal ? fixed : toIndex;
        const toC = horizontal ? toIndex : fixed;

        motions.push({
          fromR,
          fromC,
          toR,
          toC,
          startValue: sourceGrid[fromR][fromC],
          merged: item.merged,
        });
      });
    });
  }

  return motions;
}

function animateTransition(sourceGrid, direction) {
  if (prefersReducedMotion()) {
    render();
    return Promise.resolve(new Set());
  }

  const motions = collectMotions(sourceGrid, direction);
  const mergeCells = new Set(
    motions.filter((m) => m.merged).map((m) => cellKey(m.toR, m.toC))
  );

  const tilesEl = document.getElementById("tiles");
  tilesEl.innerHTML = "";

  const step = getTileStep();
  const animated = [];

  motions.forEach((motion, index) => {
    const el = createTileElement(
      motion.startValue,
      motion.fromR,
      motion.fromC
    );
    el.style.transition = "none";
    el.style.zIndex = String(10 + index);
    tilesEl.appendChild(el);

    const dx = (motion.toC - motion.fromC) * step;
    const dy = (motion.toR - motion.fromR) * step;
    animated.push({ el, dx, dy });
  });

  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        animated.forEach(({ el, dx, dy }) => {
          el.style.transition = `transform ${MOVE_MS}ms ease`;
          el.style.transform = `translate(${dx}px, ${dy}px)`;
        });

        window.setTimeout(() => {
          render({ mergeCells });
          window.setTimeout(() => resolve(mergeCells), POP_MS);
        }, MOVE_MS);
      });
    });
  });
}

function saveGame() {
  const data = {
    grid,
    score,
    isGameOver,
    scoreSaved,
    previousState,
  };
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function loadGame() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;

    const data = JSON.parse(raw);
    if (!Array.isArray(data.grid) || data.grid.length !== SIZE) return false;
    if (!data.grid.every((row) => Array.isArray(row) && row.length === SIZE)) {
      return false;
    }

    grid = cloneGrid(data.grid);
    score = Number(data.score) || 0;
    isGameOver = Boolean(data.isGameOver);
    scoreSaved = Boolean(data.scoreSaved);
    previousState = data.previousState
      ? {
          grid: cloneGrid(data.previousState.grid),
          score: Number(data.previousState.score) || 0,
        }
      : null;

    return true;
  } catch {
    return false;
  }
}

function loadLeaderboard() {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];

    const data = JSON.parse(raw);
    if (!Array.isArray(data)) return [];

    return data
      .filter(
        (entry) =>
          entry &&
          typeof entry.name === "string" &&
          Number.isFinite(Number(entry.score))
      )
      .map((entry) => ({
        name: entry.name,
        score: Number(entry.score),
        date: entry.date || "",
      }));
  } catch {
    return [];
  }
}

function saveLeaderboard(entries) {
  localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(entries));
}

function formatRecordDate(date = new Date()) {
  return date.toLocaleString("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function addLeaderboardRecord(name, recordScore) {
  const entries = loadLeaderboard();
  entries.push({
    name,
    score: recordScore,
    date: formatRecordDate(),
  });

  entries.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name, "ru"));
  const top = entries.slice(0, LEADERBOARD_LIMIT);
  saveLeaderboard(top);
  return top;
}

function renderLeaderboard() {
  const entries = loadLeaderboard();
  leaderboardBodyEl.innerHTML = "";

  if (entries.length === 0) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 3;
    cell.className = "leaderboard-empty";
    cell.textContent = "Пока нет рекордов";
    row.appendChild(cell);
    leaderboardBodyEl.appendChild(row);
    return;
  }

  entries.forEach((entry) => {
    const row = document.createElement("tr");

    const nameCell = document.createElement("td");
    nameCell.textContent = entry.name;

    const scoreCell = document.createElement("td");
    scoreCell.textContent = String(entry.score);

    const dateCell = document.createElement("td");
    dateCell.textContent = entry.date;

    row.append(nameCell, scoreCell, dateCell);
    leaderboardBodyEl.appendChild(row);
  });
}

function openLeaderboard() {
  renderLeaderboard();
  leaderboardEl.hidden = false;
  mobileControlsEl.hidden = true;
}

function closeLeaderboard() {
  leaderboardEl.hidden = true;
  if (!isGameOver) {
    mobileControlsEl.hidden = false;
  }
}

function linesEqual(a, b) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

function getRow(rowIndex) {
  return grid[rowIndex].slice();
}

function setRow(rowIndex, line) {
  grid[rowIndex] = line.slice();
}

function getColumn(colIndex) {
  return grid.map((row) => row[colIndex]);
}

function setColumn(colIndex, line) {
  for (let r = 0; r < SIZE; r += 1) {
    grid[r][colIndex] = line[r];
  }
}

function moveLeft() {
  let moved = false;
  let gained = 0;

  for (let r = 0; r < SIZE; r += 1) {
    const before = getRow(r);
    const { line, scoreGain } = mergeLine(before);
    if (!linesEqual(before, line)) moved = true;
    setRow(r, line);
    gained += scoreGain;
  }

  return { moved, gained };
}

function moveRight() {
  let moved = false;
  let gained = 0;

  for (let r = 0; r < SIZE; r += 1) {
    const before = getRow(r);
    const reversed = before.slice().reverse();
    const { line, scoreGain } = mergeLine(reversed);
    const result = line.slice().reverse();
    if (!linesEqual(before, result)) moved = true;
    setRow(r, result);
    gained += scoreGain;
  }

  return { moved, gained };
}

function moveUp() {
  let moved = false;
  let gained = 0;

  for (let c = 0; c < SIZE; c += 1) {
    const before = getColumn(c);
    const { line, scoreGain } = mergeLine(before);
    if (!linesEqual(before, line)) moved = true;
    setColumn(c, line);
    gained += scoreGain;
  }

  return { moved, gained };
}

function moveDown() {
  let moved = false;
  let gained = 0;

  for (let c = 0; c < SIZE; c += 1) {
    const before = getColumn(c);
    const reversed = before.slice().reverse();
    const { line, scoreGain } = mergeLine(reversed);
    const result = line.slice().reverse();
    if (!linesEqual(before, result)) moved = true;
    setColumn(c, result);
    gained += scoreGain;
  }

  return { moved, gained };
}

const movers = {
  left: moveLeft,
  right: moveRight,
  up: moveUp,
  down: moveDown,
};

function hasAvailableMoves() {
  if (getEmptyCells().length > 0) return true;

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const value = grid[r][c];
      if (c + 1 < SIZE && grid[r][c + 1] === value) return true;
      if (r + 1 < SIZE && grid[r + 1][c] === value) return true;
    }
  }

  return false;
}

function resetOverlay() {
  if (scoreSaved) {
    overlayMessageEl.textContent = "Ваш рекорд сохранён";
    scoreFormEl.hidden = true;
  } else {
    overlayMessageEl.textContent = "Игра окончена";
    scoreFormEl.hidden = false;
  }
  playerNameEl.value = "";
}

function showGameOver() {
  isGameOver = true;
  moveLocked = true;
  scoreSaved = false;
  resetOverlay();
  overlayEl.hidden = false;
  mobileControlsEl.hidden = true;
  saveGame();
}

function hideGameOver() {
  overlayEl.hidden = true;
  mobileControlsEl.hidden = false;
  resetOverlay();
}

async function handleMove(direction) {
  if (moveLocked || isGameOver) return;

  const mover = movers[direction];
  if (!mover) return;

  const before = snapshotState();
  const { moved, gained } = mover();
  if (!moved) return;

  moveLocked = true;
  previousState = before;
  score += gained;
  scoreEl.textContent = String(score);

  await animateTransition(before.grid, direction);

  const spawned = spawnTiles(1, 2);
  render({ appearCells: spawned });
  saveGame();

  if (!hasAvailableMoves()) {
    showGameOver();
    return;
  }

  moveLocked = false;
}

function undoMove() {
  if (isGameOver || moveLocked || !previousState) return;

  grid = cloneGrid(previousState.grid);
  score = previousState.score;
  previousState = null;
  moveLocked = false;
  render();
  saveGame();
}

function initGame() {
  closeLeaderboard();
  hideGameOver();
  buildBoard();
  grid = createEmptyGrid();
  score = 0;
  isGameOver = false;
  scoreSaved = false;
  moveLocked = false;
  previousState = null;
  const spawned = spawnTiles(1, 3);
  render({ appearCells: spawned });
  saveGame();
}

function startApp() {
  buildBoard();

  if (loadGame()) {
    render();

    if (isGameOver) {
      moveLocked = true;
      overlayEl.hidden = false;
      mobileControlsEl.hidden = true;
      resetOverlay();
    } else {
      moveLocked = false;
      hideGameOver();
    }
    return;
  }

  initGame();
}

const keyToDirection = {
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
};

document.addEventListener("keydown", (event) => {
  const direction = keyToDirection[event.key];
  if (!direction) return;
  event.preventDefault();
  handleMove(direction);
});

document.querySelectorAll(".control-btn").forEach((button) => {
  button.addEventListener("click", () => {
    const direction = button.dataset.direction;
    if (direction) handleMove(direction);
  });
});

restartBtn.addEventListener("click", () => {
  initGame();
});

overlayRestartBtn.addEventListener("click", () => {
  initGame();
});

undoBtn.addEventListener("click", () => {
  undoMove();
});

scoreFormEl.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = playerNameEl.value.trim();
  if (!name) {
    playerNameEl.focus();
    return;
  }

  if (scoreSaved) return;

  addLeaderboardRecord(name, score);
  scoreSaved = true;
  scoreFormEl.hidden = true;
  overlayMessageEl.textContent = "Ваш рекорд сохранён";
  saveGame();
});

leaderboardBtn.addEventListener("click", () => {
  openLeaderboard();
});

closeLeaderboardBtn.addEventListener("click", () => {
  closeLeaderboard();
});

leaderboardEl.addEventListener("click", (event) => {
  if (event.target === leaderboardEl) {
    closeLeaderboard();
  }
});

startApp();
