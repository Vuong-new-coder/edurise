/* ===================== js/parser.js ===================== */
// Tách nhiều bài từ văn bản dán vào (cùng mẫu sẽ dùng cho file Word sau này).
//
//   Câu 1. Đề bài, công thức trong $...$ (có thể nhiều dòng)
//   A. phương án        ← có A–D: bài trắc nghiệm; dấu * trước phương án đúng
//   *B. phương án
//   C. ...
//   D. ...
//   Đáp số: -1; 2       ← không có A–D: bài điền đáp số
//   Tiêu đề: ... | Dạng: Hệ thức Vi-ét | Độ khó: 2
//   Gợi ý: ...
//   Lời giải: ... (có thể nhiều dòng, đến hết bài)
// parse(text) tách văn bản theo từng dòng mở đầu câu hỏi. parseBlock ghép đề, lựa chọn,
// đáp án và lời giải vào một đối tượng bài kèm lỗi cần sửa.
var BulkParser = (function () {
  var HEAD = /^\s*(?:câu|bài)\s*(\d+)\s*[.:)]\s*/i;
  var OPT = /^\s*(\*?)\s*([A-Da-d])\s*[.)]\s+(.*)$/;
  var META = /^\s*(dạng|độ khó|đáp số|đáp án|gợi ý|lời giải|hướng dẫn chấm|tiêu đề|loại)\s*:\s*(.*)$/i;

  function parseKho(v) {
    var t = R.plain(v).trim();
    if (/^[123]$/.test(t)) return +t;
    if (t.indexOf('de') === 0) return 1;
    if (t.indexOf('trung') === 0 || t === 'tb') return 2;
    if (t.indexOf('kho') === 0) return 3;
    return null;
  }

  function parseBlock(b) {
    var p = { tieu_de: '', dang: '', do_kho: 2, loai: 'dien_so', de: '', lua_chon: null, dap_an: '', goi_y: '', loi_giai: '' };
    var errors = [], stmt = [], opts = [], starred = [], labels = [];
    var tf = b.section === 'tf' || b.lines.some(function (x) { return /^\s*[a-d]\)\s+/.test(x); });
    var mode = 'de', dapAnLetter = null, dapSo = null, tlFlag = b.section === 'tl';

    function setMeta(key, val) {
      key = key.toLowerCase();
      if (key === 'dạng') p.dang = val;
      else if (key === 'tiêu đề') p.tieu_de = val;
      else if (key === 'độ khó') {
        var k = parseKho(val);
        if (k) p.do_kho = k; else errors.push('Độ khó "' + val + '" không hợp lệ (dùng 1, 2, 3 hoặc Dễ / Trung bình / Khó)');
      }
    }

    b.lines.forEach(function (ln) {
      var mm = META.exec(ln);
      if (mm) {
        var key = mm[1].toLowerCase();
        if (key === 'dạng' || key === 'độ khó' || key === 'tiêu đề') {
          ln.split('|').forEach(function (seg) {
            var s = META.exec(seg);
            if (s) setMeta(s[1], s[2].trim());
          });
          mode = 'meta';
        } else if (key === 'gợi ý') { mode = 'goi_y'; p.goi_y = mm[2]; }
        else if (key === 'lời giải' || key === 'hướng dẫn chấm') { mode = 'loi_giai'; p.loi_giai = (p.loi_giai ? p.loi_giai + '\n' : '') + mm[2]; }
        else if (key === 'loại') { if (/tự\s*luận/i.test(mm[2])) tlFlag = true; mode = 'meta'; }
        else {
          var v = mm[2].trim();
          if (!tf && /^[A-D]$/i.test(v)) dapAnLetter = v.toUpperCase(); else dapSo = v;
          mode = 'meta';
        }
        return;
      }
      var om = OPT.exec(ln);
      if (om && (mode === 'de' || mode === 'opt')) {
        labels.push(om[2].toUpperCase());
        opts.push(om[3]);
        if (om[1]) starred.push(opts.length - 1);
        mode = 'opt';
        return;
      }
      if (mode === 'de') stmt.push(ln);
      else if (mode === 'opt') { if (ln.trim()) opts[opts.length - 1] += ' ' + ln.trim(); }
      else if (mode === 'goi_y') p.goi_y += '\n' + ln;
      else if (mode === 'loi_giai') p.loi_giai += '\n' + ln;
      else if (ln.trim()) errors.push('Không hiểu dòng: "' + ln.trim().slice(0, 50) + '"');
    });

    p.de = stmt.join('\n').trim();
    p.goi_y = p.goi_y.trim();
    p.loi_giai = p.loi_giai.trim();
    if (!p.de) errors.push('Thiếu đề bài');
    if (!p.dang) p.dang = 'Chưa phân loại';

    if (tlFlag && !opts.length) {
      p.loai = 'tu_luan'; p.lua_chon = null; p.dap_an = dapSo || (dapAnLetter || '');
      if (!p.loi_giai) errors.push('Bài tự luận cần dòng "Lời giải:" (hoặc "Hướng dẫn chấm:") để AI chấm điểm');
    } else if (opts.length && labels.join('') !== 'ABCD') errors.push('Phương án/ý phải đủ A–D hoặc a–d, đúng thứ tự, không trùng nhãn');
    if (p.loai === 'tu_luan') { /* đã xử lý */ }
    else if (tf) {
      p.loai = 'dung_sai'; p.lua_chon = opts.map(function (x) { return x.trim(); });
      p.dap_an = TF.normalize(dapSo || '');
      if (opts.length !== 4) errors.push('Câu Đúng/Sai cần đủ 4 ý a–d');
      if (!TF.complete(p.dap_an)) errors.push('Đáp án Đúng/Sai cần đủ 4 giá trị, ví dụ: Đ S Đ S');
    } else if (opts.length) {
      p.loai = 'trac_nghiem';
      p.lua_chon = opts.map(function (o) { return o.trim(); });
      if (opts.length !== 4) errors.push('Cần đúng 4 phương án A–D (đang có ' + opts.length + ')');
      if (dapAnLetter) { p.dap_an = 'ABCD'.indexOf(dapAnLetter); if (starred.length && (starred.length !== 1 || starred[0] !== p.dap_an)) errors.push('Đáp án dòng chữ mâu thuẫn với phương án đánh dấu *'); }
      else if (starred.length === 1) p.dap_an = starred[0];
      else if (!starred.length) { p.dap_an = null; errors.push('Chưa đánh dấu đáp án đúng (thêm * trước phương án, hoặc dòng "Đáp án: B")'); }
      else { p.dap_an = null; errors.push('Có ' + starred.length + ' phương án được đánh dấu *'); }
      if (dapSo) errors.push('Bài trắc nghiệm không dùng dòng "Đáp số"');
    } else {
      p.loai = 'dien_so';
      if (dapSo) p.dap_an = dapSo;
      else errors.push(dapAnLetter ? 'Có "Đáp án: ' + dapAnLetter + '" nhưng không có phương án A–D' : 'Thiếu dòng "Đáp số: …"');
    }

    if (/\[CHƯA CHUYỂN:/.test(b.lines.join('\n'))) errors.push('Có ảnh hoặc công thức chưa chuyển được. Thay phần đánh dấu bằng nội dung đầy đủ trước khi lưu.');
    if (b.duplicate) errors.push('Số câu bị trùng trong cùng phần');
    if (b.section === 'tf' && p.loai !== 'dung_sai') errors.push('Không nhận diện được câu Đúng/Sai');
    [p.de, p.goi_y, p.loi_giai].concat(p.lua_chon || []).forEach(function (t) {
      R.texErrors(t).forEach(function (e) { errors.push(e); });
    });
    // Vị trí ngay sau đề để chèn hình vào đúng câu, kể cả khi mỗi phần đánh số lại.
    return { no: b.no, p: p, errors: errors, source: b.lines.join('\n'), statementEnd: b.start + stmt.length };
  }

  function parse(text) {
    var lines = String(text || '').normalize('NFC').replace(/\r\n?/g, '\n').split('\n');
    var blocks = [], cur = null, before = [], section = '', sectionId = 0, seen = {};
    if (lines.length > 30000) return {items:[],ignored:0,error:'Văn bản quá dài (tối đa 30.000 dòng).'};
    lines.forEach(function (ln, lineIndex) {
      if (/^\s*PHẦN\s+(?:[IVX]+|\d+)\b/i.test(ln)) { section = /đúng\s*[\/–-]\s*sai/i.test(ln) ? 'tf' : /tự\s*luận/i.test(ln) ? 'tl' : ''; sectionId++; cur = null; return; }
      var m = HEAD.exec(ln);
      if (m) { var key=sectionId+':'+m[1]; cur = { start: lineIndex, no: +m[1], section: section, duplicate: !!seen[key], lines: [ln.slice(m[0].length)] }; seen[key]=true; blocks.push(cur); }
      else if (cur) cur.lines.push(ln);
      else if (ln.trim()) before.push(ln);
    });
    return { items: blocks.slice(0,201).map(parseBlock), ignored: before.length, error: blocks.length>200?'Mỗi lần nhập tối đa 200 câu. Chia file thành các phần nhỏ hơn.':'' };
  }

  var SAMPLE = [
    'Câu 1. Cho phương trình $x^2 - 5x + 6 = 0$. Tính tổng hai nghiệm.',
    'Đáp số: 5',
    'Dạng: Hệ thức Vi-ét | Độ khó: 1',
    'Lời giải: Theo Vi-ét, $x_1 + x_2 = 5$.',
    '',
    'Câu 2. Tứ giác $ABCD$ nội tiếp có $\\widehat{B} = 100^\\circ$. Tính $\\widehat{D}$.',
    'A. $100^\\circ$',
    '*B. $80^\\circ$',
    'C. $90^\\circ$',
    'D. $180^\\circ$',
    'Dạng: Tứ giác nội tiếp | Độ khó: Dễ',
    'Gợi ý: Tổng hai góc đối bằng $180^\\circ$.',
    '',
    'Câu 3. Giải phương trình $x^2 - x - 6 = 0$. Nhập các nghiệm, cách nhau bởi dấu ;',
    'Đáp số: -2; 3',
    'Dạng: Hệ thức Vi-ét | Độ khó: 2',
    'Lời giải:',
    '$\\Delta = 1 + 24 = 25$.',
    '$x_1 = 3$, $x_2 = -2$.'
  ].join('\n');

  return { parse: parse, SAMPLE: SAMPLE };
})();