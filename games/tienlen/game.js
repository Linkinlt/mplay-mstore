// Mplay Tiến lên miền Nam: rules, scoring and the computer player.
// Card c (0..51): rank r = (c >> 2) + 1 (A = 1 … K = 13), suit = c & 3 (♠ ♣ ♦ ♥).
// Strength order: 3 4 5 6 7 8 9 10 J Q K A 2, then suit ♠ < ♣ < ♦ < ♥.
var TL = (function () {
  function rk(c) { return (((c >> 2) + 1) + 10) % 13; } // 3 -> 0 … K -> 10, A -> 11, 2 -> 12
  function val(c) { return rk(c) * 4 + (c & 3); }
  function sortCards(a) { return a.slice().sort(function (x, y) { return val(x) - val(y); }); }
  var NAMES = ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"];

  // What kind of play is this? {type, len, top} or null.
  function classify(cards) {
    var n = cards.length;
    if (!n) return null;
    var c = sortCards(cards), ranks = c.map(rk), top = val(c[n - 1]), i;
    var same = ranks.every(function (r) { return r === ranks[0]; });
    if (n === 1) return { type: "single", len: 1, top: top, rank: ranks[0] };
    if (same && n <= 4) return { type: ["", "", "pair", "triple", "four"][n], len: n, top: top, rank: ranks[0] };
    if (n >= 3 && ranks[n - 1] < 12) {
      var straight = true;
      for (i = 1; i < n; i++) if (ranks[i] !== ranks[i - 1] + 1) { straight = false; break; }
      if (straight) return { type: "straight", len: n, top: top, rank: ranks[n - 1] };
    }
    if (n >= 6 && n % 2 === 0 && ranks[n - 1] < 12) {
      var ok = true;
      for (i = 0; i < n; i += 2) {
        if (ranks[i] !== ranks[i + 1]) { ok = false; break; }
        if (i > 0 && ranks[i] !== ranks[i - 2] + 1) { ok = false; break; }
      }
      if (ok) return { type: "pairs", len: n / 2, top: top, rank: ranks[n - 1] };
    }
    return null;
  }
  function typeName(k) {
    if (!k) return "";
    switch (k.type) {
      case "single": return k.rank === 12 ? "Heo" : "Rác";
      case "pair": return k.rank === 12 ? "Đôi heo" : "Đôi";
      case "triple": return "Sám cô";
      case "four": return "Tứ quý";
      case "straight": return "Sảnh " + k.len;
      case "pairs": return k.len + " đôi thông";
    }
    return "";
  }
  // Can play a beat what is on the table t?
  function beats(a, t) {
    if (!a) return false;
    if (!t) return true;
    if (a.type === t.type && a.len === t.len) return a.top > t.top;
    var twoSingle = t.type === "single" && t.rank === 12, twoPair = t.type === "pair" && t.rank === 12;
    // Chặt (cut): bombs beat 2s and smaller bombs.
    if (a.type === "pairs" && a.len === 3 && twoSingle) return true;
    if (a.type === "four" && (twoSingle || twoPair || (t.type === "pairs" && t.len === 3))) return true;
    if (a.type === "pairs" && a.len >= 4 && (twoSingle || twoPair || t.type === "four" || (t.type === "pairs" && t.len < a.len))) return true;
    return false;
  }
  function isChop(a, t) { return t && !(a.type === t.type && a.len === t.len); }
  // What a cut 2 / bomb is worth (units).
  function chopValue(t, cards) {
    if (t.type === "single" || t.type === "pair") return cards.reduce(function (s, c) { return s + ((c & 3) >= 2 ? 6 : 3); }, 0);
    if (t.type === "pairs") return 6 + (t.len - 3) * 4;
    if (t.type === "four") return 10;
    return 0;
  }

  // ---------------------------------------------------------------- combos from a hand
  function groups(hand) {
    var g = [];
    for (var r = 0; r < 13; r++) g.push([]);
    sortCards(hand).forEach(function (c) { g[rk(c)].push(c); });
    return g;
  }
  function combos(hand) {
    var g = groups(hand), out = [], r, i, j, k;
    hand.forEach(function (c) { out.push([c]); });
    for (r = 0; r < 13; r++) {
      var x = g[r];
      for (i = 0; i < x.length; i++) for (j = i + 1; j < x.length; j++) {
        out.push([x[i], x[j]]);
        for (k = j + 1; k < x.length; k++) out.push([x[i], x[j], x[k]]);
      }
      if (x.length === 4) out.push(x.slice());
    }
    // straights (no 2): lowest suits, plus a version with the highest top card
    for (var s = 0; s < 12; s++) {
      for (var e = s; e < 12 && g[e].length; e++) {
        if (e - s + 1 < 3) continue;
        var low = [], high;
        for (r = s; r <= e; r++) low.push(g[r][0]);
        out.push(low);
        if (g[e].length > 1) { high = low.slice(0, -1); high.push(g[e][g[e].length - 1]); out.push(high); }
      }
    }
    // consecutive pairs
    for (s = 0; s < 12; s++) {
      for (e = s; e < 12 && g[e].length >= 2; e++) {
        if (e - s + 1 < 3) continue;
        var ps = [];
        for (r = s; r <= e; r++) ps.push(g[r][0], g[r][1]);
        out.push(ps);
        if (g[e].length > 2) { var ph = ps.slice(0, -1); ph.push(g[e][g[e].length - 1]); out.push(ph); }
      }
    }
    return out;
  }
  function legalPlays(hand, table, mustHave) {
    var t = table ? table.kind : null;
    return combos(hand).filter(function (cs) {
      if (mustHave !== undefined && cs.indexOf(mustHave) < 0) return false;
      return beats(classify(cs), t);
    });
  }

  // ---------------------------------------------------------------- game
  var THREE_SPADE = 8; // rank 3, suit ♠ -> ((3 - 1) << 2) | 0
  function newHand(seats, lastWinner) {
    var d = CG.deck(), st = { hands: [], turn: 0, table: null, passed: [false, false, false, false], played: [0, 0, 0, 0],
      chops: [0, 0, 0, 0], moveNo: 0, first: lastWinner === undefined || lastWinner === null, done: false, log: "", instant: null };
    for (var s = 0; s < 4; s++) st.hands.push(sortCards(d.slice(s * 13, s * 13 + 13)));
    if (st.first) { for (s = 0; s < 4; s++) if (st.hands[s].indexOf(THREE_SPADE) >= 0) st.turn = s; }
    else st.turn = lastWinner;
    // Tới trắng: some hands win at once.
    for (s = 0; s < 4; s++) {
      var why = instantWin(st.hands[s]);
      if (why) { st.instant = { seat: s, why: why }; break; }
    }
    return st;
  }
  function instantWin(h) {
    var g = groups(h), pairs = 0, r;
    if (g[12].length === 4) return "Tứ quý heo";
    var dragon = true;
    for (r = 0; r < 12; r++) if (!g[r].length) dragon = false;
    if (dragon) return "Sảnh rồng";
    for (r = 0; r < 13; r++) pairs += g[r].length >> 1;
    if (pairs >= 6) return "6 đôi";
    var run = 0;
    for (r = 0; r < 12; r++) { run = g[r].length >= 2 ? run + 1 : 0; if (run >= 5) return "5 đôi thông"; }
    return null;
  }
  function active(st, s) { return st.hands[s].length > 0 && !st.passed[s]; }
  function nextTurn(st) {
    var s = st.turn;
    for (var k = 1; k <= 4; k++) {
      var n = (s + k) % 4;
      if (st.hands[n].length && !st.passed[n]) { st.turn = n; return; }
    }
  }
  function act(st, seat, a, seats) {
    if (st.done || st.instant) return { ok: false, err: "Ván đã xong" };
    if (seat !== st.turn) return { ok: false, err: "Chưa tới lượt" };
    if (a.t === "pass") {
      if (!st.table) return { ok: false, err: "Bạn đang được đánh tự do, phải đánh một bộ" };
      st.passed[seat] = true;
      st.moveNo++;
      // Everyone else passed: the last player starts a new round.
      var left = 0;
      for (var s = 0; s < 4; s++) if (s !== st.table.by && st.hands[s].length && !st.passed[s]) left++;
      if (left === 0) {
        var lead = st.table.by;
        st.table = null; st.passed = [false, false, false, false];
        st.turn = lead;
        if (!st.hands[lead].length) nextTurn(st);
        return { ok: true, sound: "pass", log: seats[seat].name + " bỏ lượt · " + seats[st.turn].name + " đánh tự do" };
      }
      nextTurn(st);
      return { ok: true, sound: "pass" };
    }
    var cards = a.cards || [];
    var hand = st.hands[seat];
    for (var i = 0; i < cards.length; i++) if (hand.indexOf(cards[i]) < 0) return { ok: false, err: "Bài không có trên tay" };
    var k = classify(cards);
    if (!k) return { ok: false, err: "Bộ bài không hợp lệ" };
    if (st.first && st.moveNo === 0 && cards.indexOf(THREE_SPADE) < 0) return { ok: false, err: "Ván đầu phải đánh có 3♠" };
    var t = st.table ? st.table.kind : null;
    if (!beats(k, t)) return { ok: false, err: t ? "Bài không lớn hơn bài trên bàn" : "Bộ bài không hợp lệ" };
    var log = "", sound = k.type === "four" || k.type === "pairs" ? "bomb" : "play";
    if (t && isChop(k, t) || (t && (t.type === "four" || t.type === "pairs") && k.type === t.type)) {
      var v = chopValue(t, st.table.cards);
      if (v) { st.chops[seat] += v; st.chops[st.table.by] -= v; log = "💥 " + seats[seat].name + " chặt " + seats[st.table.by].name + " (" + typeName(t) + ")"; sound = "bomb"; }
    }
    st.hands[seat] = hand.filter(function (c) { return cards.indexOf(c) < 0; });
    st.table = { cards: sortCards(cards), kind: k, by: seat };
    st.played[seat] += cards.length;
    st.moveNo++;
    if (st.hands[seat].length === 0) { st.winner = seat; return { ok: true, sound: sound, log: log }; }
    nextTurn(st);
    // If nobody else can still answer, the round goes back to the player.
    if (st.turn === seat) { st.table = null; st.passed = [false, false, false, false]; }
    return { ok: true, sound: sound, log: log };
  }
  function turn(st) { return st.done || st.instant || st.winner !== undefined ? -1 : st.turn; }

  // Thối: what a loser still holds costs extra.
  function leftover(h) {
    var g = groups(h), u = 0, notes = [];
    g[12].forEach(function (c) { u += (c & 3) >= 2 ? 6 : 3; });
    if (g[12].length) notes.push("thối " + g[12].length + " heo");
    for (var r = 0; r < 12; r++) if (g[r].length === 4) { u += 10; notes.push("thối tứ quý"); }
    return { units: u, notes: notes };
  }
  function result(st, seats) {
    if (st.done) return null;
    var units = [0, 0, 0, 0], lines = [], w, s;
    if (st.instant) {
      w = st.instant.seat;
      for (s = 0; s < 4; s++) if (s !== w) { units[s] -= 13; units[w] += 13; }
      return { winner: w, units: units, title: "🎉 " + seats[w].name + " tới trắng!", text: st.instant.why };
    }
    if (st.winner === undefined) return null;
    w = st.winner;
    for (s = 0; s < 4; s++) {
      units[s] += st.chops[s];
      if (s === w) continue;
      var n = st.hands[s].length, pay = n, extra = leftover(st.hands[s]), note = n + " lá";
      if (st.played[s] === 0) { pay = 26; note = "cóng (chưa đánh lá nào)"; }
      pay += extra.units;
      if (extra.notes.length) note += ", " + extra.notes.join(", ");
      units[s] -= pay; units[w] += pay;
      lines.push(seats[s].name + ": " + note);
    }
    return { winner: w, units: units, title: (seats[w].kind === "me" ? "🎉 Bạn về nhất!" : "🏁 " + seats[w].name + " về nhất"), text: lines.join("\n") };
  }

  // ---------------------------------------------------------------- views
  function view(st, seat, seats) {
    var players = seats.map(function (p, s) {
      return { name: p.name, kind: p.kind === "remote" ? "human" : p.kind === "me" ? "human" : "ai", count: st.hands[s].length,
        tag: st.passed[s] && st.table ? "Bỏ lượt" : "", out: !st.hands[s].length };
    });
    if (seats[seat].kind !== "me" && seats[seat].kind !== "remote") players[seat].kind = "ai";
    return {
      players: players, hand: st.hands[seat], turn: turn(st),
      table: st.table ? { cards: st.table.cards, name: typeName(st.table.kind), by: seats[st.table.by].name, kind: st.table.kind } : null,
      mustThree: st.first && st.moveNo === 0, status: st.table ? "" : "",
      revealed: (st.winner !== undefined || st.instant) ? st.hands : null,
    };
  }

  // ---------------------------------------------------------------- computer player
  function structureCost(hand, cards) {
    var g = groups(hand), cost = 0;
    cards.forEach(function (c) {
      var r = rk(c), n = g[r].length;
      var used = cards.filter(function (x) { return rk(x) === r; }).length;
      if (n >= 2 && used < n) cost += n === 4 ? 40 : n === 3 ? 14 : 9; // breaks a pair / three / four
      if (r < 12) {
        var run = 1, x = r - 1;
        while (x >= 0 && g[x].length) { run++; x--; }
        x = r + 1;
        while (x < 12 && g[x].length) { run++; x++; }
        if (run >= 3 && cards.length < 3) cost += 6; // breaks a straight
      }
    });
    return cost;
  }
  function ai(st, seat) {
    var hand = st.hands[seat], t = st.table ? st.table.kind : null;
    var must = st.first && st.moveNo === 0 ? THREE_SPADE : undefined;
    var plays = legalPlays(hand, st.table, must);
    if (!plays.length) return { t: "pass" };
    var danger = false;
    for (var s = 0; s < 4; s++) if (s !== seat && st.hands[s].length && st.hands[s].length <= 2) danger = true;
    var best = null, bestCost = 1e9;
    plays.forEach(function (cs) {
      var k = classify(cs), cost;
      if (cs.length === hand.length) { cost = -1e6; } // last cards: go out
      else {
        cost = k.top / 4 + structureCost(hand, cs);
        if (!t) cost -= cs.length * 4; // leading: shed many cards
        var twos = cs.filter(function (c) { return rk(c) === 12; }).length;
        var bomb = k.type === "four" || k.type === "pairs";
        if (twos) cost += danger || hand.length <= 4 ? 4 : 30 * twos;
        if (bomb) cost += t && (t.rank === 12 || t.type === "four" || t.type === "pairs") ? -20 : 60;
        if (danger && t && k.type === t.type) cost -= k.top / 2; // stop someone who is nearly out
        if (danger && !t && k.type === "single") cost += 20;
      }
      if (cost < bestCost) { bestCost = cost; best = cs; }
    });
    // Holding back: answering with something costly is not worth it early on.
    if (t && bestCost > 40 && !danger && hand.length > 5) return { t: "pass" };
    return { t: "play", cards: best };
  }
  // Suggestion for a person (the cheapest play the computer would choose).
  function hint(hand, table, mustThree) {
    var fake = { hands: [hand, [1], [1], [1]], table: table, first: !!mustThree, moveNo: 0 };
    var a = ai(fake, 0);
    return a.t === "play" ? a.cards : [];
  }

  return { classify: classify, beats: beats, typeName: typeName, newHand: newHand, act: act, turn: turn, result: result, view: view, ai: ai, hint: hint, sortCards: sortCards, val: val, legalPlays: legalPlays, NAMES: NAMES };
})();
if (typeof module !== "undefined") module.exports = TL;
