/* Pháo Mây: hand-drawn "clay" vehicle sprites (painted once, cached) and the game's own chiptune music. */
var PA = (function () {
  "use strict";
  // ---------------------------------------------------------------- small paint helpers
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    function f(v) { return Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); }
    return "rgb(" + f(r) + "," + f(g) + "," + f(b) + ")";
  }
  function ball(c, x, y, r, col) {
    var g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, shade(col, 0.55)); g.addColorStop(0.45, col); g.addColorStop(1, shade(col, -0.45));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  function blob(c, x, y, rx, ry, col, rot) {
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(1, ry / rx);
    ball(c, 0, 0, rx, col); c.restore();
  }
  function shine(c, x, y, r) {
    c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse ? c.ellipse(x, y, r, r * 0.6, -0.5, 0, Math.PI * 2) : c.arc(x, y, r * 0.7, 0, Math.PI * 2); c.fill();
  }
  function eye(c, x, y, r) {
    ball(c, x, y, r, "#ffffff");
    c.fillStyle = "#1c1c2a"; c.beginPath(); c.arc(x + r * 0.25, y + r * 0.05, r * 0.55, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(x + r * 0.4, y - r * 0.2, r * 0.2, 0, Math.PI * 2); c.fill();
  }
  function wheel(c, x, y, r) {
    ball(c, x, y, r, "#3a3a46");
    ball(c, x, y, r * 0.5, "#c9c9d6");
    c.fillStyle = "#555"; c.beginPath(); c.arc(x, y, r * 0.18, 0, Math.PI * 2); c.fill();
  }
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function slab(c, x, y, w, h, col) {
    var g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, shade(col, 0.4)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.4));
    c.fillStyle = g; rrect(c, x, y, w, h, Math.min(w, h) * 0.35); c.fill();
  }

  // ---------------------------------------------------------------- vehicles (unit u = size/10, facing right, feet at 0,0)
  // Each returns the cannon pivot (in u) so the barrel can be drawn live at the aiming angle.
  var PAINT = {
    bo: function (c, u) {
      wheel(c, -2.4 * u, -1.3 * u, 1.3 * u); wheel(c, 2.4 * u, -1.3 * u, 1.3 * u);
      blob(c, 0, -3.3 * u, 3.7 * u, 2.2 * u, "#b06a3b");
      blob(c, 3.2 * u, -4.4 * u, 1.6 * u, 1.4 * u, "#c98552");
      blob(c, 4.2 * u, -3.9 * u, 0.8 * u, 0.6 * u, "#f0b9a0");
      c.fillStyle = "#6b3a1f"; c.beginPath(); c.arc(4.4 * u, -3.9 * u, 0.15 * u, 0, 7); c.arc(4.0 * u, -3.85 * u, 0.15 * u, 0, 7); c.fill();
      c.strokeStyle = "#fff4d6"; c.lineWidth = 0.55 * u; c.lineCap = "round";
      c.beginPath(); c.moveTo(2.6 * u, -5.5 * u); c.quadraticCurveTo(2.2 * u, -7 * u, 1.3 * u, -7.1 * u); c.stroke();
      c.beginPath(); c.moveTo(3.8 * u, -5.5 * u); c.quadraticCurveTo(4.6 * u, -6.9 * u, 5.3 * u, -6.6 * u); c.stroke();
      eye(c, 3.4 * u, -4.9 * u, 0.5 * u);
      blob(c, -1.5 * u, -5.2 * u, 1.3 * u, 0.9 * u, "#7d4a29");
      shine(c, -1.6 * u, -4.3 * u, 0.9 * u);
      return { x: -1.4 * u, y: -5.6 * u, len: 3.6 * u, w: 1.0 * u, col: "#5a5a66" };
    },
    tho: function (c, u) {
      c.strokeStyle = "#9aa3ad"; c.lineWidth = 0.45 * u;
      c.beginPath(); for (var i = 0; i < 4; i++) { c.lineTo(-1.2 * u + (i % 2) * 2.4 * u, -0.2 * u - i * 0.45 * u); } c.stroke();
      slab(c, -2.6 * u, -1.0 * u, 5.2 * u, 0.9 * u, "#6d7884");
      blob(c, 0, -3.3 * u, 3.0 * u, 2.2 * u, "#f8f3f6");
      blob(c, 0.4 * u, -2.8 * u, 1.6 * u, 1.2 * u, "#ffd6e5");
      ball(c, 2.4 * u, -5.0 * u, 1.5 * u, "#f8f3f6");
      blob(c, 1.6 * u, -7.4 * u, 0.55 * u, 1.6 * u, "#f8f3f6", -0.25); blob(c, 2.9 * u, -7.3 * u, 0.55 * u, 1.6 * u, "#f8f3f6", 0.3);
      blob(c, 1.6 * u, -7.3 * u, 0.25 * u, 1.1 * u, "#f48fb1", -0.25); blob(c, 2.9 * u, -7.2 * u, 0.25 * u, 1.1 * u, "#f48fb1", 0.3);
      eye(c, 2.9 * u, -5.3 * u, 0.5 * u);
      ball(c, 3.8 * u, -4.7 * u, 0.3 * u, "#f06292");
      shine(c, -1.0 * u, -4.4 * u, 0.9 * u);
      return { x: -1.3 * u, y: -4.4 * u, len: 3.2 * u, w: 1.1 * u, col: "#ff8f3a" };
    },
    chim: function (c, u) {
      wheel(c, -1.8 * u, -1.0 * u, 1.0 * u); wheel(c, 1.8 * u, -1.0 * u, 1.0 * u);
      slab(c, -3.2 * u, -2.6 * u, 6.4 * u, 1.6 * u, "#3f6fd8");
      blob(c, 0.2 * u, -4.4 * u, 2.4 * u, 2.1 * u, "#ffcc33");
      blob(c, -2.2 * u, -4.6 * u, 1.8 * u, 0.9 * u, "#f2a71b", -0.5);
      ball(c, 2.0 * u, -6.1 * u, 1.3 * u, "#ffcc33");
      c.fillStyle = "#ff8a1f"; c.beginPath(); c.moveTo(3.1 * u, -6.4 * u); c.lineTo(4.6 * u, -6.0 * u); c.lineTo(3.1 * u, -5.6 * u); c.fill();
      c.fillStyle = "#3f6fd8"; c.beginPath(); c.moveTo(1.4 * u, -7.2 * u); c.lineTo(1.9 * u, -8.4 * u); c.lineTo(2.4 * u, -7.3 * u); c.fill();
      eye(c, 2.4 * u, -6.4 * u, 0.5 * u);
      shine(c, -0.6 * u, -5.4 * u, 0.8 * u);
      return { x: -0.6 * u, y: -4.6 * u, len: 3.4 * u, w: 0.8 * u, col: "#3f6fd8" };
    },
    chuot: function (c, u) {
      wheel(c, -2.6 * u, -1.1 * u, 1.1 * u); wheel(c, 0, -1.1 * u, 1.1 * u); wheel(c, 2.6 * u, -1.1 * u, 1.1 * u);
      slab(c, -3.6 * u, -2.6 * u, 7.2 * u, 1.6 * u, "#c98f3a");
      blob(c, -0.6 * u, -4.0 * u, 2.8 * u, 1.9 * u, "#7a5c4a");
      ball(c, 2.4 * u, -4.4 * u, 1.5 * u, "#8b6b58");
      ball(c, 3.9 * u, -4.2 * u, 0.5 * u, "#ff8fa3");
      c.fillStyle = "#2a2a35"; rrect(c, 1.5 * u, -5.5 * u, 2.2 * u, 0.8 * u, 0.3 * u); c.fill();
      ball(c, 2.0 * u, -5.1 * u, 0.32 * u, "#9fe6ff"); ball(c, 3.1 * u, -5.1 * u, 0.32 * u, "#9fe6ff");
      ball(c, 1.4 * u, -5.9 * u, 0.5 * u, "#8b6b58");
      shine(c, -1.6 * u, -4.8 * u, 0.8 * u);
      return { x: -0.8 * u, y: -5.0 * u, len: 3.4 * u, w: 1.2 * u, col: "#d9a640", drill: 1 };
    },
    nam: function (c, u) {
      wheel(c, -2.0 * u, -0.9 * u, 0.9 * u); wheel(c, 2.0 * u, -0.9 * u, 0.9 * u);
      slab(c, -1.6 * u, -3.8 * u, 3.2 * u, 3.0 * u, "#f3e3c6");
      eye(c, -0.5 * u, -2.6 * u, 0.45 * u); eye(c, 0.9 * u, -2.6 * u, 0.45 * u);
      c.save(); c.beginPath(); c.arc(0, -3.6 * u, 3.9 * u, Math.PI, 0); c.closePath(); c.clip();
      ball(c, 0, -2.6 * u, 4.6 * u, "#e53935"); c.restore();
      c.fillStyle = "#fff6ee";
      [[-2.2, -5.2, 0.6], [0.2, -6.6, 0.75], [2.4, -5.0, 0.55], [-0.6, -4.5, 0.45]].forEach(function (d) { c.beginPath(); c.arc(d[0] * u, d[1] * u, d[2] * u, 0, 7); c.fill(); });
      return { x: 0.4 * u, y: -6.4 * u, len: 3.0 * u, w: 1.0 * u, col: "#b71c1c", triple: 1 };
    },
    rong: function (c, u) {
      blob(c, 0, -0.9 * u, 3.8 * u, 1.1 * u, "#f4fbff"); blob(c, -2.4 * u, -1.4 * u, 1.6 * u, 1.0 * u, "#ffffff"); blob(c, 2.2 * u, -1.5 * u, 1.7 * u, 1.0 * u, "#ffffff");
      blob(c, -2.0 * u, -5.0 * u, 2.2 * u, 1.0 * u, "#7fdbe6", -0.7);
      blob(c, 0, -3.3 * u, 2.8 * u, 1.8 * u, "#26c6da");
      ball(c, 2.8 * u, -5.2 * u, 1.4 * u, "#26c6da");
      blob(c, 3.9 * u, -4.8 * u, 0.8 * u, 0.55 * u, "#56d8e8");
      c.fillStyle = "#ffe082"; c.beginPath(); c.moveTo(2.2 * u, -6.4 * u); c.lineTo(2.0 * u, -7.6 * u); c.lineTo(2.8 * u, -6.5 * u); c.fill();
      eye(c, 3.1 * u, -5.6 * u, 0.5 * u);
      shine(c, -0.8 * u, -4.1 * u, 0.8 * u);
      return { x: 1.4 * u, y: -4.6 * u, len: 3.0 * u, w: 0.9 * u, col: "#0e7c8a" };
    },
    bo2: function (c, u) {
      for (var i = -1; i <= 1; i++) { c.strokeStyle = "#3b2a55"; c.lineWidth = 0.35 * u; c.beginPath(); c.moveTo(i * 1.6 * u, -1.6 * u); c.lineTo(i * 1.6 * u + 0.6 * u, 0); c.stroke(); }
      blob(c, 0, -2.6 * u, 3.6 * u, 2.0 * u, "#8e5bd6");
      c.strokeStyle = "rgba(40,20,70,.6)"; c.lineWidth = 0.3 * u; c.beginPath(); c.moveTo(-0.2 * u, -4.5 * u); c.lineTo(-0.2 * u, -0.8 * u); c.stroke();
      ball(c, 3.4 * u, -2.6 * u, 1.2 * u, "#5d3a99");
      eye(c, 3.8 * u, -3.0 * u, 0.45 * u);
      c.strokeStyle = "#5d3a99"; c.lineWidth = 0.25 * u;
      c.beginPath(); c.moveTo(3.6 * u, -3.6 * u); c.quadraticCurveTo(4.2 * u, -5.2 * u, 5.0 * u, -5.0 * u); c.stroke();
      ball(c, 5.0 * u, -5.0 * u, 0.35 * u, "#ff4dd2");
      shine(c, -1.4 * u, -3.6 * u, 1.0 * u);
      return { x: -0.4 * u, y: -4.2 * u, len: 3.8 * u, w: 0.8 * u, col: "#ff4dd2", laser: 1 };
    },
    voi: function (c, u) {
      slab(c, -3.0 * u, -2.0 * u, 1.4 * u, 2.0 * u, "#7d8a96"); slab(c, 1.6 * u, -2.0 * u, 1.4 * u, 2.0 * u, "#7d8a96");
      blob(c, -0.4 * u, -3.4 * u, 3.8 * u, 2.2 * u, "#8d9aa6");
      ball(c, 3.0 * u, -4.4 * u, 1.8 * u, "#9aa7b3");
      blob(c, 2.4 * u, -4.6 * u, 1.0 * u, 1.4 * u, "#b3bec8");
      c.strokeStyle = "#8d9aa6"; c.lineWidth = 0.8 * u; c.lineCap = "round";
      c.beginPath(); c.moveTo(4.4 * u, -4.0 * u); c.quadraticCurveTo(5.4 * u, -2.4 * u, 4.8 * u, -1.4 * u); c.stroke();
      c.strokeStyle = "#fff8e6"; c.lineWidth = 0.35 * u; c.beginPath(); c.moveTo(3.8 * u, -3.4 * u); c.lineTo(4.6 * u, -2.9 * u); c.stroke();
      eye(c, 3.6 * u, -5.0 * u, 0.45 * u);
      shine(c, -1.8 * u, -4.4 * u, 1.0 * u);
      return { x: -1.0 * u, y: -5.2 * u, len: 3.0 * u, w: 1.6 * u, col: "#4b4f57" };
    },
  };

  var cache = {};
  // A vehicle sprite of pixel size s (about the vehicle's width), facing right; flip with scale(-1,1).
  function vehicle(id, s) {
    var key = id + "|" + s;
    if (cache[key]) return cache[key];
    var u = s / 10, cv = document.createElement("canvas");
    cv.width = Math.ceil(s * 1.3); cv.height = Math.ceil(s * 1.0);
    var c = cv.getContext("2d");
    c.translate(cv.width / 2, cv.height - Math.ceil(u * 0.6));
    var piv = PAINT[id](c, u);
    var out = { cv: cv, ox: cv.width / 2, oy: cv.height - Math.ceil(u * 0.6), piv: piv };
    cache[key] = out;
    return out;
  }
  function clear() { cache = {}; }
  // The barrel, drawn every frame at the aiming angle (radians, 0 = forward, up positive).
  function barrel(c, x, y, face, ang, p) {
    c.save(); c.translate(x, y); c.scale(face, 1); c.rotate(-ang);
    var g = c.createLinearGradient(0, -p.w / 2, 0, p.w / 2);
    g.addColorStop(0, shade(p.col, 0.45)); g.addColorStop(0.5, p.col); g.addColorStop(1, shade(p.col, -0.45));
    c.fillStyle = g;
    if (p.drill) { c.beginPath(); c.moveTo(0, -p.w * 0.7); c.lineTo(p.len, 0); c.lineTo(0, p.w * 0.7); c.closePath(); c.fill(); }
    else if (p.triple) { for (var i = -1; i <= 1; i++) { c.save(); c.rotate(i * 0.22); rrect(c, 0, -p.w * 0.3, p.len * 0.9, p.w * 0.6, p.w * 0.25); c.fill(); c.restore(); } }
    else {
      rrect(c, 0, -p.w / 2, p.len, p.w, p.w * 0.35); c.fill();
      c.fillStyle = shade(p.col, -0.5); rrect(c, p.len - p.w * 0.6, -p.w * 0.62, p.w * 0.7, p.w * 1.24, p.w * 0.3); c.fill();
      if (p.laser) { c.fillStyle = "rgba(255,120,230,.8)"; c.beginPath(); c.arc(p.len, 0, p.w * 0.35, 0, 7); c.fill(); }
    }
    c.restore();
    ball(c, x, y, p.w * 0.7, shade(p.col, 0.1));
  }

  // ---------------------------------------------------------------- music: our own tunes, square lead + triangle bass + noise drums
  // Notes are MIDI numbers per eighth note, 0 = rest. Written for this game.
  var SONGS = {
    battle: { bpm: 148, lead: [
      69, 0, 72, 74, 76, 0, 74, 72, 72, 0, 69, 0, 65, 67, 69, 0, 67, 0, 72, 0, 76, 77, 79, 0, 79, 77, 76, 74, 71, 0, 74, 0,
      76, 0, 76, 79, 81, 0, 79, 76, 77, 0, 76, 74, 72, 0, 69, 72, 74, 76, 79, 0, 76, 74, 72, 0, 71, 0, 74, 0, 68, 0, 71, 74,
      74, 0, 77, 0, 81, 0, 79, 77, 79, 0, 74, 0, 71, 74, 79, 0, 76, 0, 79, 0, 84, 83, 81, 79, 81, 0, 76, 0, 72, 0, 69, 0,
      77, 79, 81, 0, 77, 0, 74, 0, 79, 81, 83, 0, 79, 0, 74, 0, 84, 0, 83, 81, 79, 0, 76, 79, 80, 0, 76, 0, 71, 0, 68, 71],
      bass: [45, 41, 48, 43, 45, 41, 48, 40, 38, 43, 48, 45, 38, 43, 48, 40] },
    menu: { bpm: 112, lead: [
      72, 0, 76, 0, 79, 0, 76, 0, 81, 0, 79, 76, 72, 0, 0, 0, 77, 0, 76, 74, 72, 0, 69, 0, 71, 0, 74, 0, 79, 0, 0, 0,
      72, 76, 79, 84, 83, 0, 79, 0, 81, 79, 76, 72, 69, 0, 72, 0, 74, 0, 77, 0, 76, 74, 72, 0, 71, 0, 67, 0, 72, 0, 0, 0],
      bass: [48, 45, 41, 43, 48, 45, 41, 43] },
  };
  var M = { song: null, step: 0, next: 0, timer: 0 };
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function hat(snd, at, vol, f, dur) {
    var c = snd.ctx, t = c.currentTime + at;
    var src = c.createBufferSource(); src.buffer = snd.noise;
    var bp = c.createBiquadFilter(); bp.type = f > 3000 ? "highpass" : "bandpass"; bp.frequency.value = f;
    var g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(snd.music); src.start(t); src.stop(t + dur + 0.02);
  }
  function kick(snd, at) {
    var c = snd.ctx, t = c.currentTime + at;
    var o = c.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    var g = c.createGain(); g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(snd.music); o.start(t); o.stop(t + 0.18);
  }
  function tick() {
    var snd = MP.snd;
    if (!M.song || !snd.ctx || snd.musicLevel === 0 || document.hidden || snd.ctx.state !== "running") { M.next = 0; return; }
    var s = SONGS[M.song], e = 60 / s.bpm / 2, now = snd.ctx.currentTime;
    if (M.next < now) M.next = now + 0.1;
    while (M.next < now + 0.5) {
      var at = M.next - now, i = M.step % s.lead.length, n = s.lead[i];
      if (n) snd.tone(snd.music, freq(n), at, e * 1.6, 0.05, "square", 0.005);
      if (n && M.song === "battle") snd.tone(snd.music, freq(n + 12), at, e * 0.9, 0.012, "triangle", 0.005);
      var bar = Math.floor(i / 8) % s.bass.length, b = s.bass[bar], pos = i % 8;
      if (pos % 2 === 0) snd.tone(snd.music, freq(pos === 4 ? b + 12 : b), at, e * 1.8, 0.13, "triangle", 0.005);
      if (M.song === "battle") {
        if (pos === 0 || pos === 4 || pos === 7) kick(snd, at);
        if (pos === 2 || pos === 6) hat(snd, at, 0.22, 1800, 0.12);
        hat(snd, at, 0.05, 7000, 0.04);
      } else if (pos === 0) hat(snd, at, 0.05, 7000, 0.05);
      M.step++; M.next += e;
    }
  }
  function music(name) {
    if (M.song === name) return;
    M.song = name; M.step = 0; M.next = 0;
    if (!M.timer) M.timer = setInterval(tick, 150);
  }
  return { vehicle: vehicle, barrel: barrel, clear: clear, ball: ball, blob: blob, shade: shade, music: music, rrect: rrect };
})();
