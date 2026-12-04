const SIZE = 4;

const boardEl = document.getElementById("game-board");
const scoreEl = document.getElementById("score");

/** @type {number[][]} */
let grid = [];
let score = 0;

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

function initGame() {
  buildBoard();
  grid = createEmptyGrid();
  score = 0;
  // По ТЗ: в начале 1–3 случайных тайла со значением 2 или 4
  spawnTiles(1, 3);
  render();
}

initGame();
