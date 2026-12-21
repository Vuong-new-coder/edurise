// @10 Khung đăng nhập và dữ liệu học tập
// AuthFX dựng khung và hình động cho trang tài khoản. viewLogin và viewRegister xử lý biểu mẫu.
/* ===================== js/auth-fx.js ===================== */
// Ôn Toán 10 – "bảng hình học" cho trang đăng nhập / đăng ký.
// Mở trang là hình tự dựng như vẽ bằng compa: đường tròn – tam giác nội tiếp – góc – tiếp tuyến (đăng nhập),
// hệ trục – parabol – đường thẳng – giao điểm (đăng ký). Nghiêng theo chuột, đa giác lớn dần theo độ mạnh mật khẩu.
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

  // Hình 1 – đường tròn ngoại tiếp, góc nội tiếp = ½ góc ở tâm, đường cao, tiếp tuyến
  function sceneCircle() {
    const O = P(300, 290), R = 190;
    const at = (deg) => P(O.x + R * Math.cos(deg * Math.PI / 180), O.y - R * Math.sin(deg * Math.PI / 180));
    const A = at(100), B = at(215), C = at(330);
    // chân đường cao từ A xuống BC
    const bc = P(C.x - B.x, C.y - B.y), t = ((A.x - B.x) * bc.x + (A.y - B.y) * bc.y) / (bc.x * bc.x + bc.y * bc.y);
    const H = P(B.x + bc.x * t, B.y + bc.y * t);
    const u = P((C.x - B.x) / Math.hypot(bc.x, bc.y), (C.y - B.y) / Math.hypot(bc.x, bc.y)), n = P(-u.y, u.x);
    const sq = 13, s1 = P(H.x - u.x * sq, H.y - u.y * sq), s2 = P(s1.x + n.x * -sq, s1.y + n.y * -sq), s3 = P(H.x + n.x * -sq, H.y + n.y * -sq);
    // tiếp tuyến tại A
    const oa = P((A.x - O.x) / R, (A.y - O.y) / R), tg = P(-oa.y, oa.x);
    const T1 = P(A.x - tg.x * 170, A.y - tg.y * 170), T2 = P(A.x + tg.x * 170, A.y + tg.y * 170);
    const cA = ang(C, A), cB = ang(C, B), oA = ang(O, A), oB = ang(O, B);
    const compass = `<g class="g-compass" style="transform-origin:${O.x}px ${O.y}px;animation:g-compass 1.5s ease .1s forwards, g-spin 1.3s cubic-bezier(.65,0,.35,1) .1s forwards">
      <path d="M${O.x} ${O.y}L${O.x + R / 2} ${O.y - 92}L${O.x + R} ${O.y}" fill="none" stroke="#F2D899" stroke-width="3" stroke-linecap="round"/>
      <circle cx="${O.x + R / 2}" cy="${O.y - 92}" r="7" fill="#C9A45C"/><rect x="${O.x + R / 2 - 3}" y="${O.y - 112}" width="6" height="18" rx="3" fill="#C9A45C"/>
      <circle cx="${O.x + R}" cy="${O.y}" r="4" fill="#fff"/></g>`;
    return {
      c: O,
      cap: 'Hình 1 · Đường tròn ngoại tiếp',
      svg:
        `<path class="g-fill g-in" d="M${f(A.x)} ${f(A.y)}L${f(B.x)} ${f(B.y)}L${f(C.x)} ${f(C.y)}Z" style="--dl:2.3s"/>` +
        `<circle pathLength="1" class="g-ln g-d" cx="${O.x}" cy="${O.y}" r="${R}" style="--dl:.1s;--t:1.3s"/>` + compass +
        seg(A, B, '', 1.3, .55) + seg(B, C, '', 1.6, .55) + seg(C, A, '', 1.9, .55) +
        seg(O, A, 'g-thin g-dash', 2.5) + seg(O, B, 'g-thin g-dash', 2.55) +
        ln(angArc(C, 40, cA, cB), 'g-gold', 2.8, .5) +
        ln(angArc(O, 34, oA, oB), 'g-gold', 2.95, .5) +
        seg(A, H, 'g-blue g-thin', 3.1, .5) + ln(`M${f(s1.x)} ${f(s1.y)}L${f(s2.x)} ${f(s2.y)}L${f(s3.x)} ${f(s3.y)}`, 'g-blue g-thin', 3.5, .3) +
        seg(T1, T2, 'g-blue', 3.3, .7) +
        pt(O, .25, true) + pt(A, 1.3) + pt(B, 1.6) + pt(C, 1.9) + pt(H, 3.5) +
        lb(away(A, O, 30), 'A', 1.45) + lb(away(B, O, 30), 'B', 1.75) + lb(away(C, O, 30), 'C', 2.05) +
        lb(P(O.x + 20, O.y + 22), 'O', .5) + lb(P(H.x + 14, H.y + 22), 'H', 3.6, 'g-sm') +
        `<text class="g-fx g-in" x="300" y="560" text-anchor="middle" style="--dl:3.9s">∠AOB = 2·∠ACB</text>`
    };
  }

  // Hình 2 – hệ trục, parabol y = x², đường thẳng y = x + 2, hai giao điểm
  function scenePara() {
    const O = P(300, 440), u = 52;
    const at = (x, y) => P(O.x + x * u, O.y - y * u);
    let par = '';
    for (let i = 0; i <= 60; i++) { const x = -2.7 + 5.4 * i / 60, p = at(x, x * x); par += (i ? 'L' : 'M') + f(p.x) + ' ' + f(p.y); }
    const L1 = at(-3.4, -1.4), L2 = at(2.95, 4.95), I1 = at(-1, 1), I2 = at(2, 4);
    let ticks = '';
    for (let k = -4; k <= 4; k++) if (k) { const p = at(k, 0); ticks += `M${f(p.x)} ${O.y - 5}L${f(p.x)} ${O.y + 5}`; }
    for (let k = 1; k <= 7; k++) { const p = at(0, k); ticks += `M${O.x - 5} ${f(p.y)}L${O.x + 5} ${f(p.y)}`; }
    const proj = (p, dl) => seg(p, P(p.x, O.y), 'g-thin g-dash', dl) + seg(p, P(O.x, p.y), 'g-thin g-dash', dl + .05);
    return {
      c: P(300, 300),
      cap: 'Hình 2 · Parabol & đường thẳng',
      svg:
        ln(`M60 ${O.y}L548 ${O.y}M538 ${O.y - 7}L550 ${O.y}L538 ${O.y + 7}`, 'g-thin', .1, .9) +
        ln(`M${O.x} 560L${O.x} 40M${O.x - 7} 52L${O.x} 38L${O.x + 7} 52`, 'g-thin', .3, .9) +
        `<path class="g-ln g-thin g-in" d="${ticks}" style="--dl:.9s"/>` +
        lb(P(546, O.y + 24), 'x', 1, 'g-sm') + lb(P(O.x - 20, 46), 'y', 1.05, 'g-sm') + lb(P(O.x - 16, O.y + 22), 'O', 1.1, 'g-sm') +
        ln(par, 'g-gold', 1.2, 1.4) + seg(L1, L2, 'g-blue', 2.2, .9) +
        proj(I1, 3) + proj(I2, 3.05) +
        pt(I1, 3.1) + pt(I2, 3.2) + pt(O, 1.2, true) +
        lb(P(I1.x - 24, I1.y - 20), 'M', 3.3) + lb(P(I2.x + 26, I2.y + 6), 'N', 3.4) +
        lb(P(at(-1, 0).x, O.y + 26), '−1', 3.35, 'g-sm') + lb(P(at(2, 0).x, O.y + 26), '2', 3.4, 'g-sm') +
        `<text class="g-fx g-in" x="${f(at(-2.3, 6.4).x)}" y="${f(at(-2.3, 6.4).y)}" text-anchor="middle" style="--dl:2.6s;font-size:22px">y = x²</text>` +
        `<text class="g-fx g-in" x="${f(at(2.1, 5.6).x)}" y="${f(at(2.1, 5.6).y)}" text-anchor="middle" style="--dl:2.9s;font-size:22px;fill:#8FB4FF">y = x + 2</text>` +
        `<text class="g-fx g-in" x="300" y="592" text-anchor="middle" style="--dl:3.8s">x² = x + 2  ⇔  x = −1 ; x = 2</text>`
    };
  }

  // Hình 3 – định lý Pi-ta-go: tam giác vuông và ba hình vuông dựng trên ba cạnh
  function scenePy() {
    const C = P(250, 380), A = P(250, 220), B = P(370, 380);           // vuông tại C, a = 120 (CB), b = 160 (CA)... tỉ lệ 3:4:5
    const sqPath = (p, q, out) => {                                  // hình vuông trên đoạn pq, về phía 'out'
      const v = P(q.x - p.x, q.y - p.y), n = P(-v.y, v.x);
      const s = (n.x * (out.x - p.x) + n.y * (out.y - p.y)) > 0 ? 1 : -1;
      const r = P(q.x + n.x * s, q.y + n.y * s), t = P(p.x + n.x * s, p.y + n.y * s);
      return { d: `M${f(p.x)} ${f(p.y)}L${f(q.x)} ${f(q.y)}L${f(r.x)} ${f(r.y)}L${f(t.x)} ${f(t.y)}Z`, c: P((p.x + r.x) / 2, (p.y + r.y) / 2) };
    };
    const sa = sqPath(C, B, P(310, 600)), sb = sqPath(C, A, P(0, 300)), sc = sqPath(A, B, P(600, 0));
    const fill = (d, col, dl) => `<path class="g-fill g-in" d="${d}" style="--dl:${dl}s;fill:${col}"/>`;
    const lbS = (p, t, dl) => `<text class="g-fx g-in" x="${f(p.x)}" y="${f(p.y)}" text-anchor="middle" dominant-baseline="middle" style="--dl:${dl}s;font-size:24px">${t}</text>`;
    return {
      c: P(310, 330),
      cap: 'Hình 3 · Định lý Pi-ta-go',
      svg:
        seg(C, A, '', .1, .5) + seg(C, B, '', .5, .5) + seg(A, B, 'g-gold', .9, .6) +
        ln(`M${C.x} ${C.y - 16}L${C.x + 16} ${C.y - 16}L${C.x + 16} ${C.y}`, 'g-thin', 1.3, .3) +
        fill(sa.d, 'rgba(143,180,255,.10)', 2) + ln(sa.d, 'g-blue', 1.6, .9) +
        fill(sb.d, 'rgba(143,180,255,.10)', 2.4) + ln(sb.d, 'g-blue', 2, .9) +
        fill(sc.d, 'rgba(242,216,153,.10)', 3) + ln(sc.d, 'g-gold', 2.5, 1.1) +
        pt(A, .1) + pt(B, .5) + pt(C, .1, true) +
        lb(P(A.x - 22, A.y - 6), 'A', .3) + lb(P(B.x + 14, B.y + 22), 'B', .7) + lb(P(C.x - 20, C.y + 20), 'C', .3) +
        lbS(sa.c, 'a²', 2.3) + lbS(sb.c, 'b²', 2.7) + lbS(sc.c, 'c²', 3.3) +
        `<text class="g-fx g-in" x="300" y="585" text-anchor="middle" style="--dl:3.7s">a² + b² = c²</text>`
    };
  }
  const SCENES = { circle: sceneCircle, para: scenePara, py: scenePy };
  const wrap = (sc) => {
    const m = sc.svg.match(/<text class="g-fx g-in" x="300"[\s\S]*?<\/text>$/);
    const fig = m ? sc.svg.slice(0, m.index) : sc.svg, fx = m ? m[0] : '';
    const o = `transform-origin:${f(sc.c.x)}px ${f(sc.c.y)}px`;
    return `<g class="g-enter" style="${o}"><g class="g-rot" style="${o}">${fig}</g></g>${fx}`;
  };

  const FLOATS = [
    ['f-c', 9, 70, 70, 18, '-24px', '30deg'], ['', 82, 12, 54, 22, '-14px', '60deg'], ['f-tri', 12, 18, 0, 20, '-30px', '-40deg'],
    ['f-c', 86, 78, 120, 26, '-10px', '20deg'], ['', 66, 86, 34, 15, '-26px', '-70deg'], ['f-tri', 74, 40, 0, 24, '-16px', '50deg']
  ];
  const floatsHtml = () => FLOATS.map(([c, x, y, s, sp, k, r]) =>
    `<i class="ax-float ${c}" style="left:${x}%;top:${y}%;width:${s}px;height:${s}px;--s:${sp}s;--k:${k};--r:${r}${c ? '' : ';border-radius:8px'}"></i>`).join('');

  const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>';
  const pw = (id, ac) =>
    `<div class="ax-pw"><input id="${id}" class="input mono" type="password" autocomplete="${ac}">` +
    `<button type="button" class="ax-eye" aria-label="Hiện mật khẩu" aria-pressed="false" tabindex="-1">${EYE}</button></div>`;

  // Khung trang. kicker/title/sub phải được escape trước.
  const order = (kind) => kind === 'register' ? ['para', 'py', 'circle'] : ['circle', 'py', 'para'];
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
    ${starsHtml()}${floatsHtml()}
    <div class="ax-brand"><span class="ax-logo">10</span><div><b>Ôn Toán 10</b><span class="ax-cap">${sc.cap}</span></div></div>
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

  // đa giác đều n cạnh (n ≥ 3), bán kính 40
  const polyD = (n) => {
    let d = '';
    for (let i = 0; i < 24; i++) {                    // luôn 24 đỉnh để CSS nội suy mượt giữa các hình
      const k = Math.floor(i * n / 24), fr = (i * n / 24) - k;
      const a1 = -Math.PI / 2 + 2 * Math.PI * k / n, a2 = -Math.PI / 2 + 2 * Math.PI * (k + 1) / n;
      const x = 40 * (Math.cos(a1) * (1 - fr) + Math.cos(a2) * fr), y = 40 * (Math.sin(a1) * (1 - fr) + Math.sin(a2) * fr);
      d += (i ? 'L' : 'M') + f(x) + ' ' + f(y);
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


    // ----- nền: chòm sao nối điểm (kéo về phía chuột) + khối 20 mặt 3D xoay -----
    const cv = q('.ax-net'), cx = cv.getContext('2d');
    const PHI = (1 + Math.sqrt(5)) / 2;
    const V = [[-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0], [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI], [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1]];
    const E = [];
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) {
      const d = Math.hypot(V[i][0] - V[j][0], V[i][1] - V[j][1], V[i][2] - V[j][2]);
      if (Math.abs(d - 2) < 0.01) E.push([i, j]);
    }
    const N = matchMedia('(max-width: 900px)').matches ? 34 : 78;
    const sao = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .00016, vy: (Math.random() - .5) * .00016, r: .6 + Math.random() * 1.4 }));
    const ptr = { x: -9999, y: -9999, on: false };
    let W = 0, Hh = 0, dpr = 1, raf2 = 0, t0 = performance.now(), rx = 0, ry = 0;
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
      // khối 20 mặt sau bảng hình
      const ar = art.getBoundingClientRect(), sr = stage.getBoundingClientRect();
      const ocx = ar.left - sr.left + ar.width / 2, ocy = ar.top - sr.top + ar.height / 2, S = Math.min(ar.width, ar.height) * .27;
      const mx = parseFloat(stage.style.getPropertyValue('--mx')) || 0, my = parseFloat(stage.style.getPropertyValue('--my')) || 0;
      rx += ((t * .18 + my * .5) - rx) * .05; ry += ((t * .26 + mx * .6) - ry) * .05;
      const cxr = Math.cos(rx), sxr = Math.sin(rx), cyr = Math.cos(ry), syr = Math.sin(ry);
      const pr = V.map(([x, y, z]) => {
        const x1 = x * cyr + z * syr, z1 = -x * syr + z * cyr;
        const y2 = y * cxr - z1 * sxr, z2 = y * sxr + z1 * cxr;
        const k = 4.2 / (4.2 + z2);
        return [ocx + x1 * S * k, ocy + y2 * S * k, z2];
      });
      cx.lineWidth = 1.2;
      for (const [i, j] of E) {
        const zz = (pr[i][2] + pr[j][2]) / 2, a = .05 + (1.8 - zz) * .055;
        cx.strokeStyle = `rgba(242,216,153,${Math.max(.03, Math.min(.26, a)).toFixed(3)})`;
        cx.beginPath(); cx.moveTo(pr[i][0], pr[i][1]); cx.lineTo(pr[j][0], pr[j][1]); cx.stroke();
      }
      for (const p of pr) { cx.fillStyle = `rgba(255,240,210,${Math.max(.08, .32 - p[2] * .1).toFixed(3)})`; cx.beginPath(); cx.arc(p[0], p[1], 2.2, 0, 6.2832); cx.fill(); }
      // chòm sao
      const P2 = sao.map((o) => {
        if (!still) { o.x += o.vx * 16; o.y += o.vy * 16; if (o.x < 0 || o.x > 1) o.vx *= -1; if (o.y < 0 || o.y > 1) o.vy *= -1; }
        let x = o.x * W, y = o.y * Hh;
        if (ptr.on) { const dx = ptr.x - x, dy = ptr.y - y, dd = Math.hypot(dx, dy); if (dd < 180) { x += dx * (1 - dd / 180) * .22; y += dy * (1 - dd / 180) * .22; } }
        return [x, y, o.r];
      });
      const L = Math.min(150, Math.max(110, W / 10));
      for (let i = 0; i < P2.length; i++) {
        for (let j = i + 1; j < P2.length; j++) {
          const dx = P2[i][0] - P2[j][0], dy = P2[i][1] - P2[j][1], dd = dx * dx + dy * dy;
          if (dd < L * L) { cx.strokeStyle = `rgba(143,180,255,${(.16 * (1 - Math.sqrt(dd) / L)).toFixed(3)})`; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(P2[i][0], P2[i][1]); cx.lineTo(P2[j][0], P2[j][1]); cx.stroke(); }
        }
        if (ptr.on) {
          const dx = P2[i][0] - ptr.x, dy = P2[i][1] - ptr.y, dd = Math.hypot(dx, dy);
          if (dd < 170) { cx.strokeStyle = `rgba(242,216,153,${(.35 * (1 - dd / 170)).toFixed(3)})`; cx.beginPath(); cx.moveTo(P2[i][0], P2[i][1]); cx.lineTo(ptr.x, ptr.y); cx.stroke(); }
        }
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
      // độ mạnh mật khẩu 0 (trống) … 5 (rất mạnh): đa giác thêm cạnh, mạnh nhất thành hình tròn
      setStrength(s) {
        if (!s) { poly.classList.remove('show'); return; }
        poly.classList.add('show');
        poly.querySelector('path').setAttribute('d', polyD([3, 3, 4, 5, 6, 24][Math.max(1, Math.min(5, s))]));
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