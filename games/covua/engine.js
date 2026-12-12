// Mplay Cờ vua engine: rules (castling, en passant, promotion), move generation, AI.
// Board: 0x88 (index = row * 16 + col), row 0 = black's back rank (top), row 7 = white's.
// Pieces: white > 0, black < 0. 1 Tốt (P), 2 Mã (N), 3 Tượng (B), 4 Xe (R), 5 Hậu (Q), 6 Vua (K).
// Move: from | to << 7 | promo << 14 | flags << 17 (flags: 1 capture, 2 en passant, 4 castle, 8 double push).
var CH = (function () {
  var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  var NDIR = [-33, -31, -18, -14, 14, 18, 31, 33];
  var BDIR = [-17, -15, 15, 17], RDIR = [-16, -1, 1, 16], KDIR = [-17, -16, -15, -1, 1, 15, 16, 17];

  function newGame() {
    var b = new Int8Array(128);
    var back = [R, N, B, Q, K, B, N, R];
    for (var c = 0; c < 8; c++) {
      b[c] = -back[c]; b[16 + c] = -P;
      b[96 + c] = P; b[112 + c] = back[c];
    }
    // castle: 1 white king side, 2 white queen side, 4 black king side, 8 black queen side
    return { b: b, side: 1, castle: 15, ep: -1, half: 0 };
  }
  function clone(st) { return { b: new Int8Array(st.b), side: st.side, castle: st.castle, ep: st.ep, half: st.half }; }
  function mv(f, t, promo, flags) { return f | (t << 7) | (promo << 14) | (flags << 17); }
  function from(m) { return m & 127; }
  function to(m) { return (m >> 7) & 127; }
  function promo(m) { return (m >> 14) & 7; }
  function flags(m) { return (m >> 17) & 15; }

  function attacked(b, sq, by) {
    // pawns
    var pd = by > 0 ? 16 : -16; // an attacking pawn stands below (white) / above (black) the square
    var s1 = sq + pd - 1, s2 = sq + pd + 1;
    if (!(s1 & 0x88) && b[s1] === by * P) return true;
    if (!(s2 & 0x88) && b[s2] === by * P) return true;
    var i, t;
    for (i = 0; i < 8; i++) { t = sq + NDIR[i]; if (!(t & 0x88) && b[t] === by * N) return true; }
    for (i = 0; i < 8; i++) { t = sq + KDIR[i]; if (!(t & 0x88) && b[t] === by * K) return true; }
    for (i = 0; i < 4; i++) {
      t = sq + BDIR[i];
      while (!(t & 0x88)) {
        var q = b[t];
        if (q !== 0) { if (q === by * B || q === by * Q) return true; break; }
        t += BDIR[i];
      }
    }
    for (i = 0; i < 4; i++) {
      t = sq + RDIR[i];
      while (!(t & 0x88)) {
        q = b[t];
        if (q !== 0) { if (q === by * R || q === by * Q) return true; break; }
        t += RDIR[i];
      }
    }
    return false;
  }
  function kingSq(b, side) { for (var s = 0; s < 128; s++) if (!(s & 0x88) && b[s] === side * K) return s; return -1; }
  function inCheck(st, side) { var k = kingSq(st.b, side); return k < 0 || attacked(st.b, k, -side); }

  function genMoves(st, capturesOnly, out) {
    out = out || [];
    var b = st.b, side = st.side;
    for (var sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      var p = b[sq];
      if (p === 0 || (p > 0) !== (side > 0)) continue;
      var t = p > 0 ? p : -p, i, d, q, row = sq >> 4;
      if (t === P) {
        var fwd = side > 0 ? -16 : 16, last = side > 0 ? 0 : 7, startRow = side > 0 ? 6 : 1;
        var one = sq + fwd;
        if (!capturesOnly || (one >> 4) === last) {
          if (!(one & 0x88) && b[one] === 0) {
            if ((one >> 4) === last) { out.push(mv(sq, one, Q, 0)); if (!capturesOnly) { out.push(mv(sq, one, N, 0)); out.push(mv(sq, one, R, 0)); out.push(mv(sq, one, B, 0)); } }
            else {
              out.push(mv(sq, one, 0, 0));
              var two = one + fwd;
              if (row === startRow && b[two] === 0) out.push(mv(sq, two, 0, 8));
            }
          }
        }
        for (i = -1; i <= 1; i += 2) {
          var c = one + i;
          if (c & 0x88) continue;
          q = b[c];
          if (q !== 0 && (q > 0) !== (side > 0)) {
            if ((c >> 4) === last) { out.push(mv(sq, c, Q, 1)); if (!capturesOnly) { out.push(mv(sq, c, N, 1)); out.push(mv(sq, c, R, 1)); out.push(mv(sq, c, B, 1)); } }
            else out.push(mv(sq, c, 0, 1));
          } else if (c === st.ep) out.push(mv(sq, c, 0, 3));
        }
      } else if (t === N || t === K) {
        var dirs = t === N ? NDIR : KDIR;
        for (i = 0; i < 8; i++) {
          d = sq + dirs[i];
          if (d & 0x88) continue;
          q = b[d];
          if (q === 0) { if (!capturesOnly) out.push(mv(sq, d, 0, 0)); }
          else if ((q > 0) !== (side > 0)) out.push(mv(sq, d, 0, 1));
        }
        if (t === K && !capturesOnly) {
          // castling (the king must not be in, pass through, or land on an attacked square)
          var home = side > 0 ? 116 : 4, ks = side > 0 ? 1 : 4, qs = side > 0 ? 2 : 8;
          if (sq === home && !attacked(b, home, -side)) {
            if ((st.castle & ks) && b[home + 1] === 0 && b[home + 2] === 0 && b[home + 3] === side * R &&
              !attacked(b, home + 1, -side) && !attacked(b, home + 2, -side)) out.push(mv(home, home + 2, 0, 4));
            if ((st.castle & qs) && b[home - 1] === 0 && b[home - 2] === 0 && b[home - 3] === 0 && b[home - 4] === side * R &&
              !attacked(b, home - 1, -side) && !attacked(b, home - 2, -side)) out.push(mv(home, home - 2, 0, 4));
          }
        }
      } else {
        var list = t === B ? BDIR : t === R ? RDIR : KDIR;
        for (i = 0; i < list.length; i++) {
          d = sq + list[i];
          while (!(d & 0x88)) {
            q = b[d];
            if (q === 0) { if (!capturesOnly) out.push(mv(sq, d, 0, 0)); }
            else { if ((q > 0) !== (side > 0)) out.push(mv(sq, d, 0, 1)); break; }
            d += list[i];
          }
        }
      }
    }
    return out;
  }

  var CASTLE_MASK = new Int8Array(128);
  (function () {
    for (var i = 0; i < 128; i++) CASTLE_MASK[i] = 15;
    CASTLE_MASK[116] = 15 & ~3; CASTLE_MASK[119] = 15 & ~1; CASTLE_MASK[112] = 15 & ~2;
    CASTLE_MASK[4] = 15 & ~12; CASTLE_MASK[7] = 15 & ~4; CASTLE_MASK[0] = 15 & ~8;
  })();

  // Plays m on st; returns an undo record.
  function makeMove(st, m) {
    var b = st.b, f = from(m), t = to(m), fl = flags(m), p = b[f];
    var u = { m: m, cap: b[t], castle: st.castle, ep: st.ep, half: st.half, epSq: -1 };
    b[t] = promo(m) ? (p > 0 ? promo(m) : -promo(m)) : p;
    b[f] = 0;
    if (fl & 2) { u.epSq = t + (p > 0 ? 16 : -16); u.cap = b[u.epSq]; b[u.epSq] = 0; }
    if (fl & 4) {
      if (t > f) { b[f + 1] = b[f + 3]; b[f + 3] = 0; } else { b[f - 1] = b[f - 4]; b[f - 4] = 0; }
    }
    st.castle &= CASTLE_MASK[f] & CASTLE_MASK[t];
    st.ep = (fl & 8) ? (f + t) >> 1 : -1;
    st.half = (u.cap || p === P || p === -P) ? 0 : st.half + 1;
    st.side = -st.side;
    return u;
  }
  function unmakeMove(st, u) {
    var b = st.b, m = u.m, f = from(m), t = to(m), fl = flags(m), p = b[t];
    st.side = -st.side;
    if (promo(m)) p = st.side * P;
    b[f] = p;
    if (fl & 2) { b[t] = 0; b[u.epSq] = u.cap; }
    else b[t] = u.cap;
    if (fl & 4) {
      if (t > f) { b[f + 3] = b[f + 1]; b[f + 1] = 0; } else { b[f - 4] = b[f - 1]; b[f - 1] = 0; }
    }
    st.castle = u.castle; st.ep = u.ep; st.half = u.half;
  }
  function legalMoves(st) {
    var moves = genMoves(st, false), out = [], side = st.side;
    for (var i = 0; i < moves.length; i++) {
      var u = makeMove(st, moves[i]);
      if (!inCheck(st, side)) out.push(moves[i]);
      unmakeMove(st, u);
    }
    return out;
  }
  // Not enough pieces for anyone to mate.
  function insufficient(b) {
    var minor = 0;
    for (var s = 0; s < 128; s++) {
      if (s & 0x88) { s += 7; continue; }
      var t = b[s] > 0 ? b[s] : -b[s];
      if (t === P || t === R || t === Q) return false;
      if (t === N || t === B) minor++;
    }
    return minor <= 1;
  }

  // ---------------------------------------------------------------- evaluation
  var VALUE = [0, 100, 320, 330, 500, 900, 0];
  // Tables from white's view, row 0 = black's back rank (8 x 8).
  var PST = [];
  PST[P] = [0, 0, 0, 0, 0, 0, 0, 0, 60, 60, 60, 60, 60, 60, 60, 60, 15, 18, 25, 35, 35, 25, 18, 15, 6, 8, 12, 26, 26, 12, 8, 6,
    2, 2, 5, 22, 22, 5, 2, 2, 4, -2, -6, 4, 4, -6, -2, 4, 4, 8, 8, -18, -18, 8, 8, 4, 0, 0, 0, 0, 0, 0, 0, 0];
  PST[N] = [-50, -38, -28, -28, -28, -28, -38, -50, -38, -18, 0, 4, 4, 0, -18, -38, -28, 4, 12, 16, 16, 12, 4, -28, -28, 6, 16, 22, 22, 16, 6, -28,
    -28, 2, 16, 22, 22, 16, 2, -28, -28, 4, 10, 14, 14, 10, 4, -28, -38, -18, 0, 4, 4, 0, -18, -38, -50, -30, -28, -28, -28, -28, -30, -50];
  PST[B] = [-18, -10, -10, -10, -10, -10, -10, -18, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 6, 10, 10, 6, 0, -10, -10, 6, 6, 10, 10, 6, 6, -10,
    -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 6, 0, 0, 0, 0, 6, -10, -18, -10, -12, -10, -10, -12, -10, -18];
  PST[R] = [0, 0, 0, 0, 0, 0, 0, 0, 6, 12, 12, 12, 12, 12, 12, 6, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4,
    -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, -4, 0, 0, 0, 0, 0, 0, -4, 0, 0, 2, 6, 6, 2, 0, 0];
  PST[Q] = [-18, -10, -10, -4, -4, -10, -10, -18, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 4, 4, 4, 4, 0, -10, -4, 0, 4, 4, 4, 4, 0, -4,
    -2, 0, 4, 4, 4, 4, 0, -4, -10, 4, 4, 4, 4, 4, 0, -10, -10, 0, 4, 0, 0, 0, 0, -10, -18, -10, -10, -4, -4, -10, -10, -18];
  var KMID = [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    18, 18, -4, -4, -4, -4, 18, 18, 18, 28, 12, -4, 0, 8, 30, 18];
  var KEND = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30,
    -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
  function pst(t, sq, side) {
    var r = sq >> 4, c = sq & 7, i = side > 0 ? r * 8 + c : (7 - r) * 8 + c;
    return PST[t][i];
  }
  function evaluate(st) {
    var b = st.b, s = 0, phase = 0, wk = -1, bk = -1;
    for (var sq = 0; sq < 128; sq++) {
      if (sq & 0x88) { sq += 7; continue; }
      var p = b[sq];
      if (p === 0) continue;
      var t = p > 0 ? p : -p, side = p > 0 ? 1 : -1;
      if (t === K) { if (side > 0) wk = sq; else bk = sq; continue; }
      if (t === N || t === B) phase += 1; else if (t === R) phase += 2; else if (t === Q) phase += 4;
      s += side * (VALUE[t] + pst(t, sq, side));
    }
    phase = Math.min(24, phase);
    if (wk >= 0) { var iw = (wk >> 4) * 8 + (wk & 7); s += (KMID[iw] * phase + KEND[iw] * (24 - phase)) / 24; }
    if (bk >= 0) { var ib = (7 - (bk >> 4)) * 8 + (bk & 7); s -= (KMID[ib] * phase + KEND[ib] * (24 - phase)) / 24; }
    return st.side > 0 ? s : -s;
  }

  // ---------------------------------------------------------------- search
  var MATE = 100000, INF = 200000;
  var LEVELS = [
    { name: "Rất dễ", depth: 1, noise: 150, randomMove: 0.25, time: 400 },
    { name: "Dễ", depth: 2, noise: 60, randomMove: 0.05, time: 800 },
    { name: "Bình thường", depth: 3, noise: 15, randomMove: 0, time: 1500 },
    { name: "Khó", depth: 6, noise: 0, randomMove: 0, time: 3000 },
    { name: "Rất khó", depth: 30, noise: 0, randomMove: 0, time: 7000 },
  ];

  function think(state, levelIndex) {
    var lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelIndex))];
    var st = clone(state);
    var root = legalMoves(st);
    if (!root.length) return -1;
    if (root.length === 1) return root[0];
    if (lv.randomMove && Math.random() < lv.randomMove) return root[(Math.random() * root.length) | 0];
    var deadline = Date.now() + lv.time, nodes = 0, stop = false;
    var killers = new Int32Array(512), hist = new Int32Array(128 * 128);
    var keys = [];
    function key() { return st.b.join("") + st.side + st.castle + st.ep; }

    function mvv(m) {
      var v = st.b[to(m)]; v = v > 0 ? v : -v;
      var a = st.b[from(m)]; a = a > 0 ? a : -a;
      return (flags(m) & 2 ? 100 : VALUE[v]) * 16 - VALUE[a] + (promo(m) ? 800 : 0);
    }
    function order(moves, first, ply) {
      var sc = moves.map(function (m) {
        if (m === first) return 1e9;
        if ((flags(m) & 1) || promo(m)) return 1e7 + mvv(m);
        if (m === killers[ply * 2]) return 9e6;
        if (m === killers[ply * 2 + 1]) return 8e6;
        return hist[from(m) * 128 + to(m)];
      });
      var idx = moves.map(function (_, i) { return i; });
      idx.sort(function (x, y) { return sc[y] - sc[x]; });
      return idx.map(function (i) { return moves[i]; });
    }
    function quiesce(alpha, beta, ply) {
      if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
      if (stop) return 0;
      var stand = evaluate(st);
      if (stand >= beta) return stand;
      if (stand > alpha) alpha = stand;
      if (ply > 40) return stand;
      var caps = order(genMoves(st, true), 0, ply), side = st.side;
      for (var i = 0; i < caps.length; i++) {
        var u = makeMove(st, caps[i]);
        if (inCheck(st, side)) { unmakeMove(st, u); continue; }
        var v = -quiesce(-beta, -alpha, ply + 1);
        unmakeMove(st, u);
        if (stop) return 0;
        if (v >= beta) return v;
        if (v > alpha) alpha = v;
      }
      return alpha;
    }
    function search(depth, alpha, beta, ply) {
      if ((++nodes & 1023) === 0 && Date.now() > deadline) stop = true;
      if (stop) return 0;
      if (st.half >= 100) return 0;
      var k = key();
      for (var r = keys.length - 2; r >= 0 && r >= keys.length - st.half - 1; r -= 2) if (keys[r] === k) return 0;
      var side = st.side, check = inCheck(st, side);
      if (check) depth++;
      if (depth <= 0) return quiesce(alpha, beta, ply);
      var moves = order(genMoves(st, false), 0, ply), legal = 0, best = -INF;
      keys.push(k);
      for (var i = 0; i < moves.length; i++) {
        var m = moves[i], u = makeMove(st, m);
        if (inCheck(st, side)) { unmakeMove(st, u); continue; }
        legal++;
        var v;
        if (legal === 1) v = -search(depth - 1, -beta, -alpha, ply + 1);
        else {
          var red = (depth >= 3 && legal > 4 && !(flags(m) & 1) && !promo(m) && !check) ? 1 : 0;
          v = -search(depth - 1 - red, -alpha - 1, -alpha, ply + 1);
          if (v > alpha && (red || v < beta)) v = -search(depth - 1, -beta, -alpha, ply + 1);
        }
        unmakeMove(st, u);
        if (stop) { keys.pop(); return 0; }
        if (v > best) best = v;
        if (v > alpha) alpha = v;
        if (alpha >= beta) {
          if (!(flags(m) & 1)) {
            if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
            hist[from(m) * 128 + to(m)] += depth * depth;
          }
          break;
        }
      }
      keys.pop();
      if (legal === 0) return check ? -MATE + ply : 0;
      return best;
    }
    var bestMove = root[0], bestScore = -INF;
    keys.push(key());
    for (var depth = 1; depth <= lv.depth; depth++) {
      root = order(root, bestMove, 0);
      var alpha = -INF, curBest = 0, curScore = -INF;
      for (var i = 0; i < root.length; i++) {
        var u = makeMove(st, root[i]), v;
        if (lv.noise) v = -search(depth - 1, -INF, INF, 1);
        else if (i === 0) v = -search(depth - 1, -INF, -alpha, 1);
        else {
          v = -search(depth - 1, -alpha - 1, -alpha, 1);
          if (v > alpha && !stop) v = -search(depth - 1, -INF, -alpha, 1);
        }
        unmakeMove(st, u);
        if (stop) break;
        if (lv.noise) v += Math.round((Math.random() * 2 - 1) * lv.noise);
        if (v > curScore) { curScore = v; curBest = root[i]; }
        if (v > alpha) alpha = v;
      }
      if (curBest) { bestMove = curBest; bestScore = curScore; }
      if (stop) break;
      if (bestScore > MATE - 100 || bestScore < -MATE + 100) break;
      if (Date.now() > deadline - lv.time * 0.55) break;
    }
    return bestMove;
  }

  return {
    P: P, N: N, B: B, R: R, Q: Q, K: K, LEVELS: LEVELS,
    newGame: newGame, clone: clone, legalMoves: legalMoves, makeMove: makeMove, unmakeMove: unmakeMove,
    inCheck: inCheck, insufficient: insufficient, think: think,
    from: from, to: to, promo: promo, flags: flags,
  };
})();

if (typeof self !== "undefined" && typeof window === "undefined") {
  self.onmessage = function (e) {
    var d = e.data;
    var st = { b: new Int8Array(d.b), side: d.side, castle: d.castle, ep: d.ep, half: d.half };
    self.postMessage({ id: d.id, move: CH.think(st, d.level) });
  };
}
if (typeof module !== "undefined") module.exports = CH;
