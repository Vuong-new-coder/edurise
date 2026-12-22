// @10 Khung đăng nhập và dữ liệu học tập
// AuthFX dựng khung và hình động cho trang tài khoản. viewLogin và viewRegister xử lý biểu mẫu.
/* ===================== js/auth-fx.js ===================== */
// Ôn Văn 10 – "trang văn" cho trang đăng nhập / đăng ký.
// Mở trang là tranh tự vẽ: sách mở, bút nghiên, đầm sen. Nghiêng theo chuột, hoa nở theo độ mạnh mật khẩu.
(() => {
  'use strict';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const memory = { kind: null };
  const f = (n) => (Math.round(n * 10) / 10).toString();
  const P = (x, y) => ({ x, y });

  // ----- các mảnh SVG -----
  const ln = (d, cls, dl, t) => `<path pathLength="1" class="g-ln g-d ${cls || ''}" d="${d}" style="--dl:${dl}s${t ? `;--t:${t}s` : ''}"/>`;
  const seg = (a, b, cls, dl, t) => ln(`M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`, cls, dl, t);
  const pt = (p, dl, gold) => `<circle class="g-pt g-pop${gold ? ' g-gold-pt' : ''}" cx="${f(p.x)}" cy="${f(p.y)}" r="6.5" style="--dl:${dl}s"/>`;
  const lb = (p, t, dl, cls) => `<text class="g-lb g-in ${cls || ''}" x="${f(p.x)}" y="${f(p.y)}" text-anchor="middle" dominant-baseline="middle" style="--dl:${dl}s">${t}</text>`;
  const away = (p, o, d) => { const dx = p.x - o.x, dy = p.y - o.y, k = Math.hypot(dx, dy) || 1; return P(p.x + dx / k * d, p.y + dy / k * d); };
  // cung tròn tâm c, bán kính r, từ góc a1 tới a2 (độ, chiều màn hình)
  const arc = (c, r, a1, a2) => {
    const s = P(c.x + r * Math.cos(a1 * Math.PI / 180), c.y + r * Math.sin(a1 * Math.PI / 180));
    const e = P(c.x + r * Math.cos(a2 * Math.PI / 180), c.y + r * Math.sin(a2 * Math.PI / 180));
    let d = a2 - a1; while (d < 0) d += 360;
    return `M${f(s.x)} ${f(s.y)}A${r} ${r} 0 ${d > 180 ? 1 : 0} 1 ${f(e.x)} ${f(e.y)}`;
  };
  const ang = (from, to) => Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;
  // cung nhỏ (≤ 180°) giữa hai hướng a, b
  const angArc = (c, r, a, b) => { let d = b - a; while (d < 0) d += 360; return d <= 180 ? arc(c, r, a, b) : arc(c, r, b, a); };

  // chữ trong hình
  const tx = (x, y, t, dl, size, col) => `<text class="g-fx g-in" x="${x}" y="${y}" text-anchor="middle" style="--dl:${dl}s;font-size:${size}px${col ? ';fill:' + col : ''}">${t}</text>`;
  const fill = (d, col, dl) => `<path class="g-fill g-in" d="${d}" style="--dl:${dl}s;fill:${col}"/>`;

  // Trang 1 – sách mở, hai câu đầu Truyện Kiều
  function sceneBook() {
    const left = 'M300 170C250 135 160 130 70 155L70 435C160 410 250 415 300 450Z';
    const right = 'M300 170C350 135 440 130 530 155L530 435C440 410 350 415 300 450Z';
    return {
      c: P(300, 300),
      cap: 'Trang 1 · Truyện Kiều',
      svg:
        fill(left, 'rgba(242,216,153,.08)', 1.4) + fill(right, 'rgba(143,180,255,.08)', 1.6) +
        ln(left, '', .1, 1.3) + ln(right, '', .4, 1.3) +
        ln('M56 172L56 456C150 432 250 438 300 472C350 438 450 432 544 456L544 172', 'g-gold', 1, 1.2) +
        tx(184, 240, 'Trăm năm', 2, 25) + tx(184, 290, 'trong cõi', 2.3, 25) + tx(184, 340, 'người ta,', 2.6, 25) +
        tx(416, 230, 'Chữ tài', 2.9, 25) + tx(416, 275, 'chữ mệnh', 3.2, 25) + tx(416, 320, 'khéo là', 3.5, 25) + tx(416, 365, 'ghét nhau.', 3.8, 25) +
        `<text class="g-fx g-in" x="300" y="550" text-anchor="middle" style="--dl:4.1s">Nguyễn Du</text>`
    };
  }

  // Trang 2 – bút lông, nghiên mực, nét chữ
  function sceneBrush() {
    const stone = 'M80 440C80 400 250 400 250 440C250 490 80 490 80 440Z';
    const tip = 'M330 340C300 365 292 400 285 430C318 415 348 395 358 365Z';
    return {
      c: P(300, 300),
      cap: 'Trang 2 · Bút nghiên',
      svg:
        fill(stone, 'rgba(143,180,255,.14)', 1) + ln(stone, 'g-blue', .1, 1) + ln('M110 440C110 422 220 422 220 440C220 462 110 462 110 440Z', 'g-blue g-thin', .6, .8) +
        ln('M330 340L478 92M358 365L502 110M478 92C486 78 510 94 502 110', '', .8, 1.1) +
        fill(tip, 'rgba(242,216,153,.35)', 2.2) + ln(tip, 'g-gold', 1.6, .8) +
        ln('M285 430C300 490 390 440 420 470C450 500 500 470 530 440', 'g-gold', 2.4, 1.4) +
        tx(170, 250, 'Văn', 3, 96, '#F2D899') +
        `<text class="g-fx g-in" x="300" y="550" text-anchor="middle" style="--dl:3.8s">Nét chữ, nết người</text>`
    };
  }

  // Trang 3 – trăng, sen và sóng nước
  function sceneLotus() {
    const petals = [
      'M300 400C255 350 265 275 300 230C335 275 345 350 300 400Z',
      'M300 400C235 385 200 330 205 270C260 285 300 340 300 400Z',
      'M300 400C365 385 400 330 395 270C340 285 300 340 300 400Z',
      'M300 400C235 420 170 395 145 345C210 330 270 355 300 400Z',
      'M300 400C365 420 430 395 455 345C390 330 330 355 300 400Z'
    ];
    const wave = (y, x1, dl) => ln(`M${x1} ${y}q30 -14 60 0t60 0t60 0t60 0`, 'g-blue g-thin', dl, 1);
    return {
      c: P(300, 300),
      cap: 'Trang 3 · Sen trong đầm',
      svg:
        fill('M450 70a50 50 0 1 0 1 0Z', 'rgba(242,216,153,.45)', .6) + ln('M450 70a50 50 0 1 0 1 0Z', 'g-gold', .1, 1) +
        petals.map((d, i) => fill(d, 'rgba(255,170,190,.14)', 1.6 + i * .2) + ln(d, i ? '' : 'g-gold', .5 + i * .3, .9)).join('') +
        wave(425, 90, 2.4) + wave(455, 180, 2.7) + wave(485, 130, 3) +
        `<text class="g-fx g-in" x="300" y="545" text-anchor="middle" style="--dl:3.6s;font-size:24px">Trong đầm gì đẹp bằng sen</text>`
    };
  }
  const SCENES = { book: sceneBook, brush: sceneBrush, lotus: sceneLotus };
  const wrap = (sc) => {
    const m = sc.svg.match(/<text class="g-fx g-in" x="300"[\s\S]*?<\/text>$/);
    const fig = m ? sc.svg.slice(0, m.index) : sc.svg, fx = m ? m[0] : '';
    const o = `transform-origin:${f(sc.c.x)}px ${f(sc.c.y)}px`;
    return `<g class="g-enter" style="${o}"><g class="g-rot" style="${o}">${fig}</g></g>${fx}`;
  };

  const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
  const pw = (id, ac) =>
    `<div class="ax-pw"><input id="${id}" class="input mono" type="password" autocomplete="${ac}">` +
    `<button type="button" class="ax-eye" aria-label="Hiện mật khẩu" aria-pressed="false" tabindex="-1">${EYE}</button></div>`;

  // Khung trang. kicker/title/sub phải được escape trước.
  const order = (kind) => kind === 'register' ? ['brush', 'lotus', 'book'] : ['book', 'brush', 'lotus'];
  const starsHtml = () => Array.from({ length: 14 }, (_, i) => {
    const x = (i * 37.7) % 100, y = (i * 61.3 + 13) % 100, d = (i % 7) * 0.6, z = 1 + (i % 3);
    return `<i class="ax-star" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${z}px;height:${z}px;animation-delay:${d}s"></i>`;
  }).join('');
  const html = ({ kind, kicker, title, sub = '', body }) => {
    const sc = SCENES[order(kind)[0]]();
    return `
<section class="ax-stage" data-kind="${kind}">
  <canvas class="ax-net" aria-hidden="true"></canvas>
  <div class="ax-art" aria-hidden="true">
    ${starsHtml()}
    <div class="ax-brand"><span class="ax-logo">10</span><div><b>Ôn Văn 10</b><span class="ax-cap">${sc.cap}</span></div></div>
    <div class="ax-dots">${order(kind).map((k, i) => `<i${i ? '' : ' class="on"'}></i>`).join('')}</div>
    <svg class="ax-geo" viewBox="0 0 600 600">${wrap(sc)}</svg>
    <svg class="ax-poly" viewBox="-50 -50 100 112"><path d="M0 -40L0 -40L0 -40Z"/><text x="0" y="58" text-anchor="middle">MẬT KHẨU</text></svg>
    <div class="ax-bubble"></div>
  </div>
  <div class="ax-room">
    <div class="ax-card">
      <div class="ax-tk-head"><span>${kicker}</span><span class="ax-sbd">SBD <b>— — —</b></span></div>
      <div class="ax-tk-body">
        <h1 class="ax-title">${title}</h1>
        ${sub ? `<p class="ax-sub">${sub}</p>` : ''}
        <div class="ax-body">${body}</div>
      </div>
      <div class="ax-stamp" aria-hidden="true"></div>
    </div>
  </div>
</section>`;
  };

  // bông hoa n cánh (càng mạnh càng nhiều cánh)
  const flowerD = (n) => {
    let d = '';
    for (let i = 0; i < 48; i++) {                    // luôn 48 đỉnh để CSS nội suy mượt
      const a = 2 * Math.PI * i / 48, r = 22 + 18 * Math.abs(Math.cos(a * n / 2));
      d += (i ? 'L' : 'M') + f(r * Math.sin(a)) + ' ' + f(-r * Math.cos(a));
    }
    return d + 'Z';
  };

  function mount(stage, opt = {}) {
    const q = (s) => stage.querySelector(s);
    const card = q('.ax-card'), bubble = q('.ax-bubble'), art = q('.ax-art'), poly = q('.ax-poly'), kind = stage.dataset.kind;
    if (memory.kind && memory.kind !== kind && !still) card.classList.add('ax-flip-in');
    else if (!still) card.classList.add('ax-rise');
    memory.kind = kind;
    let sayT = 0, errT = 0, cyc = 0, idx = 0;
    // quay vòng các hình: xoá – dựng lại hình kế tiếp
    const geo = q('.ax-geo'), cap = q('.ax-cap'), dots = stage.querySelectorAll('.ax-dots i'), list = order(kind);
    if (!still) cyc = setInterval(async () => {
      if (!stage.isConnected) return destroy();
      if (document.hidden || document.documentElement.classList.contains('fx-off')) return;
      idx = (idx + 1) % list.length;
      geo.classList.add('g-out');
      await sleep(650);
      const sc = SCENES[list[idx]]();
      geo.innerHTML = wrap(sc); cap.textContent = sc.cap;
      dots.forEach((d, i) => d.classList.toggle('on', i === idx));
      geo.classList.remove('g-out');
    }, 12000);

    function say(text, ms = 2200) {
      bubble.textContent = text;
      bubble.classList.add('show');
      clearTimeout(sayT);
      sayT = setTimeout(() => bubble.classList.remove('show'), ms);
    }
    if (opt.greet) setTimeout(() => { if (stage.isConnected) say(opt.greet, 2800); }, still ? 200 : 4300);


    // ----- nền: chữ trôi + đốm sáng -----
    const cv = q('.ax-net'), cx = cv.getContext('2d');
    const chu = ['Văn', 'Thơ', 'ă', 'â', 'ê', 'ô', 'ơ', 'ư', 'đ', '“ ”', '…', 'Truyện'].map((t, i) => ({ t, x: (i * .377 + .05) % 1, y: (i * .613 + .1) % 1, s: 18 + (i % 4) * 7 }));
    const N = matchMedia('(max-width: 900px)').matches ? 34 : 78;
    const sao = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .00016, vy: (Math.random() - .5) * .00016, r: .6 + Math.random() * 1.4 }));
    const ptr = { x: -9999, y: -9999, on: false };
    let W = 0, Hh = 0, dpr = 1, raf2 = 0, t0 = performance.now();
    const onPtr = (e) => { const r = stage.getBoundingClientRect(); ptr.x = e.clientX - r.left; ptr.y = e.clientY - r.top; ptr.on = ptr.x >= 0 && ptr.y >= 0 && ptr.x <= W && ptr.y <= Hh; };
    window.addEventListener('pointermove', onPtr, { passive: true });
    function draw(now) {
      if (!stage.isConnected) return destroy();
      raf2 = still ? 0 : requestAnimationFrame(draw);
      if (document.hidden) return;
      const w = stage.clientWidth, h = stage.clientHeight, d = Math.min(2, devicePixelRatio || 1);
      if (w !== W || h !== Hh || d !== dpr) { W = w; Hh = h; dpr = d; cv.width = w * d; cv.height = h * d; }
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, Hh);
      const t = (now - t0) / 1000;
      // chữ trôi chậm lên trên
      cx.fillStyle = 'rgba(242,216,153,.16)';
      for (const c of chu) {
        const y = ((c.y - t * .008) % 1 + 1) % 1;
        cx.font = `italic ${c.s}px "Playfair Display", serif`;
        cx.fillText(c.t, c.x * W, y * Hh);
      }
      // chòm sao
      const P2 = sao.map((o) => {
        if (!still) { o.x += o.vx * 16; o.y += o.vy * 16; if (o.x < 0 || o.x > 1) o.vx *= -1; if (o.y < 0 || o.y > 1) o.vy *= -1; }
        let x = o.x * W, y = o.y * Hh;
        if (ptr.on) { const dx = ptr.x - x, dy = ptr.y - y, dd = Math.hypot(dx, dy); if (dd < 180) { x += dx * (1 - dd / 180) * .22; y += dy * (1 - dd / 180) * .22; } }
        return [x, y, o.r];
      });
      for (let i = 0; i < P2.length; i++) {
        cx.fillStyle = `rgba(233,227,214,${(.35 + .3 * Math.sin(t * 1.3 + i)).toFixed(3)})`;
        cx.beginPath(); cx.arc(P2[i][0], P2[i][1], P2[i][2], 0, 6.2832); cx.fill();
      }
    }
    // bản nhẹ: không chạy canvas nền
    // nghiêng theo chuột
    const onMove = (e) => {
      if (!stage.isConnected) return destroy();
      if (still) return;
      const r = art.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      const y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
      stage.style.setProperty('--mx', x.toFixed(3)); stage.style.setProperty('--my', y.toFixed(3));
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // hiện / ẩn mật khẩu
    stage.querySelectorAll('.ax-eye').forEach((b) => {
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', () => {
        const inp = b.previousElementSibling, show = inp.type === 'password';
        inp.type = show ? 'text' : 'password';
        b.setAttribute('aria-pressed', String(show));
        b.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
        inp.focus();
      });
    });

    // số báo danh nhảy theo tên đăng nhập
    const sbdIn = q('[data-sbd]'), sbdOut = q('.ax-sbd b');
    if (sbdIn) {
      const upd = () => {
        const v = sbdIn.value.trim().toLowerCase();
        let hsh = 2166136261;
        for (const ch of v) hsh = Math.imul(hsh ^ ch.codePointAt(0), 16777619);
        sbdOut.textContent = v ? String((hsh >>> 0) % 1e6).padStart(6, '0') : '— — —';
      };
      sbdIn.addEventListener('input', upd); upd();
    }

    function confetti() {
      if (still) return;
      const r = art.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const cx = r.left - sr.left + r.width / 2, cy = r.top - sr.top + r.height / 2;
      for (let i = 0; i < 34; i++) {
        const el = document.createElement('i'), a = Math.random() * Math.PI * 2, d = 120 + Math.random() * 260;
        el.className = 'ax-confetti ' + ['', 'c-c', 'c-t'][i % 3];
        el.style.left = cx + 'px'; el.style.top = cy + 'px';
        el.style.setProperty('--x', (Math.cos(a) * d).toFixed(0) + 'px');
        el.style.setProperty('--y', (Math.sin(a) * d).toFixed(0) + 'px');
        el.style.setProperty('--r', (Math.random() * 540 - 270).toFixed(0) + 'deg');
        el.style.animationDelay = (Math.random() * 0.15).toFixed(2) + 's';
        stage.appendChild(el);
        setTimeout(() => el.remove(), 1600);
      }
    }

    function destroy() {
      clearTimeout(sayT); clearTimeout(errT); clearInterval(cyc); cancelAnimationFrame(raf2);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointermove', onPtr);
    }

    return {
      get on() { return true; },
      turnOn() {},
      say,
      // độ mạnh mật khẩu 0 (trống) … 5 (rất mạnh): hoa thêm cánh
      setStrength(s) {
        if (!s) { poly.classList.remove('show'); return; }
        poly.classList.add('show');
        poly.querySelector('path').setAttribute('d', flowerD([3, 3, 4, 5, 6, 8][Math.max(1, Math.min(5, s))]));
      },
      setPower() {},
      fail(msg) {
        stage.classList.remove('g-err'); void stage.offsetWidth; stage.classList.add('g-err');
        clearTimeout(errT); errT = setTimeout(() => stage.classList.remove('g-err'), 700);
        card.classList.remove('ax-shake'); void card.offsetWidth; card.classList.add('ax-shake');
        say(msg || 'Ối… sai rồi', 2400);
      },
      async success(stampHtml, msg) {
        stage.classList.add('g-win');
        confetti();
        const st = q('.ax-stamp');
        st.innerHTML = stampHtml;
        await sleep(still ? 0 : 160);
        st.classList.add('show');
        if (msg) say(msg, 2400);
        await sleep(still ? 250 : 1250);
      },
      destroy
    };
  }

  window.AuthFX = { html, mount, pw };
})();