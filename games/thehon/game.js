/* Thẻ Hồn Việt – screens, duel board, animations, saving. ES5 for old TV WebViews. */
(function () {
  "use strict";
  var $ = MP.$, C = THV.CARDS, TYPES = THV.TYPES, ELEM = THV.ELEM, RAR = THV.RAR, DL = THV.DUELISTS;
  var store = MP.store;

  // ------------------------------------------------------------------ save
  var S = null;
  function expand(list) { var d = []; list.forEach(function (e) { for (var i = 0; i < e[1]; i++) d.push(e[0]); }); return d; }
  function newSave() {
    var coll = {};
    THV.START_DECK.forEach(function (e) { coll[e[0]] = (coll[e[0]] || 0) + e[1]; });
    var seen = {};
    Object.keys(coll).forEach(function (k) { seen[k] = 1; });
    return { v: 1, silver: 200, hl: 75, coll: coll, deck: expand(THV.START_DECK), prog: 0, met: {}, wins: {}, sWins: {}, found: {}, seen: seen,
      set: { fx: 1, speed: 0, auto: 0 }, tut: 0, duels: 0 };
  }
  function load() {
    try { var d = JSON.parse(store.get("thv_save", "")); if (d && d.v) { S = d; } } catch (e) { S = null; }
    if (!S) S = newSave();
    S.set = S.set || { fx: 1, speed: 0, auto: 0 };
  }
  function save() { try { store.set("thv_save", JSON.stringify(S)); } catch (e) { /* storage full */ } }
  function realm() { var r = THV.REALMS[0]; THV.REALMS.forEach(function (x) { if (S.hl >= x.hl) r = x; }); return r; }
  function realmIdx() { var n = 0; THV.REALMS.forEach(function (x, i) { if (S.hl >= x.hl) n = i; }); return n; }
  function deckStars(deck) { var n = 0; deck.forEach(function (id) { if (C[id].kind === "m") n += C[id].star; }); return n; }

  // ------------------------------------------------------------------ painted card pictures (img/c<id>.webp), when they exist
  var PIC = {};
  // img/list.json lists the cards that already have a picture, so nothing is asked for in vain
  function loadPics() {
    try {
      var x = new XMLHttpRequest();
      x.open("GET", "img/list.json", true);
      x.onload = function () {
        var l; try { l = JSON.parse(x.responseText); } catch (e) { return; }
        (l || []).forEach(function (id) { var im = new Image(); im.onload = function () { PIC[id] = im.src; }; im.src = "img/c" + id + ".webp"; });
      };
      x.send();
    } catch (e) { /* no pictures yet */ }
  }
  function artHTML(id, big) {
    if (PIC[id]) return '<img src="' + PIC[id] + '" alt="">';
    return C[id].icon;
  }

  // ------------------------------------------------------------------ card look
  function stars(n) { var s = ""; for (var i = 0; i < n; i++) s += "★"; return s; }
  function elIcons(c) { return c.kind === "m" ? ELEM[c.el[0]].icon + " " + ELEM[c.el[1]].icon : ""; }
  // opts: big, back, unknown, count, btn, extra class
  // painted frames: one per family (img/f_<type>.webp); the first set (fa) and the second (fb) have slightly different windows
  var FB = { cc: 1, ds: 1, spell: 1, trap: 1, equip: 1, field: 1 };
  function elImgs(c) { return c.kind === "m" ? '<img src="img/el_' + c.el[0] + '.webp" alt=""> <img src="img/el_' + c.el[1] + '.webp" alt="">' : ""; }
  // opts: big, back, unknown, count, btn, extra class, opp (an opponent's card back)
  function cardHTML(id, o) {
    o = o || {};
    if (o.back) return '<div class="card back pc' + (o.opp ? " opp" : "") + (o.cls ? " " + o.cls : "") + '"' + (o.attr || "") + "></div>";
    var c = C[id];
    if (o.unknown) return '<div class="card back pc opp' + (o.big ? " big" : "") + (o.btn ? " btn" : "") + (o.cls ? " " + o.cls : "") + '"' + (o.attr || "") + ' style="opacity:.55"></div>';
    var t = TYPES[c.type];
    var h = '<div class="card pc ' + (FB[c.type] ? "fb" : "fa") + (o.big ? " big" : "") + (o.btn ? " btn" : "") + (o.cls ? " " + o.cls : "") + '"' + (o.attr || "") +
      ' style="background-image:url(img/f_' + c.type + '.webp)">' +
      '<div class="art">' + (o.thumb && PIC[id] ? '<img src="img/t/c' + id + '.webp" alt="">' : artHTML(id, o.big)) + '</div><div class="rar" style="background:url(img/gem_' + c.rar + '.webp) center / contain no-repeat"></div><div class="nm">' + c.name + "</div>";
    if (c.kind === "m") {
      h += '<div class="st">' + stars(c.star) + '</div><div class="el">' + elImgs(c) + "</div>" + '<div class="ad">' + c.atk + " / " + c.def + "</div>";
      if (o.big) h += '<div class="inf">' + t.name + " · " + c.lore + "</div>";
    } else {
      h += '<div class="inf">' + (o.big ? t.name + ": " : "") + c.info.replace(/^[^:]+: /, "") + "</div>";
    }
    if (o.big) h += '<div class="code">#' + ("00" + id).slice(-3) + " · Mật mã " + (o.code === false ? "????????" : c.code) + "</div>";
    if (o.count) h += '<div class="cnt">×' + o.count + "</div>";
    return h + "</div>";
  }
  function cardText(id) {
    var c = C[id], t = TYPES[c.type];
    if (c.kind === "m") return "<b>" + c.name + "</b><br>" + t.icon + " " + t.name + " · " + stars(c.star) + " · " + RAR[c.rar].name +
      "<br>Hành: " + ELEM[c.el[0]].icon + " " + ELEM[c.el[0]].name + " / " + ELEM[c.el[1]].icon + " " + ELEM[c.el[1]].name +
      "<br>⚔ " + c.atk + "   🛡 " + c.def + (THV.eqMax(id) > 1 ? "<br>🗡 <b>Gắn được " + THV.eqMax(id) + " trang bị</b> (lá thường chỉ 1)" : "") + "<br><i>" + c.lore + "</i>";
    return "<b>" + c.name + "</b><br>" + t.icon + " " + t.name + " · " + RAR[c.rar].name + "<br>" + c.info;
  }

  // ------------------------------------------------------------------ sounds (Web Audio through Mplay's mixer)
  function sfx(n) {
    var s = MP.snd;
    if (!s || !s.ctx || s.sfxLevel === 0) return;
    try {
      var D = s.sfx;
      switch (n) {
        case "summon": s.tone(D, 330, 0, 0.25, 0.18, "triangle"); s.tone(D, 495, 0.08, 0.3, 0.16, "triangle"); s.tone(D, 660, 0.16, 0.45, 0.14, "sine"); s.noiseHit(0, 0.4, 900, 0.7, 0.25); break;
        case "fusion": [523, 659, 784, 1047, 1319].forEach(function (f, i) { s.tone(D, f, i * 0.06, 0.5, 0.12, "sine"); }); s.noiseHit(0.3, 0.6, 3000, 0.5, 0.4); break;
        case "fail": s.tone(D, 220, 0, 0.35, 0.2, "sawtooth"); s.tone(D, 165, 0.15, 0.4, 0.18, "sawtooth"); break;
        case "attack": s.noiseHit(0, 0.7, 1800, 0.6, 0.25); s.tone(D, 180, 0, 0.25, 0.15, "sawtooth"); break;
        case "hit": s.noiseHit(0, 1, 600, 0.8, 0.3); s.tone(D, 90, 0, 0.35, 0.4, "sine"); break;
        case "break": for (var i = 0; i < 5; i++) s.noiseHit(i * 0.04, 0.6, 2500 + i * 300, 1.2, 0.08); s.tone(D, 120, 0, 0.4, 0.3, "triangle"); break;
        case "spell": [784, 988, 1175].forEach(function (f, i) { s.tone(D, f, i * 0.08, 0.6, 0.12, "triangle"); }); break;
        case "trap": s.tone(D, 440, 0, 0.15, 0.2, "square"); s.tone(D, 330, 0.12, 0.3, 0.2, "square"); s.noiseHit(0, 0.6, 1500, 1, 0.15); break;
        case "heal": [523, 784, 1047].forEach(function (f, i) { s.tone(D, f, i * 0.1, 0.5, 0.13, "sine"); }); break;
        case "drum": s.tone(D, 110, 0, 0.35, 0.45, "sine"); s.noiseHit(0, 0.5, 300, 1, 0.2); break;
        default: MP.play(n);
      }
    } catch (e) { /* sound is never essential */ }
  }

  // ------------------------------------------------------------------ home & simple screens
  function homeStat() {
    var r = realm(), n = 0;
    Object.keys(S.coll).forEach(function (k) { if (S.coll[k] > 0) n++; });
    $("hStat").innerHTML = "💰 " + S.silver + " lượng · 🔥 Hồn Lực " + S.hl + " · Cảnh giới <b>" + r.name + "</b> (lá tối đa " + r.star + "★) · 📚 " + n + "/" + THV.IDS.length + " lá";
  }
  // flattened story steps
  var STEPS = [];
  THV.CHAPTERS.forEach(function (ch, ci) { ch.steps.forEach(function (st, si) { STEPS.push({ ch: ci, si: si, step: st }); }); });
  function storyScreen() {
    var h = "";
    THV.CHAPTERS.forEach(function (ch, ci) {
      h += '<div class="chap"><h3>Chương ' + ch.n + ": " + ch.name + '</h3><div class="sub2">' + ch.sub + "</div>";
      STEPS.forEach(function (x, gi) {
        if (x.ch !== ci) return;
        var d = DL[x.step.duel], done = gi < S.prog, cur = gi === S.prog, lock = gi > S.prog;
        h += '<div class="line btn' + (lock ? " dim" : "") + '" data-act="storyStep" data-i="' + gi + '"><span class="ic">' + (done ? "✓" : cur ? "⚔" : "🔒") + "</span><span class=\"nm2\">" +
          (lock ? "???" : d.icon + " " + d.name) + "<small>" + (lock ? "" : d.title) + "</small></span></div>";
      });
      h += "</div>";
    });
    if (S.prog >= STEPS.length) h += '<p class="note">Hết phần hiện có. Chương 24 sẽ có ở bản sau. Vào ⚔ Đấu tự do để cày bài nhé!</p>';
    $("chapList").innerHTML = h;
    MP.show("story");
    var cur = document.querySelector('#chapList [data-i="' + Math.min(S.prog, STEPS.length - 1) + '"]');
    if (cur) MP.setFocus(cur);
  }
  function playStep(gi) {
    if (gi > S.prog) { MP.toast("Chưa mở – thắng trận trước đã", 1600); return; }
    var x = STEPS[gi];
    scene(x.step.pre, function () { startDuel(x.step.duel, { story: gi }); }, THV.CHAPTERS[x.ch].n);
  }

  // ------------------------------------------------------------------ scenes (story talk)
  var SC = null;
  function scene(lines, then, ch) {
    if (!lines || !lines.length) { then(); return; }
    SC = { lines: lines, i: 0, then: then };
    $("scene").className = "screen ch" + (ch || 0);
    MP.show("scene");
    sceneLine();
  }
  function sceneLine() {
    var l = SC.lines[SC.i], who = l[0], p = who ? (THV.PEOPLE[who] || DL[who]) : null;
    var port = who === "dong" ? "dong" + (l[2] ? "_" + l[2] : "") : PORT[who];
    $("scFace").textContent = port ? "" : p ? p.icon : "🥁";
    $("scFace").style.background = port ? "#3a2210 url(img/p_" + port + ".webp) center 15% / cover no-repeat" : "";
    if (!who) { $("scFace").textContent = ""; $("scFace").style.background = "#3a2210 url(img/back.webp) center / cover no-repeat"; }
    $("scWho").textContent = p ? p.name : "";
    $("scText").textContent = l[1];
    $("scText").className = who ? "" : "narr";
    sfx("select");
  }
  function sceneNext() { if (!SC) return; SC.i++; if (SC.i >= SC.lines.length) { var t = SC.then; SC = null; t(); } else sceneLine(); }
  function sceneSkip() { if (!SC) return; var t = SC.then; SC = null; t(); }

  // ------------------------------------------------------------------ free duel (farming)
  function dropSum(t) { var s = 0; t.forEach(function (e) { s += e[1]; }); return s; }
  function freeScreen(focusK) {
    var h = "", byCh = {}, chName = {};
    THV.CHAPTERS.forEach(function (c) { chName[c.n] = c.name; });
    Object.keys(DL).forEach(function (k) {
      if (!S.met[k]) return;
      var ch = DL[k].ch;
      (byCh[ch] = byCh[ch] || []).push(k);
    });
    Object.keys(byCh).map(Number).sort(function (a, b) { return a - b; }).forEach(function (ch) {
      h += '<div class="fch">Chương ' + ch + (chName[ch] ? " · " + chName[ch] : "") + "</div>";
      byCh[ch].forEach(function (k) {
        var d = DL[k];
        h += '<div class="fcell"><div class="line btn fd" data-act="freeDuel" data-k="' + k + '"><span class="ic">' + d.icon + '</span><span class="nm2">' + d.name +
          "<small>thắng " + (S.wins[k] || 0) + " · hạng S " + (S.sWins[k] || 0) + "</small></span></div>" +
          '<div class="line btn fg" data-act="drops" data-k="' + k + '">🎁</div></div>';
      });
    });
    if (!h) h = '<p class="note">Chưa gặp đối thủ nào. Vào 📜 Cốt truyện trước nhé.</p>';
    $("freeList").innerHTML = h;
    MP.show("free");
    var el = focusK && $("freeList").querySelector('[data-act="freeDuel"][data-k="' + focusK + '"]');
    if (el) MP.setFocus(el);
  }
  function dropsDialog(k) {
    var d = DL[k], names = { n: "Bảng Thường (hạng B, C, D)", sp: "Bảng S-Công (hạng S/A, thắng bằng sức đánh)", sm: "Bảng S-Mưu (hạng S/A, thắng bằng mưu mẹo)" }, h = "";
    ["n", "sp", "sm"].forEach(function (t) {
      var sum = dropSum(d[t]);
      h += '<div style="text-align:left;margin:6px 0"><b style="color:#ffcf40">' + names[t] + "</b><br>";
      d[t].slice().sort(function (a, b) { return b[1] - a[1]; }).forEach(function (e) {
        var c = C[e[0]], seen = S.seen[e[0]];
        h += '<span style="display:inline-block;width:48%;font-size:13px"><span style="color:' + RAR[c.rar].col + '">●</span> ' + (seen ? c.icon + " " + c.name : "❓ lá chưa gặp (" + RAR[c.rar].name + ")") + " · " + (e[1] / sum * 100).toFixed(e[1] / sum < 0.01 ? 2 : 1) + "%</span>";
      });
      h += "</div>";
    });
    var leg = legOf(k);
    if (leg.length) h += '<div style="font-size:13px;color:#ffcf40">🛡 Bảo hiểm: thắng hạng S ' + (S.sWins[k] || 0) % 51 + "/50 lần chưa ra Huyền thoại → lần thứ 51 chắc chắn ra.</div>";
    var prev = MP.focused(), back = function () { if (prev && document.body.contains(prev)) MP.setFocus(prev); };
    MP.dialog("🎁 " + d.name + " · tỉ lệ rơi bài", h, [["⚔ Đấu", function () { startDuel(k, {}); }], ["↩ Quay lại", back]], { html: true, onCancel: back });
  }
  function legOf(k) { var d = DL[k], out = []; ["sp", "sm"].forEach(function (t) { d[t].forEach(function (e) { if (C[e[0]].rar === "L" && out.indexOf(e[0]) < 0) out.push(e[0]); }); }); return out; }

  // ------------------------------------------------------------------ collection
  var coFocus = 0;
  function collScreen() {
    var h = "", n = 0;
    THV.IDS.forEach(function (id) {
      var have = S.coll[id] || 0, seen = S.seen[id];
      if (have) n++;
      h += cardHTML(id, { btn: true, thumb: true, unknown: !seen, count: have, attr: ' data-act="coCard" data-id="' + id + '"', cls: have ? "" : "dimc" });
    });
    $("coGrid").innerHTML = h;
    $("coHead").textContent = "📚 Bộ sưu tập · có " + n + "/" + THV.IDS.length + " lá";
    MP.show("coll");
    collSide(coFocus || THV.IDS[0]);
  }
  function whereDrops(id) {
    var out = [];
    Object.keys(DL).forEach(function (k) {
      var d = DL[k];
      ["n", "sp", "sm"].forEach(function (t) {
        var sum = dropSum(d[t]);
        d[t].forEach(function (e) { if (e[0] === id) out.push((S.met[k] ? d.icon + " " + d.name : "❓ đối thủ chưa gặp") + " · " + { n: "Thường", sp: "S-Công", sm: "S-Mưu" }[t] + " " + (e[1] / sum * 100).toFixed(e[1] / sum < 0.01 ? 2 : 1) + "%"); });
      });
    });
    return out;
  }
  function fusionsInto(id) {
    var out = [];
    THV.FUSIONS.forEach(function (f) { if (f.res.indexOf(id) >= 0) out.push(f.special ? (S.found[f.a + "-" + f.b] || S.found[f.b + "-" + f.a] ? C[f.a].name + " + " + C[f.b].name : "Công thức đặc biệt: " + f.special) : THV.selName(f.a) + " + " + THV.selName(f.b)); });
    return out;
  }
  function collSide(id) {
    coFocus = id;
    var seen = S.seen[id], h = cardHTML(id, { big: true, unknown: !seen, code: !!seen });
    if (seen) {
      h += '<div class="txt">' + cardText(id) + "<br>Đang có: <b>" + (S.coll[id] || 0) + "</b>";
      var w = whereDrops(id), f = fusionsInto(id);
      if (w.length) h += "<br><b>Rơi từ:</b><br>" + w.join("<br>");
      if (f.length) h += "<br><b>Dung hợp ra từ:</b><br>" + f.join("<br>");
      if (!w.length && !f.length) h += "<br>Chỉ có ở cửa hàng hoặc phần sau.";
      h += "</div>";
    } else h += '<div class="txt">Chưa gặp lá này. Đánh các đối thủ để thấy nó.</div>';
    $("coSide").innerHTML = h;
  }

  // full card view in a dialog (OK in the collection; hold OK / Menu / long touch in the deck, collection and shop)
  function cardInfoHTML(id) {
    var seen = S.seen[id] || S.coll[id], h = '<div class="cdlg">' + cardHTML(id, { big: true, unknown: !seen, code: !!seen }) + '<div class="txt">';
    if (!seen) return h + "Chưa gặp lá này. Đánh các đối thủ để thấy nó.</div></div>";
    h += cardText(id) + "<br>Đang có: <b>" + (S.coll[id] || 0) + "</b>";
    if (MP.current === "deck" && DK) h += " · trong bộ: <b>" + DK.deck.filter(function (x) { return x === id; }).length + "</b>";
    var w = whereDrops(id), f = fusionsInto(id);
    if (w.length) h += "<br><b>Rơi từ:</b><br>" + w.join("<br>");
    if (f.length) h += "<br><b>Dung hợp ra từ:</b><br>" + f.join("<br>");
    return h + "</div></div>";
  }
  function cardDialog(id) {
    var prev = MP.focused(), back = function () { if (prev && document.body.contains(prev)) MP.setFocus(prev); }, b = [];
    if (MP.current === "deck" && DK) {
      if (S.coll[id]) b.push(["➕ Thêm vào bộ", function () { back(); dkAdd(id); }]);
      if (DK.deck.indexOf(id) >= 0) b.push(["➖ Bỏ khỏi bộ", function () { back(); dkRemove(id); }]);
    }
    if (MP.current === "shop" && C[id].rar === "T" && S.seen[id]) b.push(["💰 Mua (" + priceOf(id) + " lượng)", function () { back(); buy(id); }]);
    b.push(["Đóng", back]);
    sfx("select");
    MP.dialog(C[id].icon + " " + C[id].name, cardInfoHTML(id), b, { html: true, onCancel: back });
  }
  // hold OK = look at the card (a short press keeps its normal job)
  var HOLD = { el: null, t: 0, fired: false, last: 0, touch: null, eat: false };
  function holdScreen() { var cb = document.getElementById("mpChatBox"); return (MP.current === "deck" || MP.current === "coll" || MP.current === "shop") && !MP.dialogOpen() && !(cb && cb.classList.contains("on")); }
  function isOk(e) { return e.key === "Enter" || e.keyCode === 13 || e.keyCode === 23 || e.key === " "; }
  window.addEventListener("keydown", function (e) {
    if (!isOk(e)) return;
    var now = Date.now(), again = e.repeat || (HOLD.el && now - HOLD.last < 300);
    HOLD.last = now;
    if (HOLD.el && again) { e.preventDefault(); e.stopPropagation(); return; } // keep eating the repeats
    HOLD.el = null; clearTimeout(HOLD.t);
    var f = MP.focused();
    if (!holdScreen() || !f || !f.getAttribute("data-id")) return;
    e.preventDefault(); e.stopPropagation();
    HOLD.el = f; HOLD.fired = false;
    HOLD.t = setTimeout(function () { HOLD.fired = true; cardDialog(+f.getAttribute("data-id")); }, 550);
  }, true);
  window.addEventListener("keyup", function (e) {
    if (!isOk(e) || !HOLD.el) return;
    var el = HOLD.el; HOLD.el = null; clearTimeout(HOLD.t);
    e.preventDefault();
    if (!HOLD.fired) el.click();
  }, true);
  function touchEl(e) { var t = e.target; while (t && t !== document.body) { if (t.getAttribute && t.getAttribute("data-id") && t.classList.contains("btn")) return t; t = t.parentNode; } return null; }
  ["touchstart", "mousedown"].forEach(function (n) {
    document.addEventListener(n, function (e) {
      var el = touchEl(e);
      if (!el || !holdScreen()) return;
      clearTimeout(HOLD.touch);
      HOLD.touch = setTimeout(function () { HOLD.eat = true; MP.setFocus(el); cardDialog(+el.getAttribute("data-id")); }, 550);
    }, true);
  });
  ["touchend", "touchmove", "mouseup", "touchcancel"].forEach(function (n) { document.addEventListener(n, function () { clearTimeout(HOLD.touch); if (HOLD.eat) setTimeout(function () { HOLD.eat = false; }, 450); }, true); });
  document.addEventListener("click", function (e) { if (HOLD.eat) { HOLD.eat = false; e.preventDefault(); e.stopPropagation(); } }, true);
  document.addEventListener("contextmenu", function (e) { if (touchEl(e)) e.preventDefault(); }, true);
  MP.onMenuKey = function () {
    var f = MP.focused();
    if (holdScreen() && f && f.getAttribute("data-id")) { cardDialog(+f.getAttribute("data-id")); return true; }
    return false;
  };

  // ------------------------------------------------------------------ fusion book
  function fusbook() {
    var h = "<h3 style=\"color:#ffcf40;margin:4px 0\">Dạng ghép theo hệ (chung)</h3>";
    THV.FUSIONS.forEach(function (f) {
      if (f.special) return;
      var got = f.res.filter(function (r) { return foundRes(r); });
      h += '<div class="line btn"><span class="ic">🔥</span><span class="nm2">' + THV.selName(f.a) + " + " + THV.selName(f.b) + " → " +
        f.res.map(function (r) { return foundRes(r) ? C[r].icon + " " + C[r].name + " (" + C[r].atk + ")" : "❓"; }).join(" · ") + "<small>" + got.length + "/" + f.res.length + "</small></span></div>";
    });
    h += "<h3 style=\"color:#ffcf40;margin:10px 0 4px\">⭐ Công thức đặc biệt (lá truyền thuyết)</h3>";
    THV.FUSIONS.forEach(function (f) {
      if (!f.special) return;
      var ok = S.found[f.a + "-" + f.b] || S.found[f.b + "-" + f.a];
      h += '<div class="line btn"><span class="ic">' + (ok ? "⭐" : "❓") + '</span><span class="nm2">' + (ok ? C[f.a].name + " + " + C[f.b].name + " → " + C[f.res[0]].icon + " " + C[f.res[0]].name + " (" + C[f.res[0]].atk + ")" : "“" + f.special + "”") + "</span></div>";
    });
    h += '<p class="note">Mẹo: ghép được cả lá quái đang ở trên sân với lá trên tay. Trang bị đặt sau lá quái trong chuỗi sẽ gắn luôn vào lá đó.</p>';
    $("fbList").innerHTML = h;
    MP.show("fusbook");
  }
  function foundRes(r) { var ok = false; Object.keys(S.found).forEach(function (k) { if (S.found[k] === r) ok = true; }); return ok; }

  // ------------------------------------------------------------------ shop (Cổ Thư)
  function priceOf(id) { var c = C[id]; return c.kind === "m" ? Math.min(300, 50 + Math.round(c.atk / 100) * 15) : 150; }
  var CODE_PRICE = { T: 500, H: 1500, R: 5000 };
  function shopScreen() {
    var h = "";
    THV.IDS.forEach(function (id) {
      var c = C[id];
      if (c.rar !== "T" || !S.seen[id]) return;
      h += '<div class="line btn" data-act="buy" data-id="' + id + '"><span class="ic">' + c.icon + '</span><span class="nm2">' + c.name + "<small>" + (c.kind === "m" ? stars(c.star) + " " + c.atk + "/" + c.def : TYPES[c.kind].name) + " · có " + (S.coll[id] || 0) + "</small></span><b>" + priceOf(id) + " 💰</b></div>";
    });
    $("shList").innerHTML = h || '<p class="note">Chưa có lá nào để bán.</p>';
    $("shSilver").textContent = "💰 " + S.silver + " lượng  ";
    MP.show("shop");
  }
  function buy(id) {
    var p = priceOf(id);
    if (S.silver < p) { MP.toast("Không đủ lượng bạc", 1500); return; }
    S.silver -= p; S.coll[id] = (S.coll[id] || 0) + 1; save(); sfx("coin"); MP.toast("Đã mua " + C[id].name, 1400);
    var foc = MP.focused(); shopScreen(); if (foc) { var el = document.querySelector('#shList [data-id="' + id + '"]'); if (el) MP.setFocus(el); }
  }
  function codeEntry() {
    MP.typeBox("🔢 Nhập mật mã 8 số", 8, "Ví dụ: 12345678", function (t) {
      t = String(t || "").replace(/\D/g, "");
      var id = 0;
      THV.IDS.forEach(function (k) { if (C[k].code === t) id = k; });
      if (!id) { MP.toast("Mật mã không đúng", 1800); return; }
      var c = C[id];
      if (c.rar === "L") { MP.dialog("Lá Huyền thoại", c.name + " không đổi được bằng mật mã. Phải đánh thắng trùm hạng S để có.", [["OK", null]]); return; }
      var p = CODE_PRICE[c.rar];
      MP.dialog("🔢 " + c.name, "Đổi lá này với giá " + p + " lượng bạc? (Bạn có " + S.silver + ")", [["💰 Đổi", function () {
        if (S.silver < p) { MP.toast("Không đủ lượng bạc", 1500); return; }
        S.silver -= p; S.coll[id] = (S.coll[id] || 0) + 1; S.seen[id] = 1; save(); sfx("coin");
        MP.dialog("Đã đổi!", cardHTML(id, { big: true }), [["OK", shopScreen]], { html: true });
      }], ["Huỷ", null]]);
    });
  }

  // ------------------------------------------------------------------ deck editor
  var DK = null;
  // tile: a light thumbnail (frame + picture only) with its numbers beside it; hold OK for the big card.
  // The full card is too heavy for weak TVs when there are 100+ tiles.
  function elTxt(c) { return '<em style="color:' + ELEM[c.el[0]].col + '">' + ELEM[c.el[0]].name + '</em>/<em style="color:' + ELEM[c.el[1]].col + '">' + ELEM[c.el[1]].name + "</em>"; }
  function dkTile(act, id, count, why) {
    var c = C[id];
    return '<div class="dk btn' + (why ? " dim" : "") + '" data-act="' + act + '" data-id="' + id + '"><div class="th" style="background-image:url(img/t/f_' + c.type + '.webp)"><div class="ta">' + (PIC[id] ? '<img src="img/t/c' + id + '.webp" alt="">' : c.icon) + "</div></div>" +
      '<div class="inf2"><b>' + c.name + "</b><span class=\"cnt\">" + count + "</span>" +
      (c.kind === "m" ? '<span class="st">' + stars(c.star) + ' <em style="color:' + RAR[c.rar].col + '">' + RAR[c.rar].name + "</em></span>" +
        '<span class="ty2">' + TYPES[c.type].name + " · " + elTxt(c) + "</span>⚔ " + c.atk + " 🛡 " + c.def
        : '<span class="ty2">' + TYPES[c.kind].name + ' · <em style="color:' + RAR[c.rar].col + '">' + RAR[c.rar].name + "</em></span>") +
      (why ? '<i>' + why + "</i>" : "") + "</div></div>";
  }
  function dkCounts() { var cnt = {}; DK.deck.forEach(function (id) { cnt[id] = (cnt[id] || 0) + 1; }); return cnt; }
  function dkPoolTile(id, cnt) {
    var have = S.coll[id] || 0, used = cnt[id] || 0, c = C[id], r = realm();
    var why = used >= Math.min(3, have) ? "đã dùng hết" : c.kind === "m" && c.star > r.star ? "cần cảnh giới cao hơn" : "";
    return dkTile("dkAdd", id, "còn " + (have - used) + "/" + have, why);
  }
  function dkDeckHTML(cnt) {
    return Object.keys(cnt).map(Number).sort(sortCards).map(function (id) { return dkTile("dkRemove", id, "×" + cnt[id] + " trong bộ", ""); }).join("");
  }
  function dkHead() {
    var r = realm(), stv = deckStars(DK.deck);
    $("dkHead").innerHTML = "<b>" + DK.deck.length + "/40 lá</b> · Sao lá quái " + stv + "/" + S.hl + " (Hồn Lực) · Lá tối đa " + r.star + "★" + (DK.deck.length !== 40 ? ' <span style="color:#ff8a6a">· cần đúng 40 lá</span>' : "") + (stv > S.hl ? ' <span style="color:#ff8a6a">· quá Hồn Lực</span>' : "");
  }
  function deckScreen() {
    if (!DK) DK = { deck: S.deck.slice() };
    var cnt = dkCounts();
    $("dkList").innerHTML = dkDeckHTML(cnt);
    $("dkPool").innerHTML = Object.keys(S.coll).map(Number).filter(function (id) { return S.coll[id] > 0; }).sort(sortCards).map(function (id) { return dkPoolTile(id, cnt); }).join("");
    dkHead();
    if (MP.current !== "deck") MP.show("deck");
  }
  // after adding / removing one card: redraw the deck side and only that card's tile in the pool
  function deckUpdate(id) {
    var cnt = dkCounts(), old = $("dkPool").querySelector('[data-id="' + id + '"]');
    $("dkList").innerHTML = dkDeckHTML(cnt);
    if (old) { var tmp = document.createElement("div"); tmp.innerHTML = dkPoolTile(id, cnt); old.parentNode.replaceChild(tmp.firstChild, old); }
    dkHead();
  }
  function sortCards(a, b) {
    var x = C[a], y = C[b];
    if ((x.kind === "m") !== (y.kind === "m")) return x.kind === "m" ? -1 : 1;
    return (y.atk - x.atk) || (a - b);
  }
  function dkAdd(id) {
    var c = C[id], r = realm(), used = DK.deck.filter(function (x) { return x === id; }).length;
    if (DK.deck.length >= 40) { MP.toast("Bộ đã đủ 40 lá – bỏ bớt một lá trước", 1800); return; }
    if (used >= Math.min(3, S.coll[id] || 0)) { MP.toast(used >= 3 ? "Mỗi lá tối đa 3 bản" : "Không còn bản nào", 1500); return; }
    if (c.kind === "m" && c.star > r.star) { MP.toast("Lá " + c.star + "★ cần cảnh giới cao hơn (đang " + r.name + ", tối đa " + r.star + "★)", 2200); return; }
    if (c.kind === "m" && deckStars(DK.deck) + c.star > S.hl) { MP.toast("Quá Hồn Lực (" + S.hl + "). Thắng thêm để tăng Hồn Lực.", 2200); return; }
    DK.deck.push(id); sfx("card"); keepFocus("dkPool", id, function () { deckUpdate(id); });
  }
  function dkRemove(id) { var i = DK.deck.indexOf(id); if (i >= 0) DK.deck.splice(i, 1); sfx("select"); keepFocus("dkList", id, function () { deckUpdate(id); }); }
  function keepFocus(listId, id, redraw) {
    var list = $(listId), items = Array.prototype.slice.call(list.querySelectorAll(".btn")), cur = MP.focused(), idx = items.indexOf(cur);
    redraw();
    var el = list.querySelector('[data-id="' + id + '"]') || list.querySelectorAll(".btn")[Math.max(0, Math.min(idx, list.querySelectorAll(".btn").length - 1))];
    if (el) MP.setFocus(el);
  }
  function autoDeck() {
    var r = realm(), pool = [], d = [];
    Object.keys(S.coll).forEach(function (k) { var id = +k; for (var i = 0; i < Math.min(3, S.coll[k]); i++) pool.push(id); });
    // a few useful magic cards, then the strongest monsters that fit the Hồn Lực
    var magic = pool.filter(function (id) { return C[id].kind !== "m"; }).sort(function (a, b) { return "RHT".indexOf(C[a].rar) - "RHT".indexOf(C[b].rar); }).slice(0, 8);
    d = magic.slice();
    var mons = pool.filter(function (id) { return C[id].kind === "m" && C[id].star <= r.star; }).sort(function (a, b) { return (C[b].atk + C[b].def / 3) - (C[a].atk + C[a].def / 3); });
    var budget = S.hl;
    // reserve 1★ per remaining slot so the deck can always reach 40
    mons.forEach(function (id) {
      if (d.length >= 40) return;
      var left = 40 - d.length - 1;
      if (C[id].star + left * 1 <= budget) { d.push(id); budget -= C[id].star; }
    });
    if (d.length < 40) {
      // fill with the cheapest monsters left
      var rest = pool.slice();
      d.forEach(function (id) { var i = rest.indexOf(id); if (i >= 0) rest.splice(i, 1); });
      rest.sort(function (a, b) { return C[a].star - C[b].star; });
      rest.forEach(function (id) { if (d.length < 40 && (C[id].kind !== "m" || (C[id].star <= budget && C[id].star <= r.star))) { d.push(id); if (C[id].kind === "m") budget -= C[id].star; } });
    }
    DK.deck = d; sfx("deal"); deckScreen();
    MP.toast(d.length === 40 ? "Đã xếp bộ mạnh nhất có thể" : "Chưa đủ lá cho bộ 40 – mua thêm ở Cổ Thư", 2200);
  }
  function deckDone() {
    if (DK.deck.length !== 40) { MP.dialog("Bộ bài chưa đủ", "Bộ bài cần đúng 40 lá (đang " + DK.deck.length + "). Bỏ dở thì bộ cũ được giữ nguyên.", [["✏ Sửa tiếp", null], ["↩ Giữ bộ cũ", function () { DK = null; showHome(); }]]); return; }
    if (deckStars(DK.deck) > S.hl) { MP.toast("Tổng sao lá quái vượt Hồn Lực", 2000); return; }
    S.deck = DK.deck.slice(); DK = null; save(); MP.toast("💾 Đã lưu bộ bài", 1500); showHome();
  }

  // ------------------------------------------------------------------ settings & help
  var SPEEDS = [{ n: "Bình thường", k: 1 }, { n: "Nhanh", k: 0.55 }, { n: "Rất nhanh", k: 0.3 }];
  function settings(back) {
    MP.dialog("⚙ Cài đặt", "Tắt hiệu ứng và để tốc độ Rất nhanh khi muốn cày bài cho lẹ.", [
      ["✨ Hiệu ứng đánh nhau: " + (S.set.fx ? "Bật" : "Tắt"), function () { S.set.fx = S.set.fx ? 0 : 1; save(); settings(back); }],
      ["⏩ Tốc độ: " + SPEEDS[S.set.speed].n, function () { S.set.speed = (S.set.speed + 1) % 3; save(); settings(back); }],
      ["🔊 Âm thanh", function () { MP.soundDialog(function () { settings(back); }); }],
      ["🗑 Chơi lại từ đầu", function () { MP.dialog("Xoá toàn bộ tiến trình?", "Mất hết bài, lượng bạc và cốt truyện. Không lấy lại được.", [["🗑 Xoá", function () { S = newSave(); save(); showHome(); }], ["Không", null]]); }],
      ["Xong", back || null],
    ]);
  }
  var HELP = [
    ["Mục tiêu", "Mỗi bên có 8000 máu và bộ bài 40 lá. Đưa máu đối thủ về 0 là thắng. Bên nào đến lượt rút mà hết bài cũng thua."],
    ["Một lượt chơi", "Đầu lượt rút cho đủ 5 lá trên tay.\nMỗi lượt được ĐẶT 1 LẦN: một lá, hoặc một chuỗi dung hợp.\nĐặt xong mới tấn công. Lượt đầu tiên của trận chưa được đánh.\nXong thì chọn ⏭ Hết lượt (ô cuối hàng bài trên tay)."],
    ["Đặt lá quái", "Chọn lá trên tay → ▶ Đặt lá này → chọn ô trống.\nChọn ⚔ Công (đánh được), 🛡 Thủ (chịu đòn) hoặc 🂠 Úp (đối thủ không biết lá gì).\nRồi chọn 1 trong 2 hành in trên lá (lá dung hợp: chọn hành sau khi lá hiện ra).\nLá đang Thủ đổi sang Công thì đánh được ngay trong lượt đó."],
    ["Ngũ Hành", "Kim ⚙ khắc Mộc 🌳 · Mộc khắc Thổ ⛰ · Thổ khắc Thủy 💧 · Thủy khắc Hỏa 🔥 · Hỏa khắc Kim.\nKhi hai lá đánh nhau, hành của bên nào khắc bên kia thì bên đó +500. Chọn hành lúc đặt lá là chỗ tính toán quan trọng nhất!"],
    ["Tấn công", "Chọn lá quái của mình đang Công → ⚔ Tấn công → chọn lá đối thủ.\nĐánh lá đang Công: lá thua bị phá, chủ của nó mất máu bằng phần chênh.\nĐánh lá đang Thủ: công lớn hơn thủ thì phá được (không mất máu); nhỏ hơn thì bên đánh mất máu.\nĐối thủ không còn lá quái thì đánh thẳng vào máu."],
    ["Dung hợp", "Chọn lá → 🔗 Chọn để dung hợp, rồi bấm thêm các lá khác theo thứ tự, cuối cùng ▶ Đặt chuỗi.\nHai lá hợp hệ ghép thành lá mới mạnh hơn. Ghép hỏng thì lá sau thay lá trước.\nĐặt chuỗi lên ô có sẵn lá quái của mình là ghép luôn với lá đó.\nXem gợi ý ở 🔥 Sổ dung hợp. Có vài công thức đặc biệt ra lá Huyền thoại!"],
    ["Phép, Bẫy, Trang bị", "📜 Phép: dùng ngay (hồi máu, trừ máu, phá bài…).\n🕸️ Bẫy: úp sẵn, tự bật khi đối thủ tấn công.\n🗡 Trang bị: gắn vào lá quái của mình, cộng công và thủ. Mỗi lá gắn 1 trang bị; riêng lá anh hùng như Thánh Gióng gắn được tới 3 (ví dụ 3 Roi Sắt).\n🏞 Địa hình: đổi cả sân, cộng 500 cho các hệ hợp."],
    ["Điều khiển", "Mũi tên: di chuyển ô chọn (xem lá ở bảng bên phải).\nOK: chọn / dùng.\nỞ Bộ bài, Bộ sưu tập, Cổ Thư: GIỮ OK (hoặc nút Menu, hoặc giữ ngón tay) để xem lá.\nQuay lại: huỷ việc đang chọn, hoặc mở menu trận: Hết lượt, 🤖 Tự đánh, ⏩ Tốc độ, ✨ Hiệu ứng, Hướng dẫn, Đầu hàng.\nĐiện thoại: chạm thẳng vào lá."],
    ["Rơi bài và hạng", "Thắng trận nào cũng được 1 lá. Hạng S (≥90 điểm) mới có lá Rất hiếm, Huyền thoại.\nĐiểm cộng khi thắng nhanh, còn nhiều máu, phá được lá; hoặc dung hợp, úp lá, dùng phép bẫy.\nVào ⚔ Đấu tự do để cày, xem 🎁 Tỉ lệ rơi của từng đối thủ. Thắng S 50 lần chưa ra Huyền thoại thì lần 51 chắc chắn ra."],
    ["Cách đạt hạng S", "Điểm = 50 + điểm Công ⚔ + điểm Mưu 🧠. Đủ 90 là S, 80–89 là A.\n⚔ CÔNG: thắng càng ít lượt càng nhiều điểm: lượt 2 +22, lượt 3 +19, lượt 4 +16, lượt 5 +13, lượt 6 +10, lượt 7 +8, lượt 8 +6, lượt 9–12 +3 (quá 28 lượt −12) · còn trên 7000 máu +6 (dưới 1000 máu −7) · đánh phá từ 2 lá quái trở lên +4 · mỗi lần dung hợp thành công +2, dung hợp hỏng −2.\n🧠 MƯU: mỗi lần dung hợp thành công +4, dung hợp hỏng −2 · mỗi phép, bẫy, trang bị dùng được +2 · mỗi lần đối thủ đánh vào lá của bạn mà thua +2 · mỗi lá úp +1 · còn dưới 8 lá trong chồng bài −5.\nĐiểm nào nhiều hơn thì là S-Công hay S-Mưu (S-Công và S-Mưu rơi lá khác nhau)."],
    ["Mẹo lấy S", "DUNG HỢP LÀ CHÌA KHÓA: mỗi lần ghép thành công được +6 điểm (Công +2, Mưu +4), ghép hỏng bị −4. Xem 🔥 Sổ dung hợp để ghép chắc ăn.\nS-MƯU: ghép chuỗi dài 3–5 lá; đặt phép, bẫy, trang bị; úp lá cứng và để địch đánh vào mà thua; thắng trong 8 lượt, giữ máu trên 7000 là gần chắc S.\nS-CÔNG: thắng càng nhanh càng tốt (lượt 3–4 được +16 đến +19), còn trên 7000 máu, phá từ 2 lá quái, và dung hợp nhiều – mỗi lần ghép thành cũng cộng vào Công.\nĐừng kéo trận quá lâu: chồng bài còn dưới 8 lá bị trừ 5 điểm.\nCuối trận, bảng kết quả ghi rõ bạn được bao nhiêu Công, bao nhiêu Mưu."],
    ["Bộ bài và Hồn Lực", "Tổng sao các lá quái trong bộ không vượt Hồn Lực. Lá nhiều sao cần cảnh giới cao.\nThắng trận là Hồn Lực tăng (hạng S tăng nhiều nhất), lên cảnh giới mới.\nLá dung hợp ra trong trận thì không bị giới hạn – đó là cách đánh lá mạnh sớm!"],
  ];
  function help(i, back) {
    i = i || 0;
    var b = [];
    if (i > 0) b.push(["◀ Trước", function () { help(i - 1, back); }]);
    if (i < HELP.length - 1) b.push(["Tiếp ▶", function () { help(i + 1, back); }]);
    b.push(["Đóng", back || null]);
    MP.dialog("📖 " + (i + 1) + "/" + HELP.length + " · " + HELP[i][0], HELP[i][1], b, { onCancel: back });
  }

  function showHome() { homeStat(); MP.show("home"); }

  // ================================================================== DUEL
  var G = null; // { st, opp, mode, busy, cur:{r,c}, mode:'idle'|'chain'|'zone'|'target'|'equip', chain:[], ...}
  var ROWS = ["osz", "omz", "mz", "sz", "hand"];
  function startDuel(key, opt) {
    if (S.deck.length !== 40) { MP.dialog("Bộ bài chưa đủ 40 lá", "Vào 🃏 Bộ bài để xếp lại (có nút 🤖 Tự xếp).", [["🃏 Bộ bài", function () { DK = null; deckScreen(); }], ["Đóng", null]]); return; }
    var d = DL[key];
    S.met[key] = 1; S.duels++; save();
    G = { key: key, opt: opt || {}, st: DUEL.create(S.deck, expand(d.deck)), busy: true, cur: { r: 4, c: 0 }, mode: "idle", chain: [], auto: !!S.set.auto, lv: d.ai };
    buildBoard();
    MP.show("game");
    scaleRoot();
    render(G.st);
    msg("<b>" + d.name + "</b><br>" + d.title + "<br><br>Bạn đi trước. Lượt đầu chưa được tấn công.");
    var first = !S.tut;
    if (first) { S.tut = 1; save(); }
    later(first ? 0 : 300, function () {
      var go = function () { playEvents(DUEL.startTurn(G.st), afterEvents); };
      if (first) help(0, go); else go();
    });
  }
  function scaleRoot() {
    var k = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    var r = $("root");
    r.style.webkitTransform = r.style.transform = "scale(" + k + ")";
    G && (G.k = k);
  }
  window.addEventListener("resize", function () { if (MP.current === "game") scaleRoot(); });

  // slots: built once per duel
  var SLOT = {};
  function buildBoard() {
    var pl = $("plane"), ys = { osz: 63, omz: 227, mz: 473, sz: 637 }, xs = [45, 185, 324, 464, 604];
    Array.prototype.slice.call(pl.querySelectorAll(".slot")).forEach(function (e) { e.parentNode.removeChild(e); });
    SLOT = {};
    ["osz", "omz", "mz", "sz"].forEach(function (row) {
      SLOT[row] = [];
      for (var c = 0; c < 5; c++) {
        var e = document.createElement("div");
        e.className = "slot" + (row === "osz" || row === "sz" ? " st2" : "");
        e.style.left = xs[c] + "px"; e.style.top = ys[row] + "px";
        e.setAttribute("data-r", row); e.setAttribute("data-c", c);
        e.onclick = slotClick;
        pl.appendChild(e);
        SLOT[row].push(e);
      }
    });
  }
  function slotClick(e) {
    if (!G || G.busy) return;
    var t = e.currentTarget;
    G.cur = { r: ROWS.indexOf(t.getAttribute("data-r")), c: +t.getAttribute("data-c") };
    drawCursor(); press();
  }
  function msg(h) { $("pMsg").innerHTML = h; }

  // ------------------------------------------------------------------ render a snapshot
  function render(st) {
    G.view = st;
    var me = st.sides[0], op = st.sides[1], d = DL[G.key];
    $("pOpp").innerHTML = '<div class="pf"><div class="face"' + (PORT[G.key] ? ' style="background-image:url(img/p_' + PORT[G.key] + '.webp)">' : ">" + d.icon) + '</div><div class="who">' + d.name + "<small>Bài: " + op.deck.length + " · Tay: " + op.hand.length + "</small></div></div>" +
      '<div class="lpbar"><i style="width:' + Math.min(100, op.lp / 80) + '%"></i></div><div class="lpnum">' + op.lp + "</div>";
    $("pMe").innerHTML = '<div class="pf"><div class="face" style="background-image:url(img/p_dong.webp)"></div><div class="who">Đồng (bạn)<small>Bài: ' + me.deck.length + " · " + realm().name + "</small></div></div>" +
      '<div class="lpbar"><i style="width:' + Math.min(100, me.lp / 80) + '%"></i></div><div class="lpnum">' + me.lp + "</div>";
    [["omz", op, true], ["mz", me, false]].forEach(function (x) {
      x[1].mz.forEach(function (m, c) { SLOT[x[0]][c].innerHTML = m ? monHTML(st, m, x[2]) : ""; });
    });
    [["osz", op, true], ["sz", me, false]].forEach(function (x) {
      x[1].sz.forEach(function (t, c) { SLOT[x[0]][c].innerHTML = t ? (x[2] ? cardHTML(0, { back: true, opp: true }) : cardHTML(t.id, { cls: "" }) ) : ""; });
    });
    // field card on the plane centre line
    var pl = $("plane"), fc = $("fieldTag");
    if (!fc) { fc = document.createElement("div"); fc.id = "fieldTag"; fc.style.cssText = "position:absolute;left:50%;top:402px;margin-left:-160px;width:320px;text-align:center;font:800 22px system-ui;color:#ffcf40;text-shadow:0 0 6px #000,0 0 12px #000"; pl.appendChild(fc); }
    fc.textContent = st.field ? C[st.field].icon + " " + C[st.field].name : "";
    // hand
    var h = "";
    me.hand.forEach(function (id, i) {
      var k = G.chain.indexOf(i);
      h += '<div class="hc' + (k >= 0 ? " sel" : "") + '" data-c="' + i + '">' + cardHTML(id) + (k >= 0 ? '<div class="badge">' + (k + 1) + "</div>" : "") + "</div>";
    });
    h += '<div class="endb" data-c="' + me.hand.length + '">⏭<br>Hết lượt</div>';
    $("hand").innerHTML = h;
    Array.prototype.forEach.call($("hand").children, function (e) {
      e.onclick = function () { if (!G || G.busy) return; G.cur = { r: 4, c: +e.getAttribute("data-c") }; drawCursor(); press(); };
    });
    var oh = '<div id="oppHand">';
    for (var i = 0; i < op.hand.length; i++) oh += cardHTML(0, { back: true });
    $("pOpp").insertAdjacentHTML("beforeend", "");
    drawCursor();
  }
  function monHTML(st, m, enemy) {
    if (m.face === "down") return cardHTML(m.id, { back: true, opp: enemy, cls: "def" });
    var c = C[m.id], A = DUEL.atkOf(st, m), D = DUEL.defOf(st, m), col = ELEM[m.star].col;
    var fig = PIC[m.id] ? '<img src="' + PIC[m.id] + '" alt="">' : c.icon;
    return cardHTML(m.id, { cls: m.pos === "def" ? "def" : "" }) +
      '<div class="holo' + (m.pos === "def" ? " def" : "") + (enemy ? " enemy" : "") + '"><div class="ring" style="background:radial-gradient(ellipse,' + col + ',rgba(0,0,0,0) 70%)"></div>' +
      '<div class="fig" style="-webkit-filter:drop-shadow(0 0 10px ' + col + ');filter:drop-shadow(0 0 10px ' + col + ')">' + fig + "</div>" +
      '<div class="tag">' + ELEM[m.star].icon + " " + (m.pos === "atk" ? "<b>" + A + "</b> / " + D : A + " / <i>" + D + "</i>") + "</div></div>";
  }

  // painted portraits (img/p_<name>.webp)
  var PORT = { lac: "lac", auco: "auco", bong: "bong", langlieu: "langlieu", chu: "chu", antiem: "antiem", sontinh: "sontinh", giong: "giong", thietdien: "thietdien", dong: "dong", sen: "sen", kimquy: "kimquy",
    bachke: "bachke", caolo: "caolo", anduong: "anduong", tronglang: "tronglang", mychau: "mychau", xichlong: "xichlong",
    lechan: "lechan", trungnhi: "trungnhi", thamlang: "thamlang", trungtrac: "trungtrac", badao: "badao", mai: "mai", thisach: "thisach",
    trieuquocdat: "trieuquocdat", voinga: "voinga", batrieu: "batrieu", hacklau: "hacklau", lucma: "lucma", bachlan: "bachlan",
    phamtu: "phamtu", lybi: "lybi", quangphuc: "quangphuc", chudongtu: "chudongtu", tiendung: "tiendung", thietba: "thietba",
    vanhanh: "vanhanh", lycongtuan: "lycongtuan", quanhoalu: "quanhoalu", thuyquai: "thuyquai", longdo: "longdo", thieuchu: "thieuchu",
    tudaohanh: "tudaohanh", minhkhong: "minhkhong", trauvang: "trauvang", ylan: "ylan", amsu: "amsu", levanthinh: "levanthinh",
    thancanhphuc: "thancanhphuc", tongdan: "tongdan", ungthanh: "ungthanh", lythuongkiet: "lythuongkiet", thietkypho: "thietkypho", thietkyns: "thietkyns",
    lychieuhoang: "lychieuhoang", tranthaitong: "tranthaitong", tranthudo: "tranthudo", tienquan: "tienquan", langtuong: "langtuong", lephutran: "lephutran", lythaito: "lythaito", lythanhtong: "lythanhtong",
    duongdinhnghe: "duongdinhnghe", kieucongtien: "kieucongtien", ngoquyen: "ngoquyen", hacpham: "hacpham", haithaitu: "haithaitu", laongu: "laongu",
    trannhantong: "trannhantong", quoctoan: "quoctoan", datuong: "datuong", bolao: "bolao", hungdao: "hungdao", thieuchu13: "thieuchu", bachlangtt: "bachlangtt",
    phamngulao: "phamngulao", binhtrong: "binhtrong", haksa: "haksa", nhatduat: "nhatduat", quangkhai: "quangkhai", yetkieu: "yetkieu",
    trankhanhdu: "trankhanhdu", haiquai: "haiquai", nguyenkhoai: "nguyenkhoai", bachlangtt15: "bachlangtt", luongtuong: "luongtuong",
    hungdao16: "hungdao", laongu16: "laongu", trannhantong16: "trannhantong", phamngulao16: "phamngulao", thieuchu16: "thieuchu", olang: "olang", huyentran: "huyentran",
    dieungu: "dieungu", macdinhchi: "macdinhchi", huyentran17: "huyentran", chiemvuong: "chiemvuong", trankhacchung: "trankhacchung", tesu: "tesu",
    chuvanan: "chuvanan", hoatuong: "hoatuong", thodong: "thodong", trankhatchan: "trankhatchan", thieuchu18: "thieuchu", hoalongvuong: "hoalongvuong",
    honguyentrung: "honguyentrung", nguyentrai: "nguyentrai",
    hoquyly: "hoquyly", honguyentrung19: "honguyentrung", nguyenphikhanh: "nguyenphikhanh", hlphotuong: "hlphotuong", thieuchu19: "thieuchu", hldaituong: "hldaituong",
    nguyentrai20: "nguyentrai", leloi: "leloi", lethan: "lethan", lelai: "lelai", nguyenchich: "nguyenchich", hltham: "hltham",
    trannguyenhan: "trannguyenhan", dongquan: "dongquan", lesat: "lesat", ngaophong: "ngaophong", thieuchu21: "thieuchu", hacde: "hacde",
    ruavang: "ruavang", lethanhtong: "lethanhtong2", lethaito: "lethaito", nguyenxi: "nguyenxi",
    luongthevinh: "luongthevinh", thannhantrung: "thannhantrung", ngosilien: "ngosilien", sangu: "sangu", haivuong: "haivuong",
    phungkhackhoan: "phungkhackhoan", lygiantuong: "lygiantuong", nguyenbinhkhiem: "nguyenbinhkhiem", tieuphu: "tieuphu", nguyenhoang: "nguyenhoang", phantranhma: "phantranhma",
    dinhbolinh: "dinhbolinh", docanhthac: "docanhthac", dinhtienhoang: "dinhtienhoang", lehoan: "lehoan", duongvannga: "duongvannga", hauho: "hauho" };
  // ------------------------------------------------------------------ cursor & info panel
  function rowLen(r) { return r === 4 ? G.view.sides[0].hand.length + 1 : 5; }
  function drawCursor() {
    if (!G) return;
    Array.prototype.forEach.call(document.querySelectorAll("#plane .slot"), function (e) { e.classList.remove("cur"); e.classList.remove("tgt"); e.classList.remove("can"); });
    Array.prototype.forEach.call($("hand").children, function (e) { e.classList.remove("cur"); });
    var st = G.view;
    // green dots: who can still attack
    if (!G.busy && G.st.act === 0) st.sides[0].mz.forEach(function (m, c) { if (DUEL.canAttack(G.st, 0, c)) SLOT.mz[c].classList.add("can"); });
    if (G.mode === "target") st.sides[1].mz.forEach(function (m, c) { if (m) SLOT.omz[c].classList.add("tgt"); });
    if (G.mode === "onto" || G.mode === "chain") st.sides[0].mz.forEach(function (m, c) { if (m) SLOT.mz[c].classList.add("tgt"); });
    var r = ROWS[G.cur.r];
    if (r === "hand") { var e = $("hand").children[G.cur.c]; if (e) e.classList.add("cur"); }
    else SLOT[r][G.cur.c].classList.add("cur");
    info();
  }
  function info() {
    var st = G.view, r = ROWS[G.cur.r], c = G.cur.c, id = 0, back = false, extra = "";
    if (r === "hand") id = st.sides[0].hand[c] || 0;
    else if (r === "mz" || r === "omz") { var m = st.sides[r === "mz" ? 0 : 1].mz[c]; if (m) { id = m.id; back = r === "omz" && m.face === "down"; if (!back) extra = "<br>Đang: " + (m.face === "down" ? "úp, " : "") + (m.pos === "atk" ? "⚔ Công" : "🛡 Thủ") + " · hành " + ELEM[m.star].icon + " " + ELEM[m.star].name + (m.boost ? " · cộng thêm " + m.boost : "") + (m.eq ? "<br>🗡 Đã gắn: " + (m.eqs || [m.eq]).map(function (q) { return C[q].name; }).join(", ") + " (" + (m.eqs || [m.eq]).length + "/" + THV.eqMax(m.id) + ")" : ""); } }
    else { var t = st.sides[r === "sz" ? 0 : 1].sz[c]; if (t) { id = t.id; back = r === "osz"; } }
    var h;
    if (!id) h = r === "hand" ? '<div style="margin-top:120px;font-size:18px">⏭ Hết lượt<br><span class="small">Kết thúc lượt, đến lượt đối thủ</span></div>' : '<div style="margin-top:120px" class="small">Ô trống</div>';
    else if (back) h = cardHTML(0, { back: true, opp: true, cls: "big" }) + '<div class="txt">Lá đang úp của đối thủ.</div>';
    else h = cardHTML(id, { big: true, code: !!S.seen[id] }) + '<div class="txt">' + cardText(id) + extra + "</div>";
    h += '<div class="small" style="position:absolute;left:8px;right:8px;bottom:8px">' + hintText() + "</div>";
    $("pInfo").innerHTML = h;
  }
  function hintText() {
    if (!G) return "";
    if (G.busy) return G.st.act === 1 ? "Đối thủ đang đi…" : G.auto ? "🤖 Đang tự đánh · Quay lại: menu" : "…";
    return { idle: "OK: chọn lá · Quay lại: menu", chain: "Chọn thêm lá cho chuỗi · OK lá đã chọn: đặt · OK lá của mình trên sân: ghép vào", zone: "Chọn ô để đặt · Quay lại: huỷ", target: "Chọn lá đối thủ để đánh · Quay lại: huỷ", equip: "Chọn lá quái để gắn · Quay lại: huỷ", onto: "Chọn lá của mình trên sân để ghép · Quay lại: huỷ" }[G.mode] || "";
  }
  function move(dir) {
    var r = G.cur.r, c = G.cur.c;
    if (dir === "left") c = Math.max(0, c - 1);
    if (dir === "right") c = Math.min(rowLen(r) - 1, c + 1);
    if (dir === "up" || dir === "down") {
      var nr = r + (dir === "up" ? -1 : 1);
      // in some modes only one row makes sense
      if (G.mode === "zone" || G.mode === "equip" || G.mode === "onto") nr = 2;
      if (G.mode === "target") nr = 1;
      // empty spell/trap rows are skipped
      var vw = G.view;
      while (G.mode === "idle" && (nr === 0 || nr === 3) && !vw.sides[nr === 0 ? 1 : 0].sz.some(function (x) { return x; })) nr += dir === "up" ? -1 : 1;
      if (nr < 0 || nr > 4) return;
      if (r === 4 && nr !== 4) c = Math.min(4, Math.round(c * 4 / Math.max(1, rowLen(4) - 1)));
      if (nr === 4) c = Math.min(rowLen(4) - 1, c);
      r = nr;
    }
    G.cur = { r: r, c: c };
    sfx("select");
    drawCursor();
  }

  // ------------------------------------------------------------------ player's choices
  function press() {
    if (!G || G.busy || G.st.over) return;
    var st = G.st, me = st.sides[0], r = ROWS[G.cur.r], c = G.cur.c;
    if (G.mode === "zone") {
      if (r !== "mz") return;
      var m = me.mz[c];
      chooseHow(c, !!m);
      return;
    }
    if (G.mode === "equip") {
      if (r !== "mz" || !me.mz[c]) return;
      var eqi = G.chain[0];
      if (!DUEL.equipFits(me.hand[eqi], me.mz[c].id)) { MP.toast("Trang bị này không hợp với lá đó", 1600); return; }
      if (!DUEL.eqRoom(me.mz[c])) { MP.toast(THV.eqMax(me.mz[c].id) > 1 ? "Lá này đã gắn đủ " + THV.eqMax(me.mz[c].id) + " trang bị" : "Lá này đã có trang bị rồi – mỗi lá chỉ gắn 1 (trừ lá anh hùng như Thánh Gióng)", 2400); return; }
      doPlace([eqi], -1, null, null, null, c);
      return;
    }
    if (G.mode === "target") {
      if (r !== "omz" || !st.sides[1].mz[c]) return;
      var z = G.att; G.mode = "idle";
      act(DUEL.attack(st, 0, z, c));
      return;
    }
    if (r === "hand") {
      if (c >= me.hand.length) { endTurnAsk(); return; }
      handMenu(c);
      return;
    }
    if (r === "mz" && me.mz[c] && G.chain.length) { chooseHow(c, true); return; }
    if (G.mode === "onto") {
      if (r !== "mz" || !me.mz[c]) return;
      chooseHow(c, true);
      return;
    }
    if (r === "mz" && me.mz[c]) { monMenu(c); return; }
  }
  function handMenu(i) {
    var st = G.st, me = st.sides[0], id = me.hand[i], card = C[id];
    if (st.placed || st.attacked) { MP.toast(st.attacked ? "Đã tấn công rồi, không đặt thêm được" : "Mỗi lượt chỉ đặt 1 lần – giờ hãy tấn công hoặc hết lượt", 2000); return; }
    var k = G.chain.indexOf(i);
    if (G.chain.length) {
      if (k < 0) { G.chain.push(i); G.mode = "chain"; sfx("card"); render(G.view); return; }
      MP.dialog("🔗 Chuỗi " + G.chain.length + " lá", G.chain.map(function (x, n) { return n + 1 + ". " + C[me.hand[x]].name; }).join("\n"), [
        ["▶ Đặt chuỗi " + G.chain.length + " lá", function () { pickZone(); }],
        ["✖ Bỏ lá này", function () { G.chain.splice(k, 1); if (!G.chain.length) G.mode = "idle"; render(G.view); }],
        ["✖ Bỏ chọn hết", cancelMode],
      ], { onCancel: function () {} });
      return;
    }
    var b = [];
    if (card.kind === "m") b.push(["▶ Đặt lá này", function () { G.chain = [i]; pickZone(); }]);
    if (card.kind === "spell" || card.kind === "field") b.push(["✨ Dùng phép", function () { G.chain = [i]; doPlace([i], -1); }]);
    if (card.kind === "trap") b.push(["🕸️ Úp bẫy", function () { if (me.sz.indexOf(null) < 0) { MP.toast("Hết ô phép/bẫy", 1500); G.chain = []; return; } G.chain = [i]; doPlace([i], -1); }]);
    if (card.kind === "equip") b.push(["🗡 Gắn vào lá quái", function () {
      if (!me.mz.some(function (m) { return m && DUEL.equipFits(id, m.id) && DUEL.eqRoom(m); })) { MP.toast("Không có lá quái hợp để gắn (mỗi lá gắn 1 trang bị, Thánh Gióng gắn được 3)", 2400); return; }
      G.chain = [i]; G.mode = "equip"; G.cur = { r: 2, c: Math.max(0, me.mz.findIndex ? me.mz.findIndex(function (m) { return m; }) : 0) }; render(G.view);
    }]);
    if (me.mz.some(function (m) { return m; }) && (card.kind === "m" || card.kind === "equip")) b.push(["🧬 Ghép với lá trên sân", function () {
      G.chain = [i]; G.mode = "onto"; G.cur = { r: 2, c: Math.max(0, me.mz.findIndex(function (m) { return m; })) }; render(G.view);
      msg("Chọn <b>lá quái của mình trên sân</b> để ghép (dung hợp hoặc gắn trang bị).");
    }]);
    b.push(["🔗 Chọn để dung hợp", function () { G.chain = [i]; G.mode = "chain"; render(G.view); MP.toast("Chọn thêm lá trên tay, rồi bấm OK vào lá đã chọn để đặt – hoặc bấm OK vào lá quái của mình trên sân để ghép với nó", 3200); }]);
    b.push(["✖ Huỷ", null]);
    MP.dialog(card.icon + " " + card.name, card.kind === "m" ? card.atk + " / " + card.def + " · " + stars(card.star) : card.info, b);
  }
  function pickZone() {
    var me = G.st.sides[0];
    var onlyMagic = G.chain.every(function (x) { return C[me.hand[x]].kind !== "m"; });
    if (onlyMagic && G.chain.length === 1) { doPlace(G.chain, -1); return; }
    G.mode = "zone";
    var free = me.mz.indexOf(null);
    G.cur = { r: 2, c: free >= 0 ? free : 0 };
    render(G.view);
    msg("Chọn <b>ô</b> để đặt.<br>Ô có sẵn lá quái của mình: ghép chuỗi với lá đó (dung hợp trên sân).");
  }
  // how the monster lands: position, then element
  function chooseHow(zone, onto) {
    var me = G.st.sides[0], ids = G.chain.map(function (x) { return me.hand[x]; });
    var start = onto ? me.mz[zone] : null;
    var res = DUEL.foldChain(G.st, start, ids);
    if (!res.mon) { doPlace(G.chain, zone); return; }
    var fused = res.steps.some(function (s) { return s.k === "fuse"; }), single = !start && ids.length === 1;
    var opts = [["⚔ Công (đánh được)", function () { chooseStar(zone, "atk", "up", res.mon.id); }], ["🛡 Thủ (chịu đòn)", function () { chooseStar(zone, "def", "up", res.mon.id); }]];
    if (single) opts.push(["🂠 Úp mặt (thủ, giấu lá)", function () { chooseStar(zone, "def", "down", res.mon.id); }]);
    opts.push(["✖ Huỷ", cancelMode]);
    // fusion results stay a surprise until they land
    MP.dialog(single ? C[ids[0]].icon + " " + C[ids[0]].name : "🔗 Chuỗi " + ids.length + " lá", single ? "Đặt ở tư thế nào?" : "Kết quả sẽ hiện khi đặt xuống. Đặt ở tư thế nào?", opts, { onCancel: cancelMode });
  }
  function chooseStar(zone, pos, face, id) {
    var c = C[id], best = DUEL.pickStar(G.st, 0, id);
    var hint = function (e) { var b = ELEM[e]; return b.icon + " " + b.name + " (khắc " + ELEM[b.beats].name + ")" + (e === best ? " ✓ nên chọn" : ""); };
    if (!G.chain.length) return;
    var ids = G.chain.map(function (x) { return G.st.sides[0].hand[x]; }), single = ids.length === 1 && !G.st.sides[0].mz[zone];
    if (!single) { G.askStar = true; doPlace(G.chain, zone, pos, face, null); return; } // a fusion result: chosen once it shows
    MP.dialog("Chọn hành cho " + c.icon + " " + c.name, "Lá có 2 hành. Hành khắc hành của đối thủ thì +500 khi đánh nhau.", [
      [hint(c.el[0]), function () { doPlace(G.chain, zone, pos, face, c.el[0]); }],
      [hint(c.el[1]), function () { doPlace(G.chain, zone, pos, face, c.el[1]); }],
    ], { onCancel: cancelMode });
  }
  // after a chain lands, pick the element of the new monster
  function askStarAfter() {
    var st = G.st, me = st.sides[0], z = -1;
    me.mz.forEach(function (m, i) { if (m && m.newTurn && m.face === "up" && G.landed === i) z = i; });
    if (z < 0) return false;
    var m = me.mz[z], c = C[m.id], best = DUEL.pickStar(st, 0, m.id);
    var hint = function (e) { var b = ELEM[e]; return b.icon + " " + b.name + " (khắc " + ELEM[b.beats].name + ")" + (e === best ? " ✓ nên chọn" : ""); };
    G.busy = true;
    MP.dialog("Chọn hành cho " + c.icon + " " + c.name, "Lá có 2 hành. Hành khắc hành của đối thủ thì +500 khi đánh nhau.", [
      [hint(c.el[0]), function () { DUEL.setStar(st, 0, z, c.el[0]); G.busy = false; render(st); afterEvents(); }],
      [hint(c.el[1]), function () { DUEL.setStar(st, 0, z, c.el[1]); G.busy = false; render(st); afterEvents(); }],
    ], { onCancel: function () { G.busy = false; render(st); afterEvents(); } });
    return true;
  }
  function doPlace(idx, zone, pos, face, star, target) {
    var list = idx.slice();
    G.chain = []; G.mode = "idle";
    act(DUEL.place(G.st, 0, list, zone, pos, face, star, target));
  }
  function cancelMode() { G.chain = []; G.mode = "idle"; G.cur = { r: 4, c: Math.min(G.cur.c, rowLen(4) - 1) }; render(G.view); msg("Đến lượt bạn."); }
  function monMenu(z) {
    var st = G.st, m = st.sides[0].mz[z], b = [];
    if (DUEL.canAttack(st, 0, z)) b.push(["⚔ Tấn công", function () {
      var foes = st.sides[1].mz.some(function (x) { return x; });
      if (!foes) { act(DUEL.attack(st, 0, z, -1)); return; }
      G.mode = "target"; G.att = z;
      var t = 0; st.sides[1].mz.forEach(function (x, i) { if (x && !st.sides[1].mz[t]) t = i; });
      G.cur = { r: 1, c: t }; render(G.view);
    }]);
    if (!m.att && !m.posChanged) b.push([m.face === "down" ? "🔄 Lật ngửa (sang Công)" : m.pos === "atk" ? "🛡 Đổi sang Thủ" : "⚔ Đổi sang Công", function () { act(DUEL.flip(st, 0, z)); }]);
    if (!b.length) { MP.toast(st.turn === 1 ? "Lượt đầu chưa được tấn công" : m.att ? "Lá này đã đánh lượt này" : "Lá này đã đổi thế trong lượt này", 1800); return; }
    b.push(["✖ Huỷ", null]);
    MP.dialog(C[m.id].icon + " " + C[m.id].name, DUEL.atkOf(st, m) + " / " + DUEL.defOf(st, m) + (st.turn === 1 ? "\n(Lượt đầu chưa được tấn công)" : ""), b);
  }
  function endTurnAsk() {
    G.mode = "idle"; G.chain = [];
    endPlayerTurn();
  }
  function endPlayerTurn() {
    G.busy = true; drawCursor();
    playEvents(DUEL.endTurn(G.st), afterEvents);
  }
  // play what the player did, then hand control back
  function act(ev) {
    if (!ev.length) { render(G.st); return; }
    G.landed = -1;
    ev.forEach(function (e) { if (e.t === "summon" && e.side === 0) G.landed = e.zone; });
    if (G.landed < 0) G.askStar = false;
    G.busy = true; drawCursor();
    playEvents(ev, afterEvents);
  }
  function afterEvents() {
    var st = G.st;
    render(st);
    if (st.over) { later(500, finish); return; }
    if (st.act === 1) { later(T(450), aiTurn); return; }
    if (G.auto) { later(T(350), function () { aiTurn(true); }); return; }
    G.busy = false;
    if (G.askStar) { G.askStar = false; if (askStarAfter()) return; }
    if (G.wantMenu) { G.wantMenu = false; duelMenu(); }
    if (G.mode === "idle") {
      var can = st.sides[0].mz.some(function (m, c) { return DUEL.canAttack(st, 0, c); });
      msg((st.stopAttacks && !st.attacked ? "📯 <b>Lượt này không tấn công được</b> (Nam Quốc Sơn Hà).<br>" : "") + (st.placed ? (can ? "Chọn lá quái có <b>chấm xanh</b> để tấn công, hoặc <b>⏭ Hết lượt</b>." : "Hết việc lượt này: chọn <b>⏭ Hết lượt</b>.") :
        "Lượt " + st.turn + " · <b>đến lượt bạn</b>.<br>Chọn lá trên tay để đặt (hoặc dung hợp)."));
      // put the cursor where the next step is: new turn → the hand; after placing → an attacker, or ⏭ Hết lượt
      var stepKey = st.turn + ":" + (st.placed ? 1 : 0) + ":" + (st.attacked ? 1 : 0);
      if (G.stepKey !== stepKey || G.cur.r !== 4 && G.cur.r !== 2) {
        var fresh = !st.placed && !st.attacked;
        var att = -1; st.sides[0].mz.forEach(function (m, c) { if (att < 0 && DUEL.canAttack(st, 0, c)) att = c; });
        if (fresh) G.cur = { r: 4, c: 0 };
        else if (att >= 0) G.cur = { r: 2, c: att };
        else G.cur = { r: 4, c: rowLen(4) - 1 };
        G.stepKey = stepKey;
      }
      if (G.cur.r === 4) G.cur.c = Math.min(G.cur.c, rowLen(4) - 1);
    }
    drawCursor();
  }
  // the computer's turn (also used for 🤖 Tự đánh on the player's side)
  function aiTurn(mine) {
    if (!G || G.st.over) return;
    var st = G.st, side = mine ? 0 : 1, lv = mine ? 2 : G.lv;
    if (mine && (!G.auto || G.wantMenu)) { G.busy = false; afterEvents(); return; }
    msg(mine ? "🤖 <b>Đang tự đánh…</b><br>Quay lại để dừng." : DL[G.key].icon + " <b>" + DL[G.key].name + "</b> đang suy nghĩ…");
    var steps = [];
    var p = DUEL.planPlace(st, side, lv);
    if (p) steps.push(function (next) { playEvents(DUEL.place(st, side, p.place, p.zone, p.pos, p.face, p.star, p.target), next); });
    steps.push(function (next) {
      var ev = [];
      DUEL.planRaise(st, side, lv).forEach(function (z) { ev = ev.concat(DUEL.flip(st, side, z)); });
      DUEL.planGuard(st, side).forEach(function (z) { ev = ev.concat(DUEL.flip(st, side, z)); });
      playEvents(ev, next);
    });
    var n = 0;
    function attacks(next) {
      if (st.over || n++ > 6) { next(); return; }
      var a = DUEL.planAttack(st, side, lv);
      if (!a) { next(); return; }
      playEvents(DUEL.attack(st, side, a.zone, a.target), function () { attacks(next); });
    }
    steps.push(attacks);
    steps.push(function (next) { if (st.over) { next(); return; } later(T(250), function () { playEvents(DUEL.endTurn(st), next); }); });
    (function run(i) {
      if (i >= steps.length || st.over) { afterEvents(); return; }
      steps[i](function () { render(st); later(T(200), function () { run(i + 1); }); });
    })(0);
  }

  // ------------------------------------------------------------------ duel menu (Back)
  function duelMenu() {
    if (!G) return;
    var b = [["▶ Tiếp tục", null]];
    if (!G.busy && G.st.act === 0) b.push(["⏭ Kết thúc lượt", endTurnAsk]);
    b.push(["🤖 Tự đánh: " + (G.auto ? "Bật" : "Tắt"), function () {
      G.auto = !G.auto; S.set.auto = G.auto ? 1 : 0; save();
      if (G.auto && !G.busy && G.st.act === 0) { G.busy = true; aiTurn(true); }
    }]);
    b.push(["⏩ Tốc độ: " + SPEEDS[S.set.speed].n, function () { S.set.speed = (S.set.speed + 1) % 3; save(); duelMenu(); }]);
    b.push(["✨ Hiệu ứng: " + (S.set.fx ? "Bật" : "Tắt"), function () { S.set.fx = S.set.fx ? 0 : 1; save(); duelMenu(); }]);
    b.push(["📖 Hướng dẫn", function () { help(0, duelMenu); }]);
    b.push(["🏳 Đầu hàng", function () { MP.dialog("Đầu hàng?", "Trận này tính là thua.", [["🏳 Đầu hàng", function () { G.st.over = true; G.st.winner = 1; G.st.why = "Đầu hàng"; finish(); }], ["Không", null]]); }]);
    MP.dialog("⏸ Trận đấu", DL[G.key].name + " · lượt " + G.st.turn, b);
  }

  // ------------------------------------------------------------------ end of the duel
  function drawCard(key, sc) {
    var d = DL[key], t = sc.rank === "S" || sc.rank === "A" ? (sc.style === "pow" ? "sp" : "sm") : "n";
    var table = d[t].filter(function (e) { return !(sc.rank === "A" && C[e[0]].rar === "L"); });
    var leg = legOf(key);
    // anti-bad-luck: the 51st S win without the legend gives it
    if (sc.rank === "S" && leg.length) {
      S.sWins[key] = (S.sWins[key] || 0) + 1;
      if (S.sWins[key] % 51 === 0 && !(S.coll[leg[0]] > 0)) return leg[0];
    }
    var sum = dropSum(table), r = Math.random() * sum;
    for (var i = 0; i < table.length; i++) { r -= table[i][1]; if (r < 0) return table[i][0]; }
    return table[0][0];
  }
  function finish() {
    var st = G.st, d = DL[G.key], win = st.winner === 0, story = G.opt.story;
    G.busy = true;
    // what the player found during the duel stays found, win or lose
    var newF = [];
    (st.found || []).forEach(function (f) { var k = f[0] + "-" + f[1]; if (!S.found[k] && !S.found[f[1] + "-" + f[0]]) { S.found[k] = f[2]; newF.push(f); } });
    Object.keys(st.seen).forEach(function (k) { S.seen[k] = 1; });
    var after = function () { var fk = G && G.key; G = null; if (story !== undefined) storyScreen(); else freeScreen(fk); };
    if (!win) {
      save(); sfx("lose");
      var lines = "Lý do: " + (st.why || "Hết máu") + (newF.length ? "\n📗 Công thức mới: " + newF.map(function (f) { return C[f[2]].name; }).join(", ") : "");
      var stp = story !== undefined ? STEPS[story].step : null;
      if (stp && stp.story) { // the scripted defeat: the story goes on
        S.prog = Math.max(S.prog, story + 1); save();
        var ch0 = THV.CHAPTERS[STEPS[story].ch].n;
        MP.dialog("💀 Thua…", "Bóng Hắc Đế quá mạnh.\n" + lines, [["▶ Tiếp truyện", function () { scene(stp.post, storyScreen, ch0); }]], { onCancel: function () { scene(stp.post, storyScreen, ch0); } });
        return;
      }
      MP.dialog("💀 Thua rồi", lines + "\n\nMẹo: xếp lại bộ bài, thử dung hợp và chọn hành khắc đối thủ.", [
        ["🔁 Đấu lại", function () { startDuel(G.key, G.opt); }], ["↩ Về", after]], { onCancel: after });
      return;
    }
    var sc = DUEL.score(st), id = drawCard(G.key, sc), r0 = realmIdx();
    S.coll[id] = (S.coll[id] || 0) + 1; S.seen[id] = 1;
    S.wins[G.key] = (S.wins[G.key] || 0) + 1;
    var silver = Math.round(d.silver * ({ S: 2, A: 1.5, B: 1.2, C: 1, D: 0.8 }[sc.rank]));
    var hlUp = { S: 4, A: 3, B: 2, C: 1, D: 1 }[sc.rank];
    S.silver += silver; S.hl += hlUp;
    var firstStory = story !== undefined && story >= S.prog;
    if (firstStory) S.prog = story + 1;
    save(); sfx("win");
    var up = realmIdx() > r0 ? '<div style="color:#5aff8a;font-weight:800">⬆ Lên cảnh giới ' + realm().name + "! Dùng được lá " + realm().star + "★</div>" : "";
    var h = '<div style="font-size:22px;font-weight:900;color:#ffcf40">Hạng ' + sc.rank + " · " + sc.pts + " điểm · thắng bằng " + (sc.style === "pow" ? "Công ⚔" : "Mưu 🧠") + "</div>" +
      '<div style="font-size:13px;color:#d8c8a0">50 điểm gốc · Công ⚔ ' + (sc.pow >= 0 ? "+" : "") + sc.pow + " · Mưu 🧠 " + (sc.tec >= 0 ? "+" : "") + sc.tec + " · cần 90 để được S (xem Hướng dẫn)</div>" +
      '<div style="font-size:13px;color:#d8c8a0">⚡ Thắng ở lượt ' + sc.turns + " (Công " + (sc.tb >= 0 ? "+" : "−") + Math.abs(sc.tb) + ")</div>" +
      '<div style="font-size:13px;color:#d8c8a0">🔥 Dung hợp thành công ' + sc.fus + " lần (+" + sc.fus * 6 + ")" + (sc.fail ? " · hỏng " + sc.fail + " lần (−" + sc.fail * 4 + ")" : "") + "</div>" +
      '<div style="margin:6px 0">💰 +' + silver + " lượng · 🔥 Hồn Lực +" + hlUp + " (" + S.hl + ")</div>" + up +
      '<div style="display:flex;align-items:center;justify-content:center;margin-top:4px"><div>' + cardHTML(id, { big: true, cls: "mid" }) + '</div><div style="text-align:left;margin-left:10px">🎁 Nhận được:<br><b style="font-size:18px">' + C[id].name + '</b><br><span style="color:' + RAR[C[id].rar].col + ';font-weight:800">' + RAR[C[id].rar].name + "</span>" +
      (S.coll[id] === 1 ? '<br><span style="color:#5aff8a">✨ Lá mới!</span>' : "<br>Đang có ×" + S.coll[id]) + "</div></div>" +
      (newF.length ? '<div style="margin-top:4px;font-size:14px">📗 Công thức mới: ' + newF.slice(0, 4).map(function (f) { return C[f[2]].name; }).join(", ") + (newF.length > 4 ? "…" : "") + " (xem 🔥 Sổ dung hợp)</div>" : "");
    var next = function () { if (firstStory) scene(STEPS[story].step.post, storyScreen, THV.CHAPTERS[STEPS[story].ch].n); else after(); };
    var again = ["🔁 Đấu lại", function () { startDuel(G.key, G.opt); }];
    // farming a duel again: "Đấu lại" comes first so OK replays at once; the first story win goes on with the story
    MP.dialog("🏆 Chiến thắng!", h, firstStory ? [["▶ Tiếp", next], again] : [again, ["↩ Về", next]], { html: true, onCancel: next });
  }

  // ================================================================== animations
  function T(ms) { return Math.round(ms * SPEEDS[S.set.speed].k * (S.set.fx ? 1 : 0.35)); }
  function later(ms, fn) { setTimeout(fn, ms); }
  function fxEl(html, cls, x, y) {
    var e = document.createElement("div");
    e.className = cls || "";
    e.innerHTML = html;
    if (x !== undefined) { e.style.left = x + "px"; e.style.top = y + "px"; }
    $("fx").appendChild(e);
    return e;
  }
  function kill(e, ms) { setTimeout(function () { if (e.parentNode) e.parentNode.removeChild(e); }, ms); }
  // centre of a slot (or panel) in the 1280×720 board space
  function pt(el) {
    var R = $("root").getBoundingClientRect(), r = el.getBoundingClientRect(), k = G.k || 1;
    return { x: (r.left + r.width / 2 - R.left) / k, y: (r.top + r.height / 2 - R.top) / k };
  }
  function slotOf(side, zone, st2) { return SLOT[(side === 0 ? "" : "o") + (st2 ? "sz" : "mz")][zone]; }
  function banner(text, sub, red, ms, gold) {
    var e = fxEl(text + (sub ? "<small>" + sub + "</small>" : ""), "banner pic" + (gold ? " gold" : "") + (red ? " red" : ""));
    e.style.webkitAnimationDuration = e.style.animationDuration = (ms || 1000) / 1000 + "s";
    kill(e, ms || 1000);
  }
  function flashAt(p, col, size) {
    var s = size || 120, e = fxEl("", "flash", p.x - s / 2, p.y - s / 2);
    e.style.width = e.style.height = s + "px";
    e.style.background = "radial-gradient(circle, #fff 0, " + (col || "#ffcf40") + " 30%, rgba(0,0,0,0) 70%)";
    kill(e, 520);
  }
  function burst(p, icons, n, dist) {
    for (var i = 0; i < n; i++) (function (i) {
      var e = fxEl(icons[i % icons.length], "bit", p.x - 15, p.y - 15);
      setTimeout(function () {
        var a = i / n * Math.PI * 2 + Math.random() * 0.5, d = (dist || 90) * (0.6 + Math.random() * 0.6);
        e.style.left = p.x - 15 + Math.cos(a) * d + "px"; e.style.top = p.y - 15 + Math.sin(a) * d + "px";
        e.style.opacity = "0"; e.style.webkitTransform = e.style.transform = "scale(1.6) rotate(" + ((Math.random() * 360) | 0) + "deg)";
      }, 20);
      kill(e, 800);
    })(i);
  }
  // a painted effect (img/fx_<name>.webp) that grows and fades at p
  function spr(name, p, size, ms, delay, rot) {
    var go = function () {
      var e = fxEl('<img src="img/fx_' + name + '.webp" style="width:100%;height:100%" alt="">', "spr", p.x - size / 2, p.y - size / 2);
      e.style.width = e.style.height = size + "px";
      e.style.webkitAnimationDuration = e.style.animationDuration = (ms || 600) / 1000 + "s";
      if (rot) { e.firstChild.style.webkitTransform = e.firstChild.style.transform = "rotate(" + rot + "deg)"; }
      kill(e, (ms || 600) + 30);
    };
    if (delay) setTimeout(go, delay); else go();
  }
  var BIG_FX = { rt: "rong", lt: "ho", cm: "phuong", tl: "nui", cc: "tre", bt: "ky", ds: "bua", ym: "bua", cb: "tre", dt: "ky" };
  var SPELL_FX = { heal1000: "heal", heal2000: "heal", burn500: "arrows", burn1000: "sam", flood: "flood", rally: "equip", wind: "wind", fTan: "field", fHong: "field", fCoLoa: "field", volley: "arrows", drum300: "equip", fNua: "field", fVanXuan: "field", fDaTrach: "field", roar: "wind", drum500: "equip", heal2500: "heal", ebb: "flood", reed: "equip", unite: "heal", fTrieu: "field", fHoaLu: "field", fDoiDo: "field", fVanMieu: "field", fNhuNguyet: "field", fDongA: "field", longmach: "equip", puppet: "equip", thudo: "equip", counter: "curse", tower: "heal", hich: "equip", dienhong: "heal", tattoo: "equip", quy: "equip", hamtu: "curse", fChuongDuong: "field", fVanDon: "field", fBachDang16: "field", fOLy: "field", fQuocTuGiam: "field", fTayDo: "field", fLamSon: "field", fChiLang: "field", fHongDuc: "field", fHoanhSon: "field", unseal: "wind", strike: "sam", bag: "vortex", nqsh: "shield" };
  var TRAP_FX = { ambush: "spikes", stakes: "spikes", spikes: "spikes", mask: "shield", web: "curse", turn: "wind", rocks: "nui", swamp: "flood", bachdang: "spikes", feign: "shield", bridge: "flood", wall: "shield", bell: "wind", retreat: "shield" };
  function floatNum(p, text, heal) { var e = fxEl(text, "num" + (heal ? " heal" : ""), p.x - 40, p.y - 30); kill(e, 1000); }
  function shake() { var r = $("root"); r.classList.remove("shake"); void r.offsetWidth; r.classList.add("shake"); }
  var EL_FX = { hoa: ["🔥", "💥", "🔥"], thuy: ["💧", "🌊", "💦"], moc: ["🍃", "🌿", "🍂"], kim: ["⚔", "✨", "⚡"], tho: ["⛰️", "💥", "⛰"] };
  var SKILLS = {
    cb: ["Xung Phong", "Giáo Đồng Đâm Thẳng", "Phá Trận"], lt: ["Vồ Mồi", "Húc Sừng", "Gầm Rung Núi"], bt: ["Thiết Kỵ Đạp Trận", "Giáo Sắt Phương Bắc", "Tên Lửa Rợp Trời"],
    rt: ["Long Hống", "Sóng Thần", "Quẫy Đuôi Vỡ Đê"], dt: ["Đại Đao Trấn Quốc", "Hiệu Lệnh Tướng Quân", "Thần Tốc"], ym: ["Yêu Khí Mù Mịt", "Móng Vuốt Bóng Đêm", "Mê Hồn Trận"],
    cm: ["Cánh Gió Lốc", "Mỏ Sắt Lao Xuống", "Lửa Phượng Hoàng"], tl: ["Thần Lực Trời Nam", "Hô Phong Hoán Vũ", "Dời Non Lấp Biển"], cc: ["Rễ Cây Trói Buộc", "Tre Ngà Xuyên Giáp", "Mưa Hoa Thần"],
    ds: ["Bùa Trấn Yêu", "Chưởng Tâm Hỏa", "Ngũ Hành Đại Pháp"],
  };
  var MAGIC_TYPES = { ds: 1, tl: 1, ym: 1, cc: 1 };
  function skillName(m, st) {
    var c = C[m.id], list = SKILLS[c.type] || ["Đánh"], strong = DUEL.atkOf(st, m) >= 2000;
    var n = list[(m.id + st.turn) % list.length];
    return { name: n, head: strong ? "TUYỆT CHIÊU" : MAGIC_TYPES[c.type] ? "PHÉP THUẬT" : "CHIÊU THỨC", strong: strong };
  }

  function playEvents(evs, done) {
    var i = 0;
    (function next() {
      if (!G) return;
      if (i >= evs.length) { done(); return; }
      var e = evs[i++];
      animate(e, function () { if (G) next(); });
    })();
  }
  function animate(e, cb) {
    var fx = !!S.set.fx, st = e.snap, prev = G.view;
    switch (e.t) {
      case "turn":
        render(st);
        if (fx) banner(e.side === 0 ? "LƯỢT CỦA BẠN" : "LƯỢT ĐỐI THỦ", "Lượt " + st.turn, e.side === 1, T(900) + 200);
        sfx("drum");
        later(fx ? T(900) : T(200), cb); return;
      case "draw":
        render(st); sfx("deal"); later(T(300), cb); return;
      case "chain":
        if (!e.steps.length) { cb(); return; }
        fusionShow(e.steps, cb); return;
      case "summon":
        render(st);
        var sl = slotOf(e.side, e.zone), h = sl.querySelector(".holo");
        if (h && fx) h.classList.add("rise");
        if (fx) { var p = pt(sl); spr("summon", { x: p.x, y: p.y + 20 }, 210, T(900)); spr("pillar", { x: p.x, y: p.y - 40 }, 220, T(800)); }
        sfx("summon");
        later(fx ? T(650) : T(150), cb); return;
      case "spell":
        render(st); sfx("spell");
        if (fx) {
          var ce = fxEl('<div class="center">' + cardHTML(e.id, { big: true }) + "</div>", "");
          ce.style.cssText = "position:absolute;left:0;top:0;width:1280px;height:720px";
          banner("📜 " + C[e.id].name, C[e.id].info, false, T(1100) + 300, true);
          if (SPELL_FX[C[e.id].eff]) spr(SPELL_FX[C[e.id].eff], pt($(e.side === 0 ? "pOpp" : "pMe")).x ? { x: 640, y: 380 } : { x: 640, y: 380 }, 360, T(1100));
          kill(ce, T(1100) + 200);
          later(T(1100) + 200, cb);
        } else { msg("📜 " + C[e.id].name); later(T(300), cb); }
        return;
      case "field": render(st); if (fx) { banner("🏞 " + C[e.id].name, C[e.id].info, false, T(1000) + 200, true); spr("field", { x: 625, y: 330 }, 420, T(1100)); } sfx("spell"); later(fx ? T(1000) : T(200), cb); return;
      case "setTrap": render(st); sfx("card"); later(T(300), cb); return;
      case "trap":
        render(st); sfx("trap");
        if (fx) { banner("🕸️ BẪY: " + C[e.id].name, C[e.id].info.replace(/^Bẫy: /, ""), true, T(1100) + 200); spr(TRAP_FX[C[e.id].eff] || "spikes", { x: 625, y: 330 }, 340, T(1000)); }
        else msg("🕸️ Bẫy: " + C[e.id].name);
        later(fx ? T(1100) : T(300), cb); return;
      case "equip":
        render(st); sfx("spell");
        if (fx) { var pe = pt(slotOf(e.side, e.zone)); spr("equip", pe, 200, T(800)); floatNum(pe, "+" + C[e.id].eff, true); }
        later(T(600), cb); return;
      case "fizzle": render(st); MP.toast(C[e.id].name + " không dùng được", 1500); later(T(400), cb); return;
      case "buff": render(st); sfx("heal"); if (fx) spr("equip", { x: 625, y: e.side === 0 ? 420 : 200 }, 260, T(700)); later(T(400), cb); return;
      case "destroyST": if (fx) spr("shatter", pt(slotOf(e.side, e.zone, true)), 150, T(600)); sfx("break"); render(st); later(T(350), cb); return;
      case "pos": render(st); sfx("card"); later(T(250), cb); return;
      case "reveal": render(st); sfx("card"); later(T(350), cb); return;
      case "attack": attackShow(e, prev, st, cb); return;
      case "clash":
        if (!fx) { cb(); return; }
        var box = fxEl('<div class="center"><div class="clashbox pic"><div style="text-align:center"><div class="n">' + e.A + "</div>" + (e.aStar ? '<span class="plus">+500 khắc hành!</span>' : "") + '</div><div class="vs pic">VS</div><div style="text-align:center"><div class="n">' + e.D + "</div>" + (e.dStar ? '<span class="plus">+500 khắc hành!</span>' : "") + '<span style="font-size:13px">' + (e.dpos === "atk" ? "công" : "thủ") + "</span></div></div></div>", "");
        box.style.cssText = "position:absolute;left:0;top:-120px;width:1280px;height:720px";
        kill(box, T(900));
        later(T(900), cb); return;
      case "destroy":
        var sd = slotOf(e.side, e.zone), pd = pt(sd);
        sfx("break");
        if (fx) { spr("shatter", pd, 210, T(650)); spr("smoke", pd, 220, T(800), T(200)); }
        render(st);
        later(fx ? T(550) : T(150), cb); return;
      case "lp":
        render(st);
        var panel = $(e.side === 0 ? "pMe" : "pOpp"), pp = pt(panel);
        floatNum(pp, (e.n > 0 ? "+" : "") + e.n, e.n > 0);
        if (fx) spr(e.n > 0 ? "heal" : "warn", pp, 200, T(700));
        if (e.n < 0) { sfx("hit"); if (fx && e.n <= -1000) shake(); } else sfx("heal");
        later(T(700), cb); return;
      case "bounce":
        if (fx) { var pb = pt(slotOf(e.side, e.zone)); floatNum(pb, "DỘI LẠI!", false); spr("shield", pb, 190, T(600)); }
        later(T(450), cb); return;
      case "blocked": if (fx) { banner("🎭 Chặn đòn!", "", true, T(800) + 200); spr("shield", { x: 625, y: 330 }, 300, T(800)); } later(T(700), cb); return;
      case "end": render(st); later(T(300), cb); return;
      default: render(st); cb();
    }
  }
  // fusion: the cards meet in the middle, flash, the new card appears
  function fusionShow(steps, cb) {
    var fx = !!S.set.fx, i = 0;
    (function one() {
      if (i >= steps.length) { cb(); return; }
      var s = steps[i++];
      var okF = s.k === "fuse", eqp = s.k === "equip";
      if (!fx) { if (okF) sfx("fusion"); else if (s.k === "fail") sfx("fail"); later(T(250), one); return; }
      var wrap = fxEl("", ""); wrap.style.cssText = "position:absolute;left:0;top:0;width:1280px;height:720px;background:rgba(0,0,0,.45)";
      spr("vortex", { x: 640, y: 360 }, 460, T(1600));
      var a = fxEl(cardHTML(s.a, { big: true }), "fly", 260, 200), b = fxEl(cardHTML(s.b, { big: true }), "fly", 790, 200);
      setTimeout(function () { a.style.left = "430px"; b.style.left = "620px"; a.style.webkitTransform = a.style.transform = "rotate(-8deg)"; b.style.webkitTransform = b.style.transform = "rotate(8deg)"; }, 30);
      setTimeout(function () {
        a.style.left = b.style.left = "525px"; a.style.opacity = b.style.opacity = okF ? "0" : "1";
        if (okF) { spr("flash", { x: 640, y: 360 }, 520, T(700)); sfx("fusion"); }
      }, T(600));
      setTimeout(function () {
        kill(a, 0); kill(b, 0);
        if (okF) {
          var r = fxEl(cardHTML(s.res, { big: true }), "fly", 525, 200);
          banner("DUNG HỢP!", C[s.res].name + " · " + C[s.res].atk + " / " + C[s.res].def, false, T(1100) + 200, true);
          kill(r, T(1100));
        } else if (eqp) { banner("🗡 Trang bị!", C[s.b].name + " → " + C[s.a].name, false, T(900)); sfx("spell"); }
        else { banner(s.k === "fail" ? "Ghép hỏng" : s.k === "equipFail" ? "Không gắn được" : "Thay lá", s.k === "fail" ? "Hai lá này không hợp – lá sau thay lá trước" : s.k === "equipFail" ? "Trang bị không hợp loại, hoặc lá đã gắn đủ trang bị" : "", true, T(900)); sfx("fail"); }
        setTimeout(function () { kill(wrap, 0); one(); }, okF ? T(1100) : T(900));
      }, T(1000));
    })();
  }
  // attack: skill name, the attacker flies at its target, a burst of its element
  function attackShow(e, prev, st, cb) {
    var fx = !!S.set.fx, side = e.side, from = slotOf(side, e.zone), m = st.sides[side].mz[e.zone];
    var to = e.target >= 0 ? slotOf(1 - side, e.target) : $(side === 0 ? "pOpp" : "pMe");
    sfx("attack");
    if (!fx || !m) { render(st); later(T(250), cb); return; }
    var sk = skillName(m, st), a = pt(from), b = pt(to);
    banner(sk.head + ": " + sk.name, C[m.id].name, false, T(1000) + 200, sk.strong);
    var fly = fxEl('<div style="font-size:84px;line-height:1">' + (PIC[m.id] ? '<img src="' + PIC[m.id] + '" style="width:110px">' : C[m.id].icon) + "</div>", "fly", a.x - 50, a.y - 110);
    fly.style.webkitFilter = fly.style.filter = "drop-shadow(0 0 14px " + ELEM[m.star].col + ")";
    fly.style.webkitTransitionDuration = fly.style.transitionDuration = T(450) / 1000 + "s";
    later(T(380), function () { fly.style.left = b.x - 50 + "px"; fly.style.top = b.y - 70 + "px"; fly.style.webkitTransform = fly.style.transform = "scale(" + (sk.strong ? 1.5 : 1.2) + ")"; });
    later(T(380) + T(450), function () {
      spr(m.star, b, sk.strong ? 240 : 200, T(650));
      if (sk.strong) spr(BIG_FX[C[m.id].type] || "thanh", b, 340, T(900));
      sfx("hit");
      if (sk.strong) shake();
      fly.style.opacity = "0";
      kill(fly, 300);
      render(st);
      later(T(350), cb);
    });
  }

  // ================================================================== keys
  MP.onGameKey = function (dir, ok) {
    if (!G) return false;
    if (G.busy) return true;
    if (dir) move(dir);
    else if (ok) press();
    return true;
  };
  MP.onBack = function () {
    if (MP.current === "scene") { sceneSkip(); return true; }
    if (MP.current === "game" && G) {
      if (G.busy) { if (G.auto) { G.auto = false; S.set.auto = 0; save(); MP.toast("🤖 Đã tắt tự đánh", 1500); } else G.wantMenu = true; return true; }
      if (G.mode !== "idle") { cancelMode(); return true; }
      duelMenu(); return true;
    }
    if (MP.current === "deck") { deckDone(); return true; }
    if (MP.current === "story" || MP.current === "free" || MP.current === "coll" || MP.current === "fusbook" || MP.current === "shop") { showHome(); return true; }
    return false;
  };
  // scene: any key moves on
  document.addEventListener("keydown", function (e) {
    if (MP.current !== "scene" || MP.dialogOpen()) return;
    var k = e.key, code = e.keyCode;
    if (k === "Enter" || code === 13 || code === 23 || k === " ") { e.preventDefault(); e.stopPropagation(); sceneNext(); }
  }, true);
  $("scene").addEventListener("click", function () { sceneNext(); });
  // collection: the side panel follows the focused card
  document.addEventListener("keyup", function () {
    if (MP.current === "coll") { var f = MP.focused(); if (f && f.getAttribute("data-id")) collSide(+f.getAttribute("data-id")); }
  });

  // ================================================================== start
  load();
  loadPics();
  MP.songs({ theme: "snd/nhac.mp3" });
  MP.song("theme");
  MP.init({
    game: "thehon",
    actions: {
      home: showHome,
      story: storyScreen,
      storyStep: function (el) { playStep(+el.getAttribute("data-i")); },
      free: freeScreen,
      freeDuel: function (el) { startDuel(el.getAttribute("data-k"), {}); },
      drops: function (el) { dropsDialog(el.getAttribute("data-k")); },
      deck: function () { DK = null; deckScreen(); },
      dkAdd: function (el) { dkAdd(+el.getAttribute("data-id")); },
      dkRemove: function (el) { dkRemove(+el.getAttribute("data-id")); },
      autoDeck: autoDeck,
      deckDone: deckDone,
      coll: collScreen,
      coCard: function (el) { collSide(+el.getAttribute("data-id")); cardDialog(+el.getAttribute("data-id")); },
      fusbook: fusbook,
      shop: shopScreen,
      buy: function (el) { buy(+el.getAttribute("data-id")); },
      code: codeEntry,
      settings: function () { settings(); },
      help: function () { help(0); },
      gopy: function () { MP.feedback(); }, xfer: function () { MP.transfer(); },
    },
  });
  MP.onShow = function (id) { if (id === "home") homeStat(); document.body.classList.toggle("ingame", id !== "home"); };
  showHome();
  if (MP.param("test")) window.THVT = { S: function () { return S; }, G: function () { return G; }, render: function () { render(G.st); }, setS: function (s) { S = s; }, startDuel: startDuel, newSave: newSave, save: save, finish: finish };
})();
