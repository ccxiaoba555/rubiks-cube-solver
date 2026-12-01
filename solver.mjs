// Two-phase Rubik's Cube solver (Kociemba's algorithm) with iterative
// deepening on total solution length and an inverse-cube second view.
// All search budgets are counted in expanded nodes, never in wall time,
// so runs are deterministic: same input, same output bytes.
//
// Cubie conventions follow Kociemba's facelet order (faces U, R, F, D, L, B):
// corners URF, UFL, ULB, UBR, DFR, DLF, DBL, DRB;
// edges UR, UF, UL, UB, DR, DF, DL, DB, FR, FL, BL, BR.
// A move is an index face * 3 + power, face in U R F D L B order,
// power 0 = clockwise quarter, 1 = half, 2 = counter-clockwise quarter
// (the half-turn metric: each counts as one move).

const FACES = 'URFDLB';

// The six basic quarter turns as cubie permutations / orientation deltas,
// in the "result[i] = old[move[i]]" composition convention.
const BASIC = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];

function compose(a, b) {
  // The cube a followed by b, in the same convention.
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { const f = b.cp[i]; cp[i] = a.cp[f]; co[i] = (a.co[f] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { const f = b.ep[i]; ep[i] = a.ep[f]; eo[i] = (a.eo[f] + b.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

const IDENTITY = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
const MOVES = [];
for (let f = 0; f < 6; f++) {
  let cur = IDENTITY;
  for (let p = 0; p < 3; p++) { cur = compose(cur, BASIC[f]); MOVES.push(cur); }
}

export function moveName(m) {
  const p = m % 3;
  return FACES[(m / 3) | 0] + (p === 1 ? '2' : p === 2 ? "'" : '');
}

export function applyMove(c, m) {
  return compose(c, MOVES[m]);
}

export function isSolved(c) {
  for (let i = 0; i < 8; i++) if (c.cp[i] !== i || c.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (c.ep[i] !== i || c.eo[i] !== 0) return false;
  return true;
}

export function invertCube(c) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) cp[c.cp[i]] = i;
  for (let i = 0; i < 8; i++) co[i] = (3 - c.co[cp[i]]) % 3;
  for (let i = 0; i < 12; i++) ep[c.ep[i]] = i;
  for (let i = 0; i < 12; i++) eo[i] = c.eo[ep[i]];
  return { cp, co, ep, eo };
}

function invertMoves(moves) {
  const out = [];
  for (let i = moves.length - 1; i >= 0; i--) {
    const m = moves[i], p = m % 3;
    out.push(m - p + (p === 1 ? 1 : p === 0 ? 2 : 0));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Facelet parsing (Kociemba's facelet order, 54 letters, faces U R F D L B).
const fidx = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fidx('U', 9), fidx('R', 1), fidx('F', 3)], [fidx('U', 7), fidx('F', 1), fidx('L', 3)],
  [fidx('U', 1), fidx('L', 1), fidx('B', 3)], [fidx('U', 3), fidx('B', 1), fidx('R', 3)],
  [fidx('D', 3), fidx('F', 9), fidx('R', 7)], [fidx('D', 1), fidx('L', 9), fidx('F', 7)],
  [fidx('D', 7), fidx('B', 9), fidx('L', 7)], [fidx('D', 9), fidx('R', 9), fidx('B', 7)],
];
const EDGE_FACELET = [
  [fidx('U', 6), fidx('R', 2)], [fidx('U', 8), fidx('F', 2)], [fidx('U', 4), fidx('L', 2)], [fidx('U', 2), fidx('B', 2)],
  [fidx('D', 6), fidx('R', 8)], [fidx('D', 2), fidx('F', 8)], [fidx('D', 4), fidx('L', 8)], [fidx('D', 8), fidx('B', 8)],
  [fidx('F', 6), fidx('R', 4)], [fidx('F', 4), fidx('L', 6)], [fidx('B', 6), fidx('L', 4)], [fidx('B', 4), fidx('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export function fromFacelets(s) {
  if (typeof s !== 'string' || s.length !== 54) return null;
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) {
    let ori = -1;
    for (let k = 0; k < 3; k++) {
      const ch = s[CORNER_FACELET[i][k]];
      if (ch === 'U' || ch === 'D') { ori = k; break; }
    }
    if (ori < 0) return null;
    const cols = s[CORNER_FACELET[i][ori]] + s[CORNER_FACELET[i][(ori + 1) % 3]] + s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.indexOf(cols);
    if (j < 0) return null;
    cp[i] = j; co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let found = -1, o = 0;
    for (let j = 0; j < 12; j++) {
      if (EDGE_COLOR[j][0] === a && EDGE_COLOR[j][1] === b) { found = j; o = 0; break; }
      if (EDGE_COLOR[j][0] === b && EDGE_COLOR[j][1] === a) { found = j; o = 1; break; }
    }
    if (found < 0) return null;
    ep[i] = found; eo[i] = o;
  }
  return { cp, co, ep, eo };
}

// ---------------------------------------------------------------------------
// Coordinates.
function twistCoord(co) { let t = 0; for (let i = 0; i < 7; i++) t = t * 3 + co[i]; return t; }
function setTwist(co, t) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; sum += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (sum % 3)) % 3;
}
function flipCoord(eo) { let f = 0; for (let i = 0; i < 11; i++) f = f * 2 + eo[i]; return f; }
function setFlip(eo, f) {
  let par = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = f & 1; par += eo[i]; f >>= 1; }
  eo[11] = par % 2;
}
const CNK = [[1], [1, 1]];
for (let n = 2; n <= 12; n++) { CNK[n] = [1]; for (let k = 1; k < n; k++) CNK[n][k] = CNK[n - 1][k - 1] + CNK[n - 1][k]; CNK[n][n] = 1; }
const cnk = (n, k) => (k < 0 || k > n || n < 0 ? 0 : CNK[n][k]);
// Slice coordinate: which 4 of the 12 edge positions hold the slice edges
// (FR, FL, BL, BR). Mirrored positions make the solved state coordinate 0.
function sliceCoord(ep) {
  const pos = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) pos.push(11 - i);
  pos.sort((a, b) => a - b);
  let s = 0;
  for (let j = 0; j < 4; j++) s += cnk(pos[j], j + 1);
  return s;
}
function setSlice(ep, coord) {
  // Unrank mirrored positions, then place slice edges there in order.
  const pos = [];
  let c = coord;
  for (let j = 3; j >= 0; j--) {
    let p = j;
    while (cnk(p + 1, j + 1) <= c) p++;
    pos.push(11 - p);
    c -= cnk(p, j + 1);
  }
  const isSlicePos = new Array(12).fill(false);
  for (const p of pos) isSlicePos[p] = true;
  let ud = 0, sl = 8;
  for (let i = 0; i < 12; i++) ep[i] = isSlicePos[i] ? sl++ : ud++;
}
function permRank(p) {
  const n = p.length;
  let r = 0;
  for (let i = 0; i < n - 1; i++) {
    let cnt = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) cnt++;
    r = r * (n - i) + cnt;
  }
  return r;
}
function setPerm(p, r) {
  const n = p.length;
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i);
  let x = r;
  const digits = new Array(n).fill(0);
  for (let i = 1; i < n; i++) { digits[n - 1 - i] = x % (i + 1); x = ((x - digits[n - 1 - i]) / (i + 1)) | 0; }
  for (let i = 0; i < n; i++) { p[i] = avail[digits[i]]; avail.splice(digits[i], 1); }
}

