// Mplay Chắn (bài Chắn dân gian, 100 lá), 2 to 4 seats.
// Card c (0..99): kind k = c >> 2 (0..24), 4 copies of each kind.
// k 0..23: rank = 2 + (k % 8) (Nhị … Cửu), suit = (k / 8) | 0 (0 Văn, 1 Vạn, 2 Sách); k 24 = Chi chi.
// Chắn = 2 identical cards. Cạ = 2 cards of the same rank, different suits. Ù = every card in a chắn
// or cạ, with at least 6 chắn.
var CHAN = (function () {
  var NUM = ["", "", "Nhị", "Tam", "Tứ", "Ngũ", "Lục", "Thất", "Bát", "Cửu"];
  var SUIT = ["Văn", "Vạn", "Sách"];
  var CHI = 24;
  var HAND = 19, MIN_CHAN = 6;
  function kind(c) { return c >> 2; }
  function rank(c) { var k = kind(c); return k === CHI ? 1 : 2 + (k % 8); }
  function suit(c) { var k = kind(c); return k === CHI ? 3 : (k / 8) | 0; }
  function label(c) { return kind(c) === CHI ? "Chi chi" : NUM[rank(c)] + " " + SUIT[suit(c)]; }
  function sortHand(h) { return h.slice().sort(function (a, b) { return rank(a) - rank(b) || suit(a) - suit(b) || a - b; }); }
  function deck() { var d = []; for (var i = 0; i < 100; i++) d.push(i); return CG.shuffle(d); }
  function isChan(a, b) { return kind(a) === kind(b); }
  function isCa(a, b) { return kind(a) !== CHI && kind(b) !== CHI && rank(a) === rank(b) && suit(a) !== suit(b); }
  function pairs(a, b) { return isChan(a, b) || isCa(a, b); }

  // Can these cards all be paired (chắn / cạ)? Returns the most chắn possible, or -1.
  function bestPairing(cards) {
    if (cards.length % 2) return -1;
    var cnt = {};
    cards.forEach(function (c) { var k = kind(c); cnt[k] = (cnt[k] || 0) + 1; });
    if ((cnt[CHI] || 0) % 2) return -1;
    var total = (cnt[CHI] || 0) / 2;
    for (var r = 0; r < 8; r++) {
      var a = cnt[r] || 0, b = cnt[8 + r] || 0, c = cnt[16 + r] || 0, best = -1;
      // try every number of chắn per suit; the leftovers must pair across suits (cạ)
      for (var x = 0; x * 2 <= a; x++) for (var y = 0; y * 2 <= b; y++) for (var z = 0; z * 2 <= c; z++) {
        var la = a - 2 * x, lb = b - 2 * y, lc = c - 2 * z, sum = la + lb + lc;
        if (sum % 2) continue;
        // three piles can be paired across each other iff the biggest is at most the sum of the others
        if (Math.max(la, lb, lc) * 2 > sum) continue;
        if (x + y + z > best) best = x + y + z;
      }
      if (best < 0) return -1;
      total += best;
    }
    return total;
  }
  function eatenChan(list) { return list.filter(function (p) { return isChan(p[0], p[1]); }).length; }
  // Ù: the hand (with the new card) pairs completely and there are enough chắn.
  function uCheck(hand, eaten) {
    var p = bestPairing(hand);
    if (p < 0) return false;
    return p + eatenChan(eaten) >= MIN_CHAN;
  }
  // A hand card that makes a chắn (preferred) or a cạ with c.
  function partner(hand, c) {
    var best = -1;
    hand.forEach(function (x) {
      if (isChan(x, c)) best = x;
      else if (best < 0 && isCa(x, c)) best = x;
    });
    return best;
  }

  // ---------------------------------------------------------------- game
  function newHand(seats, lastWinner) {
    var N = seats.length, d = deck(), dealer = lastWinner === undefined || lastWinner === null || lastWinner >= N ? 0 : lastWinner;
    var st = { n: N, hands: [], eaten: [], discards: [], deck: [], dealer: dealer, turn: dealer, phase: "discard", table: -1, tableBy: -1,
      tableFrom: "", moveNo: 0, done: false, thong: lastWinner };
    var p = 0;
    for (var k = 0; k < N; k++) {
      var seat = (dealer + k) % N, n = k === 0 ? HAND + 1 : HAND;
      st.hands[seat] = sortHand(d.slice(p, p + n));
      st.eaten[seat] = []; st.discards[seat] = [];
      p += n;
    }
    st.deck = d.slice(p);
    if (uCheck(st.hands[dealer], [])) st.u = { seat: dealer, how: "Thiên ù" };
    return st;
  }
  function nextSeat(st, s) { return (s + 1) % st.n; }
  function act(st, seat, a, seats) {
    if (st.done || st.u || st.draw) return { ok: false, err: "Ván đã xong" };
    if (seat !== st.turn) return { ok: false, err: "Chưa tới lượt" };
    var hand = st.hands[seat], name = seats[seat].name;
    if (st.phase === "take" || st.phase === "drawn") {
      var c = st.table;
      if (a.t === "eat") {
        var m = partner(hand, c);
        if (c < 0 || m < 0) return { ok: false, err: "Lá này không thành chắn hay cạ với bài của bạn" };
        // Ù on this card?
        var rest = hand.filter(function (x) { return x !== m; });
        var newEaten = st.eaten[seat].concat([[m, c]]);
        if (st.tableBy >= 0 && st.tableFrom === "discard") st.discards[st.tableBy].pop();
        st.hands[seat] = rest;
        st.eaten[seat] = newEaten;
        st.table = -1;
        st.moveNo++;
        if (uCheck(rest, newEaten)) {
          st.u = { seat: seat, how: st.phase === "drawn" ? "Ù chì (ăn lá tự bốc)" : "Ù" };
          return { ok: true, sound: "win", log: "🎉 " + name + " Ù!" };
        }
        if (!rest.length) { st.draw = true; return { ok: true, sound: "pass", log: name + " hết bài mà chưa đủ chắn · ván hoà" }; }
        st.phase = "discard";
        return { ok: true, sound: "capture", log: "🍽 " + name + " ăn " + (isChan(m, c) ? "chắn " : "cạ ") + label(c) };
      }
      if (a.t === "pass") {
        if (st.phase === "take") {
          // Draw a card from the pile; the player may eat it, or let it go to the next player.
          if (!st.deck.length) { st.draw = true; return { ok: true, sound: "pass", log: "Hết nọc · ván hoà" }; }
          if (st.table >= 0 && st.tableFrom === "discard") { /* stays in the discarder's pile */ }
          st.table = st.deck.pop(); st.tableBy = seat; st.tableFrom = "draw";
          st.phase = "drawn";
          st.moveNo++;
          return { ok: true, sound: "card" };
        }
        // Not eating the card I drew: it lies face up for the next player.
        st.discards[seat].push(st.table);
        st.tableFrom = "discard"; st.tableBy = seat;
        st.turn = nextSeat(st, seat); st.phase = "take";
        st.moveNo++;
        return { ok: true, sound: "pass" };
      }
      return { ok: false, err: "Ăn hoặc bốc bài" };
    }
    // discard
    if (a.t !== "discard") return { ok: false, err: "Chọn 1 lá để đánh" };
    var d = a.card;
    if (hand.indexOf(d) < 0) return { ok: false, err: "Bài không có trên tay" };
    st.hands[seat] = hand.filter(function (x) { return x !== d; });
    st.discards[seat].push(d);
    st.table = d; st.tableBy = seat; st.tableFrom = "discard";
    st.turn = nextSeat(st, seat); st.phase = "take";
    st.moveNo++;
    return { ok: true, sound: "play" };
  }
  function turn(st) { return st.done || st.u || st.draw ? -1 : st.turn; }

  function result(st, seats) {
    if (st.done) return null;
    var units = [], s;
    for (s = 0; s < st.n; s++) units.push(0);
    if (st.draw) return { winner: st.dealer, units: units, title: "🤝 Hết nọc, ván hoà", text: "Không ai ù." };
    if (!st.u) return null;
    var w = st.u.seat, cuoc = ["Xuông"], pts = 1;
    if (/Thiên/.test(st.u.how)) { cuoc = ["Thiên ù"]; pts += 3; }
    if (/chì/.test(st.u.how)) { cuoc.push("Chì"); pts += 1; }
    if (st.thong === w) { cuoc.push("Thông"); pts += 1; }
    var all = st.hands[w].slice();
    st.eaten[w].forEach(function (p) { all.push(p[0], p[1]); });
    var chanCount = bestPairing(st.hands[w]) + eatenChan(st.eaten[w]);
    if (chanCount >= 8) { cuoc.push(chanCount + " chắn"); pts += chanCount - 7; }
    if (all.every(function (c) { return kind(c) !== CHI; }) === false && all.filter(function (c) { return kind(c) === CHI; }).length >= 4) { cuoc.push("Bạch định chi"); pts += 2; }
    for (s = 0; s < st.n; s++) if (s !== w) { units[s] -= pts * 3; units[w] += pts * 3; }
    return { winner: w, units: units, title: "🎉 " + seats[w].name + " Ù!", text: "Cước: " + cuoc.join(", ") + " (" + pts + " điểm, mỗi người trả " + pts * 3 + " phần)" };
  }

  // ---------------------------------------------------------------- views
  function view(st, seat, seats) {
    var players = seats.map(function (p, x) {
      return { name: p.name, kind: p.kind === "ai" ? "ai" : "human", count: st.hands[x].length, tag: x === st.dealer ? "Cái" : "",
        shown: st.discards[x].slice(-6), eaten: [].concat.apply([], st.eaten[x]) };
    });
    var t = turn(st);
    return {
      players: players, hand: st.hands[seat], turn: t, phase: st.phase,
      table: st.table, tableBy: st.tableBy >= 0 ? seats[st.tableBy].name : "", tableFrom: st.tableFrom, deck: st.deck.length,
      canEat: t === seat && st.table >= 0 && (st.phase === "take" || st.phase === "drawn") && partner(st.hands[seat], st.table) >= 0,
      eatenMine: st.eaten[seat],
      reveal: st.u ? { seat: st.u.seat } : null,
    };
  }

  // ---------------------------------------------------------------- computer player
  // How useful a card is to keep: in a chắn > in a cạ > alone.
  function keepScore(hand, c) {
    var sc = 0;
    hand.forEach(function (x) {
      if (x === c) return;
      if (isChan(x, c)) sc += 10;
      else if (isCa(x, c)) sc += 3;
    });
    return sc;
  }
  function ai(st, seat) {
    var hand = st.hands[seat];
    if (st.phase === "take" || st.phase === "drawn") {
      var c = st.table, m = c >= 0 ? partner(hand, c) : -1;
      if (m >= 0) {
        var rest = hand.filter(function (x) { return x !== m; });
        if (uCheck(rest, st.eaten[seat].concat([[m, c]]))) return { t: "eat" };
        // Eat a chắn always; a cạ only if it does not break a chắn.
        if (isChan(m, c) || keepScore(hand, m) < 10) return { t: "eat" };
      }
      return { t: "pass" };
    }
    var best = hand[0], bs = 1e9;
    hand.forEach(function (c) {
      var sc = keepScore(hand, c) + (kind(c) === CHI ? 2 : 0);
      if (sc < bs) { bs = sc; best = c; }
    });
    return { t: "discard", card: best };
  }
  function hint(v) {
    if (v.phase !== "discard") return [];
    var a = ai({ hands: [v.hand], eaten: [[]], phase: "discard" }, 0);
    return [a.card];
  }
  // "Xếp bài": chắn first, then cạ, then single cards (que); -1 = gap.
  function orderHand(v) {
    var rest = sortHand(v.hand || []), out = [], i, j;
    var take = function (test) {
      var got = [];
      for (i = 0; i < rest.length; i++) for (j = i + 1; j < rest.length; j++) {
        if (rest[i] >= 0 && rest[j] >= 0 && test(rest[i], rest[j])) { got.push(rest[i], rest[j]); rest[i] = rest[j] = -1; break; }
      }
      rest = rest.filter(function (x) { return x >= 0; });
      return got;
    };
    var chan = take(isChan), ca = take(isCa);
    if (chan.length) out = out.concat(chan, [-1]);
    if (ca.length) out = out.concat(ca, [-1]);
    out = out.concat(rest);
    while (out.length && out[out.length - 1] < 0) out.pop();
    return out;
  }

  function cardEl(c, cls) {
    var k = kind(c), color = k === CHI ? "#b8860b" : ["#1b7a3a", "#c0201f", "#1f4fa8"][suit(c)];
    var top = k === CHI ? "Chi" : NUM[rank(c)], bottom = k === CHI ? "chi" : SUIT[suit(c)];
    return '<div class="card chan' + (cls ? " " + cls : "") + '" data-c="' + c + '" style="color:' + color + '"><b>' + top + "</b><i>" + bottom + "</i></div>";
  }

  return { newHand: newHand, act: act, turn: turn, result: result, view: view, ai: ai, hint: hint, orderHand: orderHand, cardEl: cardEl,
    label: label, bestPairing: bestPairing, uCheck: uCheck, partner: partner, isChan: isChan, isCa: isCa };
})();
if (typeof module !== "undefined") module.exports = CHAN;
