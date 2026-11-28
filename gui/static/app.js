const runBtn = document.getElementById("runBtn");
const mapSelect = document.getElementById("mapSelect");
const gridWrap = document.getElementById("gridWrap");
const statusEl = document.getElementById("status");

function cellClass(ch) {
  switch (ch) {
    case "0": return "cell wall";
    case "S": return "cell start";
    case "E": return "cell end";
    case "*": return "cell path";
    default: return "cell";
  }
}

function renderGrid(grid) {
  gridWrap.innerHTML = "";
  if (!grid || grid.length === 0) {
    gridWrap.innerHTML = '<p class="placeholder">No grid returned.</p>';
    return;
  }

  const cols = grid[0].length;
  const gridEl = document.createElement("div");
  gridEl.className = "grid";
  gridEl.style.gridTemplateColumns = `repeat(${cols}, 22px)`;

  let delay = 0;
  grid.forEach((row) => {
    row.forEach((ch) => {
      const cell = document.createElement("div");
      cell.className = cellClass(ch);
      if (ch === "*") {
        cell.style.animationDelay = `${delay}ms`;
        delay += 12;
      }
      gridEl.appendChild(cell);
    });
  });

  gridWrap.appendChild(gridEl);
}

async function runAstar() {
  const map = mapSelect.value;
  runBtn.disabled = true;
  statusEl.textContent = "Running...";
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
      gridWrap.innerHTML = '<p class="placeholder">No grid to show.</p>';
      return;
    }

    renderGrid(data.grid);
    statusEl.textContent = data.status;
    statusEl.className = data.status === "Goal Reached" ? "status success" : "status fail";
  } catch (err) {
    statusEl.textContent = "Request failed.";
    statusEl.className = "status fail";
  } finally {
    runBtn.disabled = false;
  }
}

runBtn.addEventListener("click", runAstar);
