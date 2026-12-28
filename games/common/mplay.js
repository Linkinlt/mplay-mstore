/* Mplay web games: shared helpers (remote / touch navigation, dialogs, sound, music, coins, online rooms).
 * Plain ES5 so old TV and projector WebViews run it. */
if (window.NodeList && !NodeList.prototype.forEach) NodeList.prototype.forEach = Array.prototype.forEach;
var MP = (function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function param(k) {
    var m = new RegExp("[?&]" + k + "=([^&]*)").exec(location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : null;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
  }
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  var name = (param("name") || store.get("mp_name", "") || "Người chơi").slice(0, 20);
  if (param("name")) store.set("mp_name", name);

  var MP = { $: $, param: param, esc: esc, store: store, name: name, current: "", onGameKey: null, onBack: null, onShow: null };

  // ------------------------------------------------------------------ base page parts
  function injectParts() {
    var html =
      '<div id="mpDialog"><div class="box"><div class="title" id="mpDlgTitle"></div><div class="msg" id="mpDlgMsg"></div><div class="row" id="mpDlgBtns"></div></div></div>' +
      '<div id="mpToast"></div>' +
      '<div id="mpChatBox"><div class="box"><div style="font-size:20px;font-weight:700;text-align:center" id="mpChatTitle">💬 Nhắn tin</div>' +
      '<input id="mpChatInput" maxlength="120" placeholder="Gõ tin nhắn rồi bấm OK / Enter" autocomplete="off">' +
      '<div class="row"><div class="btn small" id="mpChatSend">Gửi</div><div class="btn small" id="mpChatCancel">Huỷ</div></div></div></div>' +
      '<div class="coins" id="mpCoins"></div>';
    var d = document.createElement("div");
    d.innerHTML = html;
    while (d.firstChild) document.body.appendChild(d.firstChild);
  }

  // ------------------------------------------------------------------ screens & focus
  MP.show = function (id) {
    document.querySelectorAll(".screen").forEach(function (s) { s.classList.toggle("on", s.id === id); });
    MP.current = id;
    setFocus(null);
    if (MP.onShow) MP.onShow(id);
    if (id !== "game") focusFirst();
    MP.scaleUi();
  };
  function dialogOpen() { return $("mpDialog").classList.contains("on"); }
  MP.dialogOpen = dialogOpen;
  function focusables() {
    var root = dialogOpen() ? $("mpDialog") : $(MP.current);
    if (!root) return [];
    return Array.prototype.slice.call(root.querySelectorAll(".btn")).filter(function (e) {
      return e.offsetParent !== null && !e.classList.contains("nofocus");
    });
  }
  var focused = null;
  function setFocus(el) {
    if (focused) focused.classList.remove("focus");
    focused = el;
    if (el) {
      el.classList.add("focus");
      try { el.scrollIntoView({ block: "nearest", inline: "nearest" }); } catch (e) { /* old WebView */ }
    }
  }
  function focusFirst() { var f = focusables(); setFocus(f[0] || null); }
  MP.setFocus = setFocus;
  MP.focused = function () { return focused; };
  MP.focusFirst = focusFirst;
  // Spatial navigation: the nearest button in the arrow's direction.
  function moveFocus(dir) {
    var list = focusables();
    if (!list.length) return false;
    if (!focused || list.indexOf(focused) < 0) { setFocus(list[0]); return true; }
    var a = focused.getBoundingClientRect(), best = null, bs = 1e9;
    list.forEach(function (e) {
      if (e === focused) return;
      var r = e.getBoundingClientRect();
      var dx = (r.left + r.width / 2) - (a.left + a.width / 2), dy = (r.top + r.height / 2) - (a.top + a.height / 2);
      // Up / down must really be another row (a raised, selected card is still the same row).
      var rowGap = Math.max(4, Math.min(a.height, r.height) * 0.5), colGap = 4;
      var ok = dir === "down" ? dy > rowGap : dir === "up" ? dy < -rowGap : dir === "right" ? dx > colGap : dx < -colGap;
      if (!ok) return;
      var main = (dir === "down" || dir === "up") ? Math.abs(dy) : Math.abs(dx);
      var cross = (dir === "down" || dir === "up") ? Math.abs(dx) : Math.abs(dy);
      var s = main + cross * 2.5;
      if (s < bs) { bs = s; best = e; }
    });
    if (best) { setFocus(best); return true; }
    return false;
  }
  MP.moveFocus = moveFocus;

  // ------------------------------------------------------------------ dialog & toast
  var dialogStack = [];
  // opts.onCancel: called when the dialog is closed with Back instead of a button
  var dlgCancel = null;
  MP.dialog = function (title, msg, buttons, opts) {
    dlgCancel = opts && opts.onCancel || null;
    $("mpDlgTitle").textContent = title;
    if (opts && opts.html) $("mpDlgMsg").innerHTML = msg || ""; else $("mpDlgMsg").textContent = msg || "";
    var row = $("mpDlgBtns");
    row.innerHTML = "";
    (buttons || []).forEach(function (b) {
      var el = document.createElement("div");
      el.className = "btn small";
      el.textContent = b[0];
      el.onclick = function () { dlgCancel = null; MP.closeDialog(); if (b[1]) b[1](); };
      row.appendChild(el);
    });
    $("mpDialog").classList.add("on");
    focusFirst();
    MP.scaleUi();
  };
  MP.closeDialog = function () {
    $("mpDialog").classList.remove("on");
    setFocus(null);
    if (MP.current !== "game") focusFirst();
  };
  var toastTimer = 0;
  MP.toast = function (text, ms) {
    var t = $("mpToast");
    t.textContent = text;
    t.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.style.display = "none"; }, ms || 3000);
  };
  MP.hideToast = function () { clearTimeout(toastTimer); $("mpToast").style.display = "none"; };

  // ------------------------------------------------------------------ sound (Web Audio, no files)
  var LV = [0, 0.3, 0.65, 1], LV_NAMES = ["Tắt", "Nhỏ", "Vừa", "To"];
  function level(k, d) { var v = +store.get(k, d); return isNaN(v) ? d : Math.max(0, Math.min(3, v)); }
  var snd = {
    ctx: null, sfx: null, music: null, musicIn: null, noise: null,
    sfxLevel: level("mp_sfx", 2), musicLevel: level("mp_music", 1),
    init: function () {
      if (snd.ctx) return true;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      // A bigger audio buffer ("playback") stops crackling on weak TV boxes and projectors.
      try { snd.ctx = new AC({ latencyHint: "playback" }); } catch (e) { try { snd.ctx = new AC(); } catch (e2) { return false; } }
      var c = snd.ctx;
      // Everything goes through a soft limiter, so many sounds at once never clip (rè).
      var out = c.destination;
      try {
        var comp = c.createDynamicsCompressor();
        comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.2;
        comp.connect(c.destination); out = comp;
      } catch (e) { /* old WebView: play straight */ }
      snd.sfx = c.createGain(); snd.sfx.connect(out);
      snd.music = c.createGain(); snd.music.connect(out);
      snd.musicIn = c.createGain(); snd.musicIn.connect(snd.music);
      var delay = c.createDelay(); delay.delayTime.value = 0.42;
      var fb = c.createGain(); fb.gain.value = 0.38;
      var lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1800;
      snd.musicIn.connect(delay); delay.connect(lp); lp.connect(fb); fb.connect(delay); lp.connect(snd.music);
      var len = Math.floor(c.sampleRate * 0.3), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      snd.noise = buf;
      snd.apply();
      return true;
    },
    unlock: function () { if (snd.init() && snd.ctx.state === "suspended") snd.ctx.resume(); },
    apply: function () {
      store.set("mp_sfx", snd.sfxLevel); store.set("mp_music", snd.musicLevel);
      if (!snd.ctx) return;
      snd.sfx.gain.value = LV[snd.sfxLevel];
      snd.music.gain.value = LV[snd.musicLevel] * 0.55;
    },
    // At most a few sounds at the same moment: more only overloads weak devices and is noise anyway.
    voices: [], MAXV: 10,
    room: function (dur) {
      var now = snd.ctx.currentTime, v = snd.voices, i = 0;
      while (i < v.length) { if (v[i] < now) v.splice(i, 1); else i++; }
      if (v.length >= snd.MAXV) return false;
      v.push(now + dur);
      return true;
    },
    noiseHit: function (at, vol, freq, q, dur) {
      if (!snd.room(at + dur)) return;
      var c = snd.ctx, t = c.currentTime + at + 0.02;
      var src = c.createBufferSource(); src.buffer = snd.noise;
      var bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = freq; bp.Q.value = q;
      var g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp); bp.connect(g); g.connect(snd.sfx); src.start(t); src.stop(t + dur + 0.02);
    },
    clack: function (at, vol, freq) {
      snd.noiseHit(at, vol, freq, 2.5, 0.09);
      var c = snd.ctx, t = c.currentTime + at;
      var o = c.createOscillator(); o.type = "sine";
      o.frequency.setValueAtTime(230, t); o.frequency.exponentialRampToValueAtTime(85, t + 0.1);
      var g2 = c.createGain(); g2.gain.setValueAtTime(vol * 0.9, t); g2.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      o.connect(g2); g2.connect(snd.sfx); o.start(t); o.stop(t + 0.15);
    },
    tone: function (dest, freq, at, dur, vol, type, attack) {
      if (dest === snd.sfx && !snd.room(at + dur)) return;
      var c = snd.ctx, t = c.currentTime + at + 0.02;
      var o = c.createOscillator(); o.type = type || "sine"; o.frequency.value = freq;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + (attack || 0.01));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    },
  };
  MP.play = function (n) {
    if (!snd.ctx || snd.sfxLevel === 0) return;
    try {
      var S = snd.sfx;
      switch (n) {
        case "select": snd.clack(0, 0.25, 2600); break;
        case "move": snd.clack(0, 0.9, 1500); break;
        case "stone": snd.clack(0, 0.8, 2100); break;
        case "capture": snd.clack(0, 1, 1150); snd.clack(0.07, 0.75, 1900); break;
        case "card": snd.noiseHit(0, 0.6, 3200, 0.8, 0.07); break;
        case "deal": for (var i = 0; i < 6; i++) snd.noiseHit(i * 0.06, 0.4, 3400, 0.8, 0.05); break;
        case "play": snd.noiseHit(0, 0.8, 2400, 1, 0.08); snd.noiseHit(0.03, 0.5, 1200, 1.5, 0.1); break;
        case "bomb": snd.tone(S, 110, 0, 0.5, 0.5, "sawtooth"); snd.noiseHit(0, 1, 500, 0.7, 0.4); break;
        case "pass": snd.tone(S, 330, 0, 0.15, 0.12, "sine"); break;
        case "check": snd.tone(S, 880, 0.1, 0.35, 0.25, "triangle"); snd.tone(S, 1320, 0.22, 0.45, 0.22, "triangle"); break;
        case "coin": [1320, 1760].forEach(function (f, j) { snd.tone(S, f, j * 0.08, 0.25, 0.18, "square"); }); break;
        case "win": [523, 659, 784, 1047].forEach(function (f, j) { snd.tone(S, f, j * 0.13, 0.5, 0.22, "triangle"); }); break;
        case "lose": [440, 392, 330, 262].forEach(function (f, j) { snd.tone(S, f, j * 0.18, 0.55, 0.2, "sine"); }); break;
        case "draw": snd.tone(S, 523, 0, 0.5, 0.2, "triangle"); snd.tone(S, 523, 0.25, 0.6, 0.2, "triangle"); break;
        case "chat": snd.tone(S, 988, 0, 0.18, 0.18, "sine"); snd.tone(S, 1319, 0.09, 0.25, 0.15, "sine"); break;
        case "tick": snd.tone(S, 1000, 0, 0.06, 0.12, "square"); break;
        case "knock": snd.tone(S, 660, 0, 0.3, 0.25, "triangle"); snd.tone(S, 880, 0.18, 0.4, 0.25, "triangle"); break;
        case "turn": snd.tone(S, 740, 0, 0.2, 0.15, "triangle"); break;
      }
    } catch (e) { /* sound is never essential */ }
  };
  MP.snd = snd;
  // Real songs (mp3 files) for a game: MP.songs({ menu: "snd/menu.mp3", game: "snd/tran.mp3" }), then MP.song("game").
  // Streamed with an <audio> tag (light on weak TVs), volume follows the music setting; if a file can't play,
  // the built-in calm music below takes over again.
  var songs = { urls: {}, el: {}, bad: {}, want: null, timer: 0 };
  MP.songs = function (urls) {
    songs.urls = urls; MP.ownMusic = true;
    if (!songs.timer) songs.timer = setInterval(songTick, 500);
  };
  MP.song = function (name, fromStart) {
    if (fromStart && songs.el[name]) { try { songs.el[name].currentTime = 0; } catch (e) { /* not loaded yet */ } }
    songs.want = name; songTick();
  };
  // Lower the music for a while (e.g. while a voice reads a question): MP.duck(0.25) … MP.duck(1).
  MP.duck = function (v) { songs.duck = v; songTick(); };
  function songTick() {
    var w = songs.want, lv = snd.musicLevel, el, k;
    for (k in songs.el) if (k !== w && !songs.el[k].paused) songs.el[k].pause();
    if (!w || !songs.urls[w] || songs.bad[w] || !window.Audio) { MP.ownMusic = !!(w && songs.urls[w] && !songs.bad[w]); return; }
    el = songs.el[w];
    if (!el) {
      el = songs.el[w] = new Audio(); el.loop = true; el.preload = "auto"; el.src = songs.urls[w];
      el.onerror = function () { songs.bad[w] = 1; MP.ownMusic = false; };
    }
    MP.ownMusic = true;
    el.volume = Math.min(1, LV[lv] * 0.5 * (songs.duck == null ? 1 : songs.duck));
    if (lv === 0 || document.hidden) { if (!el.paused) el.pause(); return; }
    if (el.paused) { var pr = el.play(); if (pr && pr.catch) pr.catch(function () { /* waits for a key press */ }); }
  }
  // Calm background music during a game: slow pentatonic notes over a soft pad.
  var music = { next: 0, pad: 0, last: 4 };
  var SCALE = [220, 261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25];
  setInterval(function () {
    if (!snd.ctx || snd.musicLevel === 0 || MP.ownMusic || MP.current !== "game" || document.hidden || snd.ctx.state !== "running") {
      music.next = 0; music.pad = 0; return;
    }
    var t = snd.ctx.currentTime;
    if (music.next < t) music.next = t + 0.3;
    if (music.pad < t) music.pad = t + 0.2;
    while (music.next < t + 1.2) {
      music.last = Math.max(0, Math.min(SCALE.length - 1, music.last + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)]));
      if (Math.random() < 0.8) snd.tone(snd.musicIn, SCALE[music.last], music.next - t, 2.6, 0.09, "triangle", 0.25);
      music.next += [1.2, 1.6, 1.6, 2.4, 3.2][Math.floor(Math.random() * 5)];
    }
    while (music.pad < t + 1.2) {
      var root = [110, 98, 87.31, 98][Math.floor(Math.random() * 4)];
      snd.tone(snd.musicIn, root, music.pad - t, 9, 0.06, "sine", 3);
      snd.tone(snd.musicIn, root * 1.5, music.pad - t, 9, 0.035, "sine", 3);
      music.pad += 8;
    }
  }, 400);
  MP.soundDialog = function (then) {
    MP.dialog("🔊 Âm thanh", "Bấm để đổi mức: Tắt → Nhỏ → Vừa → To", [
      ["Tiếng trong game: " + LV_NAMES[snd.sfxLevel], function () { snd.sfxLevel = (snd.sfxLevel + 1) % 4; snd.apply(); snd.unlock(); MP.play("move"); MP.soundDialog(then); }],
      ["Nhạc nền: " + LV_NAMES[snd.musicLevel], function () { snd.musicLevel = (snd.musicLevel + 1) % 4; snd.apply(); snd.unlock(); MP.soundDialog(then); }],
      ["✔ Xong", then || null],
    ]);
  };

  // ------------------------------------------------------------------ coins (play money, just for fun)
  var COIN_KEY = "mp_coins";
  var coins = {
    get: function () { var v = parseInt(store.get(COIN_KEY, "10000"), 10); return isNaN(v) ? 10000 : v; },
    set: function (v) {
      store.set(COIN_KEY, Math.max(0, Math.round(v))); coins.render();
      if (MP.net && MP.net.room) setTimeout(MP.net.sendCoins, 50);
    },
    add: function (n, why) {
      n = Math.round(n);
      if (!n) return;
      coins.set(coins.get() + n);
      var el = $("mpCoins");
      if (el) {
        var s = document.createElement("span");
        s.className = "plus";
        s.style.color = n > 0 ? "#7dff9a" : "#ff7b7b";
        s.textContent = (n > 0 ? "+" : "") + fmt(n);
        el.appendChild(s);
        setTimeout(function () { if (s.parentNode) s.parentNode.removeChild(s); }, 2500);
      }
      if (n > 0) MP.play("coin");
      if (why) MP.toast((n > 0 ? "💰 +" : "💸 ") + fmt(n) + " xu · " + why, 3000);
    },
    render: function () { var el = $("mpCoins"); if (el) el.firstChild ? (el.firstChild.nodeValue = "💰 " + fmt(coins.get())) : el.appendChild(document.createTextNode("💰 " + fmt(coins.get()))); },
    // A daily present, and help when the purse is nearly empty.
    daily: function () {
      var today = new Date().toDateString();
      if (store.get("mp_daily", "") !== today) {
        store.set("mp_daily", today);
        if (store.get(COIN_KEY, null) === null) { coins.set(10000); MP.toast("🎁 Tặng bạn 10.000 xu để chơi cho vui!", 4000); return; }
        coins.add(2000, "Quà mỗi ngày");
      }
      if (coins.get() < 500) {
        coins.set(5000);
        MP.toast("🎁 Hết xu rồi, tặng bạn 5.000 xu chơi tiếp!", 4000);
      }
    },
  };
  function fmt(n) { return String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ".") .replace(/^/, n < 0 ? "-" : ""); }
  MP.fmt = fmt;
  MP.coins = coins;

  // ------------------------------------------------------------------ online rooms (WebSocket on the Mplay server)
  var net = {
    ws: null, game: "", room: "", slot: 0, host: false, handlers: {}, queue: [], names: {},
    url: function () {
      var custom = param("ws");
      if (custom) return custom;
      return (location.protocol === "https:" ? "wss://" : "ws://") + (location.host || "103.77.172.160") + "/ws/" + net.game;
    },
    connect: function (onOpen) {
      if (net.ws && net.ws.readyState <= 1) { if (onOpen && net.ws.readyState === 1) onOpen(); else if (onOpen) net.queueOpen = onOpen; return; }
      try { net.ws = new WebSocket(net.url()); } catch (e) { MP.toast("Không kết nối được máy chủ"); return; }
      net.queueOpen = onOpen;
      net.ws.onopen = function () {
        var q = net.queue; net.queue = [];
        q.forEach(function (m) { net.ws.send(m); });
        if (net.queueOpen) { var f = net.queueOpen; net.queueOpen = null; f(); }
      };
      net.ws.onmessage = function (ev) {
        var d;
        try { d = JSON.parse(ev.data); } catch (e) { return; }
        if (d.op === "created") { net.room = d.room; net.slot = 1; net.host = true; net.names = { 1: name }; }
        if (d.op === "welcome") { net.room = d.room; net.slot = d.slot; net.host = false; net.names = d.names || {}; }
        if (d.op === "start") { net.room = d.room || net.room; }
        if (d.op === "joined" || d.op === "peer_left") { if (d.names) net.names = d.names; }
        if (d.op === "peer_left" && d.host) { net.room = ""; net.host = false; net.slot = 0; }
        // Online: everyone shows the others their play-money purse (computers have none).
        if (d.op === "coins") {
          if (d.from) { net.coins[d.from] = +d.v || 0; if (MP.onPeerCoins) MP.onPeerCoins(d.from); }
          return;
        }
        if (d.op === "created" || d.op === "welcome") net.coins = {};
        if (d.op === "peer_left" && d.slot) delete net.coins[d.slot];
        if (d.op === "start" || d.op === "welcome" || d.op === "joined") setTimeout(net.sendCoins, 300);
        var h = net.handlers[d.op] || net.handlers["*"];
        if (h) h(d);
      };
      net.ws.onclose = function () {
        var wasIn = !!net.room;
        net.ws = null; net.room = ""; net.host = false; net.slot = 0;
        if (net.handlers.closed) net.handlers.closed(wasIn);
      };
    },
    on: function (op, fn) { net.handlers[op] = fn; },
    coins: {}, // slot -> the other players' coins
    sendCoins: function () {
      if (net.room && net.ws && net.ws.readyState === 1) net.ws.send(JSON.stringify({ op: "coins", v: coins.get() }));
    },
    // The coins of another player (by slot); with no slot: the first other player's.
    peerCoins: function (slot) {
      if (slot) return net.coins.hasOwnProperty(slot) ? net.coins[slot] : null;
      for (var k in net.coins) if (net.coins.hasOwnProperty(k) && +k !== net.slot) return net.coins[k];
      return null;
    },
    send: function (obj) {
      var m = JSON.stringify(obj);
      if (net.ws && net.ws.readyState === 1) net.ws.send(m);
      else { net.queue.push(m); net.connect(); }
    },
    leave: function () { if (net.room) net.send({ op: "leave" }); net.room = ""; net.host = false; net.slot = 0; },
    // Playing the computer also opens a room quietly, so others can ask to join (like the NES games).
    quietCreate: false,
    autoHost: function () {
      if (net.room) return;
      net.quietCreate = true;
      net.send({ op: "create", name: name });
    },
  };
  MP.net = net;

  // A list of open rooms as buttons (inside the element with id listId).
  function joinHandlers() {
    net.on("waiting", function (d) {
      MP.dialog("Đang xin vào phòng " + d.room, "Chờ " + d.host + " đồng ý…", [["Huỷ", function () { net.send({ op: "leave" }); }]]);
    });
    net.on("error", function (d) { MP.dialog("Không vào được", d.msg || "", [["OK", null]]); });
  }
  MP.roomList = function (listId, infoId) {
    net.on("rooms", function (d) {
      var box = $(listId);
      box.innerHTML = "";
      if (infoId) $(infoId).textContent = d.rooms.length ? "Chọn phòng để xin vào chơi:" : "Chưa có phòng nào. Bấm Tạo phòng để mở phòng mới.";
      d.rooms.forEach(function (r) {
        var el = document.createElement("div");
        el.className = "btn small";
        el.textContent = "🚪 Phòng " + r.room + " · " + r.host + (r.max > 2 ? " · " + r.count + "/" + r.max + " người" : "");
        el.onclick = function () { net.send({ op: "join", room: r.room, name: name }); };
        box.appendChild(el);
      });
      if (MP.current !== "game" && !dialogOpen()) focusFirst();
    });
    net.on("waiting", function (d) {
      MP.dialog("Đang xin vào phòng " + d.room, "Chờ " + d.host + " đồng ý…", [["Huỷ", function () { net.send({ op: "leave" }); }]]);
    });
    net.on("error", function (d) { MP.dialog("Không vào được", d.msg || "", [["OK", null]]); });
    net.connect(function () { net.send({ op: "list" }); });
    net.send({ op: "list" });
  };

  // ------------------------------------------------------------------ chat
  var chatLines = [];
  MP.chatLogId = null;
  MP.showChat = function (who, text, mine) {
    chatLines.push({ who: who, text: text });
    if (chatLines.length > 30) chatLines.shift();
    if (MP.chatLogId && $(MP.chatLogId)) {
      $(MP.chatLogId).innerHTML = chatLines.slice(-3).map(function (l) { return "<b>" + esc(l.who) + ":</b> " + esc(l.text); }).join("<br>");
    }
    if (!mine) { MP.toast("💬 " + who + ": " + text, 5000); MP.play("chat"); }
  };
  MP.sendChat = function (text) {
    text = String(text || "").trim().slice(0, 120);
    if (!text) return;
    net.send({ op: "chat", text: text, name: name });
    MP.showChat(name, text, true);
  };
  net.on("chat", function (d) { MP.showChat(d.name || (net.names[d.from] || "Bạn chơi"), String(d.text || "").slice(0, 120)); });
  var QUICK = ["Chào cả nhà! 👋", "Hay quá! 👍", "Để mình nghĩ chút…", "Nhanh lên nào 😄", "Ui, sơ suất rồi 😅", "Chơi ván nữa nhé?", "Cảm ơn, ván hay!"];
  // the player's own quick phrases (saved on this device), shown before the built-in ones
  var MYQ_MAX = 8;
  MP.myQuick = function () {
    var l; try { l = JSON.parse(store.get("mp_myquick", "[]")); } catch (e) { l = []; }
    return Array.isArray(l) ? l.filter(function (x) { return typeof x === "string" && x; }).slice(0, MYQ_MAX) : [];
  };
  function saveMyQuick(l) { store.set("mp_myquick", JSON.stringify(l.slice(0, MYQ_MAX))); }
  // chatDialog(quick, send): quick = this game's built-in phrases, send = what to do with a phrase (default: online chat)
  MP.chatDialog = function (quick, send) {
    send = typeof send === "function" ? send : null;
    if (!send && !net.room) { MP.toast("Nhắn tin dùng khi chơi online."); return; }
    var go = send || MP.sendChat, mine = MP.myQuick();
    var btns = mine.map(function (q) { return ["⭐ " + q, function () { go(q); }]; });
    (quick && quick.length ? quick : QUICK).forEach(function (q) { btns.push([q, function () { go(q); }]); });
    btns.push(["✍ Tự gõ…", function () { MP.typeBox("💬 Nhắn tin", 120, "Gõ tin nhắn rồi bấm OK / Enter", function (t) { t = String(t || "").trim(); if (t) go(t); }); }]);
    btns.push(["⭐ Câu của tôi", function () { myQuickDialog(quick, send); }]);
    btns.push(["Huỷ", null]);
    MP.dialog("💬 Nhắn tin", "Chọn câu có sẵn, câu của bạn (⭐) hoặc tự gõ.", btns);
  };
  // add / remove the player's own phrases
  function myQuickDialog(quick, send) {
    var mine = MP.myQuick(), back = function () { MP.chatDialog(quick, send); };
    var btns = [];
    if (mine.length < MYQ_MAX) btns.push(["➕ Thêm câu mới", function () {
      MP.typeBox("⭐ Thêm câu của tôi", 60, "Gõ câu hay dùng rồi bấm OK / Enter", function (t) {
        t = String(t || "").trim().slice(0, 60);
        if (t) { var l = MP.myQuick().filter(function (x) { return x !== t; }); l.push(t); saveMyQuick(l); MP.toast("Đã lưu câu ⭐"); }
        myQuickDialog(quick, send);
      });
    }]);
    mine.forEach(function (q, i) {
      btns.push(["🗑 " + q, function () {
        MP.dialog("Xoá câu này?", q, [["🗑 Xoá", function () { var l = MP.myQuick(); l.splice(i, 1); saveMyQuick(l); myQuickDialog(quick, send); }], ["Không", function () { myQuickDialog(quick, send); }]], { onCancel: function () { myQuickDialog(quick, send); } });
      }]);
    });
    btns.push(["◀ Quay lại", back]);
    MP.dialog("⭐ Câu của tôi", mine.length ? "Câu của bạn hiện đầu danh sách nhắn tin (tối đa " + MYQ_MAX + " câu). Chọn một câu để xoá." : "Bạn chưa có câu nào. Thêm những câu hay nói để gửi nhanh.", btns, { onCancel: back });
  }
  function chatBoxOpen() { return $("mpChatBox").classList.contains("on"); }
  var boxSend = null; // what "Gửi" does: chat (null) or the feedback box
  function openChatBox(title, max, hint, onSend) {
    boxSend = typeof onSend === "function" ? onSend : null;
    $("mpChatTitle").textContent = typeof title === "string" ? title : "💬 Nhắn tin";
    $("mpChatBox").classList.add("on");
    var input = $("mpChatInput");
    input.maxLength = typeof max === "number" ? max : 120;
    input.placeholder = typeof hint === "string" ? hint : "Gõ tin nhắn rồi bấm OK / Enter";
    input.value = "";
    setTimeout(function () { input.focus(); }, 50);
  }
  MP.typeBox = function (title, max, hint, onSend) { openChatBox(title, max, hint, onSend || function () {}); };
  function closeChatBox() { $("mpChatBox").classList.remove("on"); $("mpChatInput").blur(); }

  // ------------------------------------------------------------------ player feedback (Góp ý), kept on the Mplay server
  // Players write ideas / bugs; they see their own notes with the status and the team's answer.
  // The team reads, answers, edits or deletes them on the secret admin page of the server (gopy.html).
  MP.playerId = function () {
    var id = store.get("pm_pid", "");
    if (!id) { id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); store.set("pm_pid", id); }
    return id;
  };
  var FB_ST = { moi: "🆕 Mới gửi", xem: "👀 Đã xem", sua: "✅ Đã sửa", khong: "🚫 Chưa làm được" };
  MP.feedback = function () {
    MP.dialog("💬 Góp ý cho game",
      "Bạn thấy lỗi, thấy khó, hay muốn thêm gì? Viết cho đội làm game nhé — mỗi góp ý đều được đọc và trả lời.",
      [["✍ Viết góp ý", writeFeedback], ["📬 Góp ý của tôi", myFeedback], ["Đóng", null]]);
  };
  function writeFeedback() {
    openChatBox("✍ Góp ý cho game", 500, "Gõ góp ý rồi bấm OK / Enter", function (text) {
      text = String(text || "").trim();
      if (text.length < 3) { MP.toast("Góp ý ngắn quá"); return; }
      var done = false;
      net.on("fb_ok", function (d) {
        done = true;
        if (d.err) MP.toast(d.err, 3000);
        else MP.dialog("Cảm ơn bạn! 💛", "Góp ý đã được gửi. Xem câu trả lời ở mục \"📬 Góp ý của tôi\".", [["OK", null]]);
      });
      net.send({ op: "fb_add", id: MP.playerId(), name: name, text: text });
      setTimeout(function () { if (!done) MP.toast("Chưa gửi được — kiểm tra mạng rồi thử lại", 3000); }, 6000);
    });
  }
  function myFeedback() {
    var done = false;
    net.on("fb_mine", function (d) {
      done = true;
      var list = d.list || [];
      if (!list.length) { MP.dialog("📬 Góp ý của tôi", "Bạn chưa gửi góp ý nào.", [["✍ Viết góp ý", writeFeedback], ["Đóng", null]]); return; }
      var html = list.map(function (f) {
        return '<div class="btn small" style="display:block;text-align:left;margin:6px 0;padding:8px 10px;border-radius:10px;white-space:normal;max-width:640px">' +
          '<small style="color:#d89a00">' + esc(f.d || "") + " · " + (FB_ST[f.st] || FB_ST.moi) + "</small><br>" + esc(f.text) +
          (f.reply ? '<br><span style="color:#7fe0a0">💬 Đội làm game: ' + esc(f.reply) + "</span>" : "") + "</div>";
      }).join("");
      MP.dialog("📬 Góp ý của tôi", html, [["✍ Viết thêm", writeFeedback], ["Đóng", null]], { html: true });
    });
    net.send({ op: "fb_mine", id: MP.playerId() });
    setTimeout(function () { if (!done) MP.toast("Chưa tải được — kiểm tra mạng rồi thử lại", 3000); }, 6000);
  }

  // ------------------------------------------------------------------ device transfer (Chuyển thiết bị)
  // Every web game saves on this device (same site, so one storage). "Gửi đi" uploads all of it and shows
  // a 6-digit code; on the other device (TV, projector, phone) "Nhận về" + the code replaces its saves.
  function allSaves() {
    var o = {};
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); o[k] = localStorage.getItem(k); } } catch (e) { /* no storage */ }
    return o;
  }
  MP.transfer = function () {
    MP.dialog("📲 Chuyển thiết bị",
      "Chơi tiếp trên máy khác (TV, máy chiếu, điện thoại) với đúng tiến trình của máy này.\n" +
      "Máy đang chơi: chọn 📤 Gửi đi để lấy mã.\nMáy muốn chơi tiếp: chọn 📥 Nhận về rồi nhập mã.\n" +
      "Mang theo tiến trình của tất cả game web trong Mplay.",
      [["📤 Gửi đi (lấy mã)", xfSend], ["📥 Nhận về (nhập mã)", xfReceive], ["Đóng", null]]);
  };
  function xfSend() {
    var data = JSON.stringify(allSaves());
    if (data.length > 470 * 1024) { MP.toast("Dữ liệu quá lớn, không gửi được", 3000); return; }
    var done = false;
    net.on("xf_code", function (d) {
      done = true;
      if (d.err || !d.code) { MP.toast(d.err || "Chưa lấy được mã", 3000); return; }
      MP.dialog("📤 Mã chuyển thiết bị",
        '<div style="font-size:54px;font-weight:800;letter-spacing:8px;color:#ffd54a;margin:6px 0 4px">' + d.code.slice(0, 3) + " " + d.code.slice(3) + "</div>" +
        "Trên máy kia: mở game → 📲 Chuyển thiết bị → 📥 Nhận về, rồi nhập mã này.<br>Mã dùng được <b>15 phút</b> và chỉ <b>1 lần</b>.<br>" +
        "Máy này vẫn giữ nguyên tiến trình.",
        [["Xong", null]], { html: true });
    });
    net.send({ op: "xf_put", data: data });
    setTimeout(function () { if (!done) MP.toast("Chưa gửi được — kiểm tra mạng rồi thử lại", 3000); }, 8000);
  }
  function xfReceive() {
    openChatBox("📥 Nhập mã 6 số", 7, "Mã 6 số hiện trên máy kia", function (t) {
      var code = String(t || "").replace(/\D/g, "");
      if (code.length !== 6) { MP.toast("Mã gồm 6 chữ số"); return; }
      var done = false;
      net.on("xf_data", function (d) {
        done = true;
        if (d.err || !d.data) { MP.toast(d.err || "Mã sai", 3500); return; }
        var saves; try { saves = JSON.parse(d.data); } catch (e) { saves = null; }
        if (!saves || typeof saves !== "object") { MP.toast("Dữ liệu hỏng, thử lấy mã mới", 3000); return; }
        MP.dialog("📥 Nhận tiến trình?",
          "Tiến trình của máy kia sẽ THAY cho tiến trình đang có trên máy này (mọi game web trong Mplay). Không hoàn tác được.",
          [["✅ Nhận và chơi tiếp", function () {
            try {
              localStorage.clear();
              for (var k in saves) if (saves.hasOwnProperty(k) && typeof saves[k] === "string") localStorage.setItem(k, saves[k]);
            } catch (e) { MP.toast("Máy này không lưu được dữ liệu", 3000); return; }
            MP.toast("Đã nhận! Đang mở lại game…", 2000);
            setTimeout(function () { location.reload(); }, 500);
          }], ["Huỷ", null]]);
      });
      net.send({ op: "xf_get", code: code });
      setTimeout(function () { if (!done) MP.toast("Chưa nhận được — kiểm tra mạng rồi thử lại", 3000); }, 8000);
    });
  }

  // ------------------------------------------------------------------ keys (remote, gamepad, keyboard)
  window.mplayBack = function () {
    if (chatBoxOpen()) { closeChatBox(); return true; }
    if (dialogOpen()) { var cc = dlgCancel; dlgCancel = null; MP.closeDialog(); if (cc) cc(); return true; }
    if (MP.onBack && MP.onBack()) return true;
    var home = document.querySelector(".screen");
    if (home && MP.current !== home.id) { MP.show(home.id); return true; }
    return false;
  };
  MP.usingKeys = false;
  function onKey(e) {
    var k = e.key, code = e.keyCode;
    MP.usingKeys = true;
    if (chatBoxOpen()) {
      var isBack = k === "Escape" || k === "GoBack" || code === 4 || (k === "Backspace" && !$("mpChatInput").value);
      if (isBack) { e.preventDefault(); closeChatBox(); return; }
      if (k === "Enter" || code === 13 || code === 23) {
        e.preventDefault();
        if ($("mpChatInput").value.trim()) $("mpChatSend").onclick();
        else $("mpChatInput").focus();
      }
      return;
    }
    // Menu key (the app forwards the remote's Menu / gamepad X Y as F1): games may use it, otherwise it is Back.
    if (code === 112 || k === "F1" || k === "ContextMenu" || code === 93) {
      e.preventDefault();
      if (!e.repeat && !(MP.onMenuKey && MP.onMenuKey())) window.mplayBack();
      return;
    }
    var dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Up: "up", Down: "down", Left: "left", Right: "right" }[k] ||
      { 38: "up", 40: "down", 37: "left", 39: "right" }[code];
    var ok = k === "Enter" || code === 13 || code === 23 || k === " ";
    var back = k === "Escape" || k === "Backspace" || k === "GoBack" || code === 4 || code === 27 || code === 8;
    if (!dir && !ok && !back) return;
    e.preventDefault();
    if (back) { window.mplayBack(); return; }
    if (!dialogOpen() && MP.current === "game" && MP.onGameKey && MP.onGameKey(dir, ok)) return;
    if (dir) { if (!(MP.onNav && !dialogOpen() && MP.onNav(dir, focused))) moveFocus(dir); }
    else if (ok && focused) focused.click();
  }

  // ------------------------------------------------------------------ big screens
  MP.zoomSel = [".menu", "#mpDialog .box", "#mpToast", "#mpChatBox .box", ".coins"];
  MP.scaleUi = function () {
    var k = Math.max(1, Math.min(window.innerWidth / 1000, window.innerHeight / 560, 2.4));
    MP.zoom = k;
    MP.zoomSel.forEach(function (q) {
      Array.prototype.forEach.call(document.querySelectorAll(q), function (el) { el.style.zoom = k; });
    });
  };

  // ------------------------------------------------------------------ start
  MP.init = function (opts) {
    injectParts();
    net.game = opts.game;
    if (opts.zoom) MP.zoomSel = MP.zoomSel.concat(opts.zoom);
    $("mpChatSend").onclick = function () { var v = $("mpChatInput").value, f = boxSend; closeChatBox(); if (f) f(v); else MP.sendChat(v); };
    $("mpChatCancel").onclick = closeChatBox;
    ["keydown", "pointerdown", "click", "touchstart"].forEach(function (ev) { document.addEventListener(ev, snd.unlock, true); });
    document.addEventListener("keydown", onKey);
    // Touch: no blue focus box jumping around (it is only for the remote).
    document.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse") return;
      MP.usingKeys = false;
      if (focused && MP.current === "game") setFocus(null);
    }, true);
    window.addEventListener("resize", MP.scaleUi);
    // Buttons with data-act call opts.actions[act].
    document.addEventListener("click", function (e) {
      var t = e.target;
      while (t && t !== document && !(t.getAttribute && t.getAttribute("data-act"))) t = t.parentNode;
      if (!t || t === document) return;
      var act = t.getAttribute("data-act"), fn = opts.actions && opts.actions[act];
      if (fn) fn(t);
    });
    if (!opts.noCoins) { coins.render(); coins.daily(); }
    var first = document.querySelector(".screen");
    MP.show(first.id);
    // Opened from a room in the Mplay / mkodi room list: ask that room's host right away.
    var join = param("join");
    if (join) {
      joinHandlers();
      net.send({ op: "join", room: join, name: name });
    }
  };
  return MP;
})();
