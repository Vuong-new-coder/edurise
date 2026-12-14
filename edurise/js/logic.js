/* Tính điểm, học lực, điểm nguy cơ, huy hiệu, bản tin phụ huynh */
const num = (v) => (v === "" || v == null || isNaN(+v) ? null : +v);
function avgSub(st, s) {
  const x = st.sc[s],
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
const absN = (st) => st.ab.filter((v) => v == 2).length,
  exN = (st) => st.ab.filter((v) => v == 1).length;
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
    st.sc[s].tx.forEach((v) => {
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
    why.push("Vắng không phép " + a + " buổi trong " + DAYS + " ngày");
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
    best = SUBS.slice().sort((x, y) => avgSub(st, y) - avgSub(st, x))[0],
    w = SUBS.slice().sort((x, y) => avgSub(st, x) - avgSub(st, y))[0];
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
    "Môn nổi bật là " +
    best +
    " (" +
    avgSub(st, best).toFixed(1) +
    "); môn cần hỗ trợ thêm là " +
    w +
    " (" +
    avgSub(st, w).toFixed(1) +
    "). Em vắng " +
    absN(st) +
    " buổi không phép và " +
    exN(st) +
    " buổi có phép. Gợi ý: ôn " +
    w +
    " khoảng 20 phút mỗi tối."
  );
}
