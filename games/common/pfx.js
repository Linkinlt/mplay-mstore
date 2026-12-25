/* Mplay: piece graphics, move animations, effects and sounds for the board games (Cờ tướng, Cờ vua).
 * The board itself is drawn by each game as before; this only adds:
 *  - picture pieces (with the old drawing as fallback while loading or when "Cổ điển" is chosen),
 *  - a move animation per piece kind (slide, jump, heavy step, dash, cannon arc),
 *  - capture bursts, check shockwave + banner, checkmate fireworks, a short board shake,
 *  - a sound of its own for every piece, for captures, check and mate (Web Audio, no files).
 * ES5 for old TV WebViews. */
var PFX = (function () {
  "use strict";
  function ls(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function lset(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }

  var P = {
    slow: 1,                                 // test hook: stretch the animations
    look: ls("pfx_look", "new") !== "old",   // picture pieces
    fx: ls("pfx_fx", "1") !== "0",           // animations and effects
  };
  var base = "", imgs = {}, redraw = null, canvas = null, audio = null, fxSet = "ct";
  var A = null, sprites = [], banner = null, shakeT = 0, shakeAmp = 0, raf = 0, selT = 0, selSq = -1;
  function now() { return (window.performance && performance.now) ? performance.now() : Date.now(); }

  P.setup = function (o) {
    base = o.base || ""; redraw = o.redraw; canvas = o.canvas; audio = o.audio; fxSet = o.fx || "ct";
    (o.files || []).forEach(function (n) {
      var im = new Image();
      im.onload = function () { im.ok = true; if (redraw) redraw(); };
      im.src = base + n + ".webp";
      imgs[n] = im;
    });
  };
  P.img = function (n) { var i = imgs[n]; return i && i.ok ? i : null; };
  P.setLook = function (v) { P.look = !!v; lset("pfx_look", v ? "new" : "old"); };
  P.setFx = function (v) { P.fx = !!v; lset("pfx_fx", v ? "1" : "0"); if (!v) P.reset(); };
  P.reset = function () { A = null; sprites = []; banner = null; shakeT = 0; if (canvas) canvas.style.transform = ""; };
  P.busy = function () { return !!(A || banner); };

  // ------------------------------------------------------------------ animation loop
  function kick() { if (!raf) raf = (window.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(tick); }
  function tick() {
    raf = 0;
    var t = now(), live = false;
    if (A && t >= A.t0 + A.dur) land();
    if (A) live = true;
    sprites = sprites.filter(function (s) { return t < s.t0 + s.dur; });
    if (sprites.length) live = true;
    if (banner && t > banner.t0 + banner.dur) banner = null;
    if (banner) live = true;
    if (canvas) {
      if (t < shakeT) {
        var k = (shakeT - t) / 160, a = shakeAmp * k;
        canvas.style.transform = "translate(" + ((Math.random() * 2 - 1) * a).toFixed(1) + "px," + ((Math.random() * 2 - 1) * a).toFixed(1) + "px)";
        live = true;
      } else if (canvas.style.transform) canvas.style.transform = "";
    }
    if (selSq >= 0 && P.fx) live = true; // the selection ring turns slowly
    if (redraw) redraw();
    if (live) kick();
  }
  P.selected = function (sq) { if (sq !== selSq) { selSq = sq; if (sq >= 0) { selT = now(); kick(); } } };

  // ------------------------------------------------------------------ moves
  // o: { from, to, piece, cap, capSq, kind, check, mate, big, cannon, promo, sounds: { move, cap, check, mate } }
  P.move = function (o) {
    if (A) land();
    var dur = { step: 190, slide: 250, dash: 220, jump: 300, heavy: 330, glide: 260, arc: 380 }[o.kind] || 240;
    if (!P.fx) dur = 0;
    dur *= P.slow;
    A = o; A.t0 = now(); A.dur = dur;
    if (o.kind === "dash" && P.fx) { A.trail = true; }
    sound(o.sounds.pre, 0);
    if (!dur) land(); else kick();
  };
  // the square whose piece is drawn by the animation, not by the board
  P.hides = function (sq) { return !!(A && sq === A.to); };
  function land() {
    var o = A; A = null;
    if (!o) return;
    var big = o.big || o.cannon;
    if (o.cap) {
      sound(o.sounds.cap, 0);
      if (P.fx) {
        burst(o.capSq, fxSet === "ct" ? "chips" : "shards", 1.5, 520, 0.6, 1.4, 1, 0);
        burst(o.capSq, "flash", 1.3, 300, 0.4, 1.3, 1, 0);
        burst(o.capSq, "smoke", 1.4, 650, 0.5, 1.5, 0.8, 120);
        if (big) shake(big ? 5 : 3, 160);
      }
    } else {
      sound(o.sounds.move, 0);
      if (P.fx) {
        if (o.kind === "heavy") { burst(o.to, fxSet === "ct" ? "dust" : "smoke", 1.5, 420, 0.6, 1.4, 0.8, 0); shake(2.5, 140); }
        else if (fxSet === "ct") burst(o.to, "dust", 1.2, 320, 0.5, 1.2, 0.55, 0);
      }
    }
    if (o.promo && P.fx) burst(o.to, "crown", 1.4, 900, 0.4, 1.3, 1, 0);
    if (o.promo) sound("promo", 0.1);
    if (o.mate) {
      sound(o.sounds.mate, 0.15);
      if (P.fx) {
        burst(o.king, "check", 1.8, 700, 0.4, 2.2, 1, 0);
        [0, 250, 500, 800].forEach(function (d, i) { burstXY([0.3 + 0.4 * (i % 2), 0.3 + 0.35 * (i >> 1)], "firework", 3.2, 900, 0.3, 1.2, 1, d); });
        showBanner(fxSet === "ct" ? "HẾT CỜ!" : "CHIẾU HẾT!", 1700);
      }
    } else if (o.check) {
      sound(o.sounds.check, 0.05);
      if (P.fx) {
        burst(o.king, "check", 1.6, 650, 0.4, 2.0, 1, 0);
        burst(o.king, "check", 1.6, 650, 0.4, 2.0, 1, 220);
        showBanner("CHIẾU!", 900);
      }
    }
    kick();
  }
  function burst(sq, name, size, dur, s0, s1, a0, delay) {
    if (sq === undefined || sq < 0) return;
    sprites.push({ sq: sq, name: name, size: size, dur: dur, s0: s0, s1: s1, a0: a0, t0: now() + (delay || 0), rot: Math.random() * 6.28 });
  }
  function burstXY(xy, name, size, dur, s0, s1, a0, delay) {
    sprites.push({ xy: xy, name: name, size: size, dur: dur, s0: s0, s1: s1, a0: a0, t0: now() + (delay || 0), rot: 0 });
  }
  function shake(amp, ms) { shakeAmp = amp; shakeT = now() + ms; }
  function showBanner(text, dur) { banner = { text: text, t0: now(), dur: dur }; }
  P.banner = function (text, dur) { if (P.fx) { showBanner(text, dur || 1200); kick(); } };

  // ------------------------------------------------------------------ drawing (called at the end of the game's draw)
  // g: canvas context in CSS pixels; pos(sq) -> [cx, cy]; cell: square size; W, H: board size in CSS px;
  // drawAt(x, y, piece, scale, lift): draws one piece centred at x, y.
  P.draw = function (g, pos, cell, W, H, drawAt) {
    var t = now();
    if (A) {
      var k = Math.min(1, (t - A.t0) / A.dur), a = pos(A.from), b = pos(A.to);
      var e = A.kind === "heavy" ? (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2) : A.kind === "dash" ? k * k * (3 - 2 * k) : 1 - Math.pow(1 - k, 3);
      var x = a[0] + (b[0] - a[0]) * e, y = a[1] + (b[1] - a[1]) * e, lift = 0, sc = 1;
      if (A.kind === "jump" || A.kind === "arc") {
        var hgt = A.kind === "arc" ? cell * 1.1 : cell * 0.55;
        lift = Math.sin(Math.PI * k) * hgt; sc = 1 + 0.14 * Math.sin(Math.PI * k);
      } else { lift = Math.sin(Math.PI * k) * cell * 0.1; sc = 1 + 0.06 * Math.sin(Math.PI * k); }
      // the captured piece waits on its square until the mover arrives
      if (A.cap) drawAt(pos(A.capSq)[0], pos(A.capSq)[1], A.cap, 1, 0);
      if (A.trail || A.kind === "arc") {
        var tr = P.img((A.kind === "arc" ? "fx_ct_fireball" : fxSet === "ct" ? "fx_ct_dust" : "fx_cv_trail"));
        if (tr && A.kind === "arc") {
          g.save(); g.globalAlpha = 0.9; g.translate(x, y - lift); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 4);
          g.drawImage(tr, -cell, -cell, cell * 2, cell * 2); g.restore();
        } else {
          g.save(); g.globalAlpha = 0.35 * (1 - k); g.lineCap = "round"; g.lineWidth = cell * 0.5;
          var gr = g.createLinearGradient(a[0], a[1], x, y);
          gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(1, fxSet === "ct" ? "rgba(255,230,170,1)" : "rgba(190,150,255,1)");
          g.strokeStyle = gr; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(x, y); g.stroke(); g.restore();
        }
      }
      drawAt(x, y - lift, A.piece, sc, lift);
    }
    // selection ring
    if (selSq >= 0 && P.fx && !A) {
      var sr = P.img("fx_" + fxSet + "_sel");
      if (sr) {
        var p = pos(selSq), s2 = cell * 1.25, pulse = 1 + 0.05 * Math.sin((t - selT) / 160);
        g.save(); g.translate(p[0], p[1]); g.rotate((t - selT) / 1400); g.globalAlpha = 0.95;
        g.drawImage(sr, -s2 / 2 * pulse, -s2 / 2 * pulse, s2 * pulse, s2 * pulse); g.restore();
      }
    }
    sprites.forEach(function (s) {
      if (t < s.t0) return;
      var im = P.img("fx_" + fxSet + "_" + s.name);
      if (!im) return;
      var k = (t - s.t0) / s.dur, p = s.xy ? [s.xy[0] * W, s.xy[1] * H] : pos(s.sq);
      var sz = cell * s.size * (s.s0 + (s.s1 - s.s0) * (1 - Math.pow(1 - k, 2)));
      g.save(); g.globalAlpha = Math.max(0, s.a0 * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4));
      g.translate(p[0], p[1]); if (s.rot) g.rotate(s.rot);
      g.drawImage(im, -sz / 2, -sz / 2, sz, sz); g.restore();
    });
    if (banner) drawBanner(g, W, H, t);
  };
  function drawBanner(g, W, H, t) {
    var k = (t - banner.t0) / banner.dur, im = P.img(fxSet === "ct" ? "b_brush" : "b_ribbon");
    // slides in from the left, holds, slides out to the right
    var x = k < 0.18 ? -W + W * easeOut(k / 0.18) : k > 0.82 ? W * easeIn((k - 0.82) / 0.18) : 0;
    var bw = W * 0.9, bh = bw * (im ? im.height / im.width : 0.3), cx = W / 2 + x, cy = H / 2;
    g.save();
    if (im) g.drawImage(im, cx - bw / 2, cy - bh / 2, bw, bh);
    else { g.fillStyle = "rgba(180,20,20,.85)"; g.fillRect(cx - bw / 2, cy - bh / 4, bw, bh / 2); }
    var fs = Math.round(bh * (fxSet === "ct" ? 0.42 : 0.36));
    g.font = "900 " + fs + "px 'Segoe UI', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    g.lineJoin = "round"; g.lineWidth = Math.max(3, fs / 7);
    g.strokeStyle = fxSet === "ct" ? "#4a0606" : "#5a3a00"; g.strokeText(banner.text, cx, cy + (fxSet === "ct" ? 0 : -bh * 0.04));
    g.fillStyle = fxSet === "ct" ? "#ffe28a" : "#fff6d0"; g.fillText(banner.text, cx, cy + (fxSet === "ct" ? 0 : -bh * 0.04));
    g.restore();
  }
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
  function easeIn(k) { return k * k * k; }

  // ------------------------------------------------------------------ sounds
  var noiseBuf = null;
  function sound(name, at) {
    if (!name || !audio) return;
    var a = audio();
    if (!a || !a.ctx || !a.out) return;
    var c = a.ctx, out = a.out;
    try {
      if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
        var len = Math.floor(c.sampleRate * 0.6); noiseBuf = c.createBuffer(1, len, c.sampleRate);
        var d = noiseBuf.getChannelData(0); for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      var T = c.currentTime + 0.01 + (at || 0);
      var fn = SFX[name]; if (fn) fn(c, out, T);
    } catch (e) { P.err = String(e); /* sound is never essential */ }
  }
  P.sound = sound;
  P.sfxNames = function () { return Object.keys(SFX); };
  function noise(c, out, t, vol, type, freq, q, dur, f2) {
    var s = c.createBufferSource(); s.buffer = noiseBuf;
    var f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur); f.Q.value = q;
    var g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + 0.02);
  }
  function osc(c, out, t, f0, f1, dur, vol, type, attack) {
    var o = c.createOscillator(); o.type = type || "sine";
    o.frequency.setValueAtTime(f0, t); if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    var g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.05);
  }
  function clack(c, out, t, vol, freq) {     // a wooden piece put down
    noise(c, out, t, vol, "bandpass", freq, 2.5, 0.09);
    osc(c, out, t, 230, 85, 0.14, vol * 0.9);
  }
  function knock(c, out, t, vol, freq) {     // a heavy stone/marble piece
    noise(c, out, t, vol * 0.8, "bandpass", freq, 3, 0.07);
    osc(c, out, t, 180, 70, 0.16, vol);
  }
  function bell(c, out, t, f, vol, dur, parts) {
    (parts || [1, 2.01, 2.76, 5.4]).forEach(function (m, i) { osc(c, out, t, f * m, f * m, dur / (1 + i * 0.6), vol / (1 + i * 1.4)); });
  }
  function clops(c, out, t) { noise(c, out, t, 3, "bandpass", 800, 4, 0.05); osc(c, out, t, 300, 120, 0.05, 0.3); noise(c, out, t + 0.09, 2.5, "bandpass", 950, 4, 0.05); osc(c, out, t + 0.09, 320, 120, 0.05, 0.25); }
  function notes(c, out, t, list, step, dur, vol, type) { list.forEach(function (f, i) { osc(c, out, t + i * step, f, f, dur, vol, type, 0.01); }); }
  var SFX = {
    // ---- Cờ tướng (wood)
    x_k: function (c, o, t) { clack(c, o, t, 0.9, 1300); bell(c, o, t + 0.02, 196, 0.22, 0.8, [1, 1.48, 2.1, 2.9]); },
    x_a: function (c, o, t) { clack(c, o, t, 0.6, 2200); osc(c, o, t + 0.02, 2093, 2093, 0.3, 0.1); osc(c, o, t + 0.07, 3136, 3136, 0.25, 0.07); },
    x_e: function (c, o, t) { osc(c, o, t, 110, 45, 0.3, 0.9); noise(c, o, t, 0.6, "lowpass", 400, 1, 0.2); clack(c, o, t, 0.5, 1000); },
    x_h_pre: function (c, o, t) { clops(c, o, t + 0.06); },
    x_h: function (c, o, t) { clack(c, o, t, 0.8, 1600); },
    x_r_pre: function (c, o, t) { noise(c, o, t, 0.9, "bandpass", 1800, 1.2, 0.2, 3200); },
    x_r: function (c, o, t) { clack(c, o, t, 1, 1700); },
    x_c: function (c, o, t) { clack(c, o, t, 0.8, 1400); osc(c, o, t, 150, 60, 0.22, 0.7); },
    x_p: function (c, o, t) { clack(c, o, t, 0.5, 2600); },
    x_cap: function (c, o, t) { clack(c, o, t, 1, 1150); noise(c, o, t, 0.5, "highpass", 3000, 1, 0.06); clack(c, o, t + 0.07, 0.75, 1900); },
    x_boom: function (c, o, t) { noise(c, o, t, 1, "lowpass", 500, 0.7, 0.55, 120); osc(c, o, t, 90, 38, 0.45, 1); clack(c, o, t + 0.02, 0.7, 1200); },
    x_check: function (c, o, t) {
      bell(c, o, t, 98, 0.5, 1.4, [1, 1.47, 2.09, 2.56, 3.4]);
      for (var i = 0; i < 7; i++) noise(c, o, t + 0.05 + i * 0.06, 0.25 + i * 0.05, "bandpass", 180, 1.5, 0.08);
    },
    x_mate: function (c, o, t) {
      bell(c, o, t, 98, 0.55, 2, [1, 1.47, 2.09, 2.56, 3.4]);
      osc(c, o, t, 120, 50, 0.4, 0.8);
      notes(c, o, t + 0.25, [523, 587, 659, 784, 880, 1047], 0.16, 0.5, 0.16, "triangle");
      bell(c, o, t + 1.25, 131, 0.45, 1.6, [1, 1.47, 2.09, 2.56, 3.4]);
    },
    // ---- Cờ vua (marble)
    c_k: function (c, o, t) { knock(c, o, t, 0.9, 900); bell(c, o, t + 0.02, 330, 0.16, 0.9); },
    c_q: function (c, o, t) { knock(c, o, t, 0.7, 1300); [1760, 2637, 3520, 2093].forEach(function (f, i) { osc(c, o, t + i * 0.04, f, f, 0.5, 0.06); }); },
    c_r_pre: function (c, o, t) { noise(c, o, t, 0.9, "bandpass", 900, 1, 0.2, 1500); },
    c_r: function (c, o, t) { knock(c, o, t, 1, 800); },
    c_b: function (c, o, t) { knock(c, o, t, 0.6, 1400); osc(c, o, t + 0.02, 1568, 1568, 0.45, 0.09); },
    c_n_pre: function (c, o, t) { clops(c, o, t + 0.06); },
    c_n: function (c, o, t) { knock(c, o, t, 0.8, 1200); },
    c_p: function (c, o, t) { knock(c, o, t, 0.45, 1800); },
    c_cap: function (c, o, t) { noise(c, o, t, 0.6, "highpass", 3500, 1, 0.06); knock(c, o, t, 0.75, 1100); osc(c, o, t, 420, 120, 0.2, 0.35); },
    c_check: function (c, o, t) {
      [[294, 0], [349, 0], [440, 0], [587, 0.14]].forEach(function (n) {
        var g = c.createBiquadFilter(); g.type = "lowpass"; g.frequency.value = 1800; g.connect(o);
        osc(c, g, t + n[1], n[0], n[0], 0.6, 0.28, "sawtooth", 0.02);
      });
    },
    promo: function (c, o, t) { notes(c, o, t, [1047, 1319, 1568, 2093], 0.08, 0.5, 0.25, "sine"); },
    c_mate: function (c, o, t) {
      var f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 2200; f.connect(o);
      notes(c, f, t, [392, 523, 659, 784], 0.13, 0.45, 0.13, "sawtooth");
      osc(c, f, t + 0.55, 523, 523, 1.2, 0.12, "sawtooth"); osc(c, f, t + 0.55, 659, 659, 1.2, 0.1, "sawtooth"); osc(c, f, t + 0.55, 784, 784, 1.2, 0.1, "sawtooth");
      [0, 0.13, 0.26, 0.55].forEach(function (d) { osc(c, o, t + d, 80, 55, 0.35, 0.6); });
    },
  };
  return P;
})();
