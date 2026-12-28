// Bé Na Học Toán — shop items, room layout, texts.
// Room items: p = [x centre %, bottom %, height %, layer]; g = group (only the best owned one of a group shows).
var TOAN = (function () {
  var OUTFITS = [
    ["o1", "Đồ ngủ chấm bi", 0, 1], ["o2", "Áo phông quần yếm", 10, 2], ["o3", "Đồng phục", 15, 2],
    ["o4", "Bộ thể thao", 20, 3], ["o5", "Áo mưa và ủng", 20, 3], ["o6", "Váy hoa", 30, 4],
    ["o7", "Áo dài đỏ", 40, 5], ["o8", "Váy yếm dâu tây", 40, 5], ["o9", "Bộ thủy thủ", 45, 5],
    ["o10", "Váy tiệc tím", 50, 6], ["o11", "Áo len", 45, 5], ["o12", "Váy ba-lê", 55, 6],
    ["o13", "Váy tiên cánh bướm", 70, 7], ["o14", "Váy dạ hội xanh", 80, 8], ["o15", "Đồ ca sĩ", 90, 8],
    ["o16", "Váy tiên cá", 90, 8], ["o17", "Áo choàng phù thủy", 75, 7], ["o18", "Đồ cổ trang Việt", 85, 8],
    ["o19", "Váy công chúa hồng", 120, 10], ["o20", "Váy pha lê băng", 130, 11], ["o21", "Váy cầu vồng kỳ lân", 140, 11],
    ["o22", "Váy vàng hoàng gia", 160, 12], ["o23", "Váy sao đêm", 170, 13], ["o24", "Váy hoa anh đào", 180, 14]
  ];
  // [id, name, price, sang, room, [x, bottom, h, z], group]
  var HOME = [
    // phòng ngủ (r1)
    ["starlights", "Đèn dây ngôi sao", 25, 2, 1, [50, 80, 17, 1]],
    ["curtain", "Rèm ngôi sao", 15, 1, 1, [50, 36, 50, 2]],
    ["rainbow", "Tranh cầu vồng", 10, 1, 1, [25, 50, 17, 1]],
    ["bookshelf", "Kệ sách", 20, 2, 1, [7, 22, 36, 3]],
    ["wardrobe", "Tủ quần áo", 25, 2, 1, [90, 16, 58, 3]],
    ["desk", "Bàn học", 20, 2, 1, [72, 22, 28, 3]],
    ["moonlamp", "Đèn mặt trăng", 15, 1, 1, [8, 57.5, 12, 4]],
    ["vanity", "Bàn trang điểm", 60, 5, 1, [57, 24, 26, 3]],
    ["plant1", "Chậu cây", 8, 1, 1, [41, 24, 14, 3]],
    ["rug1", "Thảm lông", 15, 1, 1, [52, 3, 15, 4]],
    ["bed1", "Giường gỗ", 10, 1, 1, [23, 4, 36, 5], "bed"],
    ["bed2", "Giường công chúa", 80, 6, 1, [23, 4, 50, 5], "bed"],
    // phòng khách (r2)
    ["painting", "Tranh phong cảnh", 20, 2, 2, [87, 48, 16, 1]],
    ["clock", "Đồng hồ", 15, 1, 2, [14, 55, 14, 1]],
    ["tvcabinet", "Kệ ti vi", 30, 2, 2, [50, 23, 16, 3]],
    ["tv", "Ti vi", 50, 3, 2, [50, 36, 24, 4]],
    ["floorlamp", "Đèn cây", 20, 2, 2, [30, 22, 36, 3]],
    ["plant2", "Chậu cây lớn", 15, 1, 2, [70, 22, 24, 3]],
    ["fishtank", "Bể cá", 60, 4, 2, [91, 14, 34, 4]],
    ["piano", "Đàn piano", 90, 6, 2, [10, 14, 36, 4]],
    ["carpet", "Thảm lớn", 25, 2, 2, [50, 3, 16, 4]],
    ["sofa", "Sofa", 40, 3, 2, [33, 2, 28, 6]],
    ["beanbag", "Ghế lười", 25, 2, 2, [70, 4, 18, 6]],
    ["coffeetable", "Bàn trà", 20, 2, 2, [52, 4, 15, 7]],
    // phòng tắm (r3)
    ["bathshelf", "Kệ mỹ phẩm", 20, 2, 3, [36, 56, 10, 1]],
    ["shelllamp", "Đèn vỏ sò", 25, 2, 3, [50, 68, 12, 1]],
    ["towelrack", "Giá khăn", 15, 1, 3, [86, 38, 24, 2]],
    ["sink", "Bồn rửa và gương", 30, 2, 3, [60, 18, 52, 3]],
    ["toothcup", "Cốc bàn chải", 5, 1, 3, [67, 42.5, 8, 4]],
    ["washer", "Máy giặt", 40, 2, 3, [9, 12, 34, 4]],
    ["laundry", "Giỏ đồ", 10, 1, 3, [79, 12, 16, 4]],
    ["plant3", "Cây nhỏ", 8, 1, 3, [41, 18, 15, 4]],
    ["bathmat", "Thảm chân", 8, 1, 3, [57, 3, 12, 5]],
    ["tub1", "Bồn tắm", 40, 3, 3, [27, 4, 30, 6], "tub"],
    ["tub2", "Bồn tắm chân vàng", 100, 7, 3, [27, 4, 32, 6], "tub"],
    ["duck", "Vịt cao su", 5, 1, 3, [38, 4, 11, 7]],
    // nhà bếp (r4)
    ["chandelier", "Đèn chùm", 60, 4, 4, [50, 70, 28, 1]],
    ["pans", "Nồi chảo treo", 15, 1, 4, [26, 55, 15, 1]],
    ["cabinets", "Tủ bếp", 40, 3, 4, [79, 18, 48, 2]],
    ["fridge", "Tủ lạnh", 50, 3, 4, [7, 12, 50, 3]],
    ["stove", "Bếp nấu", 40, 3, 4, [24, 16, 30, 3]],
    ["oven", "Lò nướng", 35, 2, 4, [75, 39.5, 9, 3]],
    ["blender", "Máy xay", 15, 1, 4, [68.5, 39.5, 11, 3]],
    ["diningtable", "Bàn ăn", 35, 3, 4, [50, 3, 30, 5]],
    ["fruits", "Giỏ trái cây", 10, 1, 4, [44, 22, 10, 6]],
    ["cake", "Bánh kem", 20, 2, 4, [53, 22, 10, 6]],
    ["vase", "Lọ hoa", 15, 1, 4, [49.5, 23, 11, 5]],
    ["lemonade", "Bình nước chanh", 10, 1, 4, [91, 3, 14, 6]],
    // đồ chơi: bộ 1 phòng ngủ, bộ 2 phòng khách
    ["teddy", "Gấu bông", 20, 2, 1, [36, 12, 13, 6]],
    ["doll", "Búp bê", 25, 2, 1, [44, 5, 13, 6]],
    ["rockinghorse", "Ngựa gỗ", 30, 2, 1, [62, 4, 19, 6]],
    ["unicorn", "Kỳ lân bông", 40, 3, 1, [75, 2, 16, 7]],
    ["dollhouse", "Nhà búp bê", 80, 5, 1, [80, 9, 26, 5]],
    ["stroller", "Xe đẩy búp bê", 35, 2, 1, [93, 2, 20, 7]],
    ["xylophone", "Xylophone", 15, 1, 2, [87, 2, 9, 8]],
    ["blocks", "Xếp hình", 15, 1, 2, [57, 1, 10, 8]],
    ["balloons", "Bóng bay", 10, 1, 2, [41, 24, 30, 5]],
    ["robot", "Rô-bốt", 30, 2, 2, [80, 10, 16, 6]],
    ["toykitchen", "Bộ nấu ăn", 25, 2, 2, [61, 17, 16, 5]],
    ["tent", "Lều công chúa", 60, 4, 2, [7, 2, 30, 7]]
  ];
  var ROOM_CAT = { 1: "bed", 2: "liv", 3: "bath", 4: "kit" };
  var TOYS = { teddy: 1, doll: 1, rockinghorse: 1, unicorn: 1, dollhouse: 1, stroller: 1, xylophone: 1, blocks: 1, balloons: 1, robot: 1, toykitchen: 1, tent: 1 };
  // accessories: slot, anchor on the girl
  var ACC = [
    ["bow", "Nơ đỏ", 5, 1, "head"], ["catears", "Băng đô tai mèo", 15, 2, "head"], ["sunhat", "Mũ rộng vành", 25, 3, "head"],
    ["sunglasses", "Kính tim", 20, 2, "face"], ["tiara", "Vương miện", 90, 7, "head"], ["flowercrown", "Vòng hoa", 30, 3, "head"],
    ["handbag", "Túi xách", 35, 3, "hand"], ["pearls", "Vòng ngọc trai", 40, 4, "neck"], ["wand", "Đũa phép", 40, 3, "hand"],
    ["wings", "Cánh tiên", 60, 5, "back"], ["kitten", "Mèo con", 50, 4, "pet"], ["puppy", "Cún con", 50, 4, "pet"]
  ];
  var GEAR = [
    ["tripod", "Giá đỡ điện thoại", 0, 1], ["ringlight", "Đèn vòng", 30, 2], ["mic", "Micro hồng", 20, 2],
    ["ledheart", "Đèn LED trái tim", 40, 3], ["backdrop", "Phông lấp lánh", 60, 4], ["camera", "Máy quay xịn", 100, 6]
  ];
  var items = [], byId = {};
  function add(o) { items.push(o); byId[o.id] = o; }
  OUTFITS.forEach(function (a) { add({ id: a[0], name: a[1], price: a[2], sang: a[3], cat: "outfit" }); });
  HOME.forEach(function (a) {
    add({ id: a[0], name: a[1], price: a[2], sang: a[3], cat: TOYS[a[0]] ? "toy" : ROOM_CAT[a[4]], room: a[4], p: a[5], g: a[6] || "" });
  });
  ACC.forEach(function (a) { add({ id: a[0], name: a[1], price: a[2], sang: a[3], cat: "acc", slot: a[4] }); });
  GEAR.forEach(function (a) { add({ id: a[0], name: a[1], price: a[2], sang: a[3], cat: "gear" }); });

  return {
    items: items, byId: byId,
    cats: [["outfit", "👗 Quần áo"], ["acc", "🎀 Phụ kiện"], ["bed", "🛏 Phòng ngủ"], ["liv", "🛋 Phòng khách"],
      ["bath", "🛁 Phòng tắm"], ["kit", "🍳 Nhà bếp"], ["toy", "🧸 Đồ chơi"], ["gear", "📱 Đồ livestream"]],
    rooms: [[1, "🛏 Phòng ngủ"], [2, "🛋 Phòng khách"], [3, "🛁 Phòng tắm"], [4, "🍳 Nhà bếp"]],
    slots: [["head", "Trên đầu"], ["face", "Mắt kính"], ["neck", "Ở cổ"], ["hand", "Cầm tay"], ["back", "Sau lưng"], ["pet", "Thú cưng"]],
    titles: [[0, "Bé Mới Live"], [300, "Idol Nhí"], [2000, "Ngôi Sao Nhỏ"], [8000, "Siêu Sao Nhí"]],
    praise: ["Giỏi quá!", "Chính xác!", "Bé thông minh quá!", "Tuyệt vời!", "Đúng rồi, hay lắm!", "Siêu quá!", "Bé làm tốt lắm!"],
    comments: ["Bé Na xinh quá!", "Váy đẹp ghê!", "Thả tim nè! ❤", "Hát hay quá!", "Nhảy dễ thương ghê!", "Chào Na nha 👋",
      "Na ơi mình là fan nè!", "Đáng yêu quá trời!", "Phòng đẹp quá!", "Cute xỉu 😍", "Tặng Na bông hồng 🌹", "Na giỏi toán nữa đó!",
      "Nhạc vui ghê!", "Vỗ tay cho Na nào 👏", "Mai live nữa nha Na!", "Bạn mới vào nè!", "Na cười xinh ghê!", "Like cho Na 👍"],
    names: ["Bông", "Mít", "Su Su", "Cốm", "Bin", "Na Na", "Tũn", "Bơ", "Xoài", "Kem", "Thỏ", "Gấu", "Mây", "Sóc", "Bống", "Cún", "Mèo Ú", "Bé Bi", "Táo", "Hến"],
    objects: ["h_apple", "h_candy", "h_duck", "h_flower", "h_fish", "h_balloon"],
    words: ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín", "mười"]
  };
})();
TOAN.aspect = {"na_hello":0.618,"na_clap":0.532,"na_think":0.523,"na_sad":0.53,"na_jump":0.713,"na_star":0.529,"o1":0.469,"o2":0.468,"o3":0.475,"o4":0.472,"o5":0.474,"o6":0.501,"o7":0.511,"o8":0.523,"o9":0.516,"o10":0.53,"o11":0.516,"o12":0.549,"o13":0.687,"o14":0.574,"o15":0.528,"o16":0.593,"o17":0.528,"o18":0.543,"o19":0.735,"o20":0.714,"o21":0.716,"o22":0.712,"o23":0.719,"o24":0.724,"bed1":1.272,"bed2":0.997,"wardrobe":0.767,"desk":0.924,"moonlamp":0.746,"rug1":1.863,"bookshelf":0.749,"vanity":0.767,"curtain":1.021,"rainbow":1.232,"plant1":0.804,"starlights":1.515,"sofa":1.579,"beanbag":1.152,"tv":1.107,"coffeetable":1.346,"tvcabinet":1.724,"piano":1.008,"fishtank":0.895,"clock":0.94,"floorlamp":0.441,"carpet":2.679,"plant2":0.787,"painting":1.223,"tub1":1.523,"tub2":1.406,"sink":0.647,"duck":0.866,"towelrack":0.926,"bathmat":1.961,"washer":0.677,"laundry":1.034,"toothcup":0.699,"bathshelf":1.911,"plant3":0.706,"shelllamp":1.068,"fridge":0.625,"stove":0.821,"diningtable":1.554,"cabinets":0.892,"oven":1.258,"blender":0.582,"fruits":0.977,"cake":1.27,"pans":1.397,"vase":0.858,"chandelier":0.819,"lemonade":0.961,"teddy":0.853,"doll":0.68,"rockinghorse":1.058,"unicorn":0.857,"dollhouse":0.96,"stroller":0.843,"xylophone":1.339,"blocks":1.149,"balloons":0.697,"robot":0.663,"toykitchen":1.017,"tent":0.92,"bow":1.31,"catears":1.295,"sunhat":1.724,"sunglasses":2.379,"tiara":1.522,"flowercrown":2.308,"handbag":0.93,"pearls":1.229,"wand":0.81,"wings":1.22,"kitten":0.862,"puppy":0.886,"tripod":0.657,"ringlight":0.48,"mic":0.522,"ledheart":0.804,"backdrop":0.957,"camera":0.657,"g_rose":0.85,"g_heart":1.147,"g_clap":0.995,"g_like":1.054,"g_gift":0.928,"g_crown":1.256,"h_apple":0.869,"h_candy":1.083,"h_duck":0.772,"h_flower":0.704,"h_fish":1.33,"h_balloon":0.604};
