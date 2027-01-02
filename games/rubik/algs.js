/* Rubik: formula notes for players (beginner to advanced) and the move-notation reader. ES5. */
(function (root) {
  "use strict";
  // Face letter -> axis (0 x right, 1 y up, 2 z toward you), which side, and the turn direction for a clockwise turn.
  var FACE = { R: [0, 1, -1], L: [0, -1, 1], U: [1, 1, -1], D: [1, -1, 1], F: [2, 1, -1], B: [2, -1, 1] };
  var ROT = { x: [0, -1], y: [1, -1], z: [2, -1] };
  var NAME = { R: "PHẢI", L: "TRÁI", U: "TRÊN", D: "DƯỚI", F: "TRƯỚC", B: "SAU" };

  // Read "R U R' U2 r x'" into turns for an N×N cube (H = N - 1; layers are doubled coordinates).
  function parse(str, N) {
    var H = N - 1, out = [];
    String(str).replace(/[()]/g, " ").split(/\s+/).forEach(function (tok) {
      if (!tok) return;
      var m = /^([RLUDFBrludfbxyz])(2?)('?)(2?)$/.exec(tok);
      if (!m) return;
      var ch = m[1], times = m[2] || m[4] ? 2 : 1, prime = m[3] ? -1 : 1, t;
      if (ROT[ch]) t = { axis: ROT[ch][0], layer: null, dir: ROT[ch][1] * prime * times };
      else {
        var up = ch.toUpperCase(), f = FACE[up], layer = f[1] * H;
        t = { axis: f[0], layer: layer, dir: f[2] * prime * times };
        if (ch !== up && N > 2) t.layers = [layer, layer - f[1] * 2];
      }
      t.txt = tok;
      out.push(t);
    });
    return out;
  }
  function inverse(str) {
    return String(str).replace(/[()]/g, " ").split(/\s+/).filter(Boolean).reverse().map(function (tok) {
      if (/2'?$/.test(tok)) return tok.replace("'", "");
      return /'$/.test(tok) ? tok.slice(0, -1) : tok + "'";
    }).join(" ");
  }
  // Plain words for one move, shown under the big move letter while a formula plays.
  function say(tok) {
    var m = /^([RLUDFBrludfbxyz])(2?)('?)(2?)$/.exec(tok);
    if (!m) return "";
    var ch = m[1], two = m[2] || m[4], prime = m[3];
    if (ROT[ch]) {
      var how = { x: "lật cả khối như khi xoay mặt PHẢI", y: "quay cả khối như khi xoay mặt TRÊN", z: "nghiêng cả khối như khi xoay mặt TRƯỚC" }[ch];
      return "Quay cả khối: " + how + (two ? ", 2 lần" : prime ? ", nhưng theo chiều ngược lại" : "");
    }
    var up = ch.toUpperCase(), wide = ch !== up;
    return (wide ? "2 lớp bên " : "Mặt ") + NAME[up] + (two ? " xoay nửa vòng (2 lần)" : prime ? " xoay ngược chiều kim đồng hồ ⟲" : " xoay theo chiều kim đồng hồ ⟳") +
      " – nhìn thẳng vào mặt " + NAME[up].toLowerCase();
  }

  // ---------------------------------------------------------------- notes
  // Each group: title, intro; each item: name, alg (what to play), note. "demo" false = no animation (tips only).
  var GROUPS = [
    { id: "kyhieu", title: "1. Ký hiệu – đọc công thức", intro:
      "Cầm khối, nhìn thẳng vào mặt TRƯỚC.\n" +
      "R = mặt Phải · L = mặt Trái · U = mặt Trên · D = mặt Dưới · F = mặt Trước · B = mặt Sau.\n\n" +
      "Chỉ có chữ: xoay mặt đó 1/4 vòng theo chiều kim đồng hồ, khi nhìn thẳng vào chính mặt đó.\n" +
      "Có dấu ' (ví dụ R'): xoay ngược chiều kim đồng hồ.\n" +
      "Có số 2 (ví dụ U2): xoay nửa vòng, tức 2 lần liền.\n" +
      "Chữ thường (r): xoay 2 lớp bên phải cùng lúc.\n" +
      "x, y, z: quay cả khối, không xoay riêng mặt nào.\n\n" +
      "Mẹo: R đẩy mặt trước đi LÊN, R' kéo xuống. U đẩy mặt trước sang TRÁI, U' sang phải.",
      items: [
        { name: "R và R'", alg: "R R'", note: "Mặt phải: lên rồi xuống." },
        { name: "U và U'", alg: "U U'", note: "Mặt trên: sang trái rồi sang phải." },
        { name: "F và F'", alg: "F F'", note: "Mặt trước: như vặn vô-lăng sang phải rồi trái." },
        { name: "L, D, B", alg: "L L' D D' B B'", note: "Mặt trái, dưới, sau: nhìn thẳng vào mặt nào thì xoay theo chiều kim đồng hồ của mặt đó." },
        { name: "R2 U2", alg: "R2 U2", note: "Số 2 là xoay nửa vòng." },
        { name: "Quay cả khối y", alg: "y y'", note: "Cả khối quay theo mặt trên. Không tính là một bước xoay." },
      ] },
    { id: "nguoimoi", title: "2. Người mới: giải theo 7 bước", intro:
      "Cách dễ nhất: giải từng tầng, từ dưới lên. Chỉ cần nhớ khoảng 6 công thức.\n" +
      "Bước 1 tự làm bằng tay, không cần công thức. Từ bước 2, úp mặt TRẮNG xuống dưới, mặt VÀNG lên trên.",
      items: [
        { name: "Bước 1 · Dấu cộng trắng", alg: "", demo: false, note:
          "Để mặt trắng lên trên. Đưa 4 cạnh có màu trắng lên quanh tâm trắng thành dấu +.\n" +
          "Màu thứ hai của mỗi cạnh phải trùng màu tâm của mặt bên (cạnh trắng-đỏ nằm cạnh tâm đỏ).\n" +
          "Mẹo: đưa cạnh xuống tầng dưới, xoay tầng dưới cho màu bên trùng tâm, rồi xoay mặt đó 2 lần (F2) để đưa lên." },
        { name: "Bước 2 · Góc trắng", alg: "R U R' U'", note:
          "Lật khối: trắng xuống dưới. Tìm góc có màu trắng ở tầng trên, xoay U để nó nằm ngay trên chỗ cần vào (góc trước–phải).\n" +
          "Làm R U R' U' nhiều lần (1, 3 hoặc 5 lần) đến khi góc vào đúng và mặt trắng nằm dưới.\n" +
          "Công thức này hay gọi là \"sexy move\", dùng rất nhiều." },
        { name: "Bước 3 · Cạnh tầng giữa sang PHẢI", alg: "U R U' R' U' F' U F", note:
          "Tìm cạnh ở tầng trên KHÔNG có màu vàng. Xoay U để màu bên của nó trùng tâm mặt trước.\n" +
          "Nếu màu trên của cạnh trùng tâm mặt phải: dùng công thức này." },
        { name: "Bước 3 · Cạnh tầng giữa sang TRÁI", alg: "U' L' U L U F U' F'", note:
          "Như trên, nhưng màu trên của cạnh trùng tâm mặt trái.\n" +
          "Nếu cạnh bị kẹt sai ở tầng giữa: làm công thức một lần để đẩy nó lên, rồi làm lại." },
        { name: "Bước 4 · Dấu cộng vàng", alg: "F R U R' U' F'", note:
          "Nhìn mặt vàng: có thể là chấm, chữ L hoặc đường thẳng.\n" +
          "Chữ L: để chữ L ở góc trên–trái. Đường thẳng: để nằm ngang. Làm công thức.\n" +
          "Chấm: làm 1 lần thành chữ L, đặt lại rồi làm tiếp." },
        { name: "Bước 5 · Khớp cạnh vàng", alg: "R U R' U R U2 R' U", note:
          "Xoay U để có 2 cạnh khớp màu tâm bên. Để 2 cạnh khớp ở phía SAU và PHẢI rồi làm công thức (đã gồm cả U ở cuối).\n" +
          "Nếu 2 cạnh khớp đối diện nhau: làm 1 lần rồi tìm lại." },
        { name: "Bước 6 · Đưa góc vàng về đúng chỗ", alg: "U R U' L' U R' U' L", note:
          "Tìm góc đã nằm đúng chỗ (3 màu của nó trùng 3 mặt quanh nó, chưa cần đúng chiều). Để góc đó ở trước–phải rồi làm.\n" +
          "Làm 1–2 lần đến khi cả 4 góc đúng chỗ. Chưa có góc nào đúng: làm 1 lần ở đâu cũng được." },
        { name: "Bước 7 · Xoay góc vàng", alg: "R' D' R D R' D' R D", note:
          "Cầm khối, để góc cần xoay ở trước–phải–trên. Làm R' D' R D (2 hoặc 4 lần) đến khi màu vàng lên trên.\n" +
          "Chỉ xoay U để đưa góc kế tiếp vào chỗ trước–phải, KHÔNG quay cả khối. Giữa chừng khối trông rối là bình thường." },
      ] },
    { id: "f2l", title: "3. Nâng cao: F2L (gộp bước 2 và 3)", intro:
      "F2L: ghép góc trắng với cạnh tầng giữa thành một cặp rồi đưa vào cùng lúc. Nhanh hơn nhiều so với cách người mới.\n" +
      "4 trường hợp cơ bản dưới đây: cặp đã ghép sẵn ở tầng trên, chỉ việc đưa vào khe trước–phải.",
      items: [
        { name: "Cặp ở trên, đưa vào từ phải", alg: "U R U' R'", note: "Cặp nằm ở tầng trên phía trái, màu trắng của góc hướng sang phải." },
        { name: "Cặp ở trên, đưa vào từ trước", alg: "U' F' U F", note: "Giống trên nhưng đối xứng, đưa vào từ mặt trước." },
        { name: "Cặp đứng sẵn ở phải", alg: "R U R'", note: "Cặp đã nằm ngay trên khe, trắng hướng ra trước." },
        { name: "Cặp đứng sẵn ở trước", alg: "F' U' F", note: "Đối xứng của trường hợp trên." },
        { name: "Tách rồi ghép lại", alg: "R U' R' U R U' R' U2 R U' R'", note: "Góc và cạnh ở sai vị trí với nhau: tách ra, ghép thành cặp, rồi đưa vào." },
      ] },
    { id: "oll", title: "4. Nâng cao: OLL 2 bước (mặt vàng)", intro:
      "Bước 1 làm dấu cộng vàng, bước 2 lật hết góc vàng lên. Sau đó mặt trên toàn màu vàng.",
      items: [
        { name: "Cạnh · Đường thẳng", alg: "F R U R' U' F'", note: "Đường vàng nằm ngang." },
        { name: "Cạnh · Chữ L", alg: "F U R U' R' F'", note: "Chữ L vàng ở góc trên–trái (gần mặt sau và mặt trái)." },
        { name: "Góc · Sune (1 góc vàng)", alg: "R U R' U R U2 R'", note: "Đúng 1 góc vàng ở trên: để góc đó ở trước–trái." },
        { name: "Góc · Anti-Sune", alg: "R U2 R' U' R U' R'", note: "Đúng 1 góc vàng ở trên (kiểu ngược lại): để góc đó ở sau–phải." },
        { name: "Góc · H (không góc nào)", alg: "R U R' U R U' R' U R U2 R'", note: "Không góc nào vàng ở trên, 2 cặp vàng ở hai bên trái và phải." },
        { name: "Góc · Pi (không góc nào)", alg: "R U2 R2 U' R2 U' R2 U2 R", note: "Không góc nào vàng ở trên, có 2 vàng ở mặt trái." },
        { name: "Góc · Đèn pha", alg: "R2 D R' U2 R D' R' U2 R'", note: "2 góc vàng ở trên, cạnh nhau. Hai mắt vàng ở mặt trước." },
        { name: "Góc · Chữ T", alg: "r U R' U' r' F R F'", note: "2 góc vàng ở trên nằm bên phải. Hai góc bên trái có màu vàng quay ra trước và ra sau." },
        { name: "Góc · Nơ (chéo)", alg: "F' r U R' U' r' F R", note: "2 góc vàng ở trên, nằm chéo nhau." },
      ] },
    { id: "pll", title: "5. Nâng cao: PLL 2 bước (đổi chỗ tầng trên)", intro:
      "Mặt trên đã toàn vàng. Bước 1 đổi góc cho đúng chỗ, bước 2 đổi cạnh.",
      items: [
        { name: "Góc · A-perm (đổi 3 góc)", alg: "R' F R' B2 R F' R' B2 R2", note: "Có 2 góc cùng màu ở một mặt (\"đèn pha\"): để đèn pha ở mặt SAU." },
        { name: "Góc · Đổi chéo (Y-perm)", alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'", note: "Không có đèn pha nào: 2 góc chéo nhau cần đổi chỗ." },
        { name: "Cạnh · Ua (xoay 3 cạnh)", alg: "R U' R U R U R U' R' U' R2", note: "Có 1 mặt đã đúng hoàn toàn: để mặt đó ở SAU." },
        { name: "Cạnh · Ub (xoay ngược)", alg: "R2 U R U R' U' R' U' R' U R'", note: "Như Ua nhưng 3 cạnh xoay theo chiều ngược lại." },
        { name: "Cạnh · H (đổi đối diện)", alg: "R2 U2 R U2 R2 U2 R2 U2 R U2 R2", note: "Các cạnh đổi với cạnh đối diện: mặt nào cũng giống ô cờ." },
        { name: "Cạnh · Z (đổi kề nhau)", alg: "R' U' R U' R U R U' R' U R U R2 U' R'", note: "Đổi 2 cặp cạnh kề nhau." },
        { name: "T-perm", alg: "R U R' U' R' F R2 U' R' U' R U R' F'", note: "Đổi 2 góc bên phải và 2 cạnh trái–phải. Rất hay dùng." },
        { name: "J-perm", alg: "R U R' F' R U R' U' R' F R2 U' R'", note: "Đổi 2 góc và 2 cạnh ở cùng một phía. Để mặt đã đúng hoàn toàn ở bên TRÁI." },
      ] },
    { id: "2x2", title: "6. Khối 2×2", intro:
      "Khối 2×2 chỉ có góc, không có cạnh, không có tâm. Giải như 3×3 nhưng bỏ các bước về cạnh:\n" +
      "1) Làm tầng dưới: 4 góc trắng, dùng R U R' U' như bước 2.\n" +
      "2) Lật góc vàng lên: dùng Sune hoặc Anti-Sune (mục 4).\n" +
      "3) Đổi chỗ góc: A-perm hoặc đổi chéo (mục 5).\n" +
      "Mẹo: 2×2 không có tâm nên cứ chọn một góc làm mốc.",
      items: [
        { name: "Góc trắng", alg: "R U R' U'", note: "Lặp đến khi góc vào đúng." },
        { name: "Sune", alg: "R U R' U R U2 R'", note: "Lật góc vàng." },
        { name: "Đổi 2 góc kề (A-perm)", alg: "R' F R' B2 R F' R' B2 R2", note: "Đèn pha để phía sau." },
      ] },
  ];

  var api = { parse: parse, inverse: inverse, say: say, GROUPS: GROUPS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RALG = api;
})(this);
