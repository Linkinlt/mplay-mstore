/* Cây và Ma (folder vuon) — lane defence for TV remotes (Mplay mini game). Plain ES5 + 2D canvas.
 * Lawn: 5 rows × 9 columns. Plants are bought with ⚡ sun points; zombies walk in from the right. */
(function () {
  "use strict";
  var $ = MP.$, store = MP.store;
  var ROWS = 5, COLS = 9, LEVELS = 50;

  // ------------------------------------------------------------------ plants
  // cd: seconds before the card can be used again; hp: how much biting it takes.
  var PLANTS = [
    { id: "sun", name: "Hoa Nắng", cost: 50, cd: 7, hp: 300, unlock: 1, info: "Làm ra 25 ⚡ mỗi 18 giây" },
    { id: "pea", name: "Đậu Bắn", cost: 100, cd: 7, hp: 300, unlock: 1, info: "Bắn hạt đậu vào xác sống cùng hàng" },
    { id: "wall", name: "Khoai Tường", cost: 50, cd: 25, hp: 4000, unlock: 2, info: "Rất trâu, chặn xác sống lại" },
    { id: "mine", name: "Mìn Khoai", cost: 25, cd: 25, hp: 300, unlock: 3, info: "Chôn 14 giây rồi nổ khi bị chạm" },
    { id: "bomb", name: "Dưa Bom", cost: 150, cd: 45, hp: 9999, unlock: 4, info: "Nổ ngay, diệt cả vùng 3×3" },
    { id: "ice", name: "Đậu Băng", cost: 175, cd: 7, hp: 300, unlock: 6, info: "Bắn hạt băng làm xác sống đi chậm" },
    { id: "twin", name: "Đậu Đôi", cost: 200, cd: 7, hp: 300, unlock: 8, info: "Bắn 2 hạt một lần" },
    { id: "chomp", name: "Hoa Ăn Thịt", cost: 150, cd: 7, hp: 300, unlock: 10, info: "Nuốt chửng xác sống trước mặt, rồi nhai 40 giây" },
    { id: "chili", name: "Ớt Lửa", cost: 125, cd: 45, hp: 9999, unlock: 12, info: "Đốt cháy cả hàng" },
  ];
  var SHOVEL = { id: "shovel", name: "Xẻng", cost: 0, cd: 0, info: "Nhổ cây đi" };
  var PBY = {};
  PLANTS.forEach(function (p) { PBY[p.id] = p; });

  // ------------------------------------------------------------------ zombies
  // hp: body; arm: extra head gear; spd: cells per second.
  var ZOMB = {
    basic: { hp: 270, arm: 0, spd: 0.2, from: 1, w: 10, name: "Xác sống" },
    cone: { hp: 270, arm: 370, spd: 0.2, from: 2, w: 6, name: "Đội nón" },
    runner: { hp: 270, arm: 0, spd: 0.4, from: 5, w: 4, name: "Chạy nhanh" },
    pole: { hp: 430, arm: 0, spd: 0.4, from: 8, w: 3, name: "Nhảy sào" },
    bucket: { hp: 270, arm: 1100, spd: 0.2, from: 7, w: 3, name: "Đội xô" },
    giant: { hp: 3000, arm: 0, spd: 0.15, from: 15, w: 1, name: "Khổng lồ" },
  };

  var maxLv = Math.max(1, Math.min(LEVELS, +store.get("vuon_maxlv", 1) || 1));
  var G = null;            // running level
  var speed = +store.get("vuon_speed", 1) === 2 ? 2 : 1;

  // ------------------------------------------------------------------ sound
  // Frequent sounds are spaced out: ten pea plants should not fire ten sounds in the same instant.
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
      else if (n === "shoot") s.tone(S, 380, 0, 0.05, 0.06, "sine");
      else if (n === "hit") s.noiseHit(0, 0.25, 1400, 1.5, 0.05);
      else if (n === "armor") s.tone(S, 1200, 0, 0.05, 0.07, "square");
      else if (n === "sun") [988, 1319].forEach(function (f, j) { s.tone(S, f, j * 0.05, 0.12, 0.08, "sine"); });
      else if (n === "boom") { s.noiseHit(0, 1, 300, 0.7, 0.5); s.tone(S, 70, 0, 0.4, 0.3, "sawtooth"); }
      else if (n === "chomp") { s.noiseHit(0, 0.6, 700, 1, 0.15); s.tone(S, 140, 0, 0.12, 0.2, "square"); }
      else if (n === "bite") s.noiseHit(0, 0.18, 900, 1, 0.05);
      else if (n === "groan") s.tone(S, 110 + Math.random() * 40, 0, 0.6, 0.06, "sawtooth");
      else if (n === "mower") s.tone(S, 160, 0, 0.8, 0.12, "sawtooth");
      else if (n === "wave") [330, 262, 196].forEach(function (f, j) { s.tone(S, f, j * 0.18, 0.3, 0.15, "square"); });
      else if (n === "no") s.tone(S, 160, 0, 0.12, 0.12, "square");
      else MP.play(n);
    } catch (e) { /* sound is never essential */ }
  }

  // ------------------------------------------------------------------ level set-up
  function unlocked(lv) { return PLANTS.filter(function (p) { return p.unlock <= lv; }); }
  function zombieCount(lv) { return Math.min(75, Math.round(6 + lv * 1.4)); }
  function startLevel(lv) {
    var cards = unlocked(lv).map(function (p) { return { p: p, cool: 0 }; });
    cards.push({ p: SHOVEL, cool: 0 });
    G = {
      lv: lv, t: 0, sun: lv === 1 ? 200 : 150, cards: cards, sel: 1 % (cards.length - 1),
      grid: [], zs: [], peas: [], suns: [], fx: [], mowers: [],
      skyT: 6, total: zombieCount(lv), spawned: 0, killed: 0, nextZ: lv === 1 ? 32 : 26,
      flags: lv >= 3 ? [0.55, 1] : [1], banner: "Màn " + lv, bannerT: 2.5,
      cur: { zone: "lawn", r: 2, c: 2, card: 1 }, over: false, won: false, groanT: 5,
    };
    G.sel = cards.length > 2 ? 1 : 0;
    G.plan = makePlan(lv);
    if (CW) resize();
    for (var r = 0; r < ROWS; r++) {
      var row = [];
      for (var c = 0; c < COLS; c++) row.push(null);
      G.grid.push(row);
      G.mowers.push({ x: -0.38, run: false, used: false });
    }
  }

  // ------------------------------------------------------------------ simulation
  function plantAt(r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS ? G.grid[r][c] : null; }
  // The order zombies come in: a normal stream with one or two big waves (🚩).
  function makePlan(lv) {
    var N = zombieCount(lv), plan = [];
    var waves = lv >= 3 ? [Math.round(N * 0.15), Math.round(N * 0.2)] : [Math.round(N * 0.25)];
    var normal = N - waves.reduce(function (a, b) { return a + b; }, 0);
    var parts = waves.length === 2 ? [Math.round(normal * 0.55), normal - Math.round(normal * 0.55)] : [normal];
    var gap = Math.max(3.4, 15 - lv * 0.22);
    var save = G; G = { lv: lv }; // pickKind reads the level
    parts.forEach(function (n, i) {
      for (var k = 0; k < n; k++) plan.push({ kind: pickKind(), wait: gap * (0.7 + Math.random() * 0.6) * (k < 3 && i === 0 ? 1.3 : 1) });
      if (plan.length) plan[plan.length - 1].wait = 12; // breathing room before the wave
      var w = waves[i];
      for (k = 0; k < w; k++) {
        plan.push({ kind: k === 0 ? "basic" : pickKind(), wait: k === w - 1 ? 16 : 0.9 + Math.random() * 0.8,
          banner: k === 0 ? (i === waves.length - 1 ? "ĐỢT CUỐI!" : "Đàn xác sống đông đang tới!") : null });
      }
    });
    G = save;
    return plan;
  }
  function placePlant(r, c, card) {
    var p = card.p;
    G.grid[r][c] = {
      id: p.id, hp: p.hp, max: p.hp, t: p.id === "sun" ? 4 : p.id === "mine" ? 14 : p.id === "bomb" || p.id === "chili" ? 0.9 : 0,
      armed: false, eat: 0, shot: 0, born: G.t,
    };
    G.sun -= p.cost;
    card.cool = p.cd;
    sfx("plant");
  }
  function tryUse(r, c) {
    var card = G.cards[G.sel];
    if (card.p.id === "shovel") {
      if (G.grid[r][c]) { G.grid[r][c] = null; sfx("plant"); return true; }
      sfx("no");
      return false;
    }
    if (G.grid[r][c]) { MP.toast("Ô này đã có cây", 1200); sfx("no"); return false; }
    if (card.cool > 0) { MP.toast(card.p.name + " chưa sẵn sàng", 1200); sfx("no"); return false; }
    if (G.sun < card.p.cost) { MP.toast("Thiếu ⚡ nắng (cần " + card.p.cost + ")", 1400); sfx("no"); return false; }
    placePlant(r, c, card);
    return true;
  }
  function spawnZombie(kind, row) {
    var z = ZOMB[kind];
    var hpBoost = 1 + Math.max(0, G.lv - 20) * 0.015;
    G.zs.push({
      kind: kind, r: row === undefined ? (Math.random() * ROWS) | 0 : row, x: COLS + 0.4 + Math.random() * 0.8,
      hp: Math.round(z.hp * hpBoost), arm: z.arm, spd: z.spd * (0.9 + Math.random() * 0.2), slow: 0, eating: false,
      jumped: kind !== "pole", jump: 0, smash: 0, ph: Math.random() * 6,
    });
    G.spawned++;
  }
  function pickKind() {
    var tot = 0, k, list = [];
    for (k in ZOMB) if (ZOMB.hasOwnProperty(k) && ZOMB[k].from <= G.lv) {
      var w = ZOMB[k].w * (k === "basic" ? Math.max(0.3, 1 - G.lv * 0.02) : 1 + G.lv * 0.02);
      list.push([k, w]); tot += w;
    }
    var q = Math.random() * tot;
    for (var i = 0; i < list.length; i++) { q -= list[i][1]; if (q <= 0) return list[i][0]; }
    return "basic";
  }
  function damageZombie(z, n, kind) {
    if (z.arm > 0 && kind !== "fire") {
      z.arm -= n;
      if (z.arm < 0) { z.hp += z.arm; z.arm = 0; }
      sfx("armor");
    } else z.hp -= n;
    if (kind !== "fire" && kind !== "boom") sfx("hit");
  }
  function explodeAt(r0, c0, rad, dmg) {
    G.zs.forEach(function (z) {
      if (Math.abs(z.r - r0) <= rad && Math.abs(z.x - (c0 + 0.5)) <= rad + 0.6) { z.hp -= dmg; z.arm = 0; }
    });
    G.fx.push({ k: "boom", r: r0, c: c0 + 0.5, t: 0, rad: rad });
    sfx("boom");
  }
  function step(dt) {
    if (G.over || G.won) return;
    G.t += dt;
    var r, c, i;
    if (G.bannerT > 0) G.bannerT -= dt;
    G.cards.forEach(function (cd) { if (cd.cool > 0) cd.cool -= dt; });
    // Sun falling from the sky.
    G.skyT -= dt;
    if (G.skyT <= 0) {
      G.skyT = 6 + Math.random() * 3;
      G.suns.push({ x: 1 + Math.random() * (COLS - 2), y: -0.6, ty: 0.6 + Math.random() * (ROWS - 1.2), v: 25, life: 0, fly: 0 });
    }
    // Zombies arrive by the plan made at the start (normal stream, then big waves).
    if (G.plan.length) {
      G.nextZ -= dt;
      while (G.plan.length && G.nextZ <= 0) {
        var it = G.plan.shift();
        if (it.banner) { G.banner = it.banner; G.bannerT = 3; sfx("wave"); }
        spawnZombie(it.kind);
        G.nextZ = it.wait;
      }
    }
    // Plants.
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      var p = G.grid[r][c];
      if (!p) continue;
      if (p.kick > 0) p.kick -= dt * 6;
      var zAhead = G.zs.some(function (z) { return z.r === r && z.x > c + 0.3 && z.x < COLS + 0.3 && z.hp > 0; });
      if (p.id === "sun") {
        p.t -= dt;
        if (p.t <= 0) { p.t = 18; G.suns.push({ x: c + 0.5 + (Math.random() - 0.5) * 0.4, y: r + 0.3, ty: r + 0.75, v: 25, life: 0, fly: 0, pop: 0.4 }); }
      } else if (p.id === "pea" || p.id === "ice" || p.id === "twin") {
        p.shot -= dt;
        if (zAhead && p.shot <= 0) {
          p.shot = 1.3;
          p.kick = 1;
          G.peas.push({ r: r, x: c + 0.75, ice: p.id === "ice" });
          if (p.id === "twin") p.twinT = 0.18;
          sfx("shoot");
        }
        if (p.twinT > 0) { p.twinT -= dt; if (p.twinT <= 0) G.peas.push({ r: r, x: c + 0.75, ice: false }); }
      } else if (p.id === "mine") {
        if (!p.armed) { p.t -= dt; if (p.t <= 0) p.armed = true; }
        else if (G.zs.some(function (z) { return z.r === r && Math.abs(z.x - (c + 0.5)) < 0.55 && z.hp > 0; })) {
          G.zs.forEach(function (z) { if (z.r === r && Math.abs(z.x - (c + 0.5)) < 0.9) { z.hp -= 1800; z.arm = 0; } });
          G.fx.push({ k: "boom", r: r, c: c + 0.5, t: 0, rad: 0.6 });
          sfx("boom");
          G.grid[r][c] = null;
        }
      } else if (p.id === "bomb") {
        p.t -= dt;
        if (p.t <= 0) { explodeAt(r, c, 1, 1800); G.grid[r][c] = null; }
      } else if (p.id === "chili") {
        p.t -= dt;
        if (p.t <= 0) {
          G.zs.forEach(function (z) { if (z.r === r && z.x < COLS + 1) z.hp -= 1800; });
          G.fx.push({ k: "fire", r: r, t: 0 });
          sfx("boom");
          G.grid[r][c] = null;
        }
      } else if (p.id === "chomp") {
        if (p.eat > 0) p.eat -= dt;
        else {
          var target = null;
          G.zs.forEach(function (z) { if (!target && z.r === r && z.x > c + 0.2 && z.x < c + 1.9 && z.hp > 0 && z.jump <= 0) target = z; });
          if (target) {
            if (target.kind === "giant") damageZombie(target, 400, "boom");
            else { target.hp = -9999; target.eaten = true; }
            p.eat = 40;
            sfx("chomp");
          }
        }
      }
    }
    // Peas.
    var keep = [];
    G.peas.forEach(function (pe) {
      pe.x += 6.5 * dt;
      if (pe.x > COLS + 1) return;
      var hit = null;
      G.zs.forEach(function (z) {
        if (z.r === pe.r && z.hp > 0 && z.jump <= 0 && pe.x > z.x - 0.35 && pe.x < z.x + 0.35 && (!hit || z.x < hit.x)) hit = z;
      });
      if (hit) {
        damageZombie(hit, 20, "pea");
        if (pe.ice) hit.slow = 10;
        G.fx.push({ k: pe.ice ? "splashIce" : "splash", r: pe.r, c: pe.x, t: 0 });
        return;
      }
      keep.push(pe);
    });
    G.peas = keep;
    // Zombies.
    G.zs.forEach(function (z) {
      if (z.hp <= 0) return;
      z.ph += dt * 4;
      if (z.slow > 0) z.slow -= dt;
      var sp = z.spd * (z.slow > 0 ? 0.5 : 1);
      if (z.jump > 0) {
        // pole vault over the first plant
        z.jump -= dt;
        z.x -= 1.6 * dt;
        if (z.jump <= 0) { z.jumped = true; z.spd = 0.22; }
        return;
      }
      var cc = Math.floor(z.x - 0.35);
      var pl = cc >= 0 && cc < COLS && z.x - 0.35 < cc + 0.95 ? G.grid[z.r][cc] : null;
      if (pl && (pl.id === "mine" && pl.armed)) pl = null; // stepping on it is handled by the mine
      if (pl) {
        if (!z.jumped) { z.jump = 0.75; return; }
        z.eating = true;
        if (z.kind === "giant") {
          z.smash += dt;
          if (z.smash > 1.2) { G.grid[z.r][cc] = null; z.smash = 0; sfx("boom"); }
        } else {
          pl.hp -= 100 * dt * (z.slow > 0 ? 0.5 : 1);
          if (Math.random() < dt * 3) sfx("bite");
          if (pl.hp <= 0) G.grid[z.r][cc] = null;
        }
      } else {
        z.eating = false;
        z.x -= sp * dt;
      }
      // Reached the house.
      if (z.x < 0.15) {
        var m = G.mowers[z.r];
        if (!m.used) { m.used = true; m.run = true; sfx("mower"); }
        else if (z.x < -0.6) lose();
      }
    });
    // Mowers.
    G.mowers.forEach(function (m, row) {
      if (!m.run) return;
      m.x += 5 * dt;
      G.zs.forEach(function (z) { if (z.r === row && Math.abs(z.x - m.x) < 0.6) z.hp = -9999; });
      if (m.x > COLS + 1) m.run = false;
    });
    // Remove the dead.
    var alive = [];
    G.zs.forEach(function (z) {
      if (z.hp > 0) { alive.push(z); return; }
      G.killed++;
      if (!z.eaten) G.fx.push({ k: "dead", r: z.r, c: z.x, t: 0, kind: z.kind });
    });
    G.zs = alive;
    // Suns: fall, then fly to the counter by themselves.
    var sk = [];
    G.suns.forEach(function (s) {
      if (s.fly > 0) {
        s.fly += dt * 2.2;
        if (s.fly >= 1) { G.sun += s.v; sfx("sun"); return; }
      } else if (s.y < s.ty) s.y = Math.min(s.ty, s.y + dt * 1.2);
      else { s.life += dt; if (s.life > 0.9) { s.fly = 0.001; s.fx = s.x; s.fy = s.y; } }
      sk.push(s);
    });
    G.suns = sk;
    G.fx.forEach(function (f) { f.t += dt; });
    G.fx = G.fx.filter(function (f) { return f.t < (f.k === "dead" ? 1.2 : f.k === "fire" ? 1 : f.k === "boom" ? 0.7 : 0.25); });
    if (G.groanT > 0) G.groanT -= dt; else { if (G.zs.length) sfx("groan"); G.groanT = 4 + Math.random() * 6; }
    // Win.
    if (!G.plan.length && G.zs.length === 0) win();
  }
  function lose() {
    if (G.over) return;
    G.over = true;
    sfx("lose");
    MP.dialog("🧟 Xác sống vào nhà rồi!", "Màn " + G.lv + " · thử lại nhé.", [
      ["🔁 Chơi lại màn " + G.lv, function () { startLevel(G.lv); }],
      ["🔢 Chọn màn", buildLevels],
      ["☰ Menu", function () { G = null; MP.show("home"); }],
    ]);
  }
  function win() {
    if (G.won) return;
    G.won = true;
    sfx("win");
    var lv = G.lv, coins = 60 + lv * 8;
    MP.coins.add(coins, "Qua màn " + lv);
    if (lv + 1 > maxLv && lv < LEVELS) { maxLv = lv + 1; store.set("vuon_maxlv", maxLv); }
    var fresh = PLANTS.filter(function (p) { return p.unlock === lv + 1; })[0];
    var msg = "Giữ được vườn! +" + coins + " xu" + (fresh ? "\n\n🌱 Cây mới: " + fresh.name + "\n" + fresh.info : "");
    if (lv >= LEVELS) msg = "🏆 Bạn đã qua hết " + LEVELS + " màn!\n+" + coins + " xu";
    setTimeout(function () {
      MP.dialog("🎉 Qua màn " + lv, msg, [
        lv < LEVELS ? ["▶ Màn " + (lv + 1), function () { startLevel(lv + 1); }] : ["🔁 Chơi lại màn " + lv, function () { startLevel(lv); }],
        ["🔢 Chọn màn", buildLevels],
        ["☰ Menu", function () { G = null; MP.show("home"); }],
      ]);
    }, 900);
  }

  // ------------------------------------------------------------------ drawing
  var cv = $("cv"), ctx = cv.getContext("2d"), dpr = 1, CW = 0, CH = 0, U = 60, OX = 0, OY = 0, BAR = 0, CARD = 0, BX = 0;
  // Phones held upright: the whole page is turned sideways, this game is only played in landscape.
  var ROT = false, SIDEBAR = false, PERCOL = 10, SUNX = 0, SUNY = 0, LBW = 0;
  function isTouchDev() { return ("ontouchstart" in window || navigator.maxTouchPoints > 0) && !MP.param("tv"); }
  function setRotation() {
    var want = isTouchDev() && window.innerHeight > window.innerWidth;
    if (want !== ROT) {
      ROT = want;
      document.documentElement.className = document.documentElement.className.replace(/ ?rot/g, "") + (ROT ? " rot" : "");
    }
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) { /* not allowed here */ }
  }
  function resize() {
    setRotation();
    clearCache(); BG = null;
    var w = ROT ? window.innerHeight : window.innerWidth, h = ROT ? window.innerWidth : window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    CW = w; CH = h;
    cv.style.width = w + "px"; cv.style.height = h + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    var n = G ? G.cards.length : 10;
    // Wide screens (phones sideways): the cards go in a column on the left, so the lawn can be taller.
    SIDEBAR = w / h >= 1.85;
    if (SIDEBAR) {
      U = Math.floor(Math.min(w / (COLS + 3.0), (h - 6) / (ROWS + 0.5)));
      var ncol = 1;
      PERCOL = n;
      CARD = Math.floor((h - U * 0.95) / n / 1.15) - 6;
      if (CARD < U * 0.62) { ncol = 2; PERCOL = Math.ceil(n / 2); CARD = Math.min(Math.round(U * 0.8), Math.floor((h - U * 0.95) / PERCOL / 1.15) - 6); }
      CARD = Math.min(CARD, Math.round(U * 0.85));
      LBW = 8 + ncol * (CARD + 6) + 4;
      LBW = Math.max(LBW, Math.round(U * 1.2));
      U = Math.floor(Math.min((w - LBW) / (COLS + 1.45), (h - 6) / (ROWS + 0.68)));
      BAR = 0;
      OX = Math.round(LBW + U * 0.75 + Math.max(0, (w - LBW - U * (COLS + 1.45)) / 2));
      OY = Math.round(Math.max(U * 0.2, (h - U * ROWS - U * 0.45) / 2 + U * 0.09));
      SUNX = LBW / 2; SUNY = U * 0.45;
    } else {
      U = Math.floor(Math.min(w / (COLS + 1.6), h / (ROWS + 1.85)));
      BAR = Math.round(U * 1.3);
      OX = Math.round((w - U * COLS) / 2 + U * 0.05);
      OY = Math.round(BAR + Math.max(4, (h - BAR - U * ROWS - U * 0.5) / 2));
      CARD = Math.min(Math.round(U * 0.95), Math.floor((w - U * 2.2 - 200) / n) - 6);
      BX = Math.round(U * 2.1);
      SUNX = U * 0.9; SUNY = BAR / 2;
    }
  }
  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  // ---- "clay 3D" art: every character is painted once into a small picture (sprite) with soft light,
  // shading and shine, then the game only stamps these pictures each frame — prettier and lighter.
  var CACHE = {}, CACHE_N = 0;
  function clearCache() { CACHE = {}; CACHE_N = 0; }
  // A sprite of size s (a cell), painted around its centre; pad: extra room around the cell.
  function spr(key, s, fn, pad) {
    pad = pad || 0.75;
    var k = key + "|" + s;
    var c = CACHE[k];
    if (c) return c;
    if (CACHE_N > 400) clearCache();
    c = document.createElement("canvas");
    var half = s * pad, px = Math.ceil(half * 2 * dpr);
    c.width = c.height = Math.max(2, px);
    c.half = half;
    var g = c.getContext("2d");
    g.scale(dpr, dpr);
    g.translate(half, half);
    fn(g, s);
    CACHE[k] = c; CACHE_N++;
    return c;
  }
  function stamp(c, x, y, sx, sy) {
    var h = c.half;
    if (sx === undefined || sx === 1) { ctx.drawImage(c, Math.round((x - h) * dpr) / dpr, Math.round((y - h) * dpr) / dpr, c.width / dpr, c.height / dpr); return; }
    ctx.save(); ctx.translate(x, y); ctx.scale(sx, sy || sx); ctx.drawImage(c, -h, -h, h * 2, h * 2); ctx.restore();
  }
  // Painting helpers (g = a canvas context).
  function shade(hex, f) { // f>0 lighter, f<0 darker
    var n = parseInt(hex.slice(1), 16), r = n >> 16, gg = (n >> 8) & 255, b = n & 255;
    function m(v) { return Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); }
    return "rgb(" + m(r) + "," + m(gg) + "," + m(b) + ")";
  }
  function ball(g, x, y, rx, ry, col) {
    ry = ry || rx;
    g.save(); g.translate(x, y); g.scale(1, ry / rx);
    var gr = g.createRadialGradient(-rx * 0.35, -rx * 0.42, rx * 0.08, 0, 0, rx * 1.05);
    gr.addColorStop(0, shade(col, 0.45)); gr.addColorStop(0.45, col); gr.addColorStop(1, shade(col, -0.38));
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill();
    // soft shine
    g.fillStyle = "rgba(255,255,255,.35)";
    g.beginPath(); g.ellipse ? g.ellipse(-rx * 0.33, -rx * 0.45, rx * 0.28, rx * 0.15, -0.5, 0, 6.2832) : g.arc(-rx * 0.33, -rx * 0.45, rx * 0.18, 0, 6.2832); g.fill();
    g.restore();
  }
  function blob(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  function groundShadow(g, x, y, rx) {
    g.save(); g.translate(x, y); g.scale(1, 0.28);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, "rgba(0,0,0,.38)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  }
  function eye(g, x, y, r, lookX, lookY, pupil) {
    ball(g, x, y, r, r * 1.08, "#f4f4f4");
    var px = x + (lookX || 0) * r * 0.35, py = y + (lookY || 0) * r * 0.3;
    var gr = g.createRadialGradient(px, py - r * 0.1, r * 0.05, px, py, r * 0.62);
    gr.addColorStop(0, pupil ? shade(pupil, 0.3) : "#5a3a28"); gr.addColorStop(0.55, pupil || "#2a1810"); gr.addColorStop(1, "#000");
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, r * 0.6, 0, 6.2832); g.fill();
    blob(g, px - r * 0.2, py - r * 0.25, r * 0.2, "rgba(255,255,255,.95)");
    blob(g, px + r * 0.18, py + r * 0.18, r * 0.09, "rgba(255,255,255,.8)");
  }
  function blush(g, x, y, r) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,120,130,.55)"); gr.addColorStop(1, "rgba(255,120,130,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }
  function smile(g, x, y, w, open) {
    g.strokeStyle = "#5a2a1a"; g.lineWidth = Math.max(1, w * 0.18); g.lineCap = "round";
    if (open) {
      g.fillStyle = "#7a2a2a"; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + w * 1.6, x + w, y); g.closePath(); g.fill();
      blob(g, x, y + w * 0.55, w * 0.38, "#ff8a8a");
    } else { g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x, y + w * 0.9, x + w, y); g.stroke(); }
  }
  function leaf(g, x, y, len, ang, col) {
    g.save(); g.translate(x, y); g.rotate(ang);
    var gr = g.createLinearGradient(0, -len * 0.3, 0, len * 0.3);
    gr.addColorStop(0, shade(col, 0.35)); gr.addColorStop(1, shade(col, -0.3));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.5, -len * 0.42, len, 0); g.quadraticCurveTo(len * 0.5, len * 0.32, 0, 0); g.fill();
    g.strokeStyle = shade(col, -0.35); g.lineWidth = Math.max(1, len * 0.04); g.beginPath(); g.moveTo(len * 0.1, 0); g.lineTo(len * 0.8, -len * 0.04); g.stroke();
    g.restore();
  }
  function stem(g, s, top) {
    var gr = g.createLinearGradient(-s * 0.04, 0, s * 0.04, 0);
    gr.addColorStop(0, "#5fc24a"); gr.addColorStop(1, "#2a7a22");
    g.strokeStyle = gr; g.lineWidth = s * 0.075; g.lineCap = "round";
    g.beginPath(); g.moveTo(0, s * 0.36); g.quadraticCurveTo(-s * 0.06, s * 0.15, 0, top); g.stroke();
    leaf(g, -s * 0.02, s * 0.33, s * 0.3, Math.PI + 0.25, "#3faa36");
    leaf(g, s * 0.02, s * 0.33, s * 0.3, -0.25, "#3faa36");
  }
  // ---- plants (state picks a variant: wall damage, mine armed, chomper chewing...)
  function paintPlant(g, id, s, st) {
    if (id !== "shovel") groundShadow(g, 0, s * 0.38, s * 0.36);
    if (id === "sun") {
      stem(g, s, -s * 0.05);
      for (var i = 0; i < 14; i++) {
        var a = i * Math.PI / 7;
        g.save(); g.translate(0, -s * 0.14); g.rotate(a);
        var gr = g.createLinearGradient(0, s * 0.14, 0, s * 0.33);
        gr.addColorStop(0, "#ffb400"); gr.addColorStop(1, "#ffe25a");
        g.fillStyle = gr; g.beginPath(); g.ellipse ? g.ellipse(0, s * 0.24, s * 0.07, s * 0.12, 0, 0, 6.2832) : g.arc(0, s * 0.24, s * 0.09, 0, 6.2832); g.fill();
        g.restore();
      }
      ball(g, 0, -s * 0.14, s * 0.19, s * 0.18, "#e0902a");
      eye(g, -s * 0.07, -s * 0.17, s * 0.045, 0.2, 0.2);
      eye(g, s * 0.07, -s * 0.17, s * 0.045, 0.2, 0.2);
      blush(g, -s * 0.12, -s * 0.09, s * 0.05); blush(g, s * 0.12, -s * 0.09, s * 0.05);
      smile(g, 0, -s * 0.08, s * 0.05, true);
    } else if (id === "pea" || id === "ice" || id === "twin") {
      var col = id === "ice" ? "#6cc8f5" : "#5cc23e";
      stem(g, s, -s * 0.06);
      function head(hx, hy, k) {
        // leaf tuft at the back
        leaf(g, hx - s * 0.15 * k, hy - s * 0.12 * k, s * 0.2 * k, Math.PI + 0.9, id === "ice" ? "#8fd8ff" : "#3faa36");
        // snout
        var sg = g.createLinearGradient(0, hy - s * 0.08 * k, 0, hy + s * 0.08 * k);
        sg.addColorStop(0, shade(col, 0.3)); sg.addColorStop(1, shade(col, -0.35));
        g.fillStyle = sg;
        g.beginPath(); g.moveTo(hx + s * 0.08 * k, hy - s * 0.07 * k); g.lineTo(hx + s * 0.36 * k, hy - s * 0.085 * k); g.lineTo(hx + s * 0.36 * k, hy + s * 0.085 * k); g.lineTo(hx + s * 0.08 * k, hy + s * 0.07 * k); g.fill();
        ball(g, hx + s * 0.36 * k, hy, s * 0.04 * k, s * 0.09 * k, shade(col, -0.15));
        blob(g, hx + s * 0.37 * k, hy, s * 0.045 * k, shade(col, -0.6));
        ball(g, hx, hy, s * 0.2 * k, s * 0.19 * k, col);
        eye(g, hx + s * 0.03 * k, hy - s * 0.06 * k, s * 0.055 * k, 0.6, 0);
        blush(g, hx - s * 0.06 * k, hy + s * 0.05 * k, s * 0.05 * k);
        if (id === "ice") { blob(g, hx - s * 0.1 * k, hy - s * 0.1 * k, s * 0.025, "rgba(255,255,255,.9)"); blob(g, hx + s * 0.02, hy + s * 0.1 * k, s * 0.018, "rgba(255,255,255,.8)"); }
      }
      if (id === "twin") head(-s * 0.08, -s * 0.28, 0.8);
      head(-s * 0.03, -s * 0.1, 1);
    } else if (id === "wall") {
      ball(g, 0, s * 0.02, s * 0.3, s * 0.38, "#c8925a");
      [[-0.12, 0.15], [0.14, 0.2], [0.1, -0.2], [-0.15, -0.12]].forEach(function (q) { blob(g, q[0] * s, q[1] * s, s * 0.022, "rgba(110,70,30,.45)"); });
      eye(g, -s * 0.08, -s * 0.08, s * 0.06, 0, 0); eye(g, s * 0.08, -s * 0.08, s * 0.06, 0, 0);
      g.strokeStyle = "#6a3a1a"; g.lineWidth = s * 0.02; g.lineCap = "round";
      g.beginPath(); g.moveTo(-s * 0.06, s * 0.06); g.lineTo(s * 0.06, s * 0.05); g.stroke();
      if (st >= 1) { g.strokeStyle = "#5a3416"; g.lineWidth = s * 0.025; g.beginPath(); g.moveTo(-s * 0.22, -s * 0.26); g.lineTo(-s * 0.1, -s * 0.14); g.lineTo(-s * 0.18, s * 0.0); g.stroke(); }
      if (st >= 2) { g.beginPath(); g.moveTo(s * 0.24, s * 0.04); g.lineTo(s * 0.1, s * 0.18); g.lineTo(s * 0.2, s * 0.32); g.stroke(); g.beginPath(); g.moveTo(s * 0.05, -s * 0.33); g.lineTo(s * 0.12, -s * 0.2); g.stroke(); }
    } else if (id === "mine") {
      ball(g, 0, s * 0.3, s * 0.32, s * 0.11, "#7a5532");
      if (st) {
        ball(g, 0, s * 0.17, s * 0.2, s * 0.15, "#c8925a");
        eye(g, -s * 0.07, s * 0.15, s * 0.04, 0, 0); eye(g, s * 0.07, s * 0.15, s * 0.04, 0, 0);
        g.strokeStyle = "#555"; g.lineWidth = s * 0.03; g.beginPath(); g.moveTo(0, s * 0.03); g.lineTo(0, -s * 0.06); g.stroke();
      } else {
        leaf(g, 0, s * 0.24, s * 0.12, -1.2, "#3faa36"); leaf(g, 0, s * 0.24, s * 0.12, Math.PI + 1.2, "#3faa36");
      }
    } else if (id === "bomb") {
      ball(g, 0, s * 0.08, s * 0.31, s * 0.29, "#3c9a2e");
      g.strokeStyle = "rgba(20,70,15,.7)"; g.lineWidth = s * 0.035;
      for (var k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * s * 0.09, -s * 0.18); g.quadraticCurveTo(k * s * 0.16, s * 0.08, k * s * 0.09, s * 0.35); g.stroke(); }
      g.fillStyle = "rgba(255,255,255,.3)"; g.beginPath(); g.arc(-s * 0.12, -s * 0.06, s * 0.07, 0, 6.2832); g.fill();
      g.strokeStyle = "#6a4a1a"; g.lineWidth = s * 0.035; g.lineCap = "round";
      g.beginPath(); g.moveTo(0, -s * 0.2); g.quadraticCurveTo(s * 0.1, -s * 0.33, s * 0.2, -s * 0.3); g.stroke();
      eye(g, -s * 0.08, s * 0.02, s * 0.055, 0.2, 0); eye(g, s * 0.08, s * 0.02, s * 0.055, 0.2, 0);
      g.strokeStyle = "#1a3a10"; g.lineWidth = s * 0.025; g.beginPath(); g.moveTo(-s * 0.15, -s * 0.07); g.lineTo(-s * 0.03, -s * 0.04); g.moveTo(s * 0.15, -s * 0.07); g.lineTo(s * 0.03, -s * 0.04); g.stroke();
    } else if (id === "chili") {
      g.save(); g.rotate(0.25);
      var cg = g.createLinearGradient(-s * 0.15, 0, s * 0.15, 0);
      cg.addColorStop(0, "#ff6a5a"); cg.addColorStop(0.5, "#e0201a"); cg.addColorStop(1, "#8a0e0a");
      g.fillStyle = cg;
      g.beginPath(); g.moveTo(-s * 0.1, -s * 0.26); g.quadraticCurveTo(s * 0.2, -s * 0.15, s * 0.05, s * 0.38); g.quadraticCurveTo(-s * 0.22, s * 0.02, -s * 0.1, -s * 0.26); g.fill();
      blob(g, -s * 0.04, -s * 0.12, s * 0.035, "rgba(255,255,255,.55)");
      leaf(g, -s * 0.08, -s * 0.27, s * 0.14, -2.4, "#3faa36");
      eye(g, -s * 0.03, -s * 0.05, s * 0.04, 0.3, 0); eye(g, s * 0.06, -s * 0.04, s * 0.04, 0.3, 0);
      g.restore();
    } else if (id === "chomp") {
      stem(g, s, -s * 0.02);
      var open = st ? 0.05 : 0.42, cx = s * 0.03, cy = -s * 0.15, R = s * 0.26;
      var hg = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
      hg.addColorStop(0, "#c67ae6"); hg.addColorStop(0.5, "#8e3fb5"); hg.addColorStop(1, "#4e1a6a");
      g.fillStyle = hg;
      g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 + open, Math.PI / 2 - open, true); g.lineTo(cx + R * 0.15, cy); g.closePath(); g.fill();
      if (!st) {
        g.fillStyle = "#ffffff";
        for (var j = 0; j < 3; j++) {
          g.beginPath(); g.moveTo(cx + R * (0.35 + j * 0.2), cy - R * 0.3); g.lineTo(cx + R * (0.42 + j * 0.2), cy - R * 0.08); g.lineTo(cx + R * (0.5 + j * 0.2), cy - R * 0.32); g.fill();
          g.beginPath(); g.moveTo(cx + R * (0.35 + j * 0.2), cy + R * 0.3); g.lineTo(cx + R * (0.42 + j * 0.2), cy + R * 0.08); g.lineTo(cx + R * (0.5 + j * 0.2), cy + R * 0.32); g.fill();
        }
      } else { blush(g, cx + R * 0.2, cy + R * 0.2, R * 0.3); }
      eye(g, cx - R * 0.2, cy - R * 0.5, R * 0.2, 0.5, 0);
      blob(g, cx - R * 0.5, cy - R * 0.3, R * 0.06, "rgba(255,255,255,.6)");
    } else if (id === "shovel") {
      g.strokeStyle = "#8a5a2a"; g.lineWidth = s * 0.08; g.lineCap = "round";
      g.beginPath(); g.moveTo(-s * 0.25, s * 0.28); g.lineTo(s * 0.08, -s * 0.06); g.stroke();
      var mg = g.createLinearGradient(0, -s * 0.35, s * 0.32, 0);
      mg.addColorStop(0, "#f2f5fa"); mg.addColorStop(1, "#8b95a5");
      g.fillStyle = mg;
      g.beginPath(); g.moveTo(s * 0.02, -s * 0.1); g.lineTo(s * 0.3, -s * 0.36); g.lineTo(s * 0.34, -s * 0.04); g.lineTo(s * 0.14, s * 0.03); g.closePath(); g.fill();
    }
  }
  function plantState(id, p) {
    if (!p) return id === "mine" ? 1 : 0;
    if (id === "wall") return p.hp / p.max < 0.3 ? 2 : p.hp / p.max < 0.65 ? 1 : 0;
    if (id === "mine") return p.armed ? 1 : 0;
    if (id === "chomp") return p.eat > 0 ? 1 : 0;
    return 0;
  }
  // Draw a plant centred at (x, y), size s; it breathes a little and kicks back when it shoots.
  function drawPlant(id, x, y, s, p, t) {
    var c = spr("p" + id + plantState(id, p), Math.round(s), function (g, ss) { paintPlant(g, id, ss, plantState(id, p)); });
    if (!p) { stamp(c, x, y); return; }
    var br = Math.sin(t * 2.4 + x * 0.05) * 0.025, kick = p.kick > 0 ? p.kick * 0.6 : 0;
    if (id === "bomb") { var k = 1 + Math.max(0, 0.9 - p.t) * 0.35; stamp(c, x, y, k, k); return; }
    if (id === "mine" && p.armed && (t * 3 | 0) % 2) { stamp(c, x, y); blob(ctx, x, y + s * 0.03, s * 0.04, "#ff3030"); return; }
    // no scaling here: stamping 1:1 keeps it cheap on weak TV boxes
    stamp(c, Math.round(x - kick * s * 0.08), Math.round(y - br * s * 0.6));
    if (id === "bomb") blob(ctx, x + s * 0.2, y - s * 0.3, s * 0.05, (t * 8 | 0) % 2 ? "#ffd54a" : "#ff6a00");
  }
  // ---- zombies: head, body and gear are sprites; legs and arms are drawn live so they can walk.
  var Z_COAT = { basic: "#5b4a6e", cone: "#5b4a6e", bucket: "#4a5a6e", runner: "#b8322a", pole: "#3a6a4a", giant: "#6a5240" };
  function paintZHead(g, s, kind, slow, gear) {
    var skin = slow ? "#a8d4e6" : "#a3b88f";
    ball(g, 0, 0, s * 0.2, s * 0.2, skin);
    // hair tuft
    g.strokeStyle = "#3a3a2a"; g.lineWidth = s * 0.02; g.lineCap = "round";
    g.beginPath(); g.moveTo(-s * 0.02, -s * 0.19); g.quadraticCurveTo(s * 0.02, -s * 0.28, s * 0.06, -s * 0.24); g.stroke();
    eye(g, -s * 0.08, -s * 0.03, s * 0.06, -0.6, 0.1, "#7a1010");
    eye(g, s * 0.05, -s * 0.025, s * 0.048, -0.6, 0.1, "#7a1010");
    g.fillStyle = "#4a2a2a"; g.beginPath(); g.moveTo(-s * 0.12, s * 0.09); g.quadraticCurveTo(-s * 0.03, s * 0.14, s * 0.05, s * 0.08); g.lineTo(s * 0.04, s * 0.11); g.quadraticCurveTo(-s * 0.04, s * 0.17, -s * 0.12, s * 0.11); g.fill();
    blob(g, -s * 0.06, s * 0.105, s * 0.018, "#e8e0c0"); blob(g, -s * 0.0, s * 0.1, s * 0.016, "#e8e0c0");
    if (gear === "cone") {
      var cg = g.createLinearGradient(-s * 0.2, 0, s * 0.2, 0);
      cg.addColorStop(0, "#ffb24a"); cg.addColorStop(0.6, "#ff7a10"); cg.addColorStop(1, "#b04a00");
      g.fillStyle = cg; g.beginPath(); g.moveTo(-s * 0.21, -s * 0.11); g.lineTo(s * 0.19, -s * 0.11); g.lineTo(-s * 0.01, -s * 0.5); g.closePath(); g.fill();
      g.fillStyle = "rgba(255,255,255,.85)"; g.beginPath(); g.moveTo(-s * 0.14, -s * 0.25); g.lineTo(s * 0.12, -s * 0.25); g.lineTo(s * 0.09, -s * 0.31); g.lineTo(-s * 0.11, -s * 0.31); g.fill();
    } else if (gear === "bucket" || gear === "bucket2") {
      var bg = g.createLinearGradient(-s * 0.2, 0, s * 0.2, 0);
      bg.addColorStop(0, "#e8eef5"); bg.addColorStop(0.5, gear === "bucket2" ? "#8a9098" : "#b8c0cc"); bg.addColorStop(1, "#5a6270");
      g.fillStyle = bg; g.beginPath(); g.moveTo(-s * 0.22, -s * 0.05); g.lineTo(s * 0.21, -s * 0.05); g.lineTo(s * 0.16, -s * 0.38); g.lineTo(-s * 0.17, -s * 0.38); g.closePath(); g.fill();
      g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(-s * 0.22, -s * 0.09, s * 0.43, s * 0.04);
      if (gear === "bucket2") { g.strokeStyle = "#4a4f58"; g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(-s * 0.05, -s * 0.36); g.lineTo(s * 0.02, -s * 0.22); g.lineTo(-s * 0.04, -s * 0.12); g.stroke(); }
    }
  }
  function paintZBody(g, s, kind) {
    var coat = Z_COAT[kind] || Z_COAT.basic;
    var gr = g.createLinearGradient(-s * 0.18, 0, s * 0.18, 0);
    gr.addColorStop(0, shade(coat, 0.25)); gr.addColorStop(0.6, coat); gr.addColorStop(1, shade(coat, -0.4));
    g.fillStyle = gr;
    var w = s * 0.34, h = s * 0.46, x = -w / 2, y = -h / 2, r = s * 0.09;
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.fill();
    g.fillStyle = "#ece4d4"; g.beginPath(); g.moveTo(-s * 0.06, y); g.lineTo(s * 0.06, y); g.lineTo(s * 0.02, y + h * 0.75); g.lineTo(-s * 0.02, y + h * 0.75); g.fill();
    g.fillStyle = kind === "runner" ? "#ffd54a" : "#b8262a";
    g.beginPath(); g.moveTo(-s * 0.025, y + s * 0.02); g.lineTo(s * 0.025, y + s * 0.02); g.lineTo(s * 0.04, y + h * 0.5); g.lineTo(0, y + h * 0.6); g.lineTo(-s * 0.04, y + h * 0.5); g.fill();
    g.fillStyle = "rgba(0,0,0,.25)"; g.fillRect(x, y + h - s * 0.05, w, s * 0.05);
  }
  function drawZombie(z, x, y, s, t) {
    var big = z.kind === "giant" ? 1.45 : 1, ss = Math.round(s * big);
    var bob = Math.sin(z.ph) * s * 0.025, lean = z.eating ? 0.12 : 0.04;
    var by = y + s * 0.42;
    if (z.jump > 0) by -= Math.sin((1 - z.jump / 0.75) * Math.PI) * s * 0.6;
    var slow = z.slow > 0 ? 1 : 0, skin = slow ? "#a8d4e6" : "#a3b88f";
    // shadow on the grass
    stamp(spr("zshadow", Math.round(ss), function (g, q) { groundShadow(g, 0, 0, q * 0.3); }), x, y + s * 0.42);
    // legs
    var st = Math.sin(z.ph) * ss * 0.09;
    ctx.lineCap = "round"; ctx.strokeStyle = "#2f2a40"; ctx.lineWidth = ss * 0.085;
    ctx.beginPath(); ctx.moveTo(x - ss * 0.05, by - ss * 0.33); ctx.lineTo(x - ss * 0.07 - st, by - ss * 0.02);
    ctx.moveTo(x + ss * 0.05, by - ss * 0.33); ctx.lineTo(x + ss * 0.07 + st, by - ss * 0.02); ctx.stroke();
    ctx.fillStyle = "#3a2a1a";
    ctx.fillRect(x - ss * 0.13 - st, by - ss * 0.04, ss * 0.11, ss * 0.05); ctx.fillRect(x + ss * 0.01 + st, by - ss * 0.04, ss * 0.11, ss * 0.05);
    // back arm, body, front arm
    var arm = z.eating ? Math.sin(t * 10) * ss * 0.05 : Math.sin(z.ph * 0.5) * ss * 0.02;
    ctx.strokeStyle = shade(skin, -0.25); ctx.lineWidth = ss * 0.065;
    ctx.beginPath(); ctx.moveTo(x + ss * 0.04, by - ss * 0.68 + bob); ctx.lineTo(x - ss * 0.34, by - ss * 0.57 + bob - arm); ctx.stroke();
    var body = spr("zb" + z.kind, Math.round(ss), function (g, q) { paintZBody(g, q, z.kind); });
    ctx.save(); ctx.translate(x, by - ss * 0.55 + bob); ctx.rotate(-lean * 0.5); ctx.drawImage(body, -body.half, -body.half, body.half * 2, body.half * 2); ctx.restore();
    ctx.strokeStyle = skin; ctx.lineWidth = ss * 0.07;
    ctx.beginPath(); ctx.moveTo(x - ss * 0.1, by - ss * 0.7 + bob); ctx.lineTo(x - ss * 0.42, by - ss * 0.63 + bob + arm); ctx.stroke();
    blob(ctx, x - ss * 0.43, by - ss * 0.63 + bob + arm, ss * 0.045, skin);
    // head (+ gear)
    var gear = z.arm > 0 ? (z.kind === "cone" ? "cone" : z.kind === "bucket" ? (z.arm < 450 ? "bucket2" : "bucket") : "") : "";
    var head = spr("zh" + slow + gear, Math.round(ss), function (g, q) { paintZHead(g, q, z.kind, slow, gear); });
    ctx.save(); ctx.translate(x - ss * 0.04 - lean * ss, by - ss * 0.95 + bob); ctx.rotate(-lean + Math.sin(z.ph * 0.5) * 0.05); ctx.drawImage(head, -head.half, -head.half, head.half * 2, head.half * 2); ctx.restore();
    if (z.kind === "pole" && !z.jumped) {
      ctx.strokeStyle = "#d8b070"; ctx.lineWidth = ss * 0.035;
      ctx.beginPath(); ctx.moveTo(x - ss * 0.62, by - ss * 0.72 + bob); ctx.lineTo(x + ss * 0.5, by - ss * 0.48 + bob); ctx.stroke();
    }
    if (z.kind === "giant") {
      var cg2 = ctx.createLinearGradient(x - ss * 0.55, 0, x - ss * 0.42, 0);
      cg2.addColorStop(0, "#9a7a4a"); cg2.addColorStop(1, "#5a4024");
      ctx.fillStyle = cg2; ctx.fillRect(x - ss * 0.55, by - ss * 0.98, ss * 0.12, ss * 0.62);
    }
  }
  // Small things: peas, suns, mowers, the lawn picture.
  function peaSprite(ice) { return spr(ice ? "pice" : "ppea", Math.round(U), function (g, s) { ball(g, 0, 0, s * 0.085, s * 0.085, ice ? "#a8e6ff" : "#7ee04a"); }, 0.12); }
  function sunSprite() {
    return spr("sun", Math.round(U), function (g, s) {
      var gr = g.createRadialGradient(0, 0, 0, 0, 0, s * 0.34);
      gr.addColorStop(0, "rgba(255,240,120,.9)"); gr.addColorStop(0.45, "rgba(255,210,40,.55)"); gr.addColorStop(1, "rgba(255,200,40,0)");
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, s * 0.34, 0, 6.2832); g.fill();
      ball(g, 0, 0, s * 0.16, s * 0.16, "#ffcf1a");
      eye(g, -s * 0.055, -s * 0.02, s * 0.028, 0, 0); eye(g, s * 0.055, -s * 0.02, s * 0.028, 0, 0);
      smile(g, 0, s * 0.04, s * 0.035, false);
    }, 0.36);
  }
  function mowerSprite() {
    return spr("mower", Math.round(U), function (g, s) {
      groundShadow(g, 0, s * 0.16, s * 0.28);
      g.strokeStyle = "#666"; g.lineWidth = s * 0.035; g.lineCap = "round"; g.beginPath(); g.moveTo(-s * 0.18, -s * 0.06); g.lineTo(-s * 0.3, -s * 0.3); g.stroke();
      var bg = g.createLinearGradient(0, -s * 0.12, 0, s * 0.12);
      bg.addColorStop(0, "#ff6a5a"); bg.addColorStop(0.5, "#d02a2a"); bg.addColorStop(1, "#7a1010");
      g.fillStyle = bg; g.beginPath();
      var x = -s * 0.22, y = -s * 0.11, w = s * 0.4, h = s * 0.22, r = s * 0.06;
      g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.fill();
      ball(g, -s * 0.14, s * 0.13, s * 0.07, s * 0.07, "#333333"); ball(g, s * 0.11, s * 0.13, s * 0.07, s * 0.07, "#333333");
    }, 0.45);
  }
  var BG = null;
  function lawnPicture() {
    if (BG && BG.w === CW && BG.h === CH && BG.u === U) return BG;
    BG = document.createElement("canvas");
    BG.w = CW; BG.h = CH; BG.u = U;
    BG.width = Math.round(CW * dpr); BG.height = Math.round(CH * dpr);
    var g = BG.getContext("2d"), r, c;
    g.scale(dpr, dpr);
    var sky = g.createLinearGradient(0, 0, 0, CH);
    sky.addColorStop(0, "#2e4a22"); sky.addColorStop(1, "#1a2c14");
    g.fillStyle = sky; g.fillRect(0, 0, CW, CH);
    // street (narrow, right) and porch (narrow, left)
    var stx = OX + COLS * U, stw = Math.min(U * 0.75, CW - stx);
    var sg = g.createLinearGradient(stx, 0, stx + stw, 0);
    sg.addColorStop(0, "#5a5854"); sg.addColorStop(1, "#7a7874");
    g.fillStyle = sg; g.fillRect(stx, OY - U * 0.15, stw, U * ROWS + U * 0.3);
    g.fillStyle = "#9a9894"; for (r = 0; r < ROWS; r++) g.fillRect(stx + stw * 0.45, OY + r * U + U * 0.3, 3, U * 0.4);
    var hx = OX - U * 0.72, pg = g.createLinearGradient(hx, 0, hx + U * 0.7, 0);
    pg.addColorStop(0, "#9a6e42"); pg.addColorStop(1, "#c89a68");
    g.fillStyle = pg; g.fillRect(hx, OY - U * 0.15, U * 0.7, U * ROWS + U * 0.3);
    g.fillStyle = "rgba(90,55,25,.6)"; for (r = 0; r <= ROWS * 2; r++) g.fillRect(hx, OY - U * 0.15 + r * U * 0.5, U * 0.7, 2);
    // lawn tiles with soft light and a few blades of grass
    var seed = 7;
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (r = 0; r < ROWS; r++) for (c = 0; c < COLS; c++) {
      var x = OX + c * U, y = OY + r * U, base = (r + c) % 2 ? "#4f9e34" : "#5cae3c";
      var tg = g.createLinearGradient(x, y, x, y + U);
      tg.addColorStop(0, shade(base, 0.1)); tg.addColorStop(1, shade(base, -0.12));
      g.fillStyle = tg; g.fillRect(x, y, U, U);
      g.strokeStyle = shade(base, -0.25); g.lineWidth = 1.2;
      for (var k = 0; k < 7; k++) {
        var bx = x + rnd() * U, by2 = y + U * 0.2 + rnd() * U * 0.75;
        g.beginPath(); g.moveTo(bx, by2); g.lineTo(bx + (rnd() - 0.5) * U * 0.06, by2 - U * 0.07); g.stroke();
      }
    }
    var vg = g.createLinearGradient(0, OY, 0, OY + U * ROWS);
    vg.addColorStop(0, "rgba(255,255,220,.08)"); vg.addColorStop(1, "rgba(0,0,0,.12)");
    g.fillStyle = vg; g.fillRect(OX, OY, U * COLS, U * ROWS);
    if (BAR) { g.fillStyle = "#4a3824"; g.fillRect(0, 0, CW, BAR); }
    if (SIDEBAR) { g.fillStyle = "#4a3824"; g.fillRect(0, 0, LBW, CH); }
    return BG;
  }
  // Old helpers still used by the bar and effects.
  function circle(x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
  function cardRect(i) {
    if (SIDEBAR) {
      var col = Math.floor(i / PERCOL), row = i % PERCOL, top = Math.round(U * 0.95);
      return [8 + col * (CARD + 6), top + row * Math.round(CARD * 1.15 + 6), CARD, Math.round(CARD * 1.15)];
    }
    return [BX + i * (CARD + 6), Math.round((BAR - CARD * 1.15) / 2), CARD, Math.round(CARD * 1.15)];
  }
  function render() {
    if (!G) return;
    var t = G.t, r, c, s = U;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.drawImage(lawnPicture(), 0, 0, CW, CH);
    // cursor
    var cu = G.cur;
    if (cu.zone === "lawn" && !G.over && !G.won && (MP.usingKeys || G.armed)) {
      var x0 = OX + cu.c * U, y0 = OY + cu.r * U;
      ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(x0, y0, U, U);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(2, U * 0.05); ctx.strokeRect(x0 + 2, y0 + 2, U - 4, U - 4);
      var sel = G.cards[G.sel];
      if (!G.grid[cu.r][cu.c] && sel.p.id !== "shovel") { ctx.globalAlpha = sel.cool > 0 || G.sun < sel.p.cost ? 0.25 : 0.5; drawPlant(sel.p.id, x0 + U / 2, y0 + U / 2, U, null, t); ctx.globalAlpha = 1; }
      if (sel.p.id === "shovel") drawPlant("shovel", x0 + U * 0.75, y0 + U * 0.3, U * 0.6, null, t);
    }
    // mowers
    var mw = mowerSprite();
    G.mowers.forEach(function (m, row) {
      if (m.used && !m.run) return;
      stamp(mw, OX + m.x * U, OY + row * U + U * 0.55);
    });
    // plants and zombies, row by row (back to front)
    for (r = 0; r < ROWS; r++) {
      for (c = 0; c < COLS; c++) {
        var p = G.grid[r][c];
        if (!p) continue;
        var px = OX + c * U + U / 2, py = OY + r * U + U / 2;
        if (p.hp < p.max && p.hp > 0 && p.max < 9000 && p.id !== "wall") { /* small plants: no bar */ }
        drawPlant(p.id, px, py, U, p, t);
      }
      G.zs.forEach(function (z) { if (z.r === r) drawZombie(z, OX + z.x * U, OY + r * U + U / 2, U, t); });
      G.fx.forEach(function (f) {
        if (f.k !== "dead" || f.r !== r) return;
        ctx.globalAlpha = Math.max(0, 1 - f.t / 1.2);
        ctx.save(); ctx.translate(OX + f.c * U, OY + r * U + U * 0.9); ctx.rotate(-Math.min(1.4, f.t * 3));
        drawZombie({ kind: f.kind, ph: 0, slow: 0, arm: 0, jump: 0, jumped: true }, 0, -U * 0.4, U, t);
        ctx.restore(); ctx.globalAlpha = 1;
      });
    }
    // peas
    var pp = peaSprite(false), pi = peaSprite(true), psh = spr("peash", Math.round(U), function (g, q) { groundShadow(g, 0, 0, q * 0.08); }, 0.1);
    G.peas.forEach(function (pe) {
      var px = OX + pe.x * U, py = OY + pe.r * U + U * 0.38;
      stamp(psh, px, OY + pe.r * U + U * 0.86);
      stamp(pe.ice ? pi : pp, px, py);
    });
    // effects
    G.fx.forEach(function (f) {
      if (f.k === "boom") {
        var k = f.t / 0.7, R = U * (0.6 + f.rad) * (0.5 + k);
        ctx.globalAlpha = 1 - k;
        circle(OX + f.c * U, OY + f.r * U + U / 2, R, "#ff6a1a"); circle(OX + f.c * U, OY + f.r * U + U / 2, R * 0.6, "#ffd54a");
        ctx.globalAlpha = 1;
      } else if (f.k === "fire") {
        ctx.globalAlpha = 1 - f.t;
        for (var i = 0; i < COLS * 2; i++) {
          var fx = OX + i * U / 2 + U / 4, fy = OY + f.r * U + U * 0.6 - Math.abs(Math.sin(i + f.t * 20)) * U * 0.3;
          circle(fx, fy, U * 0.22, i % 2 ? "#ff7a1a" : "#ffd54a");
        }
        ctx.globalAlpha = 1;
      } else if (f.k === "splash" || f.k === "splashIce") {
        circle(OX + f.c * U, OY + f.r * U + U * 0.38, U * (0.08 + f.t * 0.4), f.k === "splashIce" ? "rgba(190,238,255,.7)" : "rgba(126,224,74,.7)");
      }
    });
    // suns
    var sp = sunSprite();
    G.suns.forEach(function (sn) {
      var x = OX + sn.x * U, y = OY + sn.y * U;
      if (sn.fly > 0) { var k = Math.min(1, sn.fly), tx = SUNX, ty = SUNY; x = (OX + sn.fx * U) * (1 - k) + tx * k; y = (OY + sn.fy * U) * (1 - k) + ty * k; }
      stamp(sp, Math.round(x), Math.round(y + Math.sin(G.t * 4 + sn.x) * U * 0.02));
    });
    // top bar: sun counter + cards
    var sbw = SIDEBAR ? LBW - 10 : U * 1.6, sbh = SIDEBAR ? U * 0.75 : BAR * 0.76, sbx = SIDEBAR ? 5 : U * 0.2, sby = SIDEBAR ? U * 0.08 : BAR * 0.12;
    ctx.fillStyle = "#2d2216"; rr(sbx, sby, sbw, sbh, U * 0.15); ctx.fill();
    stamp(sunSprite(), sbx + sbh * 0.5, sby + sbh / 2, Math.min(1, sbh / (U * 0.6)));
    ctx.fillStyle = "#fff"; ctx.font = "800 " + Math.round(Math.min(U * 0.36, sbh * 0.5)) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(G.sun, sbx + sbh + (sbw - sbh) / 2 - 2, sby + sbh / 2);
    G.cards.forEach(function (cd, i) {
      var q = cardRect(i), x = q[0], y = q[1], w = q[2], h = q[3];
      var ok = cd.p.id === "shovel" || (cd.cool <= 0 && G.sun >= cd.p.cost);
      ctx.fillStyle = ok ? "#f3e2b8" : "#8f8670"; rr(x, y, w, h, w * 0.1); ctx.fill();
      drawPlant(cd.p.id, x + w / 2, y + h * 0.42, w * 0.82, null, 0);
      if (cd.p.cost) { ctx.fillStyle = "#3a2a10"; ctx.font = "700 " + Math.round(w * 0.24) + "px sans-serif"; ctx.fillText(cd.p.cost, x + w / 2, y + h * 0.88); }
      if (cd.cool > 0) { ctx.fillStyle = "rgba(0,0,0,.5)"; ctx.fillRect(x, y, w, h * Math.min(1, cd.cool / cd.p.cd)); }
      if (i === G.sel && (MP.usingKeys || G.armed)) { ctx.strokeStyle = "#ffd54a"; ctx.lineWidth = Math.max(3, w * 0.07); rr(x - 2, y - 2, w + 4, h + 4, w * 0.12); ctx.stroke(); }
      if (G.cur.zone === "bar" && i === G.cur.card) { ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; rr(x - 6, y - 6, w + 12, h + 12, w * 0.15); ctx.stroke(); }
    });
    // progress
    // progress (bottom right): how much of the level has come in
    var SY = OY + U * ROWS + U * 0.08, SH = U * 0.3;
    var pw = U * 2.6, px0 = OX + COLS * U - pw, frac = Math.min(1, G.spawned / G.total);
    ctx.fillStyle = "#1c1510"; rr(px0, SY, pw, SH, SH / 2); ctx.fill();
    ctx.fillStyle = "#7ac943"; if (frac > 0) { rr(px0 + pw * (1 - frac), SY, pw * frac, SH, SH / 2); ctx.fill(); }
    ctx.fillStyle = "#fff"; ctx.font = "700 " + Math.round(U * 0.22) + "px sans-serif"; ctx.textAlign = "right"; ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    G.flags.forEach(function (f) { ctx.fillText("🚩", px0 + pw * (1 - f) + 8, SY + SH / 2); });
    // name of the selected card
    var selc = G.cards[G.sel];
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = Math.round(U * 0.22) + "px sans-serif";
    ctx.fillText("Màn " + G.lv + (speed === 2 ? " ⏩x2" : "") + "  ·  👉 " + selc.p.name + (selc.p.info ? ": " + selc.p.info : "") + (MP.usingKeys ? "  (Menu: đổi cây)" : ""), OX - U * 0.8, SY + SH / 2, px0 - (OX - U * 0.8) - 10);
    // banner
    if (G.bannerT > 0) {
      ctx.globalAlpha = Math.min(1, G.bannerT);
      ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.fillRect(OX, OY + U * 2, U * COLS, U);
      ctx.fillStyle = G.banner.indexOf("ĐỢT") >= 0 || G.banner.indexOf("Đàn") >= 0 ? "#ff6b6b" : "#ffd54a";
      ctx.font = "800 " + Math.round(U * 0.55) + "px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(G.banner, OX + U * COLS / 2, OY + U * 2.5);
      ctx.globalAlpha = 1;
    }
  }

  // ------------------------------------------------------------------ input
  function moveCursor(dir) {
    var cu = G.cur;
    var n = G.cards.length;
    if (cu.zone === "bar") {
      var prev = SIDEBAR ? "up" : "left", next = SIDEBAR ? "down" : "right", back = SIDEBAR ? "right" : "down";
      if (dir === prev) cu.card = (cu.card + n - 1) % n;
      if (dir === next) cu.card = (cu.card + 1) % n;
      G.sel = cu.card;
      if (dir === back) cu.zone = "lawn";
      return;
    }
    if (SIDEBAR && dir === "left" && cu.c === 0) { cu.zone = "bar"; cu.card = G.sel; return; }
    if (!SIDEBAR && dir === "up" && cu.r === 0) { cu.zone = "bar"; cu.card = G.sel; return; }
    if (dir === "up" && cu.r > 0) cu.r--;
    if (dir === "down" && cu.r < ROWS - 1) cu.r++;
    if (dir === "left" && cu.c > 0) cu.c--;
    if (dir === "right" && cu.c < COLS - 1) cu.c++;
  }
  function nextCard() {
    // Menu key: jump to the next card that can be used now.
    for (var i = 1; i <= G.cards.length; i++) {
      var k = (G.sel + i) % G.cards.length, cd = G.cards[k];
      if (cd.p.id === "shovel" || (cd.cool <= 0 && G.sun >= cd.p.cost)) { G.sel = k; G.cur.card = k; sfx("select"); return; }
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
  // Touch / mouse: tap a card, then a lawn cell.
  // Touch: tap a card (it lights up), then a cell; each card is used once per tap so a stray tap
  // never plants. Tapping a sun picks it up and never plants.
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
    // A sun under the finger?
    for (i = 0; i < G.suns.length; i++) {
      var sn = G.suns[i];
      if (sn.fly > 0) continue;
      var dx = OX + sn.x * U - x, dy = OY + sn.y * U - y;
      if (dx * dx + dy * dy < U * U * 0.25) { sn.fly = 0.001; sn.fx = sn.x; sn.fy = sn.y; return; }
    }
    var c = Math.floor((x - OX) / U), r = Math.floor((y - OY) / U);
    if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return;
    G.cur.zone = "lawn"; G.cur.r = r; G.cur.c = c;
    if (!G.armed) { MP.toast("👆 Chạm vào thẻ cây " + (SIDEBAR ? "bên trái" : "ở trên") + " trước, rồi chạm ô cỏ", 1600); return; }
    if (tryUse(r, c)) G.armed = false;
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
  function play(lv) {
    startLevel(lv);
    MP.show("game");
    resize();
  }
  function pause() {
    MP.dialog("⏸ Tạm dừng", "Màn " + G.lv + " · ⚡ " + G.sun, [
      ["▶ Chơi tiếp", null],
      [speed === 2 ? "🐢 Tốc độ thường" : "⏩ Tốc độ x2", function () { speed = speed === 2 ? 1 : 2; store.set("vuon_speed", speed); }],
      ["🔁 Chơi lại màn này", function () { startLevel(G.lv); }],
      ["🔢 Chọn màn", buildLevels],
      ["📖 Cách chơi", help],
      ["🔊 Âm thanh", function () { MP.soundDialog(); }],
      ["☰ Về menu", function () { G = null; MP.show("home"); }],
    ]);
  }
  function help() {
    MP.dialog("📖 Cách chơi Cây và Ma",
      "Xác sống đi từ phải sang trái. Trồng cây để chặn, đừng để chúng vào nhà.\n" +
      "Mỗi hàng có một xe cắt cỏ cứu nguy một lần.\n\n" +
      "Remote / tay cầm:\n• Mũi tên: di chuyển ô trên bãi cỏ\n• OK: trồng cây đang chọn vào ô\n" +
      "• Đi lên quá hàng trên cùng: vào thanh chọn cây, ◀ ▶ chọn, OK hoặc ▼ để quay xuống\n" +
      "• Menu (tay cầm X / Y): đổi nhanh sang cây kế tiếp mua được\n• Back: tạm dừng (có tốc độ x2)\n\n" +
      "⚡ Nắng rơi từ trời và từ Hoa Nắng, tự bay về bộ đếm. Trồng nhiều Hoa Nắng lúc đầu!\n\n" +
      "Cây: " + PLANTS.map(function (p) { return p.name + " (" + p.cost + "⚡, mở ở màn " + p.unlock + "): " + p.info; }).join("\n") +
      "\n🪏 Xẻng: nhổ cây đi.\n\nĐiện thoại: chạm vào thẻ cây rồi chạm ô cỏ.", [["OK", null]]);
  }
  function buildLevels() {
    var html = "";
    for (var i = 1; i <= LEVELS; i++) html += '<div class="btn' + (i > maxLv ? " locked" : "") + '" data-act="pick" data-n="' + i + '">' + i + "</div>";
    $("levelGrid").innerHTML = html;
    $("levelsInfo").textContent = "Đã mở tới màn " + maxLv + ". Qua màn mới mở màn tiếp theo.";
    G = null;
    MP.show("levels");
    MP.setFocus(document.querySelector('#levelGrid .btn[data-n="' + maxLv + '"]'));
  }
  MP.onBack = function () {
    if (MP.current === "game" && G && !G.over && !G.won) {
      if (G.cur.zone === "bar") { G.cur.zone = "lawn"; return true; }
      pause(); return true;
    }
    if (MP.current === "levels") { MP.show("home"); return true; }
    return false;
  };
  MP.onShow = function (id) {
    if (id === "game") resize();
    if (id === "home") $("contBtn").textContent = "▶ Chơi tiếp (màn " + maxLv + ")";
  };
  window.addEventListener("resize", function () { setRotation(); if (MP.current === "game") resize(); });
  setRotation();
  MP.init({
    game: "vuon",
    actions: {
      cont: function () { play(maxLv); },
      levels: buildLevels,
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
  $("contBtn").textContent = "▶ Chơi tiếp (màn " + maxLv + ")";
  if (MP.param("test")) window.VG = { render: function () { render(); }, geo: function () { return { U: U, OX: OX, OY: OY, card0: cardRect(0), side: SIDEBAR, rot: ROT }; }, G: function () { return G; }, step: step, startLevel: startLevel, spawn: spawnZombie, place: function (r, c, id) { var cd = { p: PBY[id], cool: 0 }; G.sun += cd.p.cost; placePlant(r, c, cd); } };
  raf(frame);
})();
