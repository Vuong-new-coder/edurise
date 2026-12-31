/* Banner đầu trang và bảng "Tuỳ chỉnh banner". Nạp SAU auth.js.
   Cài đặt lưu ở localStorage, ảnh/GIF/video lưu ở IndexedDB: chỉ trên trình duyệt này, theo tài khoản. */
(function () {
  const h = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  // mẫu: [tên, nền, hiệu ứng]
  const TPL = {
    sao: ["Đêm sao", "linear-gradient(160deg,#0b1426,#13233f 60%,#1b2a55)", "star"],
    cucquang: ["Cực quang", "radial-gradient(ellipse at 50% 25%,#2aa6a8,transparent 60%),linear-gradient(180deg,#124a5c,#0a1828)", "star"],
    binhminh: ["Bình minh", "radial-gradient(circle at 50% 105%,#ffe2a8,#e0957c 25%,transparent 55%),linear-gradient(180deg,#2b2a5c,#a8708c 70%,#c98d70)", "star"],
    daiduong: ["Đại dương", "radial-gradient(ellipse at 75% 20%,#4f93b5,transparent 55%),linear-gradient(180deg,#1d4f7c,#07182c)", "bubble"],
    anhdao: ["Hoa anh đào", "linear-gradient(135deg,#43294a,#8e4a6e 55%,#c96f8f)", "petal"],
    muadong: ["Mùa đông", "radial-gradient(circle at 80% 22%,#eef4ff 0 5%,transparent 6%),linear-gradient(180deg,#1b2b49,#56739c)", "snow"],
    phaohoa: ["Pháo hoa", "linear-gradient(160deg,#1c1030,#3d1c48 60%,#5a2a50)", "firework"],
    bang: ["Bảng đen", "linear-gradient(150deg,#14372c,#24503c 60%,#1b3f31)", "none"],
  };
  const OLD = { hoang: "binhminh", dem: "sao", bien: "daiduong", rung: "bang" };
  const ACC = { gold: "#d8b56a", pink: "#e08aa8", teal: "#6cc4b0", blue: "#7aa2f0", purple: "#a98ae6", silver: "#c3c9d6" };
  const FXN = { none: "Không", star: "Sao lấp lánh", snow: "Tuyết rơi", petal: "Cánh hoa", bubble: "Bong bóng", confetti: "Pháo giấy" };

  const key = () => "edurise_banner_" + (U.u || "");
  const load = () => {
    try {
      const o = JSON.parse(localStorage.getItem(key())) || {};
      if (OLD[o.sky]) o.sky = OLD[o.sky];
      if (typeof o.pos === "number") o.pos = o.pos < 34 ? 0 : o.pos > 66 ? 100 : 50;
      return o;
    } catch (e) { return {}; }
  };

  /* ---------- Kho ảnh/video trên trình duyệt ---------- */
  const idb = (mode, fn) => new Promise((ok, no) => {
    const r = indexedDB.open("edurise_banner", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("m");
    r.onerror = () => no(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction("m", mode), q = fn(t.objectStore("m"));
      t.oncomplete = () => { r.result.close(); ok(q.result); };
      t.onerror = t.onabort = () => { r.result.close(); no(t.error); };
    };
  });
  const wrap = (blob) => blob && { url: URL.createObjectURL(blob), type: blob.type, blob };
  const free = (m) => m && URL.revokeObjectURL(m.url);
  let saved = { k: "" }, draft = null, pending = null, pane = null, tabNo = 0;

  function fetchMedia() {
    const k = key();
    if (saved.k === k) return;
    free(saved.m);
    saved = { k };
    idb("readonly", (s) => s.get(k)).then((b) => { if (saved.k === k) { saved.m = wrap(b); paint(); } }).catch(() => {});
  }
  const cur = () => draft || load();
  const media = (o) => (o.media ? (draft && pending) || saved.m : null);

  /* ---------- Số liệu ---------- */
  function stats() {
    if (U.sid != null && D[U.sid]) {
      const s = D[U.sid], g = gpa(s);
      return { ring: [g.toFixed(1), g * 10, "Điểm trung bình", rank(g)[0]], line: ["Lớp " + CFG.cls],
        cards: [["Điểm TB", g.toFixed(2)], ["Vắng không phép", absN(s)], ["Vắng có phép", exN(s)], ["Điểm tích lũy", s.xp]] };
    }
    const names = isAll(role) ? myClasses() : [CFG.cls];
    const all = [].concat(...names.map((c) => STORE[c] || []));
    const att = Math.round(attRate(all)), av = all.length ? all.reduce((a, s) => a + gpa(s), 0) / all.length : 0;
    const risky = all.filter((s) => risk(s).score >= 50).length;
    return { ring: [att + "%", att, "Chuyên cần tháng này", att >= 90 ? "Đang tốt" : "Cần chú ý"],
      line: [isAll(role) ? names.length + " lớp" : "Lớp " + CFG.cls, all.length + " học sinh", risky + " em cần quan tâm"],
      cards: [["Lớp", isAll(role) ? names.length : h(CFG.cls)], ["Học sinh", all.length], ["Điểm TB", av.toFixed(2)], ["Cần quan tâm", risky]] };
  }
  const hello = () => {
    const t = new Date().getHours();
    return "Chào buổi " + (t < 11 ? "sáng" : t < 14 ? "trưa" : t < 18 ? "chiều" : "tối");
  };

  /* ---------- Hiệu ứng chuyển động ---------- */
  function animate(cv, kind, speed) {
    const c = cv.getContext("2d"), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const P = Array.from({ length: 70 }, () => [Math.random(), Math.random(), Math.random(), Math.random()]);
    const col = ["#ffd166", "#ef6f8f", "#6cc4b0", "#7aa2f0", "#c29bff"];
    let first = true;
    (function frame(ms) {
      if (!first && !cv.isConnected) return;
      first = false;
      const W = (cv.width = cv.clientWidth), H = (cv.height = cv.clientHeight), t = ((ms || 0) / 1000) * speed;
      P.forEach(([x, y, r, v], i) => {
        const fall = ((y + t * (0.03 + v * 0.05)) % 1) * H, sway = x * W + Math.sin(t + i) * 18;
        c.globalAlpha = 0.85;
        c.fillStyle = c.strokeStyle = "#fff";
        c.beginPath();
        if (kind === "star") { c.globalAlpha = 0.2 + 0.8 * Math.abs(Math.sin(t * (0.5 + v) + i)); c.arc(x * W, y * H, 0.6 + r * 1.6, 0, 7); c.fill(); }
        else if (kind === "snow") { c.arc(sway, fall, 1 + r * 3, 0, 7); c.fill(); }
        else if (kind === "bubble" && i < 35) { c.globalAlpha = 0.45; c.arc(sway, H - fall, 3 + r * 10, 0, 7); c.stroke(); }
        else if (kind === "petal" && i < 40) { c.fillStyle = "#ffc1d6"; c.ellipse(sway, fall, 4 + r * 4, 2 + r * 2, t + i, 0, 7); c.fill(); }
        else if (kind === "confetti") { c.fillStyle = col[i % 5]; c.ellipse(sway, fall, 5, 1 + 3 * Math.abs(Math.sin(t * 3 + i)), t + i, 0, 7); c.fill(); }
        else if (kind === "firework") {
          const n = i % 5, p = (t * 0.45 + n * 0.23) % 1, a = (Math.floor(i / 5) / 14) * 6.283, d = p * (50 + n * 12);
          c.fillStyle = col[n]; c.globalAlpha = 1 - p;
          c.arc(W * (0.12 + n * 0.19) + Math.cos(a) * d, H * (0.2 + (n % 2) * 0.18) + Math.sin(a) * d + p * p * 30, 2, 0, 7); c.fill();
        }
      });
      if (!still && kind !== "none") requestAnimationFrame(frame);
    })(0);
  }

  /* ---------- Banner ---------- */
  function hero() {
    fetchMedia();
    const o = cur(), s = stats(), m = media(o), tpl = TPL[o.sky] || TPL.binhminh;
    const date = new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
    const src = m ? m.url : o.img || "";
    const style = 'style="object-position:50% ' + (o.pos ?? 50) + '%"';
    const el = document.createElement("section");
    el.className = "hr";
    el.style.setProperty("--acc", ACC[o.acc] || ACC.blue);
    el.innerHTML =
      '<div class="hr-bg" style="background:' + tpl[1] + '">' +
      (src ? (m && /^video/.test(m.type) ? "<video autoplay muted loop playsinline " : "<img alt='' ") + style + ' class="hr-media' + (o.zoom ? " zoom" : "") + '" src="' + src + '">' + (m && /^video/.test(m.type) ? "</video>" : "") : "") +
      '<div class="hr-shade" style="opacity:' + (o.dim ?? (src ? 30 : 0)) / 100 + '"></div>' +
      (o.math ? '<div class="hr-math">' + ["Δ = b² − 4ac", "a² + b² = c²", "x₁ + x₂ = −b/a", "S = πr²", "sin²α + cos²α = 1"].map((f) => "<span>" + f + "</span>").join("") + "</div>" : "") +
      "<canvas></canvas></div>" +
      '<button type="button" class="hr-edit"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.400 0 2-1 1.500-2.200-.6-1.500.3-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10z"/><path d="M7.500 12h.01M9.500 7.500h.01M15 7.500h.01" stroke-width="3" stroke-linecap="round"/></svg>Tuỳ chỉnh banner</button>' +
      '<div class="hr-in"><div class="hr-txt"><span class="hr-chip">' + h(CFG.school) + " · " + date + "</span>" +
      "<h2>" + h(o.hi || hello()) + ",<br><em>" + h(U.n) + "</em> 👋</h2>" + (o.slogan ? '<p class="hr-slogan">' + h(o.slogan) + "</p>" : "") +
      "<p>" + s.line.map(h).join(" · ") + '</p><div class="hr-act">' +
      R[role].t.filter((t) => t[0] != tab && t[0] != "acct").slice(0, 4).map((t) => '<button type="button" data-go="' + t[0] + '">' + t[1] + "</button>").join("") +
      "</div></div>" +
      (o.ring === false ? "" : '<div class="hr-ring" style="--p:' + Math.min(100, s.ring[1]) + '"><div><b>' + s.ring[0] + "</b><span>" + s.ring[2] + "</span><i>" + s.ring[3] + "</i></div></div>") +
      '</div><div class="hr-cards">' + s.cards.map((c) => '<div class="card"><span>' + c[0] + "</span><b>" + c[1] + "</b></div>").join("") + "</div>";
    el.querySelector(".hr-edit").onclick = openPane;
    el.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => { tab = b.dataset.go; render(); }));
    const kind = o.fx || tpl[2], speed = o.speed || 1, cv = el.querySelector("canvas");
    requestAnimationFrame(() => cv.isConnected && animate(cv, kind, speed));
    return el;
  }
  function paint() {
    const old = document.querySelector("#app > .hr");
    if (old && U) old.replaceWith(hero());
  }

  /* ---------- Bảng tùy chỉnh ---------- */
  const chips = (k, list, val) => '<div class="hp-chips">' + list.map(([v, n]) => '<button type="button" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + (v == val) + '">' + n + "</button>").join("") + "</div>";
  const toggle = (k, label, on) => '<label class="hp-tg"><input type="checkbox" data-c="' + k + '"' + (on ? " checked" : "") + "><i></i>" + label + "</label>";

  function body() {
    const o = draft, b = pane.querySelector(".hp-body");
    pane.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", +x.dataset.tab === tabNo));
    if (tabNo === 0)
      b.innerHTML = "<p>Chọn một mẫu có chuyển động sẵn. Mọi thay đổi hiện ngay trên banner phía sau.</p><div class='hp-grid'>" +
        Object.entries(TPL).map(([k, t]) => '<button type="button" data-sky="' + k + '" aria-pressed="' + (!o.media && (o.sky || "binhminh") === k) + '"><i style="background:' + t[1] + '"></i>' + t[0] + "</button>").join("") + "</div>";
    else if (tabNo === 1)
      b.innerHTML = '<label class="hp-drop"><b>Kéo thả hoặc chọn ảnh, GIF động, video</b><small>JPG, PNG, GIF tối đa 8 MB · MP4, WebM tối đa 50 MB</small><span>Chọn tệp</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"></label>' +
        (o.media || o.img ? '<div class="hp-using"><b>Đang dùng ảnh của bạn</b><button type="button" data-drop>Bỏ, dùng mẫu động</button></div>' : "") +
        "<h4>Độ tối lớp phủ <output>" + (o.dim ?? 30) + '%</output></h4><input type="range" data-i="dim" min="0" max="80" value="' + (o.dim ?? 30) + '">' +
        "<h4>Căn ảnh</h4>" + chips("pos", [[0, "Phía trên"], [50, "Giữa"], [100, "Phía dưới"]], o.pos ?? 50) +
        toggle("zoom", "Phóng chậm (hiệu ứng điện ảnh)", o.zoom);
    else
      b.innerHTML = '<h4>Lời chào</h4><input data-i="hi" maxlength="60" placeholder="Tự động theo giờ: ' + hello() + '" value="' + h(o.hi) + '">' +
        '<h4>Câu khẩu hiệu</h4><input data-i="slogan" maxlength="90" placeholder="Ví dụ: Mỗi ngày tiến bộ một chút" value="' + h(o.slogan) + '">' +
        '<h4>Màu nhấn</h4><div class="hp-acc">' + Object.entries(ACC).map(([k, c]) => '<button type="button" data-k="acc" data-v="' + k + '" aria-label="' + k + '" aria-pressed="' + ((o.acc || "blue") === k) + '" style="background:' + c + '"></button>').join("") + "</div>" +
        "<h4>Hiệu ứng chuyển động</h4>" + chips("fx", Object.entries(FXN), o.fx || (TPL[o.sky] || TPL.binhminh)[2]) +
        "<h4>Tốc độ</h4>" + chips("speed", [[0.5, "Chậm"], [1, "Vừa"], [2, "Nhanh"]], o.speed || 1) +
        toggle("math", "Công thức toán trôi trên nền", o.math) + toggle("ring", "Vòng số liệu bên phải", o.ring !== false);
  }
  function change(p, redraw) {
    Object.assign(draft, p);
    paint();
    if (redraw) body();
  }
  function pick(f) {
    if (!f) return;
    const video = /^video\/(mp4|webm)$/.test(f.type);
    if (!video && !/^image\/(jpeg|png|webp|gif)$/.test(f.type)) return toast("Định dạng tệp này chưa được hỗ trợ");
    if (f.size > (video ? 50 : 8) * 1048576) return toast("Tệp quá lớn, tối đa " + (video ? 50 : 8) + " MB");
    free(pending);
    pending = wrap(f);
    change({ media: true, img: "", dim: 30 }, true);
  }
  function closePane() {
    if (!pane) return;
    pane.remove();
    pane = draft = null;
    free(pending);
    pending = null;
    document.removeEventListener("keydown", esc);
    paint();
  }
  const esc = (e) => e.key === "Escape" && closePane();

  async function savePane() {
    const k = key();
    try {
      if (draft.media && pending) await idb("readwrite", (s) => s.put(pending.blob, k));
      else if (!draft.media) await idb("readwrite", (s) => s.delete(k));
      localStorage.setItem(k, JSON.stringify(draft));
    } catch (e) { return toast("Không lưu được, bộ nhớ trình duyệt có thể đã đầy"); }
    if (pending || !draft.media) { free(saved.m); saved = { k, m: draft.media ? pending : null }; pending = null; }
    closePane();
    toast("Đã lưu banner");
  }

  function openPane() {
    if (pane) return;
    draft = load();
    tabNo = 0;
    pane = document.createElement("div");
    pane.className = "hp-wrap";
    pane.innerHTML = '<aside class="hp" role="dialog" aria-modal="true" aria-label="Tuỳ chỉnh banner"><div class="hp-head"><div><small>Trang chủ của bạn</small><h3>Tuỳ chỉnh banner</h3></div><button type="button" class="hp-x" data-close aria-label="Đóng">×</button></div>' +
      '<div class="hp-tabs" role="tablist">' + ["Mẫu động", "Ảnh / GIF / video", "Chữ & hiệu ứng"].map((n, i) => '<button type="button" role="tab" data-tab="' + i + '">' + n + "</button>").join("") + '</div><div class="hp-body"></div>' +
      '<footer class="hp-foot"><div><button type="button" data-reset>Khôi phục mặc định</button><button type="button" data-close>Huỷ</button><button type="button" data-save>Lưu banner</button></div><small>Ảnh, video và cài đặt banner chỉ lưu trên trình duyệt này.</small></footer></aside>';
    document.body.appendChild(pane);
    document.addEventListener("keydown", esc);
    pane.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      if (d.tab) { tabNo = +d.tab; body(); }
      else if (d.sky) change({ sky: d.sky, media: false, img: "", fx: "", dim: 0 }, true);
      else if (d.k) change({ [d.k]: d.k === "pos" || d.k === "speed" ? +d.v : d.v }, true);
      else if ("drop" in d) change({ media: false, img: "" }, true);
      else if ("reset" in d) { draft = {}; change({}, true); }
      else if ("save" in d) savePane();
      else if ("close" in d) closePane();
    };
    pane.oninput = (e) => {
      const k = e.target.dataset.i;
      if (!k) return;
      if (k === "dim") { draft.dim = +e.target.value; pane.querySelector("output").textContent = e.target.value + "%"; const sh = document.querySelector("#app .hr-shade"); if (sh) sh.style.opacity = draft.dim / 100; return; }
      change({ [k]: e.target.value });
    };
    pane.onchange = (e) => {
      if (e.target.type === "file") pick(e.target.files[0]);
      else if (e.target.dataset.c) change({ [e.target.dataset.c]: e.target.checked });
    };
    pane.ondragover = (e) => e.preventDefault();
    pane.ondrop = (e) => { e.preventDefault(); if (tabNo === 1) pick(e.dataTransfer.files[0]); };
    body();
    pane.querySelector(".hp-x").focus();
  }

  const base = render;
  render = function () {
    base();
    const app = document.getElementById("app");
    if (!U || document.body.classList.contains("login")) return closePane();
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

/* ---------- Thanh điều hướng: chuông, thẻ người dùng, đường sáng tiến độ cuộn ---------- */
(function () {
  const bar = document.createElement("div");
  bar.id = "scrollbar";
  bar.setAttribute("aria-hidden", "true");
  document.body.appendChild(bar);
  const progress = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = "scaleX(" + (max > 1 ? Math.min(1, Math.max(0, scrollY / max)) : 1) + ")";
    bar.classList.toggle("end", max <= 1 || scrollY >= max - 2);
  };
  addEventListener("scroll", progress, { passive: true });
  addEventListener("resize", progress);
  if (window.ResizeObserver) new ResizeObserver(progress).observe(document.body);

  const nav = document.getElementById("nav");
  nav.addEventListener("wheel", (e) => {
    if (nav.scrollWidth <= nav.clientWidth || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    nav.scrollLeft += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  const base = render;
  render = function () {
    base();
    const on = !!U && !document.body.classList.contains("login");
    bar.hidden = !on;
    if (!on) return;
    const box = document.getElementById("roles");
    const btns = [...nav.querySelectorAll("button")];
    const acct = btns.find((b) => b.dataset.t === "acct");
    if (acct) acct.hidden = true; // mở bằng cách bấm vào tên
    const active = btns.find((b) => b.classList.contains("on"));
    if (active) nav.scrollLeft = active.offsetLeft - nav.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;

    const name = String(U.n), last = name.trim().split(" ").pop();
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "nv-user";
    chip.title = "Tài khoản của tôi";
    chip.innerHTML = '<i>' + last.charAt(0).toUpperCase() + "</i><span><b>" + name + "</b><small>" + U.r + "</small></span>";
    chip.onclick = () => { tab = "acct"; render(); };
    const out = document.createElement("button");
    out.type = "button";
    out.className = "nv-out";
    out.textContent = "Đăng xuất";
    out.onclick = () => logout();
    const school = box.querySelector("select");
    box.replaceChildren(...(school ? [school] : []));

    if (R[role].t.some((t) => t[0] === "reg")) {
      let n = 0;
      try { n = PUPILS().filter((r) => r.st === "pending" && (isAll(role) || r.c == U.c)).length; } catch (e) {}
      const bell = document.createElement("button");
      bell.type = "button";
      bell.className = "nv-bell";
      bell.setAttribute("aria-label", n + " đăng ký chờ duyệt");
      bell.title = bell.getAttribute("aria-label");
      bell.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 22a2.5 2.5 0 0 0 2.4-2H9.6a2.5 2.5 0 0 0 2.4 2zm7-6v-5a7 7 0 0 0-5.5-6.8V3a1.5 1.5 0 0 0-3 0v1.2A7 7 0 0 0 5 11v5l-2 2v1h18v-1z"/></svg>' + (n ? "<em>" + (n > 99 ? "99+" : n) + "</em>" : "");
      bell.onclick = () => { tab = "reg"; render(); };
      box.append(bell);
    }
    box.append(chip, out);
    progress();
  };
})();
