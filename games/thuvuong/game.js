/* Thú Vương Ký — turn-based tactics on a grid with beast taming (Mplay mini game). Plain ES5 + 2D canvas.
 * Screens: home → world map (chapters, hunting, camp) → story → battle → results.  Progress is saved
 * in the browser (3 slots + autosave). */
(function () {
  "use strict";
  var $ = MP.$, store = MP.store, SK = TV.SK, CLS = TV.CLS, ITEMS = TV.ITEMS, CH = TV.CH;
  var W = 14, H = 9, MAXLV = 60, DEPLOY = 6, BEAST_SLOTS = 3;
  var ELITE_CHANCE = 0.2; // a hard "Thú Chúa" boss joins a hunt now and then

  // ------------------------------------------------------------------ save data
  var S = null;
  function newSave() {
    return { v: 1, ch: 0, gold: 150, items: { potion: 4, ether: 1 }, gear: {}, units: [unitRec("phong", 1), unitRec("vy", 1)], tower: 0, time: 0, seen: {} };
  }
  var uidSeq = 1;
  function unitRec(cls, lv) { return { id: "u" + Date.now().toString(36) + (uidSeq++), cls: cls, lv: lv, exp: 0, wpn: 0, arm: 0, rest: false }; }
  function slotKey(n) { return "tvk_save_" + n; }
  function saveTo(n) {
    S.at = Date.now();
    try { store.set(slotKey(n), JSON.stringify(S)); store.set("tvk_last", n); return true; } catch (e) { return false; }
  }
  function loadFrom(n) {
    try { var d = JSON.parse(store.get(slotKey(n), "")); if (d && d.v) { S = d; S.items = S.items || {}; S.gear = S.gear || {}; return true; } } catch (e) { /* empty slot */ }
    return false;
  }
  function slotInfo(n) {
    try {
      var d = JSON.parse(store.get(slotKey(n), ""));
      if (!d || !d.v) return null;
      var hero = d.units.filter(function (u) { return u.cls === "phong"; })[0];
      var dt = new Date(d.at || 0);
      return (d.ch >= CH.length ? "Đã phá đảo P2" : d.ch >= TV.PART1 ? "P2 · Chương " + (d.ch + 1 - TV.PART1) : "Chương " + (d.ch + 1)) + " · Phong Lv " + (hero ? hero.lv : 1) + " · " + dt.getDate() + "/" + (dt.getMonth() + 1) + " " + dt.getHours() + ":" + ("0" + dt.getMinutes()).slice(-2);
    } catch (e) { return null; }
  }
  function autosave() { saveTo(0); }

  // ------------------------------------------------------------------ stats
  function tierOf(lv) { return lv >= 35 ? 3 : lv >= 20 ? 2 : lv >= 10 ? 1 : 0; }
  function titleOf(cls, lv) {
    var c = CLS[cls], t = c.name;
    if (c.titles) c.titles.forEach(function (q) { if (lv >= q[0]) t = q[1]; });
    return t;
  }
  // hp, mp, atk, def, mag, res, spd
  function stats(cls, lv, wpn, arm, boss, gear, elite) {
    var c = CLS[cls], out = [];
    for (var i = 0; i < 7; i++) out.push(Math.floor(c.base[i] + c.grow[i] * (lv - 1)));
    var tb = c.titles ? 1 + tierOf(lv) * 0.05 : 1;
    for (i = 0; i < 7; i++) out[i] = Math.round(out[i] * tb);
    out[2] += (wpn || 0) * 3; out[4] += (wpn || 0) * (c.base[4] >= 10 ? 3 : 1);
    out[3] += (arm || 0) * 2; out[5] += (arm || 0) * 2; out[0] += (arm || 0) * 6;
    if (boss) { out[0] = Math.round(out[0] * 1.3); }
    if (elite) { out[0] = Math.round(out[0] * 1.9); out[2] = Math.round(out[2] * 1.2); out[4] = Math.round(out[4] * 1.2); out[3] = Math.round(out[3] * 1.15); }
    var gd = gear && TV.GEAR[gear];
    if (gd) for (i = 0; i < 7; i++) out[i] += gd.st[i];
    return out;
  }
  function skillsOf(cls, lv) {
    var c = CLS[cls], list = [];
    Object.keys(c.learn || {}).forEach(function (k) { if (lv >= +k) list.push(c.learn[k]); });
    return list;
  }
  function expNeed(lv) { return 100; }

  // ------------------------------------------------------------------ battle state
  var B = null; // current battle
  function tileAt(x, y) { return x < 0 || y < 0 || x >= W || y >= H ? "#" : B.map[y][x]; }
  function blocks(ch, fly) {
    if (ch === "#" || ch === "h" || ch === "r") return true;
    if ((ch === "~" || ch === "L") && !fly) return true;
    return false;
  }
  function costOf(ch, fly) { return ch === "T" && !fly ? 2 : 1; }
  function unitAt(x, y) { for (var i = 0; i < B.units.length; i++) { var u = B.units[i]; if (!u.ko && u.x === x && u.y === y) return u; } return null; }
  function mkUnit(cls, lv, side, opt) {
    opt = opt || {};
    var st = stats(cls, lv, opt.wpn, opt.arm, opt.boss, opt.gear, opt.elite), gd = opt.gear && TV.GEAR[opt.gear];
    return {
      cls: cls, lv: lv, side: side, name: (opt.elite ? "Thú Chúa " : "") + CLS[cls].name, elite: !!opt.elite, look: CLS[cls].look, beast: !!CLS[cls].beast, fly: !!CLS[cls].fly,
      boss: !!opt.boss, dark: !!opt.dark, rec: opt.rec || null,
      mhp: st[0], mmp: st[1], hp: st[0], mp: st[1], atk: st[2], def: st[3], mag: st[4], res: st[5], spd: st[6],
      mov: CLS[cls].mov + (gd && gd.mov ? gd.mov : 0), rng: CLS[cls].rng, skills: skillsOf(cls, lv), x: 0, y: 0, px: 0, py: 0,
      moved: false, acted: false, ko: false, buffA: 0, buffAT: 0, buffD: 0, buffDT: 0, stun: 0, expGain: 0, lvUps: 0,
    };
  }
  function nearestFree(x, y, fly) {
    var seen = {}, q = [[x, y]];
    while (q.length) {
      var p = q.shift(), k = p[0] + "," + p[1];
      if (seen[k]) continue;
      seen[k] = 1;
      if (p[0] >= 0 && p[1] >= 0 && p[0] < W && p[1] < H && !blocks(tileAt(p[0], p[1]), fly) && !unitAt(p[0], p[1])) return p;
      if (Object.keys(seen).length > 200) break;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = p[0] + d[0], ny = p[1] + d[1]; if (nx >= 0 && ny >= 0 && nx < W && ny < H) q.push([nx, ny]); });
    }
    return [x, y];
  }
  function place(u, x, y) { var p = nearestFree(x, y, u.fly); u.x = u.px = p[0]; u.y = u.py = p[1]; B.units.push(u); }

  // Party for a battle: all humans who joined + up to 3 active beasts, max 6.
  function deployList() {
    var hum = S.units.filter(function (u) { return !CLS[u.cls].beast; });
    var bst = S.units.filter(function (u) { return CLS[u.cls].beast && !u.rest; }).slice(0, BEAST_SLOTS);
    return hum.concat(bst).slice(0, DEPLOY);
  }
  // mode: {kind:"story", ch} | {kind:"hunt", region} | {kind:"tower", floor}
  function startBattle(mode) {
    var mapName, foes = [];
    if (mode.kind === "story") {
      var c = CH[mode.ch];
      mapName = c.map;
      foes = c.foes.map(function (f) { return { cls: f[0], lv: f[1], x: f[2], y: f[3], dark: (f[4] || "").indexOf("d") >= 0, boss: (f[4] || "").indexOf("b") >= 0 }; });
    } else if (mode.kind === "hunt") {
      var r = TV.HUNT[mode.region];
      mapName = r.map;
      var base = Math.max(CH[r.ch].lv, avgLv() - 1), n = 4 + ((Math.random() * 3) | 0);
      for (var i = 0; i < n; i++) foes.push({ cls: r.beasts[(Math.random() * r.beasts.length) | 0], lv: Math.max(1, base + ((Math.random() * 3) | 0) - 1), x: 9 + ((Math.random() * 5) | 0), y: (Math.random() * H) | 0, dark: Math.random() < 0.3 });
      if (mode.elite === undefined) mode.elite = Math.random() < ELITE_CHANCE;
      if (mode.elite) foes.push({ cls: r.beasts[(Math.random() * r.beasts.length) | 0], lv: base + 4, x: 12, y: 4, dark: true, boss: true, elite: true });
    } else {
      var maps = Object.keys(TV.MAPS), fl = mode.floor;
      mapName = maps[fl % maps.length];
      var pool = ["knight", "cultist", "golem", "wolf", "bear", "drake", "hawk", "boar", "slime"];
      var cnt = Math.min(8, 5 + ((fl / 5) | 0)), lvl = 24 + fl * 2;
      for (i = 0; i < cnt; i++) foes.push({ cls: pool[(Math.random() * pool.length) | 0], lv: lvl, x: 8 + ((Math.random() * 6) | 0), y: (Math.random() * H) | 0, dark: Math.random() < 0.5 });
      if (fl % 5 === 0) foes.push({ cls: ["garrot", "morvan", "zerath"][((fl / 5) | 0) % 3], lv: lvl + 2, x: 12, y: 4, boss: true });
      else {
        if (mode.elite === undefined) mode.elite = Math.random() < ELITE_CHANCE * 0.6;
        if (mode.elite) foes.push({ cls: ["bear", "drake", "wolf", "unicorn"][(Math.random() * 4) | 0], lv: lvl + 3, x: 12, y: 4, dark: true, boss: true, elite: true });
      }
    }
    B = { mode: mode, map: TV.MAPS[mapName], mapName: mapName, units: [], turn: 1, phase: "player", state: "select", cur: { x: 1, y: 4 }, auto: +store.get("tvk_auto", 0) === 1,
      fx: [], banner: "", bannerT: 0, busy: 0, sel: null, reach: null, targets: null, gold: 0, tamed: [], log: [], drops: [] };
    // party
    var starts = [];
    B.map.forEach(function (row, y) { for (var x = 0; x < W; x++) if (row[x] === "P") starts.push([x, y]); });
    deployList().forEach(function (rec, i) {
      var u = mkUnit(rec.cls, rec.lv, "p", { wpn: rec.wpn, arm: rec.arm, gear: rec.gear, rec: rec });
      var s = starts[i] || starts[0] || [1, 4];
      place(u, s[0], s[1]);
    });
    foes.forEach(function (f) { place(mkUnit(f.cls, f.lv, "e", { dark: f.dark, boss: f.boss, elite: f.elite }), f.x, f.y); });
    var hero = B.units.filter(function (u) { return u.cls === "phong"; })[0];
    if (hero) { B.cur.x = hero.x; B.cur.y = hero.y; }
    buildBoard();
    MP.show("game");
    resize();
    banner("Lượt 1 · Phe ta", "#7fd0ff");
    sfx("start");
    var el = B.units.filter(function (u) { return u.elite; })[0];
    if (el) {
      banner("⚠ THÚ CHÚA XUẤT HIỆN!", "#ff6060");
      MP.dialog("⚠ Thú Chúa xuất hiện!", el.name + " Lv " + el.lv + " — máu gấp đôi, đánh rất đau, không thu phục được.\n\n" +
        "Hạ được thì nhận:\n• 🎁 Trang bị: " + TV.DROP.elite + "%\n• 🧪 Linh Đan: 100%\n• 💰 +250 vàng\n\nQuái thường rơi trang bị " + TV.DROP.normal + "%, quái nhiễm " + TV.DROP.dark + "%, trùm " + TV.DROP.boss + "%.",
        [["⚔ Chiến!", null], ["🏃 Rút lui", function () { endBattle(false, true); }]]);
    }
    if (B.auto) { MP.toast("🤖 Đang tự đánh — bấm OK hoặc Quay lại để tắt", 2500); later(1600, autoStep); }
  }
  function avgLv() {
    var l = deployList();
    return Math.round(l.reduce(function (a, u) { return a + u.lv; }, 0) / Math.max(1, l.length));
  }
  function goalText() {
    if (B.mode.kind === "story") return CH[B.mode.ch].goal;
    if (B.mode.kind === "hunt") return "Săn thú · thu phục thú hoang bằng Thú Vương Ấn";
    return "Tháp Thử Thách · Tầng " + B.mode.floor;
  }

  // ------------------------------------------------------------------ movement & ranges
  function reachOf(u) {
    var dist = {}, best = {}, q = [[u.x, u.y, 0]], res = [];
    best[u.x + "," + u.y] = 0;
    while (q.length) {
      q.sort(function (a, b) { return a[2] - b[2]; });
      var p = q.shift(), k = p[0] + "," + p[1];
      if (dist[k] !== undefined) continue;
      dist[k] = p[2];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = p[0] + d[0], ny = p[1] + d[1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) return;
        var ch = tileAt(nx, ny);
        if (blocks(ch, u.fly)) return;
        var o = unitAt(nx, ny);
        if (o && o.side !== u.side) return;
        var nc = p[2] + costOf(ch, u.fly);
        if (nc > u.mov) return;
        var nk = nx + "," + ny;
        if (best[nk] !== undefined && best[nk] <= nc) return;
        best[nk] = nc;
        q.push([nx, ny, nc]);
      });
    }
    Object.keys(dist).forEach(function (k) {
      var xy = k.split(","), x = +xy[0], y = +xy[1], o = unitAt(x, y);
      if (!o || o === u) res.push({ x: x, y: y, d: dist[k] });
    });
    return res;
  }
  function pathTo(u, tx, ty) {
    // BFS path on the same rules (for the walking animation)
    var prev = {}, q = [[u.x, u.y]], startK = u.x + "," + u.y, seen = {};
    seen[startK] = 1;
    while (q.length) {
      var p = q.shift();
      if (p[0] === tx && p[1] === ty) break;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) {
        var nx = p[0] + d[0], ny = p[1] + d[1], k = nx + "," + ny;
        if (seen[k] || nx < 0 || ny < 0 || nx >= W || ny >= H) return;
        if (blocks(tileAt(nx, ny), u.fly)) return;
        var o = unitAt(nx, ny);
        if (o && o.side !== u.side) return;
        seen[k] = 1; prev[k] = p; q.push([nx, ny]);
      });
    }
    var path = [], cur = [tx, ty];
    while (cur && !(cur[0] === u.x && cur[1] === u.y)) { path.unshift(cur); cur = prev[cur[0] + "," + cur[1]]; }
    return path;
  }
  function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
  function inRange(from, to, rng) { var d = Math.abs(from.x - to.x) + Math.abs(from.y - to.y); return d >= rng[0] && d <= rng[1]; }
  function areaTiles(cx, cy, area) {
    var t = [[cx, cy]];
    if (area === 1) t.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    return t.filter(function (p) { return p[0] >= 0 && p[1] >= 0 && p[0] < W && p[1] < H; });
  }
  function isHoly(id) { return id === "holy" || id === "horn"; }
  function isDarkUnit(u) { return u.dark || u.look === "cultist" || u.look === "darkknight" || u.look === "priestboss" || u.look === "demon"; }

  // ------------------------------------------------------------------ actions
  function attackPow(u) { return u.atk * (1 + (u.buffAT > 0 ? u.buffA : 0)); }
  function defPow(t) { return t.def * (1 + (t.buffDT > 0 ? t.buffD : 0)) * (tileAt(t.x, t.y) === "T" ? 1.15 : 1) * (t.guard ? 1.6 : 1); }
  function calcDamage(u, t, sk) {
    var kind = sk ? sk.kind : "phys", pow = sk ? sk.pow : 1, dmg;
    if (kind === "mag") dmg = u.mag * pow * (1 + (u.buffAT > 0 ? u.buffA * 0.5 : 0)) - t.res * 0.5;
    else dmg = attackPow(u) * pow - defPow(t) * 0.75;
    if (sk && isHoly(sk.id) && isDarkUnit(t)) dmg *= 2;
    if (t.guard) dmg *= 0.75; // standing guard: a quarter less from every hit
    if (u.side === "e" && diffMode() === 0) dmg *= 0.75; // easy mode: enemies hit softer
    return Math.max(1, Math.round(dmg));
  }
  function hitChance(u, t, sk) {
    if (sk && sk.kind === "mag") return 100;
    var c = 95 - (tileAt(t.x, t.y) === "T" ? 10 : 0) - Math.max(0, t.spd - u.spd) * 2;
    return Math.max(60, Math.min(99, c));
  }
  function gainExp(u, amount) {
    if (u.side !== "p" || !u.rec || u.lv >= MAXLV) return;
    u.expGain += amount;
    var r = u.rec;
    r.exp += amount;
    while (r.exp >= expNeed(r.lv) && r.lv < MAXLV) {
      r.exp -= expNeed(r.lv); r.lv++; u.lvUps++;
      var oldT = titleOf(r.cls, r.lv - 1), newT = titleOf(r.cls, r.lv);
      var oldSk = skillsOf(r.cls, r.lv - 1), newSk = skillsOf(r.cls, r.lv).filter(function (k) { return oldSk.indexOf(k) < 0; });
      // grow in battle too
      var st = stats(r.cls, r.lv, r.wpn, r.arm, false, r.gear), keepHp = u.hp - u.mhp, keepMp = u.mp - u.mmp;
      u.lv = r.lv; u.mhp = st[0]; u.mmp = st[1]; u.atk = st[2]; u.def = st[3]; u.mag = st[4]; u.res = st[5]; u.spd = st[6];
      u.hp = Math.max(1, u.mhp + keepHp); u.mp = Math.max(0, u.mmp + keepMp); u.skills = skillsOf(r.cls, r.lv);
      popup(u, "LÊN CẤP " + r.lv + "!", "#ffd54a", 0.4);
      sfx("lvup");
      if (newT !== oldT) B.log.push("🌟 " + CLS[r.cls].name + " trở thành " + newT + "!");
      newSk.forEach(function (k) { B.log.push("✨ " + CLS[r.cls].name + " học được " + SK[k].name); });
    }
  }
  function expFor(u, t, killed) {
    var base = 9 + (killed ? 22 : 0) + (killed && t.boss ? 40 : 0);
    var f = Math.max(0.25, Math.min(3, 1 + (t.lv - u.lv) * 0.2));
    return Math.round(base * f);
  }
  function kill(t, by) {
    t.ko = true; t.hp = 0;
    B.fx.push({ k: "burst", x: t.x, y: t.y, t: 0, col: t.side === "e" ? "#ff9060" : "#a0a0a0" });
    sfx(t.side === "e" ? "kill" : "down");
    if (t.side === "e") {
      B.gold += 8 + t.lv * 4 + (t.boss ? 150 : 0) + (t.elite ? 250 : 0);
      var ch = t.elite ? TV.DROP.elite : t.boss ? TV.DROP.boss : t.dark ? TV.DROP.dark : TV.DROP.normal;
      if (Math.random() * 100 < ch) {
        var keys = Object.keys(TV.GEAR), gk = keys[(Math.random() * keys.length) | 0];
        B.drops.push(gk);
        popup(t, "🎁 " + TV.GEAR[gk].icon + " " + TV.GEAR[gk].name, "#ffe27a", 0.2);
        sfx("lvup");
      }
      if (t.elite) B.eliteDown = true;
    }
    if (t.side === "p" && t.cls === "phong") B.heroDown = true;
  }
  // Execute a basic attack or a skill from u onto the chosen tile (cx, cy). Calls done() when finished.
  // The result is rolled first; then the close-up fight scene shows it (if turned on), then the board applies it.
  function perform(u, skId, cx, cy, done) {
    var sk = skId ? SK[skId] : null;
    u.didAct = true;
    if (sk) { sk.id = skId; u.mp -= sk.mp; }
    B.busy++;
    var tx = cx - u.x, ty = cy - u.y;
    u.face = tx < 0 ? -1 : tx > 0 ? 1 : u.face;
    // roll the outcome of every tile hit
    var outs = [];
    if (!sk || sk.kind === "phys" || sk.kind === "mag") {
      (sk && sk.area === 1 ? areaTiles(cx, cy, 1) : [[cx, cy]]).forEach(function (p) {
        var t = unitAt(p[0], p[1]), o = { p: p, t: t };
        if (t && t.side !== u.side) {
          o.miss = Math.random() * 100 > hitChance(u, t, sk);
          if (!o.miss) {
            var d = calcDamage(u, t, sk), crit = !sk && Math.random() < 0.05 + Math.max(0, u.spd - t.spd) * 0.01;
            if (crit) d = Math.round(d * 1.5);
            o.d = Math.round(d * (0.9 + Math.random() * 0.2)); o.crit = crit;
            o.stun = skId === "smash" && Math.random() < 0.3 && t.hp - o.d > 0;
          }
        }
        outs.push(o);
      });
    }
    // what the fight scene shows: the main target (the chosen tile first)
    var scene = null, main = outs.filter(function (o) { return o.t && o.t.side !== u.side && o.p[0] === cx && o.p[1] === cy; })[0] || outs.filter(function (o) { return o.t && o.t.side !== u.side; })[0];
    var big = !!(sk && FIGHT.LOOK[skId] && FIGHT.LOOK[skId][2]);
    if (main) scene = { t: main.t, out: { kind: "dmg", miss: main.miss, d: main.d || 0, crit: main.crit, killed: !main.miss && main.t.hp - main.d <= 0 } };
    else if (sk && sk.kind === "heal") {
      var ht = unitAt(cx, cy);
      if (ht && ht.side === u.side && ht !== u) scene = { t: ht, out: { kind: "heal", h: Math.min(ht.mhp - ht.hp, Math.round(u.mag * sk.pow + 12)) } };
      else scene = { t: null, out: { kind: "heal", h: Math.round(u.mag * sk.pow + 12) } };
    } else if (sk && (sk.kind === "tame" || sk.kind === "purify")) { var tt = unitAt(cx, cy); if (tt && tt.side !== u.side) scene = { t: tt, out: { kind: "tame" } }; }
    else if (sk && sk.kind === "buff") scene = { t: null, out: { kind: "buff", text: sk.tgt === "self" ? "THỦ ↑" : "CÔNG ↑" } };
    else if (sk && sk.kind === "revive") { var dd = B.units.filter(function (t) { return t.ko && t.side === u.side && t.x === cx && t.y === cy; })[0]; if (dd) scene = { t: dd, out: { kind: "revive", h: Math.round(dd.mhp * sk.pow) } }; }
    var mode = cineMode();
    if (scene && (mode === 2 || (mode === 1 && big && PIX.cutin(u.look, u.cls))) && !MP.param("nocine")) {
      if (scene.out.kind === "heal" && !scene.t && !big) scene = null; // a small self-heal plays on the board only
    } else scene = null;
    function apply() {
      u.lunge = { dx: Math.sign(tx) * 0.3, dy: Math.sign(ty) * 0.3, t: 0 };
      if (!scene) sfx(sk ? (sk.kind === "heal" || sk.kind === "revive" ? "heal" : sk.kind === "mag" ? "magic" : sk.kind === "tame" || sk.kind === "purify" ? "tame" : "slash") : "hit");
      later(scene ? 60 : 260, function () {
        if (!sk || sk.kind === "phys" || sk.kind === "mag") {
          outs.forEach(function (o) {
            var t = o.t;
            if (sk) B.fx.push({ k: "ring", x: o.p[0], y: o.p[1], t: 0, col: sk.fx });
            if (!t || t.side === u.side || t.ko) return;
            if (o.miss) { popup(t, "Trượt", "#ffffff"); return; }
            t.hp -= o.d;
            t.hurt = 0.35;
            popup(t, (o.crit ? "💥" : "") + o.d, o.crit ? "#ffd54a" : "#ff6060");
            if (o.stun && t.hp > 0) { t.stun = 1; popup(t, "Choáng", "#ffe080", 0.3); }
            var killed = t.hp <= 0;
            if (killed) kill(t, u);
            gainExp(u, expFor(u, t, killed));
          });
        } else if (sk.kind === "heal") {
          var tl = sk.area === 1 ? areaTiles(cx, cy, 1) : [[cx, cy]];
          tl.forEach(function (p) {
            var t = unitAt(p[0], p[1]);
            B.fx.push({ k: "ring", x: p[0], y: p[1], t: 0, col: sk.fx });
            if (!t || t.side !== u.side) return;
            var h = Math.round(u.mag * sk.pow + 12);
            t.hp = Math.min(t.mhp, t.hp + h);
            popup(t, "+" + h, "#7dffa0");
          });
          gainExp(u, 12);
        } else if (sk.kind === "revive") {
          var dead = B.units.filter(function (t) { return t.ko && t.side === u.side && t.x === cx && t.y === cy; })[0];
          if (dead && !unitAt(cx, cy)) { dead.ko = false; dead.hp = Math.round(dead.mhp * sk.pow); popup(dead, "Hồi sinh!", "#ffffff"); B.fx.push({ k: "ring", x: cx, y: cy, t: 0, col: "#ffffff" }); }
          gainExp(u, 20);
        } else if (sk.kind === "buff") {
          var who = sk.area === 9 ? B.units.filter(function (t) { return !t.ko && t.side === u.side; }) : [u];
          who.forEach(function (t) {
            if (sk.tgt === "self") { t.buffD = sk.pow; t.buffDT = 3; popup(t, "Thủ ↑", "#c0d8ff"); }
            else { t.buffA = sk.pow; t.buffAT = 3; popup(t, "Công ↑", "#ffd080"); }
            B.fx.push({ k: "ring", x: t.x, y: t.y, t: 0, col: sk.fx });
          });
          gainExp(u, 10);
        } else if (sk.kind === "tame" || sk.kind === "purify") {
          var t2 = unitAt(cx, cy);
          B.fx.push({ k: "ring", x: cx, y: cy, t: 0, col: sk.fx });
          tryTame(u, t2, sk.kind === "purify");
        }
        later(scene ? 520 : 380, function () { B.busy--; done && done(); });
      });
    }
    if (scene) {
      FIGHT.start({ a: u, t: scene.t, sk: sk, skId: skId, map: B.mapName, out: scene.out, hp0: scene.t ? scene.t.hp : 0, cut: big }, apply);
    } else apply();
  }
  // difficulty: 0 easy (enemies hit a quarter softer), 1 normal
  function diffMode() { return +store.get("tvk_diff", 0) === 1 ? 1 : 0; }
  function diffName(v) { return v === 1 ? "Thường" : "Dễ"; }
  function diffToggle() { var v = 1 - diffMode(); store.set("tvk_diff", v); MP.toast("⚖ Độ khó: " + diffName(v), 1800); return v; }
  // how much of the close-up fight scene to show: 2 every action, 1 only big skills, 0 never
  function cineMode() { var v = +store.get("tvk_cine", 2); return v === 0 || v === 1 ? v : 2; }
  function cineName(v) { return v === 0 ? "Tắt" : v === 1 ? "Chỉ chiêu lớn" : "Mọi đòn"; }
  function cineToggle() { var v = (cineMode() + 2) % 3; store.set("tvk_cine", v); MP.toast("🎬 Cảnh đánh: " + cineName(v), 1800); return v; }
  function tryTame(u, t, purify) {
    if (!t || t.side === u.side) return;
    if (!t.beast) { popup(t, "Không phải thú", "#ffffff"); return; }
    if (t.boss) { popup(t, "Không được", "#ffffff"); return; }
    if (t.dark && !purify) { popup(t, "Cần Tịnh Hóa", "#ff9ad0"); MP.toast("Thú bị Huyết Nguyệt nhiễm (mắt đỏ): cần kỹ năng Tịnh Hóa (Phong cấp 14)", 3000); return; }
    var ratio = t.hp / t.mhp;
    if (ratio > 0.35) { popup(t, "Còn khỏe quá", "#ffffff"); MP.toast("Đánh thú xuống dưới 35% máu rồi mới dùng ấn được", 2500); return; }
    var chance = 0.55 + 0.3 * (1 - ratio / 0.35);
    if (Math.random() < chance) {
      t.ko = true; t.tamed = true;
      B.tamed.push({ cls: t.cls, lv: t.lv });
      popup(t, "Thu phục!", "#ffd54a", 0.2);
      B.fx.push({ k: "star", x: t.x, y: t.y, t: 0 });
      sfx("tamed");
      gainExp(u, 30);
    } else { popup(t, "Vùng thoát!", "#ffffff"); }
  }
  function useItem(u, id, t, done) {
    var it = ITEMS[id];
    S.items[id]--;
    B.busy++;
    if (it.revive) { t.ko = false; t.hp = Math.round(t.mhp * it.revive); popup(t, "Hồi sinh!", "#ffffff"); }
    if (it.hp) { t.hp = Math.min(t.mhp, t.hp + it.hp); popup(t, "+" + it.hp, "#7dffa0"); }
    if (it.mp) { t.mp = Math.min(t.mmp, t.mp + it.mp); popup(t, "+" + it.mp + " MP", "#80c0ff"); }
    B.fx.push({ k: "ring", x: t.x, y: t.y, t: 0, col: "#a0ffc0" });
    sfx("heal");
    later(450, function () { B.busy--; done && done(); });
  }

  // ------------------------------------------------------------------ player turn: states and menus
  function readyUnits() { return B.units.filter(function (u) { return u.side === "p" && !u.ko && !u.acted; }); }
  function selectUnit(u) {
    if (u.stun) { MP.toast(u.name + " đang choáng, lượt này nghỉ", 1500); return; }
    B.sel = u; B.state = "move"; B.from = { x: u.x, y: u.y };
    B.reach = reachOf(u);
    sfx("select");
  }
  function cancelMove() {
    if (!B.sel) return;
    var u = B.sel;
    u.x = u.px = B.from.x; u.y = u.py = B.from.y;
    B.sel = null; B.state = "select"; B.reach = null; B.targets = null;
  }
  function moveUnitTo(u, x, y, done) {
    var path = pathTo(u, x, y);
    if (!path.length) { done(); return; }
    B.busy++;
    u.walk = { path: path, i: 0, t: 0 };
    u.walkDone = function () { B.busy--; done(); };
    sfx("step");
  }
  // a unit that waits stands guard until our next turn: more defence, less damage taken
  function guardUnit(u) {
    if (u.ko || u.guard) return;
    u.guard = true;
    popup(u, "🛡 Thủ", "#c0d8ff");
    B.fx.push({ k: "ring", x: u.x, y: u.y, t: 0, col: "#9cc8ff" });
  }
  function finishUnit(u) {
    u.acted = true; u.moved = true;
    B.sel = null; B.state = "select"; B.reach = null; B.targets = null;
    if (checkEnd()) return;
    if (!readyUnits().length) later(300, enemyPhase);
  }
  function actionMenu(u) {
    B.state = "menu";
    var atkT = targetsFor(u, null).length > 0;
    var btns = [];
    if (atkT) btns.push(["⚔ Tấn công", function () { startTarget(u, null); }]);
    if (u.skills.length) btns.push(["✨ Kỹ năng", function () { skillMenu(u); }]);
    var have = Object.keys(S.items).filter(function (k) { return S.items[k] > 0; });
    if (have.length && !u.usedItem) btns.push(["🎒 Vật phẩm", function () { itemMenu(u); }]);
    btns.push(["🛡 Thủ (chờ)", function () { guardUnit(u); finishUnit(u); }]);
    btns.push(["↩ Quay lại", function () { cancelMove(); }]);
    MP.dialog(u.name + " · Lv " + u.lv, "❤ " + u.hp + "/" + u.mhp + "   🔷 " + u.mp + "/" + u.mmp, btns, { onCancel: cancelMove });
  }
  function skillMenu(u) {
    var btns = u.skills.map(function (k) {
      var sk = SK[k];
      return [sk.name + " · " + sk.mp + " MP", function () {
        if (u.mp < sk.mp) { MP.toast("Không đủ MP", 1400); actionMenu(u); return; }
        sk.id = k;
        if (sk.area === 9 || sk.tgt === "self") { perform(u, k, u.x, u.y, function () { finishUnit(u); }); return; }
        if (sk.rng[1] === 0) { perform(u, k, u.x, u.y, function () { finishUnit(u); }); return; }
        var t = targetsFor(u, k);
        if (!t.length) { MP.toast("Không có mục tiêu trong tầm", 1500); actionMenu(u); return; }
        startTarget(u, k);
      }];
    });
    btns.push(["↩ Quay lại", function () { actionMenu(u); }]);
    MP.dialog("✨ Kỹ năng", u.skills.map(function (k) { return "• " + SK[k].name + ": " + SK[k].info; }).join("\n"), btns, { onCancel: function () { actionMenu(u); } });
  }
  function itemMenu(u) {
    var btns = [];
    Object.keys(S.items).forEach(function (k) {
      if (S.items[k] <= 0) return;
      btns.push([ITEMS[k].name + " ×" + S.items[k], function () {
        B.item = k;
        startTarget(u, "item:" + k);
      }]);
    });
    btns.push(["↩ Quay lại", function () { actionMenu(u); }]);
    MP.dialog("🎒 Vật phẩm", "Dùng cho mình hoặc đồng đội đứng cạnh.", btns, { onCancel: function () { actionMenu(u); } });
  }
  // Tiles that can be targeted from where the unit stands.
  function targetsFor(u, key) {
    var out = [], x, y;
    if (key && key.indexOf("item:") === 0) {
      var it = ITEMS[key.slice(5)];
      B.units.forEach(function (t) {
        if (t.side !== u.side || dist(u, t) > 1) return;
        if (it.revive ? t.ko && !unitAt(t.x, t.y) : !t.ko) out.push([t.x, t.y]);
      });
      return out;
    }
    var sk = key ? SK[key] : null, rng = sk ? sk.rng : u.rng;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!inRange(u, { x: x, y: y }, rng)) continue;
      var t = unitAt(x, y);
      if (!sk || sk.kind === "phys" || sk.kind === "mag") {
        if (sk && sk.area === 1) { if (areaTiles(x, y, 1).some(function (p) { var o = unitAt(p[0], p[1]); return o && o.side !== u.side; })) out.push([x, y]); }
        else if (t && t.side !== u.side) out.push([x, y]);
      } else if (sk.kind === "heal") {
        if (sk.area === 1 ? areaTiles(x, y, 1).some(function (p) { var o = unitAt(p[0], p[1]); return o && o.side === u.side; }) : t && t.side === u.side) out.push([x, y]);
      } else if (sk.kind === "revive") {
        if (B.units.some(function (o) { return o.ko && !o.tamed && o.side === u.side && o.x === x && o.y === y; }) && !t) out.push([x, y]);
      } else if (sk.kind === "tame" || sk.kind === "purify") {
        if (t && t.side !== u.side && t.beast) out.push([x, y]);
      }
    }
    return out;
  }
  function startTarget(u, key) {
    B.state = "target"; B.tkey = key;
    B.targets = targetsFor(u, key);
    if (B.targets.length) { B.cur.x = B.targets[0][0]; B.cur.y = B.targets[0][1]; }
  }
  function confirmTarget() {
    var u = B.sel, ok = B.targets.some(function (p) { return p[0] === B.cur.x && p[1] === B.cur.y; });
    if (!ok) { sfx("no"); return; }
    var key = B.tkey;
    B.state = "busy";
    if (key && key.indexOf("item:") === 0) {
      var t = B.units.filter(function (o) { return o.side === u.side && o.x === B.cur.x && o.y === B.cur.y; })[0];
      // using an item does not end the turn: the unit can still attack, use a skill or guard
      useItem(u, key.slice(5), t, function () { u.usedItem = true; B.sel = u; B.targets = null; if (checkEnd()) return; actionMenu(u); });
      return;
    }
    perform(u, key, B.cur.x, B.cur.y, function () { finishUnit(u); });
  }
  function battleMenu() {
    var btns = [
      ["⏭ Kết thúc lượt (ai chưa đi sẽ Thủ)", function () { B.units.forEach(function (u) { if (u.side === "p" && !u.ko && !u.acted) { guardUnit(u); u.acted = true; } }); enemyPhase(); }],
      ["🎯 Mục tiêu", function () { MP.toast(goalText(), 2500); }],
    ];
    if (B.mode.kind !== "story") btns.push(["🏃 Rút lui", function () { endBattle(false, true); }]);
    else btns.push(["🏳 Bỏ trận (về bản đồ)", function () { endBattle(false, true); }]);
    btns.unshift(["🤖 Tự đánh: " + (B.auto ? "BẬT" : "Tắt"), function () { setAuto(!B.auto); }]);
    btns.push(["⚖ Độ khó: " + diffName(diffMode()), function () { diffToggle(); battleMenu(); }]);
    btns.push(["🎬 Cảnh đánh: " + cineName(cineMode()), function () { cineToggle(); battleMenu(); }]);
    btns.push(["📖 Cách chơi", help], ["🔊 Âm thanh", function () { MP.soundDialog(); }], ["▶ Tiếp tục", null]);
    MP.dialog("Lượt " + B.turn, goalText(), btns);
  }
  function okPressed() {
    if (B.busy || B.phase !== "player") return;
    var c = B.cur, u = unitAt(c.x, c.y);
    if (B.state === "select") {
      if (u && u.side === "p" && !u.acted) { selectUnit(u); return; }
      if (u && u.side === "e") { B.showEnemy = B.showEnemy === u ? null : u; return; }
      battleMenu();
    } else if (B.state === "move") {
      var r = B.reach.filter(function (p) { return p.x === c.x && p.y === c.y; })[0];
      if (!r) { if (u === B.sel) { actionMenu(B.sel); } else sfx("no"); return; }
      var su = B.sel;
      B.state = "busy";
      moveUnitTo(su, c.x, c.y, function () { su.x = c.x; su.y = c.y; actionMenu(su); });
    } else if (B.state === "target") confirmTarget();
    else if (B.state === "menu" && B.sel && !MP.dialogOpen()) actionMenu(B.sel);
  }
  function backPressed() {
    if (B.auto && B.phase === "player") { setAuto(false); return true; }
    if (B.busy || B.phase !== "player") return true;
    if (B.state === "menu") { cancelMove(); return true; }
    if (B.state === "move") { cancelMove(); return true; }
    if (B.state === "target") { B.targets = null; actionMenu(B.sel); return true; }
    if (B.state === "select") { if (B.showEnemy) { B.showEnemy = null; return true; } battleMenu(); return true; }
    return true;
  }

  // ------------------------------------------------------------------ auto battle: the computer plays our side (skills first, then plain attacks)
  function setAuto(on) {
    B.auto = !!on;
    store.set("tvk_auto", B.auto ? 1 : 0);
    MP.toast(B.auto ? "🤖 Tự đánh: BẬT (bấm OK hoặc Quay lại để tắt)" : "🤖 Tự đánh: Tắt", 2200);
    if (B.auto && B.phase === "player") { if (B.state !== "select") cancelMove(); later(400, autoStep); }
  }
  function autoStep() {
    if (!B || B.over || !B.auto || B.phase !== "player") return;
    if (B.busy || FIGHT.active() || MP.dialogOpen() || B.state === "busy") { later(250, autoStep); return; }
    var r = readyUnits();
    if (!r.length) return;
    // the others first, the hero (whose fall loses the battle) last
    r.sort(function (a, b) { return (a.cls === "phong") - (b.cls === "phong"); });
    var u = r[0];
    B.sel = u; B.state = "busy"; B.reach = null; B.targets = null; B.cur.x = u.x; B.cur.y = u.y;
    u.didAct = false;
    if (!u.usedItem && u.hp < u.mhp * (u.cls === "phong" ? 0.55 : 0.4)) {
      var pot = ["hipotion", "potion"].filter(function (k) { return (S.items[k] || 0) > 0 && !(k === "hipotion" && u.mhp - u.hp < 120); })[0];
      if (pot) { useItem(u, pot, u, function () { u.usedItem = true; B.state = "select"; later(200, autoStep); }); return; }
    }
    aiAct(u, function () {
      if (!B || B.over) return;
      if (!u.didAct) guardUnit(u); // nothing in reach: stand guard
      if (!u.acted) finishUnit(u);
      later(250, autoStep);
    });
  }

  // ------------------------------------------------------------------ enemy turn (AI)
  function enemyPhase() {
    if (!B || B.over) return;
    B.phase = "enemy"; B.state = "busy";
    banner("Lượt địch", "#ff8a8a");
    var list = B.units.filter(function (u) { return u.side === "e" && !u.ko; });
    var i = 0;
    function next() {
      if (!B || B.over) return;
      if (i >= list.length) { later(400, newTurn); return; }
      var u = list[i++];
      if (u.ko) { next(); return; }
      if (u.stun) { u.stun = 0; popup(u, "Choáng", "#ffe080"); later(350, next); return; }
      aiAct(u, function () { if (checkEnd()) return; later(160, next); });
    }
    later(900, next);
  }
  function aiAct(u, done) {
    var foes = B.units.filter(function (t) { return t.side !== u.side && !t.ko; });
    if (!foes.length) { done(); return; }
    var spots = reachOf(u);
    // bosses wait until someone comes close
    var nearest = foes.reduce(function (a, t) { return !a || dist(u, t) < dist(u, a) ? t : a; }, null);
    // At the start enemies hold their ground until someone comes close (or they are hit, or turn 3).
    if (u.side === "e" && !u.awake) {
      if (B.turn >= 3 || u.hp < u.mhp || dist(u, nearest) <= u.mov + u.rng[1] + 2) wakeNear(u);
      else { done(); return; }
    }
    if (u.boss && dist(u, nearest) > u.mov + 3) spots = [{ x: u.x, y: u.y, d: 0 }];
    var options = [];
    var keys = [null].concat(u.skills.filter(function (k) { return u.mp >= SK[k].mp && (SK[k].kind === "phys" || SK[k].kind === "mag"); }));
    var ox = u.x, oy = u.y;
    spots.forEach(function (sp) {
      u.x = sp.x; u.y = sp.y;
      keys.forEach(function (k) {
        var sk = k ? SK[k] : null, rng = sk ? sk.rng : u.rng;
        foes.forEach(function (t) {
          if (!inRange(u, t, rng)) return;
          var d = calcDamage(u, t, sk ? (sk.id = k, sk) : null), sc = Math.min(d, t.hp) + (d >= t.hp ? 60 : 0) - sp.d * 0.5 + (sk && sk.area === 1 ? 6 : 0) - (k ? (u.side === "p" ? -12 : 3) : 0);
          if (tileAt(sp.x, sp.y) === "T") sc += 3;
          if (u.side === "p") { var dg0 = dangerAt(u, sp.x, sp.y, t, d); sc -= u.cls === "phong" ? (dg0 >= u.hp * 0.65 ? 200 + dg0 : dg0 * 1.1) : dg0 * 0.5; }
          options.push({ x: sp.x, y: sp.y, k: k, t: t, sc: sc });
        });
      });
    });
    u.x = ox; u.y = oy;
    // healers
    if (u.skills.indexOf("heal") >= 0 && u.mp >= 5) {
      var hurt = B.units.filter(function (t) { return t.side === u.side && !t.ko && t.hp < t.mhp * 0.5; })[0];
      if (hurt && dist(u, hurt) <= 2 + u.mov) options.push({ heal: hurt, sc: 40 });
    }
    options.sort(function (a, b) { return b.sc - a.sc; });
    var best = options[0];
    if (best && best.heal) {
      var spot = spots.filter(function (s) { return Math.abs(s.x - best.heal.x) + Math.abs(s.y - best.heal.y) <= 2; })[0] || { x: u.x, y: u.y };
      moveUnitTo(u, spot.x, spot.y, function () { u.x = spot.x; u.y = spot.y; perform(u, "heal", best.heal.x, best.heal.y, done); });
      return;
    }
    if (best) {
      moveUnitTo(u, best.x, best.y, function () { u.x = best.x; u.y = best.y; perform(u, best.k, best.t.x, best.t.y, done); });
      return;
    }
    // nobody in reach: our side (auto) takes a safe tile close to friends and lets the enemy come
    if (u.side === "p") {
      var friends = B.units.filter(function (t) { return t.side === "p" && !t.ko && t !== u; });
      var dm2 = distMap(foes, u.fly), pick = null, ps = -1e9;
      spots.forEach(function (sp) {
        var dg = dangerAt(u, sp.x, sp.y, null, 0), fr = friends.length ? Math.min.apply(null, friends.map(function (f) { return Math.abs(f.x - sp.x) + Math.abs(f.y - sp.y); })) : 0;
        var sc = -dg * (u.cls === "phong" ? 1.5 : 0.4) - dm2[sp.y * W + sp.x] * 0.6 - Math.max(0, fr - 2) * 2 + (tileAt(sp.x, sp.y) === "T" ? 3 : 0);
        if (sc > ps) { ps = sc; pick = sp; }
      });
      if (!pick || (pick.x === u.x && pick.y === u.y)) { done(); return; }
      moveUnitTo(u, pick.x, pick.y, function () { u.x = pick.x; u.y = pick.y; later(120, done); });
      return;
    }
    // nobody in reach: walk toward the nearest foe
    if (u.boss) { done(); return; }
    var dm = distMap(foes, u.fly), bestSpot = null, bd = 1e9;
    spots.forEach(function (sp) { var d = dm[sp.y * W + sp.x] + (tileAt(sp.x, sp.y) === "T" ? -0.3 : 0); if (d < bd) { bd = d; bestSpot = sp; } });
    if (!bestSpot || (bestSpot.x === u.x && bestSpot.y === u.y)) { done(); return; }
    moveUnitTo(u, bestSpot.x, bestSpot.y, function () { u.x = bestSpot.x; u.y = bestSpot.y; later(120, done); });
  }
  // How much damage our unit could take next enemy turn standing on (x, y) (the target it kills does not count).
  function dangerAt(u, x, y, target, dmg) {
    var ox = u.x, oy = u.y, sum = 0;
    u.x = x; u.y = y;
    B.units.forEach(function (e) {
      if (e.side === u.side || e.ko || (e === target && dmg >= e.hp)) return;
      if (dist(u, e) <= e.mov + e.rng[1]) sum += calcDamage(e, u, null);
    });
    u.x = ox; u.y = oy;
    return sum >= u.hp ? sum + 80 : sum * 0.5;
  }
  // Walking distance (around water and rocks, ignoring units) from every tile to the nearest of the targets.
  function wakeNear(u) {
    B.units.forEach(function (o) { if (o.side === u.side && dist(o, u) <= 4) o.awake = true; });
    u.awake = true;
  }
  function distMap(targets, fly) {
    var d = [], q = [], i;
    for (i = 0; i < W * H; i++) d.push(999);
    targets.forEach(function (t) { d[t.y * W + t.x] = 0; q.push([t.x, t.y]); });
    while (q.length) {
      var p = q.shift(), base = d[p[1] * W + p[0]];
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (o) {
        var nx = p[0] + o[0], ny = p[1] + o[1];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || blocks(tileAt(nx, ny), fly)) return;
        var nd = base + costOf(tileAt(nx, ny), fly);
        if (nd < d[ny * W + nx]) { d[ny * W + nx] = nd; q.push([nx, ny]); }
      });
    }
    return d;
  }
  function newTurn() {
    if (!B || B.over) return;
    B.turn++;
    B.units.forEach(function (u) {
      if (u.buffAT > 0) u.buffAT--;
      if (u.buffDT > 0) u.buffDT--;
      if (u.side === "p") { u.acted = false; u.moved = false; u.guard = false; u.usedItem = false; if (u.stun) { u.stun = 0; u.acted = true; } }
      if (!u.ko) u.mp = Math.min(u.mmp, u.mp + 2); // a little mana back each turn
    });
    B.phase = "player"; B.state = "select";
    banner("Lượt " + B.turn + " · Phe ta", "#7fd0ff");
    var r = readyUnits()[0];
    if (r) { B.cur.x = r.x; B.cur.y = r.y; }
    if (!readyUnits().length) later(600, enemyPhase);
    else if (B.auto) later(900, autoStep);
  }
  function checkEnd() {
    if (!B || B.over) return true;
    if (B.heroDown || !B.units.some(function (u) { return u.side === "p" && !u.ko; })) { endBattle(false); return true; }
    var foes = B.units.filter(function (u) { return u.side === "e" && !u.ko; });
    var bossWin = B.mode.kind === "story" && CH[B.mode.ch].bossWin;
    if (!foes.length || (bossWin && !foes.some(function (u) { return u.boss; }))) { endBattle(true); return true; }
    return false;
  }

  // ------------------------------------------------------------------ end of battle
  function endBattle(win, fled) {
    B.over = true; B.busy = 0;
    MP.closeDialog();
    var mode = B.mode;
    if (!win) {
      sfx(fled ? "select" : "lose");
      // keep the experience earned, lose nothing else
      autosave();
      MP.dialog(fled ? "Đã rút lui" : "💀 Thất bại", fled ? "Kinh nghiệm đã nhận vẫn được giữ." : "Lâm Phong đã ngã. Kinh nghiệm vẫn được giữ — luyện thêm rồi thử lại nhé!\nMẹo: vào 🐾 Săn thú để lên cấp, ra 🏪 Cửa hàng mua thuốc.", [
        ["🗺 Về bản đồ", goWorld],
        ["🔁 Đánh lại", function () { startBattle(mode); }],
      ], { onCancel: goWorld });
      return;
    }
    sfx("win");
    var gold = B.gold + (mode.kind === "story" && mode.ch >= S.ch ? 100 * (mode.ch + 1) : 0) + (mode.kind === "tower" ? 80 * mode.floor : 0);
    S.gold += gold;
    var lines = ["💰 +" + gold + " vàng"];
    S.gear = S.gear || {};
    B.drops.forEach(function (gk) { S.gear[gk] = (S.gear[gk] || 0) + 1; lines.push("🎁 Rơi đồ: " + TV.GEAR[gk].icon + " " + TV.GEAR[gk].name + " (" + TV.GEAR[gk].info + ")"); });
    if (B.eliteDown) { S.items.hipotion = (S.items.hipotion || 0) + 1; lines.push("👑 Hạ Thú Chúa: +1 Linh Đan"); }
    B.units.filter(function (u) { return u.side === "p" && u.rec; }).forEach(function (u) {
      if (u.expGain) lines.push(u.name + ": +" + u.expGain + " EXP" + (u.lvUps ? "  ⬆ Lv " + u.lv : ""));
    });
    B.log.forEach(function (l) { lines.push(l); });
    B.tamed.forEach(function (t) {
      var r = unitRec(t.cls, t.lv);
      var active = S.units.filter(function (x) { return CLS[x.cls].beast && !x.rest; }).length;
      r.rest = active >= BEAST_SLOTS;
      S.units.push(r);
      lines.push("🐾 Thu phục " + CLS[t.cls].name + " Lv " + t.lv + (r.rest ? " (vào Chuồng thú)" : " (ra trận)"));
    });
    var after = null;
    if (mode.kind === "story") {
      var c = CH[mode.ch], first = mode.ch >= S.ch;
      if (first) {
        S.ch = mode.ch + 1;
        if (c.join && !S.units.some(function (u) { return u.cls === c.join; })) { S.units.push(unitRec(c.join, Math.max(c.lv, avgLv() - 1))); }
        (c.gift || []).forEach(function (gf) {
          var r2 = unitRec(gf[0], Math.max(gf[1], avgLv() - 1));
          r2.rest = S.units.filter(function (x) { return CLS[x.cls].beast && !x.rest; }).length >= BEAST_SLOTS;
          S.units.push(r2);
        });
        after = function () { story(c.post, goWorld, c.map); };
      }
    }
    if (mode.kind === "tower") S.tower = Math.max(S.tower, mode.floor);
    autosave();
    later(700, function () {
      var next = function () { if (after) after(); else goWorld(); };
      MP.dialog("🎉 Chiến thắng!", lines.join("\n"), [["▶ Tiếp", next]], { onCancel: next });
    });
  }

  // ------------------------------------------------------------------ helpers: timing, popups, banner, sound
  var timers = [];
  var SPD = +MP.param("fast") || 1; // test runs only
  function later(ms, fn) { timers.push({ at: Date.now() + ms / SPD, fn: fn }); }
  function runTimers() {
    var now = Date.now(), due = timers.filter(function (t) { return t.at <= now; });
    timers = timers.filter(function (t) { return t.at > now; });
    due.forEach(function (t) { t.fn(); });
  }
  function popup(u, text, col, delay) { B.fx.push({ k: "text", x: u.x, y: u.y, t: -(delay || 0), text: text, col: col }); }
  function banner(text, col) { B.banner = text; B.bannerCol = col; B.bannerT = 1.6; }
  var SFX_GAP = { step: 0.12, hit: 0.05 }, sfxLast = {};
  function sfx(n) {
    var s = MP.snd;
    if (!s || !s.ctx || s.sfxLevel === 0) return;
    var now = Date.now() / 1000;
    if (SFX_GAP[n] && sfxLast[n] && now - sfxLast[n] < SFX_GAP[n]) return;
    sfxLast[n] = now;
    try {
      var X = s.sfx;
      if (n === "select") s.tone(X, 660, 0, 0.08, 0.1, "triangle");
      else if (n === "step") s.noiseHit(0, 0.15, 600, 1.2, 0.05);
      else if (n === "hit" || n === "slash") { s.noiseHit(0, 0.5, 2400, 1, 0.12); s.tone(X, 220, 0, 0.1, 0.15, "square"); }
      else if (n === "magic") [523, 784, 1047].forEach(function (f, i) { s.tone(X, f, i * 0.06, 0.25, 0.08, "sine"); });
      else if (n === "heal") [784, 988, 1319].forEach(function (f, i) { s.tone(X, f, i * 0.08, 0.3, 0.08, "sine"); });
      else if (n === "tame") [440, 554, 659, 880].forEach(function (f, i) { s.tone(X, f, i * 0.07, 0.3, 0.08, "triangle"); });
      else if (n === "tamed") [523, 659, 784, 1047, 1319].forEach(function (f, i) { s.tone(X, f, i * 0.09, 0.35, 0.1, "triangle"); });
      else if (n === "kill") { s.noiseHit(0, 0.7, 500, 0.8, 0.3); }
      else if (n === "down") s.tone(X, 180, 0, 0.5, 0.15, "sawtooth");
      else if (n === "lvup") [523, 659, 784, 1047].forEach(function (f, i) { s.tone(X, f, i * 0.08, 0.2, 0.1, "square"); });
      else if (n === "start") [392, 523, 659].forEach(function (f, i) { s.tone(X, f, i * 0.12, 0.3, 0.1, "triangle"); });
      else if (n === "no") s.tone(X, 160, 0, 0.12, 0.12, "square");
      else MP.play(n);
    } catch (e) { /* sound is never essential */ }
  }

  // ------------------------------------------------------------------ drawing the battle
  var cv = $("cv"), ctx = cv.getContext("2d"), dpr = 1, CW = 0, CHh = 0, T = 40, OX = 0, OY = 0, HUD = 0, BG = null;
  var ROT = false;
  function isTouchDev() { return ("ontouchstart" in window || navigator.maxTouchPoints > 0) && !MP.param("tv"); }
  function setRotation() {
    var want = isTouchDev() && window.innerHeight > window.innerWidth;
    if (want !== ROT) { ROT = want; document.documentElement.className = document.documentElement.className.replace(/ ?rot/g, "") + (ROT ? " rot" : ""); }
  }
  function resize() {
    setRotation();
    var w = ROT ? window.innerHeight : window.innerWidth, h = ROT ? window.innerWidth : window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    ART.setDpr(dpr);
    CW = w; CHh = h;
    cv.style.width = w + "px"; cv.style.height = h + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    T = Math.floor(Math.min(w / W, (h - 4) / (H + 1.15)));
    HUD = Math.round(T * 1.1);
    OX = Math.round((w - T * W) / 2); OY = Math.round(Math.max(2, (h - T * H - HUD) / 2));
    BG = null;
    if (MP.current === "world") drawWorld();
  }
  function buildBoard() { BG = null; }
  // ground picture under each map letter, and the object standing on it
  var TILE = { ".": "t_grass", ",": "t_flower", "P": "t_grass", "T": "t_grass", "h": "t_grass", "r": "t_grass", "~": "t_water", "b": "t_water", "=": "t_road", "s": "t_sand", "L": "t_lava", "#": "t_road" };
  // colour wash per map: the dark castles, the snow of the north sea, the glowing crystal cave...
  var TINT = { fortress: "rgba(30,10,30,.28)", peak: "rgba(30,10,30,.28)", harbor: "rgba(225,240,255,.38)", reef: "rgba(200,230,255,.2)", turtle: "rgba(220,240,255,.22)",
    crystal: "rgba(110,80,210,.3)", valley: "rgba(120,30,0,.18)", sunken: "rgba(0,70,90,.28)", icetower: "rgba(200,235,255,.45)", throne: "rgba(70,0,20,.35)" };
  function groundOf(ch) {
    var m = B.mapName;
    var stone = m === "fortress" || m === "pass" || m === "peak" || m === "crystal" || m === "icetower" || m === "throne";
    if (ch === "#" || ch === "r") return m === "volcano" || m === "valley" || m === "reef" ? "t_sand" : stone ? "t_road" : "t_grass";
    if (ch === "h" && m === "town") return "t_road";
    if ((ch === "." || ch === "P") && (m === "pass" || m === "peak" || m === "crystal" || m === "icetower" || m === "throne")) return "t_road";
    if ((ch === "." || ch === "P") && (m === "volcano" || m === "valley")) return "t_sand";
    return TILE[ch] || "t_grass";
  }
  function propOf(ch) {
    if (ch === "T") return "p_tree";
    if (ch === "#") return B.mapName === "fortress" || B.mapName === "icetower" || B.mapName === "throne" ? "p_wall" : "p_rock";
    if (ch === "h") return "p_house";
    if (ch === "r") return "p_ruin";
    if (ch === "b") return "p_bridge";
    return null;
  }
  function board() {
    if (BG && BG.t === T && BG.m === B.mapName && (BG.full || Date.now() - BG.at < 700)) return BG;
    BG = document.createElement("canvas");
    BG.t = T; BG.m = B.mapName; BG.at = Date.now();
    BG.width = Math.round(T * W * dpr); BG.height = Math.round(T * H * dpr);
    var g = BG.getContext("2d"), x, y, full = true;
    g.scale(dpr, dpr);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var ch = B.map[y][x], gi = PIX.img(groundOf(ch));
      if (gi) {
        g.drawImage(gi, x * T, y * T, T + 0.5, T + 0.5);
        var tint = TINT[B.mapName];
        if (tint) { g.fillStyle = tint; g.fillRect(x * T, y * T, T + 0.5, T + 0.5); }
      } else { full = false; ART.tileBase(g, ch === "T" || ch === "h" || ch === "r" ? (ch === "r" ? "r" : ".") : ch === "#" ? "#" : ch, x * T, y * T, T, x * 31 + y * 17 + 5); }
    }
    // objects, back rows first so the front ones overlap them
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var c2 = B.map[y][x], pn = propOf(c2), pi = pn && PIX.img(pn);
      if (pi) {
        var bridge = c2 === "b", s2 = bridge ? T * 1.05 : T * (c2 === "T" ? 1.22 : c2 === "h" ? 1.2 : 1.12), pw = s2, ph = s2 * pi.height / pi.width;
        if (ph > s2 * 1.25) { ph = s2 * 1.25; pw = ph * pi.width / pi.height; }
        g.drawImage(pi, x * T + T / 2 - pw / 2, bridge ? y * T + T / 2 - ph / 2 : y * T + T * 0.96 - ph, pw, ph);
      } else if (c2 === "T" || c2 === "#" || c2 === "h" || c2 === "r") { full = false; ART.stamp(g, ART.propSprite(c2, T), x * T + T / 2, y * T + T / 2); }
    }
    g.strokeStyle = "rgba(0,0,0,.10)"; g.lineWidth = 1;
    for (x = 1; x < W; x++) { g.beginPath(); g.moveTo(x * T + 0.5, 0); g.lineTo(x * T + 0.5, H * T); g.stroke(); }
    for (y = 1; y < H; y++) { g.beginPath(); g.moveTo(0, y * T + 0.5); g.lineTo(W * T, y * T + 0.5); g.stroke(); }
    BG.full = full;
    return BG;
  }
  function tint(x, y, col) { ctx.fillStyle = col; ctx.fillRect(OX + x * T + 1, OY + y * T + 1, T - 2, T - 2); }
  function render(dt) {
    if (!B) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#14121c"; ctx.fillRect(0, 0, CW, CHh);
    var bg = board();
    ctx.drawImage(bg, OX, OY, T * W, T * H);
    var now = Date.now() / 1000, pulse = 0.5 + 0.5 * Math.sin(now * 5);
    // water / lava shimmer
    if (B.phase) {
      ctx.globalAlpha = 0.12 + 0.08 * Math.sin(now * 2);
      for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) { var cc = B.map[yy][xx]; if (cc === "~") tint(xx, yy, "#ffffff"); else if (cc === "L") tint(xx, yy, "#ffe060"); }
      ctx.globalAlpha = 1;
    }
    // ranges
    if (B.state === "move" && B.reach) {
      B.reach.forEach(function (p) { tint(p.x, p.y, "rgba(80,160,255,.33)"); });
      // what can be hit from here (outline)
    }
    if (B.showEnemy && !B.showEnemy.ko) {
      reachOf(B.showEnemy).forEach(function (p) { tint(p.x, p.y, "rgba(255,80,80,.25)"); });
    }
    if (B.state === "target" && B.targets) {
      B.targets.forEach(function (p) { tint(p[0], p[1], "rgba(255,90,60," + (0.25 + pulse * 0.2) + ")"); });
      var key = B.tkey, sk = key && key.indexOf("item:") < 0 ? SK[key] : null;
      if (sk && sk.area === 1) areaTiles(B.cur.x, B.cur.y, 1).forEach(function (p) { tint(p[0], p[1], "rgba(255,220,80,.35)"); });
    }
    // units (back to front)
    var list = B.units.filter(function (u) { return !u.ko; }).sort(function (a, b) { return a.py - b.py; });
    list.forEach(function (u) { drawUnit(u, dt, now); });
    // knocked-out allies as a faint marker (for revive)
    B.units.forEach(function (u) { if (u.ko && u.side === "p" && !unitAt(u.x, u.y)) { ctx.globalAlpha = 0.35; ctx.font = Math.round(T * 0.45) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("💤", OX + u.x * T + T / 2, OY + u.y * T + T / 2); ctx.globalAlpha = 1; } });
    // cursor
    if (B.phase === "player" && !B.busy) {
      var cx = OX + B.cur.x * T, cy = OY + B.cur.y * T, k = T * 0.28, m = 2 + pulse * 2;
      ctx.strokeStyle = B.state === "target" ? "#ffdc50" : "#ffffff"; ctx.lineWidth = Math.max(2, T * 0.07); ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx + m, cy + m + k); ctx.lineTo(cx + m, cy + m); ctx.lineTo(cx + m + k, cy + m);
      ctx.moveTo(cx + T - m - k, cy + m); ctx.lineTo(cx + T - m, cy + m); ctx.lineTo(cx + T - m, cy + m + k);
      ctx.moveTo(cx + m, cy + T - m - k); ctx.lineTo(cx + m, cy + T - m); ctx.lineTo(cx + m + k, cy + T - m);
      ctx.moveTo(cx + T - m - k, cy + T - m); ctx.lineTo(cx + T - m, cy + T - m); ctx.lineTo(cx + T - m, cy + T - m - k);
      ctx.stroke();
    }
    // effects
    B.fx.forEach(function (f) {
      f.t += dt;
      if (f.t < 0) return;
      var x = OX + f.x * T + T / 2, y = OY + f.y * T + T / 2;
      if (f.k === "text") {
        ctx.globalAlpha = Math.max(0, 1 - f.t / 1.1);
        ctx.font = "800 " + Math.round(T * 0.38) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.strokeText(f.text, x, y - T * 0.5 - f.t * T * 0.6);
        ctx.fillStyle = f.col; ctx.fillText(f.text, x, y - T * 0.5 - f.t * T * 0.6);
        ctx.globalAlpha = 1;
      } else if (f.k === "ring") {
        var r = T * (0.2 + f.t * 1.4);
        ctx.globalAlpha = Math.max(0, 1 - f.t / 0.55);
        ctx.strokeStyle = f.col; ctx.lineWidth = T * 0.1; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
        ctx.fillStyle = f.col; ctx.globalAlpha *= 0.3; ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, 6.283); ctx.fill();
        ctx.globalAlpha = 1;
      } else if (f.k === "burst") {
        ctx.globalAlpha = Math.max(0, 1 - f.t / 0.6);
        for (var i = 0; i < 8; i++) { var a = i * 0.785, d = T * (0.1 + f.t * 1.2); ART.blob(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, T * 0.08, f.col); }
        ctx.globalAlpha = 1;
      } else if (f.k === "star") {
        ctx.globalAlpha = Math.max(0, 1 - f.t / 1.2);
        ctx.font = Math.round(T * (0.5 + f.t)) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText("✨", x, y - f.t * T * 0.5);
        ctx.globalAlpha = 1;
      }
    });
    B.fx = B.fx.filter(function (f) { return f.t < (f.k === "text" ? 1.1 : f.k === "star" ? 1.2 : 0.65); });
    drawHud(now);
    // banner
    if (B.bannerT > 0) {
      B.bannerT -= dt;
      ctx.globalAlpha = Math.min(1, B.bannerT * 2);
      ctx.fillStyle = "rgba(0,0,0,.55)"; ctx.fillRect(0, OY + T * H / 2 - T * 0.6, CW, T * 1.2);
      ctx.fillStyle = B.bannerCol || "#fff"; ctx.font = "800 " + Math.round(T * 0.6) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(B.banner, CW / 2, OY + T * H / 2);
      ctx.globalAlpha = 1;
    }
  }
  var aura = null;
  function drawUnit(u, dt, now) {
    // walking
    if (u.walk) {
      var w = u.walk, p = w.path[w.i], prevx = w.i ? w.path[w.i - 1][0] : u.x, prevy = w.i ? w.path[w.i - 1][1] : u.y;
      w.t += dt * 7;
      if (p[0] !== prevx) u.face = p[0] < prevx ? -1 : 1;
      u.px = prevx + (p[0] - prevx) * Math.min(1, w.t); u.py = prevy + (p[1] - prevy) * Math.min(1, w.t);
      if (w.t >= 1) { w.t = 0; w.i++; if (w.i >= w.path.length) { u.px = p[0]; u.py = p[1]; u.walk = null; var f = u.walkDone; u.walkDone = null; if (f) f(); } }
    } else { u.px = u.x; u.py = u.y; }
    var ox = 0, oy = 0;
    if (u.lunge) { u.lunge.t += dt * 5; var k = Math.sin(Math.min(1, u.lunge.t) * Math.PI); ox = u.lunge.dx * k; oy = u.lunge.dy * k; if (u.lunge.t >= 1) u.lunge = null; }
    if (u.hurt > 0) { u.hurt -= dt; ox += Math.sin(now * 60) * 0.06; }
    var cx = OX + (u.px + ox + 0.5) * T, cy = OY + (u.py + oy + 0.5) * T;
    // team ring
    ctx.strokeStyle = u.side === "p" ? "rgba(90,170,255,.85)" : "rgba(255,80,80,.85)"; ctx.lineWidth = Math.max(1.5, T * 0.05);
    ctx.beginPath(); if (ctx.ellipse) ctx.ellipse(cx, cy + T * 0.36, T * 0.34, T * 0.11, 0, 0, 6.283); else ctx.arc(cx, cy + T * 0.36, T * 0.3, 0, 6.283); ctx.stroke();
    if (u.dark) {
      if (!aura || aura.T !== T) { aura = ART.spr("aura", T, function (g, s) { var gr = g.createRadialGradient(0, s * 0.2, 0, 0, s * 0.2, s * 0.5); gr.addColorStop(0, "rgba(200,20,60,.45)"); gr.addColorStop(1, "rgba(120,0,60,0)"); g.fillStyle = gr; g.beginPath(); g.arc(0, s * 0.2, s * 0.5, 0, 6.283); g.fill(); }, 0.7); aura.T = T; }
      ART.stamp(ctx, aura, cx, cy);
    }
    var tier = u.rec ? tierOf(u.lv) : 0;
    var bob = u.walk ? Math.abs(Math.sin(now * 14)) * T * 0.05 : Math.sin(now * 2.5 + u.x) * T * 0.015;
    if (u.acted && u.side === "p") ctx.globalAlpha = 0.55;
    var faceLeft = u.face ? u.face < 0 : u.side === "e";
    var pic = PIX.pic(u.look, tier, u.dark, u.cls, !!u.lunge);
    if (pic) {
      var wide = PIX.WIDE[u.look], big = u.boss ? (u.cls === "zerath" ? 1.4 : 1.22) : 1;
      var bw2 = T * (wide ? 1.2 : 0.98) * big, bh2 = T * (wide ? 0.98 : 1.22) * big, sc = Math.min(bw2 / pic.width, bh2 / pic.height), pw = pic.width * sc, ph = pic.height * sc;
      ctx.save(); ctx.translate(cx, cy + T * 0.4 - bob); if (faceLeft) ctx.scale(-1, 1);
      ctx.drawImage(pic, -pw / 2, -ph, pw, ph); ctx.restore();
    } else {
      var sp = ART.unitSprite(u.look, tier, u.dark, Math.round(T * (u.boss ? 1.1 : 1)));
      ART.stamp(ctx, sp, cx, cy - bob - (u.boss ? T * 0.05 : 0), faceLeft && u.beast);
    }
    ctx.globalAlpha = 1;
    // hp bar
    var bw = T * 0.7, bx = cx - bw / 2, by = cy + T * 0.42;
    ctx.fillStyle = "rgba(0,0,0,.6)"; ctx.fillRect(bx - 1, by - 1, bw + 2, Math.max(4, T * 0.08) + 2);
    var fr = Math.max(0, u.hp / u.mhp);
    ctx.fillStyle = fr > 0.5 ? "#5ad060" : fr > 0.25 ? "#e0c040" : "#e04040";
    ctx.fillRect(bx, by, bw * fr, Math.max(4, T * 0.08));
    if (u.boss) { ctx.font = Math.round(T * 0.3) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillText("👑", cx, cy - T * 0.62); }
    if (u.stun) { ctx.font = Math.round(T * 0.3) + "px sans-serif"; ctx.textAlign = "center"; ctx.fillText("💫", cx + T * 0.3, cy - T * 0.4); }
  }
  function drawHud(now) {
    var y0 = OY + T * H + 3, h = HUD - 4;
    ctx.fillStyle = "rgba(20,16,30,.92)"; ART.rrect(ctx, OX, y0, T * W, h, 8); ctx.fill();
    ctx.strokeStyle = "rgba(255,213,74,.35)"; ctx.lineWidth = 1; ART.rrect(ctx, OX + 0.5, y0 + 0.5, T * W - 1, h - 1, 8); ctx.stroke();
    var u = unitAt(B.cur.x, B.cur.y) || (B.sel && B.state !== "select" ? B.sel : null);
    var tx = OX + 10, fs = Math.round(h * 0.28);
    ctx.textAlign = "left"; ctx.textBaseline = "middle";
    if (u) {
      var hp2 = PIX.pic(u.look, u.rec ? tierOf(u.lv) : 0, u.dark, u.cls, false);
      if (hp2) { var hs = Math.min(h * 0.95 / hp2.width, h * 0.95 / hp2.height); ctx.save(); ctx.translate(tx + h * 0.45, y0 + h * 0.5); if (u.side === "e") ctx.scale(-1, 1); ctx.drawImage(hp2, -hp2.width * hs / 2, -hp2.height * hs / 2, hp2.width * hs, hp2.height * hs); ctx.restore(); }
      else ART.stamp(ctx, ART.unitSprite(u.look, u.rec ? tierOf(u.lv) : 0, u.dark, Math.round(h * 0.95)), tx + h * 0.45, y0 + h * 0.48, u.side === "e" && u.beast);
      tx += h * 0.95;
      ctx.fillStyle = u.side === "p" ? "#8fd0ff" : "#ff9a9a"; ctx.font = "800 " + fs + "px sans-serif";
      var nm = u.name + (u.dark ? " (nhiễm)" : "") + "  Lv " + u.lv;
      ctx.fillText(nm, tx, y0 + h * 0.27);
      ctx.fillStyle = "#c8c0e0"; ctx.font = Math.round(fs * 0.8) + "px sans-serif";
      ctx.fillText(u.rec ? titleOf(u.cls, u.lv) : (u.beast ? (u.dark ? "Thú bị Huyết Nguyệt nhiễm" : "Thú hoang · thu phục được") : "Kẻ địch"), tx, y0 + h * 0.72);
      var bx = tx + Math.max(ctx.measureText(nm).width * (fs / (fs * 0.8)) * 0.85, T * 3.4) + 14, bw = T * 2.6;
      function bar(yy, v, m, col, lab) {
        ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(bx, yy, bw, h * 0.16);
        ctx.fillStyle = col; ctx.fillRect(bx, yy, bw * Math.max(0, v / Math.max(1, m)), h * 0.16);
        ctx.fillStyle = "#fff"; ctx.font = Math.round(h * 0.2) + "px sans-serif"; ctx.fillText(lab + " " + Math.max(0, v) + "/" + m, bx + bw + 8, yy + h * 0.08);
      }
      bar(y0 + h * 0.18, u.hp, u.mhp, "#5ad060", "❤");
      bar(y0 + h * 0.6, u.mp, u.mmp, "#5aa0ff", "🔷");
      var sx = bx + bw + T * 2.3;
      if (sx < OX + T * W - T * 2.5) {
        ctx.fillStyle = "#e8e0ff"; ctx.font = Math.round(h * 0.2) + "px sans-serif";
        ctx.fillText("⚔" + Math.round(attackPow(u)) + "  🛡" + u.def + "  ✨" + u.mag + "  👟" + u.mov, sx, y0 + h * 0.3);
        ctx.fillText((u.guard ? "🛡Thủ " : "") + (u.buffAT > 0 ? "Công↑ " : "") + (u.buffDT > 0 ? "Thủ↑ " : "") + (tileAt(u.x, u.y) === "T" ? "🌲 rừng +thủ" : ""), sx, y0 + h * 0.72);
      }
    } else {
      ctx.fillStyle = "#e8e0ff"; ctx.font = "700 " + fs + "px sans-serif";
      ctx.fillText(B.phase === "player" ? "Lượt " + B.turn + " · Chọn nhân vật (OK)" : "Địch đang hành động…", tx, y0 + h * 0.3);
      ctx.fillStyle = "#b0a8c8"; ctx.font = Math.round(fs * 0.75) + "px sans-serif";
      ctx.fillText("🎯 " + goalText() + "   ·   Menu: tới nhân vật chưa đi   ·   Back: menu trận", tx, y0 + h * 0.72);
    }
  }

  // ------------------------------------------------------------------ main loop
  var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame || function (f) { return setTimeout(f, 16); };
  var last = 0;
  function frame() {
    raf(frame);
    var now = Date.now(), dt = last ? Math.min(0.1, (now - last) / 1000) * SPD : 0;
    last = now;
    runTimers();
    if (S) S.time += dt;
    if (MP.current === "game" && B) {
      if (!FIGHT.active() || FIGHT.busyBoard !== false) render(dt);
      if (FIGHT.active()) { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); FIGHT.draw(ctx, dt, CW, CHh); }
    }
    if (MP.current === "world") worldAnim(dt);
  }

  // ------------------------------------------------------------------ input (battle)
  MP.onGameKey = function (dir, ok) {
    if (!B) return false;
    if (FIGHT.active()) { if (ok) FIGHT.skip(); return true; }
    if (B.auto && B.phase === "player" && ok) { setAuto(false); return true; }
    if (dir) {
      if (B.phase !== "player" || B.busy) return true;
      var d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[dir];
      B.cur.x = Math.max(0, Math.min(W - 1, B.cur.x + d[0]));
      B.cur.y = Math.max(0, Math.min(H - 1, B.cur.y + d[1]));
      return true;
    }
    if (ok) { okPressed(); return true; }
    return false;
  };
  MP.onMenuKey = function () {
    if (MP.current === "game" && B && B.phase === "player" && !MP.dialogOpen() && B.state === "select") {
      var r = readyUnits();
      if (r.length) {
        var idx = 0;
        r.forEach(function (u, i) { if (u.x === B.cur.x && u.y === B.cur.y) idx = i + 1; });
        var u = r[idx % r.length]; B.cur.x = u.x; B.cur.y = u.y;
      }
      return true;
    }
    return false;
  };
  function tap(e) {
    if (MP.current !== "game" || !B || MP.dialogOpen()) return;
    if (FIGHT.active()) { if (e.cancelable) e.preventDefault(); FIGHT.skip(); return; }
    var pt = e.changedTouches ? e.changedTouches[0] : e, x, y;
    if (ROT) { x = pt.clientY; y = window.innerWidth - pt.clientX; } else { var r = cv.getBoundingClientRect(); x = pt.clientX - r.left; y = pt.clientY - r.top; }
    if (e.cancelable) e.preventDefault();
    MP.usingKeys = false;
    var tx = Math.floor((x - OX) / T), ty = Math.floor((y - OY) / T);
    if (y > OY + T * H) { if (B.phase === "player" && !B.busy) backPressed(); return; } // tapping the info bar = menu / back
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return;
    if (B.phase !== "player" || B.busy) return;
    B.cur.x = tx; B.cur.y = ty;
    okPressed();
  }
  if (window.PointerEvent) cv.addEventListener("pointerdown", tap); else { cv.addEventListener("touchstart", tap); cv.addEventListener("mousedown", tap); }

  // ------------------------------------------------------------------ story scenes
  var SPEAK = { "": null, elder: ["elder", "Già Làng"] };
  var storyMap = null;
  function story(lines, then, map) {
    var i = 0;
    var sb = map ? PIX.bgUrl(map) : null;
    $("story").className = "screen" + (sb ? " pic" : "");
    $("story").style.backgroundImage = sb ? "linear-gradient(rgba(10,5,20,.15), rgba(10,5,20,.35)), url(" + sb + ")" : "";
    MP.show("story");
    function show() {
      if (i >= lines.length) { then && then(); return; }
      var ln = lines[i], who = ln[0], look = null, name = "";
      if (who === "elder") { look = "elder"; name = "Già Làng"; }
      else if (CLS[who]) { look = CLS[who].look; name = CLS[who].name; }
      var c = $("ptc"), g = c.getContext("2d"), sz = 220;
      var d2 = Math.min(2, window.devicePixelRatio || 1);
      c.width = sz * d2; c.height = sz * d2; c.style.width = sz + "px"; c.style.height = sz + "px";
      g.setTransform(d2, 0, 0, d2, 0, 0); g.clearRect(0, 0, sz, sz);
      if (look) {
        var pim = PIX.portrait(who, look, moodOf(ln[1]));
        if (pim) {
          var ps = Math.min(sz / pim.width, sz / pim.height), pw = pim.width * ps, ph = pim.height * ps;
          g.drawImage(pim, (sz - pw) / 2, sz - ph, pw, ph);
        } else {
          ART.setDpr(d2);
          var hero = S && S.units.filter(function (u) { return u.cls === who; })[0];
          var p = ART.portrait(look, hero ? tierOf(hero.lv) : 0, false, sz);
          ART.stamp(g, p, sz / 2, sz / 2 + 10, CLS[who] && CLS[who].beast);
          ART.setDpr(dpr);
        }
      }
      c.style.display = look ? "" : "none";
      $("stWho").textContent = name;
      $("stWho").style.display = name ? "" : "none";
      $("stText").textContent = ln[1];
      $("stText").className = look ? "" : "narr";
      MP.setFocus($("stNext"));
    }
    storyNext = function () { i++; sfx("select"); show(); };
    show();
  }
  var storyNext = null;
  // which face a hero shows for a line: 1 happy, 2 serious, 3 sad, 0 calm
  function moodOf(t) {
    if (/Cảm ơn|Ha!|tốt quá|Đương nhiên|làm được|Đi thôi|tất cả chúng ta/i.test(t)) return 1;
    if (/đau|Không thể|khóc|\.\.\.$/i.test(t)) return 3;
    if (/!|Đứng lại|Thả|Đi ngay|lần cuối/.test(t)) return 2;
    return 0;
  }

  // ------------------------------------------------------------------ world map
  var wm = $("wm"), wctx = wm.getContext("2d"), WMBG = null, wmT = 0;
  function goWorld() {
    B = null;
    MP.show("world");
    buildWorldButtons();
    drawWorld();
    autosave();
  }
  function buildWorldButtons() {
    var box = $("nodes");
    box.innerHTML = "";
    var pg = worldPage(), lo = pg ? TV.PART1 : 0, hi = pg ? CH.length : TV.PART1;
    CH.forEach(function (c, i) {
      if (i > S.ch || i < lo || i >= hi) return;
      var b = document.createElement("div");
      b.className = "btn small node" + (i < S.ch ? " done" : " next");
      b.setAttribute("data-act", "chapter"); b.setAttribute("data-n", i);
      b.innerHTML = (i < S.ch ? "✓ " : "⚔ ") + (i + 1 - lo) + ". " + c.name + "<small>Lv " + c.lv + "</small>";
      box.appendChild(b);
    });
    if (S.ch >= TV.PART1 && !pg) {
      var t = document.createElement("div");
      t.className = "btn small node next";
      t.setAttribute("data-act", "tower");
      t.innerHTML = "🗼 Tháp Thử Thách<small>Tầng " + (S.tower + 1) + "</small>";
      box.appendChild(t);
    }
    $("wGold").textContent = "💰 " + S.gold + " vàng";
    var pb = $("pageBtn");
    pb.style.display = S.ch >= TV.PART1 ? "" : "none";
    pb.textContent = pg ? "🗺 Về Phần 1: Đại lục Aren" : "🗺 Sang Phần 2: Bắc Hải";
    $("wTitle").textContent = pg ? "Phần 2 · Bắc Hải" : "Thú Vương Ký";
    layoutNodes();
    var nx = box.querySelector(".node.next");
    MP.setFocus(nx || box.querySelector(".node"));
    worldNav.node = null;
  }
  MP.onNav = function (dir, el) {
    if (MP.current !== "world" || !el) return false;
    var side = $("side"), inSide = side.contains(el);
    var sideBtns = Array.prototype.slice.call(side.querySelectorAll(".btn")), nodes = Array.prototype.slice.call($("nodes").querySelectorAll(".node"));
    if (dir === "right" && !inSide && sideBtns.length) { MP.setFocus(sideBtns[Math.max(0, Math.min(sideBtns.length - 1, worldNav.side || 0))]); return true; }
    if (dir === "left" && inSide && nodes.length) { worldNav.side = sideBtns.indexOf(el); MP.setFocus(nodes[Math.max(0, Math.min(nodes.length - 1, worldNav.node == null ? nodes.length - 1 : worldNav.node))]); return true; }
    var list = inSide ? sideBtns : nodes, i = list.indexOf(el);
    if (dir === "up" || dir === "down") {
      // on the map, Up goes to the next chapter (the road climbs north), Down to the previous one
      var step = inSide ? (dir === "down" ? 1 : -1) : (dir === "up" ? 1 : -1);
      var j = Math.max(0, Math.min(list.length - 1, i + step));
      MP.setFocus(list[j]);
      if (inSide) worldNav.side = j; else worldNav.node = j;
      return true;
    }
    return true;
  };
  var worldNav = { side: 0, node: null };
  // which part of the world is shown: the player's choice, else the part of the newest chapter
  function worldPage() {
    if (S.ch < TV.PART1) return 0;
    var p = S.wpage;
    return p === 0 || p === 1 ? p : (S.ch >= TV.PART1 ? 1 : 0);
  }
  function layoutNodes() {
    var r = wm.getBoundingClientRect(), box = $("nodes");
    Array.prototype.forEach.call(box.querySelectorAll(".node"), function (b) {
      var i = b.getAttribute("data-n"), pos = i !== null ? CH[+i].pos : [0.5, 0.88];
      b.style.left = Math.round(pos[0] * wm.clientWidth) + "px";
      b.style.top = Math.round(pos[1] * wm.clientHeight + medalR()) + "px";
    });
  }
  function medalR() { return Math.max(18, Math.min(wm.clientWidth, wm.clientHeight) / 9 * 0.58); }
  var worldTries = 0;
  // The world map, painted with the game's own pictures: sea and grass tiles, trees, rocks and houses,
  // a golden road and a round picture of each place (grey with a lock until it opens).
  function drawWorld() {
    var w = wm.clientWidth, h = wm.clientHeight;
    if (!w || !h) return;
    var d2 = Math.min(2, window.devicePixelRatio || 1);
    wm.width = Math.round(w * d2); wm.height = Math.round(h * d2);
    var g = wctx, missing = false;
    g.setTransform(d2, 0, 0, d2, 0, 0);
    ART.setDpr(d2);
    function img(n) { var i = PIX.img(n); if (!i) missing = true; return i; }
    function pattern(n, scale) {
      var i = img(n); if (!i) return null;
      var c = document.createElement("canvas"), sz = Math.max(24, Math.round(scale));
      c.width = sz; c.height = sz; c.getContext("2d").drawImage(i, 0, 0, sz, sz);
      return g.createPattern(c, "repeat");
    }
    var u = Math.min(w, h) / 9, pg = worldPage(), lo = pg ? TV.PART1 : 0, hi = pg ? CH.length : TV.PART1, snow = pg === 1;
    // sea
    var sp = pattern("t_water", u * 1.2);
    g.fillStyle = sp || "#1a4a7a"; g.fillRect(0, 0, w, h);
    var sea = g.createLinearGradient(0, 0, 0, h); sea.addColorStop(0, "rgba(10,30,70,.45)"); sea.addColorStop(1, "rgba(5,15,40,.65)");
    g.fillStyle = sea; g.fillRect(0, 0, w, h);
    // continent shape
    var pts = snow ? [[0.04, 0.6], [0.08, 0.3], [0.2, 0.12], [0.38, 0.06], [0.55, 0.14], [0.72, 0.05], [0.94, 0.08], [0.96, 0.4], [0.92, 0.62], [0.95, 0.86], [0.74, 0.93], [0.5, 0.85], [0.3, 0.94], [0.08, 0.9]]
      : [[0.06, 0.55], [0.1, 0.2], [0.3, 0.08], [0.55, 0.05], [0.8, 0.04], [0.95, 0.2], [0.97, 0.55], [0.93, 0.88], [0.7, 0.95], [0.45, 0.92], [0.2, 0.95], [0.05, 0.8]];
    function shape() {
      g.beginPath(); g.moveTo(pts[0][0] * w, pts[0][1] * h);
      for (var i = 1; i <= pts.length; i++) { var a2 = pts[i % pts.length], b3 = pts[(i - 1) % pts.length]; g.quadraticCurveTo(b3[0] * w, b3[1] * h, (a2[0] + b3[0]) / 2 * w, (a2[1] + b3[1]) / 2 * h); }
      g.closePath();
    }
    // soft shadow + sandy beach rim, then grass
    g.save(); g.shadowColor = "rgba(0,0,0,.55)"; g.shadowBlur = u * 0.5; g.shadowOffsetY = u * 0.08;
    shape(); g.fillStyle = pattern("t_sand", u * 1.1) || "#e0c890"; g.fill(); g.restore();
    shape(); g.lineWidth = u * 0.32; g.strokeStyle = pattern("t_sand", u * 1.1) || "#e0c890"; g.stroke();
    g.save(); shape(); g.clip();
    g.fillStyle = pattern("t_grass", u * 1.3) || "#5a9a3a"; g.fillRect(0, 0, w, h);
    // regions tinted to match the places: dark forest, grey mountains, red volcano land, dark fortress, holy glade
    function blob(x, y, r, col) { var gr = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * u); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    if (snow) {
      g.fillStyle = "rgba(235,245,255,.55)"; g.fillRect(0, 0, w, h);
      blob(0.56, 0.4, 1.8, "rgba(170,40,10,.55)"); blob(0.86, 0.12, 1.8, "rgba(120,10,20,.55)"); blob(0.84, 0.42, 1.8, "rgba(120,200,255,.45)");
      blob(0.42, 0.18, 1.6, "rgba(140,120,200,.45)"); blob(0.22, 0.3, 1.8, "rgba(20,90,40,.45)");
      var lp2 = pattern("t_water", u * 0.9);
      g.save(); g.beginPath(); if (g.ellipse) g.ellipse(0.7 * w, 0.7 * h, u * 1.3, u * 0.7, 0, 0, 6.283); else g.arc(0.7 * w, 0.7 * h, u * 0.9, 0, 6.283);
      g.fillStyle = lp2 || "#3a88d8"; g.fill(); g.lineWidth = u * 0.12; g.strokeStyle = "rgba(240,250,255,.85)"; g.stroke(); g.restore();
    } else {
      blob(0.3, 0.52, 2.2, "rgba(10,60,20,.45)"); blob(0.21, 0.28, 2.0, "rgba(120,120,130,.5)"); blob(0.72, 0.27, 2.4, "rgba(150,40,10,.45)");
      blob(0.8, 0.45, 1.8, "rgba(40,10,40,.45)"); blob(0.86, 0.13, 1.8, "rgba(90,10,30,.5)"); blob(0.88, 0.7, 2.0, "rgba(220,240,255,.28)"); blob(0.6, 0.18, 1.6, "rgba(160,140,100,.35)");
      // lake
      var lp = pattern("t_water", u * 0.9);
      g.save(); g.beginPath(); if (g.ellipse) g.ellipse(0.55 * w, 0.66 * h, u * 1.25, u * 0.62, 0, 0, 6.283); else g.arc(0.55 * w, 0.66 * h, u * 0.8, 0, 6.283);
      g.fillStyle = lp || "#3a88d8"; g.fill(); g.lineWidth = u * 0.12; g.strokeStyle = "rgba(240,220,170,.8)"; g.stroke(); g.restore();
    }
    g.restore();
    shape(); g.lineWidth = 2; g.strokeStyle = "rgba(255,240,200,.55)"; g.stroke();
    // objects (back rows first)
    var deco = [];
    function put(n, x, y, s) { deco.push([n, x, y, s]); }
    if (snow) {
      [[0.16, 0.28], [0.2, 0.25], [0.26, 0.3], [0.18, 0.36], [0.28, 0.38], [0.1, 0.5], [0.4, 0.8], [0.58, 0.88], [0.9, 0.75]].forEach(function (p) { put("p_tree", p[0], p[1], 0.7); });
      [[0.36, 0.14], [0.44, 0.1], [0.5, 0.2], [0.62, 0.3], [0.66, 0.22], [0.78, 0.1], [0.94, 0.2], [0.76, 0.48], [0.92, 0.5]].forEach(function (p) { put("p_rock", p[0], p[1], 0.7); });
      put("p_house", 0.08, 0.82, 0.75); put("p_house", 0.2, 0.86, 0.7); put("p_bridge", 0.14, 0.62, 0.6);
      put("p_ruin", 0.62, 0.62, 0.7); put("p_ruin", 0.78, 0.72, 0.65); put("p_wall", 0.8, 0.34, 0.8); put("p_wall", 0.9, 0.34, 0.8);
    } else {
    [[0.26, 0.47], [0.3, 0.45], [0.34, 0.48], [0.27, 0.53], [0.33, 0.55], [0.84, 0.58], [0.88, 0.6], [0.92, 0.63], [0.85, 0.66], [0.12, 0.62], [0.48, 0.76], [0.66, 0.8]].forEach(function (p) { put("p_tree", p[0], p[1], 0.75); });
    [[0.15, 0.2], [0.19, 0.17], [0.24, 0.22], [0.28, 0.17], [0.57, 0.1], [0.64, 0.09], [0.78, 0.08], [0.9, 0.2], [0.68, 0.34], [0.76, 0.35]].forEach(function (p) { put("p_rock", p[0], p[1], 0.7); });
    put("p_house", 0.12, 0.8, 0.8); put("p_house", 0.24, 0.82, 0.7); put("p_house", 0.38, 0.46, 0.75); put("p_house", 0.47, 0.44, 0.7);
    put("p_ruin", 0.54, 0.2, 0.75); put("p_ruin", 0.66, 0.17, 0.65); put("p_wall", 0.75, 0.48, 0.8); put("p_wall", 0.86, 0.47, 0.8);
    }
    deco.sort(function (a3, b4) { return a3[2] - b4[2]; });
    deco.forEach(function (d) {
      var im = img(d[0]); if (!im) return;
      var s2 = u * d[3], ph = s2 * im.height / im.width;
      g.drawImage(im, d[1] * w - s2 / 2, d[2] * h - ph, s2, ph);
    });
    // volcano glow and the red moon (snowflakes on the north sea)
    if (snow) {
      blob(0.56, 0.4, 1.0, "rgba(255,90,20,.45)");
      g.fillStyle = "rgba(255,255,255,.8)";
      for (var f = 0; f < 70; f++) { var fx = (f * 137.5 % 100) / 100, fy = (f * 61.8 % 100) / 100; g.beginPath(); g.arc(fx * w, fy * h, 1 + (f % 3) * 0.6, 0, 6.283); g.fill(); }
    } else blob(0.72, 0.24, 1.1, "rgba(255,90,20,.5)");
    var moon = g.createRadialGradient(0.9 * w, 0.07 * h, 2, 0.9 * w, 0.07 * h, u * 0.7);
    var moonOk = snow ? S.ch >= CH.length : S.ch >= TV.PART1;
    moon.addColorStop(0, moonOk ? "#f8f8ff" : "#ff5050"); moon.addColorStop(0.35, moonOk ? "rgba(240,240,255,.6)" : "rgba(255,60,60,.55)"); moon.addColorStop(1, "rgba(255,60,60,0)");
    g.fillStyle = moon; g.beginPath(); g.arc(0.9 * w, 0.07 * h, u * 0.7, 0, 6.283); g.fill();
    // the road: travelled part bright gold, the rest faint
    function road(from, to, style, width, dash) {
      if (to <= from) return;
      g.save(); g.strokeStyle = style; g.lineWidth = width; g.lineCap = "round"; g.lineJoin = "round";
      if (g.setLineDash) g.setLineDash(dash || []);
      g.beginPath();
      for (var i = from; i <= to; i++) {
        var p = CH[i].pos, x = p[0] * w, y = p[1] * h;
        if (i === from) g.moveTo(x, y);
        else { var q = CH[i - 1].pos, mx = (q[0] + p[0]) / 2 * w + (p[1] - q[1]) * h * 0.15, my = (q[1] + p[1]) / 2 * h - (p[0] - q[0]) * w * 0.15; g.quadraticCurveTo(mx, my, x, y); }
      }
      g.stroke(); g.restore();
    }
    var reached = Math.min(S.ch, hi - 1);
    road(lo, hi - 1, "rgba(60,40,20,.35)", u * 0.2);
    road(lo, hi - 1, "rgba(255,240,200,.35)", u * 0.06, [u * 0.12, u * 0.14]);
    road(lo, reached, "rgba(90,50,10,.6)", u * 0.22);
    road(lo, reached, "#ffd54a", u * 0.09);
    // round pictures of the places
    var R = medalR();
    CH.forEach(function (c, i) {
      if (i < lo || i >= hi) return;
      var x = c.pos[0] * w, y = c.pos[1] * h, open = i <= S.ch, bg = img(PIX.bgName ? PIX.bgName(c.map) : "bg_" + c.map);
      g.save();
      g.shadowColor = "rgba(0,0,0,.6)"; g.shadowBlur = R * 0.4; g.shadowOffsetY = R * 0.1;
      g.beginPath(); g.arc(x, y, R, 0, 6.283); g.fillStyle = "#222"; g.fill();
      g.restore();
      g.save(); g.beginPath(); g.arc(x, y, R * 0.9, 0, 6.283); g.clip();
      if (bg) { var k = Math.max(R * 2 / bg.width, R * 2 / bg.height) * 1.25; g.drawImage(bg, x - bg.width * k / 2, y - bg.height * k * 0.62, bg.width * k, bg.height * k); }
      if (!open) { g.fillStyle = "rgba(20,15,35,.72)"; g.fillRect(x - R, y - R, R * 2, R * 2); }
      g.restore();
      var ring = g.createLinearGradient(x, y - R, x, y + R);
      ring.addColorStop(0, i === S.ch ? "#fff3a0" : open ? "#ffd54a" : "#9a90b0"); ring.addColorStop(1, i === S.ch ? "#ff9a20" : open ? "#b07a10" : "#5a5070");
      g.lineWidth = R * 0.16; g.strokeStyle = ring; g.beginPath(); g.arc(x, y, R * 0.92, 0, 6.283); g.stroke();
      if (!open) { g.font = Math.round(R * 0.8) + "px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff"; g.fillText("🔒", x, y); }
      if (c.boss || /Hạ /.test(c.goal)) { g.font = Math.round(R * 0.5) + "px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("💀", x + R * 0.72, y - R * 0.72); }
    });
    if (S.ch >= TV.PART1 && !pg) {
      var tx = 0.5 * w, ty = 0.86 * h, sw = img("ui_swords");
      g.beginPath(); g.arc(tx, ty, R, 0, 6.283); g.fillStyle = "#3a2050"; g.fill(); g.lineWidth = R * 0.16; g.strokeStyle = "#ffd54a"; g.stroke();
      if (sw) g.drawImage(sw, tx - R * 0.7, ty - R * 0.7, R * 1.4, R * 1.4);
    }
    ART.setDpr(dpr);
    layoutNodes();
    if (missing && worldTries++ < 12) setTimeout(function () { if (MP.current === "world") drawWorld(); }, 500);
  }
  function worldAnim(dt) { /* static map; nothing to animate */ }

  // ------------------------------------------------------------------ camp screens: party, beasts, shop, forge
  function partyScreen() {
    var html = "";
    S.units.forEach(function (r) {
      var c = CLS[r.cls], st = stats(r.cls, r.lv, r.wpn, r.arm, false, r.gear), beast = !!c.beast, gd = r.gear && TV.GEAR[r.gear];
      html += '<div class="ucard btn" data-act="gearOf" data-id="' + r.id + '"><canvas data-cls="' + r.cls + '" data-look="' + c.look + '" data-tier="' + (c.titles ? tierOf(r.lv) : 0) + '" data-flip="' + (beast ? 1 : 0) + '"></canvas><div class="info"><b>' + c.name + "</b> · Lv " + r.lv +
        (c.titles ? "<br><i>" + titleOf(r.cls, r.lv) + "</i>" : beast ? "<br><i>" + (r.rest ? "🏠 Đang nghỉ" : "⚔ Ra trận") + "</i>" : "") +
        "<br>❤" + st[0] + " 🔷" + st[1] + " ⚔" + st[2] + " 🛡" + st[3] + " ✨" + st[4] + " 👟" + (c.mov + (gd && gd.mov ? gd.mov : 0)) +
        "<br><small>🎒 " + (gd ? gd.icon + " " + gd.name + " (" + gd.info + ")" : "Chưa có trang bị — bấm để đeo") + "</small>" +
        "<br><small>EXP " + r.exp + "/100 · Kỹ năng: " + skillsOf(r.cls, r.lv).map(function (k) { return SK[k].name; }).join(", ") + "</small>" +
        (c.titles ? "<br><small>Mốc tiếp: " + (c.titles.filter(function (q) { return q[0] > r.lv; })[0] ? "Lv " + c.titles.filter(function (q) { return q[0] > r.lv; })[0][0] + " → " + c.titles.filter(function (q) { return q[0] > r.lv; })[0][1] : "đã tối đa") + "</small>" : "") +
        "</div></div>";
    });
    $("partyList").innerHTML = html;
    paintCards($("partyList")); setTimeout(function () { if (MP.current === "party") paintCards($("partyList")); }, 600);
    MP.show("party");
  }
  function paintCards(root) {
    var d2 = Math.min(2, window.devicePixelRatio || 1);
    ART.setDpr(d2);
    Array.prototype.forEach.call(root.querySelectorAll("canvas[data-look]"), function (c) {
      var sz = 70;
      c.width = sz * d2; c.height = sz * d2; c.style.width = sz + "px"; c.style.height = sz + "px";
      var g = c.getContext("2d"); g.setTransform(d2, 0, 0, d2, 0, 0);
      var pc = PIX.pic(c.getAttribute("data-look"), +c.getAttribute("data-tier"), false, c.getAttribute("data-cls"), false);
      if (pc) { var k = Math.min(66 / pc.width, 66 / pc.height); g.drawImage(pc, (sz - pc.width * k) / 2, sz - 2 - pc.height * k, pc.width * k, pc.height * k); }
      else ART.stamp(g, ART.unitSprite(c.getAttribute("data-look"), +c.getAttribute("data-tier"), false, 64), sz / 2, sz / 2 + 2, c.getAttribute("data-flip") === "2");
    });
    ART.setDpr(dpr);
  }
  // owned = in the bag + worn
  function gearCount(k) { S.gear = S.gear || {}; return (S.gear[k] || 0) + S.units.filter(function (u) { return u.gear === k; }).length; }
  function gearMenu(id) {
    var r = S.units.filter(function (u) { return u.id === id; })[0];
    if (!r) return;
    S.gear = S.gear || {};
    var cur = r.gear && TV.GEAR[r.gear], btns = [];
    Object.keys(TV.GEAR).forEach(function (k) {
      if (!S.gear[k] || k === r.gear) return;
      var g = TV.GEAR[k];
      btns.push([g.icon + " Đeo " + g.name + " ×" + S.gear[k] + " (" + g.info + ")", function () {
        if (r.gear) S.gear[r.gear] = (S.gear[r.gear] || 0) + 1;
        S.gear[k]--; r.gear = k; sfx("select"); autosave(); partyScreen();
      }]);
    });
    if (cur) btns.push(["❌ Tháo " + cur.name, function () { S.gear[r.gear] = (S.gear[r.gear] || 0) + 1; r.gear = null; autosave(); partyScreen(); }]);
    btns.push(["↩ Quay lại", null]);
    MP.dialog("🎒 Trang bị · " + CLS[r.cls].name, (cur ? "Đang đeo: " + cur.icon + " " + cur.name + " (" + cur.info + ")" : "Chưa đeo gì.") +
      (btns.length === 1 ? "\nTúi đồ trống — đánh quái để rơi đồ hoặc mua ở 🏪 Cửa hàng." : ""), btns);
  }
  function stableScreen() {
    var beasts = S.units.filter(function (u) { return CLS[u.cls].beast; });
    var html = "";
    if (!beasts.length) html = '<p class="sub">Chưa có thú nào. Đánh thú hoang xuống dưới 35% máu rồi dùng Thú Vương Ấn để thu phục.</p>';
    beasts.forEach(function (r) {
      var c = CLS[r.cls];
      html += '<div class="btn small beast" data-act="toggleBeast" data-id="' + r.id + '"><canvas data-cls="' + r.cls + '" data-look="' + c.look + '" data-tier="0"></canvas> ' + c.name + " Lv " + r.lv + " · " + (r.rest ? "🏠 Nghỉ" : "⚔ Ra trận") + "</div>";
    });
    $("stableList").innerHTML = html;
    $("stableInfo").textContent = "Tối đa " + BEAST_SLOTS + " thú ra trận (đội tối đa " + DEPLOY + "). Bấm vào thú để đổi Ra trận / Nghỉ.";
    paintCards($("stableList"));
    MP.show("stable");
  }
  function shopScreen() {
    var html = "";
    Object.keys(ITEMS).forEach(function (k) {
      var it = ITEMS[k];
      html += '<div class="btn small item" data-act="buy" data-k="' + k + '"><img src="img/i_' + k + '.webp" alt=""><span>' + it.name + " · " + it.price + "💰 <small>" + it.info + " (có " + (S.items[k] || 0) + ")</small></span></div>";
    });
    html += '<p class="sub" style="margin:10px 0 2px">🎒 Trang bị (mỗi người đeo 1 món · quái rơi: thường ' + TV.DROP.normal + "%, nhiễm " + TV.DROP.dark + "%, trùm " + TV.DROP.boss + "%, Thú Chúa " + TV.DROP.elite + "%)</p>";
    Object.keys(TV.GEAR).forEach(function (k) {
      var g = TV.GEAR[k];
      html += '<div class="btn small item" data-act="buyGear" data-k="' + k + '"><span style="font-size:26px;width:40px;text-align:center">' + g.icon + "</span><span>" + g.name + " · " + g.price + "💰 <small>" + g.info + " (có " + gearCount(k) + ")</small></span></div>";
    });
    $("shopList").innerHTML = html;
    $("shopGold").textContent = "💰 " + S.gold + " vàng";
    MP.show("shop");
  }
  function forgeCost(lvl) { return Math.round(120 * Math.pow(lvl + 1, 1.6)); }
  function forgeScreen() {
    var html = "";
    S.units.filter(function (u) { return !CLS[u.cls].beast; }).forEach(function (r) {
      var c = CLS[r.cls];
      html += '<div class="row">' +
        '<div class="btn small" data-act="smith" data-id="' + r.id + '" data-k="wpn">⚔ ' + c.name + ": vũ khí +" + r.wpn + " → +" + (r.wpn + 1) + " · " + forgeCost(r.wpn) + "💰</div>" +
        '<div class="btn small" data-act="smith" data-id="' + r.id + '" data-k="arm">🛡 Giáp +' + r.arm + " → +" + (r.arm + 1) + " · " + forgeCost(r.arm) + "💰</div></div>";
    });
    $("forgeList").innerHTML = html;
    $("forgeGold").textContent = "💰 " + S.gold + " vàng · Vũ khí: +3 công (+3 phép cho người dùng phép) · Giáp: +2 thủ, +2 kháng, +6 máu";
    MP.show("forge");
  }
  function huntMenu() {
    var btns = [];
    TV.HUNT.forEach(function (r, i) {
      if (S.ch > r.ch) btns.push([r.name + " (Lv " + Math.max(CH[r.ch].lv, avgLv() - 1) + "+)", function () { startBattle({ kind: "hunt", region: i }); }]);
    });
    btns.push(["↩ Quay lại", null]);
    MP.dialog("🐾 Săn thú luyện cấp", "Đánh thú hoang để lên cấp và kiếm vàng. Thú không mắt đỏ: hạ dưới 35% máu rồi dùng Thú Vương Ấn để thu phục.", btns);
  }
  function saveMenu(isLoad) {
    var btns = [];
    for (var n = isLoad ? 0 : 1; n <= 3; n++) (function (n) {
      var info = slotInfo(n);
      if (isLoad && !info) return;
      btns.push([(n === 0 ? "Tự lưu" : "Ô " + n) + ": " + (info || "(trống)"), function () {
        if (isLoad) { if (loadFrom(n)) { MP.toast("Đã tải game", 1500); goWorld(); } }
        else { saveTo(n); MP.toast("💾 Đã lưu vào ô " + n, 1500); }
      }]);
    })(n);
    if (!btns.length) { MP.toast("Chưa có game nào được lưu", 1800); return; }
    btns.push(["↩ Quay lại", null]);
    MP.dialog(isLoad ? "📂 Tải game" : "💾 Lưu game", isLoad ? "" : "Game cũng tự lưu sau mỗi trận.", btns);
  }
  function help() {
    MP.dialog("📖 Cách chơi Thú Vương Ký",
      "Đánh theo lượt trên ô vuông. Mỗi lượt, mỗi người của bạn đi một lần rồi tới lượt địch.\n\n" +
      "Remote:\n• Mũi tên: di chuyển khung chọn\n• OK: chọn nhân vật → chọn ô để đi (ô xanh) → chọn hành động\n• Back: quay lại / menu trận\n• Menu: nhảy tới nhân vật chưa đi\n\n" +
      "• 🛡 Thủ (chờ): đứng thủ tới lượt sau, thủ tăng nhiều và bị đánh nhẹ hơn\n• 🎒 Vật phẩm: dùng xong vẫn được đánh hoặc dùng kỹ năng (mỗi lượt 1 lần)\n• 🤖 Tự đánh (trong menu trận): máy tự đi, dùng kỹ năng trước, hết MP thì đánh thường\n• Rừng 🌲 tăng thủ và né, nhưng đi tốn 2 bước\n• Kỹ năng tốn MP, mỗi lượt hồi 2 MP\n• Thú hoang: đánh xuống dưới 35% máu rồi dùng Thú Vương Ấn để thu phục. Thú mắt đỏ (bị nhiễm) cần Tịnh Hóa\n" +
      "• Lên cấp học kỹ năng mới; tới mốc Lv 10 / 20 / 35 nhân vật đổi danh hiệu, mạnh hơn và đổi trang phục\n" +
      "• Bản đồ: mũi tên ◀ ▶ chuyển giữa bản đồ và menu bên phải (🏪 Cửa hàng, ⚒ Lò rèn…), ▲ ▼ chọn ải / chọn mục\n" +
      "• 2 phần, 18 ải: Phần 1 Đại lục Aren (10 ải) → Phần 2 Bắc Hải (8 ải). Phá đảo Phần 1 mở Tháp Thử Thách và Phần 2\n" +
      "• 💬 Góp ý: gửi ý kiến cho đội làm game, xem câu trả lời trong \"Góp ý của tôi\"\n" +
      "• 🎒 Trang bị: 4 món (Nhẫn, Bùa, Giày, Ngọc), quái đánh rơi hoặc mua ở Cửa hàng; vào 👥 Đội hình, bấm vào nhân vật để đeo\n" +
      "• ⚠ Thú Chúa: thỉnh thoảng xuất hiện khi Săn thú / leo Tháp — rất khó, rơi trang bị " + TV.DROP.elite + "% + Linh Đan\n" +
      "• Khó quá: vào 🐾 Săn thú luyện cấp, rèn vũ khí ở ⚒ Lò rèn, mua thuốc ở 🏪 Cửa hàng\n• Game tự lưu sau mỗi trận, có 3 ô lưu tay.\n\nĐiện thoại: chạm ô để chọn; chạm thanh thông tin dưới cùng = quay lại / menu.", [["OK", null]]);
  }

  // ------------------------------------------------------------------ start
  MP.onBack = function () {
    if (MP.current === "game") { if (FIGHT.active()) { FIGHT.skip(); return true; } return backPressed(); }
    if (MP.current === "story") { if (storyNext) storyNext(); return true; }
    if (MP.current === "party" || MP.current === "stable" || MP.current === "shop" || MP.current === "forge") { goWorld(); return true; }
    if (MP.current === "world") { MP.dialog("Về menu chính?", "Game đã tự lưu.", [["☰ Về menu chính", function () { autosave(); MP.show("home"); }], ["↩ Ở lại", null]]); return true; }
    return false;
  };
  MP.onShow = function (id) {
    if (id === "game") resize();
    document.body.className = document.body.className.replace(/ ?ingame/g, "") + (id === "game" ? " ingame" : "");
    if (id === "world") setTimeout(drawWorld, 30);
    if (id === "home") { $("contBtn").style.display = store.get("tvk_last", "") !== "" && slotInfo(+store.get("tvk_last", 0)) ? "" : "none"; $("cineBtn").textContent = "🎬 Cảnh đánh: " + cineName(cineMode()); $("diffBtn").textContent = "⚖ Độ khó: " + diffName(diffMode()); }
    if (MP.song) MP.song("theme");
  };
  window.addEventListener("resize", function () { setRotation(); resize(); });
  $("story").addEventListener("click", function (e) { if (e.target.id !== "stNext" && storyNext) storyNext(); });
  function playChapter(n) {
    var c = CH[n];
    var go = function () { startBattle({ kind: "story", ch: n }); };
    if (n >= S.ch && c.pre) story(c.pre, go, c.map); else go();
  }
  MP.init({
    game: "thuvuong",
    actions: {
      cont: function () { if (loadFrom(+store.get("tvk_last", 0))) goWorld(); },
      newgame: function () {
        var go = function () {
          S = newSave(); saveTo(0);
          story([["", "Đại lục Aren — nơi con người và muôn thú từng sống hòa thuận dưới ánh trăng bạc."],
            ["", "Một ngàn năm trước, Thú Vương đã phong ấn Huyết Ma Zerath. Nay, vầng trăng lại bắt đầu nhuốm đỏ..."]], function () { goWorld(); playChapter(0); }, "peak");
        };
        if (slotInfo(0)) MP.dialog("Chơi mới?", "Bản tự lưu hiện tại sẽ bị ghi đè (3 ô lưu tay vẫn giữ nguyên).", [["▶ Chơi mới", go], ["↩ Thôi", null]]);
        else go();
      },
      load: function () { saveMenu(true); },
      help: help,
      gopy: function () { MP.feedback(); }, xfer: function () { MP.transfer(); },
      cine: function () { cineToggle(); $("cineBtn").textContent = "🎬 Cảnh đánh: " + cineName(cineMode()); },
      diff: function () { diffToggle(); $("diffBtn").textContent = "⚖ Độ khó: " + diffName(diffMode()); },
      sound: function () { MP.soundDialog(); },
      next: function () { if (storyNext) storyNext(); },
      chapter: function (el) { playChapter(+el.getAttribute("data-n")); },
      tower: function () { startBattle({ kind: "tower", floor: S.tower + 1 }); },
      page: function () { S.wpage = worldPage() ? 0 : 1; worldNav.node = null; buildWorldButtons(); drawWorld(); },
      hunt: huntMenu, party: partyScreen, stable: stableScreen, shop: shopScreen, forge: forgeScreen,
      save: function () { saveMenu(false); },
      world: goWorld,
      toggleBeast: function (el) {
        var r = S.units.filter(function (u) { return u.id === el.getAttribute("data-id"); })[0];
        if (!r) return;
        if (r.rest && S.units.filter(function (u) { return CLS[u.cls].beast && !u.rest; }).length >= BEAST_SLOTS) { MP.toast("Đã đủ " + BEAST_SLOTS + " thú ra trận, cho một con nghỉ trước", 2000); return; }
        r.rest = !r.rest; autosave(); stableScreen();
        MP.setFocus(document.querySelector('[data-id="' + r.id + '"]'));
      },
      buy: function (el) {
        var k = el.getAttribute("data-k"), it = ITEMS[k];
        if (S.gold < it.price) { MP.toast("Không đủ vàng", 1500); return; }
        S.gold -= it.price; S.items[k] = (S.items[k] || 0) + 1; sfx("select"); shopScreen();
        MP.setFocus(document.querySelector('[data-k="' + k + '"]'));
      },
      gearOf: function (el) { gearMenu(el.getAttribute("data-id")); },
      buyGear: function (el) {
        var k = el.getAttribute("data-k"), g = TV.GEAR[k];
        if (S.gold < g.price) { MP.toast("Không đủ vàng", 1500); return; }
        S.gold -= g.price; S.gear = S.gear || {}; S.gear[k] = (S.gear[k] || 0) + 1; sfx("select"); MP.toast("Đã mua " + g.name + " — vào 👥 Đội hình để đeo", 2200); shopScreen(); autosave();
      },
      smith: function (el) {
        var r = S.units.filter(function (u) { return u.id === el.getAttribute("data-id"); })[0], k = el.getAttribute("data-k");
        if (!r) return;
        if (r[k] >= 10) { MP.toast("Đã rèn tối đa (+10)", 1500); return; }
        var cost = forgeCost(r[k]);
        if (S.gold < cost) { MP.toast("Không đủ vàng (cần " + cost + ")", 1600); return; }
        S.gold -= cost; r[k]++; sfx("lvup"); forgeScreen(); autosave();
        MP.setFocus(document.querySelector('[data-id="' + r.id + '"][data-k="' + k + '"]'));
      },
    },
  });
  if (MP.songs) MP.songs({ theme: "snd/theme.mp3" });
  PIX.preload();
  FIGHT.sound = function (n) {
    if (n === "whoosh") { var s = MP.snd; if (s && s.ctx && s.sfxLevel) try { s.noiseHit(0, 0.35, 1800, 0.6, 0.25); } catch (e) { /* no sound */ } }
    else if (n === "cutin") sfx("start");
    else if (n === "crit") { sfx("hit"); sfx("kill"); }
    else if (n === "miss") sfx("no");
    else sfx(n);
  };
  MP.onShow("home");
  setRotation();
  if (MP.param("test")) window.TVG = { S: function () { return S; }, B: function () { return B; }, setS: function (s) { S = s; }, newSave: newSave, unitRec: unitRec,
    startBattle: startBattle, goWorld: goWorld, aiAct: aiAct, finishUnit: finishUnit, readyUnits: readyUnits, enemyPhase: enemyPhase, perform: perform, reachOf: reachOf, story: story, endBattle: endBattle, okPressed: okPressed, setAuto: setAuto, calcDamage: calcDamage };
  raf(frame);
})();
