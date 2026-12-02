/* Canvas graphing helper + one simple interactive graph per topic.
   Declared in HTML as <div class="viz" data-viz="name"></div>. */
(function () {
  "use strict";
  const M = () => window.MathR;

  function fmt(v, d = 3) {
    if (!isFinite(v)) return "undefined";
    if (Math.abs(v) < 1e-10) v = 0;
    return (+v.toFixed(d)).toString().replace("-", "−");
  }
  function palette() {
    const accent = getComputedStyle(document.body).getPropertyValue("--accent").trim() || "#c2410c";
    return { accent, ink: "#17202e", muted: "#8a92a3", grid: "#eeebe3", axis: "#5d6576", blue: "#2563eb", green: "#15803d" };
  }

  /* ---------- Plot ---------- */
  class Plot {
    constructor(host, o = {}) {
      this.host = host;
      this.c = document.createElement("canvas");
      host.appendChild(this.c);
      this.ctx = this.c.getContext("2d");
      this.view = { xmin: -10, xmax: 10, ymin: -10, ymax: 10, ...o.view };
      this.aspect = o.aspect || 0.62;
      this.equal = !!o.equal;
      this.onDraw = null;
      new ResizeObserver(() => this.resize()).observe(host);
      this.resize();
    }
    setView(v) { this.view = { ...this.view, ...v }; this.fit(); }
    fit() {
      const v = this.view;
      Object.assign(this, { xmin: v.xmin, xmax: v.xmax, ymin: v.ymin, ymax: v.ymax });
      if (this.equal && this.W) {
        const px = this.W / (v.xmax - v.xmin), py = this.H / (v.ymax - v.ymin);
        if (px > py) { const c = (v.xmin + v.xmax) / 2, h = this.W / py / 2; this.xmin = c - h; this.xmax = c + h; }
        else { const c = (v.ymin + v.ymax) / 2, h = this.H / px / 2; this.ymin = c - h; this.ymax = c + h; }
      }
    }
    resize() {
      const w = Math.max(240, this.host.clientWidth);
      const h = Math.round(Math.min(w * this.aspect, 440));
      const r = window.devicePixelRatio || 1;
      this.c.width = Math.round(w * r); this.c.height = Math.round(h * r);
      this.c.style.width = w + "px"; this.c.style.height = h + "px";
      this.ctx.setTransform(r, 0, 0, r, 0, 0);
      this.W = w; this.H = h;
      this.fit(); this.draw();
    }
    draw() { if (this.onDraw) this.onDraw(this); }
    X(x) { return (x - this.xmin) / (this.xmax - this.xmin) * this.W; }
    Y(y) { return this.H - (y - this.ymin) / (this.ymax - this.ymin) * this.H; }
    static nice(span, px) {
      const raw = span / Math.max(2, px / 70), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
      return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
    }
    clear() {
      const g = this.ctx, P = palette();
      g.clearRect(0, 0, this.W, this.H);
      g.fillStyle = "#fff"; g.fillRect(0, 0, this.W, this.H);
      const sx = Plot.nice(this.xmax - this.xmin, this.W), sy = Plot.nice(this.ymax - this.ymin, this.H);
      g.lineWidth = 1; g.strokeStyle = P.grid; g.beginPath();
      for (let x = Math.ceil(this.xmin / sx) * sx; x <= this.xmax; x += sx) { const px = Math.round(this.X(x)) + .5; g.moveTo(px, 0); g.lineTo(px, this.H); }
      for (let y = Math.ceil(this.ymin / sy) * sy; y <= this.ymax; y += sy) { const py = Math.round(this.Y(y)) + .5; g.moveTo(0, py); g.lineTo(this.W, py); }
      g.stroke();
      g.strokeStyle = P.axis; g.lineWidth = 1.3; g.beginPath();
      if (this.ymin <= 0 && this.ymax >= 0) { const py = Math.round(this.Y(0)) + .5; g.moveTo(0, py); g.lineTo(this.W, py); }
      if (this.xmin <= 0 && this.xmax >= 0) { const px = Math.round(this.X(0)) + .5; g.moveTo(px, 0); g.lineTo(px, this.H); }
      g.stroke();
      g.fillStyle = "#7a8191"; g.font = "11px Segoe UI, system-ui, sans-serif";
      const y0 = Math.min(Math.max(this.Y(0), 12), this.H - 4), x0 = Math.min(Math.max(this.X(0), 4), this.W - 30);
      g.textAlign = "center"; g.textBaseline = "top";
      for (let x = Math.ceil(this.xmin / sx) * sx; x <= this.xmax; x += sx) {
        if (Math.abs(x) < sx / 2) continue;
        g.fillText(fmt(x, 4), this.X(x), y0 + 4 > this.H - 14 ? y0 - 16 : y0 + 4);
      }
      g.textAlign = "right"; g.textBaseline = "middle";
      for (let y = Math.ceil(this.ymin / sy) * sy; y <= this.ymax; y += sy) {
        if (Math.abs(y) < sy / 2) continue;
        g.fillText(fmt(y, 4), x0 - 5 < 22 ? x0 + 26 : x0 - 5, Math.min(Math.max(this.Y(y), 8), this.H - 8));
      }
    }
    fn(f, o = {}) {
      const g = this.ctx, from = o.from ?? this.xmin, to = o.to ?? this.xmax, N = Math.max(200, Math.round(this.W * 1.5));
      const span = this.ymax - this.ymin;
      g.save(); g.strokeStyle = o.color || palette().accent; g.lineWidth = o.width || 3; g.lineJoin = g.lineCap = "round";
      if (o.dash) g.setLineDash(o.dash);
      g.beginPath();
      let pen = false, py = null;
      for (let k = 0; k <= N; k++) {
        const x = from + (to - from) * k / N, y = f(x);
        if (!isFinite(y) || Math.abs(y - (this.ymin + this.ymax) / 2) > span * 4 || (py !== null && Math.abs(y - py) > span * 1.5)) { pen = false; py = isFinite(y) ? y : null; continue; }
        if (!pen) { g.moveTo(this.X(x), this.Y(y)); pen = true; } else g.lineTo(this.X(x), this.Y(y));
        py = y;
      }
      g.stroke(); g.restore();
    }
    seg(x1, y1, x2, y2, o = {}) {
      const g = this.ctx;
      g.save(); g.strokeStyle = o.color || palette().ink; g.lineWidth = o.width || 2; if (o.dash) g.setLineDash(o.dash);
      g.beginPath(); g.moveTo(this.X(x1), this.Y(y1)); g.lineTo(this.X(x2), this.Y(y2)); g.stroke(); g.restore();
    }
    lineABC(a, b, c, o = {}) { // the line ax + by = c
      if (Math.abs(b) > 1e-12) this.fn((x) => (c - a * x) / b, o);
      else this.seg(c / a, this.ymin - 1, c / a, this.ymax + 1, { width: 3, ...o });
    }
    circle(h, k, r, o = {}) {
      const g = this.ctx;
      g.save(); g.strokeStyle = o.color || palette().accent; g.lineWidth = o.width || 3;
      g.beginPath(); g.ellipse(this.X(h), this.Y(k), Math.abs(this.X(h + r) - this.X(h)), Math.abs(this.Y(k + r) - this.Y(k)), 0, 0, Math.PI * 2);
      g.stroke(); g.restore();
    }
    dot(x, y, o = {}) {
      const g = this.ctx, P = palette(), r = o.r || 6;
      g.save(); g.beginPath(); g.arc(this.X(x), this.Y(y), r, 0, Math.PI * 2);
      if (o.open) { g.fillStyle = "#fff"; g.fill(); g.lineWidth = 2.4; g.strokeStyle = o.color || P.accent; g.stroke(); }
      else { g.fillStyle = o.color || P.accent; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke(); }
      g.restore();
      if (o.label) this.label(x, y, o.label, { dx: o.dx ?? 10, dy: o.dy ?? -12, align: o.align, color: o.labelColor });
    }
    label(x, y, text, o = {}) {
      const g = this.ctx;
      g.save(); g.font = "600 13px Segoe UI, system-ui, sans-serif"; g.textAlign = o.align || "left"; g.textBaseline = "middle";
      let X = this.X(x) + (o.dx || 0);
      const Y = Math.min(Math.max(this.Y(y) + (o.dy || 0), 10), this.H - 10), w = g.measureText(text).width;
      if (g.textAlign === "left") X = Math.min(X, this.W - w - 4);
      g.lineWidth = 4; g.strokeStyle = "rgba(255,255,255,.95)"; g.strokeText(text, X, Y);
      g.fillStyle = o.color || palette().ink; g.fillText(text, X, Y);
      g.restore();
    }
  }

  /* ---------- tiny UI helpers ---------- */
  function build(host, title, hint) {
    host.innerHTML = `<h4>${title}</h4><p class="hint">${hint}</p><div class="viz-plot"></div><div class="viz-btns"></div><div class="viz-extra"></div><div class="viz-say" aria-live="polite"></div>`;
    M().renderIn(host.querySelector("h4"));
    M().renderIn(host.querySelector(".hint"));
    return { plotBox: host.querySelector(".viz-plot"), btns: host.querySelector(".viz-btns"), extra: host.querySelector(".viz-extra"), say: host.querySelector(".viz-say") };
  }
  function say(box, html) { box.innerHTML = html; M().renderIn(box); }
  function buttons(box, list, onPick) {
    const bs = list.map((item) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = item.label;
      b.onclick = () => { bs.forEach((x) => x.classList.remove("on")); b.classList.add("on"); onPick(item); };
      box.appendChild(b);
      return b;
    });
    M().renderIn(box);
    bs[0].click();
  }

  const VIZ = {};

  /* Topic 5: solutions of a quadratic = x-intercepts */
  VIZ.quad = function (host) {
    const u = build(host, "Solutions = where the curve crosses the x-axis", "Tap an equation from the slides. The black dots are its solutions.");
    const p = new Plot(u.plotBox);
    let q;
    const roots = ({ a, b, c }) => {
      const d = b * b - 4 * a * c;
      if (d < -1e-12) return [];
      if (Math.abs(d) < 1e-12) return [-b / (2 * a)];
      return [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)];
    };
    p.onDraw = () => {
      const P = palette();
      p.clear();
      p.fn((x) => q.a * x * x + q.b * x + q.c, { color: P.accent });
      roots(q).forEach((r) => p.dot(r, 0, { color: P.ink, label: `${q.v} = ${fmt(r, 2)}` }));
    };
    buttons(u.btns, [
      { label: "$x^2 - x = 12$", a: 1, b: -1, c: -12, v: "x", std: "x^2 - x - 12 = 0", ans: "x = -3 \\text{ and } x = 4" },
      { label: "$x^2 + 40 = -14x$", a: 1, b: 14, c: 40, v: "x", std: "x^2 + 14x + 40 = 0", ans: "x = -10 \\text{ and } x = -4" },
      { label: "$y^2 + 12y + 36 = 0$", a: 1, b: 12, c: 36, v: "y", std: "y^2 + 12y + 36 = 0", ans: "y = -6" },
      { label: "$7t^2 = 6 - 19t$", a: 7, b: 19, c: -6, v: "t", std: "7t^2 + 19t - 6 = 0", ans: "t = -3 \\text{ and } t = \\frac{2}{7}" },
      { label: "$x^2 - 6x + 1 = 0$", a: 1, b: -6, c: 1, v: "x", std: "x^2 - 6x + 1 = 0", ans: "x = 3 \\pm \\sqrt{8}" }
    ], (item) => {
      q = item;
      const r = roots(q), xc = -q.b / (2 * q.a), half = Math.max(4, r.length === 2 ? (r[1] - r[0]) / 2 + 2 : 4);
      let lo = 0, hi = 0;
      for (let k = 0; k <= 60; k++) { const x = xc - half + 2 * half * k / 60, y = q.a * x * x + q.b * x + q.c; lo = Math.min(lo, y); hi = Math.max(hi, y); }
      const pad = (hi - lo) * .12 + 1;
      p.setView({ xmin: xc - half, xmax: xc + half, ymin: lo - pad, ymax: hi + pad });
      p.draw();
      say(u.say, `Standard form: $${q.std}$<br>` + (r.length === 2
        ? `The curve crosses the x-axis <b>twice</b>, so there are <b>two solutions</b>: $${q.ans}$`
        : `The curve only <b>touches</b> the x-axis once, so there is <b>one solution</b>: $${q.ans}$`));
    });
  };

  /* Topic 6: a system of two equations = two lines */
  VIZ.lines = function (host) {
    const u = build(host, "Each equation is a line. The answer is where they cross.", "Tap each case from the slides.");
    const p = new Plot(u.plotBox, { equal: true, view: { xmin: -6, xmax: 6, ymin: -5, ymax: 5 } });
    let s;
    p.onDraw = () => {
      const P = palette();
      p.clear();
      p.lineABC(...s.e1, { color: P.accent });
      p.lineABC(...s.e2, { color: P.blue, dash: s.dash });
      if (s.pt) p.dot(s.pt[0], s.pt[1], { color: P.ink, label: `(${fmt(s.pt[0])}, ${fmt(s.pt[1])})` });
    };
    buttons(u.btns, [
      { label: "One solution", e1: [3, -1, 7], e2: [2, 3, 1], pt: [2, -1],
        text: "$3x - y = 7$ and $2x + 3y = 1$ cross at exactly one point, so there is <b>one solution: (2, −1)</b>." },
      { label: "No solution", e1: [1, -1, 6], e2: [-2, 2, 1],
        text: "$x - y = 6$ and $-2x + 2y = 1$ are <b>parallel</b>: they never meet, so there is <b>no solution</b>. The algebra ends with something false, like $0 = 13$." },
      { label: "Infinitely many", e1: [2, 5, -1], e2: [-10, -25, 5], dash: [9, 7],
        text: "$2x + 5y = -1$ and $-10x - 25y = 5$ are the <b>same line</b> (the second one is the first × −5). Every point on it works: <b>infinitely many solutions</b>. The algebra ends with $0 = 0$." }
    ], (item) => { s = item; p.draw(); say(u.say, item.text); });
  };

  /* Topic 7: pictures of the main graph types */
  VIZ.graph = function (host) {
    const u = build(host, "What the graphs from the slides look like", "Tap a graph. The note below explains what to notice.");
    const p = new Plot(u.plotBox, { equal: true });
    let g;
    const S = [
      { label: "Parabola", view: { xmin: -3, xmax: 5, ymin: -5, ymax: 5 },
        draw(P) { p.fn((x) => (x - 1) ** 2 - 4); p.dot(-1, 0, { color: P.ink, label: "(−1, 0)", dx: -10, align: "right" }); p.dot(3, 0, { color: P.ink, label: "(3, 0)" }); p.dot(0, -3, { color: P.ink, label: "(0, −3)", dx: -10, align: "right" }); p.dot(1, -4, { color: P.ink, label: "lowest point (1, −4)", dy: 14 }); },
        text: "$y = (x - 1)^2 - 4$ is U-shaped. It crosses the x-axis at $x = -1$ and $x = 3$ (set $y = 0$), crosses the y-axis at $y = -3$ (set $x = 0$), and its lowest point is $(1, -4)$." },
      { label: "Line", view: { xmin: -3, xmax: 4, ymin: -4, ymax: 5 },
        draw(P) { p.fn((x) => 3 * x - 1); p.seg(0, -1, 1, -1, { color: P.blue, dash: [6, 5] }); p.seg(1, -1, 1, 2, { color: P.green, dash: [6, 5] }); p.label(.5, -1, "run = 1", { align: "center", dy: 14, color: P.blue }); p.label(1, .5, "rise = 3", { dx: 8, color: P.green }); p.dot(0, -1, { color: P.ink }); p.dot(1, 2, { color: P.ink }); },
        text: "$2y - 6x = -2$ becomes $y = 3x - 1$. The slope is $\\frac{\\text{rise}}{\\text{run}} = \\frac{3}{1} = 3$: go 1 right, 3 up. It crosses the y-axis at $-1$." },
      { label: "Circle", view: { xmin: -3.5, xmax: 3.5, ymin: .3, ymax: 5.7 },
        draw(P) { p.circle(0, 3, 2); p.dot(0, 3, { color: P.ink, label: "center (0, 3)", dy: 14 }); p.seg(1, p.ymin, 1, p.ymax, { color: P.blue, dash: [6, 5] }); p.dot(1, 3 + Math.sqrt(3), { color: P.blue, r: 5 }); p.dot(1, 3 - Math.sqrt(3), { color: P.blue, r: 5 }); },
        text: "$x^2 + (y - 3)^2 = 4$ is a circle with center $(0, 3)$ and radius $\\sqrt{4} = 2$. The dashed line $x = 1$ hits it <b>twice</b>: one $x$ gives two $y$'s, so a circle is <b>not a function</b>." },
      { label: "Piecewise", view: { xmin: -3, xmax: 4, ymin: -3, ymax: 6 },
        draw(P) { p.fn((x) => -x * x + 4, { to: 1 }); p.fn((x) => 2 * x - 1, { from: 1 }); p.dot(1, 3, { open: true, label: "(1, 3) not included" }); p.dot(1, 1, { label: "(1, 1) included", dy: 14 }); },
        text: "$g(x) = -x^2 + 4$ when $x \\lt 1$, and $g(x) = 2x - 1$ when $x \\ge 1$. An <b>open</b> dot means that point is not part of the graph; a <b>filled</b> dot means it is." }
    ];
    p.onDraw = () => { p.clear(); g.draw(palette()); };
    buttons(u.btns, S, (item) => { g = item; p.setView(item.view); p.draw(); say(u.say, item.text); });
  };

  /* Topic 8: estimating a limit near a hole */
  VIZ.limit = function (host) {
    const u = build(host, "Sneaking up on $x = 2$ from both sides",
      "$f(x) = \\frac{x^2 + 4x - 12}{x^2 - 2x}$ is undefined at $x = 2$ (the hole). Move the slider to get closer.");
    const p = new Plot(u.plotBox, { view: { xmin: 0, xmax: 4.2, ymin: 0, ymax: 10 } });
    const f = (x) => (x * x + 4 * x - 12) / (x * x - 2 * x);
    const ds = [0.5, 0.1, 0.01, 0.001, 0.0001];
    let k = 0;
    u.extra.innerHTML = `<label>Closer <input type="range" min="0" max="4" step="1" value="0" aria-label="How close to 2"></label>`;
    const inp = u.extra.querySelector("input");
    p.onDraw = () => {
      const P = palette(), d = ds[k];
      p.clear();
      p.seg(0, 4, 4.2, 4, { color: P.muted, dash: [4, 5], width: 1.2 });
      p.fn(f, { from: 0.05 });
      p.dot(2, 4, { open: true, label: "hole at (2, 4)", dy: -16 });
      p.dot(2 - d, f(2 - d), { color: P.blue, r: 5 });
      p.dot(2 + d, f(2 + d), { color: P.green, r: 5 });
    };
    const update = () => {
      k = +inp.value;
      const d = ds[k];
      p.draw();
      say(u.say, `From the left: $f(${fmt(2 - d, 4)}) = ${f(2 - d).toFixed(5)}$<br>From the right: $f(${fmt(2 + d, 4)}) = ${f(2 + d).toFixed(5)}$<br>` +
        (k >= 2 ? "Both sides are almost exactly <b>4</b>, so $\\lim_{x \\to 2} f(x) = 4$, even though $f(2)$ itself doesn't exist."
                : "Both sides are heading toward the same number. Keep sliding."));
    };
    inp.addEventListener("input", update);
    update();
  };

  function boot() {
    document.querySelectorAll(".viz[data-viz]").forEach((host) => {
      const fn = VIZ[host.dataset.viz];
      if (!fn) return;
      try { fn(host); } catch (err) { host.innerHTML = `<p style="color:#b42318">This graph failed to load: ${err.message}</p>`; console.error(err); }
    });
  }
  if (window.MathR) document.addEventListener("math-ready", boot); else document.addEventListener("DOMContentLoaded", boot);
})();
