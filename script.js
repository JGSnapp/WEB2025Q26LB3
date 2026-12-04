const SIZE = 4;

const boardEl = document.getElementById("game-board");
const scoreEl = document.getElementById("score");
const overlayEl = document.getElementById("game-over-overlay");
const overlayMessageEl = document.getElementById("game-over-message");
const scoreFormEl = document.getElementById("score-form");
const playerNameEl = document.getElementById("player-name");
const mobileControlsEl = document.getElementById("mobile-controls");
const restartBtn = document.getElementById("restart-btn");
const overlayRestartBtn = document.getElementById("overlay-restart-btn");

/** @type {number[][]} */
let grid = [];
let score = 0;
let moveLocked = false;
let isGameOver = false;

function createEmptyGrid() {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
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

/** Добавляет от minCount до maxCount плиток на случайные пустые клетки */
function spawnTiles(minCount, maxCount) {
  const empty = getEmptyCells();
  if (empty.length === 0) return 0;

  const maxPossible = Math.min(maxCount, empty.length);
  const minPossible = Math.min(minCount, maxPossible);
  const count =
    minPossible + Math.floor(Math.random() * (maxPossible - minPossible + 1));

  for (let i = 0; i < count; i += 1) {
    const index = Math.floor(Math.random() * empty.length);
    const { r, c } = empty.splice(index, 1)[0];
    grid[r][c] = randomTileValue();
  }

  return count;
}

function tileClass(value) {
  if (value <= 2048) return `tile-${value}`;
  return "tile-super";
}

function render() {
  const tilesEl = document.getElementById("tiles");
  tilesEl.innerHTML = "";

  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      const value = grid[r][c];
      if (value === 0) continue;

      const tile = document.createElement("div");
      tile.className = `tile ${tileClass(value)}`;
      tile.style.setProperty("--r", String(r));
      tile.style.setProperty("--c", String(c));
      tile.textContent = String(value);
      tilesEl.appendChild(tile);
    }
  }

  scoreEl.textContent = String(score);
}

function linesEqual(a, b) {
  return a.length === b.length && a.every((value, i) => value === b[i]);
}

/**
 * Сдвиг и слияние влево по правилам ТЗ:
 * [4,4,4,4] -> [16,0,0,0] (+8,+8,+16)
 * [2,2,2,2] -> [8,0,0,0] (+4,+4,+8)
 * Пары сливаются каскадом в одном ходе.
 */
function mergeLine(line) {
  let tiles = line.filter((value) => value !== 0);
  let scoreGain = 0;
  let merged = true;

  while (merged) {
    merged = false;
    const next = [];
    let i = 0;

    while (i < tiles.length) {
      if (i + 1 < tiles.length && tiles[i] === tiles[i + 1]) {
        const value = tiles[i] * 2;
        next.push(value);
        scoreGain += value;
        merged = true;
        i += 2;
      } else {
        next.push(tiles[i]);
        i += 1;
      }
    }

    tiles = next;
  }

  while (tiles.length < SIZE) {
    tiles.push(0);
  }

  return { line: tiles, scoreGain };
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

/** Есть ли хотя бы один возможный ход */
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
  overlayMessageEl.textContent = "Игра окончена";
  scoreFormEl.hidden = false;
  playerNameEl.value = "";
}

function showGameOver() {
  isGameOver = true;
  moveLocked = true;
  resetOverlay();
  overlayEl.hidden = false;
  mobileControlsEl.hidden = true;
}

function hideGameOver() {
  overlayEl.hidden = true;
  mobileControlsEl.hidden = false;
  resetOverlay();
}

function handleMove(direction) {
  if (moveLocked || isGameOver) return;

  const mover = movers[direction];
  if (!mover) return;

  const { moved, gained } = mover();
  if (!moved) return;

  score += gained;
  spawnTiles(1, 2);
  render();

  if (!hasAvailableMoves()) {
    showGameOver();
  }
}

function initGame() {
  hideGameOver();
  buildBoard();
  grid = createEmptyGrid();
  score = 0;
  isGameOver = false;
  moveLocked = false;
  spawnTiles(1, 3);
  render();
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

scoreFormEl.addEventListener("submit", (event) => {
  event.preventDefault();

  const name = playerNameEl.value.trim();
  if (!name) {
    playerNameEl.focus();
    return;
  }

  // Сохранение в localStorage — на этапе лидерборда
  scoreFormEl.hidden = true;
  overlayMessageEl.textContent = "Ваш рекорд сохранён";
});

initGame();
