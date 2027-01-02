/* Biệt Đội Bùm (folder phaothu): turn-based artillery (1 vs 1, 2 vs 2) against the computer or online.
 * Plain ES5 for old TV WebViews. The host (or the lone player) resolves every shot into a "replay"
 * that all screens play back, so online games never drift apart. */
(function () {
  "use strict";
  var $ = MP.$, store = MP.store, VEH = PD.VEH, ITEMS = PD.ITEMS, THEMES = PD.THEMES, LEVELS = PD.LEVELS;
  var W = 1600, H = 900, G = 520, VMAX = 1020, WINDK = 7, TURN_T = 20, UNIT = 72;
  MP.ownMusic = true;

  // ------------------------------------------------------------------ seeded random (same map on every screen)
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Smooth 1D value noise (only + - * /, so every device gets exactly the same numbers).
  function noise1(R, len, step) {
    var knots = [], n = Math.ceil(len / step) + 2, i;
    for (i = 0; i < n; i++) knots.push(R() * 2 - 1);
    return function (x) {
      var f = x / step, i0 = Math.floor(f), t = f - i0;
      t = t * t * (3 - 2 * t);
      return knots[i0] * (1 - t) + knots[i0 + 1] * t;
    };
  }

  // ------------------------------------------------------------------ terrain
  var mask = new Uint8Array(W * H), terrCv = document.createElement("canvas"), terrCtx;
  terrCv.width = W; terrCv.height = H; terrCtx = terrCv.getContext("2d");
  function solid(x, y) {
    x = x | 0; y = y | 0;
    if (x < 0 || x >= W || y < 0 || y >= H) return false;
    return mask[y * W + x] === 1;
  }
  function genMap(seed, ti) {
    var R = rng(seed), th = THEMES[ti], x, y;
    mask.fill ? mask.fill(0) : (function () { for (var i = 0; i < mask.length; i++) mask[i] = 0; })();
    var n1 = noise1(R, W, 260), n2 = noise1(R, W, 90), n3 = noise1(R, W, 35), nb = noise1(R, W, 120);
    function fillCol(x, top, bot) { top = Math.max(0, Math.round(top)); bot = Math.min(H - 1, Math.round(bot)); for (var y = top; y <= bot; y++) mask[y * W + x] = 1; }
    if (th.kind === "islands") {
      var cnt = 4 + Math.floor(R() * 2), isl = [];
      for (var k = 0; k < cnt; k++) {
        var w = 250 + R() * 170, cx = (k + 0.5) * W / cnt + (R() - 0.5) * 80, cy = 380 + R() * 260;
        isl.push([cx, cy, w, 110 + R() * 120]);
      }
      for (x = 0; x < W; x++) {
        for (var j = 0; j < isl.length; j++) {
          var I = isl[j], dx = (x - I[0]) / (I[2] / 2);
          if (dx <= -1 || dx >= 1) continue;
          var edge = Math.sqrt(1 - dx * dx);
          var top = I[1] - 28 * edge + n2(x) * 18 + n3(x) * 6;
          var bot = I[1] + I[3] * edge * (0.75 + 0.25 * edge) + nb(x) * 20;
          if (edge > 0.08) fillCol(x, top, bot);
        }
      }
    } else {
      for (x = 0; x < W; x++) {
        var t = x / W, base;
        if (th.kind === "valley") { var v = (t - 0.5) * 2; base = 360 + 260 * (1 - v * v); }
        else if (th.kind === "cliffs") { var st = Math.floor((n1(x) + 1) * 2.5); base = 330 + st * 75 + n3(x) * 8; }
        else base = 470 + n1(x) * 150;
        var top2 = base + n2(x) * 55 + n3(x) * 12;
        var bot2 = 760 + nb(x) * 70;
        if (top2 < bot2 - 20) fillCol(x, top2, bot2);
      }
      // a few holes and a gap, so the ground is not one flat slab
      var holes = 3 + Math.floor(R() * 4);
      for (var h = 0; h < holes; h++) carveMask(120 + R() * (W - 240), 520 + R() * 220, 30 + R() * 45);
      if (R() < 0.6) { var gx = 400 + R() * 800, gw = 26 + R() * 30; for (x = Math.round(gx); x < gx + gw; x++) for (y = 0; y < H; y++) mask[y * W + x] = 0; }
    }
    paintTerrain(seed, th);
  }
  function carveMask(cx, cy, r) {
    var r2 = r * r, x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)),
      y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
    for (var y = y0; y <= y1; y++) { var dy = y - cy, row = y * W; for (var x = x0; x <= x1; x++) { var dx = x - cx; if (dx * dx + dy * dy <= r2) mask[row + x] = 0; } }
  }
  function paintTerrain(seed, th) {
    var img = terrCtx.createImageData(W, H), d = img.data, R = rng(seed ^ 0x5bd1e995);
    var speck = new Int8Array(4096);
    for (var s = 0; s < speck.length; s++) speck[s] = Math.round((R() - 0.5) * 22);
    for (var x = 0; x < W; x++) {
      var depth = 0;
      for (var y = 0; y < H; y++) {
        var i = y * W + x;
        if (!mask[i]) { depth = 0; continue; }
        depth++;
        var c, k = speck[(x * 7 + y * 13) & 4095];
        if (depth < 7) c = th.top;
        else {
          var f = Math.min(1, (depth - 7) / 140);
          c = [th.soil[0] + (th.deep[0] - th.soil[0]) * f, th.soil[1] + (th.deep[1] - th.soil[1]) * f, th.soil[2] + (th.deep[2] - th.soil[2]) * f];
          if (((y + ((x * 3) >> 4)) % 26) < 2) k -= 14; // soft rock layers
        }
        var under = y + 1 < H && !mask[i + W] ? -40 : 0;
        var p = i * 4;
        d[p] = Math.max(0, Math.min(255, c[0] + k + under)); d[p + 1] = Math.max(0, Math.min(255, c[1] + k + under)); d[p + 2] = Math.max(0, Math.min(255, c[2] + k + under)); d[p + 3] = 255;
      }
    }
    terrCtx.putImageData(img, 0, 0);
    decorate(seed, th);
  }
  // Trees, flowers, crystals… painted on the ground picture (they are scenery: shells fly through them).
  function decorate(seed, th) {
    var R = rng(seed ^ 0x9e3779b9), c = terrCtx, x = 20 + R() * 40;
    function ball(px, py, r, col) { PA.ball(c, px, py, r, col); }
    while (x < W - 20) {
      var y = surfaceY(Math.round(x)), yl = surfaceY(Math.round(x - 10)), yr = surfaceY(Math.round(x + 10));
      if (y < H - 60 && Math.abs(yl - yr) < 10) {
        var k = R(), s = 0.7 + R() * 0.6, d = th.deco;
        if (d === "meadow") {
          if (k < 0.35) { c.fillStyle = "#7a4e2a"; c.fillRect(x - 3 * s, y - 34 * s, 6 * s, 34 * s); ball(x, y - 44 * s, 20 * s, "#4caf50"); ball(x - 12 * s, y - 36 * s, 13 * s, "#5cc45f"); ball(x + 12 * s, y - 37 * s, 12 * s, "#43a047"); }
          else if (k < 0.75) { var fc = ["#ff6b9a", "#ffd23f", "#ffffff", "#b388ff"][Math.floor(R() * 4)]; c.strokeStyle = "#3e8e41"; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 12 * s); c.stroke(); for (var p = 0; p < 5; p++) ball(x + Math.cos(p * 1.26) * 4 * s, y - 12 * s + Math.sin(p * 1.26) * 4 * s, 3 * s, fc); ball(x, y - 12 * s, 2.4 * s, "#ffb300"); }
          else { ball(x, y - 6 * s, 10 * s, "#66bb6a"); ball(x + 9 * s, y - 4 * s, 8 * s, "#57a85b"); }
        } else if (d === "palm") {
          if (k < 0.4) { c.strokeStyle = "#a0703f"; c.lineWidth = 6 * s; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 10 * s, y - 30 * s, x + 4 * s, y - 60 * s); c.stroke(); for (var f = 0; f < 5; f++) { var a = -2.6 + f * 0.55; PA.blob(c, x + 4 * s + Math.cos(a) * 16 * s, y - 60 * s + Math.sin(a) * 9 * s, 18 * s, 5 * s, "#2fae5a", a); } ball(x + 4 * s, y - 58 * s, 4 * s, "#7a4e2a"); }
          else if (k < 0.7) { ball(x, y - 4 * s, 6 * s, "#ffd9b8"); }
          else { ball(x, y - 7 * s, 9 * s, "#3fbf6a"); }
        } else if (d === "pine") {
          if (k < 0.5) { c.fillStyle = "#6b4a2f"; c.fillRect(x - 3 * s, y - 12 * s, 6 * s, 12 * s); for (var t = 0; t < 3; t++) { c.fillStyle = t % 2 ? "#2e7d5b" : "#256b4d"; c.beginPath(); c.moveTo(x - (22 - t * 5) * s, y - (10 + t * 16) * s); c.lineTo(x, y - (40 + t * 16) * s); c.lineTo(x + (22 - t * 5) * s, y - (10 + t * 16) * s); c.fill(); c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(x - 6 * s, y - (32 + t * 16) * s); c.lineTo(x, y - (40 + t * 16) * s); c.lineTo(x + 6 * s, y - (32 + t * 16) * s); c.fill(); } }
          else if (k < 0.62) { ball(x, y - 10 * s, 11 * s, "#ffffff"); ball(x, y - 27 * s, 8 * s, "#ffffff"); c.fillStyle = "#ff7a1a"; c.beginPath(); c.moveTo(x + 6 * s, y - 27 * s); c.lineTo(x + 14 * s, y - 26 * s); c.lineTo(x + 6 * s, y - 24 * s); c.fill(); }
          else ball(x, y - 4 * s, 7 * s, "#e8f2ff");
        } else if (d === "cactus") {
          if (k < 0.45) { c.strokeStyle = "#3f9b4c"; c.lineCap = "round"; c.lineWidth = 10 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 48 * s); c.stroke(); c.lineWidth = 7 * s; c.beginPath(); c.moveTo(x, y - 22 * s); c.lineTo(x - 12 * s, y - 22 * s); c.lineTo(x - 12 * s, y - 36 * s); c.moveTo(x, y - 30 * s); c.lineTo(x + 11 * s, y - 30 * s); c.lineTo(x + 11 * s, y - 42 * s); c.stroke(); ball(x, y - 50 * s, 4 * s, "#ff6b9a"); }
          else ball(x, y - 6 * s, 9 * s, "#c58652");
        } else if (d === "lava") {
          if (k < 0.4) { c.save(); c.shadowColor = "#ff6a1a"; c.shadowBlur = 14; ball(x, y - 6 * s, 9 * s, "#ff7a2a"); c.restore(); }
          else if (k < 0.7) { c.strokeStyle = "#3a2a2a"; c.lineWidth = 4 * s; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 34 * s); c.moveTo(x, y - 20 * s); c.lineTo(x - 12 * s, y - 30 * s); c.moveTo(x, y - 26 * s); c.lineTo(x + 10 * s, y - 36 * s); c.stroke(); }
          else ball(x, y - 7 * s, 9 * s, "#5a4a4a");
        } else if (d === "crystal") {
          var cc = ["#b388ff", "#7fe3ff", "#ff8ad8"][Math.floor(R() * 3)];
          for (var q = -1; q <= 1; q++) { var hh = (30 - Math.abs(q) * 10) * s, g = c.createLinearGradient(x + q * 9 * s - 6 * s, 0, x + q * 9 * s + 6 * s, 0); g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, cc); g.addColorStop(1, PA.shade(cc, -0.4)); c.fillStyle = g; c.beginPath(); c.moveTo(x + q * 9 * s - 6 * s, y); c.lineTo(x + q * 9 * s - 5 * s, y - hh); c.lineTo(x + q * 9 * s, y - hh - 9 * s); c.lineTo(x + q * 9 * s + 5 * s, y - hh); c.lineTo(x + q * 9 * s + 6 * s, y); c.fill(); }
        } else if (d === "lantern") {
          if (k < 0.5) { c.strokeStyle = "#5a3a20"; c.lineWidth = 3 * s; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 46 * s); c.lineTo(x + 14 * s, y - 46 * s); c.stroke(); c.save(); c.shadowColor = "#ffb347"; c.shadowBlur = 16; PA.blob(c, x + 14 * s, y - 34 * s, 9 * s, 11 * s, "#e53935"); c.restore(); c.fillStyle = "#ffd23f"; c.fillRect(x + 9 * s, y - 46 * s, 10 * s, 3 * s); }
          else ball(x, y - 6 * s, 8 * s, ["#ffd23f", "#ff6b6b"][Math.floor(R() * 2)]);
        } else if (d === "candy") {
          if (k < 0.45) { c.fillStyle = "#ffffff"; c.fillRect(x - 2 * s, y - 40 * s, 4 * s, 40 * s); var lc = ["#ff5fa2", "#4fc3f7", "#ffd23f"][Math.floor(R() * 3)]; ball(x, y - 46 * s, 14 * s, lc); c.strokeStyle = "rgba(255,255,255,.8)"; c.lineWidth = 3 * s; c.beginPath(); c.arc(x, y - 46 * s, 7 * s, 0, 5); c.stroke(); }
          else ball(x, y - 7 * s, 9 * s, ["#ff7eb6", "#7ed957", "#ffcf3a"][Math.floor(R() * 3)]);
        }
      }
      x += 34 + R() * 70;
    }
  }
  // A hole on the screen picture (the mask is carved separately).
  function carveView(x, y, r, rim) {
    var c = terrCtx;
    c.save();
    c.globalCompositeOperation = "destination-out";
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    if (rim) {
      c.globalCompositeOperation = "source-atop";
      c.strokeStyle = THEMES[M.theme].rim; c.lineWidth = 6;
      c.beginPath(); c.arc(x, y, r + 3, 0, Math.PI * 2); c.stroke();
    }
    c.restore();
  }
  function surfaceY(x) { for (var y = 0; y < H; y++) if (solid(x, y)) return y; return H + 100; }

  // ------------------------------------------------------------------ match state
  // M: the match. units: {name, v, team, ctl ("me" | "bot" | net slot), x, y, face, ang, hp, max, alive, delay, ss, items{}, flags{}, lastPw}
  var M = null, role = "solo", setup = { mode: [2, 4, 6, 8].indexOf(+store.get("pm_mode", 2)) >= 0 ? +store.get("pm_mode", 2) : 2, veh: +store.get("pm_veh", 0) || 0, lv: +store.get("pm_lv", 1) || 0, theme: -1 };
  var PIV = []; // cannon pivot + seat per mount in world units
  VEH.forEach(function (v, i) { PIV[i] = PA.mount(i, UNIT).piv; });
  // What this player owns and wears (bought in the shop with the shared Mplay coins).
  var INV = (function () {
    var s; try { s = JSON.parse(store.get("pm_inv", "")); } catch (e) { s = null; }
    if (!s || !s.own) s = { own: { boy: 1, girl: 1 }, eq: { rider: "boy" } };
    if (!s.eq) s.eq = { rider: "boy" };
    return s;
  })();
  function saveInv() { store.set("pm_inv", JSON.stringify(INV)); }
  function myEq() { var e = INV.eq; return { rider: e.rider || "boy", hat: e.hat || "", shirt: e.shirt || "", armor: e.armor || "", acc: e.acc || "", back: e.back || "", pet: e.pet || "" }; }
  function cleanEq(e) {
    e = e || {};
    function ok(list, id) { return PD.find(list, id) ? id : ""; }
    return { rider: ok(PD.RIDERS, e.rider) || "boy", hat: ok(PD.GEAR, e.hat), shirt: ok(PD.GEAR, e.shirt), armor: ok(PD.GEAR, e.armor), acc: ok(PD.GEAR, e.acc), back: ok(PD.GEAR, e.back), pet: ok(PD.GEAR, e.pet) };
  }
  // Computer players dress up more the harder they are.
  function playerId() {
    var id = store.get("pm_pid", "");
    if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); store.set("pm_pid", id); }
    return id;
  }
  // ---- top 20 by win rate (kept on the Mplay server)
  function rankShow() {
    $("rankList").innerHTML = '<div class="rk wait">Đang tải bảng xếp hạng…</div>';
    $("rankMe").textContent = "";
    MP.show("rank");
    MP.net.connect(function () { MP.net.send({ op: "rank_top", id: playerId() }); });
    setTimeout(function () { if ($("rankList").querySelector(".wait")) $("rankList").innerHTML = '<div class="rk wait">Chưa kết nối được máy chủ, thử lại sau nhé.</div>'; }, 6000);
  }
  function rankFill(d) {
    var medal = ["🥇", "🥈", "🥉"], h = '<div class="rk head"><b>#</b><span>Người chơi</span><i>Trận</i><i>Thắng</i><i>Online</i><em>Tỷ lệ</em></div>';
    (d.top || []).forEach(function (r, i) {
      h += '<div class="rk' + (i < 3 ? " top" + (i + 1) : "") + '"><b>' + (medal[i] || (i + 1)) + "</b><span>" + MP.esc(r.n) + "</span><i>" + r.m + "</i><i>" + r.w + "</i><i>" + r.ow + "/" + r.om + "</i><em>" + r.rate + "%</em></div>";
    });
    if (!(d.top || []).length) h += '<div class="rk wait">Chưa ai đủ ' + (d.min || 10) + " trận. Đánh thêm để lên bảng nhé!</div>";
    $("rankList").innerHTML = h;
    var me = d.me;
    $("rankMe").textContent = me ? (me.pos ? "Bạn đứng thứ " + me.pos + " · " : "Bạn chưa lên bảng (cần " + (d.min || 10) + " trận) · ") + "đã đánh " + me.m + " trận, thắng " + me.w + " (" + me.rate + "%)" : "Bạn chưa có trận nào được tính. Tính trận online và trận với máy từ mức Trung bình.";
  }
  function botEq(lv) {
    var e = { rider: PD.RIDERS[Math.floor(Math.random() * PD.RIDERS.length)].id, hat: "", shirt: "", armor: "", acc: "", back: "", pet: "" };
    var n = [0, 1, 3, 5][lv];
    ["hat", "shirt", "armor", "acc", "back", "pet"].sort(function () { return Math.random() - 0.5; }).slice(0, n).forEach(function (slot) {
      var opts = PD.GEAR.filter(function (g) { return g.slot === slot && !g.lux && g.price <= [0, 5000, 13000, 60000][lv]; });
      if (opts.length) e[slot] = opts[Math.floor(Math.random() * opts.length)].id;
    });
    return e;
  }
  function newUnit(name, v, team, ctl, eq) {
    var it = {}; ITEMS.forEach(function (x) { it[x.id] = 1; });
    eq = cleanEq(eq);
    var st = PD.stats(v, eq);
    return { name: name, v: v, team: team, ctl: ctl, eq: eq, x: 0, y: 0, face: 1, ang: 45, hp: st.hp, max: st.hp, atk: st.atk, def: st.def, move: st.move, alive: true,
      delay: 0, ss: 0, items: it, flags: {}, lastPw: 0, fuel: st.move, itemUsed: false, shot: "s1" };
  }
  // Map hazards (own versions): a sun that powers up shells, a lightning pillar that charges them, a whirlwind that bends them.
  function makeHazards(seed) {
    var R = rng(seed ^ 0x51ed27), out = [], n = 1 + Math.floor(R() * 2), kinds = ["sun", "bolt", "tor"], used = {};
    for (var i = 0; i < n; i++) {
      var k = kinds[Math.floor(R() * 3)];
      if (used[k]) k = kinds[(kinds.indexOf(k) + 1) % 3];
      used[k] = 1;
      var x = Math.round(300 + R() * 1000);
      if (k === "sun") out.push({ k: k, x: x, y: Math.round(110 + R() * 140), r: 62 });
      else if (k === "bolt") out.push({ k: k, x: x, y: 0, y2: Math.round(260 + R() * 140), r: 16 });
      else out.push({ k: k, x: x, y: Math.round(180 + R() * 180), r: 82 });
    }
    return out;
  }
  function startMatch(seed, theme, lv, units, opts) {
    M = { seed: seed, theme: theme, lv: lv, units: units, turn: -1, wind: [0, 0], windShow: [0, 0], windLeft: 0, state: "wait", t: 0, craters: [], haz: makeHazards(seed),
      timer: TURN_T, shot: "s1", pw: 0, charging: false, chargeT: 0, playing: null, queue: [], fx: [], texts: [], over: false,
      aimT: 0, moved: 0, bot: null, cam: { x: W / 2, y: H / 2 }, intro: opts && opts.placed ? 0 : 2.8, bubbles: [] };
    genMap(seed, theme);
    BG = null;
    if (!opts || !opts.placed) {
      var R = rng(seed ^ 0x2545F491), n = units.length, slots = [], i;
      for (i = 0; i < n; i++) slots.push((i + 0.5) * W / n);
      // teams alternate along the map in 2v2; 1v1 random side
      var order = units.map(function (u, k) { return k; });
      if (n === 2 && R() < 0.5) order.reverse();
      if (n > 2) {
        // teams take turns along the map: blue, red, blue, red… (or red first)
        var tA = [], tB = [], first = R() < 0.5;
        units.forEach(function (u, k) { (u.team === 0 ? tA : tB).push(k); });
        var a1 = first ? tA : tB, b1 = first ? tB : tA; order = [];
        for (i = 0; i < Math.max(a1.length, b1.length); i++) { if (a1[i] != null) order.push(a1[i]); if (b1[i] != null) order.push(b1[i]); }
      }
      order.forEach(function (ui, k) {
        var u = units[ui], x = Math.round(slots[k] + (R() - 0.5) * 90), tries = 0;
        while (surfaceY(x) > H - 40 && tries++ < 80) x += (tries % 2 ? 1 : -1) * tries * 6;
        x = Math.max(30, Math.min(W - 30, x));
        u.x = x; u.y = surfaceY(x); u.face = x < W / 2 ? 1 : -1;
        u.delay = Math.floor(R() * 120);
      });
    }
    MP.show("game");
    resize();
    PA.music("battle");
  }

  // ------------------------------------------------------------------ units on the ground
  function supported(x, y) { return solid(x, y + 1) || solid(x - 7, y + 1) || solid(x + 7, y + 1); }
  function settle(u) { // drop a unit until it stands on something or falls off the world
    var y = Math.round(u.y);
    while (!supported(u.x, y) && y < H + 40) y++;
    while (solid(u.x, y) && y > 0) y--; // pushed out if buried
    return y;
  }
  function tryMove(u, dir) {
    var nx = u.x + dir;
    if (nx < 12 || nx > W - 12) return false;
    var ny = u.y;
    if (solid(nx, ny)) {
      var k; for (k = 1; k <= 8; k++) if (!solid(nx, ny - k)) break;
      if (k > 8) return false;
      ny -= k;
    }
    u.x = nx; u.y = ny;
    var fy = settle(u); u.y = fy;
    return true;
  }
  function muzzle(u, ang) {
    var p = charPic(u.v) ? picPivot(u.v) : PIV[u.v], a = ang * Math.PI / 180;
    var px = u.x + p.x * u.face, py = u.y + p.y;
    return { x: px + Math.cos(a) * p.len * u.face, y: py - Math.sin(a) * p.len };
  }
  // effect pictures (Gemini, black background turned see-through)
  var FXN = ["boom", "bigboom", "magic", "elec", "puff", "leaf", "heal", "pow", "tele", "calm", "dizzy", "crown", "bolt", "beam", "fire", "tor", "hearts", "shield", "smoke", "dust", "ring", "rocks", "spark", "confetti"];
  // a picture effect: grows from s0 to s1 (world units) over d seconds and fades; u = follow that rider
  function fxPic(n, x, y, s0, s1, d, o) {
    if (!M || !PA.img("fx_" + n) || M.fx.length > 150) return false;
    o = o || {};
    M.fx.push({ k: "pic", n: n, x: x, y: y, s0: s0, s1: s1, t: -(o.delay || 0), d: d, rot: o.rot || 0, spin: o.spin || 0, vy: o.vy || 0, u: o.u, oy: o.oy || 0, add: !!o.add, hold: o.hold || 0.45, pop: !!o.pop });
    return true;
  }
  // Pictures: the zodiac riders in their carts (made with Gemini by the game's owner), cannon, shells, items.
  var PIC = (function () {
    var n = ["cannon_gold", "cannon_bronze", "z_sun", "z_bolt", "z_tor", "m_bomb", "m_spore", "m_envelope", "m_coin", "m_star", "m_drop", "bs_meteor"];
    VEH.forEach(function (v) { n.push("c_" + v.id, "b_" + v.id); });
    ["ty", "suu", "dan", "mao", "thin"].forEach(function (k) { n.push("bs_" + k); });
    ITEMS.forEach(function (it) { n.push("i_" + it.id); });
    PD.GEAR.forEach(function (g) { if (!g.ic || PD.HAVE[g.id]) n.push(g.id); });
    THEMES.forEach(function (t) { if (t.bg) n.push(t.bg); });
    FXN.forEach(function (k) { n.push("fx_" + k); });
    return n;
  })();
  PA.load(PIC);
  PA.ready(function () { BG = null; homeHero(); if (MP.current === "shop") shopShow(); if (MP.current === "pick" && pickThen) vehPicker(pickThen); });
  var RH = 116; // rider picture height in world units
  function charPic(v) { return PA.img("c_" + VEH[v].id); }
  // cannon pivot on a rider picture (world units, facing right, feet at 0,0)
  function picPivot(v) { var im = charPic(v); var w = RH * im.width / im.height; return { x: -w * 0.3, y: -RH * 0.36, len: RH * 0.62, w: RH * 0.15 }; }
  // draw rider + cart (+ cannon behind, + hat on the head) at canvas point x,y with height hpx
  // anim: { sx, sy, rot, dx, dy, t } = breathing, hops, recoil… (feet stay on the ground)
  function drawRider(c, u, x, y, hpx, face, ang, alpha, anim) {
    var im = charPic(u.v), w = hpx * im.width / im.height, m = PD.META["c_" + VEH[u.v].id] || { hx: 0.5, hw: 0.6, ht: 0 };
    var A = anim || { sx: 1, sy: 1, rot: 0, dx: 0, dy: 0, t: Date.now() / 1000 };
    c.save(); c.translate(x, y); c.scale(face, 1);
    if (alpha != null) c.globalAlpha = alpha;
    // a little pet floats behind, bobbing on its own
    var pet = u.eq && u.eq.pet && PA.img(u.eq.pet);
    if (pet) { var pw = w * 0.56, ph = pw * pet.height / pet.width; if (ph > hpx * 0.62) { pw *= hpx * 0.62 / ph; ph = hpx * 0.62; } c.drawImage(pet, -w * 0.64 - pw / 2, -hpx * 0.8 - ph / 2 + Math.sin(A.t * 2.6) * hpx * 0.05, pw, ph); }
    c.translate(A.dx, A.dy); c.rotate(A.rot); c.scale(A.sx, A.sy);
    // things worn on the back (wings, cape, rocket pack) sit behind the body
    var bk = u.eq && u.eq.back && PA.img(u.eq.back);
    if (bk) { var bw = w * 0.72, bh = bw * bk.height / bk.width; c.save(); c.translate(-w * 0.18, -hpx * 0.6); c.rotate(Math.sin(A.t * 3) * 0.06); c.drawImage(bk, -bw / 2, -bh / 2, bw, bh); c.restore(); }
    var cn = PA.img(VEH[u.v].g > 1.1 || VEH[u.v].def >= 10 ? "cannon_bronze" : "cannon_gold");
    if (cn && ang != null) {
      var px = -w * 0.3, py = -hpx * 0.36, L = hpx * 0.62, T = L * cn.height / cn.width;
      c.save(); c.translate(px, py); c.rotate(-ang); c.drawImage(cn, -L * 0.12 - (A.kick || 0) * L * 0.15, -T / 2, L, T); c.restore();
    }
    var acc = u.eq && u.eq.acc && PA.img(u.eq.acc), ak = acc && (ACC_AT[u.eq.acc] || "hand");
    var HX = -w / 2 + w * m.hx, HW = w * m.hw, HT = -hpx + hpx * m.ht;
    if (acc && ak === "wing") accPic(c, acc, -w * 0.2, -hpx * 0.6, w * 0.7, Math.sin(A.t * 3) * 0.06);
    // helmets and hoods: the sides go behind the head so the face shows through the opening
    var hat = u.eq && u.eq.hat && PA.img(u.eq.hat), hd = PD.HEAD[VEH[u.v].id], hb = u.eq && PD.HATB[u.eq.hat] || [0.5, 0.86, 0.98], hbox = null;
    if (hat && hd) {
      var hw = w * hd[2] * 1.02 / hb[1], hh = hw * hat.height / hat.width;
      if (hb[3]) hw *= 1.1, hh *= 1.1;
      hbox = { x: -w / 2 + w * hd[0] - hw * hb[0], y: -hpx + hpx * hd[1] - hh * hb[2] + (hb[3] ? hpx * 0.05 : 0), w: hw, h: hh };
      if (hb[3]) c.drawImage(hat, hbox.x, hbox.y, hbox.w, hbox.h);
    }
    c.drawImage(im, -w / 2, -hpx, w, hpx);
    // held things sit at the front of the cart; glasses on the eyes; necklace/scarf under the chin
    if (acc && ak === "hand") accPic(c, acc, w * 0.36, -hpx * 0.3, w * 0.34, -0.25 + Math.sin(A.t * 2.4) * 0.08);
    if (acc && ak === "face") accPic(c, acc, HX + HW * 0.16, HT + HW * 0.52, HW * 0.62, 0);
    if (acc && ak === "neck") accPic(c, acc, HX + HW * 0.04, HT + HW * 0.98, HW * 0.66, 0);
    if (hat && hbox) {
      if (hb[3]) { var fr = hatFront(u.eq.hat, hat, hb[2]); c.drawImage(fr, hbox.x, hbox.y, hbox.w, hbox.h * hb[2]); }
      else c.drawImage(hat, hbox.x, hbox.y, hbox.w, hbox.h);
    } else if (hat) {
      var hw2 = w * m.hw * 0.78, hh2 = hw2 * hat.height / hat.width, hx = -w / 2 + w * m.hx, hy = -hpx + hpx * m.ht + hpx * 0.16;
      c.drawImage(hat, hx - hw2 / 2, hy - hh2, hw2, hh2);
    }
    if (acc && ak === "bow") accPic(c, acc, HX + HW * 0.34, HT + HW * 0.1, HW * 0.42, 0.35);
    if (acc && ak === "top") accPic(c, acc, HX, HT - HW * 0.1 - (hat ? HW * 0.2 : 0) + Math.sin(A.t * 2.2) * HW * 0.05, HW * 0.8, 0);
    c.restore();
  }
  // The top part of a helmet or hood (above the face opening), fading out at its lower edge so no hard line shows.
  var FRONTS = {};
  function hatFront(id, im, cut) {
    if (FRONTS[id]) return FRONTS[id];
    var cv = document.createElement("canvas"), h = Math.max(1, Math.round(im.height * cut));
    cv.width = im.width; cv.height = h;
    var g = cv.getContext("2d");
    g.drawImage(im, 0, 0, im.width, h, 0, 0, im.width, h);
    g.globalCompositeOperation = "destination-out";
    var gr = g.createLinearGradient(0, h * 0.86, 0, h);
    gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(1, "rgba(0,0,0,1)");
    g.fillStyle = gr; g.fillRect(0, h * 0.86, im.width, h * 0.14 + 1);
    if (im.complete && im.naturalWidth) FRONTS[id] = cv;
    return cv;
  }
  // where each accessory goes on the body (anything not listed is held at the front of the cart)
  var ACC_AT = { c_kinh: "face", c_kinhtron: "face", c_halo: "top", c_ngoctrai: "neck", c_khan: "neck", c_no: "bow", c_canh: "wing" };
  function accPic(c, im, x, y, aw, rot) {
    var ah = aw * im.height / im.width;
    c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(im, -aw / 2, -ah / 2, aw, ah); c.restore();
  }
  // How a rider moves this frame: breathing, a bob on its turn, hops while driving, recoil, shake when hit, cheering.
  function riderAnim(u, i, now, K2) {
    var t = now + i * 1.37, b = Math.sin(t * 3.1) * 0.028, A = { sx: 1 - b * 0.6, sy: 1 + b, rot: Math.sin(t * 1.5) * 0.025, dx: 0, dy: 0, t: t };
    if (!u.alive) return A;
    if (M && M.turn === i && M.state === "aim") { A.dy -= Math.abs(Math.sin(t * 4.2)) * 3 * K2; A.rot += Math.sin(t * 2.1) * 0.02; }
    if (u.moving > 0) { A.dy -= Math.abs(Math.sin(t * 15)) * 6 * K2; A.rot += Math.sin(t * 15) * 0.07; }
    if (u.recoil > 0) { var r = u.recoil / 0.45; A.sx *= 1 + 0.14 * r; A.sy *= 1 - 0.12 * r; A.dx -= 7 * r * K2; A.kick = r; }
    if (u.hit > 0) { A.dx += Math.sin(t * 70) * 5 * K2; A.rot += Math.sin(t * 50) * 0.06; }
    if (u.cheer > 0) { A.dy -= Math.abs(Math.sin(u.cheer * 9)) * 14 * K2; A.rot += Math.sin(u.cheer * 9) * 0.05; }
    if (u.sad > 0) { A.rot += 0.12 * Math.min(1, u.sad); A.sy *= 0.97; }
    if (u.hop > 0) { A.dy -= Math.sin(u.hop / 0.5 * Math.PI) * 9 * K2; }
    return A;
  }
  function seat(u) { var p = PIV[u.v]; return { x: u.x + p.seat.x * u.face, y: u.y + p.seat.y }; }
  function enemiesOf(u) { return M.units.filter(function (o) { return o.alive && o.team !== u.team; }); }

  // ------------------------------------------------------------------ resolving a shot into a replay
  // rec: { s: shooter, T: total time, P: [[t0, kind, x, y, x, y, ...]] (30 points / s), E: [[t, type, ...]], F: final unit states }
  function resolve(si, cmd) {
    var shooter = M.units[si], V = VEH[shooter.v], S = V[cmd.shot], dt = 1 / 120, t = 0;
    var units = M.units.map(function (u) { return { x: u.x, y: u.y, hp: u.hp, alive: u.alive, team: u.team, ss: u.ss, def: u.def || 0 }; });
    var wind = shooter.flags.calm ? [0, 0] : M.wind, pow = (shooter.flags.pow ? 1.4 : 1) * (shooter.atk || 100) / 100, tele = !!shooter.flags.tele;
    var P = [], E = [], projs = [], gfac = V.g * (S.g || 1), wfac = V.wind * (S.wind || 1), spd = V.spd * (S.spd || 1);
    function ev(a) { E.push(a); }
    function crater(x, y, r, rim) { x = Math.round(x); y = Math.round(y); r = Math.round(r); carveMask(x, y, r); M.craters.push([Math.round(x), Math.round(y), Math.round(r), rim ? 1 : 0]); ev([t, "c", Math.round(x), Math.round(y), Math.round(r), rim ? 1 : 0]); }
    function hurt(ui, dmg, from) {
      var u = units[ui];
      if (!u.alive || dmg <= 0) return;
      dmg = Math.round(dmg * (1 - (u.def || 0) / 100));
      if (dmg <= 0) return;
      u.hp = Math.max(0, u.hp - dmg);
      ev([t, "d", ui, dmg, u.hp]);
      if (u.team !== units[si].team) units[si].ss = Math.min(100, units[si].ss + dmg / 5);
      u.ss = Math.min(100, u.ss + dmg / 9);
      if (u.hp <= 0) { u.alive = false; ev([t + 0.05, "k", ui]); }
    }
    function boom(x, y, r, dmg, direct, p) {
      if (p && p.sun) { r = Math.round(r * 1.25); dmg *= 1.4; }
      if (p && p.charged && !tele) { var cs = { bolt: 1, bdmg: 120 }; bolts(x, cs); }
      if (tele) {
        tele = false;
        ev([t, "x", Math.round(x), Math.round(y), 22, 2]);
        units[si].x = Math.max(14, Math.min(W - 14, Math.round(x))); units[si].y = Math.round(y);
        ev([t, "t", si, units[si].x, units[si].y]);
        return;
      }
      ev([t, "x", Math.round(x), Math.round(y), r, r > 60 ? 1 : 0]);
      crater(x, y, r, true);
      units.forEach(function (u, ui) {
        if (!u.alive) return;
        var dx = u.x - x, dy = (u.y - 22) - y, d = Math.sqrt(dx * dx + dy * dy), R = r + 28;
        if (d < R) hurt(ui, dmg * pow * (1 - 0.65 * d / R) * (direct === ui ? 1.15 : 1), si);
      });
    }
    function unitAt(x, y, skip) {
      for (var i = 0; i < units.length; i++) {
        var u = units[i];
        if (!u.alive || i === skip) continue;
        var dx = u.x - x, dy = (u.y - 22) - y;
        if (dx * dx + dy * dy < 28 * 28) return i;
      }
      return -1;
    }
    function launch(x, y, vx, vy, props, t0) {
      var p = { x: x, y: y, vx: vx, vy: vy, s: props, t0: t0, done: false, path: [t0, props.kind || cmd.shot, Math.round(x), Math.round(y)], n: 0,
        bounce: props.bounce || 0, mode: "fly", left: 0, dir: 1, age: 0, sun: false, charged: false };
      P.push(p.path);
      projs.push(p);
      return p;
    }
    function startShells(t0) {
      var m = muzzle(shooter, cmd.ang), n = S.n || 1;
      for (var k = 0; k < n; k++) {
        var a = (cmd.ang + (k - (n - 1) / 2) * (S.spread || 0)) * Math.PI / 180, v = VMAX * spd * cmd.pw / 100;
        launch(m.x, m.y, Math.cos(a) * v * cmd.face, -Math.sin(a) * v, S, t0);
      }
    }
    // the laser beam: a straight line through everything
    if (S.beam) {
      var m = muzzle(shooter, cmd.ang), a = cmd.ang * Math.PI / 180, dx = Math.cos(a) * cmd.face, dy = -Math.sin(a), x = m.x, y = m.y, hit = {}, L = 0;
      t = 0.35;
      while (x > -20 && x < W + 20 && y > -400 && y < H + 20 && L < 2600) {
        if (L % 18 < 6 && solid(x, y)) crater(x, y, S.r, false);
        var ui = unitAt(x, y, si);
        if (ui >= 0 && !hit[ui]) { hit[ui] = 1; }
        x += dx * 6; y += dy * 6; L += 6;
      }
      E.unshift([0.3, "m", Math.round(m.x), Math.round(m.y), Math.round(x), Math.round(y)]);
      t = 0.45;
      for (var hk in hit) if (hit.hasOwnProperty(hk)) hurt(+hk, S.dmg * pow, si);
      t = 1.2;
    } else {
      startShells(0);
      var duals = shooter.flags.dual && cmd.shot !== "ss" ? 1 : 0, rec = 0;
      while (t < 14) {
        var alive = 0;
        for (var i = 0; i < projs.length; i++) {
          var p = projs[i];
          if (p.done || t < p.t0) { if (!p.done) alive++; continue; }
          alive++;
          stepProj(p);
          if (!p.done && ++p.n % 4 === 0) p.path.push(Math.round(p.x), Math.round(p.y));
        }
        t += dt;
        if (!alive) {
          if (duals > 0) { duals--; startShells(t + 0.35); continue; }
          break;
        }
      }
    }
    function endPath(p) { p.done = true; p.path.push(Math.round(p.x), Math.round(p.y)); }
    function stepProj(p) {
      var s = p.s;
      p.age += dt;
      if (p.mode === "drill") {
        var sp = 520, nx = p.x + p.dx * sp * dt, ny = p.y + p.dy * sp * dt;
        p.left -= sp * dt; p.x = nx; p.y = ny;
        if ((p.cut = (p.cut || 0) + sp * dt) > 9) { p.cut = 0; if (solid(p.x, p.y)) crater(p.x, p.y, 11, false); }
        var hu = unitAt(p.x, p.y, -1);
        if (hu >= 0 || p.left <= 0 || p.x < 0 || p.x > W || p.y > H) { endPath(p); if (p.y <= H) boom(p.x, p.y, s.r, s.dmg, hu, p); after(p.x, p.y, s, p); }
        return;
      }
      if (p.mode === "roll") {
        var step = 240 * dt, ox = p.x;
        p.x += p.dir * step; p.left -= step;
        var yy = p.y;
        if (solid(p.x, yy)) { var k; for (k = 1; k <= 7; k++) if (!solid(p.x, yy - k)) break; if (k > 7) { p.x = ox; p.left = 0; } else yy -= k; }
        var fall = 0; while (!solid(p.x, yy + 1) && fall < 6 && yy < H + 30) { yy++; fall++; }
        p.y = yy;
        var hu2 = unitAt(p.x, p.y - 6, -1);
        if (p.y > H + 20) { endPath(p); return; }
        if (hu2 >= 0 || p.left <= 0) { endPath(p); boom(p.x, p.y - 4, s.r, s.dmg, hu2, p); after(p.x, p.y - 4, s, p); }
        return;
      }
      var ox2 = p.x, oy2 = p.y;
      p.vx += wind[0] * WINDK * wfac * dt;
      p.vy += (G * gfac + wind[1] * WINDK * wfac) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      for (var hz = 0; hz < M.haz.length; hz++) {
        var Z = M.haz[hz], zx = p.x - Z.x, zy = p.y - Z.y;
        if (Z.k === "sun" && !p.sun && zx * zx + zy * zy < Z.r * Z.r) { p.sun = true; ev([t, "h", hz, Math.round(p.x), Math.round(p.y)]); }
        else if (Z.k === "bolt" && !p.charged && Math.abs(zx) < Z.r + 4 && p.y > Z.y && p.y < Z.y2) { p.charged = true; ev([t, "h", hz, Math.round(p.x), Math.round(p.y)]); }
        else if (Z.k === "tor" && zx * zx + zy * zy < Z.r * Z.r) { var wv = 5.5 * dt, cw = Math.cos(wv), sw = Math.sin(wv), nvx = p.vx * cw - p.vy * sw; p.vy = p.vx * sw + p.vy * cw; p.vx = nvx; if (!p.tor) { p.tor = true; ev([t, "h", hz, Math.round(p.x), Math.round(p.y)]); } }
      }
      if (s.split && !p.split && p.vy >= 0) {
        p.split = true; endPath(p);
        var ns = s.split, sub = { r: s.r, dmg: s.dmg, kind: "sp" };
        for (var q = 0; q < ns; q++) { var ch = launch(p.x, p.y, p.vx + (q - (ns - 1) / 2) * 75, p.vy, sub, t); ch.sun = p.sun; ch.charged = p.charged; }
        return;
      }
      if (p.x < -60 || p.x > W + 60 || p.y > H + 60) { endPath(p); return; }
      // check the way between the last two points (shells move up to 11 px per step)
      var segs = Math.max(1, Math.ceil(Math.max(Math.abs(p.x - ox2), Math.abs(p.y - oy2)) / 4));
      for (var g = 1; g <= segs; g++) {
        var cx = ox2 + (p.x - ox2) * g / segs, cy = oy2 + (p.y - oy2) * g / segs;
        var hu3 = unitAt(cx, cy, p.age < 0.12 ? si : -1);
        if (hu3 >= 0) { p.x = cx; p.y = cy; endPath(p); boom(cx, cy, s.r, s.dmg, hu3, p); after(cx, cy, s, p); return; }
        if (solid(cx, cy)) {
          if (p.bounce > 0) {
            var bx = ox2 + (p.x - ox2) * (g - 1) / segs, by = oy2 + (p.y - oy2) * (g - 1) / segs;
            var nx2 = 0, ny2 = 0;
            for (var oy = -6; oy <= 6; oy += 3) for (var ox3 = -6; ox3 <= 6; ox3 += 3) if (solid(cx + ox3, cy + oy)) { nx2 -= ox3; ny2 -= oy; }
            var nl = Math.sqrt(nx2 * nx2 + ny2 * ny2) || 1; nx2 /= nl; ny2 /= nl;
            var dot = p.vx * nx2 + p.vy * ny2;
            p.vx = (p.vx - 2 * dot * nx2) * 0.6; p.vy = (p.vy - 2 * dot * ny2) * 0.6;
            p.x = bx; p.y = by; p.bounce--;
            p.path.push(Math.round(bx), Math.round(by));
            if (s.boom) boom(cx, cy, s.r, s.dmg, -1, p);
            if (Math.abs(p.vx) + Math.abs(p.vy) < 140) { endPath(p); boom(bx, by, s.r, s.dmg, -1, p); after(bx, by, s, p); }
            return;
          }
          p.x = cx; p.y = cy;
          if (s.drill && p.mode === "fly") {
            var vl = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
            p.mode = "drill"; p.dx = p.vx / vl; p.dy = p.vy / vl; p.left = s.drill;
            return;
          }
          if (s.roll && p.mode === "fly") {
            p.mode = "roll"; p.dir = p.vx >= 0 ? 1 : -1; p.left = s.roll;
            while (solid(p.x, p.y) && p.y > 0) p.y--;
            return;
          }
          endPath(p);
          boom(cx, cy, s.r, s.dmg, -1, p);
          after(cx, cy, s, p);
          return;
        }
      }
    }
    function bolts(x, s) {
      for (var k = 0; k < s.bolt; k++) {
        var bx = Math.round(x + (k - (s.bolt - 1) / 2) * 56), yg = surfaceY(bx);
        var tb = t + 0.15 + k * 0.08, save = t; t = tb;
        ev([tb, "b", bx, Math.min(yg, H)]);
        units.forEach(function (u, ui) { if (u.alive && Math.abs(u.x - bx) < 26 && u.y <= yg + 40) hurt(ui, s.bdmg * pow, si); });
        if (yg < H) crater(bx, yg, 14, true);
        t = save;
      }
    }
    function after(x, y, s, p) {
      if (s.bolt) bolts(x, s);
      if (s.rain) rain(x, s);
      if (s.cluster) for (var k = 0; k < s.cluster; k++) launch(x, y - 8, (k - (s.cluster - 1) / 2) * 95 + (k % 2 ? 20 : -20), -300 - (k % 3) * 70, { r: 17, dmg: s.cdmg, kind: "cl" }, t + 0.08);
    }
    function rain(x, s) {
      for (var k = 0; k < s.rain; k++) {
        var rx = x + (k - (s.rain - 1) / 2) * 46 + (k % 2 ? 9 : -9);
        launch(rx, -60 - k * 25, (k - (s.rain - 1) / 2) * 6, 260, { r: s.r, dmg: s.dmg, kind: "rn" }, t + 0.3 + k * 0.1);
      }
    }
    // everyone left in the air drops; out of the world means out of the game
    var endT = t + 0.2;
    units.forEach(function (u, ui) {
      var fake = { x: u.x, y: u.y }, ny = settle(fake);
      if (ny !== Math.round(u.y)) { u.y = ny; ev([endT, "f", ui, u.x, ny]); }
      if (u.alive && u.y > H) { u.alive = false; u.hp = 0; ev([endT + 0.5, "k", ui, 1]); }
    });
    E.sort(function (a, b) { return a[0] - b[0]; });
    var T = Math.max(endT + 0.6, E.length ? E[E.length - 1][0] + 0.6 : 0);
    return { s: si, T: Math.round(T * 100) / 100, P: P, E: E.map(function (e) { e[0] = Math.round(e[0] * 1000) / 1000; return e; }),
      F: units.map(function (u) { return [Math.round(u.x), Math.round(u.y), u.hp, u.alive ? 1 : 0, Math.round(u.ss)]; }), sh: cmd.shot, pw: Math.round(cmd.pw) };
  }

  // ------------------------------------------------------------------ replay (same on every screen)
  function playRec(rec, then) {
    var sh = M.units[rec.s];
    if (sh) { sh.lastPw = rec.pw; sh.charging = false; sh.recoil = 0.45; }
    M.playing = { rec: rec, t: 0, ei: 0, then: then };
    M.state = "fly";
    sfx(rec.sh === "ss" ? "ss" : "fire");
  }
  function stepPlay(dt) {
    var pl = M.playing, rec = pl.rec;
    pl.t += dt;
    while (pl.ei < rec.E.length && rec.E[pl.ei][0] <= pl.t) applyEv(rec.E[pl.ei++]);
    if (pl.t >= rec.T) {
      while (pl.ei < rec.E.length) applyEv(rec.E[pl.ei++]);
      rec.F.forEach(function (f, i) { var u = M.units[i]; if (!u) return; u.x = f[0]; u.y = f[1]; u.hp = f[2]; u.alive = !!f[3]; u.ss = f[4]; u.fallFrom = null; });
      M.playing = null;
      if (pl.then) pl.then();
    }
  }
  function applyEv(e) {
    var k = e[1];
    if (k === "c") { if (role === "guest") { carveMask(e[2], e[3], e[4]); M.craters.push([e[2], e[3], e[4], e[5]]); } carveView(e[2], e[3], e[4], e[5]); }
    else if (k === "x") { boomFx(e[2], e[3], e[4], e[5]); }
    else if (k === "b") { M.fx.push({ k: "bolt", x: e[2], y: e[3], t: 0, d: 0.45 }); fxPic("elec", e[2], e[3], 60, 150, 0.45, { rot: Math.random() * 6.3, add: true, hold: 0.2 }); sfx("bolt"); }
    else if (k === "m") { M.fx.push({ k: "beam", x: e[2], y: e[3], x2: e[4], y2: e[5], t: 0, d: 0.8 }); fxPic("magic", e[4], e[5], 60, 150, 0.7, { add: true, spin: 2 }); sfx("beam"); }
    else if (k === "d") { var u = M.units[e[2]]; if (u) { u.hp = e[4]; u.hit = 0.4; u.sad = 1.2; reactHit(e[2], e[3]);
      if ((u.def || 0) >= 12) fxPic("shield", 0, -RH * 0.5, RH * 0.9, RH * 1.25, 0.5, { u: u, add: true, hold: 0.2 });
      if (e[3] >= 200 && e[4] > 0) fxPic("dizzy", 0, -RH * 1.02, RH * 0.6, RH * 0.75, 1.6, { u: u, spin: 0, hold: 0.7 }); M.texts.push({ x: u.x, y: u.y - 60, s: "-" + e[3], t: 0, c: "#ffe14d" }); } }
    else if (k === "k") { var u2 = M.units[e[2]]; if (u2) { u2.alive = false; fxPic("puff", u2.x, Math.min(u2.y, H - 30) - RH * 0.45, RH * 0.6, RH * 1.6, 0.9, { hold: 0.25 }); M.texts.push({ x: u2.x, y: Math.min(u2.y, H - 40) - 70, s: e[3] ? "Rơi xuống vực!" : "Hạ gục!", t: 0, c: "#ff6b6b" }); sfx("ko"); } }
    else if (k === "f") { var u3 = M.units[e[2]]; if (u3) { u3.fallFrom = u3.y; u3.fallTo = e[4]; u3.fallT = 0; u3.x = e[3]; } }
    else if (k === "t") { var u4 = M.units[e[2]]; if (u4) { u4.x = e[3]; u4.y = e[4]; sfx("tele"); } }
    else if (k === "h") { var Z = M.haz[e[2]]; if (Z) { Z.flash = 0.6;
      if (Z.k === "sun" && M.playing) M.playing.fire = 1;
      fxPic(Z.k === "sun" ? "spark" : Z.k === "bolt" ? "elec" : "tor", e[3], e[4], 50, 120, 0.6, { add: Z.k !== "tor", spin: Z.k === "tor" ? 4 : 0 }); M.texts.push({ x: e[3], y: e[4] - 20, s: Z.k === "sun" ? "🔥 Đạn lửa!" : Z.k === "bolt" ? "⚡ Tích điện!" : "🌪 Bị cuốn!", t: 0, c: "#fff" }); sfx(Z.k === "bolt" ? "bolt" : "item"); } }
  }
  var BOT_HAPPY = ["Trúng rồi! 😆", "Ngon lành! 😎", "Hehe, đỡ nè!", "Bắn chuẩn chưa? 😝", "Yeah! 🎉"];
  var BOT_OUCH = ["Ui da! 😵", "Đau quá trời!", "Hừm… nhớ đó! 😤", "Sao trúng hoài vậy 😭"];
  var BOT_REPLY = ["😄", "Chơi tới bến luôn!", "Ván này mình thắng nha 😎", "Haha 😂", "Cố lên nào!"];
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function reactHit(ti, dmg) {
    var pl = M.playing, sh = pl && M.units[pl.rec.s], tg = M.units[ti];
    if (!sh || !tg) return;
    if (sh.team !== tg.team) { sh.cheer = 1.1; if (isHost() && sh.ctl === "bot" && dmg > 140 && Math.random() < 0.35) bubble(sh, pick(BOT_HAPPY)); }
    if (isHost() && tg.ctl === "bot" && dmg > 180 && Math.random() < 0.25) setTimeout(function () { if (M) bubble(tg, pick(BOT_OUCH)); }, 600);
  }
  // Chat bubbles over a rider's head.
  function bubble(u, text) { if (!M || !u) return; M.bubbles = (M.bubbles || []).filter(function (b) { return b.u !== u; }); M.bubbles.push({ u: u, text: String(text).slice(0, 60), t: 0, d: 4.5 }); }
  var origShowChat = MP.showChat;
  MP.showChat = function (who, text, mine) {
    if (M && MP.current === "game") {
      var u = mine ? M.units.filter(function (x) { return mine && (x.ctl === "me" || (role === "guest" && x.ctl === MP.net.slot)); })[0]
        : M.units.filter(function (x) { return x.name === String(who).slice(0, 12) || x.name === who; })[0];
      if (u) { bubble(u, text); if (!mine) MP.play("chat"); return; }
    }
    origShowChat(who, text, mine);
  };
  var QUICK = ["Chào cả nhà! 👋", "Bắn hay quá! 👍", "Để mình ngắm chút…", "Nhanh lên nào 😄", "Ui, trượt rồi 😅", "Coi chừng nha! 😏", "Ván nữa không?", "GG, ván hay!"];
  function chatMenu() {
    if (role !== "solo" && MP.net.room) { MP.chatDialog(QUICK); return; }
    // solo: the words show over your rider, a bot sometimes answers
    var me = M && M.units.filter(function (x) { return x.ctl === "me"; })[0];
    MP.chatDialog(QUICK, function (q) { bubble(me, q); if (Math.random() < 0.6) setTimeout(function () { var b = M && M.units.filter(function (x) { return x.ctl === "bot" && x.alive; }); if (b && b.length) bubble(pick(b), pick(BOT_REPLY)); }, 1200); });
  }
  function boomFx(x, y, r, big) {
    var sz = (r + 20) * 2.1;
    if (big === 2) fxPic("tele", x, y, sz * 0.4, sz * 1.1, 0.8, { spin: 5, add: true });
    else if (fxPic(big === 1 ? "bigboom" : "boom", x, y, sz * 0.45, sz * (big === 1 ? 1.25 : 1.05), 0.55, { rot: Math.random() * 6.3, hold: 0.3 })) {
      fxPic("rocks", x, y, sz * 0.4, sz * 0.95, 0.45, { rot: Math.random() * 6.3, hold: 0.2 });
      if (r >= 36 || big === 1) fxPic("smoke", x + (Math.random() - 0.5) * 20, y - 10, sz * 0.5, sz * 0.95, 1.3, { vy: -45, delay: 0.15, hold: 0.2 });
      if (big === 1) fxPic("ring", x, y, sz * 0.3, sz * 1.8, 0.5, { add: true, hold: 0.1 });
    } else M.fx.push({ k: "boom", x: x, y: y, r: r, t: 0, d: 0.55 });
    var n = Math.min(14, 6 + (r >> 3));
    for (var i = 0; i < n && M.fx.length < 140; i++) {
      var a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 220;
      M.fx.push({ k: "bit", x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120, t: 0, d: 0.6 + Math.random() * 0.4, c: Math.random() < 0.5 ? "#ffb347" : "#7a5a3a" });
    }
    if (big !== 2) M.shake = Math.min(14, r / 5);
    sfx(big === 1 ? "bigboom" : big === 2 ? "tele" : "boom");
  }
  // position of the projectile on a path at time t (null when not flying)
  function pathAt(pth, t) {
    var t0 = pth[0], n = (pth.length - 2) / 2;
    if (t < t0) return null;
    var f = (t - t0) * 30, i = Math.floor(f);
    if (i >= n - 1) return null;
    var a = 2 + i * 2, b = a + 2, k = f - i;
    return { x: pth[a] + (pth[b] - pth[a]) * k, y: pth[a + 1] + (pth[b + 1] - pth[a + 1]) * k, i: i };
  }

  // ------------------------------------------------------------------ turns (host / lone player decide; guests follow)
  function isHost() { return role !== "guest"; }
  function alive(team) { return M.units.some(function (u) { return u.alive && u.team === team; }); }
  function nextTurn() {
    if (!M || M.over) return;
    if (!alive(0) || !alive(1)) { endMatch(alive(0) ? 0 : alive(1) ? 1 : -1); return; }
    var best = -1;
    M.units.forEach(function (u, i) { if (u.alive && (best < 0 || u.delay < M.units[best].delay)) best = i; });
    var wind = M.wind;
    if (M.windLeft <= 0) {
      var lvW = LEVELS[M.lv].wind, ws = Math.round(Math.random() * lvW), wa = Math.random() * Math.PI * 2;
      wind = [Math.round(Math.cos(wa) * ws * 10) / 10, Math.round(Math.sin(wa) * ws * 6) / 10];
      M.windLeft = 3 + Math.floor(Math.random() * 2);
      if (M.turn >= 0) M.texts.push({ x: W / 2, y: 120, s: "🍃 Gió đổi chiều!", t: 0, c: "#bff3ff" });
    }
    M.windLeft--;
    var msg = { op: "tu", u: best, w: wind, wl: M.windLeft, dl: M.units.map(function (u) { return u.delay; }) };
    if (role === "host") MP.net.send(msg);
    beginTurn(msg);
  }
  function beginTurn(msg) {
    if (M.turn >= 0 && (msg.w[0] !== M.wind[0] || msg.w[1] !== M.wind[1]) && role === "guest") M.texts.push({ x: W / 2, y: 120, s: "🍃 Gió đổi chiều!", t: 0, c: "#bff3ff" });
    M.turn = msg.u; M.wind = msg.w; if (msg.wl != null) M.windLeft = msg.wl;
    msg.dl.forEach(function (d, i) { if (M.units[i]) M.units[i].delay = d; });
    var u = M.units[M.turn];
    u.fuel = u.move; u.flags = {}; u.itemUsed = false; u.charging = false; u.shot = "s1";
    M.state = "aim"; M.timer = TURN_T; M.aimT = 0; M.moved = 0; M.pw = 0; M.charging = false;
    if (M.shot === "ss" && u.ss < 100) M.shot = "s1";
    M.bot = null;
    if (mine(u)) { sfx("myturn"); M.shot = M.myShot || "s1"; if (M.shot === "ss" && u.ss < 100) M.shot = "s1"; u.shot = M.shot; }
    else sfx("turn");
    if (u.ctl === "bot" && isHost()) M.bot = { think: 0.8 + Math.random() * 0.6, plan: null };
    padRefresh();
  }
  function mine(u) { return u && (u.ctl === "me" || (role === "guest" && u.ctl === MP.net.slot)) && u.ctl !== "bot" && (role !== "host" || u.ctl === "me"); }
  // A fire order for the unit on turn (from this screen, a bot, or a guest via the host).
  function fire(cmd) {
    if (!M || M.state !== "aim") return;
    var u = M.units[M.turn];
    cmd.pw = Math.max(0, Math.min(100, cmd.pw)); cmd.ang = Math.max(VEH[u.v].amin, Math.min(VEH[u.v].amax, Math.round(cmd.ang)));
    if (cmd.shot === "ss" && u.ss < 100) cmd.shot = "s1";
    if (role === "guest") { M.state = "sent"; MP.net.send({ op: "fire", ang: cmd.ang, pw: cmd.pw, shot: cmd.shot, face: cmd.face }); return; }
    u.ang = cmd.ang; u.face = cmd.face;
    var rec = resolve(M.turn, cmd);
    var V = VEH[u.v], add = 400 + (V[cmd.shot].dly || 0) + M.moved + Math.round(M.aimT * 8) + (u.itemUsed ? 60 : 0) + (u.flags.dual ? 120 : 0);
    if (cmd.shot === "ss") rec.ssUsed = 1;
    rec.add = add;
    if (role === "host") MP.net.send({ op: "sh", r: rec });
    runRec(rec);
  }
  function runRec(rec) {
    var u = M.units[rec.s];
    playRec(rec, function () {
      u.delay += rec.add || 400;
      if (rec.ssUsed) { u.ss = 0; }
      var mn = Infinity; M.units.forEach(function (o) { if (o.alive) mn = Math.min(mn, o.delay); });
      M.units.forEach(function (o) { o.delay = Math.max(0, o.delay - (isFinite(mn) ? mn : 0)); });
      M.state = "wait";
      if (isHost()) setTimeout(nextTurn, 700);
    });
  }
  function skipTurn() {
    if (!M || M.state !== "aim") return;
    var u = M.units[M.turn];
    if (role === "guest") return;
    u.delay += 250 + M.moved;
    if (role === "host") MP.net.send({ op: "skip", u: M.turn });
    M.texts.push({ x: u.x, y: u.y - 70, s: "Hết giờ", t: 0, c: "#ddd" });
    M.state = "wait";
    setTimeout(nextTurn, 500);
  }
  function useItem(id) {
    if (!M || M.state !== "aim") return;
    var u = M.units[M.turn];
    if (!u.items[id]) { MP.toast("Vật phẩm này đã dùng rồi"); return; }
    if (u.itemUsed) { MP.toast("Mỗi lượt chỉ dùng 1 vật phẩm"); return; }
    if (id === "dual" && M.shot === "ss") { MP.toast("Bắn đôi không dùng với đạn đặc biệt"); return; }
    if (role === "guest") { MP.net.send({ op: "use", id: id }); return; }
    applyItem(M.turn, id);
    if (role === "host") MP.net.send({ op: "it", u: M.turn, id: id, hp: u.hp });
  }
  function applyItem(ui, id, hp) {
    var u = M.units[ui];
    u.items[id] = 0; u.itemUsed = true;
    if (id === "heal") { u.hp = hp != null ? hp : Math.min(u.max, u.hp + 300); M.texts.push({ x: u.x, y: u.y - 70, s: "+300", t: 0, c: "#7dff9a" }); }
    else u.flags[id] = 1;
    var IFX = { heal: "hearts", dual: "magic", pow: "pow", tele: "tele", calm: "calm" };
    fxPic(IFX[id] || "spark", 0, -RH * 0.55, RH * 0.7, RH * 1.35, 1.2, { u: u, add: id === "tele" || id === "dual", spin: id === "tele" ? 3 : 0, hold: 0.5 });
    if (id === "heal") fxPic("heal", 0, -RH * 1.1, RH * 0.3, RH * 0.5, 1.1, { u: u, vy: -30 });
    var it = ITEMS.filter(function (x) { return x.id === id; })[0];
    if (it) MP.toast(it.icon + " " + u.name + ": " + it.name, 1800);
    sfx("item");
    padRefresh();
  }
  function endMatch(win) {
    M.over = true; M.state = "over";
    if (role === "host") MP.net.send({ op: "end", w: win });
    showEnd(win);
  }
  function showEnd(win) {
    var me = M.units.filter(function (u) { return mine(u); })[0];
    var iWon = me && me.team === win;
    if (iWon && PA.fileOk("win")) PA.music("win", "menu"); else sfx(iWon ? "win" : "lose");
    M.units.forEach(function (u) {
      if (u.team !== win || !u.alive) return;
      fxPic("crown", 0, -RH * 1.7, RH * 0.6, RH * 0.95, 9, { u: u, hold: 0.9, pop: true });
      for (var q = 0; q < 3; q++) fxPic("confetti", u.x + (q - 1) * 110, u.y - RH * 1.4 - q * 20, RH * 0.8, RH * 2.2, 1.8, { delay: q * 0.35, vy: 25, hold: 0.5 });
    });
    var st = stats();
    if (me) {
      if (iWon) { st.w[M.lv]++; MP.coins.add(MP.net.room && role !== "solo" && M.online ? 250 : PD.REWARD[M.lv], "Thắng trận"); }
      else st.l[M.lv]++;
      store.set("pm_stats", JSON.stringify(st));
      // the shared leaderboard: online matches, and matches against Medium or harder computers
      if (M.online || M.lv >= 1) { MP.net.connect(); MP.net.send({ op: "rank_add", id: playerId(), name: MP.name, win: !!iWon, online: !!M.online }); }
    }
    var names = function (t) { return M.units.filter(function (u) { return u.team === t; }).map(function (u) { return u.name; }).join(", "); };
    setTimeout(function () {
      PA.music("menu");
      var msg = (win >= 0 ? "Đội " + (win === 0 ? "Xanh" : "Đỏ") + " thắng: " + names(win) : "Hoà") + "\n\nMáy " + LEVELS[M.lv].name + ": thắng " + st.w[M.lv] + " · thua " + st.l[M.lv];
      if (role === "solo") MP.dialog(iWon ? "🏆 Chiến thắng!" : "💥 Thua rồi", msg, [["🔁 Đấu lại", soloStart], ["☰ Về menu", quit]]);
      else if (role === "host") MP.dialog(iWon ? "🏆 Chiến thắng!" : "💥 Thua rồi", msg, [["🔁 Đấu lại", function () { MP.closeDialog(); onlineStart(); }], ["🚪 Về phòng chờ", toLobby], ["☰ Rời phòng", quit]]);
      else MP.dialog(iWon ? "🏆 Chiến thắng!" : "💥 Thua rồi", msg + "\n\nChờ chủ phòng bấm Đấu lại…", [["OK", null], ["☰ Rời phòng", quit]]);
    }, 1300);
  }
  function stats() {
    var s; try { s = JSON.parse(store.get("pm_stats", "")); } catch (e) { s = null; }
    if (!s || !s.w) s = { w: [0, 0, 0, 0], l: [0, 0, 0, 0] };
    return s;
  }

  // ------------------------------------------------------------------ the computer player
  function quickSim(u, ang, pw, face, S, wind) {
    var V = VEH[u.v], m = muzzle({ x: u.x, y: u.y, v: u.v, face: face }, ang), a = ang * Math.PI / 180, v = VMAX * V.spd * (S.spd || 1) * pw / 100;
    var x = m.x, y = m.y, vx = Math.cos(a) * v * face, vy = -Math.sin(a) * v, dt = 1 / 60, gf = V.g * (S.g || 1), wf = V.wind * (S.wind || 1);
    for (var i = 0; i < 600; i++) {
      vx += wind[0] * WINDK * wf * dt; vy += (G * gf + wind[1] * WINDK * wf) * dt;
      var ox = x, oy = y; x += vx * dt; y += vy * dt;
      if (x < -60 || x > W + 60 || y > H + 40) return null;
      for (var g = 1; g <= 3; g++) {
        var cx = ox + (x - ox) * g / 3, cy = oy + (y - oy) * g / 3;
        if (i > 6) for (var k = 0; k < M.units.length; k++) { var o = M.units[k]; if (o.alive && (o.x - cx) * (o.x - cx) + (o.y - 22 - cy) * (o.y - 22 - cy) < 784) return { x: cx, y: cy }; }
        if (solid(cx, cy)) return { x: cx, y: cy };
      }
    }
    return null;
  }
  function gauss() { return (Math.random() + Math.random() + Math.random() - 1.5) * 1.15; }
  function botPlan(u) {
    var lv = M.lv, V = VEH[u.v], foes = enemiesOf(u);
    if (!foes.length) return null;
    var target = lv === 0 ? foes[Math.floor(Math.random() * foes.length)] :
      foes.slice().sort(function (a, b) { return (a.hp + Math.abs(a.x - u.x) * 0.6) - (b.hp + Math.abs(b.x - u.x) * 0.6); })[0];
    var shot = "s1", item = null;
    if (u.ss >= 100 && (lv > 0 || Math.random() < 0.5)) shot = "ss";
    else if (Math.random() < 0.3) shot = "s2";
    if (u.items.heal && u.hp < u.max * 0.35 && (lv > 0 || Math.random() < 0.4)) item = "heal";
    var wind = M.wind;
    if (!item && u.items.calm && lv >= 2 && Math.abs(wind[0]) > 14) { item = "calm"; wind = [0, 0]; }
    var face = target.x >= u.x ? 1 : -1, S = V[shot];
    if (S.beam) {
      var m = muzzle({ x: u.x, y: u.y, v: u.v, face: face }, 20), dx = Math.abs(target.x - m.x), dy = m.y - (target.y - 22);
      var ang = Math.atan2(dy, dx) * 180 / Math.PI;
      if (ang >= V.amin - 1 && ang <= V.amax + 1) return { ang: ang + gauss() * [4, 1.5, 0.6, 0][lv], pw: 60, face: face, shot: shot, item: item };
      shot = "s1"; S = V.s1;
    }
    var tx = target.x, ty = target.y - 22, best = [], A, P;
    function score(ang, pw) {
      var hit = quickSim(u, ang, pw, face, S, wind);
      if (!hit) return 1e6;
      var d = Math.sqrt((hit.x - tx) * (hit.x - tx) + (hit.y - ty) * (hit.y - ty));
      if (lv > 0) M.units.forEach(function (o) { if (o.alive && o.team === u.team && Math.abs(o.x - hit.x) < (S.r || 30) + 26 && Math.abs(o.y - 22 - hit.y) < 60) d += 260; });
      return d;
    }
    for (A = V.amin; A <= V.amax; A += 3) for (P = 18; P <= 100; P += 4) {
      var sc = score(A, P);
      best.push([sc, A, P]);
    }
    best.sort(function (a, b) { return a[0] - b[0]; });
    var top = best.slice(0, 3), fin = top[0];
    top.forEach(function (b) {
      for (var a = b[1] - 2; a <= b[1] + 2; a++) for (var p = b[2] - 4; p <= b[2] + 4; p += 1) {
        if (a < V.amin || a > V.amax || p < 5 || p > 100) continue;
        var s2 = score(a, p); if (s2 < fin[0]) fin = [s2, a, p];
      }
    });
    if (!item && u.items.pow && lv >= 2 && fin[0] < 30) item = "pow";
    if (!item && u.items.dual && lv >= 3 && fin[0] < 25 && shot !== "ss") item = "dual";
    if (!item && lv === 0 && Math.random() < 0.15) { var left = ITEMS.filter(function (x) { return u.items[x.id] && x.id !== "tele"; }); if (left.length) item = left[Math.floor(Math.random() * left.length)].id; }
    var sa = [7, 3, 1.2, 0.25][lv], sp = [9, 4, 1.6, 0.4][lv];
    if (lv === 0 && Math.random() < 0.25) sp *= 2;
    return { ang: fin[1] + gauss() * sa, pw: fin[2] + gauss() * sp, face: face, shot: shot, item: item };
  }
  function stepBot(dt) {
    var u = M.units[M.turn], b = M.bot;
    if (b.think > 0) { b.think -= dt; if (b.think <= 0) { b.plan = botPlan(u); if (!b.plan) { skipTurn(); return; } if (b.plan.item === "dual" && b.plan.shot === "ss") b.plan.item = null; if (b.plan.item) { applyItem(M.turn, b.plan.item); if (role === "host") MP.net.send({ op: "it", u: M.turn, id: b.plan.item, hp: u.hp }); } u.face = b.plan.face; M.shot = b.plan.shot; u.shot = b.plan.shot; } return; }
    var p = b.plan, tgt = Math.max(VEH[u.v].amin, Math.min(VEH[u.v].amax, Math.round(p.ang)));
    if (u.ang !== tgt) { b.acc = (b.acc || 0) + dt * 40; while (b.acc >= 1 && u.ang !== tgt) { u.ang += u.ang < tgt ? 1 : -1; b.acc -= 1; } return; }
    if (!u.charging) { u.charging = true; M.pw = 0; }
    M.pw += dt * 40;
    u.pw = M.pw;
    if (M.pw >= p.pw) { u.charging = false; fire({ ang: u.ang, pw: p.pw, face: u.face, shot: p.shot }); }
  }

  // ------------------------------------------------------------------ this screen's player: keys and touch
  var keys = { l: 0, r: 0, u: 0, d: 0, ok: 0 }, okDownAt = 0, angAcc = 0;
  function myTurn() { return M && M.state === "aim" && mine(M.units[M.turn]); }
  function startCharge() { if (!myTurn() || M.charging) return; M.charging = true; M.pw = 0; M.chargeStart = Date.now(); M.units[M.turn].charging = true; sfx("charge"); }
  function release() {
    if (!myTurn() || !M.charging) return;
    var u = M.units[M.turn];
    M.charging = false; u.charging = false;
    fire({ ang: u.ang, pw: M.pw, face: u.face, shot: M.shot });
  }
  function cycleShot() {
    if (!myTurn()) return;
    var u = M.units[M.turn], order = ["s1", "s2", "ss"], i = order.indexOf(M.shot);
    for (var k = 1; k <= 3; k++) { var s = order[(i + k) % 3]; if (s !== "ss" || u.ss >= 100) { M.shot = s; break; } }
    if (M.shot === "ss" && u.flags.dual) M.shot = "s1";
    M.myShot = M.shot; u.shot = M.shot;
    MP.toast("Đạn: " + shotLabel(u, M.shot), 1200);
    sfx("click"); padRefresh();
  }
  function shotLabel(u, s) { return (s === "ss" ? "Đặc biệt" : s === "s1" ? "Đạn 1" : "Đạn 2") + " · " + VEH[u.v][s].name; }
  function keyName(e) {
    var k = e.key, c = e.keyCode;
    if (k === "ArrowLeft" || k === "Left" || c === 37) return "l";
    if (k === "ArrowRight" || k === "Right" || c === 39) return "r";
    if (k === "ArrowUp" || k === "Up" || c === 38) return "u";
    if (k === "ArrowDown" || k === "Down" || c === 40) return "d";
    if (k === "Enter" || k === " " || c === 13 || c === 23) return "ok";
    return null;
  }
  var dlgClosedAt = 0;
  window.addEventListener("keydown", function (e) {
    if (MP.dialogOpen()) { dlgClosedAt = Date.now(); return; }
    if (MP.current !== "game" || !M || Date.now() - dlgClosedAt < 350) return;
    var n = keyName(e);
    if (!n) return;
    if (n === "ok") {
      if (e.repeat) return;
      if (!M.charging) { startCharge(); okDownAt = Date.now(); }
      else release(); // second press fires (remotes that never send key-up)
      return;
    }
    if (!keys[n]) { keys[n] = 1; if (n === "u" || n === "d") { angAcc = 1; } }
  }, true);
  window.addEventListener("keyup", function (e) {
    var n = keyName(e);
    if (!n) return;
    if (n === "ok") { if (M && M.charging && !MP.dialogOpen() && Date.now() - okDownAt > 600) release(); return; }
    keys[n] = 0;
  }, true);
  MP.onGameKey = function () { return true; };
  MP.onMenuKey = function () { if (MP.current === "game" && M) { cycleShot(); return true; } return false; };
  var sendT = 0, lastSent = "";
  function stepMe(dt) {
    var u = M.units[M.turn], V = VEH[u.v];
    var mv = keys.l && !keys.r ? -1 : keys.r && !keys.l ? 1 : 0;
    if (mv && !M.charging) {
      if (u.face !== mv) { u.face = mv; }
      if (role !== "guest") moveUnit(u, mv, dt);
    }
    var ad = keys.u && !keys.d ? 1 : keys.d && !keys.u ? -1 : 0;
    if (ad) {
      angAcc += dt * 22;
      var stepN = Math.floor(angAcc);
      if (stepN > 0) { angAcc -= stepN; u.ang = Math.max(V.amin, Math.min(V.amax, u.ang + ad * stepN)); }
    }
    if (M.charging) { M.pw = Math.min(100, M.pw + dt * 40); u.pw = M.pw; }
    if (role === "guest") {
      sendT -= dt;
      var st = [mv, u.ang, u.face, M.charging ? Math.round(M.pw) : -1, M.shot].join(",");
      if (st !== lastSent && sendT <= 0) { lastSent = st; sendT = 0.08; MP.net.send({ op: "in", mv: mv, a: u.ang, f: u.face, pw: M.charging ? Math.round(M.pw) : -1, s: M.shot }); }
    }
  }
  function moveUnit(u, dir, dt) {
    u.mvAcc = (u.mvAcc || 0) + dt * 55;
    while (u.mvAcc >= 1) {
      u.mvAcc -= 1;
      if (u.fuel <= 0) { u.mvAcc = 0; break; }
      if (tryMove(u, dir)) { u.fuel--; M.moved++; if (u.y > H) { u.alive = false; break; } }
      else { u.mvAcc = 0; break; }
    }
    u.walk = (u.walk || 0) + dt;
  }

  // ------------------------------------------------------------------ drawing
  var cv = $("cv"), ctx = cv.getContext("2d"), dpr = 1, CW = 0, CH = 0, K = 1, ROT = false, BG = null, VW = W, VH = H;
  function isTouchDev() { return ("ontouchstart" in window || navigator.maxTouchPoints > 0) && !MP.param("tv"); }
  function setRotation() {
    var want = isTouchDev() && window.innerHeight > window.innerWidth;
    if (want !== ROT) { ROT = want; document.documentElement.className = document.documentElement.className.replace(/ ?rot/g, "") + (ROT ? " rot" : ""); }
    try { if (screen.orientation && screen.orientation.lock) screen.orientation.lock("landscape").catch(function () {}); } catch (e) { /* not allowed */ }
  }
  function resize() {
    setRotation();
    var w = ROT ? window.innerHeight : window.innerWidth, h = ROT ? window.innerWidth : window.innerHeight;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    CW = w; CH = h;
    cv.style.width = w + "px"; cv.style.height = h + "px";
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    // the whole map fits on TVs; small phone screens zoom in a little and follow the action
    K = Math.max(h / H, Math.min(w / W, h / 640));
    if (h < 560) K = Math.max(K, h / 700);
    VW = w / K; VH = h / K;
    BG = null; PA.clear();
    document.body.classList.toggle("touch", isTouchDev());
    if (typeof padLayout === "function") padLayout();
  }
  function paintBg() {
    var th = THEMES[M.theme], c = document.createElement("canvas");
    c.width = cv.width; c.height = cv.height;
    var bgp = th.bg && PA.img(th.bg);
    if (bgp) {
      var gq = c.getContext("2d"), sc = Math.max(c.width / bgp.width, c.height / bgp.height);
      gq.drawImage(bgp, (c.width - bgp.width * sc) / 2, (c.height - bgp.height * sc) / 2, bgp.width * sc, bgp.height * sc);
      BG = c; CLOUD = null; CLOUDS = [];
      return;
    }
    var g = c.getContext("2d"), gr = g.createLinearGradient(0, 0, 0, c.height);
    gr.addColorStop(0, th.sky[0]); gr.addColorStop(1, th.sky[1]);
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    var R = rng(M.seed ^ 77), night = M.theme === 4 || M.theme === 5;
    // sun or moon with a soft glow
    var sx = c.width * (0.2 + R() * 0.6), sy = c.height * 0.16, sr = 34 * dpr * Math.max(1, K * 1.2);
    var gl = g.createRadialGradient(sx, sy, sr * 0.3, sx, sy, sr * 3.2);
    gl.addColorStop(0, th.sun); gl.addColorStop(0.3, "rgba(255,255,255,.25)"); gl.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gl; g.beginPath(); g.arc(sx, sy, sr * 3.2, 0, 7); g.fill();
    g.fillStyle = th.sun; g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
    if (night) for (var i = 0; i < 70; i++) { g.fillStyle = "rgba(255,255,255," + (0.3 + R() * 0.6) + ")"; g.fillRect(R() * c.width, R() * c.height * 0.55, 1.5 * dpr, 1.5 * dpr); }
    // mountain layers with a light top edge
    for (var L = 0; L < 2; L++) {
      var col = L ? th.hill : th.hill2, base = c.height * (0.58 + L * 0.12), amp = c.height * (0.12 - L * 0.04);
      var nn = noise1(R, c.width + 10, (L ? 120 : 220) * dpr);
      var lg = g.createLinearGradient(0, base - amp, 0, c.height);
      lg.addColorStop(0, PA.shade(col, 0.15)); lg.addColorStop(1, PA.shade(col, -0.25));
      g.fillStyle = lg; g.globalAlpha = L ? 0.9 : 0.7;
      g.beginPath(); g.moveTo(0, c.height);
      for (var x2 = 0; x2 <= c.width; x2 += 6) g.lineTo(x2, base + nn(x2) * amp);
      g.lineTo(c.width, c.height); g.closePath(); g.fill();
    }
    g.globalAlpha = 1;
    BG = c;
    // one soft cloud sprite, drawn moving every frame
    var cc = document.createElement("canvas"), cw = Math.round(160 * dpr * K), ch = Math.round(70 * dpr * K);
    cc.width = Math.max(8, cw); cc.height = Math.max(8, ch);
    var q = cc.getContext("2d");
    q.fillStyle = night ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.85)";
    [[0.25, 0.62, 0.22], [0.45, 0.45, 0.3], [0.68, 0.58, 0.24], [0.5, 0.7, 0.26]].forEach(function (b) { q.beginPath(); q.arc(cc.width * b[0], cc.height * b[1], cc.height * b[2] * 1.6, 0, 7); q.fill(); });
    CLOUD = cc;
    CLOUDS = []; for (var k = 0; k < 5; k++) CLOUDS.push({ x: R() * 1.2, y: 0.05 + R() * 0.3, s: 0.6 + R() * 0.6, v: 0.004 + R() * 0.006 });
  }
  var CLOUD = null, CLOUDS = [];
  function drawHazards(c, now) {
    M.haz.forEach(function (Z) {
      var x = wx(Z.x), y = wy(Z.y), fl = Z.flash > 0 ? Z.flash : 0;
      var zp = PA.img(Z.k === "sun" ? "z_sun" : Z.k === "bolt" ? "z_bolt" : "z_tor");
      if (zp) {
        c.save();
        if (Z.k === "sun") { var r = Z.r * K * (2.2 + fl * 0.4); c.translate(x, y); c.rotate(Math.sin(now) * 0.08); c.drawImage(zp, -r / 2, -r / 2, r, r * zp.height / zp.width); }
        else if (Z.k === "bolt") { var y2 = wy(Z.y2), top = Math.max(0, y), bw = Z.r * K * 4; c.globalAlpha = 0.85 + Math.sin(now * 20) * 0.15; c.drawImage(zp, x - bw / 2, top, bw, y2 - top); }
        else { var tr = Z.r * K * 2.1; c.translate(x, y); c.scale(1 + Math.sin(now * 6) * 0.05, 1); c.globalAlpha = 0.9; c.drawImage(zp, -tr / 2, -tr / 2, tr, tr * zp.height / zp.width); }
        c.restore();
        return;
      }
      if (Z.k === "sun") {
        var r = Z.r * K;
        c.save(); c.translate(x, y); c.rotate(now * 0.4);
        c.fillStyle = "rgba(255,190,60,.35)";
        for (var i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(r * 0.7, -r * 0.12); c.lineTo(r * 1.35, 0); c.lineTo(r * 0.7, r * 0.12); c.fill(); }
        c.restore();
        var g = c.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.1, x, y, r * 0.8);
        g.addColorStop(0, "#fffbe0"); g.addColorStop(0.5, "#ffcf3a"); g.addColorStop(1, "#ff8a1f");
        c.fillStyle = g; c.beginPath(); c.arc(x, y, r * (0.72 + fl * 0.2), 0, 7); c.fill();
        c.fillStyle = "#7a3a10"; c.beginPath(); c.arc(x - r * 0.2, y - r * 0.1, r * 0.07, 0, 7); c.arc(x + r * 0.2, y - r * 0.1, r * 0.07, 0, 7); c.fill();
        c.strokeStyle = "#7a3a10"; c.lineWidth = 2; c.beginPath(); c.arc(x, y + r * 0.05, r * 0.22, 0.2, Math.PI - 0.2); c.stroke();
      } else if (Z.k === "bolt") {
        var y2 = wy(Z.y2), w = Z.r * K;
        var g2 = c.createLinearGradient(x - w, 0, x + w, 0);
        g2.addColorStop(0, "rgba(120,180,255,0)"); g2.addColorStop(0.5, "rgba(170,220,255," + (0.45 + fl * 0.5) + ")"); g2.addColorStop(1, "rgba(120,180,255,0)");
        c.fillStyle = g2; c.fillRect(x - w, Math.max(0, y), w * 2, y2 - Math.max(0, y));
        c.strokeStyle = "rgba(255,255,200,.85)"; c.lineWidth = 2; c.beginPath();
        var yy = Math.max(0, y); c.moveTo(x, yy);
        while (yy < y2) { yy += 22 * K; c.lineTo(x + (Math.sin(now * 23 + yy) * 7) * K, Math.min(yy, y2)); }
        c.stroke();
        PA.ball(c, x, y2, 9 * K, "#7fe3ff");
      } else {
        var rr = Z.r * K;
        for (var j = 0; j < 6; j++) {
          var ph = now * 4 + j, ry = (j - 2.5) * rr * 0.28;
          c.strokeStyle = "rgba(220,235,255," + (0.25 + 0.08 * j + fl * 0.3) + ")"; c.lineWidth = 3;
          PA.ell(c, x + Math.sin(ph) * rr * 0.12, y + ry, rr * (0.35 + j * 0.11), rr * 0.13, 0); c.stroke();
        }
      }
    });
  }
  function wx(x) { return (x - M.cam.x) * K; }
  function wy(y) { return (y - M.cam.y) * K; }
  function render() {
    if (!M) return;
    if (!BG) paintBg();
    var c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(BG, 0, 0);
    var now = Date.now() / 1000;
    if (CLOUD) CLOUDS.forEach(function (cl) { var x = ((cl.x + now * cl.v) % 1.3 - 0.15) * cv.width; c.globalAlpha = 0.9; c.drawImage(CLOUD, x, cl.y * cv.height, CLOUD.width * cl.s, CLOUD.height * cl.s); c.globalAlpha = 1; });
    var sh = M.shake > 0 ? (Math.random() - 0.5) * M.shake * dpr : 0;
    c.setTransform(dpr, 0, 0, dpr, sh, sh * 0.6);
    // terrain: one blit of the visible part
    var sx = Math.max(0, M.cam.x), sy = Math.max(0, M.cam.y), sw = Math.min(W - sx, VW - (sx - M.cam.x)), sh2 = Math.min(H - sy, VH - (sy - M.cam.y));
    drawHazards(c, now);
    if (sw > 0 && sh2 > 0) c.drawImage(terrCv, sx, sy, sw, sh2, wx(sx), wy(sy), sw * K, sh2 * K);
    // water far below (falling in = out)
    var th = THEMES[M.theme], wyy = wy(H - 26);
    c.fillStyle = th.water; c.globalAlpha = 0.8;
    c.beginPath(); c.moveTo(0, CH + 5);
    for (var xx = 0; xx <= CW + 20; xx += 20) c.lineTo(xx, wyy + Math.sin(xx / 37 + now * 2) * 4 * K);
    c.lineTo(CW + 20, CH + 5); c.closePath(); c.fill();
    c.globalAlpha = 0.5; c.strokeStyle = "#ffffff"; c.lineWidth = 2; c.beginPath();
    for (var x3 = 0; x3 <= CW + 20; x3 += 20) c.lineTo(x3, wyy + Math.sin(x3 / 37 + now * 2) * 4 * K);
    c.stroke(); c.globalAlpha = 1;
    // aiming guide for my unit
    var cur = M.units[M.turn];
    if (M.state === "aim" && cur && cur.alive && mine(cur)) {
      var mz = muzzle(cur, cur.ang), a = cur.ang * Math.PI / 180;
      c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = 2; c.setLineDash ? c.setLineDash([6, 6]) : 0;
      c.beginPath(); c.moveTo(wx(mz.x), wy(mz.y)); c.lineTo(wx(mz.x + Math.cos(a) * 90 * cur.face), wy(mz.y - Math.sin(a) * 90)); c.stroke();
      c.setLineDash ? c.setLineDash([]) : 0;
      // angle range arc
      var piv = PIV[cur.v], px = wx(cur.x + piv.x * cur.face), py = wy(cur.y + piv.y), V = VEH[cur.v];
      c.strokeStyle = "rgba(255,230,120,.55)"; c.lineWidth = 4;
      c.beginPath();
      if (cur.face > 0) c.arc(px, py, 70 * K, -V.amax * Math.PI / 180, -V.amin * Math.PI / 180);
      else c.arc(px, py, 70 * K, Math.PI + V.amin * Math.PI / 180, Math.PI + V.amax * Math.PI / 180);
      c.stroke();
    }
    // units: mount, barrel, rider
    var s = Math.round(UNIT * K * dpr);
    M.units.forEach(function (u, i) {
      if (!u.alive && u.y > H) return;
      var x = wx(u.x), y = wy(u.y);
      if (u.fallFrom != null) y = wy(u.fallFrom + (u.fallTo - u.fallFrom) * Math.min(1, u.fallT * u.fallT * 4));
      var bob = (M.turn === i && M.state === "aim" && u.alive) ? Math.sin(now * 5.5) * 1.3 : 0;
      c.fillStyle = "rgba(0,0,0,.25)"; PA.ell(c, x, y + 1, 30 * K, 6 * K); c.fill();
      if (charPic(u.v)) {
        c.save(); if (!u.alive) { c.translate(x, y); c.rotate(0.5 * u.face); c.translate(-x, -y); }
        drawRider(c, u, x, y, RH * K, u.face, u.alive ? u.ang * Math.PI / 180 : null, !u.alive ? 0.45 : null, riderAnim(u, i, now, K));
        c.restore();
      } else {
      var spr = PA.mount(u.v, s, u.eq.armor), rd = PA.rider(u.eq, s);
      var p = PIV[u.v];
      c.save();
      c.translate(x, y);
      if (!u.alive) { c.globalAlpha = 0.45; c.rotate(0.5 * u.face); }
      if (u.hit > 0) c.globalAlpha = 0.6 + 0.4 * Math.sin(u.hit * 60);
      c.scale(u.face / dpr, 1 / dpr);
      c.drawImage(spr.cv, -spr.ox, -spr.oy + bob * dpr);
      if (u.alive) { c.scale(dpr, dpr); PA.barrel(c, p.x * K, p.y * K + bob, 1, u.ang * Math.PI / 180, { len: p.len * K, w: p.w * K, col: p.col }); c.scale(1 / dpr, 1 / dpr); }
      c.drawImage(rd.cv, p.seat.x * K * dpr - rd.ox, p.seat.y * K * dpr - rd.oy + bob * dpr * 1.4);
      c.restore();
      }
      if (u.alive) {
        // name, HP bar, and what this player picked (shot + items) right on the bar
        var bw = 64 * K, by = y - (charPic(u.v) ? RH + 14 : 116) * K, bh = 8 * K;
        c.fillStyle = "rgba(0,0,0,.6)"; PA.rrect(c, x - bw / 2 - 2, by - 2, bw + 4, bh + 4, 4); c.fill();
        var hg = c.createLinearGradient(0, by, 0, by + bh);
        hg.addColorStop(0, u.team === 0 ? "#8fd3ff" : "#ff9a9a"); hg.addColorStop(1, u.team === 0 ? "#1e88e5" : "#e53935");
        c.fillStyle = hg; PA.rrect(c, x - bw / 2, by, Math.max(2, bw * u.hp / u.max), bh, 3); c.fill();
        var fs = Math.round(12 * Math.max(1, K));
        c.font = "bold " + fs + "px sans-serif"; c.textAlign = "center";
        c.fillStyle = "rgba(0,0,0,.7)"; c.fillText(u.name, x + 1, by - 5 * K + 1);
        c.fillStyle = M.turn === i ? "#ffe14d" : "#fff"; c.fillText(u.name, x, by - 5 * K);
        if (M.turn === i && M.state !== "over") {
          var tag = (u.shot === "ss" ? "ĐẶC BIỆT" : u.shot === "s2" ? "ĐẠN 2" : "ĐẠN 1");
          ITEMS.forEach(function (it) { if (u.flags[it.id]) tag += " " + it.icon + " " + it.name; });
          c.font = "bold " + Math.round(11 * Math.max(1, K)) + "px sans-serif";
          var tw = c.measureText(tag).width + 14, ty = by + bh + 5;
          c.fillStyle = u.shot === "ss" ? "rgba(255,77,210,.9)" : "rgba(255,225,77,.92)"; PA.rrect(c, x - tw / 2, ty, tw, fs + 6, 7); c.fill();
          c.fillStyle = "#231a33"; c.fillText(tag, x, ty + fs + 1);
          if (M.state === "aim") { c.fillStyle = "#ffe14d"; c.beginPath(); var ay = by - 26 * K + Math.sin(now * 6.5) * 3; c.moveTo(x - 8, ay); c.lineTo(x + 8, ay); c.lineTo(x, ay + 10); c.fill(); }
        }
      }
    });
    // projectiles
    if (M.playing) {
      var pl = M.playing;
      pl.rec.P.forEach(function (pth) {
        var at = pathAt(pth, pl.t);
        if (!at) return;
        var kind = pth[1], col = kind === "ss" ? "#ff4dd2" : kind === "s2" ? "#6ef0ff" : "#ffd54a";
        for (var k = 1; k <= 5; k++) { var tr = pathAt(pth, pl.t - k * 0.03); if (!tr) break; c.fillStyle = "rgba(255,255,255," + (0.35 - k * 0.06) + ")"; c.beginPath(); c.arc(wx(tr.x), wy(tr.y), (6 - k * 0.8) * K, 0, 7); c.fill(); }
        var shooter = M.units[pl.rec.s], vid = shooter ? VEH[shooter.v].id : "ty", pic = null, sz = 30;
        var fpic = pl.fire && PA.img("fx_fire");
        if (fpic) {
          var pv = pathAt(pth, pl.t - 0.03) || at, fa = Math.atan2(at.y - pv.y, at.x - pv.x), fw = 74 * K, fh = fw * fpic.height / fpic.width;
          c.save(); c.globalCompositeOperation = "lighter"; c.translate(wx(at.x), wy(at.y)); c.rotate(fa); c.drawImage(fpic, -fw * 0.82, -fh * 0.5, fw, fh); c.restore();
        }
        if (kind === "ss") { pic = PA.img("bs_" + vid) || PA.img("bs_meteor"); sz = 46; }
        else if (kind === "s1" || kind === "s2") pic = PA.img("b_" + vid);
        else if (kind === "sp") { pic = PA.img(vid === "mui" ? "b_mui" : "m_spore"); sz = 22; }
        else if (kind === "rn") { pic = PA.img(vid === "than" ? "b_than" : vid === "mui" ? "b_mui" : "m_star"); sz = 26; }
        else if (kind === "cl") { pic = PA.img(vid === "hoi" ? "m_coin" : "m_bomb"); sz = 20; }
        if (pic) {
          var prv = pathAt(pth, pl.t - 0.03) || at, ang2 = Math.atan2(at.y - prv.y, at.x - prv.x), dw = sz * K, dh = dw * pic.height / pic.width;
          c.save(); c.translate(wx(at.x), wy(at.y)); c.rotate(ang2); c.drawImage(pic, -dw / 2, -dh / 2, dw, dh); c.restore();
        } else PA.ball(c, wx(at.x), wy(at.y), (kind === "ss" ? 9 : 7) * K, col);
      });
    }
    // effects
    M.fx.forEach(function (f) {
      var k = f.t / f.d;
      if (k < 0) return;
      if (f.k === "pic") {
        var im = PA.img("fx_" + f.n); if (!im) return;
        var e2 = 1 - (1 - k) * (1 - k), sz = (f.s0 + (f.s1 - f.s0) * (f.pop ? Math.min(1, k * 4) : e2)) * K;
        var al = k < 0.08 ? k / 0.08 : k < f.hold ? 1 : Math.max(0, 1 - (k - f.hold) / (1 - f.hold));
        var fx0 = f.u ? f.u.x + f.x : f.x, fy0 = f.u ? f.u.y + f.y : f.y;
        if (f.u && f.u.fallFrom != null) fy0 = f.u.y + f.y;
        var dw = sz, dh = sz * im.height / im.width;
        if (dh > sz) { dh = sz; dw = sz * im.width / im.height; }
        c.save(); c.globalAlpha = al; if (f.add) c.globalCompositeOperation = "lighter";
        c.translate(wx(fx0), wy(fy0 + f.vy * f.t)); c.rotate(f.rot + f.spin * f.t);
        c.drawImage(im, -dw / 2, -dh / 2, dw, dh); c.restore();
        return;
      }
      if (f.k === "bolt" && PA.img("fx_bolt")) {
        var bi = PA.img("fx_bolt"), bh2 = (f.y + 10) * K, bw2 = Math.min(bh2 * bi.width / bi.height, 160 * K);
        c.save(); c.globalAlpha = k < 0.5 ? 1 : 2 - k * 2; c.globalCompositeOperation = "lighter";
        c.drawImage(bi, wx(f.x) - bw2 / 2, wy(-10), bw2, bh2); c.restore();
        return;
      }
      if (f.k === "beam" && PA.img("fx_beam")) {
        var mi = PA.img("fx_beam"), dx2 = wx(f.x2) - wx(f.x), dy2 = wy(f.y2) - wy(f.y), L2 = Math.sqrt(dx2 * dx2 + dy2 * dy2), mh = 70 * K * (1 - k * 0.4);
        c.save(); c.globalAlpha = 1 - k * k; c.globalCompositeOperation = "lighter"; c.translate(wx(f.x), wy(f.y)); c.rotate(Math.atan2(dy2, dx2));
        c.drawImage(mi, -mh * 0.3, -mh / 2, L2 + mh * 0.3, mh); c.restore();
        return;
      }
      if (f.k === "boom") {
        c.globalAlpha = 1 - k;
        var gr = c.createRadialGradient(wx(f.x), wy(f.y), 0, wx(f.x), wy(f.y), (f.r + 20) * K * (0.6 + k));
        gr.addColorStop(0, "#fff7c2"); gr.addColorStop(0.4, "#ffb347"); gr.addColorStop(1, "rgba(255,90,30,0)");
        c.fillStyle = gr; c.beginPath(); c.arc(wx(f.x), wy(f.y), (f.r + 20) * K * (0.6 + k), 0, 7); c.fill();
        c.globalAlpha = 1;
      } else if (f.k === "bit") {
        c.fillStyle = f.c; c.globalAlpha = 1 - k; c.fillRect(wx(f.x) - 2 * K, wy(f.y) - 2 * K, 4 * K, 4 * K); c.globalAlpha = 1;
      } else if (f.k === "bolt") {
        c.strokeStyle = "rgba(255,255,170," + (1 - k) + ")"; c.lineWidth = 5 * K; c.beginPath();
        var yy = -10, xx = f.x; c.moveTo(wx(xx), wy(yy));
        while (yy < f.y) { yy += 40; xx = f.x + (Math.random() - 0.5) * 30; c.lineTo(wx(xx), wy(Math.min(yy, f.y))); }
        c.stroke(); c.strokeStyle = "rgba(120,180,255," + (0.6 - k * 0.6) + ")"; c.lineWidth = 12 * K; c.stroke();
      } else if (f.k === "beam") {
        c.lineCap = "round";
        c.strokeStyle = "rgba(255,80,220," + (0.5 * (1 - k)) + ")"; c.lineWidth = 26 * K * (1 - k * 0.5);
        c.beginPath(); c.moveTo(wx(f.x), wy(f.y)); c.lineTo(wx(f.x2), wy(f.y2)); c.stroke();
        c.strokeStyle = "rgba(255,255,255," + (1 - k) + ")"; c.lineWidth = 6 * K; c.stroke();
      }
    });
    M.texts.forEach(function (tx) {
      c.globalAlpha = Math.max(0, 1 - tx.t / 1.4);
      c.font = "bold " + Math.round(20 * Math.max(1, K)) + "px sans-serif"; c.textAlign = "center";
      c.fillStyle = "#000"; c.fillText(tx.s, wx(tx.x) + 2, wy(tx.y - tx.t * 30) + 2);
      c.fillStyle = tx.c; c.fillText(tx.s, wx(tx.x), wy(tx.y - tx.t * 30));
      c.globalAlpha = 1;
    });
    // chat bubbles
    (M.bubbles || []).forEach(function (b) {
      var u = b.u; if (!u || (!u.alive && u.y > H)) return;
      var a = Math.min(1, (b.d - b.t) * 2, b.t * 6), fs = Math.round(13 * Math.max(1, K));
      c.font = "bold " + fs + "px sans-serif";
      var tw = Math.min(260, c.measureText(b.text).width) + 18, th = fs + 14, bx = wx(u.x) - tw / 2, byy = wy(u.y) - (RH + 52) * K - th - b.t * 2;
      c.globalAlpha = a;
      c.fillStyle = "rgba(255,255,255,.96)"; PA.rrect(c, bx, byy, tw, th, 10); c.fill();
      c.beginPath(); c.moveTo(wx(u.x) - 6, byy + th - 1); c.lineTo(wx(u.x), byy + th + 9); c.lineTo(wx(u.x) + 6, byy + th - 1); c.fill();
      c.fillStyle = "#2a1f45"; c.textAlign = "center"; c.fillText(b.text, wx(u.x), byy + th - 9, 250);
      c.globalAlpha = 1;
    });
    hud(c);
    if (M.intro > 0) vsIntro(c);
  }
  // The "VS" card when a match begins: both teams slide in and show what they wear.
  function vsIntro(c) {
    var T = 2.8, t = T - M.intro, k = Math.min(1, t / 0.5), out = Math.max(0, 1 - M.intro / 0.4), now = Date.now() / 1000;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = 1 - out;
    var g = c.createLinearGradient(0, 0, CW, 0);
    g.addColorStop(0, "rgba(20,70,190,.92)"); g.addColorStop(0.5, "rgba(20,10,40,.9)"); g.addColorStop(1, "rgba(200,30,60,.92)");
    c.fillStyle = g; c.fillRect(0, 0, CW, CH);
    for (var r = 0; r < 14; r++) { c.fillStyle = "rgba(255,255,255," + (0.04 + 0.03 * Math.sin(now * 3 + r)) + ")"; c.fillRect(((r * 137 + now * 260) % (CW + 200)) - 100, 0, 18, CH); }
    [0, 1].forEach(function (team) {
      var list = M.units.filter(function (u) { return u.team === team; }), hh = Math.min(CH * 0.42, 260) * (list.length > 2 ? (list.length > 3 ? 0.58 : 0.68) : 1);
      var gap = Math.min(hh * 0.85, CW * 0.42 / Math.max(1, list.length));
      list.forEach(function (u, j) {
        var ease = 1 - Math.pow(1 - k, 3), base = team === 0 ? CW * 0.25 : CW * 0.75, off = (team === 0 ? -1 : 1) * (1 - ease) * CW * 0.6;
        var x = base + off + (j - (list.length - 1) / 2) * gap, y = CH * 0.68 + (list.length > 2 ? (j % 2 ? 0.05 : -0.03) * CH : 0);
        if (charPic(u.v)) drawRider(c, u, x, y, hh, team === 0 ? 1 : -1, 0.6, null, riderAnim(u, j + team * 2, now, hh / 110));
        c.font = "bold " + Math.round(hh * 0.11) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff";
        c.fillText(u.name, x, y + hh * 0.16);
        c.font = Math.round(hh * 0.075) + "px sans-serif"; c.fillStyle = "#ffe9a8"; c.fillText(VEH[u.v].name, x, y + hh * 0.27);
        gearRow(c, u.eq, x, y + hh * 0.34, hh * 0.13);
      });
    });
    var vs = 1 + Math.sin(now * 8) * 0.06;
    c.save(); c.translate(CW / 2, CH * 0.45); c.scale(vs * k, vs * k);
    c.font = "900 " + Math.round(CH * 0.2) + "px sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.lineWidth = 10; c.strokeStyle = "#2a0a3a"; c.strokeText("VS", 0, 0);
    var vg = c.createLinearGradient(0, -CH * 0.1, 0, CH * 0.1); vg.addColorStop(0, "#fff6b0"); vg.addColorStop(1, "#ff9f1a");
    c.fillStyle = vg; c.fillText("VS", 0, 0); c.restore(); c.textBaseline = "alphabetic";
    c.font = "bold " + Math.round(CH * 0.045) + "px sans-serif"; c.fillStyle = "#fff"; c.textAlign = "center";
    c.fillText(THEMES[M.theme].name + " · Máy " + LEVELS[M.lv].name, CW / 2, CH * 0.12);
    c.globalAlpha = 1;
  }
  // Little picture row of what someone wears (hat, shirt, armor, accessory, back, pet).
  function gearRow(c, eq, x, y, s) {
    var ids = ["hat", "shirt", "armor", "acc", "back", "pet"].map(function (k) { return eq && eq[k]; }).filter(Boolean);
    var x0 = x - (ids.length * (s + 4) - 4) / 2;
    ids.forEach(function (id, i) {
      var cx = x0 + i * (s + 4) + s / 2, pic = PA.img(id), g = PD.find(PD.GEAR, id);
      c.fillStyle = "rgba(255,255,255,.16)"; PA.rrect(c, cx - s / 2, y, s, s, s * 0.25); c.fill();
      if (pic) { var w = s * 0.82, h = w * pic.height / pic.width; if (h > s * 0.82) { h = s * 0.82; w = h * pic.width / pic.height; } c.drawImage(pic, cx - w / 2, y + s / 2 - h / 2, w, h); }
      else if (g && g.ic) { c.font = Math.round(s * 0.62) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff"; c.fillText(g.ic, cx, y + s * 0.74); }
    });
    var sets = PD.setsOn(eq);
    if (sets.length) { c.font = "bold " + Math.round(s * 0.5) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "#7dff9a"; c.fillText("✨ " + sets.map(function (st) { return st.name; }).join(", "), x, y + s * 1.6); }
  }
  // ---- the lobby / setup stage: everyone on a glowing stand, breathing and hopping, with their gear
  function drawStage(id, slots) {
    var el = $(id); if (!el || !el.offsetParent) return;
    var w = Math.min(1100, Math.round(window.innerWidth / (MP.zoom || 1) - 40)), h = slots.length > 4 ? 290 : 330, d = Math.min(2, window.devicePixelRatio || 1) * (MP.zoom || 1);
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); el.style.width = w + "px"; el.style.height = h + "px"; }
    var c = el.getContext("2d"), now = Date.now() / 1000;
    c.setTransform(d, 0, 0, d, 0, 0);
    var g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#7cc8ff"); g.addColorStop(0.6, "#b49bff"); g.addColorStop(1, "#7a4fe0");
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (var r = 0; r < 5; r++) { var a = Math.sin(now * 0.6 + r * 1.3) * 0.5; c.save(); c.translate(w * (0.1 + r * 0.2), 0); c.rotate(a * 0.3); var lg = c.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, "rgba(255,240,200,.18)"); lg.addColorStop(1, "rgba(255,240,200,0)"); c.fillStyle = lg; c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.lineTo(60, h); c.lineTo(-60, h); c.fill(); c.restore(); }
    for (var p = 0; p < 26; p++) { var px = (p * 97 + now * (10 + p % 7) * 6) % w, py = h - ((p * 53 + now * (14 + p % 5) * 5) % h); c.fillStyle = "rgba(255,230,160," + (0.3 + 0.3 * Math.sin(now * 3 + p)) + ")"; c.beginPath(); c.arc(px, py, 1.5 + (p % 3), 0, 7); c.fill(); }
    var n = slots.length, cell = w / Math.max(1, n);
    slots.forEach(function (sl, i) {
      var gs = Math.max(18, Math.min(32, cell / 6.4)), x = cell * (i + 0.5), y = h - 58 - gs * 1.6, col = sl.team === 0 ? "63,169,255" : "255,90,90";
      var pg = c.createRadialGradient(x, y + 4, 4, x, y + 4, cell * 0.42); pg.addColorStop(0, "rgba(" + col + ",.65)"); pg.addColorStop(1, "rgba(" + col + ",0)");
      c.fillStyle = pg; PA.ell(c, x, y + 4, cell * 0.42, 22); c.fill();
      c.strokeStyle = "rgba(" + col + ",.9)"; c.lineWidth = 3; PA.ell(c, x, y + 4, cell * 0.3, 12); c.stroke();
      var u = { v: sl.v, eq: sl.eq || {}, alive: true, hop: ((now + i * 1.7) % 4) < 0.5 ? 0.5 - ((now + i * 1.7) % 4) : 0 };
      if (charPic(sl.v)) drawRider(c, u, x, y, Math.min(170, cell * 0.8), 1, 0.65, sl.bot ? 0.8 : null, riderAnim(u, i, now, 1));
      var ty = y + 26, fs = n > 4 ? 13 : 16;
      c.textAlign = "center"; c.font = "bold " + fs + "px sans-serif"; c.fillStyle = "rgba(50,15,110,.8)"; c.fillText(sl.name, x + 1, ty + 1); c.fillStyle = "#fff"; c.fillText(sl.name, x, ty);
      c.font = "bold " + (fs - 3) + "px sans-serif"; c.fillStyle = "#3a1670"; c.fillText(VEH[sl.v].name + (sl.bot ? " · máy" : ""), x, ty + fs);
      gearRow(c, sl.eq, x, ty + fs + 6, gs);
    });
  }
  // A big animated rider on a bright little stage (home screen, shop fitting room).
  function showcase(id, vi, eq, w, h, big) {
    var el = $(id); if (!el || !el.offsetParent || w < 50 || h < 50) return;
    var d = Math.min(2, window.devicePixelRatio || 1) * (MP.zoom || 1);
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); el.style.width = w + "px"; el.style.height = h + "px"; }
    var c = el.getContext("2d"), now = Date.now() / 1000, cx = w / 2, fy = h * (big ? 0.8 : 0.84);
    c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    if (!big) { var bgc = c.createLinearGradient(0, 0, 0, h); bgc.addColorStop(0, "#ffd9f2"); bgc.addColorStop(0.55, "#bfe6ff"); bgc.addColorStop(1, "#8c6cf0"); c.fillStyle = bgc; PA.rrect(c, 0, 0, w, h, 16); c.fill(); }
    // turning rainbow rays behind
    var cols = ["255,120,200", "255,220,90", "120,230,255", "170,255,150", "200,150,255"];
    c.save(); c.translate(cx, fy - h * 0.38); c.rotate(now * 0.25);
    for (var r = 0; r < 10; r++) { c.rotate(Math.PI / 5); c.fillStyle = "rgba(" + cols[r % 5] + "," + (big ? 0.28 : 0.35) + ")"; c.beginPath(); c.moveTo(0, 0); c.lineTo(-w * 0.09, -h * 0.8); c.lineTo(w * 0.09, -h * 0.8); c.fill(); }
    c.restore();
    var glow = c.createRadialGradient(cx, fy - h * 0.38, 6, cx, fy - h * 0.38, h * 0.45); glow.addColorStop(0, "rgba(255,255,255,.75)"); glow.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = glow; c.fillRect(0, 0, w, h);
    // floating sparkles
    for (var p = 0; p < 18; p++) {
      var px = (p * 71 + now * (8 + p % 5) * 4) % w, py = h - ((p * 47 + now * (12 + p % 4) * 6) % h), a2 = 0.45 + 0.45 * Math.sin(now * 3 + p);
      PA.star(c, px, py, 3 + p % 4, p % 3 ? "rgba(255,255,255," + a2 + ")" : "rgba(255,236,120," + a2 + ")");
    }
    // pedestal
    var pg = c.createLinearGradient(0, fy - 10, 0, fy + 26); pg.addColorStop(0, "#fff3a8"); pg.addColorStop(1, "#ff9de2");
    c.fillStyle = "rgba(60,20,120,.35)"; PA.ell(c, cx, fy + 22, w * 0.3, 14); c.fill();
    c.fillStyle = pg; PA.ell(c, cx, fy + 8, w * 0.28, 18); c.fill();
    c.fillStyle = "#ffffff"; PA.ell(c, cx, fy, w * 0.28, 16); c.fill();
    c.strokeStyle = "#ffd23f"; c.lineWidth = 3; PA.ell(c, cx, fy, w * 0.24, 12); c.stroke();
    if (charPic(vi)) {
      var u = { v: vi, eq: eq || {}, alive: true, hop: (now % 5) < 0.5 ? 0.5 - (now % 5) : 0 };
      drawRider(c, u, cx + w * 0.03, fy + 4, Math.min(h * 0.62, w * 0.62), 1, 0.65 + Math.sin(now * 1.2) * 0.1, null, riderAnim(u, 0, now, h / 300));
    }
  }
  // Shop fitting room: whatever card has the focus is tried on in the preview (not bought).
  var tryKey = null;
  function tryEqFor(el) {
    var e = myEq(), act = el && el.getAttribute("data-act"), id = el && el.getAttribute("data-id"), name = null;
    if (act === "shopItem") {
      var g = PD.find(PD.GEAR, id), rd = !g && PD.find(PD.RIDERS, id);
      if (g) { e[g.slot] = id; name = g.name; } else if (rd) { e.rider = id; name = rd.name; }
    } else if (act === "shopSet") {
      var st = PD.SETS.filter(function (x) { return x.id === id; })[0];
      if (st) { PD.setPieces(st.id).forEach(function (pc) { e[pc.slot] = pc.id; }); name = st.name; }
    }
    return { eq: e, name: name, key: (act || "") + ":" + (id || "") };
  }
  function tryTick() {
    var T = tryEqFor(MP.focused && MP.focused()), info = $("tryInfo");
    var pw = Math.max(160, ($("shopPrev").clientWidth || 330) - 24);
    showcase("tryStage", setup.veh, T.eq, pw, Math.round(pw * (document.documentElement.className.indexOf("rot") >= 0 ? 0.62 : 0.82)), false);
    if (!info || T.key === tryKey) return;
    tryKey = T.key;
    var cur = PD.stats(setup.veh, myEq()), nw = PD.stats(setup.veh, T.eq), parts = [];
    [["hp", "máu"], ["atk", "công"], ["def", "thủ"], ["move", "xăng"]].forEach(function (k) {
      var dv = nw[k[0]] - cur[k[0]];
      if (dv > 0) parts.push("<u>+" + dv + " " + k[1] + "</u>"); else if (dv < 0) parts.push("<s>" + dv + " " + k[1] + "</s>");
    });
    var V = VEH[setup.veh];
    info.innerHTML = (T.name ? '<span class="try">👀 Đang thử: ' + MP.esc(T.name) + "</span>" : '<span class="try">👕 Đồ đang mặc</span>') +
      "<div><b>" + MP.esc(V.name) + "</b> · tuổi " + V.zod + "</div>" + statBars(setup.veh, T.eq) +
      (T.name ? '<div class="diff">So với đồ đang mặc: ' + (parts.length ? parts.join(" · ") : "chỉ đổi kiểu, chỉ số như cũ") + "</div>" : "");
  }
  function hud(c) {
    var u = M.units[M.turn], z = Math.max(1, Math.min(CW / 1000, CH / 560, 2.2)), touch = document.body.classList.contains("touch");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.textAlign = "left";
    // wind (top middle)
    var wcx = CW / 2, wcy = 38 * z, wr = 26 * z, ws = Math.sqrt(M.windShow[0] * M.windShow[0] + M.windShow[1] * M.windShow[1]);
    c.fillStyle = "rgba(0,0,0,.45)"; c.beginPath(); c.arc(wcx, wcy, wr + 4 * z, 0, 7); c.fill();
    c.strokeStyle = "rgba(255,255,255,.4)"; c.lineWidth = 2; c.beginPath(); c.arc(wcx, wcy, wr, 0, 7); c.stroke();
    if (ws > 0.1) {
      var wa = Math.atan2(M.windShow[1], M.windShow[0]);
      c.save(); c.translate(wcx, wcy); c.rotate(wa);
      c.fillStyle = "#7fe3ff"; c.beginPath(); c.moveTo(wr - 4 * z, 0); c.lineTo(wr - 16 * z, -8 * z); c.lineTo(wr - 16 * z, 8 * z); c.fill();
      c.fillRect(-wr + 6 * z, -2.5 * z, wr * 2 - 20 * z, 5 * z);
      c.restore();
    }
    c.font = "bold " + Math.round(15 * z) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff";
    c.fillText(String(Math.round(ws)), wcx, wcy + 5 * z);
    c.font = Math.round(11 * z) + "px sans-serif"; c.fillText("GIÓ · đổi sau " + Math.max(1, M.windLeft + 1) + " lượt", wcx, wcy + wr + 16 * z);
    // turn timer
    if (M.state === "aim") {
      c.font = "bold " + Math.round(20 * z) + "px sans-serif"; c.fillStyle = M.timer < 5 ? "#ff6b6b" : "#ffe14d";
      c.fillText(String(Math.max(0, Math.ceil(M.timer))), wcx + wr + 26 * z, wcy + 7 * z);
    }
    // players (top corners), with the turn order
    var order = M.units.map(function (o, i) { return i; }).filter(function (i) { return M.units[i].alive; }).sort(function (a, b) { return M.units[a].delay - M.units[b].delay; });
    [0, 1].forEach(function (team) {
      var list = M.units.map(function (o, i) { return i; }).filter(function (i) { return M.units[i].team === team; });
      list.forEach(function (i, row) {
        var o = M.units[i], w = 200 * z, h = 30 * z, x = team === 0 ? 8 * z : CW - w - 8 * z, y = 8 * z + row * (h + 5 * z);
        c.fillStyle = i === M.turn ? "rgba(255,225,77,.35)" : "rgba(0,0,0,.45)"; PA.rrect(c, x, y, w, h, 7 * z); c.fill();
        c.fillStyle = team === 0 ? "#3fa9ff" : "#ff5a5a"; c.fillRect(x + 6 * z, y + h - 8 * z, (w - 12 * z) * o.hp / o.max, 4 * z);
        c.fillStyle = "rgba(255,255,255,.25)"; c.fillRect(x + 6 * z, y + h - 3 * z, (w - 12 * z) * Math.min(1, o.ss / 100), 2 * z);
        c.font = "bold " + Math.round(11 * z) + "px sans-serif"; c.textAlign = "left"; c.fillStyle = o.alive ? "#fff" : "#888";
        var pos = order.indexOf(i);
        c.fillText((pos >= 0 ? (pos + 1) + ". " : "✖ ") + o.name.slice(0, 12) + " · " + VEH[o.v].name, x + 7 * z, y + 15 * z);
        c.textAlign = "right"; c.font = Math.round(11 * z) + "px sans-serif"; c.fillText(String(o.hp), x + w - 7 * z, y + 15 * z);
      });
    });
    // bottom bar: angle, shot, power, move, items
    if (!u) return;
    var bh = 62 * z, by = CH - bh - 6 * z, bx = touch ? (PADX && PADX[1] ? PADX[0] : 150 * z) : 10 * z, bw = touch && PADX && PADX[1] ? PADX[1] - bx : CW - bx - (touch ? 170 * z : 10 * z);
    c.fillStyle = "rgba(10,14,30,.72)"; PA.rrect(c, bx, by, bw, bh, 10 * z); c.fill();
    var me = mine(u), V = VEH[u.v];
    c.textAlign = "left"; c.fillStyle = "#ffe14d"; c.font = "bold " + Math.round(22 * z) + "px sans-serif";
    c.fillText(u.ang + "°", bx + 10 * z, by + 28 * z);
    c.font = Math.round(11 * z) + "px sans-serif"; c.fillStyle = "#cfd6ff";
    c.fillText(me ? "▲▼ góc" : u.name, bx + 10 * z, by + 46 * z);
    // shot pills
    var shx = bx + 70 * z, shot = me ? M.shot : null;
    ["s1", "s2", "ss"].forEach(function (s, k) {
      var x = shx + k * 46 * z, on = shot === s, ok = s !== "ss" || u.ss >= 100;
      c.fillStyle = on ? "#ffe14d" : ok ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.06)";
      PA.rrect(c, x, by + 10 * z, 40 * z, 22 * z, 6 * z); c.fill();
      c.fillStyle = on ? "#222" : ok ? "#fff" : "#777"; c.font = "bold " + Math.round(12 * z) + "px sans-serif"; c.textAlign = "center";
      c.fillText(s === "ss" ? "ĐB" : s === "s1" ? "1" : "2", x + 20 * z, by + 26 * z);
    });
    c.textAlign = "left"; c.font = Math.round(11 * z) + "px sans-serif"; c.fillStyle = "#cfd6ff";
    c.fillText(me ? (M.shot ? V[M.shot].name : "") + "  (Menu: đổi đạn)" : "", shx, by + 48 * z);
    // power bar
    var px = shx + 150 * z, pw = Math.max(80 * z, bw - (px - bx) - 150 * z);
    c.fillStyle = "rgba(255,255,255,.12)"; PA.rrect(c, px, by + 12 * z, pw, 16 * z, 5 * z); c.fill();
    var cur = me ? M.pw : (u.pw || 0);
    if (M.state === "aim" && (me ? M.charging : u.charging)) {
      var gr = c.createLinearGradient(px, 0, px + pw, 0); gr.addColorStop(0, "#4caf50"); gr.addColorStop(0.6, "#ffe14d"); gr.addColorStop(1, "#ff5a3a");
      c.fillStyle = gr; PA.rrect(c, px, by + 12 * z, pw * cur / 100, 16 * z, 5 * z); c.fill();
    }
    if (u.lastPw) { c.fillStyle = "#ff4dd2"; c.fillRect(px + pw * u.lastPw / 100 - 1.5 * z, by + 8 * z, 3 * z, 24 * z); }
    for (var q = 1; q < 10; q++) { c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(px + pw * q / 10, by + 12 * z, 1, 16 * z); }
    c.fillStyle = "#fff"; c.font = Math.round(11 * z) + "px sans-serif";
    c.fillText(me ? (M.charging ? "Lực " + Math.round(M.pw) + " · bấm OK lần nữa để BẮN" : "Bấm OK: thanh lực chạy · bấm OK lần nữa: bắn") : (M.state === "aim" ? "Lượt của " + u.name : ""), px, by + 46 * z);
    // move fuel
    c.fillStyle = "rgba(255,255,255,.12)"; c.fillRect(px, by + 52 * z, pw, 5 * z);
    c.fillStyle = "#7fe3ff"; c.fillRect(px, by + 52 * z, pw * Math.max(0, u.fuel) / (u.move || V.move), 5 * z);
    // items
    var ix = px + pw + 12 * z;
    ITEMS.forEach(function (it, k) {
      var x = ix + (k % 3) * 44 * z, y = by + 6 * z + Math.floor(k / 3) * 26 * z, has = u.items[it.id], on = u.flags[it.id];
      c.fillStyle = on ? "#ffe14d" : has ? "rgba(255,255,255,.18)" : "rgba(255,255,255,.05)";
      PA.rrect(c, x, y, 40 * z, 22 * z, 6 * z); c.fill();
      c.globalAlpha = has || on ? 1 : 0.3; c.font = Math.round(14 * z) + "px sans-serif"; c.textAlign = "center"; c.fillStyle = "#fff";
      var ip = PA.img("i_" + it.id);
      if (ip) { var ih = 19 * z, iw = ih * ip.width / ip.height; c.drawImage(ip, x + 20 * z - iw / 2, y + 1.5 * z, iw, ih); }
      else c.fillText(it.icon, x + 20 * z, y + 16 * z);
      c.globalAlpha = 1;
    });
  }

  // ------------------------------------------------------------------ main loop
  var last = 0, psT = 0, FAST = +MP.param("fast") || 1;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - (last || ts)) / 1000) * FAST; last = ts;
    if (M && MP.current === "game") {
      tick(dt);
      render();
    } else if (MP.current === "lobby" && L) {
      var sl = L.slots.slice(0, L.mode).map(function (s, i) { return { v: s.v, eq: s.c === "host" && role === "host" ? myEq() : s.eq, name: s.c === "bot" ? "Máy " + LEVELS[L.lv].name : s.n, team: i % 2, bot: s.c === "bot" }; });
      drawStage("lobStage", sl);
    } else if (MP.current === "setup") {
      var sl2 = $("setL"); if (sl2) showcase("setStage", setup.veh, myEq(), Math.min(520, sl2.clientWidth), Math.min(440, Math.max(160, sl2.clientHeight - 120)), true);
    } else if (MP.current === "home") {
      var hl = $("homeL"); if (hl) showcase("homeStage", setup.veh, myEq(), Math.min(560, hl.clientWidth), Math.min(520, hl.clientHeight), true);
    } else if (MP.current === "shop") {
      tryTick();
    }
    raf(frame);
  }
  var raf = window.requestAnimationFrame || function (f) { return setTimeout(function () { f(Date.now()); }, 16); };
  function tick(dt) {
    if (M.shake > 0) M.shake = Math.max(0, M.shake - dt * 30);
    M.haz.forEach(function (Z) { if (Z.flash > 0) Z.flash -= dt; });
    M.windShow[0] += (M.wind[0] - M.windShow[0]) * Math.min(1, dt * 2); M.windShow[1] += (M.wind[1] - M.windShow[1]) * Math.min(1, dt * 2);
    M.fx = M.fx.filter(function (f) { f.t += dt; if (f.k === "bit") { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 600 * dt; } return f.t < f.d; });
    M.texts = M.texts.filter(function (t) { t.t += dt; return t.t < 1.4; });
    M.units.forEach(function (u, ui) {
      if (u.lastX != null && Math.abs(u.x - u.lastX) > 0.2 && !M.playing) u.moving = 0.18;
      u.lastX = u.x;
      ["moving", "recoil", "cheer", "sad", "hop"].forEach(function (k) { if (u[k] > 0) u[k] -= dt; });
      u.idle = (u.idle == null ? 2 + Math.random() * 5 : u.idle) - dt;
      if (u.idle <= 0) { u.idle = 4 + Math.random() * 6; if (u.alive && !(M.turn === ui && M.state === "aim")) u.hop = 0.5; }
    });
    M.bubbles = (M.bubbles || []).filter(function (b) { b.t += dt; return b.t < b.d; });
    if (M.intro > 0) M.intro -= dt;
    M.units.forEach(function (u) { if (u.hit > 0) u.hit -= dt; if (u.fallFrom != null) { u.fallT += dt; if (u.fallT > 0.5) { u.y = u.fallTo; u.fallFrom = null; } } });
    if (M.playing) stepPlay(dt);
    else if (M.state === "wait" && M.queue.length) handleNet(M.queue.shift());
    var u = M.units[M.turn];
    if (M.state === "aim" && u) {
      M.timer -= dt; M.aimT += dt;
      if (mine(u)) stepMe(dt);
      else if (u.ctl === "bot" && isHost() && M.bot) stepBot(dt);
      else if (role === "host" && typeof u.ctl === "number") stepGuest(u, dt);
      if (isHost() && M.timer <= 0) {
        if (u.charging || M.charging) { M.charging = false; u.charging = false; fire({ ang: u.ang, pw: M.charging ? M.pw : (u.pw || 50), face: u.face, shot: M.shot }); }
        else skipTurn();
      }
      if (u.alive === false && isHost() && M.state === "aim") { M.state = "wait"; setTimeout(nextTurn, 600); }
      if (role === "host") { psT -= dt; if (psT <= 0) { psT = 0.1; MP.net.send({ op: "ps", u: M.turn, x: u.x, y: u.y, f: u.face, a: u.ang, fu: u.fuel, pw: u.charging ? Math.round(u.pw || M.pw) : -1, s: u.shot, fl: u.flags }); } }
    }
    camera(dt);
  }
  function camera(dt) {
    var tx = W / 2, ty = H / 2, u = M.units[M.turn];
    if (M.playing) {
      var pl = M.playing, best = null;
      pl.rec.P.forEach(function (p) { var a = pathAt(p, pl.t); if (a) best = a; });
      if (best) { tx = best.x; ty = best.y; } else if (pl.lastAt) { tx = pl.lastAt.x; ty = pl.lastAt.y; }
      if (best) pl.lastAt = best;
    } else if (u) { tx = u.x; ty = u.y - 80; }
    var gx = VW >= W ? (W - VW) / 2 : Math.max(0, Math.min(W - VW, tx - VW / 2));
    var gy = VH >= H ? (H - VH) / 2 : Math.max(-40, Math.min(H - VH, ty - VH / 2));
    var k = Math.min(1, dt * 4);
    M.cam.x += (gx - M.cam.x) * k; M.cam.y += (gy - M.cam.y) * k;
  }

  // ------------------------------------------------------------------ sound effects
  function sfx(n) {
    var s = MP.snd;
    if (!s.ctx || s.sfxLevel === 0) return;
    try {
      var S = s.sfx;
      switch (n) {
        case "fire": s.noiseHit(0, 0.9, 700, 0.8, 0.25); s.tone(S, 160, 0, 0.25, 0.3, "sawtooth"); break;
        case "ss": s.noiseHit(0, 1, 500, 0.6, 0.45); s.tone(S, 220, 0, 0.5, 0.25, "square"); s.tone(S, 440, 0.05, 0.4, 0.15, "square"); break;
        case "boom": s.noiseHit(0, 1, 380, 0.6, 0.45); s.tone(S, 90, 0, 0.35, 0.4, "sine"); break;
        case "bigboom": s.noiseHit(0, 1, 260, 0.5, 0.8); s.tone(S, 60, 0, 0.7, 0.5, "sine"); break;
        case "bolt": s.noiseHit(0, 0.9, 3500, 0.7, 0.3); s.tone(S, 1200, 0, 0.15, 0.15, "square"); break;
        case "beam": s.tone(S, 900, 0, 0.6, 0.2, "sawtooth"); s.tone(S, 1350, 0.05, 0.5, 0.12, "square"); break;
        case "tele": s.tone(S, 600, 0, 0.3, 0.2, "sine"); s.tone(S, 1200, 0.1, 0.3, 0.2, "sine"); break;
        case "ko": s.tone(S, 300, 0, 0.5, 0.25, "triangle"); s.tone(S, 150, 0.15, 0.6, 0.25, "triangle"); break;
        case "item": [880, 1175, 1568].forEach(function (f, j) { s.tone(S, f, j * 0.06, 0.2, 0.15, "triangle"); }); break;
        case "charge": s.tone(S, 520, 0, 0.12, 0.1, "square"); break;
        case "click": s.tone(S, 1100, 0, 0.06, 0.12, "square"); break;
        case "myturn": [660, 880].forEach(function (f, j) { s.tone(S, f, j * 0.1, 0.25, 0.2, "triangle"); }); break;
        case "turn": s.tone(S, 520, 0, 0.18, 0.12, "triangle"); break;
        case "win": MP.play("win"); break;
        case "lose": MP.play("lose"); break;
      }
    } catch (e) { /* sound is never essential */ }
  }

  // ------------------------------------------------------------------ touch pad
  var VP = null, PADX = [0, 0];
  function padSetup() {
    VP = VPad.create($("pad"), {
      dirs: 8,
      onDir: function (d) { keys.l = d.l ? 1 : 0; keys.r = d.r ? 1 : 0; keys.u = d.u ? 1 : 0; keys.d = d.d ? 1 : 0; if (d.l || d.r || d.u || d.d) angAcc = 1; },
      buttons: [
        { id: "fire", label: "BẮN", pos: "r", onDown: function () { startCharge(); }, onUp: function () { release(); } },
        { id: "shot", label: "1", pos: "t", onDown: function () { cycleShot(); } },
        { id: "item", label: "🎒", pos: "l", onDown: function () { itemMenu(); } },
        { id: "chat", label: "💬", pos: "b", onDown: function () { chatMenu(); } },
      ],
      small: [{ id: "menu", label: "☰", onDown: function () { pauseMenu(); } }],
    });
    padLayout();
    window.addEventListener("resize", function () { setTimeout(padLayout, 60); });
  }
  function padLayout() {
    if (!VP) return;
    var w = CW || window.innerWidth, h = CH || window.innerHeight;
    var D = Math.max(130, Math.min(h * 0.44, w * 0.24, 230)), C = D;
    VP.layout({ dpad: [D / 2 + 10, h - D / 2 - 10, D], cluster: [w - C / 2 - 10, h - C / 2 - 10, C], small: { menu: [w - 36, h - C - 46, 50] } });
    PADX = [D + 18, w - C - 18];
  }
  function padRefresh() {
    if (!VP || !M) return;
    VP.label("shot", M.shot === "ss" ? "ĐB" : M.shot === "s1" ? "1" : "2");
  }

  // ------------------------------------------------------------------ menus during the match
  function itemMenu() {
    if (!myTurn()) { MP.toast("Chỉ dùng vật phẩm trong lượt của bạn"); return; }
    var u = M.units[M.turn];
    var btns = ITEMS.filter(function (it) { return u.items[it.id]; }).map(function (it) { return [it.icon + " " + it.name, function () { useItem(it.id); }]; });
    btns.push(["Huỷ", null]);
    MP.dialog("🎒 Vật phẩm", u.itemUsed ? "Lượt này đã dùng vật phẩm rồi." : ITEMS.map(function (it) { return it.icon + " " + it.name + ": " + it.desc; }).join("\n"), btns);
  }
  function pauseMenu() {
    var btns = [["▶ Chơi tiếp", null]];
    if (myTurn()) { btns.push(["🎒 Vật phẩm", itemMenu]); btns.push(["🔁 Đổi đạn", cycleShot]); }
    btns.push(["💬 Nhắn tin", chatMenu]);
    btns.push(["📖 Cách chơi", help]);
    btns.push(["🔊 Âm thanh", function () { MP.soundDialog(); }]);
    btns.push([role === "solo" ? "🏳 Bỏ trận, về menu" : "🚪 Rời phòng", quit]);
    MP.dialog(role === "solo" ? "Tạm nghỉ (trận vẫn chạy giờ)" : "Menu", (MP.net.room ? "Phòng " + MP.net.room + " · " : "") + "Máy: " + LEVELS[M.lv].name + " · Bản đồ: " + THEMES[M.theme].name, btns);
  }
  function help() {
    MP.dialog("📖 Cách chơi Biệt Đội Bùm",
      "Hai đội Xanh và Đỏ thay phiên bắn nhau. Hạ hết thú cưỡi đội kia (hoặc làm chúng rơi xuống nước) là thắng.\n\n" +
      "Điều khiển (remote, tay cầm, bàn phím):\n" +
      "• ◀ ▶: chạy (thanh xanh dưới thanh lực là xăng)\n" +
      "• ▲ ▼: chỉnh góc bắn\n" +
      "• Bấm OK: thanh lực bắt đầu chạy\n" +
      "• Bấm OK lần nữa: BẮN (canh lúc thanh lực tới chỗ mình muốn)\n" +
      "• Nút Menu (tay cầm X/Y): đổi Đạn 1 → Đạn 2 → Đặc biệt\n" +
      "• Back: vật phẩm, cách chơi, âm thanh\n" +
      "Đạn và vật phẩm đang chọn hiện ngay dưới thanh máu.\n\n" +
      "Vạch hồng trên thanh lực là lực phát trước của bạn.\n" +
      "Gió (vòng tròn trên cùng) đẩy đạn theo mũi tên, số càng to càng mạnh; gió đổi sau 3–4 lượt.\n" +
      "Thứ tự lượt: bắn đạn mạnh, chạy nhiều, ngắm lâu thì phải chờ lâu hơn (số cạnh tên).\n" +
      "Đạn đặc biệt (ĐB): thanh mảnh dưới thanh máu đầy khi bắn trúng hoặc bị trúng.\n\n" +
      "Trên bản đồ có thể có:\n☀ Mặt trời: đạn bay qua thành đạn lửa, nổ to và mạnh hơn\n⚡ Cột sét: đạn bay qua được tích điện, rơi xuống gọi thêm sét\n🌪 Lốc xoáy: đạn bay vào bị cuốn đổi hướng\n\n" +
      "Vật phẩm (mỗi thứ 1 lần, mỗi lượt 1 thứ):\n" + ITEMS.map(function (it) { return it.icon + " " + it.name + ": " + it.desc; }).join("\n") +
      "\n\nCửa hàng: mua nhân vật, mũ, áo, giáp, phụ kiện bằng xu (xu chung với các game bài). Đồ tăng máu, công, thủ.", [["OK", null]]);
  }
  function quit() {
    MP.closeDialog();
    if (role !== "solo" || MP.net.room) MP.net.leave();
    role = "solo"; M = null;
    PA.music("menu");
    MP.show("home");
  }

  // ------------------------------------------------------------------ playing the computer
  function soloStart() {
    role = "solo";
    var n = setup.mode, units = [], i, used = {};
    used[setup.veh] = 1;
    function pickV() { var v; do { v = Math.floor(Math.random() * VEH.length); } while (used[v] && Object.keys(used).length < VEH.length); used[v] = 1; return v; }
    units.push(newUnit(MP.name.slice(0, 12), setup.veh, 0, "me", myEq()));
    var side = n / 2;
    for (i = 1; i < side; i++) units.push(newUnit(side > 2 ? "Đồng đội " + i : "Máy đồng đội", pickV(), 0, "bot", botEq(setup.lv)));
    for (i = 0; i < side; i++) units.push(newUnit(side > 1 ? "Máy Đỏ " + (i + 1) : "Máy " + LEVELS[setup.lv].name, pickV(), 1, "bot", botEq(setup.lv)));
    var theme = setup.theme >= 0 ? setup.theme : Math.floor(Math.random() * THEMES.length);
    MP.closeDialog();
    startMatch(Math.floor(Math.random() * 1e9), theme, setup.lv, units);
    setTimeout(nextTurn, 2900);
    // Like Cờ tướng: playing the computer also opens a waiting room others can ask to join.
    if (!MP.net.room) MP.net.autoHost();
  }
  function modeName(n) { return (n / 2) + " đấu " + (n / 2); }
  function nextMode(n) { return n >= 8 ? 2 : n + 2; }
  // the worn gear as big picture tiles (setup screen)
  function gearHtml(eq) {
    var h = "";
    ["hat", "shirt", "armor", "acc", "back", "pet"].forEach(function (k) {
      var id = eq && eq[k], g = id && PD.find(PD.GEAR, id);
      if (!g) return;
      h += '<span class="gt" title="' + MP.esc(g.name) + '">' + (!g.ic || PD.HAVE[id] ? '<img src="img/' + id + '.webp" alt="">' : "<i>" + g.ic + "</i>") + "</span>";
    });
    var sets = PD.setsOn(eq);
    return (h || '<span class="none">Chưa mặc đồ · vào Cửa hàng để mua</span>') + (sets.length ? '<div class="sets">✨ ' + sets.map(function (st) { return MP.esc(st.name); }).join(", ") + "</div>" : "");
  }
  function refreshSetup() {
    $("sMode").textContent = "⚔ Chế độ: " + modeName(setup.mode) + (setup.mode > 2 ? " (bạn + " + (setup.mode / 2 - 1) + " máy đồng đội)" : "");
    $("setGear").innerHTML = gearHtml(myEq());
    $("sVeh").textContent = "🐾 Thú cưỡi: " + VEH[setup.veh].name + " (tuổi " + VEH[setup.veh].zod + ")";
    $("sLv").textContent = "🤖 Máy: " + LEVELS[setup.lv].name;
    $("sMap").textContent = "🗺 Bản đồ: " + (setup.theme < 0 ? "Ngẫu nhiên" : THEMES[setup.theme].name);
    var st = stats();
    $("sInfo").textContent = "Thành tích với máy " + LEVELS[setup.lv].name + ": thắng " + st.w[setup.lv] + " · thua " + st.l[setup.lv] + " · thắng được +" + PD.REWARD[setup.lv] + " xu";
    store.set("pm_veh", setup.veh); store.set("pm_lv", setup.lv);
  }

  // ------------------------------------------------------------------ menus: sharp pictures (drawn at the screen's real pixel size)
  function hiCanvas(w, h) {
    var d = Math.min(2.5, window.devicePixelRatio || 1) * (MP.zoom || 1), c = document.createElement("canvas");
    c.width = Math.round(w * d); c.height = Math.round(h * d); c.style.width = w + "px"; c.style.height = h + "px";
    var g = c.getContext("2d"); g.scale(d, d);
    return { c: c, g: g, d: d };
  }
  function portraitInto(box, vi, eq, w, h, size) {
    var hc = hiCanvas(w, h), g = hc.g;
    var gl = g.createRadialGradient(w / 2, h * 0.75, 4, w / 2, h * 0.75, w * 0.55);
    gl.addColorStop(0, "rgba(255,255,255,.22)"); gl.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(0,0,0,.25)"; PA.ell(g, w / 2, h - 10, size * 0.45, size * 0.08); g.fill();
    if (charPic(vi)) drawRider(g, { v: vi, eq: eq }, w / 2 + size * 0.05, h - 8, size * 1.25, 1, 0.75);
    else {
      g.save(); g.scale(1 / hc.d, 1 / hc.d);
      var s = Math.round(size * hc.d);
      PA.portrait(g, vi, eq, s, Math.round(w / 2 * hc.d - s * 0.05), Math.round((h - 10) * hc.d), 0.75);
      g.restore();
    }
    box.appendChild(hc.c);
    return hc.c;
  }
  function bar(label, v, max, col, plus) {
    return '<div class="bar"><span>' + label + "</span><i><b style=\"width:" + Math.min(100, Math.round(v / max * 100)) + "%;background:" + col + '"></b></i><em>' + v + (plus ? ' <u>+' + plus + "</u>" : "") + "</em></div>";
  }
  function statBars(vi, eq) {
    var V = VEH[vi], st = PD.stats(vi, eq);
    return bar("❤ Máu", st.hp, 1500, "#ff5a7a", st.hp - V.hp) + bar("⚔ Công", st.atk, 140, "#ffb020", st.atk - V.atk) +
      bar("🛡 Thủ", st.def, 40, "#4fc3f7", st.def - V.def) + bar("🏃 Xăng", st.move, 220, "#7ed957", st.move - V.move);
  }

  // ------------------------------------------------------------------ mount picker
  var pickThen = null;
  function vehPicker(then) {
    pickThen = then;
    var box = $("vehGrid"), eq = myEq();
    box.innerHTML = "";
    VEH.forEach(function (v, i) {
      var el = document.createElement("div");
      el.className = "btn vcard" + (i === setup.veh ? " sel" : "");
      el.setAttribute("data-act", "pickv"); el.setAttribute("data-n", i);
      var tag = document.createElement("div"); tag.className = "zod"; tag.textContent = "Tuổi " + v.zod; el.appendChild(tag);
      portraitInto(el, i, eq, 190, 120, 100);
      var t = document.createElement("div");
      t.innerHTML = "<b>" + MP.esc(v.name) + "</b>" + statBars(i, eq) + "<small>" + MP.esc(v.desc) + "</small>" +
        '<div class="shots"><span>1 · ' + MP.esc(v.s1.name) + "</span><span>2 · " + MP.esc(v.s2.name) + '</span><span class="ss">ĐB · ' + MP.esc(v.ss.name) + "</span></div>";
      el.appendChild(t);
      box.appendChild(el);
    });
    MP.show("pick");
    MP.setFocus(box.children[setup.veh]);
  }

  // ------------------------------------------------------------------ shop + wardrobe
  var shopTab = "rider";
  function owned(id) { return !!INV.own[id]; }
  function worn(item, slot) { return (INV.eq[slot] || "") === item.id; }
  function shopShow(tab) {
    if (tab) shopTab = tab;
    var eq = myEq(), prev = $("shopPrev");
    if (!$("tryStage")) prev.innerHTML = '<canvas id="tryStage"></canvas><div class="stats" id="tryInfo"></div>';
    tryKey = null;
    var tabs = $("shopTabs"); tabs.innerHTML = "";
    if (charPic(0) && shopTab === "rider") shopTab = "hat";
    PD.SLOTS.forEach(function (sl) {
      if (sl[0] === "rider" && charPic(0)) return;
      var b = document.createElement("div");
      b.className = "btn small tab" + (sl[0] === shopTab ? " on" : "");
      b.setAttribute("data-act", "shopTab"); b.setAttribute("data-t", sl[0]); b.textContent = sl[1];
      tabs.appendChild(b);
    });
    var grid = $("shopGrid"); grid.innerHTML = "";
    if (shopTab === "set") { shopSets(grid); $("shopCoins").textContent = "💰 " + MP.fmt(MP.coins.get()) + " xu"; if (MP.current !== "shop") MP.show("shop"); return; }
    var list = shopTab === "rider" ? PD.RIDERS : PD.GEAR.filter(function (g) { return g.slot === shopTab && (!g.lux || PD.HAVE[g.id]); });
    list.forEach(function (it) {
      var el = document.createElement("div"), slot = shopTab;
      var on = worn(it, slot), have = owned(it.id) || it.price === 0;
      el.className = "btn icard" + (it.lux ? " lux" : "") + (on ? " worn" : "");
      el.setAttribute("data-act", "shopItem"); el.setAttribute("data-id", it.id);
      var e2 = myEq(); e2[slot] = it.id;
      var ipic = slot !== "rider" && PA.img(it.id);
      if (ipic) {
        var hi = hiCanvas(150, 100), gi = hi.g, ih = 84, iw = ih * ipic.width / ipic.height;
        if (iw > 130) { iw = 130; ih = iw * ipic.height / ipic.width; }
        var glo = gi.createRadialGradient(75, 52, 4, 75, 52, 60); glo.addColorStop(0, "rgba(255,255,255,.25)"); glo.addColorStop(1, "rgba(255,255,255,0)");
        gi.fillStyle = glo; gi.fillRect(0, 0, 150, 100);
        gi.drawImage(ipic, 75 - iw / 2, 52 - ih / 2, iw, ih);
        el.appendChild(hi.c);
      } else if (it.ic) {
        var he = hiCanvas(150, 100), ge = he.g;
        ge.font = "60px sans-serif"; ge.textAlign = "center"; ge.textBaseline = "middle"; ge.fillText(it.ic, 75, 54);
        el.appendChild(he.c);
      } else if (slot === "armor") portraitInto(el, setup.veh, e2, 150, 100, 82);
      else {
        var hc = hiCanvas(150, 100), g = hc.g, rd = PA.rider(e2, Math.round(120 * hc.d));
        g.save(); g.scale(1 / hc.d, 1 / hc.d); g.drawImage(rd.cv, 75 * hc.d - rd.ox, 98 * hc.d - rd.oy); g.restore();
        el.appendChild(hc.c);
      }
      var bonus = [];
      if (it.hp) bonus.push("+" + it.hp + " máu"); if (it.atk) bonus.push("+" + it.atk + "% công"); if (it.def) bonus.push("+" + it.def + "% thủ"); if (it.move) bonus.push("+" + it.move + " xăng");
      var t = document.createElement("div");
      var setName = it.set && (PD.SETS.filter(function (st) { return st.id === it.set; })[0] || {}).name;
      t.innerHTML = "<b>" + MP.esc(it.name) + "</b><small>" + MP.esc(bonus.join(" · ") || it.desc || "Trang trí") + (setName ? "<br>🧩 " + MP.esc(setName) : "") + "</small>" +
        '<div class="price">' + (on ? "✔ Đang dùng" : have ? "Dùng" : "💰 " + MP.fmt(it.price)) + "</div>";
      el.appendChild(t);
      grid.appendChild(el);
    });
    $("shopCoins").textContent = "💰 " + MP.fmt(MP.coins.get()) + " xu";
    if (MP.current !== "shop") MP.show("shop");
  }
  function setPrice(st) { return Math.round(PD.setPieces(st.id).reduce(function (a, g) { return a + (INV.own[g.id] ? 0 : g.price); }, 0) * 0.9 / 100) * 100; }
  function shopSets(grid) {
    PD.SETS.forEach(function (st) {
      var pieces0 = PD.setPieces(st.id);
      if (st.lux && !pieces0.every(function (g) { return PD.HAVE[g.id]; })) return; // VIP set waits for its pictures
      var el = document.createElement("div"), pieces = pieces0, on = PD.setsOn(INV.eq).some(function (x) { return x.id === st.id; });
      var allOwned = pieces.every(function (g) { return INV.own[g.id]; });
      el.className = "btn icard setcard" + (pieces.length > 3 ? " big" : "") + (st.lux ? " lux" : "") + (on ? " worn" : "");
      el.setAttribute("data-act", "shopSet"); el.setAttribute("data-id", st.id);
      var hc = hiCanvas(10 + pieces.length * 55, 70), g = hc.g;
      pieces.forEach(function (p, i) {
        var cx = 32 + i * 55, pic = PA.img(p.id);
        g.fillStyle = "rgba(255,255,255,.14)"; PA.rrect(g, cx - 24, 10, 48, 48, 10); g.fill();
        if (pic) { var w = 40, h = w * pic.height / pic.width; if (h > 40) { h = 40; w = h * pic.width / pic.height; } g.drawImage(pic, cx - w / 2, 34 - h / 2, w, h); }
        else { g.font = "30px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(p.ic || "?", cx, 35); }
      });
      el.appendChild(hc.c);
      var b = st.bonus, bon = [];
      if (b.hp) bon.push("+" + b.hp + " máu"); if (b.atk) bon.push("+" + b.atk + "% công"); if (b.def) bon.push("+" + b.def + "% thủ"); if (b.move) bon.push("+" + b.move + " xăng");
      var t = document.createElement("div");
      t.innerHTML = "<b>" + MP.esc(st.name) + "</b><small>" + pieces.map(function (p) { return MP.esc(p.name); }).join(" · ") + "<br>Mặc đủ bộ thưởng thêm: " + bon.join(" · ") + "</small>" +
        '<div class="price">' + (on ? "✔ Đang mặc cả bộ" : allOwned ? "Mặc cả bộ" : "💰 " + MP.fmt(setPrice(st)) + " (giảm 10%)") + "</div>";
      el.appendChild(t);
      grid.appendChild(el);
    });
  }
  function shopSet(id) {
    var st = PD.SETS.filter(function (x) { return x.id === id; })[0]; if (!st) return;
    var pieces = PD.setPieces(id);
    function wearAll() { pieces.forEach(function (g) { INV.own[g.id] = 1; INV.eq[g.slot] = g.id; }); saveInv(); MP.play("coin"); shopShow(); var f = document.querySelector('#shopGrid [data-id="' + id + '"]'); if (f) MP.setFocus(f); }
    var price = setPrice(st);
    if (!price) { wearAll(); return; }
    if (MP.coins.get() < price) { MP.dialog("Chưa đủ xu", "Cả bộ giá " + MP.fmt(price) + " xu, bạn đang có " + MP.fmt(MP.coins.get()) + " xu.", [["OK", null]]); return; }
    MP.dialog("Mua " + st.name + "?", "Giá cả bộ " + MP.fmt(price) + " xu (đã giảm 10%). Mua xong mặc luôn cả bộ.", [
      ["💰 Mua cả bộ", function () { MP.coins.add(-price, "Mua " + st.name); wearAll(); }], ["Thôi", null]]);
  }
  function shopItem(id) {
    var slot = shopTab, it = slot === "rider" ? PD.find(PD.RIDERS, id) : PD.find(PD.GEAR, id);
    if (!it) return;
    function wear() {
      if (slot !== "rider" && worn(it, slot)) INV.eq[slot] = ""; // press again to take it off
      else INV.eq[slot] = it.id;
      saveInv(); MP.play("coin"); shopShow();
      var f = document.querySelector('#shopGrid [data-id="' + id + '"]'); if (f) MP.setFocus(f);
    }
    if (owned(it.id) || it.price === 0) { wear(); return; }
    if (MP.coins.get() < it.price) { MP.dialog("Chưa đủ xu", "Cần " + MP.fmt(it.price) + " xu, bạn đang có " + MP.fmt(MP.coins.get()) + " xu.\nThắng trận hoặc chơi bài để có thêm xu.", [["OK", null]]); return; }
    MP.dialog("Mua " + it.name + "?", "Giá " + MP.fmt(it.price) + " xu. Mua xong mặc luôn.", [
      ["💰 Mua", function () { MP.coins.add(-it.price, "Mua " + it.name); INV.own[it.id] = 1; wear(); }],
      ["Thôi", null],
    ]);
  }

  // ------------------------------------------------------------------ online: lobby (host decides, everyone sees)
  var L = null; // { mode, lv, theme, slots: [{c: "host" | net slot | "bot", n, v}] }
  function lobbyNew() {
    L = { mode: setup.mode, lv: setup.lv, theme: setup.theme, slots: [] };
    for (var i = 0; i < 8; i++) L.slots.push(i === 0 ? { c: "host", n: MP.name.slice(0, 12), v: setup.veh, eq: myEq() } : { c: "bot", n: "Máy", v: (setup.veh + i * 3) % VEH.length, eq: botEq(setup.lv) });
  }
  function lobbySend() { if (role === "host") MP.net.send({ op: "lob", L: L }); }
  function lobbyShow() {
    if (!L) return;
    var n = L.mode, html = "";
    for (var i = 0; i < n; i++) {
      var s = L.slots[i], team = i % 2, me = (role === "host" && s.c === "host") || (role === "guest" && s.c === MP.net.slot);
      var rdr = PD.find(PD.RIDERS, s.eq && s.eq.rider);
      html += '<div class="pl ' + (team === 0 ? "tA" : "tB") + '">' + (team === 0 ? "🔵" : "🔴") + " " + MP.esc(s.c === "bot" ? "Máy " + LEVELS[L.lv].name : s.n) + (me ? " (bạn)" : "") + " · " + MP.esc(VEH[s.v].name) + (rdr ? " · " + MP.esc(rdr.name) : "") + "</div>";
    }
    var extra = L.slots.slice(n).filter(function (s) { return s.c !== "bot"; });
    if (extra.length) html += '<div class="pl">👀 Đang xem: ' + extra.map(function (s) { return MP.esc(s.n); }).join(", ") + "</div>";
    $("lobSlots").innerHTML = html;
    $("lobInfo").textContent = "Phòng " + (MP.net.room || "") + " · " + modeName(n) + " · Bản đồ: " + (L.theme < 0 ? "Ngẫu nhiên" : THEMES[L.theme].name) + " · Chỗ trống do máy " + LEVELS[L.lv].name + " chơi";
    var host = role === "host";
    ["lobMode", "lobLv", "lobMap", "lobGo"].forEach(function (id) { $(id).style.display = host ? "" : "none"; });
    if (MP.current !== "lobby") MP.show("lobby");
  }
  function lobbyJoin(slot, name) {
    var free = -1;
    for (var i = 1; i < L.mode; i++) if (L.slots[i].c === "bot") { free = i; break; }
    if (free < 0) for (i = L.mode; i < 8; i++) if (L.slots[i].c === "bot") { free = i; break; }
    if (free < 0) return;
    L.slots[free] = { c: slot, n: String(name || "Bạn chơi").slice(0, 12), v: L.slots[free].v, eq: { rider: "boy" } };
  }
  function lobbyLeave(slot) {
    L.slots.forEach(function (s, i) { if (s.c === slot) L.slots[i] = { c: "bot", n: "Máy", v: s.v, eq: botEq(L.lv) }; });
  }
  function onlineStart() {
    if (role !== "host") return;
    var n = L.mode, units = [];
    // fill the playing seats with spectators first
    for (var i = 1; i < n; i++) if (L.slots[i].c === "bot") for (var j = n; j < 8; j++) if (L.slots[j].c !== "bot") { var t = L.slots[i]; L.slots[i] = L.slots[j]; L.slots[j] = t; break; }
    for (i = 0; i < n; i++) {
      var s = L.slots[i], team = i % 2;
      units.push(newUnit(s.c === "bot" ? "Máy " + (i + 1) : s.n, s.v, team, s.c === "host" ? "me" : s.c, s.c === "host" ? myEq() : s.eq));
    }
    var seed = Math.floor(Math.random() * 1e9), theme = L.theme >= 0 ? L.theme : Math.floor(Math.random() * THEMES.length);
    var wire = units.map(function (u) { return [u.name, u.v, u.team, u.ctl === "me" ? 1 : u.ctl, u.eq]; });
    MP.net.send({ op: "go", seed: seed, th: theme, lv: L.lv, u: wire });
    startMatch(seed, theme, L.lv, units);
    M.online = true;
    setTimeout(nextTurn, 3000);
  }
  function unitsFromWire(w) {
    return w.map(function (a) { var ctl = a[3] === "bot" ? "bot" : a[3] === 1 ? 1 : a[3]; return newUnit(a[0], a[1], a[2], ctl, a[a.length - 1] && typeof a[a.length - 1] === "object" ? a[a.length - 1] : null); });
  }
  function toLobby() {
    MP.closeDialog();
    M = null;
    PA.music("menu");
    lobbySend();
    lobbyShow();
  }
  // Host: what a guest's own unit is doing this turn.
  var gin = {};
  function stepGuest(u, dt) {
    var g = gin[u.ctl];
    if (!g) return;
    if (g.mv) { u.face = g.mv; moveUnit(u, g.mv, dt); }
    if (g.a != null) u.ang = Math.max(VEH[u.v].amin, Math.min(VEH[u.v].amax, g.a));
    if (g.f) u.face = g.f;
    u.charging = g.pw >= 0; u.pw = g.pw;
    if (g.s) u.shot = g.s;
  }
  // Messages that change the match wait while a shot is still flying.
  function handleNet(d) {
    if (!M) return;
    if (d.op === "tu") beginTurn(d);
    else if (d.op === "sh") runRec(d.r);
    else if (d.op === "skip") { M.state = "wait"; }
    else if (d.op === "end") { M.over = true; M.state = "over"; showEnd(d.w); }
  }
  function setupNet() {
    var net = MP.net;
    net.on("rank", rankFill);
    net.on("created", function (d) {
      if (net.quietCreate) { net.quietCreate = false; if (role === "solo") { MP.toast("🚪 Phòng " + d.room + " đang mở · bạn bè xin vào được", 3000); return; } }
      MP.closeDialog();
      role = "host"; lobbyNew(); lobbySend(); lobbyShow();
      MP.toast("🚪 Đã mở phòng " + d.room + ". Chờ bạn bè vào, chỗ trống máy sẽ chơi.", 3500);
    });
    net.on("knock", function (d) {
      MP.play("knock");
      if (role === "solo") {
        // playing the computer in my open room: let them in → everyone meets in the waiting room
        MP.dialog("Có người muốn vào chơi cùng", (d.name || "Người chơi") + " muốn vào phòng của bạn.\nCho vào thì trận với máy dừng lại, cả hai về phòng chờ để đấu cùng (chỗ trống máy chơi).", [
          ["Cho vào", function () { net.send({ op: "knock_reply", accept: true }); role = "host"; M = null; PA.music("menu"); lobbyNew(); lobbyShow(); }],
          ["Không", function () { net.send({ op: "knock_reply", accept: false }); }],
        ]);
        return;
      }
      MP.dialog("Có người muốn vào", (d.name || "Người chơi") + " muốn vào phòng." + (M ? "\nĐang đấu: bạn ấy sẽ xem trận này và chơi từ ván sau." : ""), [
        ["Cho vào", function () { net.send({ op: "knock_reply", accept: true }); }],
        ["Không", function () { net.send({ op: "knock_reply", accept: false }); }],
      ]);
    });
    net.on("knock_cancel", function () { MP.closeDialog(); });
    net.on("welcome", function () {
      MP.closeDialog(); MP.play("knock");
      role = "guest"; M = null;
      $("lobSlots").innerHTML = "Đang vào phòng…"; MP.show("lobby");
      setTimeout(function () { MP.net.send({ op: "veh", v: setup.veh, eq: myEq() }); }, 400);
    });
    net.on("joined", function (d) {
      MP.play("knock");
      if (role !== "host") return;
      lobbyJoin(d.slot, d.name); lobbySend();
      if (M) {
        // a late guest watches the running match
        var wire = M.units.map(function (u) { return [u.name, u.v, u.team, u.ctl === "me" ? 1 : u.ctl, u.x, u.y, u.hp, u.alive ? 1 : 0, u.delay, u.ss, u.face, u.ang, u.eq]; });
        net.send({ op: "full", to: d.slot, seed: M.seed, th: M.theme, lv: M.lv, u: wire, cr: M.craters, turn: M.turn, w: M.wind });
        MP.toast("👀 " + d.name + " vào xem trận", 2500);
      } else lobbyShow();
    });
    net.on("start", function (d) { // older 2-player relay
      if (net.host) net.handlers.joined({ slot: 2, name: d.peer || "Bạn chơi" });
      else net.handlers.welcome({});
    });
    net.on("lob", function (d) { if (role !== "guest") return; L = d.L; if (!M || M.over) { M = null; MP.closeDialog(); PA.music("menu"); lobbyShow(); } });
    net.on("veh", function (d) { if (role !== "host" || !L) return; L.slots.forEach(function (s) { if (s.c === d.from) { s.v = Math.max(0, Math.min(VEH.length - 1, +d.v || 0)); if (d.eq) s.eq = cleanEq(d.eq); } }); lobbySend(); lobbyShow(); });
    net.on("go", function (d) {
      if (role !== "guest") return;
      MP.closeDialog();
      startMatch(d.seed, d.th, d.lv, unitsFromWire(d.u));
      M.online = true;
    });
    net.on("full", function (d) {
      if (role !== "guest" || (d.to && d.to !== net.slot)) return;
      var units = unitsFromWire(d.u);
      d.u.forEach(function (a, i) { var u = units[i]; u.x = a[4]; u.y = a[5]; u.hp = a[6]; u.alive = !!a[7]; u.delay = a[8]; u.ss = a[9]; u.face = a[10]; u.ang = a[11]; });
      startMatch(d.seed, d.th, d.lv, units, { placed: true });
      M.online = true;
      d.cr.forEach(function (c) { carveMask(c[0], c[1], c[2]); carveView(c[0], c[1], c[2], c[3]); M.craters.push(c); });
      if (d.turn >= 0) { M.turn = d.turn; M.wind = d.w; M.state = "aim"; M.timer = TURN_T; }
    });
    ["tu", "sh", "skip", "end"].forEach(function (op) {
      net.on(op, function (d) {
        if (role !== "guest" || !M) return;
        if (M.playing || M.state === "fly") M.queue.push(d); else handleNet(d);
      });
    });
    net.on("ps", function (d) {
      if (role !== "guest" || !M || M.playing || M.state !== "aim" || d.u !== M.turn) return;
      var u = M.units[d.u]; if (!u) return;
      var me = mine(u);
      u.x = d.x; u.y = d.y; u.fuel = d.fu;
      if (!me) { u.face = d.f; u.ang = d.a; u.charging = d.pw >= 0; u.pw = d.pw; if (d.s) u.shot = d.s; if (d.fl) u.flags = d.fl; }
    });
    net.on("it", function (d) { if (role === "guest" && M) applyItem(d.u, d.id, d.hp); });
    // host side: a guest acts on its own turn
    net.on("in", function (d) { if (role === "host") gin[d.from] = { mv: +d.mv || 0, a: +d.a, f: +d.f || 0, pw: d.pw == null ? -1 : +d.pw, s: d.s === "s2" || d.s === "ss" ? d.s : "s1" }; });
    net.on("fire", function (d) {
      if (role !== "host" || !M || M.state !== "aim") return;
      var u = M.units[M.turn];
      if (u.ctl !== d.from) return;
      gin[d.from] = null;
      fire({ ang: +d.ang, pw: +d.pw, face: +d.face || u.face, shot: d.shot === "s2" || d.shot === "ss" ? d.shot : "s1" });
    });
    net.on("use", function (d) {
      if (role !== "host" || !M || M.state !== "aim") return;
      var u = M.units[M.turn];
      if (u.ctl !== d.from || !u.items[d.id] || u.itemUsed) return;
      applyItem(M.turn, d.id);
      net.send({ op: "it", u: M.turn, id: d.id, hp: u.hp });
    });
    net.on("peer_left", function (d) {
      if (role === "host") {
        if (L) { lobbyLeave(d.slot); lobbySend(); }
        if (M) M.units.forEach(function (u) { if (u.ctl === d.slot) { u.ctl = "bot"; if (M.turn >= 0 && M.units[M.turn] === u && M.state === "aim") M.bot = { think: 0.5 }; } });
        if (!M && MP.current === "lobby") lobbyShow();
        MP.toast("👋 " + (d.name || "Bạn chơi") + " đã rời phòng" + (M ? ", máy chơi thay" : ""), 3000);
      } else if (role === "guest" && d.host) {
        role = "solo"; M = null;
        MP.dialog("Chủ phòng đã rời", "Phòng đã đóng.", [["OK", quit]]);
      }
    });
    net.on("closed", function () {
      if (role === "guest") { role = "solo"; MP.dialog("Mất kết nối", "Không còn kết nối tới phòng.", [["OK", quit]]); }
      else if (role === "host") { role = "solo"; }
    });
  }

  // ------------------------------------------------------------------ screens
  MP.onBack = function () {
    if (MP.current === "game") { pauseMenu(); return true; }
    if (MP.current === "pick") { MP.show(pickThen === "lobby" ? "lobby" : "setup"); return true; }
    if (MP.current === "lobby") { MP.dialog("Rời phòng?", "", [["🚪 Rời phòng", quit], ["Ở lại", null]]); return true; }
    if (MP.current === "setup" || MP.current === "online" || MP.current === "shop") { MP.show("home"); return true; }
    return false;
  };
  MP.onShow = function (id) {
    setRotation(); // phone held upright: the whole game (menus too) is turned sideways
    if (id === "game") resize();
    if (id === "setup") { refreshSetup(); setTimeout(function () { if (MP.current === "setup" && !MP.dialogOpen()) MP.setFocus($("sGo")); }, 0); }
    if (id === "home") homeHero();
    if (id !== "game") PA.music("menu");
    document.body.classList.toggle("ingame", id === "game");
    document.body.classList.toggle("inshop", id === "shop");
  };
  window.addEventListener("resize", function () { if (MP.current === "game") resize(); else setRotation(); });

  function homeHero() {
    var box = $("hero"); if (!box) return;
    box.innerHTML = "";
    portraitInto(box, setup.veh, myEq(), 300, 200, 170);
  }
  setupNet();
  padSetup();
  MP.init({
    game: "phaothu",
    zoom: [],
    actions: {
      solo: function () { MP.show("setup"); },
      mode: function () { setup.mode = nextMode(setup.mode); store.set("pm_mode", setup.mode); refreshSetup(); },
      veh: function () { vehPicker("setup"); },
      lv: function () { setup.lv = (setup.lv + 1) % 4; refreshSetup(); },
      map: function () { setup.theme = setup.theme + 1 >= THEMES.length ? -1 : setup.theme + 1; refreshSetup(); },
      go: soloStart,
      pickv: function (el) {
        var n = +el.getAttribute("data-n");
        setup.veh = n; store.set("pm_veh", n);
        if (pickThen === "lobby") {
          if (role === "host") { L.slots[0].v = n; L.slots[0].eq = myEq(); lobbySend(); }
          else MP.net.send({ op: "veh", v: n, eq: myEq() });
          lobbyShow();
        } else MP.show("setup");
      },
      online: function () { MP.show("online"); MP.roomList("roomList", "roomInfo"); },
      shop: function () { shopShow(); },
      shopTab: function (el) { shopShow(el.getAttribute("data-t")); var f = document.querySelector('#shopTabs [data-t="' + shopTab + '"]'); if (f) MP.setFocus(f); },
      shopItem: function (el) { shopItem(el.getAttribute("data-id")); },
      shopSet: function (el) { shopSet(el.getAttribute("data-id")); },
      create: function () { MP.net.send({ op: "create", name: MP.name }); },
      rank: rankShow,
      lobMode: function () { L.mode = nextMode(L.mode); lobbySend(); lobbyShow(); },
      lobLv: function () { L.lv = (L.lv + 1) % 4; lobbySend(); lobbyShow(); },
      lobMap: function () { L.theme = L.theme + 1 >= THEMES.length ? -1 : L.theme + 1; lobbySend(); lobbyShow(); },
      lobVeh: function () { vehPicker("lobby"); },
      lobGo: onlineStart,
      lobLeave: quit,
      help: help,
      sound: function () { MP.soundDialog(); },
      home: function () { MP.show("home"); },
    },
  });
  PA.music("menu");
  homeHero();
  if (MP.param("test")) window.PM = { M: function () { return M; }, drawRider: drawRider, applyEv: applyEv, boomFx: boomFx, applyItem: applyItem, showEnd: showEnd, setup: setup, soloStart: soloStart, fire: fire, resolve: resolve, botPlan: botPlan, quickSim: quickSim, muzzle: muzzle, solid: solid, mask: mask, render: render, tick: tick, nextTurn: nextTurn, role: function () { return role; }, L: function () { return L; } };
  raf(frame);
})();
