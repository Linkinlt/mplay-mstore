/* Cây và Ma (folder vuon) — lane defence for TV remotes (Mplay mini game). Plain ES5 + 2D canvas.
 * Lawn: 5 rows × 9 columns drawn in perspective on a painted garden. Plants are bought with ☀ sunshine;
 * cute ghosts ("Ma") float in from the right. 50 levels (a Ghost King every 10), an endless mode and
 * plant upgrades bought with the shared Mplay coins. */
(function () {
  "use strict";
  var $ = MP.$, store = MP.store;
  var ROWS = 5, COLS = 9, LEVELS = 50;

  // ------------------------------------------------------------------ plants
  // cd: seconds before the card can be used again; hp: how much biting it takes.
  var PLANTS = [
    { id: "sun", name: "Hoa Sen Nắng", cost: 50, cd: 7, hp: 300, unlock: 1, info: "Làm ra 25 ☀ nắng mỗi 18 giây" },
    { id: "pea", name: "Bé Bắp", cost: 100, cd: 7, hp: 300, unlock: 1, info: "Bắn hạt bắp vào Ma cùng hàng" },
    { id: "wall", name: "Bí Đỏ Chắn", cost: 50, cd: 25, hp: 4000, unlock: 2, info: "Rất trâu, chặn Ma lại" },
    { id: "mine", name: "Lạc Nổ", cost: 25, cd: 25, hp: 300, unlock: 3, info: "Chôn 14 giây rồi nổ khi Ma chạm vào" },
    { id: "bomb", name: "Dừa Bom", cost: 150, cd: 45, hp: 9999, unlock: 4, info: "Nổ ngay, diệt cả vùng 3×3" },
    { id: "ice", name: "Bạc Hà Băng", cost: 175, cd: 7, hp: 300, unlock: 6, info: "Bắn hạt băng làm Ma đi chậm" },
    { id: "twin", name: "Bắp Đôi", cost: 200, cd: 7, hp: 300, unlock: 8, info: "Bắn 2 hạt bắp một lần" },
    { id: "chomp", name: "Thanh Long Há Miệng", cost: 150, cd: 7, hp: 300, unlock: 10, info: "Nuốt chửng Ma trước mặt rồi nhai 40 giây" },
    { id: "chili", name: "Ớt Hiểm Lửa", cost: 125, cd: 45, hp: 9999, unlock: 12, info: "Đốt cháy cả hàng" },
    { id: "spike", name: "Chông Tre", cost: 100, cd: 7, hp: 9999, unlock: 14, info: "Nằm dưới đất, Ma đi qua bị đâm liên tục" },
    { id: "lob", name: "Bưởi Ném", cost: 250, cd: 7, hp: 300, unlock: 17, info: "Ném bưởi vồng qua khiên, trúng rất đau" },
    { id: "thorn", name: "Sầu Riêng Gai", cost: 125, cd: 25, hp: 2600, unlock: 20, info: "Tường có gai, Ma lại gần là bị đau" },
    { id: "wind", name: "Hoa Súng Gió", cost: 100, cd: 30, hp: 9999, unlock: 24, info: "Thổi cả hàng Ma lùi lại thật xa" },
  ];
  var HOE = { id: "hoe", name: "Cuốc", cost: 0, cd: 0, info: "Nhổ cây đi" };
  var PBY = {};
  PLANTS.forEach(function (p) { PBY[p.id] = p; });

  // ------------------------------------------------------------------ ghosts
  // hp: body; arm: hat; shield: pot lid held in front (stops straight shots); spd: cells per second.
  var GHOST = {
    basic: { hp: 270, arm: 0, spd: 0.2, from: 1, w: 10, name: "Ma" },
    cone: { hp: 270, arm: 370, hat: "h_cone", spd: 0.2, from: 2, w: 6, name: "Ma nón lá" },
    runner: { hp: 270, arm: 0, spd: 0.42, from: 5, w: 4, name: "Ma lá chuối" },
    helmet: { hp: 270, arm: 650, hat: "h_helmet", spd: 0.2, from: 6, w: 4, name: "Ma mũ bảo hiểm" },
    pole: { hp: 430, arm: 0, spd: 0.4, from: 8, w: 3, name: "Ma bóng nảy" },
    bucket: { hp: 270, arm: 1100, hat: "h_bucket", spd: 0.2, from: 9, w: 3, name: "Ma đội nồi" },
    shield: { hp: 300, arm: 0, shield: 900, spd: 0.19, from: 11, w: 3, name: "Ma cầm vung" },
    basket: { hp: 500, arm: 0, spd: 0.18, from: 13, w: 2, name: "Ma gánh thúng" },
    giant: { hp: 3000, arm: 0, spd: 0.15, from: 15, w: 1, name: "Ma khổng lồ" },
    baby: { hp: 90, arm: 0, spd: 0.46, from: 999, w: 0, name: "Ma con" },
    boss: { hp: 7000, arm: 0, spd: 0.1, from: 999, w: 0, name: "Vua Ma" },
  };
  var GPIC = { basic: "z_basic", cone: "z_basic", helmet: "z_basic", bucket: "z_basic", runner: "z_runner", pole: "z_pole",
    shield: "z_shield", basket: "z_basket", giant: "z_giant", baby: "z_baby", boss: "z_boss" };
  var GSIZE = { giant: 1.32, boss: 1.4, baby: 0.62, basket: 1.1, runner: 1.05 };

  // ------------------------------------------------------------------ upgrades (shared Mplay coins)
  var UP = {};
  try { UP = JSON.parse(store.get("vuon_up", "{}")) || {}; } catch (e) { UP = {}; }
  function lvOf(id) { return Math.max(1, Math.min(5, UP[id] || 1)); }
  function upCost(id) { return lvOf(id) * 1500 + (PBY[id] ? PBY[id].unlock * 100 : 0); }
  function power(id) { return 1 + 0.2 * (lvOf(id) - 1); }

  var maxLv = Math.max(1, Math.min(LEVELS, +store.get("vuon_maxlv", 1) || 1));
  var bestEndless = +store.get("vuon_best", 0) || 0;
  var G = null;            // running level
  var speed = +store.get("vuon_speed", 1) === 2 ? 2 : 1;

  // ------------------------------------------------------------------ sound
  // Frequent sounds are spaced out: ten plants should not fire ten sounds in the same instant.
  var SFX_GAP = { shoot: 0.16, hit: 0.1, armor: 0.12, bite: 0.3, sun: 0.12, plant: 0.08, boom: 0.15, groan: 2 }, sfxLast = {};
  function sfx(n) {
    var s = MP.snd;
    if (!s || !s.ctx || s.sfxLevel === 0) return;
    var now = Date.now() / 1000;
    if (SFX_GAP[n] && sfxLast[n] && now - sfxLast[n] < SFX_GAP[n]) return;
    sfxLast[n] = now;
    try {
      var S = s.sfx;
      if (n === "plant") { s.noiseHit(0, 0.35, 500, 1, 0.12); s.tone(S, 220, 0, 0.1, 0.15, "triangle"); }
      else if (n === "shoot") s.tone(S, 420, 0, 0.05, 0.06, "sine");
      else if (n === "hit") s.noiseHit(0, 0.25, 1400, 1.5, 0.05);
      else if (n === "armor") s.tone(S, 1200, 0, 0.05, 0.07, "square");
      else if (n === "sun") [988, 1319].forEach(function (f, j) { s.tone(S, f, j * 0.05, 0.12, 0.08, "sine"); });
      else if (n === "boom") { s.noiseHit(0, 1, 300, 0.7, 0.5); s.tone(S, 70, 0, 0.4, 0.3, "sawtooth"); }
      else if (n === "chomp") { s.noiseHit(0, 0.6, 700, 1, 0.15); s.tone(S, 140, 0, 0.12, 0.2, "square"); }
      else if (n === "bite") s.noiseHit(0, 0.18, 900, 1, 0.05);
      else if (n === "groan") { s.tone(S, 520 + Math.random() * 80, 0, 0.35, 0.05, "sine"); s.tone(S, 380, 0.25, 0.4, 0.05, "sine"); }
      else if (n === "duck") [660, 520, 660].forEach(function (f, j) { s.tone(S, f, j * 0.09, 0.08, 0.12, "square"); });
      else if (n === "wave") [330, 262, 196].forEach(function (f, j) { s.tone(S, f, j * 0.18, 0.3, 0.15, "square"); });
      else if (n === "wind") s.noiseHit(0, 1.2, 600, 0.4, 0.25);
      else if (n === "poof") [880, 1175].forEach(function (f, j) { s.tone(S, f, j * 0.04, 0.08, 0.06, "sine"); });
      else if (n === "no") s.tone(S, 160, 0, 0.12, 0.12, "square");
      else MP.play(n);
    } catch (e) { /* sound is never essential */ }
  }

  // ------------------------------------------------------------------ pictures
  var IMG = {}, PICS = ["bg_day", "bg_dusk", "bg_night", "bg_field", "card", "hoe", "flag", "sunbadge", "sun", "duck", "lid",
    "b_pea", "b_ice", "b_lob", "h_cone", "h_helmet", "h_bucket", "fx_boom", "fx_fire", "fx_ice", "fx_dirt", "fx_poof", "fx_spark",
    "p_sun1", "p_wall1", "p_wall2", "p_mine0", "p_chomp1"];
  PLANTS.forEach(function (p) { PICS.push("p_" + p.id); });
  for (var gk in GPIC) if (GPIC.hasOwnProperty(gk) && PICS.indexOf(GPIC[gk]) < 0) PICS.push(GPIC[gk]);
  PICS.forEach(function (n) { var im = new Image(); im.onload = function () { BGC = null; }; im.src = "img/" + n + ".webp"; IMG[n] = im; });
  function pic(n) { var im = IMG[n]; return im && im.complete && im.naturalWidth ? im : null; }
  // where the lawn of each garden picture lies (picture pixels, 1344×756): row lines and the left/right edges
  var IW = 1344, IH = 756;
  var GEO = {
    bg_day: { rows: [270, 335, 411, 503, 613, 743], l: [341, -0.60, 370], r: [1177, 0.40, 370] },
    bg_dusk: { rows: [268, 335, 412, 503, 613, 743], l: [353, -0.508, 372], r: [1163, 0.47, 372] },
    bg_night: { rows: [273, 340, 410, 491, 590, 715], l: [345, -0.50, 372], r: [1173, 0.437, 372], night: true },
    bg_field: { rows: [262, 328, 405, 498, 603, 735], l: [345, -0.465, 262], r: [1225, 0.085, 262], tint: true },
  };
  var BGS = ["bg_day", "bg_dusk", "bg_night", "bg_field"];
  function bgFor(lv) { return BGS[Math.floor((lv - 1) / 5) % 4]; }

  // ------------------------------------------------------------------ level set-up
  function unlocked(lv) { return PLANTS.filter(function (p) { return p.unlock <= lv; }); }
  function ghostCount(lv) { return Math.min(75, Math.round(6 + lv * 1.4)); }
  function startLevel(lv, endless) {
    var cards = unlocked(endless ? maxLv : lv).map(function (p) { return { p: p, cool: 0 }; });
    cards.push({ p: HOE, cool: 0 });
    G = {
      lv: lv, endless: !!endless, wave: 0, t: 0, sun: lv === 1 && !endless ? 200 : 150, cards: cards, sel: 1 % (cards.length - 1),
      grid: [], zs: [], peas: [], suns: [], fx: [], ducks: [],
      skyT: 6, total: ghostCount(lv), spawned: 0, killed: 0, nextZ: lv === 1 ? 32 : 26,
      flags: lv >= 3 ? [0.55, 1] : [1], banner: endless ? "Vô tận · đợt 1" : "Màn " + lv + (lv % 10 === 0 ? " · Vua Ma tới!" : ""), bannerT: 2.5,
      cur: { zone: "lawn", r: 2, c: 2, card: 1 }, over: false, won: false, groanT: 5, bg: bgFor(endless ? 1 : lv),
    };
    G.sel = cards.length > 2 ? 1 : 0;
    G.plan = endless ? endlessWave(1) : makePlan(lv);
    if (endless) { G.total = 0; G.nextZ = 22; }
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) row.push(null);
      G.grid.push(row);
      G.ducks.push({ x: -0.42, run: false, used: false });
    }
    BGC = null;
    if (CW) resize();
  }

  // ------------------------------------------------------------------ simulation
  function plantAt(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS ? G.grid[r][c] : null; }
  // The order ghosts come in: a normal stream with one or two big waves (🚩); a Ghost King every 10 levels.
  function makePlan(lv) {
    var N = ghostCount(lv), plan = [];
    var waves = lv >= 3 ? [Math.round(N * 0.15), Math.round(N * 0.2)] : [Math.round(N * 0.25)];
    var normal = N - waves.reduce(function (a, b) { return a + b; }, 0);
    var parts = waves.length === 2 ? [Math.round(normal * 0.55), normal - Math.round(normal * 0.55)] : [normal];
    var gap = Math.max(3.4, 15 - lv * 0.22);
    parts.forEach(function (n, i) {
      for (var k = 0; k < n; k++) plan.push({ kind: pickKind(lv), wait: gap * (0.7 + Math.random() * 0.6) * (k < 3 && i === 0 ? 1.3 : 1) });
      if (plan.length) plan[plan.length - 1].wait = 12; // breathing room before the wave
      var w = waves[i], last = i === waves.length - 1;
      for (k = 0; k < w; k++) {
        plan.push({ kind: k === 0 ? (last && lv % 10 === 0 ? "boss" : "basic") : pickKind(lv), wait: k === w - 1 ? 16 : 0.9 + Math.random() * 0.8,
          banner: k === 0 ? (last ? (lv % 10 === 0 ? "VUA MA XUẤT HIỆN!" : "ĐỢT CUỐI!") : "Đàn Ma đông đang tới!") : null });
      }
    });
    return plan;
  }
  // Endless mode: waves keep coming, each one a bit harder; every 5th wave brings a Ghost King.
  function endlessWave(w) {
    var lvEff = Math.min(60, 3 + w * 3), n = Math.min(40, 6 + w * 2), plan = [];
    for (var k = 0; k < n; k++) plan.push({ kind: k === 0 && w % 5 === 0 ? "boss" : pickKind(lvEff), wait: k === n - 1 ? 14 : Math.max(0.7, 3.2 - w * 0.12) * (0.6 + Math.random() * 0.8),
      banner: k === 0 ? "Đợt " + w + (w % 5 === 0 ? " · Vua Ma!" : "") : null, wave: k === 0 ? w : 0 });
    return plan;
  }
  function placePlant(r, c, card) {
    var p = card.p, hp = p.hp < 9000 ? Math.round(p.hp * (p.id === "wall" || p.id === "thorn" ? power(p.id) : 1)) : p.hp;
    G.grid[r][c] = {
      id: p.id, hp: hp, max: hp, t: p.id === "sun" ? 4 : p.id === "mine" ? 14 : p.id === "bomb" || p.id === "chili" || p.id === "wind" ? 0.9 : 0,
      armed: false, eat: 0, shot: 0, born: G.t, kick: 0,
    };
    G.sun -= p.cost;
    card.cool = p.cd;
    G.fx.push({ k: "dirt", r: r, c: c + 0.5, t: 0 });
    sfx("plant");
  }
  function tryUse(r, c) {
    var card = G.cards[G.sel];
    if (card.p.id === "hoe") {
      if (G.grid[r][c]) { G.grid[r][c] = null; G.fx.push({ k: "dirt", r: r, c: c + 0.5, t: 0 }); sfx("plant"); return true; }
      sfx("no");
      return false;
    }
    if (G.grid[r][c]) { MP.toast("Ô này đã có cây", 1200); sfx("no"); return false; }
    if (card.cool > 0) { MP.toast(card.p.name + " chưa sẵn sàng", 1200); sfx("no"); return false; }
    if (G.sun < card.p.cost) { MP.toast("Thiếu ☀ nắng (cần " + card.p.cost + ")", 1400); sfx("no"); return false; }
    placePlant(r, c, card);
    return true;
  }
  function spawnGhost(kind, row, x) {
    var z = GHOST[kind];
    var hpBoost = 1 + Math.max(0, (G.endless ? G.wave * 3 : G.lv) - 20) * 0.015;
    if (kind === "boss") hpBoost *= 1 + G.lv / 60;
    G.zs.push({
      kind: kind, r: row === undefined ? (Math.random() * ROWS) | 0 : row, x: x !== undefined ? x : COLS + 0.4 + Math.random() * 0.8,
      hp: Math.round(z.hp * hpBoost), arm: z.arm, shield: z.shield || 0, spd: z.spd * (0.9 + Math.random() * 0.2), slow: 0, eating: false,
      jumped: kind !== "pole", jump: 0, smash: 0, ph: Math.random() * 6, hit: 0, onSpike: 0,
    });
    G.spawned++;
  }
  function pickKind(lv) {
    var tot = 0, k, list = [];
    for (k in GHOST) if (GHOST.hasOwnProperty(k) && GHOST[k].from <= lv) {
      var w = GHOST[k].w * (k === "basic" ? Math.max(0.3, 1 - lv * 0.02) : 1 + lv * 0.02);
      list.push([k, w]); tot += w;
    }
    var q = Math.random() * tot;
    for (var i = 0; i < list.length; i++) { q -= list[i][1]; if (q <= 0) return list[i][0]; }
    return "basic";
  }
  // kind: "pea" (straight shot: the lid takes it), "lob" (over the lid), "fire" / "boom" (everything goes)
  function damageGhost(z, n, kind) {
    z.hit = 0.15;
    if (z.shield > 0 && kind === "pea") { z.shield -= n; sfx("armor"); if (z.shield <= 0) { z.shield = 0; G.fx.push({ k: "fly", n: "lid", r: z.r, c: z.x - 0.3, t: 0 }); } return; }
    if (kind === "fire" || kind === "boom") { z.shield = 0; }
    if (z.arm > 0 && kind !== "fire") {
      z.arm -= n;
      if (z.arm < 0) { z.hp += z.arm; z.arm = 0; G.fx.push({ k: "fly", n: GHOST[z.kind].hat, r: z.r, c: z.x, t: 0 }); }
      sfx("armor");
    } else z.hp -= n;
    if (kind !== "fire" && kind !== "boom") sfx("hit");
  }
  function explodeAt(r0, c0, rad, dmg) {
    G.zs.forEach(function (z) {
      if (Math.abs(z.r - r0) <= rad && Math.abs(z.x - (c0 + 0.5)) <= rad + 0.6) { damageGhost(z, dmg, "boom"); z.arm = 0; }
    });
    G.fx.push({ k: "boom", r: r0, c: c0 + 0.5, t: 0, rad: rad });
    sfx("boom");
  }
  function step(dt) {
    if (G.over || G.won) return;
    G.t += dt;
    var r, c;
    if (G.bannerT > 0) G.bannerT -= dt;
    G.cards.forEach(function (cd) { if (cd.cool > 0) cd.cool -= dt; });
    // Sunshine falling from the sky (less at night).
    G.skyT -= dt;
    if (G.skyT <= 0) {
      G.skyT = (6 + Math.random() * 3) * (GEO[G.bg].night ? 1.7 : 1);
      G.suns.push({ x: 1 + Math.random() * (COLS - 2), y: -0.8, ty: 0.6 + Math.random() * (ROWS - 1.2), v: 25, life: 0, fly: 0 });
    }
    // Ghosts arrive by the plan (normal stream, then big waves; endless: wave after wave).
    if (G.plan.length) {
      G.nextZ -= dt;
      while (G.plan.length && G.nextZ <= 0) {
        var it = G.plan.shift();
        if (it.banner) { G.banner = it.banner; G.bannerT = 3; sfx("wave"); }
        if (it.wave) { G.wave = it.wave; if (G.endless) { G.bg = BGS[Math.floor((it.wave - 1) / 3) % 4]; BGC = null; } }
        spawnGhost(it.kind);
        G.nextZ = it.wait;
      }
    } else if (G.endless && G.zs.length < 3) { G.plan = endlessWave(G.wave + 1); G.nextZ = 6; }
    // Plants.
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      var p = G.grid[r][c];
      if (!p) continue;
      if (p.kick > 0) p.kick -= dt * 6;
      var zAhead = G.zs.some(function (z) { return z.r === r && z.x > c + 0.3 && z.x < COLS + 0.3 && z.hp > 0; });
      if (p.id === "sun") {
        p.t -= dt;
        if (p.t <= 0) { p.t = 18 * (1 - 0.08 * (lvOf("sun") - 1)); G.suns.push({ x: c + 0.5 + (Math.random() - 0.5) * 0.4, y: r + 0.2, ty: r + 0.7, v: 25, life: 0, fly: 0 }); }
      } else if (p.id === "pea" || p.id === "ice" || p.id === "twin") {
        p.shot -= dt;
        if (zAhead && p.shot <= 0) {
          p.shot = 1.3;
          p.kick = 1;
          G.peas.push({ r: r, x: c + 0.75, ice: p.id === "ice", d: Math.round(20 * power(p.id)) });
          if (p.id === "twin") p.twinT = 0.18;
          sfx("shoot");
        }
        if (p.twinT > 0) { p.twinT -= dt; if (p.twinT <= 0) G.peas.push({ r: r, x: c + 0.75, ice: false, d: Math.round(20 * power("twin")) }); }
      } else if (p.id === "lob") {
        p.shot -= dt;
        if (zAhead && p.shot <= 0) {
          var tg = null;
          G.zs.forEach(function (z) { if (z.r === r && z.x > c + 0.3 && z.x < COLS + 0.3 && z.hp > 0 && (!tg || z.x < tg.x)) tg = z; });
          if (tg) { p.shot = 2.6; p.kick = 1; G.peas.push({ r: r, x: c + 0.6, lob: true, x0: c + 0.6, tx: tg.x, t: 0, d: Math.round(45 * power("lob")) }); sfx("shoot"); }
        }
      } else if (p.id === "mine") {
        if (!p.armed) { p.t -= dt; if (p.t <= 0) p.armed = true; }
        else if (G.zs.some(function (z) { return z.r === r && Math.abs(z.x - (c + 0.5)) < 0.55 && z.hp > 0 && z.jump <= 0; })) {
          G.zs.forEach(function (z) { if (z.r === r && Math.abs(z.x - (c + 0.5)) < 0.9) damageGhost(z, Math.round(1800 * power("mine")), "boom"); });
          G.fx.push({ k: "boom", r: r, c: c + 0.5, t: 0, rad: 0.6 });
          sfx("boom");
          G.grid[r][c] = null;
        }
      } else if (p.id === "bomb") {
        p.t -= dt;
        if (p.t <= 0) { explodeAt(r, c, 1, Math.round(1800 * power("bomb"))); G.grid[r][c] = null; }
      } else if (p.id === "chili") {
        p.t -= dt;
        if (p.t <= 0) {
          G.zs.forEach(function (z) { if (z.r === r && z.x < COLS + 1) damageGhost(z, Math.round(1800 * power("chili")), "fire"); });
          G.fx.push({ k: "fire", r: r, t: 0 });
          sfx("boom");
          G.grid[r][c] = null;
        }
      } else if (p.id === "wind") {
        p.t -= dt;
        if (p.t <= 0) {
          G.zs.forEach(function (z) { if (z.r === r && z.kind !== "boss") { z.x = Math.min(COLS + 1.2, z.x + 2.6 * (0.8 + 0.2 * lvOf("wind"))); z.eating = false; } });
          G.fx.push({ k: "wind", r: r, t: 0 });
          sfx("wind");
          G.grid[r][c] = null;
        }
      } else if (p.id === "spike") {
        p.shot -= dt;
        if (p.shot <= 0) {
          p.shot = 0.5;
          G.zs.forEach(function (z) { if (z.r === r && z.hp > 0 && z.jump <= 0 && Math.abs(z.x - (c + 0.5)) < 0.55) damageGhost(z, Math.round(20 * power("spike")), "lob"); });
        }
      } else if (p.id === "chomp") {
        if (p.eat > 0) p.eat -= dt * power("chomp");
        else {
          var target = null;
          G.zs.forEach(function (z) { if (!target && z.r === r && z.x > c + 0.2 && z.x < c + 1.9 && z.hp > 0 && z.jump <= 0) target = z; });
          if (target) {
            if (target.kind === "giant" || target.kind === "boss") damageGhost(target, 400, "boom");
            else { target.hp = -9999; target.eaten = true; }
            p.eat = 40;
            sfx("chomp");
          }
        }
      }
    }
    // Shots.
    var keep = [];
    G.peas.forEach(function (pe) {
      if (pe.lob) {
        pe.t += dt / 0.85;
        pe.x = pe.x0 + (pe.tx - pe.x0) * Math.min(1, pe.t);
        if (pe.t < 1) { keep.push(pe); return; }
        var best = null;
        G.zs.forEach(function (z) { if (z.r === pe.r && z.hp > 0 && Math.abs(z.x - pe.tx) < 0.8 && (!best || Math.abs(z.x - pe.tx) < Math.abs(best.x - pe.tx))) best = z; });
        if (best) damageGhost(best, pe.d, "lob");
        G.fx.push({ k: "splash", r: pe.r, c: pe.tx, t: 0, big: 1 });
        return;
      }
      pe.x += 6.5 * dt;
      if (pe.x > COLS + 1) return;
      var hit = null;
      G.zs.forEach(function (z) {
        if (z.r === pe.r && z.hp > 0 && z.jump <= 0 && pe.x > z.x - 0.35 && pe.x < z.x + 0.35 && (!hit || z.x < hit.x)) hit = z;
      });
      if (hit) {
        damageGhost(hit, pe.d, "pea");
        if (pe.ice && hit.shield <= 0) hit.slow = 10;
        G.fx.push({ k: pe.ice ? "splashIce" : "splash", r: pe.r, c: pe.x, t: 0 });
        return;
      }
      keep.push(pe);
    });
    G.peas = keep;
    // Ghosts.
    G.zs.forEach(function (z) {
      if (z.hp <= 0) return;
      z.ph += dt * 4;
      if (z.hit > 0) z.hit -= dt;
      if (z.slow > 0) z.slow -= dt;
      var sp = z.spd * (z.slow > 0 ? 0.5 : 1);
      if (z.jump > 0) {
        // the bouncy ghost hops over the first plant
        z.jump -= dt;
        z.x -= 1.6 * dt;
        if (z.jump <= 0) { z.jumped = true; z.spd = 0.22; }
        return;
      }
      var cc = Math.floor(z.x - 0.35);
      var pl = cc >= 0 && cc < COLS && z.x - 0.35 < cc + 0.95 ? G.grid[z.r][cc] : null;
      if (pl && ((pl.id === "mine" && pl.armed) || pl.id === "spike")) {
        // they float over mines (handled by the mine) and spikes; big ghosts flatten the spikes
        if (pl.id === "spike" && (z.kind === "giant" || z.kind === "boss")) { z.onSpike += dt; if (z.onSpike > 2) { G.grid[z.r][cc] = null; z.onSpike = 0; sfx("boom"); } }
        pl = null;
      }
      if (pl) {
        if (!z.jumped) { z.jump = 0.75; return; }
        z.eating = true;
        if (z.kind === "giant" || z.kind === "boss") {
          z.smash += dt;
          if (z.smash > (z.kind === "boss" ? 1.6 : 1.2)) { G.grid[z.r][cc] = null; z.smash = 0; sfx("boom"); G.fx.push({ k: "dirt", r: z.r, c: cc + 0.5, t: 0 }); }
        } else {
          pl.hp -= 100 * dt * (z.slow > 0 ? 0.5 : 1);
          if (pl.id === "thorn") damageGhost(z, 25 * dt * power("thorn"), "lob");
          if (Math.random() < dt * 3) sfx("bite");
          if (pl.hp <= 0) G.grid[z.r][cc] = null;
        }
      } else {
        z.eating = false;
        z.x -= sp * dt;
      }
      // Reached the house.
      if (z.x < 0.15) {
        var m = G.ducks[z.r];
        if (!m.used) { m.used = true; m.run = true; sfx("duck"); }
        else if (z.x < -0.6) lose();
      }
    });
    // Ducks sweep their row once.
    G.ducks.forEach(function (m, row) {
      if (!m.run) return;
      m.x += 5 * dt;
      G.zs.forEach(function (z) { if (z.r === row && Math.abs(z.x - m.x) < 0.6) { if (z.kind === "boss") { z.hp -= 2500; z.x += 0.8; } else z.hp = -9999; } });
      if (m.x > COLS + 1) m.run = false;
    });
    // Remove the defeated: they go "poof" into butterflies; a basket ghost drops its babies.
    var alive = [];
    G.zs.forEach(function (z) {
      if (z.hp > 0) { alive.push(z); return; }
      G.killed++;
      if (!z.eaten) { G.fx.push({ k: "poof", r: z.r, c: z.x, t: 0, big: GSIZE[z.kind] || 1 }); sfx("poof"); }
      if (z.kind === "basket" && !z.eaten) for (var b = 0; b < 3; b++) { var keepN = G.zs; spawnGhost("baby", z.r, z.x + (b - 1) * 0.35); G.spawned--; alive.push(G.zs.pop()); G.zs = keepN; }
    });
    G.zs = alive;
    // Sunshine: falls, then flies to the counter by itself.
    var sk = [];
    G.suns.forEach(function (s) {
      if (s.fly > 0) {
        s.fly += dt * 2.2;
        if (s.fly >= 1) { G.sun += s.v; sfx("sun"); G.fx.push({ k: "sparkUI", t: 0 }); return; }
      } else if (s.y < s.ty) s.y = Math.min(s.ty, s.y + dt * 1.2);
      else { s.life += dt; if (s.life > 0.9) { s.fly = 0.001; s.fx = s.x; s.fy = s.y; } }
      sk.push(s);
    });
    G.suns = sk;
    G.fx.forEach(function (f) { f.t += dt; });
    G.fx = G.fx.filter(function (f) { return f.t < (f.k === "poof" ? 1.1 : f.k === "fire" ? 1 : f.k === "boom" ? 0.7 : f.k === "wind" ? 0.8 : f.k === "fly" ? 0.9 : f.k === "dirt" ? 0.6 : f.k === "sparkUI" ? 0.5 : 0.25); });
    if (G.groanT > 0) G.groanT -= dt; else { if (G.zs.length) sfx("groan"); G.groanT = 4 + Math.random() * 6; }
    // Win.
    if (!G.endless && !G.plan.length && G.zs.length === 0) win();
  }
  function lose() {
    if (G.over) return;
    G.over = true;
    sfx("lose");
    if (G.endless) {
      var coins = Math.min(5000, G.killed * 3 + G.wave * 40), rec = G.killed > bestEndless;
      if (rec) { bestEndless = G.killed; store.set("vuon_best", bestEndless); }
      if (coins > 0) MP.coins.add(coins, "Vô tận · " + G.killed + " Ma");
      MP.dialog("👻 Ma vào nhà rồi!", "Vô tận · tới đợt " + G.wave + " · hạ " + G.killed + " Ma" + (rec ? "\n🏆 Kỷ lục mới!" : "\nKỷ lục: " + bestEndless + " Ma") + "\n+" + coins + " xu", [
        ["🔁 Chơi lại", function () { startLevel(1, true); }],
        ["☰ Menu", function () { G = null; MP.show("home"); }],
      ]);
      return;
    }
    MP.dialog("👻 Ma vào nhà rồi!", "Màn " + G.lv + " · thử lại nhé.", [
      ["🔁 Chơi lại màn " + G.lv, function () { startLevel(G.lv); }],
      ["🔢 Chọn màn", buildLevels],
      ["☰ Menu", function () { G = null; MP.show("home"); }],
    ]);
  }
  function win() {
    if (G.won) return;
    G.won = true;
    sfx("win");
    var lv = G.lv, coins = 60 + lv * 8 + (lv % 10 === 0 ? 400 : 0);
    MP.coins.add(coins, "Qua màn " + lv);
    if (lv + 1 > maxLv && lv < LEVELS) { maxLv = lv + 1; store.set("vuon_maxlv", maxLv); }
    var fresh = PLANTS.filter(function (p) { return p.unlock === lv + 1; })[0];
    var msg = "Giữ được vườn! +" + coins + " xu" + (fresh ? "\n\n🌱 Cây mới: " + fresh.name + "\n" + fresh.info : "");
    if (lv >= LEVELS) msg = "🏆 Bạn đã qua hết " + LEVELS + " màn!\n+" + coins + " xu";
    setTimeout(function () {
      MP.dialog("🏆 Qua màn " + lv, msg, [
        lv < LEVELS ? ["▶ Màn " + (lv + 1), function () { startLevel(lv + 1); }] : ["🔁 Chơi lại màn " + lv, function () { startLevel(lv); }],
        ["🌱 Nâng cấp cây", function () { G = null; showUp(); }],
        ["🔢 Chọn màn", buildLevels],
        ["☰ Menu", function () { G = null; MP.show("home"); }],
      ]);
    }, 900);
  }

  // ------------------------------------------------------------------ geometry: the lawn in perspective
  var cv = $("cv"), ctx = cv.getContext("2d"), dpr = 1, CW = 0, CH = 0, K = 1, OXI = 0, OYI = 0, BAR = 0, CARD = 0, BX = 0, SUNX = 0, SUNY = 0;
  var ROT = false;
  function isTouchDev() { return ("ontouchstart" in window || navigator.maxTouchPoints > 0) && !MP.param("tv"); }
  function setRotation() {
    var want = isTouchDev() && window.innerHeight > window.innerWidth;
    if (want !== ROT) {
      ROT = want;
      document.documentElement.className = document.documentElement.className.replace(/ ?rot/g, "") + (ROT ? " rot" : "");
    }
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) { /* not allowed here */ }
  }
  function geo() { return GEO[G ? G.bg : "bg_day"]; }
  function imgY(rf) { var R = geo().rows, i = Math.max(0, Math.min(4, Math.floor(rf))); return R[i] + (R[i + 1] - R[i]) * (rf - i); }
  function sy(rf) { return OYI + imgY(rf) * K; }
  function sx(cx, rf) {
    var g = geo(), y = imgY(rf), L = g.l[0] + g.l[1] * (y - g.l[2]), R = g.r[0] + g.r[1] * (y - g.r[2]);
    return OXI + (L + (R - L) * cx / COLS) * K;
  }
  function rowH(r) { return sy(r + 1) - sy(r); }
  function resize() {
    setRotation();
    BGC = null;
    var w = ROT ? window.innerHeight : window.innerWidth, h = ROT ? window.innerWidth : window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    CW = w; CH = h;
    cv.style.width = w + "px"; cv.style.height = h + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    // The garden picture covers the screen (anchored at the bottom), but the whole lawn must stay visible.
    var g = geo(), yb = g.rows[5], Lb = g.l[0] + g.l[1] * (yb - g.l[2]), Rb = g.r[0] + g.r[1] * (yb - g.r[2]);
    K = Math.max(w / IW, h / IH);
    K = Math.min(K, (w - 16) / (Rb - Lb + 150));
    OXI = Math.round(w / 2 - K * (Lb + Rb) / 2 + K * 40);
    OXI = Math.min(0, Math.max(w - IW * K, OXI));
    if (IW * K < w) OXI = Math.round((w - IW * K) / 2);
    OYI = Math.round(h - IH * K);
    var n = G ? G.cards.length : 14;
    BAR = Math.round(Math.max(56, Math.min(h * 0.17, sy(0) - 6)));
    SUNX = BAR * 0.8; SUNY = BAR / 2;
    BX = Math.round(BAR * 1.75);
    CARD = Math.min(Math.round(BAR * 0.78), Math.floor((w - BX - 12) / n) - 6);
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function cellPath(r, c) {
    ctx.beginPath();
    ctx.moveTo(sx(c, r), sy(r)); ctx.lineTo(sx(c + 1, r), sy(r)); ctx.lineTo(sx(c + 1, r + 1), sy(r + 1)); ctx.lineTo(sx(c, r + 1), sy(r + 1)); ctx.closePath();
  }
  // draw a picture by its bottom-centre point, h tall (keeps the picture's shape)
  function drawPic(im, x, yb, h, opt) {
    var w = h * im.width / im.height;
    opt = opt || {};
    var sxk = opt.sx || 1, syk = opt.sy || 1;
    ctx.save();
    if (opt.alpha != null) ctx.globalAlpha = opt.alpha;
    ctx.translate(x, yb);
    if (opt.rot) ctx.rotate(opt.rot);
    if (opt.flip) ctx.scale(-1, 1);
    ctx.drawImage(im, -w * sxk / 2, -h * syk, w * sxk, h * syk);
    ctx.restore();
  }
  function drawMid(im, x, y, h, rot, alpha) {
    var w = h * im.width / im.height;
    ctx.save(); if (alpha != null) ctx.globalAlpha = alpha; ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.drawImage(im, -w / 2, -h / 2, w, h); ctx.restore();
  }
  // ---- the still garden picture (+ a soft checker for the rice-field picture)
  var BGC = null;
  function garden() {
    if (BGC && BGC.w === CW && BGC.h === CH && BGC.bg === G.bg) return BGC;
    var im = pic(G.bg);
    BGC = document.createElement("canvas");
    BGC.w = CW; BGC.h = CH; BGC.bg = G.bg;
    BGC.width = Math.round(CW * dpr); BGC.height = Math.round(CH * dpr);
    var g = BGC.getContext("2d");
    g.scale(dpr, dpr);
    g.fillStyle = "#4f8a34"; g.fillRect(0, 0, CW, CH);
    if (im) g.drawImage(im, OXI, OYI, IW * K, IH * K);
    else BGC.bg = "";
    var save = ctx; ctx = g;
    if (geo().tint) for (var r = 0; r < ROWS; r++) for (var c = 0; c < COLS; c++) { cellPath(r, c); g.fillStyle = (r + c) % 2 ? "rgba(0,40,0,.07)" : "rgba(255,255,200,.06)"; g.fill(); }
    if (!im) for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) { cellPath(r, c); g.fillStyle = (r + c) % 2 ? "#4f9e34" : "#5cae3c"; g.fill(); }
    ctx = save;
    // a soft shade under the card bar so the cards read on the sky
    var sg = g.createLinearGradient(0, 0, 0, BAR * 1.15);
    sg.addColorStop(0, "rgba(40,25,10,.55)"); sg.addColorStop(1, "rgba(40,25,10,0)");
    g.fillStyle = sg; g.fillRect(0, 0, CW, BAR * 1.15);
    return BGC;
  }

  // ------------------------------------------------------------------ drawing
  function plantPicName(id, p) {
    if (!p) return id === "hoe" ? "hoe" : "p_" + id;
    if (id === "wall") return p.hp / p.max < 0.3 ? "p_wall2" : p.hp / p.max < 0.65 ? "p_wall1" : "p_wall";
    if (id === "mine") return p.armed ? "p_mine" : "p_mine0";
    if (id === "chomp") return p.eat > 0 ? "p_chomp1" : "p_chomp";
    if (id === "sun") return p.t < 1.2 ? "p_sun1" : "p_sun";
    return "p_" + id;
  }
  var PH = { wall: 0.95, mine: 0.75, spike: 0.62, chili: 1.05, bomb: 0.95, thorn: 0.95, lob: 1.1, twin: 1.1, sun: 1.05 };
  // a plant standing at (x, groundY), about h tall; breathes, kicks back when it shoots
  function drawPlant(id, x, yb, h, p, t) {
    var im = pic(plantPicName(id, p));
    if (!im) { ctx.fillStyle = "#3faa36"; ctx.beginPath(); ctx.arc(x, yb - h * 0.4, h * 0.3, 0, 6.3); ctx.fill(); return; }
    h *= PH[id] || 1;
    if (!p) { drawPic(im, x, yb, h); return; }
    var br = Math.sin(t * 2.4 + x * 0.05) * 0.03, kick = p.kick > 0 ? p.kick : 0;
    if (id === "bomb" || id === "chili" || id === "wind") { var k = 1 + Math.max(0, 0.9 - p.t) * 0.4; drawPic(im, x, yb, h, { sx: k, sy: k }); return; }
    if (id === "mine" && p.armed && (t * 3 | 0) % 2) { drawPic(im, x, yb, h); ctx.fillStyle = "#ff3030"; ctx.beginPath(); ctx.arc(x, yb - h * 0.95, h * 0.05, 0, 6.3); ctx.fill(); return; }
    if (id === "sun" && p.t < 1.2) { var gl = ctx.createRadialGradient(x, yb - h * 0.55, 1, x, yb - h * 0.55, h * 0.6); gl.addColorStop(0, "rgba(255,235,120,.6)"); gl.addColorStop(1, "rgba(255,235,120,0)"); ctx.fillStyle = gl; ctx.fillRect(x - h * 0.6, yb - h * 1.15, h * 1.2, h * 1.2); }
    drawPic(im, x - kick * h * 0.06, yb, h, { sx: 1 - br * 0.5 + kick * 0.04, sy: 1 + br - kick * 0.05 });
    if (p.max < 9000 && p.hp < p.max * 0.98 && (id === "wall" || id === "thorn")) { /* the cracked pictures show the damage */ }
  }
  function drawGhost(z, t) {
    var r = z.r, x = sx(z.x, r + 0.55), yb = sy(r + 0.88), h = rowH(r) * 1.5 * (GSIZE[z.kind] || 1);
    var name = z.kind === "shield" && z.shield <= 0 ? "z_basic" : GPIC[z.kind], im = pic(name);
    var bob = Math.sin(z.ph * 0.9) * h * 0.04;
    if (z.jump > 0) bob -= Math.sin((1 - z.jump / 0.75) * Math.PI) * h * 0.55;
    // soft shadow on the grass
    ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse ? ctx.ellipse(x, yb - h * 0.02, h * 0.28, h * 0.07, 0, 0, 6.3) : ctx.arc(x, yb, h * 0.2, 0, 6.3); ctx.fill();
    if (!im) { ctx.fillStyle = "#eee"; ctx.beginPath(); ctx.arc(x, yb - h * 0.5 + bob, h * 0.3, 0, 6.3); ctx.fill(); return; }
    var lean = z.eating ? -0.12 + Math.sin(t * 10) * 0.04 : Math.sin(z.ph * 0.5) * 0.04;
    var squ = 1 + Math.sin(z.ph * 1.8) * 0.03;
    var a = z.hit > 0 ? 0.7 : 1;
    drawPic(im, x, yb - h * 0.04 + bob, h, { rot: lean, sx: 1 / squ, sy: squ, alpha: a });
    var w = h * im.width / im.height;
    // hat on the head (falls off when broken: see the "fly" effect)
    var hat = z.arm > 0 && GHOST[z.kind].hat ? pic(GHOST[z.kind].hat) : null;
    if (hat) drawMid(hat, x - w * 0.04, yb - h * 0.9 + bob, h * (z.kind === "cone" ? 0.42 : 0.38), lean, a);
    if (z.slow > 0) { var fi = pic("fx_ice"); if (fi) drawMid(fi, x, yb - h * 0.5 + bob, h * 0.7, z.ph * 0.2, 0.35); }
    if (z.kind === "boss") { // the King's health bar
      var bw = h * 0.7, f = Math.max(0, z.hp / (GHOST.boss.hp * (1 + G.lv / 60)));
      ctx.fillStyle = "rgba(0,0,0,.5)"; rr(x - bw / 2, yb - h * 1.08, bw, h * 0.06, h * 0.03); ctx.fill();
      ctx.fillStyle = "#ff5a7a"; rr(x - bw / 2, yb - h * 1.08, bw * f, h * 0.06, h * 0.03); ctx.fill();
    }
  }
  function cardRect(i) { return [BX + i * (CARD + 6), Math.round((BAR - CARD * 1.25) / 2), CARD, Math.round(CARD * 1.25)]; }
  function render() {
    if (!G) return;
    var t = G.t, r, c;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(garden(), 0, 0, CW, CH);
    // cursor
    var cu = G.cur;
    if (cu.zone === "lawn" && !G.over && !G.won && (MP.usingKeys || G.armed)) {
      cellPath(cu.r, cu.c);
      ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fill();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(2, rowH(cu.r) * 0.04); ctx.stroke();
      var sel = G.cards[G.sel], cx = sx(cu.c + 0.5, cu.r + 0.5), cyb = sy(cu.r + 0.86);
      if (!G.grid[cu.r][cu.c] && sel.p.id !== "hoe") { ctx.globalAlpha = sel.cool > 0 || G.sun < sel.p.cost ? 0.3 : 0.6; drawPlant(sel.p.id, cx, cyb, rowH(cu.r) * 1.2, null, t); ctx.globalAlpha = 1; }
      if (sel.p.id === "hoe" && pic("hoe")) drawPic(pic("hoe"), cx + rowH(cu.r) * 0.25, cyb - rowH(cu.r) * 0.3, rowH(cu.r) * 0.7, { rot: -0.4 + Math.sin(t * 6) * 0.15 });
    }
    // ducks waiting at the porch
    var dk = pic("duck");
    G.ducks.forEach(function (m, row) {
      if (m.used && !m.run) return;
      var x = sx(m.x, row + 0.6), yb = sy(row + 0.85), h = rowH(row) * 0.75;
      if (dk) drawPic(dk, x, yb + (m.run ? Math.abs(Math.sin(t * 18)) * -h * 0.08 : 0), h, { rot: m.run ? Math.sin(t * 20) * 0.08 : 0 });
    });
    // plants, ghosts and effects, row by row (back to front)
    for (r = 0; r < ROWS; r++) {
      var ph = rowH(r) * 1.12;
      for (c = 0; c < COLS; c++) {
        var p = G.grid[r][c];
        if (p && p.id === "spike") drawPlant(p.id, sx(c + 0.5, r + 0.5), sy(r + 0.88), ph, p, t);
      }
      for (c = 0; c < COLS; c++) {
        p = G.grid[r][c];
        if (!p || p.id === "spike") continue;
        drawPlant(p.id, sx(c + 0.5, r + 0.5), sy(r + 0.86), ph, p, t);
      }
      G.zs.forEach(function (z) { if (z.r === r) drawGhost(z, t); });
      G.fx.forEach(function (f) { if (f.r === r) drawFx(f); });
    }
    // shots
    G.peas.forEach(function (pe) {
      var rh = rowH(pe.r), x = sx(pe.x, pe.r + 0.5), y = sy(pe.r + 0.42);
      if (pe.lob) {
        var arc = Math.sin(Math.min(1, pe.t) * Math.PI) * rh * 1.6, bl = pic("b_lob");
        if (bl) drawMid(bl, x, y - arc, rh * 0.42, pe.t * 8); return;
      }
      var bi = pic(pe.ice ? "b_ice" : "b_pea");
      if (bi) drawMid(bi, x, y, rh * 0.26, pe.ice ? 0 : -0.6);
      else { ctx.fillStyle = pe.ice ? "#a8e6ff" : "#ffd23a"; ctx.beginPath(); ctx.arc(x, y, rh * 0.1, 0, 6.3); ctx.fill(); }
    });
    // whole-row effects
    G.fx.forEach(function (f) { if (f.k === "fire" || f.k === "wind") drawRowFx(f); });
    // sunshine
    var sp = pic("sun");
    G.suns.forEach(function (sn) {
      var x = sx(sn.x, Math.max(0, sn.y)), y = sy(Math.max(-1, sn.y)), h = rowH(2) * 0.62;
      if (sn.y < 0) y = sy(0) + sn.y * rowH(0);
      if (sn.fly > 0) { var k = Math.min(1, sn.fly), x0 = sx(sn.fx, sn.fy), y0 = sy(sn.fy); x = x0 * (1 - k) + SUNX * k; y = y0 * (1 - k) + SUNY * k; h *= 1 - k * 0.4; }
      if (sp) drawMid(sp, x, y + Math.sin(G.t * 4 + sn.x) * h * 0.04, h, Math.sin(G.t * 2 + sn.x) * 0.15);
    });
    drawBar(t);
    // banner
    if (G.bannerT > 0) {
      ctx.globalAlpha = Math.min(1, G.bannerT);
      var by = sy(2.2);
      ctx.fillStyle = "rgba(30,15,50,.55)"; ctx.fillRect(0, by - rowH(2) * 0.45, CW, rowH(2) * 0.9);
      ctx.fillStyle = /ĐỢT|Đàn|VUA|Vua/.test(G.banner) ? "#ff8fa8" : "#ffe14d";
      ctx.font = "800 " + Math.round(rowH(2) * 0.5) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.strokeStyle = "#3a1650"; ctx.lineWidth = Math.max(3, rowH(2) * 0.06); ctx.strokeText(G.banner, CW / 2, by); ctx.fillText(G.banner, CW / 2, by);
      ctx.globalAlpha = 1;
    }
  }
  function drawFx(f) {
    var rh = rowH(f.r), x = sx(f.c, f.r + 0.5), y = sy(f.r + 0.55), im;
    if (f.k === "boom") {
      var k = f.t / 0.7; im = pic("fx_boom");
      if (im) drawMid(im, x, y, rh * (1.2 + f.rad * 1.6) * (0.6 + k * 0.6), 0, k < 0.5 ? 1 : (1 - k) * 2);
    } else if (f.k === "poof") {
      im = pic("fx_poof"); var kp = f.t / 1.1;
      if (im) drawMid(im, x, y - rh * 0.4 - kp * rh * 0.6, rh * 1.2 * (f.big || 1) * (0.7 + kp * 0.5), 0, kp < 0.6 ? 1 : (1 - kp) / 0.4);
    } else if (f.k === "dirt") {
      im = pic("fx_dirt"); if (im) drawMid(im, x, sy(f.r + 0.8), rh * 0.8 * (0.8 + f.t), 0, 1 - f.t / 0.6);
    } else if (f.k === "splash" || f.k === "splashIce") {
      im = pic(f.k === "splashIce" ? "fx_ice" : "fx_spark");
      if (im) drawMid(im, x, sy(f.r + 0.42), rh * (f.big ? 0.9 : 0.42) * (0.7 + f.t * 2), 0, 1 - f.t / 0.25);
    } else if (f.k === "fly") { // a hat or lid knocked off: it spins away
      im = pic(f.n); var kf = f.t / 0.9;
      if (im) drawMid(im, x + kf * rh * 0.8, sy(f.r - 0.1) - Math.sin(kf * Math.PI) * rh * 0.8 + kf * rh, rh * 0.45, kf * 6, 1 - kf);
    }
  }
  function drawRowFx(f) {
    var r = f.r, rh = rowH(r);
    if (f.k === "fire") {
      var im = pic("fx_fire"), a = f.t < 0.7 ? 1 : (1 - f.t) / 0.3;
      if (im) for (var c = 0; c < COLS; c += 1.5) drawPic(im, sx(c + 0.75, r + 0.5), sy(r + 0.92), rh * (0.9 + Math.sin(c * 3 + f.t * 20) * 0.1), { alpha: a });
    } else if (f.k === "wind") {
      ctx.strokeStyle = "rgba(220,255,240," + (1 - f.t / 0.8) + ")"; ctx.lineWidth = Math.max(2, rh * 0.05); ctx.lineCap = "round";
      for (var i = 0; i < 6; i++) {
        var y = sy(r + 0.2 + i * 0.12), x0 = sx(f.t * COLS * 1.4 - 2 + i * 0.3, r + 0.5);
        ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo(x0 + rh * 0.8, y - rh * 0.15, x0 + rh * 1.6, y); ctx.stroke();
      }
    }
  }
  function drawBar(t) {
    // sunshine counter
    var sb = pic("sunbadge"), bh = BAR * 0.86, bx = BAR * 0.12, by = BAR * 0.07;
    if (sb) drawMid(sb, bx + bh / 2, by + bh / 2, bh); else { ctx.fillStyle = "#6a4420"; ctx.beginPath(); ctx.arc(bx + bh / 2, by + bh / 2, bh / 2, 0, 6.3); ctx.fill(); }
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "#5a3412"; ctx.lineWidth = Math.max(3, bh * 0.07);
    ctx.font = "900 " + Math.round(bh * 0.34) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.strokeText(G.sun, bx + bh / 2, by + bh * 0.84); ctx.fillText(G.sun, bx + bh / 2, by + bh * 0.84);
    G.fx.forEach(function (f) { if (f.k === "sparkUI" && pic("fx_spark")) drawMid(pic("fx_spark"), bx + bh / 2, by + bh / 2, bh * (0.8 + f.t * 2), f.t * 4, 1 - f.t / 0.5); });
    // cards
    var fr = pic("card");
    G.cards.forEach(function (cd, i) {
      var q = cardRect(i), x = q[0], y = q[1], w = q[2], h = q[3];
      var ok = cd.p.id === "hoe" || (cd.cool <= 0 && G.sun >= cd.p.cost);
      if (fr) ctx.drawImage(fr, x, y, w, h); else { ctx.fillStyle = "#f3e2b8"; rr(x, y, w, h, w * 0.1); ctx.fill(); }
      drawPlant(cd.p.id, x + w / 2, y + h * (cd.p.cost ? 0.72 : 0.84), w * (cd.p.id === "hoe" ? 0.62 : 0.74), null, 0);
      if (!ok) { ctx.fillStyle = "rgba(40,30,20,.45)"; rr(x, y, w, h, w * 0.1); ctx.fill(); }
      if (cd.p.cost) {
        ctx.fillStyle = "#4a2a08"; ctx.font = "800 " + Math.round(w * 0.24) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(cd.p.cost, x + w / 2, y + h * 0.86);
      }
      if (cd.cool > 0) { ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(x + w * 0.08, y + h * 0.08, w * 0.84, h * 0.84 * Math.min(1, cd.cool / cd.p.cd)); }
      var lv = cd.p.cost ? lvOf(cd.p.id) : 1;
      if (lv > 1) { ctx.fillStyle = "#ffd23f"; ctx.font = "900 " + Math.round(w * 0.2) + "px sans-serif"; ctx.fillText("★" + lv, x + w * 0.72, y + h * 0.12); }
      if (i === G.sel && (MP.usingKeys || G.armed)) { ctx.strokeStyle = "#ffe14d"; ctx.lineWidth = Math.max(3, w * 0.08); rr(x - 3, y - 3, w + 6, h + 6, w * 0.14); ctx.stroke(); }
      if (G.cur.zone === "bar" && i === G.cur.card) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; rr(x - 7, y - 7, w + 14, h + 14, w * 0.16); ctx.stroke(); }
    });
    // progress + level name (right, under the cards)
    var pw = Math.min(CW * 0.22, BAR * 2.6), ph = BAR * 0.2, px0 = CW - pw - BAR * 0.2, py = BAR * 1.02;
    var frac = G.endless ? 1 : Math.min(1, G.spawned / G.total);
    ctx.fillStyle = "rgba(30,20,10,.7)"; rr(px0, py, pw, ph, ph / 2); ctx.fill();
    ctx.fillStyle = "#8be04a"; if (frac > 0) { rr(px0 + pw * (1 - frac), py, pw * frac, ph, ph / 2); ctx.fill(); }
    var fl = pic("flag");
    if (!G.endless && fl) G.flags.forEach(function (f) { drawPic(fl, px0 + pw * (1 - f) + ph * 0.3, py + ph, ph * 1.8); });
    var selc = G.cards[G.sel];
    ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.font = "700 " + Math.round(ph * 0.9) + "px sans-serif";
    ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(30,15,5,.8)"; ctx.lineWidth = 3;
    var txt = (G.endless ? "Vô tận · đợt " + Math.max(1, G.wave) + " · " + G.killed + " Ma" : "Màn " + G.lv) + (speed === 2 ? " ⏩x2" : "") + "  ·  " + selc.p.name;
    ctx.strokeText(txt, px0 - 10, py + ph / 2); ctx.fillText(txt, px0 - 10, py + ph / 2);
  }

  // ------------------------------------------------------------------ input
  function moveCursor(dir) {
    var cu = G.cur, n = G.cards.length;
    if (cu.zone === "bar") {
      if (dir === "left") cu.card = (cu.card + n - 1) % n;
      if (dir === "right") cu.card = (cu.card + 1) % n;
      G.sel = cu.card;
      if (dir === "down") cu.zone = "lawn";
      return;
    }
    if (dir === "up" && cu.r === 0) { cu.zone = "bar"; cu.card = G.sel; return; }
    if (dir === "up" && cu.r > 0) cu.r--;
    if (dir === "down" && cu.r < ROWS - 1) cu.r++;
    if (dir === "left" && cu.c > 0) cu.c--;
    if (dir === "right" && cu.c < COLS - 1) cu.c++;
  }
  function nextCard() {
    // Menu key: jump to the next card that can be used now.
    for (var i = 1; i <= G.cards.length; i++) {
      var k = (G.sel + i) % G.cards.length, cd = G.cards[k];
      if (cd.p.id === "hoe" || (cd.cool <= 0 && G.sun >= cd.p.cost)) { G.sel = k; G.cur.card = k; sfx("select"); return; }
    }
  }
  MP.onGameKey = function (dir, ok) {
    if (!G || G.over || G.won) return false;
    if (dir) { moveCursor(dir); return true; }
    if (ok) {
      if (G.cur.zone === "bar") { G.sel = G.cur.card; G.cur.zone = "lawn"; sfx("select"); }
      else tryUse(G.cur.r, G.cur.c);
      return true;
    }
    return false;
  };
  MP.onMenuKey = function () { if (MP.current === "game" && G && !MP.dialogOpen()) { nextCard(); return true; } return false; };
  // Touch: tap a card (it lights up), then a cell; tapping sunshine picks it up and never plants.
  function cellAt(x, y) {
    for (var r = 0; r < ROWS; r++) {
      if (y >= sy(r) && y < sy(r + 1)) {
        var l = sx(0, r + 0.5), rr2 = sx(COLS, r + 0.5), c = Math.floor((x - l) / ((rr2 - l) / COLS));
        return c >= 0 && c < COLS ? [r, c] : null;
      }
    }
    return null;
  }
  function tap(e) {
    if (!G || MP.dialogOpen() || G.over || G.won) return;
    var pt = e.changedTouches ? e.changedTouches[0] : e, x, y;
    if (ROT) { x = pt.clientY; y = window.innerWidth - pt.clientX; }
    else { var rect = cv.getBoundingClientRect(); x = pt.clientX - rect.left; y = pt.clientY - rect.top; }
    if (e.cancelable) e.preventDefault();
    MP.usingKeys = false;
    for (var i = 0; i < G.cards.length; i++) {
      var q = cardRect(i);
      if (x >= q[0] - 3 && x <= q[0] + q[2] + 3 && y >= q[1] - 3 && y <= q[1] + q[3] + 3) {
        if (G.armed && G.sel === i) { G.armed = false; sfx("select"); return; } // tap again: put it back
        G.sel = i; G.cur.card = i; G.armed = true; sfx("select");
        return;
      }
    }
    for (i = 0; i < G.suns.length; i++) {
      var sn = G.suns[i];
      if (sn.fly > 0 || sn.y < 0) continue;
      var dx = sx(sn.x, sn.y) - x, dy = sy(sn.y) - y, rad = rowH(2) * 0.5;
      if (dx * dx + dy * dy < rad * rad) { sn.fly = 0.001; sn.fx = sn.x; sn.fy = sn.y; return; }
    }
    var cell = cellAt(x, y);
    if (!cell) return;
    G.cur.zone = "lawn"; G.cur.r = cell[0]; G.cur.c = cell[1];
    if (!G.armed) { MP.toast("👆 Chạm vào thẻ cây ở trên trước, rồi chạm ô cỏ", 1600); return; }
    if (tryUse(cell[0], cell[1])) G.armed = false;
  }
  if (window.PointerEvent) cv.addEventListener("pointerdown", tap);
  else { cv.addEventListener("touchstart", tap); cv.addEventListener("mousedown", tap); }

  // ------------------------------------------------------------------ loop
  var raf = window.requestAnimationFrame || window.webkitRequestAnimationFrame || function (f) { return setTimeout(f, 16); };
  var last = 0, acc = 0;
  function frame() {
    raf(frame);
    if (MP.current !== "game" || !G) { last = 0; return; }
    var now = Date.now(), dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    if (!MP.dialogOpen()) {
      acc += dt * speed;
      var n = 0;
      while (acc >= 1 / 30 && n < 8) { step(1 / 30); acc -= 1 / 30; n++; }
    }
    render();
  }

  // ------------------------------------------------------------------ menus
  function play(lv, endless) {
    startLevel(lv, endless);
    MP.show("game");
    resize();
  }
  function pause() {
    MP.dialog("⏸ Tạm dừng", (G.endless ? "Vô tận · đợt " + G.wave : "Màn " + G.lv) + " · ☀ " + G.sun, [
      ["▶ Chơi tiếp", null],
      [speed === 2 ? "🐢 Tốc độ thường" : "⏩ Tốc độ x2", function () { speed = speed === 2 ? 1 : 2; store.set("vuon_speed", speed); }],
      ["🔁 Chơi lại", function () { startLevel(G.lv, G.endless); }],
      ["🔢 Chọn màn", buildLevels],
      ["📖 Cách chơi", help],
      ["🔊 Âm thanh", function () { MP.soundDialog(); }],
      ["☰ Về menu", function () { G = null; MP.show("home"); }],
    ]);
  }
  function help() {
    MP.dialog("📖 Cách chơi Cây và Ma",
      "Đàn Ma tinh nghịch bay từ phải sang trái. Trồng cây để chặn, đừng để Ma vào nhà.\n" +
      "Mỗi hàng có một chú Vịt Con Bảo Vệ lao ra cứu một lần.\n\n" +
      "Remote / tay cầm:\n• Mũi tên: di chuyển ô trên bãi cỏ\n• OK: trồng cây đang chọn vào ô\n" +
      "• Đi lên quá hàng trên cùng: vào thanh thẻ cây, ◀ ▶ chọn, OK hoặc ▼ để quay xuống\n" +
      "• Menu (tay cầm X / Y): đổi nhanh sang cây kế tiếp mua được\n• Back: tạm dừng (có tốc độ x2)\n\n" +
      "☀ Nắng rơi từ trời và từ Hoa Sen Nắng, tự bay về bộ đếm. Ban đêm ít nắng hơn: trồng nhiều Sen!\n" +
      "Màn 10, 20, 30, 40, 50 có Vua Ma. Ma đội nón, mũ, nồi: bắn rơi mũ trước. Ma cầm vung: dùng Bưởi Ném hoặc bom.\n" +
      "Ma gánh thúng bị hạ sẽ thả ra 3 Ma con.\n\n" +
      "Cây: " + PLANTS.map(function (p) { return p.name + " (" + p.cost + "☀, mở ở màn " + p.unlock + "): " + p.info; }).join("\n") +
      "\nCuốc: nhổ cây đi.\n\n🌱 Nâng cấp cây bằng xu ở menu: cây cấp cao bắn mạnh hơn, trâu hơn.\n♾ Vô tận: Ma kéo tới mãi, càng lâu càng đông.\n\nĐiện thoại: chạm vào thẻ cây rồi chạm ô cỏ.", [["OK", null]]);
  }
  function buildLevels() {
    var html = "";
    for (var i = 1; i <= LEVELS; i++) html += '<div class="btn' + (i > maxLv ? " locked" : "") + (i % 10 === 0 ? " boss" : "") + '" data-act="pick" data-n="' + i + '">' + i + "</div>";
    $("levelGrid").innerHTML = html;
    $("levelsInfo").textContent = "Đã mở tới màn " + maxLv + ". Qua màn mới mở màn tiếp theo. Màn có 👑 là gặp Vua Ma.";
    G = null;
    MP.show("levels");
    MP.setFocus(document.querySelector('#levelGrid .btn[data-n="' + maxLv + '"]'));
  }
  // ---- plant upgrades
  function showUp(focusId) {
    var html = "";
    PLANTS.forEach(function (p) {
      var lv = lvOf(p.id), open = p.unlock <= maxLv, max = lv >= 5;
      html += '<div class="btn ucard' + (open ? "" : " locked") + '" data-act="up" data-id="' + p.id + '">' +
        '<img src="img/p_' + p.id + '.webp" alt=""><b>' + MP.esc(p.name) + "</b><span class='st'>" + "★★★★★".slice(0, lv) + "<i>" + "★★★★★".slice(lv) + "</i></span>" +
        "<small>" + (open ? (max ? "Cấp tối đa" : "💰 " + MP.fmt(upCost(p.id))) : "🔒 Mở ở màn " + p.unlock) + "</small></div>";
    });
    $("upGrid").innerHTML = html;
    $("upInfo").textContent = "Mỗi cấp: +20% sức mạnh (bắn mạnh hơn, tường trâu hơn, sen ra nắng nhanh hơn). Tối đa 5 sao. Xu: " + MP.fmt(MP.coins.get());
    MP.show("up");
    var el = focusId && document.querySelector('#upGrid .ucard[data-id="' + focusId + '"]');
    if (el) MP.setFocus(el);
  }
  function buyUp(el) {
    var id = el.getAttribute("data-id"), p = PBY[id];
    if (p.unlock > maxLv) { MP.toast("🔒 Qua màn " + (p.unlock - 1) + " để mở " + p.name); return; }
    if (lvOf(id) >= 5) { MP.toast(p.name + " đã đạt cấp tối đa"); return; }
    var cost = upCost(id);
    if (MP.coins.get() < cost) { MP.toast("Chưa đủ xu (cần " + MP.fmt(cost) + ")"); return; }
    MP.coins.add(-cost, "Nâng cấp " + p.name);
    UP[id] = lvOf(id) + 1; store.set("vuon_up", JSON.stringify(UP));
    sfx("win"); MP.toast("🌱 " + p.name + " lên " + UP[id] + " sao!");
    showUp(id);
  }
  MP.onBack = function () {
    if (MP.current === "game" && G && !G.over && !G.won) {
      if (G.cur.zone === "bar") { G.cur.zone = "lawn"; return true; }
      pause(); return true;
    }
    if (MP.current === "levels" || MP.current === "up") { MP.show("home"); return true; }
    return false;
  };
  function homeText() {
    $("contBtn").textContent = "▶ Chơi tiếp (màn " + maxLv + ")";
    $("endBtn").textContent = "♾ Vô tận" + (bestEndless ? " (kỷ lục " + bestEndless + " Ma)" : "");
  }
  MP.onShow = function (id) {
    setRotation();
    document.body.className = document.body.className.replace(/ ?ingame/g, "") + (id === "game" ? " ingame" : "");
    if (id === "game") resize();
    if (id === "home") homeText();
  };
  window.addEventListener("resize", function () { setRotation(); if (MP.current === "game") resize(); });
  setRotation();
  MP.init({
    game: "vuon",
    actions: {
      cont: function () { play(maxLv); },
      endless: function () { play(1, true); },
      levels: buildLevels,
      upgrades: function () { showUp(); },
      up: buyUp,
      pick: function (el) {
        var n = +el.getAttribute("data-n");
        if (n > maxLv) { MP.toast("🔒 Qua màn " + (n - 1) + " để mở màn " + n); return; }
        play(n);
      },
      help: help,
      sound: function () { MP.soundDialog(); },
      home: function () { MP.show("home"); },
    },
  });
  MP.songs({ game: "snd/game.mp3" }); MP.song("game");
  homeText();
  if (MP.param("test")) window.VG = { render: function () { render(); }, geo: function () { return { K: K, OXI: OXI, OYI: OYI, card0: cardRect(0), rot: ROT, bar: BAR }; }, G: function () { return G; }, step: step, startLevel: startLevel, spawn: spawnGhost, place: function (r, c, id) { var cd = { p: PBY[id], cool: 0 }; G.sun += cd.p.cost; placePlant(r, c, cd); }, setBg: function (b) { G.bg = b; BGC = null; resize(); } };
  raf(frame);
})();
