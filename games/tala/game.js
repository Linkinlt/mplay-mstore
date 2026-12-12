// Mplay Tá lả (Phỏm): rules, scoring and the computer player.
// Card c (0..51): rank r = (c >> 2) + 1 (A = 1 … K = 13, A is low, no wrap), suit = c & 3.
// Phỏm: 3+ cards of one rank, or 3+ cards in a row of one suit.
var TA = (function () {
  function r(c) { return (c >> 2) + 1; }
  function s(c) { return c & 3; }
  function pts(c) { return r(c); }
  function sortHand(h) { return h.slice().sort(function (a, b) { return r(a) - r(b) || s(a) - s(b); }); }
  function isPhom(cards) {
    if (cards.length < 3) return false;
    var c = sortHand(cards);
    if (c.every(function (x) { return r(x) === r(c[0]); })) return true;
    for (var i = 1; i < c.length; i++) if (s(c[i]) !== s(c[0]) || r(c[i]) !== r(c[i - 1]) + 1) return false;
    return true;
  }
  // Every phỏm that can be made from the cards.
  function allPhom(cards) {
    var out = [], byRank = {}, bySuit = [[], [], [], []], i, j, k;
    cards.forEach(function (c) { (byRank[r(c)] = byRank[r(c)] || []).push(c); bySuit[s(c)].push(c); });
    Object.keys(byRank).forEach(function (k0) {
      var g = byRank[k0];
      if (g.length >= 3) {
        for (i = 0; i < g.length; i++) for (j = i + 1; j < g.length; j++) for (k = j + 1; k < g.length; k++) out.push([g[i], g[j], g[k]]);
        if (g.length === 4) out.push(g.slice());
      }
    });
    bySuit.forEach(function (g) {
      g.sort(function (a, b) { return r(a) - r(b); });
      for (i = 0; i < g.length; i++) {
        var run = [g[i]];
        for (j = i + 1; j < g.length && r(g[j]) === r(run[run.length - 1]) + 1; j++) {
          run.push(g[j]);
          if (run.length >= 3) out.push(run.slice());
        }
      }
    });
    return out;
  }
  // Best way to lay phỏm (fewest leftover points). Eaten phỏm (fixed) always stay, and leftover
  // cards may be added onto them (e.g. 10♠ onto an eaten J♠ Q♠ K♠).
  function arrange(hand, fixed) {
    fixed = fixed || [];
    var used = {};
    fixed.forEach(function (g) { g.forEach(function (c) { used[c] = 1; }); });
    var free = hand.filter(function (c) { return !used[c]; });
    var has = {};
    free.forEach(function (c) { has[c] = 1; });
    var cands = allPhom(free).map(function (g) { return { fi: -1, cards: g }; });
    fixed.forEach(function (g, fi) {
      var sg = sortHand(g);
      if (r(sg[0]) === r(sg[sg.length - 1])) {
        free.forEach(function (c) { if (r(c) === r(sg[0])) cands.push({ fi: fi, cards: [c] }); });
      } else {
        var su = s(sg[0]), down = [], up = [], k;
        for (k = r(sg[0]) - 1; k >= 1 && has[((k - 1) << 2) | su]; k--) down.push(((k - 1) << 2) | su);
        for (k = r(sg[sg.length - 1]) + 1; k <= 13 && has[((k - 1) << 2) | su]; k++) up.push(((k - 1) << 2) | su);
        for (var i = 0; i <= down.length; i++) for (var j = 0; j <= up.length; j++) {
          if (i + j > 0) cands.push({ fi: fi, cards: down.slice(0, i).concat(up.slice(0, j)) });
        }
      }
    });
    var best = { picks: [], covered: -1 };
    function go(i, taken, extended, picks, covered) {
      if (covered > best.covered || (covered === best.covered && picks.length < best.picks.length)) best = { picks: picks.slice(), covered: covered };
      for (var k = i; k < cands.length; k++) {
        var cd = cands[k], g = cd.cards, ok = cd.fi < 0 || !extended[cd.fi];
        for (var x = 0; ok && x < g.length; x++) if (taken[g[x]]) ok = false;
        if (!ok) continue;
        g.forEach(function (c) { taken[c] = 1; });
        if (cd.fi >= 0) extended[cd.fi] = 1;
        picks.push(cd);
        go(k + 1, taken, extended, picks, covered + g.reduce(function (a, c) { return a + pts(c); }, 0));
        picks.pop();
        if (cd.fi >= 0) extended[cd.fi] = 0;
        g.forEach(function (c) { delete taken[c]; });
      }
    }
    go(0, {}, {}, [], 0);
    var groups = fixed.map(function (g) { return g.slice(); });
    best.picks.forEach(function (cd) {
      if (cd.fi >= 0) groups[cd.fi] = sortHand(groups[cd.fi].concat(cd.cards));
      else groups.push(cd.cards);
    });
    var inG = {};
    groups.forEach(function (g) { g.forEach(function (c) { inG[c] = 1; }); });
    var trash = hand.filter(function (c) { return !inG[c]; });
    return { groups: groups, trash: trash, points: trash.reduce(function (a, c) { return a + pts(c); }, 0) };
  }
  // Can card c be eaten with free cards of the hand? Returns the smallest phỏm made with it.
  function eatGroup(hand, locked, c) {
    var free = hand.filter(function (x) { return locked.indexOf(x) < 0; });
    var best = null;
    allPhom(free.concat([c])).forEach(function (g) {
      if (g.indexOf(c) >= 0 && (!best || g.length < best.length)) best = g;
    });
    return best;
  }
  // Ù: all cards but (at most) one are in phỏm.
  function canU(hand, fixed) {
    var a = arrange(hand, fixed);
    return a.trash.length <= (hand.length === 10 ? 1 : 0) ? a : null;
  }

  // ---------------------------------------------------------------- game
  function newHand(seats, lastWinner) {
    var d = CG.deck(), dealer = lastWinner === undefined || lastWinner === null ? 0 : lastWinner;
    var N = seats.length;
    if (dealer >= N) dealer = 0;
    function arr(v) { var a = []; for (var i = 0; i < N; i++) a.push(typeof v === "function" ? v() : v); return a; }
    var st = { n: N, hands: [], locked: arr(function () { return []; }), fixed: arr(function () { return []; }), discards: arr(function () { return []; }),
      eaten: arr(function () { return []; }), deck: [], dealer: dealer, turn: dealer, phase: "discard", lastDiscard: -1, lastBy: -1, moveNo: 0, done: false,
      pay: arr(0), log: "" };
    var p = 0;
    for (var k = 0; k < N; k++) {
      var seat = (dealer + k) % N, n = k === 0 ? 10 : 9;
      st.hands[seat] = sortHand(d.slice(p, p + n));
      p += n;
    }
    st.deck = d.slice(p);
    var u = canU(st.hands[dealer], []);
    if (u) st.u = { seat: dealer, a: u };
    return st;
  }
  function finished(st) { return st.discards.every(function (x) { return x.length >= 4; }); }
  function prev(seat, st) { return (seat + st.n - 1) % st.n; }
  function act(st, seat, a, seats) {
    if (st.done || st.u || st.showdown) return { ok: false, err: "Ván đã xong" };
    if (seat !== st.turn) return { ok: false, err: "Chưa tới lượt" };
    var hand = st.hands[seat], name = seats[seat].name;
    if (st.phase === "take") {
      if (a.t === "eat") {
        var c = st.lastDiscard;
        if (c < 0 || st.lastBy !== prev(seat, st)) return { ok: false, err: "Không có lá để ăn" };
        var g = eatGroup(hand, st.locked[seat], c);
        if (!g) return { ok: false, err: "Lá này không ghép được phỏm" };
        var from = st.lastBy;
        st.discards[from].pop();
        st.hands[seat] = sortHand(hand.concat([c]));
        st.locked[seat] = st.locked[seat].concat(g);
        st.fixed[seat].push(g);
        st.eaten[seat].push(c);
        // Eating the last-round card (cây chốt) costs more.
        var chot = st.discards[from].length === 3;
        var v = chot ? 4 : 1;
        st.pay[seat] += v; st.pay[from] -= v;
        st.lastDiscard = -1;
        st.phase = "discard";
        st.moveNo++;
        // The one eaten from moves the order: they discard one more later (keeps 4 rounds even).
        var u = canU(st.hands[seat], st.fixed[seat]);
        if (u) { st.u = { seat: seat, a: u }; return { ok: true, sound: "win", log: "🎉 " + name + " Ù!" }; }
        return { ok: true, sound: "capture", log: "🍽 " + name + " ăn " + CG.label(c) + (chot ? " (cây chốt)" : "") + " của " + seats[from].name };
      }
      if (a.t === "draw") {
        if (!st.deck.length) { st.phase = "discard"; st.moveNo++; return { ok: true, sound: "pass" }; }
        var drawn = st.deck.pop();
        st.hands[seat] = sortHand(hand.concat([drawn]));
        st.phase = "discard";
        st.moveNo++;
        st.drawn = drawn;
        var u2 = canU(st.hands[seat], st.fixed[seat]);
        if (u2) { st.u = { seat: seat, a: u2 }; return { ok: true, sound: "win", log: "🎉 " + name + " Ù!" }; }
        return { ok: true, sound: "card" };
      }
      return { ok: false, err: "Ăn hoặc bốc bài trước" };
    }
    // discard
    if (a.t !== "discard") return { ok: false, err: "Chọn một lá để đánh" };
    var d = a.card;
    if (hand.indexOf(d) < 0) return { ok: false, err: "Bài không có trên tay" };
    if (st.locked[seat].indexOf(d) >= 0) return { ok: false, err: "Lá này nằm trong phỏm đã ăn, không đánh được" };
    st.hands[seat] = hand.filter(function (x) { return x !== d; });
    st.discards[seat].push(d);
    st.lastDiscard = d; st.lastBy = seat;
    st.moveNo++;
    st.drawn = -1;
    if (finished(st)) { st.showdown = true; return { ok: true, sound: "play" }; }
    // Next player who still has discards to make.
    var n = (seat + 1) % st.n;
    for (var k = 0; k < st.n && st.discards[n].length >= 4; k++) n = (n + 1) % st.n;
    st.turn = n;
    st.phase = "take";
    return { ok: true, sound: "play" };
  }
  function turn(st) { return st.done || st.u || st.showdown ? -1 : st.turn; }

  // Lay down, send (gửi) leftovers onto others' phỏm, count points.
  function showdown(st) {
    var lay = [], order = [];
    for (var k = 0; k < st.n; k++) order.push((st.dealer + 1 + k) % st.n);
    order.forEach(function (seat) { lay[seat] = arrange(st.hands[seat], st.fixed[seat]); });
    // Gửi: each player tries to add leftovers to phỏm already on the table.
    order.forEach(function (seat, idx) {
      var me = lay[seat];
      if (!me.groups.length) return;
      var changed = true;
      while (changed) {
        changed = false;
        for (var t = 0; t < me.trash.length && !changed; t++) {
          var c = me.trash[t];
          for (var o = 0; o < idx && !changed; o++) {
            var other = lay[order[o]];
            for (var g = 0; g < other.groups.length; g++) {
              if (isPhom(other.groups[g].concat([c]))) {
                other.groups[g] = sortHand(other.groups[g].concat([c]));
                me.trash.splice(t, 1);
                me.sent = (me.sent || 0) + 1;
                changed = true;
                break;
              }
            }
          }
        }
      }
      me.points = me.trash.reduce(function (a, c) { return a + pts(c); }, 0);
    });
    return lay;
  }
  function result(st, seats) {
    if (st.done) return null;
    var units = st.pay.slice(), s0;
    if (st.u) {
      var w = st.u.seat;
      for (s0 = 0; s0 < st.n; s0++) if (s0 !== w) { units[s0] -= 5; units[w] += 5; }
      st.lay = [];
      st.lay[w] = st.u.a;
      return { winner: w, units: units, title: "🎉 " + seats[w].name + " Ù!", text: "Tất cả bài trên tay đều thành phỏm." };
    }
    if (!st.showdown) return null;
    var lay = showdown(st);
    st.lay = lay;
    var ranking = [];
    for (s0 = 0; s0 < st.n; s0++) ranking.push(s0);
    ranking.sort(function (a, b) {
      var ma = lay[a].groups.length ? 0 : 1, mb = lay[b].groups.length ? 0 : 1;
      return ma - mb || lay[a].points - lay[b].points || ((a - st.dealer + st.n) % st.n) - ((b - st.dealer + st.n) % st.n);
    });
    var first = ranking[0], lines = [], places = st.n === 2 ? ["Nhất", "Bét"] : st.n === 3 ? ["Nhất", "Nhì", "Bét"] : ["Nhất", "Nhì", "Ba", "Bét"];
    ranking.forEach(function (seat, i) {
      var mom = !lay[seat].groups.length, pay = mom ? 4 : (i === st.n - 1 ? 3 : i);
      if (i > 0) { units[seat] -= pay; units[first] += pay; }
      lines.push((mom ? "Móm" : places[i]) + ": " + seats[seat].name + " · " + lay[seat].points + " điểm" + (lay[seat].sent ? " · gửi " + lay[seat].sent + " lá" : ""));
    });
    return { winner: first, units: units, title: seats[first].kind === "me" ? "🎉 Bạn về nhất!" : "🏁 " + seats[first].name + " về nhất", text: lines.join("\n") };
  }

  // ---------------------------------------------------------------- views
  function view(st, seat, seats) {
    var players = seats.map(function (p, x) {
      var extra = "";
      if (st.lay && st.lay[x]) extra = (st.lay[x].groups.map(function (g) { return g.map(CG.label).join(" "); }).join(" | ") || "Móm") +
        (st.lay[x].trash.length ? "<br>Rác: " + st.lay[x].trash.map(CG.label).join(" ") : "");
      return { name: p.name, kind: p.kind === "ai" ? "ai" : "human", count: st.hands[x].length, tag: x === st.dealer ? "Cái" : "", extra: extra,
        shown: st.discards[x], eaten: st.eaten[x] };
    });
    var t = turn(st);
    return {
      players: players, hand: st.hands[seat], locked: st.locked[seat], turn: t,
      fixed: st.fixed[seat], phase: st.phase, canEat: t === seat && st.phase === "take" && st.lastBy === prev(seat, st) && st.lastDiscard >= 0 && !!eatGroup(st.hands[seat], st.locked[seat], st.lastDiscard),
      lastDiscard: st.lastDiscard, lastBy: st.lastBy >= 0 ? seats[st.lastBy].name : "", deck: st.deck.length,
      drawn: t === seat ? st.drawn : -1, myDiscards: st.discards[seat].length,
      status: st.phase === "take" ? "" : "",
    };
  }

  // ---------------------------------------------------------------- computer player
  function potential(hand, c) {
    var p = 0;
    hand.forEach(function (x) {
      if (x === c) return;
      if (r(x) === r(c)) p += 2;
      else if (s(x) === s(c) && Math.abs(r(x) - r(c)) <= 2) p += Math.abs(r(x) - r(c)) === 1 ? 2 : 1;
    });
    return p;
  }
  function ai(st, seat) {
    var hand = st.hands[seat];
    if (st.phase === "take") {
      if (st.lastBy === prev(seat, st) && st.lastDiscard >= 0 && eatGroup(hand, st.locked[seat], st.lastDiscard)) return { t: "eat" };
      return { t: "draw" };
    }
    var a = arrange(hand, st.fixed[seat]), inG = {};
    a.groups.forEach(function (g) { g.forEach(function (c) { inG[c] = 1; }); });
    var cands = hand.filter(function (c) { return st.locked[seat].indexOf(c) < 0; });
    var pool = cands.filter(function (c) { return !inG[c]; });
    if (!pool.length) pool = cands;
    // Don't feed the next player: avoid cards matching what they ate or kept.
    var next = (seat + 1) % (st.n || 4);
    var best = pool[0], bestScore = -1e9;
    pool.forEach(function (c) {
      var sc = pts(c) - potential(hand, c) * 4 - (inG[c] ? 50 : 0);
      st.eaten[next].forEach(function (e) { if (r(e) === r(c) || (s(e) === s(c) && Math.abs(r(e) - r(c)) <= 2)) sc -= 6; });
      if (sc > bestScore) { bestScore = sc; best = c; }
    });
    return { t: "discard", card: best };
  }
  function hint(v) {
    if (v.phase === "take") return [];
    var st = { hands: [v.hand], locked: [v.locked || []], fixed: [[]], eaten: [[], []], phase: "discard" };
    var a = ai(st, 0);
    return a.card !== undefined ? [a.card] : [];
  }

  // "Xếp bài": phỏm first, then pairs / near-runs (cạ), then the loose cards; -1 = gap.
  function orderHand(v) {
    var hand = v.hand || [], a = arrange(hand, v.fixed || []), out = [], used = {};
    a.groups.forEach(function (g) {
      sortHand(g).forEach(function (c) { if (hand.indexOf(c) >= 0) { out.push(c); used[c] = 1; } });
      out.push(-1);
    });
    var rest = sortHand(hand.filter(function (c) { return !used[c]; }));
    // Cạ: cards that could still make a phỏm together (same rank, or same suit 1-2 apart), kept side by side.
    function linked(x, c) { return r(x) === r(c) || (s(x) === s(c) && Math.abs(r(x) - r(c)) <= 2); }
    var left = rest.slice(), loose = [];
    while (left.length) {
      var comp = [left.shift()], grew = true;
      while (grew) {
        grew = false;
        for (var i = 0; i < left.length; i++) {
          if (comp.some(function (x) { return linked(x, left[i]); })) { comp.push(left.splice(i, 1)[0]); grew = true; i--; }
        }
      }
      if (comp.length === 1) { loose.push(comp[0]); continue; }
      comp.sort(function (x, y) { return s(x) - s(y) || r(x) - r(y); });
      out = out.concat(comp, [-1]);
    }
    out = out.concat(sortHand(loose));
    while (out.length && out[out.length - 1] < 0) out.pop();
    return out;
  }

  return { orderHand: orderHand, newHand: newHand, act: act, turn: turn, result: result, view: view, ai: ai, hint: hint, isPhom: isPhom, arrange: arrange, canU: canU };
})();
if (typeof module !== "undefined") module.exports = TA;
