/* Thú Vương Ký — art. Characters, beasts and tiles are painted once ("clay 3D": soft light, shading,
 * shine, ground shadows) into small cached pictures; the game then only stamps them. */
var ART = (function () {
  "use strict";
  var dpr = 1, CACHE = {}, N = 0;
  function setDpr(d) { if (d !== dpr) { dpr = d; CACHE = {}; N = 0; } }
  function spr(key, s, fn, pad) {
    pad = pad || 0.8;
    var k = key + "|" + s, c = CACHE[k];
    if (c) return c;
    if (N > 600) { CACHE = {}; N = 0; }
    c = document.createElement("canvas");
    var half = s * pad;
    c.width = c.height = Math.max(2, Math.ceil(half * 2 * dpr));
    c.half = half;
    var g = c.getContext("2d");
    g.scale(dpr, dpr); g.translate(half, half);
    fn(g, s);
    CACHE[k] = c; N++;
    return c;
  }
  function stamp(ctx, c, x, y, flip) {
    var h = c.half;
    if (flip) { ctx.save(); ctx.translate(Math.round(x), Math.round(y)); ctx.scale(-1, 1); ctx.drawImage(c, -h, -h, c.width / dpr, c.height / dpr); ctx.restore(); return; }
    ctx.drawImage(c, Math.round((x - h) * dpr) / dpr, Math.round((y - h) * dpr) / dpr, c.width / dpr, c.height / dpr);
  }
  // ---------------------------------------------------------------- painting helpers
  function shade(hex, f) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function m(v) { return Math.max(0, Math.min(255, Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)))); }
    return "rgb(" + m(r) + "," + m(g) + "," + m(b) + ")";
  }
  function ell(g, x, y, rx, ry, rot) {
    g.beginPath();
    if (g.ellipse) g.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832);
    else { g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(1, ry / rx); g.arc(0, 0, rx, 0, 6.2832); g.restore(); }
  }
  function ball(g, x, y, rx, ry, col, rot) {
    ry = ry || rx;
    var r = Math.max(rx, ry);
    var gr = g.createRadialGradient(x - rx * 0.35, y - ry * 0.42, r * 0.08, x, y, r * 1.05);
    gr.addColorStop(0, shade(col, 0.42)); gr.addColorStop(0.45, col); gr.addColorStop(1, shade(col, -0.4));
    g.fillStyle = gr; ell(g, x, y, rx, ry, rot); g.fill();
    g.fillStyle = "rgba(255,255,255,.28)"; ell(g, x - rx * 0.33, y - ry * 0.45, rx * 0.3, ry * 0.15, -0.5); g.fill();
  }
  function rrect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  function box(g, x, y, w, h, r, col) {
    var gr = g.createLinearGradient(x, y, x + w, y + h);
    gr.addColorStop(0, shade(col, 0.3)); gr.addColorStop(0.5, col); gr.addColorStop(1, shade(col, -0.4));
    g.fillStyle = gr; rrect(g, x, y, w, h, r); g.fill();
  }
  function blob(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); }
  function shadow(g, x, y, rx) {
    g.save(); g.translate(x, y); g.scale(1, 0.32);
    var gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, "rgba(0,0,0,.42)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  }
  function eye(g, x, y, r, look, iris, evil) {
    ball(g, x, y, r, r * 1.12, evil ? "#ffe0e0" : "#f6f6f6");
    var px = x + (look || 0) * r * 0.3, py = y + r * 0.08;
    var col = evil ? "#e01020" : iris || "#3a2414";
    var gr = g.createRadialGradient(px, py - r * 0.1, r * 0.05, px, py, r * 0.65);
    gr.addColorStop(0, shade(col, 0.35)); gr.addColorStop(0.6, col); gr.addColorStop(1, "#000");
    g.fillStyle = gr; g.beginPath(); g.arc(px, py, r * 0.62, 0, 6.2832); g.fill();
    blob(g, px - r * 0.22, py - r * 0.25, r * 0.22, "rgba(255,255,255,.95)");
    blob(g, px + r * 0.2, py + r * 0.2, r * 0.09, "rgba(255,255,255,.75)");
  }
  function blush(g, x, y, r) {
    var gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, "rgba(255,120,130,.5)"); gr.addColorStop(1, "rgba(255,120,130,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
  }
  function mouth(g, x, y, w, kind) {
    g.strokeStyle = "#5a2418"; g.lineWidth = Math.max(1, w * 0.25); g.lineCap = "round";
    g.beginPath();
    if (kind === "grr") { g.moveTo(x - w, y + w * 0.3); g.quadraticCurveTo(x, y - w * 0.4, x + w, y + w * 0.3); }
    else { g.moveTo(x - w, y); g.quadraticCurveTo(x, y + w * 0.9, x + w, y); }
    g.stroke();
  }
  function sword(g, x, y, len, col, ang) {
    g.save(); g.translate(x, y); g.rotate(ang);
    var bg = g.createLinearGradient(-len * 0.05, 0, len * 0.05, 0);
    bg.addColorStop(0, "#ffffff"); bg.addColorStop(0.5, col || "#c8d4e0"); bg.addColorStop(1, "#6a7888");
    g.fillStyle = bg; g.beginPath(); g.moveTo(-len * 0.05, 0); g.lineTo(len * 0.05, 0); g.lineTo(len * 0.04, -len); g.lineTo(0, -len * 1.08); g.lineTo(-len * 0.04, -len); g.fill();
    g.fillStyle = "#c8a040"; g.fillRect(-len * 0.16, -len * 0.02, len * 0.32, len * 0.06);
    g.fillStyle = "#5a3a20"; g.fillRect(-len * 0.035, 0, len * 0.07, len * 0.2);
    g.restore();
  }
  // ---------------------------------------------------------------- people
  // A chibi body: legs, body (clothes), arms, big head with hair; opts describe colours and extras.
  var SKIN = "#f2c9a0";
  function person(g, s, o) {
    var k = o.big || 1;
    var S = s * k;
    shadow(g, 0, s * 0.4, s * 0.3 * k);
    var by = s * 0.4; // feet line
    // cape behind
    if (o.cape) {
      var cg = g.createLinearGradient(0, by - S * 0.6, 0, by);
      cg.addColorStop(0, o.cape); cg.addColorStop(1, shade(o.cape, -0.45));
      g.fillStyle = cg; g.beginPath(); g.moveTo(-S * 0.17, by - S * 0.55); g.lineTo(S * 0.17, by - S * 0.55); g.lineTo(S * 0.26, by - S * 0.05); g.lineTo(-S * 0.26, by - S * 0.05); g.fill();
    }
    if (o.wings) {
      g.fillStyle = "#3a0a1a";
      [-1, 1].forEach(function (sd) {
        g.beginPath(); g.moveTo(sd * S * 0.1, by - S * 0.6); g.quadraticCurveTo(sd * S * 0.55, by - S * 1.05, sd * S * 0.62, by - S * 0.5);
        g.quadraticCurveTo(sd * S * 0.45, by - S * 0.55, sd * S * 0.4, by - S * 0.35); g.quadraticCurveTo(sd * S * 0.3, by - S * 0.5, sd * S * 0.1, by - S * 0.4); g.fill();
      });
    }
    // legs
    box(g, -S * 0.13, by - S * 0.22, S * 0.11, S * 0.22, S * 0.04, o.legs || "#3a3a50");
    box(g, S * 0.02, by - S * 0.22, S * 0.11, S * 0.22, S * 0.04, o.legs || "#3a3a50");
    box(g, -S * 0.15, by - S * 0.06, S * 0.14, S * 0.07, S * 0.03, o.boots || "#4a2a18");
    box(g, S * 0.01, by - S * 0.06, S * 0.14, S * 0.07, S * 0.03, o.boots || "#4a2a18");
    // body
    if (o.robe) {
      var rg = g.createLinearGradient(-S * 0.2, 0, S * 0.2, 0);
      rg.addColorStop(0, shade(o.body, 0.3)); rg.addColorStop(0.55, o.body); rg.addColorStop(1, shade(o.body, -0.4));
      g.fillStyle = rg; g.beginPath(); g.moveTo(-S * 0.14, by - S * 0.6); g.lineTo(S * 0.14, by - S * 0.6); g.lineTo(S * 0.22, by - S * 0.02); g.lineTo(-S * 0.22, by - S * 0.02); g.closePath(); g.fill();
      if (o.trim) { g.fillStyle = o.trim; g.fillRect(-S * 0.03, by - S * 0.58, S * 0.06, S * 0.55); }
    } else {
      box(g, -S * 0.17, by - S * 0.6, S * 0.34, S * 0.4, S * 0.08, o.body);
      if (o.belt) { g.fillStyle = o.belt; g.fillRect(-S * 0.17, by - S * 0.3, S * 0.34, S * 0.05); }
      if (o.trim) { g.fillStyle = o.trim; g.fillRect(-S * 0.02, by - S * 0.58, S * 0.04, S * 0.28); }
    }
    // weapon behind arm
    if (o.weapon === "staff" || o.weapon === "dstaff") {
      g.strokeStyle = "#7a4a20"; g.lineWidth = S * 0.04; g.lineCap = "round";
      g.beginPath(); g.moveTo(S * 0.26, by - S * 0.02); g.lineTo(S * 0.26, by - S * 1.0); g.stroke();
      ball(g, S * 0.26, by - S * 1.04, S * 0.07, S * 0.07, o.weapon === "dstaff" ? "#d01030" : "#ffe070");
    }
    if (o.weapon === "bow") {
      g.strokeStyle = "#7a4a20"; g.lineWidth = S * 0.035;
      g.beginPath(); g.arc(S * 0.22, by - S * 0.45, S * 0.28, -1.2, 1.2); g.stroke();
      g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1; g.beginPath(); g.moveTo(S * 0.22 + Math.cos(-1.2) * S * 0.28, by - S * 0.45 + Math.sin(-1.2) * S * 0.28); g.lineTo(S * 0.22 + Math.cos(1.2) * S * 0.28, by - S * 0.45 + Math.sin(1.2) * S * 0.28); g.stroke();
    }
    // arms
    ball(g, -S * 0.2, by - S * 0.42, S * 0.065, S * 0.12, o.sleeve || o.body);
    ball(g, S * 0.2, by - S * 0.42, S * 0.065, S * 0.12, o.sleeve || o.body);
    ball(g, -S * 0.21, by - S * 0.3, S * 0.05, S * 0.05, o.skin || SKIN);
    ball(g, S * 0.21, by - S * 0.3, S * 0.05, S * 0.05, o.skin || SKIN);
    if (o.weapon === "sword" || o.weapon === "dsword") sword(g, S * 0.23, by - S * 0.3, S * 0.5, o.weapon === "dsword" ? "#802030" : null, 0.25);
    if (o.weapon === "hammer") {
      g.strokeStyle = "#6a4020"; g.lineWidth = S * 0.045; g.lineCap = "round";
      g.beginPath(); g.moveTo(S * 0.22, by - S * 0.25); g.lineTo(S * 0.36, by - S * 0.8); g.stroke();
      box(g, S * 0.24, by - S * 0.92, S * 0.24, S * 0.16, S * 0.03, "#8a8f9a");
    }
    // head
    var hy = by - S * 0.8, hr = S * 0.24;
    if (o.hood) {
      ball(g, 0, hy - S * 0.02, hr * 1.12, hr * 1.12, o.hood);
      g.fillStyle = "#1a0a10"; ell(g, 0, hy + S * 0.03, hr * 0.78, hr * 0.7); g.fill();
      blob(g, -S * 0.07, hy + S * 0.02, S * 0.03, "#ff2a3a"); blob(g, S * 0.07, hy + S * 0.02, S * 0.03, "#ff2a3a");
    } else if (o.helmet) {
      ball(g, 0, hy, hr * 1.05, hr * 1.05, o.helmet);
      g.fillStyle = "#1a0a10"; g.fillRect(-hr * 0.7, hy - hr * 0.1, hr * 1.4, hr * 0.25);
      blob(g, -hr * 0.3, hy + hr * 0.02, S * 0.025, "#ff3040"); blob(g, hr * 0.3, hy + hr * 0.02, S * 0.025, "#ff3040");
      if (o.horns) { g.fillStyle = "#e8d8c0"; [-1, 1].forEach(function (sd) { g.beginPath(); g.moveTo(sd * hr * 0.6, hy - hr * 0.6); g.quadraticCurveTo(sd * hr * 1.4, hy - hr * 1.3, sd * hr * 0.9, hy - hr * 1.7); g.quadraticCurveTo(sd * hr * 1.0, hy - hr * 1.1, sd * hr * 0.3, hy - hr * 0.8); g.fill(); }); }
    } else {
      // hair back
      if (o.longHair) { var hg = g.createLinearGradient(0, hy - hr, 0, hy + hr * 1.6); hg.addColorStop(0, o.hair); hg.addColorStop(1, shade(o.hair, -0.4)); g.fillStyle = hg; rrect(g, -hr * 1.02, hy - hr * 0.3, hr * 2.04, hr * 1.9, hr * 0.5); g.fill(); }
      ball(g, 0, hy, hr, hr * 0.98, o.skin || SKIN);
      eye(g, -hr * 0.36, hy + hr * 0.1, hr * 0.2, 0.2, o.iris, o.evil);
      eye(g, hr * 0.36, hy + hr * 0.1, hr * 0.2, 0.2, o.iris, o.evil);
      blush(g, -hr * 0.6, hy + hr * 0.42, hr * 0.2); blush(g, hr * 0.6, hy + hr * 0.42, hr * 0.2);
      mouth(g, 0, hy + hr * 0.5, hr * 0.13, o.mouth);
      if (o.beard) { g.fillStyle = o.beard; g.beginPath(); g.moveTo(-hr * 0.7, hy + hr * 0.3); g.quadraticCurveTo(0, hy + hr * 1.6, hr * 0.7, hy + hr * 0.3); g.quadraticCurveTo(0, hy + hr * 0.9, -hr * 0.7, hy + hr * 0.3); g.fill(); }
      // hair front
      if (o.hair) {
        var hg2 = g.createLinearGradient(0, hy - hr * 1.1, 0, hy);
        hg2.addColorStop(0, shade(o.hair, 0.3)); hg2.addColorStop(1, o.hair);
        g.fillStyle = hg2;
        g.beginPath(); g.moveTo(-hr * 1.02, hy + hr * 0.1); g.quadraticCurveTo(-hr * 1.1, hy - hr * 1.15, 0, hy - hr * 1.08);
        g.quadraticCurveTo(hr * 1.1, hy - hr * 1.15, hr * 1.02, hy + hr * 0.1);
        g.lineTo(hr * 0.7, hy - hr * 0.35); g.lineTo(hr * 0.35, hy - hr * 0.15); g.lineTo(0, hy - hr * 0.42); g.lineTo(-hr * 0.4, hy - hr * 0.2); g.lineTo(-hr * 0.75, hy - hr * 0.35); g.closePath(); g.fill();
        g.fillStyle = "rgba(255,255,255,.25)"; ell(g, -hr * 0.35, hy - hr * 0.78, hr * 0.32, hr * 0.1, -0.3); g.fill();
      }
      if (o.ears) { g.fillStyle = o.skin || SKIN; [-1, 1].forEach(function (sd) { g.beginPath(); g.moveTo(sd * hr * 0.9, hy - hr * 0.05); g.lineTo(sd * hr * 1.45, hy - hr * 0.45); g.lineTo(sd * hr * 0.95, hy + hr * 0.25); g.fill(); }); }
      if (o.band) { g.fillStyle = o.band; g.fillRect(-hr * 0.95, hy - hr * 0.62, hr * 1.9, hr * 0.15); }
      if (o.crown) {
        g.fillStyle = "#ffd040"; g.beginPath(); g.moveTo(-hr * 0.55, hy - hr * 0.85); g.lineTo(-hr * 0.55, hy - hr * 1.25); g.lineTo(-hr * 0.28, hy - hr * 1.05); g.lineTo(0, hy - hr * 1.38); g.lineTo(hr * 0.28, hy - hr * 1.05); g.lineTo(hr * 0.55, hy - hr * 1.25); g.lineTo(hr * 0.55, hy - hr * 0.85); g.fill();
        blob(g, 0, hy - hr * 1.0, hr * 0.08, "#e02040");
      }
      if (o.hat) { g.fillStyle = o.hat; g.beginPath(); g.moveTo(-hr * 0.9, hy - hr * 0.6); g.lineTo(hr * 0.9, hy - hr * 0.6); g.lineTo(0, hy - hr * 2.1); g.fill(); blob(g, 0, hy - hr * 1.3, hr * 0.15, "#ff2040"); }
    }
  }
  var PEOPLE = {
    hero: function (tier) {
      return { body: ["#3a6ad0", "#2a58c0", "#2a4aa8", "#e8e8f0"][tier], trim: tier >= 2 ? "#ffd040" : null, legs: "#2a2a40", belt: "#6a4020", hair: "#6a3a1a", iris: "#2a5a9a",
        weapon: "sword", cape: [null, "#c02a2a", "#2a3aa0", "#d02a2a"][tier], crown: tier >= 3, band: tier === 1 ? "#c02a2a" : null };
    },
    priest: function (tier) { return { body: ["#f4f0e8", "#f4f0e8", "#fff8e0", "#ffffff"][tier], robe: 1, trim: ["#80a0e0", "#ffd040", "#ffd040", "#ffb020"][tier], hair: "#f08aa8", longHair: 1, iris: "#a04060", weapon: "staff", cape: tier >= 2 ? "#ffe8a0" : null, crown: tier >= 3 }; },
    tank: function (tier) { return { body: ["#8a5a30", "#7a6a5a", "#8a929e", "#b0b8c8"][tier], belt: "#3a2010", legs: "#3a2a1a", hair: "#2a2a2a", beard: "#3a2a1a", iris: "#3a2a1a", weapon: "hammer", sleeve: ["#c89a70", "#8a929e", "#a0a8b8", "#c0c8d8"][tier], crown: tier >= 3, cape: tier >= 2 ? "#5a3a20" : null }; },
    archer: function (tier) { return { body: ["#3a8a5a", "#2a7a6a", "#3a5a9a", "#2a2a5a"][tier], belt: "#c0a060", legs: "#2a3a2a", hair: "#d8dce8", longHair: 1, ears: 1, iris: "#3a9aa0", weapon: "bow", cape: tier >= 1 ? ["", "#2a6a4a", "#2a3a7a", "#c0c8ff"][tier] : null, crown: tier >= 3 }; },
    cultist: function () { return { body: "#8a1020", robe: 1, trim: "#2a0a10", hood: "#7a0a1a", weapon: "dstaff" }; },
    darkknight: function () { return { body: "#2a2a38", trim: "#a01020", legs: "#1a1a24", helmet: "#33333f", weapon: "dsword", cape: "#5a0a14" }; },
    priestboss: function () { return { body: "#4a1a5a", robe: 1, trim: "#d0a030", hair: "#c8c8d0", beard: "#d0d0d8", iris: "#d01030", evil: 1, weapon: "dstaff", cape: "#2a0a30", hat: "#3a0a4a", big: 1.15 }; },
    demon: function () { return { body: "#5a0a1a", trim: "#ff3040", legs: "#2a0a10", helmet: "#4a0a14", horns: 1, weapon: "dsword", wings: 1, cape: "#2a0008", big: 1.45 }; },
    elder: function () { return { body: "#6a5a3a", robe: 1, trim: "#c8a060", hair: "#e8e8e8", beard: "#f0f0f0", iris: "#4a3a2a", weapon: "staff" }; },
  };
  // ---------------------------------------------------------------- beasts (facing right)
  function quad(g, s, o) {
    var k = o.big || 1, S = s * k, by = s * 0.4;
    shadow(g, 0, by, S * 0.38);
    var col = o.col, legc = o.leg || shade(col, -0.2);
    // tail
    if (o.tail === "fluffy") {
      ball(g, -S * 0.36, by - S * 0.42, S * 0.16, S * 0.26, col, -0.8);
      ball(g, -S * 0.46, by - S * 0.6, S * 0.09, S * 0.1, o.tip || "#ffffff", -0.8);
    } else if (o.tail === "thin") {
      g.strokeStyle = col; g.lineWidth = S * 0.06; g.lineCap = "round"; g.beginPath(); g.moveTo(-S * 0.25, by - S * 0.35); g.quadraticCurveTo(-S * 0.45, by - S * 0.45, -S * 0.42, by - S * 0.6); g.stroke();
    } else if (o.tail === "mane") {
      var mg = g.createLinearGradient(-S * 0.5, 0, -S * 0.2, 0); mg.addColorStop(0, "#ff9ad0"); mg.addColorStop(0.5, "#a0c0ff"); mg.addColorStop(1, "#ffe080");
      g.fillStyle = mg; ell(g, -S * 0.36, by - S * 0.38, S * 0.1, S * 0.2, -0.6); g.fill();
    }
    // legs
    [[-0.18, 0], [0.14, 0], [-0.1, 0.02], [0.22, 0.02]].forEach(function (q, i) {
      box(g, S * q[0] - S * 0.05, by - S * 0.22 + S * q[1], S * 0.1, S * 0.22, S * 0.04, i < 2 ? shade(legc, -0.15) : legc);
    });
    // body
    ball(g, 0, by - S * 0.32, S * 0.3, S * 0.18, col);
    if (o.belly) { g.fillStyle = o.belly; ell(g, S * 0.05, by - S * 0.24, S * 0.2, S * 0.08); g.fill(); }
    if (o.wings) {
      g.fillStyle = shade(col, -0.25);
      g.beginPath(); g.moveTo(-S * 0.05, by - S * 0.42); g.quadraticCurveTo(-S * 0.25, by - S * 0.95, S * 0.1, by - S * 0.85); g.quadraticCurveTo(S * 0.0, by - S * 0.65, S * 0.12, by - S * 0.45); g.fill();
    }
    // head
    var hx = S * 0.28, hy = by - S * 0.5, hr = S * (o.headR || 0.17);
    if (o.ears) {
      [-1, 1].forEach(function (sd) {
        g.fillStyle = shade(col, sd < 0 ? -0.2 : 0);
        g.beginPath(); g.moveTo(hx + sd * hr * 0.55 - hr * 0.2, hy - hr * 0.6); g.lineTo(hx + sd * hr * 0.75, hy - hr * (o.ears === "big" ? 1.9 : 1.4)); g.lineTo(hx + sd * hr * 0.9 + hr * 0.2, hy - hr * 0.4); g.fill();
        if (o.ears === "big") { g.fillStyle = "#ffb0b8"; g.beginPath(); g.moveTo(hx + sd * hr * 0.6 - hr * 0.05, hy - hr * 0.6); g.lineTo(hx + sd * hr * 0.75, hy - hr * 1.6); g.lineTo(hx + sd * hr * 0.85 + hr * 0.05, hy - hr * 0.5); g.fill(); }
      });
    }
    if (o.round) { blob(g, hx - hr * 0.6, hy - hr * 0.7, hr * 0.32, shade(col, -0.1)); blob(g, hx + hr * 0.6, hy - hr * 0.7, hr * 0.32, shade(col, -0.1)); }
    ball(g, hx, hy, hr, hr * 0.92, col);
    if (o.cheeks) { g.fillStyle = o.cheeks; ell(g, hx + hr * 0.1, hy + hr * 0.35, hr * 0.75, hr * 0.45); g.fill(); }
    // snout
    ball(g, hx + hr * 0.75, hy + hr * 0.25, hr * (o.snout || 0.45), hr * 0.32, o.muzzle || shade(col, 0.25));
    blob(g, hx + hr * 1.12, hy + hr * 0.15, hr * 0.12, "#2a1a1a");
    if (o.tusk) { g.fillStyle = "#f8f0d8"; g.beginPath(); g.moveTo(hx + hr * 0.85, hy + hr * 0.4); g.lineTo(hx + hr * 1.05, hy + hr * 0.05); g.lineTo(hx + hr * 1.0, hy + hr * 0.45); g.fill(); }
    if (o.horn) {
      var hg = g.createLinearGradient(hx, hy - hr, hx + hr, hy - hr * 2.2); hg.addColorStop(0, "#ffd040"); hg.addColorStop(1, "#fff8d0");
      g.fillStyle = hg; g.beginPath(); g.moveTo(hx + hr * 0.05, hy - hr * 0.7); g.lineTo(hx + hr * 0.8, hy - hr * 2.0); g.lineTo(hx + hr * 0.4, hy - hr * 0.6); g.fill();
    }
    if (o.mane) { var m2 = g.createLinearGradient(hx - hr, hy - hr, hx - hr * 0.3, hy + hr); m2.addColorStop(0, "#ff9ad0"); m2.addColorStop(0.5, "#a0c0ff"); m2.addColorStop(1, "#ffe080"); g.fillStyle = m2; ell(g, hx - hr * 0.75, hy - hr * 0.1, hr * 0.35, hr * 0.85, 0.3); g.fill(); }
    eye(g, hx + hr * 0.25, hy - hr * 0.12, hr * 0.24, 0.5, o.iris, o.dark);
    if (o.dark) { g.strokeStyle = "#3a0010"; g.lineWidth = hr * 0.1; g.beginPath(); g.moveTo(hx, hy - hr * 0.45); g.lineTo(hx + hr * 0.45, hy - hr * 0.32); g.stroke(); }
    else blush(g, hx + hr * 0.05, hy + hr * 0.35, hr * 0.22);
    if (o.collar) { g.fillStyle = o.collar; ell(g, hx - hr * 0.5, hy + hr * 0.75, hr * 0.55, hr * 0.2, 0.4); g.fill(); blob(g, hx - hr * 0.4, hy + hr * 0.92, hr * 0.13, "#ffd040"); }
  }
  function bird(g, s, o) {
    var by = s * 0.4, col = o.col;
    shadow(g, 0, by, s * 0.25);
    var fy = by - s * 0.55; // flying
    g.fillStyle = shade(col, -0.2);
    g.beginPath(); g.moveTo(-s * 0.05, fy); g.quadraticCurveTo(-s * 0.45, fy - s * 0.35, -s * 0.55, fy - s * 0.05); g.quadraticCurveTo(-s * 0.3, fy + s * 0.02, -s * 0.05, fy + s * 0.08); g.fill();
    ball(g, 0, fy, s * 0.22, s * 0.14, col);
    g.fillStyle = shade(col, 0.1);
    g.beginPath(); g.moveTo(s * 0.0, fy - s * 0.02); g.quadraticCurveTo(s * 0.25, fy - s * 0.45, s * 0.5, fy - s * 0.35); g.quadraticCurveTo(s * 0.3, fy - s * 0.05, s * 0.05, fy + s * 0.06); g.fill();
    ball(g, s * 0.2, fy - s * 0.1, s * 0.11, s * 0.1, o.head || "#f4f4f4");
    g.fillStyle = "#ffc020"; g.beginPath(); g.moveTo(s * 0.29, fy - s * 0.12); g.lineTo(s * 0.4, fy - s * 0.07); g.lineTo(s * 0.29, fy - s * 0.04); g.fill();
    eye(g, s * 0.23, fy - s * 0.13, s * 0.035, 0.5, "#3a2010", o.dark);
    g.strokeStyle = "#c0a040"; g.lineWidth = s * 0.02; g.beginPath(); g.moveTo(-s * 0.02, fy + s * 0.12); g.lineTo(-s * 0.02, fy + s * 0.2); g.moveTo(s * 0.04, fy + s * 0.12); g.lineTo(s * 0.04, fy + s * 0.2); g.stroke();
  }
  function slime(g, s, o) {
    var by = s * 0.4;
    shadow(g, 0, by, s * 0.32);
    var gr = g.createRadialGradient(-s * 0.1, by - s * 0.35, s * 0.03, 0, by - s * 0.2, s * 0.35);
    gr.addColorStop(0, "rgba(220,255,160,.95)"); gr.addColorStop(0.5, o.col); gr.addColorStop(1, shade(o.col, -0.45));
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(-s * 0.3, by); g.quadraticCurveTo(-s * 0.32, by - s * 0.42, 0, by - s * 0.45); g.quadraticCurveTo(s * 0.32, by - s * 0.42, s * 0.3, by); g.closePath(); g.fill();
    eye(g, -s * 0.08, by - s * 0.22, s * 0.055, 0.3, "#2a4a10", o.dark);
    eye(g, s * 0.08, by - s * 0.22, s * 0.055, 0.3, "#2a4a10", o.dark);
    g.fillStyle = "rgba(255,255,255,.5)"; ell(g, -s * 0.12, by - s * 0.36, s * 0.07, s * 0.03, -0.4); g.fill();
  }
  function golem(g, s, o) {
    var by = s * 0.4;
    shadow(g, 0, by, s * 0.36);
    box(g, -s * 0.18, by - s * 0.2, s * 0.14, s * 0.2, s * 0.04, "#6a6a72");
    box(g, s * 0.04, by - s * 0.2, s * 0.14, s * 0.2, s * 0.04, "#6a6a72");
    box(g, -s * 0.28, by - s * 0.66, s * 0.56, s * 0.48, s * 0.1, "#8a8a94");
    box(g, -s * 0.42, by - s * 0.62, s * 0.14, s * 0.4, s * 0.06, "#7a7a84");
    box(g, s * 0.28, by - s * 0.62, s * 0.14, s * 0.4, s * 0.06, "#7a7a84");
    box(g, -s * 0.16, by - s * 0.86, s * 0.32, s * 0.24, s * 0.06, "#9a9aa4");
    blob(g, -s * 0.06, by - s * 0.75, s * 0.035, o.dark ? "#ff2030" : "#60e0ff");
    blob(g, s * 0.06, by - s * 0.75, s * 0.035, o.dark ? "#ff2030" : "#60e0ff");
    g.strokeStyle = "rgba(40,40,50,.5)"; g.lineWidth = s * 0.015; g.beginPath(); g.moveTo(-s * 0.1, by - s * 0.6); g.lineTo(0, by - s * 0.45); g.lineTo(-s * 0.05, by - s * 0.3); g.stroke();
    if (!o.dark) { g.fillStyle = "#5aa040"; g.beginPath(); g.arc(s * 0.12, by - s * 0.66, s * 0.06, Math.PI, 0); g.fill(); }
  }
  var BEASTS = {
    wolf: function (d) { return { col: d ? "#7a7488" : "#c8ccd8", belly: "#f0f0f4", leg: d ? "#5a5468" : "#a8acb8", tail: "fluffy", tip: "#ffffff", ears: 1, iris: "#3a6ab0", dark: d, collar: d ? null : "#2a9a7a" }; },
    bear: function (d) { return { col: d ? "#5a3a3a" : "#8a5a32", belly: "#c8a070", tail: null, round: 1, headR: 0.2, snout: 0.4, big: 1.15, iris: "#2a1a0a", dark: d, muzzle: "#c8a070" }; },
    boar: function (d) { return { col: d ? "#5a3a4a" : "#7a4a2a", belly: "#a07050", tail: "thin", ears: 1, tusk: 1, snout: 0.5, iris: "#2a1a0a", dark: d, muzzle: "#c08a70" }; },
    drake: function (d) { return { col: d ? "#7a1a3a" : "#d84020", belly: "#ffc060", tail: "thin", wings: 1, ears: 1, iris: "#e0a020", dark: d, muzzle: "#f08050" }; },
    fox: function (d) { return { col: d ? "#9a4a5a" : "#f07a3a", belly: "#fff0dc", leg: "#6a2a1a", tail: "fluffy", tip: "#ffffff", ears: "big", headR: 0.2, cheeks: "#fff0dc", iris: "#3a1a0a", dark: d, collar: d ? null : "#2a9a7a", muzzle: "#fff0dc" }; },
    unicorn: function (d) { return { col: d ? "#a090b0" : "#f8f8ff", belly: "#ffffff", leg: d ? "#8a7a9a" : "#e0e0f0", tail: "mane", horn: 1, mane: 1, ears: 1, big: 1.15, iris: "#6a4ab0", dark: d, muzzle: "#ffe8f0" }; },
  };
  // Paint any unit look into a cached sprite.
  function unitSprite(look, tier, dark, size) {
    return spr("u" + look + tier + (dark ? "d" : ""), size, function (g, s) {
      if (PEOPLE[look]) person(g, s, PEOPLE[look](tier || 0));
      else if (BEASTS[look]) quad(g, s, BEASTS[look](dark));
      else if (look === "hawk") bird(g, s, { col: dark ? "#6a5a7a" : "#9a7a5a", head: dark ? "#c0b0d0" : "#f4f4f4", dark: dark });
      else if (look === "slime") slime(g, s, { col: dark ? "#8a40a0" : "#7ac040", dark: dark });
      else if (look === "golem") golem(g, s, { dark: dark });
    }, 1.0);
  }
  // A big face for dialogue boxes.
  function portrait(look, tier, dark, size) {
    return spr("pt" + look + tier + (dark ? "d" : ""), size, function (g, s) {
      g.save(); g.translate(0, s * 0.55); g.scale(1.9, 1.9);
      if (PEOPLE[look]) person(g, s * 0.5, PEOPLE[look](tier || 0));
      else if (BEASTS[look]) { g.translate(-s * 0.1, -s * 0.05); quad(g, s * 0.5, BEASTS[look](dark)); }
      else if (look === "hawk") bird(g, s * 0.5, { col: "#9a7a5a", head: "#f4f4f4", dark: dark });
      else if (look === "slime") slime(g, s * 0.5, { col: "#7ac040", dark: dark });
      else golem(g, s * 0.5, { dark: dark });
      g.restore();
    }, 0.6);
  }
  // ---------------------------------------------------------------- tiles
  var TILECOL = { ".": "#5aa83c", ",": "#5aa83c", P: "#5aa83c", T: "#4a9634", "~": "#2a78c8", "#": "#7a7a80", "=": "#c8b080", s: "#e0c88a", b: "#2a78c8", h: "#5aa83c", L: "#e05010", r: "#9a9488" };
  function tileBase(g, ch, x, y, T, seed) {
    var col = TILECOL[ch] || "#5aa83c";
    var gr = g.createLinearGradient(x, y, x, y + T);
    gr.addColorStop(0, shade(col, 0.08)); gr.addColorStop(1, shade(col, -0.1));
    g.fillStyle = gr; g.fillRect(x, y, T, T);
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    if (ch === "." || ch === "P" || ch === "," || ch === "T" || ch === "h") {
      g.strokeStyle = "rgba(30,80,20,.35)"; g.lineWidth = 1;
      for (var i = 0; i < 6; i++) { var bx = x + rnd() * T, by = y + rnd() * T; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + (rnd() - 0.5) * 3, by - T * 0.08); g.stroke(); }
      if (ch === ",") for (i = 0; i < 4; i++) blob(g, x + T * (0.15 + rnd() * 0.7), y + T * (0.15 + rnd() * 0.7), T * 0.04, ["#ffe060", "#ff80a0", "#ffffff", "#c080ff"][i]);
    }
    if (ch === "~" || ch === "b") {
      g.strokeStyle = "rgba(255,255,255,.35)"; g.lineWidth = Math.max(1, T * 0.03);
      for (i = 0; i < 3; i++) { var wy = y + T * (0.25 + i * 0.25); g.beginPath(); g.moveTo(x + T * 0.1 + rnd() * T * 0.2, wy); g.quadraticCurveTo(x + T * 0.4, wy - T * 0.06, x + T * 0.6, wy); g.stroke(); }
    }
    if (ch === "=" || ch === "s") { for (i = 0; i < 5; i++) blob(g, x + rnd() * T, y + rnd() * T, T * 0.02, "rgba(120,90,50,.35)"); }
    if (ch === "L") {
      var lg = g.createRadialGradient(x + T / 2, y + T / 2, 0, x + T / 2, y + T / 2, T * 0.7);
      lg.addColorStop(0, "#ffd040"); lg.addColorStop(0.5, "#ff6a10"); lg.addColorStop(1, "#8a1a00");
      g.fillStyle = lg; g.fillRect(x, y, T, T);
      g.fillStyle = "rgba(60,10,0,.55)"; for (i = 0; i < 3; i++) { ell(g, x + rnd() * T, y + rnd() * T, T * 0.12, T * 0.06); g.fill(); }
    }
    if (ch === "#" || ch === "r") {
      g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(x, y + T * 0.5, T, 1); g.fillRect(x + T * 0.5, y, 1, T * 0.5);
    }
    if (ch === "b") {
      var pg = g.createLinearGradient(x, y, x + T, y); pg.addColorStop(0, "#8a5a30"); pg.addColorStop(1, "#b07a40");
      g.fillStyle = pg; g.fillRect(x, y + T * 0.15, T, T * 0.7);
      g.fillStyle = "rgba(60,30,10,.5)"; for (i = 1; i < 5; i++) g.fillRect(x + i * T / 5, y + T * 0.15, 1.5, T * 0.7);
    }
  }
  // Standing things on tiles: trees, rocks, houses, pillars.
  function propSprite(ch, T) {
    return spr("prop" + ch, T, function (g, s) {
      var by = s * 0.42;
      if (ch === "T") {
        shadow(g, 0, by, s * 0.38);
        g.fillStyle = "#6a4020"; g.fillRect(-s * 0.06, by - s * 0.35, s * 0.12, s * 0.35);
        ball(g, 0, by - s * 0.55, s * 0.36, s * 0.3, "#3a8a2a");
        ball(g, -s * 0.18, by - s * 0.45, s * 0.22, s * 0.2, "#348026");
        ball(g, s * 0.2, by - s * 0.48, s * 0.22, s * 0.2, "#409a30");
        ball(g, 0, by - s * 0.78, s * 0.22, s * 0.18, "#4aa838");
      } else if (ch === "#") {
        shadow(g, 0, by, s * 0.48);
        ball(g, -s * 0.12, by - s * 0.25, s * 0.32, s * 0.3, "#8a8a92");
        ball(g, s * 0.2, by - s * 0.18, s * 0.25, s * 0.22, "#7a7a84");
        ball(g, s * 0.02, by - s * 0.45, s * 0.22, s * 0.2, "#9a9aa2");
      } else if (ch === "h") {
        shadow(g, 0, by, s * 0.5);
        box(g, -s * 0.38, by - s * 0.5, s * 0.76, s * 0.5, s * 0.03, "#e8d8b8");
        g.fillStyle = "#6a3a1a"; g.fillRect(-s * 0.08, by - s * 0.28, s * 0.16, s * 0.28);
        g.fillStyle = "#80c0e8"; g.fillRect(-s * 0.3, by - s * 0.4, s * 0.14, s * 0.12); g.fillRect(s * 0.16, by - s * 0.4, s * 0.14, s * 0.12);
        var rg = g.createLinearGradient(0, by - s * 0.95, 0, by - s * 0.45); rg.addColorStop(0, "#e05a3a"); rg.addColorStop(1, "#902a1a");
        g.fillStyle = rg; g.beginPath(); g.moveTo(-s * 0.48, by - s * 0.46); g.lineTo(0, by - s * 0.95); g.lineTo(s * 0.48, by - s * 0.46); g.fill();
      } else if (ch === "r") {
        shadow(g, 0, by, s * 0.3);
        box(g, -s * 0.16, by - s * 0.75, s * 0.32, s * 0.75, s * 0.04, "#c8c0b0");
        g.fillStyle = "rgba(80,70,60,.4)"; for (var i = 1; i < 4; i++) g.fillRect(-s * 0.16, by - s * 0.75 + i * s * 0.19, s * 0.32, 1.5);
        g.fillStyle = "#4a8a30"; g.beginPath(); g.arc(-s * 0.12, by - s * 0.3, s * 0.08, 0, 6.28); g.fill();
        g.fillStyle = "#9a9488"; g.beginPath(); g.moveTo(-s * 0.2, by - s * 0.75); g.lineTo(s * 0.2, by - s * 0.75); g.lineTo(s * 0.1, by - s * 0.9); g.lineTo(-s * 0.05, by - s * 0.82); g.fill();
      }
    }, 0.75);
  }
  return { setDpr: setDpr, spr: spr, stamp: stamp, unitSprite: unitSprite, portrait: portrait, tileBase: tileBase, propSprite: propSprite,
    ball: ball, blob: blob, shade: shade, shadow: shadow, rrect: rrect };
})();
