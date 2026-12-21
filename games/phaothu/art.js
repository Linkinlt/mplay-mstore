/* Biệt Đội Bùm: hand-drawn chibi "clay 3D" mounts (12 zodiac animals), riders and gear — all original designs.
 * Everything is painted once into small cached canvases and stamped every frame.
 * Music: the game's own tunes, rendered once into a looping sound buffer (smooth even on weak TVs). */
var PA = (function () {
  "use strict";
  var PI = Math.PI;
  // ---------------------------------------------------------------- paint helpers
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(hex, k) {
    var c = rgb(hex);
    function f(v) { return Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); }
    return "rgb(" + f(c[0]) + "," + f(c[1]) + "," + f(c[2]) + ")";
  }
  function ball(c, x, y, r, col) {
    var g = c.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.08, x, y, r * 1.02);
    g.addColorStop(0, shade(col, 0.6)); g.addColorStop(0.35, shade(col, 0.15)); g.addColorStop(0.75, col); g.addColorStop(1, shade(col, -0.42));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill();
  }
  function blob(c, x, y, rx, ry, col, rot) {
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.scale(1, ry / rx);
    ball(c, 0, 0, rx, col); c.restore();
  }
  function ell(c, x, y, rx, ry, rot) {
    c.beginPath();
    if (c.ellipse) c.ellipse(x, y, rx, ry, rot || 0, 0, PI * 2);
    else { c.save(); c.translate(x, y); c.rotate(rot || 0); c.scale(1, ry / rx); c.arc(0, 0, rx, 0, PI * 2); c.restore(); }
  }
  function shine(c, x, y, r) { c.fillStyle = "rgba(255,255,255,.5)"; ell(c, x, y, r, r * 0.55, -0.5); c.fill(); }
  function rrect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function eye(c, x, y, r) {
    c.fillStyle = "#fff"; ell(c, x, y, r * 0.95, r * 1.12); c.fill();
    var g = c.createRadialGradient(x + r * 0.1, y + r * 0.25, r * 0.1, x + r * 0.1, y + r * 0.1, r * 0.85);
    g.addColorStop(0, "#6a4632"); g.addColorStop(0.6, "#2a1a14"); g.addColorStop(1, "#120a08");
    c.fillStyle = g; ell(c, x + r * 0.12, y + r * 0.1, r * 0.78, r * 0.92); c.fill();
    c.fillStyle = "#fff"; c.beginPath(); c.arc(x + r * 0.35, y - r * 0.28, r * 0.3, 0, PI * 2); c.fill();
    c.beginPath(); c.arc(x - r * 0.1, y + r * 0.42, r * 0.14, 0, PI * 2); c.fill();
  }
  function blush(c, x, y, r) { c.fillStyle = "rgba(255,110,140,.45)"; ell(c, x, y, r, r * 0.55); c.fill(); }
  function smile(c, x, y, r) { c.strokeStyle = "#6b3a2a"; c.lineWidth = r * 0.3; c.lineCap = "round"; c.beginPath(); c.arc(x, y - r * 0.4, r, 0.3 * PI, 0.75 * PI); c.stroke(); }
  function star(c, x, y, r, col) {
    c.fillStyle = col; c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, rr = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath(); c.fill();
  }
  // a robe band with gold trim around the body (clipped to it)
  function robe(c, x, y, rx, ry, col, top, bot) {
    c.save(); ell(c, x, y, rx, ry); c.clip();
    var g = c.createLinearGradient(0, y + top, 0, y + bot);
    g.addColorStop(0, shade(col, 0.35)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.35));
    c.fillStyle = g; c.fillRect(x - rx, y + top, rx * 2, bot - top);
    c.fillStyle = "#ffd96a"; c.fillRect(x - rx, y + top, rx * 2, ry * 0.09); c.fillRect(x - rx, y + bot - ry * 0.09, rx * 2, ry * 0.09);
    c.fillStyle = "rgba(255,230,140,.75)";
    for (var i = -3; i <= 3; i++) { c.beginPath(); c.arc(x + i * rx * 0.3, y + (top + bot) / 2, ry * 0.07, 0, PI * 2); c.fill(); }
    var s = c.createLinearGradient(0, y, 0, y + ry); s.addColorStop(0, "rgba(0,0,0,0)"); s.addColorStop(1, "rgba(0,0,0,.25)");
    c.fillStyle = s; c.fillRect(x - rx, y, rx * 2, ry);
    c.restore();
  }

  // ---------------------------------------------------------------- the 12 mounts (unit u = size / 10, facing right, feet at 0,0)
  // Returns the cannon pivot { x, y, len, w, col } and seat = where the rider sits.
  function quad(c, u, L, X) {
    var B = L.body, dark = shade(B, -0.25);
    c.strokeStyle = dark; c.lineCap = "round";
    // tails (behind)
    if (X === "mouse") { c.lineWidth = 0.35 * u; c.beginPath(); c.moveTo(-3.2 * u, -2.6 * u); c.bezierCurveTo(-5.5 * u, -2.2 * u, -5.4 * u, -5.4 * u, -4.2 * u, -5.6 * u); c.stroke(); }
    else if (X === "tiger" || X === "cat") {
      c.strokeStyle = X === "tiger" ? "#ff8a1f" : shade(B, -0.08); c.lineWidth = 0.7 * u;
      c.beginPath(); c.moveTo(-3.0 * u, -3.0 * u); c.bezierCurveTo(-4.8 * u, -3.4 * u, -4.6 * u, -6.0 * u, -3.6 * u, -6.4 * u); c.stroke();
      if (X === "tiger") { c.strokeStyle = "#3a2418"; c.lineWidth = 0.25 * u; c.beginPath(); c.moveTo(-4.4 * u, -4.4 * u); c.lineTo(-3.9 * u, -4.5 * u); c.moveTo(-4.3 * u, -5.4 * u); c.lineTo(-3.8 * u, -5.3 * u); c.stroke(); }
    }
    else if (X === "horse") blob(c, -3.6 * u, -3.6 * u, 1.4 * u, 0.6 * u, "#6b3d22", 0.9);
    else if (X === "dog") { c.strokeStyle = B; c.lineWidth = 0.6 * u; c.beginPath(); c.moveTo(-3.0 * u, -3.3 * u); c.quadraticCurveTo(-4.4 * u, -4.6 * u, -3.7 * u, -5.4 * u); c.stroke(); }
    else if (X === "pig") { c.strokeStyle = shade(B, -0.15); c.lineWidth = 0.3 * u; c.beginPath(); c.arc(-3.5 * u, -3.4 * u, 0.4 * u, 0, PI * 1.6); c.stroke(); }
    else if (X === "dragon") { blob(c, -3.7 * u, -2.6 * u, 1.6 * u, 0.7 * u, B, -0.4); c.fillStyle = "#ffcf3a"; c.beginPath(); c.moveTo(-5.0 * u, -3.4 * u); c.lineTo(-5.6 * u, -2.2 * u); c.lineTo(-4.6 * u, -2.6 * u); c.fill(); }
    else if (X === "monkey") { c.lineWidth = 0.4 * u; c.beginPath(); c.moveTo(-3.0 * u, -2.8 * u); c.bezierCurveTo(-5.6 * u, -2.6 * u, -5.0 * u, -6.6 * u, -3.4 * u, -6.0 * u); c.stroke(); }
    else if (X === "ox") { c.lineWidth = 0.3 * u; c.beginPath(); c.moveTo(-3.2 * u, -3.4 * u); c.lineTo(-4.0 * u, -2.0 * u); c.stroke(); ball(c, -4.0 * u, -1.9 * u, 0.35 * u, "#3a2418"); }
    else if (X === "goat") ball(c, -3.4 * u, -4.0 * u, 0.6 * u, "#ffffff");
    // back feet, body, front feet
    ball(c, -2.3 * u, -0.6 * u, 0.75 * u, dark); ball(c, 1.2 * u, -0.6 * u, 0.75 * u, dark);
    blob(c, 0, -2.9 * u, 3.5 * u, 2.25 * u, B);
    if (X === "goat") for (var w = 0; w < 9; w++) ball(c, -2.6 * u + (w % 5) * 1.3 * u, -3.9 * u + Math.floor(w / 5) * 1.4 * u, 0.85 * u, "#ffffff");
    if (X === "tiger") { c.strokeStyle = "rgba(60,30,15,.75)"; c.lineWidth = 0.32 * u; for (var s = -2; s <= 1; s++) { c.beginPath(); c.moveTo(s * 1.1 * u, -5.0 * u); c.quadraticCurveTo(s * 1.1 * u + 0.4 * u, -4.2 * u, s * 1.1 * u, -3.6 * u); c.stroke(); } }
    if (X === "dog") blob(c, -1.4 * u, -3.8 * u, 1.0 * u, 0.7 * u, "#a8683a");
    if (X === "dragon") { c.fillStyle = "#ffcf3a"; for (var k = 0; k < 4; k++) { c.beginPath(); c.moveTo(-2.6 * u + k * 1.1 * u, -4.8 * u); c.lineTo(-2.2 * u + k * 1.1 * u, -6.0 * u); c.lineTo(-1.8 * u + k * 1.1 * u, -4.9 * u); c.fill(); } }
    robe(c, 0, -2.9 * u, 3.5 * u, 2.25 * u, L.robe, -0.6 * u, 1.0 * u);
    blob(c, 1.6 * u, -2.0 * u, 1.3 * u, 0.9 * u, L.belly);
    ball(c, -1.4 * u, -0.5 * u, 0.8 * u, B); ball(c, 2.2 * u, -0.5 * u, 0.8 * u, B);
    if (X === "horse" || X === "ox" || X === "goat") { c.fillStyle = "#4a3426"; [-1.4, 2.2].forEach(function (fx) { ell(c, fx * u, -0.05 * u, 0.7 * u, 0.25 * u); c.fill(); }); }
    // saddle
    blob(c, -0.4 * u, -5.0 * u, 1.6 * u, 0.55 * u, "#d6402f");
    c.fillStyle = "#ffd96a"; c.fillRect(-2.0 * u, -5.05 * u, 3.2 * u, 0.18 * u);
    // head with ears
    var hx = 3.1 * u, hy = -5.6 * u, hr = 2.25 * u;
    if (L.ear === "round") [[-1.2, -1.8], [1.0, -2.0]].forEach(function (e) { ball(c, hx + e[0] * u, hy + e[1] * u, 1.05 * u, B); ball(c, hx + e[0] * u, hy + e[1] * u, 0.6 * u, "#ffb7c8"); });
    if (L.ear === "pointy") [[-1.1, -0.35], [0.9, 0.3]].forEach(function (e) {
      c.fillStyle = shade(B, -0.1); c.beginPath(); c.moveTo(hx + e[0] * u - 0.8 * u, hy - 1.3 * u); c.lineTo(hx + e[0] * u + e[1] * u, hy - 3.2 * u); c.lineTo(hx + e[0] * u + 0.8 * u, hy - 1.4 * u); c.fill();
      c.fillStyle = "#ffb7c8"; c.beginPath(); c.moveTo(hx + e[0] * u - 0.4 * u, hy - 1.5 * u); c.lineTo(hx + e[0] * u + e[1] * u * 0.8, hy - 2.6 * u); c.lineTo(hx + e[0] * u + 0.4 * u, hy - 1.5 * u); c.fill();
    });
    if (L.ear === "floppy") { var ec = X === "pig" ? shade(B, -0.08) : "#a8683a"; blob(c, hx - 1.7 * u, hy - 0.4 * u, 0.7 * u, 1.3 * u, ec, 0.4); blob(c, hx + 1.6 * u, hy - 0.9 * u, 0.6 * u, 1.1 * u, ec, -0.5); }
    if (L.ear === "horn") {
      c.strokeStyle = "#fff4d6"; c.lineWidth = 0.55 * u; c.lineCap = "round";
      c.beginPath(); c.moveTo(hx - 1.2 * u, hy - 1.6 * u); c.quadraticCurveTo(hx - 2.4 * u, hy - 2.4 * u, hx - 2.0 * u, hy - 3.4 * u); c.stroke();
      c.beginPath(); c.moveTo(hx + 1.0 * u, hy - 1.8 * u); c.quadraticCurveTo(hx + 2.2 * u, hy - 2.6 * u, hx + 1.9 * u, hy - 3.5 * u); c.stroke();
      blob(c, hx - 2.0 * u, hy - 0.4 * u, 0.7 * u, 0.4 * u, B, 0.3);
    }
    if (L.ear === "dragon") { c.strokeStyle = "#ffcf3a"; c.lineWidth = 0.45 * u; c.lineCap = "round"; c.beginPath(); c.moveTo(hx - 0.8 * u, hy - 1.8 * u); c.lineTo(hx - 1.6 * u, hy - 3.4 * u); c.lineTo(hx - 2.2 * u, hy - 3.6 * u); c.moveTo(hx + 0.6 * u, hy - 2.0 * u); c.lineTo(hx + 0.9 * u, hy - 3.6 * u); c.lineTo(hx + 1.5 * u, hy - 3.9 * u); c.stroke(); }
    if (L.ear === "goat") { c.strokeStyle = "#c9a26a"; c.lineWidth = 0.5 * u; c.beginPath(); c.arc(hx - 1.4 * u, hy - 1.2 * u, 0.9 * u, PI * 0.9, PI * 2.2); c.stroke(); blob(c, hx - 2.0 * u, hy - 0.2 * u, 0.7 * u, 0.35 * u, B, 0.4); }
    if (L.ear === "monkey") { ball(c, hx - 2.0 * u, hy + 0.1 * u, 0.85 * u, B); ball(c, hx - 2.0 * u, hy + 0.1 * u, 0.5 * u, L.belly); }
    if (X === "horse") for (var m = 0; m < 5; m++) ball(c, hx - 1.4 * u - m * 0.35 * u, hy - 1.4 * u + m * 0.75 * u, 0.75 * u, "#6b3d22");
    ball(c, hx, hy, hr, B);
    if (X === "goat") for (var p = 0; p < 4; p++) ball(c, hx - 1.0 * u + p * 0.7 * u, hy - 1.9 * u + (p % 2) * 0.2 * u, 0.7 * u, "#ffffff");
    if (X === "tiger") { c.strokeStyle = "rgba(60,30,15,.75)"; c.lineWidth = 0.28 * u; c.beginPath(); c.moveTo(hx - 0.3 * u, hy - 2.1 * u); c.lineTo(hx - 0.1 * u, hy - 1.3 * u); c.moveTo(hx + 0.5 * u, hy - 2.0 * u); c.lineTo(hx + 0.4 * u, hy - 1.3 * u); c.stroke(); }
    if (X === "monkey") blob(c, hx + 0.6 * u, hy + 0.2 * u, 1.6 * u, 1.4 * u, L.belly);
    if (X === "dragon") { c.strokeStyle = "#ffcf3a"; c.lineWidth = 0.18 * u; c.beginPath(); c.moveTo(hx + 1.8 * u, hy + 0.5 * u); c.bezierCurveTo(hx + 3.0 * u, hy + 0.3 * u, hx + 3.0 * u, hy + 1.6 * u, hx + 3.6 * u, hy + 1.2 * u); c.stroke(); }
    // muzzle + face
    blob(c, hx + 1.35 * u, hy + 0.65 * u, 1.05 * u, 0.8 * u, X === "pig" ? "#ff8fb1" : L.belly);
    eye(c, hx + 0.1 * u, hy - 0.35 * u, 0.62 * u); eye(c, hx + 1.55 * u, hy - 0.4 * u, 0.55 * u);
    blush(c, hx - 0.5 * u, hy + 0.65 * u, 0.5 * u); blush(c, hx + 2.0 * u, hy + 0.6 * u, 0.4 * u);
    if (X === "pig") { c.fillStyle = "#c2557a"; ell(c, hx + 1.2 * u, hy + 0.65 * u, 0.15 * u, 0.22 * u); c.fill(); ell(c, hx + 1.65 * u, hy + 0.65 * u, 0.15 * u, 0.22 * u); c.fill(); }
    else { c.fillStyle = X === "mouse" || X === "cat" ? "#ff7fa0" : "#4a2c22"; ell(c, hx + 1.9 * u, hy + 0.35 * u, 0.28 * u, 0.2 * u); c.fill(); smile(c, hx + 1.5 * u, hy + 1.1 * u, 0.35 * u); }
    if (X === "ox") { c.strokeStyle = "#ffd23f"; c.lineWidth = 0.18 * u; c.beginPath(); c.arc(hx + 2.0 * u, hy + 0.9 * u, 0.4 * u, 0, PI * 2); c.stroke(); }
    if (X === "mouse" || X === "cat" || X === "tiger") { c.strokeStyle = "rgba(90,60,50,.7)"; c.lineWidth = 0.1 * u; for (var q = -1; q <= 1; q++) { c.beginPath(); c.moveTo(hx + 2.3 * u, hy + 0.6 * u + q * 0.15 * u); c.lineTo(hx + 3.4 * u, hy + 0.4 * u + q * 0.45 * u); c.stroke(); } }
    shine(c, hx - 0.7 * u, hy - 1.2 * u, 0.7 * u);
    shine(c, -1.2 * u, -4.2 * u, 0.9 * u);
    return { x: -2.4 * u, y: -4.4 * u, len: 3.4 * u, w: 1.05 * u, col: "#4b5162", seat: { x: -0.4 * u, y: -5.2 * u } };
  }
  function rooster(c, u, L) {
    c.strokeStyle = "#ff9f1a"; c.lineWidth = 0.35 * u; c.lineCap = "round";
    c.beginPath(); c.moveTo(-0.8 * u, -1.6 * u); c.lineTo(-1.0 * u, 0); c.lineTo(-0.3 * u, 0); c.moveTo(0.9 * u, -1.6 * u); c.lineTo(1.0 * u, 0); c.lineTo(1.7 * u, 0); c.stroke();
    [["#2e7d32", -0.6], ["#1565c0", -0.2], ["#c62828", 0.2]].forEach(function (f) { blob(c, -3.0 * u, -4.4 * u, 1.9 * u, 0.6 * u, f[0], -1.1 + f[1]); });
    ball(c, 0, -3.3 * u, 3.0 * u, L.body);
    robe(c, 0, -3.3 * u, 3.0 * u, 3.0 * u, L.robe, -0.2 * u, 1.4 * u);
    blob(c, -0.6 * u, -3.6 * u, 1.7 * u, 1.0 * u, shade(L.body, -0.12), 0.3);
    blob(c, -0.3 * u, -5.4 * u, 1.4 * u, 0.5 * u, "#d6402f"); c.fillStyle = "#ffd96a"; c.fillRect(-1.6 * u, -5.45 * u, 2.6 * u, 0.16 * u);
    var hx = 2.6 * u, hy = -5.9 * u;
    ball(c, hx - 0.6 * u, hy - 1.9 * u, 0.6 * u, "#e53935"); ball(c, hx + 0.1 * u, hy - 2.2 * u, 0.7 * u, "#e53935"); ball(c, hx + 0.8 * u, hy - 1.9 * u, 0.55 * u, "#e53935");
    ball(c, hx, hy, 1.9 * u, L.body);
    c.fillStyle = "#ff9f1a"; c.beginPath(); c.moveTo(hx + 1.5 * u, hy - 0.2 * u); c.lineTo(hx + 2.8 * u, hy + 0.2 * u); c.lineTo(hx + 1.5 * u, hy + 0.7 * u); c.fill();
    ball(c, hx + 1.5 * u, hy + 1.1 * u, 0.4 * u, "#e53935");
    eye(c, hx + 0.6 * u, hy - 0.3 * u, 0.6 * u);
    blush(c, hx - 0.3 * u, hy + 0.6 * u, 0.45 * u);
    shine(c, hx - 0.6 * u, hy - 1.0 * u, 0.6 * u); shine(c, -1.2 * u, -5.0 * u, 0.9 * u);
    return { x: -2.0 * u, y: -4.8 * u, len: 3.3 * u, w: 0.95 * u, col: "#3f6fd8", seat: { x: -0.3 * u, y: -5.6 * u } };
  }
  function snake(c, u, L) {
    var B = L.body;
    blob(c, 0, -0.9 * u, 3.7 * u, 1.05 * u, shade(B, -0.1));
    blob(c, -0.2 * u, -2.4 * u, 3.1 * u, 1.0 * u, B);
    blob(c, 0.1 * u, -3.8 * u, 2.5 * u, 0.95 * u, shade(B, 0.06));
    c.fillStyle = "rgba(255,240,150,.55)"; [[-0.9, 0.5], [-2.4, 0.45], [-3.8, 0.4]].forEach(function (b) { ell(c, 1.2 * u, b[0] * u, 1.6 * u, b[1] * u); c.fill(); });
    c.fillStyle = "rgba(30,90,30,.35)"; for (var i = 0; i < 6; i++) { c.beginPath(); c.arc(-2.6 * u + i * 0.9 * u, -2.5 * u + (i % 2) * 0.3 * u, 0.22 * u, 0, PI * 2); c.fill(); }
    blob(c, -0.2 * u, -4.6 * u, 1.5 * u, 0.5 * u, "#d6402f"); c.fillStyle = "#ffd96a"; c.fillRect(-1.6 * u, -4.65 * u, 2.8 * u, 0.16 * u);
    c.strokeStyle = B; c.lineWidth = 1.5 * u; c.lineCap = "round"; c.beginPath(); c.moveTo(2.0 * u, -3.4 * u); c.quadraticCurveTo(3.2 * u, -4.0 * u, 3.0 * u, -5.2 * u); c.stroke();
    var hx = 3.1 * u, hy = -5.9 * u;
    blob(c, 2.6 * u, -4.4 * u, 1.0 * u, 0.45 * u, L.robe, -0.4);
    ball(c, hx, hy, 1.95 * u, B);
    blob(c, hx + 1.2 * u, hy + 0.7 * u, 0.95 * u, 0.6 * u, L.belly);
    eye(c, hx + 0.1 * u, hy - 0.4 * u, 0.6 * u); eye(c, hx + 1.35 * u, hy - 0.45 * u, 0.5 * u);
    blush(c, hx - 0.5 * u, hy + 0.6 * u, 0.45 * u);
    c.strokeStyle = "#e53935"; c.lineWidth = 0.15 * u; c.beginPath(); c.moveTo(hx + 2.0 * u, hy + 0.9 * u); c.lineTo(hx + 2.8 * u, hy + 1.0 * u); c.lineTo(hx + 3.1 * u, hy + 0.7 * u); c.moveTo(hx + 2.8 * u, hy + 1.0 * u); c.lineTo(hx + 3.1 * u, hy + 1.3 * u); c.stroke();
    shine(c, hx - 0.6 * u, hy - 1.0 * u, 0.6 * u); shine(c, -1.0 * u, -4.2 * u, 0.8 * u);
    return { x: -2.2 * u, y: -4.0 * u, len: 3.3 * u, w: 1.0 * u, col: "#355e2a", seat: { x: -0.3 * u, y: -4.8 * u } };
  }
  function armorPlate(c, u, col) {
    var g = c.createLinearGradient(0, -4.2 * u, 0, -1.6 * u);
    g.addColorStop(0, shade(col, 0.55)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.4));
    c.fillStyle = g; rrect(c, -2.4 * u, -4.1 * u, 3.6 * u, 2.1 * u, 0.6 * u); c.fill();
    c.strokeStyle = shade(col, -0.5); c.lineWidth = 0.15 * u; c.stroke();
    c.fillStyle = shade(col, 0.7); [[-2.0, -3.7], [0.8, -3.7], [-2.0, -2.4], [0.8, -2.4]].forEach(function (p) { c.beginPath(); c.arc(p[0] * u, p[1] * u, 0.17 * u, 0, PI * 2); c.fill(); });
    shine(c, -1.4 * u, -3.6 * u, 0.6 * u);
  }

  // ---------------------------------------------------------------- riders (unit r, sitting, seat at 0,0, facing right)
  function hat(c, r, hx, hy, hr, H) {
    var id = H.id, col = H.col, g;
    if (id === "h_non") { g = c.createLinearGradient(0, hy - 3 * r, 0, hy - r); g.addColorStop(0, shade(col, 0.4)); g.addColorStop(1, shade(col, -0.25)); c.fillStyle = g; c.beginPath(); c.moveTo(hx - 2.9 * r, hy - 1.1 * r); c.lineTo(hx, hy - 3.4 * r); c.lineTo(hx + 2.9 * r, hy - 1.1 * r); c.closePath(); c.fill(); }
    else if (id === "h_len") { c.save(); c.beginPath(); c.arc(hx, hy - 0.4 * r, hr * 1.05, PI, 0); c.closePath(); c.clip(); ball(c, hx, hy - 0.2 * r, hr * 1.12, col); c.restore(); c.fillStyle = "#fff"; c.fillRect(hx - hr, hy - 0.75 * r, hr * 2, 0.45 * r); ball(c, hx, hy - 2.6 * r, 0.6 * r, "#ffffff"); }
    else if (id === "h_luoi") { c.save(); c.beginPath(); c.arc(hx, hy - 0.5 * r, hr * 1.02, PI, 0); c.closePath(); c.clip(); ball(c, hx, hy - 0.3 * r, hr * 1.1, col); c.restore(); blob(c, hx + 1.9 * r, hy - 0.6 * r, 1.3 * r, 0.3 * r, shade(col, -0.2)); }
    else if (id === "h_sat") { c.save(); c.beginPath(); c.arc(hx, hy - 0.3 * r, hr * 1.12, PI, 0); c.closePath(); c.clip(); ball(c, hx, hy - 0.1 * r, hr * 1.2, col); c.restore(); c.fillStyle = shade(col, -0.35); c.fillRect(hx - hr * 1.15, hy - 0.4 * r, hr * 2.3, 0.3 * r); }
    else if (id === "h_phu") {
      c.fillStyle = col; ell(c, hx, hy - 1.3 * r, 2.8 * r, 0.5 * r); c.fill();
      g = c.createLinearGradient(hx - r, 0, hx + r, 0); g.addColorStop(0, shade(col, 0.3)); g.addColorStop(1, shade(col, -0.3)); c.fillStyle = g;
      c.beginPath(); c.moveTo(hx - 1.4 * r, hy - 1.4 * r); c.quadraticCurveTo(hx - 0.2 * r, hy - 4.0 * r, hx - 1.2 * r, hy - 5.0 * r); c.quadraticCurveTo(hx + 1.0 * r, hy - 3.6 * r, hx + 1.4 * r, hy - 1.4 * r); c.fill();
      star(c, hx, hy - 2.4 * r, 0.4 * r, "#ffe066");
    }
    else if (id === "h_vm") {
      c.fillStyle = col; c.beginPath(); c.moveTo(hx - 1.5 * r, hy - 1.5 * r); c.lineTo(hx - 1.4 * r, hy - 2.9 * r); c.lineTo(hx - 0.7 * r, hy - 2.2 * r); c.lineTo(hx, hy - 3.2 * r); c.lineTo(hx + 0.7 * r, hy - 2.2 * r); c.lineTo(hx + 1.4 * r, hy - 2.9 * r); c.lineTo(hx + 1.5 * r, hy - 1.5 * r); c.closePath(); c.fill();
      ball(c, hx, hy - 2.0 * r, 0.3 * r, "#e53935"); ball(c, hx - 0.9 * r, hy - 1.9 * r, 0.2 * r, "#2f7de1"); ball(c, hx + 0.9 * r, hy - 1.9 * r, 0.2 * r, "#1fb57a");
    }
  }
  function riderPaint(c, r, R, eq) {
    var skin = "#ffe0c8", K = R.kind;
    var shirt = (eq.shirt && eq.shirt.col) || (K === "girl" ? "#ff7eb6" : K === "boy" ? "#4fc3f7" : R.col || "#7fd3ff");
    if (eq.acc && eq.acc.id === "c_canh") { blob(c, -1.7 * r, -2.9 * r, 1.8 * r, 0.75 * r, "#ffffff", -1.0); blob(c, -1.9 * r, -2.2 * r, 1.6 * r, 0.65 * r, "#f2f6ff", -0.6); }
    blob(c, 0.9 * r, -0.3 * r, 1.0 * r, 0.45 * r, "#3d4a6b");
    blob(c, 0, -1.6 * r, 1.25 * r, 1.45 * r, shirt);
    if (eq.shirt && eq.shirt.id === "s_sieu") { c.fillStyle = "#ffd23f"; c.beginPath(); c.moveTo(0.3 * r, -2.2 * r); c.lineTo(0.9 * r, -1.6 * r); c.lineTo(0.3 * r, -1.0 * r); c.lineTo(-0.3 * r, -1.6 * r); c.fill(); }
    if (eq.shirt && (eq.shirt.id === "s_hg" || eq.shirt.id === "s_dai")) { c.fillStyle = "#ffd96a"; c.fillRect(-1.2 * r, -1.0 * r, 2.4 * r, 0.22 * r); }
    if (eq.acc && eq.acc.id === "c_khan") { blob(c, 0.2 * r, -2.9 * r, 1.2 * r, 0.42 * r, eq.acc.col); blob(c, -0.7 * r, -2.3 * r, 0.3 * r, 0.8 * r, eq.acc.col, 0.3); }
    if (eq.acc && eq.acc.id === "c_bua") ball(c, 0.7 * r, -1.9 * r, 0.32 * r, "#ff3b3b");
    ball(c, 1.2 * r, -1.6 * r, 0.42 * r, skin);
    var hx = 0.25 * r, hy = -4.55 * r, hr = 2.05 * r, covered = K === "hood" || K === "robo";
    if (K === "girl") { ball(c, hx - 1.9 * r, hy + 0.3 * r, 0.8 * r, R.hair); ball(c, hx + 1.8 * r, hy + 0.5 * r, 0.75 * r, R.hair); ball(c, hx - 1.9 * r, hy - 0.4 * r, 0.3 * r, "#ff4d8d"); }
    if (K === "hood") {
      if (R.hood === "bunny") { blob(c, hx - 0.8 * r, hy - 3.0 * r, 0.6 * r, 1.6 * r, R.col, -0.2); blob(c, hx + 0.7 * r, hy - 3.1 * r, 0.6 * r, 1.6 * r, R.col, 0.25); blob(c, hx - 0.8 * r, hy - 3.0 * r, 0.28 * r, 1.1 * r, "#ff9ec4", -0.2); blob(c, hx + 0.7 * r, hy - 3.1 * r, 0.28 * r, 1.1 * r, "#ff9ec4", 0.25); }
      if (R.hood === "dino") { c.fillStyle = "#ffcf3a"; for (var d = 0; d < 4; d++) { var a = -2.4 + d * 0.45, sx = hx + Math.cos(a) * hr * 1.05, sy = hy + Math.sin(a) * hr * 1.05; c.beginPath(); c.moveTo(sx - 0.35 * r, sy + 0.1 * r); c.lineTo(sx + Math.cos(a) * 0.9 * r, sy + Math.sin(a) * 0.9 * r); c.lineTo(sx + 0.35 * r, sy + 0.2 * r); c.fill(); } }
      if (R.hood === "cat") [[-1.1, -0.4], [1.0, 0.4]].forEach(function (e) { c.fillStyle = R.col; c.beginPath(); c.moveTo(hx + e[0] * r - 0.7 * r, hy - 1.4 * r); c.lineTo(hx + e[0] * r + e[1] * r, hy - 3.1 * r); c.lineTo(hx + e[0] * r + 0.7 * r, hy - 1.5 * r); c.fill(); });
      if (R.hood === "bear") { ball(c, hx - 1.4 * r, hy - 1.6 * r, 0.7 * r, R.col); ball(c, hx + 1.4 * r, hy - 1.6 * r, 0.7 * r, R.col); }
      ball(c, hx, hy, hr * 1.12, R.col);
    }
    if (K === "cloud") for (var k = 0; k < 7; k++) { var a2 = PI + k * PI / 6; ball(c, hx + Math.cos(a2) * hr * 0.95, hy + Math.sin(a2) * hr * 0.9, 0.95 * r, R.col); }
    if (K === "robo") { c.fillStyle = "#8a96a8"; c.fillRect(hx - 0.08 * r, hy - 3.2 * r, 0.16 * r, 1.2 * r); ball(c, hx, hy - 3.3 * r, 0.35 * r, "#ff5a5a"); ball(c, hx, hy, hr * 1.12, R.col); }
    var fy = hy + (covered ? 0.3 * r : 0);
    ball(c, hx, hy + (covered ? 0.25 * r : 0), covered ? hr * 0.82 : hr, skin);
    if (K === "boy") {
      c.save(); c.beginPath(); c.arc(hx, hy, hr * 1.02, PI * 1.02, PI * 1.98); c.closePath(); c.clip(); ball(c, hx, hy - 0.5 * r, hr * 1.08, R.hair); c.restore();
      c.fillStyle = R.hair; [[-1.2, -1.6], [-0.2, -2.2], [0.9, -1.9]].forEach(function (t) { c.beginPath(); c.moveTo(hx + t[0] * r - 0.5 * r, hy - 1.3 * r); c.lineTo(hx + t[0] * r, hy + t[1] * r - 0.6 * r); c.lineTo(hx + t[0] * r + 0.6 * r, hy - 1.3 * r); c.fill(); });
    }
    if (K === "girl" || K === "star" || K === "mush") {
      c.save(); c.beginPath(); c.arc(hx, hy, hr * 1.03, PI, PI * 2); c.lineTo(hx + hr, hy - 0.2 * r); c.closePath(); c.clip(); ball(c, hx, hy - 0.6 * r, hr * 1.1, R.hair || "#7a4a2a"); c.restore();
      blob(c, hx + 1.1 * r, hy - 0.9 * r, 0.9 * r, 0.45 * r, R.hair || "#7a4a2a", 0.5);
    }
    if (K === "cloud") { ball(c, hx - 0.4 * r, hy - 1.6 * r, 1.0 * r, R.col); ball(c, hx + 0.7 * r, hy - 1.5 * r, 0.9 * r, R.col); }
    if (K === "robo") { c.fillStyle = "rgba(120,220,255,.35)"; rrect(c, hx - 0.4 * r, fy - 1.2 * r, 2.2 * r, 1.6 * r, 0.5 * r); c.fill(); }
    eye(c, hx + 0.55 * r, fy - 0.1 * r, 0.42 * r); eye(c, hx + 1.45 * r, fy - 0.12 * r, 0.36 * r);
    blush(c, hx + 0.15 * r, fy + 0.65 * r, 0.38 * r); blush(c, hx + 1.75 * r, fy + 0.6 * r, 0.3 * r);
    smile(c, hx + 1.05 * r, fy + 1.1 * r, 0.28 * r);
    if (K === "star") {
      c.fillStyle = "#ffd23f"; c.beginPath(); c.moveTo(hx - 1.2 * r, hy - 1.6 * r); c.lineTo(hx - 1.0 * r, hy - 2.6 * r); c.lineTo(hx - 0.4 * r, hy - 2.0 * r); c.lineTo(hx + 0.2 * r, hy - 2.9 * r); c.lineTo(hx + 0.8 * r, hy - 2.0 * r); c.lineTo(hx + 1.4 * r, hy - 2.6 * r); c.lineTo(hx + 1.5 * r, hy - 1.6 * r); c.closePath(); c.fill();
      star(c, hx + 0.2 * r, hy - 3.3 * r, 0.55 * r, "#fff27a");
    }
    if (K === "mush") {
      c.save(); c.beginPath(); c.arc(hx, hy - 0.9 * r, hr * 1.35, PI, 0); c.closePath(); c.clip(); ball(c, hx, hy + 0.2 * r, hr * 1.6, R.col); c.restore();
      c.fillStyle = "#fff"; [[-1.3, -2.0, 0.4], [0.3, -2.7, 0.45], [1.6, -1.8, 0.35]].forEach(function (p) { c.beginPath(); c.arc(hx + p[0] * r, hy + p[1] * r, p[2] * r, 0, PI * 2); c.fill(); });
    }
    if (eq.hat) hat(c, r, hx, hy - (covered || K === "mush" || K === "cloud" ? 0.5 * r : 0), hr, eq.hat);
    if (eq.acc && eq.acc.id === "c_kinh") { c.fillStyle = "#1d2230"; rrect(c, hx + 0.05 * r, fy - 0.5 * r, 0.95 * r, 0.65 * r, 0.25 * r); c.fill(); rrect(c, hx + 1.1 * r, fy - 0.5 * r, 0.8 * r, 0.6 * r, 0.25 * r); c.fill(); c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(hx + 0.2 * r, fy - 0.42 * r, 0.3 * r, 0.12 * r); }
    if (eq.acc && eq.acc.id === "c_halo") { c.strokeStyle = "#ffe066"; c.lineWidth = 0.3 * r; ell(c, hx, hy - 2.9 * r, 1.4 * r, 0.42 * r); c.stroke(); c.strokeStyle = "rgba(255,246,160,.4)"; c.lineWidth = 0.7 * r; c.stroke(); }
  }

  // ---------------------------------------------------------------- caches
  var cache = {}, count = 0;
  function put(key, v) { if (++count > 160) { cache = {}; count = 0; } cache[key] = v; return v; }
  function mount(vi, s, armorId) {
    var key = "m" + vi + "|" + s + "|" + (armorId || "");
    if (cache[key]) return cache[key];
    var V = PD.VEH[vi], u = s / 10, cv = document.createElement("canvas");
    cv.width = Math.ceil(s * 1.5); cv.height = Math.ceil(s * 1.0);
    var c = cv.getContext("2d"), ox = Math.round(cv.width * 0.45), oy = cv.height - Math.ceil(u * 0.4);
    c.translate(ox, oy);
    var X = V.look.extra, piv = X === "rooster" ? rooster(c, u, V.look) : X === "snake" ? snake(c, u, V.look) : quad(c, u, V.look, X);
    var A = armorId && PD.find(PD.GEAR, armorId);
    if (A) armorPlate(c, u, A.col);
    return put(key, { cv: cv, ox: ox, oy: oy, piv: piv });
  }
  function rider(eq, s) {
    eq = eq || {};
    var key = "r" + s + "|" + eq.rider + "|" + eq.hat + "|" + eq.shirt + "|" + eq.acc;
    if (cache[key]) return cache[key];
    var r = s / 10 * 0.72, cv = document.createElement("canvas");
    cv.width = Math.ceil(r * 8); cv.height = Math.ceil(r * 11);
    var c = cv.getContext("2d"), ox = Math.round(cv.width * 0.5), oy = cv.height - Math.ceil(r * 0.3);
    c.translate(ox, oy);
    var R = PD.find(PD.RIDERS, eq.rider) || PD.RIDERS[0];
    riderPaint(c, r, R, { hat: PD.find(PD.GEAR, eq.hat), shirt: PD.find(PD.GEAR, eq.shirt), acc: PD.find(PD.GEAR, eq.acc) });
    return put(key, { cv: cv, ox: ox, oy: oy });
  }
  function clear() { cache = {}; count = 0; }
  // The barrel, drawn every frame at the aiming angle (radians, 0 = forward, up positive).
  function barrel(c, x, y, face, ang, p) {
    c.save(); c.translate(x, y); c.scale(face, 1); c.rotate(-ang);
    var g = c.createLinearGradient(0, -p.w / 2, 0, p.w / 2);
    g.addColorStop(0, shade(p.col, 0.55)); g.addColorStop(0.45, p.col); g.addColorStop(1, shade(p.col, -0.5));
    c.fillStyle = g; rrect(c, 0, -p.w / 2, p.len, p.w, p.w * 0.4); c.fill();
    var g2 = c.createLinearGradient(0, -p.w * 0.65, 0, p.w * 0.65);
    g2.addColorStop(0, "#ffe9a0"); g2.addColorStop(0.5, "#ffc21a"); g2.addColorStop(1, "#b07800");
    c.fillStyle = g2; rrect(c, p.len - p.w * 0.55, -p.w * 0.65, p.w * 0.6, p.w * 1.3, p.w * 0.25); c.fill();
    c.fillRect(p.len * 0.35, -p.w / 2, p.w * 0.3, p.w);
    c.restore();
    ball(c, x, y, p.w * 0.75, "#ffc21a");
  }
  // A whole mount with its rider on any canvas (menus).
  function portrait(c, vi, eq, s, x, y, ang) {
    eq = eq || {};
    var m = mount(vi, s, eq.armor), p = m.piv;
    c.drawImage(m.cv, x - m.ox, y - m.oy);
    barrel(c, x + p.x, y + p.y, 1, ang == null ? 0.7 : ang, p);
    var rd = rider(eq, s);
    c.drawImage(rd.cv, x + p.seat.x - rd.ox, y + p.seat.y - rd.oy);
  }

  // ---------------------------------------------------------------- music: rendered once, then looped
  var SONGS = {
    battle: { bpm: 146, lead: [
      69, 0, 72, 74, 76, 0, 74, 72, 72, 0, 69, 0, 65, 67, 69, 0, 67, 0, 72, 0, 76, 77, 79, 0, 79, 77, 76, 74, 71, 0, 74, 0,
      76, 0, 76, 79, 81, 0, 79, 76, 77, 0, 76, 74, 72, 0, 69, 72, 74, 76, 79, 0, 76, 74, 72, 0, 71, 0, 74, 0, 68, 0, 71, 74,
      74, 0, 77, 0, 81, 0, 79, 77, 79, 0, 74, 0, 71, 74, 79, 0, 76, 0, 79, 0, 84, 83, 81, 79, 81, 0, 76, 0, 72, 0, 69, 0,
      77, 79, 81, 0, 77, 0, 74, 0, 79, 81, 83, 0, 79, 0, 74, 0, 84, 0, 83, 81, 79, 0, 76, 79, 80, 0, 76, 0, 71, 0, 68, 71],
      bass: [45, 41, 48, 43, 45, 41, 48, 40, 38, 43, 48, 45, 38, 43, 48, 40], drums: 1 },
    menu: { bpm: 108, lead: [
      72, 0, 76, 0, 79, 0, 76, 0, 81, 0, 79, 76, 72, 0, 0, 0, 77, 0, 76, 74, 72, 0, 69, 0, 71, 0, 74, 0, 79, 0, 0, 0,
      72, 76, 79, 84, 83, 0, 79, 0, 81, 79, 76, 72, 69, 0, 72, 0, 74, 0, 77, 0, 76, 74, 72, 0, 71, 0, 67, 0, 72, 0, 0, 0],
      bass: [48, 45, 41, 43, 48, 45, 41, 43], drums: 0 },
  };
  var MU = { want: null, playing: null, src: null, bufs: {}, busy: false, timer: 0 };
  function freq(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function renderSong(name, done) {
    var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (!OAC) { done(null); return; }
    var s = SONGS[name], e = 60 / s.bpm / 2, steps = s.lead.length, len = steps * e, sr = 22050, oc;
    try { oc = new OAC(1, Math.ceil(len * sr), sr); } catch (err) { done(null); return; }
    var out = oc.createGain(); out.gain.value = 0.9; out.connect(oc.destination);
    var lp = oc.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; lp.Q.value = 0.7; lp.connect(out);
    var nb = oc.createBuffer(1, sr / 4, sr), nd = nb.getChannelData(0);
    for (var i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    function note(t, f, dur, vol, type, dest) {
      var o = oc.createOscillator(); o.type = type; o.frequency.value = f;
      var g = oc.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.setValueAtTime(vol, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest || out); o.start(t); o.stop(Math.min(len, t + dur + 0.02));
    }
    function noise(t, vol, f, dur, hp) {
      var src = oc.createBufferSource(); src.buffer = nb;
      var flt = oc.createBiquadFilter(); flt.type = hp ? "highpass" : "bandpass"; flt.frequency.value = f;
      var g = oc.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(flt); flt.connect(g); g.connect(out); src.start(t); src.stop(Math.min(len, t + dur + 0.02));
    }
    function kick(t) {
      var o = oc.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      var g = oc.createGain(); g.gain.setValueAtTime(0.55, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(out); o.start(t); o.stop(Math.min(len, t + 0.2));
    }
    for (var k = 0; k < steps; k++) {
      var t = k * e, n = s.lead[k], pos = k % 8, b = s.bass[Math.floor(k / 8) % s.bass.length];
      if (n) { note(t, freq(n), e * 1.7, 0.09, "square", lp); note(t, freq(n - 12), e * 1.5, 0.05, "triangle"); }
      if (pos % 2 === 0) note(t, freq(pos === 4 ? b + 12 : b), e * 1.8, 0.2, "triangle");
      if (pos === 0) { note(t, freq(b + 16), e * 7, 0.025, "sine"); note(t, freq(b + 19), e * 7, 0.025, "sine"); }
      if (s.drums) {
        if (pos === 0 || pos === 4 || pos === 7) kick(t);
        if (pos === 2 || pos === 6) noise(t, 0.25, 1800, 0.12, false);
        noise(t, 0.06, 7000, 0.04, true);
      } else if (pos === 0) noise(t, 0.05, 7000, 0.06, true);
    }
    var once = false;
    function fin(buf) { if (once) return; once = true; done(buf); }
    try {
      oc.oncomplete = function (ev) { fin(ev.renderedBuffer); };
      var pr = oc.startRendering();
      if (pr && pr.then) pr.then(fin, function () { fin(null); });
    } catch (err) { fin(null); }
  }
  function musicTick() {
    var snd = MP.snd;
    if (!snd.ctx || snd.ctx.state !== "running" || MU.busy) return;
    if (MU.playing === MU.want) return;
    if (MU.src) { try { MU.src.stop(); } catch (e) { /* already stopped */ } MU.src = null; MU.playing = null; }
    if (!MU.want) return;
    var name = MU.want;
    if (MU.bufs[name] === undefined) {
      MU.busy = true;
      renderSong(name, function (buf) { MU.bufs[name] = buf; MU.busy = false; musicTick(); });
      return;
    }
    var buf = MU.bufs[name];
    if (!buf) { MU.playing = name; return; } // no offline audio here: stay quiet rather than stutter
    var src = snd.ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.connect(snd.music); src.start(snd.ctx.currentTime + 0.05);
    MU.src = src; MU.playing = name;
  }
  // Real songs made by the game's owner (snd/*.mp3), streamed with an <audio> tag so weak TVs don't have
  // to keep minutes of decoded sound in memory. If a file can't play, the code-made song above is used.
  var FILES = { menu: "snd/menu.mp3", battle: "snd/tran.mp3", win: "snd/thang.mp3" }, LVV = [0, 0.3, 0.65, 1];
  var FM = { el: {}, bad: {}, cur: null };
  function fileEl(name) {
    if (FM.bad[name] || !FILES[name] || !window.Audio) return null;
    var el = FM.el[name];
    if (!el) {
      el = new Audio(); el.preload = "auto"; el.loop = name !== "win"; el.src = FILES[name];
      el.onerror = function () { FM.bad[name] = 1; if (FM.cur === name) FM.cur = null; MU.playing = null; musicTick(); };
      if (name === "win") el.onended = function () { if (MU.want === "win") { MU.want = MU.after || "menu"; musicTick(); } };
      FM.el[name] = el;
    }
    return el;
  }
  function fileTick() {
    var want = MU.want, lv = MP.snd.musicLevel, vol = LVV[lv] * 0.5, el;
    for (var k in FM.el) if (k !== want && !FM.el[k].paused) { FM.el[k].pause(); if (k === "win") FM.el[k].currentTime = 0; }
    el = want && fileEl(want);
    if (!el) { FM.cur = null; return false; }
    FM.cur = want;
    if (MU.src) { try { MU.src.stop(); } catch (e) { /* already stopped */ } MU.src = null; MU.playing = null; }
    el.volume = Math.min(1, want === "win" ? vol * 1.3 : vol);
    if (lv === 0 || document.hidden) { if (!el.paused) el.pause(); return true; }
    if (el.paused) { var pr = el.play(); if (pr && pr.catch) pr.catch(function () { /* needs a key press first; retried next tick */ }); }
    return true;
  }
  var codeTick = musicTick;
  musicTick = function () {
    if (fileTick()) return;
    if (MU.want && !SONGS[MU.want]) { MU.want = MU.after || "menu"; if (fileTick()) return; }
    codeTick();
  };
  function music(name, after) {
    if (name === "win") MU.after = after || "menu";
    if (MU.want === "win" && name !== "win" && FM.el.win && !FM.el.win.paused && !FM.el.win.ended) { MU.after = name; return; }
    MU.want = name;
    if (!MU.timer) MU.timer = setInterval(function () { musicTick(); }, 400);
    musicTick();
  }
  // ---------------------------------------------------------------- pictures (img/*.webp), loaded in the background
  var IMG = {}, waiting = 0, onReady = [];
  function load(names) {
    names.forEach(function (n) {
      if (IMG[n]) return;
      var im = new Image(); waiting++;
      im.onload = function () { im.ok = true; done(); };
      im.onerror = function () { done(); };
      im.src = "img/" + n + ".webp";
      IMG[n] = im;
    });
    function done() { waiting--; if (waiting <= 0) { var f = onReady; onReady = []; f.forEach(function (g) { g(); }); } }
  }
  function img(n) { var im = IMG[n]; return im && im.ok ? im : null; }
  function ready(f) { if (waiting <= 0) f(); else onReady.push(f); }
  return { load: load, img: img, ready: ready, mount: mount, rider: rider, portrait: portrait, barrel: barrel, clear: clear, ball: ball, blob: blob, shade: shade,
    _fm: FM, music: music, fileOk: function (n) { return !!(window.Audio && FILES[n] && !FM.bad[n]); }, rrect: rrect, star: star, ell: ell };
})();
