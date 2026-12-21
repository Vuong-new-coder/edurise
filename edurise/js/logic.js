/* Tính điểm, học lực, điểm nguy cơ, huy hiệu, bản tin phụ huynh */
const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
// Học sinh đã có từ trước chưa có ô điểm của môn mới (ví dụ Tin học, GDCD thêm sau): bổ sung ô trống để không bị lỗi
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
    if (STUDY.includes(dt.getDay())) c++;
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
  const low = SUBS.filter((s) => (avgSub(st, s) || 10) < 5);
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
  const w = SUBS.slice().sort(
    (x, y) => (avgSub(st, x) || 10) - (avgSub(st, y) || 10),
  )[0];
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
    ". Tuần qua em đạt điểm trung bình " +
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

/* ---------- Tick xác nhận: Chăm chỉ (xanh lá), Giỏi và chăm chỉ (xanh dương), Xuất sắc (vàng), Xuất sắc vượt trội (tím) ----------
   Hệ thống chưa có phần làm bài tập riêng, nên tạm tính từ dữ liệu có sẵn:
   - "Làm bài" = số đầu điểm giáo viên đã nhập (điểm thường xuyên, giữa kỳ, cuối kỳ của các môn)
   - "Chính xác" = điểm trung bình
   - "Chăm" = số buổi vắng không phép */
// Tick xanh lá là mức cơ bản; xanh dương, vàng, tím cần thêm điểm trung bình theo ngưỡng.
const TICK = { doneMin: 12, absMax: 2, goodAvg: 7.0, blueDone: 15, goldDone: 15, goldAvg: 8.0, goldAbs: 1, purpleDone: 15, purpleAvg: 9.0 };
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
// 0: chưa có tick, 1: xanh lá, 2: xanh dương, 3: vàng, 4: tím
function tickLevel(st) {
  const w = work(st), g = gpa(st), a = absN(st);
  if (w >= TICK.purpleDone && g >= TICK.purpleAvg && a === 0) return 4;
  if (w >= TICK.goldDone && g >= TICK.goldAvg && a <= TICK.goldAbs) return 3;
  if (w >= TICK.blueDone && g >= TICK.goodAvg && a <= TICK.absMax) return 2;
  if (w >= TICK.doneMin && a <= TICK.absMax) return 1;
  return 0;
}
const TICKS = [
  null,
  { t: "Học sinh chăm chỉ", d: "Đi học đều (vắng không phép từ " + TICK.absMax + " buổi trở xuống) và đã có từ " + TICK.doneMin + " đầu điểm." },
  { t: "Học sinh giỏi, chăm chỉ", d: "Chăm chỉ, có từ " + TICK.blueDone + " đầu điểm, điểm trung bình từ " + TICK.goodAvg + " trở lên và vắng không phép tối đa " + TICK.absMax + " buổi." },
  { t: "Học sinh xuất sắc", d: "Có từ " + TICK.goldDone + " đầu điểm, điểm trung bình từ " + TICK.goldAvg + " trở lên và vắng không phép tối đa " + TICK.goldAbs + " buổi." },
  { t: "Học sinh xuất sắc vượt trội", d: "Không vắng không phép, điểm trung bình từ " + TICK.purpleAvg + " trở lên và có từ " + TICK.purpleDone + " đầu điểm." },
];
const BADGE_PATH = (() => {
  let d = "";
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 9.6 : 11, a = (Math.PI * 2 * i) / 16 - Math.PI / 2;
    d += (i ? "L" : "M") + (12 + r * Math.cos(a)).toFixed(2) + " " + (12 + r * Math.sin(a)).toFixed(2);
  }
  return d + "Z";
})();
let tickEffectsInstalled = false;
function installTickEffects() {
  if (tickEffectsInstalled || !document.head) return;
  const style = document.createElement("style");
  style.textContent = `
    .tick.t3 {
      filter: drop-shadow(0 0 4px rgba(245, 180, 0, .95)) drop-shadow(0 0 10px rgba(245, 180, 0, .7));
      animation: tickGoldGlow 1.8s ease-in-out infinite;
    }
    .tick.t4 {
      color: #9333ea;
      filter: drop-shadow(0 0 4px rgba(147, 51, 234, .95)) drop-shadow(0 0 11px rgba(236, 72, 153, .8));
      animation: tickPrismaticGlow 3s ease-in-out infinite;
    }
    @keyframes tickGoldGlow {
      0%, 100% { filter: drop-shadow(0 0 3px rgba(245, 180, 0, .8)) drop-shadow(0 0 8px rgba(245, 180, 0, .55)); }
      50% { filter: drop-shadow(0 0 6px rgba(255, 200, 40, 1)) drop-shadow(0 0 14px rgba(245, 180, 0, .85)); }
    }
    @keyframes tickPrismaticGlow {
      0%, 100% { color: #9333ea; filter: drop-shadow(0 0 4px rgba(147, 51, 234, .95)) drop-shadow(0 0 11px rgba(236, 72, 153, .75)); }
      33% { color: #ec4899; filter: drop-shadow(0 0 5px rgba(236, 72, 153, 1)) drop-shadow(0 0 13px rgba(168, 85, 247, .85)); }
      66% { color: #6366f1; filter: drop-shadow(0 0 5px rgba(99, 102, 241, 1)) drop-shadow(0 0 13px rgba(34, 211, 238, .8)); }
    }
  `;
  document.head.appendChild(style);
  tickEffectsInstalled = true;
}
const tickSvg = (l) => {
  installTickEffects();
  return '<svg class="tick t' + l + '" viewBox="0 0 24 24" role="img" aria-label="' + TICKS[l].t + '"><title>' + TICKS[l].t + ": " + TICKS[l].d +
  '"><path d="' + BADGE_PATH + '" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M7.6 12.4l3 3 5.8-6.2" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
};
const tick = (st) => { const l = tickLevel(st); return l ? tickSvg(l) : ""; };
const tickLegend = () =>
  '<div class="card legend"><b>Tick xác nhận</b>' +
  [1, 2, 3, 4].map((l) => '<div class="lg">' + tickSvg(l) + "<span><b>" + TICKS[l].t + "</b><br><span class=\"mut\">" + TICKS[l].d + "</span></span></div>").join("") + "</div>";

// Tổ của học sinh: st.sq (0 đến 3), mặc định theo id
const sqOf = (st) => (st && [0, 1, 2, 3].includes(+st.sq) ? +st.sq : ((st && +st.id) || 0) % 4);

// Ngày học trong tuần (dùng STUDY ở trên)
const isStudyDay = (dt) => STUDY.includes(dt.getDay());

// Làm sạch dữ liệu 1 học sinh khi tải từ máy chủ
function sanitizeStudent(st, i) {
  if (typeof st.id !== "number") st.id = i;
  st.name = String(st.name || "").replace(/[<>&"'`]/g, "");
  st.xp = Number.isFinite(+st.xp) ? +st.xp : 0;
  if (st.sq !== undefined && ![0, 1, 2, 3].includes(+st.sq)) delete st.sq;
  fixSc(st); // bổ sung ô điểm cho môn còn thiếu
  attOf(st); // chuyển dữ liệu điểm danh cũ sang kiểu theo tháng
  return st;
}
