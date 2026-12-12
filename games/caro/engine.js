// Mplay Cờ caro: 15 x 15 board, 5 in a row wins. Optional Vietnamese rule "chặn hai đầu":
// a five blocked by the opponent at both ends does not win. Board: Int8Array, 1 = X (first), -1 = O.
var CARO = (function () {
  var N = 15, SIZE = N * N;
  var DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

  function newGame(block2) { return { b: new Int8Array(SIZE), side: 1, moves: 0, last: -1, block2: !!block2, win: null }; }
  function clone(st) { return { b: new Int8Array(st.b), side: st.side, moves: st.moves, last: st.last, block2: st.block2, win: st.win }; }
  function at(b, r, c) { return r < 0 || r >= N || c < 0 || c >= N ? 2 : b[r * N + c]; }

  // The winning line through idx (array of cells) or null.
  function winLine(b, idx, block2) {
    var p = b[idx], r = (idx / N) | 0, c = idx % N;
    if (!p) return null;
    for (var d = 0; d < 4; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1], cells = [idx], k;
      for (k = 1; at(b, r + dr * k, c + dc * k) === p; k++) cells.push((r + dr * k) * N + c + dc * k);
      var endA = at(b, r + dr * k, c + dc * k);
      for (k = 1; at(b, r - dr * k, c - dc * k) === p; k++) cells.unshift((r - dr * k) * N + c - dc * k);
      var endB = at(b, r - dr * k, c - dc * k);
      if (cells.length >= 5) {
        var blockedA = endA !== 0 && endA !== p, blockedB = endB !== 0 && endB !== p;
        if (!block2 || cells.length > 5 || !(endA === -p && endB === -p)) return cells;
        void blockedA; void blockedB;
      }
    }
    return null;
  }
  function play(st, idx) {
    st.b[idx] = st.side;
    st.last = idx;
    st.moves++;
    st.win = winLine(st.b, idx, st.block2);
    st.side = -st.side;
  }
  function legal(st) {
    if (st.win) return [];
    var out = [];
    for (var i = 0; i < SIZE; i++) if (!st.b[i]) out.push(i);
    return out;
  }

  // ---------------------------------------------------------------- AI
  // Patterns over a 9-cell window through the point (x = own stone, o = blocked, _ = empty).
  var PATTERNS = [
    ["xxxxx", 100000000],
    ["_xxxx_", 2000000],
    ["xxxx_", 120000], ["_xxxx", 120000], ["xx_xx", 110000], ["xxx_x", 110000], ["x_xxx", 110000],
    ["__xxx__", 60000], ["_xxx__", 55000], ["__xxx_", 55000], ["_xx_x_", 45000], ["_x_xx_", 45000],
    ["xxx__", 2500], ["__xxx", 2500], ["oxxx_", 2000], ["_xxxo", 2000], ["xx_x_", 1800], ["_x_xx", 1800], ["x_xx_", 1800], ["_xx_x", 1800], ["xx__x", 1500], ["x__xx", 1500], ["x_x_x", 1500],
    ["__xx__", 1200], ["_xx__", 700], ["__xx_", 700], ["_x_x_", 500], ["_x__x_", 300],
    ["oxx__", 150], ["__xxo", 150], ["x_x", 60], ["xx", 50],
  ];
  // Value of putting a `p` stone on empty idx.
  function pointScore(b, idx, p) {
    var r = (idx / N) | 0, c = idx % N, total = 0, fours = 0, threes = 0;
    for (var d = 0; d < 4; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1], s = "";
      for (var k = -4; k <= 4; k++) {
        var v = k === 0 ? p : at(b, r + dr * k, c + dc * k);
        s += v === p ? "x" : v === 0 ? "_" : "o";
      }
      var best = 0;
      for (var i = 0; i < PATTERNS.length; i++) {
        if (s.indexOf(PATTERNS[i][0]) >= 0) { best = PATTERNS[i][1]; break; }
      }
      if (best >= 100000 && best < 100000000) fours++;
      else if (best >= 45000 && best < 100000) threes++;
      total += best;
    }
    // Double threats are almost as good as a win.
    if (fours >= 2 || (fours >= 1 && threes >= 1)) total += 1500000;
    else if (threes >= 2) total += 400000;
    return total;
  }
  function candidates(b, moves) {
    if (moves === 0) return [7 * N + 7];
    var out = [], seen = new Int8Array(SIZE);
    for (var i = 0; i < SIZE; i++) {
      if (!b[i]) continue;
      var r = (i / N) | 0, c = i % N;
      for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
        var rr = r + dr, cc = c + dc;
        if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
        var j = rr * N + cc;
        if (!b[j] && !seen[j]) { seen[j] = 1; out.push(j); }
      }
    }
    return out;
  }
  // Moves for side p, best first: attack value plus the value of blocking the opponent there.
  function ranked(b, moves, p, defend) {
    var list = candidates(b, moves).map(function (i) {
      var a = pointScore(b, i, p), d = pointScore(b, i, -p);
      return [a + d * defend, i, a, d];
    });
    list.sort(function (x, y) { return y[0] - x[0]; });
    return list;
  }

  var LEVELS = [
    { name: "Rất dễ", pick: 6, defend: 0.5 },
    { name: "Dễ", pick: 3, defend: 0.7 },
    { name: "Bình thường", pick: 1, defend: 0.9 },
    { name: "Khó", pick: 1, defend: 0.95, vcf: 8, guard: true },
    { name: "Rất khó", pick: 1, defend: 1, vcf: 14, guard: true, vct: true },
  ];

  function think(st, levelIndex) {
    var lv = LEVELS[Math.max(0, Math.min(LEVELS.length - 1, levelIndex))];
    var b = new Int8Array(st.b), p = st.side, moves = st.moves, block2 = st.block2;
    var list = ranked(b, moves, p, lv.defend);
    if (!list.length) return -1;
    // Always take a win, always block a five.
    for (var i = 0; i < list.length; i++) if (list[i][2] >= 100000000) return list[i][1];
    for (i = 0; i < list.length; i++) if (list[i][3] >= 100000000) return list[i][1];
    if (!lv.vcf) return list[(Math.random() * Math.min(lv.pick, list.length)) | 0][1];

    var deadline = Date.now() + 4000, nodes = 0;
    function fives(side) {
      var out = [], cs = candidates(b, moves);
      for (var j = 0; j < cs.length; j++) {
        var c = cs[j];
        b[c] = side;
        if (winLine(b, c, block2)) out.push(c);
        b[c] = 0;
      }
      return out;
    }
    // Victory by continuous fours: each of our fours forces the one block.
    function vcf(side, depth) {
      if (depth <= 0 || (++nodes & 255) === 0 && Date.now() > deadline) return -1;
      var cs = candidates(b, moves);
      for (var j = 0; j < cs.length; j++) {
        var c = cs[j];
        if (pointScore(b, c, side) < 100000) continue; // must make a four (or five)
        b[c] = side; moves++;
        if (winLine(b, c, block2)) { b[c] = 0; moves--; return c; }
        var f = fives(side), ok = -1;
        if (f.length >= 2) ok = c; // two ways to finish: cannot be stopped
        else if (f.length === 1 && !fives(-side).length) {
          var blk = f[0];
          b[blk] = -side; moves++;
          if (!winLine(b, blk, block2) && vcf(side, depth - 1) >= 0) ok = c;
          b[blk] = 0; moves--;
        }
        b[c] = 0; moves--;
        if (ok >= 0) return ok;
      }
      return -1;
    }
    // 1. A forced win of our own.
    var w = vcf(p, lv.vcf);
    if (w >= 0) return w;
    // 2. Threats that win against every sensible reply (only the strongest level).
    if (lv.vct) {
      for (i = 0; i < list.length && i < 6 && Date.now() < deadline; i++) {
        var c = list[i][1];
        if (list[i][2] < 45000) continue; // only moves that make a three or a four
        b[c] = p; moves++;
        var replies = ranked(b, moves, -p, 1), allLose = replies.length > 0;
        for (var r = 0; r < replies.length && r < 5 && allLose; r++) {
          var rc = replies[r][1];
          b[rc] = -p; moves++;
          if (winLine(b, rc, block2) || fives(-p).length || vcf(p, 10) < 0) allLose = false;
          b[rc] = 0; moves--;
        }
        b[c] = 0; moves--;
        if (allLose) return c;
      }
    }
    // 3. Best point that leaves the opponent no forced win.
    if (lv.guard && vcf(-p, lv.vcf) >= 0) {
      for (i = 0; i < list.length && i < 12; i++) {
        var g = list[i][1];
        b[g] = p; moves++;
        var safe = !fives(-p).length && vcf(-p, lv.vcf) < 0;
        b[g] = 0; moves--;
        if (safe) return g;
      }
    }
    return list[0][1];
  }

  return { N: N, newGame: newGame, clone: clone, play: play, legal: legal, winLine: winLine, think: think, LEVELS: LEVELS };
})();

if (typeof self !== "undefined" && typeof window === "undefined") {
  self.onmessage = function (e) {
    var d = e.data;
    var st = { b: new Int8Array(d.b), side: d.side, moves: d.moves, last: d.last, block2: d.block2, win: null };
    self.postMessage({ id: d.id, move: CARO.think(st, d.level) });
  };
}
if (typeof module !== "undefined") module.exports = CARO;
