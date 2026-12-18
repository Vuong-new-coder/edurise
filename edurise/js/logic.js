/* Tính điểm, học lực, điểm nguy cơ, huy hiệu, bản tin phụ huynh */
const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
// Học sinh đã có từ trước chưa có ô điểm của môn mới (ví dụ Tin học, GDCD thêm sau): bổ sung ô trống để không bị lỗi
// ---------- Làm sạch dữ liệu đọc từ máy chủ ----------
// Dữ liệu lớp do người có quyền ghi gửi lên; trước khi hiện ra trang, giữ lại đúng kiểu và bỏ ký tự nguy hiểm (chống chèn mã).
const cleanTxt = (v) => String(v == null ? "" : v).replace(/[<>&"'`]/g, "").replace(/\s+/g, " ").trim();
const cleanScore = (v) => {
  v = String(v == null ? "" : v).trim().replace(",", ".");
  return /^\d{1,2}(\.\d{1,2})?$/.test(v) && +v <= 10 ? v : "";
};
function sanitizeStudent(st, i) {
  if (!Number.isInteger(st.id)) st.id = i;
  st.name = cleanTxt(st.name);
  st.xp = Number.isFinite(+st.xp) ? +st.xp : 0;
  if (st.sq !== undefined && !(Number.isInteger(st.sq) && st.sq >= 0 && st.sq < 4)) delete st.sq;
  fixSc(st);
  SUBS.forEach((s) => {
    const x = st.sc[s];
    x.tx = [0, 1, 2].map((k) => cleanScore((x.tx || [])[k]));
    x.gk = cleanScore(x.gk);
    x.ck = cleanScore(x.ck);
  });
  const a = attOf(st); // điểm danh: chỉ giữ tháng dạng yyyy-mm, ngày 1 đến 31, trạng thái 1 hoặc 2
  Object.keys(a).forEach((m) => {
    if (!/^\d{4}-\d{2}$/.test(m) || !a[m] || typeof a[m] != "object") return delete a[m];
    Object.keys(a[m]).forEach((d) => {
      const v = +a[m][d];
      if (!/^\d{1,2}$/.test(d) || +d < 1 || +d > 31 || (v != 1 && v != 2)) delete a[m][d];
      else a[m][d] = v;
    });
  });
  return st;
}
// Tổ học tập (0 đến 3) của học sinh: lưu ở st.sq, học sinh cũ chưa có thì tính theo id % 4
const sqOf = (st) => (st && Number.isInteger(st.sq) && st.sq >= 0 && st.sq < 4 ? st.sq : st ? st.id % 4 : 0);
const blankSc = () => ({ tx: ["", "", ""], gk: "", ck: "" });
function fixSc(st) {
  st.sc = st.sc || {};
  SUBS.forEach((s) => {
    if (!st.sc[s]) st.sc[s] = blankSc();
  });
  return st;
}
function avgSub(st, s) {
  const x = (st.sc && st.sc[s]) || blankSc(),
    tx = x.tx.map(num).filter((v) => v !== null);
  let sum = tx.reduce((a, b) => a + b, 0),
    w = tx.length;
  const gk = num(x.gk),
    ck = num(x.ck);
  if (gk !== null) {
    sum += 2 * gk;
    w += 2;
  }
  if (ck !== null) {
    sum += 3 * ck;
    w += 3;
  }
  return w ? sum / w : null;
}
function gpa(st) {
  const a = SUBS.map((s) => avgSub(st, s)).filter((v) => v !== null);
  return a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
}
/* ---------- Điểm danh theo tháng ----------
   Mỗi học sinh có st.att = { "2026-12": { "3": 2, "10": 1 } }: tháng, rồi ngày, rồi trạng thái
   (1 = vắng có phép, 2 = vắng không phép). Ngày không ghi nghĩa là có mặt.
   Dữ liệu cũ (st.ab, 20 ngày gần nhất) tự chuyển sang kiểu này. */
const STUDY = [1, 2, 3, 4, 5]; // ngày học trong tuần: 1 = thứ 2 ... 6 = thứ 7, 0 = chủ nhật. Trường học 5 ngày/tuần thì bỏ số 6.
// Ngày nghỉ: 1/1, 30/4, 1/5, 2/9 tự động. Các ngày nghỉ khác (Tết Nguyên đán, Giỗ Tổ, nghỉ bù...) thêm vào HOLIDAYS theo mẫu "2027-02-08".
const HOLIDAYS = [];
const FIXED_OFF = ["01-01", "04-30", "05-01", "09-02"];
const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const isStudyDay = (dt) => STUDY.includes(dt.getDay()) && !HOLIDAYS.includes(ymd(dt)) && !FIXED_OFF.includes(ymd(dt).slice(5));
const monthKey = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
function attOf(st) {
  if (!st.att) {
    st.att = {};
    if (st.ab) {
      const t = new Date(),
        n = st.ab.length;
      st.ab.forEach((v, i) => {
        if (!v) return;
        const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - (n - 1 - i)),
          k = monthKey(d);
        (st.att[k] = st.att[k] || {})[d.getDate()] = v;
      });
      delete st.ab;
    }
  }
  return st.att;
}
const getAtt = (st, m, d) => (attOf(st)[m] && attOf(st)[m][d]) || 0;
function setAtt(st, m, d, v) {
  const a = attOf(st);
  if (v) (a[m] = a[m] || {})[d] = v;
  else if (a[m]) {
    delete a[m][d];
    if (!Object.keys(a[m]).length) delete a[m];
  }
}
function attCount(st, v, m) {
  const a = attOf(st);
  let n = 0;
  Object.keys(a).forEach((k) => {
    if (m && k != m) return;
    Object.keys(a[k]).forEach((d) => {
      if (a[k][d] == v) n++;
    });
  });
  return n;
}
// Số buổi vắng không phép / có phép: của tháng m, hoặc cả kỳ nếu không nói tháng
const absN = (st, m) => attCount(st, 2, m),
  exN = (st, m) => attCount(st, 1, m);
const attSum = (st, m) => absN(st, m) + " KP · " + exN(st, m) + " CP";
// Số ngày học của tháng m tính tới hôm nay
function studyDays(m) {
  const [y, mo] = m.split("-").map(Number),
    n = new Date(y, mo, 0).getDate(),
    now = new Date();
  let c = 0;
  for (let d = 1; d <= n; d++) {
    const dt = new Date(y, mo - 1, d);
    if (dt > now) break;
    if (isStudyDay(dt)) c++;
  }
  return c;
}
// Tỉ lệ chuyên cần của cả lớp trong tháng m (mặc định tháng này), chỉ trừ buổi vắng không phép
function attRate(list, m) {
  m = m || monthKey(new Date());
  const sd = studyDays(m);
  if (!list.length || !sd) return 100;
  return Math.max(0, 100 - (list.reduce((a, s) => a + absN(s, m), 0) / (list.length * sd)) * 100);
}
function rank(g) {
  return g >= 8
    ? ["Giỏi", "t-ok"]
    : g >= 6.5
      ? ["Khá", "t-ok"]
      : g >= 5
        ? ["Trung bình", "t-w"]
        : ["Yếu", "t-b"];
}
function trend(st) {
  const xs = [];
  SUBS.forEach((s) =>
    ((st.sc && st.sc[s]) || blankSc()).tx.forEach((v) => {
      if (num(v) !== null) xs.push(+v);
    }),
  );
  if (xs.length < 6) return 0;
  const h = xs.length >> 1;
  const a = xs.slice(0, h).reduce((p, c) => p + c, 0) / h,
    b = xs.slice(h).reduce((p, c) => p + c, 0) / (xs.length - h);
  return b - a;
}
function risk(st) {
  let sc = 0,
    why = [];
  const g = gpa(st);
  if (g < 6.5) {
    sc += (6.5 - g) * 14;
    why.push("Điểm trung bình " + g.toFixed(1) + " thấp hơn mức khá");
  }
  const low = SUBS.filter((s) => {
    const a = avgSub(st, s);
    return a !== null && a < 5; // điểm trung bình 0 vẫn là dưới 5
  });
  if (low.length) {
    sc += low.length * 8;
    why.push("Dưới 5.0 ở môn: " + low.join(", "));
  }
  const a = absN(st);
  if (a >= 2) {
    sc += a * 5;
    why.push("Vắng không phép " + a + " buổi từ đầu kỳ");
  }
  const t = trend(st);
  if (t < -0.5) {
    sc += Math.abs(t) * 10;
    why.push("Điểm giảm " + Math.abs(t).toFixed(1) + " so với đầu kỳ");
  }
  return { score: Math.min(99, Math.round(sc)), why };
}
function sugg(st, r) {
  const o = [];
  const av10 = (m) => (avgSub(st, m) === null ? 10 : avgSub(st, m)); // môn chưa có điểm xếp cuối
  const w = SUBS.slice().sort((x, y) => av10(x) - av10(y))[0];
  if (r.score >= 50) o.push("Gặp phụ huynh trong tuần này");
  if (r.score >= 25) o.push("Xếp bạn học kèm môn " + w);
  if (absN(st) >= 3) o.push("Tìm hiểu lý do nghỉ học");
  if (!o.length) o.push("Duy trì, khen ngợi trên lớp");
  return o;
}
function toast(m) {
  const t = document.getElementById("toast");
  t.textContent = m;
  t.className = "s";
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.className = ""), 1800);
}
function badges(st) {
  const b = [];
  if (absN(st) == 0) b.push("Chuyên cần tuyệt đối");
  if (gpa(st) >= 8) b.push("Ngôi sao học tập");
  if (trend(st) > 0.5) b.push("Tiến bộ vượt bậc");
  if (SUBS.some((s) => (avgSub(st, s) || 0) >= 9)) b.push("Điểm 9+");
  return b;
}
function digest(st) {
  if (SUBS.every((s) => avgSub(st, s) === null))
    return (
      "Kính gửi phụ huynh em " +
      st.name +
      ". Em mới vào lớp nên chưa có điểm. Bản tin sẽ được cập nhật khi giáo viên nhập điểm đầu tiên."
    );
  const g = gpa(st),
    r = rank(g)[0],
    t = trend(st),
    have = SUBS.filter((s) => avgSub(st, s) !== null), // chỉ xét môn đã có điểm
    best = have.slice().sort((x, y) => avgSub(st, y) - avgSub(st, x))[0],
    w = have.slice().sort((x, y) => avgSub(st, x) - avgSub(st, y))[0];
  return (
    "Kính gửi phụ huynh em " +
    st.name +
    ". Tính đến nay, em đạt điểm trung bình " +
    g.toFixed(2) +
    " (học lực " +
    r +
    "). " +
    (t > 0.3
      ? "Điểm đang tăng so với đầu kỳ. "
      : t < -0.3
        ? "Điểm có xu hướng giảm so với đầu kỳ. "
        : "Kết quả khá ổn định. ") +
    (best == w
      ? "Hiện em mới có điểm môn " + best + " (" + avgSub(st, best).toFixed(1) + "). "
      : "Môn nổi bật là " + best + " (" + avgSub(st, best).toFixed(1) + "); môn cần hỗ trợ thêm là " + w + " (" + avgSub(st, w).toFixed(1) + "). ") +
    "Em vắng " +
    absN(st) +
    " buổi không phép và " +
    exN(st) +
    " buổi có phép. Gợi ý: ôn " +
    w +
    " khoảng 20 phút mỗi tối."
  );
}

