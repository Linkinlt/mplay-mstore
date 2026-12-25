/* Thẻ Hồn Việt – data: cards, fusions, duelists, story (Phần 1, giai đoạn 1: chương 1–2).
 * Every name and picture is our own. ES5. */
var THV = (function () {
  "use strict";
  // hệ (card families)
  var TYPES = {
    cb: { name: "Chiến Binh", icon: "🛡️", col: "#b8433a" },
    lt: { name: "Linh Thú", icon: "🐾", col: "#3f8f3a" },
    bt: { name: "Bắc Triều", icon: "⚔️", col: "#5a5560" },
    rt: { name: "Rồng · Thủy Tộc", icon: "🐉", col: "#2a72b8" },
    dt: { name: "Danh Tướng", icon: "👑", col: "#c08a12" },
    ym: { name: "Yêu Ma", icon: "👹", col: "#7d3aa0" },
    cm: { name: "Chim Muông", icon: "🪶", col: "#d06a1a" },
    tl: { name: "Thần Linh", icon: "✨", col: "#c9a227" },
    cc: { name: "Cây Cỏ", icon: "🌿", col: "#178a72" },
    ds: { name: "Đạo Sĩ", icon: "🔮", col: "#5b4bc4" },
    spell: { name: "Phép", icon: "📜", col: "#1f8a5a" },
    trap: { name: "Bẫy", icon: "🪤", col: "#a02a5a" },
    equip: { name: "Trang bị", icon: "🗡", col: "#7a6a3a" },
    field: { name: "Địa hình", icon: "🏞", col: "#3a7a6a" },
  };
  // Ngũ Hành: each one beats the next in this ring (Kim → Mộc → Thổ → Thủy → Hỏa → Kim)
  var ELEM = {
    kim: { name: "Kim", icon: "⚙️", col: "#e8e8f0", beats: "moc" },
    moc: { name: "Mộc", icon: "🌳", col: "#5fd06a", beats: "tho" },
    tho: { name: "Thổ", icon: "⛰️", col: "#d8a040", beats: "thuy" },
    thuy: { name: "Thủy", icon: "💧", col: "#4aa8ff", beats: "hoa" },
    hoa: { name: "Hỏa", icon: "🔥", col: "#ff6040", beats: "kim" },
  };
  var RAR = { T: { name: "Thường", col: "#c8c8c8" }, H: { name: "Hiếm", col: "#5ab0ff" }, R: { name: "Rất hiếm", col: "#c070ff" }, L: { name: "Huyền thoại", col: "#ffcf40" } };

  // id: [name, type, atk, def, star, elem1, elem2, rarity, icon, lore]
  var M = {
    1: ["Dân Binh Làng Đồng", "cb", 600, 500, 2, "tho", "kim", "T", "🧑‍🌾", "Cày ruộng ban ngày, cầm giáo giữ làng ban đêm."],
    2: ["Lính Nỏ Văn Lang", "cb", 800, 400, 2, "moc", "kim", "T", "🏹", "Mũi tên đồng tẩm nhựa cây rừng."],
    3: ["Thủy Binh Lạc Việt", "cb", 700, 700, 2, "thuy", "kim", "T", "🚣", "Bơi giỏi như rái cá, chèo thuyền độc mộc."],
    4: ["Lính Khiên Đồng", "cb", 400, 1100, 3, "kim", "tho", "T", "🛡", "Tấm khiên đồng khắc hình chim Lạc."],
    5: ["Đô Vật Làng", "cb", 900, 500, 3, "tho", "hoa", "T", "🤼", "Vô địch hội làng ba năm liền."],
    6: ["Thợ Săn Rừng", "cb", 1000, 600, 3, "moc", "hoa", "T", "🪓", "Theo dấu hổ qua bảy ngọn đồi."],
    7: ["Voi Chiến", "cb", 1300, 1200, 4, "tho", "moc", "H", "🐘", "Một bước chân, cả bãi chiến rung chuyển."],
    8: ["Trâu Đồng", "lt", 700, 900, 2, "tho", "moc", "T", "🐃", "Hiền lành, nhưng húc thì không ai đỡ nổi."],
    9: ["Hổ Núi Tản", "lt", 1100, 700, 3, "moc", "hoa", "T", "🐅", "Chúa sơn lâm của dãy Ba Vì."],
    10: ["Khỉ Rừng", "lt", 500, 400, 1, "moc", "thuy", "T", "🐒", "Nhanh tay lấy trộm chuối của lính gác."],
    11: ["Ngựa Sắt", "lt", 1200, 900, 4, "kim", "hoa", "H", "🐎", "Đúc từ sắt cả làng góp lại, chờ người cưỡi."],
    12: ["Voi Trắng Chín Ngà", "lt", 1400, 1300, 4, "kim", "tho", "H", "🐘", "Sính lễ quý nhất dâng vua Hùng."],
    13: ["Rùa Đá Nhỏ", "lt", 300, 1300, 3, "thuy", "tho", "T", "🐢", "Ngủ một giấc, tỉnh dậy đã trăm năm."],
    14: ["Gấu Đen", "lt", 1200, 1000, 4, "tho", "moc", "T", "🐻", "Cào một cái đổ cả gốc cây."],
    15: ["Cá Sấu Sông Hồng", "rt", 1000, 900, 3, "thuy", "tho", "T", "🐊", "Nằm im như khúc gỗ dưới bãi bồi."],
    16: ["Thuồng Luồng", "rt", 1300, 800, 4, "thuy", "hoa", "T", "🐍", "Quẫy đuôi làm vỡ cả đê."],
    17: ["Cá Chép Vượt Vũ Môn", "rt", 600, 500, 2, "thuy", "kim", "T", "🐟", "Ngày đêm vượt thác, mơ một ngày hóa rồng."],
    18: ["Rồng Lạc", "rt", 1900, 1500, 6, "thuy", "hoa", "H", "🐉", "Rồng thiêng khắc trên mặt trống đồng."],
    19: ["Ngư Tinh", "ym", 1400, 1000, 5, "thuy", "kim", "H", "🦑", "Yêu quái biển Đông, nuốt thuyền như nuốt lá."],
    20: ["Chim Lạc", "cm", 900, 600, 3, "hoa", "moc", "T", "🕊️", "Cánh dài, mỏ dài, bay quanh ngôi sao trống đồng."],
    21: ["Cò Trắng Đồng Lúa", "cm", 500, 600, 2, "moc", "thuy", "T", "🦢", "Lặn lội bờ sông, nuôi con khôn lớn."],
    22: ["Đại Ưng", "cm", 1200, 800, 4, "kim", "hoa", "T", "🦅", "Mắt nhìn rõ con thỏ từ đỉnh núi."],
    23: ["Quạ Đen", "cm", 700, 300, 2, "hoa", "thuy", "T", "🐦", "Kêu ba tiếng báo điềm lạ."],
    24: ["Cây Tre Trăm Đốt", "cc", 800, 1400, 4, "moc", "kim", "T", "🎋", "Khắc nhập, khắc xuất!"],
    25: ["Hoa Sen Hồ Tây", "cc", 400, 900, 2, "thuy", "moc", "T", "🪷", "Gần bùn mà chẳng hôi tanh mùi bùn."],
    26: ["Cây Đa Thần", "cc", 700, 1600, 4, "moc", "tho", "H", "🌳", "Bóng mát đầu làng, nơi thần cây trú ngụ."],
    27: ["Dưa Hấu An Tiêm", "cc", 300, 700, 1, "moc", "tho", "T", "🍉", "Ruột đỏ, hạt đen, ngọt như đường phèn."],
    28: ["Thầy Địa Lý", "ds", 800, 900, 3, "tho", "kim", "T", "🧭", "Xem thế đất, chọn chỗ dựng làng."],
    29: ["Tiên Ông Râu Bạc", "ds", 1000, 1200, 4, "kim", "moc", "T", "🧙", "Hiện ra mỗi khi người tốt gặp nạn."],
    30: ["Pháp Sư Phong Ấn", "ds", 1300, 1100, 5, "hoa", "kim", "H", "🔮", "Một lá bùa trói được cả yêu tinh."],
    31: ["Chằn Tinh Non", "ym", 1100, 900, 4, "tho", "hoa", "T", "👹", "Còn nhỏ đã đòi ăn thịt người mỗi năm."],
    32: ["Hồ Ly Tinh", "ym", 1000, 800, 4, "hoa", "moc", "T", "🦊", "Hóa thành cô gái đẹp ven rừng."],
    33: ["Giáp Binh Ân", "bt", 900, 800, 3, "kim", "tho", "T", "💂", "Lính giặc Ân giáp sắt, mặt lạnh như băng."],
    34: ["Chiến Xa Đồng", "bt", 1100, 1000, 4, "kim", "hoa", "T", "🛞", "Bánh xe gắn lưỡi đao, nghiến nát ruộng lúa."],
    35: ["Cung Thủ Ân", "bt", 1000, 500, 3, "kim", "moc", "T", "🎯", "Bắn tên lửa từ xa trăm bước."],
    36: ["Kỵ Binh Ân", "bt", 1300, 900, 4, "hoa", "kim", "T", "🏇", "Ngựa phương Bắc chạy nhanh như gió."],
    37: ["Thiết Kỵ Ân", "bt", 2300, 1800, 7, "kim", "hoa", "R", "🐴", "Kỵ binh sắt tinh nhuệ nhất của giặc Ân."],
    38: ["Thiết Diện Tướng", "bt", 2800, 2200, 8, "kim", "hoa", "L", "👺", "Đại tướng mặt sắt, Hắc Đế sai xuống đất Văn Lang."],
    39: ["Hắc Hồn Binh", "bt", 1500, 1200, 5, "hoa", "kim", "H", "👤", "Binh lính làm từ bóng tối của Hắc Đế."],
    40: ["Lang Liêu", "dt", 1200, 1400, 4, "tho", "moc", "H", "🍙", "Hoàng tử nghèo làm bánh vuông bánh tròn dâng vua."],
    41: ["Chử Đồng Tử", "dt", 1000, 1500, 4, "thuy", "moc", "H", "🎐", "Chàng đánh cá nghèo gặp công chúa trên bãi cát."],
    42: ["Mai An Tiêm", "dt", 1300, 1100, 4, "moc", "tho", "H", "🏝", "Bị đày ra đảo hoang vẫn trồng được dưa ngọt."],
    43: ["Cậu Bé Làng Gióng", "dt", 500, 500, 2, "kim", "tho", "H", "👦", "Ba tuổi chưa biết nói, nghe tin giặc thì vươn vai."],
    44: ["Sơn Tinh", "tl", 2400, 2000, 7, "tho", "moc", "R", "⛰️", "Vẫy tay một cái, núi đồi mọc lên chặn nước."],
    45: ["Thủy Tinh", "rt", 2400, 1900, 7, "thuy", "hoa", "R", "🌊", "Hô mưa gọi gió, dâng nước đánh Sơn Tinh."],
    46: ["Lạc Long Quân", "tl", 2900, 2300, 8, "thuy", "hoa", "L", "🐲", "Cha Rồng, vua của biển cả."],
    47: ["Âu Cơ", "tl", 2600, 2500, 8, "moc", "hoa", "L", "🧚", "Mẹ Tiên, sinh ra trăm trứng."],
    48: ["Kim Quy", "tl", 1500, 2500, 6, "thuy", "kim", "R", "🐢", "Rùa Vàng thần, thầy dẫn đường của Đồng."],
    49: ["Tiên Nữ Núi", "tl", 1200, 1300, 4, "moc", "thuy", "H", "🧝", "Hát một câu, chim muông cả rừng lặng nghe."],
    50: ["Linh Hồn Trống Đồng", "ds", 1100, 1100, 4, "kim", "tho", "H", "🥁", "Tiếng trống ngàn năm còn vang trong lòng đất."],
    // ---- fusion results (also drop rarely)
    51: ["Kỵ Binh Trâu", "cb", 1400, 1100, 4, "tho", "kim", "T", "🐂", "Lính làng cưỡi trâu ra trận."],
    52: ["Hổ Kỵ Sĩ", "cb", 1800, 1300, 5, "moc", "hoa", "H", "🐯", "Dũng sĩ cưỡi hổ dữ, giặc trông thấy đã chạy."],
    53: ["Long Kỵ Sĩ", "rt", 2200, 1700, 6, "thuy", "kim", "H", "🐉", "Chiến binh cưỡi rồng, lướt trên sóng dữ."],
    54: ["Ưng Lửa", "cm", 1600, 1000, 5, "hoa", "kim", "T", "🔥", "Đôi cánh bốc lửa giữa trời."],
    55: ["Hỏa Phượng", "cm", 2100, 1500, 6, "hoa", "kim", "H", "🦚", "Chết đi trong lửa, sống lại trong lửa."],
    56: ["Sơn Thần Hổ", "lt", 2300, 1800, 6, "moc", "tho", "H", "🐅", "Hổ được thầy pháp ban cho thần lực núi rừng."],
    57: ["Mộc Tinh Cổ Thụ", "cc", 1700, 1900, 5, "moc", "tho", "H", "🌲", "Cây nghìn năm thành tinh, rễ quấn chặt kẻ địch."],
    58: ["Thủy Quái Đầm Lầy", "rt", 1900, 1400, 6, "thuy", "hoa", "H", "🐊", "Ẩn dưới bùn, chỉ lộ đôi mắt đỏ."],
    59: ["Đại Bàng Yêu", "ym", 1800, 1300, 6, "hoa", "kim", "H", "🦅", "Đại bàng tinh cắp người bay về hang."],
    60: ["Hiệp Sĩ Bùa", "cb", 1500, 1300, 5, "kim", "hoa", "T", "📿", "Giáp đeo đầy bùa hộ mệnh của thầy pháp."],
    61: ["Hươu Sao Rừng", "lt", 1300, 1200, 4, "moc", "thuy", "T", "🦌", "Chạy nhanh qua rừng, không để lại dấu."],
    62: ["Kỳ Lân Xanh", "lt", 2000, 1800, 6, "moc", "thuy", "H", "🦄", "Chỉ hiện ra khi đất nước thái bình."],
    63: ["Đại Quân Ân", "bt", 1700, 1500, 5, "kim", "tho", "T", "🚩", "Rừng giáo mác kéo dài mấy dặm."],
    64: ["Đảo Dưa Thần", "cc", 1600, 2000, 5, "moc", "thuy", "H", "🏝", "Hòn đảo phủ đầy dưa ngọt, nuôi cả một nhà."],
    65: ["Thánh Gióng Cưỡi Ngựa Sắt", "dt", 2800, 2000, 8, "kim", "hoa", "L", "🐎", "Nhổ tre đánh giặc, rồi bay về trời."],
    66: ["Thần Điểu Chim Lạc", "cm", 2500, 2000, 7, "hoa", "moc", "R", "🕊️", "Chim Lạc nhận tiếng gọi của trống đồng."],
    67: ["Sơn Tinh Rước Dâu", "tl", 3000, 2600, 9, "tho", "moc", "L", "🏔", "Voi chín ngà đi trước, núi đồi theo sau."],
    68: ["Thủy Tinh Nổi Giận", "rt", 3100, 2200, 9, "thuy", "hoa", "L", "🌊", "Sóng dâng ngập trời, năm nào cũng trở lại."],
    69: ["Bách Việt Tổ Linh", "tl", 3500, 3000, 9, "moc", "thuy", "L", "🌟", "Linh hồn tổ tiên trăm họ Việt."],
    70: ["Bóng Hắc Đế", "bt", 3300, 2800, 9, "hoa", "kim", "L", "🌑", "Một mảnh bóng tối của kẻ muốn nuốt phương Nam."],
  };
  // id: [name, kind, value, info, rarity, icon, extra]
  // kind: spell | trap | equip | field
  var S = {
    71: ["Bánh Chưng Bánh Giầy", "spell", "heal1000", "Hồi 1000 máu.", "T", "🍙"],
    72: ["Nồi Cơm Thạch Sanh", "spell", "heal2000", "Hồi 2000 máu.", "H", "🍚"],
    73: ["Mưa Tên Đồng", "spell", "burn500", "Trừ 500 máu đối thủ.", "T", "🏹"],
    74: ["Sấm Sét Trời Nam", "spell", "burn1000", "Trừ 1000 máu đối thủ.", "H", "⚡"],
    75: ["Nước Lũ Thủy Tinh", "spell", "flood", "Phá mọi lá quái của đối thủ có thủ dưới 1500.", "R", "🌧"],
    76: ["Hịch Ra Quân", "spell", "rally", "Chiến Binh và Danh Tướng của mình +500 công.", "H", "📯"],
    77: ["Gió Bấc Thổi Bay", "spell", "wind", "Phá hết phép và bẫy đang úp của đối thủ.", "T", "🌬"],
    78: ["Núi Tản Viên", "field", "fTan", "Địa hình: Thần Linh, Linh Thú, Cây Cỏ +500 công và thủ.", "H", "⛰"],
    79: ["Sông Hồng Mùa Lũ", "field", "fHong", "Địa hình: Rồng · Thủy Tộc và Yêu Ma +500 công và thủ.", "H", "🌊"],
    80: ["Rìu Đồng", "equip", 300, "Trang bị: +300 công và thủ cho mọi lá quái.", "T", "🪓", null],
    81: ["Nỏ Thần", "equip", 700, "Trang bị: +700 công và thủ cho Chiến Binh, Danh Tướng.", "R", "🏹", ["cb", "dt"]],
    82: ["Roi Sắt", "equip", 500, "Trang bị: +500 công và thủ cho Chiến Binh, Danh Tướng, Linh Thú.", "H", "🦯", ["cb", "dt", "lt"]],
    83: ["Ngọc Rồng Biển", "equip", 500, "Trang bị: +500 công và thủ cho Rồng · Thủy Tộc.", "H", "🔵", ["rt"]],
    84: ["Lông Chim Lạc", "equip", 400, "Trang bị: +400 công và thủ cho Chim Muông, Thần Linh.", "T", "🪶", ["cm", "tl"]],
    85: ["Phục Binh Mai Phục", "trap", "ambush", "Bẫy: phá lá tấn công có công từ 2000 trở lên.", "H", "🎋"],
    86: ["Cọc Ngầm Đáy Sông", "trap", "stakes", "Bẫy: phá lá Rồng · Thủy Tộc hoặc Bắc Triều vừa tấn công.", "H", "🪵"],
    87: ["Hố Chông Tre", "trap", "spikes", "Bẫy: phá lá tấn công có công từ 1500 trở xuống.", "T", "🕳"],
    88: ["Mặt Nạ Sắt", "trap", "mask", "Bẫy: chặn đòn đánh, đối thủ dừng tấn công lượt này.", "H", "🎭"],
    89: ["Lưới Tơ Nhện Thần", "trap", "web", "Bẫy: lá tấn công bị trừ 700 công.", "T", "🕸"],
  };

  var CARDS = {};
  Object.keys(M).forEach(function (k) {
    var a = M[k];
    CARDS[k] = { id: +k, name: a[0], kind: "m", type: a[1], atk: a[2], def: a[3], star: a[4], el: [a[5], a[6]], rar: a[7], icon: a[8], lore: a[9] };
  });
  Object.keys(S).forEach(function (k) {
    var a = S[k];
    CARDS[k] = { id: +k, name: a[0], kind: a[1], type: a[1], eff: a[2], info: a[3], rar: a[4], icon: a[5], only: a[6] || null, atk: 0, def: 0, star: 0 };
  });
  // 8-digit "mật mã" printed on each card (as in the old card games): fixed per card
  Object.keys(CARDS).forEach(function (k) {
    var n = (+k * 48271 * 7 + 13579246 + (+k) * (+k) * 911) % 100000000;
    CARDS[k].code = ("0000000" + n).slice(-8);
  });
  var IDS = Object.keys(CARDS).map(Number).sort(function (a, b) { return a - b; });

  // ------------------------------------------------------------------ fusions
  // a / b: "t:<type>" a family, "e:<elem>" a card that carries that element, or a card id.
  // res: results from weak to strong; the game gives the weakest one stronger than both cards.
  var FUSIONS = [
    { a: "t:rt", b: "t:cb", res: [53] },
    { a: "t:cm", b: "e:hoa", res: [54, 55] },
    { a: "t:lt", b: "t:ds", res: [56] },
    { a: "t:cb", b: "t:lt", res: [51, 52] },
    { a: "t:cc", b: "t:ds", res: [57] },
    { a: "t:rt", b: "t:ym", res: [58] },
    { a: "t:ym", b: "t:cm", res: [59] },
    { a: "t:cb", b: "t:ds", res: [60] },
    { a: "t:lt", b: "t:cc", res: [61, 62] },
    { a: "t:bt", b: "t:bt", res: [36, 63, 39] },
    { a: "t:rt", b: "t:rt", res: [16, 18] },
    { a: "t:lt", b: "t:lt", res: [14, 12] },
    { a: "t:ym", b: "e:hoa", res: [32, 19] },
    // special ones (card + card): the legends
    { a: 11, b: 43, res: [65], special: "Ngựa sắt chờ người cưỡi… cậu bé ba tuổi vươn vai." },
    { a: 20, b: 50, res: [66], special: "Chim bay quanh ngôi sao, nghe tiếng trống gọi." },
    { a: 18, b: 49, res: [69], special: "Rồng biển gặp tiên núi: tổ tiên trăm họ." },
    { a: 12, b: 44, res: [67], special: "Sính lễ chín ngà đi trước, thần núi theo sau." },
    { a: 45, b: 16, res: [68], special: "Thần nước gọi cả loài rắn nước nổi sóng." },
    { a: 42, b: 27, res: [64], special: "Người bị đày gieo hạt dưa trên đảo hoang." },
  ];
  // simple hints shown in the Sổ Dung Hợp before a recipe is found
  function selName(s) {
    if (typeof s === "number") return CARDS[s].name;
    if (s.indexOf("t:") === 0) return "[" + TYPES[s.slice(2)].name + "]";
    return "[lá có hành " + ELEM[s.slice(2)].name + "]";
  }

  // ------------------------------------------------------------------ duelists
  // deck: [[id, copies], ...] (40 cards); drop tables in parts of 2048: n = Thường, sp = S-Công, sm = S-Mưu
  // ai: 0 easy (misses fusions, plays loosely), 1 normal, 2 sharp
  var D = {
    lac: { name: "Lạc Long Quân", icon: "🐲", ch: 1, ai: 0, silver: 30, title: "Cha Rồng · trận luyện tập",
      deck: [[1, 3], [2, 3], [3, 4], [8, 3], [10, 3], [15, 3], [17, 4], [21, 3], [25, 3], [13, 2], [16, 2], [71, 2], [73, 2], [80, 1], [87, 2]],
      n: [[3, 260], [17, 260], [15, 220], [13, 200], [16, 160], [25, 180], [21, 160], [71, 150], [73, 130], [87, 120], [83, 80], [18, 40], [48, 20], [45, 6], [46, 2]],
      sp: [[16, 400], [15, 300], [18, 240], [83, 200], [53, 160], [45, 60], [48, 60], [46, 4]],
      sm: [[83, 360], [71, 300], [87, 260], [13, 240], [79, 160], [48, 80], [75, 30], [46, 4]] },
    auco: { name: "Âu Cơ", icon: "🧚", ch: 1, ai: 0, silver: 30, title: "Mẹ Tiên · trận luyện tập",
      deck: [[1, 2], [2, 3], [6, 2], [9, 3], [10, 3], [20, 3], [21, 3], [24, 3], [25, 3], [27, 3], [26, 2], [29, 2], [71, 2], [84, 2], [87, 2], [77, 2]],
      n: [[20, 240], [21, 220], [24, 220], [25, 200], [27, 200], [9, 180], [26, 120], [29, 120], [84, 120], [71, 120], [49, 60], [78, 40], [66, 6], [47, 2]],
      sp: [[9, 360], [20, 300], [26, 260], [54, 220], [49, 160], [61, 140], [66, 40], [47, 4]],
      sm: [[84, 360], [78, 260], [24, 260], [49, 240], [29, 200], [57, 120], [66, 30], [47, 4]] },
    bong: { name: "Bóng Hắc Đế", icon: "🌑", ch: 1, ai: 2, silver: 60, title: "Bóng tối từ phương Bắc",
      deck: [[39, 4], [36, 4], [34, 4], [33, 4], [35, 4], [37, 2], [63, 3], [70, 1], [19, 3], [32, 3], [88, 2], [85, 2], [74, 2], [75, 2]],
      n: [[33, 300], [35, 260], [34, 240], [36, 220], [39, 160], [88, 140], [74, 100], [19, 100], [63, 80], [37, 20], [70, 1]],
      sp: [[39, 400], [63, 340], [37, 120], [74, 200], [19, 200], [70, 3]],
      sm: [[88, 400], [85, 300], [75, 100], [74, 200], [39, 200], [37, 60], [70, 3]] },
    langlieu: { name: "Lang Liêu", icon: "🍙", ch: 2, ai: 1, silver: 40, title: "Hoàng tử làm bánh",
      deck: [[1, 3], [4, 3], [5, 3], [8, 3], [14, 2], [24, 3], [25, 2], [26, 2], [27, 3], [28, 3], [40, 1], [29, 2], [71, 3], [82, 1], [87, 3], [80, 3]],
      n: [[1, 200], [4, 200], [5, 200], [8, 180], [28, 180], [27, 160], [71, 200], [80, 160], [14, 120], [26, 100], [29, 100], [82, 40], [40, 18], [72, 6]],
      sp: [[14, 360], [5, 300], [82, 260], [51, 260], [26, 200], [40, 120], [72, 40]],
      sm: [[71, 400], [80, 300], [87, 300], [29, 260], [28, 200], [40, 100], [72, 40]] },
    chu: { name: "Chử Đồng Tử", icon: "🎐", ch: 2, ai: 1, silver: 40, title: "Chàng đánh cá bãi Tự Nhiên",
      deck: [[3, 4], [13, 3], [15, 3], [16, 2], [17, 3], [21, 3], [25, 3], [29, 3], [41, 1], [49, 1], [28, 2], [83, 2], [71, 2], [86, 2], [79, 1], [89, 3], [73, 2]],
      n: [[3, 220], [15, 200], [17, 200], [21, 180], [25, 180], [13, 160], [29, 140], [89, 160], [86, 100], [83, 100], [16, 100], [79, 40], [41, 18], [49, 18]],
      sp: [[16, 360], [15, 280], [83, 260], [58, 200], [53, 160], [41, 100], [49, 80], [79, 60]],
      sm: [[86, 360], [89, 300], [79, 200], [29, 260], [49, 140], [41, 100], [72, 30], [75, 20]] },
    antiem: { name: "Mai An Tiêm", icon: "🏝", ch: 2, ai: 1, silver: 40, title: "Người trồng dưa đảo hoang",
      deck: [[2, 3], [6, 3], [9, 3], [10, 3], [20, 3], [22, 2], [23, 3], [24, 3], [26, 2], [27, 4], [42, 1], [32, 2], [84, 2], [87, 2], [77, 2], [71, 2]],
      n: [[27, 240], [10, 200], [23, 180], [20, 180], [6, 180], [9, 160], [24, 160], [22, 120], [84, 120], [77, 120], [26, 100], [32, 80], [42, 18], [64, 6]],
      sp: [[22, 360], [9, 300], [54, 260], [61, 220], [52, 160], [42, 100], [64, 40]],
      sm: [[84, 360], [77, 300], [87, 260], [26, 240], [57, 120], [42, 100], [64, 40]] },
    sontinh: { name: "Sơn Tinh", icon: "⛰", ch: 2, ai: 2, silver: 70, title: "Thần núi Tản Viên",
      deck: [[7, 3], [9, 3], [12, 2], [14, 3], [24, 3], [26, 3], [29, 3], [30, 2], [49, 2], [56, 2], [57, 2], [61, 2], [78, 2], [82, 2], [44, 1], [85, 2], [76, 1], [72, 2]],
      n: [[14, 220], [24, 200], [26, 180], [7, 160], [29, 180], [9, 160], [61, 140], [49, 120], [78, 120], [82, 100], [12, 80], [30, 80], [56, 30], [44, 6]],
      sp: [[12, 320], [56, 300], [57, 260], [7, 240], [62, 160], [30, 140], [44, 30], [67, 3]],
      sm: [[78, 360], [82, 300], [85, 240], [76, 200], [49, 200], [30, 140], [44, 30], [67, 3]] },
    giong: { name: "Thánh Gióng", icon: "👦", ch: 2, ai: 2, silver: 80, title: "Thầy của thời Văn Lang",
      deck: [[1, 3], [2, 3], [5, 3], [6, 3], [7, 3], [11, 3], [43, 2], [52, 2], [60, 2], [24, 3], [82, 2], [81, 1], [76, 2], [85, 2], [88, 2], [71, 2], [80, 2]],
      n: [[5, 200], [6, 200], [7, 180], [24, 180], [60, 160], [80, 160], [82, 140], [76, 120], [11, 120], [43, 60], [52, 80], [88, 60], [81, 8]],
      sp: [[11, 340], [43, 300], [52, 280], [7, 240], [81, 60], [65, 4]],
      sm: [[82, 360], [76, 300], [88, 260], [24, 240], [81, 60], [43, 120], [65, 4]] },
    thietdien: { name: "Thiết Diện Tướng", icon: "👺", ch: 2, ai: 2, silver: 120, title: "Đại tướng giặc Ân",
      deck: [[33, 4], [34, 4], [35, 3], [36, 4], [39, 3], [63, 3], [37, 2], [38, 1], [19, 2], [31, 2], [80, 2], [85, 2], [88, 2], [74, 2], [86, 2], [77, 2]],
      n: [[33, 369], [34, 246], [35, 240], [36, 220], [80, 62], [39, 200], [63, 180], [31, 160], [77, 140], [86, 120], [74, 80], [37, 20], [38, 4]],
      sp: [[37, 31], [39, 400], [63, 340], [36, 300], [19, 200], [74, 200], [38, 4]],
      sm: [[88, 164], [85, 300], [86, 260], [74, 220], [80, 200], [75, 60], [37, 20], [38, 4]] },
  };

  // ------------------------------------------------------------------ story (chương 1–2)
  // scene lines: [who, text] — who: "" narrator, "dong", "sen", "kimquy" or a duelist key
  var PEOPLE = { dong: { name: "Đồng", icon: "🥁" }, sen: { name: "Tiểu Sen", icon: "🌸" }, kimquy: { name: "Kim Quy", icon: "🐢" } };
  var CHAPTERS = [
    { n: 1, name: "Con Rồng Cháu Tiên", sub: "Khởi nguồn", steps: [
      { pre: [["", "Thuở hồng hoang, giữa mặt trống đồng có một ngôi sao. Từ ngôi sao ấy, một linh hồn ra đời."], ["lac", "Con là Đồng, Hồn của Trống. Ta sẽ dạy con cách gọi hồn các lá bài."], ["dong", "Dạ! Con sẵn sàng rồi ạ!"]],
        duel: "lac", post: [["lac", "Giỏi lắm. Dung hợp hai lá cùng hợp nhau sẽ ra lá mạnh hơn. Hãy nhớ điều đó."]] },
      { pre: [["auco", "Mẹ dạy con thêm một điều: Ngũ Hành. Hành của con khắc hành đối thủ thì mạnh thêm 500."], ["dong", "Kim khắc Mộc, Mộc khắc Thổ, Thổ khắc Thủy, Thủy khắc Hỏa, Hỏa khắc Kim!"]],
        duel: "auco", post: [["auco", "Con đã thuộc bài. Nhưng mẹ cảm thấy có bóng tối đang tới gần…"]] },
      { pre: [["", "Bầu trời phương Bắc tối sầm. Một bóng đen khổng lồ phủ xuống đất Văn Lang."], ["bong", "Hồn Trống bé nhỏ… Nuốt được ngươi, phương Nam sẽ là của ta."], ["dong", "Ta không sợ ngươi!", "angry"]],
        duel: "bong", story: true,
        post: [["", "Đòn đánh của bóng tối làm hồn lực của Đồng vỡ vụn. Cậu chìm vào giấc ngủ dài trong lòng trống đồng…"], ["kimquy", "Ngủ đi, Đồng. Khi đất nước cần, con sẽ thức dậy."]] },
    ] },
    { n: 2, name: "Văn Lang", sub: "Thời Hùng Vương", steps: [
      { pre: [["", "Không biết bao nhiêu năm trôi qua. Tiếng trống hội làng đánh thức Đồng."], ["sen", "Ơ, cậu bé từ trong trống chui ra kìa! Tớ là Tiểu Sen. Cậu yếu xìu thế, đánh nổi ai không?"], ["dong", "Hồn lực của tớ… mất gần hết rồi. Phải luyện lại từ đầu thôi.", "sad"], ["langlieu", "Muốn luyện thì đấu với ta. Bánh của ta vuông như đất, tròn như trời!"]],
        duel: "langlieu", post: [["langlieu", "Cậu bé có hồn của tổ tiên. Lên đường đi, Văn Lang đang cần cậu."]] },
      { pre: [["chu", "Ta là Chử Đồng Tử. Bộ bài của ta toàn sông nước, cẩn thận kẻo ướt!"]], duel: "chu", post: [["sen", "Cậu mạnh lên thấy rõ đó Đồng!"]] },
      { pre: [["antiem", "Ra đảo hoang ta vẫn sống được. Thử xem cậu có trụ được trước bài của ta không!"]], duel: "antiem", post: [["antiem", "Hạt dưa này tặng cậu, gieo ở đâu cũng lớn."]] },
      { pre: [["sontinh", "Nghe nói có Hồn Trống thức dậy. Ta là thần núi, đấu với ta xem cậu đáng mặt không."]], duel: "sontinh", post: [["sontinh", "Được lắm! Giặc Ân đang kéo tới. Hãy tìm cậu bé làng Gióng."]] },
      { pre: [["", "Giặc Ân tràn xuống. Ở làng Gióng, cậu bé ba tuổi bỗng vươn vai đứng dậy."], ["giong", "Muốn đánh giặc cùng ta thì phải qua được ta trước!"]], duel: "giong",
        post: [["giong", "Ngươi xứng đáng. Ra trận thôi!"], ["kimquy", "Con đã lấy lại được một phần hồn lực. Trận lớn đang chờ."]] },
      { pre: [["thietdien", "Lũ man di phương Nam! Mặt sắt của ta không gì phá nổi!"], ["dong", "Đất này có hồn của tổ tiên. Ngươi về đi!", "angry"]], duel: "thietdien",
        post: [["", "Thiết Diện Tướng ngã ngựa. Giặc Ân tan chạy. Thánh Gióng cưỡi ngựa sắt bay lên trời."], ["sen", "Mình thắng rồi Đồng ơi!"], ["kimquy", "Còn nhiều thời đại nữa đang chờ con. (Chương 3 sẽ có ở bản sau.)"]] },
    ] },
  ];

  // cảnh giới (realm): from Hồn Lực
  var REALMS = [
    { name: "Hồn Khí", hl: 0, star: 4 }, { name: "Hồn Sĩ", hl: 80, star: 5 }, { name: "Hồn Sư", hl: 105, star: 6 }, { name: "Đại Hồn Sư", hl: 135, star: 7 },
    { name: "Hồn Linh", hl: 170, star: 8 }, { name: "Hồn Vương", hl: 210, star: 9 }, { name: "Hồn Hoàng", hl: 255, star: 10 }, { name: "Hồn Tông", hl: 305, star: 11 },
    { name: "Hồn Tôn", hl: 360, star: 12 }, { name: "Hồn Thánh", hl: 420, star: 12 },
  ];
  var START_DECK = [[1, 3], [2, 3], [3, 2], [4, 2], [5, 2], [8, 2], [10, 3], [13, 1], [17, 3], [20, 2], [21, 2], [23, 2], [25, 2], [27, 3], [28, 2], [71, 2], [73, 2], [80, 1], [87, 1]];

  return { TYPES: TYPES, ELEM: ELEM, RAR: RAR, CARDS: CARDS, IDS: IDS, FUSIONS: FUSIONS, selName: selName, DUELISTS: D, PEOPLE: PEOPLE, CHAPTERS: CHAPTERS, REALMS: REALMS, START_DECK: START_DECK };
})();
