/*
 * The résumé as a journey through time.
 *
 * Scrolling moves you forward month by month: the view stays put and the
 * world (a launch range at night, ruled in years and months) slides right
 * to left. A dial at the bottom middle shows the date you're at; a card
 * shows the role, milestone or launch you've reached; the sky view at the
 * top shows the whole career and where you are in it (click or drag it to
 * travel). The sky lightens from night in 2012 toward dawn by today.
 *
 * At each launch the date holds on the launch month and your scrolling
 * drives the launch itself: countdown, ignition, liftoff, the climb, the
 * trail drifting away, go-live. Everything on screen is computed from the
 * scroll position alone (including every puff of smoke), so scrolling
 * backwards plays it exactly in reverse.
 *
 * All of it is read from the résumé on this page: roles from .employer /
 * .job, launches from figure.launch, milestones from [data-milestone]. The
 * text stays in the page for screen readers and printing. ?view=text shows
 * the text; reduced motion starts there, with a link to the timeline.
 */
(function () {
  'use strict';

  const params = new URLSearchParams(location.search);
  const html = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ui = document.querySelector('.journey-ui');
  const want = params.get('view');
  if (!ui || !window.Path2D || want === 'text' || (reduced && want !== 'timeline')) {
    html.classList.add('text-view');
    return;
  }
  html.classList.add('journey');
  ui.hidden = false;

  // ---------------------------------------------------------------------------
  // Time is measured in months from January 2012.

  const Y0 = 2012;
  const MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const today = new Date();
  const NOW = (today.getFullYear() - Y0) * 12 + today.getMonth() + 0.5;

  function parseMonth(s) {
    if (!s) return null;
    if (/present/i.test(s)) return NOW;
    let m = s.match(/(\d{4})-(\d{2})/);
    if (m) return (+m[1] - Y0) * 12 + (+m[2] - 1);
    m = s.match(/([A-Za-z]+)\.?\s+(\d{4})/);
    if (m && MON[m[1].slice(0, 3).toLowerCase()] !== undefined) return (+m[2] - Y0) * 12 + MON[m[1].slice(0, 3).toLowerCase()];
    return null;
  }
  function label(m) {
    const k = Math.floor(m + 1e-6);
    return SHORT[((k % 12) + 12) % 12] + ' ' + (Y0 + Math.floor(k / 12));
  }

  // ---------------------------------------------------------------------------
  // What happened when, read from the résumé.

  const orgs = [], roles = [], launches = [], milestones = [];
  document.querySelectorAll('#content .employer').forEach(function (emp) {
    const org = {
      name: emp.querySelector('.org').textContent.trim(),
      logo: (emp.querySelector('.org img') || {}).src || null,
      color: emp.getAttribute('data-color') || '#8fa0c8', start: Infinity, end: -Infinity
    };
    emp.querySelectorAll('.job').forEach(function (job) {
      const parts = (job.querySelector('.dates') || { textContent: '' }).textContent.split(/[–-]/);
      const start = parseMonth(parts[0]), end = parts[1] ? parseMonth(parts[1]) : start + 4;
      if (start === null) return;
      roles.push({
        org: org, title: job.querySelector('h4').textContent.trim(), dates: job.querySelector('.dates').textContent.trim(),
        start: start, end: end === null ? start + 1 : end,
        bullets: Array.prototype.map.call(job.querySelectorAll(':scope > ul > li'), function (li) { return li.textContent.trim(); })
      });
      org.start = Math.min(org.start, start); org.end = Math.max(org.end, end || start);
    });
    orgs.push(org);
  });
  orgs.sort(function (a, b) { return a.start - b.start; });
  roles.sort(function (a, b) { return a.start - b.start; });

  document.querySelectorAll('#content figure.launch').forEach(function (f) {
    const t = f.querySelector('time');
    const m = parseMonth(t && t.getAttribute('datetime'));
    if (m === null) return;
    const facts = [];
    f.querySelectorAll('dt').forEach(function (dt) { facts.push([dt.textContent.trim(), dt.nextElementSibling.textContent.trim()]); });
    launches.push({
      name: f.getAttribute('data-launch'), m: m + 0.5, when: t.textContent.trim(),
      color: f.getAttribute('data-color') || '#3b6fd8',
      wordmark: f.getAttribute('data-wordmark'), logoSrc: f.getAttribute('data-logo'), wide: f.hasAttribute('data-logo-wide'),
      plaque: f.getAttribute('data-plaque'),
      facts: facts.filter(function (x) { return x[0] !== 'Go-live'; })
    });
  });
  launches.sort(function (a, b) { return a.m - b.m; });
  document.querySelectorAll('#content [data-milestone]').forEach(function (el) {
    const m = parseMonth(el.getAttribute('data-milestone'));
    if (m !== null) milestones.push({ m: m + 0.5, title: el.getAttribute('data-title'), text: el.textContent.replace(/^[^:]*:\s*/, '').trim() });
  });
  const about = document.querySelector('#about > p');
  const skills = Array.prototype.map.call(document.querySelectorAll('#content .skills li'), function (li) { return li.textContent.trim(); });
  const interests = Array.prototype.map.call(document.querySelectorAll('#content .interests li'), function (li) { return li.textContent.trim(); });
  const contact = document.querySelector('#about li:last-child');

  const M0 = Math.floor(roles[0].start) - 2.5;         // a little before it all starts, so the opening is clear (mid-month, like every stop)
  const M1 = Math.max(NOW, launches.length ? launches[launches.length - 1].m + 2 : NOW);
  // Which way time runs as you scroll: oldest first (1), or newest first
  // (-1), like a résumé. ?order= sets it; otherwise the visitor's last choice.
  let order = params.get('order');
  try { if (!order) order = localStorage.getItem('journey-order'); } catch (e) { /* storage blocked */ }
  const DIR = order === 'newest' ? -1 : 1;
  const START = DIR > 0 ? M0 : M1, FINISH = DIR > 0 ? M1 : M0;
  const barclays = orgs.length > 1 ? orgs[1] : null;   // the move between organizations
  const barclaysLogo = barclays && barclays.logo;

  // ---------------------------------------------------------------------------
  // Scroll → time and place. Moving a month costs SPM px of scroll. Some
  // moments hold still so there's room to take them in: the opening (the
  // current role), graduation, the move between organizations, and the end.
  //
  // The launches are one scene. The four pads stand side by side (the years
  // between them are squeezed together on the ground), so as you arrive the
  // group slides in and stops, centred. Then each stretch of scrolling
  // launches the next rocket, in the order you're travelling, and the date
  // steps to that launch.

  const SPM = 64;
  const LORD = DIR > 0 ? launches.slice() : launches.slice().reverse();   // launches in travel order
  const LA = launches.length ? launches[0].m : 0, LZ = launches.length ? launches[launches.length - 1].m : 0;
  const PER_LAUNCH = 2300, GLIDE = 900;
  let SP = 240;                     // px between pads; set by layout()

  // World x (px) of a month. Between the first and last launch, each gap
  // between launches is squeezed to SP.
  function XW(mm) {
    if (!launches.length || mm <= LA) return mm * WPM;
    const n = launches.length;
    if (mm >= LZ) return LA * WPM + (n - 1) * SP + (mm - LZ) * WPM;
    for (let i = 0; i < n - 1; i++) {
      const a = launches[i].m, b = launches[i + 1].m;
      if (mm <= b) return LA * WPM + i * SP + (mm - a) / (b - a) * SP;
    }
    return LZ * WPM;
  }
  const inSpan = function (mm) { return launches.length > 1 && mm > LA + 1e-6 && mm < LZ - 1e-6; };

  let segs = [], TOTAL = 0, sceneSeg = null;
  function buildSegs() {
    const stops = [{ m: START, len: 760, kind: 'intro', pr: 0 }];
    milestones.forEach(function (x) { stops.push({ m: x.m, len: 650, kind: 'milestone', data: x, pr: 1 }); });
    if (barclays) stops.push({ m: barclays.start + 0.5, len: 900, kind: 'switch', pr: 1 });
    if (launches.length) stops.push({ m: LORD[0].m, kind: 'scene', pr: 1 });
    if (DIR > 0) stops.push({ m: M1, len: 1100, kind: 'end', pr: 2 });
    else stops.push({ m: M0, len: 1100, kind: 'origin', pr: 2 });
    stops.sort(function (a, b) { return DIR * (a.m - b.m) || a.pr - b.pr; });
    segs = []; sceneSeg = null;
    let S = 0, cur = START;
    const push = function (g) { g.i = segs.length; g.s0 = S; g.s1 = S + g.len; S += g.len; segs.push(g); };
    stops.forEach(function (h) {
      if (DIR * (h.m - cur) > 0) { push({ kind: 'move', len: Math.abs(h.m - cur) * SPM, m0: cur, m1: h.m }); cur = h.m; }
      if (h.kind !== 'scene') { push({ kind: h.kind, len: h.len, m0: h.m, m1: h.m, x0: XW(h.m), x1: XW(h.m), data: h.data }); return; }
      // The launch scene: glide in until the group is centred, launch them
      // one by one, then glide on past the last pad.
      const xc = (XW(LA) + XW(LZ)) / 2, first = LORD[0], last = LORD[LORD.length - 1];
      push({ kind: 'glide', len: GLIDE, m0: first.m, m1: first.m, x0: XW(first.m), x1: xc });
      push({ kind: 'scene', len: PER_LAUNCH * LORD.length, m0: first.m, m1: last.m, x0: xc, x1: xc });
      sceneSeg = segs[segs.length - 1];
      push({ kind: 'glide', len: GLIDE, m0: last.m, m1: last.m, x0: xc, x1: XW(last.m) });
      cur = last.m;
    });
    TOTAL = S;
  }

  function at(s) {
    s = Math.max(0, Math.min(TOTAL, s));
    let g = segs[segs.length - 1];
    for (let i = 0; i < segs.length; i++) if (s <= segs[i].s1) { g = segs[i]; break; }
    const u = g.s1 > g.s0 ? (s - g.s0) / (g.s1 - g.s0) : 0;
    const st = { seg: g, u: u, m: g.m0 + (g.m1 - g.m0) * u };
    st.cam = g.kind === 'move' ? XW(st.m) : g.x0 + (g.x1 - g.x0) * u;
    if (g.kind === 'scene') {
      // Which launch is up, and the date is its date.
      st.k = Math.min(LORD.length - 1, Math.floor(u * LORD.length));
      st.m = LORD[st.k].m;
    }
    return st;
  }
  // How far along launch l is (0 on the pad, 1 gone), at state st.
  function progressOf(l, st) {
    if (!sceneSeg) return 0;
    if (st.seg === sceneSeg) return clamp01(st.u * LORD.length - LORD.indexOf(l));
    return st.seg.i > sceneSeg.i ? 1 : 0;
  }
  function scrollFor(m) {
    if (sceneSeg) {
      const j = LORD.findIndex(function (l) { return Math.abs(l.m - m) < 1e-6; });
      if (j >= 0) return sceneSeg.s0 + j * PER_LAUNCH + 1;
      if (inSpan(m)) return sceneSeg.s0;
    }
    for (let i = 0; i < segs.length; i++) {
      const g = segs[i];
      if (g.kind === 'move' && m >= Math.min(g.m0, g.m1) && m <= Math.max(g.m0, g.m1)) return g.s0 + Math.abs(m - g.m0) * SPM;
      if (g.kind !== 'move' && g.kind !== 'glide' && g.kind !== 'scene' && Math.abs(m - g.m0) < 1e-6) return g.s0;
    }
    return DIR * (m - START) <= 0 ? 0 : TOTAL;
  }

  const spacer = document.createElement('div');
  spacer.className = 'j-spacer';
  document.body.appendChild(spacer);

  // ---------------------------------------------------------------------------
  // Drawing helpers.

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex(c) { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a === undefined ? 1 : a) + ')'; }
  function ramp(stops, t) {
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i];
      return mix(a[1], b[1], (t - a[0]) / (b[0] - a[0]));
    }
    return stops[stops.length - 1][1];
  }
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp01(x); return x * x * (3 - 2 * x); }
  const DISPLAY = '"Big Shoulders Display", "Arial Narrow", sans-serif';

  // The sky from deep night (2012) to a warm pre-dawn (today).
  const SKY_TOP = [[0, hex('#02040b')], [0.55, hex('#060b22')], [1, hex('#121a44')]];
  const SKY_MID = [[0, hex('#050a1a')], [0.55, hex('#0d1838')], [1, hex('#3b2d63')]];
  const SKY_LOW = [[0, hex('#0a1330')], [0.55, hex('#1b2b5c')], [1, hex('#e4875a')]];

  // A soft puff of smoke, drawn once and stamped many times.
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  (function () {
    const g = puff.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  })();
  // Tinted copies: cool smoke, and smoke lit by the flame.
  function tinted(color) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.drawImage(puff, 0, 0);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, 64, 64);
    return c;
  }
  const puffCool = tinted('#8d97ad'), puffWarm = tinted('#ffc78a');

  const images = {};
  function img(src) {
    if (!src) return null;
    if (!images[src]) { const i = new Image(); i.src = src; i.onload = function () { dirty = true; }; images[src] = i; }
    return images[src].complete && images[src].naturalWidth ? images[src] : null;
  }

  // ---------------------------------------------------------------------------
  // Layout.

  const cv = ui.querySelector('.j-world'), g = cv.getContext('2d');
  let W = 0, H = 0, DPR = 1, GROUND = 0, WPM = 150, RH = 220, phone = false;
  let stars = [], hills1 = [], hills2 = [];

  function layout() {
    W = window.innerWidth; H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 1.75);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    phone = W < 760;
    GROUND = Math.round(H * (phone ? 0.78 : 0.73));
    WPM = phone ? 96 : 150;
    // Four pads side by side, centred: spacing, and rockets sized to fit.
    SP = Math.round(phone ? W * 0.235 : Math.min(W * 0.17, 290));
    RH = Math.round(Math.min(H * (phone ? 0.3 : 0.36), 300, SP / 0.62));
    const keep = TOTAL ? window.scrollY / TOTAL : 0;
    buildSegs();
    spacer.style.height = (TOTAL + H) + 'px';
    if (keep) window.scrollTo(0, keep * TOTAL);
    const r = rng(7);
    stars = [];
    for (let i = 0; i < (phone ? 140 : 260); i++) stars.push({ x: r() * W * 3, y: r() * GROUND * 0.95, s: r() < 0.08 ? 1.6 : r() < 0.4 ? 1.1 : 0.7, tw: r() * 6.28 });
    hills1 = []; hills2 = [];
    for (let i = 0; i < 5; i++) { hills1.push([r() * 0.004 + 0.001, r() * 6.28, r()]); hills2.push([r() * 0.008 + 0.002, r() * 6.28, r()]); }
    launches.forEach(function (l) { l.parts = smoke(l); });
    sizeDial();
    dirty = true;
  }

  function ridge(spec, x, amp) {
    let y = 0;
    spec.forEach(function (k) { y += Math.sin(x * k[0] + k[1]) * (0.5 + k[2]); });
    return y * amp;
  }

  // ---------------------------------------------------------------------------
  // A launch, as a function of its progress p (0 to 1). Nothing here
  // remembers anything, so any p can be drawn in any order.

  const T_IGN = 0.16, T_LIFT = 0.25, T_GONE = 0.78;
  const LAUNCH = {
    // Height above the pad (px) at progress p.
    alt: function (p) {
      if (p <= T_LIFT) return 0;
      const u = (p - T_LIFT) / (T_GONE - T_LIFT);
      return Math.pow(u, 2.3) * (GROUND + RH * 1.6);
    },
    // Engine: 0 off to 1 full.
    thrust: function (p) {
      if (p < T_IGN) return 0;
      if (p < T_LIFT) return smooth((p - T_IGN) / (T_LIFT - T_IGN)) * 0.85;
      return p < T_GONE + 0.05 ? 1 : 0;
    }
  };

  // Smoke for one launch: each puff is born at a fixed progress, at the
  // nozzle's position then, and drifts from there.
  function smoke(l) {
    const r = rng(l.name.length * 97 + 13), out = [];
    const n = phone ? 260 : 420;
    for (let i = 0; i < n; i++) {
      const born = T_IGN + (T_GONE + 0.03 - T_IGN) * Math.pow(r(), 1.15);
      const ground = born < T_LIFT + 0.06;
      out.push({
        born: born, ground: ground,
        dx: (r() - 0.5) * RH * 0.08,
        vx: ground ? (r() < 0.5 ? -1 : 1) * (0.4 + r() * 1.6) * RH * 4 : (r() - 0.5) * RH * 0.9,
        vy: ground ? r() * RH * 0.9 : -(r() * RH * 0.5),
        wind: RH * (0.4 + r() * 0.6),
        r0: RH * (ground ? 0.05 : 0.03) * (0.6 + r() * 0.8), grow: RH * (ground ? 0.55 : 0.45) * (0.6 + r() * 0.8),
        // Every puff has cleared by the time the launch is over.
        life: Math.min(ground ? 0.35 + r() * 0.3 : 0.25 + r() * 0.25, 0.99 - born)
      });
    }
    return out;
  }

  // The rocket's outline, in units of its height h; y = 0 at the nozzle exit.
  function body(h) {
    const b = h * 0.075, p = new Path2D();
    p.moveTo(-b, -h * 0.06); p.lineTo(-b, -h * 0.8);
    p.bezierCurveTo(-b, -h * 0.9, -b * 0.45, -h * 0.98, 0, -h);
    p.bezierCurveTo(b * 0.45, -h * 0.98, b, -h * 0.9, b, -h * 0.8);
    p.lineTo(b, -h * 0.06); p.closePath();
    return p;
  }

  function drawRocket(x, base, h, l) {
    const b = h * 0.075;
    g.save();
    g.translate(x, base);
    // Fins, behind the body.
    g.fillStyle = l.color;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(s * b, -h * 0.27); g.lineTo(s * b * 2.1, -h * 0.07); g.lineTo(s * b * 2.1, 0); g.lineTo(s * b, -h * 0.06); g.closePath(); g.fill();
    }
    // Engine bell.
    g.fillStyle = '#2c313c';
    g.beginPath(); g.moveTo(-b * 0.55, -h * 0.065); g.lineTo(b * 0.55, -h * 0.065); g.lineTo(b * 0.75, 0); g.lineTo(-b * 0.75, 0); g.closePath(); g.fill();
    // The body: painted white, lit from the right.
    const bp = body(h);
    const gr = g.createLinearGradient(-b, 0, b, 0);
    gr.addColorStop(0, '#7f889c'); gr.addColorStop(0.35, '#d9dee8'); gr.addColorStop(0.72, '#ffffff'); gr.addColorStop(1, '#b9c1d0');
    g.fillStyle = gr; g.fill(bp);
    // The partner's band below the nose, and the Barclays eagle above it.
    g.save(); g.clip(bp);
    g.fillStyle = l.color; g.fillRect(-b, -h * 0.79, b * 2, h * 0.045);
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(-b, -h * 0.745, b * 2, h * 0.006);
    // Shading over everything painted on the body, so it reads as round.
    const sh = g.createLinearGradient(-b, 0, b, 0);
    sh.addColorStop(0, 'rgba(10,16,32,0.45)'); sh.addColorStop(0.4, 'rgba(10,16,32,0)'); sh.addColorStop(0.8, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(10,16,32,0.25)');
    // The partner's mark, running up the body like a flight vehicle's.
    const lx = 0, ly = -h * 0.58;
    if (l.wordmark) {
      g.save(); g.translate(lx, ly); g.rotate(-Math.PI / 2);
      g.font = '800 ' + Math.round(b * 1.15) + 'px ' + DISPLAY;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = l.color; g.fillText(l.wordmark, 0, b * 0.04);
      g.restore();
    } else {
      const im = img(l.logoSrc);
      if (im) {
        if (l.wide) {
          g.save(); g.translate(lx, ly); g.rotate(-Math.PI / 2);
          const w = h * 0.36; g.drawImage(im, -w / 2, -w / 2, w, w); g.restore();
        } else { const w = b * 1.45; g.drawImage(im, lx - w / 2, ly - w / 2, w, w); }
      }
    }
    const eagle = img(barclaysLogo);
    if (eagle) { const w = b * 0.95; g.drawImage(eagle, -w / 2, -h * 0.865 - w / 2, w, w); }
    g.fillStyle = sh; g.fillRect(-b, -h, b * 2, h);
    g.restore();
    g.restore();
  }

  function drawFlame(x, y, h, power, seed) {
    if (power <= 0.01) return;
    const len = h * (0.45 + 0.25 * power) * (0.9 + 0.1 * Math.sin(seed * 3.1));
    const w = h * 0.075 * 0.9;
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = power;
    const gl = g.createRadialGradient(x, y + len * 0.15, 0, x, y + len * 0.15, h * 0.6);
    gl.addColorStop(0, 'rgba(255,190,110,0.55)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gl; g.fillRect(x - h * 0.6, y - h * 0.45, h * 1.2, h * 1.2);
    const fl = g.createLinearGradient(0, y, 0, y + len);
    fl.addColorStop(0, 'rgba(255,255,255,1)'); fl.addColorStop(0.18, 'rgba(255,236,190,0.95)');
    fl.addColorStop(0.5, 'rgba(255,160,70,0.7)'); fl.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = fl;
    g.beginPath();
    g.moveTo(x - w * 0.7, y);
    g.quadraticCurveTo(x - w * 1.2, y + len * 0.35, x, y + len);
    g.quadraticCurveTo(x + w * 1.2, y + len * 0.35, x + w * 0.7, y);
    g.closePath(); g.fill();
    g.restore();
  }

  function drawLaunch(l, x, p, clock) {
    // Nothing from a launch goes below the ground line (the flame goes into
    // the pad's flame trench).
    g.save();
    g.beginPath(); g.rect(x - W, -H, W * 2, GROUND + H + 1); g.clip();
    drawLaunchInner(l, x, p, clock);
    g.restore();
  }

  function drawLaunchInner(l, x, p, clock) {
    const h = RH, alt = LAUNCH.alt(p), thrust = LAUNCH.thrust(p);
    // Shaking on the pad, from ignition until it has cleared the tower.
    const shake = thrust > 0 && alt < h * 0.6 ? Math.sin(p * 2900) * 1.6 * thrust : 0;

    // The pad: a platform and a service tower.
    g.fillStyle = '#121728';
    g.fillRect(x - h * 0.45, GROUND - 6, h * 0.9, 6);
    g.strokeStyle = 'rgba(150,165,200,0.35)'; g.lineWidth = 1.5;
    const tx = x - h * 0.24, top = GROUND - h * 1.05;
    g.beginPath();
    g.moveTo(tx, GROUND - 6); g.lineTo(tx, top); g.moveTo(tx - h * 0.07, GROUND - 6); g.lineTo(tx - h * 0.07, top);
    for (let y = GROUND - 6; y > top; y -= h * 0.07) { g.moveTo(tx - h * 0.07, y); g.lineTo(tx, y - h * 0.07); }
    g.stroke();
    // A red light on the tower top.
    g.fillStyle = 'rgba(255,70,70,' + (0.5 + 0.5 * Math.sin(clock / 400)) + ')';
    g.beginPath(); g.arc(tx - h * 0.035, top - 4, 2.2, 0, 6.28); g.fill();

    // Ground lit by the engine while it's low.
    if (thrust > 0) {
      const k = thrust * clamp01(1 - alt / (GROUND * 0.9));
      const gl = g.createRadialGradient(x, GROUND, 0, x, GROUND, h * 1.6);
      gl.addColorStop(0, 'rgba(255,170,90,' + (0.55 * k) + ')'); gl.addColorStop(1, 'rgba(255,120,60,0)');
      g.fillStyle = gl; g.fillRect(x - h * 1.6, GROUND - h * 1.6, h * 3.2, h * 1.9);
    }

    // Smoke: each puff from where the nozzle was when it was made.
    const parts = l.parts;
    for (let i = 0; i < parts.length; i++) {
      const s = parts[i];
      if (s.born > p) continue;
      const a = p - s.born;
      if (a > s.life) continue;
      const k = a / s.life;
      const ny = GROUND - LAUNCH.alt(s.born);
      const ease = 1 - Math.exp(-a * 9);
      const px = x + s.dx + s.vx * ease * 0.12 + s.wind * a * 1.4;
      const py = ny - s.vy * ease * 0.25 + (s.ground ? 0 : h * 0.15 * a);
      const r = s.r0 + s.grow * Math.sqrt(a);
      const alpha = (1 - k) * (1 - k) * (s.ground ? 0.42 : 0.3);
      g.globalAlpha = alpha;
      const tex = a < 0.03 && thrust > 0 ? puffWarm : puffCool;
      // Smoke on the pad rolls along the ground: wide and low.
      if (s.ground) g.drawImage(tex, px - r * 1.4, GROUND - r * 1.1, r * 2.8, r * 1.4);
      else g.drawImage(tex, px - r, py - r, r * 2, r * 2);
    }
    g.globalAlpha = 1;

    // The launch date, written in the smoke rolling off the pad: it forms as
    // the cloud builds after liftoff and thins out as the smoke clears.
    const wa = smooth((p - T_LIFT - 0.02) / 0.1) * (1 - smooth((p - 0.72) / 0.24));
    if (wa > 0.01) {
      g.save();
      let size = Math.round(h * 0.17);
      g.font = '800 ' + size + 'px ' + DISPLAY;
      const tw = g.measureText(l.when).width;
      if (tw > SP * 0.92) { size = Math.floor(size * SP * 0.92 / tw); g.font = '800 ' + size + 'px ' + DISPLAY; }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const ty = GROUND - h * 0.13 - (p - T_LIFT) * h * 0.12;   // drifting up with the smoke
      // Soft and a little blown apart: a blurred layer under a crisper one.
      g.shadowColor = 'rgba(210,218,235,' + (0.9 * wa).toFixed(3) + ')';
      g.shadowBlur = 16;
      g.fillStyle = 'rgba(214,222,238,' + (0.55 * wa).toFixed(3) + ')';
      g.fillText(l.when, x, ty);
      g.shadowBlur = 3;
      g.fillStyle = 'rgba(248,250,255,' + (0.75 * wa).toFixed(3) + ')';
      g.fillText(l.when, x, ty);
      g.restore();
      // A few wisps across the letters, so it sits in the cloud.
      for (let i = 0; i < 6; i++) {
        const r = h * (0.07 + 0.03 * ((i * 37) % 5));
        g.globalAlpha = 0.16 * wa;
        g.drawImage(puffCool, x - SP * 0.4 + i * SP * 0.16 - r, ty - r * 0.6 + ((i * 53) % 7) - 3, r * 2, r * 1.2);
      }
      g.globalAlpha = 1;
    }

    // The rocket.
    const base = GROUND - 6 - alt;
    if (base > -h * 0.2) {
      drawFlame(x + shake, base, h, thrust, p * 300);
      drawRocket(x + shake, base, h, l);
    }

    // After launch: a scorch mark, and for GM, a small plaque.
    if (p > T_LIFT + 0.05) {
      const k = clamp01((p - T_LIFT - 0.05) * 6);
      g.fillStyle = 'rgba(0,0,0,' + (0.45 * k) + ')';
      g.beginPath(); g.ellipse(x, GROUND - 3, h * 0.3, 4, 0, 0, 6.28); g.fill();
    }
    if (l.plaque && p > T_GONE) {
      const k = smooth((p - T_GONE) / 0.08);
      g.globalAlpha = k;
      g.fillStyle = 'rgba(255,190,110,0.12)'; g.strokeStyle = 'rgba(255,190,110,0.75)';
      g.fillRect(x + h * 0.12, GROUND - 32, h * 0.62, 22); g.strokeRect(x + h * 0.12 + 0.5, GROUND - 31.5, h * 0.62, 22);
      g.fillStyle = '#ffd7a3'; g.font = '600 13px ' + DISPLAY; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(l.plaque, x + h * 0.43, GROUND - 21);
      g.globalAlpha = 1;
    }
  }

  // ---------------------------------------------------------------------------
  // The world, drawn for the current month m (and launch progress, if any).

  function draw(st, clock) {
    const m = st.m, t = clamp01((m - M0) / (M1 - M0));
    g.setTransform(DPR, 0, 0, DPR, 0, 0);
    const cx = W / 2;
    const cam = st.cam;
    const X = function (mm) { return cx + DIR * (XW(mm) - cam); };

    // Sky.
    const sky = g.createLinearGradient(0, 0, 0, GROUND);
    sky.addColorStop(0, rgb(ramp(SKY_TOP, t))); sky.addColorStop(0.62, rgb(ramp(SKY_MID, t))); sky.addColorStop(1, rgb(ramp(SKY_LOW, t)));
    g.fillStyle = sky; g.fillRect(0, 0, W, GROUND);

    // Stars, very slow, fading as dawn comes.
    const sa = 1 - 0.85 * t * t, off = DIR * cam * 0.04, sw = W * 3;
    g.fillStyle = '#fff';
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      let x = (s.x - off) % sw; if (x < 0) x += sw;
      if (x > W) continue;
      g.globalAlpha = sa * (0.45 + 0.4 * Math.sin(clock / 900 + s.tw)) * (1 - s.y / GROUND * 0.5);
      g.fillRect(x, s.y, s.s, s.s);
    }
    g.globalAlpha = 1;

    // Two ridgelines at different depths.
    const lowSky = ramp(SKY_LOW, t);
    [[hills1, 0.18, GROUND * 0.16, 0.42, mix(lowSky, [8, 12, 26], 0.55)], [hills2, 0.45, GROUND * 0.09, 0.18, mix(lowSky, [5, 8, 18], 0.8)]].forEach(function (L) {
      const o = DIR * cam * L[1];
      g.fillStyle = rgb(L[4]);
      g.beginPath(); g.moveTo(0, GROUND);
      for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, GROUND - L[2] * (0.55 + 0.45 * Math.sin(0)) - ridge(L[0], x + o, L[2] * L[3]) - L[2] * 0.35);
      g.lineTo(W, GROUND); g.closePath(); g.fill();
    });

    // Ground.
    const grd = g.createLinearGradient(0, GROUND, 0, H);
    grd.addColorStop(0, '#0a0f1f'); grd.addColorStop(1, '#03050b');
    g.fillStyle = grd; g.fillRect(0, GROUND, W, H - GROUND);

    // The ground line, in each organization's color.
    orgs.forEach(function (o) {
      const xa = X(o.start), xb = X(Math.min(o.end, M1));
      const a = Math.max(0, Math.min(xa, xb)), b = Math.min(W, Math.max(xa, xb));
      if (b <= a) return;
      g.fillStyle = o.color; g.globalAlpha = 0.9; g.fillRect(a, GROUND, b - a, 2); g.globalAlpha = 1;
    });

    // The ruler: months and years.
    g.textBaseline = 'top'; g.textAlign = 'left';
    for (let k = Math.floor(M0) - 14; k <= Math.ceil(M1) + 14; k++) {
      const x = X(k), jan = ((k % 12) + 12) % 12 === 0;
      if (x < -80 || x > W + 10) continue;
      if (!jan && Math.abs(X(k + 1) - x) < 9) continue;   // squeezed years: just the years
      g.fillStyle = jan ? 'rgba(220,228,245,0.55)' : 'rgba(170,185,220,0.22)';
      g.fillRect(x, GROUND + 2, 1, jan ? 18 : 6);
      if (jan) {
        g.font = '700 ' + (phone ? 22 : 30) + 'px ' + DISPLAY;
        // Faded right above the dial, which reads the year itself.
        g.fillStyle = 'rgba(220,228,245,' + (0.32 * (0.25 + 0.75 * smooth((Math.abs(x + 26 - cx) - DR * 0.3) / (DR * 0.5)))).toFixed(3) + ')';
        g.fillText(String(Y0 + Math.floor(k / 12)), x + 6, GROUND + 8);
      }
    }

    // Role posts: a thin mast and a flag with the title.
    g.font = '600 ' + (phone ? 12 : 14) + 'px ' + DISPLAY;
    roles.forEach(function (r) {
      const x = X(r.start);
      if (x < -300 || x > W + 40 || inSpan(r.start)) return;
      const past = DIR * (m - r.start) >= 0;
      g.fillStyle = past ? rgb(hex(r.org.color), 0.9) : 'rgba(170,185,220,0.4)';
      g.fillRect(x, GROUND - 74, 1.5, 74);
      g.globalAlpha = past ? 1 : 0.6;
      const tw = g.measureText(r.title).width;
      g.fillStyle = 'rgba(9,13,31,0.8)'; g.fillRect(x + 1.5, GROUND - 74, tw + 14, 20);
      g.fillStyle = past ? '#fff' : '#b8c2dc'; g.textBaseline = 'middle';
      g.fillText(r.title, x + 8, GROUND - 64);
      g.globalAlpha = 1;
    });

    // Milestones and the move between organizations: signposts.
    function sign(x, text, logo, color) {
      if (x < -320 || x > W + 40) return;
      g.fillStyle = 'rgba(200,210,235,0.5)'; g.fillRect(x - 1, GROUND - 120, 2, 120);
      g.font = '700 ' + (phone ? 15 : 18) + 'px ' + DISPLAY;
      const tw = g.measureText(text).width + (logo ? 26 : 0) + 22;
      g.fillStyle = 'rgba(12,17,38,0.92)'; g.fillRect(x - tw / 2, GROUND - 150, tw, 32);
      g.fillStyle = color; g.fillRect(x - tw / 2, GROUND - 150, tw, 3);
      const im = img(logo);
      let tx = x - tw / 2 + 11;
      if (im) { g.drawImage(im, tx, GROUND - 141, 18, 18); tx += 26; }
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText(text, tx, GROUND - 132);
    }
    if (orgs[0]) sign(X(orgs[0].start), orgs[0].name, orgs[0].logo, orgs[0].color);
    if (barclays) sign(X(barclays.start), barclays.name, barclays.logo, barclays.color);
    milestones.forEach(function (ms) { sign(X(ms.m), 'University of Delaware', null, '#c9a227'); });

    // Launches: on the pad before, launching during, gone after.
    launches.forEach(function (l) {
      const x = X(l.m);
      if (x < -RH * 2 || x > W + RH * 2) return;
      drawLaunch(l, x, progressOf(l, st), clock);
    });
  }

  // ---------------------------------------------------------------------------
  // Text: the card, the date, the sky view.

  const cardBox = ui.querySelector('.j-card');
  const dateEl = ui.querySelector('.j-date');
  const intro = ui.querySelector('.j-intro');
  let cardKey = null, cardIndex = -1, statusEl = null;

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function cardFor(st) {
    const k = st.seg.kind;
    // The opening screen is the current role itself; no card over it.
    if (k === 'intro' && st.u < 0.85) return null;
    if (k === 'scene') { const l = LORD[st.k]; return { key: 'launch:' + l.name, order: l.m, accent: l.color, launch: l }; }
    if (k === 'milestone') { const ms = st.seg.data; return { key: 'ms', order: ms.m, accent: '#c9a227', ms: ms }; }
    if (k === 'switch') return { key: 'switch', order: barclays.start, accent: barclays.color, sw: true };
    if (k === 'end') return { key: 'end', order: M1 + 1, accent: '#ffb25e', end: true, wide: true };
    if (k === 'origin') return { key: 'origin', order: M0 - 1, accent: orgs[0].color, origin: true };
    let role = null;
    // The role you held at this date, if any (there's a gap after the internship).
    for (let i = 0; i < roles.length; i++) if (roles[i].start <= st.m + 1e-6 && st.m <= roles[i].end + 1) role = roles[i];
    if (!role) return null;
    return { key: 'role:' + role.title, order: role.start, accent: role.org.color, role: role };
  }

  function renderCard(c) {
    if (c.role) {
      const r = c.role;
      return '<p class="j-org">' + (r.org.logo ? '<img src="' + esc(r.org.logo) + '" alt="">' : '') + esc(r.org.name) + '</p>' +
        '<h3 class="j-title">' + esc(r.title) + '</h3><p class="j-when">' + esc(r.dates) + '</p>' +
        (r.bullets.length ? '<ul>' + r.bullets.map(function (b) { return '<li>' + esc(b) + '</li>'; }).join('') + '</ul>' : '');
    }
    if (c.launch) {
      const l = c.launch;
      return '<p class="j-org">' + (barclaysLogo ? '<img src="' + esc(barclaysLogo) + '" alt="">' : '') + 'Barclays and ' + esc(l.name) + '</p>' +
        '<h3 class="j-title">' + esc(l.name) + ' launch</h3><p class="j-status"></p>' +
        '<dl class="j-facts">' + l.facts.map(function (f) { return '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>'; }).join('') + '</dl>';
    }
    if (c.ms) return '<p class="j-org">Milestone</p><h3 class="j-title">' + esc(c.ms.title) + '</h3><p class="j-text">' + esc(c.ms.text) + '</p>';
    if (c.sw) {
      const yrs = Math.round((barclays.start - orgs[0].start) / 12);
      const n = roles.filter(function (r) { return r.org === orgs[0]; }).length;
      const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
      if (DIR < 0) {
        return '<p class="j-org">' + (orgs[0].logo ? '<img src="' + esc(orgs[0].logo) + '" alt="">' : '') + 'Before ' + esc(barclays.name) + '</p>' +
          '<h3 class="j-title">' + yrs + ' years at ' + esc(orgs[0].name) + '</h3><p class="j-when">' + esc(label(orgs[0].start)) + ' – ' + esc(label(barclays.start)) + '</p>' +
          '<p class="j-text">Before cobrand card launches at ' + esc(barclays.name) + ', ' + (words[n] || n) + ' roles at ' + esc(orgs[0].name) + ', from controls and risk to product ownership.</p>';
      }
      return '<p class="j-org">' + (barclays.logo ? '<img src="' + esc(barclays.logo) + '" alt="">' : '') + 'A new organization</p>' +
        '<h3 class="j-title">From ' + esc(orgs[0].name) + ' to ' + esc(barclays.name) + '</h3><p class="j-when">' + esc(label(barclays.start)) + '</p>' +
        '<p class="j-text">After ' + yrs + ' years and ' + (words[n] || n) + ' roles at ' + esc(orgs[0].name) + ', on to cobrand card launches at ' + esc(barclays.name) + '.</p>';
    }
    if (c.origin) {
      const r = roles[0];
      return '<p class="j-org">' + (r.org.logo ? '<img src="' + esc(r.org.logo) + '" alt="">' : '') + 'Where it began</p>' +
        '<h3 class="j-title">' + esc(r.title) + '</h3><p class="j-when">' + esc(r.org.name) + ', ' + esc(r.dates) + '</p>' +
        (interests.length ? '<p class="j-text"><em>Away from work:</em> ' + esc(interests.join(', ')) + '.</p>' : '') +
        (contact ? '<p class="j-text">' + contact.innerHTML.replace(/<strong>.*?<\/strong>\s*/, '') + '</p>' : '') +
        '<p class="j-text">Scroll back up to return to today, or <a href="?view=text">read it all as text</a>.</p>';
    }
    if (c.end) {
      return '<p class="j-org">Today</p><h3 class="j-title">' + esc(roles[roles.length - 1].title) + ', ' + esc(roles[roles.length - 1].org.name) + '</h3>' +
        (about ? '<p class="j-text">' + esc(about.textContent.trim()) + '</p>' : '') +
        (skills.length ? '<ul class="j-tags">' + skills.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') +
        (interests.length ? '<p class="j-text"><em>Away from work:</em> ' + esc(interests.join(', ')) + '.</p>' : '') +
        (contact ? '<p class="j-text">' + contact.innerHTML.replace(/<strong>.*?<\/strong>\s*/, '') + '</p>' : '');
    }
    return '';
  }

  function setCard(c) {
    const key = c ? c.key : null;
    if (key === cardKey) return;
    const forward = !c || !cardKey ? true : DIR * c.order >= DIR * cardIndex;
    const old = cardBox.querySelector('.j-card-in:not(.leaving)');
    if (old) {
      old.classList.add('leaving', forward ? 'to-left' : 'to-right');
      setTimeout(function () { old.remove(); }, 450);
    }
    cardKey = key; statusEl = null;
    if (!c) return;
    cardIndex = c.order;
    cardBox.classList.toggle('wide', !!c.wide);
    cardBox.classList.toggle('scene', !!c.launch);
    const el = document.createElement('div');
    el.className = 'j-card-in ' + (forward ? 'from-right' : 'from-left');
    el.style.setProperty('--accent', c.accent);
    el.innerHTML = renderCard(c);
    cardBox.appendChild(el);
    statusEl = el.querySelector('.j-status');
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.remove('from-right', 'from-left'); }); });
  }

  // The launch status line, from countdown to go-live.
  function status(l, p) {
    if (p < T_IGN) { const s = Math.ceil(10 * (1 - p / T_IGN)); return 'T−' + (s < 10 ? '0' : '') + s; }
    if (p < T_LIFT) return 'Ignition';
    if (p < T_GONE) return 'Liftoff';
    return 'Live: ' + l.when;
  }

  // Sky view.
  const sky = ui.querySelector('.j-sky'), track = ui.querySelector('.j-sky-track');
  const frac = function (mm) { return DIR > 0 ? (mm - M0) / (M1 - M0) : (M1 - mm) / (M1 - M0); };
  const pct = function (mm) { return (frac(mm) * 100).toFixed(3) + '%'; };
  (function buildSky() {
    let h = '';
    orgs.forEach(function (o) {
      const fa = frac(o.start), fb = frac(Math.min(o.end, M1));
      h += '<div class="j-band" style="left:' + (Math.min(fa, fb) * 100).toFixed(3) + '%;width:' + (Math.abs(fb - fa) * 100).toFixed(3) + '%;background:' + o.color + '">' +
        '<span class="j-band-name">' + (o.logo ? '<img src="' + esc(o.logo) + '" alt="">' : '') + esc(o.name) + '</span></div>';
    });
    roles.forEach(function (r) { h += '<div class="j-role" style="left:' + pct(r.start) + '" title="' + esc(r.title) + '"></div>'; });
    launches.forEach(function (l) { h += '<div class="j-launch" style="left:' + pct(l.m) + '" title="' + esc(l.name) + ' launch"></div>'; });
    for (let y = Y0 + 1; (y - Y0) * 12 < M1; y += phone ? 3 : 2) h += '<span class="j-year" style="left:' + pct((y - Y0) * 12) + '">' + y + '</span>';
    h += '<div class="j-now"></div>';
    track.innerHTML = h;
  })();
  const nowEl = track.querySelector('.j-now');
  sky.setAttribute('aria-valuemin', '0'); sky.setAttribute('aria-valuemax', '100');

  function seekTo(clientX, smoothly) {
    const r = track.getBoundingClientRect();
    const f = clamp01((clientX - r.left) / r.width), mm = DIR > 0 ? M0 + f * (M1 - M0) : M1 - f * (M1 - M0);
    window.scrollTo({ top: scrollFor(mm), behavior: smoothly ? 'smooth' : 'auto' });
  }
  let dragging = false;
  sky.addEventListener('pointerdown', function (e) { dragging = true; sky.setPointerCapture(e.pointerId); seekTo(e.clientX, false); });
  sky.addEventListener('pointermove', function (e) { if (dragging) seekTo(e.clientX, false); });
  sky.addEventListener('pointerup', function () { dragging = false; });
  // Keys on the sky view: jump between roles and launches.
  const stops = roles.map(function (r) { return r.start; }).concat(launches.map(function (l) { return l.m; }), [M0, M1]).sort(function (a, b) { return a - b; });
  sky.addEventListener('keydown', function (e) {
    const m = at(window.scrollY).m;
    let target = null;
    // Right and down go on in the direction of travel; left and up go back.
    const next = function (d) { const list = d > 0 ? stops : stops.slice().reverse(); return list.find(function (x) { return d * (x - m) > 0.01; }); };
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') target = next(DIR);
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') target = next(-DIR);
    if (e.key === 'Home') target = START;
    if (e.key === 'End') target = FINISH;
    if (target === undefined || target === null) return;
    e.preventDefault();
    window.scrollTo({ top: scrollFor(target), behavior: 'smooth' });
  });

  // Sideways scrolling (trackpads, shift+wheel) and the arrow keys travel too.
  window.addEventListener('wheel', function (e) {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); window.scrollBy(0, e.deltaX); }
  }, { passive: false });
  window.addEventListener('keydown', function (e) {
    if (document.activeElement === sky) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); window.scrollBy({ top: 160, behavior: 'smooth' }); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); window.scrollBy({ top: -160, behavior: 'smooth' }); }
  });

  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // The dial: where you are in time, bottom middle. A gear whose top half
  // rises out of the ground. The outer ring carries the months, the inner
  // ring the years; a fixed pointer above it reads them through a window.
  //
  // Both rings turn the way the world moves (what's coming is on the right).
  // The month ring is detented: it dwells with each month centred and moves
  // on quickly between them. The year ring holds still all year and turns
  // over with the months from December to January, like an odometer. When
  // you travel fast (a click on the sky view, the jumps between launches)
  // it spins smoothly instead, and settles.
  //
  // Colors and type come from CSS custom properties (--dial-*), so the
  // dial can take on another theme without touching this.

  const dialCv = ui.querySelector('.j-dial'), d = dialCv.getContext('2d');
  const PITCH = Math.PI / 6;                 // 30°: one month, or one year
  const TEETH = 6;                           // gear teeth per month
  let DR = 180, DDPR = 2, DCW = 0, DCH = 0, PTR = 12, theme = {};
  let dm = null, dv = 0, dLast = 0, dMoved = 0, dAt = null, dKey = '', dOrg = null, dOrgFrom = null, dOrgT = 1;

  function sizeDial() {
    const cs = getComputedStyle(ui), v = function (n, f) { return (cs.getPropertyValue(n) || '').trim() || f; };
    theme = {
      face: v('--dial-face', '#0b1124'), faceHi: v('--dial-face-hi', '#162042'), rim: v('--dial-rim', '#2a3558'),
      metal: v('--dial-metal', '#3a4569'), metalHi: v('--dial-metal-hi', '#8e9cc6'),
      ink: v('--dial-ink', '#ffffff'), dim: v('--dial-dim', '#7d88a8'), faint: v('--dial-faint', '#3c4768'),
      accent: v('--dial-accent', '#ffb25e'), font: v('--dial-font', DISPLAY)
    };
    PTR = phone ? 10 : 12;
    // As big as fits between the ruler's year labels and the bottom edge.
    DR = Math.round(Math.max(112, Math.min(H - GROUND - 44 - PTR, W * 0.42, 226)));
    DDPR = Math.min(window.devicePixelRatio || 1, 2);
    DCW = DR * 2 + 48; DCH = DR + PTR + 14;
    dialCv.style.width = DCW + 'px'; dialCv.style.height = DCH + 'px';
    dialCv.width = Math.round(DCW * DDPR); dialCv.height = Math.round(DCH * DDPR);
    dKey = '';
  }

  // Letters set along an arc, centred on angle a (0 = straight up,
  // clockwise), upright at the top. Returns nothing; draws in place.
  function arcText(text, r, a, size, weight, track, color, alpha) {
    if (alpha <= 0.004) return;
    d.font = weight + ' ' + size.toFixed(2) + 'px ' + theme.font;
    const sp = size * track;
    let w = -sp;
    const ws = [];
    for (let i = 0; i < text.length; i++) { const cw = d.measureText(text[i]).width; ws.push(cw); w += cw + sp; }
    let at = a - (w / 2) / r;
    d.fillStyle = color; d.globalAlpha = alpha;
    for (let i = 0; i < text.length; i++) {
      const ca = at + (ws[i] / 2) / r;
      d.save(); d.rotate(ca); d.fillText(text[i], 0, -r); d.restore();
      at += (ws[i] + sp) / r;
    }
    d.globalAlpha = 1;
  }

  // How much a label shows at angle a: full in the window, fading toward
  // the horizon. And how much the window's lens magnifies it.
  const vis = function (a) { return smooth((Math.PI * 0.47 - Math.abs(a)) / (Math.PI * 0.36)); };
  const lens = function (a) { return Math.exp(-Math.pow(a / (PITCH * 0.42), 2)); };

  function blend(c1, c2, k) {
    const a = hex(c1), b = hex(c2);
    return 'rgb(' + Math.round(a[0] + (b[0] - a[0]) * k) + ',' + Math.round(a[1] + (b[1] - a[1]) * k) + ',' + Math.round(a[2] + (b[2] - a[2]) * k) + ')';
  }

  function dial(m, clock) {
    // Follow the date with a little lag, so steps glide; longer jumps spin
    // for a moment longer.
    const dt = dLast ? Math.min(0.1, (clock - dLast) / 1000) : 0;
    dLast = clock;
    // Once you stop, it settles on the month the date reads, like a detent
    // catching.
    if (m !== dAt) { dAt = m; dMoved = clock; }
    if (clock - dMoved > 140) m = Math.floor(m + 1e-6) + 0.5;
    if (dm === null) { dm = m; dv = 0; }
    else {
      const gap = m - dm, tau = 0.085 + 0.16 * smooth(Math.abs(gap) / 30);
      const step = gap * (1 - Math.exp(-dt / tau));
      dm = Math.abs(gap) < 0.002 ? m : dm + step;
      dv = dt ? dv + ((step / dt) - dv) * (1 - Math.exp(-dt / 0.08)) : dv;
    }
    // Detent: strongest when you're moving slowly.
    const a = 0.88 * (1 - smooth((Math.abs(dv) - 3) / 22));
    const w = dm - 0.5;
    const PM = w - a * Math.sin(2 * Math.PI * w) / (2 * Math.PI);
    const cyc = ((PM % 12) + 12) % 12;
    const PY = Math.floor(PM / 12) + clamp01(cyc - 11);
    // The organization at this date, shown in the hub; it crossfades.
    let org = null;
    orgs.forEach(function (o) { if (o.start <= m + 1e-6 && m <= o.end + 0.5) org = o; });
    if (org !== dOrg) { dOrgFrom = dOrg; dOrg = org; dOrgT = 0; }
    if (dOrgT < 1) dOrgT = Math.min(1, dOrgT + dt / 0.35);
    const key = PM.toFixed(4) + '|' + PY.toFixed(4) + '|' + dOrgT + '|' + (img(org && org.logo) ? 1 : 0);
    if (key === dKey) return;
    dKey = key;
    drawDial(PM, PY, org);
  }

  function drawDial(PM, PY, org) {
    const R = DR, T = theme;
    d.setTransform(DDPR, 0, 0, DDPR, 0, 0);
    d.clearRect(0, 0, DCW, DCH);
    d.translate(DCW / 2, DCH);
    d.textAlign = 'center'; d.textBaseline = 'middle';
    const r = {
      tip: R, root: R * 0.955, mOut: R * 0.94, mText: R * 0.857, mIn: R * 0.775,
      yText: R * 0.672, yIn: R * 0.585, org: R * 0.565, hub: R * 0.53
    };
    const rot = function (i, P) { return DIR * (i - P) * PITCH; };

    // A soft shadow, so the dial stands off the ground.
    const sh = d.createRadialGradient(0, 0, R * 0.9, 0, 0, R + 22);
    sh.addColorStop(0, 'rgba(0,0,0,0.55)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    d.fillStyle = sh; d.beginPath(); d.arc(0, 0, R + 22, Math.PI, 0); d.fill();

    // The gear: teeth around the rim, turning with the months.
    const tp = PITCH / TEETH, t0 = -DIR * PM * PITCH;
    const k0 = Math.floor((-Math.PI / 2 - 0.2 - t0) / tp), k1 = Math.ceil((Math.PI / 2 + 0.2 - t0) / tp);
    d.save(); d.beginPath(); d.rect(-R - 4, -R - 4, R * 2 + 8, R + 4); d.clip();
    const metal = d.createLinearGradient(0, -R, 0, 0);
    metal.addColorStop(0, T.metalHi); metal.addColorStop(0.35, T.metal); metal.addColorStop(1, T.rim);
    d.fillStyle = metal;
    d.beginPath();
    d.moveTo(-r.root, 0);
    for (let k = k0; k <= k1; k++) {
      // A tooth: its centre (canvas angle), half widths at root and tip.
      const c = t0 + k * tp - Math.PI / 2, hb = tp * 0.3, ht = tp * 0.19;
      d.arc(0, 0, r.root, c - tp / 2, c - hb);
      d.lineTo(Math.cos(c - ht) * r.tip, Math.sin(c - ht) * r.tip);
      d.arc(0, 0, r.tip, c - ht, c + ht);
      d.lineTo(Math.cos(c + hb) * r.root, Math.sin(c + hb) * r.root);
      d.arc(0, 0, r.root, c + hb, c + tp / 2);
    }
    d.arc(0, 0, r.mOut, 0, Math.PI, true);
    d.closePath(); d.fill();
    d.restore();

    // The face.
    const face = d.createLinearGradient(0, -R, 0, 0);
    face.addColorStop(0, T.faceHi); face.addColorStop(0.55, T.face); face.addColorStop(1, T.face);
    d.fillStyle = face; d.beginPath(); d.arc(0, 0, r.mOut, Math.PI, 0); d.closePath(); d.fill();
    // A bright edge where the face meets the gear, lit from above.
    const edge = d.createLinearGradient(0, -R, 0, 0);
    edge.addColorStop(0, 'rgba(255,255,255,0.22)'); edge.addColorStop(0.6, 'rgba(255,255,255,0.04)'); edge.addColorStop(1, 'rgba(255,255,255,0)');
    d.strokeStyle = edge; d.lineWidth = 1;
    d.beginPath(); d.arc(0, 0, r.mOut - 0.5, Math.PI, 0); d.stroke();

    // The window: one month wide, across both rings. It doesn't turn.
    d.fillStyle = 'rgba(255,255,255,0.045)';
    d.beginPath(); d.arc(0, 0, r.mOut - 1, -Math.PI / 2 - PITCH / 2, -Math.PI / 2 + PITCH / 2);
    d.arc(0, 0, r.yIn, -Math.PI / 2 + PITCH / 2, -Math.PI / 2 - PITCH / 2, true); d.closePath(); d.fill();
    d.strokeStyle = 'rgba(255,255,255,0.13)'; d.lineWidth = 1;
    for (const s of [-1, 1]) {
      const a = -Math.PI / 2 + s * PITCH / 2;
      d.beginPath(); d.moveTo(Math.cos(a) * r.yIn, Math.sin(a) * r.yIn); d.lineTo(Math.cos(a) * (r.mOut - 1), Math.sin(a) * (r.mOut - 1)); d.stroke();
    }

    // Rings: the line between months and years, doubled; the hub's edge.
    d.strokeStyle = T.rim; d.lineWidth = 1;
    d.beginPath(); d.arc(0, 0, r.mIn, Math.PI, 0); d.stroke();
    d.globalAlpha = 0.5; d.beginPath(); d.arc(0, 0, r.mIn - 3.5, Math.PI, 0); d.stroke(); d.globalAlpha = 1;

    // Month ticks: a long one between months, short ones at the quarters.
    const ft = Math.max(1, R / 180);
    for (let i = Math.floor(PM) - 4; i <= Math.ceil(PM) + 4; i++) {
      for (let q = 0; q < 4; q++) {
        const a = rot(i - 0.5 + q / 4, PM);
        if (Math.abs(a) > Math.PI / 2) continue;
        const len = q === 0 ? R * 0.045 : R * 0.018;
        d.save(); d.rotate(a);
        d.fillStyle = q === 0 ? T.dim : T.faint; d.globalAlpha = 0.35 + 0.65 * vis(a);
        d.fillRect(-ft / 2, -r.mOut + 2, ft, len);
        d.restore();
      }
    }
    d.globalAlpha = 1;
    // Month names.
    const mSize = R * 0.088;
    for (let i = Math.floor(PM) - 4; i <= Math.ceil(PM) + 4; i++) {
      const a = rot(i, PM), l = lens(a);
      if (Math.abs(a) > Math.PI / 2) continue;
      arcText(SHORT[((i % 12) + 12) % 12].toUpperCase(), r.mText, a, mSize * (1 + 0.16 * l), 700, 0.16, blend(T.dim, T.ink, l), vis(a));
    }

    // Year ticks: a long one between years, short at the quarters.
    for (let y = Math.floor(PY) - 4; y <= Math.ceil(PY) + 4; y++) {
      for (let q = 0; q < 4; q++) {
        const a = rot(y - 0.5 + q / 4, PY);
        if (Math.abs(a) > Math.PI / 2) continue;
        const len = q === 0 ? R * 0.04 : R * 0.016;
        d.save(); d.rotate(a);
        d.fillStyle = q === 0 ? T.dim : T.faint; d.globalAlpha = 0.35 + 0.65 * vis(a);
        d.fillRect(-ft / 2, -r.mIn + 5, ft, len);
        d.restore();
      }
    }
    d.globalAlpha = 1;
    const ySize = R * 0.118;
    for (let y = Math.floor(PY) - 4; y <= Math.ceil(PY) + 4; y++) {
      const a = rot(y, PY), l = lens(a);
      if (Math.abs(a) > Math.PI / 2) continue;
      arcText(String(Y0 + y), r.yText, a, ySize * (1 + 0.14 * l), 800, 0.04, blend(T.dim, T.ink, l), vis(a));
    }

    // Each organization's years, in its color, under the years; and a mark
    // for each launch.
    const yc = function (mm) { return (mm + 0.5) / 12 - 0.5; };   // months → place on the year ring
    const clipA = function (a) { return Math.max(-Math.PI / 2, Math.min(Math.PI / 2, a)); };
    d.lineCap = 'butt'; d.lineWidth = Math.max(2, R * 0.013);
    orgs.forEach(function (o) {
      let a = rot(yc(o.start), PY), b = rot(yc(Math.min(o.end, M1)), PY);
      if (a > b) { const t = a; a = b; b = t; }
      a = clipA(a); b = clipA(b);
      if (b - a < 0.002) return;
      d.strokeStyle = o.color; d.globalAlpha = 0.9;
      d.beginPath(); d.arc(0, 0, r.org, a - Math.PI / 2 + 0.012, b - Math.PI / 2 - 0.012); d.stroke();
    });
    d.globalAlpha = 1;
    launches.forEach(function (l) {
      const a = rot(yc(l.m - 0.5), PY);
      if (Math.abs(a) > Math.PI / 2 - 0.05) return;
      d.save(); d.rotate(a);
      d.fillStyle = T.accent; d.globalAlpha = 0.4 + 0.6 * vis(a);
      const s = Math.max(2.6, R * 0.017);
      d.beginPath(); d.moveTo(0, -r.org - s * 1.6); d.lineTo(s, -r.org - s * 0.2); d.lineTo(-s, -r.org - s * 0.2); d.closePath(); d.fill();
      d.restore();
    });
    d.globalAlpha = 1;

    // The hub, set a little deeper, with the organization you were at.
    const hub = d.createLinearGradient(0, -r.hub, 0, 0);
    hub.addColorStop(0, 'rgba(0,0,0,0.38)'); hub.addColorStop(1, 'rgba(0,0,0,0.12)');
    d.fillStyle = hub; d.beginPath(); d.arc(0, 0, r.hub, Math.PI, 0); d.closePath(); d.fill();
    d.strokeStyle = 'rgba(255,255,255,0.07)'; d.lineWidth = 1;
    d.beginPath(); d.arc(0, 0, r.hub + 0.5, Math.PI, 0); d.stroke();
    const k = smooth(dOrgT);
    if (dOrgFrom && k < 1) hubOrg(dOrgFrom, 1 - k, R, r);
    if (org) hubOrg(org, k, R, r);

    // The spindle.
    const sp = d.createRadialGradient(0, -R * 0.02, 0, 0, 0, R * 0.075);
    sp.addColorStop(0, T.metalHi); sp.addColorStop(1, T.metal);
    d.fillStyle = sp; d.beginPath(); d.arc(0, 0, R * 0.07, Math.PI, 0); d.fill();
    d.fillStyle = T.face; d.beginPath(); d.arc(0, 0, R * 0.025, Math.PI, 0); d.fill();

    // The pointer, fixed above the gear.
    d.fillStyle = T.accent;
    d.shadowColor = T.accent; d.shadowBlur = 10;
    const pw = PTR * 0.62;
    d.beginPath(); d.moveTo(0, -R - 1.5); d.lineTo(pw, -R - 1.5 - PTR); d.lineTo(-pw, -R - 1.5 - PTR); d.closePath(); d.fill();
    d.shadowBlur = 0;
  }

  function hubOrg(o, alpha, R, r) {
    if (alpha <= 0.01) return;
    d.globalAlpha = alpha;
    const im = img(o.logo), ls = R * 0.13;
    const name = o.name.toUpperCase(), size = R * 0.062;
    d.font = '700 ' + size.toFixed(2) + 'px ' + theme.font;
    const y = -r.hub * 0.36;
    if (im) d.drawImage(im, -ls / 2, -r.hub * 0.7 - ls / 2, ls, ls);
    // Tracked caps, centred.
    const sp = size * 0.18;
    let w = -sp; for (const ch of name) w += d.measureText(ch).width + sp;
    let x = -w / 2;
    d.fillStyle = theme.dim; d.textAlign = 'left';
    for (const ch of name) { d.fillText(ch, x, y); x += d.measureText(ch).width + sp; }
    d.textAlign = 'center';
    d.fillStyle = o.color; d.fillRect(-R * 0.06, y + size * 0.85, R * 0.12, Math.max(1.5, R * 0.008));
    d.globalAlpha = 1;
  }

  let dirty = true, lastS = -1, lastM = null;
  function frame(clock) {
    const s = window.scrollY;
    const st = at(s);
    const moved = s !== lastS;
    if (moved || dirty) {
      if (dateEl.textContent !== label(st.m)) dateEl.textContent = label(st.m);
    }
    // The world redraws when you travel, and gently for the stars and the
    // tower light even when you don't.
    draw(st, clock);
    dial(st.m, clock);
    if (moved || dirty) {
      setCard(cardFor(st));
      nowEl.style.left = pct(st.m);
      sky.setAttribute('aria-valuenow', Math.round(frac(st.m) * 100));
      sky.setAttribute('aria-valuetext', label(st.m));
      // The intro fades as you set off.
      const iu = st.seg.kind === 'intro' ? st.u : 1;
      intro.style.opacity = (1 - smooth(iu / 0.8)).toFixed(3);
      intro.style.transform = 'translate(calc(-50% - ' + (smooth(iu) * 120).toFixed(1) + 'px), -50%)';
      lastS = s; dirty = false; lastM = st.m;
    }
    if (statusEl && st.seg.kind === 'scene') statusEl.textContent = status(LORD[st.k], clamp01(st.u * LORD.length - st.k));
    requestAnimationFrame(frame);
  }

  const orderBtns = ui.querySelectorAll('.j-order button');
  orderBtns.forEach(function (b) {
    const mine = b.getAttribute('data-order') === (DIR > 0 ? 'oldest' : 'newest');
    b.setAttribute('aria-pressed', mine ? 'true' : 'false');
    b.addEventListener('click', function () {
      if (mine) return;
      const o = b.getAttribute('data-order');
      try { localStorage.setItem('journey-order', o); sessionStorage.setItem('journey-at', String(at(window.scrollY).m)); } catch (e) { /* storage blocked */ }
      const q = new URLSearchParams(location.search); q.set('order', o);
      location.replace(location.pathname + '?' + q.toString());
    });
  });
  // The opening screen: the current role, from the résumé.
  (function () {
    const now = roles[roles.length - 1];
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const since = MONTHS[Math.floor(now.start) % 12] + ' ' + (Y0 + Math.floor(now.start / 12));
    const name = document.querySelector('.page-header h1');
    if (name) intro.querySelector('.j-kicker').textContent = name.textContent.trim();
    intro.querySelector('.j-now-org').innerHTML = (now.org.logo ? '<img src="' + esc(now.org.logo) + '" alt="">' : '') + esc(now.org.name) + ', since ' + since;
    intro.querySelector('.j-hero').textContent = now.title;
    const first = about ? about.textContent.trim().split(/(?<=\.)\s/)[0] : '';
    intro.querySelector('.j-sub').textContent = first;
    intro.querySelector('.j-go').textContent = DIR > 0 ? 'Scroll to start at the beginning, in 2012' : 'Scroll to travel back through the work that led here';
    intro.style.setProperty('--accent', now.org.color);
  })();

  window.addEventListener('resize', layout);
  layout();
  // Start where a link says (#2016, #gap...), else at the beginning. This
  // waits for the page to load, after the browser's own jump to the
  // (hidden) element with that id.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  function jump() {
    const hsh = decodeURIComponent(location.hash.slice(1));
    let m = null;
    // Flipping the order keeps you at the same date.
    let kept = null;
    try { kept = sessionStorage.getItem('journey-at'); sessionStorage.removeItem('journey-at'); } catch (e) { /* storage blocked */ }
    if (kept !== null && !isNaN(+kept)) { window.scrollTo(0, scrollFor(+kept)); return; }
    if (/^\d{4}$/.test(hsh)) m = (+hsh - Y0) * 12 + 0.5;
    const l = launches.find(function (x) { return x.name.toLowerCase() === hsh.toLowerCase(); });
    if (l) m = l.m;
    if (m !== null) window.scrollTo(0, scrollFor(m) + (l ? 1 : 0));
  }
  if (document.readyState === 'complete') setTimeout(jump, 0);
  else window.addEventListener('load', function () { setTimeout(jump, 0); });
  window.addEventListener('hashchange', jump);
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { dirty = true; dKey = ''; });
  // The dial's type, which the canvas can't ask for itself.
  if (document.fonts && document.fonts.load) {
    Promise.all(['700', '800'].map(function (w) { return document.fonts.load(w + ' 20px "Big Shoulders Display"'); }))
      .then(function () { dirty = true; dKey = ''; }, function () { /* offline: the fallback is fine */ });
  }
  requestAnimationFrame(frame);
})();
