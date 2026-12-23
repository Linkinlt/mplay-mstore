/* Thú Vương Ký — the painted pictures (Gemini art): loading them, and which picture belongs to which unit.
 * Anything not loaded yet (or missing) falls back to the old drawn-in-code art. */
var PIX = (function () {
  "use strict";
  var C = {};
  function src(n) { return "img/" + n + (/^(bg_|t_)/.test(n) ? ".jpg" : ".webp"); }
  function img(n) {
    if (!n) return null;
    var e = C[n];
    if (!e) { e = C[n] = new Image(); e.onerror = function () { e.bad = 1; }; e.src = src(n); }
    return e.complete && e.naturalWidth && !e.bad ? e : null;
  }
  var HUMAN = { hero: 1, priest: 1, tank: 1, archer: 1 };
  var DARKABLE = { wolf: 1, bear: 1, hawk: 1, boar: 1, drake: 1, fox: 1, unicorn: 1, slime: 1 };
  var BOSS = { garrot: "garrot", morvan: "priestboss", zerath: "demon" };
  var WIDE = { wolf: 1, bear: 1, hawk: 1, boar: 1, drake: 1, fox: 1, unicorn: 1, slime: 1 };
  // the standing picture of a unit (cls decides the bosses, look the rest)
  function key(look, tier, dark, cls) {
    if (cls && BOSS[cls]) return BOSS[cls];
    if (HUMAN[look]) return look + (tier || 0);
    if (DARKABLE[look]) return look + (dark ? "d" : "");
    return look;
  }
  function pic(look, tier, dark, cls, attack) {
    var k = key(look, tier, dark, cls);
    return (attack && img(k + "a")) || img(k);
  }
  // portrait for story lines and the info bar (heroes have 4 moods: 0 calm, 1 happy, 2 serious, 3 sad)
  var PT = { rac: "darkknight", selene: "priestboss", huyetlong: "demon", elder: "pt_elder", garrot: "pt_garrot", morvan: "pt_morvan", zerath: "pt_zerath", fox: "pt_fox", unicorn: "pt_unicorn" };
  function portrait(who, look, mood) {
    if (HUMAN[look]) return img("pt_" + look + (mood || 0));
    return img(PT[who] || "");
  }
  // close-up picture for the skill cut-in
  var CI = { hero: "ci_hero", priest: "ci_priest", tank: "ci_tank", archer: "ci_archer", unicorn: "ci_unicorn", wolf: "ci_wolf", priestboss: "ci_morvan", demon: "ci_zerath" };
  function cutin(look, cls) { if (cls && !BOSS[cls] && (look === "priestboss" || look === "demon")) return null; var k = BOSS[cls] || look; return CI[k] ? img(CI[k]) : null; }
  // the close-up fight background for a board map
  var BG = { village: "bg_village", forest: "bg_forest", pass: "bg_pass", town: "bg_town", lake: "bg_lake", volcano: "bg_volcano", ruins: "bg_ruins",
    fortress: "bg_fortress", sanctuary: "bg_sanctuary", peak: "bg_peak", arena: "bg_village",
    harbor: "bg_town", reef: "bg_lake", turtle: "bg_forest", crystal: "bg_pass", valley: "bg_volcano", sunken: "bg_ruins", icetower: "bg_fortress", throne: "bg_peak" };
  function bgOf(map) { return img(BG[map] || "bg_village"); }
  function bgName(map) { return BG[map] || "bg_village"; }
  function bgUrl(map) { return src(BG[map] || "bg_village"); }
  // start loading everything in the background so the first fight does not wait
  function preload() {
    var list = [], t, k;
    for (k in HUMAN) for (t = 0; t < 4; t++) list.push(k + t, k + t + "a", "pt_" + k + t);
    for (k in DARKABLE) list.push(k, k + "a", k + "d", k + "da");
    list = list.concat(["cultist", "cultista", "darkknight", "darkknighta", "golem", "golema", "garrot", "garrota", "priestboss", "priestbossa", "demon", "demona",
      "t_grass", "t_flower", "t_water", "t_road", "t_sand", "t_lava", "p_tree", "p_rock", "p_house", "p_ruin", "p_bridge", "p_wall",
      "i_potion", "i_ether", "i_hipotion", "i_feather", "i_gold", "i_forge", "ui_gold", "ui_blue", "ui_red", "ui_swords", "ui_win", "ui_lose"]);
    for (k in PT) list.push(PT[k]);
    for (k in CI) list.push(CI[k]);
    "slash whirl smash claw bite dust ice fireball thunder flame poison wind heal bigheal holy revive horn foxfire seal purify skyblade roar moon tamed darkorb darkwave darkslash darkcircle curse eclipse hit crit lvup atkup shield stun quake smoke miss radial glass speed"
      .split(" ").forEach(function (f) { list.push("fx_" + f); });
    var i = 0;
    (function step() { for (var n = 0; n < 8 && i < list.length; n++, i++) img(list[i]); if (i < list.length) setTimeout(step, 120); })();
  }
  return { img: img, key: key, pic: pic, portrait: portrait, cutin: cutin, bgOf: bgOf, bgUrl: bgUrl, bgName: bgName, preload: preload, WIDE: WIDE, HUMAN: HUMAN };
})();
