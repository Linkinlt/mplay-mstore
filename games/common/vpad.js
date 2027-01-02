/* Mplay virtual gamepad for phones, drawn like the emulator's pad: a big round D-pad on the left
 * (touch anywhere on the disc, slide the thumb to change direction) and a round cluster of big
 * buttons on the right (slide between buttons without lifting). ES5, no libraries.
 *
 *   var pad = VPad.create(rootDiv, {
 *     dirs: 4 | 8,                                  // 4 = one direction at a time, 8 = diagonals too
 *     onDir: function (d) { d.u, d.d, d.l, d.r },   // called when the held direction changes
 *     buttons: [{ id, label, pos: "t"|"l"|"r"|"b", onDown, onUp }],
 *     size: 0.33,                                   // cluster button size, as a part of the cluster
 *     small:   [{ id, label, onDown }],
 *     onTouch: function () {}                        // any touch on the pad (optional)
 *   });
 *   pad.layout({ dpad: [cx, cy, D], cluster: [cx, cy, D], small: { id: [cx, cy, d] } });  // px inside rootDiv
 *   pad.label(id, html); pad.reset();
 */
var VPad = (function () {
  "use strict";
  var CSS =
    ".vpad .vp-base,.vpad .vp-ring{position:absolute;border-radius:50%;background:rgba(28,28,28,.55);pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}" +
    ".vpad .vp-btn{position:absolute;border-radius:50%;background:rgba(150,150,150,.85);color:#3a3a3a;font-weight:800;text-align:center;overflow:hidden;white-space:nowrap;-webkit-user-select:none;user-select:none;pointer-events:none}" +
    ".vpad .vp-btn.on{background:rgba(255,206,70,.95);color:#5a3a00}" +
    ".vpad .vp-chev{position:absolute;left:50%;top:50%;border-style:solid;border-color:#444;border-width:0}" +
    ".vpad .vp-dot{position:absolute;border-radius:50%;background:rgba(75,75,75,.9);pointer-events:none}" +
    ".vpad .vp-dot.on{background:rgba(255,206,70,.8)}";
  function css() {
    if (document.getElementById("vpadCss")) return;
    var s = document.createElement("style"); s.id = "vpadCss"; s.textContent = CSS; document.head.appendChild(s);
  }
  function el(cls, parent) { var d = document.createElement("div"); d.className = cls; parent.appendChild(d); return d; }
  function on(e, v) { if (v) e.classList.add("on"); else e.classList.remove("on"); }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* no vibration */ } }
  // where each cluster button sits, as a part of the cluster's diameter from its centre
  var SPOT = { t: [0, -0.3], b: [0, 0.3], l: [-0.3, 0], r: [0.3, 0], tr: [0.19, -0.19], bl: [-0.19, 0.19] };
  var DOT = { ul: [-1, -1], ur: [1, -1], dl: [-1, 1], dr: [1, 1] };

  function create(root, cfg) {
    css();
    root.classList.add("vpad");
    root.innerHTML = "";
    var P = { ptr: {}, dir: { u: false, d: false, l: false, r: false } };
    var dirs = cfg.dirs === 8 ? 8 : 4;
    // D-pad
    var dBase = el("vp-base", root), dBtn = {}, dDot = {};
    if (dirs === 8) Object.keys(DOT).forEach(function (k) { dDot[k] = el("vp-dot", dBase); });
    ["u", "l", "r", "d"].forEach(function (k) { dBtn[k] = el("vp-btn", dBase); dBtn[k].chev = el("vp-chev", dBtn[k]); });
    // action cluster
    var cBase = el("vp-base", root), acts = (cfg.buttons || []).map(function (o) {
      var b = el("vp-btn", cBase); b.innerHTML = o.label; return { o: o, el: b, n: 0 };
    });
    // small round buttons
    var smalls = (cfg.small || []).map(function (o) {
      var r = el("vp-ring", root), b = el("vp-btn", r); b.innerHTML = o.label; return { o: o, ring: r, el: b };
    });
    var G = { d: null, c: null, s: {} };

    P.layout = function (L) {
      if (L.dpad) {
        var D = L.dpad[2], bs = D * 0.32;
        G.d = { x: L.dpad[0], y: L.dpad[1], r: D / 2 };
        box(dBase, L.dpad[0] - D / 2, L.dpad[1] - D / 2, D);
        var off = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }, rot = { u: 45, r: 135, d: 225, l: 315 };
        Object.keys(dBtn).forEach(function (k) {
          var b = dBtn[k]; box(b, D / 2 + off[k][0] * D * 0.295 - bs / 2, D / 2 + off[k][1] * D * 0.295 - bs / 2, bs);
          var cw = Math.round(bs * 0.2), bw = Math.max(2, Math.round(bs * 0.045));
          b.chev.style.width = b.chev.style.height = cw + "px";
          b.chev.style.borderLeftWidth = b.chev.style.borderTopWidth = bw + "px";
          b.chev.style.margin = (-cw / 2 + (k === "u" ? cw * 0.2 : k === "d" ? -cw * 0.2 : 0)) + "px 0 0 " + (-cw / 2 + (k === "l" ? cw * 0.2 : k === "r" ? -cw * 0.2 : 0)) + "px";
          b.chev.style.webkitTransform = b.chev.style.transform = "rotate(" + rot[k] + "deg)";
        });
        Object.keys(dDot).forEach(function (k) {
          var ds = D * 0.1; box(dDot[k], D / 2 + DOT[k][0] * D * 0.265 - ds / 2, D / 2 + DOT[k][1] * D * 0.265 - ds / 2, ds);
        });
      }
      if (L.cluster) {
        var C = L.cluster[2], ab = C * (cfg.size || 0.33);
        G.c = { x: L.cluster[0], y: L.cluster[1], r: C / 2, b: ab / 2 };
        box(cBase, L.cluster[0] - C / 2, L.cluster[1] - C / 2, C);
        acts.forEach(function (a) {
          var s = SPOT[a.o.pos] || SPOT.r;
          a.cx = L.cluster[0] + s[0] * C; a.cy = L.cluster[1] + s[1] * C;
          box(a.el, C / 2 + s[0] * C - ab / 2, C / 2 + s[1] * C - ab / 2, ab);
          var long = String(a.el.textContent).length;
          a.el.style.fontSize = Math.round(ab * (long > 2 ? 0.27 : long > 1 ? 0.36 : 0.48)) + "px";
        });
      }
      smalls.forEach(function (s) {
        var g = L.small && L.small[s.o.id]; if (!g) { s.ring.style.display = "none"; return; }
        s.ring.style.display = ""; G.s[s.o.id] = { x: g[0], y: g[1], r: g[2] / 2 };
        box(s.ring, g[0] - g[2] / 2, g[1] - g[2] / 2, g[2]);
        var ib = g[2] * 0.72; box(s.el, (g[2] - ib) / 2, (g[2] - ib) / 2, ib);
        s.el.style.fontSize = Math.round(ib * (String(s.el.textContent).length > 1 ? 0.34 : 0.46)) + "px";
      });
    };
    function box(e, x, y, d) {
      e.style.left = Math.round(x) + "px"; e.style.top = Math.round(y) + "px";
      e.style.width = e.style.height = Math.round(d) + "px"; e.style.lineHeight = Math.round(d) + "px";
    }
    P.label = function (id, html) {
      acts.concat(smalls).forEach(function (a) { if (a.o.id === id) a.el.innerHTML = html; });
    };

    // ---- touch handling
    function local(X, Y) {
      if (/(^| )rot( |$)/.test(document.documentElement.className)) {
        // the page is turned 90° (phone held upright, game shown sideways)
        var ox = 0, oy = 0, n = root;
        while (n && n !== document.body) { ox += n.offsetLeft; oy += n.offsetTop; n = n.offsetParent; }
        return { x: Y - ox, y: window.innerWidth - X - oy };
      }
      var r = root.getBoundingClientRect();
      return { x: X - r.left, y: Y - r.top };
    }
    function dist(g, p) { var dx = p.x - g.x, dy = p.y - g.y; return Math.sqrt(dx * dx + dy * dy); }
    function setDir(nd) {
      var ch = false;
      ["u", "d", "l", "r"].forEach(function (k) { if (!!nd[k] !== P.dir[k]) ch = true; });
      if (!ch) return;
      var was = P.dir.u || P.dir.d || P.dir.l || P.dir.r;
      P.dir = { u: !!nd.u, d: !!nd.d, l: !!nd.l, r: !!nd.r };
      ["u", "d", "l", "r"].forEach(function (k) { on(dBtn[k], P.dir[k]); });
      Object.keys(dDot).forEach(function (k) { on(dDot[k], P.dir[k.charAt(0)] && P.dir[k.charAt(1)]); });
      if (!was && (P.dir.u || P.dir.d || P.dir.l || P.dir.r)) buzz();
      if (cfg.onDir) cfg.onDir({ u: P.dir.u, d: P.dir.d, l: P.dir.l, r: P.dir.r });
    }
    function dirAt(p) {
      var dx = p.x - G.d.x, dy = p.y - G.d.y, r = G.d.r, n = {};
      if (Math.sqrt(dx * dx + dy * dy) < r * 0.14) return n;
      if (dirs === 4) {
        if (Math.abs(dx) > Math.abs(dy)) n[dx < 0 ? "l" : "r"] = true; else n[dy < 0 ? "u" : "d"] = true;
      } else {
        var a = Math.atan2(dy, dx) * 180 / Math.PI, s = Math.round(a / 45);
        var map = { 0: "r", 1: "dr", 2: "d", 3: "dl", 4: "l", "-4": "l", "-3": "ul", "-2": "u", "-1": "ur" };
        String(map[s]).split("").forEach(function (k) { n[k] = true; });
      }
      return n;
    }
    function actAt(p) {
      var best = -1, bd = 1e9;
      acts.forEach(function (a, i) { var d = Math.sqrt((p.x - a.cx) * (p.x - a.cx) + (p.y - a.cy) * (p.y - a.cy)); if (d < bd) { bd = d; best = i; } });
      // anywhere on the cluster disc counts for the nearest button; a little beyond it too
      return best >= 0 && (dist(G.c, p) <= G.c.r * 1.12 || bd <= G.c.b * 1.5) ? best : -1;
    }
    function press(i, v) {
      if (i < 0) return;
      var a = acts[i]; a.n += v ? 1 : -1;
      if (v && a.n === 1) { on(a.el, true); buzz(); if (a.o.onDown) a.o.onDown(); }
      if (!v && a.n === 0) { on(a.el, false); if (a.o.onUp) a.o.onUp(); }
    }
    function down(id, X, Y) {
      var p = local(X, Y);
      if (cfg.onTouch) cfg.onTouch();
      for (var k in G.s) {
        if (dist(G.s[k], p) <= G.s[k].r * 1.25) {
          var s = smalls.filter(function (x) { return x.o.id === k; })[0];
          P.ptr[id] = { t: "s", s: s }; on(s.el, true); buzz(); if (s.o.onDown) s.o.onDown(); return true;
        }
      }
      if (G.d && dist(G.d, p) <= G.d.r * 1.12) { P.ptr[id] = { t: "d" }; setDir(dirAt(p)); return true; }
      if (G.c) { var i = actAt(p); if (i >= 0) { P.ptr[id] = { t: "c", i: i }; press(i, true); return true; } }
      return false;
    }
    function move(id, X, Y) {
      var q = P.ptr[id]; if (!q) return;
      var p = local(X, Y);
      if (q.t === "d") setDir(dirAt(p));
      else if (q.t === "c") { var i = actAt(p); if (i !== q.i) { press(q.i, false); q.i = i; press(i, true); } }
    }
    function up(id) {
      var q = P.ptr[id]; if (!q) return;
      delete P.ptr[id];
      if (q.t === "d") { var still = false; for (var k in P.ptr) if (P.ptr[k].t === "d") still = true; if (!still) setDir({}); }
      else if (q.t === "c") press(q.i, false);
      else if (q.t === "s") on(q.s.el, false);
    }
    P.reset = function () { Object.keys(P.ptr).forEach(up); };

    if (window.PointerEvent) {
      root.addEventListener("pointerdown", function (e) {
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (down(e.pointerId, e.clientX, e.clientY)) { e.preventDefault(); try { e.target.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } }
      });
      root.addEventListener("pointermove", function (e) { if (P.ptr[e.pointerId]) { e.preventDefault(); move(e.pointerId, e.clientX, e.clientY); } });
      root.addEventListener("pointerup", function (e) { up(e.pointerId); });
      root.addEventListener("pointercancel", function (e) { up(e.pointerId); });
      root.addEventListener("lostpointercapture", function (e) { up(e.pointerId); });
    } else {
      root.addEventListener("touchstart", function (e) {
        var used = false;
        for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; if (down(t.identifier, t.clientX, t.clientY)) used = true; }
        if (used) e.preventDefault();
      });
      root.addEventListener("touchmove", function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) { var t = e.changedTouches[i]; move(t.identifier, t.clientX, t.clientY); }
        e.preventDefault();
      });
      var end = function (e) { for (var i = 0; i < e.changedTouches.length; i++) up(e.changedTouches[i].identifier); };
      root.addEventListener("touchend", end); root.addEventListener("touchcancel", end);
    }
    window.addEventListener("blur", P.reset);
    document.addEventListener("visibilitychange", function () { if (document.hidden) P.reset(); });
    return P;
  }
  return { create: create };
})();
