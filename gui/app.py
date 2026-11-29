"""
Simple web GUI for the A* Algorithm project.

This file is intentionally kept separate from src/main.cpp. It does not
re-implement or alter the algorithm in any way — it just runs the compiled
`astar` binary as a subprocess for a chosen map, captures its stdout, and
renders the resulting grid in the browser. All pathfinding logic still
lives exclusively in src/main.cpp.
"""

import os
import subprocess

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# Resolve paths relative to the repo root, regardless of where the process
# is started from (this also matches how the Dockerfile lays files out).
REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BINARY_PATH = os.environ.get("ASTAR_BINARY", os.path.join(REPO_ROOT, "astar"))
MAPS_DIR = os.path.join(REPO_ROOT, "MapVersions")

MAP_LABELS = {
    "easy.txt": "Easy",
    "medium.txt": "Medium",
    "hard.txt": "Hard",
}


def available_maps():
    """List map files that actually exist, in a stable, friendly order."""
    maps = []
    for filename, label in MAP_LABELS.items():
        if os.path.isfile(os.path.join(MAPS_DIR, filename)):
            maps.append({"file": filename, "label": label})
    return maps


def parse_raw_map(map_path):
    """
    Read a map file the SAME way src/main.cpp's loadMapFromFile() does:
    each line is kept only if it has at least one '0'/'1'/'S'/'E' character
    (so the bracket-only lines in MapVersions/*.txt are dropped). This lets
    the GUI show the unsolved grid before the algorithm has even run,
    without touching or depending on the compiled binary.
    """
    grid = []
    with open(map_path, "r") as f:
        for line in f:
            row = [ch for ch in line if ch in ("0", "1", "S", "E")]
            if row:
                grid.append(row)
    return grid


def parse_grid_output(stdout_text):
    """
    Turn the astar binary's printed grid into a 2D list of cells, plus a
    status string ("Goal Reached" / "No path found" / unknown).
    The binary prints rows of space-separated characters followed by a
    final status line — we just split on that.
    """
    lines = [line for line in stdout_text.splitlines() if line.strip() != ""]

    status = "Unknown"
    grid_lines = lines
    if lines and lines[-1].strip() in ("Goal Reached", "No path found"):
        status = lines[-1].strip()
        grid_lines = lines[:-1]

    grid = [line.split() for line in grid_lines]
    return grid, status


@app.route("/")
def index():
    return render_template("index.html", maps=available_maps())


@app.route("/api/map")
def get_map():
    """Return a map's raw, unsolved grid — no algorithm run involved."""
    map_file = os.path.basename(request.args.get("map", "easy.txt"))
    map_path = os.path.join(MAPS_DIR, map_file)

    if not os.path.isfile(map_path):
        return jsonify({"error": f"Map '{map_file}' not found."}), 400

    grid = parse_raw_map(map_path)
    return jsonify({"grid": grid, "map": map_file})


@app.route("/api/run", methods=["POST"])
def run_astar():
    data = request.get_json(silent=True) or {}
    map_file = data.get("map", "easy.txt")

    # Guard against path traversal / arbitrary args — only allow a bare
    # filename that exists inside MapVersions/.
    map_file = os.path.basename(map_file)
    map_path = os.path.join(MAPS_DIR, map_file)

    if not os.path.isfile(map_path):
        return jsonify({"error": f"Map '{map_file}' not found."}), 400

    if not os.path.isfile(BINARY_PATH):
        return jsonify({
            "error": "astar binary not found. Build it first: "
                     "g++ -o astar src/main.cpp"
        }), 500

    try:
        result = subprocess.run(
            [BINARY_PATH, map_path],
            cwd=REPO_ROOT,
            capture_output=True,
            text=True,
            timeout=15,
        )
    except subprocess.TimeoutExpired:
        return jsonify({"error": "The algorithm timed out."}), 504

    if result.returncode != 0:
        return jsonify({"error": result.stderr or "astar exited with an error."}), 500

    grid, status = parse_grid_output(result.stdout)
    return jsonify({"grid": grid, "status": status, "map": map_file})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=False)
