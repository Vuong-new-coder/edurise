/* Hiệu ứng và chế độ sáng / tối.
   - Nút tròn ở góc phải dưới: chuyển sáng / tối, nhớ lựa chọn trên máy.
   - Số lớn trên các thẻ đếm tăng dần, bục vinh danh có pháo giấy.
   - Tự tắt hiệu ứng nếu thiết bị bật "giảm chuyển động". */
(function () {
  var root = document.documentElement,
    reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ----- Chế độ sáng / tối -----
  function setTheme(t) {
    root.dataset.theme = t;
    try { localStorage.setItem("edurise_theme", t); } catch (e) {}
    var b = document.getElementById("theme");
    if (b) {
      var label = t == "dark" ? "Chuyển sang chế độ sáng" : "Chuyển sang chế độ tối";
      b.setAttribute("aria-label", label);
      b.title = label;
    }
  }
  var btn = document.createElement("button");
  btn.id = "theme";
  btn.type = "button";
  btn.innerHTML =
    '<svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><g stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/></g></svg>' +
    '<svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z" fill="currentColor"/></svg>';
  btn.onclick = function () { setTheme(root.dataset.theme == "dark" ? "light" : "dark"); };
  document.body.appendChild(btn);
  setTheme(root.dataset.theme == "dark" ? "dark" : "light");

  // ----- Đếm số tăng dần -----
  function countUp(el) {
    var m = /^(\d+(?:\.\d+)?)(%?)$/.exec(el.textContent.trim());
    if (!m) return;
    var end = parseFloat(m[1]), dec = (m[1].split(".")[1] || "").length, suffix = m[2], t0 = null, dur = 750;
    function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = (end * e).toFixed(dec) + suffix;
      if (p < 1) requestAnimationFrame(step);
    }
    el.textContent = (0).toFixed(dec) + suffix;
    requestAnimationFrame(step);
  }

  // ----- Pháo giấy trên bục vinh danh -----
  function confetti(box) {
    var colors = ["#ffc53d", "#5aa2ff", "#34d399", "#f472b6", "#a78bfa", "#fb923c"];
    for (var i = 0; i < 22; i++) {
      var s = document.createElement("span");
      s.className = "cf";
      s.setAttribute("aria-hidden", "true");
      s.style.cssText = "left:" + Math.round(Math.random() * 100) + "%;background:" + colors[i % colors.length] +
        ";animation-delay:" + (Math.random() * 0.9).toFixed(2) + "s;animation-duration:" + (2.2 + Math.random() * 1.6).toFixed(2) + "s";
      box.appendChild(s);
    }
  }

  var app = document.getElementById("app");
  if (!app || reduce) return;
  new MutationObserver(function () {
    app.querySelectorAll(".big").forEach(countUp);
    var p = app.querySelector(".podium");
    if (p && !p.querySelector(".cf")) confetti(p);
  }).observe(app, { childList: true });
})();
