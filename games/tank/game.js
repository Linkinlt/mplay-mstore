/* Xe tăng — a tank battle for TV remotes (Mplay mini game).
 * Plain ES5 + 2D canvas so old TV / projector WebViews run it.
 * Field: 26×26 cells (a tile = 2×2 cells, a tank = 1 tile). 100 generated levels.
 * Online: the host runs the game; the guest sends its keys and draws what the host sends. */
(function () {
  "use strict";
  var $ = MP.$;
  var W = 26, LEVELS = 100, ENEMIES = 20;
  var EMPTY = 0, BRICK = 1, STEEL = 2, WATER = 3, TREE = 4, BASE = 9;
  var DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0]; // 0 up, 1 right, 2 down, 3 left
  // Enemy kinds: basic, fast, power (fast shells), armour (4 hits).
  var KIND = [
    { hp: 1, spd: 3.2, bs: 13, pts: 100, name: "Thường" },
    { hp: 1, spd: 6.4, bs: 13, pts: 200, name: "Nhanh" },
    { hp: 1, spd: 4.2, bs: 22, pts: 300, name: "Đạn mạnh" },
    { hp: 4, spd: 3.2, bs: 15, pts: 400, name: "Bọc thép" },
  ];
  // Items: star, helmet, clock, shovel, grenade, extra life, special shells.
  var ITEM_ICON = ["⭐", "🛡", "⏰", "🧱", "💣", "❤", "🚀"];
  var ITEM_NAME = ["Nâng cấp", "Khiên", "Đóng băng địch", "Tường thép", "Nổ hết địch", "Thêm mạng", "+2 đạn đặc biệt"];
  var BASE_X = 12, BASE_Y = 24;
  var FORT = [[11, 23], [12, 23], [13, 23], [14, 23], [11, 24], [14, 24], [11, 25], [14, 25]];
  var SPAWN_E = [[0, 0], [12, 0], [24, 0]];
  var SPAWN_P = [[8, 24], [16, 24], [4, 24], [20, 24]];
  var NP = 4; // up to 4 players (online)

  var store = MP.store;
  var COLOR_NAME = ["vàng", "xanh lá", "xanh dương", "tím"], COLOR_HEX = ["#f2c230", "#47c26a", "#4aa3ff", "#e46ae8"];
  var maxLv = Math.max(1, Math.min(LEVELS, +store.get("tank_maxlv", 1) || 1));

  // ------------------------------------------------------------------ sounds (Web Audio via the shared engine)
  var SFX_GAP = { shoot: 0.07, brick: 0.06, steel: 0.08, hit: 0.08, boom: 0.1 }, sfxLast = {};
  function sfx(n) {
    var s = MP.snd;
    if (!s || !s.ctx || s.sfxLevel === 0) return;
    var now = Date.now() / 1000;
    if (SFX_GAP[n] && sfxLast[n] && now - sfxLast[n] < SFX_GAP[n]) return;
    sfxLast[n] = now;
    try {
      var S = s.sfx;
      if (n === "shoot") s.tone(S, 520, 0, 0.08, 0.12, "square");
      else if (n === "special") { s.tone(S, 180, 0, 0.25, 0.25, "sawtooth"); s.noiseHit(0, 0.5, 900, 1, 0.2); }
      else if (n === "brick") s.noiseHit(0, 0.45, 1800, 1.2, 0.07);
      else if (n === "steel") s.tone(S, 1500, 0, 0.06, 0.1, "square");
      else if (n === "hit") s.tone(S, 900, 0, 0.07, 0.12, "triangle");
      else if (n === "boom") { s.noiseHit(0, 0.9, 420, 0.8, 0.35); s.tone(S, 90, 0, 0.3, 0.3, "sawtooth"); }
      else if (n === "bigboom") { s.noiseHit(0, 1, 260, 0.7, 0.7); s.tone(S, 60, 0, 0.6, 0.4, "sawtooth"); }
      else if (n === "item") [880, 1175, 1568].forEach(function (f, j) { s.tone(S, f, j * 0.06, 0.15, 0.15, "square"); });
      else if (n === "itemShow") s.tone(S, 1320, 0, 0.12, 0.1, "triangle");
      else MP.play(n);
    } catch (e) { /* sound is never essential */ }
  }

  // ------------------------------------------------------------------ level generation (seeded, mirrored)
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul ? Math.imul(t ^ (t >>> 15), t | 1) : (t ^ (t >>> 15)) * (t | 1);
      t ^= t + (Math.imul ? Math.imul(t ^ (t >>> 7), t | 61) : (t ^ (t >>> 7)) * (t | 61));
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function makeMap(lv) {
    var r = rng(lv * 7919 + 13), m = [], x, y, i;
    for (i = 0; i < W * W; i++) m.push(EMPTY);
    function set(cx, cy, v) {
      if (cx < 0 || cy < 0 || cx >= W || cy >= W) return;
      m[cy * W + cx] = v; m[cy * W + (W - 1 - cx)] = v; // mirror left-right
    }
    var steel = Math.min(0.3, 0.04 + lv * 0.0035), water = lv > 3 && lv % 3 !== 1 ? 0.08 + (lv % 5) * 0.01 : 0, tree = 0.06 + (lv % 4) * 0.03;
    function pick() {
      var q = r();
      if (q < steel) return STEEL;
      if (q < steel + water) return WATER;
      if (q < steel + water + tree) return TREE;
      return BRICK;
    }
    // Rectangles of tiles (some half-tile shapes), on the left half.
    var style = lv % 4, count = 9 + ((r() * 6) | 0) + Math.min(8, (lv / 12) | 0);
    for (var k = 0; k < count; k++) {
      var tw = style === 0 ? 1 : 1 + ((r() * 2) | 0), th = 1 + ((r() * (style === 1 ? 2 : 5)) | 0);
      if (style === 1) { var tmp = tw; tw = th; th = tmp; }
      var tx = (r() * 7) | 0, ty = 1 + ((r() * 11) | 0), v = pick(), half = v === BRICK && r() < 0.3 ? 1 + ((r() * 4) | 0) : 0;
      for (y = ty; y < ty + th && y < 13; y++) for (x = tx; x < tx + tw && x < 7; x++) {
        for (var sy = 0; sy < 2; sy++) for (var sx = 0; sx < 2; sx++) {
          if (half === 1 && sy === 1) continue;
          if (half === 2 && sy === 0) continue;
          if (half === 3 && sx === 1) continue;
          if (half === 4 && sx === 0) continue;
          set(x * 2 + sx, y * 2 + sy, v);
        }
      }
    }
    // Scattered single tiles.
    for (k = 0; k < 6 + (lv % 6); k++) {
      var sv = pick(), qx = (r() * 7) | 0, qy = 1 + ((r() * 11) | 0);
      set(qx * 2, qy * 2, sv); set(qx * 2 + 1, qy * 2, sv); set(qx * 2, qy * 2 + 1, sv); set(qx * 2 + 1, qy * 2 + 1, sv);
    }
    // Keep spawns, player starts and the base area clear.
    function clear(cx, cy, w, h) { for (var yy = cy; yy < cy + h; yy++) for (var xx = cx; xx < cx + w; xx++) if (xx >= 0 && yy >= 0 && xx < W && yy < W) m[yy * W + xx] = EMPTY; }
    SPAWN_E.forEach(function (p) { clear(p[0], p[1], 2, 2); });
    SPAWN_P.forEach(function (p) { clear(p[0], p[1] - 1, 2, 3); });
    clear(10, 21, 6, 5);
    // Every enemy spawn must reach the base area (bricks count as open: they can be shot).
    for (var guard = 0; guard < 60; guard++) {
      var reach = reachable(m), ok = true;
      SPAWN_E.forEach(function (p) { if (!reach[p[1] * W + p[0]]) ok = false; });
      if (ok) break;
      // Open the blockers next to the region the base can reach.
      for (i = 0; i < W * W; i++) {
        if (!reach[i]) continue;
        var cx = i % W, cy = (i / W) | 0;
        for (var d = 0; d < 4; d++) for (var a = -1; a <= 2; a++) for (var b = -1; b <= 2; b++) {
          var nx = cx + a + DX[d], ny = cy + b + DY[d];
          if (nx < 0 || ny < 0 || nx >= W || ny >= W) continue;
          var c = m[ny * W + nx];
          if ((c === STEEL || c === WATER) && r() < 0.5) set(nx < 13 ? nx : W - 1 - nx, ny, BRICK);
        }
      }
    }
    FORT.forEach(function (p) { m[p[1] * W + p[0]] = BRICK; });
    m[BASE_Y * W + BASE_X] = m[BASE_Y * W + BASE_X + 1] = m[(BASE_Y + 1) * W + BASE_X] = m[(BASE_Y + 1) * W + BASE_X + 1] = BASE;
    return m;
  }
  // Tank positions (top-left cell) reachable from the player start, walls of steel / water blocking.
  function reachable(m) {
    var seen = [], q = [], i;
    for (i = 0; i < W * W; i++) seen.push(false);
    function free(x, y) {
      if (x < 0 || y < 0 || x > W - 2 || y > W - 2) return false;
      for (var a = 0; a < 2; a++) for (var b = 0; b < 2; b++) { var c = m[(y + b) * W + x + a]; if (c === STEEL || c === WATER) return false; }
      return true;
    }
    var s = SPAWN_P[0];
    seen[s[1] * W + s[0]] = true; q.push(s[0], s[1]);
    while (q.length) {
      var x = q.shift(), y = q.shift();
      for (var d = 0; d < 4; d++) {
        var nx = x + DX[d], ny = y + DY[d];
        if (free(nx, ny) && !seen[ny * W + nx]) { seen[ny * W + nx] = true; q.push(nx, ny); }
      }
    }
    return seen;
  }

  // ------------------------------------------------------------------ game state (solo / host)
  var S = null;           // the running game (host or solo)
  var role = "solo";      // solo | host | guest
  var peerName = "";
  var names = {};          // online slot -> player name (slot 1 = host = P1)
  var mySlot = 1;          // which player this device drives
  function freshInp() { return { d: -1, f: false, sp: 0, spDone: 0 }; }
  var inp = { 1: freshInp(), 2: freshInp(), 3: freshInp(), 4: freshInp() };

  function newPlayer(n) { return { n: n, lives: 3, star: 0, sp: 1, score: 0, kills: [0, 0, 0, 0], tank: null, respawn: 0.4, out: false, on: true }; }
  // ons: which players take part, e.g. [true, true, false, false]
  function newRun(lv, ons) {
    ons = ons || [true, false, false, false];
    S = { lv: lv, players: [newPlayer(1), newPlayer(2), newPlayer(3), newPlayer(4)] };
    S.players.forEach(function (p, i) { p.on = !!ons[i]; p.out = !ons[i]; });
    S.two = ons.slice(1).some(function (x) { return x; });
    startLevel(lv);
  }
  function ons() { return S ? S.players.map(function (p) { return p.on; }) : [true, false, false, false]; }
  // A friend joins in the middle of a level: their tank appears at their start.
  function addPlayer(n) {
    if (!S) return;
    var p = newPlayer(n);
    p.sp = 3; p.respawn = 0.5;
    S.players[n - 1] = p;
    inp[n] = freshInp();
    S.two = true;
  }
  function removePlayer(n) {
    if (!S) return;
    var p = S.players[n - 1];
    if (p.tank) { p.tank.dead = true; S.tanks = S.tanks.filter(function (t) { return !t.dead; }); }
    p.on = false; p.out = true; p.tank = null;
    S.two = S.players.slice(1).some(function (q) { return q.on; });
  }
  function startLevel(lv) {
    S.lv = lv;
    S.map = makeMap(lv);
    S.mapVer = (S.mapVer || 0) + 1;
    S.baseAlive = true;
    S.phase = "intro"; S.pt = 1.8;
    S.toSpawn = ENEMIES; S.spawnT = 0.5; S.spawnIdx = 1;
    S.freeze = 0; S.shovel = 0;
    S.item = null; S.tanks = []; S.bullets = []; S.fx = []; S.nextId = 1;
    S.rewarded = false;
    S.players.forEach(function (p) {
      p.tank = null; p.respawn = 0.2; p.kills = [0, 0, 0, 0];
      if (p.on && !p.out) p.sp = Math.min(9, p.sp + 2);
    });
    for (var n = 1; n <= NP; n++) inp[n].spDone = inp[n].sp;
    if (lv > maxLv && role !== "guest") { maxLv = lv; store.set("tank_maxlv", lv); }
  }
  function cell(x, y) { return x < 0 || y < 0 || x >= W || y >= W ? STEEL : S.map[y * W + x]; }
  function setCell(x, y, v) { if (x >= 0 && y >= 0 && x < W && y < W && S.map[y * W + x] !== v) { S.map[y * W + x] = v; S.mapVer++; } }
  function blocksTank(c) { return c === BRICK || c === STEEL || c === WATER || c === BASE; }
  function hitMap(x, y) {
    if (x < 0 || y < 0 || x > W - 2 + 1e-6 || y > W - 2 + 1e-6) return true;
    var x0 = Math.floor(x + 1e-6), y0 = Math.floor(y + 1e-6), x1 = Math.ceil(x + 2 - 1e-6) - 1, y1 = Math.ceil(y + 2 - 1e-6) - 1;
    for (var cy = y0; cy <= y1; cy++) for (var cx = x0; cx <= x1; cx++) if (blocksTank(cell(cx, cy))) return true;
    return false;
  }
  function overlap(ax, ay, bx, by) { return ax < bx + 2 - 1e-6 && bx < ax + 2 - 1e-6 && ay < by + 2 - 1e-6 && by < ay + 2 - 1e-6; }
  function hitTank(t, x, y) {
    for (var i = 0; i < S.tanks.length; i++) {
      var o = S.tanks[i];
      if (o === t || o.dead) continue;
      if (overlap(x, y, o.x, o.y) && !overlap(t.x, t.y, o.x, o.y)) return true;
    }
    return false;
  }
  function makeTank(pl, kind, x, y) {
    var t = {
      id: S.nextId++, pl: pl, kind: kind, x: x, y: y, dir: pl ? 0 : 2, hp: pl ? 1 : KIND[kind].hp,
      shield: pl ? 3 : 0, bonus: false, spawn: 0.9, cool: 0, mov: 0, ai: 0, blocked: false,
    };
    S.tanks.push(t);
    S.fx.push({ k: "spawn", x: x + 1, y: y + 1, t: 0 });
    return t;
  }
  function speedOf(t) { return t.pl ? 5.2 : KIND[t.kind].spd * (1 + Math.min(0.25, S.lv * 0.003)); }
  function turn(t, d) {
    if (d === t.dir) return;
    if ((d & 1) !== (t.dir & 1)) {
      // Turning a corner snaps the tank onto the half-tile grid, so it fits through gaps.
      if (d & 1) { var ny = Math.round(t.y); if (!hitMap(t.x, ny) && !hitTank(t, t.x, ny)) t.y = ny; }
      else { var nx = Math.round(t.x); if (!hitMap(nx, t.y) && !hitTank(t, nx, t.y)) t.x = nx; }
    }
    t.dir = d;
  }
  function move(t, dist) {
    t.blocked = false;
    while (dist > 1e-6) {
      var st = Math.min(0.05, dist);
      dist -= st;
      var nx = t.x + DX[t.dir] * st, ny = t.y + DY[t.dir] * st;
      if (hitMap(nx, ny) || hitTank(t, nx, ny)) { t.blocked = true; return; }
      t.x = nx; t.y = ny;
      t.mov += st;
    }
  }
  function bulletsOf(t) { var n = 0; S.bullets.forEach(function (b) { if (b.owner === t.id && !b.sp) n++; }); return n; }
  function fire(t, special) {
    if (t.spawn > 0 || t.dead) return false;
    var p = t.pl ? S.players[t.pl - 1] : null;
    if (special) {
      if (!p || p.sp <= 0 || t.cool > 0) return false;
      p.sp--;
    } else {
      var maxB = p && p.star >= 2 ? 2 : 1;
      if (t.cool > 0 || bulletsOf(t) >= maxB) return false;
    }
    var spd = special ? 11 : p ? (p.star >= 1 ? 22 : 14) : KIND[t.kind].bs + Math.min(6, S.lv * 0.05);
    S.bullets.push({
      x: t.x + 1 + DX[t.dir] * 1.05, y: t.y + 1 + DY[t.dir] * 1.05, dir: t.dir, spd: spd,
      owner: t.id, pl: t.pl, power: p && p.star >= 3 ? 1 : 0, sp: special ? 1 : 0,
    });
    t.cool = special ? 0.5 : p ? 0.12 : 0.35;
    if (t.pl || Math.random() < 0.5) sfx(special ? "special" : "shoot");
    return true;
  }

  // Enemy brains: wander, lean toward the base and the players, shoot more on later levels.
  function enemyThink(t, dt) {
    var L = S.lv;
    t.ai -= dt;
    if (t.blocked || t.ai <= 0) {
      var smart = 0.25 + L * 0.005, d;
      if (Math.random() < smart) {
        var tx = BASE_X, ty = BASE_Y;
        var near = null, nd = 1e9;
        S.players.forEach(function (p) {
          if (p.tank && !p.tank.dead) { var dd = Math.abs(p.tank.x - t.x) + Math.abs(p.tank.y - t.y); if (dd < nd) { nd = dd; near = p.tank; } }
        });
        if (near && Math.random() < 0.55) { tx = near.x; ty = near.y; }
        var ex = tx - t.x, ey = ty - t.y;
        if (Math.abs(ex) > Math.abs(ey) ? Math.random() < 0.8 : Math.random() < 0.2) d = ex > 0 ? 1 : 3;
        else d = ey > 0 ? 2 : 0;
        if (t.blocked && d === t.dir) d = Math.random() < 0.5 ? (d + 1) % 4 : (d + 3) % 4;
      } else {
        var q = Math.random() * 8;
        d = q < 1 ? 0 : q < 4 ? 2 : q < 6 ? 1 : 3;
        if (t.blocked && d === t.dir) d = (d + 2) % 4;
      }
      turn(t, d);
      t.ai = 0.6 + Math.random() * (2.6 - Math.min(1.6, L * 0.016));
    }
    // Shoot: more often when lined up with a player or the base.
    var rate = 0.7 + L * 0.014;
    var lined = false;
    S.players.forEach(function (p) {
      var o = p.tank;
      if (!o || o.dead) return;
      if (Math.abs(o.x - t.x) < 1 && ((t.dir === 0 && o.y < t.y) || (t.dir === 2 && o.y > t.y))) lined = true;
      if (Math.abs(o.y - t.y) < 1 && ((t.dir === 1 && o.x > t.x) || (t.dir === 3 && o.x < t.x))) lined = true;
    });
    if (Math.abs(t.x - BASE_X) < 1 && t.dir === 2) lined = true;
    if (Math.random() < (lined ? rate * 3 : rate) * dt) fire(t, false);
  }

  function dropItem() {
    var k = Math.random() < 0.18 ? 6 : (Math.random() * 6) | 0;
    for (var tries = 0; tries < 60; tries++) {
      var x = 1 + ((Math.random() * 23) | 0), y = 2 + ((Math.random() * 18) | 0);
      if (!hitMap(x, y)) { S.item = { k: k, x: x, y: y, t: 18 }; sfx("itemShow"); return; }
    }
    S.item = { k: k, x: 6, y: 12, t: 18 };
  }
  function killTank(t, byPlayer, big) {
    t.dead = true;
    S.fx.push({ k: big ? "big" : "ex", x: t.x + 1, y: t.y + 1, t: 0 });
    if (t.pl) {
      var p = S.players[t.pl - 1];
      p.tank = null; p.star = 0;
      p.lives--;
      if (p.lives <= 0) { p.lives = 0; p.out = true; } else p.respawn = 1.2;
      sfx("bigboom");
    } else {
      sfx("boom");
      if (byPlayer) {
        var pp = S.players[byPlayer - 1];
        pp.score += KIND[t.kind].pts; pp.kills[t.kind]++;
        S.fx.push({ k: "pts", x: t.x + 1, y: t.y + 1, t: 0, v: KIND[t.kind].pts });
      }
    }
  }
  function damage(t, n, byPlayer) {
    if (t.dead || t.spawn > 0) return;
    if (t.pl && t.shield > 0) return;
    if (!t.pl && t.bonus) { t.bonus = false; dropItem(); }
    t.hp -= n;
    if (t.hp <= 0) killTank(t, byPlayer, !!t.pl);
    else sfx("hit");
  }
  function explode(bx, by) {
    var R = 2.6;
    for (var cy = Math.floor(by - R); cy <= Math.ceil(by + R); cy++) for (var cx = Math.floor(bx - R); cx <= Math.ceil(bx + R); cx++) {
      var dx = cx + 0.5 - bx, dy = cy + 0.5 - by;
      if (dx * dx + dy * dy > R * R) continue;
      var c = cell(cx, cy);
      if (c === BRICK || c === STEEL || c === TREE) setCell(cx, cy, EMPTY);
    }
    S.tanks.forEach(function (t) {
      if (t.pl || t.dead) return;
      var dx = t.x + 1 - bx, dy = t.y + 1 - by;
      if (dx * dx + dy * dy <= (R + 1.2) * (R + 1.2)) damage(t, 2, null);
    });
    S.fx.push({ k: "big", x: bx, y: by, t: 0, r: R });
    sfx("bigboom");
  }
  // A shell reaching walls: returns true when it stops.
  function shellHitsMap(b) {
    var c1x, c1y, c2x, c2y;
    if (b.dir === 0 || b.dir === 2) {
      var ly = b.y + (b.dir === 2 ? 0.25 : -0.25), row = Math.floor(ly), a = Math.round(b.x) - 1;
      c1x = a; c2x = a + 1; c1y = c2y = row;
    } else {
      var lx = b.x + (b.dir === 1 ? 0.25 : -0.25), col = Math.floor(lx), aa = Math.round(b.y) - 1;
      c1y = aa; c2y = aa + 1; c1x = c2x = col;
    }
    if (b.x < 0 || b.y < 0 || b.x > W || b.y > W) {
      if (b.sp) explode(Math.max(0, Math.min(W, b.x)), Math.max(0, Math.min(W, b.y)));
      else S.fx.push({ k: "spark", x: Math.max(0.3, Math.min(W - 0.3, b.x)), y: Math.max(0.3, Math.min(W - 0.3, b.y)), t: 0 });
      return true;
    }
    var hit = false, steelHit = false;
    [[c1x, c1y], [c2x, c2y]].forEach(function (p) {
      var c = cell(p[0], p[1]);
      if (c === BRICK || c === STEEL || c === BASE) hit = true;
      if (c === STEEL) steelHit = true;
    });
    if (!hit) return false;
    if (b.sp) { explode(b.x, b.y); return true; }
    [[c1x, c1y], [c2x, c2y]].forEach(function (p) {
      var c = cell(p[0], p[1]);
      if (c === BRICK) setCell(p[0], p[1], EMPTY);
      else if (c === STEEL && b.power) setCell(p[0], p[1], EMPTY);
      else if (c === BASE && !b.pl) baseHit(); // your own shells can't break the star
    });
    sfx(steelHit && !b.power ? "steel" : "brick");
    S.fx.push({ k: "spark", x: b.x, y: b.y, t: 0 });
    return true;
  }
  function baseHit() {
    if (!S.baseAlive) return;
    S.baseAlive = false;
    S.fx.push({ k: "big", x: BASE_X + 1, y: BASE_Y + 1, t: 0 });
    sfx("bigboom");
  }
  function fortTo(v) { FORT.forEach(function (p) { setCell(p[0], p[1], v); }); }

  function step(dt) {
    var i;
    S.fx.forEach(function (f) { f.t += dt; });
    S.fx = S.fx.filter(function (f) { return f.t < (f.k === "pts" ? 1 : f.k === "big" ? 0.7 : f.k === "spawn" ? 0.9 : 0.35); });
    if (S.phase === "intro") { S.pt -= dt; if (S.pt <= 0) S.phase = "play"; return; }
    if (S.phase === "clear" || S.phase === "over") {
      S.pt -= dt;
      if (S.pt <= 0 && !S.ended) { S.ended = true; endOfPhase(); }
      return;
    }
    // Timers.
    if (S.freeze > 0) S.freeze -= dt;
    if (S.shovel > 0) { S.shovel -= dt; if (S.shovel <= 0) fortTo(BRICK); }
    if (S.item) { S.item.t -= dt; if (S.item.t <= 0) S.item = null; }
    // Spawning.
    var alive = S.tanks.filter(function (t) { return !t.pl && !t.dead; }).length;
    var humans = S.players.filter(function (p) { return p.on; }).length;
    var maxField = Math.min(9, 4 + ((S.lv / 30) | 0) + Math.round((humans - 1) * 1.5));
    S.spawnT -= dt;
    if (S.toSpawn > 0 && alive < maxField && S.spawnT <= 0) {
      var sp = SPAWN_E[S.spawnIdx % 3];
      S.spawnIdx++;
      if (!S.tanks.some(function (t) { return !t.dead && overlap(t.x, t.y, sp[0], sp[1]); })) {
        var L = S.lv, w = [Math.max(5, 60 - L * 0.6), 10 + L * 0.25, 5 + L * 0.3, 2 + L * 0.35];
        var tot = w[0] + w[1] + w[2] + w[3], q = Math.random() * tot, kind = 0;
        while (q > w[kind]) { q -= w[kind]; kind++; }
        var t = makeTank(0, Math.min(3, kind), sp[0], sp[1]);
        var nth = ENEMIES - S.toSpawn + 1;
        t.bonus = nth === 4 || nth === 11 || nth === 18 || (L > 40 && nth === 15);
        S.toSpawn--;
      }
      S.spawnT = Math.max(0.9, 3.2 - S.lv * 0.025);
    }
    // Players (re)appear.
    S.players.forEach(function (p) {
      if (!p.on || p.out || p.tank) return;
      p.respawn -= dt;
      if (p.respawn > 0) return;
      var sp2 = SPAWN_P[p.n - 1];
      if (S.tanks.some(function (t) { return !t.dead && overlap(t.x, t.y, sp2[0], sp2[1]); })) return;
      p.tank = makeTank(p.n, 0, sp2[0], sp2[1]);
      p.tank.shield = 3.5;
    });
    // Tanks.
    S.tanks.forEach(function (t) {
      if (t.dead) return;
      if (t.cool > 0) t.cool -= dt;
      if (t.spawn > 0) { t.spawn -= dt; return; }
      if (t.shield > 0) t.shield -= dt;
      if (t.pl) {
        var k = inp[t.pl];
        if (k.d >= 0) { turn(t, k.d); move(t, speedOf(t) * dt); }
        if (k.f) fire(t, false);
        if (k.sp !== k.spDone) { k.spDone = k.sp; fire(t, true); }
        if (S.item && overlap(t.x, t.y, S.item.x, S.item.y)) takeItem(t.pl, S.item.k);
      } else if (S.freeze <= 0) {
        enemyThink(t, dt);
        move(t, speedOf(t) * dt);
      }
    });
    // Shells, in small steps.
    var keep = [];
    for (i = 0; i < S.bullets.length; i++) {
      var b = S.bullets[i], dist = b.spd * dt, gone = false;
      while (dist > 0 && !gone) {
        var st = Math.min(0.25, dist);
        dist -= st;
        b.x += DX[b.dir] * st; b.y += DY[b.dir] * st;
        if (shellHitsMap(b)) { gone = true; break; }
        for (var j = 0; j < S.tanks.length; j++) {
          var t2 = S.tanks[j];
          if (t2.dead || t2.id === b.owner) continue;
          if (b.x < t2.x - 0.15 || b.x > t2.x + 2.15 || b.y < t2.y - 0.15 || b.y > t2.y + 2.15) continue;
          if (b.pl && t2.pl) continue;           // no friendly fire between players
          if (!b.pl && !t2.pl) continue;         // enemies don't hurt each other
          if (t2.spawn > 0) continue;
          if (b.sp) explode(b.x, b.y);
          else damage(t2, 1, b.pl || null);
          gone = true;
          break;
        }
      }
      if (!gone) keep.push(b);
    }
    // Shells meeting shells cancel out (player vs enemy).
    for (i = 0; i < keep.length; i++) for (var k2 = i + 1; k2 < keep.length; k2++) {
      var a = keep[i], c = keep[k2];
      if (!a || !c || !!a.pl === !!c.pl) continue;
      if (Math.abs(a.x - c.x) < 0.6 && Math.abs(a.y - c.y) < 0.6) { if (!a.sp) keep[i] = null; if (!c.sp) keep[k2] = null; }
    }
    S.bullets = keep.filter(function (b) { return b; });
    S.tanks = S.tanks.filter(function (t) { return !t.dead; });
    // Win / lose.
    if (!S.baseAlive || S.players.every(function (p) { return !p.on || p.out; })) {
      S.phase = "over"; S.pt = 3; S.ended = false;
      payScore("Điểm bàn " + S.lv);
      sfx("lose");
      return;
    }
    if (S.toSpawn === 0 && !S.tanks.some(function (t) { return !t.pl; })) {
      S.phase = "clear"; S.pt = 4.5; S.ended = false;
      reward(S.lv);
    }
  }
  function takeItem(pl, k) {
    var p = S.players[pl - 1], t = p.tank;
    S.item = null;
    p.score += 500;
    sfx("item");
    S.fx.push({ k: "pts", x: t.x + 1, y: t.y + 1, t: 0, v: 500 });
    if (k === 0) p.star = Math.min(3, p.star + 1);
    if (k === 1) t.shield = 12;
    if (k === 2) S.freeze = 9;
    if (k === 3) { S.shovel = 16; fortTo(STEEL); }
    if (k === 4) S.tanks.forEach(function (o) { if (!o.pl && !o.dead && o.spawn <= 0) killTank(o, null, false); });
    if (k === 5) p.lives++;
    if (k === 6) p.sp = Math.min(9, p.sp + 2);
    S.toast = "P" + pl + ": " + ITEM_ICON[k] + " " + ITEM_NAME[k];
  }
  // Coins = points: every point this device's players score becomes 1 xu (paid at the end of each level, on a loss or when quitting).
  function localScore() {
    if (!S) return 0;
    if (role === "host") return S.players[0].score;
    return S.players.reduce(function (a, p) { return a + (p.on || p.score ? p.score : 0); }, 0);
  }
  function payScore(why) {
    if (!S || role === "guest") return;
    var sc = localScore(), d = sc - (S.paid || 0);
    if (d > 0) { S.paid = sc; MP.coins.add(d, why); }
  }
  function reward(lv) {
    if (S.rewarded) return;
    S.rewarded = true;
    payScore("Điểm bàn " + lv);
    sfx("win");
    var best = +store.get("tank_best", 0) || 0, sc = S.players[0].score;
    if (sc > best) store.set("tank_best", sc);
  }
  function endOfPhase() {
    if (S.phase === "clear") {
      if (S.lv >= LEVELS) {
        MP.dialog("🏆 Phá đảo!", "Bạn đã qua hết " + LEVELS + " bàn!\nĐiểm: " + S.players[0].score, [["Chơi lại từ bàn 1", function () { startLevel(1); }], ["☰ Menu", quitToHome]]);
        return;
      }
      startLevel(S.lv + 1);
      return;
    }
    // Game over: the host chooses.
    MP.dialog("💥 Thua rồi", (S.baseAlive ? "Hết xe tăng." : "Ngôi sao vàng đã bị phá.") + "\nBàn " + S.lv + " · Điểm: " + S.players[0].score, [
      ["🔁 Chơi lại bàn " + S.lv, function () { newRun(S.lv, ons()); }],
      ["☰ Menu", quitToHome],
    ]);
  }

  // ------------------------------------------------------------------ online
  var lastSnap = 0, lastMapSent = -1, guestView = null, prevView = null, guestT = 0, guestRewarded = {}, guestPaid = 0;
  // a guest earns xu for the points of its own tank
  function payGuest() {
    var me = guestView && guestView.players && guestView.players[mySlot - 1];
    if (!me) return;
    if (me.score < guestPaid) guestPaid = 0; // the host restarted from scratch
    var d = me.score - guestPaid;
    if (d > 0) { guestPaid = me.score; MP.coins.add(d, "Điểm bàn " + guestView.lv); }
  }
  function snapshot(full) {
    var o = {
      op: "s", lv: S.lv, ph: S.phase, pt: +S.pt.toFixed(2), left: S.toSpawn + S.tanks.filter(function (t) { return !t.pl; }).length,
      fr: S.freeze > 0 ? 1 : 0, base: S.baseAlive ? 1 : 0, two: S.two ? 1 : 0,
      t: S.tanks.map(function (t) {
        return [t.id, t.pl, t.kind, Math.round(t.x * 20), Math.round(t.y * 20), t.dir, t.hp, (t.shield > 0 ? 1 : 0) | (t.bonus ? 2 : 0) | (t.spawn > 0 ? 4 : 0), Math.round(t.mov * 4) % 8];
      }),
      b: S.bullets.map(function (b) { return [Math.round(b.x * 20), Math.round(b.y * 20), b.dir, b.sp]; }),
      it: S.item ? [S.item.k, S.item.x, S.item.y, Math.round(S.item.t)] : 0,
      fx: S.fx.map(function (f) { return [f.k, Math.round(f.x * 10), Math.round(f.y * 10), Math.round(f.t * 100), f.v || 0]; }),
      p: S.players.map(function (p) { return [p.lives, p.star, p.sp, p.score, p.out ? 1 : 0, p.on ? 1 : 0, p.kills.join(",")]; }),
    };
    if (S.toast) { o.toast = S.toast; }
    if (full || S.mapVer !== lastMapSent) { o.m = S.map.join(""); lastMapSent = S.mapVer; }
    return o;
  }
  function viewFromSnap(d, old) {
    var v = {
      lv: d.lv, phase: d.ph, pt: d.pt, left: d.left, freeze: d.fr, baseAlive: !!d.base, two: !!d.two,
      map: d.m ? d.m.split("").map(Number) : old ? old.map : null,
      tanks: d.t.map(function (a) { return { id: a[0], pl: a[1], kind: a[2], x: a[3] / 20, y: a[4] / 20, dir: a[5], hp: a[6], shield: a[7] & 1 ? 1 : 0, bonus: !!(a[7] & 2), spawn: a[7] & 4 ? 1 : 0, mov: a[8] / 4 }; }),
      bullets: d.b.map(function (a) { return { x: a[0] / 20, y: a[1] / 20, dir: a[2], sp: a[3] }; }),
      item: d.it ? { k: d.it[0], x: d.it[1], y: d.it[2], t: d.it[3] } : null,
      fx: d.fx.map(function (a) { return { k: a[0], x: a[1] / 10, y: a[2] / 10, t: a[3] / 100, v: a[4] }; }),
      players: d.p.map(function (a, i) { return { n: i + 1, lives: a[0], star: a[1], sp: a[2], score: a[3], out: !!a[4], on: !!a[5], kills: String(a[6]).split(",").map(Number) }; }),
    };
    return v;
  }
  function sendInput() {
    if (role !== "guest") return;
    var k = inp[1];
    MP.net.send({ op: "in", d: k.d, f: k.f ? 1 : 0, sp: k.sp });
  }
  function setupNet() {
    var net = MP.net;
    net.on("created", function (d) {
      if (net.quietCreate) { net.quietCreate = false; if (S && role === "solo") role = "host"; return; }
      MP.closeDialog();
      role = "host";
      newRun(maxLv);
      startGameScreen();
      MP.toast("🚪 Đã mở phòng " + d.room + " · chơi trước, có bạn vào sẽ được hỏi", 3500);
    });
    net.on("knock", function (d) {
      MP.play("knock");
      MP.dialog("Có người muốn vào chơi cùng", (d.name || "Người chơi") + " muốn vào phòng.\nCho vào thì xe của bạn ấy xuất hiện ngay ở bàn này.", [
        ["Cho vào", function () { net.send({ op: "knock_reply", accept: true }); }],
        ["Không", function () { net.send({ op: "knock_reply", accept: false }); }],
      ]);
    });
    net.on("knock_cancel", function () { MP.closeDialog(); });
    // Up to 4 players: the relay sends "welcome" to the one who came in and "joined" to the others.
    net.on("welcome", function (d) {
      names = d.names || {};
      mySlot = d.slot || 2;
      peerName = names["1"] || "Chủ phòng";
      MP.closeDialog();
      MP.play("knock");
      role = "guest"; guestPaid = 0;
      S = null; guestView = null; prevView = null;
      inp[1] = freshInp();
      startGameScreen();
      MP.toast("👥 Vào phòng của " + peerName + " · bạn là xe " + COLOR_NAME[mySlot - 1] + " (P" + mySlot + ")", 3500);
    });
    net.on("joined", function (d) {
      names = d.names || names;
      MP.play("knock");
      if (role === "guest") { MP.toast("👋 " + d.name + " vào chơi (P" + d.slot + ")", 2500); return; }
      MP.closeDialog();
      role = "host";
      if (!S) { newRun(maxLv); startGameScreen(); }
      addPlayer(d.slot);
      lastMapSent = -1;
      if (MP.current !== "game") startGameScreen();
      MP.toast("👥 " + d.name + " vào chơi · xe " + COLOR_NAME[d.slot - 1] + " (P" + d.slot + ")", 3000);
    });
    // Older relay (2-player rooms): treat the guest as P2.
    net.on("start", function (d) {
      if (net.host) { names = { "1": MP.name, "2": d.peer || "Bạn chơi" }; net.handlers.joined({ slot: 2, name: d.peer || "Bạn chơi", names: names }); }
      else net.handlers.welcome({ slot: 2, names: { "1": d.peer || "Chủ phòng", "2": MP.name } });
    });
    net.on("in", function (d) {
      if (role !== "host") return;
      var n = +d.from || 2;
      if (n < 2 || n > NP) return;
      var k = inp[n];
      k.d = +d.d; k.f = !!d.f;
      if (d.sp !== k.sp) k.sp = d.sp;
    });
    net.on("s", function (d) {
      if (role !== "guest") return;
      prevView = guestView;
      guestView = viewFromSnap(d, guestView);
      guestT = Date.now();
      if (d.toast) MP.toast(d.toast, 1800);
      if (guestView.phase === "clear" && !guestRewarded[guestView.lv]) {
        guestRewarded[guestView.lv] = true;
        payGuest(false);
        sfx("win");
      }
      if (guestView.phase === "over") payGuest(false);
    });
    net.on("snd", function (d) { if (role === "guest") sfx(d.n); });
    net.on("peer_left", function (d) {
      if (d.names) names = d.names;
      if (role === "host" && S) {
        removePlayer(d.slot || 2);
        MP.toast("👋 " + (d.name || "Bạn chơi") + " đã rời phòng", 3000);
      } else if (role === "guest" && !d.host && d.slot) {
        MP.toast("👋 " + (d.name || "Một người") + " đã rời phòng", 2500);
      } else if (role === "guest") {
        role = "solo";
        MP.dialog("Chủ phòng đã rời", "Ván chơi chung kết thúc.", [["OK", quitToHome]]);
      }
    });
    net.on("closed", function (wasIn) {
      if (role === "guest") { role = "solo"; MP.dialog("Mất kết nối", "Không còn kết nối tới phòng.", [["OK", quitToHome]]); }
      else if (role === "host") role = "solo";
    });
  }
  // Host: the guest also hears the important sounds.
  var sfxLocal = sfx;
  sfx = function (n) {
    sfxLocal(n);
    if (role === "host" && MP.net.room && S && S.two && (n === "boom" || n === "bigboom" || n === "item" || n === "brick" || n === "special" || n === "win" || n === "lose" || n === "itemShow")) {
      MP.net.send({ op: "snd", n: n });
    }
  };

  // ------------------------------------------------------------------ drawing
  var cv = $("cv"), ctx = cv.getContext("2d"), U = 20, OX = 0, OY = 0, dpr = 1, CW = 0, CH = 0;
  // Phone held sideways: field in the middle, pad on the left, info + fire buttons on the right.
  var SIDE = 0;
  function isTouch() { return /(^| )touch( |$)/.test(document.body.className); }
  function isTouchL() { return isTouch() && window.innerWidth > window.innerHeight; }
  function isTouchP() { return isTouch() && window.innerWidth <= window.innerHeight; }
  function resize() {
    var tl = isTouchL(), tp = isTouchP();
    document.body.className = document.body.className.replace(/ ?touch[LP]/g, "") + (tl ? " touchL" : "") + (tp ? " touchP" : "");
    var wrap = $("boardWrap"), w = wrap.clientWidth, h = wrap.clientHeight;
    if (!w || !h) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    CW = w; CH = h;
    cv.style.width = w + "px"; cv.style.height = h + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    var size = Math.min(w, h) - 8;
    if (tl) size = Math.min(h - 6, w - 2 * Math.max(150, w * 0.2));
    var topH = tp ? 60 + (lastPH = $("panel").offsetHeight) : 0;
    if (tp) size = Math.min(w - 8, h - topH - 3 * 64 - 20);
    U = Math.floor(size / W * 4) / 4;
    OX = Math.round((w - U * W) / 2); OY = tp ? topH : Math.round((h - U * W) / 2);
    SIDE = OX;
    $("panel").style.width = tl ? Math.max(120, SIDE - 16) + "px" : "";
    placePad();
    lastPanel = 0;
  }
  var COL = {
    p1: ["#f2c230", "#a77f0c"], p2: ["#47c26a", "#22793c"], p3: ["#4aa3ff", "#245f99"], p4: ["#e46ae8", "#8a2f8f"],
    e: [["#c9c9d1", "#77778a"], ["#9fd3ff", "#4c7aa3"], ["#ffb0c8", "#a5566e"], ["#d8d8d8", "#6b6b6b"]],
    armor: ["#ffffff", "#e6c35c", "#7fd38b", "#b8b8c8"],
  };
  // ---- pictures (Gemini art). Every draw falls back to the old shapes until its picture is loaded.
  var IMG = {}, PICS = ["p1", "p2", "p3", "p4", "p1b", "p1c", "e0", "e1", "e2", "e3", "e3d", "base", "base_x", "shell", "rocket", "shield", "portal",
    "i0", "i1", "i2", "i3", "i4", "i5", "i6", "t_brick", "t_steel", "t_water", "t_bush", "g_grass", "g_sand", "g_snow", "g_night",
    "fx_hit", "fx_boom", "fx_blast", "fx_frost", "fx_flash", "fx_spark"];
  PICS.forEach(function (n) { var im = new Image(); im.onload = function () { mapKey = ""; }; im.src = "img/" + n + ".webp"; IMG[n] = im; });
  function pic(n) { var im = IMG[n]; return im && im.complete && im.naturalWidth ? im : null; }
  var GROUNDS = ["g_grass", "g_sand", "g_snow", "g_night"];
  // The still part of the field (ground, bricks, steel, water) is drawn once into its own canvas and redrawn only when it changes.
  var mapCv = document.createElement("canvas"), treeCv = document.createElement("canvas"), mapKey = "";
  function tileQuarter(c, im, cx, cy, x, y) {
    var hw = im.width / 2, hh = im.height / 2;
    c.drawImage(im, (cx & 1) * hw, (cy & 1) * hh, hw, hh, x, y, U, U);
  }
  function buildMap(v) {
    var key = U + "|" + dpr + "|" + v.lv + "|" + v.map.join("");
    if (key === mapKey) return;
    mapKey = key;
    var S2 = Math.round(U * W * dpr);
    [mapCv, treeCv].forEach(function (cv2) { cv2.width = S2; cv2.height = S2; });
    var c = mapCv.getContext("2d"), tc = treeCv.getContext("2d"), x, y, k, g = pic(GROUNDS[(v.lv - 1) % 4]);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); tc.setTransform(dpr, 0, 0, dpr, 0, 0);
    var ox = OX, oy = OY; OX = 0; OY = 0; // the shape helpers draw at OX/OY offsets
    var ctxSave = ctx; ctx = c;
    if (g) {
      var gs = U * 13;
      for (y = 0; y < 2; y++) for (x = 0; x < 2; x++) c.drawImage(g, x * gs, y * gs, gs, gs);
      c.fillStyle = GROUNDS[(v.lv - 1) % 4] === "g_night" ? "rgba(90,110,160,.12)" : "rgba(10,10,30,.22)"; c.fillRect(0, 0, U * W, U * W);
    } else { c.fillStyle = "#151520"; c.fillRect(0, 0, U * W, U * W); }
    var pb = pic("t_brick"), ps = pic("t_steel"), pw = pic("t_water"), pt = pic("t_bush");
    c.fillStyle = "rgba(0,0,0,.32)"; // drop shadows so the walls stand up from the ground
    for (y = 0; y < W; y++) for (x = 0; x < W; x++) { k = v.map[y * W + x]; if (k === BRICK || k === STEEL) c.fillRect(x * U + U * 0.18, y * U + U * 0.22, U, U); }
    for (y = 0; y < W; y++) for (x = 0; x < W; x++) {
      k = v.map[y * W + x];
      if (k === BRICK) { if (pb) tileQuarter(c, pb, x, y, x * U, y * U); else drawBrick(x * U, y * U); }
      else if (k === STEEL) { if (ps) tileQuarter(c, ps, x, y, x * U, y * U); else drawSteel(x * U, y * U); }
      else if (k === WATER) { if (pw) tileQuarter(c, pw, x, y, x * U, y * U); else drawWater(x * U, y * U, 0); }
      else if (k === TREE) { if (pt) { ctx = tc; tc.drawImage(pt, x * U - U * 0.12, y * U - U * 0.12, U * 1.24, U * 1.24); ctx = c; } else { ctx = tc; drawTree(x * U, y * U); ctx = c; } }
    }
    // a soft shadow under bricks and steel so the walls look raised
    ctx = ctxSave; OX = ox; OY = oy;
  }
  function spr(im, cx, cy, size, rot, alpha) {
    var r = Math.min(size / im.width, size / im.height), w = im.width * r, h = im.height * r;
    ctx.save(); if (alpha != null) ctx.globalAlpha = alpha; ctx.translate(cx, cy); if (rot) ctx.rotate(rot);
    ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
  function drawBrick(x, y) {
    ctx.fillStyle = "#a4461f";
    ctx.fillRect(x, y, U, U);
    ctx.fillStyle = "#d77b48";
    var h = U / 2;
    ctx.fillRect(x + 0.5, y + 0.5, U - 1.5, h - 1.5);
    ctx.fillRect(x + 0.5, y + h + 0.5, U * 0.45, h - 1.5);
    ctx.fillRect(x + U * 0.55, y + h + 0.5, U * 0.45 - 1, h - 1.5);
  }
  function drawSteel(x, y) {
    ctx.fillStyle = "#7d8592"; ctx.fillRect(x, y, U, U);
    ctx.fillStyle = "#d9dee6"; ctx.fillRect(x + U * 0.2, y + U * 0.2, U * 0.6, U * 0.6);
    ctx.fillStyle = "#aab2be"; ctx.fillRect(x + U * 0.3, y + U * 0.3, U * 0.4, U * 0.4);
  }
  function drawWater(x, y, t) {
    ctx.fillStyle = "#1c4fd0"; ctx.fillRect(x, y, U, U);
    ctx.fillStyle = "#5c8cff";
    var o = (Math.floor(t * 2) % 2) * U * 0.25;
    ctx.fillRect(x + o, y + U * 0.25, U * 0.4, U * 0.12);
    ctx.fillRect(x + U * 0.5 - o, y + U * 0.65, U * 0.4, U * 0.12);
  }
  function drawTree(x, y) {
    ctx.fillStyle = "rgba(34,120,40,.92)";
    ctx.beginPath(); ctx.arc(x + U * 0.5, y + U * 0.5, U * 0.62, 0, 6.3); ctx.fill();
    ctx.fillStyle = "rgba(90,190,70,.9)";
    ctx.beginPath(); ctx.arc(x + U * 0.38, y + U * 0.4, U * 0.28, 0, 6.3); ctx.fill();
  }
  function drawBase(alive) {
    var x = OX + BASE_X * U, y = OY + BASE_Y * U, s = U * 2, bp = pic(alive ? "base" : "base_x");
    if (bp) { spr(bp, x + U, y + U, s * 1.04); return; }
    ctx.fillStyle = alive ? "#2a2238" : "#333";
    ctx.fillRect(x, y, s, s);
    var cx = x + s / 2, cy = y + s / 2 + U * 0.05, R = s * 0.44, r = R * 0.42;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R;
      if (i === 0) ctx.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
      else ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = alive ? "#ffd54a" : "#6b5d3a";
    ctx.fill();
    ctx.strokeStyle = alive ? "#b8860b" : "#444"; ctx.lineWidth = Math.max(1, U * 0.12); ctx.stroke();
    if (!alive) { ctx.strokeStyle = "#e33"; ctx.lineWidth = U * 0.25; ctx.beginPath(); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + s - 4, y + s - 4); ctx.moveTo(x + s - 4, y + 4); ctx.lineTo(x + 4, y + s - 4); ctx.stroke(); }
  }
  function drawTank(t, now, v) {
    var x = OX + t.x * U, y = OY + t.y * U, s = 2 * U;
    if (t.spawn && pic("portal")) { spr(pic("portal"), x + U, y + U, s * (0.8 + 0.25 * Math.sin(now / 120)), now / 300, 0.95); return; }
    var tp = null;
    if (t.pl) {
      var st = v && v.players && v.players[t.pl - 1] ? v.players[t.pl - 1].star : 0;
      tp = pic(t.pl === 1 && st >= 3 ? "p1c" : t.pl === 1 && st >= 2 ? "p1b" : "p" + t.pl) || pic("p" + t.pl);
    } else tp = pic(t.kind === 3 && t.hp <= 2 ? "e3d" : "e" + t.kind);
    if (tp && !t.spawn) {
      if (t.bonus) { // bonus tank: pulsing red glow
        var gl = ctx.createRadialGradient(x + U, y + U, U * 0.3, x + U, y + U, U * 1.4), a = (now / 160 | 0) % 2 ? 0.75 : 0.35;
        gl.addColorStop(0, "rgba(255,60,60," + a + ")"); gl.addColorStop(1, "rgba(255,60,60,0)"); ctx.fillStyle = gl; ctx.fillRect(x - U * 0.4, y - U * 0.4, U * 2.8, U * 2.8);
      }
      if (t.pl && st > 0 && t.pl !== 1) { ctx.fillStyle = "rgba(255,215,64,.35)"; ctx.beginPath(); ctx.arc(x + U, y + U, U * 1.1, 0, 6.3); ctx.fill(); }
      var bob = t.mov ? Math.sin(t.mov * 18) * U * 0.03 : 0;
      ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.arc(x + U + U * 0.12, y + U + U * 0.16, U * 0.95, 0, 6.3); ctx.fill();
      spr(tp, x + U, y + U + bob, s * 1.08, t.dir * Math.PI / 2);
      if (t.pl) {
        ctx.fillStyle = COL["p" + t.pl][0]; ctx.strokeStyle = "#1b1433"; ctx.lineWidth = Math.max(1, U * 0.08);
        ctx.font = "900 " + Math.round(U * 0.62) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.strokeText("P" + t.pl, x + U, y - U * 0.25); ctx.fillText("P" + t.pl, x + U, y - U * 0.25);
      }
      if (t.shield) spr(pic("shield") || tp, x + U, y + U, s * 1.35, now / 900, 0.6 + 0.3 * Math.sin(now / 90));
      return;
    }
    if (t.spawn) {
      // Sparkle while appearing.
      var k = (now / 80) % 4 | 0, rr = U * (0.4 + 0.2 * k);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(1, U * 0.15);
      ctx.beginPath();
      ctx.moveTo(x + U - rr, y + U); ctx.lineTo(x + U + rr, y + U); ctx.moveTo(x + U, y + U - rr); ctx.lineTo(x + U, y + U + rr);
      ctx.stroke();
      return;
    }
    var c;
    if (t.pl) c = COL["p" + t.pl];
    else if (t.bonus && (now / 160 | 0) % 2) c = ["#ff4a4a", "#8a1f1f"];
    else if (t.kind === 3) c = [COL.armor[Math.max(0, Math.min(3, 4 - t.hp))], "#5d5d6b"];
    else c = COL.e[t.kind];
    ctx.save();
    ctx.translate(x + U, y + U);
    ctx.rotate(t.dir * Math.PI / 2);
    var h = U; // half size
    // Tracks with moving treads.
    ctx.fillStyle = "#2b2b33";
    ctx.fillRect(-h, -h * 0.92, h * 0.5, h * 1.84);
    ctx.fillRect(h * 0.5, -h * 0.92, h * 0.5, h * 1.84);
    ctx.fillStyle = c[1];
    var off = ((t.mov || 0) * 2) % 1;
    for (var i = -2; i < 3; i++) {
      var ty = (i + off) * h * 0.4 - h * 0.06;
      if (ty < -h * 0.92 || ty > h * 0.8) continue;
      ctx.fillRect(-h * 0.95, ty, h * 0.4, h * 0.12);
      ctx.fillRect(h * 0.55, ty, h * 0.4, h * 0.12);
    }
    // Hull, turret, gun.
    ctx.fillStyle = c[0];
    ctx.fillRect(-h * 0.55, -h * 0.7, h * 1.1, h * 1.45);
    ctx.fillStyle = c[1];
    ctx.fillRect(-h * 0.12, -h * 1.02, h * 0.24, h * 0.9);
    ctx.beginPath(); ctx.arc(0, h * 0.05, h * 0.38, 0, 6.3); ctx.fill();
    ctx.fillStyle = c[0];
    ctx.beginPath(); ctx.arc(0, h * 0.05, h * 0.24, 0, 6.3); ctx.fill();
    if (t.pl) { // a small badge so the two players are easy to tell apart
      ctx.fillStyle = "#1b1433"; ctx.font = "bold " + Math.round(h * 0.42) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.rotate(-t.dir * Math.PI / 2);
      ctx.fillText(t.pl, 0, h * 0.04);
    }
    ctx.restore();
    if (t.shield) {
      ctx.strokeStyle = (now / 90 | 0) % 2 ? "rgba(120,220,255,.95)" : "rgba(255,255,255,.7)";
      ctx.lineWidth = Math.max(1.5, U * 0.14);
      ctx.beginPath(); ctx.arc(x + U, y + U, U * 1.18, 0, 6.3); ctx.stroke();
    }
  }
  function drawBullet(b) {
    var x = OX + b.x * U, y = OY + b.y * U, bi = pic(b.sp ? "rocket" : "shell");
    if (bi) { spr(bi, x, y, U * (b.sp ? 1.5 : 1.05), b.dir * Math.PI / 2); return; }
    if (b.sp) {
      ctx.fillStyle = "#ff7a00"; ctx.beginPath(); ctx.arc(x, y, U * 0.42, 0, 6.3); ctx.fill();
      ctx.fillStyle = "#ffe08a"; ctx.beginPath(); ctx.arc(x, y, U * 0.2, 0, 6.3); ctx.fill();
      return;
    }
    ctx.fillStyle = "#fff";
    var w = U * 0.3, l = U * 0.45;
    if (b.dir & 1) ctx.fillRect(x - l / 2, y - w / 2, l, w);
    else ctx.fillRect(x - w / 2, y - l / 2, w, l);
  }
  function drawFx(f) {
    var x = OX + f.x * U, y = OY + f.y * U;
    if (f.k === "pts") {
      ctx.fillStyle = "#fff"; ctx.font = "bold " + Math.round(U * 0.9) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(f.v, x, y - f.t * U);
      return;
    }
    if (f.k === "spawn") return;
    var fp = pic(f.k === "big" ? (f.r && f.r > 2 ? "fx_blast" : "fx_boom") : "fx_hit");
    if (fp) {
      var lf = f.k === "big" ? 0.7 : f.k === "spark" ? 0.2 : 0.35, kk = Math.min(1, f.t / lf);
      var sz = (f.k === "big" ? (f.r ? f.r * 2.2 : 4) : f.k === "spark" ? 1.2 : 2.4) * U * (0.55 + kk * 0.6);
      ctx.save(); ctx.globalCompositeOperation = "lighter"; spr(fp, x, y, sz, (f.x * 7 + f.y * 3) % 6, kk < 0.6 ? 1 : (1 - kk) / 0.4); ctx.restore();
      return;
    }
    var big = f.k === "big", life = big ? 0.7 : f.k === "spark" ? 0.2 : 0.35, k = Math.min(1, f.t / life);
    var R = (big ? (f.r ? f.r * 1.1 : 2) : f.k === "spark" ? 0.6 : 1.3) * U * (0.4 + k * 0.8);
    ctx.globalAlpha = 1 - k * 0.8;
    ctx.fillStyle = "#ff5a1f"; ctx.beginPath(); ctx.arc(x, y, R, 0, 6.3); ctx.fill();
    ctx.fillStyle = "#ffd54a"; ctx.beginPath(); ctx.arc(x, y, R * 0.6, 0, 6.3); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, y, R * 0.25, 0, 6.3); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function render() {
    var v = currentView();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0b0b12"; ctx.fillRect(0, 0, CW, CH);
    if (!v || !v.map) {
      ctx.fillStyle = "#fff"; ctx.font = "20px sans-serif"; ctx.textAlign = "center"; ctx.fillText("Đang kết nối…", CW / 2, CH / 2);
      return;
    }
    var now = Date.now(), t = now / 1000, x, y, c;
    buildMap(v);
    ctx.drawImage(mapCv, OX, OY, U * W, U * W);
    if (pic("t_water")) { // a moving glint over the water
      ctx.fillStyle = "rgba(255,255,255," + (0.06 + 0.05 * Math.sin(t * 2)) + ")";
      for (y = 0; y < W; y++) for (x = 0; x < W; x++) if (v.map[y * W + x] === WATER && ((x + y + Math.floor(t * 2)) % 4 === 0)) ctx.fillRect(OX + x * U, OY + y * U, U, U);
    }
    drawBase(v.baseAlive);
    if (v.item && (v.item.t > 4 || (now / 150 | 0) % 2)) {
      var ix = OX + v.item.x * U, iy = OY + v.item.y * U;
      var ip = pic("i" + v.item.k);
      if (ip) {
        var gl2 = ctx.createRadialGradient(ix + U, iy + U, U * 0.2, ix + U, iy + U, U * 1.3);
        gl2.addColorStop(0, "rgba(255,240,150,.85)"); gl2.addColorStop(1, "rgba(255,240,150,0)"); ctx.fillStyle = gl2; ctx.fillRect(ix - U * 0.3, iy - U * 0.3, U * 2.6, U * 2.6);
        spr(ip, ix + U, iy + U + Math.sin(now / 200) * U * 0.1, U * 1.9);
      } else {
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(ix, iy, 2 * U, 2 * U);
      ctx.strokeStyle = "#ffd54a"; ctx.lineWidth = 2; ctx.strokeRect(ix + 1, iy + 1, 2 * U - 2, 2 * U - 2);
      ctx.font = Math.round(U * 1.3) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#fff";
      ctx.fillText(ITEM_ICON[v.item.k], ix + U, iy + U * 1.05);
      }
    }
    v.tanks.forEach(function (tk) { drawTank(tk, now, v); });
    v.bullets.forEach(drawBullet);
    ctx.drawImage(treeCv, OX, OY, U * W, U * W);
    v.fx.forEach(drawFx);
    ctx.strokeStyle = "#3a3450"; ctx.lineWidth = 2; ctx.strokeRect(OX - 1, OY - 1, U * W + 2, U * W + 2);
    if (v.freeze) {
      ctx.fillStyle = "rgba(120,200,255,.1)"; ctx.fillRect(OX, OY, U * W, U * W);
      if (pic("fx_frost")) v.tanks.forEach(function (tk) { if (!tk.pl && !tk.spawn) spr(pic("fx_frost"), OX + tk.x * U + U, OY + tk.y * U + U, U * 1.6, 0, 0.55); });
    }
    // Banners.
    var msg = "", sub = "";
    if (v.phase === "intro") { msg = "BÀN " + v.lv; sub = "Bảo vệ ngôi sao vàng!"; }
    if (v.phase === "clear") {
      msg = "QUA BÀN " + v.lv + "!";
      sub = v.players.filter(function (p) { return p.on; }).map(function (p) {
        return "P" + p.n + ": " + p.kills.reduce(function (a, b) { return a + b; }, 0) + " xe · " + p.score + " điểm";
      }).join("   ") + "   · 1 điểm = 1 xu";
    }
    if (v.phase === "over") { msg = "THUA RỒI"; sub = v.baseAlive ? "Hết xe tăng" : "Ngôi sao vàng bị phá"; }
    if (msg) {
      ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(OX, OY + U * 10, U * W, U * 6);
      ctx.fillStyle = v.phase === "over" ? "#ff6b6b" : "#ffd54a";
      ctx.font = "800 " + Math.round(U * 2.4) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(msg, OX + U * W / 2, OY + U * 12.3);
      ctx.fillStyle = "#fff"; ctx.font = Math.round(U * 0.95) + "px sans-serif";
      ctx.fillText(sub, OX + U * W / 2, OY + U * 14.6);
    }
  }
  // What to draw: the live game (solo / host) or the host's last pictures (guest), smoothed.
  function currentView() {
    if (role !== "guest") {
      if (!S) return null;
      return {
        lv: S.lv, phase: S.phase, pt: S.pt, left: S.toSpawn + S.tanks.filter(function (t) { return !t.pl; }).length,
        freeze: S.freeze > 0, baseAlive: S.baseAlive, two: S.two, map: S.map,
        tanks: S.tanks.map(function (t) { return { id: t.id, pl: t.pl, kind: t.kind, x: t.x, y: t.y, dir: t.dir, hp: t.hp, shield: t.shield > 0, bonus: t.bonus, spawn: t.spawn > 0, mov: t.mov }; }),
        bullets: S.bullets, item: S.item, fx: S.fx, players: S.players,
      };
    }
    if (!guestView) return null;
    if (!prevView) return guestView;
    var k = Math.min(1, (Date.now() - guestT) / 50), byId = {};
    prevView.tanks.forEach(function (t) { byId[t.id] = t; });
    var v = {}, key;
    for (key in guestView) if (guestView.hasOwnProperty(key)) v[key] = guestView[key];
    v.tanks = guestView.tanks.map(function (t) {
      var o = byId[t.id];
      if (!o || Math.abs(o.x - t.x) + Math.abs(o.y - t.y) > 3) return t;
      var c = {}, kk;
      for (kk in t) if (t.hasOwnProperty(kk)) c[kk] = t[kk];
      c.x = o.x + (t.x - o.x) * k; c.y = o.y + (t.y - o.y) * k;
      return c;
    });
    var dtb = Math.min(0.06, (Date.now() - guestT) / 1000);
    v.bullets = guestView.bullets.map(function (b) { return { x: b.x + DX[b.dir] * 14 * dtb, y: b.y + DY[b.dir] * 14 * dtb, dir: b.dir, sp: b.sp }; });
    return v;
  }
  var lastPanel = 0, lastPH = 0;
  function updatePanel() {
    var v = currentView();
    if (!v) return;
    $("lvLbl").textContent = "Bàn " + v.lv + " / " + LEVELS;
    var icons = "";
    for (var i = 0; i < v.left; i++) icons += "▪";
    $("enemyIcons").innerHTML = "Địch còn " + v.left + " <span>" + icons + "</span>";
    var compact = isTouch();
    function pl(p, name, col) {
      if (!p || !p.on) return "";
      if (compact) return '<span style="color:' + col + '">■</span> <b>' + MP.esc(name.split(" ")[0]) + "</b> " + (p.out ? "hết mạng" : "❤" + p.lives + " ⭐" + p.star + " 🚀" + p.sp) + (S && S.two || role === "guest" ? " · " : "<br>Điểm ") + "<b>" + p.score + "</b>";
      return '<span style="color:' + col + '">■</span> <b>' + MP.esc(name) + "</b>" + (p.out ? " · <i>hết mạng</i>" : "") +
        "<br>❤ " + p.lives + " · ⭐ " + p.star + " · 🚀 " + p.sp + "<br>Điểm: <b>" + p.score + "</b>";
    }
    for (var n = 1; n <= NP; n++) {
      var el = $("p" + n + "Lbl"), p = v.players[n - 1];
      var nm = n === 1 && role !== "guest" ? MP.name || "Bạn" : names[String(n)] || (n === mySlot && role === "guest" ? MP.name : "Người chơi");
      if (role === "guest" && n === mySlot) nm += " (bạn)";
      el.innerHTML = pl(p, "P" + n + " " + nm, COLOR_HEX[n - 1]);
      el.style.display = p && p.on ? "" : "none";
    }
    $("hint").innerHTML = "◀▲▶▼ đi · OK bắn (giữ để bắn liên tục)<br>Menu: bắn 🚀 đạn đặc biệt (nổ phá cả tường thép)<br>Back: tạm dừng" +
      (role === "host" && S && MP.net.room && S.players.filter(function (q) { return q.on; }).length < NP ? "<br>🚪 Phòng " + MP.net.room + " đang mở · tối đa 4 người" : "");
    if (isTouchP() && $("panel").offsetHeight !== lastPH) resize();
  }

  // ------------------------------------------------------------------ main loop
  var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame || function (f) { return setTimeout(f, 16); };
  var lastT = 0, acc = 0;
  function frame() {
    raf(frame);
    if (MP.current !== "game") { lastT = 0; return; }
    var now = Date.now();
    var dt = lastT ? Math.min(0.1, (now - lastT) / 1000) : 0;
    lastT = now;
    var paused = MP.dialogOpen() && !(role === "host" && S && S.two);
    if (S && role !== "guest" && !paused) {
      acc += dt;
      while (acc >= 1 / 60) { step(1 / 60); acc -= 1 / 60; }
      if (S.toast) { MP.toast(S.toast, 1800); if (role !== "host" || !S.two) S.toast = null; }
      if (role === "host" && S.two && now - lastSnap > 50) {
        lastSnap = now;
        MP.net.send(snapshot(false));
        S.toast = null;
      }
    }
    render();
    if (now - lastPanel > 250) { lastPanel = now; updatePanel(); }
  }

  // ------------------------------------------------------------------ input
  var held = [];               // arrow directions held, latest last
  function curDir() { return held.length ? held[held.length - 1] : -1; }
  function setInput() {
    var k = inp[1];
    k.d = curDir();
    sendInput();
  }
  function playing() { return MP.current === "game" && !MP.dialogOpen() && (role === "guest" ? !!guestView : !!S); }
  var KEYDIR = { ArrowUp: 0, Up: 0, ArrowRight: 1, Right: 1, ArrowDown: 2, Down: 2, ArrowLeft: 3, Left: 3 };
  var CODEDIR = { 38: 0, 39: 1, 40: 2, 37: 3 };
  function keyDir(e) { var d = KEYDIR[e.key]; if (d === undefined) d = CODEDIR[e.keyCode]; return d === undefined ? -1 : d; }
  function isOk(e) { return e.key === "Enter" || e.keyCode === 13 || e.keyCode === 23 || e.key === " "; }
  function isSpecial(e) { return e.keyCode === 112 || e.key === "F1" || e.key === "ContextMenu" || e.keyCode === 93 || e.key === "m" || e.key === "M" || e.key === "x" || e.key === "X"; }
  function special() { inp[1].sp++; sendInput(); }
  window.addEventListener("keydown", function (e) {
    if (!playing()) return;
    var d = keyDir(e);
    if (d >= 0) {
      e.preventDefault(); e.stopPropagation();
      if (held.indexOf(d) < 0) { held.push(d); setInput(); }
      return;
    }
    if (isOk(e)) {
      e.preventDefault(); e.stopPropagation();
      if (!inp[1].f) { inp[1].f = true; sendInput(); }
      return;
    }
    if (isSpecial(e)) {
      e.preventDefault(); e.stopPropagation();
      if (!e.repeat) special();
    }
  }, true);
  window.addEventListener("keyup", function (e) {
    var d = keyDir(e);
    if (d >= 0) { var i = held.indexOf(d); if (i >= 0) { held.splice(i, 1); setInput(); } return; }
    if (isOk(e) && inp[1].f) { inp[1].f = false; sendInput(); }
  }, true);
  window.addEventListener("blur", releaseAll);
  function releaseAll() { held = []; inp[1].f = false; inp[1].d = -1; sendInput(); }
  // The app's Menu key arrives as F1 (handled above while playing); elsewhere it stays Back.
  MP.onMenuKey = function () { if (playing()) { special(); return true; } return false; };
  // Guest: resend keys now and then, in case a message got lost on the way.
  setInterval(function () { if (role === "guest" && MP.current === "game") sendInput(); }, 700);

  // Touch pad (phones).
  function placePad() {
    var pad = $("pad"), w = CW, h = CH, s = Math.max(52, Math.min(70, Math.min(w, h) * 0.13));
    var ks = pad.querySelectorAll(".k");
    var bx = 14, by = h - s * 3 - 14;
    if (isTouchL()) { s = Math.max(44, Math.min(72, SIDE / 3.3, h * 0.19)); bx = Math.max(6, (SIDE - s * 3) / 2); by = h - s * 3 - 12; }
    if (isTouchP()) {
      var below = h - (OY + U * W);
      s = Math.max(46, Math.min(74, below / 3.2, w / 6.5));
      bx = 12; by = OY + U * W + Math.max(6, (below - s * 3) / 2);
      SIDE = (w - s * 2.3 - 24) / 2 > 0 ? s * 2.6 : SIDE;
    }
    Array.prototype.forEach.call(ks, function (k) {
      if (k.getAttribute("data-p")) return;
      k.style.width = k.style.height = (k.getAttribute("data-f") ? s * 1.3 : s) + "px";
      k.style.lineHeight = (k.getAttribute("data-f") ? s * 1.3 : s) - 4 + "px";
      k.style.fontSize = Math.round((k.getAttribute("data-f") ? s * 1.3 : s) * 0.42) + "px";
    });
    var pos = { 0: [bx + s, by], 3: [bx, by + s], 1: [bx + s * 2, by + s], 2: [bx + s, by + s * 2] };
    Array.prototype.forEach.call(ks, function (k) {
      var d = k.getAttribute("data-d");
      if (d !== null) { k.style.left = pos[d][0] + "px"; k.style.top = pos[d][1] + "px"; }
      else if (k.getAttribute("data-f")) { k.style.left = (w - s * 1.3 - Math.max(10, (SIDE - s * 2.3) / 2)) + "px"; k.style.top = (h - s * 1.3 - 14) + "px"; }
      else if (k.getAttribute("data-s")) { k.style.left = (w - s * 2.3 - Math.max(14, (SIDE - s * 2.3) / 2)) + "px"; k.style.top = (h - s * 2.3 - 16) + "px"; }
      else if (k.getAttribute("data-p")) { k.style.left = "10px"; k.style.top = "10px"; }
    });
  }
  function padSetup() {
    var pad = $("pad");
    function on(e) {
      var t = e.target;
      if (!t.className || String(t.className).indexOf("k") < 0) return;
      e.preventDefault();
      document.body.className += document.body.className.indexOf("touch") < 0 ? " touch" : "";
      t.className += " on";
      var d = t.getAttribute("data-d");
      if (d !== null) { held = [+d]; setInput(); }
      else if (t.getAttribute("data-f")) { inp[1].f = true; sendInput(); }
      else if (t.getAttribute("data-s")) special();
      else if (t.getAttribute("data-p")) window.mplayBack();
    }
    function off(e) {
      var t = e.target;
      if (!t.className || String(t.className).indexOf("k") < 0) return;
      t.className = t.className.replace(/ on/g, "");
      var d = t.getAttribute("data-d");
      if (d !== null) { held = []; setInput(); }
      else if (t.getAttribute("data-f")) { inp[1].f = false; sendInput(); }
    }
    if (window.PointerEvent) {
      pad.addEventListener("pointerdown", on); pad.addEventListener("pointerup", off); pad.addEventListener("pointercancel", off); pad.addEventListener("pointerleave", off, true);
    } else {
      pad.addEventListener("touchstart", on); pad.addEventListener("touchend", off); pad.addEventListener("touchcancel", off);
    }
  }
  if ("ontouchstart" in window && !MP.param("tv")) document.body.className += " touch";

  // ------------------------------------------------------------------ screens & menus
  function startGameScreen() {
    held = []; inp[1].f = false; inp[1].d = -1;
    MP.show("game");
    resize();
    updatePanel();
  }
  function soloStart(lv) {
    role = MP.net.room && MP.net.host ? "host" : "solo";
    newRun(lv);
    startGameScreen();
    // Like the other games: a room opens quietly, so a friend can join.
    if (!MP.net.room) MP.net.autoHost();
  }
  function quitToHome() {
    MP.closeDialog();
    if (role !== "guest") payScore("Điểm bàn " + (S ? S.lv : ""));
    else payGuest(true);
    if (role === "guest" || (role === "host" && S && S.two)) MP.net.leave();
    role = "solo"; S = null; guestView = null;
    refreshHome();
    MP.show("home");
  }
  function pauseMenu() {
    if (role === "guest") {
      MP.dialog("Đang chơi trong phòng của " + peerName, "", [["▶ Chơi tiếp", null], ["💬 Nhắn tin", tankChat], ["🚪 Rời phòng", quitToHome]]);
      return;
    }
    var two = S && S.two, items = [["▶ Chơi tiếp", null]];
    if (MP.net.room) items.push(["💬 Nhắn tin", tankChat]);
    MP.dialog(two ? "Menu (game vẫn chạy)" : "⏸ Tạm dừng", "Bàn " + S.lv + " · Điểm " + S.players[0].score, items.concat([
      ["🔁 Chơi lại bàn này", function () { newRun(S.lv, ons()); }],
      ["📖 Cách chơi", help],
      ["🔊 Âm thanh", function () { MP.soundDialog(); }],
      ["☰ Về menu", quitToHome],
    ]));
  }
  var TANK_QUICK = ["Chào cả đội! 👋", "Bắn hay quá! 👍", "Giữ ngôi sao nhé! ⭐", "Đi trước đây, yểm trợ mình!", "Cứu mình với! 🆘", "Ui, trúng đạn rồi 😅", "Ván nữa không?", "GG, chơi hay!"];
  function tankChat() { MP.chatDialog(TANK_QUICK); }
  function help() {
    MP.dialog("📖 Cách chơi Xe tăng",
      "Diệt hết 20 xe địch để qua bàn. Đừng để địch bắn trúng ngôi sao vàng ở dưới.\n\n" +
      "Remote / tay cầm:\n• Mũi tên: đi\n• OK: bắn (giữ để bắn liên tục)\n• Menu (tay cầm: X / Y): bắn 🚀 đạn đặc biệt, nổ rộng, phá cả tường thép\n• Back: tạm dừng\n\n" +
      "Xe địch nhấp nháy đỏ: bắn trúng rơi ra đồ:\n⭐ nâng cấp súng (3 sao bắn vỡ thép) · 🛡 khiên · ⏰ đóng băng địch · 🧱 tường thép quanh sao · 💣 nổ hết địch · ❤ thêm mạng · 🚀 thêm đạn đặc biệt\n\n" +
      "Mỗi bàn được thêm 2 đạn đặc biệt. Điểm bạn ghi được đổi thành xu: 1 điểm = 1 xu.\n" +
      "Chơi nhiều người (tối đa 4): một người chơi, những người khác vào phòng từ máy khác. Mỗi người một màu xe: vàng, xanh lá, xanh dương, tím.", [["OK", null]]);
  }
  function refreshHome() {
    $("contBtn").textContent = "▶ Chơi tiếp (bàn " + maxLv + ")";
  }
  function buildLevels() {
    var html = "";
    for (var i = 1; i <= LEVELS; i++) html += '<div class="btn' + (i > maxLv ? " locked" : "") + '" data-act="pick" data-n="' + i + '">' + i + "</div>";
    $("levelGrid").innerHTML = html;
    var best = +store.get("tank_best", 0) || 0;
    $("levelsInfo").textContent = "Đã mở tới bàn " + maxLv + (best ? " · Điểm cao nhất: " + best : "") + ". Qua bàn mới mở bàn tiếp theo.";
    MP.show("levels");
    MP.setFocus(document.querySelector('#levelGrid .btn[data-n="' + maxLv + '"]'));
  }

  MP.onBack = function () {
    if (MP.current === "game") { pauseMenu(); return true; }
    if (MP.current === "levels" || MP.current === "online") { MP.show("home"); return true; }
    return false;
  };
  MP.onShow = function (id) { if (id === "game") resize(); if (id === "home") refreshHome(); };
  MP.songs({ game: "snd/tran.mp3" }); MP.song("game");
  window.addEventListener("resize", function () { if (MP.current === "game") resize(); });

  setupNet();
  padSetup();
  MP.init({
    game: "tank",
    actions: {
      cont: function () { soloStart(maxLv); },
      levels: buildLevels,
      pick: function (el) {
        var n = +el.getAttribute("data-n");
        if (n > maxLv) { MP.toast("🔒 Qua bàn " + (n - 1) + " để mở bàn " + n); return; }
        soloStart(n);
      },
      online: function () { MP.show("online"); MP.roomList("roomList", "roomInfo"); },
      create: function () { MP.net.send({ op: "create", name: MP.name }); },
      help: help,
      sound: function () { MP.soundDialog(); },
      home: function () { MP.show("home"); },
    },
  });
  refreshHome();
  if (MP.param("test")) window.TK = { S: function () { return S; }, step: step, startLevel: startLevel, makeMap: makeMap, newRun: newRun, role: function () { return role; }, inp: inp };
  raf(frame);
})();
