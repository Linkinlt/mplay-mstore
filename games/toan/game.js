// Bé Na Học Toán — grade 1 maths within 10, a house to decorate, a closet and a livestream.
(function () {
  "use strict";
  var $ = MP.$, D = TOAN, IT = D.byId;
  var stage = $("stage");

  // ------------------------------------------------------------------ save
  var KEY = "toan_save";
  function fresh() {
    return { stars: 0, ok: 0, bad: 0, lives: 0, maxView: 0, likes: 0, roses: 0,
      own: { o1: 1, tripod: 1 }, outfit: "o1", acc: {}, mode: "add", lvl: 0, room: 1, liveRoom: 1, lastSong: "",
      tvCase: "lower", tvLvl: 0, tvOk: 0 };
  }
  var S = fresh();
  (function () {
    try {
      var o = JSON.parse(MP.store.get(KEY, "") || "null");
      if (o && typeof o === "object") for (var k in o) if (o.hasOwnProperty(k)) S[k] = o[k];
    } catch (e) { /* new player */ }
    if (!S.own || typeof S.own !== "object") S.own = { o1: 1, tripod: 1 };
    S.own.o1 = 1; S.own.tripod = 1;
    if (!S.acc || typeof S.acc !== "object") S.acc = {};
    if (!IT[S.outfit] || !S.own[S.outfit]) S.outfit = "o1";
  })();
  function save() { MP.store.set(KEY, JSON.stringify(S)); }

  // ------------------------------------------------------------------ fit the 1280x720 stage
  var ROT = false;
  function isTouchDev() { return ("ontouchstart" in window || navigator.maxTouchPoints > 0) && !MP.param("tv"); }
  function fit() {
    var want = isTouchDev() && window.innerHeight > window.innerWidth;
    if (want !== ROT) {
      ROT = want;
      document.documentElement.className = document.documentElement.className.replace(/ ?rot/g, "") + (ROT ? " rot" : "");
    }
    var w = ROT ? window.innerHeight : window.innerWidth, h = ROT ? window.innerWidth : window.innerHeight;
    var k = Math.min(w / 1280, h / 720);
    stage.style.left = Math.round((w - 1280 * k) / 2) + "px";
    stage.style.top = Math.round((h - 720 * k) / 2) + "px";
    stage.style.webkitTransform = stage.style.transform = "scale(" + k + ")";
  }
  window.addEventListener("resize", fit);
  fit();

  // ------------------------------------------------------------------ helpers
  function rnd(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function img(n) { return "img/" + n + ".webp"; }
  function asp(n) { return D.aspect[n] || 1; }
  function fmt(n) { return MP.fmt(n); }
  function starsTxt() { return "⭐ " + fmt(S.stars); }
  function rankOf(likes) { var r = D.titles[0][1]; D.titles.forEach(function (t) { if (likes >= t[0]) r = t[1]; }); return r; }
  function confetti(n) {
    var cols = ["#ff5c9a", "#ffd54a", "#5cc8ff", "#7be06a", "#b26be8", "#ff9a3c"];
    for (var i = 0; i < (n || 46); i++) {
      var d = document.createElement("div");
      d.className = "cf";
      d.style.left = rnd(0, 1270) + "px";
      d.style.background = pick(cols);
      d.style.webkitAnimationDelay = d.style.animationDelay = (Math.random() * 0.6) + "s";
      d.style.webkitAnimationDuration = d.style.animationDuration = (1.4 + Math.random()) + "s";
      stage.appendChild(d);
      (function (el) { setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3200); })(d);
    }
  }

  // ------------------------------------------------------------------ voice (device TTS through the app, else the browser's)
  var sayTimer = 0, sayPoll = 0, sayDone = null, sayGen = 0;
  function viVoice() {
    try {
      var vs = window.speechSynthesis.getVoices() || [];
      for (var i = 0; i < vs.length; i++) if (/^vi/i.test(vs[i].lang)) return vs[i];
    } catch (e) { /* none */ }
    return null;
  }
  function stopSay() {
    clearTimeout(sayTimer); clearInterval(sayPoll);
    sayDone = null; sayGen++;
    try { if (window.MplayTTS) window.MplayTTS.stop(); } catch (e) { /* old app */ }
    try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (e) { /* none */ }
    MP.duck(1);
  }
  function say(text, then) {
    stopSay();
    var done = false, t0 = Date.now(), gen = sayGen;
    function fin() {
      if (done || gen !== sayGen) return;
      done = true; clearInterval(sayPoll); clearTimeout(sayTimer); sayDone = null;
      MP.duck(1);
      if (then) then();
    }
    sayDone = fin;
    if (MP.snd.sfxLevel === 0) { sayTimer = setTimeout(fin, 400); return; }
    MP.duck(0.22);
    var T = window.MplayTTS, ok = false;
    try { ok = !!(T && T.available()); } catch (e) { ok = false; }
    if (ok) {
      T.speak(text);
      sayPoll = setInterval(function () {
        var sp = false;
        try { sp = T.speaking(); } catch (e) { sp = false; }
        if ((!sp && Date.now() - t0 > 1400) || Date.now() - t0 > 12000) fin();
      }, 200);
      return;
    }
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      try {
        var u = new window.SpeechSynthesisUtterance(text);
        u.lang = "vi-VN"; u.rate = 0.9;
        var v = viVoice(); if (v) u.voice = v;
        u.onend = fin; u.onerror = fin;
        window.speechSynthesis.speak(u);
        sayTimer = setTimeout(fin, 2500 + text.length * 110);
        return;
      } catch (e) { /* fall through */ }
    }
    sayTimer = setTimeout(fin, 700 + text.length * 70);
  }
  try { if (window.speechSynthesis) window.speechSynthesis.getVoices(); } catch (e) { /* warm up */ }

  function voiceTest() {
    var T = window.MplayTTS, info = "";
    try { info = T ? T.info() : ""; } catch (e) { info = ""; }
    if (!T) info = window.speechSynthesis ? "Dùng giọng của trình duyệt" : "Bản Mplay này chưa có giọng đọc, hãy cập nhật app";
    MP.toast("🗣 " + info, 4000);
    say("Xin chào, mình là bé Na. Ba cộng hai bằng mấy?");
  }

  // ------------------------------------------------------------------ drawing the girl with her clothes
  var HX = { o6: 0.464, o18: 0.484, o12: 0.49 };
  // [dx from head centre, top (null = stands on the floor), width, behind] in girl heights
  var ANC = { bow: [0.17, -0.02, 0.16], catears: [0, -0.05, 0.40], sunhat: [0, -0.10, 0.62], tiara: [0, -0.06, 0.26],
    flowercrown: [0, 0.005, 0.46], sunglasses: [0, 0.185, 0.33], pearls: [0, 0.37, 0.17], handbag: [0.20, 0.48, 0.17],
    wand: [-0.20, 0.42, 0.16], wings: [0, 0.22, 0.80, 1], kitten: [-0.32, null, 0.25], puppy: [-0.32, null, 0.26] };
  function px(n) { return Math.round(n) + "px"; }
  // el is placed so the girl's feet stand on (cx, baseY) in its parent; H = girl height
  function drawGirl(el, cx, baseY, H, outfit, acc) {
    var CW = Math.round(H * 1.5), CH = Math.round(H * 1.16), oy = CH - H;
    var W = H * asp(outfit), ox = (CW - W) / 2, hx = ox + W * (HX[outfit] || 0.497);
    el.style.left = px(cx - CW / 2); el.style.top = px(baseY - CH);
    el.style.width = px(CW); el.style.height = px(CH);
    var back = "", front = "";
    D.slots.forEach(function (s) {
      var n = acc && acc[s[0]], a = n && S.own[n] && ANC[n];
      if (!a) return;
      var w = a[2] * H, h = w / asp(n), x = hx + a[0] * H - w / 2, y = a[1] === null ? oy + H - h + 0.01 * H : oy + a[1] * H;
      var t = '<img src="' + img(n) + '" style="left:' + px(x) + ";top:" + px(y) + ";width:" + px(w) + ";height:" + px(h) + '" alt="">';
      if (a[3]) back += t; else front += t;
    });
    el.innerHTML = back + '<img src="' + img(outfit) + '" style="left:' + px(ox) + ";top:" + px(oy) + ";width:" + px(W) + ";height:" + px(H) + '" alt="">' + front;
  }

  // ------------------------------------------------------------------ rooms
  function roomList(r) {
    var best = {}, out = [];
    D.items.forEach(function (it) {
      if (it.room !== r || !S.own[it.id]) return;
      if (it.g) { if (!best[it.g] || it.price > best[it.g].price) best[it.g] = it; return; }
      out.push(it);
    });
    for (var g in best) if (best.hasOwnProperty(g)) out.push(best[g]);
    out.sort(function (a, b) { return a.p[3] - b.p[3]; });
    return out;
  }
  function roomDecor(r) { var s = 0; roomList(r).forEach(function (it) { s += it.sang; }); return s; }
  function roomTotal(r) { var n = 0; D.items.forEach(function (it) { if (it.room === r) n++; }); return n; }
  function roomOwned(r) { var n = 0; D.items.forEach(function (it) { if (it.room === r && S.own[it.id]) n++; }); return n; }
  function roomHtml(r) {
    return roomList(r).map(function (it) {
      var h = 7.2 * it.p[2], w = h * asp(it.id), x = 12.8 * it.p[0] - w / 2, y = 720 - 7.2 * it.p[1] - h;
      return '<img src="' + img(it.id) + '" style="left:' + px(x) + ";top:" + px(y) + ";width:" + px(w) + ";height:" + px(h) + '" alt="">';
    }).join("");
  }
  function roomName(r) { return D.rooms[r - 1][1]; }

  // ------------------------------------------------------------------ glam (for the livestream)
  function outfitGlam() {
    var g = IT[S.outfit].sang;
    D.slots.forEach(function (s) { var n = S.acc[s[0]]; if (n && S.own[n]) g += IT[n].sang; });
    D.items.forEach(function (it) { if (it.cat === "gear" && S.own[it.id]) g += it.sang; });
    return g;
  }
  function glam(r) { return outfitGlam() + Math.floor(roomDecor(r) / 2); }

  // ------------------------------------------------------------------ home
  function renderHome() {
    drawGirl($("homeNa"), 250, 704, 510, S.outfit, S.acc);
    $("stats").innerHTML =
      '<div class="rank">🏅 ' + rankOf(S.likes) + "</div>" +
      [["⭐ Sao", S.stars], ["✔ Câu đúng", S.ok], ["🔤 Từ đúng", S.tvOk || 0], ["✖ Câu sai", S.bad], ["📺 Lần live", S.lives], ["👀 Xem nhiều nhất", S.maxView],
        ["❤ Tổng tim", S.likes], ["🌹 Hoa hồng", S.roses]].map(function (r) {
        return '<div class="r"><span>' + r[0] + "</span><b>" + fmt(r[1]) + "</b></div>";
      }).join("");
  }
  function goHome() { stopSay(); MP.show("home"); }

  // ------------------------------------------------------------------ choose a lesson
  function renderPick() {
    Array.prototype.forEach.call($("pickMode").children, function (b) { b.classList.toggle("sel", b.getAttribute("data-v") === S.mode); });
    Array.prototype.forEach.call($("pickLvl").children, function (b) { b.classList.toggle("sel", +b.getAttribute("data-v") === S.lvl); });
    $("pickStars").textContent = starsTxt();
  }

  // ------------------------------------------------------------------ questions
  // n numbers, every partial result stays within 0..10
  function makeQ(mode, n) {
    for (var tries = 0; tries < 400; tries++) {
      var ops = [], nums = [], i, cur, ok = true;
      for (i = 1; i < n; i++) ops.push(mode === "add" ? "+" : mode === "sub" ? "-" : (Math.random() < 0.5 ? "+" : "-"));
      if (mode === "mix" && n >= 3 && ops.indexOf("+") < 0) ops[rnd(0, n - 2)] = "+";
      if (mode === "mix" && n >= 3 && ops.indexOf("-") < 0) ops[rnd(0, n - 2)] = "-";
      cur = rnd(ops[0] === "+" ? 0 : 1, 10);
      if (Math.random() < 0.85 && cur === 0) cur = rnd(1, 5);
      nums.push(cur);
      for (i = 0; i < ops.length; i++) {
        var b;
        if (ops[i] === "+") {
          if (cur >= 10) { ok = false; break; }
          b = rnd(1, 10 - cur);
          cur += b;
        } else {
          if (cur < 1) { ok = false; break; }
          b = rnd(1, cur);
          cur -= b;
        }
        nums.push(b);
      }
      if (!ok) continue;
      // keep sums of more numbers small enough to count, and avoid too many zero answers
      if (cur === 0 && Math.random() < 0.6) continue;
      var text = D.words[nums[0]];
      for (i = 0; i < ops.length; i++) text += (ops[i] === "+" ? " cộng " : " trừ ") + D.words[nums[i + 1]];
      return { nums: nums, ops: ops, ans: cur, key: nums.join(",") + ops.join(""), text: text + " bằng mấy?" };
    }
    return { nums: [1, 1], ops: ["+"], ans: 2, key: "1,1+", text: "một cộng một bằng mấy?" };
  }
  function choices(ans) {
    var c = [ans], cand = shuffle([ans - 1, ans + 1, ans - 2, ans + 2, ans - 3, ans + 3, ans + 4, ans - 4]);
    for (var i = 0; i < cand.length && c.length < 4; i++) if (cand[i] >= 0 && cand[i] <= 10 && c.indexOf(cand[i]) < 0) c.push(cand[i]);
    return c.sort(function (a, b) { return a - b; });
  }

  // ------------------------------------------------------------------ the lesson
  var Q = null, qTimer = 0;
  function startQuiz() {
    stopSay();
    var n = [2, 3, 4][S.lvl] || 2, seen = {}, list = [];
    while (list.length < 10) {
      var q = makeQ(S.mode, n);
      if (seen[q.key] && Object.keys(seen).length < 60) continue;
      seen[q.key] = 1; q.obj = pick(D.objects); list.push(q);
    }
    Q = { i: 0, list: list, ok: 0, bad: 0, earned: 0, lock: false, marks: [] };
    MP.song("hoc");
    MP.show("quiz");
    showQ();
  }
  function setNa(pose, text) {
    $("qNaImg").src = img(pose);
    var b = $("qSay");
    if (text) { b.textContent = text; b.style.display = "block"; } else b.style.display = "none";
  }
  function renderDots() {
    var h = "";
    for (var i = 0; i < 10; i++) h += '<span class="' + (Q.marks[i] || (i === Q.i ? "now" : "")) + '"></span>';
    $("qDots").innerHTML = h;
  }
  function showQ() {
    var q = Q.list[Q.i], i, h = "";
    Q.lock = false;
    $("qNum").textContent = "Câu " + (Q.i + 1) + "/10";
    $("qStars").textContent = starsTxt();
    renderDots();
    h = "<span>" + q.nums[0] + "</span>";
    for (i = 0; i < q.ops.length; i++) h += '<span class="op">' + (q.ops[i] === "+" ? "+" : "−") + "</span><span>" + q.nums[i + 1] + "</span>";
    $("qExpr").innerHTML = h + '<span class="op">=</span><span class="q">?</span>';
    // pictures to count
    var cols = 0, two = false, ar = asp(q.obj);
    q.nums.forEach(function (v) { cols += Math.max(1, Math.min(5, v)); if (v > 5) two = true; });
    var s = Math.floor(((880 - q.ops.length * 60 - q.nums.length * 16) / cols - 4) / ar);
    s = Math.max(24, Math.min(two ? 66 : 96, s));
    var w = Math.round(s * ar), ph = "";
    q.nums.forEach(function (v, k) {
      if (k) ph += '<div class="sop">' + (q.ops[k - 1] === "+" ? "+" : "−") + "</div>";
      var g = '<div class="grp' + (k && q.ops[k - 1] === "-" ? " minus" : "") + '" style="width:' + (Math.max(1, Math.min(5, v)) * (w + 4) + 18) + 'px">';
      for (var j = 0; j < v; j++) g += '<img src="' + img(q.obj) + '" style="height:' + s + "px;width:" + w + 'px" alt="">';
      if (!v) g += '<div style="width:' + s + "px;height:" + s + 'px"></div>';
      ph += g + "</div>";
    });
    $("qPics").innerHTML = ph;
    $("qHint").innerHTML = "";
    $("qAns").innerHTML = choices(q.ans).map(function (c) { return '<div class="btn" data-act="ans" data-v="' + c + '">' + c + "</div>"; }).join("");
    setNa("na_think", "");
    MP.setFocus($("qAns").children[0]);
    clearTimeout(qTimer);
    qTimer = setTimeout(function () { if (Q && !Q.lock) say(q.text); }, 1000);
  }
  function hint() {
    if (!Q || Q.lock) return;
    var q = Q.list[Q.i], dots = [], cols = ["#ff6fa8", "#5cb8ff", "#ffc23a", "#7bd66a"];
    for (var j = 0; j < q.nums[0]; j++) dots.push({ c: cols[0], x: false });
    q.ops.forEach(function (op, k) {
      var v = q.nums[k + 1];
      if (op === "+") for (var a = 0; a < v; a++) dots.push({ c: cols[(k + 1) % 4], x: false });
      else for (var b = dots.length - 1; b >= 0 && v > 0; b--) if (!dots[b].x) { dots[b].x = true; v--; }
    });
    var sz = dots.length > 16 ? 30 : dots.length > 10 ? 40 : 50;
    $("qHint").innerHTML = dots.map(function (d) {
      return '<div class="dot' + (d.x ? " x" : "") + '" style="background:' + d.c + ";width:" + sz + "px;height:" + sz + 'px"></div>';
    }).join("");
    setNa("na_think", "Đếm các chấm còn lại nhé!");
    say(q.ops.indexOf("-") >= 0 ? "Mình cùng đếm các chấm tròn không bị gạch nhé" : "Mình cùng đếm tất cả chấm tròn nhé");
  }
  function answer(v, btn) {
    if (!Q || Q.lock) return;
    Q.lock = true;
    clearTimeout(qTimer);
    stopSay();
    var q = Q.list[Q.i];
    Array.prototype.forEach.call($("qAns").children, function (b) { if (+b.getAttribute("data-v") === q.ans) b.classList.add("right"); });
    if (v === q.ans) {
      var gain = [1, 2, 3][S.lvl] || 1;
      S.stars += gain; S.ok++; Q.ok++; Q.earned += gain;
      Q.marks[Q.i] = "ok";
      var p = pick(D.praise);
      setNa(pick(["na_clap", "na_jump", "na_star"]), p + " +" + gain + " ⭐");
      confetti();
      MP.play("win");
      save();
      $("qStars").textContent = starsTxt();
      renderDots();
      var t0 = Date.now();
      var sq = Q;
      say(p, function () { setTimeout(function () { if (Q === sq) nextQ(); }, Math.max(200, 1500 - (Date.now() - t0))); });
    } else {
      if (btn) btn.classList.add("wrong");
      if (S.stars > 0) { S.stars--; Q.earned--; }
      S.bad++; Q.bad++;
      Q.marks[Q.i] = "bad";
      setNa("na_sad", "Chưa đúng rồi! Đáp án là " + q.ans);
      MP.play("lose");
      save();
      $("qStars").textContent = starsTxt();
      renderDots();
      var sq2 = Q;
      say("Chưa đúng rồi, đáp án là " + D.words[q.ans] + " nhé", function () { setTimeout(function () { if (Q === sq2) nextQ(); }, 700); });
    }
  }
  function nextQ() {
    if (!Q || MP.current !== "quiz") return;
    Q.i++;
    if (Q.i >= 10) finishQuiz(); else showQ();
  }
  function finishQuiz() {
    var q = Q;
    setNa("na_star", "Xong rồi!");
    MP.song("thuong", true);
    confetti(70);
    var msg = "Bé làm đúng " + q.ok + " trên 10 câu.";
    say(msg + (q.ok >= 8 ? " Giỏi lắm!" : q.ok >= 5 ? " Cố gắng thêm nhé!" : " Mình học lại nhé!"));
    MP.dialog(q.ok >= 8 ? "🎉 Giỏi quá!" : "🌟 Hoàn thành!",
      '<div style="font-size:26px;margin:4px 0">✔ Đúng <b>' + q.ok + "</b>/10 · ✖ Sai <b>" + q.bad + "</b></div>" +
      '<div style="font-size:24px">⭐ Sao kiếm được: <b>' + (q.earned >= 0 ? "+" : "") + q.earned + "</b> · Đang có <b>" + fmt(S.stars) + "</b> sao</div>",
      [["▶ Học tiếp", startQuiz], ["🛍 Đi mua đồ", function () { openShop("outfit", "home"); }], ["🏠 Màn hình chính", goHome]],
      { html: true, onCancel: goHome });
  }
  function quitQuiz() {
    MP.dialog("Thôi học?", "Sao đã nhận vẫn được giữ nguyên.", [["▶ Học tiếp", function () { MP.setFocus($("qAns").children[0]); }], ["🏠 Về màn hình chính", function () { Q = null; goHome(); }]],
      { onCancel: function () { MP.setFocus($("qAns").children[0]); } });
  }

  // ------------------------------------------------------------------ Tiếng Việt: fill in the missing letters
  var VFAM = [["a", "à", "á", "ả", "ã", "ạ"], ["ă", "ằ", "ắ", "ẳ", "ẵ", "ặ"], ["â", "ầ", "ấ", "ẩ", "ẫ", "ậ"], ["e", "è", "é", "ẻ", "ẽ", "ẹ"],
    ["ê", "ề", "ế", "ể", "ễ", "ệ"], ["i", "ì", "í", "ỉ", "ĩ", "ị"], ["o", "ò", "ó", "ỏ", "õ", "ọ"], ["ô", "ồ", "ố", "ổ", "ỗ", "ộ"],
    ["ơ", "ờ", "ớ", "ở", "ỡ", "ợ"], ["u", "ù", "ú", "ủ", "ũ", "ụ"], ["ư", "ừ", "ứ", "ử", "ữ", "ự"], ["y", "ỳ", "ý", "ỷ", "ỹ", "ỵ"]];
  var VHAT = [[0, 1, 2], [3, 4], [6, 7, 8], [9, 10]]; // a/ă/â, e/ê, o/ô/ơ, u/ư share a base
  var CONS = "bcdđghklmnpqrstvx".split("");
  var CPAIR = { d: "đ", "đ": "d", b: "p", p: "b", n: "m", m: "n", l: "n", s: "x", x: "s", r: "d", c: "k", k: "c", g: "h", h: "g", t: "đ", v: "b" };
  function famOf(ch) { for (var i = 0; i < VFAM.length; i++) { var j = VFAM[i].indexOf(ch); if (j >= 0) return [i, j]; } return null; }
  function lookAlikes(ch) { // letters a child could mix up with ch
    var f = famOf(ch), out = [];
    if (f) {
      VFAM[f[0]].forEach(function (x) { if (x !== ch) out.push(x); });
      VHAT.forEach(function (grp) { if (grp.indexOf(f[0]) >= 0) grp.forEach(function (k) { if (k !== f[0]) out.push(VFAM[k][f[1]]); }); });
    } else {
      if (CPAIR[ch]) out.push(CPAIR[ch]);
      out.push(pick(CONS));
    }
    return out.filter(function (x) { return x !== ch; });
  }
  function cs(t) { return S.tvCase === "upper" ? t.toUpperCase() : t; }
  var TV = null, tvTimer = 0;
  function makeTvQ(w) {
    var word = w[0].normalize ? w[0].normalize("NFC") : w[0], chars = word.split(""), letters = [];
    chars.forEach(function (c, i) { if (c !== " ") letters.push(i); });
    var n = S.tvLvl === 2 ? letters.length : S.tvLvl === 1 ? Math.min(letters.length - 1, rnd(3, 4)) : Math.min(letters.length - 1, letters.length >= 4 ? rnd(1, 2) : 1);
    var blanks = S.tvLvl === 2 ? letters.slice() : shuffle(letters.slice()).slice(0, Math.max(1, n)).sort(function (a, b) { return a - b; });
    var need = blanks.map(function (i) { return chars[i]; }), tiles = need.slice();
    var want = S.tvLvl === 2 ? Math.min(16, need.length + 4) : S.tvLvl === 1 ? 8 : 6, guard = 0;
    while (tiles.length < want && guard++ < 200) {
      var src = pick(need), alt = pick(lookAlikes(src).concat([pick(CONS)]));
      if (alt && tiles.indexOf(alt) < 0) tiles.push(alt);
    }
    return { w: w, word: word, chars: chars, blanks: blanks, tiles: shuffle(tiles), fill: [], hints: 0 };
  }
  function startTv() {
    stopSay();
    var pool = shuffle(D.vocab.slice()).slice(0, 10);
    TV = { i: 0, list: pool.map(makeTvQ), ok: 0, bad: 0, earned: 0, lock: false, marks: [] };
    MP.song("hoc");
    MP.show("tv");
    showTv();
  }
  function tvNa(pose, text) {
    $("tvNaImg").src = img(pose);
    var b = $("tvSay");
    if (text) { b.textContent = text; b.style.display = "block"; } else b.style.display = "none";
  }
  function tvSlots(result) {
    var q = TV.list[TV.i], n = q.chars.length, sz = Math.max(40, Math.min(84, Math.floor(560 / n) - 6)), h = "";
    var cur = q.fill.length;
    q.chars.forEach(function (c, i) {
      if (c === " ") { h += '<div class="gap"></div>'; return; }
      var bi = q.blanks.indexOf(i), cls = "sl", t = c;
      if (bi < 0) cls += " fix";
      else {
        t = bi < q.fill.length ? q.fill[bi] : "";
        cls += " blank" + (bi === cur && !result ? " cur" : "");
        if (result) cls += t === c ? " ok" : " no";
      }
      h += '<div class="' + cls + '" style="width:' + sz + "px;height:" + Math.round(sz * 1.2) + "px;font-size:" + Math.round(sz * 0.82) + "px;line-height:" + Math.round(sz * 1.15) + 'px">' + MP.esc(cs(t)) + "</div>";
    });
    $("tvSlots").innerHTML = h;
  }
  function tvTiles() {
    var q = TV.list[TV.i], used = {}, h = "";
    q.fill.forEach(function (c, k) { used[q.fillIdx[k]] = 1; });
    q.tiles.forEach(function (c, i) {
      h += '<div class="btn' + (used[i] ? " used" : ["", " blue", " purple", " green"][i % 4]) + '" data-act="tvTile" data-v="' + i + '">' + MP.esc(cs(c)) + "</div>";
    });
    $("tvTiles").innerHTML = h;
    $("tvTiles").className = q.tiles.length > 12 ? "s" : q.tiles.length > 8 ? "m" : "";
  }
  function tvDots() {
    var h = "";
    for (var i = 0; i < 10; i++) h += '<span class="' + (TV.marks[i] || (i === TV.i ? "now" : "")) + '"></span>';
    $("tvDots").innerHTML = h;
  }
  function firstTile() { var b = $("tvTiles").querySelector(".btn:not(.used)"); if (b) MP.setFocus(b); }
  function showTv() {
    var q = TV.list[TV.i];
    q.fill = []; q.fillIdx = [];
    TV.lock = false;
    $("tvNum").textContent = "Câu " + (TV.i + 1) + "/10";
    $("tvStars").textContent = starsTxt();
    $("tvImg").src = img(q.w[2]);
    $("tvTopic").textContent = "Chủ đề: " + q.w[1];
    $("tvFix").textContent = "";
    tvDots(); tvSlots(); tvTiles();
    tvNa("na_read", "");
    firstTile();
    clearTimeout(tvTimer);
    tvTimer = setTimeout(function () { if (TV && !TV.lock) say("Đây là " + q.word + ". Bé điền chữ còn thiếu nhé."); }, 900);
  }
  function tvTile(i) {
    if (!TV || TV.lock) return;
    var q = TV.list[TV.i];
    if (q.fillIdx.indexOf(i) >= 0 || q.fill.length >= q.blanks.length) return;
    q.fill.push(q.tiles[i]); q.fillIdx.push(i);
    MP.play("move");
    tvSlots(); tvTiles();
    if (q.fill.length >= q.blanks.length) checkTv(); else firstTile();
  }
  function tvBack() {
    if (!TV || TV.lock) return;
    var q = TV.list[TV.i];
    if (!q.fill.length) return;
    q.fill.pop(); q.fillIdx.pop();
    tvSlots(); tvTiles(); firstTile();
  }
  function tvHint() {
    if (!TV || TV.lock) return;
    var q = TV.list[TV.i], k = q.fill.length;
    if (k >= q.blanks.length) return;
    // put the right letter in the next blank, from the tiles
    var want = q.chars[q.blanks[k]], idx = -1;
    q.tiles.forEach(function (c, i) { if (idx < 0 && c === want && q.fillIdx.indexOf(i) < 0) idx = i; });
    if (idx < 0) return;
    q.hints++;
    tvNa("na_idea", "Chữ tiếp theo là \"" + cs(want) + "\"");
    say("Chữ tiếp theo là " + want);
    tvTile(idx);
  }
  function checkTv() {
    var q = TV.list[TV.i];
    TV.lock = true;
    clearTimeout(tvTimer);
    var right = true;
    q.blanks.forEach(function (bi, k) { if (q.fill[k] !== q.chars[bi]) right = false; });
    tvSlots(true);
    if (right) {
      var gain = Math.max(1, ([1, 2, 3][S.tvLvl] || 1) - q.hints);
      S.stars += gain; S.ok++; S.tvOk = (S.tvOk || 0) + 1; TV.ok++; TV.earned += gain;
      TV.marks[TV.i] = "ok";
      var p = pick(D.praise);
      tvNa(pick(["na_clap", "na_jump", "na_star", "na_medal"]), p + " +" + gain + " ⭐");
      confetti(); MP.play("win"); save();
      $("tvStars").textContent = starsTxt(); tvDots();
      var t0 = Date.now();
      var sess = TV;
      say(p + " " + q.word, function () { setTimeout(function () { if (TV === sess) nextTv(); }, Math.max(300, 1600 - (Date.now() - t0))); });
    } else {
      if (S.stars > 0) { S.stars--; TV.earned--; }
      S.bad++; TV.bad++;
      TV.marks[TV.i] = "bad";
      $("tvFix").textContent = "Đúng là: " + cs(q.word);
      tvNa("na_hug", "Chưa đúng rồi! Cùng đọc lại nhé");
      MP.play("lose"); save();
      $("tvStars").textContent = starsTxt(); tvDots();
      var sess2 = TV;
      say("Chưa đúng rồi. Đây là chữ " + q.word, function () { setTimeout(function () { if (TV === sess2) nextTv(); }, 1200); });
    }
  }
  function nextTv() {
    if (!TV || MP.current !== "tv") return;
    TV.i++;
    if (TV.i >= 10) finishTv(); else showTv();
  }
  function finishTv() {
    var q = TV;
    tvNa("na_medal", "Xong rồi!");
    MP.song("thuong", true);
    confetti(70);
    var msg = "Bé điền đúng " + q.ok + " trên 10 từ.";
    say(msg + (q.ok >= 8 ? " Giỏi lắm!" : q.ok >= 5 ? " Cố gắng thêm nhé!" : " Mình học lại nhé!"));
    MP.dialog(q.ok >= 8 ? "🎉 Giỏi quá!" : "🌟 Hoàn thành!",
      '<div style="font-size:26px;margin:4px 0">✔ Đúng <b>' + q.ok + "</b>/10 · ✖ Sai <b>" + q.bad + "</b></div>" +
      '<div style="font-size:24px">⭐ Sao kiếm được: <b>' + (q.earned >= 0 ? "+" : "") + q.earned + "</b> · Đang có <b>" + fmt(S.stars) + "</b> sao</div>",
      [["▶ Học tiếp", startTv], ["🛍 Đi mua đồ", function () { openShop("outfit", "home"); }], ["🏠 Màn hình chính", goHome]],
      { html: true, onCancel: goHome });
  }
  function quitTv() {
    MP.dialog("Thôi học?", "Sao đã nhận vẫn được giữ nguyên.", [["▶ Học tiếp", firstTile], ["🏠 Về màn hình chính", function () { TV = null; goHome(); }]],
      { onCancel: firstTile });
  }
  function renderPickTv() {
    Array.prototype.forEach.call($("pickCase").children, function (b) { b.classList.toggle("sel", b.getAttribute("data-v") === S.tvCase); });
    Array.prototype.forEach.call($("pickTvLvl").children, function (b) { b.classList.toggle("sel", +b.getAttribute("data-v") === S.tvLvl); });
    $("pickTvStars").textContent = starsTxt();
  }

  // ------------------------------------------------------------------ house
  var NA_SPOT = { 1: 50, 2: 61, 3: 47, 4: 67 };
  function openHouse(r) {
    if (r) S.room = r;
    MP.show("house");
    renderHouse();
  }
  function renderHouse(keepFocus) {
    var r = S.room;
    $("house").style.backgroundImage = "url(img/room" + r + ".jpg)";
    $("houseItems").innerHTML = roomHtml(r) + '<div class="girl" id="houseNa"></div>';
    drawGirl($("houseNa"), 12.8 * NA_SPOT[r], 712, 300, S.outfit, S.acc);
    $("houseInfo").textContent = roomName(r) + " · " + roomOwned(r) + "/" + roomTotal(r) + " món · ✨ " + roomDecor(r);
    $("houseStars").textContent = starsTxt();
    var h = D.rooms.map(function (x) { return '<div class="btn' + (x[0] === r ? " sel" : "") + (x[0] % 2 ? " blue" : " purple") + '" data-act="room" data-v="' + x[0] + '">' + x[1] + "</div>"; }).join("");
    h += '<div class="btn green" data-act="shopRoom">🛍 Mua đồ</div><div class="btn white" data-act="home">⬅ Về</div>';
    $("houseBar").innerHTML = h;
    if (!keepFocus) MP.setFocus($("houseBar").children[r - 1]);
    else MP.setFocus($("houseBar").querySelector('[data-v="' + r + '"]'));
  }

  // ------------------------------------------------------------------ shop
  var shopCat = "outfit", shopBack = "home";
  function openShop(cat, back) {
    shopCat = cat || shopCat; shopBack = back || "home";
    MP.show("shop");
    renderShop();
    MP.setFocus($("shopCats").querySelector('[data-v="' + shopCat + '"]'));
  }
  function cardHtml(it, mode) {
    var own = !!S.own[it.id], wear = own && (S.outfit === it.id || S.acc[it.slot] === it.id);
    var cls = "btn icard" + (wear ? " wear" : own ? " own" : S.stars < it.price ? " poor" : "");
    var pr = wear ? (it.cat === "outfit" ? "👗 Đang mặc" : "🎀 Đang đeo") : own ? "✔ Đã có" : "⭐ " + it.price;
    return '<div class="' + cls + '" data-act="item" data-id="' + it.id + '"><div class="pic"><img src="' + img(it.id) + '" alt=""></div>' +
      '<div class="nm">' + it.name + '</div><div class="pr">' + pr + "<i>✨" + it.sang + "</i></div></div>";
  }
  function renderShop() {
    $("shopStars").textContent = starsTxt();
    $("shopCats").innerHTML = D.cats.map(function (c) {
      var n = 0, t = 0;
      D.items.forEach(function (it) { if (it.cat === c[0]) { t++; if (S.own[it.id]) n++; } });
      return '<div class="btn' + (c[0] === shopCat ? " sel" : "") + '" data-act="cat" data-v="' + c[0] + '">' + c[1] + ' <small style="opacity:.8">' + n + "/" + t + "</small></div>";
    }).join("");
    $("shopList").innerHTML = D.items.filter(function (it) { return it.cat === shopCat; }).map(function (it) { return cardHtml(it); }).join("");
    $("shopGrid").scrollTop = 0;
  }
  function where(it) {
    if (it.room) return "Đã đặt ở " + roomName(it.room).replace(/^\S+ /, "");
    if (it.cat === "gear") return "Dùng khi livestream";
    return "";
  }
  function itemClick(id, el) {
    var it = IT[id]; if (!it) return;
    var back = MP.current;
    function refocus() {
      if (back === "shop") renderShop(); else renderCloset();
      var f = $(back === "shop" ? "shopList" : "closetList").querySelector('[data-id="' + id + '"]');
      if (f) MP.setFocus(f);
    }
    if (S.own[id]) {
      if (it.cat === "outfit") { S.outfit = id; save(); MP.toast("👗 Na mặc " + it.name, 1800); MP.play("move"); refocus(); return; }
      if (it.cat === "acc") {
        S.acc[it.slot] = S.acc[it.slot] === id ? "" : id; save();
        MP.toast(S.acc[it.slot] ? "🎀 Na đeo " + it.name : "Đã tháo " + it.name, 1800); MP.play("move"); refocus(); return;
      }
      MP.toast("✔ " + it.name + " đã có rồi. " + where(it), 2400);
      return;
    }
    if (S.stars < it.price) {
      MP.play("lose");
      MP.dialog("Chưa đủ sao", it.name + " cần " + it.price + " ⭐. Na đang có " + S.stars + " ⭐.\nHọc toán thêm để kiếm " + (it.price - S.stars) + " sao nữa nhé!",
        [["📚 Đi học toán", function () { MP.show("pick"); }], ["OK", function () { if (el) MP.setFocus(el); }]], { onCancel: function () { if (el) MP.setFocus(el); } });
      return;
    }
    MP.dialog("Mua " + it.name + "?",
      '<img src="' + img(id) + '" style="max-height:150px;max-width:220px;display:block;margin:0 auto 6px" alt=""><div style="font-size:22px">Giá <b>' + it.price + " ⭐</b> · Độ sang ✨" + it.sang + "</div>",
      [["🛒 Mua", function () {
        S.stars -= it.price; S.own[id] = 1;
        if (it.cat === "outfit") S.outfit = id;
        if (it.cat === "acc") S.acc[it.slot] = id;
        save();
        MP.play("coin"); confetti(30);
        MP.toast("🎉 Đã mua " + it.name + "! " + (it.cat === "outfit" ? "Na mặc luôn rồi." : it.cat === "acc" ? "Na đeo luôn rồi." : where(it)), 2600);
        refocus();
      }], ["Thôi", function () { if (el) MP.setFocus(el); }]],
      { html: true, onCancel: function () { if (el) MP.setFocus(el); } });
  }

  // ------------------------------------------------------------------ closet
  var closetTab = "outfit";
  function openCloset() { MP.show("closet"); renderCloset(); MP.setFocus($("closetTabs").querySelector(".sel")); }
  function renderCloset() {
    $("closetStars").textContent = starsTxt();
    drawGirl($("closetGirl"), 190, 585, 460, S.outfit, S.acc);
    $("closetGlam").textContent = "✨ Độ sang đồ: " + outfitGlam();
    var tabs = [["outfit", "👗 Quần áo"]].concat(D.slots.map(function (s) {
      return [s[0], ({ head: "👑 Đầu", face: "🕶 Kính", neck: "📿 Cổ", hand: "👜 Tay", back: "🧚 Lưng", pet: "🐱 Thú cưng" })[s[0]]];
    }));
    $("closetTabs").innerHTML = tabs.map(function (t) { return '<div class="btn' + (t[0] === closetTab ? " sel" : "") + (t[0] === "outfit" ? "" : " purple") + '" data-act="ctab" data-v="' + t[0] + '">' + t[1] + "</div>"; }).join("");
    var list = D.items.filter(function (it) { return closetTab === "outfit" ? it.cat === "outfit" : it.cat === "acc" && it.slot === closetTab; });
    list.sort(function (a, b) { return (S.own[b.id] ? 1 : 0) - (S.own[a.id] ? 1 : 0) || a.price - b.price; });
    var h = closetTab === "outfit" ? "" : '<div class="btn icard' + (S.acc[closetTab] ? "" : " wear") + '" data-act="unwear"><div class="pic" style="font-size:80px">🚫</div><div class="nm">Không đeo</div><div class="pr">&nbsp;</div></div>';
    $("closetList").innerHTML = h + list.map(function (it) { return cardHtml(it); }).join("");
  }

  // ------------------------------------------------------------------ livestream
  var L = null;
  function liveAsk() {
    MP.dialog("📺 Live ở phòng nào?", "Độ sang càng cao (quần áo, phụ kiện, đồ live, đồ trong phòng) càng nhiều người xem và quà.",
      D.rooms.map(function (r) { return [r[1] + " ✨" + glam(r[0]), function () { startLive(r[0]); }]; }).concat([["Thôi", null]]));
  }
  function gearOwned(id) { return !!S.own[id]; }
  function startLive(r) {
    stopSay();
    S.liveRoom = r;
    var songs = ["live1", "live2", "live3", "live4", "live5", "live6", "live7"].filter(function (s) { return s !== S.lastSong; });
    var song = pick(songs); S.lastSong = song;
    var G = glam(r);
    L = { r: r, G: G, t: 0, v: 0, maxV: 0, heart: 0, like: 0, rose: 0, clap: 0, gift: 0, crown: 0,
      target: Math.round((6 + G * G * 0.9 + G * 6) * (0.85 + Math.random() * 0.3)), nextCmt: 1.5, timer: 0, end: 60, giftT: 0 };
    $("live").style.backgroundImage = "url(img/room" + r + ".jpg)";
    var h = roomHtml(r), gx = function (id, x, base, H, z) {
      var w = H * asp(id);
      return '<img src="' + img(id) + '" style="left:' + px(x - w / 2) + ";top:" + px(base - H) + ";width:" + px(w) + ";height:" + px(H) + ";z-index:" + z + '" alt="">';
    };
    h += '<div style="position:absolute;left:0;top:0;width:1280px;height:720px;z-index:4">';
    if (gearOwned("backdrop")) h += gx("backdrop", 640, 640, 560, 1);
    if (gearOwned("ledheart")) h += gx("ledheart", 470, 700, 190, 3);
    if (gearOwned("ringlight")) h += gx("ringlight", 820, 712, 380, 3);
    h += '<div class="girl sway" id="liveNa" style="z-index:2"></div>';
    if (gearOwned("mic")) h += gx("mic", 545, 712, 230, 4);
    if (gearOwned("camera")) h += gx("camera", 960, 712, 300, 4);
    h += gx("tripod", 330, 712, 300, 4);
    h += "</div>";
    $("liveItems").innerHTML = h;
    drawGirl($("liveNa"), 640, 700, 430, S.outfit, S.acc);
    $("liveCmts").innerHTML = ""; $("liveFx").innerHTML = ""; $("liveGift").style.display = "none";
    MP.show("live");
    MP.song(song, true);
    addCmt("Mplay", "Na bắt đầu live rồi! 🎉");
    liveUi();
    L.timer = setInterval(liveTick, 250);
  }
  function addCmt(who, text) {
    var box = $("liveCmts"), d = document.createElement("div");
    d.innerHTML = "<b>" + MP.esc(who) + "</b>" + MP.esc(text);
    box.appendChild(d);
    while (box.children.length > 6) box.removeChild(box.firstChild);
  }
  function fx(name) {
    var box = $("liveFx"); if (box.children.length > 26) return;
    var d = document.createElement("img");
    d.src = img(name); d.style.left = rnd(0, 96) + "px";
    d.style.webkitAnimationDuration = d.style.animationDuration = (2.2 + Math.random()) + "s";
    box.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 3400);
  }
  function giftBanner(text) {
    var g = $("liveGift"); g.textContent = text; g.style.display = "block";
    clearTimeout(L.giftT); L.giftT = setTimeout(function () { g.style.display = "none"; }, 2200);
  }
  function liveUi() {
    $("liveView").textContent = "👀 " + fmt(Math.round(L.v));
    $("liveRank").textContent = "🏅 " + rankOf(S.likes + L.heart + L.like);
    var left = Math.max(0, Math.ceil(L.end - L.t));
    $("liveTime").textContent = "⏱ 0:" + (left < 10 ? "0" : "") + left;
    $("liveCount").innerHTML = "<div>❤ " + fmt(L.heart) + "</div><div>👍 " + fmt(L.like) + "</div><div>🌹 " + fmt(L.rose) + "</div><div>👏 " + fmt(L.clap) + "</div><div>🎁 " + fmt(L.gift) + "</div>";
  }
  function chance(x) { // x events expected in this tick: returns a whole number
    var n = Math.floor(x); if (Math.random() < x - n) n++; return n;
  }
  function liveTick() {
    if (!L || MP.current !== "live") return;
    if (MP.dialogOpen()) return;
    var dt = 0.25, G = L.G;
    L.t += dt;
    var ramp = Math.min(1, L.t / 22) * (L.t > L.end - 8 ? 1 + (L.end - L.t) * 0.0 : 1);
    var want = L.target * ramp * (0.9 + Math.random() * 0.2);
    L.v += (want - L.v) * 0.09 + (Math.random() - 0.4) * Math.max(1, L.v * 0.02);
    if (L.v < 1 && L.t > 1) L.v = 1;
    if (L.v > L.maxV) L.maxV = Math.round(L.v);
    var v = L.v;
    var nh = chance(v * 0.03 * dt * 4 / 4 + 0.15), nl = chance(v * 0.012 * dt + 0.05), nr = chance((G * 0.02 + v * 0.0004) * dt),
      nc = chance(v * 0.006 * dt + 0.03), ng = chance(G * 0.004 * dt);
    L.heart += nh; L.like += nl; L.rose += nr; L.clap += nc;
    if (nh) fx("g_heart");
    if (nl) fx("g_like");
    if (nr) { fx("g_rose"); if (Math.random() < 0.3) giftBanner("🌹 " + pick(D.names) + " tặng Na hoa hồng!"); }
    if (nc && Math.random() < 0.6) fx("g_clap");
    if (ng) { L.gift += ng; fx("g_gift"); giftBanner("🎁 " + pick(D.names) + " tặng Na hộp quà!"); MP.play("coin"); }
    if (G >= 30 && Math.random() < 0.004 * dt * 4) { L.crown++; L.gift++; fx("g_crown"); giftBanner("👑 " + pick(D.names) + " tặng Na vương miện vàng!"); MP.play("win"); }
    if (L.t >= L.nextCmt) {
      var it = IT[S.outfit];
      var c = Math.random() < 0.15 ? it.name + " đẹp quá!" : pick(D.comments);
      addCmt(pick(D.names), c);
      L.nextCmt = L.t + Math.max(0.8, 3.2 - Math.log(1 + v) * 0.35) + Math.random() * 1.2;
    }
    liveUi();
    if (L.t >= L.end) endLive();
  }
  function endLive() {
    if (!L) return;
    clearInterval(L.timer); clearTimeout(L.giftT);
    var l = L, before = rankOf(S.likes);
    L = null;
    S.lives++; S.maxView = Math.max(S.maxView, l.maxV); S.likes += l.heart + l.like; S.roses += l.rose;
    save();
    var after = rankOf(S.likes);
    MP.song("thuong", true);
    confetti(60);
    MP.dialog("📺 Hết buổi live!",
      '<div style="font-size:22px;line-height:1.6">👀 Xem nhiều nhất: <b>' + fmt(l.maxV) + "</b><br>❤ " + fmt(l.heart) + " tim · 👍 " + fmt(l.like) + " like<br>🌹 " + fmt(l.rose) +
      " hoa hồng · 👏 " + fmt(l.clap) + " vỗ tay · 🎁 " + fmt(l.gift) + " quà</div>" +
      (after !== before ? '<div style="font-size:26px;color:#8a55e0;margin-top:6px">🏅 Danh hiệu mới: <b>' + after + "</b></div>" : '<div style="margin-top:6px">🏅 ' + after + "</div>") +
      '<div style="font-size:16px;margin-top:6px">Mua đồ sang hơn để được nhiều người xem hơn nhé!</div>',
      [["📺 Live tiếp", liveAsk], ["👗 Tủ đồ", openCloset], ["🏠 Màn hình chính", goHome]], { html: true, onCancel: goHome });
    if (after !== before) say("Chúc mừng Na có danh hiệu mới, " + after);
  }
  function liveStop() {
    if (!L) { goHome(); return; }
    MP.dialog("Kết thúc live?", "", [["⏹ Kết thúc", endLive], ["▶ Live tiếp", null]]);
  }

  // ------------------------------------------------------------------ music per screen
  MP.songs({ menu: "snd/menu.mp3", hoc: "snd/hoc.mp3", nha: "snd/nha.mp3", thuong: "snd/thuong.mp3",
    live1: "snd/live1.mp3", live2: "snd/live2.mp3", live3: "snd/live3.mp3", live4: "snd/live4.mp3",
    live5: "snd/live5.mp3", live6: "snd/live6.mp3", live7: "snd/live7.mp3" });
  MP.onShow = function (id) {
    if (id !== "live" && L) { clearInterval(L.timer); L = null; }
    if (id !== "quiz") { clearTimeout(qTimer); if (Q && id !== "quiz") stopSay(); }
    if (id !== "tv") { clearTimeout(tvTimer); if (TV) stopSay(); }
    if (id === "home") { renderHome(); MP.song("menu"); }
    else if (id === "pick") { renderPick(); MP.song("menu"); }
    else if (id === "pickTv") { renderPickTv(); MP.song("menu"); }
    else if (id === "house" || id === "shop" || id === "closet") MP.song("nha");
  };
  MP.onBack = function () {
    if (MP.current === "quiz") { quitQuiz(); return true; }
    if (MP.current === "tv") { quitTv(); return true; }
    if (MP.current === "live") { liveStop(); return true; }
    if (MP.current === "shop" && shopBack !== "home") { if (shopBack === "house") openHouse(); else MP.show(shopBack); return true; }
    return false;
  };

  MP.init({
    game: "toan",
    noCoins: true,
    actions: {
      pick: function () { MP.show("pick"); },
      pickTv: function () { MP.show("pickTv"); },
      tvCase: function (b) { S.tvCase = b.getAttribute("data-v"); save(); renderPickTv(); },
      tvLvl: function (b) { S.tvLvl = +b.getAttribute("data-v"); save(); renderPickTv(); },
      startTv: startTv,
      tvTile: function (b) { tvTile(+b.getAttribute("data-v")); },
      tvHint: tvHint,
      tvSay: function () { if (TV && !TV.lock) { clearTimeout(tvTimer); say(TV.list[TV.i].word); } },
      tvBack: tvBack,
      quitTv: quitTv,
      mode: function (b) { S.mode = b.getAttribute("data-v"); save(); renderPick(); },
      lvl: function (b) { S.lvl = +b.getAttribute("data-v"); save(); renderPick(); },
      start: startQuiz,
      ans: function (b) { answer(+b.getAttribute("data-v"), b); },
      hint: hint,
      say: function () { if (Q && !Q.lock) { clearTimeout(qTimer); say(Q.list[Q.i].text); } },
      quitQuiz: quitQuiz,
      house: function () { openHouse(); },
      room: function (b) { S.room = +b.getAttribute("data-v"); save(); renderHouse(true); },
      shopRoom: function () { openShop({ 1: "bed", 2: "liv", 3: "bath", 4: "kit" }[S.room], "house"); },
      home: goHome,
      cat: function (b) { shopCat = b.getAttribute("data-v"); renderShop(); MP.setFocus($("shopCats").querySelector('[data-v="' + shopCat + '"]')); },
      item: function (b) { itemClick(b.getAttribute("data-id"), b); },
      closet: openCloset,
      ctab: function (b) { closetTab = b.getAttribute("data-v"); renderCloset(); MP.setFocus($("closetTabs").querySelector('[data-v="' + closetTab + '"]')); },
      unwear: function (b) { S.acc[closetTab] = ""; save(); renderCloset(); MP.setFocus($("closetList").children[0]); },
      liveAsk: liveAsk,
      liveStop: liveStop,
      sound: function () {
        MP.dialog("🔊 Âm thanh", "Chỉnh to nhỏ nhạc, hoặc thử giọng đọc câu hỏi.",
          [["🎚 Chỉnh âm lượng", function () { MP.soundDialog(); }], ["🗣 Thử giọng đọc", voiceTest], ["Đóng", null]]);
      },
      transfer: function () { MP.transfer(); }
    }
  });

  if (MP.param("test")) window.TOANT = { S: function () { return S; }, Q: function () { return Q; }, L: function () { return L; }, makeQ: makeQ, save: save,
    setS: function (o) { for (var k in o) if (o.hasOwnProperty(k)) S[k] = o[k]; save(); }, startLive: startLive, endLive: endLive, renderHome: renderHome,
    openHouse: openHouse, openShop: openShop, openCloset: openCloset, startQuiz: startQuiz, startTv: startTv, TV: function () { return TV; } };
})();
