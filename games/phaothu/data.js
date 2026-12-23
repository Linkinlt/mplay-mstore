/* Biệt Đội Bùm: the 12 zodiac mounts, shots, items, shop and map themes. An original game (own names, art and music). */
var PD = (function () {
  "use strict";
  // Mount stats: hp, atk (100 = normal damage), def (% less damage taken), move (fuel to drive).
  // Shot fields: r crater radius, dmg damage, n shells (spread = degrees apart), dly extra delay,
  // bounce (boom: explode at every bounce), drill (tunnel length), split (split at the top of the arc),
  // bolt (lightning columns), rain (shells from the sky), roll (rolls along the ground), cluster (bomblets after the blast),
  // beam (straight light), g / spd / wind multiply the mount's own values.
  // Look (art.js): body, belly, robe colours; ear, extra = what makes the animal.
  var VEH = [
    { id: "ty", name: "Tý Khoan", zod: "Tý", hp: 980, atk: 100, def: 6, move: 140, amin: 10, amax: 75, wind: 1, g: 1, spd: 1,
      look: { body: "#a7aec0", belly: "#f6e8f0", robe: "#e84a7a", ear: "round", extra: "mouse" },
      desc: "Chuột nhắt khéo tay. Đạn khoan sâu vào đất rồi nổ, trị đối thủ nấp sau đồi.",
      s1: { name: "Mũi khoan", drill: 70, r: 30, dmg: 230 },
      s2: { name: "Khoan dài", drill: 170, r: 38, dmg: 160, dly: 120 },
      ss: { name: "Bom khoan", drill: 120, r: 74, dmg: 420, dly: 260 } },
    { id: "suu", name: "Sửu Thép", zod: "Sửu", hp: 1150, atk: 100, def: 12, move: 110, amin: 8, amax: 72, wind: 1, g: 1, spd: 1,
      look: { body: "#8a5a3c", belly: "#f1d2b4", robe: "#2f7de1", ear: "horn", extra: "ox" },
      desc: "Trâu khoẻ, máu và thủ dày nhất. Đạn đặc biệt nổ rất to.",
      s1: { name: "Đạn sừng", r: 32, dmg: 240 },
      s2: { name: "Đạn đôi", n: 2, spread: 4, r: 25, dmg: 150, dly: 120 },
      ss: { name: "Trâu Vàng Nổ", r: 72, dmg: 470, dly: 260 } },
    { id: "dan", name: "Dần Lửa", zod: "Dần", hp: 960, atk: 110, def: 4, move: 150, amin: 10, amax: 76, wind: 1, g: 1, spd: 1,
      look: { body: "#ff9b3d", belly: "#fff3dc", robe: "#7b3fc4", ear: "pointy", extra: "tiger" },
      desc: "Hổ con công cao. Đạn 2 và đặc biệt bung thêm nhiều quả bom nhỏ.",
      s1: { name: "Vuốt lửa", r: 30, dmg: 235 },
      s2: { name: "Bom chùm", r: 24, dmg: 130, cluster: 4, cdmg: 70, dly: 120 },
      ss: { name: "Hổ Gầm", r: 46, dmg: 260, cluster: 7, cdmg: 95, dly: 260 } },
    { id: "mao", name: "Mão Nảy", zod: "Mão", hp: 940, atk: 100, def: 5, move: 170, amin: 15, amax: 80, wind: 1, g: 1, spd: 1,
      look: { body: "#fdfcff", belly: "#ffd6e5", robe: "#ff7eb6", ear: "pointy", extra: "cat" },
      desc: "Mèo lanh lợi, chạy xa nhất. Đạn nảy trên đất rồi mới nổ.",
      s1: { name: "Bóng len", bounce: 1, r: 30, dmg: 225 },
      s2: { name: "Nảy liên hoàn", bounce: 3, boom: 1, r: 22, dmg: 95, dly: 120 },
      ss: { name: "Mưa cuộn len", n: 3, spread: 6, bounce: 2, boom: 1, r: 24, dmg: 105, dly: 260 } },
    { id: "thin", name: "Thìn Gió", zod: "Thìn", hp: 950, atk: 104, def: 6, move: 160, amin: 10, amax: 78, wind: 0.35, g: 1, spd: 1,
      look: { body: "#2fc7d6", belly: "#fff1b8", robe: "#ffb020", ear: "dragon", extra: "dragon" },
      desc: "Rồng nhỏ gần như không bị gió ảnh hưởng. Đạn 2 bay nhanh, thẳng.",
      s1: { name: "Lửa rồng", r: 30, dmg: 230 },
      s2: { name: "Lửa tốc", spd: 1.3, g: 1.6, r: 24, dmg: 205, dly: 120 },
      ss: { name: "Năm quả lửa", n: 5, spread: 3, r: 26, dmg: 125, dly: 260 } },
    { id: "ti", name: "Tỵ Trườn", zod: "Tỵ", hp: 920, atk: 106, def: 4, move: 150, amin: 12, amax: 78, wind: 1, g: 1, spd: 1,
      look: { body: "#7ccf4f", belly: "#f5f3b0", robe: "#ff6b4a", ear: "none", extra: "snake" },
      desc: "Rắn tinh nghịch. Đạn trườn theo dốc tới chỗ đối thủ rồi nổ.",
      s1: { name: "Nọc xanh", r: 30, dmg: 230 },
      s2: { name: "Trứng lăn", roll: 230, r: 34, dmg: 225, dly: 120 },
      ss: { name: "Rắn khổng lồ", roll: 380, r: 58, dmg: 380, dly: 260 } },
    { id: "ngo", name: "Ngọ Tia", zod: "Ngọ", hp: 900, atk: 102, def: 5, move: 165, amin: 0, amax: 60, wind: 0.5, g: 0.55, spd: 0.85,
      look: { body: "#c98a5a", belly: "#f7e2c8", robe: "#1fb57a", ear: "pointy", extra: "horse" },
      desc: "Ngựa phi nhanh. Đạn bay thẳng ít rơi; đặc biệt: tia sáng xuyên mọi thứ.",
      s1: { name: "Tia nhỏ", r: 22, dmg: 210 },
      s2: { name: "Tia xuyên đất", drill: 240, r: 22, dmg: 215, dly: 120 },
      ss: { name: "Đại tia sáng", beam: 1, r: 12, dmg: 380, dly: 260 } },
    { id: "mui", name: "Mùi Bông", zod: "Mùi", hp: 960, atk: 100, def: 8, move: 140, amin: 15, amax: 80, wind: 1.1, g: 1, spd: 1,
      look: { body: "#fff8ee", belly: "#ffe1c4", robe: "#5b8cff", ear: "goat", extra: "goat" },
      desc: "Dê bông xù. Đạn tách ra nhiều cục bông khi bay lên tới đỉnh.",
      s1: { name: "Ba cục bông", split: 3, r: 22, dmg: 115 },
      s2: { name: "Năm cục bông", split: 5, r: 18, dmg: 80, dly: 120 },
      ss: { name: "Mưa bông", rain: 7, r: 26, dmg: 115, dly: 260 } },
    { id: "than", name: "Thân Nghịch", zod: "Thân", hp: 930, atk: 104, def: 5, move: 160, amin: 12, amax: 78, wind: 1, g: 1, spd: 1,
      look: { body: "#b07a4e", belly: "#ffe3cf", robe: "#9b4dd8", ear: "monkey", extra: "monkey" },
      desc: "Khỉ nghịch ngợm. Bắn nhiều quả một lúc, đặc biệt là mưa chuối.",
      s1: { name: "Đạn khỉ", r: 28, dmg: 220 },
      s2: { name: "Ba quả chuối", n: 3, spread: 5, r: 20, dmg: 100, dly: 120 },
      ss: { name: "Mưa chuối", rain: 9, r: 22, dmg: 95, dly: 260 } },
    { id: "dau", name: "Dậu Sấm", zod: "Dậu", hp: 900, atk: 100, def: 5, move: 150, amin: 12, amax: 78, wind: 1.2, g: 0.9, spd: 0.96,
      look: { body: "#ffd23f", belly: "#fff6d6", robe: "#e53935", ear: "none", extra: "rooster" },
      desc: "Gà trống gọi sét đánh thẳng xuống chỗ đạn rơi. Hơi bị gió đẩy.",
      s1: { name: "Sét đánh", r: 18, dmg: 110, bolt: 1, bdmg: 150 },
      s2: { name: "Sét đôi", r: 14, dmg: 70, bolt: 2, bdmg: 115, dly: 120 },
      ss: { name: "Bão sét", r: 18, dmg: 90, bolt: 5, bdmg: 150, dly: 260 } },
    { id: "tuat", name: "Tuất Trung", zod: "Tuất", hp: 1080, atk: 100, def: 10, move: 130, amin: 10, amax: 75, wind: 1, g: 1, spd: 1,
      look: { body: "#e8b273", belly: "#fff4e6", robe: "#2aa198", ear: "floppy", extra: "dog" },
      desc: "Chó trung thành, thủ tốt. Đạn đôi nặng, đặc biệt bắn liền 3 quả to.",
      s1: { name: "Xương bay", r: 31, dmg: 235 },
      s2: { name: "Hai xương", n: 2, spread: 3, r: 28, dmg: 160, dly: 120 },
      ss: { name: "Tam xương", n: 3, spread: 4, r: 40, dmg: 190, dly: 260 } },
    { id: "hoi", name: "Hợi Đá", zod: "Hợi", hp: 1200, atk: 108, def: 8, move: 100, amin: 15, amax: 80, wind: 0.9, g: 1.3, spd: 1.12,
      look: { body: "#ffaec9", belly: "#ffe1ec", robe: "#ff9f1a", ear: "floppy", extra: "pig" },
      desc: "Heo con nặng ký, máu nhiều. Đạn rơi nhanh, đặc biệt là thiên thạch cực mạnh.",
      s1: { name: "Đá tảng", r: 38, dmg: 270 },
      s2: { name: "Bom chùm", r: 28, dmg: 150, cluster: 3, cdmg: 80, dly: 120 },
      ss: { name: "Thiên thạch", r: 95, dmg: 520, dly: 280 } },
  ];
  var ITEMS = [
    { id: "heal", icon: "❤", name: "Hồi máu", desc: "Hồi 300 máu ngay" },
    { id: "dual", icon: "✌", name: "Bắn đôi", desc: "Bắn 2 phát liền (không dùng với đạn đặc biệt)" },
    { id: "pow", icon: "⚡", name: "Tăng lực", desc: "Phát này mạnh thêm 40%" },
    { id: "tele", icon: "🌀", name: "Dịch chuyển", desc: "Bay tới chỗ đạn rơi, không gây sát thương" },
    { id: "calm", icon: "🍃", name: "Lặng gió", desc: "Phát này không bị gió" },
  ];
  // Riders: the kid on the mount. kind = how art.js draws the head. Original cute dolls of this game.
  var RIDERS = [
    { id: "boy", name: "Bé Tin", kind: "boy", hair: "#3b2a20", price: 0, desc: "Cậu bé tóc xù" },
    { id: "girl", name: "Bé Na", kind: "girl", hair: "#6a3420", price: 0, desc: "Cô bé tóc hai bím" },
    { id: "bunny", name: "Bé Thỏ Bông", kind: "hood", hood: "bunny", col: "#ffd1e3", price: 8000, desc: "Mũ trùm tai thỏ hồng", hp: 30 },
    { id: "dino", name: "Nhóc Khủng Long", kind: "hood", hood: "dino", col: "#7ed957", price: 9000, desc: "Áo trùm khủng long gai", def: 1 },
    { id: "cat", name: "Bé Mèo Mun", kind: "hood", hood: "cat", col: "#3c3550", price: 9000, desc: "Mũ trùm mèo đen", atk: 1 },
    { id: "bear", name: "Bé Gấu Mật", kind: "hood", hood: "bear", col: "#c58a4f", price: 10000, desc: "Mũ trùm gấu nâu", hp: 50 },
    { id: "cloud", name: "Bé Mây Hồng", kind: "cloud", col: "#ffc4e6", price: 12000, desc: "Mái tóc mây bồng bềnh", move: 10 },
    { id: "star", name: "Bé Sao Băng", kind: "star", col: "#ffe066", hair: "#ffb347", price: 15000, desc: "Vương miện ngôi sao", atk: 2 },
    { id: "robo", name: "Nhóc Rô-bốt", kind: "robo", col: "#9fb7d6", price: 18000, desc: "Mũ rô-bốt có ăng-ten", def: 2 },
    { id: "fairy", name: "Bé Tiên Nấm", kind: "mush", col: "#ff6b6b", hair: "#7a4a2a", price: 22000, desc: "Mũ nấm chấm bi", hp: 60, atk: 1 },
  ];
  // Shop gear. slot: hat (mũ), shirt (áo), armor (giáp cho xe), acc (phụ kiện).
  // hp = more health, atk = % more damage, def = % less damage taken, move = more fuel.
  var GEAR = [
    { id: "h_non", slot: "hat", name: "Nón lá", price: 1500, hp: 40, col: "#e9cf8a" },
    { id: "h_len", slot: "hat", name: "Mũ len", price: 3000, hp: 70, col: "#ff6b8b" },
    { id: "h_luoi", slot: "hat", name: "Mũ lưỡi trai", price: 4500, atk: 2, col: "#3f7ee8" },
    { id: "h_sat", slot: "hat", name: "Mũ sắt", price: 8000, def: 4, col: "#a8b3c2" },
    { id: "h_phu", slot: "hat", name: "Mũ phù thuỷ", price: 12000, atk: 5, col: "#6a3fc4" },
    { id: "h_vm", slot: "hat", name: "Vương miện vàng", price: 22000, atk: 6, hp: 80, col: "#ffd23f" },
    { id: "s_phong", slot: "shirt", name: "Áo phông", price: 1500, hp: 50, col: "#4fc3f7" },
    { id: "s_khoac", slot: "shirt", name: "Áo khoác", price: 4000, hp: 100, col: "#ff8a3d" },
    { id: "s_dai", slot: "shirt", name: "Áo dài đỏ", price: 7000, def: 3, hp: 60, col: "#e53935" },
    { id: "s_sieu", slot: "shirt", name: "Áo siêu anh hùng", price: 11000, atk: 5, col: "#2962ff" },
    { id: "s_hg", slot: "shirt", name: "Áo hoàng gia", price: 26000, def: 6, hp: 150, col: "#8e44ad" },
    { id: "a_go", slot: "armor", name: "Giáp gỗ", price: 5000, def: 5, col: "#b07a4e" },
    { id: "a_sat", slot: "armor", name: "Giáp sắt", price: 12000, def: 9, col: "#9aa7b5" },
    { id: "a_vang", slot: "armor", name: "Giáp vàng", price: 30000, def: 13, hp: 60, col: "#ffcf3a" },
    { id: "a_kc", slot: "armor", name: "Giáp kim cương", price: 50000, def: 17, hp: 120, col: "#7fe3ff" },
    { id: "c_kinh", slot: "acc", name: "Kính râm", price: 2500, atk: 2, col: "#222831", ic: "🕶" },
    { id: "c_khan", slot: "acc", name: "Khăn quàng", price: 4000, hp: 40, def: 2, col: "#ff5252" },
    { id: "c_bua", slot: "acc", name: "Bùa may mắn", price: 9000, atk: 4, col: "#ff3b3b" },
    { id: "c_canh", slot: "acc", name: "Đôi cánh", price: 16000, atk: 3, move: 25, col: "#ffffff" },
    { id: "c_halo", slot: "acc", name: "Vầng hào quang", price: 28000, atk: 7, hp: 50, col: "#ffe066", ic: "😇" },
    // --- new pieces (pictures come later from Gemini; until then the shop shows the emoji)
    { id: "h_lan", slot: "hat", name: "Mũ lân đỏ", price: 9000, hp: 60, atk: 2, ic: "🦁", set: "tet" },
    { id: "s_tet", slot: "shirt", name: "Áo Tết đỏ thêu vàng", price: 9000, hp: 80, def: 2, ic: "🧧", set: "tet" },
    { id: "c_lixi", slot: "acc", name: "Túi lì xì may mắn", price: 7000, atk: 3, ic: "💰", set: "tet" },
    { id: "h_hiep", slot: "hat", name: "Mũ hiệp sĩ lông vũ", price: 14000, def: 4, ic: "⛑", set: "hiep" },
    { id: "s_hiep", slot: "shirt", name: "Giáp áo hiệp sĩ", price: 16000, def: 6, hp: 60, ic: "🛡", set: "hiep" },
    { id: "k_choang", slot: "back", name: "Áo choàng đỏ", price: 12000, hp: 60, atk: 2, ic: "🧣", set: "hiep" },
    { id: "h_vutru", slot: "hat", name: "Mũ phi hành gia", price: 15000, def: 3, hp: 50, ic: "👩‍🚀", set: "vutru" },
    { id: "s_vutru", slot: "shirt", name: "Bộ đồ vũ trụ", price: 17000, def: 5, hp: 80, ic: "🚀", set: "vutru" },
    { id: "k_tenlua", slot: "back", name: "Ba lô tên lửa", price: 18000, move: 30, atk: 2, ic: "🎒", set: "vutru" },
    { id: "h_cuop", slot: "hat", name: "Mũ cướp biển", price: 11000, atk: 4, ic: "🏴‍☠️", set: "cuop" },
    { id: "s_cuop", slot: "shirt", name: "Áo cướp biển", price: 11000, atk: 3, hp: 50, ic: "🦜", set: "cuop" },
    { id: "c_kiemgo", slot: "acc", name: "Kiếm gỗ", price: 9000, atk: 4, ic: "🗡", set: "cuop" },
    { id: "h_ninja", slot: "hat", name: "Băng đô ninja", price: 10000, atk: 3, move: 10, ic: "🥷", set: "ninja" },
    { id: "s_ninja", slot: "shirt", name: "Đồ ninja", price: 12000, def: 3, move: 15, ic: "🥋", set: "ninja" },
    { id: "c_phitieu", slot: "acc", name: "Phi tiêu", price: 8000, atk: 4, ic: "✴", set: "ninja" },
    { id: "h_bep", slot: "hat", name: "Mũ đầu bếp", price: 6000, hp: 70, ic: "👨‍🍳", set: "bep" },
    { id: "s_bep", slot: "shirt", name: "Tạp dề đầu bếp", price: 6000, hp: 80, ic: "🍳", set: "bep" },
    { id: "c_chao", slot: "acc", name: "Chảo vàng", price: 7000, def: 3, ic: "🥘", set: "bep" },
    { id: "h_caobo", slot: "hat", name: "Mũ cao bồi", price: 9000, atk: 3, ic: "🤠", set: "caobo" },
    { id: "s_caobo", slot: "shirt", name: "Áo cao bồi", price: 9000, hp: 60, def: 2, ic: "🐎", set: "caobo" },
    { id: "c_daythung", slot: "acc", name: "Dây thừng", price: 6000, atk: 2, move: 10, ic: "🪢", set: "caobo" },
    { id: "h_noel", slot: "hat", name: "Mũ Giáng sinh", price: 8000, hp: 60, ic: "🎅", set: "noel" },
    { id: "s_noel", slot: "shirt", name: "Áo Giáng sinh", price: 9000, hp: 80, ic: "🧥", set: "noel" },
    { id: "k_tuiqua", slot: "back", name: "Túi quà sau lưng", price: 8000, hp: 50, atk: 2, ic: "🎁", set: "noel" },
    // extra accessories, things on the back, and little pets that float along
    { id: "c_kinhtron", slot: "acc", name: "Kính tròn học giả", price: 5000, atk: 2, def: 1, ic: "👓" },
    { id: "c_ngoctrai", slot: "acc", name: "Vòng ngọc trai", price: 12000, hp: 90, ic: "📿" },
    { id: "k_canhvang", slot: "back", name: "Cánh thiên thần vàng", price: 26000, atk: 5, hp: 60, ic: "🪽" },
    { id: "k_canhrong", slot: "back", name: "Cánh rồng", price: 30000, atk: 7, ic: "🐉" },
    { id: "k_hoaquang", slot: "back", name: "Vòng hào quang sau lưng", price: 22000, def: 4, hp: 60, ic: "🌟" },
    { id: "k_dentroi", slot: "back", name: "Đèn trời lấp lánh", price: 15000, hp: 70, ic: "🏮" },
    { id: "p_sao", slot: "pet", name: "Tinh linh ngôi sao", price: 15000, atk: 3, ic: "⭐" },
    { id: "p_may", slot: "pet", name: "Mây con", price: 12000, def: 3, ic: "☁" },
    { id: "p_ca", slot: "pet", name: "Cá chép ngọc", price: 18000, hp: 100, ic: "🐟" },
    { id: "p_phuong", slot: "pet", name: "Phượng hoàng con", price: 28000, atk: 6, ic: "🐦" },
    { id: "p_dom", slot: "pet", name: "Đom đóm", price: 8000, move: 15, ic: "✨" },
    { id: "p_long", slot: "pet", name: "Đèn lồng biết bay", price: 14000, hp: 60, def: 2, ic: "🏮" },
    // ---- VIP sets (1–5 triệu xu): hidden in the shop until their Gemini pictures are in img/
    { id: "h_thsu", slot: "hat", name: "Vương miện hào quang", price: 150000, hp: 150, atk: 3, ic: "👼", set: "v_thsu", lux: 1 },
    { id: "s_thsu", slot: "shirt", name: "Áo choàng lụa trắng", price: 150000, hp: 200, def: 2, ic: "🤍", set: "v_thsu", lux: 1 },
    { id: "a_thsu", slot: "armor", name: "Giáp ngọc trai", price: 200000, def: 8, hp: 120, ic: "🛡", set: "v_thsu", lux: 1 },
    { id: "c_thsu", slot: "acc", name: "Đũa lông vũ pha lê", price: 150000, atk: 7, ic: "🪶", set: "v_thsu", lux: 1 },
    { id: "k_thsu", slot: "back", name: "Cánh thiên sứ trắng", price: 200000, atk: 5, move: 20, hp: 90, ic: "🕊", set: "v_thsu", lux: 1 },
    { id: "p_thsu", slot: "pet", name: "Bồ câu hào quang", price: 150000, hp: 120, atk: 3, def: 2, ic: "🕊", set: "v_thsu", lux: 1 },
    { id: "h_sanga", slot: "hat", name: "Hào quang vỡ đen", price: 225000, hp: 175, atk: 4, ic: "⭕", set: "v_sanga", lux: 1 },
    { id: "s_sanga", slot: "shirt", name: "Áo choàng rách đen", price: 225000, hp: 225, def: 2, ic: "🖤", set: "v_sanga", lux: 1 },
    { id: "a_sanga", slot: "armor", name: "Giáp hắc diện thạch", price: 300000, def: 9, hp: 140, ic: "🛡", set: "v_sanga", lux: 1 },
    { id: "c_sanga", slot: "acc", name: "Kiếm bạc nứt", price: 225000, atk: 8, ic: "🗡", set: "v_sanga", lux: 1 },
    { id: "k_sanga", slot: "back", name: "Cánh lông đen", price: 300000, atk: 6, move: 22, hp: 105, ic: "🪽", set: "v_sanga", lux: 1 },
    { id: "p_sanga", slot: "pet", name: "Quạ đen mắt đỏ", price: 225000, hp: 140, atk: 4, def: 2, ic: "🐦‍⬛", set: "v_sanga", lux: 1 },
    { id: "h_quyen", slot: "hat", name: "Sừng nhỏ vương miện hồng", price: 300000, hp: 200, atk: 4, ic: "😈", set: "v_quyen", lux: 1 },
    { id: "s_quyen", slot: "shirt", name: "Áo gothic hồng đen", price: 300000, hp: 250, def: 3, ic: "🎀", set: "v_quyen", lux: 1 },
    { id: "a_quyen", slot: "armor", name: "Giáp tim pha lê", price: 400000, def: 10, hp: 160, ic: "💗", set: "v_quyen", lux: 1 },
    { id: "c_quyen", slot: "acc", name: "Gậy trái tim", price: 300000, atk: 9, ic: "💘", set: "v_quyen", lux: 1 },
    { id: "k_quyen", slot: "back", name: "Cánh dơi hồng đen", price: 400000, atk: 7, move: 25, hp: 120, ic: "🦇", set: "v_quyen", lux: 1 },
    { id: "p_quyen", slot: "pet", name: "Dơi con hồng", price: 300000, hp: 160, atk: 4, def: 2, ic: "🦇", set: "v_quyen", lux: 1 },
    { id: "h_mavuong", slot: "hat", name: "Vương miện sừng cong", price: 375000, hp: 225, atk: 4, ic: "👑", set: "v_mavuong", lux: 1 },
    { id: "s_mavuong", slot: "shirt", name: "Áo bào tím hoàng gia", price: 375000, hp: 275, def: 4, ic: "🟣", set: "v_mavuong", lux: 1 },
    { id: "a_mavuong", slot: "armor", name: "Giáp gai ngọc tím", price: 500000, def: 11, hp: 180, ic: "🛡", set: "v_mavuong", lux: 1 },
    { id: "c_mavuong", slot: "acc", name: "Quyền trượng lửa tím", price: 375000, atk: 10, ic: "🔮", set: "v_mavuong", lux: 1 },
    { id: "k_mavuong", slot: "back", name: "Cánh quỷ lửa tím", price: 500000, atk: 8, move: 28, hp: 135, ic: "🪽", set: "v_mavuong", lux: 1 },
    { id: "p_mavuong", slot: "pet", name: "Rồng quỷ tí hon", price: 375000, hp: 180, atk: 4, def: 2, ic: "🐉", set: "v_mavuong", lux: 1 },
    { id: "h_valky", slot: "hat", name: "Mũ cánh bạc", price: 375000, hp: 225, atk: 4, ic: "⛑", set: "v_valky", lux: 1 },
    { id: "s_valky", slot: "shirt", name: "Áo chiến xanh trắng", price: 375000, hp: 275, def: 4, ic: "💠", set: "v_valky", lux: 1 },
    { id: "a_valky", slot: "armor", name: "Giáp vảy vàng bạc", price: 500000, def: 11, hp: 180, ic: "🛡", set: "v_valky", lux: 1 },
    { id: "c_valky", slot: "acc", name: "Giáo rune và khiên tròn", price: 375000, atk: 10, ic: "🔱", set: "v_valky", lux: 1 },
    { id: "k_valky", slot: "back", name: "Cánh thiên nga", price: 500000, atk: 8, move: 28, hp: 135, ic: "🦢", set: "v_valky", lux: 1 },
    { id: "p_valky", slot: "pet", name: "Ngựa bay con", price: 375000, hp: 180, atk: 4, def: 2, ic: "🦄", set: "v_valky", lux: 1 },
    { id: "h_daisu", slot: "hat", name: "Mũ giáp có cánh", price: 450000, hp: 250, atk: 5, ic: "⛑", set: "v_daisu", lux: 1 },
    { id: "s_daisu", slot: "shirt", name: "Áo choàng xanh bạc", price: 450000, hp: 300, def: 4, ic: "🔷", set: "v_daisu", lux: 1 },
    { id: "a_daisu", slot: "armor", name: "Giáp bạc thánh", price: 600000, def: 12, hp: 200, ic: "🛡", set: "v_daisu", lux: 1 },
    { id: "c_daisu", slot: "acc", name: "Thương thánh", price: 450000, atk: 11, ic: "🔱", set: "v_daisu", lux: 1 },
    { id: "k_daisu", slot: "back", name: "Cánh bạc xanh lớn", price: 600000, atk: 9, move: 30, hp: 150, ic: "🪽", set: "v_daisu", lux: 1 },
    { id: "p_daisu", slot: "pet", name: "Sư tử thiên giới con", price: 450000, hp: 200, atk: 5, def: 3, ic: "🦁", set: "v_daisu", lux: 1 },
    { id: "h_huyet", slot: "hat", name: "Vương miện trăng máu", price: 525000, hp: 275, atk: 6, ic: "🌙", set: "v_huyet", lux: 1 },
    { id: "s_huyet", slot: "shirt", name: "Áo choàng cổ cao đỏ thẫm", price: 525000, hp: 325, def: 4, ic: "🧛", set: "v_huyet", lux: 1 },
    { id: "a_huyet", slot: "armor", name: "Giáp đá trăng đỏ", price: 700000, def: 13, hp: 220, ic: "🛡", set: "v_huyet", lux: 1 },
    { id: "c_huyet", slot: "acc", name: "Lưỡi hái trăng khuyết", price: 525000, atk: 12, ic: "🌒", set: "v_huyet", lux: 1 },
    { id: "k_huyet", slot: "back", name: "Trăng máu và đàn dơi", price: 700000, atk: 10, move: 32, hp: 165, ic: "🌕", set: "v_huyet", lux: 1 },
    { id: "p_huyet", slot: "pet", name: "Dơi ma cà rồng con", price: 525000, hp: 220, atk: 6, def: 3, ic: "🦇", set: "v_huyet", lux: 1 },
    { id: "h_6canh", slot: "hat", name: "Vương miện mặt trời", price: 600000, hp: 300, atk: 6, ic: "☀", set: "v_6canh", lux: 1 },
    { id: "s_6canh", slot: "shirt", name: "Áo lễ trắng vàng", price: 600000, hp: 350, def: 5, ic: "✨", set: "v_6canh", lux: 1 },
    { id: "a_6canh", slot: "armor", name: "Giáp vàng mặt trời", price: 800000, def: 14, hp: 240, ic: "🛡", set: "v_6canh", lux: 1 },
    { id: "c_6canh", slot: "acc", name: "Kiếm lửa ánh sáng", price: 600000, atk: 13, ic: "⚔", set: "v_6canh", lux: 1 },
    { id: "k_6canh", slot: "back", name: "Sáu cánh vàng", price: 800000, atk: 11, move: 35, hp: 180, ic: "🪽", set: "v_6canh", lux: 1 },
    { id: "p_6canh", slot: "pet", name: "Tinh linh lửa thánh", price: 600000, hp: 240, atk: 6, def: 3, ic: "🔥", set: "v_6canh", lux: 1 },
    { id: "h_lucifer", slot: "hat", name: "Vương miện sừng hồng ngọc", price: 750000, hp: 350, atk: 7, ic: "👑", set: "v_lucifer", lux: 1 },
    { id: "s_lucifer", slot: "shirt", name: "Áo choàng đế vương đỏ thẫm", price: 750000, hp: 400, def: 6, ic: "🟥", set: "v_lucifer", lux: 1 },
    { id: "a_lucifer", slot: "armor", name: "Giáp đen vàng dung nham", price: 1000000, def: 16, hp: 280, ic: "🛡", set: "v_lucifer", lux: 1 },
    { id: "c_lucifer", slot: "acc", name: "Đinh ba lửa địa ngục", price: 750000, atk: 15, ic: "🔱", set: "v_lucifer", lux: 1 },
    { id: "k_lucifer", slot: "back", name: "Cánh lửa đỏ khổng lồ", price: 1000000, atk: 13, move: 40, hp: 210, ic: "🔥", set: "v_lucifer", lux: 1 },
    { id: "p_lucifer", slot: "pet", name: "Chó ba đầu con", price: 750000, hp: 280, atk: 7, def: 4, ic: "🐶", set: "v_lucifer", lux: 1 },
    { id: "h_nuthan", slot: "hat", name: "Vương miện sao trời", price: 750000, hp: 350, atk: 7, ic: "🌟", set: "v_nuthan", lux: 1 },
    { id: "s_nuthan", slot: "shirt", name: "Váy áo dải ngân hà", price: 750000, hp: 400, def: 6, ic: "🌌", set: "v_nuthan", lux: 1 },
    { id: "a_nuthan", slot: "armor", name: "Giáp vàng chòm sao", price: 1000000, def: 16, hp: 280, ic: "🛡", set: "v_nuthan", lux: 1 },
    { id: "c_nuthan", slot: "acc", name: "Quả cầu ánh sao", price: 750000, atk: 15, ic: "🔮", set: "v_nuthan", lux: 1 },
    { id: "k_nuthan", slot: "back", name: "Vòng ngân hà và cánh sáng", price: 1000000, atk: 13, move: 40, hp: 210, ic: "💫", set: "v_nuthan", lux: 1 },
    { id: "p_nuthan", slot: "pet", name: "Cáo chín đuôi sao", price: 750000, hp: 280, atk: 7, def: 4, ic: "🦊", set: "v_nuthan", lux: 1 },
    { id: "c_no", slot: "acc", name: "Nơ hồng xinh", price: 6000, hp: 50, def: 1, ic: "🎀" },
    { id: "p_gau", slot: "pet", name: "Gấu trúc con", price: 20000, hp: 90, def: 2, ic: "🐼" },
    { id: "p_sua", slot: "pet", name: "Sứa tím phát sáng", price: 16000, def: 3, move: 10, ic: "🪼" },
    { id: "p_rong", slot: "pet", name: "Rồng vàng tí hon", price: 36000, atk: 8, hp: 40, ic: "🐲" },
  ];
  // Outfit sets: wear every piece for the bonus.
  var SETS = [
    { id: "tet", name: "Bộ Tết Rộn Ràng", bonus: { atk: 3, hp: 80 } },
    { id: "hiep", name: "Bộ Hiệp Sĩ", bonus: { def: 4, hp: 80 } },
    { id: "vutru", name: "Bộ Phi Hành Gia", bonus: { move: 20, def: 3 } },
    { id: "cuop", name: "Bộ Cướp Biển", bonus: { atk: 5 } },
    { id: "ninja", name: "Bộ Ninja", bonus: { atk: 3, move: 20 } },
    { id: "bep", name: "Bộ Đầu Bếp", bonus: { hp: 150 } },
    { id: "caobo", name: "Bộ Cao Bồi", bonus: { atk: 3, def: 2 } },
    { id: "noel", name: "Bộ Giáng Sinh", bonus: { hp: 100, def: 2 } },
    { id: "v_thsu", name: "Bộ Thiên Sứ Thuần Khiết", lux: 1, bonus: { hp: 300, atk: 7, def: 4 } },
    { id: "v_sanga", name: "Bộ Thiên Thần Sa Ngã", lux: 1, bonus: { hp: 350, atk: 8, def: 4 } },
    { id: "v_quyen", name: "Bộ Ác Quỷ Quyến Rũ", lux: 1, bonus: { hp: 400, atk: 9, def: 5 } },
    { id: "v_mavuong", name: "Bộ Ma Vương Bóng Tối", lux: 1, bonus: { hp: 450, atk: 10, def: 6 } },
    { id: "v_valky", name: "Bộ Nữ Chiến Binh Thần Thánh", lux: 1, bonus: { hp: 450, atk: 10, def: 6 } },
    { id: "v_daisu", name: "Bộ Đại Thiên Sứ", lux: 1, bonus: { hp: 500, atk: 11, def: 6 } },
    { id: "v_huyet", name: "Bộ Huyết Nguyệt Ma Mị", lux: 1, bonus: { hp: 550, atk: 12, def: 6 } },
    { id: "v_6canh", name: "Bộ Thiên Thần Sáu Cánh", lux: 1, bonus: { hp: 600, atk: 13, def: 7 } },
    { id: "v_lucifer", name: "Bộ Lucifer Chúa Tể Địa Ngục", lux: 1, bonus: { hp: 700, atk: 15, def: 8 } },
    { id: "v_nuthan", name: "Bộ Nữ Thần Tối Thượng", lux: 1, bonus: { hp: 700, atk: 15, def: 8 } },
  ];
  var SLOTS = [["rider", "Nhân vật"], ["set", "Bộ đồ"], ["hat", "Mũ"], ["shirt", "Áo"], ["armor", "Giáp xe"], ["acc", "Phụ kiện"], ["back", "Sau lưng"], ["pet", "Thú cưng"]];
  // Map themes: sky, far hills, ground layers (top, soil, deep), crater rim, decorations.
  var THEMES = [
    { name: "Đồng Cỏ Mây", bg: "bg_0", sky: ["#6cc0ff", "#e4f6ff"], hill: "#8fd0a0", hill2: "#5fae7c", top: [104, 198, 64], soil: [158, 110, 64], deep: [104, 70, 44], rim: "rgba(60,35,15,.55)", kind: "hills", deco: "meadow", sun: "#fff3b0", water: "#4aa8e8" },
    { name: "Đảo Bay", bg: "bg_1", sky: ["#4f8ff0", "#ffe3bd"], hill: "#a6c0ee", hill2: "#7f9fda", top: [120, 205, 80], soil: [176, 134, 82], deep: [124, 92, 60], rim: "rgba(70,45,20,.55)", kind: "islands", deco: "palm", sun: "#fff0a0", water: "#3b7fd8" },
    { name: "Băng Tuyết", bg: "bg_2", sky: ["#8fbde8", "#f2f8ff"], hill: "#d3e3f4", hill2: "#aecbe8", top: [246, 250, 255], soil: [150, 190, 225], deep: [90, 130, 175], rim: "rgba(30,60,100,.45)", kind: "valley", deco: "pine", sun: "#ffffff", water: "#6fb3e8" },
    { name: "Sa Mạc Đỏ", bg: "bg_3", sky: ["#f69a4c", "#ffe6b3"], hill: "#eaa57a", hill2: "#d47e55", top: [238, 184, 104], soil: [208, 124, 72], deep: [152, 82, 50], rim: "rgba(90,40,15,.5)", kind: "cliffs", deco: "cactus", sun: "#fff1b8", water: "#3aa6b8" },
    { name: "Núi Lửa", bg: "bg_4", sky: ["#2e1426", "#c4503a"], hill: "#5a2a2a", hill2: "#3d1b1f", top: [96, 82, 82], soil: [72, 56, 56], deep: [45, 35, 38], rim: "rgba(255,120,40,.6)", kind: "hills", deco: "lava", sun: "#ff7a3a", water: "#ff5a1f" },
    { name: "Hang Pha Lê", sky: ["#180f3c", "#523e98"], hill: "#3b2f70", hill2: "#2a2058", top: [160, 128, 238], soil: [92, 72, 152], deep: [55, 45, 100], rim: "rgba(200,170,255,.5)", kind: "islands", deco: "crystal", sun: "#d9ccff", water: "#6b4cff" },
    { name: "Vườn Kẹo", bg: "bg_6", sky: ["#ff9ed2", "#fff0f8"], hill: "#ffc9e3", hill2: "#f7a6cf", top: [255, 140, 190], soil: [196, 120, 92], deep: [150, 86, 70], rim: "rgba(120,50,60,.45)", kind: "hills", deco: "candy", sun: "#fff7c8", water: "#7ad7f0" },
    { name: "Đêm Giao Thừa", bg: "bg_7", sky: ["#141033", "#3a1f4a"], hill: "#2c2250", hill2: "#1d1840", top: [196, 64, 64], soil: [120, 72, 60], deep: [70, 44, 40], rim: "rgba(255,200,80,.5)", kind: "islands", deco: "lantern", sun: "#ffe9a8", water: "#3a5cff" },
  ];
  var LEVELS = [
    { name: "Dễ", wind: 8 }, { name: "Trung bình", wind: 14 }, { name: "Khó", wind: 20 }, { name: "Rất khó", wind: 26 },
  ];
  var REWARD = [600, 1200, 2200, 4000];
  // Pictures made with Gemini by the game's owner (img/*.webp). hx/hw/ht = head centre, width and top (0..1 of the picture).
  // Where a hat sits on each rider picture: [x of the head centre, y of the hat band, skull width] as parts of the picture.
  var HEAD = { ty: [0.56, 0.20, 0.42], suu: [0.57, 0.15, 0.40], dan: [0.55, 0.13, 0.48], mao: [0.60, 0.14, 0.48], thin: [0.58, 0.17, 0.42], ti: [0.66, 0.10, 0.48],
    ngo: [0.66, 0.14, 0.40], mui: [0.52, 0.14, 0.50], than: [0.52, 0.12, 0.46], dau: [0.58, 0.17, 0.44], tuat: [0.52, 0.12, 0.48], hoi: [0.60, 0.12, 0.46] };
  // VIP hats: [x of the band centre, band width, band bottom] as parts of the hat picture (horns and wings stick out past the band).
  // A 4th value 1 = helmet or hood: the third value is where the face opening starts; the part below it is drawn behind the head.
  var HATB = {"h_6canh":[0.491,0.687,0.983],"h_daisu":[0.5,0.56,0.66,1],"h_huyet":[0.498,0.9,0.981],"h_lucifer":[0.498,0.761,0.984],"h_mavuong":[0.5,0.6,0.65,1],"h_nuthan":[0.496,0.939,0.98],"h_quyen":[0.498,0.891,0.985],"h_sanga":[0.5,0.62,0.44,1],"h_thsu":[0.496,0.739,0.979],"h_valky":[0.45,0.56,0.57,1],"h_ninja":[0.36,0.62,0.38],"h_lan":[0.5,0.62,0.56,1],"h_hiep":[0.5,0.8,0.9],"h_non":[0.5,0.9,0.82]};
  var META = {"c_dan": {"w": 252, "h": 300, "hx": 0.51, "hw": 0.583, "ht": 0.003}, "c_dau": {"w": 192, "h": 300, "hx": 0.594, "hw": 0.625, "ht": 0.003}, "c_hoi": {"w": 228, "h": 300, "hx": 0.507, "hw": 0.636, "ht": 0.003}, "c_mao": {"w": 193, "h": 300, "hx": 0.575, "hw": 0.746, "ht": 0.003}, "c_mui": {"w": 214, "h": 300, "hx": 0.488, "hw": 0.762, "ht": 0.003}, "c_ngo": {"w": 232, "h": 300, "hx": 0.677, "hw": 0.543, "ht": 0.003}, "c_suu": {"w": 237, "h": 300, "hx": 0.458, "hw": 0.738, "ht": 0.003}, "c_than": {"w": 262, "h": 300, "hx": 0.559, "hw": 0.561, "ht": 0.003}, "c_thin": {"w": 215, "h": 300, "hx": 0.519, "hw": 0.674, "ht": 0.003}, "c_ti": {"w": 214, "h": 300, "hx": 0.57, "hw": 0.682, "ht": 0.003}, "c_tuat": {"w": 219, "h": 300, "hx": 0.532, "hw": 0.909, "ht": 0.003}, "c_ty": {"w": 229, "h": 300, "hx": 0.476, "hw": 0.803, "ht": 0.003}};
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  // A mount's numbers with the rider and the worn gear added. eq = { rider, hat, shirt, armor, acc }.
  function stats(vi, eq) {
    var V = VEH[vi], s = { hp: V.hp, atk: V.atk, def: V.def, move: V.move };
    eq = eq || {};
    var parts = [find(RIDERS, eq.rider)];
    ["hat", "shirt", "armor", "acc", "back", "pet"].forEach(function (k) { parts.push(find(GEAR, eq[k])); });
    setsOn(eq).forEach(function (st) { parts.push(st.bonus); });
    parts.forEach(function (p) { if (!p) return; s.hp += p.hp || 0; s.atk += p.atk || 0; s.def += p.def || 0; s.move += p.move || 0; });
    s.def = Math.min(40, s.def);
    return s;
  }
  // pieces whose Gemini picture is already in img/ (the rest show an emoji until it arrives)
  var HAVE = {};
  "h_thsu s_thsu a_thsu c_thsu k_thsu p_thsu h_sanga s_sanga a_sanga c_sanga k_sanga p_sanga h_quyen s_quyen a_quyen c_quyen k_quyen p_quyen h_mavuong s_mavuong a_mavuong c_mavuong k_mavuong p_mavuong h_valky s_valky a_valky c_valky k_valky p_valky h_daisu s_daisu a_daisu c_daisu k_daisu p_daisu h_huyet s_huyet a_huyet c_huyet k_huyet p_huyet h_6canh s_6canh a_6canh c_6canh k_6canh p_6canh h_lucifer s_lucifer a_lucifer c_lucifer k_lucifer p_lucifer h_nuthan s_nuthan a_nuthan c_nuthan k_nuthan p_nuthan".split(" ").forEach(function (k) { HAVE[k] = 1; });
  "h_lan s_tet c_lixi h_hiep s_hiep k_choang h_vutru s_vutru k_tenlua h_cuop s_cuop c_kiemgo h_ninja s_ninja c_phitieu h_bep s_bep c_chao h_caobo s_caobo c_daythung h_noel s_noel k_tuiqua c_kinhtron c_kinh c_ngoctrai k_canhvang k_canhrong c_halo k_dentroi k_hoaquang c_no p_may p_sao p_long p_ca p_phuong p_dom p_gau p_sua p_rong".split(" ").forEach(function (k) { HAVE[k] = 1; });
  function setPieces(id) { return GEAR.filter(function (g) { return g.set === id; }); }
  function setsOn(eq) {
    eq = eq || {};
    return SETS.filter(function (st) { return setPieces(st.id).every(function (g) { return eq[g.slot] === g.id; }); });
  }
  return { HEAD: HEAD, HATB: HATB, HAVE: HAVE, SETS: SETS, setPieces: setPieces, setsOn: setsOn, META: META, VEH: VEH, ITEMS: ITEMS, RIDERS: RIDERS, GEAR: GEAR, SLOTS: SLOTS, THEMES: THEMES, LEVELS: LEVELS, REWARD: REWARD, find: find, stats: stats };
})();
