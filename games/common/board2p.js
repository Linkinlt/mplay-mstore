/* Mplay: shared frame for two-player board games (Cờ vua, Cờ caro…).
 * Menus, play the computer (worker), two players on one device, online rooms like the emulator
 * games (the host plays the computer while waiting; a knock asks the host; a new game starts and
 * both press Ready), take-back / draw / resign requests, chat, clock-free, coins for wins.
 * The game supplies the rules, the drawing and the cursor. */
var B2 = (function () {
  "use strict";
  var $ = MP.$, G = null;
  var S = {
    st: null, mode: "ai", myColor: 1, level: 1, over: false, history: [], last: null,
    meReady: false, peerReady: false, peer: "", thinking: false,
  };
  var worker = null, pendingAi = 0;

  function build() {
    var levelsHtml = G.levels.map(function (n, i) { return '<div class="btn" data-level="' + i + '">' + ["😊", "🙂", "😐", "😠", "🔥"][i] + " " + n + "</div>"; }).join("");
    document.body.insertAdjacentHTML("afterbegin",
      '<div class="screen menu" id="home"><h1>' + G.titleHtml + '</h1>' +
      '<p class="sub">Mũi tên trên điều khiển để chọn, OK để bấm. Điện thoại thì chạm.</p>' +
      '<div class="btn" data-act="ai">🤖 Chơi với máy</div>' +
      '<div class="btn" data-act="local">👥 Hai người cùng máy</div>' +
      '<div class="btn" data-act="online">🌐 Chơi online</div>' +
      (G.extraMenu || "") +
      '<div class="btn" data-act="sound">🔊 Âm thanh</div></div>' +
      '<div class="screen menu" id="levels"><h1>Chọn cấp độ</h1>' + levelsHtml +
      '<div class="btn" data-act="color">Bạn cầm: <b id="colorMode"></b></div>' +
      '<div class="btn" data-act="home">← Quay lại</div></div>' +
      '<div class="screen menu" id="online"><h1>Chơi online</h1><p class="sub" id="onlineInfo">Đang kết nối máy chủ…</p>' +
      '<div class="row"><div class="btn small" data-act="create">➕ Tạo phòng</div><div class="btn small" data-act="refresh">⟳ Làm mới</div><div class="btn small" data-act="home">← Quay lại</div></div>' +
      '<div class="rooms" id="rooms"></div><p class="note">Tạo phòng rồi chơi với máy trong lúc chờ bạn vào, hoặc chọn một phòng để xin vào chơi.</p></div>' +
      '<div class="screen" id="game"><div id="boardWrap"><canvas id="board"></canvas></div>' +
      '<div id="panel"><div id="status"></div><div class="who" id="who"></div><div id="chatLog"></div>' +
      '<div class="btn small" data-act="undo" id="undoBtn">↶ Đi lại</div>' +
      '<div class="btn small" data-act="chat" id="chatBtn">💬 Nhắn tin</div>' +
      '<div class="btn small" data-act="newgame">↻ Ván mới</div>' +
      '<div class="btn small" data-act="menu">☰ Menu</div>' +
      '<div id="hint">Mũi tên: di chuyển ô chọn<br>OK: ' + G.okHint + '<br>Quay lại: bỏ chọn, mở menu</div></div>' +
      '<div id="thinking">Máy đang nghĩ…</div></div>');
  }

  // ------------------------------------------------------------------ game flow
  function sideName(c) { return G.sideNames[c > 0 ? 0 : 1]; }
  function newGame(mode, opts) {
    opts = opts || {};
    pendingAi++;
    S.mode = mode;
    S.st = G.newState();
    S.over = false; S.history = []; S.last = null;
    if (mode === "ai") { S.level = opts.level !== undefined ? opts.level : S.level; S.myColor = opts.color || S.myColor; }
    else if (mode === "local") S.myColor = 1;
    else if (mode === "online") S.myColor = opts.color;
    $("undoBtn").style.display = mode === "online" ? "none" : "";
    $("chatBtn").style.display = mode === "online" ? "" : "none";
    $("thinking").style.display = "none";
    if (G.onNewGame) G.onNewGame();
    MP.show("game");
    updatePanel();
    maybeAi();
  }
  function turn() { return G.turn(S.st); }
  function canHumanMove() {
    if (S.over || !S.st) return false;
    if (S.mode === "online" && !(S.meReady && S.peerReady)) return false;
    if (S.mode === "local") return true;
    return turn() === S.myColor;
  }
  function humanMove(m) {
    if (!canHumanMove()) return false;
    if (S.mode === "online" && !S.meReady) { markReady(); return false; }
    applyMove(m, false);
    return true;
  }
  function applyMove(m, remote) {
    S.history.push(G.clone(S.st));
    var info = G.play(S.st, m) || {};
    S.last = m;
    MP.play(info.sound || "move");
    if (S.mode === "online" && !remote) MP.net.send({ op: "move", m: m });
    var res = G.outcome(S.st);
    G.draw();
    if (res) finish(res);
    else { updatePanel(); maybeAi(); }
  }
  function finish(res) {
    S.over = true;
    pendingAi++;
    $("thinking").style.display = "none";
    updatePanel();
    var title, r;
    if (res.winner === 0) { title = "🤝 Hoà"; r = 0; }
    else if (S.mode === "local") { title = sideName(res.winner) + " thắng!"; r = 1; }
    else if (res.winner === S.myColor) { title = "🎉 Bạn thắng!"; r = 1; }
    else { title = "Bạn thua rồi"; r = -1; }
    setTimeout(function () { endDialog(title, res.why || "", r); }, G.endDelay ? G.endDelay() : 350);
  }
  function endDialog(title, why, result) {
    S.over = true;
    MP.hideToast();
    MP.play(result > 0 ? "win" : result < 0 ? "lose" : "draw");
    // Coins: beating the computer pays by level; online wins pay a little too.
    if (S.mode === "ai" && result > 0) MP.coins.add(G.rewards[S.level], "Thắng máy mức " + G.levels[S.level]);
    else if (S.mode === "ai" && result === 0) MP.coins.add(Math.round(G.rewards[S.level] / 3), "Hoà với máy");
    else if (S.mode === "online" && result > 0) MP.coins.add(500, "Thắng " + (S.peer || "bạn chơi"));
    updatePanel();
    MP.dialog(title, why, [["↻ Ván mới", restart], ["☰ Menu", quitToMenu]]);
  }
  function restart() {
    if (S.mode === "online") {
      if (!S.over) {
        MP.dialog("Xin thua?", "Bắt đầu ván mới nghĩa là bạn chịu thua ván này.", [["Xin thua", function () { MP.net.send({ op: "resign" }); onlineRestart(); }], ["Chơi tiếp", null]]);
        return;
      }
      onlineRestart();
    } else newGame(S.mode);
  }
  function onlineRestart() {
    MP.net.send({ op: "rematch" });
    newGame("online", { color: -S.myColor });
  }
  function undo() {
    if (S.mode === "online" || !S.history.length) return;
    pendingAi++;
    $("thinking").style.display = "none";
    var steps = S.mode === "ai" ? (turn() === S.myColor ? 2 : 1) : 1;
    takeBack(steps);
  }
  function takeBack(steps) {
    while (steps-- > 0 && S.history.length) S.st = S.history.pop();
    S.over = false; S.last = null;
    if (G.onUndo) G.onUndo();
    updatePanel(); G.draw();
    if (S.mode === "ai") maybeAi();
  }

  // ------------------------------------------------------------------ computer
  function maybeAi() {
    if (S.mode !== "ai" || S.over || turn() === S.myColor) return;
    var id = ++pendingAi;
    $("thinking").style.display = "block";
    var data = G.workerMsg(S.st, S.level);
    data.id = id;
    setTimeout(function () {
      if (id !== pendingAi) return;
      if (worker) worker.postMessage(data);
      else { var m = G.thinkHere(S.st, S.level); onAi({ data: { id: id, move: m } }); }
    }, 250);
  }
  function onAi(e) {
    if (e.data.id !== pendingAi || S.mode !== "ai" || S.over) return;
    $("thinking").style.display = "none";
    if (e.data.move !== -1 && e.data.move !== null && e.data.move !== undefined) applyMove(e.data.move, false);
  }

  // ------------------------------------------------------------------ panel
  function updatePanel() {
    var st;
    if (S.over) st = "Ván đã kết thúc";
    else if (S.mode === "online" && !S.meReady) st = "Bấm OK khi bạn sẵn sàng";
    else if (S.mode === "online" && !S.peerReady) st = "Chờ " + MP.esc(S.peer || "đối thủ") + " sẵn sàng…";
    else if (S.mode === "local") st = sideName(turn()) + " đi";
    else st = turn() === S.myColor ? "Đến lượt bạn" : (S.mode === "ai" ? "Máy đang nghĩ…" : "Chờ đối thủ…");
    if (!S.over && G.inCheck && G.inCheck(S.st)) st += " · Chiếu!";
    $("status").innerHTML = st;
    var me = G.sideDot(S.myColor) + " ";
    var who;
    if (S.mode === "ai") who = me + "Bạn<br>🤖 Máy · " + G.levels[S.level] +
      (MP.net.host && MP.net.room ? '<br><span style="color:#ffd54a">🏠 Phòng ' + MP.net.room + " · chờ người vào</span>" : "");
    else if (S.mode === "online") {
      var pc = MP.net.peerCoins();
      who = me + MP.esc(MP.name) + "<br>⚔ " + MP.esc(S.peer || "Đối thủ") + (pc !== null ? ' <span style="color:#ffd54a">💰 ' + MP.fmt(pc) + "</span>" : "");
    }
    else who = G.sideDot(1) + " " + sideName(1) + " · " + G.sideDot(-1) + " " + sideName(-1) + "<br>Hai người cùng máy";
    $("who").innerHTML = who;
  }

  // ------------------------------------------------------------------ online
  function markReady() {
    if (S.meReady) return;
    S.meReady = true;
    MP.net.send({ op: "ready" });
    MP.closeDialog();
    updatePanel(); G.draw();
  }
  function readyDialog() {
    MP.dialog("Ván mới với " + S.peer, "Bạn cầm " + sideName(S.myColor) + (S.myColor === 1 ? " (đi trước)" : " (đi sau)") + ". Bấm Sẵn sàng để bắt đầu.", [["✔ Sẵn sàng", markReady]]);
  }
  function soloGame() {
    S.peer = ""; S.meReady = S.peerReady = false;
    newGame("ai", { level: S.level, color: 1 });
  }
  function setupNet() {
    var net = MP.net;
    net.on("created", function (d) {
      if (net.quietCreate) { net.quietCreate = false; updatePanel(); return; } // room opened while playing the computer
      MP.closeDialog();
      soloGame();
      MP.dialog("Đã tạo phòng " + d.room, "Bạn chơi với máy (mức " + G.levels[S.level] + ") trong lúc chờ.\nCó người xin vào, bạn sẽ được hỏi.", [["▶ Chơi", null], ["🎚 Đổi mức máy", pickLevel]]);
    });
    net.on("knock", function (d) {
      pendingAi++; $("thinking").style.display = "none";
      MP.play("knock");
      MP.dialog("Có người muốn vào phòng", (d.name || "Người chơi") + " muốn vào chơi cùng bạn.\nCho vào thì ván đang chơi kết thúc, bắt đầu ván mới.", [
        ["Cho vào", function () { net.send({ op: "knock_reply", accept: true }); MP.dialog("Đang bắt đầu ván mới…", "", []); }],
        ["Không", function () { net.send({ op: "knock_reply", accept: false }); maybeAi(); }],
      ]);
    });
    net.on("knock_cancel", function () { MP.closeDialog(); maybeAi(); });
    net.on("start", function (d) {
      S.peer = d.peer || "Đối thủ";
      S.meReady = S.peerReady = false;
      MP.closeDialog();
      MP.play("knock");
      newGame("online", { color: d.color === "r" ? 1 : -1 });
      if (G.onOnlineStart) G.onOnlineStart(MP.net.host);
      readyDialog();
    });
    net.on("ready", function () { S.peerReady = true; updatePanel(); });
    net.on("move", function (d) {
      if (S.mode !== "online" || S.over || turn() === S.myColor) return;
      if (G.legal(S.st).indexOf(d.m) >= 0) applyMove(d.m, true);
    });
    net.on("rematch", function () { newGame("online", { color: -S.myColor }); MP.toast(S.peer + " bắt đầu ván mới"); });
    net.on("resign", function () { endDialog("🎉 Bạn thắng!", (S.peer || "Đối thủ") + " đã xin thua.", 1); });
    net.on("undo_req", function (d) {
      if (S.over || S.history.length !== d.n) { net.send({ op: "undo_reply", ok: false }); return; }
      MP.play("knock");
      MP.dialog("↶ " + (S.peer || "Đối thủ") + " xin đi lại", "Đồng ý thì bàn cờ lùi lại " + d.steps + " nước.", [
        ["Đồng ý", function () {
          if (S.history.length !== d.n) { net.send({ op: "undo_reply", ok: false }); return; }
          net.send({ op: "undo_reply", ok: true, steps: d.steps, n: d.n });
          takeBack(d.steps); MP.toast("Đã cho đi lại");
        }],
        ["Không", function () { net.send({ op: "undo_reply", ok: false }); }],
      ]);
    });
    net.on("undo_reply", function (d) {
      if (d.ok && S.history.length === d.n) { takeBack(d.steps); MP.toast("✔ " + (S.peer || "Đối thủ") + " đồng ý cho đi lại"); }
      else MP.toast((S.peer || "Đối thủ") + " không đồng ý đi lại");
    });
    net.on("draw_req", function () {
      if (S.over) return;
      MP.play("knock");
      MP.dialog("🤝 " + (S.peer || "Đối thủ") + " xin hoà", "Đồng ý thì ván này hoà.", [
        ["Đồng ý hoà", function () { net.send({ op: "draw_reply", ok: true }); endDialog("🤝 Hoà", "Hai bên đồng ý hoà.", 0); }],
        ["Đánh tiếp", function () { net.send({ op: "draw_reply", ok: false }); }],
      ]);
    });
    net.on("draw_reply", function (d) {
      if (d.ok) endDialog("🤝 Hoà", (S.peer || "Đối thủ") + " đồng ý hoà.", 0);
      else MP.toast((S.peer || "Đối thủ") + " muốn đánh tiếp");
    });
    net.on("peer_left", function () {
      var who = S.peer || "Đối thủ";
      if (net.host) {
        soloGame();
        MP.dialog(who + " đã thoát", "Phòng " + net.room + " vẫn mở. Bạn chơi với máy trong lúc chờ người khác vào.", [["OK", null]]);
      } else if (S.mode === "online") {
        S.over = true; updatePanel();
        MP.dialog("Chủ phòng đã thoát", "", [["☰ Menu", quitToMenu]]);
      }
    });
    net.on("closed", function (wasIn) {
      if (wasIn && MP.current === "game") MP.dialog("Mất kết nối máy chủ", "Kiểm tra mạng rồi vào lại phòng nhé.", [["OK", null]]);
    });
  }
  function quitToMenu() {
    pendingAi++;
    if (MP.net.room) MP.net.leave();
    S.meReady = S.peerReady = false;
    MP.show("home");
  }

  // ------------------------------------------------------------------ menus
  function pickLevel() {
    var btns = G.levels.map(function (n, i) {
      return [(i === S.level ? "✔ " : "") + n, function () { S.level = i; MP.store.set(G.key + "_level", i); newGame("ai", { level: i }); }];
    });
    btns.push(["Huỷ", null]);
    MP.dialog("Mức độ của máy", "Chọn mức rồi chơi lại ván mới.", btns);
  }
  function askUndo() {
    if (S.over) return MP.toast("Ván đã kết thúc.");
    var steps = turn() === S.myColor ? 2 : 1;
    if (S.history.length < steps) return MP.toast("Bạn chưa đi nước nào để xin đi lại.");
    MP.net.send({ op: "undo_req", steps: steps, n: S.history.length });
    MP.toast("Đã xin đi lại, chờ " + (S.peer || "đối thủ") + " đồng ý…", 6000);
  }
  function askDraw() {
    if (S.over) return MP.toast("Ván đã kết thúc.");
    MP.net.send({ op: "draw_req" });
    MP.toast("Đã xin hoà, chờ " + (S.peer || "đối thủ") + " trả lời…", 6000);
  }
  function askResign() {
    if (S.over) return MP.toast("Ván đã kết thúc.");
    MP.dialog("🏳 Xin thua?", "Ván này sẽ tính là bạn thua.", [
      ["Xin thua", function () { MP.net.send({ op: "resign" }); endDialog("Bạn đã xin thua", "Chơi ván mới nhé!", -1); }],
      ["Đánh tiếp", null],
    ]);
  }
  function gameMenu() {
    var items = [["▶ Chơi tiếp", null]];
    var playingOnline = S.mode === "online" && S.meReady && S.peerReady && !S.over;
    if (S.mode !== "online") items.push(["↶ Đi lại", undo]);
    if (S.mode === "ai") items.push(["🎚 Đổi mức máy", pickLevel]);
    if (S.mode === "online") items.push(["💬 Nhắn tin", MP.chatDialog]);
    if (playingOnline) {
      items.push(["↶ Xin đi lại", askUndo]);
      items.push(["🤝 Xin hoà", askDraw]);
      items.push(["🏳 Xin thua", askResign]);
    } else items.push(["↻ Ván mới", restart]);
    items.push(["🔊 Âm thanh", function () { MP.soundDialog(); }]);
    items.push(["☰ Về menu", quitToMenu]);
    MP.dialog("Tạm dừng", "", items);
  }
  function colorLabel() { $("colorMode").textContent = sideName(S.myColor) + (S.myColor === 1 ? " (đi trước)" : " (đi sau)"); }

  // ------------------------------------------------------------------ start
  var B2 = {
    S: S,
    canHumanMove: canHumanMove,
    humanMove: humanMove,
    markReady: markReady,
    start: function (game) {
      G = game;
      S.level = +MP.store.get(G.key + "_level", 1) || 0;
      build();
      MP.chatLogId = "chatLog";
      MP.onShow = function (id) { if (id === "game" && G.resize) { G.resize(); G.draw(); } };
      MP.onBack = function () {
        if (MP.current === "game") {
          if (G.cancelSelection && G.cancelSelection()) return true;
          gameMenu();
          return true;
        }
        return false;
      };
      MP.onGameKey = function (dir, ok) {
        if (S.mode === "online" && !S.over && !S.meReady && ok) { markReady(); return true; }
        return G.key2 ? G.key2(dir, ok) : false;
      };
      setupNet();
      MP.onPeerCoins = function () { if (S.st) updatePanel(); };
      try { worker = new Worker(G.workerUrl); worker.onmessage = onAi; } catch (e) { worker = null; }
      var acts = {
          ai: function () { colorLabel(); MP.show("levels"); },
          local: function () { newGame("local"); },
          online: function () { MP.show("online"); MP.roomList("rooms", "onlineInfo"); },
          create: function () { MP.net.send({ op: "create", name: MP.name }); },
          refresh: function () { MP.net.send({ op: "list" }); },
          home: function () { MP.show("home"); },
          color: function () { S.myColor = -S.myColor; colorLabel(); },
          sound: function () { MP.soundDialog(); },
          undo: undo,
          chat: MP.chatDialog,
          newgame: restart,
          menu: gameMenu,
      };
      if (G.extraActions) for (var ek in G.extraActions) acts[ek] = G.extraActions[ek];
      MP.init({ game: G.key, zoom: ["#panel"], actions: acts });
      document.addEventListener("click", function (e) {
        var t = e.target;
        if (t && t.getAttribute && t.getAttribute("data-level") !== null) {
          var lv = +t.getAttribute("data-level");
          S.level = lv; MP.store.set(G.key + "_level", lv);
          newGame("ai", { level: lv, color: S.myColor });
          MP.net.autoHost();
        }
      });
      window.addEventListener("resize", function () { if (MP.current === "game" && G.resize) { G.resize(); G.draw(); } });
      if (MP.param("online") === "create") MP.net.send({ op: "create", name: MP.name });
    },
  };
  return B2;
})();
