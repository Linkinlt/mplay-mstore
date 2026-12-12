// Mplay Cờ tướng engine: rules, move generation, AI (alpha-beta). Runs in the page and in a
// Web Worker. Board: 90 squares, index = row * 9 + col, row 0 = black's back rank (top),
// row 9 = red's back rank (bottom). Pieces: red > 0, black < 0.
// 1 Tướng (K), 2 Sĩ (A), 3 Tượng (B), 4 Mã (N), 5 Xe (R), 6 Pháo (C), 7 Tốt (P).
var XQ = (function () {
  var K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7;
  var ORTH = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  var DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

  function startBoard() {
    var b = new Int8Array(90);
    var back = [R, N, B, A, K, A, B, N, R];
    for (var c = 0; c < 9; c++) { b[c] = -back[c]; b[81 + c] = back[c]; }
    b[2 * 9 + 1] = -C; b[2 * 9 + 7] = -C; b[7 * 9 + 1] = C; b[7 * 9 + 7] = C;
    for (c = 0; c < 9; c += 2) { b[3 * 9 + c] = -P; b[6 * 9 + c] = P; }
    return b;
  }

  function onBoard(r, c) { return r >= 0 && r < 10 && c >= 0 && c < 9; }
  function inPalace(r, c, side) { return c >= 3 && c <= 5 && (side > 0 ? r >= 7 && r <= 9 : r >= 0 && r <= 2); }
  function ownSide(r, side) { return side > 0 ? r >= 5 : r <= 4; }

  // Pseudo-legal moves for `side`, encoded from * 128 + to.
  function genMoves(b, side, capturesOnly, out) {
    out = out || [];
    for (var sq = 0; sq < 90; sq++) {
      var p = b[sq];
      if (p === 0 || (p > 0) !== (side > 0)) continue;
      var t = p > 0 ? p : -p, r = (sq / 9) | 0, c = sq % 9, i, d, nr, nc, to, q;
      switch (t) {
        case K:
          for (i = 0; i < 4; i++) {
            d = ORTH[i]; nr = r + d[0]; nc = c + d[1];
            if (!inPalace(nr, nc, side)) continue;
            to = nr * 9 + nc; q = b[to];
            if (q === 0 ? !capturesOnly : (q > 0) !== (side > 0)) out.push(sq * 128 + to);
          }
          break;
        case A:
          for (i = 0; i < 4; i++) {
            d = DIAG[i]; nr = r + d[0]; nc = c + d[1];
            if (!inPalace(nr, nc, side)) continue;
            to = nr * 9 + nc; q = b[to];
            if (q === 0 ? !capturesOnly : (q > 0) !== (side > 0)) out.push(sq * 128 + to);
          }
          break;
        case B:
          for (i = 0; i < 4; i++) {
            d = DIAG[i]; nr = r + 2 * d[0]; nc = c + 2 * d[1];
            if (!onBoard(nr, nc) || !ownSide(nr, side)) continue;
            if (b[(r + d[0]) * 9 + c + d[1]] !== 0) continue; // eye blocked
            to = nr * 9 + nc; q = b[to];
            if (q === 0 ? !capturesOnly : (q > 0) !== (side > 0)) out.push(sq * 128 + to);
          }
          break;
        case N:
          for (i = 0; i < 4; i++) {
            d = ORTH[i];
            var lr = r + d[0], lc = c + d[1];
            if (!onBoard(lr, lc) || b[lr * 9 + lc] !== 0) continue; // leg blocked
            for (var s = -1; s <= 1; s += 2) {
              nr = r + 2 * d[0] + (d[0] === 0 ? s : 0);
              nc = c + 2 * d[1] + (d[1] === 0 ? s : 0);
              if (!onBoard(nr, nc)) continue;
              to = nr * 9 + nc; q = b[to];
              if (q === 0 ? !capturesOnly : (q > 0) !== (side > 0)) out.push(sq * 128 + to);
            }
          }
          break;
        case R:
          for (i = 0; i < 4; i++) {
            d = ORTH[i]; nr = r + d[0]; nc = c + d[1];
            while (onBoard(nr, nc)) {
              to = nr * 9 + nc; q = b[to];
              if (q === 0) { if (!capturesOnly) out.push(sq * 128 + to); }
              else { if ((q > 0) !== (side > 0)) out.push(sq * 128 + to); break; }
              nr += d[0]; nc += d[1];
            }
          }
          break;
        case C:
          for (i = 0; i < 4; i++) {
            d = ORTH[i]; nr = r + d[0]; nc = c + d[1];
            var jumped = false;
            while (onBoard(nr, nc)) {
              to = nr * 9 + nc; q = b[to];
              if (!jumped) {
                if (q === 0) { if (!capturesOnly) out.push(sq * 128 + to); }
                else jumped = true;
              } else if (q !== 0) {
                if ((q > 0) !== (side > 0)) out.push(sq * 128 + to);
                break;
              }
              nr += d[0]; nc += d[1];
            }
          }
          break;
        case P:
          var fwd = side > 0 ? -1 : 1;
          nr = r + fwd;
          if (onBoard(nr, c)) {
            to = nr * 9 + c; q = b[to];
            if (q === 0 ? !capturesOnly : (q > 0) !== (side > 0)) out.push(sq * 128 + to);
          }
          if (!ownSide(r, side)) { // crossed the river: may also go sideways
            for (s = -1; s <= 1; s += 2) {
              nc = c + s;
              if (!onBoard(r, nc)) continue;
              to = r * 9 + nc; q = b[to];
              if (q === 0 ? !capturesOnly : (q > 0) !== (side > 0)) out.push(sq * 128 + to);
            }
          }
          break;
      }
    }
    return out;
  }

  function findKing(b, side) {
    var k = side > 0 ? K : -K;
    // Look inside the palace only.
    var r0 = side > 0 ? 7 : 0;
    for (var r = r0; r < r0 + 3; r++) for (var c = 3; c <= 5; c++) if (b[r * 9 + c] === k) return r * 9 + c;
    return -1;
  }

  // Is the `side` king in check (including the two kings facing each other)?
  function inCheck(b, side) {
    var ks = findKing(b, side);
    if (ks < 0) return true;
    var r = (ks / 9) | 0, c = ks % 9, e = -side, i, d, nr, nc, q, t;
    // Chariot, cannon, facing king along the four lines.
    for (i = 0; i < 4; i++) {
      d = ORTH[i]; nr = r + d[0]; nc = c + d[1];
      var seen = 0;
      while (onBoard(nr, nc)) {
        q = b[nr * 9 + nc];
        if (q !== 0) {
          seen++;
          if ((q > 0) === (e > 0)) {
            t = q > 0 ? q : -q;
            if (seen === 1 && (t === R || (t === K && d[1] === 0))) return true;
            if (seen === 2 && t === C) return true;
          }
          if (seen === 2) break;
        }
        nr += d[0]; nc += d[1];
      }
    }
    // Horses: a horse at H attacks the king if H's leg (next to H, toward the long side) is empty.
    var hs = [[-2, -1], [-2, 1], [2, -1], [2, 1], [-1, -2], [1, -2], [-1, 2], [1, 2]];
    for (i = 0; i < 8; i++) {
      var hr = r + hs[i][0], hc = c + hs[i][1];
      if (!onBoard(hr, hc) || b[hr * 9 + hc] !== e * N) continue;
      var lr, lc;
      if (Math.abs(hs[i][0]) === 2) { lr = hr - hs[i][0] / 2; lc = hc; } else { lr = hr; lc = hc - hs[i][1] / 2; }
      if (b[lr * 9 + lc] === 0) return true;
    }
    // Pawns.
    var pr = r - (e > 0 ? -1 : 1); // enemy pawn one step "behind" from its point of view
    if (onBoard(pr, c) && b[pr * 9 + c] === e * P) return true;
    for (var s = -1; s <= 1; s += 2) {
      nc = c + s;
      if (onBoard(r, nc) && b[r * 9 + nc] === e * P && !ownSide(r, e)) return true;
    }
    return false;
  }

  function legalMoves(b, side) {
    var moves = genMoves(b, side, false), out = [];
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i], f = (m / 128) | 0, t = m % 128, cap = b[t];
      b[t] = b[f]; b[f] = 0;
      if (!inCheck(b, side)) out.push(m);
      b[f] = b[t]; b[t] = cap;
    }
    return out;
  }

  // ---------------------------------------------------------------- evaluation
  // Material + a value for each square (tables seen from red: row 0 = black's back rank).
  var VALUE = [0, 0, 120, 120, 270, 600, 285, 30];
  var PST_SRC = [];
  PST_SRC[K] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, -25, -20, -25, 0, 0, 0,
    0, 0, 0, -12, -8, -12, 0, 0, 0,
    0, 0, 0, -4, 6, -4, 0, 0, 0];
  PST_SRC[A] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, -6, 0, -6, 0, 0, 0,
    0, 0, 0, 0, 8, 0, 0, 0, 0,
    0, 0, 0, 2, 0, 2, 0, 0, 0];
  PST_SRC[B] = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, -4, 0, 0, 0, -4, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
    -4, 0, 0, 0, 8, 0, 0, 0, -4,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 2, 0, 0, 0, 2, 0, 0];
  PST_SRC[N] = [
    0, -5, 5, 10, 5, 10, 5, -5, 0,
    5, 20, 40, 30, 20, 30, 40, 20, 5,
    10, 25, 30, 40, 35, 40, 30, 25, 10,
    10, 30, 35, 40, 40, 40, 35, 30, 10,
    5, 20, 25, 30, 30, 30, 25, 20, 5,
    5, 15, 20, 25, 20, 25, 20, 15, 5,
    0, 10, 15, 15, 15, 15, 15, 10, 0,
    0, 5, 10, 10, 0, 10, 10, 5, 0,
    -5, 0, 5, 0, -10, 0, 5, 0, -5,
    -10, -10, 0, -5, -10, -5, 0, -10, -10];
  PST_SRC[R] = [
    10, 15, 10, 20, 25, 20, 10, 15, 10,
    15, 25, 20, 30, 30, 30, 20, 25, 15,
    10, 15, 15, 25, 25, 25, 15, 15, 10,
    15, 20, 20, 25, 25, 25, 20, 20, 15,
    15, 20, 20, 25, 25, 25, 20, 20, 15,
    10, 15, 15, 20, 20, 20, 15, 15, 10,
    5, 15, 10, 15, 15, 15, 10, 15, 5,
    0, 10, 5, 15, 10, 15, 5, 10, 0,
    0, 10, 5, 10, 0, 10, 5, 10, 0,
    -10, 5, 0, 10, 0, 10, 0, 5, -10];
  PST_SRC[C] = [
    10, 10, 0, -5, -5, -5, 0, 10, 10,
    5, 5, 0, -5, -10, -5, 0, 5, 5,
    5, 5, 0, 0, 0, 0, 0, 5, 5,
    0, 5, 5, 5, 10, 5, 5, 5, 0,
    0, 0, 0, 5, 10, 5, 0, 0, 0,
    0, 0, 5, 5, 10, 5, 5, 0, 0,
    0, 0, 0, 0, 5, 0, 0, 0, 0,
    0, 5, 5, 5, 15, 5, 5, 5, 0,
    0, 0, 0, 5, 5, 5, 0, 0, 0,
    0, 0, 5, 10, 10, 10, 5, 0, 0];
  PST_SRC[P] = [
    0, 0, 0, 10, 15, 10, 0, 0, 0,
    40, 50, 60, 75, 80, 75, 60, 50, 40,
    40, 50, 60, 70, 70, 70, 60, 50, 40,
    35, 45, 50, 55, 60, 55, 50, 45, 35,
    25, 30, 40, 45, 45, 45, 40, 30, 25,
    0, 0, 5, 0, 10, 0, 5, 0, 0,
    0, 0, 0, 0, 5, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0];
  // PSV[p + 7][sq]: signed value (red positive) of piece p standing on sq.
  var PSV = [];
  (function () {
    for (var p = -7; p <= 7; p++) {
      var row = new Int32Array(90);
      if (p !== 0) {
        var t = p > 0 ? p : -p;
        for (var sq = 0; sq < 90; sq++) {
          var r = (sq / 9) | 0, c = sq % 9;
          var src = p > 0 ? sq : (9 - r) * 9 + c; // black sees the board upside down
          var v = VALUE[t] + (PST_SRC[t][src] || 0);
          row[sq] = p > 0 ? v : -v;
        }
      }
      PSV[p + 7] = row;
    }
  })();
  function material(b) {
    var s = 0;
    for (var sq = 0; sq < 90; sq++) if (b[sq] !== 0) s += PSV[b[sq] + 7][sq];
    return s;
  }
  // Extra terms that depend on the whole position: king shelter against attackers.
  function evalExtra(b, cnt) {
    var s = 0;
    // Missing advisors / elephants matter when the other side still has attackers.
    var redAtk = cnt[R + 7] * 2 + cnt[N + 7] + cnt[C + 7], blackAtk = cnt[-R + 7] * 2 + cnt[-N + 7] + cnt[-C + 7];
    s -= (2 - cnt[A + 7]) * 6 * blackAtk + (2 - cnt[B + 7]) * 4 * blackAtk;
    s += (2 - cnt[-A + 7]) * 6 * redAtk + (2 - cnt[-B + 7]) * 4 * redAtk;
    return s;
  }
  function evaluate(b, side) {
    var cnt = new Int32Array(15);
    for (var sq = 0; sq < 90; sq++) if (b[sq] !== 0) cnt[b[sq] + 7]++;
    var s = material(b) + evalExtra(b, cnt);
    return side > 0 ? s : -s;
  }

  // ---------------------------------------------------------------- search
  var MATE = 100000, INF = 200000;
  var LEVELS = [
    { name: "Rất dễ", depth: 1, noise: 160, randomMove: 0.25, time: 400 },
    { name: "Dễ", depth: 2, noise: 60, randomMove: 0.05, time: 800 },
    { name: "Bình thường", depth: 4, noise: 18, randomMove: 0, time: 1500 },
    { name: "Khó", depth: 7, noise: 0, randomMove: 0, time: 3000 },
    { name: "Rất khó", depth: 30, noise: 0, randomMove: 0, time: 7000 },
  ];

  // Zobrist keys (two 32-bit halves) for the transposition table.
  var ZA = [], ZB = [], ZSA, ZSB;
  (function () {
    var seed = 12345;
    function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed ^ (seed >>> 7) ^ ((seed << 11) & 0x7fffffff)) | 0; }
    for (var p = 0; p < 15; p++) {
      var a = new Int32Array(90), bb = new Int32Array(90);
      for (var sq = 0; sq < 90; sq++) { a[sq] = rnd() ^ (rnd() << 16); bb[sq] = rnd() ^ (rnd() << 16); }
      ZA[p] = a; ZB[p] = bb;
    }
    ZSA = rnd() ^ (rnd() << 16); ZSB = rnd() ^ (rnd() << 16);
  })();
  var TT_BITS = 18, TT_SIZE = 1 << TT_BITS, TT_MASK = TT_SIZE - 1;
  var ttKey = new Int32Array(TT_SIZE), ttMove = new Int32Array(TT_SIZE), ttScore = new Int32Array(TT_SIZE),
    ttDepth = new Int8Array(TT_SIZE), ttFlag = new Int8Array(TT_SIZE);
  var EXACT = 1, LOWER = 2, UPPER = 3;

  function think(board, side, levelIndex) {
    var lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelIndex))];
    var b = new Int8Array(board);
    var root = legalMoves(b, side);
    if (root.length === 0) return -1;
    if (root.length === 1) return root[0];
    if (lv.randomMove && Math.random() < lv.randomMove) return root[(Math.random() * root.length) | 0];

    // State kept up to date while moving pieces.
    var cnt = new Int32Array(15), ev = 0, ha = 0, hb = 0, sq;
    for (sq = 0; sq < 90; sq++) {
      if (b[sq] !== 0) { cnt[b[sq] + 7]++; ev += PSV[b[sq] + 7][sq]; ha ^= ZA[b[sq] + 7][sq]; hb ^= ZB[b[sq] + 7][sq]; }
    }
    if (side < 0) { ha ^= ZSA; hb ^= ZSB; }
    var stackA = new Int32Array(256), stackB = new Int32Array(256);
    var killers = new Int32Array(256 * 2), hist = new Int32Array(90 * 90);
    for (var i0 = 0; i0 < TT_SIZE; i0 += 1) ttDepth[i0] = -1; // fresh table for each move (positions differ little, but scores age)
    var deadline = Date.now() + lv.time, nodes = 0, stop = false;

    function make(m) {
      var f = (m / 128) | 0, t = m % 128, p = b[f], cap = b[t];
      ev += PSV[p + 7][t] - PSV[p + 7][f];
      ha ^= ZA[p + 7][f] ^ ZA[p + 7][t] ^ ZSA; hb ^= ZB[p + 7][f] ^ ZB[p + 7][t] ^ ZSB;
      if (cap !== 0) { ev -= PSV[cap + 7][t]; ha ^= ZA[cap + 7][t]; hb ^= ZB[cap + 7][t]; cnt[cap + 7]--; }
      b[t] = p; b[f] = 0;
      return cap;
    }
    function unmake(m, cap) {
      var f = (m / 128) | 0, t = m % 128, p = b[t];
      b[f] = p; b[t] = cap;
      ev -= PSV[p + 7][t] - PSV[p + 7][f];
      ha ^= ZA[p + 7][f] ^ ZA[p + 7][t] ^ ZSA; hb ^= ZB[p + 7][f] ^ ZB[p + 7][t] ^ ZSB;
      if (cap !== 0) { ev += PSV[cap + 7][t]; ha ^= ZA[cap + 7][t]; hb ^= ZB[cap + 7][t]; cnt[cap + 7]++; }
    }
    function evalSide(s) { var v = ev + evalExtra(b, cnt); return s > 0 ? v : -v; }
    function bigPieces(s) { return s > 0 ? cnt[R + 7] + cnt[N + 7] + cnt[C + 7] : cnt[-R + 7] + cnt[-N + 7] + cnt[-C + 7]; }

    function captureScore(m) {
      var vt = b[m % 128], at = b[(m / 128) | 0];
      vt = vt > 0 ? vt : -vt; at = at > 0 ? at : -at;
      return (vt === K ? 2000 : VALUE[vt]) * 16 - (at === K ? 0 : VALUE[at]);
    }
    function order(moves, ttm, ply) {
      var n = moves.length, sc = new Array(n), k1 = killers[ply * 2], k2 = killers[ply * 2 + 1];
      for (var i = 0; i < n; i++) {
        var m = moves[i];
        if (m === ttm) sc[i] = 1e9;
        else if (b[m % 128] !== 0) sc[i] = 1e7 + captureScore(m);
        else if (m === k1) sc[i] = 9e6;
        else if (m === k2) sc[i] = 8e6;
        else sc[i] = hist[((m / 128) | 0) * 90 + (m % 128)];
      }
      // insertion sort (lists are short)
      for (i = 1; i < n; i++) {
        var s0 = sc[i], m0 = moves[i], j = i - 1;
        while (j >= 0 && sc[j] < s0) { sc[j + 1] = sc[j]; moves[j + 1] = moves[j]; j--; }
        sc[j + 1] = s0; moves[j + 1] = m0;
      }
      return moves;
    }

    function quiesce(alpha, beta, s, ply) {
      if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true;
      if (stop) return 0;
      var stand = evalSide(s);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (ply > 60) return stand;
      var caps = order(genMoves(b, s, true), 0, ply);
      for (var i = 0; i < caps.length; i++) {
        var m = caps[i], cap = make(m);
        if (inCheck(b, s)) { unmake(m, cap); continue; }
        var v = -quiesce(-beta, -alpha, -s, ply + 1);
        unmake(m, cap);
        if (stop) return 0;
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }

    function search(depth, alpha, beta, s, ply, allowNull) {
      if ((++nodes & 2047) === 0 && Date.now() > deadline) stop = true;
      if (stop) return 0;
      // Repetition on the current line: call it a draw.
      stackA[ply] = ha; stackB[ply] = hb;
      for (var r = ply - 4; r >= 0; r -= 2) if (stackA[r] === ha && stackB[r] === hb) return 0;
      var check = inCheck(b, s);
      if (check) depth++; // look further when in check
      if (depth <= 0) return quiesce(alpha, beta, s, ply);
      var pv = beta - alpha > 1, alpha0 = alpha;
      var idx = ha & TT_MASK, ttm = 0;
      if (ttKey[idx] === hb && ttDepth[idx] >= 0) {
        ttm = ttMove[idx];
        if (!pv && ttDepth[idx] >= depth) {
          var ts = ttScore[idx];
          if (ts > MATE - 500) ts -= ply; else if (ts < -MATE + 500) ts += ply;
          var fl = ttFlag[idx];
          if (fl === EXACT || (fl === LOWER && ts >= beta) || (fl === UPPER && ts <= alpha)) return ts;
        }
      }
      // Null move: if passing still beats beta, this line is too good to need checking deeply.
      if (allowNull && !pv && !check && depth >= 3 && bigPieces(s) >= 2 && evalSide(s) >= beta) {
        ha ^= ZSA; hb ^= ZSB;
        var nv = -search(depth - 3, -beta, -beta + 1, -s, ply + 1, false);
        ha ^= ZSA; hb ^= ZSB;
        if (stop) return 0;
        if (nv >= beta) return nv;
      }
      var moves = order(genMoves(b, s, false), ttm, ply);
      var legal = 0, best = -INF, bestMove = 0;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i], cap = make(m);
        if (inCheck(b, s)) { unmake(m, cap); continue; }
        legal++;
        var v;
        if (legal === 1) v = -search(depth - 1, -beta, -alpha, -s, ply + 1, true);
        else {
          // Late quiet moves are searched less deeply first.
          var red = (depth >= 3 && legal > 4 && cap === 0 && !check && m !== killers[ply * 2] && m !== killers[ply * 2 + 1]) ? 1 : 0;
          v = -search(depth - 1 - red, -alpha - 1, -alpha, -s, ply + 1, true);
          if (v > alpha && (red || v < beta)) v = -search(depth - 1, -beta, -alpha, -s, ply + 1, true);
        }
        unmake(m, cap);
        if (stop) return 0;
        if (v > best) { best = v; bestMove = m; }
        if (v > alpha) alpha = v;
        if (alpha >= beta) {
          if (cap === 0) {
            if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            hist[((m / 128) | 0) * 90 + (m % 128)] += depth * depth;
          }
          break;
        }
      }
      if (legal === 0) return -MATE + ply; // no move: this side loses
      var store = best;
      if (store > MATE - 500) store += ply; else if (store < -MATE + 500) store -= ply;
      ttKey[idx] = hb; ttMove[idx] = bestMove; ttScore[idx] = store; ttDepth[idx] = depth > 120 ? 120 : depth;
      ttFlag[idx] = best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT;
      return best;
    }

    var bestMove = root[0], bestScore = -INF;
    stackA[0] = ha; stackB[0] = hb;
    for (var depth = 1; depth <= lv.depth; depth++) {
      root = order(root, bestMove, 0);
      var scores = [], alpha = -INF, beta = INF, curBest = 0, curScore = -INF;
      for (var i = 0; i < root.length; i++) {
        var m = root[i], cap = make(m), v;
        if (lv.noise) {
          v = -search(depth - 1, -INF, INF, -side, 1, true); // exact score for every move
        } else if (i === 0) {
          v = -search(depth - 1, -beta, -alpha, -side, 1, true);
        } else {
          v = -search(depth - 1, -alpha - 1, -alpha, -side, 1, true);
          if (v > alpha && !stop) v = -search(depth - 1, -beta, -alpha, -side, 1, true);
        }
        unmake(m, cap);
        if (stop) break;
        if (lv.noise) v += Math.round((Math.random() * 2 - 1) * lv.noise);
        scores.push([v, m]);
        if (v > curScore) { curScore = v; curBest = m; }
        if (v > alpha) alpha = v;
      }
      if (stop && !curBest) break;
      if (curBest) { bestMove = curBest; bestScore = curScore; }
      if (stop) break;
      if (bestScore > MATE - 100 || bestScore < -MATE + 100) break; // a mate was found
      if (Date.now() > deadline - lv.time * 0.55) break; // the next depth would not finish
    }
    return bestMove;
  }

  return {
    K: K, A: A, B: B, N: N, R: R, C: C, P: P,
    LEVELS: LEVELS,
    startBoard: startBoard,
    legalMoves: legalMoves,
    inCheck: inCheck,
    think: think,
  };
})();

if (typeof self !== "undefined" && typeof window === "undefined") {
  // Web Worker: { board: [...], side, level } -> move
  self.onmessage = function (e) {
    var d = e.data;
    self.postMessage({ id: d.id, move: XQ.think(d.board, d.side, d.level) });
  };
}
if (typeof module !== "undefined") module.exports = XQ;