// ---------------------------------------------------------------------------
// Move tables and pruning tables, built once.
let twistMove, flipMove, sliceMove, cpMove, udEpMove, spMove;
let pruneST, pruneSF, pruneSPC, pruneSPE;
const P2MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U U2 U' R2 F2 D D2 D' L2 B2
const IN_P2 = new Uint8Array(18);
for (const m of P2MOVES) IN_P2[m] = 1;

function buildMoveTables() {
  const tmp = { cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) };
  const reset = () => {
    for (let i = 0; i < 8; i++) { tmp.cp[i] = i; tmp.co[i] = 0; }
    for (let i = 0; i < 12; i++) { tmp.ep[i] = i; tmp.eo[i] = 0; }
  };
  twistMove = new Uint16Array(2187 * 18);
  for (let t = 0; t < 2187; t++) {
    reset(); setTwist(tmp.co, t);
    for (let m = 0; m < 18; m++) { const r = compose(tmp, MOVES[m]); twistMove[t * 18 + m] = twistCoord(r.co); }
  }
  flipMove = new Uint16Array(2048 * 18);
  for (let t = 0; t < 2048; t++) {
    reset(); setFlip(tmp.eo, t);
    for (let m = 0; m < 18; m++) { const r = compose(tmp, MOVES[m]); flipMove[t * 18 + m] = flipCoord(r.eo); }
  }
  sliceMove = new Uint16Array(495 * 18);
  for (let t = 0; t < 495; t++) {
    reset(); setSlice(tmp.ep, t);
    for (let m = 0; m < 18; m++) { const r = compose(tmp, MOVES[m]); sliceMove[t * 18 + m] = sliceCoord(r.ep); }
  }
  cpMove = new Uint16Array(40320 * 18);
  const perm = new Array(8);
  for (let t = 0; t < 40320; t++) {
    setPerm(perm, t);
    for (let i = 0; i < 8; i++) { tmp.cp[i] = perm[i]; tmp.co[i] = 0; }
    for (let i = 0; i < 12; i++) { tmp.ep[i] = i; tmp.eo[i] = 0; }
    for (let m = 0; m < 18; m++) { const r = compose(tmp, MOVES[m]); cpMove[t * 18 + m] = permRank(r.cp); }
  }
  udEpMove = new Uint16Array(40320 * 18);
  for (let t = 0; t < 40320; t++) {
    setPerm(perm, t);
    for (let i = 0; i < 8; i++) { tmp.cp[i] = i; tmp.co[i] = 0; tmp.ep[i] = perm[i]; }
    for (let i = 8; i < 12; i++) tmp.ep[i] = i;
    for (let i = 0; i < 12; i++) tmp.eo[i] = 0;
    for (const m of P2MOVES) { const r = compose(tmp, MOVES[m]); udEpMove[t * 18 + m] = permRank(r.ep.slice(0, 8)); }
  }
  spMove = new Uint16Array(24 * 18);
  const sp = new Array(4);
  for (let t = 0; t < 24; t++) {
    setPerm(sp, t);
    for (let i = 0; i < 8; i++) { tmp.cp[i] = i; tmp.co[i] = 0; tmp.ep[i] = i; }
    for (let i = 0; i < 4; i++) tmp.ep[8 + i] = 8 + sp[i];
    for (let i = 0; i < 12; i++) tmp.eo[i] = 0;
    for (const m of P2MOVES) { const r = compose(tmp, MOVES[m]); spMove[t * 18 + m] = permRank(r.ep.slice(8).map((x) => x - 8)); }
  }
}

