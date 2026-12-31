/* Banner đầu trang: lời chào, số liệu nhanh, tùy chỉnh banner. Nạp SAU auth.js.
   Tùy chỉnh được lưu trên trình duyệt này, theo từng tài khoản. */
(function () {
  const h = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const SKY = {
    hoang: ["Hoàng hôn", "linear-gradient(180deg,#5d5684 0%,#a8708c 45%,#e0957c 75%,#f2c58c 100%)"],
    dem: ["Đêm xanh", "linear-gradient(135deg,#13233f,#0a1426 55%,#23386b)"],
    bien: ["Biển sớm", "linear-gradient(160deg,#1d4f7c,#3f8fa8 55%,#9fd0c4)"],
    rung: ["Rừng", "linear-gradient(150deg,#14372c,#2f6a4c 60%,#8fae6b)"],
  };
  const key = () => "edurise_banner_" + (U.u || "");
  const get = () => { try { return JSON.parse(localStorage.getItem(key())) || {}; } catch (e) { return {}; } };
  const set = (p) => {
    try { localStorage.setItem(key(), JSON.stringify(Object.assign(get(), p))); }
    catch (e) { toast("Không lưu được, ảnh có thể quá lớn"); }
    render();
  };
  let open = false;

  function stats() {
    if (U.sid != null && D[U.sid]) {
      const s = D[U.sid], g = gpa(s);
      return { ring: [g.toFixed(1), g * 10, "Điểm trung bình", rank(g)[0]], line: ["Lớp " + CFG.cls],
        cards: [["Điểm TB", g.toFixed(2)], ["Vắng không phép", absN(s)], ["Vắng có phép", exN(s)], ["Điểm tích lũy", s.xp]] };
    }
    const names = isAll(role) ? myClasses() : [CFG.cls];
    const lists = names.map((c) => STORE[c] || []), all = [].concat(...lists);
    const att = Math.round(attRate(all)), av = all.length ? all.reduce((a, s) => a + gpa(s), 0) / all.length : 0;
    const risky = all.filter((s) => risk(s).score >= 50).length;
    return { ring: [att + "%", att, "Chuyên cần tháng này", att >= 90 ? "Đang tốt" : "Cần chú ý"],
      line: [isAll(role) ? names.length + " lớp" : "Lớp " + CFG.cls, all.length + " học sinh", risky + " em cần quan tâm"],
      cards: [isAll(role) ? ["Lớp", names.length] : ["Lớp", h(CFG.cls)], ["Học sinh", all.length], ["Điểm TB", av.toFixed(2)], ["Cần quan tâm", risky]] };
  }

  function panel(o) {
    return '<div class="hr-panel"><b>Tùy chỉnh banner</b>' +
      '<div class="hr-sw">' + Object.keys(SKY).map((k) => '<button type="button" data-sky="' + k + '" style="background:' + SKY[k][1] + '">' + SKY[k][0] + "</button>").join("") + "</div>" +
      '<label>Ảnh của bạn<input type="file" id="hr-file" accept="image/*"></label>' +
      '<label>Độ tối của ảnh<input type="range" id="hr-dim" min="0" max="80" value="' + (o.dim ?? 30) + '"></label>' +
      '<label>Vị trí ảnh theo chiều dọc<input type="range" id="hr-pos" min="0" max="100" value="' + (o.pos ?? 50) + '"></label>' +
      '<label>Câu chào riêng<input id="hr-hi" maxlength="60" placeholder="Để trống: chào theo giờ" value="' + h(o.hi) + '"></label>' +
      '<button type="button" class="btn alt" id="hr-reset">Về mặc định</button></div>';
  }

  function hero() {
    const o = get(), s = stats(), now = new Date(), hr = now.getHours();
    const hi = o.hi || "Chào buổi " + (hr < 11 ? "sáng" : hr < 14 ? "trưa" : hr < 18 ? "chiều" : "tối");
    const date = now.toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
    const dim = (o.dim ?? 30) / 100;
    const el = document.createElement("section");
    el.className = "hr";
    el.innerHTML =
      '<div class="hr-bg"></div><button type="button" class="hr-edit" aria-expanded="' + open + '">🎨 Tùy chỉnh banner</button>' + (open ? panel(o) : "") +
      '<div class="hr-in"><div class="hr-txt"><span class="hr-chip">' + h(CFG.school) + " · " + date + "</span>" +
      "<h2>" + h(hi) + ",<br><em>" + h(U.n) + "</em> 👋</h2><p>" + s.line.map(h).join(" · ") + '</p><div class="hr-act">' +
      R[role].t.filter((t) => t[0] != tab && t[0] != "acct").slice(0, 4).map((t) => '<button type="button" data-go="' + t[0] + '">' + t[1] + "</button>").join("") +
      '</div></div><div class="hr-ring" style="--p:' + Math.min(100, s.ring[1]) + '"><div><b>' + s.ring[0] + "</b><span>" + s.ring[2] + "</span><i>" + s.ring[3] + "</i></div></div></div>" +
      '<div class="hr-cards">' + s.cards.map((c) => '<div class="card"><span>' + c[0] + "</span><b>" + c[1] + "</b></div>").join("") + "</div>";
    const bg = el.querySelector(".hr-bg");
    bg.style.background = o.img
      ? "linear-gradient(rgba(8,14,30," + dim + "),rgba(8,14,30," + dim + ")), url(" + o.img + ") center " + (o.pos ?? 50) + "% / cover"
      : (SKY[o.sky] || SKY.hoang)[1];
    const q = (x) => el.querySelector(x);
    q(".hr-edit").onclick = () => { open = !open; render(); };
    el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { tab = b.dataset.go; render(); }));
    if (open) {
      el.querySelectorAll("[data-sky]").forEach((b) => (b.onclick = () => set({ sky: b.dataset.sky, img: "" })));
      q("#hr-dim").onchange = (e) => set({ dim: +e.target.value });
      q("#hr-pos").onchange = (e) => set({ pos: +e.target.value });
      q("#hr-hi").onchange = (e) => set({ hi: e.target.value.trim() });
      q("#hr-reset").onclick = () => { try { localStorage.removeItem(key()); } catch (e) {} render(); };
      q("#hr-file").onchange = (e) => {
        const f = e.target.files[0];
        if (!f) return;
        const img = new Image(), url = URL.createObjectURL(f);
        img.onload = () => {
          const k = Math.min(1, 1600 / img.width), c = document.createElement("canvas");
          c.width = img.width * k; c.height = img.height * k;
          c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          set({ img: c.toDataURL("image/jpeg", 0.82) });
        };
        img.onerror = () => toast("Không đọc được ảnh này");
        img.src = url;
      };
    }
    return el;
  }

  const base = render;
  render = function () {
    base();
    const app = document.getElementById("app");
    if (!U || document.body.classList.contains("login")) return;
    const head = document.querySelector("header"), nav = document.getElementById("nav");
    if (nav.parentNode !== head) head.insertBefore(nav, document.getElementById("roles"));
    if (tab !== R[role].t[0][0] && tab !== "home") return;
    try {
      // bỏ hàng thẻ số liệu cũ để không lặp với banner
      if (["home", "school", "me"].includes(tab)) app.querySelector(":scope > .grid")?.remove();
      app.prepend(hero());
    } catch (e) { console.error(e); }
  };
})();
