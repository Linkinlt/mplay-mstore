/* Thú Vương Ký — the close-up fight scene shown for an attack or a skill:
 * the screen shatters into the scene, both fighters face each other on the map's own landscape, a big skill
 * gets a cut-in band (face + skill name), then the hit: effect, shake, damage number, health bar draining.
 * OK / Back / a tap skips it. The result was already decided by the game; this only shows it. */
var FIGHT = (function () {
  "use strict";
  var F = null; // the scene playing now

  // how each skill looks: mode melee (runs in) / proj (something flies) / at (appears on the target) / self (on the user)
  var LOOK = {
    slash: ["melee", "slash"], whirl: ["melee", "whirl"], tame: ["at", "seal"], purify: ["at", "purify", 1], skyblade: ["at", "skyblade", 1], kingroar: ["self", "roar", 1],
    heal: ["at", "heal"], holy: ["at", "holy"], bigheal: ["at", "bigheal", 1], revive: ["at", "revive", 1], smash: ["melee", "smash"], ironwall: ["self", "shield"],
    quake: ["melee", "quake", 1], ice: ["proj", "ice"], fireball: ["proj", "fireball"], thunder: ["at", "thunder", 1], bite: ["melee", "bite"], howl: ["self", "moon", 1],
    maul: ["melee", "claw"], dive: ["melee", "wind"], flame: ["proj", "flame"], charge: ["melee", "dust"], foxfire: ["at", "foxfire"], horn: ["at", "horn", 1],
    darkbolt: ["proj", "darkorb"], darkwave: ["at", "darkwave", 1], poison: ["proj", "poison"],
  };
  // pictures whose flight direction is drawn to the left (flip them to fly right)
  var LEFTY = { fireball: 1, wind: 1, flame: 1 };
  // normal attack by look
  function plainLook(look, cls) {
    if (look === "archer") return ["proj", "arrow"];
    if (look === "cultist" || look === "priestboss") return ["proj", "darkorb"];
    if (look === "darkknight" || look === "demon" || cls === "garrot") return ["melee", "darkslash"];
    if (look === "slime") return ["proj", "poison"];
    if (look === "golem" || look === "tank") return ["melee", "smash"];
    if (look === "wolf" || look === "fox") return ["melee", "bite"];
    if (look === "bear" || look === "boar" || look === "drake" || look === "unicorn") return ["melee", "claw"];
    if (look === "hawk") return ["melee", "wind"];
    if (look === "priest") return ["melee", "hit"];
    return ["melee", "slash"];
  }
  var GLOW_OFF = { smoke: 1, dust: 1, bite: 1, smash: 1, poison: 1, quake: 1, glass: 1 };

  function ease(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function clamp01(x) { return Math.max(0, Math.min(1, x)); }

  // o: { a, t, sk, skId, map, out: {kind: dmg|heal|tame|buff|revive, d, miss, crit, killed, h, text}, hp0, cut }
  function start(o, done) {
    var a = o.a, t = o.t, lk = o.skId ? LOOK[o.skId] : null;
    if (!lk) lk = o.sk ? ["at", "hit"] : plainLook(a.look, a.cls);
    var mode = lk[0], fx = lk[1];
    if (o.out.kind !== "dmg" && mode === "melee") mode = "at";
    var cutPic = o.cut ? PIX.cutin(a.look, a.cls) : null;
    var T0 = 0.38, CUT = cutPic ? 1.05 : 0, tA = T0 + CUT + 0.08;
    var hit = mode === "melee" ? tA + 0.28 : mode === "proj" ? tA + 0.48 : tA + 0.36;
    var end = hit + (o.out.killed ? 1.3 : 1.0);
    // who stands where: our side on the left
    var aLeft = a.side === "p" || !t || t.side === a.side;
    F = { o: o, a: a, t: t && t !== a ? t : null, mode: mode, fx: fx, cut: cutPic, T0: T0, CUT: CUT, tA: tA, hit: hit, end: end, time: 0, done: done, aLeft: aLeft,
      hp0: o.hp0 != null ? o.hp0 : (t ? t.hp : 0), shards: null, played: {} };
    if (F.t && F.t.side === a.side) F.aLeft = true;
    snd("whoosh");
  }
  function active() { return !!F; }
  function skip() { if (F) F.time = Math.max(F.time, F.end); }
  function snd(n) { if (FIGHT.sound) FIGHT.sound(n); }

  // ------------------------------------------------------------------ drawing
  function cover(g, im, W, H) {
    var s = Math.max(W / im.width, H / im.height), w = im.width * s, h = im.height * s;
    g.drawImage(im, (W - w) / 2, (H - h) * 0.7, w, h);
  }
  function fitBox(look, H) {
    var wide = PIX.WIDE[look];
    return wide ? { w: H * 0.62, h: H * 0.36 } : { w: H * 0.4, h: H * 0.44 };
  }
  function drawFighter(g, u, x, gy, H, flip, attack, alpha, red) {
    var tier = u.rec ? tierOfLv(u.lv) : 0;
    var im = PIX.pic(u.look, tier, u.dark, u.cls, attack);
    var box = fitBox(u.look, H), big = u.boss ? (u.cls === "zerath" ? 1.35 : 1.18) : 1;
    g.save();
    g.globalAlpha = alpha;
    // ground shadow
    g.fillStyle = "rgba(0,0,0,.35)"; g.beginPath();
    if (g.ellipse) g.ellipse(x, gy, box.w * 0.42 * big, H * 0.025, 0, 0, 6.283); else g.arc(x, gy, box.w * 0.3, 0, 6.283);
    g.fill();
    if (im) {
      var s = Math.min(box.w * big / im.width, box.h * big / im.height), w = im.width * s, h = im.height * s;
      g.translate(x, gy);
      if (flip) g.scale(-1, 1);
      g.drawImage(im, -w / 2, -h, w, h);
    } else if (window.ART) {
      var sp = ART.unitSprite(u.look, tier, u.dark, Math.round(box.h * big));
      g.translate(x, gy - box.h * big * 0.5);
      ART.stamp(g, sp, 0, 0, flip);
    }
    g.restore();
    if (red > 0) {
      g.save(); g.globalAlpha = red * 0.55 * alpha; g.globalCompositeOperation = "lighter";
      var gr = g.createRadialGradient(x, gy - box.h * 0.45, 0, x, gy - box.h * 0.45, box.w * 0.7);
      gr.addColorStop(0, "rgba(255,60,60,1)"); gr.addColorStop(1, "rgba(255,0,0,0)");
      g.fillStyle = gr; g.fillRect(x - box.w, gy - box.h * 1.3, box.w * 2, box.h * 1.4); g.restore();
    }
    return box;
  }
  var tierOfLv = function (lv) { return lv >= 35 ? 3 : lv >= 20 ? 2 : lv >= 10 ? 1 : 0; };
  function fxPic(name) { return PIX.img("fx_" + name); }
  function drawFx(g, name, x, y, size, alpha, flip, rot) {
    var im = fxPic(name);
    if (!im || alpha <= 0) return;
    var s = size / Math.max(im.width, im.height), w = im.width * s, h = im.height * s;
    g.save(); g.globalAlpha = Math.min(1, alpha);
    if (!GLOW_OFF[name]) g.globalCompositeOperation = "lighter";
    g.translate(x, y); if (rot) g.rotate(rot); if (flip) g.scale(-1, 1);
    g.drawImage(im, -w / 2, -h / 2, w, h); g.restore();
  }
  function text(g, s, x, y, size, col, stroke) {
    g.font = "900 " + Math.round(size) + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.lineWidth = Math.max(3, size * 0.16); g.strokeStyle = stroke || "rgba(0,0,0,.8)"; g.lineJoin = "round";
    g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y);
  }
  function fitText(g, s, x, y, size, maxW, col, stroke) {
    g.font = "900 " + Math.round(size) + "px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    var w = g.measureText(s).width;
    text(g, s, x, y, w > maxW ? size * maxW / w : size, col, stroke);
  }
  function panel(g, u, x, y, w, left, hpShown) {
    var rib = PIX.img(u.side === "p" ? "ui_blue" : "ui_red"), h = w * 0.26;
    if (rib) g.drawImage(rib, x - w / 2, y - h * 0.62, w, w * rib.height / rib.width);
    else { g.fillStyle = u.side === "p" ? "#2a5ad0" : "#c02a3a"; g.fillRect(x - w / 2, y - h / 2, w, h); }
    fitText(g, u.name + "  Lv " + u.lv, x, y - h * 0.08, h * 0.34, w * 0.68, "#fff");
    var bw = w * 0.74, bh = Math.max(8, h * 0.2), bx = x - bw / 2, by = y + h * 0.55;
    g.fillStyle = "rgba(0,0,0,.65)"; g.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    var fr = clamp01(hpShown / u.mhp);
    g.fillStyle = fr > 0.5 ? "#5ad060" : fr > 0.25 ? "#e0c040" : "#e04040"; g.fillRect(bx, by, bw * fr, bh);
    g.font = "800 " + Math.round(bh * 1.05) + "px system-ui, sans-serif"; g.textAlign = left ? "left" : "right"; g.textBaseline = "top";
    g.fillStyle = "#fff"; g.fillText("❤ " + Math.max(0, Math.round(hpShown)) + "/" + u.mhp, left ? bx : bx + bw, by + bh + 4);
  }

  function draw(g, dt, W, H) {
    if (!F) return;
    F.time += dt;
    var t = F.time, o = F.o, out = o.out, a = F.a, tg = F.t;
    var gy = H * 0.86, xL = W * 0.27, xR = W * 0.73;
    var ax = F.aLeft ? xL : xR, tx = F.aLeft ? xR : xL, dir = F.aLeft ? 1 : -1;
    // sounds on cue
    if (t >= F.hit && !F.played.hit) {
      F.played.hit = 1;
      snd(out.kind === "dmg" ? (out.miss ? "miss" : out.crit ? "crit" : "hit") : out.kind === "heal" || out.kind === "revive" ? "heal" : out.kind === "tame" ? "tame" : "magic");
    }
    if (F.cut && t >= F.T0 && !F.played.cut) { F.played.cut = 1; snd("cutin"); }
    // whole scene fades in at the start, out at the end
    var vis = Math.min(clamp01((t - 0.12) / 0.22), 1 - clamp01((t - F.end) / 0.25));
    // shake on the hit
    var sh = out.kind === "dmg" && !out.miss && t > F.hit && t < F.hit + 0.3 ? (1 - (t - F.hit) / 0.3) * (out.crit ? 14 : 8) : 0;
    g.save();
    g.globalAlpha = vis;
    g.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    var bg = PIX.bgOf(o.map);
    if (bg) cover(g, bg, W, H); else { g.fillStyle = "#2a2440"; g.fillRect(-20, -20, W + 40, H + 40); }
    // a soft dark frame keeps the fighters in focus
    var vg = g.createRadialGradient(W / 2, H * 0.6, H * 0.3, W / 2, H * 0.6, W * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.55)");
    g.fillStyle = vg; g.fillRect(-20, -20, W + 40, H + 40);
    // fighters slide in from the sides
    var slide = 1 - ease((t - 0.1) / 0.35);
    var aX = ax - dir * W * 0.3 * slide, tX = tx + dir * W * 0.3 * slide, aPose = false;
    if (F.mode === "melee") {
      var go = ease((t - F.tA) / 0.24), back = ease((t - F.hit - 0.42) / 0.3);
      aX += dir * (Math.abs(tx - ax) - W * 0.17) * (go - back);
      aPose = t > F.tA + 0.14 && t < F.hit + 0.42;
    } else aPose = t > F.tA && t < F.hit + 0.55;
    // target reaction
    var tRed = 0, tAlpha = 1, knock = 0;
    if (tg && out.kind === "dmg") {
      if (out.miss) knock = Math.sin(clamp01((t - F.hit + 0.08) / 0.45) * Math.PI) * W * 0.06;
      else if (t > F.hit) { tRed = Math.max(0, 1 - (t - F.hit) / 0.45); knock = Math.sin(clamp01((t - F.hit) / 0.35) * Math.PI) * W * 0.025; }
      if (out.killed) tAlpha = 1 - clamp01((t - F.hit - 0.55) / 0.45);
    }
    if (tg && out.kind === "revive") tAlpha = 0.25 + 0.75 * clamp01((t - F.hit) / 0.5);
    // draw the target first when it is behind (right side is drawn second either way)
    var bA, bT;
    if (tg) bT = drawFighter(g, tg, tX + dir * knock, gy, H, F.aLeft, false, tAlpha, tRed);
    bA = drawFighter(g, a, aX, gy, H, !F.aLeft, aPose, 1, 0);
    var tBox = bT || bA, tCX = tg ? tX + dir * knock : aX, tCY = gy - tBox.h * 0.5;
    // projectile
    if (F.mode === "proj" && t > F.tA + 0.1 && t < F.hit) {
      var p = clamp01((t - F.tA - 0.1) / (F.hit - F.tA - 0.1)), px = aX + dir * bA.w * 0.3 + (tCX - aX - dir * bA.w * 0.3) * p, py = gy - bA.h * 0.55 + (tCY - gy + bA.h * 0.55) * p - Math.sin(p * Math.PI) * H * 0.05;
      if (F.fx === "arrow") {
        g.save(); g.translate(px, py); g.scale(dir, 1);
        g.strokeStyle = "#f4e6c0"; g.lineWidth = Math.max(3, H * 0.008); g.beginPath(); g.moveTo(-H * 0.09, 0); g.lineTo(H * 0.05, 0); g.stroke();
        g.fillStyle = "#e8f4ff"; g.beginPath(); g.moveTo(H * 0.075, 0); g.lineTo(H * 0.045, -H * 0.014); g.lineTo(H * 0.045, H * 0.014); g.fill(); g.restore();
        drawFx(g, "hit", px + dir * H * 0.05, py, H * 0.07, 0.7);
      } else drawFx(g, F.fx, px, py, H * (F.fx === "flame" ? 0.3 : 0.22), 1, (dir > 0) === !!LEFTY[F.fx]);
    }
    // charge-up glow on the user for 'at' and 'self' skills
    if ((F.mode === "at" || F.mode === "self") && t > F.tA && t < F.hit + 0.1) drawFx(g, "atkup", aX, gy - bA.h * 0.3, bA.h * 0.8, 0.45 * Math.sin(clamp01((t - F.tA) / (F.hit - F.tA + 0.1)) * Math.PI));
    // the hit effect
    if (t > F.hit - (F.mode === "at" ? 0.18 : 0) && t < F.hit + 0.75) {
      var e = t - F.hit, grow = 0.75 + 0.4 * ease((e + 0.18) / 0.45), fa = 1 - clamp01((e - 0.35) / 0.4);
      var ex = F.mode === "self" ? aX : tCX, ey = F.mode === "self" ? gy - bA.h * 0.45 : tCY, size = H * 0.42 * grow;
      if (F.fx === "thunder" || F.fx === "holy" || F.fx === "skyblade" || F.fx === "revive") { ey = gy - H * 0.28; size = H * 0.6 * grow; }
      if (F.fx === "bigheal" || F.fx === "darkcircle" || F.fx === "quake") ey = gy - H * 0.04;
      if (F.fx === "seal") { drawFx(g, "seal", ex, ey - H * 0.05, H * 0.36 * grow, fa, false, e * 1.5); }
      else if (F.fx !== "arrow") drawFx(g, F.fx, ex, ey, size, fa, F.mode !== "self" && dir < 0);
      if (out.kind === "dmg" && !out.miss && e > 0) drawFx(g, out.crit ? "crit" : "hit", tCX, tCY, H * (out.crit ? 0.5 : 0.22) * (0.6 + e * 1.2), 1 - clamp01(e / 0.35));
      if (out.kind === "dmg" && out.miss && e > 0) drawFx(g, "miss", tCX - dir * W * 0.03, tCY, H * 0.22, 1 - clamp01(e / 0.5));
      if (out.kind === "buff" && e > 0) drawFx(g, o.skId === "ironwall" ? "shield" : "atkup", aX, gy - bA.h * 0.4, bA.h * 1.1, fa);
    }
    // defeated: puff of smoke
    if (out.killed && t > F.hit + 0.55 && t < F.hit + 1.3) drawFx(g, "smoke", tCX, tCY, H * 0.4 * (0.8 + (t - F.hit - 0.55)), 1 - clamp01((t - F.hit - 0.9) / 0.4));
    // numbers
    if (t > F.hit && t < F.hit + 1.0) {
      var nt = t - F.hit, ny = tCY - tBox.h * 0.55 - nt * H * 0.08, nsz = H * (0.09 + 0.05 * Math.max(0, 1 - nt * 6)) * (out.crit ? 1.35 : 1);
      g.save(); g.globalAlpha = 1 - clamp01((nt - 0.7) / 0.3);
      if (out.kind === "dmg") text(g, out.miss ? "TRƯỢT" : (out.crit ? "CHÍ MẠNG " : "") + "-" + out.d, tCX, ny, out.miss ? H * 0.08 : nsz, out.miss ? "#ffffff" : out.crit ? "#ffd54a" : "#ff5a5a");
      else if (out.kind === "heal") text(g, "+" + out.h, tCX, ny, nsz, "#7dffa0");
      else if (out.kind === "revive") text(g, "HỒI SINH!", tCX, ny, H * 0.08, "#ffffff");
      else if (out.kind === "buff") text(g, out.text || "", aX, gy - bA.h - H * 0.04 - nt * H * 0.05, H * 0.08, "#ffd080");
      else if (out.kind === "tame") text(g, "THÚ VƯƠNG ẤN!", tCX, ny, H * 0.075, "#ffe680");
      g.restore();
    }
    // name plates and health bars
    var pw = Math.min(W * 0.36, H * 0.75), py0 = H * 0.09;
    var Lu = F.aLeft ? a : tg, Ru = F.aLeft ? tg : a;
    function hpOf(u) {
      if (u !== tg) return u.hp;
      var k = ease((t - F.hit - 0.05) / 0.6);
      if (out.kind === "dmg" && !out.miss) return F.hp0 + (Math.max(0, F.hp0 - out.d) - F.hp0) * k;
      if (out.kind === "heal") return Math.min(u.mhp, F.hp0 + out.h * k);
      if (out.kind === "revive") return (out.h || 0) * k;
      return F.hp0;
    }
    if (Lu) panel(g, Lu, W * 0.24, py0, pw, true, hpOf(Lu));
    if (Ru) panel(g, Ru, W * 0.76, py0, pw, false, hpOf(Ru));
    if (!Ru && Lu && F.mode === "self") { /* one fighter only */ }
    // skill name under the plates (small skills)
    if (o.sk && !F.cut && t > F.tA - 0.1 && t < F.hit + 0.6) {
      var rb = PIX.img("ui_gold"), rw = Math.min(W * 0.34, H * 0.66), rh = rb ? rw * rb.height / rb.width : H * 0.08, ra = clamp01((t - F.tA + 0.1) / 0.15) * (1 - clamp01((t - F.hit - 0.4) / 0.2));
      g.save(); g.globalAlpha = ra;
      if (rb) g.drawImage(rb, W / 2 - rw / 2, H * 0.33 - rh / 2, rw, rh);
      fitText(g, o.sk.name, W / 2, H * 0.325, rh * 0.32, rw * 0.6, "#5a2a00", "rgba(255,240,180,.9)");
      g.restore();
    }
    // the cut-in band
    if (F.cut && t > F.T0 && t < F.T0 + F.CUT) {
      var ct = t - F.T0, open = ease(ct / 0.14) * (1 - ease((ct - F.CUT + 0.16) / 0.16));
      var bh = H * 0.36 * open, bcy = H * 0.5;
      g.save();
      g.beginPath(); g.rect(-20, bcy - bh / 2, W + 40, bh); g.clip();
      var band = g.createLinearGradient(0, bcy - bh / 2, 0, bcy + bh / 2);
      band.addColorStop(0, "#1a0f2e"); band.addColorStop(0.5, "#3a1f5e"); band.addColorStop(1, "#1a0f2e");
      g.fillStyle = band; g.fillRect(-20, bcy - bh / 2, W + 40, bh);
      var sp = fxPic("speed");
      if (sp) { g.globalAlpha = 0.8; g.globalCompositeOperation = "lighter"; var sx = -((ct * W * 2.2) % W); g.drawImage(sp, sx, bcy - H * 0.18, W, H * 0.36); g.drawImage(sp, sx + W, bcy - H * 0.18, W, H * 0.36); g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; }
      var ci = F.cut, ch = H * 0.46, cw = ch * ci.width / ci.height, cx0 = (F.aLeft ? W * 0.27 : W * 0.73);
      var slideIn = 1 - ease(ct / 0.3), cxx = cx0 - dir * W * 0.4 * slideIn + dir * ct * W * 0.02;
      g.save(); g.translate(cxx, bcy); if (!F.aLeft) g.scale(-1, 1); g.drawImage(ci, -cw / 2, -ch * 0.42, cw, ch); g.restore();
      // skill name on a gold ribbon
      var rb2 = PIX.img("ui_gold"), rw2 = Math.min(W * 0.46, H * 0.9), rh2 = rb2 ? rw2 * rb2.height / rb2.width : H * 0.1, rx = F.aLeft ? W * 0.7 : W * 0.3;
      var na = clamp01((ct - 0.18) / 0.15);
      g.globalAlpha = na;
      if (rb2) g.drawImage(rb2, rx - rw2 / 2, bcy - rh2 / 2, rw2, rh2);
      fitText(g, (o.sk ? o.sk.name : "").toUpperCase(), rx, bcy - rh2 * 0.04, rh2 * 0.34 * (1 + 0.25 * (1 - na)), rw2 * 0.66, "#6a1a00", "rgba(255,245,200,.95)");
      g.restore();
    }
    g.restore();
    // shatter + flash when the scene opens
    if (t < 0.45) {
      var k2 = t / 0.45;
      g.save(); g.globalAlpha = (1 - k2) * 0.85; g.fillStyle = "#fff"; g.fillRect(0, 0, W, H); g.restore();
      drawFx(g, "glass", W / 2, H / 2, H * (0.6 + k2 * 1.6), 1 - k2);
      drawFx(g, "radial", W / 2, H / 2, Math.max(W, H) * (0.9 + k2), (1 - k2) * 0.8);
    }
    if (t >= F.end + 0.25) { var d = F.done; F = null; if (d) d(); }
  }
  return { start: start, active: active, skip: skip, draw: draw, sound: null, LOOK: LOOK };
})();
