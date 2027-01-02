/* Rubik: read the colours the player filled in, check them, and find a solution.
 * 3×3 uses the two-phase solver in cube.js / solve.js (cubejs, MIT licence, in a Web Worker when it can).
 * 2×2 uses a small search here (about 11 moves at most). ES5. */
(function (root) {
  "use strict";
  // Colour numbers match the game: 0 red, 1 orange, 2 white, 3 yellow, 4 green, 5 blue.
  var CNAME = ["đỏ", "cam", "trắng", "vàng", "xanh lá", "xanh dương"];
  var OPP = [1, 0, 3, 2, 5, 4];
  // Faces in solver order U R F D L B, each read row by row the way the net shows it.
  var FACES = ["U", "R", "F", "D", "L", "B"];
  var FNAME = { U: "TRÊN", R: "PHẢI", F: "TRƯỚC", D: "DƯỚI", L: "TRÁI", B: "SAU" };
  var NORMAL = { U: [0, 1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, -1, 0], L: [-1, 0, 0], B: [0, 0, -1] };

  // Cube position (doubled coordinates) of the sticker at row r, column c of a face on an N cube.
  function spot(face, r, c, N) {
    var H = N - 1, a = -H + 2 * c, b = H - 2 * r;
    switch (face) {
      case "U": return [a, H, -H + 2 * r];
      case "D": return [a, -H, H - 2 * r];
      case "F": return [a, b, H];
      case "B": return [H - 2 * c, b, -H];
      case "R": return [H, b, H - 2 * c];
      default: return [-H, b, -H + 2 * c]; // L
    }
  }
  // Game stickers -> list of colours in solver order.
  function fromStickers(stickers, N) {
    var map = {};
    stickers.forEach(function (s) { map[s.p.join(",") + "|" + s.n.join(",")] = s.col; });
    var out = [];
    FACES.forEach(function (f) {
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) out.push(map[spot(f, r, c, N).join(",") + "|" + NORMAL[f].join(",")]);
    });
    return out;
  }
  // Colours in solver order -> paint the game stickers.
  function toStickers(cols, stickers, N) {
    var map = {};
    var i = 0;
    FACES.forEach(function (f) {
      for (var r = 0; r < N; r++) for (var c = 0; c < N; c++) map[spot(f, r, c, N).join(",") + "|" + NORMAL[f].join(",")] = cols[i++];
    });
    stickers.forEach(function (s) { var k = s.p.join(",") + "|" + s.n.join(","); if (map[k] !== undefined) s.col = map[k]; });
  }

  // ------------------------------------------------------------ 3×3 check (corner / edge pieces)
  var CF = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11], [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]];
  var CC = [[0, 1, 2], [0, 2, 4], [0, 4, 5], [0, 5, 1], [3, 2, 1], [3, 4, 2], [3, 5, 4], [3, 1, 5]];
  var EF = [[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25], [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]];
  var EC = [[0, 1], [0, 2], [0, 4], [0, 5], [3, 1], [3, 2], [3, 4], [3, 5], [2, 1], [2, 4], [5, 4], [5, 1]];
  function parity(p) { var n = 0; for (var i = 0; i < p.length; i++) for (var j = i + 1; j < p.length; j++) if (p[i] > p[j]) n++; return n % 2; }
  function countCheck(cols, per) {
    var cnt = [0, 0, 0, 0, 0, 0], empty = 0;
    cols.forEach(function (c) { if (c === null || c === undefined || c < 0) empty++; else cnt[c]++; });
    if (empty) return "Còn " + empty + " ô chưa tô màu.";
    for (var k = 0; k < 6; k++) if (cnt[k] !== per) return "Màu " + CNAME[k] + " đang có " + cnt[k] + " ô, cần đúng " + per + " ô.";
    return "";
  }
  function check3(cols) {
    var e = countCheck(cols, 9);
    if (e) return { err: e };
    var center = [], faceOf = {};
    for (var f = 0; f < 6; f++) { center[f] = cols[f * 9 + 4]; if (faceOf[center[f]] !== undefined) return { err: "Hai mặt có tâm cùng màu." }; faceOf[center[f]] = f; }
    var fl = cols.map(function (c) { return faceOf[c]; }), cp = [], co = [], ep = [], eo = [], i, j, k;
    for (i = 0; i < 8; i++) {
      for (k = 0; k < 3; k++) if (fl[CF[i][k]] === 0 || fl[CF[i][k]] === 3) break;
      if (k === 3) return { err: "Có một góc không có màu của mặt TRÊN / DƯỚI. Kiểm tra lại các góc nhé." };
      var c1 = fl[CF[i][(k + 1) % 3]], c2 = fl[CF[i][(k + 2) % 3]];
      for (j = 0; j < 8; j++) if (CC[j][1] === c1 && CC[j][2] === c2) break;
      if (j === 8) return { err: "Có một góc tô màu không đúng (3 màu của góc đó không có trên khối thật)." };
      cp[i] = j; co[i] = k;
    }
    for (i = 0; i < 12; i++) {
      var a = fl[EF[i][0]], b = fl[EF[i][1]];
      for (j = 0; j < 12; j++) {
        if (EC[j][0] === a && EC[j][1] === b) { ep[i] = j; eo[i] = 0; break; }
        if (EC[j][0] === b && EC[j][1] === a) { ep[i] = j; eo[i] = 1; break; }
      }
      if (j === 12) return { err: "Có một cạnh tô màu không đúng (2 màu của cạnh đó không có trên khối thật)." };
    }
    var seen = {};
    for (i = 0; i < 8; i++) { if (seen["c" + cp[i]]) return { err: "Có 2 góc giống hệt nhau. Kiểm tra lại các góc nhé." }; seen["c" + cp[i]] = 1; }
    for (i = 0; i < 12; i++) { if (seen["e" + ep[i]]) return { err: "Có 2 cạnh giống hệt nhau. Kiểm tra lại các cạnh nhé." }; seen["e" + ep[i]] = 1; }
    var tw = 0, fp = 0;
    for (i = 0; i < 8; i++) tw += co[i];
    for (i = 0; i < 12; i++) fp += eo[i];
    if (tw % 3) return { err: "Có một góc bị xoay lệch (khối thật không thể như vậy). Có thể tô nhầm 1 góc, hoặc khối đã bị tháo lắp sai." };
    if (fp % 2) return { err: "Có một cạnh bị lật ngược (khối thật không thể như vậy). Có thể tô nhầm 1 cạnh." };
    if (parity(cp) !== parity(ep)) return { err: "Có 2 khối bị đổi chỗ (khối thật không thể như vậy). Kiểm tra lại các ô đã tô." };
    var str = fl.map(function (x) { return FACES[x]; }).join("");
    return { str: str, solved: str === "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB" };
  }

  // ------------------------------------------------------------ 2×2
  // Corner stickers on the 2×2 net (solver order, 4 per face), U/D sticker first, then clockwise.
  var CF2 = [[3, 4, 9], [2, 8, 17], [0, 16, 21], [1, 20, 5], [13, 11, 6], [12, 19, 10], [14, 23, 18], [15, 7, 22]];
  var MV2 = {
    U: { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0] },
    R: { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2] },
    F: { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0] },
  };
  function check2(cols) {
    var e = countCheck(cols, 4);
    if (e) return { err: e };
    // The back-down-left corner stays still; the other faces follow from it.
    var D = cols[14], B = cols[23], L = cols[18];
    if (OPP[D] === B || OPP[D] === L || OPP[B] === L || D === B || D === L || B === L) return { err: "Góc dưới–sau–trái tô màu không đúng." };
    var face = [OPP[D], OPP[L], OPP[B], D, L, B], faceOf = {};
    face.forEach(function (c, f) { faceOf[c] = f; });
    var fl = cols.map(function (c) { return faceOf[c]; }), cp = [], co = [], i, j, k;
    for (i = 0; i < 8; i++) {
      for (k = 0; k < 3; k++) if (fl[CF2[i][k]] === 0 || fl[CF2[i][k]] === 3) break;
      if (k === 3) return { err: "Có một góc không có màu của mặt TRÊN / DƯỚI. Kiểm tra lại nhé." };
      var c1 = fl[CF2[i][(k + 1) % 3]], c2 = fl[CF2[i][(k + 2) % 3]];
      for (j = 0; j < 8; j++) if (CC[j][1] === c1 && CC[j][2] === c2) break;
      if (j === 8) return { err: "Có một góc tô màu không đúng (3 màu của góc đó không có trên khối thật)." };
      cp[i] = j; co[i] = k;
    }
    var seen = {}, tw = 0;
    for (i = 0; i < 8; i++) { if (seen[cp[i]]) return { err: "Có 2 góc giống hệt nhau. Kiểm tra lại nhé." }; seen[cp[i]] = 1; tw += co[i]; }
    if (tw % 3) return { err: "Có một góc bị xoay lệch (khối thật không thể như vậy). Có thể tô nhầm 1 góc." };
    return { cp: cp, co: co, solved: cp.join("") === "01234567" && co.join("") === "00000000" };
  }
  function mul2(s, m) {
    var cp = [], co = [];
    for (var i = 0; i < 8; i++) { cp[i] = s.cp[m.cp[i]]; co[i] = (s.co[m.cp[i]] + m.co[i]) % 3; }
    return { cp: cp, co: co };
  }
  var T2 = null;
  function permIdx(cp) { // Lehmer code of the 8 corners
    var x = 0;
    for (var i = 0; i < 8; i++) { var s = 0; for (var j = i + 1; j < 8; j++) if (cp[j] < cp[i]) s++; x = x * (8 - i) + s; }
    return x;
  }
  function twistIdx(co) { var x = 0; for (var i = 0; i < 7; i++) x = x * 3 + co[i]; return x; }
  function tables2() {
    if (T2) return T2;
    // all 9 moves as cubie maps
    var moves = [];
    ["U", "R", "F"].forEach(function (f) {
      var m = MV2[f], m2 = mul2(m, m), m3 = mul2(m2, m);
      moves.push({ n: f, m: m }, { n: f + "2", m: m2 }, { n: f + "'", m: m3 });
    });
    function bfs(idx) {
      var dist = {}, start = { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0] }, q = [start], d = 0;
      dist[idx(start)] = 0;
      while (q.length) {
        var nq = [];
        d++;
        for (var a = 0; a < q.length; a++) for (var b = 0; b < moves.length; b++) {
          var n = mul2(q[a], moves[b].m), k = idx(n);
          if (dist[k] === undefined) { dist[k] = d; nq.push(n); }
        }
        q = nq;
      }
      return dist;
    }
    T2 = { moves: moves, pd: bfs(function (s) { return permIdx(s.cp); }), td: bfs(function (s) { return twistIdx(s.co); }) };
    return T2;
  }
  function solve2(st) {
    var T = tables2(), path = [];
    function h(s) { return Math.max(T.pd[permIdx(s.cp)], T.td[twistIdx(s.co)]); }
    function dfs(s, g, bound, last) {
      var f = g + h(s);
      if (f > bound) return false;
      if (f === g && permIdx(s.cp) === 0 && twistIdx(s.co) === 0) return true;
      for (var i = 0; i < T.moves.length; i++) {
        var face = T.moves[i].n.charAt(0);
        if (face === last) continue;
        path.push(T.moves[i].n);
        if (dfs(mul2(s, T.moves[i].m), g + 1, bound, face)) return true;
        path.pop();
      }
      return false;
    }
    for (var b = h(st); b <= 14; b++) { path = []; if (dfs(st, 0, b, "")) return path.join(" "); }
    return null;
  }

  // ------------------------------------------------------------ 3×3 two-phase solver (worker or page)
  var W = null, ready = false, waiting = [], busy = null;
  function inlineSolver(cb) {
    if (root.Cube && root.Cube.initSolver) { cb(); return; }
    var n = 0;
    ["cube.js", "solve.js"].forEach(function (f) { // scripts added this way run in order
      var s = document.createElement("script");
      s.src = f; s.async = false;
      s.onload = function () { if (++n === 2) cb(); };
      document.head.appendChild(s);
    });
  }
  function warm() {
    if (W || ready) return;
    try {
      W = new Worker("solver-worker.js");
      W.onmessage = function (e) {
        var d = e.data;
        if (d.cmd === "init") { ready = true; var w = waiting; waiting = []; w.forEach(function (f) { f(); }); }
        if (d.cmd === "solve" && busy) { var b = busy; busy = null; b(d.algorithm); }
      };
      W.onerror = function () { W = null; ready = false; fallback(); };
      W.postMessage({ cmd: "init" });
    } catch (e) { W = null; fallback(); }
  }
  var fb = false;
  function fallback() {
    if (fb) return;
    fb = true;
    inlineSolver(function () {
      setTimeout(function () {
        root.Cube.initSolver(); ready = true;
        var w = waiting; waiting = []; w.forEach(function (f) { f(); });
      }, 30);
    });
  }
  function solve3(str, cb) {
    var run = function () {
      if (W && !fb) { busy = cb; W.postMessage({ cmd: "solve", cube: str }); }
      else setTimeout(function () { var c = root.Cube.fromString(str); cb(c.solve()); }, 20);
    };
    warm();
    if (ready) run(); else waiting.push(run);
  }

  // Public: cols (solver order), N (2 or 3), cb({err} | {moves: "R U ...", solved})
  function solve(cols, N, cb) {
    if (N === 2) {
      var r2 = check2(cols);
      if (r2.err) { cb({ err: r2.err }); return; }
      if (r2.solved) { cb({ moves: "", solved: true }); return; }
      setTimeout(function () { var m = solve2({ cp: r2.cp, co: r2.co }); cb(m === null ? { err: "Không tìm được lời giải. Kiểm tra lại màu nhé." } : { moves: m }); }, 20);
      return;
    }
    var r3 = check3(cols);
    if (r3.err) { cb({ err: r3.err }); return; }
    if (r3.solved) { cb({ moves: "", solved: true }); return; }
    solve3(r3.str, function (alg) {
      if (typeof alg !== "string") cb({ err: "Không tìm được lời giải. Kiểm tra lại màu nhé." });
      else cb({ moves: alg.trim() });
    });
  }

  var api = { FACES: FACES, FNAME: FNAME, CNAME: CNAME, spot: spot, fromStickers: fromStickers, toStickers: toStickers,
    check3: check3, check2: check2, solve2: solve2, solve: solve, warm: warm };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RSOLVE = api;
})(this);