function buildPrune(size, next) {
  const dist = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  let head = 0, tail = 0;
  dist[0] = 0; queue[tail++] = 0;
  while (head < tail) {
    const s = queue[head++];
    const d = dist[s] + 1;
    next(s, (ns) => { if (dist[ns] === 255) { dist[ns] = d; queue[tail++] = ns; } });
  }
  return dist;
}

function buildPrunes() {
  pruneST = buildPrune(495 * 2187, (s, emit) => {
    const slice = (s / 2187) | 0, twist = s % 2187;
    for (let m = 0; m < 18; m++) emit(sliceMove[slice * 18 + m] * 2187 + twistMove[twist * 18 + m]);
  });
  pruneSF = buildPrune(495 * 2048, (s, emit) => {
    const slice = (s / 2048) | 0, flip = s % 2048;
    for (let m = 0; m < 18; m++) emit(sliceMove[slice * 18 + m] * 2048 + flipMove[flip * 18 + m]);
  });
  pruneSPC = buildPrune(24 * 40320, (s, emit) => {
    const sp = (s / 40320) | 0, cp = s % 40320;
    for (const m of P2MOVES) emit(spMove[sp * 18 + m] * 40320 + cpMove[cp * 18 + m]);
  });
  pruneSPE = buildPrune(24 * 40320, (s, emit) => {
    const sp = (s / 40320) | 0, ep = s % 40320;
    for (const m of P2MOVES) emit(spMove[sp * 18 + m] * 40320 + udEpMove[ep * 18 + m]);
  });
}

let tablesReady = false;
export function initSolver() {
  if (tablesReady) return;
  buildMoveTables();
  buildPrunes();
  tablesReady = true;
}

// ---------------------------------------------------------------------------
// Search.
const BUDGET_OUT = Symbol('budget');
const OPPOSITE = [3, 4, 5, 0, 1, 2]; // face -> opposite face

function simplify(moves) {
  // Merge adjacent turns of one face, including across an opposite-face
  // neighbour (opposite faces commute), until nothing merges.
  const arr = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < arr.length; i++) {
      const f1 = (arr[i] / 3) | 0, f2 = (arr[i + 1] / 3) | 0;
      if (f1 === f2) {
        const q = ((arr[i] % 3) + 1 + (arr[i + 1] % 3) + 1) % 4;
        arr.splice(i, 2, ...(q === 0 ? [] : [f1 * 3 + (q - 1)]));
        changed = true; break;
      }
      if (i + 2 < arr.length && f2 === OPPOSITE[f1] && ((arr[i + 2] / 3) | 0) === f1) {
        const q = ((arr[i] % 3) + 1 + (arr[i + 2] % 3) + 1) % 4;
        const mid = arr[i + 1];
        arr.splice(i, 3, ...(q === 0 ? [mid] : [f1 * 3 + (q - 1), mid]));
        changed = true; break;
      }
    }
  }
  return arr;
}

