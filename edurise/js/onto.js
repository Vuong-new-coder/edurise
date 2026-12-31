/* Phần thêm theo kiểu Ôn Toán 10: nền động, phím tắt, bí mật. Nạp SAU tips.js. Không sửa hàm nào của EduRise. */
(function () {
  var doc = document, KEY = "edurise.egg.v1", buf = "", taps = 0, last = 0;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var ANIME = ["assets/anime1.jpg", "assets/anime2.jpg"]; // thêm ảnh mới vào danh sách này
  var EGGS = [
    ["logo", "🏫", "Trường của chúng mình", "Logo trên đầu trang… bấm thử 10 lần?"],
    ["pi", "π", "Số Pi bất tận", "Gõ tên một hằng số nổi tiếng (2 chữ cái)."],
    ["chim", "🥭", "Chim Xoài ghé thăm", "Gõ tên chú chim thích ăn xoài (viết liền, không dấu)."],
    ["anime", "🌸", "Lễ hội anime", "Gõ tên thể loại hoạt hình Nhật Bản."]
  ];

  function el(tag, cls, html) {
    var e = doc.createElement(tag);
    e.className = cls;
    if (html) e.innerHTML = html;
    return e;
  }
  function temp(node, ms) { doc.body.appendChild(node); setTimeout(function () { node.remove(); }, ms); }
  function got() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function found(id) { var g = got(); g[id] = 1; try { localStorage.setItem(KEY, JSON.stringify(g)); } catch (e) {} }
  function pop(title, sub, img) {
    temp(el("div", "ot-pop", (img ? '<img src="' + img + '" alt="">' : "") + "<b>" + title + "</b><span>" + sub + "</span>"), 2800);
  }

  var eggs = {
    logo: function () {
      pop("EduRise!", "Bạn đã bấm logo đủ 10 lần", "logo-edurise.svg");
      if (!still) for (var i = 0; i < 70; i++) {
        var c = el("i", "ot-cf");
        c.style.cssText = "left:" + Math.random() * 100 + "vw;background:hsl(" + Math.random() * 360 + ",80%,60%);animation-delay:" + Math.random() * 0.6 + "s";
        temp(c, 3600);
      }
    },
    pi: function () {
      temp(el("div", "ot-pi", "<span>π = 3,14159 26535 89793 23846 26433 83279 50288 41971 69399 37510 58209 74944 59230 78164 06286 20899 86280 34825 34211 70679 …</span>"), 9000);
      pop("π", "Số Pi không bao giờ kết thúc");
    },
    chim: function () {
      var b = el("img", "ot-bird");
      b.src = "assets/chimxoai.jpg"; b.alt = "Chim Xoài";
      b.style.top = 15 + Math.random() * 45 + "vh";
      temp(b, 7000);
      pop("Chim Xoài ghé thăm!", "Chúc bạn học vui 🥭");
    },
    anime: function () {
      for (var i = 0; i < 12; i++) {
        var m = el("img", "ot-anime");
        m.src = ANIME[i % ANIME.length]; m.alt = "";
        m.style.cssText = "top:" + ((i % 4) * 22 + Math.random() * 8) + "vh;width:" + (200 + Math.random() * 140) + "px;animation-delay:" + i * 0.45 + "s";
        temp(m, 13000);
      }
    }
  };
  function run(id) { found(id); eggs[id](); }

  // ---------- Bảng phím tắt và bí mật ----------
  var panel = null;
  function close() { if (panel) { panel.remove(); panel = null; } }
  function open() {
    close();
    var g = got(), n = EGGS.filter(function (e) { return g[e[0]]; }).length;
    var keys = [["?", "Mở bảng này"], ["1 – 9", "Chuyển mục trên thanh menu"], ["T", "Đổi sáng / tối"], ["B", "Mở mẹo nhỏ"], ["Esc", "Đóng bảng"]];
    panel = el("div", "ot-ov",
      '<div class="ot-box" role="dialog" aria-modal="true" aria-label="Phím tắt và bí mật"><button type="button" class="ot-x" aria-label="Đóng">×</button><h2>Phím tắt và bí mật</h2><div class="ot-cols">' +
      "<section><h3>⌨️ Phím tắt</h3>" + keys.map(function (k) { return '<p class="ot-k"><kbd>' + k[0] + "</kbd><span>" + k[1] + "</span></p>"; }).join("") +
      "<small>Khi gõ mã bí mật, hãy tắt bộ gõ tiếng Việt và bấm ra ngoài ô nhập.</small></section>" +
      "<section><h3>🥚 Đã tìm " + n + " / " + EGGS.length + "</h3>" + EGGS.map(function (e) {
        var ok = g[e[0]];
        return '<div class="ot-egg' + (ok ? " got" : "") + '"><i>' + (ok ? e[1] : "🔒") + "</i><span><b>" + (ok ? e[2] : "???") + "</b><em>" + e[3] + "</em></span></div>";
      }).join("") + "</section></div></div>");
    panel.onclick = function (ev) { if (ev.target === panel || ev.target.closest(".ot-x")) close(); };
    doc.body.appendChild(panel);
    panel.querySelector(".ot-x").focus();
  }
  var foot = doc.querySelector("#tipw .tip-f");
  if (foot) {
    var h = el("button", "tip-help", "Phím tắt · Bí mật");
    h.type = "button"; h.onclick = open; foot.appendChild(h);
  }

  // ---------- Bàn phím ----------
  doc.addEventListener("keydown", function (e) {
    if (e.key === "Escape") return close();
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.target.closest && e.target.closest("input,textarea,select,[contenteditable],#cz,#nh,.er-dd,.hp-wrap")) return;
    if (e.key === "?") return open();
    if (panel) return;
    // e.code là phím vật lý, ít bị bộ gõ tiếng Việt làm sai
    var c = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3).toLowerCase() : String(e.key).toLowerCase();
    var inApp = !doc.body.classList.contains("login");
    if (/^[1-9]$/.test(c) && inApp) {
      var tabs = doc.querySelectorAll("#nav button[data-t]:not([hidden])");
      if (tabs[c - 1]) tabs[c - 1].click();
      return;
    }
    if (c === "t" && doc.getElementById("theme")) doc.getElementById("theme").click();
    if (c === "b" && doc.getElementById("tip-btn")) doc.getElementById("tip-btn").click();
    if (!/^[a-z]$/.test(c)) return;
    buf = (buf + c).slice(-12);
    var id = /chimxoai$/.test(buf) ? "chim" : /anime$/.test(buf) ? "anime" : /pi$/.test(buf) ? "pi" : "";
    if (id) { buf = ""; run(id); }
  });

  // ---------- Bấm logo 10 lần ----------
  doc.addEventListener("click", function (e) {
    var logo = e.target.closest && e.target.closest("#brand, .lp-logo, .lt");
    if (!logo) return;
    var now = Date.now();
    taps = now - last < 900 ? taps + 1 : 1; last = now;
    if (logo.animate && !still) logo.animate([{ transform: "scale(1)" }, { transform: "scale(.9)" }, { transform: "scale(1)" }], 220);
    if (taps === 10) { taps = 0; run("logo"); }
  });

  // ---------- Nền động: quầng sáng và kí hiệu toán ----------
  var bg = el("div", "ot-bg", "<b></b><b></b><b></b>" + "π,√x,x²,Δ,∑,∞,∫,a² + b²".split(",").map(function (s, i) {
    return '<span style="left:' + (5 + i * 12) + "%;animation-delay:-" + i * 5 + 's">' + s + "</span>";
  }).join(""));
  bg.setAttribute("aria-hidden", "true");
  doc.body.prepend(bg);
})();
