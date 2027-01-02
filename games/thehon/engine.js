/* Thẻ Hồn Việt – duel rules and the computer player. No drawing here: every action returns a list of
 * events (with a snapshot of the duel after each), which the screen plays as animations. ES5. */
var DUEL = (function () {
  "use strict";
  var C = THV.CARDS, ELEM = THV.ELEM;
  var LP0 = 8000, HAND = 5, ZONES = 5;

  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function card(id) { return C[id]; }
  function isMon(id) { return C[id] && C[id].kind === "m"; }

  // ------------------------------------------------------------------ new duel
  // deckA / deckB: arrays of card ids (40). Side 0 = the player.
  function create(deckA, deckB, opt) {
    opt = opt || {};
    var st = {
      turn: 1, act: 0, placed: false, attacked: false, over: false, winner: -1, why: "", field: 0,
      sides: [mkSide(deckA, opt.extraHand0 || 0), mkSide(deckB, 0)],
      stats: { fusions: 0, fusionFail: 0, faceDown: 0, magic: 0, kills: 0, defWins: 0, firstWinTurn: 0 },
      seen: {},
    };
    return st;
  }
  function mkSide(deck, extra) {
    return { lp: LP0, deck: shuffle(deck.slice()), hand: [], mz: [null, null, null, null, null], sz: [null, null, null, null, null], handMax: HAND + extra, used: 0 };
  }

  // ------------------------------------------------------------------ helpers
  function beats(a, b) { return !!(a && b && ELEM[a] && ELEM[a].beats === b); }
  function fieldBonus(st, type) {
    if (!st.field) return 0;
    var e = C[st.field].eff;
    if (e === "fTan" && (type === "tl" || type === "lt" || type === "cc")) return 500;
    if (e === "fHong" && (type === "rt" || type === "ym")) return 500;
    if (e === "fCoLoa" && (type === "cb" || type === "dt")) return 500;
    if (e === "fNua" && (type === "lt" || type === "dt")) return 400;
    if (e === "fVanXuan") return type === "cb" ? 500 : type === "bt" ? -300 : 0;
    if (e === "fDaTrach") return type === "rt" || type === "tl" ? 500 : type === "bt" ? -300 : 0;
    if (e === "fTrieu" && (type === "cb" || type === "rt")) return 400;
    if (e === "fDoiDo" && (type === "dt" || type === "rt")) return 500;
    if (e === "fVanMieu" && (type === "dt" || type === "ds")) return 400;
    if (e === "fNhuNguyet") return type === "cb" ? 500 : type === "bt" ? -300 : 0;
    if (e === "fDongA" && (type === "cb" || type === "dt")) return 400;
    if (e === "fChuongDuong") return type === "cb" || type === "dt" ? 400 : type === "bt" ? -400 : 0;
    if (e === "fVanDon") return type === "rt" || type === "cb" ? 400 : type === "bt" ? -400 : 0;
    if (e === "fBachDang16") return type === "cb" || type === "dt" ? 500 : type === "bt" ? -500 : 0;
    if (e === "fOLy") return type === "cb" || type === "dt" ? 400 : type === "ym" || type === "ds" ? -400 : 0;
    if (e === "fHongDuc") return type === "dt" || type === "ds" ? 400 : type === "ym" ? -300 : 0;
    if (e === "fHoanhSon") return type === "cb" || type === "dt" ? 400 : type === "ym" ? -400 : 0;
    if (e === "fTayDo") return type === "cb" || type === "dt" ? 400 : type === "bt" ? -300 : 0;
    if (e === "fLamSon") return type === "cb" || type === "lt" ? 400 : type === "bt" ? -400 : 0;
    if (e === "fChiLang") return type === "cb" || type === "dt" ? 500 : type === "bt" ? -500 : 0;
    if (e === "fQuocTuGiam") return type === "cb" || type === "dt" ? 400 : type === "ym" ? -400 : 0;
    if (e === "fHoaLu") return type === "dt" ? 500 : type === "lt" ? 300 : type === "bt" ? -300 : 0;
    return 0;
  }
  // a monster's numbers on the board right now (equips, rally, field)
  function atkOf(st, m) { return Math.max(0, C[m.id].atk + m.boost + fieldBonus(st, C[m.id].type)); }
  function defOf(st, m) { return Math.max(0, C[m.id].def + m.boostD + fieldBonus(st, C[m.id].type)); }
  function mkMon(id, pos, face, star) {
    return { id: id, pos: pos || "atk", face: face || "up", star: star || C[id].el[0], boost: 0, boostD: 0, att: false, posChanged: false, newTurn: true };
  }

  // ------------------------------------------------------------------ fusion
  function sel(s, id) {
    var c = C[id];
    if (!c || c.kind !== "m") return false;
    if (typeof s === "number") return s === id;
    if (s.indexOf("t:") === 0) return c.type === s.slice(2);
    if (s.indexOf("e:") === 0) return c.el[0] === s.slice(2) || c.el[1] === s.slice(2);
    return false;
  }
  // result id of fusing monster a with monster b, or 0 (fails)
  function fuseResult(a, b) {
    var best = 0, floor = Math.max(C[a].atk, C[b].atk);
    // special card + card first
    for (var i = 0; i < THV.FUSIONS.length; i++) {
      var f = THV.FUSIONS[i];
      if (!f.special) continue;
      if ((f.a === a && f.b === b) || (f.a === b && f.b === a)) return f.res[0];
    }
    var cands = [];
    THV.FUSIONS.forEach(function (f) {
      if (f.special) return;
      if ((sel(f.a, a) && sel(f.b, b)) || (sel(f.a, b) && sel(f.b, a))) f.res.forEach(function (r) { cands.push(r); });
    });
    cands.sort(function (x, y) { return C[x].atk - C[y].atk; });
    for (i = 0; i < cands.length; i++) if (C[cands[i]].atk > floor && cands[i] !== a && cands[i] !== b) { best = cands[i]; break; }
    return best;
  }
  function equipFits(eqId, monId) {
    var e = C[eqId];
    return !e.only || e.only.indexOf(C[monId].type) >= 0;
  }
  // how many more equips a monster can take
  function eqRoom(m) { return (m.eqs || (m.eq ? [m.eq] : [])).length < THV.eqMax(m.id); }
  // Fold a chain of cards. start: an existing monster object (on the field) or null.
  // Returns { mon: monster object or null, rest: last non-monster card id or 0, steps: [...] }
  function foldChain(st, start, ids) {
    var cur = start ? clone(start) : null, curCard = 0, steps = [];
    ids.forEach(function (id) {
      var c = C[id];
      if (c.kind === "m") {
        if (cur) {
          var r = fuseResult(cur.id, id);
          if (r) { steps.push({ k: "fuse", a: cur.id, b: id, res: r }); cur = mkMon(r, "atk", "up"); cur.fused = true; }
          else { steps.push({ k: "fail", a: cur.id, b: id }); cur = mkMon(id, "atk", "up"); }
        } else if (curCard) { steps.push({ k: "replace", a: curCard, b: id }); cur = mkMon(id, "atk", "up"); curCard = 0; }
        else cur = mkMon(id, "atk", "up");
      } else if (c.kind === "equip") {
        if (cur && equipFits(id, cur.id) && eqRoom(cur)) { cur.boost += c.eff; cur.boostD += c.eff; cur.eq = id; cur.eqs = (cur.eqs || []).concat([id]); steps.push({ k: "equip", a: cur.id, b: id }); }
        else if (cur) steps.push({ k: "equipFail", a: cur.id, b: id });
        else { curCard = id; }
      } else {
        if (cur) { steps.push({ k: "replace", a: cur.id, b: id }); cur = null; }
        curCard = id;
      }
    });
    return { mon: cur, rest: cur ? 0 : curCard, steps: steps };
  }

  // ------------------------------------------------------------------ turn flow
  function draw(st, side, ev) {
    var s = st.sides[side], got = [];
    while (s.hand.length < s.handMax) {
      if (!s.deck.length) { end(st, 1 - side, "Hết bài để rút", ev); return; }
      var id = s.deck.pop(); s.hand.push(id); got.push(id);
      if (side === 0) st.seen[id] = 1;
    }
    s.handMax = HAND;
    if (got.length) ev.push({ t: "draw", side: side, n: got.length, snap: clone(st) });
  }
  function startTurn(st) {
    var ev = [];
    st.placed = false; st.attacked = false; st.stopAttacks = false;
    if (st.noAtk === st.act) { st.stopAttacks = true; st.noAtk = -1; } // Nam Quốc Sơn Hà: this side may not attack this turn
    st.sides[st.act].mz.forEach(function (m) { if (m) { m.att = false; m.posChanged = false; m.newTurn = false; } });
    ev.push({ t: "turn", side: st.act, snap: clone(st) });
    draw(st, st.act, ev);
    return ev;
  }
  function endTurn(st) {
    if (st.over) return [];
    st.act = 1 - st.act;
    if (st.act === 0) st.turn++;
    return startTurn(st);
  }
  function end(st, winner, why, ev) {
    if (st.over) return;
    st.over = true; st.winner = winner; st.why = why;
    if (winner === 0 && !st.stats.firstWinTurn) st.stats.firstWinTurn = st.turn;
    ev.push({ t: "end", winner: winner, why: why, snap: clone(st) });
  }
  function hurt(st, side, n, ev, src) {
    if (n <= 0) return;
    var s = st.sides[side];
    s.lp = Math.max(0, s.lp - n);
    ev.push({ t: "lp", side: side, n: -n, src: src || "", snap: clone(st) });
    if (s.lp <= 0) end(st, 1 - side, "Hết máu", ev);
  }
  function heal(st, side, n, ev) {
    st.sides[side].lp += n;
    ev.push({ t: "lp", side: side, n: n, snap: clone(st) });
  }

  // ------------------------------------------------------------------ placing (one per turn)
  // handIdx: indexes into the hand, in order. zone: monster zone 0..4 (may hold own monster to fuse onto) or -1.
  // pos/face/star: for the monster that lands. target: zone of own monster for a lone equip.
  function place(st, side, handIdx, zone, pos, face, star, target) {
    var ev = [], s = st.sides[side], o = st.sides[1 - side];
    if (st.over || st.placed || st.attacked || st.act !== side || !handIdx.length) return ev;
    var ids = handIdx.map(function (i) { return s.hand[i]; });
    if (ids.some(function (x) { return x === undefined; })) return ev;
    // take the cards out of the hand
    handIdx.slice().sort(function (a, b) { return b - a; }).forEach(function (i) { s.hand.splice(i, 1); });
    s.used += ids.length;
    st.placed = true;
    // a lone equip goes onto a monster already on the field
    if (ids.length === 1 && C[ids[0]].kind === "equip") {
      var tm = s.mz[target];
      if (tm && equipFits(ids[0], tm.id) && eqRoom(tm)) {
        tm.boost += C[ids[0]].eff; tm.boostD += C[ids[0]].eff; tm.eq = ids[0]; tm.eqs = (tm.eqs || []).concat([ids[0]]);
        if (side === 0) st.stats.magic++;
        ev.push({ t: "equip", side: side, zone: target, id: ids[0], snap: clone(st) });
      } else ev.push({ t: "fizzle", side: side, id: ids[0], snap: clone(st) });
      return ev;
    }
    var start = zone >= 0 ? s.mz[zone] : null;
    var res = foldChain(st, start, ids);
    if (res.steps.length || (start && res.mon)) ev.push({ t: "chain", side: side, steps: res.steps, zone: zone, snap: clone(st) });
    res.steps.forEach(function (stp) {
      if (side !== 0) return;
      if (stp.k === "fuse") { st.stats.fusions++; st.found = st.found || []; st.found.push([stp.a, stp.b, stp.res]); st.seen[stp.res] = 1; }
      if (stp.k === "fail") st.stats.fusionFail++;
      if (stp.k === "equip") st.stats.magic++;
    });
    if (res.mon) {
      var m = res.mon;
      if (zone < 0) zone = s.mz.indexOf(null);
      if (zone < 0) zone = 0;
      var fused = !!m.fused || (start && res.steps.length);
      m.pos = pos || "atk";
      m.face = fused ? "up" : (face || "up");
      m.star = star && C[m.id].el.indexOf(star) >= 0 ? star : C[m.id].el[0];
      m.newTurn = true; m.att = false;
      if (m.face === "down") { m.pos = "def"; if (side === 0) st.stats.faceDown++; }
      s.mz[zone] = m;
      if (side === 0 && m.face === "up") st.seen[m.id] = 1;
      ev.push({ t: "summon", side: side, zone: zone, id: m.id, fused: fused, snap: clone(st) });
    } else if (res.rest) {
      if (start && zone >= 0) s.mz[zone] = null; // the monster was used up in a failed chain
      useCard(st, side, res.rest, ev);
    }
    return ev;
  }
  function useCard(st, side, id, ev) {
    var c = C[id], s = st.sides[side], o = st.sides[1 - side];
    if (side === 0) st.stats.magic++;
    if (c.kind === "trap") {
      var z = s.sz.indexOf(null);
      if (z < 0) z = 0;
      s.sz[z] = { id: id };
      ev.push({ t: "setTrap", side: side, zone: z, snap: clone(st) });
      return;
    }
    if (c.kind === "equip") { ev.push({ t: "fizzle", side: side, id: id, snap: clone(st) }); return; }
    ev.push({ t: "spell", side: side, id: id, snap: clone(st) });
    switch (c.eff) {
      case "heal1000": heal(st, side, 1000, ev); break;
      case "heal2000": heal(st, side, 2000, ev); break;
      case "heal2500": heal(st, side, 2500, ev); break;
      case "roar": // every attacking enemy monster drops into defence
        o.mz.forEach(function (m, i) { if (m && m.face === "up" && m.pos === "atk") { m.pos = "def"; ev.push({ t: "pos", side: 1 - side, zone: i, snap: clone(st) }); } });
        break;
      case "drum500":
        s.mz.forEach(function (m) { if (m) m.boost += 500; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "burn500": hurt(st, 1 - side, 500, ev, "spell"); break;
      case "burn1000": hurt(st, 1 - side, 1000, ev, "spell"); break;
      case "flood":
        o.mz.forEach(function (m, i) { if (m && defOf(st, m) < 1500) { o.mz[i] = null; ev.push({ t: "destroy", side: 1 - side, zone: i, id: m.id, snap: clone(st) }); } });
        break;
      case "rally":
        s.mz.forEach(function (m) { if (m && (C[m.id].type === "cb" || C[m.id].type === "dt")) m.boost += 500; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "wind":
        o.sz.forEach(function (x, i) { if (x) { o.sz[i] = null; ev.push({ t: "destroyST", side: 1 - side, zone: i, snap: clone(st) }); } });
        break;
      case "volley": // the weakest enemy monster falls
        var wz = -1, wa = 1e9;
        o.mz.forEach(function (m, i) { if (m && atkOf(st, m) < wa) { wa = atkOf(st, m); wz = i; } });
        if (wz >= 0) { var wm = o.mz[wz]; o.mz[wz] = null; ev.push({ t: "destroy", side: 1 - side, zone: wz, id: wm.id, snap: clone(st) }); }
        break;
      case "drum300":
        s.mz.forEach(function (m) { if (m) m.boost += 300; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "ebb": // the tide runs out: every enemy monster weakens
        o.mz.forEach(function (m) { if (m) { m.boost -= 500; m.boostD -= 500; } });
        ev.push({ t: "buff", side: 1 - side, snap: clone(st) });
        break;
      case "reed":
        s.mz.forEach(function (m) { if (m && C[m.id].type === "cb") m.boost += 600; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "unite":
        s.mz.forEach(function (m) { if (m) { m.boost += 500; m.boostD += 500; } });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        heal(st, side, 1000, ev);
        break;
      case "longmach":
        s.mz.forEach(function (m) { if (m && (C[m.id].type === "rt" || C[m.id].type === "tl")) m.boost += 700; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "puppet":
        s.mz.forEach(function (m) { if (m && (C[m.id].type === "cb" || C[m.id].type === "rt")) m.boost += 400; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "thudo":
        s.mz.forEach(function (m) { if (m && C[m.id].type === "dt") { m.boost += 800; m.boostD += 800; } });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "counter":
        o.mz.forEach(function (m) { if (m && C[m.id].type === "bt") m.boost -= 700; });
        ev.push({ t: "buff", side: 1 - side, snap: clone(st) });
        break;
      case "tower":
        s.mz.forEach(function (m) { if (m) m.boostD += 600; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        heal(st, side, 500, ev);
        break;
      case "unseal": case "strike":
        o.sz.forEach(function (x, i) { if (x && C[x.id].kind === "trap") { o.sz[i] = null; ev.push({ t: "destroyST", side: 1 - side, zone: i, snap: clone(st) }); } });
        if (c.eff === "unseal") heal(st, side, 500, ev); else hurt(st, 1 - side, 800, ev, "spell");
        break;
      case "bag": // the two weakest enemy monsters with 1500 attack or less go into the bag
        for (var bi = 0; bi < 2; bi++) {
          var bz = -1, ba2 = 1e9;
          o.mz.forEach(function (m, i) { if (m && atkOf(st, m) <= 1500 && atkOf(st, m) < ba2) { ba2 = atkOf(st, m); bz = i; } });
          if (bz < 0) break;
          var bm = o.mz[bz]; o.mz[bz] = null; ev.push({ t: "destroy", side: 1 - side, zone: bz, id: bm.id, snap: clone(st) });
        }
        break;
      case "nqsh": // the enemy may not attack on its next turn; own monsters +300
        st.noAtk = 1 - side;
        s.mz.forEach(function (m) { if (m) m.boost += 300; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "hich": // the proclamation: every monster +500 attack, one face-down enemy trap breaks
        s.mz.forEach(function (m) { if (m) m.boost += 500; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        for (var hi = 0; hi < o.sz.length; hi++) { var hx = o.sz[hi]; if (hx && C[hx.id].kind === "trap") { o.sz[hi] = null; ev.push({ t: "destroyST", side: 1 - side, zone: hi, snap: clone(st) }); break; } }
        break;
      case "dienhong":
        s.mz.forEach(function (m) { if (m) m.boostD += 500; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        heal(st, side, 800, ev);
        break;
      case "tattoo":
        s.mz.forEach(function (m) { if (m && C[m.id].type === "cb") m.boost += 500; });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "quy":
        s.mz.forEach(function (m) { if (m) { if (C[m.id].type === "dt") m.boost += 600; m.boostD += 600; } });
        ev.push({ t: "buff", side: side, snap: clone(st) });
        break;
      case "hamtu":
        o.mz.forEach(function (m) { if (m && C[m.id].type === "bt") { m.boost -= 600; m.boostD -= 600; } });
        ev.push({ t: "buff", side: 1 - side, snap: clone(st) });
        break;
      case "fTan": case "fHong": case "fCoLoa": case "fNua": case "fVanXuan": case "fDaTrach": case "fTrieu": case "fHoaLu": case "fDoiDo": case "fVanMieu": case "fNhuNguyet": case "fDongA": case "fChuongDuong": case "fVanDon": case "fBachDang16": case "fOLy": case "fQuocTuGiam": case "fTayDo": case "fLamSon": case "fChiLang": case "fHongDuc": case "fHoanhSon":
        st.field = id; ev.push({ t: "field", id: id, snap: clone(st) });
        break;
    }
  }

  // ------------------------------------------------------------------ position change
  function flip(st, side, zone) {
    var m = st.sides[side].mz[zone], ev = [];
    if (!m || st.act !== side || m.att || m.posChanged || st.over) return ev;
    if (m.face === "down") { m.face = "up"; m.pos = "atk"; if (side === 0) st.seen[m.id] = 1; }
    else m.pos = m.pos === "atk" ? "def" : "atk";
    m.posChanged = true;
    ev.push({ t: "pos", side: side, zone: zone, snap: clone(st) });
    return ev;
  }

  // the element of a monster that has just landed (a fusion result is chosen after it shows)
  function setStar(st, side, zone, e) {
    var m = st.sides[side].mz[zone];
    if (!m || !m.newTurn || st.act !== side || C[m.id].el.indexOf(e) < 0) return false;
    m.star = e;
    return true;
  }
  // ------------------------------------------------------------------ battle
  function canAttack(st, side, zone) {
    var m = st.sides[side].mz[zone];
    return !!(m && !st.over && st.act === side && !m.att && m.pos === "atk" && m.face === "up" && !(st.turn === 1 && side === 0) && !st.stopAttacks);
  }
  // target: enemy zone, or -1 for a direct hit (only when the enemy has no monster)
  function attack(st, side, zone, target) {
    var ev = [];
    if (!canAttack(st, side, zone)) return ev;
    var s = st.sides[side], o = st.sides[1 - side], a = s.mz[zone];
    var foes = o.mz.some(function (x) { return x; });
    if (target < 0 && foes) return ev;
    if (target >= 0 && !o.mz[target]) return ev;
    a.att = true; st.attacked = true;
    ev.push({ t: "attack", side: side, zone: zone, target: target, snap: clone(st) });
    // the defender's traps
    for (var i = 0; i < ZONES; i++) {
      var tr = o.sz[i];
      if (!tr) continue;
      var eff = C[tr.id].eff, aa = atkOf(st, a), hit = false;
      if (eff === "ambush" && aa >= 2000) hit = "destroy";
      else if (eff === "stakes" && (C[a.id].type === "rt" || C[a.id].type === "bt")) hit = "destroy";
      else if (eff === "spikes" && aa <= 1500) hit = "destroy";
      else if (eff === "rocks" && aa <= 2000) hit = "destroy";
      else if (eff === "swamp" && aa <= 2500) hit = "destroy";
      else if (eff === "bachdang") hit = C[a.id].type === "bt" ? "destroy2" : "destroy";
      else if (eff === "feign" && C[a.id].type === "bt") hit = "destroy";
      else if (eff === "bridge" && C[a.id].type === "bt" && aa <= 2500) hit = "destroy";
      else if (eff === "wall") hit = "wall";
      else if (eff === "bell") hit = "bell";
      else if (eff === "retreat") hit = "retreat";
      else if (eff === "turn") hit = "turn";
      else if (eff === "mask") hit = "mask";
      else if (eff === "web") hit = "web";
      if (!hit) continue;
      o.sz[i] = null;
      if (1 - side === 0) st.stats.magic++;
      ev.push({ t: "trap", side: 1 - side, zone: i, id: tr.id, snap: clone(st) });
      if (hit === "destroy2") { // the stakes catch the attacker and the weakest ship behind it
        s.mz[zone] = null; ev.push({ t: "destroy", side: side, zone: zone, id: a.id, snap: clone(st) });
        var wz2 = -1, wa3 = 1e9;
        s.mz.forEach(function (m, k) { if (m && atkOf(st, m) < wa3) { wa3 = atkOf(st, m); wz2 = k; } });
        if (wz2 >= 0) { var w2 = s.mz[wz2]; s.mz[wz2] = null; ev.push({ t: "destroy", side: side, zone: wz2, id: w2.id, snap: clone(st) }); }
        return ev;
      }
      if (hit === "destroy") { s.mz[zone] = null; ev.push({ t: "destroy", side: side, zone: zone, id: a.id, snap: clone(st) }); return ev; }
      if (hit === "wall") { a.boost -= 500; ev.push({ t: "buff", side: side, snap: clone(st) }); ev.push({ t: "blocked", side: side, zone: zone, snap: clone(st) }); return ev; }
      if (hit === "retreat") { ev.push({ t: "blocked", side: side, zone: zone, snap: clone(st) }); heal(st, 1 - side, 500, ev); return ev; }
      if (hit === "bell") { // the bell rings: the attack stops and every attacker's monster drops into defence
        s.mz.forEach(function (m, k) { if (m && m.face === "up" && m.pos === "atk") { m.pos = "def"; ev.push({ t: "pos", side: side, zone: k, snap: clone(st) }); } });
        ev.push({ t: "blocked", side: side, zone: zone, snap: clone(st) }); return ev;
      }
      if (hit === "mask") { st.stopAttacks = true; ev.push({ t: "blocked", side: side, zone: zone, snap: clone(st) }); return ev; }
      if (hit === "turn") { a.pos = "def"; ev.push({ t: "pos", side: side, zone: zone, snap: clone(st) }); ev.push({ t: "blocked", side: side, zone: zone, snap: clone(st) }); return ev; }
      if (hit === "web") { a.boost -= 700; ev.push({ t: "buff", side: side, snap: clone(st) }); }
      break;
    }
    if (target < 0) { hurt(st, 1 - side, atkOf(st, a), ev, "direct"); if (side === 0) st.stats.kills += 0; return ev; }
    var d = o.mz[target];
    if (d.face === "down") { d.face = "up"; if (1 - side === 1) st.seen[d.id] = 1; ev.push({ t: "reveal", side: 1 - side, zone: target, snap: clone(st) }); }
    var A = atkOf(st, a), D = d.pos === "atk" ? atkOf(st, d) : defOf(st, d);
    var aWin = beats(a.star, d.star), dWin = beats(d.star, a.star);
    if (aWin) A += 500;
    if (dWin) D += 500;
    ev.push({ t: "clash", side: side, zone: zone, target: target, A: A, D: D, aStar: aWin, dStar: dWin, dpos: d.pos, snap: clone(st) });
    if (d.pos === "atk") {
      if (A > D) { o.mz[target] = null; ev.push({ t: "destroy", side: 1 - side, zone: target, id: d.id, snap: clone(st) }); if (side === 0) st.stats.kills++; hurt(st, 1 - side, A - D, ev, "battle"); }
      else if (A < D) { s.mz[zone] = null; ev.push({ t: "destroy", side: side, zone: zone, id: a.id, snap: clone(st) }); if (side === 1) st.stats.defWins++; hurt(st, side, D - A, ev, "battle"); }
      else { o.mz[target] = null; s.mz[zone] = null; ev.push({ t: "destroy", side: 1 - side, zone: target, id: d.id, snap: clone(st) }); ev.push({ t: "destroy", side: side, zone: zone, id: a.id, snap: clone(st) }); }
    } else {
      if (A > D) { o.mz[target] = null; ev.push({ t: "destroy", side: 1 - side, zone: target, id: d.id, snap: clone(st) }); if (side === 0) st.stats.kills++; }
      else if (A < D) { if (side === 1) st.stats.defWins++; hurt(st, side, D - A, ev, "bounce"); ev.push({ t: "bounce", side: side, zone: zone, snap: clone(st) }); }
      else ev.push({ t: "bounce", side: side, zone: zone, snap: clone(st) });
    }
    return ev;
  }

  // ------------------------------------------------------------------ computer player
  // Returns a plan: { place: [handIdx...], zone, pos, face, star, target } or null, then attacks are decided turn by turn.
  function threat(st, side) {
    // the strongest face-up monster the other side shows (and its star)
    var o = st.sides[1 - side], best = null, ba = -1;
    o.mz.forEach(function (m) { if (m && m.face === "up") { var a = m.pos === "atk" ? atkOf(st, m) : defOf(st, m); if (a > ba) { ba = a; best = m; } } });
    return best;
  }
  function pickStar(st, side, id) {
    var t = threat(st, side), el = C[id].el;
    if (t) {
      if (beats(el[0], t.star)) return el[0];
      if (beats(el[1], t.star)) return el[1];
      // avoid being beaten
      if (beats(t.star, el[0]) && !beats(t.star, el[1])) return el[1];
    }
    return el[0];
  }
  function planPlace(st, side, level) {
    var s = st.sides[side], o = st.sides[1 - side], hand = s.hand, best = null, bv = -1, i, j;
    var free = s.mz.indexOf(null);
    var oMax = 0;
    o.mz.forEach(function (m) { if (m) oMax = Math.max(oMax, m.face === "up" ? (m.pos === "atk" ? atkOf(st, m) : defOf(st, m)) : 1200); });
    function consider(idx, zone, start) {
      var ids = idx.map(function (k) { return hand[k]; });
      var r = foldChain(st, start, ids);
      if (!r.mon) return;
      var v = C[r.mon.id].atk + r.mon.boost;
      if (start) v -= 0; // fusing onto the field costs the old monster: value only if it beats it clearly
      if (start && v <= C[start.id].atk + start.boost + 100) return;
      if (v > bv) { bv = v; best = { place: idx, zone: zone, mon: r.mon }; }
    }
    // single monsters
    for (i = 0; i < hand.length; i++) if (isMon(hand[i]) && free >= 0) consider([i], free, null);
    // fusions of two (and three for the sharp ones)
    if (level >= 1 || Math.random() < 0.4) {
      for (i = 0; i < hand.length; i++) for (j = 0; j < hand.length; j++) {
        if (i === j || !isMon(hand[i])) continue;
        if (free >= 0) consider([i, j], free, null);
        if (level >= 2) for (var k = 0; k < hand.length; k++) if (k !== i && k !== j && free >= 0) consider([i, j, k], free, null);
      }
      // onto own monsters already on the field
      s.mz.forEach(function (m, z) { if (!m) return; for (i = 0; i < hand.length; i++) consider([i], z, m); });
    }
    // magic worth more than a weak monster?
    var magic = null;
    for (i = 0; i < hand.length; i++) {
      var c = C[hand[i]];
      if (c.kind === "m") continue;
      var mv = 0;
      if (c.eff === "heal1000" && s.lp < 4000) mv = 1500;
      if (c.eff === "heal2000" && s.lp < 5000) mv = 2200;
      if (c.eff === "heal2500" && s.lp < 5000) mv = 2600;
      if (c.eff === "roar") { var nro = 0; o.mz.forEach(function (m) { if (m && m.face === "up" && m.pos === "atk") nro++; }); mv = nro * 800; }
      if (c.eff === "drum500") { var nd5 = 0; s.mz.forEach(function (m) { if (m) nd5++; }); mv = nd5 * 650; }
      if (c.eff === "burn500") mv = o.lp <= 500 ? 9999 : 700;
      if (c.eff === "burn1000") mv = o.lp <= 1000 ? 9999 : 1200;
      if (c.eff === "flood") { var n = 0; o.mz.forEach(function (m) { if (m && defOf(st, m) < 1500) n++; }); mv = n * 900; }
      if (c.eff === "rally") { var nr = 0; s.mz.forEach(function (m) { if (m && (C[m.id].type === "cb" || C[m.id].type === "dt")) nr++; }); mv = nr * 700; }
      if (c.eff === "volley") { var wa2 = -1; o.mz.forEach(function (m) { if (m) { var x = m.face === "up" ? atkOf(st, m) : 1000; if (wa2 < 0 || x < wa2) wa2 = x; } }); mv = wa2 < 0 ? 0 : 600 + wa2 / 2; }
      if (c.eff === "ebb") { var ne = 0; o.mz.forEach(function (m) { if (m) ne++; }); mv = ne * 600; }
      if (c.eff === "reed") { var nre = 0; s.mz.forEach(function (m) { if (m && C[m.id].type === "cb") nre++; }); mv = nre * 750; }
      if (c.eff === "unite") { var nu = 0; s.mz.forEach(function (m) { if (m) nu++; }); mv = nu * 650 + (s.lp < 5000 ? 900 : 300); }
      if (c.eff === "longmach") { var nl = 0; s.mz.forEach(function (m) { if (m && (C[m.id].type === "rt" || C[m.id].type === "tl")) nl++; }); mv = nl * 850; }
      if (c.eff === "puppet") { var np = 0; s.mz.forEach(function (m) { if (m && (C[m.id].type === "cb" || C[m.id].type === "rt")) np++; }); mv = np * 500; }
      if (c.eff === "thudo") { var nt = 0; s.mz.forEach(function (m) { if (m && C[m.id].type === "dt") nt++; }); mv = nt * 1000; }
      if (c.eff === "counter") { var nc = 0; o.mz.forEach(function (m) { if (m && C[m.id].type === "bt") nc++; }); mv = nc * 850; }
      if (c.eff === "tower") { var ntw = 0; s.mz.forEach(function (m) { if (m) ntw++; }); mv = ntw * 300 + (s.lp < 4000 ? 700 : 200); }
      if (c.eff === "unseal" || c.eff === "strike") { var nu2 = 0; o.sz.forEach(function (x) { if (x && C[x.id].kind === "trap") nu2++; }); mv = nu2 * 800 + (c.eff === "strike" ? 800 : 300); }
      if (c.eff === "hich") { var nh = 0, nht = 0; s.mz.forEach(function (m) { if (m) nh++; }); o.sz.forEach(function (x) { if (x && C[x.id].kind === "trap") nht = 1; }); mv = nh * 650 + nht * 600; }
      if (c.eff === "dienhong") { var ndh = 0; s.mz.forEach(function (m) { if (m) ndh++; }); mv = ndh * 300 + (s.lp < 4000 ? 1000 : 300); }
      if (c.eff === "tattoo") { var ntt = 0; s.mz.forEach(function (m) { if (m && C[m.id].type === "cb") ntt++; }); mv = ntt * 650; }
      if (c.eff === "quy") { var nqd = 0, nqa = 0; s.mz.forEach(function (m) { if (m) { nqa++; if (C[m.id].type === "dt") nqd++; } }); mv = nqd * 800 + nqa * 300; }
      if (c.eff === "hamtu") { var nht2 = 0; o.mz.forEach(function (m) { if (m && C[m.id].type === "bt") nht2++; }); mv = nht2 * 900; }
      if (c.eff === "bag") { var nb = 0; o.mz.forEach(function (m) { if (m && atkOf(st, m) <= 1500) nb++; }); mv = Math.min(2, nb) * 1100; }
      if (c.eff === "nqsh") { var nq = 0, nf = 0; o.mz.forEach(function (m) { if (m && m.pos === "atk") nq++; }); s.mz.forEach(function (m) { if (m) nf++; }); mv = nq * 700 + nf * 300; }
      if (c.eff === "drum300") { var nd = 0; s.mz.forEach(function (m) { if (m) nd++; }); mv = nd * 400; }
      if (c.eff === "wind") { var nw = 0; o.sz.forEach(function (x) { if (x) nw++; }); mv = nw * 800; }
      if (c.kind === "field" && st.field !== c.id) { var nf = 0; s.mz.forEach(function (m) { if (m && fieldBonus({ field: c.id }, C[m.id].type)) nf++; }); o.mz.forEach(function (m) { if (m && fieldBonus({ field: c.id }, C[m.id].type)) nf--; }); mv = nf * 700; }
      if (c.kind === "trap" && s.sz.indexOf(null) >= 0) mv = 600 + (level ? 200 : 0);
      if (c.kind === "equip") {
        var bz = -1, ba = -1;
        s.mz.forEach(function (m, z) { if (m && equipFits(c.id, m.id) && eqRoom(m) && atkOf(st, m) > ba) { ba = atkOf(st, m); bz = z; } });
        if (bz >= 0) { mv = c.eff * 2 + (ba + c.eff > oMax && ba <= oMax ? 1000 : 0); if (!magic || mv > magic.v) magic = { v: mv, place: [i], target: bz, zone: -1 }; continue; }
      }
      if (mv > 0 && (!magic || mv > magic.v)) magic = { v: mv, place: [i], zone: -1 };
    }
    if (level === 0 && Math.random() < 0.25) magic = null;
    var monV = best ? bv : -1;
    // a monster that can't win a fight is still useful as a wall; magic wins when it is worth more
    if (magic && (!best || magic.v > monV * 0.9 || (bv < oMax && magic.v > 500))) return magic;
    if (!best) return null;
    var id = best.mon.id, mAtk = bv;
    var strong = mAtk > oMax || !o.mz.some(function (m) { return m; });
    var plan = { place: best.place, zone: best.zone, star: pickStar(st, side, id) };
    if (strong || best.place.length > 1 || best.mon.fused) { plan.pos = "atk"; plan.face = "up"; }
    else { plan.pos = "def"; plan.face = level === 0 && Math.random() < 0.5 ? "up" : "down"; }
    return plan;
  }
  // the next attack to make, or null: { zone, target }
  function planAttack(st, side, level) {
    var s = st.sides[side], o = st.sides[1 - side], best = null, bv = 0;
    var foes = o.mz.some(function (x) { return x; });
    s.mz.forEach(function (m, z) {
      if (!canAttack(st, side, z)) return;
      var A = atkOf(st, m);
      if (!foes) { if (A > bv) { bv = A + 10000; best = { zone: z, target: -1 }; } return; }
      o.mz.forEach(function (d, t) {
        if (!d) return;
        var Aa = A + (beats(m.star, d.star) && d.face === "up" ? 500 : 0), v = 0;
        if (d.face === "down") { if (A >= (level >= 2 ? 1600 : 1300)) v = 300 + A / 10; }
        else {
          var Dd = (d.pos === "atk" ? atkOf(st, d) : defOf(st, d)) + (beats(d.star, m.star) ? 500 : 0);
          if (Aa > Dd) v = 1000 + (d.pos === "atk" ? Aa - Dd : 0) + C[d.id].atk / 4;
          else if (level === 0 && Math.random() < 0.15) v = 50; // a careless attack now and then
        }
        if (v > bv) { bv = v; best = { zone: z, target: t }; }
      });
    });
    return best;
  }
  // defenders strong enough to win a fight stand up and attack (one change per turn)
  function planRaise(st, side, level) {
    var s = st.sides[side], o = st.sides[1 - side], oMax = 0, out = [];
    if (!level || (st.turn === 1 && side === 0)) return out;
    o.mz.forEach(function (m) { if (m) oMax = Math.max(oMax, m.face === "up" ? (m.pos === "atk" ? atkOf(st, m) : defOf(st, m)) : 1300); });
    s.mz.forEach(function (m, z) { if (m && m.pos === "def" && !m.posChanged && !m.att && atkOf(st, m) >= 1000 && atkOf(st, m) > oMax + 100) out.push(z); });
    return out;
  }
  // weak attackers hide in defence
  function planGuard(st, side) {
    var s = st.sides[side], o = st.sides[1 - side], oMax = 0, out = [];
    o.mz.forEach(function (m) { if (m && m.face === "up" && m.pos === "atk") oMax = Math.max(oMax, atkOf(st, m)); });
    s.mz.forEach(function (m, z) { if (m && m.pos === "atk" && !m.att && !m.posChanged && atkOf(st, m) + 300 < oMax && defOf(st, m) > atkOf(st, m)) out.push(z); });
    return out;
  }

  // ------------------------------------------------------------------ scoring (rank decides the drop table)
  function turnBonus(t) { return t <= 6 ? 28 - 3 * Math.max(2, t) : t === 7 ? 8 : t === 8 ? 6 : t <= 12 ? 3 : t > 28 ? -12 : 0; }
  function score(st) {
    var s = st.sides[0], x = st.stats, pow = 0, tec = 0, t = st.stats.firstWinTurn || st.turn;
    // the fewer turns it takes to win, the bigger the Công bonus: turn 2 +22, 3 +19, 4 +16, 5 +13, 6 +10, 7 +8, 8 +6, 9–12 +3
    pow += turnBonus(t);
    if (s.lp > 7000) pow += 6; else if (s.lp < 1000) pow -= 7;
    if (x.kills >= 2) pow += 4;
    // every successful fusion adds to both Công and Mưu; a fusion that fails takes from both
    pow += x.fusions * 2 - x.fusionFail * 2;
    tec += x.defWins * 2 + x.faceDown * 1 + x.fusions * 4 + x.magic * 2 - x.fusionFail * 2;
    if (s.deck.length < 8) tec -= 5;
    var pts = 50 + pow + tec;
    var rank = pts >= 90 ? "S" : pts >= 80 ? "A" : pts >= 70 ? "B" : pts >= 60 ? "C" : "D";
    return { pts: pts, rank: rank, style: pow >= tec ? "pow" : "tec", pow: pow, tec: tec, fus: x.fusions, fail: x.fusionFail, turns: t, tb: turnBonus(t) };
  }

  return {
    LP0: LP0, create: create, startTurn: startTurn, endTurn: endTurn, place: place, flip: flip, attack: attack, canAttack: canAttack,
    eqRoom: eqRoom, atkOf: atkOf, defOf: defOf, beats: beats, fuseResult: fuseResult, foldChain: foldChain, equipFits: equipFits,
    setStar: setStar, planPlace: planPlace, planAttack: planAttack, planGuard: planGuard, planRaise: planRaise, pickStar: pickStar, score: score, clone: clone, shuffle: shuffle,
  };
})();
