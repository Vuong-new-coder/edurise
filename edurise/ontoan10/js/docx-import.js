/* ===================== js/docx-import.js ===================== */
// Đọc file Word (.docx) ngay trên trình duyệt. Không chạy macro hay đối tượng nhúng.
// - Chữ, gạch chân/tô đỏ đáp án như trước.
// - Ảnh PNG/JPG/GIF/BMP/WebP → thu nhỏ, nhúng vào đề dạng ![rộng](data:image/...).
// - Công thức Word (OMML) và MathType (MTEF trong OLE) → LaTeX $...$.
// Phần không chuyển được vẫn đánh dấu [CHƯA CHUYỂN: ...] để giáo viên sửa trước khi lưu.
// @05 Đọc Word và tách câu hỏi
// Đọc từ hàm read(file) cuối khối này. viewBulk nhận văn bản và cảnh báo rồi gọi BulkParser để tách câu.
var DocxImport = (function () {
  var MAX_FILE = 20 * 1024 * 1024, MAX_XML = 8 * 1024 * 1024, MAX_PART = 6 * 1024 * 1024;
  var MAX_IMG_SIDE = 900, MAX_IMG_CHARS = 350000;
  function fail(s) { throw new Error(s); }
  function crc32(a) {
    var c = 0xffffffff;
    for (var i = 0; i < a.length; i++) { c ^= a[i]; for (var j = 0; j < 8; j++) c = (c >>> 1) ^ ((c & 1) ? 0xedb88320 : 0); }
    return (c ^ 0xffffffff) >>> 0;
  }

  // ---------------------------------------------------------------- ZIP
  function openZip(buffer) {
    var b = new Uint8Array(buffer), v = new DataView(buffer), end = -1;
    if (b.length < 22 || b.length > MAX_FILE) fail('File không hợp lệ hoặc lớn hơn 20 MB.');
    for (var i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) { if (v.getUint32(i, true) === 0x06054b50 && i + 22 + v.getUint16(i + 20, true) === b.length) { end = i; break; } }
    if (end < 0) fail('Không đọc được .docx. Hãy mở trong Word và lưu lại dưới dạng .docx.');
    var count = v.getUint16(end + 10, true), pos = v.getUint32(end + 16, true), centralSize = v.getUint32(end + 12, true), total = 0, entries = {};
    if (v.getUint16(end + 4, true) || v.getUint16(end + 6, true) || count > 5000 || count === 65535 || pos + centralSize > end) fail('Cấu trúc file Word không được hỗ trợ.');
    for (var n = 0; n < count; n++) {
      if (pos + 46 > end || v.getUint32(pos, true) !== 0x02014b50) fail('Mục lục file Word bị hỏng.');
      var flags = v.getUint16(pos + 8, true), method = v.getUint16(pos + 10, true), crc = v.getUint32(pos + 16, true), size = v.getUint32(pos + 20, true), plain = v.getUint32(pos + 24, true);
      var len = v.getUint16(pos + 28, true), extra = v.getUint16(pos + 30, true), comment = v.getUint16(pos + 32, true), offset = v.getUint32(pos + 42, true);
      if (pos + 46 + len + extra + comment > end) fail('Mục lục file Word không đầy đủ.');
      var name = new TextDecoder().decode(b.subarray(pos + 46, pos + 46 + len));
      total += plain; if (total > 120 * 1024 * 1024) fail('File sau giải nén quá lớn. Hãy chia nhỏ file.');
      if (entries[name]) fail('File Word có nội dung trùng lặp bất thường.');
      entries[name] = { flags: flags, method: method, crc: crc, size: size, plain: plain, offset: offset };
      pos += 46 + len + extra + comment;
    }
    async function read(name, limit) {
      var e = entries[name];
      if (!e) return null;
      if (e.flags & 1) fail('Không đọc được file Word có mật khẩu.');
      if (e.plain > limit) return null;
      var o = e.offset;
      if (o + 30 > b.length || v.getUint32(o, true) !== 0x04034b50) fail('Nội dung file Word bị hỏng.');
      var start = o + 30 + v.getUint16(o + 26, true) + v.getUint16(o + 28, true);
      if (start + e.size > b.length) fail('File Word bị thiếu dữ liệu.');
      var bytes = b.slice(start, start + e.size);
      if (e.method === 8) {
        var stream; try { stream = new DecompressionStream('deflate-raw'); } catch (err) { fail('Trình duyệt chưa hỗ trợ đọc Word. Hãy cập nhật Chrome/Edge hoặc dán nội dung đề vào ô bên dưới.'); }
        var reader = new Blob([bytes]).stream().pipeThrough(stream).getReader(), chunks = [], length = 0;
        try { for (;;) { var part = await reader.read(); if (part.done) break; length += part.value.length; if (length > limit) { await reader.cancel(); fail('Nội dung giải nén vượt giới hạn.'); } chunks.push(part.value); } }
        catch (err) { if (/giới hạn/.test(err.message)) throw err; fail('Không giải nén được Word. File có thể bị hỏng.'); }
        bytes = new Uint8Array(length); var at = 0; chunks.forEach(function (c) { bytes.set(c, at); at += c.length; });
      } else if (e.method !== 0) fail('Kiểu nén Word chưa được hỗ trợ. Lưu lại file .docx bằng Word.');
      if (bytes.length !== e.plain || crc32(bytes) !== e.crc) fail('File Word bị hỏng hoặc chưa tải đủ.');
      return bytes;
    }
    return { has: function (n) { return !!entries[n]; }, read: read };
  }

  // ---------------------------------------------------------------- XML
  var NS = {
    w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
    m: 'http://schemas.openxmlformats.org/officeDocument/2006/math',
    a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
    r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
    v: 'urn:schemas-microsoft-com:vml',
    o: 'urn:schemas-microsoft-com:office:office',
    mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
    wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
    pr: 'http://schemas.openxmlformats.org/package/2006/relationships'
  };
  function parseXml(text) {
    if (/<!DOCTYPE|<!ENTITY/i.test(text)) fail('File Word chứa cấu trúc XML không được hỗ trợ.');
    var doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) fail('Nội dung XML của Word không hợp lệ.');
    return doc;
  }
  function kids(node, ns, name) { return Array.from(node.children).filter(function (c) { return c.namespaceURI === ns && (!name || c.localName === name); }); }
  function kid(node, ns, name) { return kids(node, ns, name)[0] || null; }
  function attr(node, ns, name) { return node ? (node.getAttributeNS(ns, name) || node.getAttribute((ns === NS.r ? 'r:' : ns === NS.m ? 'm:' : ns === NS.w ? 'w:' : '') + name) || '') : ''; }
  function first(node, ns, name) { return node.getElementsByTagNameNS(ns, name)[0] || null; }

  // ---------------------------------------------------------------- LaTeX helpers
  var GREEK = 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi o pi rho varsigma sigma tau upsilon phi chi psi omega'.split(' ');
  var GREEK_UP = { 0x393: 'Gamma', 0x394: 'Delta', 0x398: 'Theta', 0x39B: 'Lambda', 0x39E: 'Xi', 0x3A0: 'Pi', 0x3A3: 'Sigma', 0x3A5: 'Upsilon', 0x3A6: 'Phi', 0x3A8: 'Psi', 0x3A9: 'Omega' };
  var SYM = {
    0x2212: '-', 0xB1: '\\pm ', 0x2213: '\\mp ', 0xD7: '\\times ', 0xF7: '\\div ', 0x2264: '\\le ', 0x2265: '\\ge ', 0x2260: '\\ne ', 0x2248: '\\approx ',
    0x2261: '\\equiv ', 0x221E: '\\infty ', 0x2208: '\\in ', 0x2209: '\\notin ', 0x220B: '\\ni ', 0x2282: '\\subset ', 0x2283: '\\supset ', 0x2286: '\\subseteq ',
    0x2287: '\\supseteq ', 0x2284: '\\not\\subset ', 0x222A: '\\cup ', 0x2229: '\\cap ', 0x2205: '\\varnothing ', 0x2192: '\\to ', 0x2190: '\\leftarrow ',
    0x2194: '\\leftrightarrow ', 0x21D2: '\\Rightarrow ', 0x21D0: '\\Leftarrow ', 0x21D4: '\\Leftrightarrow ', 0x2191: '\\uparrow ', 0x2193: '\\downarrow ',
    0x21C4: '\\rightleftarrows ', 0x21CC: '\\rightleftharpoons ', 0x21C0: '\\rightharpoonup ', 0x2200: '\\forall ', 0x2203: '\\exists ', 0x2204: '\\nexists ',
    0x2220: '\\angle ', 0x2221: '\\measuredangle ', 0x22A5: '\\perp ', 0x2225: '\\parallel ', 0x2226: '\\nparallel ', 0x2016: '\\| ', 0xB0: '^\\circ ',
    0x2218: '\\circ ', 0x22C5: '\\cdot ', 0xB7: '\\cdot ', 0x2219: '\\cdot ', 0x2022: '\\bullet ', 0x2026: '\\ldots ', 0x22EF: '\\cdots ', 0x22EE: '\\vdots ',
    0x22F1: '\\ddots ', 0x2032: "'", 0x2033: "''", 0x2034: "'''", 0x2206: '\\Delta ', 0x25B3: '\\triangle ', 0x25B5: '\\triangle ', 0x2245: '\\cong ',
    0x223D: '\\backsim ', 0x223C: '\\sim ', 0x2243: '\\simeq ', 0x221D: '\\propto ', 0x2234: '\\therefore ', 0x2235: '\\because ', 0x226A: '\\ll ',
    0x226B: '\\gg ', 0x2102: '\\mathbb{C}', 0x2115: '\\mathbb{N}', 0x211A: '\\mathbb{Q}', 0x211D: '\\mathbb{R}', 0x2124: '\\mathbb{Z}', 0x2227: '\\wedge ',
    0x2228: '\\vee ', 0xAC: '\\neg ', 0x2223: '\\mid ', 0x27E8: '\\langle ', 0x27E9: '\\rangle ', 0x2329: '\\langle ', 0x232A: '\\rangle ',
    0x2308: '\\lceil ', 0x2309: '\\rceil ', 0x230A: '\\lfloor ', 0x230B: '\\rfloor ', 0x2135: '\\aleph ', 0x2202: '\\partial ', 0x2207: '\\nabla ',
    0x2297: '\\otimes ', 0x2295: '\\oplus ', 0x2211: '\\sum ', 0x220F: '\\prod ', 0x2210: '\\coprod ', 0x222B: '\\int ', 0x222C: '\\iint ', 0x222D: '\\iiint ',
    0x222E: '\\oint ', 0x221A: '\\surd ', 0x2310: '\\neg ', 0x25CB: '\\circ ', 0x2299: '\\odot ', 0x2216: '\\setminus ',
    0x2062: '', 0x2061: '', 0x2063: ',', 0x200B: '', 0xA0: ' ', 0x2009: '\\,', 0x2005: '\\;', 0x2003: '\\quad ', 0x2002: '\\;',
    0x7B: '\\{', 0x7D: '\\}', 0x23: '\\#', 0x25: '\\%', 0x26: '\\&', 0x5F: '\\_', 0x5C: '\\backslash ', 0x7E: '\\sim ', 0x24: '\\$', 0x5E: '\\wedge ',
    0x3C: '<', 0x3E: '>'
  };
  var FUNCS = /^(sin|cos|tan|cot|sec|csc|log|ln|lg|exp|lim|max|min|sup|inf|det|deg|arcsin|arccos|arctan|sinh|cosh|tanh|gcd|arg|ker|dim|Pr)$/;
  function symTex(code) {
    if (code >= 0x3B1 && code <= 0x3C9) return '\\' + (code === 0x3BF ? 'o' : GREEK[code - 0x3B1]) + ' ';
    if (code === 0x3D5 || code === 0x3C6 && false) return '\\phi ';
    if (code === 0x3D1) return '\\vartheta ';
    if (code === 0x3F5) return '\\epsilon ';
    if (GREEK_UP[code]) return '\\' + GREEK_UP[code] + ' ';
    if (SYM.hasOwnProperty(code)) return SYM[code];
    if (code >= 0x391 && code <= 0x3A9) return String.fromCharCode(code - 0x391 + 65); // Alpha → A
    return null;
  }
  // Một ký tự trong chế độ toán
  function charTex(ch) {
    var code = ch.codePointAt(0), s = symTex(code);
    if (s != null) return s;
    if (/[A-Za-z0-9.,;:!?()[\]+\-=/*|'@"]/.test(ch)) return ch;
    if (/\s/.test(ch)) return ' ';
    if (code >= 0xE000 && code <= 0xF8FF) return '';  // ký hiệu riêng của font, không có nghĩa
    return '\\text{' + ch + '}';
  }
  function textTex(str) {
    // Chữ thường trong công thức: giữ nguyên ASCII đơn giản, còn lại bọc \text{}
    var out = '', buf = '';
    function flush() { if (buf) { out += /^[\x20-\x7e]*$/.test(buf) && !/[\\{}$%#&_^~]/.test(buf) && !/[a-zA-Z]{2,}/.test(buf) ? buf : '\\text{' + buf.replace(/[\\{}$%#&_^~]/g, function (c) { return c === '\\' ? '\\backslash ' : '\\' + c; }) + '}'; buf = ''; } }
    Array.from(str).forEach(function (ch) {
      var c = ch.codePointAt(0), s = symTex(c);
      if (s != null && c !== 0x20 && c !== 0xA0) { flush(); out += s; } else buf += ch;
    });
    flush();
    return out;
  }
  function group(s) { s = (s || '').trim(); return '{' + s + '}'; }
  var DELIM = { '(': '(', ')': ')', '[': '[', ']': ']', '{': '\\{', '}': '\\}', '|': '|', '‖': '\\|', '⟨': '\\langle', '⟩': '\\rangle', '〈': '\\langle', '〉': '\\rangle',
    '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil', '': '.', '⟦': '[', '⟧': ']' };
  function delim(ch) { return DELIM.hasOwnProperty(ch) ? DELIM[ch] : '.'; }
  function tidy(s) { return s.replace(/\s+/g, ' ').replace(/ ([}^_'),=+\-])/g, '$1').replace(/([({]) /g, '$1').trim(); }

  // ---------------------------------------------------------------- OMML → LaTeX
  var ACC = { '\u0302': '\\hat', '\u0303': '\\tilde', '\u0304': '\\bar', '\u0305': '\\overline', '\u0307': '\\dot', '\u0308': '\\ddot', '\u20D7': '\\overrightarrow',
    '\u2192': '\\overrightarrow', '\u20D6': '\\overleftarrow', '\u0306': '\\breve', '\u030C': '\\check', '\u0301': '\\acute', '\u0300': '\\grave', '\u20E1': '\\overleftrightarrow', '\u2322': '\\overset{\\frown}' };
  function ommlChr(pr, name, def) { var n = pr && kid(pr, NS.m, name); if (!n) return def; var v = attr(n, NS.m, 'val'); return v; }
  // Công thức Word lưu dưới dạng cây XML. Mỗi nhánh chuyển một cấu trúc như phân số hoặc căn sang TeX.
  function omml(node) {
    if (!node) return '';
    var M = NS.m, t = node.localName;
    if (node.namespaceURI !== M) {
      // w:r có thể nằm trong m:oMath (chữ thường); bỏ qua phần không phải chữ
      if (node.namespaceURI === NS.w && t === 't') return textTex(node.textContent);
      return Array.from(node.children).map(omml).join('');
    }
    function e(name) { return omml(kid(node, M, name)); }
    function all() { return Array.from(node.children).map(omml).join(''); }
    var pr = kid(node, M, t + 'Pr');
    switch (t) {
      case 'oMathPara': return kids(node, M, 'oMath').map(omml).join(' \\\\ ');
      case 'oMath': case 'e': case 'num': case 'den': case 'sub': case 'sup': case 'deg': case 'fName': case 'lim': case 'box': case 'borderBox': case 'phant':
        return all();
      case 'r': {
        var tx = kids(node, M, 't').map(function (x) { return x.textContent; }).join('');
        var nor = pr && (kid(pr, M, 'nor') || (kid(pr, M, 'sty') && attr(kid(pr, M, 'sty'), M, 'val') === 'p' && /[^\x00-\x7f]/.test(tx)));
        if (nor && /[^\s\d.,]/.test(tx) && /[a-zA-Z\u00C0-\u1EF9]{2,}/.test(tx) && !FUNCS.test(tx.trim())) return '\\text{' + tx.replace(/[\\{}$%#&_^~]/g, '') + '}';
        return Array.from(tx).map(charTex).join('');
      }
      case 'f': {
        var ty = ommlChr(pr, 'type', 'bar');
        if (ty === 'lin') return e('num') + '/' + e('den');
        if (ty === 'noBar') return '\\binom' + group(e('num')) + group(e('den'));
        return '\\frac' + group(e('num')) + group(e('den'));
      }
      case 'sSup': return group(e('e')) + '^' + group(e('sup'));
      case 'sSub': return group(e('e')) + '_' + group(e('sub'));
      case 'sSubSup': return group(e('e')) + '_' + group(e('sub')) + '^' + group(e('sup'));
      case 'sPre': return '{}_' + group(e('sub')) + '^' + group(e('sup')) + group(e('e'));
      case 'rad': {
        var hide = pr && kid(pr, M, 'degHide') && attr(kid(pr, M, 'degHide'), M, 'val') !== '0' && attr(kid(pr, M, 'degHide'), M, 'val') !== 'off';
        var dg = hide ? '' : e('deg').trim();
        return '\\sqrt' + (dg ? '[' + dg + ']' : '') + group(e('e'));
      }
      case 'd': {
        var beg = ommlChr(pr, 'begChr', '('), end = ommlChr(pr, 'endChr', ')'), sep = ommlChr(pr, 'sepChr', '|');
        var parts = kids(node, M, 'e').map(omml);
        var inner = parts.join(' ' + (delim(sep) === '.' ? '|' : delim(sep)) + ' ');
        return '\\left' + delim(beg) + ' ' + inner + ' \\right' + delim(end);
      }
      case 'nary': {
        var chr = ommlChr(pr, 'chr', '∫'), op = symTex(chr.codePointAt(0)) || '\\int ';
        var sb = e('sub').trim(), sp = e('sup').trim();
        var subHide = pr && kid(pr, M, 'subHide'), supHide = pr && kid(pr, M, 'supHide');
        return op.trim() + (sb && !subHide ? '_' + group(sb) : '') + (sp && !supHide ? '^' + group(sp) : '') + ' ' + e('e');
      }
      case 'func': {
        var fn = e('fName').trim(), plainFn = fn.replace(/\\text\{|\}/g, '');
        if (FUNCS.test(plainFn)) fn = '\\' + plainFn;
        else fn = fn.replace(/\\(lim|max|min)\b/, '\\$1');
        return fn + ' ' + e('e');
      }
      case 'limLow': {
        var base = e('e').trim(), low = e('lim');
        if (/^(\\text\{)?(lim|max|min|sup|inf)\}?$/.test(base)) return '\\' + base.replace(/\\text\{|\}/g, '') + '_' + group(low);
        return '\\underset' + group(low) + group(base);
      }
      case 'limUpp': return '\\overset' + group(e('lim')) + group(e('e'));
      case 'acc': {
        var a = ommlChr(pr, 'chr', '\u0302'), cmd = ACC[a] || '\\hat';
        var body = e('e');
        if (cmd === '\\hat' && body.replace(/\s/g, '').length > 2) cmd = '\\widehat';
        if (cmd === '\\tilde' && body.replace(/\s/g, '').length > 2) cmd = '\\widetilde';
        return cmd + group(body);
      }
      case 'bar': return (ommlChr(pr, 'pos', 'bot') === 'top' ? '\\overline' : '\\underline') + group(e('e'));
      case 'groupChr': {
        var gc = ommlChr(pr, 'chr', '⏟'), pos = ommlChr(pr, 'pos', 'bot');
        if (gc === '→' || gc === '⟶') return '\\xrightarrow' + group('');
        return (pos === 'top' ? '\\overbrace' : '\\underbrace') + group(e('e'));
      }
      case 'm': {
        var rows = kids(node, M, 'mr').map(function (r) { return kids(r, M, 'e').map(omml).join(' & '); });
        return '\\begin{matrix}' + rows.join(' \\\\ ') + '\\end{matrix}';
      }
      case 'eqArr': return '\\begin{array}{l}' + kids(node, M, 'e').map(omml).join(' \\\\ ') + '\\end{array}';
      case 'rPr': case 'ctrlPr': case 'fPr': case 'dPr': case 'naryPr': case 'radPr': case 'sSupPr': case 'sSubPr': case 'sSubSupPr': case 'funcPr': case 'accPr':
      case 'barPr': case 'mPr': case 'eqArrPr': case 'limLowPr': case 'limUppPr': case 'groupChrPr': case 'boxPr': case 'borderBoxPr': case 'sPrePr': case 'phantPr': case 'oMathParaPr':
        return '';
      default: return all();
    }
  }
  // Ngoặc { trống bên phải + mảng = hệ phương trình
  function fixCases(s) {
    return s.replace(/\\left\\\{ \\begin\{(?:array\}\{l|matrix)\}([\s\S]*?)\\end\{(?:array|matrix)\} \\right\./g, function (_, body) { return '\\begin{cases}' + body.replace(/ & /g, ' & ') + '\\end{cases}'; });
  }

  // ---------------------------------------------------------------- OLE compound file (CFB)
  function cfbStream(bytes, wanted) {
    var v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.length < 512 || v.getUint32(0, true) !== 0xE011CFD0 || v.getUint32(4, true) !== 0xE11AB1A1) return null;
    var ss = 1 << v.getUint16(0x1E, true), ms = 1 << v.getUint16(0x20, true);
    if (ss !== 512 && ss !== 4096) return null;
    var nFat = v.getUint32(0x2C, true), dirStart = v.getUint32(0x30, true), cutoff = v.getUint32(0x38, true);
    var miniFatStart = v.getUint32(0x3C, true), difat = v.getUint32(0x44, true), nDifat = v.getUint32(0x48, true);
    var END = 0xFFFFFFFA, total = Math.floor(bytes.length / ss);
    function off(s) { return (s + 1) * ss; }
    var fatSecs = [];
    for (var i = 0; i < 109 && fatSecs.length < nFat; i++) fatSecs.push(v.getUint32(0x4C + i * 4, true));
    for (var d = difat, guard = 0; d < END && guard < nDifat && guard < 1000; guard++) {
      if (off(d) + ss > bytes.length) return null;
      for (var j = 0; j < ss / 4 - 1 && fatSecs.length < nFat; j++) fatSecs.push(v.getUint32(off(d) + j * 4, true));
      d = v.getUint32(off(d) + ss - 4, true);
    }
    var fat = [];
    fatSecs.forEach(function (s) { if (off(s) + ss <= bytes.length) for (var k = 0; k < ss / 4; k++) fat.push(v.getUint32(off(s) + k * 4, true)); });
    function chain(start, table, limit) { var out = [], s = start; while (s < END && out.length <= limit) { out.push(s); s = table[s]; if (s === undefined) break; } return out; }
    function readChain(start, size) {
      var secs = chain(start, fat, total + 1), out = new Uint8Array(secs.length * ss), at = 0;
      secs.forEach(function (s) { if (off(s) + ss <= bytes.length) out.set(bytes.subarray(off(s), off(s) + ss), at); at += ss; });
      return size == null ? out : out.subarray(0, Math.min(size, out.length));
    }
    var dir = readChain(dirStart), dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength), root = null, found = null;
    for (var p = 0; p + 128 <= dir.length; p += 128) {
      var nl = dv.getUint16(p + 0x40, true), type = dir[p + 0x42];
      var name = ''; for (var c = 0; c < Math.max(0, nl - 2); c += 2) name += String.fromCharCode(dv.getUint16(p + c, true));
      var ent = { type: type, start: dv.getUint32(p + 0x74, true), size: dv.getUint32(p + 0x78, true) };
      if (type === 5) root = ent;
      if (type === 2 && name === wanted) found = ent;
    }
    if (!found || found.size > MAX_PART) return null;
    if (found.size >= cutoff) return readChain(found.start, found.size);
    if (!root) return null;
    var mini = readChain(root.start, root.size), mfat = [], mf = readChain(miniFatStart), mv = new DataView(mf.buffer, mf.byteOffset, mf.byteLength);
    for (var q = 0; q + 4 <= mf.length; q += 4) mfat.push(mv.getUint32(q, true));
    var secs = chain(found.start, mfat, Math.ceil(mini.length / ms) + 1), out = new Uint8Array(secs.length * ms), at = 0;
    secs.forEach(function (s) { out.set(mini.subarray(s * ms, s * ms + ms), at); at += ms; });
    return out.subarray(0, found.size);
  }

  // ---------------------------------------------------------------- MathType MTEF v5 → LaTeX
  function mtefParse(b) {
    var p = 0;
    function u8() { if (p >= b.length) throw Error('eof'); return b[p++]; }
    function u16() { var x = u8(); return x | (u8() << 8); }
    function cstr() { var s = ''; for (var c = u8(); c; c = u8()) s += String.fromCharCode(c); return s; }
    function suint() { var x = u8(); return x === 255 ? u16() : x; }
    function nudge() { var dx = u8(), dy = u8(); if (dx === 128 && dy === 128) { u16(); u16(); } }
    function dims(n) { var half = false, cur = 0; function nib() { if (!half) { cur = u8(); half = true; return cur >> 4; } half = false; return cur & 15; }
      for (var i = 0; i < n; i++) { nib(); var g = 0; while (nib() !== 15 && g++ < 32); } }
    function ruler() { var n = u8(); for (var i = 0; i < n; i++) { u8(); u16(); } }
    function list() {
      var out = [], guard = 0;
      while (p < b.length && guard++ < 100000) {
        var tag = u8();
        if (tag === 0) return out;
        var rec = record(tag);
        if (rec) out.push(rec);
      }
      return out;
    }
    function record(tag) {
      var opt;
      switch (tag) {
        case 1: opt = u8(); if (opt & 8) nudge(); if (opt & 4) u16(); if (opt & 2) { if (u8() === 7) ruler(); }
          return { t: 'line', items: (opt & 1) ? [] : list() };
        case 2: { opt = u8(); if (opt & 8) nudge(); var tf = u8() - 128, code = null;
          if (!(opt & 0x20)) code = u16(); if (opt & 4) u8(); if (opt & 0x10) u16();
          return { t: 'char', tf: tf, code: code, emb: (opt & 1) ? list() : [], fn: !!(opt & 2) }; }
        case 3: { opt = u8(); if (opt & 8) nudge(); var sel = u8(), va = u8(); if (va & 0x80) va = (va & 0x7F) | (u8() << 7); u8();
          return { t: 'tmpl', sel: sel, v: va, items: list() }; }
        case 4: opt = u8(); if (opt & 8) nudge(); u8(); u8(); if (opt & 2) { if (u8() === 7) ruler(); }
          return { t: 'pile', items: list() };
        case 5: { opt = u8(); if (opt & 8) nudge(); u8(); u8(); u8(); var rows = u8(), cols = u8();
          p += Math.ceil((rows + 1) * 2 / 8) + Math.ceil((cols + 1) * 2 / 8);
          return { t: 'matrix', rows: rows, cols: cols, items: list() }; }
        case 6: opt = u8(); if (opt & 8) nudge(); return { t: 'emb', type: u8() };
        case 7: ruler(); return null;
        case 8: suint(); u8(); return null;
        case 9: { var s = u8(); if (s === 101) u16(); else if (s === 100) { u8(); u16(); } else u8(); return null; }
        case 10: case 11: case 12: case 13: case 14: return null;
        case 15: suint(); return null;
        case 16: opt = u8(); for (var k = 0; k < ((opt & 1) ? 4 : 3); k++) u16(); if (opt & 4) cstr(); return null;
        case 17: suint(); cstr(); return null;
        case 18: { u8(); dims(u8()); dims(u8()); var n = u8(); for (var i = 0; i < n; i++) { if (u8()) u8(); } return null; }
        case 19: cstr(); return null;
        default: if (tag >= 100) { var len = suint(); p += len; return null; } throw Error('tag ' + tag);
      }
    }
    if (b[0] !== 5) return null;
    p = 5; cstr(); u8();
    return list();
  }
  var EMB = { 2: '\\dot', 3: '\\ddot', 4: '\\dddot', 5: "'", 6: "''", 7: "'", 8: '\\tilde', 9: '\\hat', 10: '\\not', 11: '\\overrightarrow', 12: '\\overleftarrow',
    13: '\\overleftrightarrow', 14: '\\overrightarrow', 15: '\\overleftarrow', 16: '\\overline', 17: '\\overline', 18: "'''", 19: '\\overset{\\frown}', 20: '\\overset{\\smile}', 24: '\\ddot' };
  function mtefTex(items) {
    var out = '', i = 0;
    function lines(t) { return t.items.filter(function (x) { return x.t === 'line' || x.t === 'pile' || x.t === 'matrix'; }); }
    function chars(t) { return t.items.filter(function (x) { return x.t === 'char'; }); }
    function sl(x) { return x ? tidy(mtefTex(x.t === 'line' ? x.items : [x])) : ''; }
    while (i < items.length) {
      var it = items[i];
      if (it.t === 'line') { out += mtefTex(it.items); i++; continue; }
      if (it.t === 'char') {
        // Gom tên hàm (sin, cos, log…) và đoạn chữ thường
        if (it.tf === 2 || it.tf === 1 || it.tf === 12) {
          var tf = it.tf, word = '';
          while (i < items.length && items[i].t === 'char' && items[i].tf === tf && !items[i].emb.length && items[i].code != null) { word += String.fromCodePoint(items[i].code); i++; }
          if (word) {
            if (tf === 2) out += FUNCS.test(word) ? '\\' + word + ' ' : (/^[a-zA-Z]+$/.test(word) ? '\\operatorname{' + word + '}' : textTex(word));
            else out += /^[\d.,\s]*$/.test(word) ? word : textTex(word);
            continue;
          }
        }
        var code = it.code, ch = code == null ? '' : (code === 0x20 ? (it.tf === 24 ? '\\,' : ' ') : charTex(String.fromCodePoint(code)));
        if (it.tf === 24 && code != null) ch = code >= 0xEF00 && code <= 0xEF0F ? (code >= 0xEF04 ? '\\quad ' : '\\,') : ' ';
        it.emb.forEach(function (e) { var c = EMB[e.type]; if (!c) return; ch = c.charAt(0) === "'" ? ch + c : c === '\\not' ? '\\not ' + ch : c + '{' + ch + '}'; });
        out += ch; i++; continue;
      }
      if (it.t === 'pile') { out += '\\begin{array}{l}' + lines(it).map(sl).join(' \\\\ ') + '\\end{array}'; i++; continue; }
      if (it.t === 'matrix') {
        var cells = lines(it).map(sl), rows = [];
        for (var r = 0; r < it.rows; r++) rows.push(cells.slice(r * it.cols, r * it.cols + it.cols).join(' & '));
        out += '\\begin{matrix}' + rows.join(' \\\\ ') + '\\end{matrix}'; i++; continue;
      }
      if (it.t === 'tmpl') { out += ' ' + tmplTex(it, lines(it), chars(it), sl) + ' '; i++; continue; }
      i++;
    }
    return out;
  }
  var FENCE = { 0: ['\\langle', '\\rangle'], 1: ['(', ')'], 2: ['\\{', '\\}'], 3: ['[', ']'], 4: ['|', '|'], 5: ['\\|', '\\|'], 6: ['\\lfloor', '\\rfloor'], 7: ['\\lceil', '\\rceil'], 8: ['[', ']'], 9: ['(', ')'] };
  function tmplTex(t, L, C, sl) {
    var s = t.sel, v = t.v, a = sl(L[0]), b = sl(L[1]), c = sl(L[2]);
    if (s <= 9) {
      var f = FENCE[s], lc = C[0] && C[0].code != null ? delim(String.fromCodePoint(C[0].code)) : f[0], rc = C[1] && C[1].code != null ? delim(String.fromCodePoint(C[1].code)) : f[1];
      if (s === 9 && C.length >= 2) { lc = delim(String.fromCodePoint(C[0].code)); rc = delim(String.fromCodePoint(C[1].code)); }
      var left = (v & 1) || s === 9 ? (lc === '.' ? f[0] : lc) : '.', right = (v & 2) || s === 9 ? (rc === '.' ? f[1] : rc) : '.';
      if (s === 2 && left !== '.' && right === '.' && /^\\begin\{array\}/.test(a)) return '\\begin{cases}' + a.replace(/^\\begin\{array\}\{l\}|\\end\{array\}$/g, '') + '\\end{cases}';
      if (s === 3 && left !== '.' && right === '.' && /^\\begin\{array\}/.test(a)) return '\\left[' + a + '\\right.';
      return '\\left' + left + ' ' + a + ' \\right' + right;
    }
    switch (s) {
      case 10: return (v & 1) && b ? '\\sqrt[' + b + ']{' + a + '}' : '\\sqrt{' + a + '}';
      case 11: return (v & 4) ? a + '/' + b : '\\frac{' + a + '}{' + b + '}';
      case 12: return '\\underline{' + a + '}';
      case 13: return '\\overline{' + a + '}';
      case 14: return '\\xrightarrow' + (b ? '[' + b + ']' : '') + '{' + a + '}';
      case 15: case 16: case 17: case 18: case 19: case 20: case 21: case 22: {
        var opc = C.length ? C[C.length - 1].code : null, op = opc != null ? (symTex(opc) || String.fromCodePoint(opc)) : ({ 15: '\\int ', 16: '\\sum ', 17: '\\prod ', 18: '\\coprod ', 19: '\\bigcup ', 20: '\\bigcap ', 21: '\\int ', 22: '\\sum ' })[s];
        if (s === 19 && op === '\\cup ') op = '\\bigcup '; if (s === 20 && op === '\\cap ') op = '\\bigcap ';
        return op.trim() + (b ? '_{' + b + '}' : '') + (c ? '^{' + c + '}' : '') + ' ' + a;
      }
      case 23: return (/^\\(lim|max|min|sup|inf)\s*$/.test(a) ? a.trim() : '\\operatorname*{' + a + '}') + (b ? '_{' + b + '}' : '') + (c ? '^{' + c + '}' : '');
      case 24: case 25: return (v & 1) ? '\\overbrace{' + a + '}^{' + b + '}' : '\\underbrace{' + a + '}_{' + b + '}';
      case 26: return a;
      case 27: case 28: case 29: return (a ? '_{' + a + '}' : '') + (b ? '^{' + b + '}' : '') || '';
      case 30: return '\\langle ' + a + (b ? ' \\mid ' + b : '') + ' \\rangle';
      case 31: return (v & 1) && (v & 2) ? '\\overleftrightarrow{' + a + '}' : (v & 1) ? '\\overleftarrow{' + a + '}' : '\\overrightarrow{' + a + '}';
      case 32: return '\\widetilde{' + a + '}';
      case 33: return '\\widehat{' + a + '}';
      case 34: return '\\overset{\\frown}{' + a + '}';
      case 35: return '\\underline{' + a + '}';
      case 36: return '\\cancel{' + a + '}';
      case 37: return '\\boxed{' + a + '}';
      default: return [a, b, c].join(' ');
    }
  }
  // Với MathType, lấy luồng Equation Native trong đối tượng OLE, đọc MTEF rồi chuyển cây công thức sang TeX.
  function mathTypeTex(ole) {
    var eq = cfbStream(ole, 'Equation Native');
    if (!eq || eq.length < 30) return null;
    var hdr = eq[0] | (eq[1] << 8), len = eq[8] | (eq[9] << 8) | (eq[10] << 16) | (eq[11] << 24);
    var mt = eq.subarray(hdr, Math.min(eq.length, hdr + (len > 0 ? len : eq.length)));
    var tree; try { tree = mtefParse(mt); } catch (e) { return null; }
    if (!tree) return null;
    var tex = tidy(fixCases(mtefTex(tree)));
    // Dấu "_{}^{}" đứng đầu không có cơ sở
    tex = tex.replace(/^([_^])/, '{}$1');
    return tex || null;
  }

  // ---------------------------------------------------------------- Ảnh
  var IMG_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
  async function imageData(bytes, ext, displayW) {
    var mime = IMG_MIME[ext];
    if (!mime) return null;
    var blob = new Blob([bytes], { type: mime }), bmp;
    try { bmp = await createImageBitmap(blob); } catch (e) { return null; }
    var w = bmp.width, h = bmp.height;
    var target = Math.min(MAX_IMG_SIDE, Math.max(320, Math.round((displayW || w) * 2)));
    var k = Math.min(1, target / w, MAX_IMG_SIDE / h);
    var cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    var cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    var g = cv.getContext('2d');
    g.drawImage(bmp, 0, 0, cw, ch);
    var url = cv.toDataURL('image/png');
    if (url.length > MAX_IMG_CHARS * 0.6) {
      g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
      url = cv.toDataURL('image/jpeg', 0.85);
      if (url.length > MAX_IMG_CHARS) url = cv.toDataURL('image/jpeg', 0.65);
    }
    if (bmp.close) bmp.close();
    return url.length <= MAX_IMG_CHARS ? url : null;
  }

  // ---------------------------------------------------------------- Đọc tài liệu
  function relsMap(xml) {
    var map = {};
    if (!xml) return map;
    var doc = parseXml(xml);
    Array.from(doc.getElementsByTagNameNS(NS.pr, 'Relationship')).forEach(function (r) {
      if (r.getAttribute('TargetMode') === 'External') return;
      var tg = r.getAttribute('Target') || '';
      tg = tg.charAt(0) === '/' ? tg.slice(1) : 'word/' + tg;
      var parts = []; tg.split('/').forEach(function (s) { if (s === '..') parts.pop(); else if (s && s !== '.') parts.push(s); });
      map[r.getAttribute('Id')] = parts.join('/');
    });
    return map;
  }
  function emuPx(n) { n = +n; return n > 0 ? Math.round(n / 9525) : 0; }

  // Tìm các ảnh / đối tượng cần tải trước (bất đồng bộ), rồi trích chữ đồng bộ
  // Ghép mã tham chiếu trong tài liệu với ảnh hoặc đối tượng nhúng để extract chèn đúng vị trí.
  async function resources(zip, doc, rels) {
    var res = { img: {}, ole: {} }, jobs = [];
    function want(id, kind, w) {
      var path = rels[id];
      if (!path || res[kind].hasOwnProperty(id)) return;
      res[kind][id] = null;
      jobs.push((async function () {
        var bytes = await zip.read(path, MAX_PART);
        if (!bytes) return;
        if (kind === 'ole') res.ole[id] = mathTypeTex(bytes);
        else res.img[id] = await imageData(bytes, (path.split('.').pop() || '').toLowerCase(), w);
      })());
    }
    Array.from(doc.getElementsByTagNameNS(NS.o, 'OLEObject')).forEach(function (o) {
      if (/^Equation/i.test(o.getAttribute('ProgID') || '')) want(attr(o, NS.r, 'id'), 'ole');
    });
    Array.from(doc.getElementsByTagNameNS(NS.a, 'blip')).forEach(function (bl) {
      var ext = bl.closest ? null : null, w = 0, dr = bl;
      while (dr && dr.localName !== 'inline' && dr.localName !== 'anchor') dr = dr.parentElement;
      var ex = dr && first(dr, NS.wp, 'extent'); if (ex) w = emuPx(ex.getAttribute('cx'));
      want(attr(bl, NS.r, 'embed'), 'img', w);
    });
    Array.from(doc.getElementsByTagNameNS(NS.v, 'imagedata')).forEach(function (im) {
      var sh = im.parentElement, st = sh && sh.getAttribute('style') || '', m = /width:\s*([\d.]+)pt/.exec(st);
      var inOle = sh && sh.parentElement && first(sh.parentElement, NS.o, 'OLEObject');
      if (!inOle) want(attr(im, NS.r, 'id'), 'img', m ? Math.round(+m[1] * 4 / 3) : 0);
    });
    // Tải song song nhưng giới hạn số lượng
    if (jobs.length > 600) fail('File có quá nhiều ảnh/công thức. Hãy chia nhỏ đề.');
    await Promise.all(jobs);
    return res;
  }

  var MATH_OPEN = '\u0003', MATH_CLOSE = '\u0004', MARK_ON = '\u0005', MARK_OFF = '\u0006', DOLLAR = '\u0007';
  // Chữ gạch chân / tô nền / tô đỏ = đánh dấu đáp án đúng
  function markedRun(r) {
    var W = NS.w, pr = kid(r, W, 'rPr');
    if (!pr || !kids(r, W, 't').length) return false;
    var u = kid(pr, W, 'u'), c = kid(pr, W, 'color'), hi = kid(pr, W, 'highlight'), sh = kid(pr, W, 'shd');
    var color = c && attr(c, W, 'val'), fill = sh && attr(sh, W, 'fill');
    return !!((u && ['none', '0'].indexOf(attr(u, W, 'val')) < 0) || (hi && attr(hi, W, 'val') !== 'none') ||
      (color && /^(ff0000|c00000|e00000|ee0000|f00|red)$/i.test(color)) || (fill && /^(ffff00|00ff00|ffff99)$/i.test(fill)));
  }
  // "A. ...<Tab>B. ...<Tab>C. ...<Tab>D. ..." trên cùng một dòng → mỗi phương án một dòng
  function splitOptions(text) {
    var re = /(^|\t| {2,}|\n)\s*(\u0005?\*?\u0005?)([A-D])[.)](?=\s|\u0005|\u0006|$)/g, cuts = [], m, want = 0;
    var plain = text;
    while ((m = re.exec(plain))) {
      var letter = 'ABCD'.indexOf(m[3]);
      // Dãy nhãn liên tiếp, có thể bắt đầu giữa chừng (vd. "C. …<Tab>D. …")
      if (cuts.length === 0 || letter === want) { cuts.push(m.index + m[1].length); want = letter + 1; }
    }
    if (cuts.length < 2) return [text];
    var out = [], head = text.slice(0, cuts[0]).trim();
    if (head) out.push(head);
    cuts.forEach(function (c, i) { out.push(text.slice(c, i + 1 < cuts.length ? cuts[i + 1] : text.length).trim()); });
    return out;
  }
  function extract(xml, res) {
    res = res || { img: {}, ole: {} };
    var doc = typeof xml === 'string' ? parseXml(xml) : xml, W = NS.w, M = NS.m;
    var body = doc.getElementsByTagNameNS(W, 'body')[0]; if (!body) fail('Không tìm thấy phần nội dung đề.');
    var warnings = new Set(), lines = [], stats = { img: 0, math: 0, mathtype: 0, miss: 0 };
    function math(tex) { return MATH_OPEN + tex + MATH_CLOSE; }
    function miss(what, msg) { stats.miss++; warnings.add(msg); return '[CHƯA CHUYỂN: ' + what + ']'; }
    function img(id, w) {
      var url = id && res.img[id];
      if (!url) return null;
      stats.img++;
      return '![' + (w > 0 ? Math.min(w, 700) : '') + '](' + url + ')';
    }
    function read(node) {
      if (node.nodeType !== 1) return '';
      var tag = node.localName, ns = node.namespaceURI;
      if (ns === M && (tag === 'oMath' || tag === 'oMathPara')) {
        var tex = '';
        try { tex = tidy(fixCases(omml(node))); } catch (e) { tex = ''; }
        if (!tex) return miss('công thức Word', 'Có công thức Word chưa chuyển được sang LaTeX.');
        stats.math++;
        return math(tex);
      }
      if (ns === NS.mc && tag === 'AlternateContent') {
        var ch = kid(node, NS.mc, 'Choice'), fb = kid(node, NS.mc, 'Fallback');
        var before = stats.miss, got = ch ? read(ch) : '';
        if (got.replace(/\[CHƯA CHUYỂN[^\]]*\]/g, '').trim() || !fb) return got;
        stats.miss = before;
        return read(fb);
      }
      if (ns === W) {
        if (tag === 'r') {
          var inner = Array.from(node.children).map(read).join('');
          return markedRun(node) && inner.trim() ? MARK_ON + inner + MARK_OFF : inner;
        }
        if (tag === 't') return node.textContent.replace(/\$/g, DOLLAR);
        if (tag === 'tab') return '\t';
        if (tag === 'br' || tag === 'cr') return '\n';
        if (tag === 'del' || tag === 'rPr' || tag === 'pPr' || tag === 'instrText') return '';
        if (tag === 'drawing') {
          var bl = first(node, NS.a, 'blip'), ex = first(node, NS.wp, 'extent');
          var im = bl && img(attr(bl, NS.r, 'embed'), ex ? emuPx(ex.getAttribute('cx')) : 0);
          if (im) return im;
          return miss('ảnh/hình vẽ', 'Có ảnh hoặc hình vẽ chưa nhập được (hình vẽ bằng Shapes, ảnh WMF/EMF…). Hãy chụp lại thành ảnh PNG/JPG trong Word rồi nhập lại, hoặc sửa phần đánh dấu.');
        }
        if (tag === 'object') {
          var ole = first(node, NS.o, 'OLEObject'), prog = ole ? ole.getAttribute('ProgID') || '' : '';
          if (/^Equation/i.test(prog)) {
            var t = res.ole[attr(ole, NS.r, 'id')];
            if (t) { stats.mathtype++; return math(t); }
            return miss('công thức MathType', 'Có công thức MathType chưa đọc được. Hãy gõ lại bằng LaTeX ở phần đánh dấu.');
          }
          var idata = first(node, NS.v, 'imagedata'), im2 = idata && img(attr(idata, NS.r, 'id'), 0);
          return im2 || miss('đối tượng nhúng', 'Có đối tượng nhúng (OLE) chưa nhập được.');
        }
        if (tag === 'pict') {
          var id2 = first(node, NS.v, 'imagedata'), im3 = id2 && img(attr(id2, NS.r, 'id'), 0);
          if (im3) return im3;
          if (first(node, W, 'txbxContent')) return Array.from(node.getElementsByTagNameNS(W, 'p')).map(read).join('\n');
          return miss('ảnh/hình vẽ', 'Có ảnh hoặc hình vẽ chưa nhập được (hình vẽ bằng Shapes, ảnh WMF/EMF…). Hãy chụp lại thành ảnh PNG/JPG trong Word rồi nhập lại, hoặc sửa phần đánh dấu.');
        }
        if (tag === 'sym') {
          var code = parseInt(node.getAttributeNS(W, 'char') || node.getAttribute('w:char') || '', 16), font = node.getAttributeNS(W, 'font') || '';
          if (code >= 0xF000) code -= 0xF000;
          var symMap = /symbol/i.test(font) ? { 0xB3: '≥', 0xA3: '≤', 0xB9: '≠', 0xB1: '±', 0xB4: '×', 0xB8: '÷', 0xAE: '→', 0xDE: '⇒', 0xDB: '⇔', 0xCE: '∈', 0xCF: '∉', 0xC6: '∅', 0xA5: '∞', 0xB0: '°', 0xD0: '∠', 0x5E: '⊥', 0x70: 'π', 0x61: 'α', 0x62: 'β', 0x44: 'Δ', 0xBB: '≈', 0xBA: '≡', 0x22: '∀', 0x24: '∃', 0xC7: '∩', 0xC8: '∪', 0xCC: '⊂', 0xD6: '√', 0xD7: '·' } : {};
          if (symMap[code]) return symMap[code];
          return miss('ký hiệu', 'Có ký hiệu đặc biệt (Symbol/Wingdings) cần kiểm tra lại.');
        }
      }
      return Array.from(node.children).map(read).join('');
    }
    // Ghép các công thức liền nhau, rồi đổi sang $...$
    function finish(s) {
      s = s.replace(new RegExp(MATH_CLOSE + '(\\s*)' + MATH_OPEN, 'g'), function (_, sp) { return sp ? ' ' : ''; });
      s = s.replace(new RegExp(MATH_OPEN + '([^' + MATH_CLOSE + ']*)' + MATH_CLOSE, 'g'), function (_, t) { t = t.trim(); return t ? '$' + t.replace(/\$/g, '\\$').replace(/\u0007/g, '\\$') + '$' : ''; });
      // $...$ gõ tay trong Word (như đề mẫu Ôn Toán 10) là công thức; dấu $ lẻ (VD: giá 5$) vẫn là ký tự thường
      s = s.replace(/\u0007(?!\s)([^\u0007\n]*?[^\s\u0007])\u0007/g, function (_, t) { return '$' + t + '$'; });
      return s.replace(/\u0007/g, '\\$');
    }
    Array.from(body.getElementsByTagNameNS(W, 'p')).filter(function (p) { var a = p.parentElement; while (a && a !== body) { if (a.localName === 'p' || a.localName === 'txbxContent') return false; a = a.parentElement; } return true; }).forEach(function (p) {
      var text = finish(read(p));
      if (p.getElementsByTagNameNS(W, 'numPr').length) warnings.add('File có danh sách đánh số tự động. Kiểm tra đủ nhãn “Câu 1.” và A–D trong bản xem trước.');
      splitOptions(text).forEach(function (seg) {
        var marked = seg.indexOf(MARK_ON) >= 0;
        seg = seg.replace(/[\u0005\u0006]/g, '');
        if (/^\s*[A-D][.)]\s*\S/.test(seg)) seg = seg.trimStart().replace(/^([A-D])[.)]\s*/, '$1. ');
        if (marked && /^[A-D]\. /.test(seg)) seg = '*' + seg;
        lines.push(seg);
      });
    });
    if (stats.math + stats.mathtype) warnings.add('Đã chuyển ' + (stats.math + stats.mathtype) + ' công thức sang LaTeX' + (stats.mathtype ? ' (' + stats.mathtype + ' từ MathType)' : '') + ' – xem lại bản xem trước, nhất là công thức dài.');
    if (stats.img) warnings.add('Đã nhập ' + stats.img + ' ảnh (đã thu nhỏ để tải nhanh).');
    return { text: lines.join('\n'), warnings: Array.from(warnings), stats: stats };
  }

  async function read(file) {
    if (!/\.docx$/i.test(file.name || '')) fail('Chỉ nhận .docx. Với .doc cũ, hãy mở Word → Save As → .docx.');
    if (file.size > MAX_FILE) fail('File lớn hơn 20 MB. Hãy chia nhỏ đề.');
    var zip = openZip(await file.arrayBuffer());
    var main = await zip.read('word/document.xml', MAX_XML);
    if (!main) fail(zip.has('word/document.xml') ? 'Nội dung đề quá dài. Hãy chia nhỏ file.' : 'File không có nội dung Word hợp lệ.');
    var doc = parseXml(new TextDecoder('utf-8', { fatal: true }).decode(main));
    var relBytes = await zip.read('word/_rels/document.xml.rels', 2 * 1024 * 1024);
    var rels = relsMap(relBytes ? new TextDecoder().decode(relBytes) : '');
    var res = await resources(zip, doc, rels);
    return extract(doc, res);
  }
  return { read: read, extract: extract, omml: function (node) { return tidy(fixCases(omml(node))); }, _mathType: mathTypeTex, _cfb: cfbStream, _mtef: mtefParse };
})();