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
  var VALUE = [0, 0, 120, 120, 270, 600, 285, 30];
  function pieceScore(t, r, c, side) {
    var rr = side > 0 ? r : 9 - r; // rows from red's view: 9 = own back rank
    var v = VALUE[t];
    if (t === P) {
      if (rr <= 4) { v += 40 + (4 - rr) * 8; if (c >= 2 && c <= 6) v += 15; if (rr === 0) v -= 30; }
    } else if (t === N) {
      v += (4 - Math.abs(4 - c)) * 6 + (rr <= 5 ? 20 : 0) - (rr === 9 ? 15 : 0);
    } else if (t === C) {
      if (c === 4) v += 15;
      if (rr === 7 && (c === 1 || c === 7)) v += 5;
    } else if (t === R) {
      if (rr <= 5) v += 15;
      if (rr === 9 && (c === 0 || c === 8)) v -= 10;
    }
    return v;
  }
  function evaluate(b, side) {
    var s = 0;
    for (var sq = 0; sq < 90; sq++) {
      var p = b[sq];
      if (p === 0) continue;
      var t = p > 0 ? p : -p, v = pieceScore(t, (sq / 9) | 0, sq % 9, p > 0 ? 1 : -1);
      s += p > 0 ? v : -v;
    }
    return side > 0 ? s : -s;
  }

  // ---------------------------------------------------------------- search
  var MATE = 100000;
  var LEVELS = [
    { name: "Rất dễ", depth: 1, noise: 220, randomMove: 0.35, time: 400 },
    { name: "Dễ", depth: 2, noise: 90, randomMove: 0.1, time: 800 },
    { name: "Bình thường", depth: 3, noise: 25, randomMove: 0, time: 1500 },
    { name: "Khó", depth: 4, noise: 0, randomMove: 0, time: 3000, quiet: true },
    { name: "Rất khó", depth: 7, noise: 0, randomMove: 0, time: 6000, quiet: true },
  ];

  function orderMoves(b, moves, best) {
    var scored = moves.map(function (m) {
      var cap = b[m % 128];
      var s = 0;
      if (m === best) s = 1e6;
      else if (cap !== 0) {
        var vt = cap > 0 ? cap : -cap, at = b[(m / 128) | 0];
        s = 1000 + VALUE[vt === 1 ? 5 : vt] * 10 - VALUE[(at > 0 ? at : -at) === 1 ? 2 : (at > 0 ? at : -at)];
      }
      return [s, m];
    });
    scored.sort(function (x, y) { return y[0] - x[0]; });
    return scored.map(function (x) { return x[1]; });
  }

  function think(board, side, levelIndex) {
    var lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelIndex))];
    var b = new Int8Array(board);
    var root = legalMoves(b, side);
    if (root.length === 0) return -1;
    if (lv.randomMove && Math.random() < lv.randomMove) return root[(Math.random() * root.length) | 0];

    var deadline = Date.now() + lv.time, nodes = 0, stop = false;

    function quiesce(alpha, beta, s, qd) {
      var stand = evaluate(b, s);
      if (stand >= beta) return beta;
      if (stand > alpha) alpha = stand;
      if (qd <= 0) return alpha;
      var caps = orderMoves(b, genMoves(b, s, true));
      for (var i = 0; i < caps.length; i++) {
        var m = caps[i], f = (m / 128) | 0, t = m % 128, cap = b[t];
        if (cap === s * K || cap === -s * K) return MATE; // king can be taken: previous move was illegal
        b[t] = b[f]; b[f] = 0;
        if (inCheck(b, s)) { b[f] = b[t]; b[t] = cap; continue; }
        var v = -quiesce(-beta, -alpha, -s, qd - 1);
        b[f] = b[t]; b[t] = cap;
        if (v >= beta) return beta;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }

    function search(depth, alpha, beta, s, ply) {
      if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
      if (stop) return 0;
      if (depth <= 0) return lv.quiet ? quiesce(alpha, beta, s, 4) : evaluate(b, s);
      var moves = orderMoves(b, genMoves(b, s, false));
      var legal = 0, best = -MATE;
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i], f = (m / 128) | 0, t = m % 128, cap = b[t];
        b[t] = b[f]; b[f] = 0;
        if (inCheck(b, s)) { b[f] = b[t]; b[t] = cap; continue; }
        legal++;
        var v = -search(depth - 1, -beta, -alpha, -s, ply + 1);
        b[f] = b[t]; b[t] = cap;
        if (stop) return 0;
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) break;
      }
      if (legal === 0) return -MATE + ply; // no move: this side loses
      return best;
    }

    var bestMove = root[0], prevBest = -1;
    for (var depth = 1; depth <= lv.depth; depth++) {
      var ordered = orderMoves(b, root, prevBest), alpha = -MATE - 1, candidates = [];
      for (var i = 0; i < ordered.length; i++) {
        var m = ordered[i], f = (m / 128) | 0, t = m % 128, cap = b[t];
        b[t] = b[f]; b[f] = 0;
        var v = -search(depth - 1, -MATE - 1, -alpha + (lv.noise ? lv.noise : 0), -side, 1);
        b[f] = b[t]; b[t] = cap;
        if (stop) break;
        if (lv.noise) v += (Math.random() * 2 - 1) * lv.noise;
        candidates.push([v, m]);
        if (v > alpha) alpha = v;
      }
      if (stop && depth > 1) break;
      candidates.sort(function (x, y) { return y[0] - x[0]; });
      if (candidates.length) { bestMove = candidates[0][1]; prevBest = bestMove; }
      if (candidates.length && candidates[0][0] > MATE - 100) break; // found a mate
      if (Date.now() > deadline) break;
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