// Phase 2 IDA* at one exact depth; children are tried in order of their
// heuristic value so solutions surface early. Returns true on success with
// the moves appended to moves2.
function phase2Exact(cp, ep, sp, depth, lastFace, moves2, ctx) {
  if (depth === 0) return cp === 0 && ep === 0 && sp === 0;
  if (--ctx.nodes < 0) throw BUDGET_OUT;
  const cand = [];
  for (const m of P2MOVES) {
    const face = (m / 3) | 0;
    if (face === lastFace) continue;
    const ncp = cpMove[cp * 18 + m], nep = udEpMove[ep * 18 + m], nsp = spMove[sp * 18 + m];
    const h = Math.max(pruneSPC[nsp * 40320 + ncp], pruneSPE[nsp * 40320 + nep]);
    if (h <= depth - 1) cand.push([h, m, ncp, nep, nsp, face]);
  }
  cand.sort((a, b) => a[0] - b[0]);
  for (const [, m, ncp, nep, nsp, face] of cand) {
    moves2.push(m);
    if (phase2Exact(ncp, nep, nsp, depth - 1, face, moves2, ctx)) return true;
    moves2.pop();
  }
  return false;
}

// Complete a G1 cubie within `room` further moves, shortest completion
// first. Returns the phase-2 move list or null.
function completePhase2(c, moves1, room, ctx) {
  const cp = permRank(c.cp);
  const ep = permRank(c.ep.slice(0, 8));
  const sp = permRank(c.ep.slice(8).map((x) => x - 8));
  const lb = Math.max(pruneSPC[sp * 40320 + cp], pruneSPE[sp * 40320 + ep]);
  const lastFace = moves1.length ? (moves1[moves1.length - 1] / 3) | 0 : -1;
  for (let d2 = lb; d2 <= room; d2++) {
    const moves2 = [];
    if (phase2Exact(cp, ep, sp, d2, lastFace, moves2, ctx)) return moves2;
  }
  return null;
}

// Phase 1 DFS over sequences of exactly `depth` moves ending in G1.
// onLeaf(cubie, moves1) fires at each G1 leaf; returning true stops the
// walk. A decomposition whose last phase-1 move is itself a phase-2 move
// is skipped: it is also reachable with a one-shorter phase 1.
function phase1Walk(cubie, twist, flip, slice, depth, moves1, ctx, onLeaf) {
  if (depth === 0) {
    if (twist === 0 && flip === 0 && slice === 0) {
      if (moves1.length && IN_P2[moves1[moves1.length - 1]]) return false;
      return onLeaf(cubie, moves1);
    }
    return false;
  }
  if (--ctx.nodes < 0) throw BUDGET_OUT;
  const h = Math.max(pruneST[slice * 2187 + twist], pruneSF[slice * 2048 + flip]);
  if (h > depth) return false;
  const n = moves1.length;
  const lastFace = n ? (moves1[n - 1] / 3) | 0 : -1;
  const prevFace = n > 1 ? (moves1[n - 2] / 3) | 0 : -1;
  for (let m = 0; m < 18; m++) {
    const face = (m / 3) | 0;
    if (face === lastFace) continue;
    if (face === prevFace && lastFace === OPPOSITE[face]) continue; // A B A on one axis
    moves1.push(m);
    const stop = phase1Walk(compose(cubie, MOVES[m]), twistMove[twist * 18 + m], flipMove[flip * 18 + m], sliceMove[slice * 18 + m], depth - 1, moves1, ctx, onLeaf);
    moves1.pop();
    if (stop) return true;
  }
  return false;
}

// One attempt at a solution of at most `limit` moves; returns the move list
// or null. Throws BUDGET_OUT (caught by caller) when the node budget ends.
function attempt(cubie, limit, ctx) {
  const twist = twistCoord(cubie.co), flip = flipCoord(cubie.eo), slice = sliceCoord(cubie.ep);
  const lb1 = Math.max(pruneST[slice * 2187 + twist], pruneSF[slice * 2048 + flip]);
  let found = null;
  for (let d1 = lb1; d1 <= limit && !found; d1++) {
    phase1Walk(cubie, twist, flip, slice, d1, [], ctx, (c, moves1) => {
      const rest = completePhase2(c, moves1, limit - moves1.length, ctx);
      if (rest) { found = moves1.concat(rest); return true; }
      return false;
    });
  }
  return found;
}

