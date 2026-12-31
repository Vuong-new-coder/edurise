/* Thêm mục Giáo viên, Xếp hạng, trang tài khoản kiểu hồ sơ và khung xanh đầu mỗi mục. Nạp SAU auth.js, hero.js. */
(function () {
  Object.keys(R).forEach(function (r) {
    if (r === WAITROLE) return;
    var add = [["xh", "Xếp hạng"]];
    if (r !== "Học sinh" && r !== "Phụ huynh") add.unshift(["gv", "Giáo viên"]);
    var at = R[r].t.findIndex(function (t) { return t[0] === "acct"; });
    Array.prototype.splice.apply(R[r].t, [at < 0 ? R[r].t.length : at, 0].concat(add));
  });
  var sub = "lop", board = "hs";
  var data = function (c) { return STORE[c] || []; };
  var avg = function (a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; };
  var ini = function (n) { return String(n).trim().split(" ").pop().charAt(0).toUpperCase(); };
  var mine = function () { var m = myClasses(); return CLASSES.filter(function (c) { return m.includes(c[0]); }); };
  var seg = function (fn, cur, list) {
    return '<div class="pg-seg">' + list.map(function (x) { return '<button type="button" class="' + (x[0] === cur ? "on" : "") + '" onclick="' + fn + "('" + x[0] + "')\">" + x[1] + "</button>"; }).join("") + "</div>";
  };
  var table = function (head, rows) {
    return '<div class="card wrap"><table><tr>' + head.map(function (h) { return "<th>" + h + "</th>"; }).join("") + "</tr>" +
      rows.map(function (r) { return "<tr><td>" + r.join("</td><td>") + "</td></tr>"; }).join("") + "</table></div>";
  };
  var go = function (t) { tab = t; render(); };
  window.pgGo = go;
  window.pgSub = function (v) { sub = v; render(); };
  window.pgBoard = function (v) { board = v; render(); };
  window.pgOpen = function (i) {
    loadClass(CLASSES[i][0]); selStu = 0;
    go(R[role].t.some(function (t) { return t[0] === "grades"; }) ? "grades" : R[role].t[0][0]);
  };

  V.gv = function () {
    var has = function (k) { return R[role].t.some(function (t) { return t[0] === k; }); };
    var cls = mine(), total = cls.reduce(function (n, c) { return n + data(c[0]).length; }, 0);
    var links = [["org", "Cơ cấu trường"], ["users", "Tài khoản"], ["reg", "Duyệt đăng ký"], ["risk", "Cảnh báo sớm"]].filter(function (l) { return has(l[0]); });
    var main = sub === "lop"
      ? '<div class="pg-classes">' + (cls.map(function (c, k) {
          return '<button type="button" class="pg-cls c' + (k % 3) + '" onclick="pgOpen(' + CLASSES.indexOf(c) + ')"><em>' + CFG.term + "</em><b>" + c[0] + "</b><span>" + data(c[0]).length + " học sinh</span><small>GVCN: " + (c[1] || "chưa phân công") + "</small></button>";
        }).join("") || '<div class="card mut">Chưa có lớp nào.</div>') + "</div>"
      : table(["Họ tên", "Vai trò", "Môn dạy", "Lớp chủ nhiệm"], STAFF().map(function (a) { return ["<b>" + a.n + "</b>", a.r, a.sub || "–", a.r === "GV chủ nhiệm" ? a.c || "–" : "–"]; }));
    return '<div class="pg-bar">' + seg("pgSub", sub, [["lop", "Lớp và học sinh"], ["gv", "Giáo viên"]]) +
      links.map(function (l) { return '<button type="button" class="btn alt" onclick="pgGo(\'' + l[0] + "')\">" + l[1] + "</button>"; }).join("") +
      '</div><div class="pg-two"><div>' + main + '</div><aside class="pg-org"><h3>' + CFG.school + "</h3><p>Số lớp<b>" + cls.length + "</b></p><p>Học sinh<b>" + total + "</b></p><p>Giáo viên, cán bộ<b>" + STAFF().length + "</b></p></aside></div>";
  };

  V.xh = function () {
    var all = [], classes = [];
    mine().forEach(function (c) {
      var d = data(c[0]);
      var pts = d.map(function (s) {
        var x = s.xp + Math.round(gpa(s) * 20) - absN(s) * 10 + badges(s).length * 30;
        all.push({ s: s, c: c[0], x: x });
        return x;
      });
      if (d.length) classes.push({ c: c[0], n: d.length, g: avg(d.map(gpa)), x: avg(pts) });
    });
    all.sort(function (a, b) { return b.x - a.x; });
    classes.sort(function (a, b) { return b.x - a.x; });
    if (!all.length) return '<div class="card mut">Chưa có học sinh để xếp hạng.</div>';
    var medal = function (i) { return '<span class="pg-no n' + (i + 1) + '">' + (i + 1) + "</span>"; };
    if (board === "lop")
      return '<div class="pg-bar">' + seg("pgBoard", board, [["hs", "Học sinh"], ["lop", "Lớp"]]) + "</div>" +
        table(["Hạng", "Lớp", "Sĩ số", "Điểm TB", "Điểm thi đua/HS"], classes.map(function (k, i) { return [medal(i), "<b>" + k.c + "</b>", k.n, k.g.toFixed(2), "<b>" + k.x.toFixed(0) + "</b>"]; }));
    var pod = [1, 0, 2].filter(function (i) { return all[i]; }).map(function (i) {
      var o = all[i];
      return '<div class="pod p' + (i + 1) + '"><div class="av">' + ini(o.s.name) + '</div><div class="pn">' + o.s.name + tick(o.s) + '</div><div class="ps"><b>' + o.x + "</b> điểm · " + o.c + '</div><div class="pb">' + (i + 1) + "</div></div>";
    }).join("");
    return '<div class="pg-bar">' + seg("pgBoard", board, [["hs", "Học sinh"], ["lop", "Lớp"]]) + '</div><div class="podium">' + pod + "</div>" +
      table(["Hạng", "Họ tên", "Lớp", "Điểm TB", "Điểm thi đua"], all.slice(0, 50).map(function (o, i) { return [medal(i), "<b>" + o.s.name + "</b>" + tick(o.s), o.c, gpa(o.s).toFixed(2), "<b>" + o.x + "</b>"]; }));
  };

  // ---------- Hồ sơ cá nhân: ảnh và lời giới thiệu lưu trên trình duyệt này ----------
  var key = function (k) { return "edurise.pf." + U.u + "." + k; };
  var load = function (k) { try { return localStorage.getItem(key(k)) || ""; } catch (e) { return ""; } };
  var keep = function (k, v) { try { localStorage.setItem(key(k), v); } catch (e) { toast("Trình duyệt hết chỗ lưu ảnh"); } };
  window.pgPhoto = function (input, k) {
    var f = input.files[0];
    if (!f) return;
    var img = new Image(), url = URL.createObjectURL(f);
    img.onload = function () {
      var s = Math.min(1, (k === "cover" ? 1400 : 320) / img.width), cv = document.createElement("canvas");
      cv.width = img.width * s; cv.height = img.height * s;
      cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      keep(k, cv.toDataURL("image/jpeg", 0.85)); render();
    };
    img.onerror = function () { toast("Không đọc được ảnh này"); };
    img.src = url;
  };
  window.pgShow = function (id) { var e = document.getElementById(id); e.hidden = !e.hidden; };
  window.pgBio = function () { keep("bio", document.getElementById("pg-bio").value.trim()); render(); toast("Đã lưu hồ sơ"); };
  var oldAcct = V.acct;
  V.acct = function () {
    var box = $(oldAcct()), cards = box.querySelectorAll(".card");
    var info = cards[0].querySelector(".mut").innerHTML, staff = isStaffRole(U.r);
    var pick = function (k, label) { return '<label class="pg-cam">📷 ' + label + '<input type="file" accept="image/*" onchange="pgPhoto(this,\'' + k + "')\"></label>"; };
    var joined = U.t ? " · Tham gia tháng " + (new Date(U.t).getMonth() + 1) + "/" + new Date(U.t).getFullYear() : "";
    var av = load("avatar");
    var verified = '<svg class="pg-tick" viewBox="0 0 24 24" aria-label="Tài khoản của trường"><circle cx="12" cy="12" r="11" fill="#14213d"/><path d="M7 12.500l3.500 3.500 6.500-7" fill="none" stroke="#fff" stroke-width="2.600"/></svg>';
    var bio = document.createElement("div"); bio.textContent = load("bio");
    return '<div class="pg-pf"><div class="pg-cover"><img src="' + (load("cover") || "assets/anime1.jpg") + '" alt="">' + pick("cover", "Đổi ảnh bìa") + "</div>" +
      '<div class="pg-head"><div class="pg-ava">' + (av ? '<img src="' + av + '" alt="">' : "<i>" + ini(U.n) + "</i>") + pick("avatar", "") + "</div>" +
      '<div class="pg-name"><h2>' + U.n + verified + '</h2><div class="mut">@' + U.u + " · " + U.r + joined + "</div></div>" +
      '<div class="pg-act"><button type="button" class="btn" onclick="pgShow(\'pg-edit\')">Chỉnh sửa hồ sơ</button><button type="button" class="btn alt" onclick="pgShow(\'pg-pw\')">Mật khẩu</button></div></div>' +
      '<p class="pg-intro">' + (bio.innerHTML || "Chưa có lời giới thiệu.") + "</p></div>" +
      '<div class="card" id="pg-edit" hidden><b>Lời giới thiệu</b><textarea id="pg-bio" rows="3" maxlength="300">' + bio.innerHTML + '</textarea><button type="button" class="btn" onclick="pgBio()">Lưu</button></div>' +
      '<div id="pg-pw" hidden>' + cards[1].outerHTML + "</div>" +
      '<div class="pg-two left"><div class="card"><b>Dấu tích</b><p>' + verified + " " + (staff ? "Cán bộ, giáo viên" : "Thành viên") + ' của trường</p></div><div class="card"><b>Thông tin</b><p>' + info + "</p></div></div>";
  };

  // ---------- Khung xanh đầu mục và ảnh đại diện trên thanh nav ----------
  var ICON = { gv: "🎓", xh: "🏆", rank: "🏆", grades: "📘", att: "✅", risk: "⚠️", home: "🏫", school: "🏫", users: "👥", par: "✉️", goal: "🎯", org: "🗂️" };
  var base = render;
  render = function () {
    base();
    if (!U || document.body.classList.contains("login")) return;
    var chip = document.querySelector(".nv-user i"), av = load("avatar");
    if (chip && av) chip.innerHTML = '<img src="' + av + '" alt="">';
    var app = document.getElementById("app"), t = R[role].t.find(function (x) { return x[0] === tab; });
    if (tab === "acct") { var m = app.querySelector(":scope > .msg"); if (m) m.remove(); return; }
    if (!t || app.querySelector(":scope > .hr")) return;
    var msg = app.querySelector(":scope > .msg"), h2 = app.querySelector(":scope > h2");
    if (msg) msg.remove();
    var title = h2 ? h2.textContent : t[1];
    if (h2) h2.remove();
    var hero = $('<section class="pg-hero" data-ic="' + (ICON[tab] || "✨") + '"><small>' + role + "</small><h2></h2><span>" + CFG.school + "</span><p>" + R[role].d + "</p></section>").firstChild;
    hero.querySelector("h2").textContent = title;
    app.prepend(hero);
  };
})();
