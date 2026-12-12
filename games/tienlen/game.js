// Mplay Tiến lên miền Nam and Sâm lốc: rules, scoring and the computer player (2 to 4 seats).
// Card c (0..51): rank r = (c >> 2) + 1 (A = 1 … K = 13), suit = c & 3 (♠ ♣ ♦ ♥).
// Strength order: 3 4 5 6 7 8 9 10 J Q K A 2. Tiến lên also orders suits ♠ < ♣ < ♦ < ♥; Sâm ignores suits.
function makeShedGame(variant) {
  var SAM = variant === "sam";
  var HAND = SAM ? 10 : 13;
  function rk(c) { return (((c >> 2) + 1) + 10) % 13; } // 3 -> 0 … K -> 10, A -> 11, 2 -> 12
  function val(c) { return rk(c) * 4 + (c & 3); }
  function sortCards(a) { return a.slice().sort(function (x, y) { return val(x) - val(y); }); }
  function strength(c) { return SAM ? rk(c) : val(c); } // Sâm: suits do not count

  // What kind of play is this? {type, len, top, rank} or null.
  function classify(cards) {
    var n = cards.length;
    if (!n) return null;
    var c = sortCards(cards), ranks = c.map(rk), i;
    var same = ranks.every(function (r) { return r === ranks[0]; });
    if (n === 1) return { type: "single", len: 1, top: strength(c[0]), rank: ranks[0] };
    if (same && n <= 4) return { type: ["", "", "pair", "triple", "four"][n], len: n, top: strength(c[n - 1]), rank: ranks[0] };
    if (n >= 3) {
      // Straight. Sâm: a 2 may start one with A (A-2-3, 2-3-4…); never K-A-2.
      var lowMap = SAM && ranks.indexOf(12) >= 0;
      var seq = ranks.map(function (r) { return lowMap ? (r === 11 ? -2 : r === 12 ? -1 : r) : r; }).sort(function (a, b) { return a - b; });
      var straight = lowMap || seq[n - 1] < 12;
      for (i = 1; straight && i < n; i++) if (seq[i] !== seq[i - 1] + 1) straight = false;
      if (straight) {
        var topCard = c.filter(function (x) { var r = rk(x); return (lowMap ? (r === 11 ? -2 : r === 12 ? -1 : r) : r) === seq[n - 1]; })[0];
        return { type: "straight", len: n, top: SAM ? seq[n - 1] : val(topCard), rank: seq[n - 1] };
      }
    }
    if (!SAM && n >= 6 && n % 2 === 0 && ranks[n - 1] < 12) {
      var ok = true;
      for (i = 0; i < n; i += 2) {
        if (ranks[i] !== ranks[i + 1]) { ok = false; break; }
        if (i > 0 && ranks[i] !== ranks[i - 2] + 1) { ok = false; break; }
      }
      if (ok) return { type: "pairs", len: n / 2, top: val(c[n - 1]), rank: ranks[n - 1] };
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
    if (SAM) return a.type === "four" && twoSingle; // Sâm: tứ quý chặt heo
    if (a.type === "pairs" && a.len === 3 && twoSingle) return true;
    if (a.type === "four" && (twoSingle || twoPair || (t.type === "pairs" && t.len === 3))) return true;
    if (a.type === "pairs" && a.len >= 4 && (twoSingle || twoPair || t.type === "four" || (t.type === "pairs" && t.len < a.len))) return true;
    return false;
  }
  // What a cut 2 / bomb is worth (units).
  function chopValue(t, cards) {
    if (SAM) return t.rank === 12 ? 10 : t.type === "four" ? 10 : 0;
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
    var g = groups(hand), out = [], r, i, j, k, s, e;
    hand.forEach(function (c) { out.push([c]); });
    for (r = 0; r < 13; r++) {
      var x = g[r];
      for (i = 0; i < x.length; i++) for (j = i + 1; j < x.length; j++) {
        out.push([x[i], x[j]]);
        for (k = j + 1; k < x.length; k++) out.push([x[i], x[j], x[k]]);
      }
      if (x.length === 4) out.push(x.slice());
    }
    // Straights along an order of ranks (lowest suits, plus a version with the highest top card).
    function runs(order) {
      for (s = 0; s < order.length; s++) {
        for (e = s; e < order.length && g[order[e]].length; e++) {
          if (e - s + 1 < 3) continue;
          var low = [];
          for (r = s; r <= e; r++) low.push(g[order[r]][0]);
          out.push(low);
          var top = g[order[e]];
          if (top.length > 1) { var high = low.slice(0, -1); high.push(top[top.length - 1]); out.push(high); }
        }
      }
    }
    runs([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    if (SAM) runs([11, 12, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].slice(0, 12)); // A-2-3…, 2-3-4…
    if (!SAM) {
      for (s = 0; s < 12; s++) {
        for (e = s; e < 12 && g[e].length >= 2; e++) {
          if (e - s + 1 < 3) continue;
          var ps = [];
          for (r = s; r <= e; r++) ps.push(g[r][0], g[r][1]);
          out.push(ps);
          if (g[e].length > 2) { var ph = ps.slice(0, -1); ph.push(g[e][g[e].length - 1]); out.push(ph); }
        }
      }
    }
    return out.filter(function (cs) { return classify(cs); });
  }
  function legalPlays(hand, table, mustHave) {
    var t = table ? table.kind : null;
    return combos(hand).filter(function (cs) {
      if (mustHave !== undefined && mustHave >= 0 && cs.indexOf(mustHave) < 0) return false;
      return beats(classify(cs), t);
    });
  }

  // ---------------------------------------------------------------- game
  function newHand(seats, lastWinner) {
    var N = seats.length, d = CG.deck(), s;
    var st = { n: N, hands: [], turn: 0, table: null, passed: [], played: [], chops: [], moveNo: 0, done: false, instant: null,
      first: lastWinner === undefined || lastWinner === null || lastWinner >= N, firstCard: -1, phase: "play", sam: -1, baoAsked: 0 };
    for (s = 0; s < N; s++) {
      st.hands.push(sortCards(d.slice(s * HAND, s * HAND + HAND)));
      st.passed.push(false); st.played.push(0); st.chops.push(0);
    }
    if (st.first) {
      // First hand: whoever holds the lowest card starts, and must play it.
      var low = 99;
      for (s = 0; s < N; s++) if (val(st.hands[s][0]) < low) { low = val(st.hands[s][0]); st.turn = s; st.firstCard = st.hands[s][0]; }
    } else st.turn = lastWinner;
    for (s = 0; s < N; s++) {
      var why = instantWin(st.hands[s]);
      if (why) { st.instant = { seat: s, why: why }; break; }
    }
    // Sâm: before playing, each player in turn may announce "Sâm" (play out without being beaten).
    if (SAM && !st.instant) { st.phase = "bao"; st.baoSeat = st.turn; st.leadSeat = st.turn; }
    return st;
  }
  function instantWin(h) {
    var g = groups(h), pairs = 0, triples = 0, r;
    if (g[12].length === 4) return "Tứ quý heo";
    for (r = 0; r < 13; r++) { pairs += g[r].length >> 1; if (g[r].length >= 3) triples++; }
    if (SAM) {
      if (pairs >= 5) return "5 đôi";
      if (triples >= 3) return "3 sám cô";
      var reds = h.filter(function (c) { return (c & 3) >= 2; }).length;
      if (reds === 0 || reds === h.length) return "Đồng màu";
      var k = classify(h);
      if (k && k.type === "straight") return "Sảnh rồng 10 lá";
      return null;
    }
    var dragon = true;
    for (r = 0; r < 12; r++) if (!g[r].length) dragon = false;
    if (dragon) return "Sảnh rồng";
    if (pairs >= 6) return "6 đôi";
    var run = 0;
    for (r = 0; r < 12; r++) { run = g[r].length >= 2 ? run + 1 : 0; if (run >= 5) return "5 đôi thông"; }
    return null;
  }
  function nextTurn(st) {
    var s = st.turn;
    for (var k = 1; k <= st.n; k++) {
      var n = (s + k) % st.n;
      if (st.hands[n].length && !st.passed[n]) { st.turn = n; return; }
    }
  }
  function act(st, seat, a, seats) {
    if (st.done || st.instant || st.winner !== undefined) return { ok: false, err: "Ván đã xong" };
    if (st.phase === "bao") {
      if (seat !== st.baoSeat) return { ok: false, err: "Chưa tới lượt" };
      st.moveNo++;
      if (a.t === "bao" && a.yes) {
        st.sam = seat; st.turn = seat; st.phase = "play";
        return { ok: true, sound: "knock", log: "📢 " + seats[seat].name + " báo Sâm!" };
      }
      st.baoAsked++;
      st.baoSeat = (st.baoSeat + 1) % st.n;
      if (st.baoAsked >= st.n) { st.phase = "play"; st.turn = st.leadSeat; }
      return { ok: true, sound: "pass" };
    }
    if (seat !== st.turn) return { ok: false, err: "Chưa tới lượt" };
    if (a.t === "pass") {
      if (!st.table) return { ok: false, err: "Bạn đang được đánh tự do, phải đánh một bộ" };
      st.passed[seat] = true;
      st.moveNo++;
      var left = 0;
      for (var s = 0; s < st.n; s++) if (s !== st.table.by && st.hands[s].length && !st.passed[s]) left++;
      if (left === 0) {
        var lead = st.table.by;
        st.table = null;
        for (s = 0; s < st.n; s++) st.passed[s] = false;
        st.turn = lead;
        if (!st.hands[lead].length) nextTurn(st);
        return { ok: true, sound: "pass", log: seats[seat].name + " bỏ lượt · " + seats[st.turn].name + " đánh tự do" };
      }
      nextTurn(st);
      return { ok: true, sound: "pass" };
    }
    var cards = a.cards || [], hand = st.hands[seat];
    for (var i = 0; i < cards.length; i++) if (hand.indexOf(cards[i]) < 0) return { ok: false, err: "Bài không có trên tay" };
    var k = classify(cards);
    if (!k) return { ok: false, err: "Bộ bài không hợp lệ" };
    if (st.first && st.firstCard >= 0 && st.played.every(function (x) { return !x; }) && cards.indexOf(st.firstCard) < 0) {
      return { ok: false, err: "Ván đầu phải đánh có lá " + CG.label(st.firstCard) };
    }
    var t = st.table ? st.table.kind : null;
    if (!beats(k, t)) return { ok: false, err: t ? "Bài không lớn hơn bài trên bàn" : "Bộ bài không hợp lệ" };
    var log = "", sound = k.type === "four" || k.type === "pairs" ? "bomb" : "play";
    if (t && !(k.type === t.type && k.len === t.len) || (t && (t.type === "four" || t.type === "pairs") && k.type === t.type)) {
      var v = chopValue(t, st.table.cards);
      if (v) { st.chops[seat] += v; st.chops[st.table.by] -= v; log = "💥 " + seats[seat].name + " chặt " + seats[st.table.by].name + " (" + typeName(t) + ")"; sound = "bomb"; }
    }
    // Sâm: someone beat the player who announced — the announcement fails.
    if (SAM && st.sam >= 0 && seat !== st.sam && st.table) {
      st.samBroken = seat;
      st.winner = seat;
      return { ok: true, sound: "bomb", log: "💥 " + seats[seat].name + " chặn Sâm của " + seats[st.sam].name };
    }
    st.hands[seat] = hand.filter(function (c) { return cards.indexOf(c) < 0; });
    st.table = { cards: sortCards(cards), kind: k, by: seat };
    st.played[seat] += cards.length;
    st.moveNo++;
    if (st.hands[seat].length === 0) { st.winner = seat; return { ok: true, sound: sound, log: log }; }
    nextTurn(st);
    if (st.turn === seat) { st.table = null; for (var q = 0; q < st.n; q++) st.passed[q] = false; }
    return { ok: true, sound: sound, log: log };
  }
  function turn(st) {
    if (st.done || st.instant || st.winner !== undefined) return -1;
    return st.phase === "bao" ? st.baoSeat : st.turn;
  }

  // Thối: what a loser still holds costs extra.
  function leftover(h) {
    var g = groups(h), u = 0, notes = [];
    if (SAM) { u += g[12].length * 5; if (g[12].length) notes.push("thối " + g[12].length + " heo"); return { units: u, notes: notes }; }
    g[12].forEach(function (c) { u += (c & 3) >= 2 ? 6 : 3; });
    if (g[12].length) notes.push("thối " + g[12].length + " heo");
    for (var r = 0; r < 12; r++) if (g[r].length === 4) { u += 10; notes.push("thối tứ quý"); }
    return { units: u, notes: notes };
  }
  function result(st, seats) {
    if (st.done) return null;
    var units = [], lines = [], w, s, N = st.n, BIG = SAM ? 20 : 13;
    for (s = 0; s < N; s++) units.push(0);
    if (st.instant) {
      w = st.instant.seat;
      for (s = 0; s < N; s++) if (s !== w) { units[s] -= BIG; units[w] += BIG; }
      return { winner: w, units: units, title: "🎉 " + seats[w].name + " tới trắng!", text: st.instant.why };
    }
    if (st.winner === undefined) return null;
    w = st.winner;
    if (SAM && st.sam >= 0) {
      var sm = st.sam;
      if (st.samBroken !== undefined) {
        for (s = 0; s < N; s++) if (s !== sm) { units[s] += 20; units[sm] -= 20; }
        return { winner: st.samBroken, units: units, title: "💥 " + seats[sm].name + " báo Sâm bị chặn!", text: seats[st.samBroken].name + " chặn được. " + seats[sm].name + " đền 20 phần cho mỗi người." };
      }
      for (s = 0; s < N; s++) if (s !== sm) { units[s] -= 20; units[sm] += 20; }
      return { winner: sm, units: units, title: "🎉 " + seats[sm].name + " ăn Sâm!", text: "Đánh hết bài không ai chặn được. Mỗi người trả 20 phần." };
    }
    for (s = 0; s < N; s++) {
      units[s] += st.chops[s];
      if (s === w) continue;
      var n = st.hands[s].length, pay = n, extra = leftover(st.hands[s]), note = n + " lá";
      if (st.played[s] === 0) { pay = SAM ? 20 : 26; note = "cóng (chưa đánh lá nào)"; }
      pay += extra.units;
      if (extra.notes.length) note += ", " + extra.notes.join(", ");
      units[s] -= pay; units[w] += pay;
      lines.push(seats[s].name + ": " + note);
    }
    return { winner: w, units: units, title: (seats[w].kind === "me" ? "🎉 Bạn về nhất!" : "🏁 " + seats[w].name + " về nhất"), text: lines.join("\n") };
  }

  // ---------------------------------------------------------------- views
  function view(st, seat, seats) {
    var t = turn(st);
    var players = seats.map(function (p, s) {
      var tag = st.passed[s] && st.table ? "Bỏ lượt" : "";
      if (SAM && st.sam === s) tag = "📢 Báo Sâm";
      return { name: p.name, kind: p.kind === "ai" ? "ai" : "human", count: st.hands[s].length, tag: tag, out: !st.hands[s].length };
    });
    return {
      players: players, hand: st.hands[seat], turn: t, phase: st.phase,
      table: st.table ? { cards: st.table.cards, name: typeName(st.table.kind), by: seats[st.table.by].name, kind: st.table.kind } : null,
      firstCard: st.first && st.played.every(function (x) { return !x; }) ? st.firstCard : -1,
      sam: st.sam >= 0 ? seats[st.sam].name : "",
      status: st.phase === "bao" ? "Đang hỏi báo Sâm…" : "",
    };
  }

  // ---------------------------------------------------------------- computer player
  function structureCost(hand, cards) {
    var g = groups(hand), cost = 0;
    cards.forEach(function (c) {
      var r = rk(c), n = g[r].length;
      var used = cards.filter(function (x) { return rk(x) === r; }).length;
      if (n >= 2 && used < n) cost += n === 4 ? 40 : n === 3 ? 14 : 9;
      if (r < 12) {
        var run = 1, x = r - 1;
        while (x >= 0 && g[x].length) { run++; x--; }
        x = r + 1;
        while (x < 12 && g[x].length) { run++; x++; }
        if (run >= 3 && cards.length < 3) cost += 6;
      }
    });
    return cost;
  }
  // Announce Sâm only with a very strong hand: few plays to empty it, and 2s to keep the lead.
  function playsNeeded(hand) {
    var rest = hand.slice(), n = 0;
    while (rest.length && n < 12) {
      var best = null;
      combos(rest).forEach(function (cs) { if (!best || cs.length > best.length) best = cs; });
      rest = rest.filter(function (c) { return best.indexOf(c) < 0; });
      n++;
    }
    return n;
  }
  function strongHand(hand) {
    var g = groups(hand), twos = g[12].length, fours = 0, r;
    for (r = 0; r < 12; r++) if (g[r].length === 4) fours++;
    var n = playsNeeded(hand);
    return n <= 2 || (n <= 3 && twos + fours >= 2) || (n <= 4 && twos >= 3);
  }
  function ai(st, seat) {
    var hand = st.hands[seat];
    if (st.phase === "bao") return { t: "bao", yes: strongHand(hand) };
    var t = st.table ? st.table.kind : null;
    var must = st.first && st.played.every(function (x) { return !x; }) ? st.firstCard : -1;
    var plays = legalPlays(hand, st.table, must);
    if (!plays.length) return { t: "pass" };
    // Sâm: everyone tries hard to stop the announcer.
    if (SAM && st.sam >= 0 && st.sam !== seat && st.table) return { t: "play", cards: plays[0] };
    var danger = false;
    for (var s = 0; s < st.n; s++) if (s !== seat && st.hands[s].length && st.hands[s].length <= 2) danger = true;
    var best = null, bestCost = 1e9;
    plays.forEach(function (cs) {
      var k = classify(cs), cost;
      if (cs.length === hand.length) cost = -1e6;
      else {
        cost = (SAM ? k.top * 4 : k.top) / 4 + structureCost(hand, cs);
        if (!t) cost -= cs.length * 4;
        var twos = cs.filter(function (c) { return rk(c) === 12; }).length;
        var bomb = k.type === "four" || k.type === "pairs";
        if (twos) cost += danger || hand.length <= 4 ? 4 : 30 * twos;
        if (bomb) cost += t && (t.rank === 12 || t.type === "four" || t.type === "pairs") ? -20 : 60;
        if (danger && t && k.type === t.type) cost -= k.top / 2;
        if (danger && !t && k.type === "single") cost += 20;
      }
      if (cost < bestCost) { bestCost = cost; best = cs; }
    });
    if (t && bestCost > 40 && !danger && hand.length > 5 && !(SAM && st.sam === seat)) return { t: "pass" };
    return { t: "play", cards: best };
  }
  function hint(hand, table, firstCard) {
    var fake = { n: 2, hands: [hand, [1]], table: table, first: firstCard >= 0, firstCard: firstCard, played: [0, 0], phase: "play", sam: -1 };
    var a = ai(fake, 0);
    return a.t === "play" ? a.cards : [];
  }

  return { variant: variant, classify: classify, beats: beats, typeName: typeName, newHand: newHand, act: act, turn: turn, result: result, view: view, ai: ai, hint: hint, sortCards: sortCards, legalPlays: legalPlays };
}
var TL = makeShedGame("tienlen");
var SAM = makeShedGame("sam");
if (typeof module !== "undefined") module.exports = { TL: TL, SAM: SAM };