// Quick pass: a first solution (usually 20-22 moves) within the ctx budget,
// or null when the budget runs out first.
function quickSolve(cubie, ctx) {
  for (const cap of [22, 25, 28, 32]) {
    try {
      const r = attempt(cubie, cap, ctx);
      if (r) return simplify(r);
    } catch (e) { if (e !== BUDGET_OUT) throw e; return null; }
  }
  return null;
}

// Optimizing pass, baseline-style: one enumeration over phase-1 lengths
// with a tightening best length; phase 2 is only attempted when its lower
// bound can still beat the incumbent. d1 is capped: competitive two-phase
// solutions for these scrambles essentially never need a longer phase 1,
// and the enumeration cost explodes past it. Returns the improved best
// (or the incumbent when the budget ends first).
function optimize(cubie, ctx, best) {
  const twist = twistCoord(cubie.co), flip = flipCoord(cubie.eo), slice = sliceCoord(cubie.ep);
  const lb1 = Math.max(pruneST[slice * 2187 + twist], pruneSF[slice * 2048 + flip]);
  const state = { best, bestLen: best.length };
  try {
    for (let d1 = lb1; d1 < state.bestLen && d1 <= 14; d1++) {
      phase1Walk(cubie, twist, flip, slice, d1, [], ctx, (c, moves1) => {
        const cp = permRank(c.cp);
        const ep = permRank(c.ep.slice(0, 8));
        const sp = permRank(c.ep.slice(8).map((x) => x - 8));
        const lb2 = Math.max(pruneSPC[sp * 40320 + cp], pruneSPE[sp * 40320 + ep]);
        if (moves1.length + lb2 >= state.bestLen) return false;
        const lastFace = moves1.length ? (moves1[moves1.length - 1] / 3) | 0 : -1;
        for (let d2 = lb2; moves1.length + d2 < state.bestLen; d2++) {
          const moves2 = [];
          if (phase2Exact(cp, ep, sp, d2, lastFace, moves2, ctx)) {
            const sol = simplify(moves1.concat(moves2));
            if (sol.length < state.bestLen) { state.best = sol; state.bestLen = sol.length; }
            break;
          }
        }
        return false;
      });
    }
  } catch (e) { if (e !== BUDGET_OUT) throw e; }
  return state.best;
}

function solveView(cubie, budget) {
  const ctx = { nodes: budget };
  const best = quickSolve(cubie, ctx);
  if (!best) return null;
  return optimize(cubie, ctx, best);
}

// Solve one cubie within a total node budget. Both views (the cube and
// its inverse) first get a cheap quick solution; the remaining budget is
// then concentrated on optimizing the view whose quick solution is
// shorter, where extra nodes pay off most. Returns a move list.
export function solveCube(cubie, nodeBudget = 4_000_000) {
  initSolver();
  if (isSolved(cubie)) return [];
  const inv = invertCube(cubie);
  const quickBudget = Math.min(500_000, Math.max(100_000, (nodeBudget / 8) | 0));
  const ctxA = { nodes: quickBudget };
  const ctxB = { nodes: quickBudget };
  const quickA = quickSolve(cubie, ctxA);
  const quickB = quickSolve(inv, ctxB);
  let spent = (quickBudget - ctxA.nodes) + (quickBudget - ctxB.nodes);
  if (!quickA && !quickB) {
    // Should not happen (a 32-cap attempt is cheap), but fall back to a
    // full-budget single-view solve rather than returning nothing.
    return solveView(cubie, Math.max(0, nodeBudget - spent));
  }
  const aWins = quickA && (!quickB || quickA.length <= quickB.length);
  const winCubie = aWins ? cubie : inv;
  const winQuick = aWins ? quickA : quickB;
  const rest = { nodes: Math.max(0, nodeBudget - spent) };
  const winBest = optimize(winCubie, rest, winQuick);
  spent = nodeBudget - rest.nodes;
  let best = aWins ? winBest : simplify(invertMoves(winBest));
  // If the winner's enumeration finished with budget to spare, give the
  // other view the same treatment.
  if (rest.nodes > 0) {
    const loseCubie = aWins ? inv : cubie;
    const loseQuick = aWins ? quickB : quickA;
    if (loseQuick) {
      const loseBest = optimize(loseCubie, rest, loseQuick);
      const mapped = aWins ? simplify(invertMoves(loseBest)) : loseBest;
      if (mapped.length < best.length) best = mapped;
    }
  }
  return best;
}