/* ---------- Tick xác nhận: Chăm chỉ (xanh lá), Giỏi và chăm chỉ (xanh dương), Xuất sắc (vàng) ----------
   Hệ thống chưa có phần làm bài tập riêng, nên tạm tính từ dữ liệu có sẵn:
   - "Làm bài" = số đầu điểm giáo viên đã nhập (điểm thường xuyên, giữa kỳ, cuối kỳ của các môn)
   - "Chính xác" = điểm trung bình
   - "Chăm" = số buổi vắng không phép */
// Ngưỡng cho tick. Cả học kỳ mỗi em có tối đa 5 đầu điểm mỗi môn (số môn nhân 5), muốn tick khó hơn thì tăng doneMin và goldDone.
const TICK = { doneMin: 8, absMax: 2, goodAvg: 7.0, goldDone: 15, goldAvg: 8.0, goldAbs: 1, topAvg: 9.0 };
function work(st) {
  let n = 0;
  SUBS.forEach((s) => {
    const x = (st.sc && st.sc[s]) || blankSc();
    x.tx.forEach((v) => { if (num(v) !== null) n++; });
    if (num(x.gk) !== null) n++;
    if (num(x.ck) !== null) n++;
  });
  return n;
}
// 0: chưa có tick, 1: xanh lá, 2: xanh dương, 3: vàng, 4: cầu vồng (điểm trung bình từ topAvg)
function tickLevel(st) {
  const w = work(st), g = gpa(st), a = absN(st);
  if (w >= TICK.goldDone && g >= TICK.topAvg && a <= TICK.goldAbs) return 4;
  if (w >= TICK.goldDone && g >= TICK.goldAvg && a <= TICK.goldAbs) return 3;
  if (w >= TICK.doneMin && g >= TICK.goodAvg && a <= TICK.absMax) return 2;
  if (w >= TICK.doneMin && a <= TICK.absMax) return 1;
  return 0;
}
const TICKS = [
  null,
  { t: "Học sinh chăm chỉ", d: "Đi học đều (vắng không phép từ " + TICK.absMax + " buổi trở xuống) và đã có từ " + TICK.doneMin + " đầu điểm." },
  { t: "Học sinh giỏi, chăm chỉ", d: "Chăm chỉ và điểm trung bình từ " + TICK.goodAvg + " trở lên." },
  { t: "Học sinh xuất sắc", d: "Làm nhiều bài (từ " + TICK.goldDone + " đầu điểm), điểm trung bình từ " + TICK.goldAvg + " trở lên, vắng không phép tối đa " + TICK.goldAbs + " buổi." },
  { t: "Học sinh xuất sắc đặc biệt", d: "Đủ điều kiện xuất sắc và điểm trung bình từ " + TICK.topAvg.toFixed(1) + " trở lên. Mức cao nhất." },
];
const BADGE_PATH = (() => {
  let d = "";
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 9.6 : 11, a = (Math.PI * 2 * i) / 16 - Math.PI / 2;
    d += (i ? "L" : "M") + (12 + r * Math.cos(a)).toFixed(2) + " " + (12 + r * Math.sin(a)).toFixed(2);
  }
  return d + "Z";
})();
let tkSeq = 0;
const calmMotion = () => typeof matchMedia == "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
// Tick có hào quang (aura): mức vàng có quầng sáng nhịp thở, mức đặc biệt thêm hai vòng sóng lan ra và màu cầu vồng xoay
const tickSvg = (l) => {
  const id = "tk" + ++tkSeq;
  let defs = "", fill = "currentColor", aura = "";
  if (l >= 3) {
    const halo =
      l == 4
        ? '<stop offset="0" stop-color="#e879f9" stop-opacity=".8"/><stop offset=".55" stop-color="#8b5cf6" stop-opacity=".35"/><stop offset="1" stop-color="#22c3ee" stop-opacity="0"/>'
        : '<stop offset="0" stop-color="currentColor" stop-opacity=".7"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>';
    defs += '<radialGradient id="' + id + 'h">' + halo + "</radialGradient>";
    aura += '<circle class="au au-h" cx="12" cy="12" r="15" fill="url(#' + id + 'h)"/>';
    if (l == 4)
      aura +=
        '<circle class="au au-r" cx="12" cy="12" r="11" fill="none" stroke="#c084fc" stroke-width="1.2"/>' +
        '<circle class="au au-r au-r2" cx="12" cy="12" r="11" fill="none" stroke="#22c3ee" stroke-width="1"/>';
  }
  if (l == 4) {
    defs +=
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5ea8"/><stop offset=".5" stop-color="#a855f7"/><stop offset="1" stop-color="#22c3ee"/>' +
      (calmMotion() ? "" : '<animateTransform attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="5s" repeatCount="indefinite"/>') +
      "</linearGradient>";
    fill = "url(#" + id + "g)";
  }
  return (
    '<svg class="tick t' + l + '" viewBox="0 0 24 24" role="img" aria-label="' + TICKS[l].t + '"><title>' + TICKS[l].t + ": " + TICKS[l].d + "</title>" +
    (defs ? "<defs>" + defs + "</defs>" : "") + aura +
    '<path d="' + BADGE_PATH + '" fill="' + fill + '" stroke="' + fill + '" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  );
};
const tick = (st) => { const l = tickLevel(st); return l ? tickSvg(l) : ""; };
const tickLegend = () =>
  '<div class="card legend"><b>Tick xác nhận</b>' +
  [1, 2, 3, 4].map((l) => '<div class="lg">' + tickSvg(l) + "<span><b>" + TICKS[l].t + "</b><br><span class=\"mut\">" + TICKS[l].d + "</span></span></div>").join("") + "</div>";
