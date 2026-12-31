/* Nút Mẹo nhỏ. Tạo cụm #tipw để máy tính (caculator.js) và giấy nháp (scratchpad.js) gắn nút vào. */
(function () {
  var TIPS = [
    "Nút tròn ở góc trái dưới dùng để đổi giao diện sáng / tối.",
    "Điểm trung bình môn: thường xuyên hệ số 1, giữa kỳ hệ số 2, cuối kỳ hệ số 3.",
    "Ở màn hình điểm danh, bấm vào ô để đổi: có mặt, vắng có phép, vắng không phép.",
    "Vào Mục tiêu điểm để xem cần bao nhiêu điểm cuối kỳ.",
    "Di chuột vào tick xác nhận cạnh tên để xem điều kiện đạt."
  ], i = 0;
  var w = document.createElement("div");
  w.id = "tipw";
  w.innerHTML =
    '<div class="tip-card" role="dialog" aria-label="Mẹo nhỏ" hidden><div class="tip-h"><span aria-hidden="true">💡</span><b>Mẹo nhỏ</b><button type="button" class="tip-x" aria-label="Thu gọn">×</button></div>' +
    '<p class="tip-t" aria-live="polite"></p><div class="tip-f"><button type="button" class="tip-nav" data-d="-1" aria-label="Mẹo trước">‹</button><span class="tip-n"></span><button type="button" class="tip-nav" data-d="1" aria-label="Mẹo sau">›</button></div></div>' +
    '<button type="button" class="tip-btn" id="tip-btn" aria-expanded="false" title="Mẹo nhỏ"><span aria-hidden="true">💡</span></button>';
  document.body.appendChild(w);
  var card = w.querySelector(".tip-card"), btn = w.querySelector("#tip-btn");
  function show(d) {
    i = (i + d + TIPS.length) % TIPS.length;
    w.querySelector(".tip-t").textContent = TIPS[i];
    w.querySelector(".tip-n").textContent = i + 1 + "/" + TIPS.length;
  }
  function open(on) {
    card.hidden = !on;
    w.classList.toggle("open", on);
    btn.setAttribute("aria-expanded", on);
  }
  btn.onclick = function () { open(card.hidden); };
  w.querySelector(".tip-x").onclick = function () { open(false); };
  w.querySelectorAll("[data-d]").forEach(function (b) { b.onclick = function () { show(+b.dataset.d); }; });
  show(0);
})();
