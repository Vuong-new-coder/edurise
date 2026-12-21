/* ===================== js/true-false.js ===================== */
// Canonical answer: four D/S characters, '?' for an unanswered statement.
// TF dùng chung khi soạn và làm câu Đúng/Sai. Mỗi ký tự D hoặc S ứng với một ý từ a đến d.
var TF = (function () {
  function normalize(v) {
    return String(v == null ? '' : v).normalize('NFC').trim().toUpperCase()
      .replace(/ĐÚNG|TRUE/g,'D').replace(/SAI|FALSE/g,'S').replace(/Đ/g,'D').replace(/[\s,;|]+/g,'');
  }
  function complete(v) { return /^[DS]{4}$/.test(normalize(v)); }
  function format(v) { return normalize(v).split('').map(function (x,i) { return 'abcd'[i]+') '+(x==='D'?'Đúng':x==='S'?'Sai':'Chưa chọn'); }).join(' · '); }
  function statements(q) {
    return '<div class="tf-statements">'+(q.lua_chon||[]).map(function (x,i) { return '<p><b>'+'abcd'[i]+')</b> '+R.inline(x)+'</p>'; }).join('')+'</div>';
  }
  function controls(q,answer) {
    var a=normalize(answer).padEnd(4,'?');
    return '<div class="tf-controls">'+(q.lua_chon||[]).map(function (x,i) {
      return '<label class="tf-line"><span><b>'+'abcd'[i]+')</b> '+R.inline(x)+'</span><select class="input" data-tf="'+i+'" aria-label="Ý '+'abcd'[i]+'"><option value="?">Chọn</option><option value="D"'+(a[i]==='D'?' selected':'')+'>Đúng</option><option value="S"'+(a[i]==='S'?' selected':'')+'>Sai</option></select></label>';
    }).join('')+'</div><p class="muted small">Mỗi câu gồm 4 ý. Đúng cả 4 ý được tính là một câu đúng; mỗi câu trong đề có trọng số bằng nhau.</p>';
  }
  function value(root) { return Array.from(root.querySelectorAll('[data-tf]')).map(function (e) { return e.value; }).join(''); }
  return {normalize:normalize,complete:complete,format:format,statements:statements,controls:controls,value:value};
})();