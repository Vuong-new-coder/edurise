/* ===================== js/render.js ===================== */
// Hiển thị nội dung bài: văn bản + công thức LaTeX ($...$, $$...$$) bằng KaTeX.
// Hỗ trợ thêm: **đậm**, *nghiêng*, xuống dòng, đoạn văn (dòng trống), danh sách "- ".
// \$ để viết ký tự đô-la thường.
// @04 Hiển thị toán và chấm đáp số
// R.inline dựng đoạn ngắn, R.block dựng cả đề hoặc lời giải. R.texErrors phát hiện công thức lỗi.
var R = (function () {
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function katexOpts(display) {
    return { displayMode: display, throwOnError: true, strict: 'ignore', output: 'htmlAndMathml', trust: false, maxSize: 30, maxExpand: 1000 };
  }

  function tex(src, display) {
    if (window.katex) {
      try { return '<span class="on10-math '+(display?'on10-display':'on10-inline')+'">'+katex.renderToString(src, katexOpts(display))+'</span>'; }
      catch (e) {
        var d = display ? '$$' : '$';
        return '<span class="tex-err" title="' + esc(e.message) + '">' + esc(d + src + d) + '</span>';
      }
    }
    return '<code class="tex-raw">' + esc(src) + '</code>';
  }

  var MATH = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
  // Ảnh nhúng từ Word: ![rộng px](data:image/png;base64,...) – chỉ nhận ảnh dạng data:, không tải link ngoài
  var IMG = /!\[(\d{0,4})\]\((data:image\/(?:png|jpeg|gif|webp|bmp);base64,[A-Za-z0-9+/=]+)\)/g;

  // Tách công thức ra thành chỗ giữ chỗ \u0000n\u0000 để xử lý phần chữ an toàn
  function split(text) {
    var maths = [];
    var s = String(text == null ? '' : text).replace(/[\u0000\u0001]/g,'').replace(IMG, function (_, w, src) {
      maths.push({ img: src, w: +w || 0 });
      return '\u0000' + (maths.length - 1) + '\u0000';
    }).replace(/\\\$/g, '\u0001');
    s = s.replace(MATH, function (_, d, i, displayTex, inlineTex) {
      if(displayTex!=null)d=displayTex; if(inlineTex!=null)i=inlineTex;
      maths.push(d != null ? { src: d, display: true } : { src: i, display: false });
      return '\u0000' + (maths.length - 1) + '\u0000';
    });
    return { s: s, maths: maths };
  }

  function fmt(s) {
    return esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');
  }

  function restore(html, maths) {
    return html
      .replace(/\u0000(\d+)\u0000/g, function (_, n) {
        var m = maths[+n];
        if (m.img) return '<img class="q-img" alt="Hình minh hoạ" loading="lazy" src="' + m.img + '"' + (m.w ? ' style="width:' + m.w + 'px"' : '') + '>';
        return tex(m.src.replace(/\u0001/g, '\\$'), m.display);
      })
      .replace(/\u0001/g, '$');
  }

  // Nội dung nhiều đoạn (đề bài, lời giải)
  function block(text) {
    var sp = split(text);
    var html = sp.s.split(/\n[ \t]*\n/).map(function (p) {
      p = p.replace(/^\n+|\n+$/g, '');
      if (!p.trim()) return '';
      var lines = p.split('\n');
      if (lines.every(function (l) { return /^\s*[-•]\s+/.test(l); })) {
        return '<ul>' + lines.map(function (l) { return '<li>' + fmt(l.replace(/^\s*[-•]\s+/, '')) + '</li>'; }).join('') + '</ul>';
      }
      // Không chèn <br> cạnh dòng chỉ chứa công thức riêng dòng ($$...$$) – tránh khoảng trống thừa
      var isDisp = function (l) {
        var m = /^\s*\u0000(\d+)\u0000\s*$/.exec(l);
        return !!(m && sp.maths[+m[1]].display);
      };
      var out = '';
      lines.forEach(function (l, i) {
        if (i > 0 && !isDisp(l) && !isDisp(lines[i - 1])) out += '<br>';
        out += fmt(l);
      });
      return '<p>' + out + '</p>';
    }).join('');
    return restore(html, sp.maths);
  }

  // Nội dung một dòng (tiêu đề, phương án)
  function inline(text) {
    var sp = split(text);
    return restore(sp.s.split('\n').map(fmt).join('<br>'), sp.maths);
  }

  // Danh sách lỗi công thức để báo cho giáo viên khi soạn
  function texErrors(text) {
    var errs = [];
    var s = String(text || '').replace(IMG, '').replace(/\\\$/g, '');
    var rest = s.replace(/\$\$[\s\S]+?\$\$/g, '').replace(/\$[^$\n]+?\$/g, '');
    if (rest.indexOf('$') >= 0) errs.push('Thiếu dấu $ đóng hoặc mở công thức');
    if (window.katex) {
      split(text).maths.forEach(function (m) {
        if (m.img) return;
        try { katex.renderToString(m.src.replace(/\u0001/g, '\\$'), katexOpts(m.display)); }
        catch (e) {
          errs.push('Công thức "' + m.src.slice(0, 40) + '": ' + String(e.message).replace(/^KaTeX parse error:\s*/, ''));
        }
      });
    }
    return errs;
  }

  // Chữ thường không dấu – dùng cho tìm kiếm
  function plain(text) {
    return String(text || '').replace(IMG, ' ').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  }

  return { esc: esc, block: block, inline: inline, texErrors: texErrors, plain: plain };
})();