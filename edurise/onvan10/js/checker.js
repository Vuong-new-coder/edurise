/* ===================== js/checker.js ===================== */
// Chấm bài điền đáp số.
//
// Đáp án của giáo viên (dap_an):
//   "6"              một giá trị
//   "-1; 2"          nhiều giá trị, không phân biệt thứ tự
//   "sqrt(3)"        biểu thức: + - * / ^ ( ), sqrt(..) hoặc √, pi, phân số 3/4
//   "1,5"            số thập phân dùng dấu phẩy (hoặc chấm)
//   "vô nghiệm"      đáp án dạng chữ (so sánh không dấu, không phân biệt hoa thường)
//   "2 | hai"        nhiều cách viết được chấp nhận, ngăn bởi |
//
// Học sinh nhập tương tự; được phép viết "x = 3", "x1 = -1; x2 = 2", "-1, 2" (phẩy + dấu cách).
// Checker xử lý câu điền số. evaluate tính biểu thức, parseList tách các giá trị,
// check so với đáp án tại máy, prepare đóng gói câu trả lời để gửi máy chủ.
var Checker = (function () {
  var EPS = 1e-6;

  function err(msg) { return new Error(msg); }

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[−–—]/g, '-')
      .replace(/[×·∙]/g, '*')
      .replace(/[÷:]/g, '/')
      .replace(/π/g, 'pi')
      .replace(/[°%]/g, '')
      .replace(/\s+/g, '')
      .toLowerCase();
  }

  // Tính giá trị một biểu thức số (bộ phân tích đệ quy, không dùng eval)
  function evaluate(str) {
    var s = norm(str), i = 0;
    if (!s) throw err('Đáp số trống');

    function startsAtom() {
      var c = s[i];
      return c !== undefined && (/[0-9(√]/.test(c) || s.startsWith('sqrt', i) || s.startsWith('pi', i));
    }
    function number() {
      var m = /^\d+(?:[.,]\d+)?/.exec(s.slice(i));
      if (!m) return null;
      i += m[0].length;
      return parseFloat(m[0].replace(',', '.'));
    }
    function sqrtOf(v) {
      if (v < 0) throw err('Căn của số âm');
      return Math.sqrt(v);
    }
    function atom() {
      if (s[i] === '(') {
        i++;
        var v = expr();
        if (s[i] !== ')') throw err('Thiếu dấu )');
        i++;
        return v;
      }
      if (s.startsWith('sqrt', i)) {
        i += 4;
        if (s[i] !== '(') throw err('Viết căn dạng sqrt(...)');
        return sqrtOf(atom());
      }
      if (s[i] === '√') { i++; return sqrtOf(atom()); }
      if (s.startsWith('pi', i)) { i += 2; return Math.PI; }
      var n = number();
      if (n !== null) return n;
      if (i >= s.length) throw err('Biểu thức chưa hoàn chỉnh');
      throw err('Không hiểu ký tự "' + s[i] + '"');
    }
    function power() {
      var b = atom();
      if (s[i] === '^') { i++; b = Math.pow(b, unary()); }
      return b;
    }
    function unary() {
      if (s[i] === '-') { i++; return -unary(); }
      if (s[i] === '+') { i++; return unary(); }
      return power();
    }
    function term() {
      var v = unary();
      for (;;) {
        if (s[i] === '*') { i++; v *= unary(); }
        else if (s[i] === '/') {
          i++;
          var d = unary();
          if (d === 0) throw err('Chia cho 0');
          v /= d;
        }
        else if (startsAtom()) v *= power();          // nhân ngầm: 2√3, 2(1+x), 3pi
        else return v;
      }
    }
    function expr() {
      var v = term();
      while (s[i] === '+' || s[i] === '-') {
        var op = s[i++];
        var t = term();
        v = op === '+' ? v + t : v - t;
      }
      return v;
    }

    var v = expr();
    if (i < s.length) throw err('Không hiểu phần "' + s.slice(i) + '"');
    if (!isFinite(v)) throw err('Giá trị không hợp lệ');
    return v;
  }

  function splitAnswers(s) {
    return String(s == null ? '' : s)
      .split(/;|,\s+|\s+và\s+/i)
      .map(function (x) { return x.trim(); })
      .filter(Boolean);
  }

  function parseList(s) {
    var parts = splitAnswers(s);
    if (!parts.length) throw err('Đáp số trống');
    return parts.map(function (p) {
      var k = p.lastIndexOf('=');
      if (k >= 0) p = p.slice(k + 1);
      return evaluate(p);
    });
  }

  function normText(s) {
    // Giữ nguyên dấu tiếng Việt: "má" khác "ma"
    return String(s == null ? '' : s).normalize('NFC').toLowerCase()
      .replace(/[\s.,;:!?"'()“”‘’…\-–]/g, '');
  }

  function alternatives(spec) {
    return String(spec == null ? '' : spec).split('|')
      .map(function (a) { return a.trim(); })
      .filter(Boolean)
      .map(function (a) {
        try { return { kind: 'num', vals: parseList(a) }; }
        catch (e) { return { kind: 'text', text: normText(a), raw: a }; }
      });
  }

  function close(a, b) { return Math.abs(a - b) <= EPS * Math.max(1, Math.abs(a), Math.abs(b)); }

  function sameMultiset(a, b) {
    if (a.length !== b.length) return false;
    var x = a.slice().sort(function (p, q) { return p - q; });
    var y = b.slice().sort(function (p, q) { return p - q; });
    for (var k = 0; k < x.length; k++) if (!close(x[k], y[k])) return false;
    return true;
  }

  // → { verdict: 'AC' | 'WA' | 'PE', msg }
  // AC là đúng, WA là sai, PE là chưa nhập hoặc không đọc được câu trả lời.
  function check(input, spec) {
    if (!String(input == null ? '' : input).trim()) return { verdict: 'PE', msg: 'Bạn chưa nhập đáp số.' };
    var alts = alternatives(spec);
    var vals = null, perr = '';
    try { vals = parseList(input); } catch (e) { perr = e.message; }
    var t = normText(input);
    for (var k = 0; k < alts.length; k++) {
      var a = alts[k];
      if (a.kind === 'text' && a.text === t) return { verdict: 'AC' };
      if (a.kind === 'num' && vals && sameMultiset(vals, a.vals)) return { verdict: 'AC' };
    }
    var hasText = alts.some(function (a) { return a.kind === 'text'; });
    if (vals === null && !hasText) return { verdict: 'PE', msg: 'Chưa đọc được đáp số: ' + perr + '.' };
    return { verdict: 'WA' };
  }

  function fmtNum(v) {
    if (Math.abs(v - Math.round(v)) < 1e-9) return String(Math.round(v)).replace('-', '−');
    return String(parseFloat(v.toPrecision(8))).replace('.', ',').replace('-', '−');
  }

  // Cho học sinh thấy máy hiểu đáp số thế nào
  function describe(input) {
    if (!String(input == null ? '' : input).trim()) return { ok: false, text: '' };
    try { return { ok: true, text: parseList(input).map(fmtNum).join(' ; ') }; }
    catch (e) { return { ok: false, text: e.message }; }
  }

  // Cho giáo viên thấy đáp án được hiểu thế nào
  function describeSpec(spec) {
    var alts = alternatives(spec);
    if (!alts.length) return '';
    return alts.map(function (a) {
      return a.kind === 'num' ? a.vals.map(fmtNum).join(' ; ') : 'chữ "' + a.raw + '"';
    }).join('  hoặc  ');
  }

  function validateSpec(spec) {
    if (!String(spec == null ? '' : spec).trim()) return 'Chưa nhập đáp số';
    return null;
  }

  // Dùng cho máy chủ (Supabase) – máy chủ chỉ so sánh, không cần bộ phân tích biểu thức:
  //   compile(spec)  → đáp án dịch sẵn, lưu cột dap_an_chuan (học sinh không đọc được)
  //   prepare(input) → câu trả lời đã tính ra số, gửi kèm khi nộp
  function compile(spec) {
    return alternatives(spec).map(function (a) {
      return a.kind === 'num' ? { kind: 'num', vals: a.vals } : { kind: 'text', text: a.text };
    });
  }
  function prepare(input) {
    var raw = String(input == null ? '' : input);
    var vals = null, perr = '';
    try { vals = parseList(raw); } catch (e) { perr = e.message; }
    return { raw: raw, vals: vals, text: normText(raw), perr: perr };
  }

  return { check: check, describe: describe, describeSpec: describeSpec, validateSpec: validateSpec, evaluate: evaluate, compile: compile, prepare: prepare };
})();