/* Cơ cấu trường: Trường -> Phân hiệu -> Khối -> Lớp.
   Admin tạo trường, phân hiệu, lớp. Hiệu trưởng (cấp trường) tạo phân hiệu và lớp của trường mình.
   Quyền được kiểm tra lại ở máy chủ (hàm create_school, create_campus, create_class, delete_* trong schema.sql). */
R["Quản trị viên (Admin)"].t.splice(2, 0, ["org", "Cơ cấu trường"]);
R["Hiệu trưởng"].t.splice(1, 0, ["org", "Cơ cấu trường"]);

const isSysAdmin = () => !!U && U.r == "Quản trị viên (Admin)";
const canOrg = () => isSysAdmin() || (!!U && U.r == "Hiệu trưởng" && !U.cm);

V.org = () => {
  const can = canOrg(),
    cps = ORG.campuses.filter((c) => c.school_id == CFG.schoolId),
    cls = ORG.classes.filter((k) => k.school_id == CFG.schoolId),
    lv = [6, 7, 8, 9, 10, 11, 12];
  const tree = cps.length
    ? cps
        .map((cp) => {
          const mine = cls.filter((k) => k.campus_id == cp.id),
            levels = [...new Set(mine.map((k) => k.level))].sort((a, b) => a - b);
          return (
            '<div class="card" style="margin-top:12px"><div class="row" style="justify-content:space-between"><b>' + cp.name + '</b><span class="mut">' + mine.length + " lớp</span>" +
            (isSysAdmin() ? '<label class="mut">Số <input id="cn' + cp.id + '" type="number" min="0" max="99" value="' + (cp.no ?? "") + '" style="width:64px"></label><button class="btn alt" onclick="orgSetNo(' + quote(cp.id) + ')">Gán số</button>' : "") +
            (can && !mine.length ? '<button class="btn alt" onclick="orgDelCampus(' + quote(cp.id) + ')">' + (V.delAsk == cp.id ? "Xác nhận xóa" : "Xóa phân hiệu") + "</button>" : "") +
            "</div>" +
            (levels.length
              ? levels
                  .map(
                    (l) =>
                      '<div class="mut" style="margin:10px 0 4px"><b>Khối ' + l + '</b></div><div class="wrap"><table><tr><th>Lớp</th><th>GVCN</th><th>Sĩ số</th><th></th></tr>' +
                      mine
                        .filter((k) => k.level == l)
                        .map((k) => {
                          const c = CLASSES.find((x) => x[0] == k.name),
                            n = STORE[k.name] ? STORE[k.name].length : "–";
                          return (
                            "<tr><td><b>" + k.name + "</b></td><td>" + ((c && c[1]) || '<span class="mut">Chưa phân công</span>') + "</td><td>" + n + "</td><td>" +
                            (can ? '<button class="btn alt" onclick="orgDelClass(' + quote(k.id) + ')">' + (V.delAsk == k.id ? "Xác nhận xóa" : "Xóa") + "</button>" : "") + "</td></tr>"
                          );
                        })
                        .join("") +
                      "</table></div>",
                  )
                  .join("")
              : '<div class="mut" style="margin-top:8px">Phân hiệu chưa có lớp.</div>') +
            "</div>"
          );
        })
        .join("")
    : '<div class="card mut" style="margin-top:12px">Trường chưa có phân hiệu.</div>';
  return (
    "<h2>Cơ cấu trường: " + CFG.school + "</h2>" +
    '<p class="mut">Trường → Phân hiệu → Khối → Lớp → Tổ → Thành viên. Tổ và thành viên quản lý ở tab "Tổ học tập" của từng lớp. Tên lớp không được trùng trong cùng một trường. Khi tạo lớp, hệ thống tự thêm số phân hiệu vào sau tên lớp: nhập 9A ở phân hiệu 2 sẽ thành 9A2. Phân hiệu số 0 thì giữ nguyên tên lớp.</p>' +
    (isSysAdmin()
      ? '<div class="card"><b>Thêm trường mới</b><div class="row" style="margin-top:8px"><input id="osn" placeholder="Tên trường" style="flex:1;min-width:200px"><input id="osc" placeholder="Mã trường, ví dụ TV3" style="width:170px" autocapitalize="characters"><button class="btn" onclick="orgAddSchool()">Tạo trường</button></div></div>'
      : "") +
    (can
      ? '<div class="card" style="margin-top:12px"><b>Thêm phân hiệu</b><div class="row" style="margin-top:8px"><input id="ocn" placeholder="Tên phân hiệu" style="flex:1;min-width:200px"><button class="btn" onclick="orgAddCampus()">Tạo phân hiệu</button></div></div>' +
        (cps.length
          ? '<div class="card" style="margin-top:12px"><b>Thêm lớp</b><div class="row" style="margin-top:8px"><label>Phân hiệu <select id="olc">' +
            cps.map((c) => '<option value="' + c.id + '">' + c.name + "</option>").join("") +
            '</select></label><label>Khối <select id="oll">' + lv.map((l) => "<option" + (l == 9 ? " selected" : "") + ">" + l + "</option>").join("") +
            '</select></label><input id="oln" placeholder="Tên lớp, ví dụ 9A" style="width:170px"><button class="btn" onclick="orgAddClass()">Tạo lớp</button></div></div>'
          : "")
      : '<p class="mut">Bạn chỉ xem cơ cấu. Admin hoặc Hiệu trưởng cấp trường được thêm, xóa.</p>') +
    '<div id="oerr" class="lerr" role="alert"></div>' + tree
  );
};

