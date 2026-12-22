/* ===== Máy tính khoa học kiểu fx-580VN X ===== */
// @36 Máy tính, giấy nháp và công thức
// Ba khối cuối chạy độc lập với js/app.js. Máy tính và giấy nháp gắn nút vào #tipw.
// Máy tính giữ trạng thái trong S và cung cấp các thao tác mở, đóng, bấm phím qua window.On10Calc.
(function () {
  'use strict';
  var LS = 'onvan10.maytinh.v1';
  var VARS = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];
  var SLOTS = { frac: ['n', 'd'], mixed: ['w', 'n', 'd'], sqrt: ['a'], root: ['n', 'a'], pow: ['e'], log: ['b', 'a'], abs: ['a'], int: ['a', 'lo', 'hi'], der: ['a', 'at'], sum: ['a', 'lo', 'hi'] };
  var FN = { 'sin(': 1, 'cos(': 1, 'tan(': 1, 'asin(': 1, 'acos(': 1, 'atan(': 1, 'sinh(': 1, 'cosh(': 1, 'tanh(': 1, 'asinh(': 1, 'acosh(': 1, 'atanh(': 1, 'ln(': 1, 'log(': 1, 'Int(': 1, 'Intg(': 1, 'Rnd(': 1, 'GCD(': 2, 'LCM(': 2, 'RanInt#(': 2, 'Pol(': 2, 'Rec(': 2 };
  var FNAME = { 'asin(': 'sin⁻¹(', 'acos(': 'cos⁻¹(', 'atan(': 'tan⁻¹(', 'asinh(': 'sinh⁻¹(', 'acosh(': 'cosh⁻¹(', 'atanh(': 'tanh⁻¹(' };
  var VARNAME = { X: 'x', Y: 'y' };
  function vn(v) { return VARNAME[v] || v; }
  function Err(m) { this.m = m; }
  function syn() { return new Err('Syntax ERROR'); }
  function mth() { return new Err('Math ERROR'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var S = {
    open: false, mode: 'calc', shift: false, alpha: false, sto: false,
    ed: null, shown: false, res: null, err: null, scr: null, m: null,
    ans: 0, vars: {}, hist: [], hpos: 0, undo: [],
    set: { ang: 'deg', norm: 1, fix: -1, frac: 'dc' }, lastInput: null
  };
  VARS.forEach(function (v) { S.vars[v] = 0; });
  function load() {
    try {
      var o = JSON.parse(localStorage.getItem(LS) || '{}');
      if (o.vars) VARS.forEach(function (v) { if (typeof o.vars[v] === 'number' && isFinite(o.vars[v])) S.vars[v] = o.vars[v]; });
      if (typeof o.ans === 'number' && isFinite(o.ans)) S.ans = o.ans;
      if (o.set) ['ang', 'norm', 'fix', 'frac'].forEach(function (k) { if (o.set[k] != null) S.set[k] = o.set[k]; });
    } catch (e) { /* bỏ qua */ }
  }
  function save() { try { localStorage.setItem(LS, JSON.stringify({ vars: S.vars, ans: S.ans, set: S.set })); } catch (e) { /* bỏ qua */ } }

  // ---------------------------------------------------------------- bộ soạn công thức
  // Trình soạn của máy tính lưu từng phần của biểu thức, kể cả ô tử và mẫu, để con trỏ đi vào từng ô.
  function newEd() { var r = []; return { root: r, cur: { list: r, i: 0 } }; }
  function mk(t) { var o = { t: t }; SLOTS[t].forEach(function (s) { o[s] = []; }); return o; }
  function findParent(list, target) {
    for (var i = 0; i < list.length; i++) {
      var n = list[i];
      if (typeof n === 'object') {
        var sl = SLOTS[n.t];
        for (var k = 0; k < sl.length; k++) {
          if (n[sl[k]] === target) return { node: n, slot: k, list: list, idx: i };
          var r = findParent(n[sl[k]], target);
          if (r) return r;
        }
      }
    }
    return null;
  }
  function right(ed) {
    var c = ed.cur, L = c.list;
    if (c.i < L.length) { var n = L[c.i]; if (typeof n === 'object') { c.list = n[SLOTS[n.t][0]]; c.i = 0; } else c.i++; return; }
    if (L === ed.root) { c.i = 0; return; }
    var p = findParent(ed.root, L), sl = SLOTS[p.node.t];
    if (p.slot < sl.length - 1) { c.list = p.node[sl[p.slot + 1]]; c.i = 0; } else { c.list = p.list; c.i = p.idx + 1; }
  }
  function left(ed) {
    var c = ed.cur, L = c.list;
    if (c.i > 0) { var n = L[c.i - 1]; if (typeof n === 'object') { var sl = SLOTS[n.t]; c.list = n[sl[sl.length - 1]]; c.i = c.list.length; } else c.i--; return; }
    if (L === ed.root) { c.i = L.length; return; }
    var p = findParent(ed.root, L), s2 = SLOTS[p.node.t];
    if (p.slot > 0) { c.list = p.node[s2[p.slot - 1]]; c.i = c.list.length; } else { c.list = p.list; c.i = p.idx; }
  }
  var VMAP = { frac: { n: { down: 'd' }, d: { up: 'n' } }, mixed: { n: { down: 'd' }, d: { up: 'n' } }, int: { hi: { down: 'lo' }, lo: { up: 'hi' }, a: { up: 'hi', down: 'lo' } }, sum: { hi: { down: 'lo' }, lo: { up: 'hi' }, a: { up: 'hi', down: 'lo' } } };
  function vert(ed, dir) {
    var L = ed.cur.list;
    while (L !== ed.root) {
      var p = findParent(ed.root, L), nm = SLOTS[p.node.t][p.slot], go = VMAP[p.node.t] && VMAP[p.node.t][nm] && VMAP[p.node.t][nm][dir];
      if (go) { ed.cur.list = p.node[go]; ed.cur.i = ed.cur.list.length; return true; }
      L = p.list;
    }
    return false;
  }
  function ins(ed, tok) { ed.cur.list.splice(ed.cur.i, 0, tok); ed.cur.i++; }
  function firstEmpty(o) { var sl = SLOTS[o.t]; for (var k = 0; k < sl.length; k++) if (!o[sl[k]].length) return sl[k]; return null; }
  function insT(ed, t, fill) {
    var o = mk(t); if (fill) for (var k in fill) o[k] = fill[k];
    ed.cur.list.splice(ed.cur.i, 0, o);
    var s = firstEmpty(o);
    if (s) { ed.cur.list = o[s]; ed.cur.i = 0; } else ed.cur.i++;
  }
  function isDig(x) { return typeof x === 'string' && /^[0-9.]$/.test(x); }
  function grabStart(L, i) {
    var j = i;
    while (j > 0 && ((typeof L[j - 1] === 'object' && L[j - 1].t === 'pow') || L[j - 1] === '!' || L[j - 1] === '%')) j--;
    if (j <= 0) return i;
    var n = L[j - 1];
    if (isDig(n)) { while (j > 0 && isDig(L[j - 1])) j--; return j; }
    if (n === ')') {
      var d = 0;
      while (j > 0) {
        var x = L[j - 1];
        if (x === ')') d++;
        else if (typeof x === 'string' && x.slice(-1) === '(') { d--; if (d === 0) return j - 1; }
        j--;
      }
      return i;
    }
    if (typeof n === 'object' || /^(π|e|Ans|Ran#|[A-FXYM])$/.test(n)) return j - 1;
    return i;
  }
  function tpl(ed, x) {
    var L = ed.cur.list, i = ed.cur.i;
    switch (x) {
      case 'frac':
        var j = grabStart(L, i);
        if (j < i) { var o = mk('frac'); o.n = L.splice(j, i - j); L.splice(j, 0, o); ed.cur.list = o.d; ed.cur.i = 0; }
        else insT(ed, 'frac');
        return;
      case 'cbrt': insT(ed, 'root', { n: ['3'] }); return;
      case 'x10': ins(ed, 'x10'); insT(ed, 'pow'); return;
      case '10x': ins(ed, '1'); ins(ed, '0'); insT(ed, 'pow'); return;
      case 'ex': ins(ed, 'e'); insT(ed, 'pow'); return;
      default: insT(ed, x);
    }
  }
  function isEmptyT(o) { return SLOTS[o.t].every(function (s) { return !o[s].length; }); }
  function del(ed) {
    var c = ed.cur, L = c.list;
    if (c.i > 0) {
      var n = L[c.i - 1];
      if (typeof n === 'object' && n.t !== 'pow' && !isEmptyT(n)) { left(ed); return; }
      L.splice(c.i - 1, 1); c.i--; return;
    }
    if (L === ed.root) return;
    var p = findParent(ed.root, L);
    if (isEmptyT(p.node)) { p.list.splice(p.idx, 1); c.list = p.list; c.i = p.idx; return; }
    left(ed);
  }
  function isEditAct(a) { return /^[tovfpT]:/.test(a); }
  function editAct(ed, a) {
    var p = a.charAt(0), x = a.slice(2);
    if (p === 't' || p === 'o' || p === 'v' || p === 'f') ins(ed, x);
    else if (p === 'p') { if (!x) insT(ed, 'pow'); else insT(ed, 'pow', { e: x === '-1' ? ['neg', '1'] : [x] }); }
    else if (p === 'T') tpl(ed, x);
  }
  function cloneL(L) { return JSON.parse(JSON.stringify(L)); }

  // ---------------------------------------------------------------- hiển thị công thức
  var TK = { '×': '×', '÷': '÷', '+': '+', '-': '−', neg: '<span class="cz-ng">−</span>', x10: '×10', Ans: 'Ans', 'π': 'π', e: '<i>e</i>', nPr: '<b class="cz-pc">P</b>', nCr: '<b class="cz-pc">C</b>', '!': '!', '%': '%', ',': ',', '=': '<span class="cz-eqs">=</span>', 'Ran#': 'Ran#', 'u°': '°', ur: '<sup>r</sup>', ug: '<sup>g</sup>', '(': '(', ')': ')' };
  function tokHtml(n) {
    if (TK[n] != null) return TK[n];
    if (/^[A-FXYM]$/.test(n)) return '<i class="cz-v">' + vn(n) + '</i>';
    if (FNAME[n]) return FNAME[n];
    return esc(n);
  }
  function rl(L, ed, act) {
    var out = '', c = ed && ed.cur, dms = 0;
    for (var i = 0; i <= L.length; i++) {
      if (act && c.list === L && c.i === i) out += '<i class="cz-cur"></i>';
      if (i === L.length) break;
      var n = L[i];
      if (typeof n === 'string') {
        if (n === '°') { out += ['°', '′', '″'][Math.min(dms, 2)]; dms++; continue; }
        if (!isDig(n)) dms = 0;
        out += tokHtml(n);
      } else { dms = 0; out += tplHtml(n, ed, act); }
    }
    return out;
  }
  function slot(L, ed, act) { return '<span class="cz-s' + (L.length ? '' : ' cz-e') + '">' + rl(L, ed, act) + '</span>'; }
  function tplHtml(n, ed, act) {
    var s = function (k) { return slot(n[k], ed, act); };
    switch (n.t) {
      case 'frac': return '<span class="cz-fr"><span>' + s('n') + '</span><span>' + s('d') + '</span></span>';
      case 'mixed': return s('w') + '<span class="cz-fr"><span>' + s('n') + '</span><span>' + s('d') + '</span></span>';
      case 'sqrt': return '<span class="cz-sq"><span class="cz-rt">√</span><span class="cz-ov">' + s('a') + '</span></span>';
      case 'root': return '<span class="cz-sq"><sup class="cz-ix">' + s('n') + '</sup><span class="cz-rt">√</span><span class="cz-ov">' + s('a') + '</span></span>';
      case 'pow': return '<sup class="cz-sup">' + s('e') + '</sup>';
      case 'log': return 'log<sub class="cz-sub">' + s('b') + '</sub>(' + s('a') + ')';
      case 'abs': return '|' + s('a') + '|';
      case 'int': return '<span class="cz-big"><span class="cz-lim">' + s('hi') + '</span><span class="cz-sym">∫</span><span class="cz-lim">' + s('lo') + '</span></span>' + s('a') + '<span class="cz-dx">d<i>x</i></span>';
      case 'der': return '<span class="cz-fr cz-dd"><span>d</span><span>d<i>x</i></span></span>(' + s('a') + ')<span class="cz-at">|<sub><i>x</i>=' + s('at') + '</sub></span>';
      case 'sum': return '<span class="cz-big"><span class="cz-lim">' + s('hi') + '</span><span class="cz-sym">Σ</span><span class="cz-lim"><i>x</i>=' + s('lo') + '</span></span>(' + s('a') + ')';
    }
    return '';
  }

  // ---------------------------------------------------------------- phân tích & tính
  // parse đọc biểu thức thành cây theo thứ tự phép toán. ev duyệt cây để tính, numHtml định dạng kết quả.
  function parse(L, allowEq) {
    var s = { L: L, p: 0 };
    if (!L.length) throw syn();
    var a = pExpr(s);
    if (L[s.p] === '=') {
      if (!allowEq) throw syn();
      s.p++;
      a = { k: 'eq', a: a, b: pExpr(s) };
    }
    if (s.p < L.length) throw syn();
    return a;
  }
  function pExpr(s) { var a = pTerm(s); for (;;) { var t = s.L[s.p]; if (t === '+' || t === '-') { s.p++; a = { k: 'bin', o: t, a: a, b: pTerm(s) }; } else return a; } }
  function pTerm(s) { var a = pPerm(s); for (;;) { var t = s.L[s.p]; if (t === '×' || t === '÷') { s.p++; a = { k: 'bin', o: t, a: a, b: pPerm(s) }; } else return a; } }
  function pPerm(s) { var a = pImp(s); for (;;) { var t = s.L[s.p]; if (t === 'nPr' || t === 'nCr') { s.p++; a = { k: 'bin', o: t, a: a, b: pImp(s) }; } else return a; } }
  function startsPrim(t) {
    if (t === undefined) return false;
    if (typeof t === 'object') return t.t !== 'pow';
    return isDig(t) || t === '(' || !!FN[t] || /^(π|e|x10|Ans|Ran#|[A-FXYM])$/.test(t);
  }
  function pImp(s) { var a = pUn(s); while (startsPrim(s.L[s.p])) a = { k: 'bin', o: '×', a: a, b: pPost(s) }; return a; }
  function pUn(s) {
    var t = s.L[s.p];
    if (t === 'neg' || t === '-') { s.p++; return { k: 'neg', a: pUn(s) }; }
    if (t === '+') { s.p++; return pUn(s); }
    return pPost(s);
  }
  function pPost(s) {
    var a = pPrim(s);
    for (;;) {
      var t = s.L[s.p];
      if (t && typeof t === 'object' && t.t === 'pow') { s.p++; a = { k: 'pow', a: a, b: slotAst(t.e) }; continue; }
      if (t === '!') { s.p++; a = { k: 'fact', a: a }; continue; }
      if (t === '%') { s.p++; a = { k: 'pct', a: a }; continue; }
      if (t === 'u°' || t === 'ur' || t === 'ug') { s.p++; a = { k: 'au', u: t, a: a }; continue; }
      if (t === '°') {
        s.p++;
        var d = { k: 'dms', parts: [a] };
        for (var r = 0; r < 2; r++) {
          var sv = s.p;
          if (isDig(s.L[s.p])) { var nn = pNum(s); if (s.L[s.p] === '°') { s.p++; d.parts.push(nn); continue; } }
          s.p = sv; break;
        }
        a = d; continue;
      }
      return a;
    }
  }
  function pNum(s) {
    var str = '';
    while (isDig(s.L[s.p])) str += s.L[s.p++];
    if (str === '.' || (str.match(/\./g) || []).length > 1) throw syn();
    return { k: 'num', v: parseFloat(str) };
  }
  function pPrim(s) {
    var t = s.L[s.p];
    if (t === undefined) throw syn();
    if (typeof t === 'object') { s.p++; return tplAst(t); }
    if (isDig(t)) return pNum(s);
    if (t === '(') {
      s.p++;
      var e = pExpr(s);
      if (s.L[s.p] === ')') s.p++; else if (s.p < s.L.length) throw syn();
      return e;
    }
    if (FN[t]) {
      s.p++;
      var args = [pExpr(s)];
      while (s.L[s.p] === ',') { s.p++; args.push(pExpr(s)); }
      if (s.L[s.p] === ')') s.p++; else if (s.p < s.L.length) throw syn();
      if (args.length !== FN[t]) throw syn();
      return { k: 'fn', f: t, args: args };
    }
    s.p++;
    if (t === 'π') return { k: 'num', v: Math.PI };
    if (t === 'e') return { k: 'num', v: Math.E };
    if (t === 'x10') return { k: 'num', v: 10 };
    if (t === 'Ans') return { k: 'ans' };
    if (t === 'Ran#') return { k: 'ran' };
    if (/^[A-FXYM]$/.test(t)) return { k: 'var', v: t };
    throw syn();
  }
  function slotAst(L) { return parse(L, false); }
  function tplAst(t) {
    switch (t.t) {
      case 'frac': return { k: 'bin', o: '÷', a: slotAst(t.n), b: slotAst(t.d) };
      case 'mixed': return { k: 'mix', w: slotAst(t.w), a: slotAst(t.n), b: slotAst(t.d) };
      case 'sqrt': return { k: 'sqrt', a: slotAst(t.a) };
      case 'root': return { k: 'root', n: slotAst(t.n), a: slotAst(t.a) };
      case 'log': return t.b.length ? { k: 'logb', b: slotAst(t.b), a: slotAst(t.a) } : { k: 'fn', f: 'log(', args: [slotAst(t.a)] };
      case 'abs': return { k: 'abs', a: slotAst(t.a) };
      case 'int': return { k: 'int', f: slotAst(t.a), lo: slotAst(t.lo), hi: slotAst(t.hi) };
      case 'der': return { k: 'der', f: slotAst(t.a), at: slotAst(t.at) };
      case 'sum': return { k: 'sum', f: slotAst(t.a), lo: slotAst(t.lo), hi: slotAst(t.hi) };
    }
    throw syn();
  }
  function chk(v) { if (typeof v !== 'number' || !isFinite(v)) throw mth(); return v; }
  function toRad(x) { return S.set.ang === 'deg' ? x * Math.PI / 180 : S.set.ang === 'gra' ? x * Math.PI / 200 : x; }
  function fromRad(x) { return S.set.ang === 'deg' ? x * 180 / Math.PI : S.set.ang === 'gra' ? x * 200 / Math.PI : x; }
  function snap(v) { if (Math.abs(v) < 1e-14) return 0; var h = Math.round(v * 2) / 2; return Math.abs(v - h) < 1e-14 ? h : v; }
  function isInt(v) { return Math.abs(v - Math.round(v)) < 1e-9 * Math.max(1, Math.abs(v)); }
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  function fact(n) { if (!isInt(n) || n < 0 || n > 69) throw mth(); n = Math.round(n); var r = 1; for (var i = 2; i <= n; i++) r *= i; return r; }
  function perm(n, r) { if (!isInt(n) || !isInt(r) || r < 0 || n < r || n >= 1e10) throw mth(); n = Math.round(n); r = Math.round(r); var v = 1; for (var i = 0; i < r; i++) v *= n - i; return chk(v); }
  function comb(n, r) { if (!isInt(n) || !isInt(r) || r < 0 || n < r || n >= 1e10) throw mth(); n = Math.round(n); r = Math.round(r); r = Math.min(r, n - r); var v = 1; for (var i = 1; i <= r; i++) v = v * (n - r + i) / i; return chk(Math.round(v)); }
  function fracOf(v, md) { var f = toFrac(v, md || 99); return f; }
  function powF(a, b) {
    if (a === 0 && b <= 0) throw mth();
    if (a < 0 && !isInt(b)) {
      var f = fracOf(b, 99);
      if (!f || f[1] % 2 === 0) throw mth();
      var r = Math.pow(-a, b);
      return chk(Math.abs(f[0]) % 2 === 1 ? -r : r);
    }
    if (a < 0) b = Math.round(b);
    return chk(Math.pow(a, b));
  }
  function rootF(n, a) {
    if (n === 0) throw mth();
    if (a < 0) { if (isInt(n) && Math.round(n) % 2 !== 0) return chk(-Math.pow(-a, 1 / n)); throw mth(); }
    var r = Math.pow(a, 1 / n), rr = Math.round(r);
    if (rr !== r && Math.abs(Math.pow(rr, n) - a) < 1e-9 * Math.max(1, a)) r = rr;
    return chk(r);
  }
  function rnd(v) {
    if (S.set.fix >= 0) return parseFloat(v.toFixed(S.set.fix));
    return parseFloat(v.toPrecision(10));
  }
  var POL = null;
  function fnF(f, a) {
    var x = a[0];
    switch (f) {
      case 'sin(': return snap(Math.sin(toRad(x)));
      case 'cos(': return snap(Math.cos(toRad(x)));
      case 'tan(': var r = toRad(x); if (Math.abs(Math.cos(r)) < 1e-15) throw mth(); return snap(Math.tan(r));
      case 'asin(': if (Math.abs(x) > 1) throw mth(); return fromRad(Math.asin(x));
      case 'acos(': if (Math.abs(x) > 1) throw mth(); return fromRad(Math.acos(x));
      case 'atan(': return fromRad(Math.atan(x));
      case 'sinh(': return chk(Math.sinh(x));
      case 'cosh(': return chk(Math.cosh(x));
      case 'tanh(': return Math.tanh(x);
      case 'asinh(': return Math.asinh(x);
      case 'acosh(': if (x < 1) throw mth(); return Math.acosh(x);
      case 'atanh(': if (Math.abs(x) >= 1) throw mth(); return Math.atanh(x);
      case 'ln(': if (x <= 0) throw mth(); return Math.log(x);
      case 'log(': if (x <= 0) throw mth(); var l = Math.log10(x); return isInt(l) && Math.abs(l) < 300 ? Math.round(l) : l;
      case 'Int(': return Math.trunc(x);
      case 'Intg(': return Math.floor(x);
      case 'Rnd(': return rnd(x);
      case 'GCD(': case 'LCM(':
        if (!a.every(function (v) { return isInt(v) && Math.abs(v) < 1e10; })) throw mth();
        var g = gcd(Math.round(a[0]), Math.round(a[1]));
        if (f === 'GCD(') return g;
        if (g === 0) return 0;
        return Math.abs(Math.round(a[0]) / g * Math.round(a[1]));
      case 'RanInt#(':
        if (!isInt(a[0]) || !isInt(a[1]) || a[0] > a[1]) throw mth();
        return Math.round(a[0]) + Math.floor(Math.random() * (Math.round(a[1]) - Math.round(a[0]) + 1));
      case 'Pol(':
        var rr = Math.hypot(a[0], a[1]), th = fromRad(Math.atan2(a[1], a[0]));
        POL = [['r=', rr], ['θ=', th]]; S.vars.X = rr; S.vars.Y = th; return rr;
      case 'Rec(':
        var xx = snap(a[0] * Math.cos(toRad(a[1]))), yy = snap(a[0] * Math.sin(toRad(a[1])));
        POL = [['x=', xx], ['y=', yy]]; S.vars.X = xx; S.vars.Y = yy; return xx;
    }
    throw syn();
  }
  function withX(env, x) { var e = {}; if (env) for (var k in env) e[k] = env[k]; e.X = x; return e; }
  function integ(f, a, b) {
    if (a === b) return 0;
    var cnt = 0;
    function rec(a, b, fa, fm, fb, whole, eps, depth) {
      var m = (a + b) / 2, lm = (a + m) / 2, rm = (m + b) / 2, flm = f(lm), frm = f(rm);
      if (++cnt > 300000) throw new Err('Time Out');
      var lft = (m - a) / 6 * (fa + 4 * flm + fm), rgt = (b - m) / 6 * (fm + 4 * frm + fb), d = lft + rgt - whole;
      if (depth <= 0 || Math.abs(d) <= 15 * eps) return lft + rgt + d / 15;
      return rec(a, m, fa, flm, fm, lft, eps / 2, depth - 1) + rec(m, b, fm, frm, fb, rgt, eps / 2, depth - 1);
    }
    var fa = f(a), fb = f(b), m = (a + b) / 2, fm = f(m);
    var r = rec(a, b, fa, fm, fb, (b - a) / 6 * (fa + 4 * fm + fb), 1e-12 * Math.max(1, Math.abs(b - a)), 45);
    var rr = Math.round(r * 1e10) / 1e10;
    return Math.abs(r - rr) < 1e-11 ? rr : r;
  }
  function ev(n, env) {
    switch (n.k) {
      case 'num': return n.v;
      case 'ans': return S.ans;
      case 'var': return env && Object.prototype.hasOwnProperty.call(env, n.v) ? env[n.v] : S.vars[n.v];
      case 'ran': return Math.floor(Math.random() * 1000) / 1000;
      case 'neg': return -ev(n.a, env);
      case 'bin':
        var a = ev(n.a, env), b = ev(n.b, env), r;
        switch (n.o) {
          case '+': r = a + b; if (Math.abs(r) < 1e-13 * Math.max(Math.abs(a), Math.abs(b))) r = 0; return chk(r);
          case '-': r = a - b; if (Math.abs(r) < 1e-13 * Math.max(Math.abs(a), Math.abs(b))) r = 0; return chk(r);
          case '×': return chk(a * b);
          case '÷': if (b === 0) throw mth(); return chk(a / b);
          case 'nPr': return perm(a, b);
          case 'nCr': return comb(a, b);
        }
        throw syn();
      case 'mix': var w = ev(n.w, env), q = ev(n.b, env); if (q === 0) throw mth(); var fr = ev(n.a, env) / q; return w < 0 ? w - fr : w + fr;
      case 'pow': return powF(ev(n.a, env), ev(n.b, env));
      case 'sqrt': var x = ev(n.a, env); if (x < 0) throw mth(); return Math.sqrt(x);
      case 'root': return rootF(ev(n.n, env), ev(n.a, env));
      case 'abs': return Math.abs(ev(n.a, env));
      case 'fact': return fact(ev(n.a, env));
      case 'pct': return ev(n.a, env) / 100;
      case 'au':
        var y = ev(n.a, env), rad = n.u === 'u°' ? y * Math.PI / 180 : n.u === 'ur' ? y : y * Math.PI / 200;
        return fromRad(rad);
      case 'dms':
        var s = 0, sg = 1;
        n.parts.forEach(function (p, i) { var v = ev(p, env); if (i === 0 && v < 0) { sg = -1; v = -v; } s += v / Math.pow(60, i); });
        return sg * s;
      case 'logb':
        var bb = ev(n.b, env), aa = ev(n.a, env);
        if (bb <= 0 || bb === 1 || aa <= 0) throw mth();
        var lg = Math.log(aa) / Math.log(bb);
        return isInt(lg) ? Math.round(lg) : lg;
      case 'fn': return fnF(n.f, n.args.map(function (a2) { return ev(a2, env); }));
      case 'int':
        var lo = ev(n.lo, env), hi = ev(n.hi, env);
        return integ(function (t) { return chk(ev(n.f, withX(env, t))); }, lo, hi);
      case 'der':
        var x0 = ev(n.at, env), h = 1e-3 * Math.max(1, Math.abs(x0));
        var f = function (t) { return chk(ev(n.f, withX(env, t))); };
        var d = (-f(x0 + 2 * h) + 8 * f(x0 + h) - 8 * f(x0 - h) + f(x0 - 2 * h)) / (12 * h);
        var dr = parseFloat(d.toPrecision(11));
        return Math.abs(dr) < 1e-10 ? 0 : dr;
      case 'sum':
        var s1 = ev(n.lo, env), s2 = ev(n.hi, env);
        if (!isInt(s1) || !isInt(s2) || s2 < s1 || s2 - s1 > 1e6) throw mth();
        var tot = 0;
        for (var i = Math.round(s1); i <= Math.round(s2); i++) tot += chk(ev(n.f, withX(env, i)));
        return chk(tot);
    }
    throw syn();
  }
  function evalEd(ed) { return chk(ev(parse(ed.root, false))); }
  function varsIn(L, out, bound) {
    out = out || [];
    L.forEach(function (n) {
      if (typeof n === 'string') { if (/^[A-FXYM]$/.test(n) && !(bound && n === 'X') && out.indexOf(n) < 0) out.push(n); }
      else SLOTS[n.t].forEach(function (s) { varsIn(n[s], out, bound || ((n.t === 'int' || n.t === 'der' || n.t === 'sum') && s === 'a')); });
    });
    return out;
  }

  // ---------------------------------------------------------------- dạng kết quả
  function toFrac(v, maxDen, tol) {
    tol = tol || 1e-12;
    var x = v, h1 = 1, h0 = 0, k1 = 0, k0 = 1;
    for (var i = 0; i < 40; i++) {
      var a = Math.floor(x), h2 = a * h1 + h0, k2 = a * k1 + k0;
      if (k2 > maxDen) break;
      h0 = h1; h1 = h2; k0 = k1; k1 = k2;
      if (Math.abs(v - h1 / k1) <= tol * Math.max(1, Math.abs(v))) return [h1, k1];
      var fr = x - a;
      if (fr < 1e-15) break;
      x = 1 / fr;
    }
    return null;
  }
  function sqf(n) { var k = 1, r = n; for (var p = 2; p * p <= r; p++) { while (r % (p * p) === 0) { r /= p * p; k *= p; } } return [k, r]; }
  function isSqf(n) { return sqf(n)[0] === 1; }
  var EXC = {};
  function exact(v) {
    if (!isFinite(v)) return null;
    var key = String(v);
    if (Object.prototype.hasOwnProperty.call(EXC, key)) return EXC[key];
    var r = exact0(v);
    EXC[key] = r;
    return r;
  }
  function exact0(v) {
    var a = Math.abs(v);
    if (a >= 1e10 || v === 0) return null;
    if (Math.abs(v - Math.round(v)) <= 1e-12 * Math.max(1, a)) return null;
    var f = toFrac(v, 9999);
    if (f && Math.abs(f[0]) < 1e10) return { k: 'frac', n: f[0], d: f[1] };
    var f2 = toFrac(v * v, 9999);
    if (f2 && f2[0] > 0 && f2[0] * f2[1] < 1e9) {
      var q = sqf(f2[0] * f2[1]);
      if (q[1] > 1) { var num = q[0], den = f2[1], g = gcd(num, den); return { k: 'surd', p: 0, q: (v < 0 ? -1 : 1) * num / g, r: q[1], d: den / g }; }
    }
    var fp = toFrac(v / Math.PI, 999);
    if (fp && Math.abs(fp[0]) < 1000) return { k: 'pi', n: fp[0], d: fp[1] };
    for (var r2 = 2; r2 <= 99; r2++) {
      if (!isSqf(r2)) continue;
      var sr = Math.sqrt(r2);
      for (var d = 1; d <= 50; d++) {
        for (var qq = 1; qq <= 50; qq++) {
          for (var sg = -1; sg <= 1; sg += 2) {
            var q2 = sg * qq, p = v * d - q2 * sr, pr = Math.round(p);
            if (pr !== 0 && Math.abs(pr) < 1e6 && Math.abs(p - pr) < 1e-10 * Math.max(1, Math.abs(p))) {
              var g2 = gcd(gcd(pr, q2), d);
              return { k: 'surd', p: pr / g2, q: q2 / g2, r: r2, d: d / g2 };
            }
          }
        }
      }
    }
    return null;
  }
  function frH(n, d) { return '<span class="cz-fr"><span>' + n + '</span><span>' + d + '</span></span>'; }
  function sqH(r) { return '√<span class="cz-ov2">' + r + '</span>'; }
  function exHtml(x, mixed) {
    var neg = '−';
    switch (x.k) {
      case 'frac':
        var n = Math.abs(x.n), sg = x.n < 0 ? neg : '';
        if (mixed && n > x.d) return sg + Math.floor(n / x.d) + '<span class="cz-mx"></span>' + frH(n % x.d, x.d);
        return sg + frH(n, x.d);
      case 'pi':
        var top = (Math.abs(x.n) === 1 ? '' : Math.abs(x.n)) + 'π';
        return (x.n < 0 ? neg : '') + (x.d === 1 ? top : frH(top, x.d));
      case 'surd':
        var sq = (Math.abs(x.q) === 1 ? '' : Math.abs(x.q)) + sqH(x.r);
        if (x.p === 0) return (x.q < 0 ? neg : '') + (x.d === 1 ? sq : frH(sq, x.d));
        var num2 = (x.p < 0 ? neg : '') + Math.abs(x.p) + (x.q < 0 ? neg : '+') + sq;
        return x.d === 1 ? num2 : frH(num2, x.d);
    }
    return '';
  }
  function exTxt(x) {
    switch (x.k) {
      case 'frac': return x.n + '/' + x.d;
      case 'pi': var t = (x.n === 1 ? '' : x.n === -1 ? '-' : x.n) + 'π'; return x.d === 1 ? t : t + '/' + x.d;
      case 'surd':
        var sq = (Math.abs(x.q) === 1 ? '' : Math.abs(x.q)) + '√' + x.r;
        var num = x.p === 0 ? (x.q < 0 ? '-' : '') + sq : x.p + (x.q < 0 ? '-' : '+') + sq;
        return x.d === 1 ? num : (x.p === 0 ? num + '/' + x.d : '(' + num + ')/' + x.d);
    }
    return '';
  }
  function trimZ(s) { return s.indexOf('.') >= 0 && s.indexOf('e') < 0 ? s.replace(/0+$/, '').replace(/\.$/, '') : s; }
  function sciParts(v, n) { var s = v.toExponential(n - 1).split('e'); return [trimZ(s[0]), +s[1]]; }
  function decHtml(v) {
    if (v === 0) return '0';
    var a = Math.abs(v), sp;
    if (S.set.fix >= 0) {
      if (a < 1e10 && a >= 0.5 * Math.pow(10, -S.set.fix)) return v.toFixed(S.set.fix).replace('-', '−');
      sp = sciParts(v, 10);
      return sp[0].replace('-', '−') + '<span class="cz-x10">×10<sup>' + String(sp[1]).replace('-', '−') + '</sup></span>';
    }
    var lo = S.set.norm === 1 ? 1e-2 : 1e-9;
    var s = v.toPrecision(10);
    if (a >= 1e10 || a < lo || s.indexOf('e') >= 0) {
      sp = sciParts(v, 10);
      return sp[0].replace('-', '−') + '<span class="cz-x10">×10<sup>' + String(sp[1]).replace('-', '−') + '</sup></span>';
    }
    return trimZ(s).replace('-', '−');
  }
  function decTxt(v) { var s = parseFloat(v.toPrecision(10)); return String(s).replace(/e\+?/, '×10^'); }
  function dmsHtml(v) {
    var sg = v < 0 ? '−' : '', a = Math.abs(v), d = Math.floor(a), mm = (a - d) * 60, m = Math.floor(mm + 1e-9), s = Math.round((mm - m) * 60 * 100) / 100;
    if (s >= 60) { s -= 60; m++; }
    if (m >= 60) { m -= 60; d++; }
    return sg + d + '°' + m + '′' + s + '″';
  }
  function engHtml(v, k) {
    if (v === 0) return '0';
    var e = 3 * Math.floor(Math.log10(Math.abs(v)) / 3) + 3 * k, mant = v / Math.pow(10, e);
    return trimZ(String(parseFloat(mant.toPrecision(10)))).replace('-', '−') + '<span class="cz-x10">×10<sup>' + String(e).replace('-', '−') + '</sup></span>';
  }
  function numHtml(v, fmt, eng) {
    fmt = fmt || 'auto';
    if (fmt === 'dms') return dmsHtml(v);
    if (fmt === 'eng') return engHtml(v, eng || 0);
    if (fmt !== 'dec') { var x = exact(v); if (x) return exHtml(x, fmt === 'mixed' ? true : fmt === 'improper' ? false : S.set.frac === 'abc'); }
    return decHtml(v);
  }
  function numTxt(v, fmt) { if (fmt !== 'dec') { var x = exact(v); if (x) return exTxt(x); } return decTxt(v); }
  function factorHtml(v) {
    if (!isInt(v) || v < 2 || v >= 1e10) throw mth();
    var n = Math.round(v), out = [];
    for (var p = 2; p * p <= n; p++) { var c = 0; while (n % p === 0) { n /= p; c++; } if (c) out.push(p + (c > 1 ? '<sup>' + c + '</sup>' : '')); }
    if (n > 1) out.push(String(n));
    return out.join('×');
  }
  function clean(v) { return Math.abs(v) < 1e-11 ? 0 : v; }

  // ---------------------------------------------------------------- giải gần đúng
  function bisect(F, a, b, fa) {
    for (var i = 0; i < 200; i++) {
      var m = (a + b) / 2, fm = F(m);
      if (fm === 0 || Math.abs(b - a) < 1e-15 * Math.max(1, Math.abs(m))) return m;
      if (fa * fm < 0) b = m; else { a = m; fa = fm; }
    }
    return (a + b) / 2;
  }
  // findRoot tìm nghiệm số của biểu thức. polyRoots và solveLin bên dưới xử lý đa thức và hệ tuyến tính.
  function findRoot(f, x0) {
    function F(x) { try { var y = f(x); return isFinite(y) ? y : NaN; } catch (e) { return NaN; } }
    var x = x0, y = F(x);
    if (y === 0) return x;
    for (var it = 0; it < 100 && isFinite(y); it++) {
      var h = 1e-7 * Math.max(1, Math.abs(x)), d = (F(x + h) - F(x - h)) / (2 * h);
      if (!isFinite(d) || d === 0) break;
      var nx = x - y / d, ny = F(nx), lam = 1;
      while (!(Math.abs(ny) <= Math.abs(y)) && lam > 1e-4) { lam /= 2; nx = x - lam * y / d; ny = F(nx); }
      if (!isFinite(ny)) break;
      if (ny === 0 || Math.abs(nx - x) <= 1e-15 * Math.max(1, Math.abs(x))) { x = nx; y = ny; break; }
      x = nx; y = ny;
    }
    var sc = Math.max(1, Math.abs(x0));
    if (isFinite(y) && Math.abs(y) < 1e-10 * sc) return x;
    var scales = [0.001, 0.01, 0.1, 1, 10, 100, 1000];
    for (var q = 0; q < scales.length; q++) {
      var st = scales[q] * sc, pa = [x0, F(x0)], pb = [x0, F(x0)];
      for (var k = 1; k <= 120; k++) {
        var tries = [[pa, x0 - k * st], [pb, x0 + k * st]];
        for (var t = 0; t < 2; t++) {
          var prev = tries[t][0], nxt = tries[t][1], fn = F(nxt);
          if (isFinite(prev[1]) && isFinite(fn) && (fn === 0 || prev[1] * fn < 0)) {
            var r = fn === 0 ? nxt : bisect(F, prev[0], nxt, prev[1]);
            if (Math.abs(F(r)) < 1e-6 * (1 + Math.abs(prev[1]) + Math.abs(fn))) return r;
          }
          prev[0] = nxt; prev[1] = fn;
        }
      }
    }
    throw new Err('Can\'t Solve');
  }

  // ---------------------------------------------------------------- đa thức & hệ phương trình
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cdiv(a, b) { var d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
  function csub(a, b) { return [a[0] - b[0], a[1] - b[1]]; }
  function peval(c, z) { var r = [0, 0]; for (var i = 0; i < c.length; i++) { r = cmul(r, z); r[0] += c[i]; } return r; }
  function pevr(c, x) { var r = 0; for (var i = 0; i < c.length; i++) r = r * x + c[i]; return r; }
  function dcoef(c) { var n = c.length - 1, d = []; for (var i = 0; i < n; i++) d.push(c[i] * (n - i)); return d; }
  function deflate(c, r) { var out = [c[0]]; for (var i = 1; i < c.length - 1; i++) out.push(c[i] + out[i - 1] * r); return out; }
  function polish(c, x) {
    var best = x, bv = Math.abs(pevr(c, x));
    var cands = [Math.round(x * 1e6) / 1e6, Math.round(x)], fr = toFrac(x, 1000, 1e-7);
    if (fr) cands.push(fr[0] / fr[1]);
    var f2 = toFrac(x * x, 1000, 1e-7);
    if (f2 && f2[0] > 0) cands.push((x < 0 ? -1 : 1) * Math.sqrt(f2[0] / f2[1]));
    cands.forEach(function (cd) { var v = Math.abs(pevr(c, cd)); if ((v <= bv || v < 1e-13) && Math.abs(cd - x) < 1e-4 * Math.max(1, Math.abs(x))) { best = cd; bv = v; } });
    return clean(best);
  }
  // nghiệm thực (kể cả bội) của đa thức bậc ≤ 4 – tách khoảng bằng nghiệm của đạo hàm
  function realRootsM(c) {
    var n = c.length - 1;
    if (n === 1) return [-c[1] / c[0]];
    var B = 1 + Math.max.apply(null, c.slice(1).map(function (x) { return Math.abs(x / c[0]); }));
    var crit = distinct(realRootsM(dcoef(c)));
    var pts = [-B].concat(crit.filter(function (x) { return x > -B && x < B; })).concat([B]);
    var scale = function (x) { var s = 0, p = 1; for (var i = c.length - 1; i >= 0; i--) { s += Math.abs(c[i]) * p; p *= Math.max(1, Math.abs(x)); } return s; };
    var roots = [];
    var isZero = function (x) { return Math.abs(pevr(c, x)) <= 1e-11 * scale(x); };
    for (var i = 0; i < pts.length - 1; i++) {
      var a = pts[i], b = pts[i + 1], fa = pevr(c, a), fb = pevr(c, b);
      if (i > 0 && isZero(a)) continue;
      if (i < pts.length - 2 && isZero(b)) continue;
      if (fa * fb < 0) roots.push(polish(c, bisect(function (x) { return pevr(c, x); }, a, b, fa)));
    }
    crit.forEach(function (x) {
      if (!isZero(x)) return;
      var m = 1, d = dcoef(c);
      while (d.length > 1 && Math.abs(pevr(d, x)) <= 1e-6 * Math.max(1, scale(x))) { m++; d = dcoef(d); }
      var xr = polish(c, x);
      for (var k = 0; k < m && roots.length < n; k++) roots.push(xr);
    });
    return roots.sort(function (p, q) { return q - p; }).slice(0, n);
  }
  function distinct(arr) { var out = []; arr.slice().sort(function (p, q) { return p - q; }).forEach(function (x) { if (!out.length || Math.abs(x - out[out.length - 1]) > 1e-9 * Math.max(1, Math.abs(x))) out.push(x); }); return out; }
  function dkRoots(c) {
    var n = c.length - 1, A = c.map(function (x) { return x / c[0]; }), R = 1 + Math.max.apply(null, A.slice(1).map(Math.abs)), z = [], i, j;
    for (i = 0; i < n; i++) { var th = 2 * Math.PI * i / n + 0.4; z.push([0.5 * R * Math.cos(th), 0.5 * R * Math.sin(th)]); }
    for (var it = 0; it < 2000; it++) {
      var mx = 0;
      for (i = 0; i < n; i++) {
        var num = peval(A, z[i]), den = [1, 0];
        for (j = 0; j < n; j++) if (j !== i) den = cmul(den, csub(z[i], z[j]));
        if (den[0] === 0 && den[1] === 0) den = [1e-12, 1e-12];
        var dz = cdiv(num, den);
        z[i] = csub(z[i], dz);
        mx = Math.max(mx, Math.hypot(dz[0], dz[1]));
      }
      if (mx < 1e-16) break;
    }
    return z.map(function (r) { return [clean(r[0]), Math.abs(r[1]) < 1e-12 ? 0 : r[1]]; });
  }
  function polyRoots(c) {
    var n = c.length - 1;
    if (c[0] === 0) throw mth();
    if (n === 2) {
      var a = c[0], b = c[1], cc = c[2], D = b * b - 4 * a * cc;
      if (Math.abs(D) < 1e-12 * Math.max(b * b, Math.abs(4 * a * cc))) D = 0;
      if (D < 0) { var re = clean(-b / (2 * a)), im = Math.sqrt(-D) / (2 * Math.abs(a)); return [[re, im], [re, -im]]; }
      var sD = Math.sqrt(D), q = -(b + (b >= 0 ? 1 : -1) * sD) / 2, r1, r2;
      if (q === 0) { r1 = r2 = 0; } else { r1 = q / a; r2 = cc / q; }
      var x1 = (-b + sD) / (2 * a);
      if (Math.abs(r1 - x1) > Math.abs(r2 - x1)) { var t = r1; r1 = r2; r2 = t; }
      return D === 0 ? [[clean(-b / (2 * a)), 0]] : [[clean(r1), 0], [clean(r2), 0]];
    }
    var A = c.map(function (x) { return x / c[0]; });
    var rs = realRootsM(A), rest = A.slice();
    rs.forEach(function (r) { rest = deflate(rest, r); });
    var z = rs.map(function (r) { return [r, 0]; });
    if (rest.length === 3) {
      var qa = rest[0], qb = rest[1], qc = rest[2], qd = qb * qb - 4 * qa * qc;
      if (qd < 0) { var re2 = clean(-qb / (2 * qa)), im2 = Math.sqrt(-qd) / (2 * Math.abs(qa)); z.push([re2, im2], [re2, -im2]); }
      else { var s2 = Math.sqrt(qd); z.push([clean((-qb + s2) / (2 * qa)), 0], [clean((-qb - s2) / (2 * qa)), 0]); }
    } else if (rest.length === 2) z.push([clean(-rest[1] / rest[0]), 0]);
    else if (rest.length === 5) dkRoots(rest).forEach(function (r) { z.push(r); });
    var reals = z.filter(function (r) { return r[1] === 0; }).sort(function (a2, b2) { return b2[0] - a2[0]; });
    var cx = z.filter(function (r) { return r[1] !== 0; }).sort(function (a2, b2) { return b2[0] - a2[0] || b2[1] - a2[1]; });
    return reals.concat(cx);
  }
  function solveLin(M, n) {
    var A = M.map(function (r) { return r.slice(); }), piv = [], row = 0, i, j;
    var scale = Math.max(1e-300, Math.max.apply(null, A.map(function (r) { return Math.max.apply(null, r.slice(0, n).map(Math.abs)); })));
    for (var col = 0; col < n && row < n; col++) {
      var best = row;
      for (i = row + 1; i < n; i++) if (Math.abs(A[i][col]) > Math.abs(A[best][col])) best = i;
      if (Math.abs(A[best][col]) < 1e-11 * scale) continue;
      var t = A[row]; A[row] = A[best]; A[best] = t;
      var pv = A[row][col];
      for (j = 0; j <= n; j++) A[row][j] /= pv;
      for (i = 0; i < n; i++) if (i !== row) { var f = A[i][col]; if (f) for (j = 0; j <= n; j++) A[i][j] -= f * A[row][j]; }
      piv.push(col); row++;
    }
    for (i = row; i < n; i++) if (Math.abs(A[i][n]) > 1e-9 * Math.max(1, scale)) return { none: true };
    if (row < n) return { inf: true };
    var x = [];
    for (i = 0; i < n; i++) x[piv[i]] = clean(A[i][n]);
    return { x: x };
  }
  function cxHtml(z) {
    if (!z[1]) return numHtml(z[0]);
    var im = Math.abs(z[1]), imH = Math.abs(im - 1) < 1e-12 ? '' : numHtml(im);
    return (z[0] ? numHtml(z[0]) + (z[1] < 0 ? ' − ' : ' + ') : (z[1] < 0 ? '−' : '')) + imH + '<i>i</i>';
  }

  // ---------------------------------------------------------------- chế độ TÍNH TOÁN
  function showErr(e) {
    if (!(e instanceof Err)) { if (window.console) console.warn(e); e = mth(); }
    S.err = e.m;
  }
  function prep(chain) {
    if (!S.shown) return;
    S.shown = false;
    S.ed = newEd();
    if (chain) ins(S.ed, 'Ans');
  }
  function snapshot() { S.undo.push(cloneL(S.ed.root)); if (S.undo.length > 30) S.undo.shift(); }
  function setRes(v, extra) {
    v = chk(v);
    S.ans = v;
    S.res = { v: v, fmt: JSON.stringify(S.ed.root).indexOf('"°"') >= 0 ? 'dms' : 'auto', eng: 0 };
    if (extra) for (var k in extra) S.res[k] = extra[k];
    S.shown = true;
    S.hist.push({ root: cloneL(S.ed.root), res: JSON.parse(JSON.stringify(S.res)) });
    if (S.hist.length > 30) S.hist.shift();
    S.hpos = S.hist.length - 1;
    save();
  }
  function doEq() {
    var ed = S.ed;
    if (!ed.root.length) return false;
    try {
      var ast = parse(ed.root, true);
      POL = null;
      if (ast.k === 'eq') {
        if (ast.a.k !== 'var') throw syn();
        var v = ev(ast.b);
        S.vars[ast.a.v] = chk(v);
        setRes(v);
      } else {
        var r = ev(ast);
        setRes(r, POL ? { lines: POL } : null);
      }
      return true;
    } catch (e) { showErr(e); return false; }
  }
  function calcCmd() {
    var ed = S.ed;
    if (!ed.root.length) return;
    var ast;
    try { ast = parse(ed.root, true); } catch (e) { showErr(e); return; }
    var lhs = ast.k === 'eq' && ast.a.k === 'var' ? ast.a.v : null;
    var vs = varsIn(ed.root).filter(function (v) { return v !== lhs; });
    if (!vs.length) { doEq(); return; }
    S.shown = false;
    S.scr = { t: 'prompt', title: 'CALC', items: vs.map(function (v) { return { lab: vn(v) + '=', def: S.vars[v] }; }), i: 0, ed: newEd(), vals: [],
      done: function (vals) { vs.forEach(function (v, i) { S.vars[v] = vals[i]; }); doEq(); } };
  }
  function solveCmd() {
    var root = S.ed.root;
    if (!root.length) return;
    var ast;
    try { ast = parse(root, true); } catch (e) { showErr(e); return; }
    var vs = varsIn(root), sv = vs.indexOf('X') >= 0 ? 'X' : vs[0];
    if (!sv) { showErr(new Err('Variable ERROR')); return; }
    var others = vs.filter(function (v) { return v !== sv; });
    var items = others.map(function (v) { return { lab: vn(v) + '=', def: S.vars[v] }; }).concat([{ lab: vn(sv) + '=', def: S.vars[sv], note: 'Nhập giá trị bắt đầu cho ' + vn(sv) }]);
    S.shown = false;
    S.scr = { t: 'prompt', title: 'SOLVE · giải theo ' + vn(sv), items: items, i: 0, ed: newEd(), vals: [],
      done: function (vals) {
        others.forEach(function (v, i) { S.vars[v] = vals[i]; });
        var f = function (x) { var env = {}; env[sv] = x; return ast.k === 'eq' ? ev(ast.a, env) - ev(ast.b, env) : ev(ast, env); };
        try {
          var x = findRoot(f, vals[vals.length - 1]), rr;
          try { rr = clean(f(x)); } catch (e2) { rr = 0; }
          S.vars[sv] = x;
          S.ans = x;
          S.res = { v: x, fmt: 'auto', solve: true, lines: [[vn(sv) + '=', x], ['L−R=', rr]] };
          S.shown = true;
          save();
        } catch (e) { showErr(e); }
      } };
  }
  function histGo(dir) {
    if (!S.hist.length) return;
    var p = S.hpos + (dir === 'up' ? -1 : 1);
    if (!S.shown && dir === 'up') p = Math.min(S.hpos, S.hist.length) - 1;
    if (p < 0 || p >= S.hist.length) return;
    S.hpos = p;
    var h = S.hist[p];
    S.ed = newEd();
    S.ed.root.push.apply(S.ed.root, cloneL(h.root));
    S.ed.cur.i = S.ed.root.length;
    S.res = JSON.parse(JSON.stringify(h.res));
    S.shown = true;
  }
  function calcKey(a) {
    var ed = S.ed, r = S.res;
    switch (a) {
      case 'eq': if (S.shown && r && r.solve) { solveCmd(); return; } doEq(); return;
      case 'ac': S.ed = newEd(); S.shown = false; S.res = null; S.hpos = S.hist.length; return;
      case 'left': case 'right':
        if (S.shown) { S.shown = false; ed.cur = { list: ed.root, i: a === 'left' ? ed.root.length : 0 }; return; }
        (a === 'left' ? left : right)(ed); return;
      case 'up': case 'down': if (!S.shown && vert(ed, a)) return; histGo(a); return;
      case 'del': if (S.shown) { S.shown = false; ed.cur = { list: ed.root, i: ed.root.length }; } snapshot(); del(ed); return;
      case 'undo': if (S.undo.length) { S.ed = newEd(); S.ed.root.push.apply(S.ed.root, S.undo.pop()); S.ed.cur.i = S.ed.root.length; S.shown = false; } return;
      case 'calc': calcCmd(); return;
      case 'solve': solveCmd(); return;
      case 'sto': if (!S.shown && !doEq()) return; if (S.shown) S.sto = true; return;
      case 'rcl': S.scr = { t: 'rcl' }; return;
      case 'sd':
        if (!S.shown) { if (doEq() && S.res && !S.res.lines) S.res.fmt = exact(S.res.v) ? 'dec' : 'auto'; return; }
        if (r && !r.lines && !r.factor) r.fmt = r.fmt === 'dec' ? 'auto' : exact(r.v) ? 'dec' : 'auto';
        return;
      case 'mixsd':
        if (S.shown && r && !r.lines) { var x = exact(r.v); if (x && x.k === 'frac') r.fmt = (r.fmt === 'mixed' || (r.fmt === 'auto' && S.set.frac === 'abc')) ? 'improper' : 'mixed'; }
        return;
      case 'eng': case 'engl':
        if (!S.shown) { if (!doEq()) return; }
        if (S.res && !S.res.lines) { if (S.res.fmt !== 'eng') { S.res.fmt = 'eng'; S.res.eng = 0; } else S.res.eng += a === 'eng' ? -1 : 1; }
        return;
      case 'dms':
        if (S.shown && r && !r.lines) { r.fmt = r.fmt === 'dms' ? 'auto' : 'dms'; return; }
        a = 't:°'; break;
      case 'fact':
        if (!S.shown && !doEq()) return;
        if (S.res && !S.res.lines) { try { factorHtml(S.res.v); S.res.factor = !S.res.factor; } catch (e) { showErr(e); } }
        return;
      case 'mplus': case 'mminus':
        if (!S.shown && !doEq()) return;
        if (S.res) { S.vars.M = chk(S.vars.M + (a === 'mplus' ? 1 : -1) * S.res.v); save(); }
        return;
      case 'reset': S.scr = { t: 'reset' }; return;
      case 'optn': S.scr = { t: 'optn' }; return;
    }
    if (isEditAct(a)) {
      prep(/^[op]:/.test(a) || a === 'T:frac');
      snapshot();
      editAct(S.ed, a);
    }
  }
  function drawCalc() {
    var ed = S.ed, r = S.res, out = '';
    if (S.shown && r) {
      if (r.factor) out = factorHtml(r.v);
      else if (r.lines) out = r.lines.map(function (l) { return '<div class="cz-ln"><span>' + l[0] + '</span><b>' + numHtml(l[1]) + '</b></div>'; }).join('');
      else out = numHtml(r.v, r.fmt, r.eng);
    }
    return '<div class="cz-in" data-scroll="1">' + rl(ed.root, ed, !S.shown) + '</div><div class="cz-out' + (r && r.lines && S.shown ? ' cz-lines' : '') + '">' + out + '</div>';
  }

  // ---------------------------------------------------------------- lưới nhập hệ số (dùng chung)
  function gridKey(G, a, solve, back) {
    var n = G.vals.length;
    if (a === 'dms') a = 't:°';
    if (a === 'eq') {
      if (G.ed) {
        try { G.vals[G.ci] = evalEd(G.ed); } catch (e) { showErr(e); return; }
        G.ed = null; G.ci = (G.ci + 1) % n; return;
      }
      try { solve(); } catch (e) { showErr(e); }
      return;
    }
    if (a === 'ac') { G.ed = null; return; }
    if (a === 'optn') { back(); return; }
    if (a === 'left' || a === 'right') {
      if (G.ed) { (a === 'left' ? left : right)(G.ed); return; }
      G.ci = (G.ci + (a === 'left' ? -1 : 1) + n) % n; return;
    }
    if (a === 'up' || a === 'down') {
      if (G.ed) { try { G.vals[G.ci] = evalEd(G.ed); } catch (e) { showErr(e); return; } G.ed = null; }
      var c = G.ci + (a === 'up' ? -G.cols : G.cols);
      if (c >= 0 && c < n) G.ci = c;
      return;
    }
    if (a === 'del') { if (G.ed) del(G.ed); else G.vals[G.ci] = 0; return; }
    if (isEditAct(a)) { if (!G.ed) G.ed = newEd(); editAct(G.ed, a); }
  }
  function cellTxt(v) {
    if (v === 0) return '0';
    var x = exact(v);
    if (x && x.k === 'frac' && (String(x.n) + x.d).length <= 7) return x.n + '/' + x.d;
    var s = v.toPrecision(6);
    return s.indexOf('e') >= 0 ? trimZ(v.toExponential(3)) : trimZ(s);
  }
  function gridHtml(G, heads, rowLab) {
    var rows = G.vals.length / G.cols, h = '<table class="cz-g"><tr><th></th>' + heads.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr>';
    for (var r = 0; r < rows; r++) {
      h += '<tr><th>' + (rowLab ? rowLab(r) : r + 1) + '</th>';
      for (var c = 0; c < G.cols; c++) { var i = r * G.cols + c; h += '<td' + (i === G.ci ? ' class="on"' : '') + '>' + esc(cellTxt(G.vals[i])) + '</td>'; }
      h += '</tr>';
    }
    h += '</table><div class="cz-edl">' + (G.ed ? rl(G.ed.root, G.ed, true) : '<span class="cz-full">' + numHtml(G.vals[G.ci]) + '</span>') + '</div>';
    return h;
  }
  function linesHtml(lines) { return '<div class="cz-res" data-keep="1">' + lines.map(function (l) { return '<div class="cz-ln"><span>' + l[0] + '</span><b>' + l[1] + '</b></div>'; }).join('') + '</div>'; }
  function listHtml(title, items, sel) {
    return '<div class="cz-ttl">' + title + '</div><div class="cz-list">' + items.map(function (x, i) { return '<div' + (i === sel ? ' class="on"' : '') + '>' + x + '</div>'; }).join('') + '</div>';
  }
  function digit(a) { var m = /^t:([0-9])$/.exec(a); return m ? +m[1] : null; }
  function resultKey(m, a, back) {
    if (a === 'ac' || a === 'eq' || a === 'optn') { back(); return; }
    if (a === 'up' || a === 'down') { m.scroll = Math.max(0, (m.scroll || 0) + (a === 'up' ? -30 : 30)); }
  }

  // ---------------------------------------------------------------- chế độ PHƯƠNG TRÌNH / HỆ
  var LET = ['a', 'b', 'c', 'd', 'e'], XV = ['<i>x</i>', '<i>y</i>', '<i>z</i>', '<i>t</i>'], SUBS = ['₁', '₂', '₃', '₄'];
  function polyForm(n, rel) {
    var s = '';
    for (var i = 0; i <= n; i++) { var p = n - i; s += (i ? '+' : '') + LET[i] + (p ? '<i>x</i>' + (p > 1 ? '<sup>' + p + '</sup>' : '') : ''); }
    return s + (rel || '=0');
  }
  var EQ = {
    init: function () { S.m = { view: 'k' }; },
    key: function (a) {
      var m = S.m, d = digit(a);
      if (m.view === 'k') { if (d === 1 || d === 2) { m.kind = d === 1 ? 'sys' : 'poly'; m.view = 'n'; } return; }
      if (m.view === 'n') {
        if (a === 'ac' || a === 'optn') { m.view = 'k'; return; }
        if (d >= 2 && d <= 4) {
          m.n = d; m.view = 'grid';
          var cols = m.kind === 'sys' ? d + 1 : d + 1, rows = m.kind === 'sys' ? d : 1;
          m.G = { vals: new Array(cols * rows).fill(0), cols: cols, ci: 0, ed: null };
        }
        return;
      }
      if (m.view === 'res') { resultKey(m, a, function () { m.view = 'grid'; m.scroll = 0; }); return; }
      gridKey(m.G, a, EQ.solve, function () { m.view = 'k'; });
    },
    solve: function () {
      var m = S.m, n = m.n, G = m.G, lines;
      if (m.kind === 'sys') {
        var M = [];
        for (var i = 0; i < n; i++) M.push(G.vals.slice(i * (n + 1), (i + 1) * (n + 1)));
        var r = solveLin(M, n);
        if (r.none) lines = [['', 'Vô nghiệm']];
        else if (r.inf) lines = [['', 'Vô số nghiệm']];
        else lines = r.x.map(function (v, k) { return [XV[k] + '=', numHtml(v)]; });
      } else {
        var c = G.vals.slice(), roots = polyRoots(c);
        lines = roots.length === 1 ? [['<i>x</i>=', cxHtml(roots[0])]] : roots.map(function (z, k) { return ['<i>x</i><sub>' + (k + 1) + '</sub>=', cxHtml(z)]; });
        if (n === 2) {
          var xv = clean(-c[1] / (2 * c[0])), yv = clean(c[2] - c[1] * c[1] / (4 * c[0]));
          lines.push(['Đỉnh: <i>x</i>=', numHtml(xv)]);
          lines.push([(c[0] > 0 ? 'GTNN' : 'GTLN') + ' <i>y</i>=', numHtml(yv)]);
        }
      }
      m.lines = lines; m.view = 'res'; m.scroll = 0;
    },
    draw: function () {
      var m = S.m;
      if (m.view === 'k') return listHtml('Phương trình / Hệ', ['1: Hệ phương trình bậc nhất', '2: Phương trình đa thức']);
      if (m.view === 'n') return m.kind === 'sys' ? listHtml('Số ẩn?', ['2: 2 ẩn (<i>x</i>, <i>y</i>)', '3: 3 ẩn (<i>x</i>, <i>y</i>, <i>z</i>)', '4: 4 ẩn']) : listHtml('Bậc?', ['2: ' + polyForm(2), '3: ' + polyForm(3), '4: ' + polyForm(4)]);
      if (m.view === 'res') return linesHtml(m.lines);
      var form = m.kind === 'sys' ? XV.slice(0, m.n).map(function (x, i) { return LET[i] + SUBS[0] + x; }).join('+') + '=' + LET[m.n] + SUBS[0] : polyForm(m.n);
      return '<div class="cz-form">' + form + '</div>' + gridHtml(m.G, LET.slice(0, m.G.cols));
    }
  };

  // ---------------------------------------------------------------- chế độ BẤT PHƯƠNG TRÌNH
  var REL = ['>0', '<0', '≥0', '≤0'];
  var IQ = {
    init: function () { S.m = { view: 'n' }; },
    key: function (a) {
      var m = S.m, d = digit(a);
      if (m.view === 'n') { if (d >= 2 && d <= 4) { m.n = d; m.view = 'type'; } return; }
      if (m.view === 'type') {
        if (a === 'ac' || a === 'optn') { m.view = 'n'; return; }
        if (d >= 1 && d <= 4) { m.type = d - 1; m.view = 'grid'; m.G = { vals: new Array(m.n + 1).fill(0), cols: m.n + 1, ci: 0, ed: null }; }
        return;
      }
      if (m.view === 'res') { resultKey(m, a, function () { m.view = 'grid'; }); return; }
      gridKey(m.G, a, IQ.solve, function () { m.view = 'n'; });
    },
    solve: function () {
      var m = S.m, c = m.G.vals.slice();
      if (c[0] === 0) throw mth();
      var rr = polyRoots(c).filter(function (z) { return z[1] === 0; }).map(function (z) { return z[0]; }).sort(function (x, y) { return x - y; });
      var roots = [];
      rr.forEach(function (x) { if (!roots.length || Math.abs(x - roots[roots.length - 1]) > 1e-7 * Math.max(1, Math.abs(x))) roots.push(x); });
      var t = m.type, ok = function (v) { return t === 0 ? v > 0 : t === 1 ? v < 0 : t === 2 ? v >= 0 : v <= 0; };
      var k = roots.length, els = [];
      for (var i = 0; i <= k; i++) {
        var probe = k === 0 ? 0 : i === 0 ? roots[0] - 1 : i === k ? roots[k - 1] + 1 : (roots[i - 1] + roots[i]) / 2;
        var pv = pevr(c, probe);
        els.push({ type: 'I', i: i, ok: ok(Math.abs(pv) < 1e-14 ? 0 : pv) });
        if (i < k) els.push({ type: 'R', i: i, ok: t >= 2 });
      }
      var segs = [], cur = null;
      els.forEach(function (e) { if (e.ok) { if (!cur) cur = { first: e, last: e }; else cur.last = e; } else if (cur) { segs.push(cur); cur = null; } });
      if (cur) segs.push(cur);
      var N = function (v) { return numHtml(v); };
      var lines;
      if (!segs.length) lines = [['', 'Vô nghiệm']];
      else if (segs.length === 1 && segs[0].first.type === 'I' && segs[0].first.i === 0 && segs[0].last.type === 'I' && segs[0].last.i === k) lines = [['', 'Mọi số thực']];
      else {
        var parts = segs.map(function (sg) {
          if (sg.first === sg.last && sg.first.type === 'R') return '<i>x</i>=' + N(roots[sg.first.i]);
          var lo = sg.first.type === 'I' ? (sg.first.i === 0 ? null : [roots[sg.first.i - 1], '<']) : [roots[sg.first.i], '≤'];
          var hi = sg.last.type === 'I' ? (sg.last.i === k ? null : [roots[sg.last.i], '<']) : [roots[sg.last.i], '≤'];
          return (lo ? N(lo[0]) + lo[1] : '') + '<i>x</i>' + (hi ? hi[1] + N(hi[0]) : '');
        });
        if (segs.length === 2 && t <= 1 && k === 1 && parts.length === 2 && segs[0].first.i === 0 && segs[1].last.i === k) parts = ['<i>x</i>≠' + N(roots[0])];
        lines = parts.map(function (p) { return ['', p]; });
      }
      m.lines = lines; m.view = 'res'; m.scroll = 0;
    },
    draw: function () {
      var m = S.m;
      if (m.view === 'n') return listHtml('Bất phương trình · Bậc?', ['2: ' + polyForm(2, ''), '3: ' + polyForm(3, ''), '4: ' + polyForm(4, '')]);
      if (m.view === 'type') return listHtml('Chọn dạng', REL.map(function (r, i) { return (i + 1) + ': ' + polyForm(m.n, r); }));
      if (m.view === 'res') return '<div class="cz-form">' + polyForm(m.n, REL[m.type]) + '</div>' + linesHtml(m.lines);
      return '<div class="cz-form">' + polyForm(m.n, REL[m.type]) + '</div>' + gridHtml(m.G, LET.slice(0, m.n + 1));
    }
  };

  // ---------------------------------------------------------------- chế độ TỈ LỆ
  var RA = {
    init: function () { S.m = { view: 'type' }; },
    key: function (a) {
      var m = S.m, d = digit(a);
      if (m.view === 'type') { if (d === 1 || d === 2) { m.type = d; m.view = 'grid'; m.G = { vals: [0, 0, 0], cols: 3, ci: 0, ed: null }; } return; }
      if (m.view === 'res') { resultKey(m, a, function () { m.view = 'grid'; }); return; }
      gridKey(m.G, a, RA.solve, function () { m.view = 'type'; });
    },
    solve: function () {
      var m = S.m, v = m.G.vals, x;
      if (m.type === 1) { if (v[1] === 0) throw mth(); x = v[0] * v[2] / v[1]; }
      else { if (v[0] === 0) throw mth(); x = v[1] * v[2] / v[0]; }
      S.vars.X = x; save();
      m.lines = [['<i>X</i>=', numHtml(x)]]; m.view = 'res';
    },
    draw: function () {
      var m = S.m;
      if (m.view === 'type') return listHtml('Tỉ lệ', ['1: A : B = X : D', '2: A : B = C : X']);
      var form = m.type === 1 ? 'A : B = <i>X</i> : D' : 'A : B = C : <i>X</i>';
      if (m.view === 'res') return '<div class="cz-form">' + form + '</div>' + linesHtml(m.lines);
      return '<div class="cz-form">' + form + '</div>' + gridHtml(m.G, m.type === 1 ? ['A', 'B', 'D'] : ['A', 'B', 'C']);
    }
  };

  // ---------------------------------------------------------------- chế độ BẢNG GIÁ TRỊ
  var TB = {
    init: function () { S.m = { view: 'f', f: newEd(), g: newEd(), start: 1, end: 5, step: 1 }; },
    key: function (a) {
      var m = S.m;
      if (m.view === 'res') {
        if (a === 'ac' || a === 'optn') { m.view = 'f'; return; }
        if (a === 'up') m.sel = Math.max(0, m.sel - 1);
        if (a === 'down') m.sel = Math.min(m.rows.length - 1, m.sel + 1);
        return;
      }
      var ed = m.view === 'f' ? m.f : m.g;
      if (a === 'eq') {
        if (m.view === 'f') {
          if (!m.f.root.length) return;
          try { parse(m.f.root, false); } catch (e) { showErr(e); return; }
          m.view = 'g'; return;
        }
        if (m.g.root.length) { try { parse(m.g.root, false); } catch (e) { showErr(e); return; } }
        S.scr = { t: 'prompt', title: 'Bảng giá trị', items: [{ lab: 'Bắt đầu=', def: m.start }, { lab: 'Kết thúc=', def: m.end }, { lab: 'Bước=', def: m.step }], i: 0, ed: newEd(), vals: [],
          done: function (v) { m.start = v[0]; m.end = v[1]; m.step = v[2]; try { TB.build(); } catch (e) { showErr(e); } } };
        return;
      }
      if (a === 'ac') { if (ed.root.length) { if (m.view === 'f') m.f = newEd(); else m.g = newEd(); } else if (m.view === 'g') m.view = 'f'; return; }
      if (a === 'up' && m.view === 'g' && !vert(ed, 'up')) { m.view = 'f'; return; }
      if (a === 'down' && m.view === 'f' && !vert(ed, 'down')) { m.view = 'g'; return; }
      if (a === 'optn') { S.scr = { t: 'optn' }; return; }
      if (a === 'left' || a === 'right') { (a === 'left' ? left : right)(ed); return; }
      if (a === 'up' || a === 'down') { vert(ed, a); return; }
      if (a === 'del') { del(ed); return; }
      if (a === 'dms') a = 't:°';
      if (isEditAct(a)) editAct(ed, a);
    },
    build: function () {
      var m = S.m, useG = m.g.root.length > 0, max = useG ? 30 : 45;
      if (!(m.step > 0) || m.end < m.start) throw new Err('Range ERROR');
      var n = Math.floor((m.end - m.start) / m.step + 1e-9) + 1;
      if (n > max) throw new Err('Range ERROR');
      var fa = parse(m.f.root, false), ga = useG ? parse(m.g.root, false) : null, rows = [];
      for (var i = 0; i < n; i++) {
        var x = clean(m.start + i * m.step), fx, gx;
        try { fx = chk(ev(fa, { X: x })); } catch (e) { fx = null; }
        if (ga) { try { gx = chk(ev(ga, { X: x })); } catch (e) { gx = null; } }
        rows.push([x, fx, gx]);
      }
      m.rows = rows; m.useG = useG; m.sel = 0; m.view = 'res';
    },
    draw: function () {
      var m = S.m;
      if (m.view === 'res') {
        var h = '<table class="cz-g cz-tb"><tr><th></th><th><i>x</i></th><th><i>f</i>(<i>x</i>)</th>' + (m.useG ? '<th><i>g</i>(<i>x</i>)</th>' : '') + '</tr>';
        m.rows.forEach(function (r, i) {
          h += '<tr' + (i === m.sel ? ' class="on"' : '') + '><th>' + (i + 1) + '</th><td>' + esc(cellTxt(r[0])) + '</td><td>' + (r[1] === null ? 'ERROR' : esc(cellTxt(r[1]))) + '</td>' + (m.useG ? '<td>' + (r[2] === null ? 'ERROR' : esc(cellTxt(r[2]))) + '</td>' : '') + '</tr>';
        });
        var s = m.rows[m.sel];
        return '<div class="cz-tbw" data-sel="' + m.sel + '">' + h + '</table></div><div class="cz-edl"><span class="cz-full">' + (s[1] === null ? 'ERROR' : numHtml(s[1])) + '</span></div>';
      }
      return '<div class="cz-fl' + (m.view === 'f' ? ' on' : '') + '"><span><i>f</i>(<i>x</i>)=</span>' + rl(m.f.root, m.f, m.view === 'f') + '</div>' +
        '<div class="cz-fl' + (m.view === 'g' ? ' on' : '') + '"><span><i>g</i>(<i>x</i>)=</span>' + rl(m.g.root, m.g, m.view === 'g') + (m.view === 'g' && !m.g.root.length ? '<small> (bỏ trống nếu không dùng)</small>' : '') + '</div>';
    }
  };

  // ---------------------------------------------------------------- chế độ THỐNG KÊ
  var ST = {
    init: function () { S.m = { view: 'type' }; },
    key: function (a) {
      var m = S.m, d = digit(a);
      if (m.view === 'type') { if (d === 1 || d === 2) { m.two = d === 2; m.rows = []; m.r = 0; m.c = 0; m.ed = null; m.view = 'grid'; } return; }
      if (m.view === 'res') { resultKey(m, a, function () { m.view = 'grid'; }); return; }
      var cols = m.two ? 2 : 1;
      var commit = function () {
        if (!m.ed) return true;
        var v;
        try { v = evalEd(m.ed); } catch (e) { showErr(e); return false; }
        while (m.rows.length <= m.r) m.rows.push(m.two ? [0, 0] : [0]);
        m.rows[m.r][m.c] = v; m.ed = null; return true;
      };
      if (a === 'eq') {
        if (m.ed) { if (!commit()) return; if (m.r < 39) m.r++; return; }
        try { ST.calc(); } catch (e) { showErr(e); }
        return;
      }
      if (a === 'optn') { if (!commit()) return; try { ST.calc(); } catch (e) { showErr(e); } return; }
      if (a === 'ac') { if (m.ed) m.ed = null; else if (!m.rows.length) m.view = 'type'; return; }
      if (a === 'up' || a === 'down') { if (!commit()) return; m.r = Math.max(0, Math.min(Math.min(m.rows.length, 39), m.r + (a === 'up' ? -1 : 1))); return; }
      if (a === 'left' || a === 'right') { if (m.ed) { (a === 'left' ? left : right)(m.ed); return; } m.c = (m.c + 1) % cols; return; }
      if (a === 'del') { if (m.ed) { del(m.ed); return; } if (m.r < m.rows.length) { m.rows.splice(m.r, 1); m.r = Math.min(m.r, m.rows.length); } return; }
      if (a === 'dms') a = 't:°';
      if (isEditAct(a)) { if (!m.ed) m.ed = newEd(); editAct(m.ed, a); }
    },
    calc: function () {
      var m = S.m, xs = m.rows.map(function (r) { return r[0]; }), n = xs.length;
      if (!n) throw mth();
      var sum = function (f) { return m.rows.reduce(function (s, r) { return s + f(r); }, 0); };
      var Sx = sum(function (r) { return r[0]; }), Sx2 = sum(function (r) { return r[0] * r[0]; }), mx = Sx / n;
      var vx = Math.max(0, Sx2 / n - mx * mx);
      var L = [['<i>x̄</i>=', mx], ['Σ<i>x</i>=', Sx], ['Σ<i>x</i>²=', Sx2], ['σ²<i>x</i>=', vx], ['σ<i>x</i>=', Math.sqrt(vx)]];
      if (n > 1) { var s2 = vx * n / (n - 1); L.push(['s²<i>x</i>=', s2], ['s<i>x</i>=', Math.sqrt(s2)]); }
      L.push(['<i>n</i>=', n]);
      if (!m.two) {
        var srt = xs.slice().sort(function (a2, b2) { return a2 - b2; });
        var med = function (arr) { var k = arr.length; return k % 2 ? arr[(k - 1) / 2] : (arr[k / 2 - 1] + arr[k / 2]) / 2; };
        var lower = srt.slice(0, Math.floor(n / 2)), upper = srt.slice(Math.ceil(n / 2));
        L.push(['min(<i>x</i>)=', srt[0]]);
        if (n > 1) L.push(['Q₁=', med(lower)]);
        L.push(['Med=', med(srt)]);
        if (n > 1) L.push(['Q₃=', med(upper)]);
        L.push(['max(<i>x</i>)=', srt[n - 1]]);
      } else {
        var Sy = sum(function (r) { return r[1]; }), Sy2 = sum(function (r) { return r[1] * r[1]; }), Sxy = sum(function (r) { return r[0] * r[1]; }), my = Sy / n;
        var vy = Math.max(0, Sy2 / n - my * my), cov = Sxy / n - mx * my;
        L.push(['<i>ȳ</i>=', my], ['Σ<i>y</i>=', Sy], ['Σ<i>y</i>²=', Sy2], ['σ<i>y</i>=', Math.sqrt(vy)], ['Σ<i>xy</i>=', Sxy]);
        if (vx > 0) {
          var b = cov / vx, a = my - b * mx;
          L.push(['<i>a</i>=', a], ['<i>b</i>=', b]);
          if (vy > 0) L.push(['<i>r</i>=', cov / Math.sqrt(vx * vy)]);
        }
      }
      m.lines = L.map(function (l) { return [l[0], numHtml(clean(l[1]))]; });
      m.view = 'res'; m.scroll = 0;
    },
    draw: function () {
      var m = S.m;
      if (m.view === 'type') return listHtml('Thống kê', ['1: 1-Biến (<i>x</i>)', '2: <i>y</i>=<i>a</i>+<i>bx</i>']);
      if (m.view === 'res') return '<div class="cz-form">' + (m.two ? '<i>y</i>=<i>a</i>+<i>bx</i>' : '1-Biến') + '</div>' + linesHtml(m.lines);
      var h = '<div class="cz-tbw" data-sel="' + m.r + '"><table class="cz-g cz-tb"><tr><th></th><th><i>x</i></th>' + (m.two ? '<th><i>y</i></th>' : '') + '</tr>';
      var nrows = Math.min(40, m.rows.length + 1);
      for (var i = 0; i < nrows; i++) {
        var r = m.rows[i];
        h += '<tr><th>' + (i + 1) + '</th>';
        for (var c = 0; c < (m.two ? 2 : 1); c++) h += '<td' + (i === m.r && c === m.c ? ' class="on"' : '') + '>' + (r ? esc(cellTxt(r[c])) : '') + '</td>';
        h += '</tr>';
      }
      return h + '</table></div><div class="cz-edl">' + (m.ed ? rl(m.ed.root, m.ed, true) : '<span class="cz-hint">= hoặc OPTN: xem kết quả</span>') + '</div>';
    }
  };

  // Mỗi chế độ khai báo ba thao tác. init tạo trạng thái ban đầu, key xử lý phím, draw vẽ màn hình.
  var MODES = {
    calc: { name: 'Tính toán', ico: '1+2', init: function () { S.ed = newEd(); S.shown = false; S.res = null; }, key: calcKey, draw: drawCalc },
    stat: { name: 'Thống kê', ico: '<i>x̄</i>', init: ST.init, key: ST.key, draw: ST.draw },
    table: { name: 'Bảng giá trị', ico: '<i>f</i>(<i>x</i>)', init: TB.init, key: TB.key, draw: TB.draw },
    eqn: { name: 'Phương trình', ico: '<i>x</i>=', init: EQ.init, key: EQ.key, draw: EQ.draw },
    ineq: { name: 'Bất phương trình', ico: '<i>x</i>&gt;', init: IQ.init, key: IQ.key, draw: IQ.draw },
    ratio: { name: 'Tỉ lệ', ico: 'A:B', init: RA.init, key: RA.key, draw: RA.draw }
  };
  var MODE_ORDER = ['calc', 'stat', 'table', 'eqn', 'ineq', 'ratio'];
  function enterMode(k) { S.mode = k; S.scr = null; S.err = null; MODES[k].init(); }

  // ---------------------------------------------------------------- màn hình phụ
  var OPTN = [['sinh', 'f:sinh('], ['cosh', 'f:cosh('], ['tanh', 'f:tanh('], ['sinh⁻¹', 'f:asinh('], ['cosh⁻¹', 'f:acosh('], ['tanh⁻¹', 'f:atanh('], ['° (độ)', 't:u°'], ['ʳ (radian)', 't:ur'], ['ᵍ (grad)', 't:ug']];
  var ANG = { deg: 'Độ (D)', rad: 'Radian (R)', gra: 'Grad (G)' };
  function scrKey(a) {
    var sc = S.scr, d = digit(a);
    switch (sc.t) {
      case 'menu':
        if (d >= 1 && d <= 6) { enterMode(MODE_ORDER[d - 1]); return; }
        if (a === 'left') sc.sel = (sc.sel + 5) % 6;
        else if (a === 'right') sc.sel = (sc.sel + 1) % 6;
        else if (a === 'up' || a === 'down') sc.sel = (sc.sel + 3) % 6;
        else if (a === 'eq') enterMode(MODE_ORDER[sc.sel]);
        else if (a === 'ac') S.scr = null;
        return;
      case 'setup':
        if (d === 1) S.scr = { t: 'ang' };
        else if (d === 2) S.scr = { t: 'num' };
        else if (d === 3) S.scr = { t: 'fr' };
        else if (d === 4) S.scr = { t: 'reset' };
        else if (a === 'ac') S.scr = null;
        return;
      case 'ang': if (d >= 1 && d <= 3) { S.set.ang = ['deg', 'rad', 'gra'][d - 1]; save(); S.scr = null; } else if (a === 'ac') S.scr = { t: 'setup' }; return;
      case 'num': if (d === 1) S.scr = { t: 'fix' }; else if (d === 2) S.scr = { t: 'norm' }; else if (a === 'ac') S.scr = { t: 'setup' }; return;
      case 'fix': if (d !== null) { S.set.fix = d; save(); S.scr = null; } else if (a === 'ac') S.scr = { t: 'num' }; return;
      case 'norm': if (d === 1 || d === 2) { S.set.norm = d; S.set.fix = -1; save(); S.scr = null; } else if (a === 'ac') S.scr = { t: 'num' }; return;
      case 'fr': if (d === 1 || d === 2) { S.set.frac = d === 1 ? 'abc' : 'dc'; save(); S.scr = null; } else if (a === 'ac') S.scr = { t: 'setup' }; return;
      case 'reset':
        if (a === 'eq') { VARS.forEach(function (v) { S.vars[v] = 0; }); S.ans = 0; S.hist = []; S.hpos = 0; S.set = { ang: 'deg', norm: 1, fix: -1, frac: 'dc' }; save(); S.scr = null; enterMode('calc'); }
        else if (a === 'ac') S.scr = null;
        return;
      case 'rcl':
        S.scr = null;
        if (/^v:/.test(a)) MODES[S.mode].key(a);
        return;
      case 'optn':
        if (d >= 1 && d <= 9) { S.scr = null; MODES[S.mode].key(OPTN[d - 1][1]); return; }
        if (a === 'ac' || a === 'optn') S.scr = null;
        return;
      case 'prompt':
        var ed = sc.ed;
        if (a === 'eq') {
          var v;
          if (ed.root.length) { try { v = evalEd(ed); } catch (e) { showErr(e); return; } }
          else v = sc.items[sc.i].def;
          sc.vals.push(v); sc.i++; sc.ed = newEd();
          if (sc.i >= sc.items.length) { S.scr = null; sc.done(sc.vals); }
          return;
        }
        if (a === 'ac') { S.scr = null; return; }
        if (a === 'left' || a === 'right') { (a === 'left' ? left : right)(ed); return; }
        if (a === 'up' || a === 'down') { vert(ed, a); return; }
        if (a === 'del') { del(ed); return; }
        if (a === 'dms') a = 't:°';
        if (isEditAct(a)) editAct(ed, a);
        return;
    }
  }
  function drawScr() {
    var sc = S.scr;
    switch (sc.t) {
      case 'menu':
        return '<div class="cz-menu">' + MODE_ORDER.map(function (k, i) { return '<div class="cz-mi' + (i === sc.sel ? ' on' : '') + '" data-mode="' + i + '"><b>' + MODES[k].ico + '</b><span>' + (i + 1) + ': ' + MODES[k].name + '</span></div>'; }).join('') + '</div>';
      case 'setup': return listHtml('SETUP', ['1: Đơn vị góc · ' + ANG[S.set.ang], '2: Dạng số · ' + (S.set.fix >= 0 ? 'Fix ' + S.set.fix : 'Norm ' + S.set.norm), '3: Phân số · ' + (S.set.frac === 'abc' ? 'a b/c' : 'd/c'), '4: Xoá bộ nhớ']);
      case 'ang': return listHtml('Đơn vị góc', ['1: Độ (D)', '2: Radian (R)', '3: Grad (G)']);
      case 'num': return listHtml('Dạng số', ['1: Fix (cố định số chữ số thập phân)', '2: Norm (tự động)']);
      case 'fix': return listHtml('Fix · số chữ số thập phân?', ['Bấm một số từ 0 đến 9']);
      case 'norm': return listHtml('Norm', ['1: Norm 1 (dạng a×10ⁿ khi |x|&lt;0,01)', '2: Norm 2 (dạng a×10ⁿ khi |x|&lt;10⁻⁹)']);
      case 'fr': return listHtml('Kết quả phân số', ['1: Hỗn số (a b/c)', '2: Phân số (d/c)']);
      case 'reset': return listHtml('Xoá bộ nhớ?', ['Xoá biến A–F, x, y, M, Ans,', 'lịch sử và cài đặt.', '[=] : Có    [AC] : Huỷ']);
      case 'rcl':
        return '<div class="cz-ttl">Biến nhớ</div><div class="cz-rcl">' + VARS.map(function (v) { return '<div><i>' + vn(v) + '</i>=' + numHtml(S.vars[v]) + '</div>'; }).join('') + '<div>Ans=' + numHtml(S.ans) + '</div></div>';
      case 'optn': return listHtml('OPTN', OPTN.map(function (o, i) { return (i + 1) + ': ' + o[0]; }));
      case 'prompt':
        var it = sc.items[sc.i];
        return '<div class="cz-ttl">' + sc.title + '</div>' + (it.note ? '<div class="cz-hint">' + it.note + '</div>' : '') +
          '<div class="cz-in cz-pr"><span class="cz-lab">' + it.lab + '</span>' + (sc.ed.root.length ? rl(sc.ed.root, sc.ed, true) : '<i class="cz-cur"></i><span class="cz-def">' + numHtml(it.def) + '</span>') + '</div>' +
          '<div class="cz-hint">Nhập số rồi bấm [=]. Bấm [=] luôn để giữ giá trị cũ.</div>';
    }
    return '';
  }

  // ---------------------------------------------------------------- phím
  var FRL = '<span class="kfr"><b></b><u></u><b></b></span>';
  var K = {
    shift: { m: 'SHIFT', a: 'shift', c: 'k-sh' }, alpha: { m: 'ALPHA', a: 'alpha', c: 'k-al' },
    menu: { m: 'MENU', a: 'menu', s: ['SETUP', 'setup'] }, on: { m: 'ON', a: 'on' },
    optn: { m: 'OPTN', a: 'optn' }, calc: { m: 'CALC', a: 'calc', s: ['SOLVE', 'solve'], l: ['=', 't:='] },
    integ: { m: '∫<small>▫</small>', a: 'T:int', s: ['d/d<i>x</i>', 'T:der'] }, xk: { m: '<i>x</i>', a: 'v:X', s: ['Σ', 'T:sum'] },
    frac: { m: FRL, a: 'T:frac', s: ['▫' + '<small>▫/▫</small>', 'T:mixed'] }, sqrt: { m: '√▫', a: 'T:sqrt', s: ['∛▫', 'T:cbrt'] },
    sq: { m: '<i>x</i>²', a: 'p:2', s: ['<i>x</i>³', 'p:3'] }, pw: { m: '<i>x</i><sup>▪</sup>', a: 'p:', s: ['▪√▫', 'T:root'] },
    logb: { m: 'log<sub>▪</sub>▫', a: 'T:log', s: ['10<sup>▪</sup>', 'T:10x'] }, ln: { m: 'ln', a: 'f:ln(', s: ['<i>e</i><sup>▪</sup>', 'T:ex'] },
    neg: { m: '(−)', a: 't:neg', l: ['A', 'v:A'] }, dms: { m: '°′″', a: 'dms', s: ['FACT', 'fact'], l: ['B', 'v:B'] },
    inv: { m: '<i>x</i>⁻¹', a: 'p:-1', s: ['<i>x</i>!', 'o:!'], l: ['C', 'v:C'] },
    sin: { m: 'sin', a: 'f:sin(', s: ['sin⁻¹', 'f:asin('], l: ['D', 'v:D'] }, cos: { m: 'cos', a: 'f:cos(', s: ['cos⁻¹', 'f:acos('], l: ['E', 'v:E'] },
    tan: { m: 'tan', a: 'f:tan(', s: ['tan⁻¹', 'f:atan('], l: ['F', 'v:F'] },
    sto: { m: 'STO', a: 'sto', s: ['RECALL', 'rcl'] }, eng: { m: 'ENG', a: 'eng', s: ['←', 'engl'] },
    lp: { m: '(', a: 't:(', s: ['Abs', 'T:abs'] }, rp: { m: ')', a: 't:)', s: [',', 't:,'], l: ['<i>x</i>', 'v:X'] },
    sd: { m: 'S⇔D', a: 'sd', s: ['a<small>b/c</small>⇔<small>d/c</small>', 'mixsd'], l: ['<i>y</i>', 'v:Y'] },
    mp: { m: 'M+', a: 'mplus', s: ['M−', 'mminus'], l: ['M', 'v:M'] },
    del: { m: 'DEL', a: 'del', s: ['UNDO', 'undo'], c: 'k-del' }, ac: { m: 'AC', a: 'ac', s: ['OFF', 'off'], c: 'k-del' },
    mul: { m: '×', a: 'o:×', s: ['<i>n</i>P<i>r</i>', 'o:nPr'], l: ['GCD', 'f:GCD('], c: 'k-num' }, div: { m: '÷', a: 'o:÷', s: ['<i>n</i>C<i>r</i>', 'o:nCr'], l: ['LCM', 'f:LCM('], c: 'k-num' },
    add: { m: '+', a: 'o:+', s: ['Pol', 'f:Pol('], l: ['Int', 'f:Int('], c: 'k-num' }, sub: { m: '−', a: 'o:-', s: ['Rec', 'f:Rec('], l: ['Intg', 'f:Intg('], c: 'k-num' },
    dot: { m: '.', a: 't:.', s: ['Ran#', 't:Ran#'], l: ['RanInt', 'f:RanInt#('], c: 'k-num' }, exp: { m: '×10<sup><i>x</i></sup>', a: 'T:x10', s: ['π', 't:π'], l: ['<i>e</i>', 't:e'], c: 'k-num' },
    ans: { m: 'Ans', a: 't:Ans', s: ['%', 'o:%'], c: 'k-num' }, eq: { m: '=', a: 'eq', c: 'k-num' }
  };
  for (var dg = 0; dg <= 9; dg++) K['n' + dg] = { m: String(dg), a: 't:' + dg, c: 'k-num' };
  K.n9.s = ['RESET', 'reset']; K.n0.s = ['Rnd', 'f:Rnd('];
  var ROWS_F = [['frac', 'sqrt', 'sq', 'pw', 'logb', 'ln'], ['neg', 'dms', 'inv', 'sin', 'cos', 'tan'], ['sto', 'eng', 'lp', 'rp', 'sd', 'mp']];
  var ROWS_N = [['n7', 'n8', 'n9', 'del', 'ac'], ['n4', 'n5', 'n6', 'mul', 'div'], ['n1', 'n2', 'n3', 'add', 'sub'], ['n0', 'dot', 'exp', 'ans', 'eq']];
  function keyHtml(id) {
    var k = K[id];
    return '<div class="cz-k ' + (k.c || '') + '"><div class="cz-lb">' + (k.s ? '<span class="ls">' + k.s[0] + '</span>' : '') + (k.l ? '<span class="la">' + k.l[0] + '</span>' : '') + '</div>' +
      '<button type="button" data-k="' + id + '" aria-label="' + esc(id) + '">' + k.m + '</button></div>';
  }

  // press xét SHIFT và ALPHA để chọn lệnh của phím. act chuyển lệnh tới chế độ hiện tại rồi press gọi draw.
  function press(id) {
    var k = K[id];
    if (!k) return;
    if (id === 'shift') { S.shift = !S.shift; S.alpha = false; draw(); return; }
    if (id === 'alpha') { S.alpha = !S.alpha; S.shift = false; draw(); return; }
    var a = k.a;
    if (S.shift) a = k.s ? k.s[1] : null;
    else if (S.alpha) a = k.l ? k.l[1] : null;
    S.shift = S.alpha = false;
    if (S.sto) {
      S.sto = false;
      var vname = k.l && /^v:/.test(k.l[1]) ? k.l[1].slice(2) : id === 'xk' ? 'X' : null;
      if (vname && S.res) { S.vars[vname] = S.res.v; save(); S.stored = vname; }
      draw(); return;
    }
    if (a) act(a);
    draw();
  }
  function act(a) {
    S.stored = null;
    if (a === 'off') { closeCalc(); return; }
    if (a === 'on') { S.err = null; S.scr = null; MODES[S.mode].init(); return; }
    if (a === 'menu') { S.err = null; S.scr = S.scr && S.scr.t === 'menu' ? null : { t: 'menu', sel: MODE_ORDER.indexOf(S.mode) }; return; }
    if (a === 'setup') { S.err = null; S.scr = { t: 'setup' }; return; }
    if (S.err) {
      if (a === 'ac') { S.err = null; if (S.mode === 'calc') { S.ed = newEd(); S.shown = false; } }
      else if (a === 'left' || a === 'right') { S.err = null; if (S.mode === 'calc') S.shown = false; }
      return;
    }
    if (S.scr) { scrKey(a); return; }
    try { MODES[S.mode].key(a); } catch (e) { showErr(e); }
  }

  // ---------------------------------------------------------------- giao diện
  var EL = null, LCD = null;
  function status() {
    var it = [];
    if (S.shift) it.push('<b class="st-s">S</b>');
    if (S.alpha) it.push('<b class="st-a">A</b>');
    if (S.sto) it.push('STO');
    if (S.vars.M) it.push('M');
    it.push({ deg: 'D', rad: 'R', gra: 'G' }[S.set.ang]);
    if (S.set.fix >= 0) it.push('FIX');
    return '<span class="cz-sti">' + it.join('') + '</span><span class="cz-stm">' + MODES[S.mode].name + '</span>';
  }
  function draw() {
    if (!LCD) return;
    var body;
    if (S.err) body = '<div class="cz-err"><b>' + esc(S.err) + '</b><span>[AC] : Huỷ</span><span>[◀][▶] : Quay lại</span></div>';
    else if (S.scr) body = drawScr();
    else body = MODES[S.mode].draw();
    if (S.stored) body += '<div class="cz-toast">Đã lưu vào ' + vn(S.stored) + '</div>';
    var keep = LCD.querySelector('.cz-res');
    var prevScroll = keep ? keep.scrollTop : 0;
    LCD.innerHTML = '<div class="cz-st">' + status() + '</div><div class="cz-bd">' + body + '</div>';
    var inp = LCD.querySelector('.cz-in'), cur = LCD.querySelector('.cz-cur');
    if (inp && cur) {
      var cl = cur.getBoundingClientRect(), il = inp.getBoundingClientRect();
      if (cl.right > il.right - 6) inp.scrollLeft += cl.right - il.right + 16;
      else if (cl.left < il.left + 6) inp.scrollLeft -= il.left - cl.left + 16;
    }
    var res = LCD.querySelector('.cz-res');
    if (res && S.m) res.scrollTop = S.m.scroll != null ? S.m.scroll : prevScroll;
    var tw = LCD.querySelector('.cz-tbw');
    if (tw) { var on = tw.querySelector('tr.on, td.on'); if (on) { var row = on.closest('tr'); tw.scrollTop = Math.max(0, row.offsetTop - tw.clientHeight / 2); } }
    EL.querySelectorAll('[data-k="shift"]').forEach(function (b) { b.classList.toggle('lit', S.shift); });
    EL.querySelectorAll('[data-k="alpha"]').forEach(function (b) { b.classList.toggle('lit', S.alpha); });
    EL.classList.toggle('m-shift', S.shift);
    EL.classList.toggle('m-alpha', S.alpha);
    var cp = EL.querySelector('#cz-copy');
    if (cp) cp.disabled = !(S.mode === 'calc' && S.shown && S.res && !S.err);
  }
  function build() {
    EL = document.createElement('div');
    EL.className = 'cz';
    EL.id = 'cz';
    EL.setAttribute('role', 'dialog');
    EL.setAttribute('aria-label', 'Máy tính thông minh');
    EL.tabIndex = -1;
    EL.hidden = true;
    EL.innerHTML =
      '<div class="cz-head" id="cz-head"><span class="cz-brand"><b>MÁY TÍNH THÔNG MINH</b></span><span class="cz-sol" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
        '<button type="button" class="cz-hb" id="cz-copy" title="Chép kết quả (dán được vào ô đáp án)">⧉</button><button type="button" class="cz-hb" id="cz-x" title="Đóng máy tính" aria-label="Đóng">×</button></div>' +
      '<div class="cz-lcdw"><div class="cz-lcd" id="cz-lcd" aria-live="polite"></div></div>' +
      '<div class="cz-top">' +
        '<div style="grid-area:a">' + keyHtml('shift') + '</div><div style="grid-area:b">' + keyHtml('alpha') + '</div>' +
        '<div style="grid-area:c">' + keyHtml('menu') + '</div><div style="grid-area:d">' + keyHtml('on') + '</div>' +
        '<div style="grid-area:e">' + keyHtml('optn') + '</div><div style="grid-area:f">' + keyHtml('calc') + '</div>' +
        '<div style="grid-area:g">' + keyHtml('integ') + '</div><div style="grid-area:h">' + keyHtml('xk') + '</div>' +
        '<div class="cz-pad" style="grid-area:p"><button type="button" data-n="up" aria-label="Lên">▲</button><button type="button" data-n="left" aria-label="Trái">◀</button><button type="button" data-n="right" aria-label="Phải">▶</button><button type="button" data-n="down" aria-label="Xuống">▼</button><span>REPLAY</span></div>' +
      '</div>' +
      '<div class="cz-fn">' + ROWS_F.map(function (r) { return r.map(keyHtml).join(''); }).join('') + '</div>' +
      '<div class="cz-nm">' + ROWS_N.map(function (r) { return r.map(keyHtml).join(''); }).join('') + '</div>';
    document.body.appendChild(EL);
    LCD = EL.querySelector('#cz-lcd');
    EL.addEventListener('click', function (e) {
      var b = e.target.closest('[data-k]');
      if (b) { press(b.getAttribute('data-k')); return; }
      var n = e.target.closest('[data-n]');
      if (n) { S.shift = S.alpha = false; act(n.getAttribute('data-n')); draw(); return; }
      var mi = e.target.closest('[data-mode]');
      if (mi && S.scr && S.scr.t === 'menu') { enterMode(MODE_ORDER[+mi.getAttribute('data-mode')]); draw(); }
    });
    EL.querySelector('#cz-x').onclick = closeCalc;
    EL.querySelector('#cz-copy').onclick = copyRes;
    EL.addEventListener('keydown', onKey);
    drag(EL.querySelector('#cz-head'));
    window.addEventListener('resize', fit);
  }
  var KB = { Enter: 'eq', '=': 'eq', Backspace: 'del', Escape: 'ac', Delete: 'ac', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    '+': 'o:+', '-': 'o:-', '*': 'o:×', '/': 'o:÷', '^': 'p:', '(': 't:(', ')': 't:)', '.': 't:.', ',': 't:.', '!': 'o:!', '%': 'o:%', x: 'v:X', X: 'v:X', p: 't:π', e: 't:e' };
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var a = /^[0-9]$/.test(e.key) ? 't:' + e.key : KB[e.key];
    if (!a) return;
    e.preventDefault();
    S.shift = S.alpha = false;
    if (S.sto) { S.sto = false; }
    act(a); draw();
  }
  function copyRes() {
    if (!(S.mode === 'calc' && S.shown && S.res)) return;
    var r = S.res, t = r.lines ? numTxt(r.lines[0][1]) : r.fmt === 'dec' ? decTxt(r.v) : numTxt(r.v);
    var inp = S.lastInput;
    if (inp && document.body.contains(inp) && !inp.disabled && !inp.readOnly) {
      var s = inp.selectionStart != null ? inp.selectionStart : inp.value.length, en = inp.selectionEnd != null ? inp.selectionEnd : s;
      inp.value = inp.value.slice(0, s) + t + inp.value.slice(en);
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      try { inp.focus(); inp.setSelectionRange(s + t.length, s + t.length); } catch (e) { /* */ }
      flash('Đã điền ' + t + ' vào ô đáp án');
      return;
    }
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(function () { flash('Đã chép ' + t); }, function () { flash(t); });
    else flash(t);
  }
  function flash(t) {
    var d = document.createElement('div'); d.className = 'cz-flash'; d.textContent = t;
    EL.appendChild(d); setTimeout(function () { d.remove(); }, 1800);
  }
  function drag(h) {
    var sx, sy, ox, oy, on = false;
    h.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button') || window.innerWidth < 600) return;
      on = true; sx = e.clientX; sy = e.clientY;
      var r = EL.getBoundingClientRect(); ox = r.left; oy = r.top;
      h.setPointerCapture(e.pointerId);
    });
    h.addEventListener('pointermove', function (e) {
      if (!on) return;
      var x = Math.max(4 - EL.offsetWidth / 2, Math.min(window.innerWidth - EL.offsetWidth / 2, ox + e.clientX - sx));
      var y = Math.max(4, Math.min(window.innerHeight - 60, oy + e.clientY - sy));
      EL.style.left = x + 'px'; EL.style.top = y + 'px'; EL.style.right = 'auto'; EL.style.bottom = 'auto';
    });
    h.addEventListener('pointerup', function () { on = false; });
  }
  function fit() {
    if (!EL || EL.hidden) return;
    EL.style.setProperty('--czs', 1);
    var w = EL.offsetWidth, hh = EL.offsetHeight;
    var s = Math.min(1, (window.innerWidth - 12) / w, (window.innerHeight - 12) / hh);
    EL.style.setProperty('--czs', Math.max(0.55, s).toFixed(3));
  }
  var ANS_SEL = '#ans, #t-ans, .ex-in, #sd-ans, input[type="text"], textarea';
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.matches && t.matches(ANS_SEL) && !(EL && EL.contains(t))) S.lastInput = t;
  });
  function openCalc() {
    if (!EL) { load(); build(); enterMode('calc'); }
    S.open = true;
    EL.hidden = false;
    var fab = document.getElementById('cz-fab');
    if (fab) fab.setAttribute('aria-expanded', 'true');
    draw(); fit();
    try { EL.focus({ preventScroll: true }); } catch (e) { EL.focus(); }
  }
  function closeCalc() {
    if (!EL) return;
    S.open = false;
    EL.hidden = true;
    var fab = document.getElementById('cz-fab');
    if (fab) { fab.setAttribute('aria-expanded', 'false'); }
  }
  function toggle() { if (S.open) closeCalc(); else openCalc(); }
  function mountFab() {
    var w = document.getElementById('tipw');
    if (!w) { setTimeout(mountFab, 400); return; }
    if (document.getElementById('cz-fab')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.id = 'cz-fab'; b.className = 'cz-fab';
    b.title = 'Máy tính thông minh';
    b.setAttribute('aria-label', 'Mở máy tính thông minh');
    b.setAttribute('aria-expanded', 'false');
    b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="5" y="2.5" width="14" height="19" rx="2.4" fill="#1F2A44" stroke="#E8D3A2" stroke-width="1.2"/><rect x="7.2" y="4.8" width="9.6" height="4.2" rx=".8" fill="#C9D4C2"/><g fill="#E8D3A2"><circle cx="8.6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="15.4" cy="12" r="1"/><circle cx="8.6" cy="15.2" r="1"/><circle cx="12" cy="15.2" r="1"/><circle cx="15.4" cy="15.2" r="1"/><circle cx="8.6" cy="18.4" r="1"/><circle cx="12" cy="18.4" r="1"/></g><rect x="14.4" y="17.4" width="2" height="2" rx=".5" fill="#E0A145"/></svg>';
    b.onclick = toggle;
    var tb = document.getElementById('tip-btn');
    w.insertBefore(b, tb || null);
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && S.open && EL && !EL.contains(document.activeElement)) closeCalc();
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountFab); else mountFab();
  window.On10Calc = { open: openCalc, close: closeCalc, press: press, act: function (a) { act(a); draw(); }, S: S, exact: exact };
})();