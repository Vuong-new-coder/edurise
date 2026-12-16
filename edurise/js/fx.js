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

  // ----- Danh sách chọn bo tròn, thay cho danh sách mặc định xấu của trình duyệt -----
  var css = document.createElement("style");
  css.textContent = [
    ".er-dd{position:relative;width:100%}",
    ".row .er-dd{width:auto;min-width:150px}",
    ".er-native{position:absolute!important;opacity:0!important;pointer-events:none!important;width:1px!important;height:1px!important;margin:0!important;padding:0!important;border:0!important}",
    ".er-btn{width:100%;display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;font:inherit;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:12px;min-height:42px;padding:9px 12px;cursor:pointer;transition:border-color .2s,box-shadow .2s,background-color .3s}",
    ".er-btn:hover{border-color:var(--g)}",
    ".er-btn[aria-expanded=true]{border-color:var(--g);box-shadow:0 0 0 3px rgba(37,99,235,.18)}",
    ".er-btn:disabled{opacity:.6;cursor:not-allowed}",
    ".er-btn svg{flex:none;color:var(--mut);transition:transform .2s}",
    ".er-btn[aria-expanded=true] svg{transform:rotate(180deg)}",
    ".er-v{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
    ".er-list{position:fixed;z-index:1000;margin:0;padding:6px;list-style:none;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 36px rgba(8,20,60,.28);overflow-y:auto;animation:erpop .16s ease-out both;font:inherit}",
    ".er-list li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:9px 12px;border-radius:9px;cursor:pointer;outline:none}",
    ".er-list li:hover,.er-list li:focus{background:var(--ok)}",
    '.er-list li[aria-selected=true]{font-weight:700;color:var(--g)}',
    '.er-list li[aria-selected=true]::after{content:"\\2713";font-weight:800}',
    "@keyframes erpop{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}",
    ".grid label input,.loginbox label input{border-radius:12px;min-height:42px;padding:9px 12px}",
    ".grid label input[type=checkbox],.grid label input[type=radio],.er-ms input[type=checkbox]{width:18px!important;height:18px;min-height:0!important;padding:0!important;margin:0;flex:none;accent-color:var(--g)}",
    ".er-ms{position:relative}",
    ".er-ms-t{display:block;font-size:13px;font-weight:400;color:var(--mut);margin-bottom:4px}",
    ".er-ms>summary{list-style:none;display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:42px;padding:9px 12px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink);cursor:pointer;font:inherit;font-size:15px;transition:border-color .2s,box-shadow .2s}",
    ".er-ms>summary::-webkit-details-marker{display:none}",
    '.er-ms>summary::marker{content:""}',
    ".er-ms>summary:hover{border-color:var(--g)}",
    '.er-ms>summary::after{content:"";flex:none;width:8px;height:8px;margin:-3px 3px 0 0;border-right:2px solid var(--mut);border-bottom:2px solid var(--mut);transform:rotate(45deg);transition:transform .2s}',
    ".er-ms[open]>summary{border-color:var(--g);box-shadow:0 0 0 3px rgba(37,99,235,.18)}",
    ".er-ms[open]>summary::after{transform:rotate(-135deg);margin-top:3px}",
    ".er-panel{position:absolute;left:0;right:0;top:calc(100% + 6px);z-index:80;display:flex;flex-direction:column;gap:2px;background:var(--card);border:1px solid var(--line);border-radius:14px;box-shadow:0 14px 36px rgba(8,20,60,.28);padding:6px;max-height:260px;overflow-x:hidden;overflow-y:auto;animation:erpop .16s ease-out both}",
    ".er-panel>*:not(label){display:flex!important;flex-direction:column;gap:2px;padding:0!important;margin:0;background:none!important}",
    ".er-panel label{display:flex!important;flex-direction:row!important;align-items:center;gap:10px;padding:9px 12px;border-radius:9px;cursor:pointer;color:var(--ink)!important;font-size:15px!important;margin:0;width:100%}",
    ".er-panel label:hover{background:var(--ok)}",
    ".er-panel label:has(input:checked){font-weight:700;color:var(--g)!important}",
    ".er-panel input[type=checkbox]{appearance:none;-webkit-appearance:none;display:grid;place-content:center;width:18px!important;height:18px!important;flex:none;border:2px solid var(--mut);border-radius:6px;background:transparent!important;cursor:pointer;transition:background-color .15s,border-color .15s}",
    ".er-panel input[type=checkbox]:checked{background:var(--g)!important;border-color:var(--g)}",
    '.er-panel input[type=checkbox]:checked::after{content:"";width:5px;height:9px;border:solid #fff;border-width:0 2px 2px 0;transform:translateY(-1px) rotate(45deg)}',
    ":root[data-theme=dark] .er-panel,:root[data-theme=dark] .er-list{color-scheme:dark}",
    ".er-panel,.er-list{scrollbar-width:thin}",
    ".tick.t4{filter:drop-shadow(0 0 4px rgba(168,85,247,.7));animation:glow4 2.4s ease-in-out infinite}",
    "@keyframes glow4{0%,100%{filter:drop-shadow(0 0 2px rgba(255,94,168,.6))}50%{filter:drop-shadow(0 0 9px rgba(168,85,247,.95))}}",
    ".tick{overflow:visible}",
    ".tick .au{transform-box:fill-box;transform-origin:center;pointer-events:none}",
    ".tick .au-h{animation:auraHalo 2.6s ease-in-out infinite}",
    ".tick .au-r{animation:auraRing 2.6s ease-out infinite}",
    ".tick .au-r2{animation-delay:1.3s}",
    ".tick.t1{filter:drop-shadow(0 0 3px rgba(34,197,94,.55))}",
    ".tick.t2{filter:drop-shadow(0 0 3px rgba(59,130,246,.55))}",
    ".tick.t3{animation:none;filter:drop-shadow(0 0 3px rgba(245,180,0,.8))}",
    ".tick.t4{animation:none;filter:drop-shadow(0 0 4px rgba(192,90,240,.85))}",
    "@keyframes auraHalo{0%,100%{transform:scale(.8);opacity:.55}50%{transform:scale(1.3);opacity:1}}",
    "@keyframes auraRing{0%{transform:scale(.85);opacity:.9}100%{transform:scale(2.2);opacity:0}}",
    "details.ms>summary{min-height:42px;padding:9px 12px;border-radius:12px;font-size:15px;transition:border-color .2s,box-shadow .2s,background-color .3s}",
    "details.ms>summary:hover{border-color:var(--g)}",
    "details.ms .mt{font-size:15px}",
    "details.ms .msp{display:flex;flex-direction:column;gap:2px;z-index:80;padding:6px;border-radius:14px;overflow-x:hidden;box-shadow:0 14px 36px rgba(8,20,60,.28);animation:erpop .16s ease-out both;scrollbar-width:thin}",
    "details.ms .msp label{width:100%;padding:9px 12px;border-radius:9px;font-size:15px;margin:0}",
    "details.ms .msp label:has(input:checked){font-weight:700;color:var(--g)}",
    ":root[data-theme=dark] details.ms .msp{color-scheme:dark}",
    ".ms .msp input[type=checkbox]{appearance:none;-webkit-appearance:none;display:grid;place-content:center;width:18px!important;height:18px!important;flex:none;border:2px solid var(--mut);border-radius:6px;background:transparent!important;cursor:pointer;transition:background-color .15s,border-color .15s}",
    ".ms .msp input[type=checkbox]:checked{background:var(--g)!important;border-color:var(--g)}",
    '.ms .msp input[type=checkbox]:checked::after{content:"";width:5px;height:9px;border:solid #fff;border-width:0 2px 2px 0;transform:translateY(-1px) rotate(45deg)}',
    "#app>*,.grid>.card,.rank,.risk,.pod{animation-fill-mode:backwards!important}",
    ".rank:has(>.hm){flex-wrap:wrap;row-gap:8px}",
    ".rank:has(>.hm)>span:first-child{order:1;flex:1 1 0!important;width:auto!important;min-width:0;display:flex;align-items:center;font-weight:600}",
    ".rank:has(>.hm)>.mut{order:2;margin-left:auto;white-space:nowrap}",
    ".rank>.hm{order:3;flex:0 0 100%;max-width:100%;overflow-x:auto;overflow-y:hidden;padding:2px 2px 10px;counter-reset:d;scrollbar-width:thin;scrollbar-color:var(--g) var(--line);-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}",
    ".rank>.hm::-webkit-scrollbar{height:8px}",
    ".rank>.hm::-webkit-scrollbar-track{background:var(--line);border-radius:8px}",
    ".rank>.hm::-webkit-scrollbar-thumb{background:linear-gradient(90deg,var(--g),var(--g2));border-radius:8px}",
    ".rank>.hm b{flex:none;width:26px;height:32px;display:grid;place-items:center;counter-increment:d}",
    '.rank>.hm b::after{content:counter(d);font-size:10px;font-weight:700;color:var(--ink);opacity:.5;pointer-events:none}',
    ".rank>.hm b.e::after,.rank>.hm b.x::after{color:#fff;opacity:.9}",
  ].join("\n");
  document.head.appendChild(css);

  var openDd = null;
  function closeDd(focusBtn) {
    if (!openDd) return;
    var o = openDd;
    openDd = null;
    o.btn.setAttribute("aria-expanded", "false");
    if (o.list.parentNode) o.list.parentNode.removeChild(o.list);
    if (focusBtn) o.btn.focus();
  }
  function enhance(sel) {
    if (sel.dataset.erdd || sel.multiple || sel.size > 1 || sel.hidden || sel.dataset.native !== undefined) return;
    if (window.getComputedStyle(sel).display === "none") return;
    sel.dataset.erdd = "1";
    var wrap = document.createElement("div");
    wrap.className = "er-dd";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "er-btn";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    if (sel.getAttribute("aria-label")) btn.setAttribute("aria-label", sel.getAttribute("aria-label"));
    btn.innerHTML =
      '<span class="er-v"></span><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    var vEl = btn.firstChild;
    function label() {
      var o = sel.options[sel.selectedIndex];
      vEl.textContent = o ? o.text : "";
      btn.disabled = sel.disabled;
    }
    label();
    sel.addEventListener("change", label);
    sel.classList.add("er-native");
    sel.tabIndex = -1;
    sel.setAttribute("aria-hidden", "true");
    sel.parentNode.insertBefore(wrap, sel);
    wrap.appendChild(sel);
    wrap.appendChild(btn);

    function choose(i) {
      if (sel.options[i] && sel.options[i].disabled) return;
      sel.selectedIndex = i;
      label();
      closeDd(true);
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    function open() {
      closeDd();
      var list = document.createElement("ul");
      list.className = "er-list";
      list.setAttribute("role", "listbox");
      Array.prototype.forEach.call(sel.options, function (o, i) {
        var li = document.createElement("li");
        li.setAttribute("role", "option");
        li.tabIndex = -1;
        li.textContent = o.text;
        li.dataset.i = i;
        li.setAttribute("aria-selected", i === sel.selectedIndex ? "true" : "false");
        if (o.disabled) { li.setAttribute("aria-disabled", "true"); li.style.opacity = ".5"; li.style.cursor = "not-allowed"; }
        list.appendChild(li);
      });
      document.body.appendChild(list);
      var r = btn.getBoundingClientRect(),
        below = window.innerHeight - r.bottom,
        up = below < Math.min(list.scrollHeight, 280) + 16 && r.top > below;
      list.style.minWidth = r.width + "px";
      list.style.maxHeight = Math.max(120, Math.min(280, (up ? r.top : below) - 16)) + "px";
      list.style.left = Math.max(8, Math.min(r.left, window.innerWidth - list.offsetWidth - 8)) + "px";
      list.style[up ? "bottom" : "top"] = (up ? window.innerHeight - r.top + 6 : r.bottom + 6) + "px";
      btn.setAttribute("aria-expanded", "true");
      openDd = { btn: btn, list: list };
      var cur = list.children[sel.selectedIndex] || list.firstChild;
      if (cur) cur.focus();
      list.onclick = function (e) {
        var li = e.target.closest("li");
        if (li) choose(+li.dataset.i);
      };
      list.onkeydown = function (e) {
        var li = e.target.closest("li"), k = e.key;
        if (!li) return;
        if (k == "ArrowDown" && li.nextSibling) li.nextSibling.focus();
        else if (k == "ArrowUp" && li.previousSibling) li.previousSibling.focus();
        else if (k == "Home") list.firstChild.focus();
        else if (k == "End") list.lastChild.focus();
        else if (k == "Enter" || k == " ") choose(+li.dataset.i);
        else if (k == "Escape") closeDd(true);
        else if (k == "Tab") closeDd();
        else return;
        e.preventDefault();
      };
    }
    btn.onclick = function () { if (openDd && openDd.btn === btn) closeDd(); else open(); };
    btn.onkeydown = function (e) {
      if (e.key == "ArrowDown" || e.key == "ArrowUp") { e.preventDefault(); open(); }
    };
  }
  // Ô chọn nhiều (thẻ details có ô tích): đóng gói phần danh sách thành bảng thả xuống bo tròn
  function enhanceMs(d) {
    if (d.classList.contains("ms") || d.querySelector(".msp")) return; // ô chọn nhiều có sẵn (auth.js): chỉ chỉnh giao diện bằng CSS bên dưới
    if (d.dataset.erms || !d.querySelector("input[type=checkbox]") || !d.querySelector(":scope > summary")) return;
    d.dataset.erms = "1";
    d.classList.add("er-ms");
    var panel = document.createElement("div");
    panel.className = "er-panel";
    Array.prototype.slice.call(d.childNodes).forEach(function (n) {
      if (n.nodeName !== "SUMMARY") panel.appendChild(n);
    });
    d.appendChild(panel);
    var t = d.previousElementSibling;
    if (t && !t.matches("details,select,input,button,.er-dd") && !t.querySelector("input,select,details,button")) t.classList.add("er-ms-t");
  }
  document.addEventListener("pointerdown", function (e) {
    document.querySelectorAll("details.er-ms[open]").forEach(function (d) { if (!d.contains(e.target)) d.removeAttribute("open"); });
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key != "Escape") return;
    document.querySelectorAll("details.er-ms[open]").forEach(function (d) {
      d.removeAttribute("open");
      var sm = d.querySelector("summary");
      if (sm) sm.focus();
    });
  });
  function enhanceAll(root) {
    if (openDd && !document.body.contains(openDd.btn)) closeDd();
    root.querySelectorAll("select").forEach(enhance);
    root.querySelectorAll("details").forEach(enhanceMs);
  }
  document.addEventListener("pointerdown", function (e) {
    if (openDd && !openDd.list.contains(e.target) && !openDd.btn.contains(e.target)) closeDd();
  }, true);
  window.addEventListener("scroll", function (e) { if (openDd && !openDd.list.contains(e.target)) closeDd(); }, true);
  window.addEventListener("resize", function () { closeDd(); });

  var app = document.getElementById("app");
  if (!app) return;
  enhanceAll(app);
  new MutationObserver(function () {
    enhanceAll(app);
    if (reduce) return;
    app.querySelectorAll(".big").forEach(countUp);
    var p = app.querySelector(".podium");
    if (p && !p.querySelector(".cf")) confetti(p);
  }).observe(app, { childList: true });
})();