const orgDo = async (fn, args, ok) => {
  if (!(await rpc(fn, args))) return false;
  V.logs.unshift(U.n + " " + ok);
  await refreshOrg();
  toast("Đã " + ok);
  return true;
};
const orgVal = (id) => (document.getElementById(id) || { value: "" }).value.trim();
window.orgAddSchool = async () => {
  const n = clean(orgVal("osn")), c = orgVal("osc");
  if (!n) return toast("Nhập tên trường");
  if (!/^[0-9A-Za-z]{2,12}$/.test(c)) return toast("Mã trường gồm 2 đến 12 chữ cái hoặc số");
  const { data, error } = await sb.rpc("create_school", { p_name: n, p_code: c });
  if (error) return toast(error.message);
  V.logs.unshift(U.n + " tạo trường " + n);
  await loadOrg();
  await pickSchool(data); // chuyển sang trường vừa tạo
  toast("Đã tạo trường " + n);
};
window.orgAddCampus = () => {
  const n = clean(orgVal("ocn"));
  if (!n) return toast("Nhập tên phân hiệu");
  return orgDo("create_campus", { p_school: CFG.schoolId, p_name: n }, "tạo phân hiệu " + n);
};
window.orgAddClass = () => {
  const b = orgVal("oln").toUpperCase(),
    cp = ORG.campuses.find((c) => c.id == orgVal("olc"));
  if (!cp || cp.no == null) return toast("Chưa có số phân hiệu, hãy chạy SQL cập nhật và tải lại trang");
  if (!/^[0-9A-Z]{0,5}[A-Z]$/.test(b))
    return toast("Tên lớp gồm chữ và số, kết thúc bằng chữ cái, ví dụ 9A (số phân hiệu tự thêm vào sau)");
  const n = b + (cp.no || ""); // số 0: không thêm số vào tên lớp
  return orgDo("create_class", { p_campus: cp.id, p_level: +orgVal("oll"), p_name: n }, "tạo lớp " + n);
};
window.orgSetNo = (id) => {
  const c = ORG.campuses.find((x) => x.id == id),
    raw = orgVal("cn" + id),
    v = +raw;
  if (!c) return;
  if (raw === "" || !Number.isInteger(v) || v < 0 || v > 99) return toast("Số phân hiệu từ 0 đến 99");
  if (v == c.no) return toast("Phân hiệu này đã mang số " + v);
  return orgDo("set_campus_no", { p_campus: id, p_no: v }, "gán số " + v + " cho phân hiệu " + c.name);
};
window.orgDelClass = (id) => {
  const k = ORG.classes.find((x) => x.id == id);
  if (!k) return;
  if (V.delAsk != id) { V.delAsk = id; render(); return toast("Bấm Xóa lần nữa để xác nhận xóa lớp " + k.name); }
  V.delAsk = null;
  return orgDo("delete_class", { p_class: id }, "xóa lớp " + k.name);
};
window.orgDelCampus = (id) => {
  const c = ORG.campuses.find((x) => x.id == id);
  if (!c) return;
  if (V.delAsk != id) { V.delAsk = id; render(); return toast("Bấm Xóa lần nữa để xác nhận xóa phân hiệu " + c.name); }
  V.delAsk = null;
  return orgDo("delete_campus", { p_campus: id }, "xóa phân hiệu " + c.name);
};
