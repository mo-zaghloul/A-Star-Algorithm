const runBtn = document.getElementById("runBtn");
const mapSelect = document.getElementById("mapSelect");
const gridWrap = document.getElementById("gridWrap");
const statusEl = document.getElementById("status");

let cellEls = [];      // 2D array of the currently-rendered <div> cells
let animTimers = [];   // pending setTimeout ids, so a new run can cancel the old one

function baseClass(ch) {
  if (ch === "0") return "cell wall";
  if (ch === "S") return "cell start";
  if (ch === "E") return "cell end";
  return "cell"; // '1' (open) and, pre-animation, '*' (path) both start as plain open cells
}

/**
 * Render a grid of characters. If a cell is '*' (part of the solved path),
 * it is drawn as an open cell for now — animatePath() reveals those in
 * the correct order afterwards. Returns the 2D array of DOM cells so the
 * caller can look cells up by [row][col].
 */
function renderGrid(grid) {
  animTimers.forEach(clearTimeout);
  animTimers = [];

  gridWrap.innerHTML = "";
  if (!grid || grid.length === 0) {
    gridWrap.innerHTML = '<p class="placeholder">No grid returned.</p>';
    return [];
  }

  const cols = grid[0].length;
  const gridEl = document.createElement("div");
  gridEl.className = "grid";
  gridEl.style.gridTemplateColumns = `repeat(${cols}, 22px)`;

  const cells = grid.map((row) =>
    row.map((ch) => {
      const cellEl = document.createElement("div");
      cellEl.className = baseClass(ch);
      gridEl.appendChild(cellEl);
      return cellEl;
    })
  );

  gridWrap.appendChild(gridEl);
  return cells;
}

/**
 * Trace the solved path, in true start-to-end order, purely from the
 * grid's characters. The path cells ('*', plus S and E) form a simple
 * unbranched line, so walking from S to an unvisited path-neighbor at
 * each step recovers the exact order the path runs in.
 */
function tracePathOrder(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  const isPathCell = (r, c) =>
    r >= 0 && r < rows && c >= 0 && c < cols &&
    (grid[r][c] === "*" || grid[r][c] === "S" || grid[r][c] === "E");

  let start = null;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === "S") start = [r, c];
    }
  }
  if (!start) return [];

  const visited = new Set();
  const order = [];
  let current = start;

  while (current) {
    const [r, c] = current;
    visited.add(`${r},${c}`);
    order.push(current);

    if (grid[r][c] === "E") break;

    const neighbors = [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]];
    const next = neighbors.find(
      ([nr, nc]) => isPathCell(nr, nc) && !visited.has(`${nr},${nc}`)
    );
    current = next || null;
  }

  return order;
}

/** Reveal the path cells one by one, in order, like a snake walking it. */
function animatePath(cells, grid, onDone) {
  const order = tracePathOrder(grid);
  const stepMs = 45;

  order.forEach(([r, c], i) => {
    // Start/End already show their own color; only '*' cells need the reveal.
    if (grid[r][c] !== "*") return;
    const timer = setTimeout(() => {
      cells[r][c].classList.add("path");
    }, i * stepMs);
    animTimers.push(timer);
  });

  const totalMs = order.length * stepMs + 80;
  animTimers.push(setTimeout(onDone, totalMs));
}

async function loadUnsolvedGrid() {
  const map = mapSelect.value;
  try {
    const res = await fetch(`/api/map?map=${encodeURIComponent(map)}`);
    const data = await res.json();
    if (!res.ok) {
      gridWrap.innerHTML = `<p class="placeholder">${data.error || "Could not load map."}</p>`;
      cellEls = [];
      return;
    }
    cellEls = renderGrid(data.grid);
    statusEl.textContent = "";
    statusEl.className = "status";
  } catch (err) {
    gridWrap.innerHTML = '<p class="placeholder">Could not load map.</p>';
  }
}

async function runAstar() {
  const map = mapSelect.value;
  runBtn.disabled = true;
  statusEl.textContent = "Solving...";
  statusEl.className = "status";

  try {
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ map }),
    });
    const data = await res.json();

    if (!res.ok) {
      statusEl.textContent = data.error || "Something went wrong.";
      statusEl.className = "status fail";
      runBtn.disabled = false;
      return;
    }

    // Draw the (still unsolved-looking) grid fresh, then snake the path in.
    cellEls = renderGrid(data.grid);
    animatePath(cellEls, data.grid, () => {
      statusEl.textContent = data.status;
      statusEl.className = data.status === "Goal Reached" ? "status success" : "status fail";
      runBtn.disabled = false;
    });
  } catch (err) {
    statusEl.textContent = "Request failed.";
    statusEl.className = "status fail";
    runBtn.disabled = false;
  }
}

runBtn.addEventListener("click", runAstar);
mapSelect.addEventListener("change", loadUnsolvedGrid);
document.addEventListener("DOMContentLoaded", loadUnsolvedGrid);
