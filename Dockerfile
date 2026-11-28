# --- Stage 1: build the C++ A* binary -----------------------------------
# Keeps the algorithm's own build step (g++ -o astar src/main.cpp) exactly
# as documented in the README; nothing about it changes for Docker.
FROM gcc:13-bookworm AS build

WORKDIR /build
COPY src/ src/
RUN g++ -O2 -o astar src/main.cpp

# --- Stage 2: runtime image with the GUI ---------------------------------
FROM python:3.12-slim AS runtime

WORKDIR /app

# Install GUI dependencies first so this layer is cached across code changes.
COPY gui/requirements.txt gui/requirements.txt
RUN pip install --no-cache-dir -r gui/requirements.txt

# Bring in the compiled algorithm binary, the data it reads, and the GUI.
COPY --from=build /build/astar ./astar
COPY MapVersions/ MapVersions/
COPY gui/ gui/

ENV ASTAR_BINARY=/app/astar \
    PORT=5000

EXPOSE 5000

CMD ["python3", "gui/app.py"]
