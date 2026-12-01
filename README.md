# Rubik's Cube Solver

A two-phase (Kociemba-style) Rubik's cube solver written from scratch in
dependency-free JavaScript, built for make.fun's "Build the best Rubik's
Cube solver" bounty. It reads a set of scrambled cubes and writes back
short solutions in HTM notation.

## How it works

- `main.ts` is the entry point: for each id in the input directory it
  parses the 54-facelet string, solves the cube, and writes
  `solution.txt` with whitespace-separated move tokens.
- `solver.mjs` holds the engine:
  - Cubie model (corner/edge permutation + orientation) with move tables
    for all 18 HTM moves, built at startup from the basic face turns.
  - Coordinates for phase 1 (twist, flip, slice) and phase 2 (corner
    permutation, UD-edge permutation, slice permutation), with BFS
    pruning tables over the paired coordinates.
  - A quick pass finds a first solution (usually 20–22 moves); an
    optimizing pass then enumerates phase-1 lengths with a tightening
    best length, completing phase 2 by iterative deepening from its
    lower bound, and keeps the shortest solution found.
  - Both the cube and its inverse are tried; the remaining search budget
    is concentrated on the view whose quick solution is shorter.
  - Adjacent same-face turns are merged (including across an
    opposite-face neighbour) before a solution is returned.

## Determinism

The search is budgeted in expanded nodes, never in wall time, so two
runs on the same input produce byte-identical output. One node budget
covers the whole set and is spent cube by cube in id order.

## Layout

- `main.ts` — I/O driver (input/output directories, per-set budget)
- `solver.mjs` — the solver engine
- `LICENSE` — MIT

## License

MIT — see `LICENSE`.
