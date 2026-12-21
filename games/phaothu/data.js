/* Pháo Mây: vehicles, shots, items and map themes. An original game (own names, art and music). */
var PD = (function () {
  "use strict";
  // Shot fields: r crater radius, dmg damage, n shells fired (spread = degrees apart), dly extra delay,
  // bounce (boom: explode at every bounce), drill (tunnel length), split (split at the top of the arc),
  // bolt (lightning columns at the impact), rain (shells falling from the sky), roll (rolls along the ground),
  // beam (straight laser), g / spd / wind multiply the vehicle's own values.
  var VEH = [
    { id: "bo", name: "Bò Thép", hp: 1100, move: 120, amin: 8, amax: 72, wind: 1, g: 1, spd: 1, col: "#b06a3b",
      desc: "Trâu bò chắc chắn, máu dày. Đạn đặc biệt nổ rất to.",
      s1: { name: "Đạn sừng", r: 32, dmg: 240 },
      s2: { name: "Đạn đôi", n: 2, spread: 4, r: 25, dmg: 150, dly: 120 },
      ss: { name: "Bò Tót Nổ", r: 72, dmg: 470, dly: 260 } },
    { id: "tho", name: "Thỏ Lò Xo", hp: 960, move: 170, amin: 15, amax: 80, wind: 1, g: 1, spd: 1, col: "#f48fb1",
      desc: "Nhanh nhẹn, đi xa. Đạn nảy trên đất rồi mới nổ.",
      s1: { name: "Bóng nảy", bounce: 1, r: 30, dmg: 225 },
      s2: { name: "Nảy liên hoàn", bounce: 3, boom: 1, r: 22, dmg: 95, dly: 120 },
      ss: { name: "Mưa cà rốt nảy", n: 3, spread: 6, bounce: 2, boom: 1, r: 24, dmg: 105, dly: 260 } },
    { id: "chim", name: "Chim Sấm", hp: 900, move: 150, amin: 12, amax: 78, wind: 1.2, g: 0.9, spd: 0.96, col: "#ffcc33",
      desc: "Đạn gọi sét đánh thẳng xuống chỗ rơi. Hơi bị gió đẩy.",
      s1: { name: "Sét đánh", r: 18, dmg: 110, bolt: 1, bdmg: 150 },
      s2: { name: "Sét đôi", r: 14, dmg: 70, bolt: 2, bdmg: 115, dly: 120 },
      ss: { name: "Bão sét", r: 18, dmg: 90, bolt: 5, bdmg: 150, dly: 260 } },
    { id: "chuot", name: "Chuột Chũi", hp: 1050, move: 110, amin: 10, amax: 75, wind: 1, g: 1, spd: 1, col: "#7a5c4a",
      desc: "Đạn khoan sâu vào đất rồi nổ, trị đối thủ nấp sau đồi.",
      s1: { name: "Mũi khoan", drill: 70, r: 30, dmg: 230 },
      s2: { name: "Khoan dài", drill: 170, r: 38, dmg: 160, dly: 120 },
      ss: { name: "Bom khoan", drill: 120, r: 74, dmg: 420, dly: 260 } },
    { id: "nam", name: "Nấm Ba Tia", hp: 950, move: 150, amin: 15, amax: 80, wind: 1, g: 1, spd: 1, col: "#e53935",
      desc: "Đạn tách ra nhiều bào tử khi bay lên tới đỉnh.",
      s1: { name: "Ba bào tử", split: 3, r: 22, dmg: 115 },
      s2: { name: "Năm bào tử", split: 5, r: 18, dmg: 80, dly: 120 },
      ss: { name: "Mưa nấm", rain: 7, r: 26, dmg: 115, dly: 260 } },
    { id: "rong", name: "Rồng Gió", hp: 950, move: 160, amin: 10, amax: 78, wind: 0.35, g: 1, spd: 1, col: "#26c6da",
      desc: "Gần như không bị gió ảnh hưởng. Đạn 2 bay nhanh, thẳng.",
      s1: { name: "Lửa rồng", r: 30, dmg: 230 },
      s2: { name: "Lửa tốc", spd: 1.3, g: 1.6, r: 24, dmg: 205, dly: 120 },
      ss: { name: "Năm quả lửa", n: 5, spread: 3, r: 26, dmg: 125, dly: 260 } },
    { id: "bo2", name: "Bọ Laze", hp: 900, move: 150, amin: 0, amax: 60, wind: 0.5, g: 0.55, spd: 0.85, col: "#8e5bd6",
      desc: "Đạn bay thẳng, ít rơi. Đặc biệt: tia laze xuyên mọi thứ.",
      s1: { name: "Tia nhỏ", r: 22, dmg: 210 },
      s2: { name: "Laze xuyên đất", drill: 240, r: 22, dmg: 215, dly: 120 },
      ss: { name: "Đại laze", beam: 1, r: 12, dmg: 380, dly: 260 } },
    { id: "voi", name: "Voi Đá", hp: 1200, move: 100, amin: 15, amax: 80, wind: 0.9, g: 1.3, spd: 1.12, col: "#8d9aa6",
      desc: "Nặng nề, máu nhiều nhất. Đá lăn theo dốc, thiên thạch cực mạnh.",
      s1: { name: "Đá tảng", r: 38, dmg: 270 },
      s2: { name: "Đá lăn", roll: 230, r: 34, dmg: 230, dly: 120 },
      ss: { name: "Thiên thạch", r: 95, dmg: 520, dly: 280 } },
  ];
  var ITEMS = [
    { id: "heal", icon: "❤", name: "Hồi máu", desc: "Hồi 300 máu ngay" },
    { id: "dual", icon: "✌", name: "Bắn đôi", desc: "Bắn 2 phát liền (không dùng với đạn đặc biệt)" },
    { id: "pow", icon: "⚡", name: "Tăng lực", desc: "Phát này mạnh thêm 40%" },
    { id: "tele", icon: "🌀", name: "Dịch chuyển", desc: "Bay tới chỗ đạn rơi, không gây sát thương" },
    { id: "calm", icon: "🍃", name: "Lặng gió", desc: "Phát này không bị gió" },
  ];
  // Map themes: sky, far hills, ground layers (top, soil, deep), crater rim.
  var THEMES = [
    { name: "Đồng Cỏ Mây", sky: ["#7ec8ff", "#d8f1ff"], hill: "#8fc7a0", top: [98, 190, 60], soil: [150, 104, 60], deep: [104, 70, 44], rim: "rgba(60,35,15,.55)", kind: "hills" },
    { name: "Đảo Bay", sky: ["#5aa0f0", "#ffe9c2"], hill: "#9db8e6", top: [120, 205, 80], soil: [170, 130, 80], deep: [120, 90, 60], rim: "rgba(70,45,20,.55)", kind: "islands" },
    { name: "Băng Tuyết", sky: ["#9fc4e8", "#eef6ff"], hill: "#c9dbee", top: [245, 250, 255], soil: [150, 190, 225], deep: [90, 130, 175], rim: "rgba(30,60,100,.45)", kind: "valley" },
    { name: "Sa Mạc Đỏ", sky: ["#f6a45c", "#fde3b0"], hill: "#e7a27a", top: [235, 180, 100], soil: [205, 120, 70], deep: [150, 80, 50], rim: "rgba(90,40,15,.5)", kind: "cliffs" },
    { name: "Núi Lửa", sky: ["#3a1c2e", "#b8503a"], hill: "#5a2a2a", top: [90, 80, 80], soil: [70, 55, 55], deep: [45, 35, 38], rim: "rgba(255,120,40,.55)", kind: "hills" },
    { name: "Hang Pha Lê", sky: ["#1b1440", "#4b3a8a"], hill: "#3b2f70", top: [150, 120, 230], soil: [90, 70, 150], deep: [55, 45, 100], rim: "rgba(200,170,255,.5)", kind: "islands" },
  ];
  var LEVELS = [
    { name: "Dễ", wind: 8 }, { name: "Trung bình", wind: 14 }, { name: "Khó", wind: 20 }, { name: "Rất khó", wind: 26 },
  ];
  var REWARD = [60, 120, 220, 400];
  return { VEH: VEH, ITEMS: ITEMS, THEMES: THEMES, LEVELS: LEVELS, REWARD: REWARD };
})();
