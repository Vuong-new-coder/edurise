/* Giao diện các màn hình dùng chung: tổng quan, sổ điểm, điểm danh, cảnh báo, thi đua, hồ sơ, mục tiêu, bản tin */
const $ = (h) => {
  const d = document.createElement("div");
  d.innerHTML = h;
  return d;
};
const tickFor = (st) => '<span data-tick-student="' + st.id + '">' + tick(st) + "</span>";
function stuSel() {
  if (U && U.sid != null) {
    selStu = U.sid;
    return "<b>" + D[selStu].name + tickFor(D[selStu]) + "</b>";
  }
  return (
    '<select id="ss" aria-label="Chọn học sinh">' +
    D.map(
      (s) =>
        '<option value="' +
        s.id +
        '"' +
        (s.id == selStu ? " selected" : "") +
        ">" +
        s.name +
        "</option>",
    ).join("") +
    "</select>"
  );
}
function bindSel() {
  const e = document.getElementById("ss");
  if (e)
    e.onchange = () => {
      selStu = +e.value;
      render();
    };
}
const V = {
  home() {
    const g = D.map(gpa),
      av = g.reduce((a, b) => a + b, 0) / g.length,
      rs = D.map(risk),
      hi = rs.filter((r) => r.score >= 50).length;
    const dist = [
      ["Giỏi", 0],
      ["Khá", 0],
      ["Trung bình", 0],
      ["Yếu", 0],
    ];
    g.forEach(
      (x) =>
        dist[["Giỏi", "Khá", "Trung bình", "Yếu"].indexOf(rank(x)[0])][1]++,
    );
    const att = attRate(D);
    return (
      "<h2>Tổng quan lớp " +
      CFG.cls +
      '</h2><div class="grid"><div class="card"><div class="mut">Sĩ số</div><div class="big">' +
      D.length +
      '</div></div><div class="card"><div class="mut">Điểm TB cả lớp</div><div class="big">' +
      av.toFixed(2) +
      '</div></div><div class="card"><div class="mut">Chuyên cần tháng này</div><div class="big">' +
      att.toFixed(0) +
      '%</div></div><div class="card"><div class="mut">Cần quan tâm ngay</div><div class="big" style="color:var(--r)">' +
      hi +
      "</div></div></div>" +
      '<div class="card" style="margin-top:12px"><b>Phân bố học lực</b>' +
      dist
        .map(
          (d) =>
            '<div class="rank"><span style="width:90px">' +
            d[0] +
            '</span><div class="bar"><i style="width:' +
            (d[1] / D.length) * 100 +
            '%;background:var(--g)"></i></div><b>' +
            d[1] +
            "</b></div>",
        )
        .join("") +
      "</div>" +
      '<div class="card" style="margin-top:12px"><b>Việc nên làm hôm nay</b>' +
      D.map((s, i) => ({ s, r: rs[i] }))
        .filter((x) => x.r.score >= 25)
        .sort((a, b) => b.r.score - a.r.score)
        .slice(0, 4)
        .map(
          (x) =>
            '<div class="msg"><b>' +
            x.s.name +
            "</b> – " +
            sugg(x.s, x.r)[0] +
            "</div>",
        )
        .join("") +
      "</div>"
    );
  },
  grades() {
    return (
      '<h2>Sổ điểm</h2><div class="row"><select id="gs">' +
      SUBS.map(
        (s) =>
          "<option" + (s == V.sub ? " selected" : "") + ">" + s + "</option>",
      ).join("") +
      '</select><span class="mut">Hệ số 1: 3 điểm thường xuyên · Hệ số 2: giữa kỳ · Hệ số 3: cuối kỳ. Gõ điểm, hệ thống tự tính ngay.</span></div><div class="card wrap"><table><tr><th>Học sinh</th><th>TX1</th><th>TX2</th><th>TX3</th><th>Giữa kỳ</th><th>Cuối kỳ</th><th>TB môn</th></tr>' +
      D.map((st) => {
        const x = fixSc(st).sc[V.sub],
          a = avgSub(st, V.sub);
        return (
          "<tr><td>" +
          st.name +
          tickFor(st) +
          "</td>" +
          [0, 1, 2]
            .map(
              (i) =>
                '<td><input data-i="' +
                st.id +
                '" data-k="tx' +
                i +
                '" value="' +
                x.tx[i] +
                '" inputmode="decimal" aria-label="TX' +
                (i + 1) +
                " " +
                st.name +
                '"></td>',
            )
            .join("") +
          '<td><input data-i="' +
          st.id +
          '" data-k="gk" value="' +
          x.gk +
          '" inputmode="decimal" aria-label="Giữa kỳ ' +
          st.name +
          '"></td><td><input data-i="' +
          st.id +
          '" data-k="ck" value="' +
          x.ck +
          '" inputmode="decimal" aria-label="Cuối kỳ ' +
          st.name +
          '"></td><td><b id="a' +
          st.id +
          '">' +
          (a === null ? "–" : a.toFixed(1)) +
          "</b></td></tr>"
        );
      }).join("") +
      "</table></div>"
    );
  },
  att() {
    const m = V.am || (V.am = monthKey(new Date())),
      [y, mo] = m.split("-").map(Number),
      n = new Date(y, mo, 0).getDate(),
      now = new Date(),
      isCur = m == monthKey(now),
      WD = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"],
      cell = (st, d) => {
        const dt = new Date(y, mo - 1, d),
          t = WD[dt.getDay()] + ", " + d + "/" + mo;
        if (!isStudyDay(dt))
          return '<b class="off" data-n="' + d + '" title="' + t + ' (không học)"></b>';
        if (dt > now)
          return '<b class="fut" data-n="' + d + '" title="' + t + ' (chưa tới)"></b>';
        const v = getAtt(st, m, d);
        return (
          '<b class="' + (v == 1 ? "e" : v == 2 ? "x" : "") + '" data-i="' + st.id + '" data-d="' + d +
          '" data-n="' + d + '" title="' + t + '"></b>'
        );
      };
    return (
      '<h2>Điểm danh tháng ' + mo + "/" + y + '</h2><div class="row"><button class="btn alt" onclick="attMonth(-1)">Tháng trước</button><b>Tháng ' +
      mo + "/" + y + '</b><button class="btn alt" onclick="attMonth(1)"' + (isCur ? " disabled" : "") + ">Tháng sau</button>" +
      (isCur ? "" : '<button class="btn alt" onclick="attMonth(0)">Về tháng này</button>') +
      '</div><p class="mut">Bấm vào ô để đổi: xanh = có mặt, vàng = vắng có phép (CP), đỏ = vắng không phép (KP). Ô nét đứt là ngày không học, ô mờ là ngày chưa tới. Chuyên cần tháng này của lớp: ' +
      attRate(D, m).toFixed(0) + '%.</p><div class="card">' +
      D.map(
        (st) =>
          '<div class="rank"><span style="width:170px;flex:none">' + st.name + tickFor(st) + '</span><div class="hm">' +
          Array.from({ length: n }, (_, i) => cell(st, i + 1)).join("") +
          '</div><span class="mut" id="ac' + st.id + '">' + attSum(st, m) + "</span></div>",
      ).join("") +
      "</div>"
    );
  },
  risk() {
    const l = D.map((s, i) => ({ s, r: risk(s) })).sort(
      (a, b) => b.r.score - a.r.score,
    );
    return (
      '<h2>Cảnh báo sớm</h2><p class="mut">Hệ thống chấm điểm nguy cơ từ điểm số, xu hướng điểm và chuyên cần, rồi gợi ý việc cần làm cho giáo viên.</p>' +
      l
        .map((x) => {
          const c = x.r.score >= 50 ? "t-b" : x.r.score >= 25 ? "t-w" : "t-ok";
          return (
            '<div class="card risk"><div class="rn ' +
            c +
            '">' +
            x.r.score +
            "</div><div><b>" +
            x.s.name +
            tickFor(x.s) +
            '</b> <span class="tag ' +
            c +
            '">' +
            (x.r.score >= 50
              ? "Nguy cơ cao"
              : x.r.score >= 25
                ? "Cần theo dõi"
                : "Ổn định") +
            "</span>" +
            (x.r.why.length
              ? '<ul style="margin:6px 0 4px;padding-left:18px">' +
                x.r.why.map((w) => "<li>" + w + "</li>").join("") +
                "</ul>"
              : '<div class="mut">Không có dấu hiệu bất thường.</div>') +
            '<div class="mut">Gợi ý: ' +
            sugg(x.s, x.r).join(" · ") +
            "</div></div></div>"
          );
        })
        .join("")
    );
  },
  rank() {
    const l = D.map((s) => ({
        s,
        x: s.xp + Math.round(gpa(s) * 20) - absN(s) * 10 + badges(s).length * 30,
      })).sort((a, b) => b.x - a.x);
    if (!l.length)
      return '<h2>Bảng thi đua</h2><div class="card mut">Chưa có học sinh trong lớp.</div>';
    const m = l[0].x || 1,
      ini = (n) => n.trim().split(" ").pop().charAt(0).toUpperCase(),
      crown =
        '<svg class="crown" viewBox="0 0 32 24" aria-hidden="true"><path d="M2 20L0 5l8 7 8-11 8 11 8-7-2 15z" fill="#ffc53d"/><circle cx="16" cy="3" r="2" fill="#fff4c2"/></svg>',
      pod = [1, 0, 2]
        .filter((i) => l[i])
        .map((i) => {
          const o = l[i], k = i + 1;
          return (
            '<div class="pod p' + k + '"><div class="av">' + (k == 1 ? crown : "") + ini(o.s.name) + '</div><div class="pn">' +
            o.s.name + tickFor(o.s) + '</div><div class="ps"><b>' + o.x + '</b> điểm thi đua</div><div class="pb">' + k + "</div></div>"
          );
        })
        .join("");
    return (
      '<h2>Bảng thi đua</h2><p class="mut">Điểm thi đua = điểm tích lũy + học lực + huy hiệu − vắng không phép. Học sinh nhận huy hiệu khi tiến bộ hoặc chuyên cần, không chỉ khi điểm cao.</p>' +
      '<div class="podium">' + pod + "</div>" + tickLegend() +
      '<div class="card" style="margin-top:12px">' +
      l
        .map(
          (o, i) =>
            '<div class="rank"><span class="p">' + (i + 1) + '</span><div style="flex:1"><b>' + o.s.name + tickFor(o.s) +
            '</b><div class="mut">' + (badges(o.s).join(" · ") || "Chưa có huy hiệu") +
            '</div><div class="bar"><i style="width:' + (Math.max(o.x, 0) / m) * 100 + '%;background:linear-gradient(90deg,var(--g),var(--g2))"></i></div></div><b>' + o.x + "</b></div>",
        )
        .join("") +
      "</div>"
    );
  },
  me() {
    const st = D[selStu],
      g = gpa(st),
      r = rank(g);
    return (
      '<h2>Hồ sơ học sinh</h2><div class="row">' +
      stuSel() +
      '</div><div class="grid"><div class="card"><div class="mut">Điểm TB</div><div class="big">' +
      g.toFixed(2) +
      '</div><span class="tag ' +
      r[1] +
      '">' +
      r[0] +
      '</span></div><div class="card"><div class="mut">Vắng không phép / có phép</div><div class="big">' +
      absN(st) +
      " / " +
      exN(st) +
      '</div></div><div class="card"><div class="mut">Điểm tích lũy</div><div class="big">' +
      st.xp +
      '</div></div></div><div class="card" style="margin-top:12px"><b>Điểm theo môn</b>' +
      SUBS.map((s) => {
        const a = avgSub(st, s) || 0;
        return (
          '<div class="rank"><span style="width:90px">' +
          s +
          '</span><div class="bar"><i style="width:' +
          a * 10 +
          "% ;background:" +
          (a < 5 ? "var(--r)" : "var(--g)") +
          '"></i></div><b>' +
          a.toFixed(1) +
          "</b></div>"
        );
      }).join("") +
      '</div><div class="card" style="margin-top:12px"><b>Huy hiệu</b><div style="margin-top:6px">' +
      (badges(st)
        .map((b) => '<span class="tag t-w" style="margin:2px">' + b + "</span>")
        .join("") ||
        '<span class="mut">Chưa có. Đi học đủ và tăng điểm để mở huy hiệu đầu tiên.</span>') +
      "</div></div>"
    );
  },
  goal() {
    const st = D[selStu];
    V.gt = V.gt || 8;
    const rows = SUBS.map((s) => {
      const x = st.sc[s] || blankSc(),
        tx = x.tx.map(num).filter((v) => v !== null);
      let sum = tx.reduce((a, b) => a + b, 0),
        w = tx.length,
        gk = num(x.gk);
      if (gk !== null) {
        sum += 2 * gk;
        w += 2;
      }
      const need = (V.gt * (w + 3) - sum) / 3;
      return { s, need };
    });
    return (
      '<h2>Mục tiêu điểm</h2><div class="row">' +
      stuSel() +
      '<label>Điểm TB môn mong muốn <input id="gt" type="number" min="5" max="10" step=".1" value="' +
      V.gt +
      '" style="width:70px"></label></div><p class="mut">Tính điểm cuối kỳ tối thiểu cần đạt ở từng môn để đạt mục tiêu. Con số chưa tính các điểm thường xuyên có thể phát sinh thêm, nên chỉ để tham khảo.</p>' +
      rows
        .map((r) => {
          const c = r.need > 10 ? "t-b" : r.need > 8.5 ? "t-w" : "t-ok";
          return (
            '<div class="card risk" style="align-items:center"><div class="rn ' +
            c +
            '">' +
            (r.need <= 0 ? "✓" : r.need > 10 ? "!" : r.need.toFixed(1)) +
            "</div><div><b>" +
            r.s +
            '</b><div class="mut">' +
            (r.need <= 0
              ? "Đã đạt mục tiêu, kể cả khi thi cuối kỳ thấp."
              : r.need > 10
                ? "Khó đạt mục tiêu này. Thử hạ mục tiêu hoặc cải thiện ngay điểm thường xuyên."
                : "Cần tối thiểu " + r.need.toFixed(1) + " điểm thi cuối kỳ.") +
            "</div></div></div>"
          );
        })
        .join("")
    );
  },
  par() {
    const st = D[selStu],
      t = digest(st);
    return (
      '<h2>Bản tin cho phụ huynh</h2><div class="row">' +
      stuSel() +
      '</div><div class="card"><div class="msg" id="dg">' +
      t +
      '</div><div class="row"><button class="btn" id="cp">Sao chép bản tin</button></div></div><div class="card" style="margin-top:12px"><b>Nhắn giáo viên chủ nhiệm</b><div id="mm">' +
      (V.msgs || []).map((m) => '<div class="msg">' + m + "</div>").join("") +
      '</div><div class="row" style="margin-top:8px"><input id="mi" placeholder="Nhập tin nhắn" style="flex:1;min-width:200px"><button class="btn" id="ms">Gửi</button></div></div>'
    );
  },
};
// Chuyển tháng ở màn hình điểm danh: -1 tháng trước, 1 tháng sau, 0 về tháng này
window.attMonth = (k) => {
  const [y, mo] = (V.am || monthKey(new Date())).split("-").map(Number),
    d = k ? new Date(y, mo - 1 + k, 1) : new Date();
  V.am = monthKey(d);
  render();
};
