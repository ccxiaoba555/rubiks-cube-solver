// Entry point: solve every cube of the set in /input and write each answer
// to /output/<id>/solution.txt. The solver budgets its search in expanded
// nodes, never in wall time, so two runs on the same set write the same
// bytes. Local run on the kit's practice set:
//   mkdir -p out && MAKEFUN_INPUT_DIR=<kit>/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { initSolver, moveName, solveCube } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// One node budget for the whole set, spent cube by cube in id order.
// Calibrated locally: table init ~4s and a full practice set consumes
// roughly 120M of the 400M cap in ~33s of CPU, leaving headroom for a
// slower sandbox core under the 60s wall.
const SET_NODE_BUDGET = 400_000_000;

initSolver();
const ids = readdirSync(I).sort();
const perCube = Math.floor(SET_NODE_BUDGET / Math.max(1, ids.length));
for (const id of ids) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const moves = solveCube(facelets, perCube) ?? [];
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
