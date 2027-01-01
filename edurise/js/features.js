/* Nạp CUỐI CÙNG, sau pages.js */
(function () {
  const ADM = "Quản trị viên (Admin)", LEAD = ["Hiệu trưởng", "Hiệu phó"];
  const e = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const $id = (i) => document.getElementById(i);
  const cid = () => (CLASSES.find((c) => c[0] == CFG.cls) || [])[2];
  let pulled = "", reqs = [], logs = [];

  /* 1. Banner lưu theo tài khoản trên máy chủ */
  const idb = (mode, fn) => new Promise((ok, no) => {
    const r = indexedDB.open("edurise_banner", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("m");
    r.onerror = no;
    r.onsuccess = () => { const t = r.result.transaction("m", mode), q = fn(t.objectStore("m")); t.oncomplete = () => ok(q.result); t.onerror = no; };
  });
  const bkey = () => "edurise_banner_" + U.u;
  async function pull() {
    try {
      const { data } = await sb.from("user_prefs").select("data").maybeSingle();
      if (!data) return;
      localStorage.setItem(bkey(), JSON.stringify(data.data.o));
      if (data.data.file) { const b = await (await fetch(data.data.file)).blob(); await idb("readwrite", (s) => s.put(b, bkey())); }
    } catch (x) { console.error(x); }
  }
  async function push() {
    const o = JSON.parse(localStorage.getItem(bkey()) || "null");
    if (!o) return;
    let file = null;
    const b = o.media && (await idb("readonly", (s) => s.get(bkey())));
    if (b && b.size <= 2 * 1048576) file = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(b); });
    const { error } = await sb.from("user_prefs").upsert({ uid: (await sb.auth.getUser()).data.user.id, data: { o, file } });
    toast(error ? "Chưa lưu được banner: " + error.message : b && !file ? "Tệp trên 2 MB chỉ lưu trên máy này" : "Đã lưu banner vào tài khoản");
  }
  document.addEventListener("click", (ev) => { if (U && ev.target.closest("[data-save]")) setTimeout(push, 900); }, true);

  /* 6. Nhật ký giữ 7 ngày */
  V.logs.unshift = (t) => { if (U) sb.from("logs").insert({ body: t }).then(() => {}); return 0; };
  V.log = () => '<h2>Nhật ký hệ thống</h2><p class="mut">Chỉ lưu 7 ngày gần nhất.</p><div class="card">' +
    (logs.map((l) => '<div class="msg">' + new Date(l.created_at).toLocaleString("vi-VN") + " · " + e(l.body) + "</div>").join("") || "Chưa có thao tác.") + "</div>";

  /* 4. Sửa điểm chờ duyệt */
  const teaches = () => !!U && (U.subs || []).includes(V.sub) && (U.cs || []).includes(CFG.cls);
  window.canGrade = () => !!U && (U.r == ADM || teaches());
  const grades = V.grades;
  V.grades = () => {
    const p = U.r == ADM ? reqs : [];
    return (p.length ? '<div class="card fx-req"><b>Điểm chờ duyệt (' + p.length + ")</b>" + p.map((r) => {
      const c = CLASSES.find((x) => x[2] == r.class_id);
      return '<div class="msg">' + e((c ? c[0] + " · " : "") + r.student + " · " + r.sub + " " + r.k.toUpperCase() + ": " + r.old + " → " + (r.val || "trống") + " · " + r.who + " · Lý do: " + r.reason) +
        ' <button class="btn" onclick="fxDecide(' + r.id + ',true)">Duyệt</button> <button class="btn alt" onclick="fxDecide(' + r.id + ',false)">Từ chối</button></div>';
    }).join("") + "</div>" : "") + grades();
  };
  window.fxDecide = async (id, ok) => {
    await flush();
    if (await rpc("decide_grade", { p_id: id, p_ok: ok })) { await loadData(); loadClass(CFG.cls); await sync(); render(); }
  };
  function guardInputs() {
    document.querySelectorAll("td input[data-i]").forEach((inp) => {
      const st = D.find((s) => s.id == inp.dataset.i), k = inp.dataset.k, sc = st.sc[V.sub];
      const old = String(k[0] == "t" ? sc.tx[+k[2]] : sc[k]);
      const r = reqs.find((x) => x.class_id == cid() && x.sid == st.id && x.sub == V.sub && x.k == k);
      if (r) { inp.classList.add("fx-red"); inp.title = "Chờ duyệt: " + r.old + " → " + r.val; if (U.r != ADM) inp.readOnly = true; }
      if (U.r == ADM) return;
      inp.oninput = null;
      inp.onchange = async () => {
        const v = inp.value.trim().replace(",", ".");
        if (v !== "" && !(+v >= 0 && +v <= 10)) { inp.value = old; return toast("Điểm từ 0 đến 10"); }
        if (old === "") { if (k[0] == "t") sc.tx[+k[2]] = v; else sc[k] = v; save(); return render(); }
        inp.value = old;
        if (!confirm("Bạn có chắc chắn muốn sửa điểm " + old + " thành " + (v || "trống") + " không?")) return;
        const reason = (prompt("Lý do sửa điểm:") || "").trim();
        if (!reason) return toast("Cần ghi lý do sửa điểm");
        const { error } = await sb.from("grade_requests").insert({ class_id: cid(), sid: st.id, student: st.name, sub: V.sub, k, old, val: v, reason, who: U.n });
        if (error) return toast(error.message);
        await sync(); render(); toast("Đã gửi, chờ Admin duyệt");
      };
    });
  }

  /* 3. Xóa trường */
  const org = V.org;
  V.org = () => org() + (isSysAdmin() ? '<div class="card" style="margin-top:12px"><b>Xóa trường đang chọn</b><p class="mut">Chỉ xóa được trường chưa có tài khoản và học sinh.</p><button class="btn fx-del" onclick="fxDelSchool()">Xóa ' + e(CFG.school) + "</button></div>" : "");
  window.fxDelSchool = async () => {
    if (!confirm("Xóa hẳn trường " + CFG.school + "? Không khôi phục được.")) return;
    if (await rpc("delete_school", { p_school: CFG.schoolId })) { CFG.schoolId = ""; await loadOrg(); await pickSchool((ORG.schools[0] || {}).id); toast("Đã xóa trường"); }
  };

  /* 5. Chức vụ để trống tới khi được phân công */
  window.leaderOf = (t, m) => m.find((s) => s.duty === "Tổ trưởng tổ " + (t + 1)) || { name: "Chưa phân công" };
  const duty = V.duty;
  V.duty = () => duty().replace(/ \(tạm: [^)<]*\)/g, "");

  /* 7. Phân công dạy và chủ nhiệm */
  const users = V.users;
  V.users = () => {
    if (U.r != ADM && !LEAD.includes(U.r)) return users();
    const L = STAFF().filter((a) => a.r != ADM);
    return '<div class="card"><b>Phân công dạy và chủ nhiệm</b><div class="grid"><label>Giáo viên, lãnh đạo<select id="fxu">' + L.map((a) => '<option value="' + a.u + '">' + a.n + " (" + a.r + ")</option>").join("") +
      '</select></label><div class="fld"><span>Môn dạy</span>' + msHtml("fxs", SUBS, "Không dạy") + '</div><div class="fld"><span>Lớp dạy</span>' + msHtml("fxc", CLASSES.map((c) => c[0]), "Chưa chọn") +
      '</div><label>Chủ nhiệm (chỉ giáo viên)<select id="fxh"><option value="">Không</option>' + opt(CLASSES.map((c) => c[0])) + '</select></label></div><button class="btn" onclick="fxAssign()">Lưu phân công</button></div>' + users();
  };
  window.fxAssign = async () => {
    if (!confirm("Lưu phân công này? Phân công cũ của người được chọn sẽ được thay.")) return;
    if (await rpc("assign_staff", { p_user: $id("fxu").value, p_sub: msVal("fxs").join(","), p_classes: msVal("fxc"), p_home: $id("fxh").value })) { await refresh(); toast("Đã phân công"); }
  };
  const staffReg = staffRegScreen;
  staffRegScreen = () => {
    staffReg();
    const q = $id("sq");
    if (q) q.parentNode.outerHTML = '<label>Chức vụ<select disabled><option>Giáo viên</option></select></label><label>Môn dạy<select id="sq">' + SUBS.map((s) => '<option value="Giáo viên môn ' + s + '">' + s + "</option>").join("") + "</select></label>";
  };

  /* 8. Trao đổi với phụ huynh */
  const stu = () => (U.r == "Phụ huynh" ? U.u.slice(3) : (PUPILS().find((p) => p.c == CFG.cls && p.sid == selStu) || {}).u);
  V.par = () => {
    if (!D.length) return "<h2>Bản tin cho phụ huynh</h2>" + (myClasses().length > 1 ? clsBar() : "") + '<div class="card mut">Lớp chưa có học sinh.</div>';
    if (!D[selStu]) selStu = D[0].id;
    return "<h2>Bản tin cho phụ huynh</h2>" + (myClasses().length > 1 ? clsBar() : "") + '<div class="row">' + stuSel() + '</div><div class="card"><div class="msg" id="dg">' + digest(D[selStu]) +
      '</div></div><div class="card" style="margin-top:12px"><b>Trao đổi (tin nhắn lưu 7 ngày)</b><div id="fxchat" class="fx-chat"></div><div class="row"><input id="fxm" maxlength="500" placeholder="Nhập tin nhắn" style="flex:1;min-width:200px" onkeydown="if(event.key==\'Enter\')fxSend()"><button class="btn" onclick="fxSend()">Gửi</button>' +
      (U.r == "Phụ huynh" ? "" : '<button class="btn alt" onclick="document.getElementById(\'fxm\').value=document.getElementById(\'dg\').textContent.slice(0,500)">Chèn bản tin</button>') + "</div></div>";
  };
  async function chat() {
    const box = $id("fxchat"), s = box && stu();
    if (!box) return;
    if (!s) return (box.textContent = "Học sinh này chưa có tài khoản.");
    const { data, error } = await sb.from("messages").select("*").eq("student", s).order("id");
    if (s != stu()) return;
    box.innerHTML = error ? e(error.message) : data.map((m) => '<div class="fx-b' + (m.who.startsWith(U.n + " · ") ? " me" : "") + '"><small>' + e(m.who) + " · " + new Date(m.created_at).toLocaleString("vi-VN") + "</small>" + e(m.body) + "</div>").join("") || '<span class="mut">Chưa có tin nhắn.</span>';
    box.scrollTop = box.scrollHeight;
  }
  window.fxSend = async () => {
    const body = $id("fxm").value.trim(), s = stu();
    if (!body || !s) return;
    const { error } = await sb.from("messages").insert({ student: s, who: U.n + " · " + U.r, body });
    if (error) return toast(error.message);
    $id("fxm").value = ""; chat();
  };
  setInterval(() => { if (U && tab == "par") chat(); }, 15000);

  /* 9. Cơ cấu trường ở tab Giáo viên: chỉ Admin, Hiệu trưởng */
  const gv = V.gv;
  V.gv = () => {
    if (U.r == ADM || U.r == "Hiệu trưởng") return gv();
    const d = $(gv()); d.querySelectorAll(".pg-org").forEach((x) => x.remove());
    const two = d.querySelector(".pg-two"); if (two) two.style.display = "block";
    return d.innerHTML;
  };

  async function sync() {
    const r = await sb.from("grade_requests").select("*").eq("status", "pending").order("id");
    reqs = (r.data || []).filter((x) => CLASSES.some((c) => c[2] == x.class_id));
    if (U.r == ADM) logs = (await sb.from("logs").select("*").order("id", { ascending: false }).limit(200)).data || [];
  }
  const base = render;
  let last = "";
  render = function () {
    if (U && pulled != U.u) { pulled = U.u; return void pull().then(sync).finally(() => render()); }
    if (!U) pulled = "";
    base();
    if (!U) return;
    if (tab == "grades") guardInputs();
    if (tab == "par") chat();
    const k = tab + CFG.schoolId;
    if (k != last) { last = k; if (tab == "grades" || tab == "log") sync().then(render); }
  };
  if (U) render();
})();
