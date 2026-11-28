/*
 * Launches on the résumé timeline: a two-stage rocket made of streaming
 * code, launched once when its entry scrolls into view.
 *
 *   countdown  a terminal types the sequence;
 *   liftoff    the engine lights, the rocket shakes, then climbs, speeding up;
 *              its exhaust slows, cools from white to green, and drifts down
 *              as ordinary rain;
 *   staging    the first stage (data-stage1) burns out, separates, tumbles
 *              back and breaks up into code; the upper stage pauses, relights
 *              and leaves the frame;
 *   go-live    the terminal reports the date and what went live.
 *
 * The entry's text (.launch-patch) is ordinary HTML, so without JavaScript,
 * on paper, or for visitors who prefer reduced motion, it's still a complete
 * entry; reduced motion shows the rocket standing on the pad.
 *
 * Markup: <figure class="launch" data-launch="gap" data-stage1="..."
 *   data-golive="..."> with a hidden <div class="launch-stage"> and the patch.
 */
(function () {
  'use strict';

  const GLYPHS = 'ｦｱｳｴｵｶｷｹｺｻｼｽｾｿﾀﾂﾃﾅﾆﾇﾈﾊﾋﾎﾏﾐﾑﾒﾓﾔﾕﾗﾘﾜ0123456789:=*+<>';
  const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = 520;        // px/s², pulling the spent stage back down
  const RAIN_V = 120;   // px/s, how fast cooled exhaust drifts down as rain

  function rnd(s) { return s[(Math.random() * s.length) | 0]; }
  function U(a, b) { return a + (b - a) * Math.random(); }

  // ---------------------------------------------------------------------------
  // The rocket's two stages, in units of its height h. x is centred, y = 0 at
  // the bottom of the engine bell, up is negative.

  function lower(p, h) {
    const b = h * 0.055;
    p.moveTo(-b * 0.45, 0); p.lineTo(b * 0.45, 0); p.lineTo(b * 0.3, -h * 0.05);
    p.lineTo(b, -h * 0.05); p.lineTo(b * 1.9, 0); p.lineTo(b * 1.9, -h * 0.06); p.lineTo(b, -h * 0.3);
    p.lineTo(b, -h * 0.45); p.lineTo(-b, -h * 0.45);
    p.lineTo(-b, -h * 0.3); p.lineTo(-b * 1.9, -h * 0.06); p.lineTo(-b * 1.9, 0); p.lineTo(-b, -h * 0.05);
    p.lineTo(-b * 0.3, -h * 0.05); p.closePath();
  }
  function upper(p, h) {
    const b = h * 0.055;
    // A small bell under the upper stage, hidden until the stages separate.
    p.moveTo(-b * 0.35, -h * 0.455); p.lineTo(b * 0.35, -h * 0.455); p.lineTo(b * 0.25, -h * 0.47);
    p.lineTo(b, -h * 0.47); p.lineTo(b, -h * 0.78);
    p.quadraticCurveTo(b, -h * 0.93, 0, -h);
    p.quadraticCurveTo(-b, -h * 0.93, -b, -h * 0.78);
    p.lineTo(-b, -h * 0.47); p.lineTo(-b * 0.25, -h * 0.47); p.closePath();
  }

  // A stage drawn as glowing code: luminous body, strands of code running
  // down it, a near-white rim on its top and right edges, and a bloom.
  function Sprite(shape, h, box, dpr) {
    const pad = Math.round(h * 0.12);
    const w = Math.ceil(box[2] - box[0] + pad * 2), hh = Math.ceil(box[3] - box[1] + pad * 2);
    const W = this.W = Math.round(w * dpr), H = this.H = Math.round(hh * dpr);
    this.w = w; this.h = hh; this.dpr = dpr;
    this.ox = pad - box[0]; this.oy = pad - box[1];   // local origin inside the sprite
    const make = function () { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
    const path = new Path2D(); shape(path, h);
    const self = this;
    const at = function (c, dx, dy) { c.setTransform(dpr, 0, 0, dpr, (self.ox + (dx || 0)) * dpr, (self.oy + (dy || 0)) * dpr); };

    this.mask = make();
    const mc = this.mask.getContext('2d'); at(mc); mc.fillStyle = '#fff'; mc.fill(path);

    this.body = make();
    const bc = this.body.getContext('2d'); at(bc);
    bc.fillStyle = 'rgb(2, 22, 9)'; bc.fill(path);
    const gr = bc.createLinearGradient(0, box[1], 0, box[3]);
    gr.addColorStop(0, 'rgba(90, 255, 150, 0.6)'); gr.addColorStop(1, 'rgba(40, 210, 110, 0.42)');
    bc.fillStyle = gr; bc.fill(path);

    this.rim = make();
    const rc = this.rim.getContext('2d'); at(rc);
    rc.fillStyle = 'rgba(236, 255, 242, 0.95)'; rc.fill(path);
    rc.globalCompositeOperation = 'destination-out';
    const n = Math.max(1.5, h * 0.012);
    at(rc, -n, n); rc.fill(path);

    this.glow = make();
    const gc = this.glow.getContext('2d'); at(gc);
    gc.shadowColor = 'rgba(60, 255, 130, 0.9)'; gc.shadowBlur = h * 0.09 * dpr;
    gc.fillStyle = 'rgba(60, 255, 130, 0.3)'; gc.fill(path);

    // Strands: columns of the shape, each with a couple of moving runs of code.
    const md = mc.getImageData(0, 0, W, H).data;
    const sw = this.sw = Math.max(2, Math.round(h / 70 * dpr));
    this.cols = [];
    for (let x = 0; x < W; x += sw) {
      const sx = Math.min(W - 1, x + (sw >> 1));
      let top = -1, bot = -1;
      for (let y = 0; y < H; y++) if (md[(y * W + sx) * 4 + 3] > 80) { if (top < 0) top = y; bot = y; }
      if (top < 0) continue;
      const col = { x: x, top: top, bot: bot, runs: [] };
      for (let k = 0; k < 2; k++) col.runs.push(this.run(top + Math.random() * (bot - top), H));
      this.cols.push(col);
    }
    // A faint layer of glyphs underneath.
    const cell = Math.max(5, Math.round(h / 26));
    this.tex = make();
    const tc = this.tc = this.tex.getContext('2d');
    tc.font = Math.round(cell * dpr) + 'px ' + MONO; tc.textBaseline = 'top';
    this.cell = cell * dpr;
    this.gc = Math.ceil(W / this.cell); this.gr = Math.ceil(H / this.cell);
    for (let i = 0; i < this.gc * this.gr; i++) this.glyph(i);
    this.comp = make();
    this.cc = this.comp.getContext('2d');
  }

  Sprite.prototype.run = function (y, H) {
    return { y: y, len: H * U(0.06, 0.3), v: H * U(0.35, 0.8), a: U(0.35, 0.85), head: Math.random() < 0.5 };
  };

  Sprite.prototype.glyph = function (i) {
    const c = i % this.gc, r = (i / this.gc) | 0, p = this.cell;
    this.tc.clearRect(c * p, r * p, p, p);
    this.tc.fillStyle = 'rgba(200, 255, 220, ' + U(0.2, 0.6).toFixed(2) + ')';
    this.tc.fillText(rnd(GLYPHS), c * p, r * p);
  };

  // Redraw the moving code; heat (0 to 1) brightens it while its engine burns.
  Sprite.prototype.update = function (dt, heat) {
    const cc = this.cc, self = this;
    if (dt > 0) for (let k = 0; k < 3; k++) this.glyph((Math.random() * this.gc * this.gr) | 0);
    cc.globalCompositeOperation = 'source-over'; cc.globalAlpha = 1;
    cc.clearRect(0, 0, this.W, this.H);
    cc.drawImage(this.body, 0, 0);
    cc.globalCompositeOperation = 'lighter';
    cc.globalAlpha = 0.45; cc.drawImage(this.tex, 0, 0);
    this.cols.forEach(function (col) {
      col.runs.forEach(function (s, k) {
        s.y += s.v * dt * (1 + heat);
        if (s.y - s.len > col.bot) col.runs[k] = s = self.run(col.top - Math.random() * 30, self.H);
        const y0 = Math.max(col.top, s.y - s.len), y1 = Math.min(col.bot + 1, s.y);
        if (y1 <= y0) return;
        cc.globalAlpha = s.a * (0.85 + 0.3 * heat);
        cc.fillStyle = 'rgb(120, 255, 170)';
        cc.fillRect(col.x, y0, self.sw - 1, y1 - y0);
        if (s.head && s.y <= col.bot) {
          cc.globalAlpha = 1; cc.fillStyle = '#ecfff2';
          cc.fillRect(col.x, Math.max(y0, s.y - self.sw * 2), self.sw - 1, self.sw * 2);
        }
      });
    });
    cc.globalAlpha = 0.85; cc.drawImage(this.rim, 0, 0);
    cc.globalAlpha = 1;
    cc.globalCompositeOperation = 'destination-in';
    cc.drawImage(this.mask, 0, 0);
    cc.globalCompositeOperation = 'source-over';
  };

  // Draw with the sprite's local origin at (x, y) in stage px, turned by rot.
  Sprite.prototype.draw = function (g, x, y, rot, alpha, glow) {
    g.save();
    g.translate(x, y); if (rot) g.rotate(rot);
    g.globalAlpha = alpha * glow;
    g.drawImage(this.glow, -this.ox, -this.oy, this.w, this.h);
    g.globalAlpha = alpha;
    g.drawImage(this.comp, -this.ox, -this.oy, this.w, this.h);
    g.restore();
  };

  // ---------------------------------------------------------------------------

  function Launch(fig) {
    this.fig = fig;
    this.stage = fig.querySelector('.launch-stage');
    this.name = fig.getAttribute('data-launch');
    this.stage1 = fig.getAttribute('data-stage1') || 'stage 1';
    this.golive = fig.getAttribute('data-golive') || '';
    this.stage.hidden = false;
    this.stage.innerHTML =
      '<canvas></canvas><pre class="launch-term" aria-hidden="true"></pre>' +
      '<button type="button" class="launch-again" hidden>run it again</button>';
    this.cv = this.stage.querySelector('canvas');
    this.g = this.cv.getContext('2d');
    this.term = this.stage.querySelector('.launch-term');
    this.again = this.stage.querySelector('.launch-again');
    const self = this;
    this.again.addEventListener('click', function () { self.start(); });
    this.size();
    this.idle();
  }

  Launch.prototype.size = function () {
    const W = this.W = this.stage.clientWidth;
    const H = this.H = Math.round(Math.min(500, Math.max(360, W * 0.62)));
    const dpr = this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cv.width = Math.round(W * dpr); this.cv.height = Math.round(H * dpr);
    this.cv.style.height = H + 'px';
    this.ground = H - 30;
    this.rh = Math.round(H * 0.5);
    this.x0 = Math.round(W * (W < 520 ? 0.66 : 0.62));
    const b = this.rh * 0.055;
    this.lowerS = new Sprite(lower, this.rh, [-b * 1.9, -this.rh * 0.45, b * 1.9, 0], dpr);
    this.upperS = new Sprite(upper, this.rh, [-b, -this.rh, b, -this.rh * 0.455], dpr);
    this.cols = Math.ceil(W / 14);
  };

  // On the pad, before the countdown.
  Launch.prototype.idle = function () {
    this.t = -1;
    this.rocket = { y: this.ground, v: 0 };
    this.booster = null;
    this.parts = [];
    this.lines = [];
    this.draw(0);
  };

  Launch.prototype.say = function (text) {
    this.lines.push(text);
    const shown = this.lines.slice(-6);
    this.term.textContent = '';
    const self = this;
    shown.forEach(function (l, i) {
      const s = document.createElement('span');
      s.textContent = l + '\n';
      if (i < shown.length - 1) s.className = 'old';
      self.term.appendChild(s);
    });
  };

  // The sequence, in seconds from the start.
  const T0 = 2.3, LIFT = 2.75, SEP = 3.9, RELIGHT = 4.2;

  Launch.prototype.start = function () {
    // Starting again stops any run still finishing (its exhaust still falling).
    const run = this.run = {};
    this.gone = false;
    this.idle();
    this.again.hidden = true;
    this.running = true;
    this.cue = [
      [0.0, '> ' + this.name + '.launch'],
      [0.5, '> T-minus 3'], [1.1, '> T-minus 2'], [1.7, '> T-minus 1'],
      [T0, '> ignition'], [LIFT, '> liftoff'],
      [SEP, '> stage 1 complete: ' + this.stage1]
    ];
    this.t = 0;
    this.last = 0;
    const self = this;
    (function loop(now) {
      if (self.run !== run) return;
      const dt = self.last ? Math.min(0.05, (now - self.last) / 1000) : 0;
      self.last = now;
      if (!document.hidden) self.step(dt);
      if (self.running) requestAnimationFrame(loop);
    })(performance.now());
  };

  Launch.prototype.burning = function (t) {
    return (t >= T0 && t < SEP) ? 'lower' : (t >= RELIGHT && !this.gone) ? 'upper' : null;
  };

  Launch.prototype.step = function (dt) {
    const t0 = this.t, t = this.t = t0 + dt;
    while (this.cue.length && this.cue[0][0] <= t) this.say(this.cue.shift()[1]);
    const r = this.rocket;

    // Climb: thrust from liftoff, a little harder on the upper stage.
    if (t >= LIFT && !this.gone) {
      const a = t < SEP ? 150 : t < RELIGHT ? -40 : 260;
      r.v += a * dt; r.y -= r.v * dt;
    }
    // Separation: the spent first stage keeps its speed, then falls back.
    if (t >= SEP && !this.booster) {
      this.booster = { y: r.y, v: r.v, rot: 0, w: (Math.random() < 0.5 ? -1 : 1) * U(0.5, 0.9), life: 1 };
    }
    const bo = this.booster;
    if (bo && bo.life > 0) {
      bo.v -= G * dt; bo.y -= bo.v * dt; bo.rot += bo.w * dt;
      if (t > SEP + 0.6) {
        bo.life -= dt / 1.4;
        // It breaks up into code as it falls.
        for (let k = 0; k < 3; k++) this.parts.push({ x: this.x0 + U(-1, 1) * this.rh * 0.1, y: bo.y - U(0, 0.4) * this.rh, vx: U(-30, 30), vy: U(-20, 40), age: 0.4, ch: rnd(GLYPHS) });
      }
    }

    // Exhaust from whichever engine is burning.
    const eng = this.burning(t);
    if (eng && this.parts.length < 700) {
      const ny = eng === 'lower' ? r.y : r.y - this.rh * 0.455;
      const n = Math.round((eng === 'lower' ? 120 : 70) * dt * (t < LIFT ? 0.6 : 1) + Math.random());
      for (let k = 0; k < n; k++) {
        this.parts.push({ x: this.x0 + U(-1, 1) * this.rh * 0.025, y: ny + 2, vx: U(-40, 40), vy: U(280, 440), age: 0, ch: rnd(GLYPHS) });
      }
    }
    // Exhaust slows, cools, and drifts down as rain; on the pad it spreads.
    const keep = [];
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      p.age += dt;
      const k = Math.min(1, 2.6 * dt);
      p.vx += (0 - p.vx) * k * 0.6;
      p.vy += (RAIN_V - p.vy) * k;
      if (p.y >= this.ground - 4 && p.vy > RAIN_V * 1.3) { p.vx = (Math.random() < 0.5 ? -1 : 1) * U(60, 220); p.vy = RAIN_V * 0.3; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (Math.random() < 0.08) p.ch = rnd(GLYPHS);
      if (p.y < this.H + 10 && p.x > -10 && p.x < this.W + 10) keep.push(p);
    }
    this.parts = keep;

    if (!this.gone && r.y + this.rh * 0.2 < 0 && t > RELIGHT) {
      this.gone = true;
      this.say('> go-live: ' + this.golive);
    }
    // The replay button comes as soon as the rocket is gone; the last of the
    // exhaust keeps drifting down behind it.
    if (this.gone && (!bo || bo.life <= 0) && this.again.hidden) this.again.hidden = false;
    if (this.gone && !this.parts.length && (!bo || bo.life <= 0)) {
      this.running = false;
      this.gone = false;
    }
    this.draw(dt);
  };

  Launch.prototype.draw = function (dt) {
    const g = this.g, d = this.dpr, W = this.W, H = this.H, t = this.t;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);

    // The pad and its tower, in dim code.
    g.font = '12px ' + MONO; g.textBaseline = 'alphabetic';
    g.fillStyle = 'rgba(31, 209, 106, 0.35)';
    for (let x = 0; x < W; x += 9) g.fillText(x % 27 ? '_' : '=', x, this.ground + 10);
    const tx = this.x0 - this.rh * 0.22;
    g.fillStyle = 'rgba(31, 209, 106, 0.28)';
    for (let y = this.ground - 4; y > this.ground - this.rh * 0.8; y -= 13) g.fillText('|=|', tx - 9, y);

    // Exhaust and debris, cooling from white to green.
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      const hot = Math.max(0, 1 - p.age / 0.35);
      g.fillStyle = hot > 0.02 ? 'rgba(' + Math.round(31 + 214 * hot) + ',' + Math.round(209 + 46 * hot) + ',' + Math.round(106 + 140 * hot) + ',' + (0.55 + 0.45 * hot).toFixed(2) + ')' : 'rgba(31, 209, 106, 0.6)';
      g.fillText(p.ch, p.x, p.y);
    }

    const r = this.rocket, eng = this.burning(Math.max(0, t));
    const shake = t >= T0 && t < LIFT + 0.3 ? U(-1.2, 1.2) : 0;
    // Flame at the burning engine.
    if (eng) {
      const ny = eng === 'lower' ? r.y : r.y - this.rh * 0.455;
      const fl = this.rh * (eng === 'lower' ? 0.16 : 0.1) * U(0.8, 1.15) * (t < LIFT ? 0.6 : 1);
      const fg = g.createLinearGradient(0, ny, 0, ny + fl);
      fg.addColorStop(0, 'rgba(255, 255, 255, 0.95)'); fg.addColorStop(0.35, 'rgba(160, 255, 200, 0.8)'); fg.addColorStop(1, 'rgba(40, 220, 110, 0)');
      g.fillStyle = fg;
      const fw = this.rh * 0.022;
      g.beginPath(); g.moveTo(this.x0 + shake - fw, ny); g.lineTo(this.x0 + shake + fw, ny); g.lineTo(this.x0 + shake, ny + fl); g.closePath(); g.fill();
    }

    const heat = eng ? 1 : 0;
    const bo = this.booster;
    if (bo && bo.life > 0) {
      this.lowerS.update(dt, 0);
      // Breaking up: it flickers out as it dissolves.
      const a = Math.max(0, bo.life) * (bo.life < 0.6 && Math.random() < 0.3 ? 0.4 : 1);
      this.lowerS.draw(g, this.x0, bo.y, bo.rot, a, 0.4);
    } else if (!bo && !this.gone) {
      this.lowerS.update(dt, eng === 'lower' ? heat : 0);
      this.lowerS.draw(g, this.x0 + shake, r.y, 0, 1, eng === 'lower' ? 1 : 0.6);
    }
    if (!this.gone && r.y - this.rh < H) {
      this.upperS.update(dt, eng === 'upper' ? heat : 0);
      this.upperS.draw(g, this.x0 + shake, r.y, 0, 1, eng ? 1 : 0.6);
    }
  };

  // Ready-state text and a still frame for reduced motion.
  Launch.prototype.still = function () {
    this.say('> ' + this.name + '.launch');
    this.say('> go-live: ' + this.golive);
  };

  function init() {
    const figs = document.querySelectorAll('.launch[data-launch]');
    if (!figs.length || !window.Path2D) return;
    const launches = Array.prototype.map.call(figs, function (f) { return new Launch(f); });
    if (reduced) { launches.forEach(function (l) { l.still(); }); return; }
    // Each launch runs once, when most of it is on screen.
    const io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        const l = launches.find(function (x) { return x.stage === e.target; });
        io.unobserve(e.target);
        l.start();
      });
    }, { threshold: 0.6 });
    launches.forEach(function (l) { io.observe(l.stage); });
    let w = window.innerWidth;
    window.addEventListener('resize', function () {
      if (window.innerWidth === w) return;
      w = window.innerWidth;
      launches.forEach(function (l) { if (!l.running) { l.size(); l.draw(0); } });
    });
  }

  init();
})();
