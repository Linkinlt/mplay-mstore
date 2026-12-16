/* Mplay: shared frame for 4-seat card games (Tiến lên, Tá lả).
 * The host's device runs the game for everyone: empty seats are played by the computer, remote
 * players get their own view and send their actions. A player joining starts a new hand.
 * Cards: 0..51, rank r = (c >> 2) + 1 (1 = A … 11 = J, 12 = Q, 13 = K), suit s = c & 3 (♠ ♣ ♦ ♥). */
var CG = (function () {
  "use strict";
  var $ = MP.$, G = null;
  var SUITS = ["♠", "♣", "♦", "♥"], RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  var AI_NAMES = ["Máy Tí", "Máy Tèo", "Máy Bống", "Máy Su"];
  function rank(c) { return (c >> 2) + 1; }
  function suit(c) { return c & 3; }
  function label(c) { return RANKS[rank(c)] + SUITS[suit(c)]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function deck() { var d = []; for (var i = 0; i < 52; i++) d.push(i); return shuffle(d); }

  // ------------------------------------------------------------------ state
  var C = {
    seats: [], // {name, kind: "me" | "ai" | "remote", slot, coins}
    st: null, // game state (host only)
    view: null, // what this device shows
    mySeat: 0,
    selected: [],
    online: false,
    bet: 100,
    timer: 0, aiTimer: 0, turnDeadline: 0,
  };

  // ------------------------------------------------------------------ page
  function build() {
    document.body.className += " cardgame";
    document.body.insertAdjacentHTML("afterbegin",
      '<div class="screen menu" id="home"><h1>' + G.titleHtml + '</h1>' +
      '<p class="sub">' + G.subtitle + '</p>' +
      '<div class="btn" data-act="solo">🤖 Chơi với máy</div>' +
      '<div class="btn" data-act="players">👥 Số người: <b id="playersMode"></b></div>' +
      '<div class="btn" data-act="online">🌐 Chơi online</div>' +
      '<div class="btn" data-act="bet">💰 Mức cược: <b id="betMode"></b></div>' +
      '<div class="btn" data-act="rules">📖 Luật chơi</div>' +
      '<div class="btn" data-act="sound">🔊 Âm thanh</div></div>' +
      '<div class="screen menu" id="online"><h1>Chơi online</h1><p class="sub" id="onlineInfo">Đang kết nối máy chủ…</p>' +
      '<div class="row"><div class="btn small" data-act="create">➕ Tạo phòng</div><div class="btn small" data-act="refresh">⟳ Làm mới</div><div class="btn small" data-act="home">← Quay lại</div></div>' +
      '<div class="rooms" id="rooms"></div><p class="note">Tạo phòng rồi chơi với máy trong lúc chờ. Có người xin vào, bạn được hỏi; đồng ý thì người đó thay một máy từ ván sau.</p></div>' +
      '<div class="screen" id="game">' +
      '<div class="seat" id="seat2"></div><div class="seat" id="seat1"></div><div class="seat" id="seat3"></div>' +
      '<div id="table"><div id="tableCards"></div><div id="tableNote"></div></div>' +
      '<div id="me"><div id="myShown"></div><div id="meInfo"></div><div id="hand"></div><div id="actions" class="row"></div></div>' +
      '<div id="chatLog"></div></div>');
  }
  function cardEl(c, cls) {
    if (G && G.cardEl) return G.cardEl(c, cls);
    var red = suit(c) >= 2;
    return '<div class="card' + (red ? " red" : "") + (cls ? " " + cls : "") + '" data-c="' + c + '"><b>' + RANKS[rank(c)] + "</b><i>" + SUITS[suit(c)] + "</i></div>";
  }
  function backs(n) {
    var h = "";
    for (var i = 0; i < Math.min(n, 13); i++) h += '<div class="card back"></div>';
    return h;
  }

  // Cards a player has put on the table (Tá lả: discards, eaten cards) as small face-up cards.
  function shownRow(pv) {
    if (!(pv.shown && pv.shown.length) && !(pv.eaten && pv.eaten.length)) return "";
    return '<div class="shown">' + (pv.eaten || []).map(function (c) { return cardEl(c, "mini eaten"); }).join("") +
      (pv.shown || []).map(function (c) { return cardEl(c, "mini"); }).join("") + "</div>";
  }

  // Seats are drawn relative to me (bottom): 2 players -> top; 3 -> right, left; 4 -> right, top, left.
  var POS = { 2: [0, 2], 3: [0, 1, 3], 4: [0, 1, 2, 3] };
  function seatCoins(v, seat, pv) {
    if (!C.online || pv.kind === "ai" || !v.slots || !v.slots[seat]) return "";
    var n = MP.net.peerCoins(v.slots[seat]);
    return n === null ? "" : ' · <span style="color:#ffd54a">💰 ' + MP.fmt(n) + "</span>";
  }
  function render() {
    var v = C.view;
    if (!v) return;
    var n = v.players.length, pos = POS[n] || POS[4];
    for (var e = 1; e < 4; e++) { $("seat" + e).innerHTML = ""; $("seat" + e).className = "seat"; $("seat" + e).style.display = "none"; }
    for (var k = 1; k < n; k++) {
      var seat = (C.mySeat + k) % n, el = $("seat" + pos[k]), pv = v.players[seat];
      if (!pv) continue;
      el.style.display = "";
      el.className = "seat pos" + pos[k] + (v.turn === seat ? " turn" : "") + (pv.out ? " out" : "");
      el.innerHTML = '<div class="pname">' + (pv.kind === "ai" ? "🤖 " : "👤 ") + MP.esc(pv.name) + "</div>" +
        '<div class="pinfo">' + pv.count + " lá" + (pv.tag ? " · " + MP.esc(pv.tag) : "") + seatCoins(v, seat, pv) + "</div>" +
        '<div class="backs">' + backs(Math.min(pv.count, 5)) + "</div>" +
        shownRow(pv) +
        (pv.extra ? '<div class="pextra">' + pv.extra + "</div>" : "");
    }
    var me = v.players[C.mySeat];
    $("myShown").innerHTML = me ? shownRow(me) : "";
    var parts = [];
    if (v.turn === C.mySeat) parts.push('<span class="myturn">👉 Đến lượt bạn</span>');
    else if (v.status) parts.push(MP.esc(v.status));
    if (me && me.tag) parts.push(MP.esc(me.tag));
    $("meInfo").innerHTML = parts.join(" · ") + (me && me.extra ? ' <span class="pextra">' + me.extra + "</span>" : "");
    // My hand.
    var hand = v.hand || [];
    C.selected = C.selected.filter(function (c) { return hand.indexOf(c) >= 0; });
    // "Xếp bài": the game's own order (groups first), -1 = a small gap between groups.
    var shownHand = C.arrange && G.orderHand ? G.orderHand(v) : hand;
    var focusedC = MP.focused() && MP.focused().getAttribute ? MP.focused().getAttribute("data-c") : null;
    var oldCards = Array.prototype.map.call(document.querySelectorAll("#hand .card"), function (x) { return x.getAttribute("data-c"); });
    var focusedIdx = focusedC !== null ? oldCards.indexOf(focusedC) : -1;
    $("hand").innerHTML = shownHand.map(function (c) {
      if (c < 0) return '<span class="handgap"></span>';
      var cls = "btn" + (C.selected.indexOf(c) >= 0 ? " sel" : "") + (v.locked && v.locked.indexOf(c) >= 0 ? " locked" : "");
      return cardEl(c, cls);
    }).join("");
    G.renderTable(v, $("tableCards"), $("tableNote"), cardEl);
    // Buttons for what I can do now.
    var acts = (v.turn === C.mySeat || v.anytime ? G.buttons(v, C.selected) : []).concat(G.extraButtons ? G.extraButtons(v) : []);
    $("actions").innerHTML = acts.map(function (a, i) {
      return '<div class="btn small' + (a.off ? " off" : "") + '" data-i="' + i + '">' + a.label + "</div>";
    }).join("") + '<div class="btn small" data-i="menu">☰</div>';
    C.acts = acts;
    layoutHand();
    // Keep the focus where it was (same card), or on the first button when it is my turn.
    if (!MP.dialogOpen() && MP.current === "game") {
      if (!MP.usingKeys) { MP.setFocus(null); return; }
      var again = focusedC !== null ? document.querySelector('#hand .card[data-c="' + focusedC + '"]') : null;
      if (again) MP.setFocus(again);
      else if (!MP.focused() || !document.body.contains(MP.focused())) {
        var cardsNow = document.querySelectorAll("#hand .card");
        var near = focusedIdx >= 0 && cardsNow.length ? cardsNow[Math.min(focusedIdx, cardsNow.length - 1)] : null;
        MP.setFocus(near || document.querySelector("#actions .btn") || cardsNow[0] || null);
      }
    }
  }
  // Overlap the cards so the hand fits the screen width.
  function layoutHand() {
    var hand = $("hand"), cards = hand.querySelectorAll(".card");
    if (!cards.length) return;
    var w = hand.clientWidth || window.innerWidth, cw = cards[0].offsetWidth || 60;
    var step = Math.min(cw + 6, (w - cw) / Math.max(1, cards.length - 1));
    for (var i = 0; i < cards.length; i++) cards[i].style.marginLeft = i === 0 ? "0" : (step - cw) + "px";
  }

  // ------------------------------------------------------------------ host: running the game
  function publish() {
    // Each remote human gets their own view; this device draws its own.
    for (var s = 0; s < C.seats.length; s++) {
      var seat = C.seats[s];
      if (seat.kind === "remote") { var rv = G.view(C.st, s, C.seats); rv.slots = slotsOf(); MP.net.send({ op: "view", to: seat.slot, seat: s, v: rv }); }
    }
    C.view = G.view(C.st, C.mySeat, C.seats);
    C.view.slots = slotsOf();
    render();
  }
  // Which online slot sits in each seat (0 = computer), so every device can show people's coins.
  function slotsOf() {
    return C.seats.map(function (x) { return x.kind === "remote" ? x.slot : x.kind === "ai" ? 0 : (MP.net.slot || 1); });
  }
  function hostAct(seat, action) {
    if (!C.st || C.st.done) return;
    var r = G.act(C.st, seat, action, C.seats);
    if (!r || !r.ok) {
      if (seat === C.mySeat) { MP.toast(r && r.err ? r.err : "Không đánh được"); MP.play("pass"); }
      else if (C.seats[seat].kind === "remote") MP.net.send({ op: "err", to: C.seats[seat].slot, msg: r && r.err });
      return;
    }
    if (r.sound) { MP.play(r.sound); if (C.online) MP.net.send({ op: "snd", s: r.sound }); }
    if (r.log) logLine(r.log);
    if (seat === C.mySeat) C.selected = [];
    afterChange();
  }
  function afterChange() {
    var res = G.result(C.st, C.seats);
    publish();
    if (res) { settle(res); return; }
    schedule();
  }
  // Next turn: the computer plays after a short pause; remote players get 30 seconds.
  function schedule() {
    clearTimeout(C.aiTimer);
    if (!C.st || C.st.done) return;
    var t = G.turn(C.st);
    if (t < 0) return;
    var who = C.seats[t];
    if (who.kind === "ai") {
      C.aiTimer = setTimeout(function () { hostAct(t, G.ai(C.st, t)); }, G.aiDelay || 900);
    } else if (who.kind === "remote" || (who.kind === "me" && hasRemote())) {
      C.turnDeadline = Date.now() + 30000;
      var stamp = C.st.moveNo;
      C.aiTimer = setTimeout(function () {
        if (C.st && C.st.moveNo === stamp && G.turn(C.st) === t) { logLine(who.name + " hết giờ, máy đánh thay"); hostAct(t, G.ai(C.st, t)); }
      }, 30000);
    }
    if (who.kind === "me") MP.play("turn");
  }
  function logLine(text) { MP.toast(text, 2200); if (C.online) MP.net.send({ op: "log", text: text }); }

  function settle(res) {
    clearTimeout(C.aiTimer);
    C.st.done = true;
    // res.units[seat]: + wins, - pays; coins = units * bet.
    var deltas = res.units.map(function (u) { return Math.round(u * C.bet); });
    var lines = deltas.map(function (d, s) { return C.seats[s].name + ": " + (d > 0 ? "+" : "") + MP.fmt(d) + " xu"; });
    deltas.forEach(function (d, s) { if (C.seats[s].kind === "ai") C.seats[s].coins += d; });
    var text = (res.text ? res.text + "\n\n" : "") + lines.join("\n");
    if (C.online) MP.net.send({ op: "settle", deltas: deltas, text: text, title: res.title });
    showSettle(deltas[C.mySeat], res.title, text);
    C.lastWinner = res.winner;
  }
  function showSettle(mine, title, text) {
    MP.play(mine > 0 ? "win" : mine < 0 ? "lose" : "draw");
    if (mine) MP.coins.add(mine, mine > 0 ? "Thắng ván bài" : "Thua ván bài");
    setTimeout(function () {
      MP.dialog(title || "Hết ván", text, C.isHost() ? [["↻ Ván mới", newHand], ["☰ Menu", quitToMenu]] : [["OK", null], ["☰ Rời phòng", quitToMenu]]);
    }, 600);
  }
  function newHand() {
    clearTimeout(C.aiTimer);
    MP.closeDialog();
    C.selected = [];
    C.st = G.newHand(C.seats, C.lastWinner);
    MP.play("deal");
    if (C.online) MP.net.send({ op: "snd", s: "deal" });
    MP.show("game");
    afterChange();
  }
  C.isHost = function () { return !C.online || MP.net.host; };

  // ------------------------------------------------------------------ input on this device
  function doAction(i) {
    if (i === "menu") { gameMenu(); return; }
    var a = C.acts && C.acts[+i];
    if (!a) return;
    if (a.off) { MP.toast(a.why || "Chưa làm được"); return; }
    if (a.local) { a.local(C); render(); return; }
    var action = a.make(C.selected);
    if (C.isHost()) hostAct(C.mySeat, action);
    else { MP.net.send({ op: "act", to: 1, a: action }); C.selected = []; }
  }
  function toggleCard(c) {
    if (!C.view || !C.view.hand) return;
    var i = C.selected.indexOf(c);
    if (i >= 0) C.selected.splice(i, 1);
    else {
      if (G.singleSelect) C.selected = [];
      C.selected.push(c);
    }
    MP.play("card");
    render();
  }

  // ------------------------------------------------------------------ online
  function seatsForSolo() {
    var coins = MP.coins.get();
    C.seats = [{ name: MP.name, kind: "me", coins: coins }];
    for (var i = 1; i < C.nPlayers; i++) C.seats.push({ name: AI_NAMES[i], kind: "ai", coins: 20000 });
    C.mySeat = 0;
  }
  function hasRemote() { for (var s = 0; s < C.seats.length; s++) if (C.seats[s].kind === "remote") return true; return false; }
  function hasAiSeat() { for (var s = 1; s < C.seats.length; s++) if (C.seats[s].kind === "ai") return true; return false; }
  function setupNet() {
    var net = MP.net;
    net.on("created", function (d) {
      C.online = true;
      if (net.quietCreate) { net.quietCreate = false; return; } // room opened while playing the computer
      seatsForSolo();
      newHand();
      MP.dialog("Đã tạo phòng " + d.room, "Bạn chơi với máy trong lúc chờ.\nCó người xin vào, bạn sẽ được hỏi; đồng ý thì người đó thay một máy từ ván sau.", [["▶ Chơi", null]]);
    });
    net.on("knock", function (d) {
      if (!hasAiSeat()) { net.send({ op: "knock_reply", accept: false }); MP.toast("Bàn đã đủ " + C.seats.length + " người · " + (d.name || "Người chơi") + " không vào được"); return; }
      MP.play("knock");
      MP.dialog("Có người muốn vào phòng", (d.name || "Người chơi") + " muốn vào chơi.\nĐồng ý thì ván này kết thúc, chia ván mới có cả người đó.", [
        ["Cho vào", function () { net.send({ op: "knock_reply", accept: true }); }],
        ["Không", function () { net.send({ op: "knock_reply", accept: false }); }],
      ]);
    });
    net.on("knock_cancel", function () { MP.closeDialog(); });
    net.on("joined", function (d) {
      if (!net.host) { MP.toast("👋 " + d.name + " vào phòng"); return; }
      // Put the new player in a computer's seat and deal again.
      for (var s = 1; s < C.seats.length; s++) {
        if (C.seats[s].kind === "ai") { C.seats[s] = { name: d.name, kind: "remote", slot: d.slot, coins: 0 }; break; }
      }
      MP.toast("👋 " + d.name + " vào phòng · chia ván mới");
      newHand();
    });
    net.on("welcome", function (d) {
      C.online = true;
      C.st = null; C.view = null;
      MP.closeDialog();
      MP.show("game");
      $("tableNote").textContent = "Đã vào phòng " + d.room + " · chờ chủ phòng chia bài…";
    });
    net.on("view", function (d) {
      if (net.host) return;
      C.mySeat = d.seat; C.view = d.v;
      if (MP.current !== "game") MP.show("game");
      render();
      if (d.v.turn === d.seat) MP.play("turn");
    });
    net.on("act", function (d) {
      if (!net.host) return;
      for (var s = 0; s < C.seats.length; s++) if (C.seats[s].kind === "remote" && C.seats[s].slot === d.from) { hostAct(s, d.a); return; }
    });
    net.on("err", function (d) { MP.toast(d.msg || "Không đánh được"); MP.play("pass"); });
    net.on("snd", function (d) { MP.play(d.s); });
    net.on("log", function (d) { MP.toast(d.text, 2200); });
    net.on("settle", function (d) {
      if (net.host) return;
      showSettle(d.deltas[C.mySeat] || 0, d.title, d.text);
    });
    net.on("peer_left", function (d) {
      if (d.host) {
        MP.dialog("Chủ phòng đã thoát", "Phòng đã đóng.", [["☰ Menu", quitToMenu]]);
        return;
      }
      if (!net.host) { MP.toast((d.name || "Một người") + " đã rời phòng"); return; }
      for (var s = 1; s < C.seats.length; s++) {
        if (C.seats[s].kind === "remote" && C.seats[s].slot === d.slot) {
          C.seats[s] = { name: AI_NAMES[s], kind: "ai", coins: 20000 };
          MP.toast((d.name || "Người chơi") + " đã rời phòng · máy chơi thay");
          if (C.st && !C.st.done) { publish(); schedule(); }
        }
      }
    });
    net.on("closed", function (wasIn) {
      if (wasIn && MP.current === "game") MP.dialog("Mất kết nối máy chủ", "Kiểm tra mạng rồi vào lại phòng nhé.", [["☰ Menu", quitToMenu]]);
    });
  }
  function quitToMenu() {
    clearTimeout(C.aiTimer);
    if (MP.net.room) MP.net.leave();
    C.online = false; C.st = null; C.view = null;
    MP.show("home");
  }
  function gameMenu() {
    var items = [["▶ Chơi tiếp", null]];
    if (C.online) items.push(["💬 Nhắn tin", MP.chatDialog]);
    if (C.isHost() && C.st && C.st.done) items.push(["↻ Ván mới", newHand]);
    items.push(["📖 Luật chơi", function () { MP.dialog("📖 Luật " + G.name, G.rules, [["OK", null]]); }]);
    items.push(["🔊 Âm thanh", function () { MP.soundDialog(); }]);
    items.push([C.online ? "☰ Rời phòng" : "☰ Về menu", quitToMenu]);
    MP.dialog("Tạm dừng", C.online && MP.net.room ? "Phòng " + MP.net.room : "", items);
  }
  var BETS = [100, 500, 1000, 5000];
  function betLabel() {
    $("betMode").textContent = MP.fmt(C.bet) + " xu / " + G.betUnit;
    $("playersMode").textContent = C.nPlayers + " người" + (C.nPlayers > 2 ? " (bạn + " + (C.nPlayers - 1) + " máy)" : " (bạn + 1 máy)");
  }

  // ------------------------------------------------------------------ start
  function toggleArrange() {
    C.arrange = !C.arrange;
    MP.store.set(G.key + "_arrange", C.arrange ? "1" : "0");
    MP.toast(C.arrange ? "🔀 Đã xếp bài theo phỏm / bộ" : "Bài xếp theo số");
  }
  return {
    toggleArrange: toggleArrange,
    C: C, rank: rank, suit: suit, label: label, deck: deck, shuffle: shuffle, cardEl: cardEl, SUITS: SUITS, RANKS: RANKS,
    start: function (game) {
      G = game;
      C.bet = +MP.store.get(G.key + "_bet", 100) || 100;
      C.nPlayers = +MP.store.get(G.key + "_players", 4) || 4;
      C.arrange = MP.store.get(G.key + "_arrange", "1") === "1";
      if (C.nPlayers < 2 || C.nPlayers > 4) C.nPlayers = 4;
      build();
      MP.chatLogId = "chatLog";
      setupNet();
      MP.onPeerCoins = function () { if (C.view) render(); };
      MP.onBack = function () { if (MP.current === "game") { gameMenu(); return true; } return false; };
      MP.onShow = function () { setTimeout(layoutHand, 0); };
      MP.init({
        game: G.key,
        zoom: ["#me", ".seat", "#table"],
        actions: {
          solo: function () { C.online = false; seatsForSolo(); newHand(); MP.net.autoHost(); },
          online: function () { MP.show("online"); MP.roomList("rooms", "onlineInfo"); },
          create: function () { MP.net.send({ op: "create", name: MP.name }); },
          refresh: function () { MP.net.send({ op: "list" }); },
          home: function () { MP.show("home"); },
          players: function () { C.nPlayers = C.nPlayers === 4 ? 3 : C.nPlayers === 3 ? 2 : 4; MP.store.set(G.key + "_players", C.nPlayers); betLabel(); },
          bet: function () { C.bet = BETS[(BETS.indexOf(C.bet) + 1) % BETS.length]; MP.store.set(G.key + "_bet", C.bet); betLabel(); },
          rules: function () { MP.dialog("📖 Luật " + G.name, G.rules, [["OK", null]]); },
          sound: function () { MP.soundDialog(); },
        },
      });
      betLabel();
      document.addEventListener("click", function (e) {
        var t = e.target;
        while (t && t !== document && !(t.getAttribute && (t.getAttribute("data-c") !== null || t.getAttribute("data-i") !== null))) t = t.parentNode;
        if (!t || t === document) return;
        if (t.getAttribute("data-c") !== null && t.parentNode && t.parentNode.id === "hand") toggleCard(+t.getAttribute("data-c"));
        else if (t.getAttribute("data-i") !== null) doAction(t.getAttribute("data-i"));
      });
      window.addEventListener("resize", layoutHand);
      if (MP.param("online") === "create") MP.net.send({ op: "create", name: MP.name });
    },
  };
})();
