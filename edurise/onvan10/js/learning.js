/* ===================== js/learning.js ===================== */
// Gợi ý có giải thích và dữ liệu thực nghiệm; không suy diễn quan hệ nhân quả.
// On10Learning.today gợi ý bài luyện. research lọc lượt nộp theo lớp và ngày để giáo viên theo dõi thực nghiệm.
var On10Learning = (function () {
  var h = R.esc;
  function day(t) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); }
  function evidence(data, userId) {
    var first = {};
    data.subs.filter(function (s) { return s.userId === userId; }).slice().sort(function (a,b) { return a.at-b.at; }).forEach(function (s) {
      if (!first[s.pid]) first[s.pid] = s;
    });
    return Object.keys(first).map(function (pid) {
      var s = first[pid], viewed = data.viewed[userId + '|' + pid];
      return { pid: pid, at: s.at, correct: s.verdict === 'AC', independent: !viewed || viewed > s.at };
    });
  }
  async function today(view) {
    var me = await DB.me();
    if (!me) { view.innerHTML = '<h1>Luyện hôm nay</h1><p><a href="#/dang-nhap">Đăng nhập để xem lộ trình của bạn</a></p>'; return; }
    var d = await DB.dashboard(), data = DB._internal.getData(), subs = data.subs.filter(function (s) { return s.userId === me.id && day(s.at) === day(Date.now()); });
    var done = new Set(subs.map(function (s) { return s.pid; })).size;
    view.innerHTML = '<div class="page-head"><h1>Luyện hôm nay</h1><a href="#/">Về tổng quan</a></div>' +
      '<section class="card"><h2>Mục tiêu nhẹ: thử 3 bài khác nhau</h2><p>Hôm nay em đã thử <b>' + done + '</b> bài. ' + (done >= 3 ? 'Đã đạt mục tiêu; em có thể nghỉ hoặc luyện thêm.' : 'Làm từng bài, đọc gợi ý khi cần rồi thử lại.') + '</p>' +
      '<p class="muted">Gợi ý dựa trên lần trả lời đầu ở từng bài, không tăng mức thành thạo bằng cách nộp lặp lại. Cần ít nhất 3 bài chưa xem lời giải trước lần trả lời đầu để phân loại một dạng.</p></section>' +
      '<h2>' + (d.nop ? 'Bài gợi ý tiếp theo' : 'Bắt đầu tìm hiểu mức hiện tại') + '</h2>' +
      (d.goiY.length ? '<div class="ct-grid">' + d.goiY.slice(0,3).map(function (p) {
        return '<article class="card"><span class="eyebrow">' + h(p.dang) + '</span><h3>' + h(p.tieu_de) + '</h3><p>' + h(p.reason || 'Bổ sung bằng chứng ở một bài chưa hoàn thành.') + '</p><a class="btn btn-primary" href="#/bai/' + h(p.id) + '">' + (p.status === 'tried' ? 'Thử lại' : 'Làm bài') + '</a></article>';
      }).join('') + '</div>' : '<div class="card">Chưa có bài phù hợp đang mở. Em có thể xem <a href="#/cuoc-thi">cuộc thi được giao</a> hoặc nhờ giáo viên bổ sung bài.</div>') +
      '<section class="card" style="margin-top:24px"><h2>Bằng chứng theo dạng bài</h2><p class="muted">Đây là chỉ báo hỗ trợ luyện tập, chưa phải phép đo năng lực đã được kiểm định.</p><div class="table-wrap"><table class="tbl"><thead><tr><th>Dạng</th><th>Bài có bằng chứng</th><th>Đúng lần đầu</th><th>Nhận định</th></tr></thead><tbody>' +
      d.dangs.map(function (x) { return '<tr><td>' + h(x.dang) + '</td><td>' + (x.evidence || 0) + '</td><td>' + (x.thanhThao == null ? '—' : x.thanhThao + '%') + '</td><td>' + (!x.duDuLieu ? 'Chưa đủ dữ liệu' : x.level === 'good' ? 'Đang làm tốt' : x.level === 'mid' ? 'Cần củng cố' : 'Ưu tiên luyện') + '</td></tr>'; }).join('') + '</tbody></table></div></section>';
  }
  function csvCell(x) {
    var value = String(x == null ? '' : x);
    if (/^[=+@-]/.test(value)) value = "'" + value;
    return '"' + value.replace(/"/g, '""') + '"';
  }
  function paired(data, userIds, before, after, from, to) {
    if (!before || !after || before === after) return [];
    var first = {};
    data.attempts.slice().sort(function (a,b) { return a.startedAt-b.startedAt; }).forEach(function (a) {
      if (!userIds.has(a.userId) || !a.submittedAt || a.score == null || !a.total || (a.cid !== before && a.cid !== after)) return;
      if ((from && day(a.submittedAt) < from) || (to && day(a.submittedAt) > to)) return;
      var key = a.userId + '|' + a.cid;
      if (!first[key]) first[key] = a;
    });
    return Array.from(userIds).map(function (id) {
      var a = first[id + '|' + before], b = first[id + '|' + after];
      if (!a || !b || b.startedAt < a.submittedAt) return null;
      return { userId: id, before: a.score/a.total*10, after: b.score/b.total*10, atBefore: a.submittedAt, atAfter: b.submittedAt };
    }).filter(Boolean);
  }
  async function research(view) {
    var me = await DB.me();
    if (!me || !me.staff) { view.innerHTML = '<h1>Trang dành cho giáo viên</h1><a href="#/">Về trang chủ</a>'; return; }
    var classes = (await DB.listClasses()).filter(function (c) { return c.quanLy; });
    view.innerHTML = '<div class="page-head"><h1>Theo dõi thực nghiệm</h1><a href="#/giao-vien/lop">Về lớp học</a></div><section class="card"><p>Chọn lớp và khoảng thời gian để xem lượt luyện tập. Bản xuất dùng mã thay thế tên học sinh; giáo viên vẫn cần quản lý tệp như dữ liệu học tập.</p><div class="filters"><label>Lớp <select class="input" id="research-class">' + classes.map(function (c) { return '<option value="' + h(c.id) + '">' + h(c.ten) + '</option>'; }).join('') + '</select></label><label>Từ ngày <input class="input" type="date" id="research-from"></label><label>Đến ngày <input class="input" type="date" id="research-to" value="' + day(Date.now()) + '"></label><button class="btn btn-primary" id="research-export">Xuất CSV lượt luyện</button></div><p class="muted">Bằng chứng lần đầu được tính từ toàn bộ lịch sử trước khi lọc ngày. Luyện nhiều lần đúng hơn không tự chứng minh phương pháp có hiệu quả.</p><div id="research-summary" role="status"></div></section><section class="card"><h2>Cách tổ chức đánh giá</h2><ol><li>Chọn trước câu hỏi nghiên cứu và chỉ số chính, ví dụ điểm kiểm tra bằng đề tương đương.</li><li>Đo đầu vào, ghi nhận nhóm dùng gợi ý và nhóm luyện thông thường; giữ thời lượng học tương đương.</li><li>Đo đầu ra bằng câu khác, không dùng lại nguyên câu đã luyện; báo cáo cả trường hợp không tiến bộ.</li><li>Tách kết quả thực nghiệm khỏi tài khoản trình diễn. Ghi rõ cỡ mẫu, thời gian, giới hạn và phần hỗ trợ của giáo viên/AI.</li></ol><p>Các mốc đầu vào, đầu ra và phân nhóm cần được ghi trong hồ sơ thực nghiệm; trang này cung cấp dữ liệu luyện tập hỗ trợ, không tự tạo kết luận nghiên cứu.</p></section>';
    var select = view.querySelector('#research-class'), start = view.querySelector('#research-from'), end = view.querySelector('#research-to'), summary = view.querySelector('#research-summary'), button = view.querySelector('#research-export');
    function selected() {
      if (!classes.some(function (c) { return c.id === select.value; })) return [];
      if (start.value && end.value && start.value > end.value) throw new Error('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.');
      var data = DB._internal.getData(), users = data.users.filter(function (u) { return u.role === 'hs' && u.lopId === select.value; }), ids = new Set(users.map(function (u) { return u.id; }));
      return data.subs.filter(function (s) { return ids.has(s.userId) && (!start.value || day(s.at) >= start.value) && (!end.value || day(s.at) <= end.value); });
    }
    function show() { try { var rows = selected(); summary.textContent = rows.length + ' lượt luyện của ' + new Set(rows.map(function (s) { return s.userId; })).size + ' học sinh trong khoảng đã chọn.'; button.disabled = !rows.length; } catch (e) { summary.textContent = e.message; button.disabled = true; } }
    [select,start,end].forEach(function (el) { el.onchange = show; }); show();
    button.onclick = async function () {
      button.disabled = true;
      try {
        var rows = selected(), data = DB._internal.getData(), codes = {}, first = {};
        for (var uid of new Set(rows.map(function (s) { return s.userId; }))) {
          var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('on10-research-' + uid));
          codes[uid] = 'HS-' + Array.from(new Uint8Array(digest)).slice(0,8).map(function (n) { return n.toString(16).padStart(2,'0'); }).join('');
          first[uid] = evidence(data,uid);
        }
        var table = [['ma_hoc_sinh','ma_bai','dang_bai','thoi_diem_utc','ket_qua','lan_dau','chua_xem_loi_giai_truoc_lan_dau']];
        rows.forEach(function (s) { var p = data.problems.find(function (p) { return p.id === s.pid; }), f = first[s.userId].find(function (f) { return f.pid === s.pid; }); table.push([codes[s.userId],s.pid,p ? p.dang : 'Không còn trong ngân hàng',new Date(s.at).toISOString(),s.verdict,f && f.at === s.at ? 1 : 0,f && f.independent ? 1 : 0]); });
        var url = URL.createObjectURL(new Blob(['\ufeff' + table.map(function (row) { return row.map(csvCell).join(','); }).join('\r\n')], {type:'text/csv;charset=utf-8'}));
        var a = document.createElement('a'); a.href = url; a.download = 'on10-thuc-nghiem-' + day(Date.now()) + '.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(url); },1000);
      } catch (e) { summary.textContent = 'Không xuất được: ' + e.message; }
      finally { button.disabled = false; }
    };
    var contests = await DB.listContests();
    var section = document.createElement('section'); section.className = 'card';
    var options = '<option value="">Chọn cuộc thi</option>' + contests.map(function (c) { return '<option value="' + h(c.id) + '">' + h(c.ten) + '</option>'; }).join('');
    section.innerHTML = '<h2>So sánh đầu vào – đầu ra</h2><p>Chọn hai đề có mức độ tương đương. Hệ thống lấy lần thi đầu đã nộp trong khoảng ngày đang chọn; chỉ ghép học sinh của lớp đã chọn có đủ hai kết quả, với bài đầu ra bắt đầu sau khi nộp bài đầu vào.</p><div class="filters"><label>Đầu vào <select class="input" id="study-before">' + options + '</select></label><label>Đầu ra <select class="input" id="study-after">' + options + '</select></label><button class="btn" id="study-export" disabled>Xuất CSV so sánh</button></div><div id="study-result" role="status"></div><p class="muted">Chênh lệch điểm không tự chứng minh tác động của phần mềm: cần xem mức khó hai đề, thời lượng học, nhóm so sánh và các yếu tố khác. Dữ liệu hiện có không tự phân nhóm thực nghiệm.</p>';
    view.appendChild(section);
    var pre = section.querySelector('#study-before'), post = section.querySelector('#study-after'), comparison = section.querySelector('#study-result'), exportPair = section.querySelector('#study-export');
    function pairs() {
      selected(); // cùng kiểm tra lớp hợp lệ và khoảng ngày
      if (!classes.some(function (c) { return c.id === select.value; })) return [];
      var data = DB._internal.getData(), ids = new Set(data.users.filter(function (u) { return u.role === 'hs' && u.lopId === select.value; }).map(function (u) { return u.id; }));
      return paired(data,ids,pre.value,post.value,start.value,end.value);
    }
    function compare() {
      try {
        var rows = pairs(); exportPair.disabled = !rows.length;
        if (!pre.value || !post.value) { comparison.textContent = 'Chọn cả hai cuộc thi để xem kết quả.'; return; }
        if (pre.value === post.value) { comparison.textContent = 'Cần chọn hai cuộc thi khác nhau.'; return; }
        if (!rows.length) { comparison.textContent = 'Chưa có học sinh đủ hai kết quả theo điều kiện đã chọn.'; return; }
        var before = rows.reduce(function (n,r) { return n+r.before; },0)/rows.length, after = rows.reduce(function (n,r) { return n+r.after; },0)/rows.length;
        comparison.innerHTML = '<p><b>' + rows.length + ' học sinh có đủ cặp kết quả.</b> Điểm trung bình: ' + before.toFixed(2) + ' → ' + after.toFixed(2) + '/10. Thay đổi trung bình: <b>' + (after-before).toFixed(2) + ' điểm</b>.</p><p class="muted">Đã loại học sinh thiếu một mốc hoặc làm sai thứ tự. Không dùng lần thi tốt nhất để thay cho lần đầu.</p>';
      } catch (e) { comparison.textContent = e.message; exportPair.disabled = true; }
    }
    [pre,post,select,start,end].forEach(function (el) { el.addEventListener('change',compare); }); compare();
    exportPair.onclick = async function () {
      exportPair.disabled = true;
      try {
        var table = [['ma_hoc_sinh','de_dau_vao','de_dau_ra','diem_dau_vao','diem_dau_ra','chenh_lech','nop_dau_vao_utc','nop_dau_ra_utc']];
        for (var row of pairs()) {
          var digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode('on10-research-' + row.userId));
          var code = 'HS-' + Array.from(new Uint8Array(digest)).slice(0,8).map(function (n) { return n.toString(16).padStart(2,'0'); }).join('');
          table.push([code,pre.value,post.value,row.before.toFixed(2),row.after.toFixed(2),(row.after-row.before).toFixed(2),new Date(row.atBefore).toISOString(),new Date(row.atAfter).toISOString()]);
        }
        var url = URL.createObjectURL(new Blob(['\ufeff'+table.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n')],{type:'text/csv;charset=utf-8'}));
        var link = document.createElement('a'); link.href=url; link.download='on10-dau-vao-dau-ra-'+day(Date.now())+'.csv'; link.click(); setTimeout(function () { URL.revokeObjectURL(url); },1000);
      } catch (e) { comparison.textContent='Không xuất được: '+e.message; }
      finally { exportPair.disabled=false; }
    };
  }
  return { today: today, research: research, evidence: evidence, csvCell: csvCell, paired: paired };
})();