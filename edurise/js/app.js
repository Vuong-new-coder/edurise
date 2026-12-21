document.title = CFG.appA + CFG.appB + " – Quản lý học sinh";
document.getElementById("brand").innerHTML =
  CFG.appA +
  "<i>" +
  CFG.appB +
  "</i><small>" +
  CFG.school +
  " · Lớp " +
  CFG.cls +
  " · " +
  CFG.term +
  "</small>";
/* Khởi động và vẽ giao diện, gắn sự kiện */
V.sub = SUBS[0];
function refreshStudentTick(st) {
  document
    .querySelectorAll('[data-tick-student="' + st.id + '"]')
    .forEach((el) => (el.innerHTML = tick(st)));
}
function render() {
  paintBrand();
  document.getElementById("roles").innerHTML =
    '<select id="rs" aria-label="Chọn vai trò" style="background:rgba(0,0,0,.25);color:#fff;border-color:rgba(255,255,255,.45)">' +
    Object.keys(R)
      .map(
        (r) =>
          "<option" + (r == role ? " selected" : "") + ">" + r + "</option>",
      )
      .join("") +
    "</select>";
  document.getElementById("nav").innerHTML = R[role].t
    .map(
      (t) =>
        '<button class="' +
        (t[0] == tab ? "on" : "") +
        '" data-t="' +
        t[0] +
        '">' +
        t[1] +
        "</button>",
    )
    .join("");
  document.getElementById("app").innerHTML =
    '<div class="msg"><b>' + role + "</b> · " + R[role].d + "</div>" + V[tab]();
  bindSel();
  document.getElementById("rs").onchange = (e) => {
    role = e.target.value;
    tab = R[role].t[0][0];
    if (!isAll(role)) loadClass(CFG.home);
    selStu = 0;
    render();
  };
  if (!canGrade())
    document.querySelectorAll("td input").forEach((e) => (e.disabled = true));
  document.querySelectorAll("[data-t]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.t;
        render();
      }),
  );
  const gs = document.getElementById("gs");
  if (gs)
    gs.onchange = () => {
      V.sub = gs.value;
      render();
    };
  document.querySelectorAll("td input").forEach(
    (e) =>
      (e.oninput = () => {
        const st = D[+e.dataset.i],
          k = e.dataset.k,
          v = e.value.replace(",", ".");
        if (v !== "" && (isNaN(+v) || +v < 0 || +v > 10)) {
          e.style.borderColor = "var(--r)";
          return;
        }
        e.style.borderColor = "";
        if (k[0] == "t") st.sc[V.sub].tx[+k[2]] = v;
        else st.sc[V.sub][k] = v;
        save();
        const a = avgSub(st, V.sub);
        document.getElementById("a" + st.id).textContent =
          a === null ? "–" : a.toFixed(1);
        refreshStudentTick(st);
      }),
  );
  document.querySelectorAll(".hm b").forEach(
    (b) =>
      (b.onclick = () => {
        if (b.dataset.i === undefined) return; // ô ngày không học hoặc chưa tới
        if (!canMark(+b.dataset.i)) return toast(markMsg());
        const st = D[+b.dataset.i],
          d = +b.dataset.d,
          v = (getAtt(st, V.am, d) + 1) % 3;
        setAtt(st, V.am, d, v);
        b.className = v == 1 ? "e" : v == 2 ? "x" : "";
        document.getElementById("ac" + st.id).textContent = attSum(st, V.am);
        save();
        refreshStudentTick(st);
      }),
  );
  const gt = document.getElementById("gt");
  if (gt)
    gt.onchange = () => {
      V.gt = Math.min(10, Math.max(5, +gt.value || 8));
      render();
    };
  const cp = document.getElementById("cp");
  if (cp)
    cp.onclick = () => {
      const t = document.getElementById("dg").textContent;
      try {
        navigator.clipboard.writeText(t).then(
          () => toast("Đã sao chép bản tin"),
          () => toast("Không sao chép được, hãy bôi đen và copy"),
        );
      } catch (e) {
        toast("Không sao chép được, hãy bôi đen và copy");
      }
    };
  const ms = document.getElementById("ms");
  if (ms)
    ms.onclick = () => {
      const i = document.getElementById("mi");
      if (!i.value.trim()) return;
      V.msgs = (V.msgs || []).concat(
        "Phụ huynh: " + i.value.trim().replace(/</g, "&lt;"),
        "Cô chủ nhiệm: Cô đã nhận tin và sẽ phản hồi trong ngày.",
      );
      render();
      toast("Đã gửi tin nhắn");
    };
}
