/* chendaduan.com: the particle field on the home page.

   One set of particles takes three shapes, one per research direction:
     agent   a model in the middle calling its tools, one after another, and reading the results
     memory  a graph of linked memories; a retrieval travels along its edges
     neuro   scrolling neural traces with events picked out

   The shape is chosen with the tabs under the field or by clicking (or hovering) a line of
   the opening statement. Clicking the field steps to the next shape, and left alone it
   cycles on its own. With "reduce motion" set it draws one still frame per shape instead.
   No dependencies. */
(function () {
  "use strict";
  var canvas = document.getElementById("field");
  if (!canvas || !canvas.getContext) return;
  var ctx = canvas.getContext("2d");
  var lines = Array.prototype.slice.call(document.querySelectorAll(".statement [data-form]"));
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".field__tabs [data-form]"));
  var cap = document.getElementById("field-cap");
  var FORMS = ["agent", "memory", "neuro"];
  var HOLD = 6.5;   // seconds each shape stays up while cycling on its own
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var TAU = Math.PI * 2;
  var HUB_LABEL = canvas.getAttribute("data-hub") || "LLM";
  var TOOL_LABELS = (canvas.getAttribute("data-tools") || "browser|code|search|files|shell|docs").split("|");

  // ---------- deterministic randomness, so the picture is the same on every visit ----------
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function frac(x) { return x - Math.floor(x); }
  function smooth(x) { return x * x * (3 - 2 * x); }

  // ---------- colours and type come from the stylesheet, so light and dark both work ----------
  var color = {}, fontFamily = "sans-serif";
  function readColors() {
    var cs = getComputedStyle(document.documentElement);
    function rgb(name) {
      var v = cs.getPropertyValue(name).trim().replace("#", "");
      if (v.length === 3) v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
      return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
    }
    color.agent = rgb("--agent"); color.memory = rgb("--memory"); color.neuro = rgb("--neuro");
    color.line = rgb("--ink-3"); color.ink = rgb("--ink"); color.ink2 = rgb("--ink-2"); color.bg = rgb("--bg");
    fontFamily = getComputedStyle(document.body).fontFamily;
  }
  function css(c, a) { return "rgba(" + (c[0] | 0) + "," + (c[1] | 0) + "," + (c[2] | 0) + "," + a + ")"; }

  // ---------- agent: a hub (the model) and the tools around it, laid out in pixels ----------
  var TOOLS = TOOL_LABELS.length, hub = { x: 0, y: 0, r: 0 }, tool = [];
  function layoutAgent() {
    var labelRoom = 20;
    hub.x = W / 2; hub.y = H / 2;
    hub.r = Math.max(21, Math.min(W, H) * 0.095);
    var rx = (W - 2 * PAD) * 0.5 - 14, ry = (H - 2 * PAD) * 0.5 - labelRoom;
    tool = [];
    for (var k = 0; k < TOOLS; k++) {
      var a = -Math.PI / 2 + (k + 0.5) * TAU / TOOLS;
      var x = hub.x + rx * Math.cos(a), y = hub.y + ry * Math.sin(a);
      // the outward and the return path bow to opposite sides, so a call reads as a loop
      var mx = (hub.x + x) / 2, my = (hub.y + y) / 2, dx = x - hub.x, dy = y - hub.y, len = Math.hypot(dx, dy) || 1;
      var bow = Math.min(26, len * 0.16), nx = -dy / len, ny = dx / len;
      tool.push({ x: x, y: y, below: Math.sin(a) > -0.2, ox: mx + nx * bow, oy: my + ny * bow, ix: mx - nx * bow, iy: my - ny * bow });
    }
  }
  function callPoint(k, u, out) {
    // u 0..0.5: from the model out to the tool; 0.5..1: back with the result
    var T = tool[k], outward = u < 0.5, s = smooth(outward ? u * 2 : (u - 0.5) * 2);
    var ax = outward ? hub.x : T.x, ay = outward ? hub.y : T.y, bx = outward ? T.x : hub.x, by = outward ? T.y : hub.y;
    var cx = outward ? T.ox : T.ix, cy = outward ? T.oy : T.iy, q = 1 - s;
    out.x = q * q * ax + 2 * q * s * cx + s * s * bx; out.y = q * q * ay + 2 * q * s * cy + s * s * by;
  }

  // ---------- memory: nodes of different weight, each linked to its nearest neighbours (0..1 square) ----------
  var NODES = [[0.1, 0.2, 1], [0.31, 0.09, 0.7], [0.52, 0.2, 1.25], [0.75, 0.1, 0.8], [0.92, 0.3, 1], [0.2, 0.46, 0.85], [0.4, 0.42, 0.7], [0.63, 0.45, 1.1], [0.83, 0.55, 0.75], [0.08, 0.74, 0.9], [0.3, 0.7, 1.2], [0.51, 0.72, 0.8], [0.72, 0.78, 1], [0.92, 0.82, 0.7], [0.42, 0.93, 0.75]];
  var EDGES = [], NEIGHBOURS = [];
  (function link() {
    var seen = {}, i, j;
    for (i = 0; i < NODES.length; i++) NEIGHBOURS.push([]);
    for (i = 0; i < NODES.length; i++) {
      var near = [];
      for (j = 0; j < NODES.length; j++) if (j !== i) near.push([Math.hypot(NODES[i][0] - NODES[j][0], NODES[i][1] - NODES[j][1]), j]);
      near.sort(function (a, b) { return a[0] - b[0]; });
      for (var k = 0; k < 3; k++) {
        if (k > 0 && near[k][0] > 0.34) continue;
        var a = Math.min(i, near[k][1]), b = Math.max(i, near[k][1]);
        if (!seen[a + "-" + b]) { seen[a + "-" + b] = 1; EDGES.push([a, b]); NEIGHBOURS[a].push(b); NEIGHBOURS[b].push(a); }
      }
    }
  })();
  function nodePos(k, t, out) {
    out.x = NODES[k][0] + 0.012 * Math.sin(t * 0.5 + k * 1.7);
    out.y = NODES[k][1] + 0.012 * Math.cos(t * 0.43 + k * 2.3);
  }

  // ---------- neuro: stacked channels scrolling through a window of SPAN seconds ----------
  // The signal is a function of time alone, and the curve is always sampled at the same
  // instants, so the picture slides sideways as one rigid shape instead of shimmering.
  var CHANNELS = 9, SPAN = 6.5, SPEED = 0.42, CELL = 1.9, chan = [];
  (function makeChannels() {
    for (var c = 0; c < CHANNELS; c++) {
      var ch = { f: [0.8 + 1.2 * hash(c * 3.1 + 1), 3.5 + 2.5 * hash(c * 5.7 + 2), 7.5 + 3.5 * hash(c * 7.3 + 3)], p: [] };
      for (var k = 0; k < 6; k++) ch.p.push(TAU * hash(c * 13.7 + k * 2.3));
      chan.push(ch);
    }
  })();
  function background(c, t) {
    var f = chan[c].f, p = chan[c].p;
    return 0.5 * Math.sin(TAU * f[0] * t + p[0]) * (0.7 + 0.3 * Math.sin(TAU * 0.07 * t + p[3])) +
      0.27 * Math.sin(TAU * f[1] * t + p[1]) * (0.6 + 0.4 * Math.sin(TAU * 0.11 * t + p[4])) +
      0.13 * Math.sin(TAU * f[2] * t + p[2]) * (0.5 + 0.5 * Math.sin(TAU * 0.17 * t + p[5]));
  }
  // an event: a sharp spike followed by a slow wave, spreading over four neighbouring channels
  function discharge(c, t) {
    var k0 = Math.floor(t / CELL), v = 0;
    for (var k = k0 - 1; k <= k0; k++) {
      if (hash(k * 3.17 + 11) > 0.7) continue;
      var first = Math.floor(hash(k * 9.1) * (CHANNELS - 3));
      if (c < first || c > first + 3) continue;
      var dt = t - (k + 0.25 + 0.5 * hash(k * 5.3 + 2)) * CELL - (c - first) * 0.035;
      var a = 0.8 + 0.4 * hash(k * 1.9 + c * 13);
      v += -1.9 * a * Math.exp(-(dt / 0.034) * (dt / 0.034)) + 0.8 * a * Math.exp(-((dt - 0.15) / 0.09) * ((dt - 0.15) / 0.09));
    }
    return v;
  }
  function traceY(c, v) { return 0.07 + c * (0.86 / (CHANNELS - 1)) + 0.036 * v; }

  // ---------- particles ----------
  var W = 0, H = 0, PAD = 0, DPR = 1, N = 0, P = [];
  function build() {
    var rand = rng(20261206);
    N = Math.max(420, Math.min(1150, Math.round((W * H) / 310)));
    P = [];
    for (var i = 0; i < N; i++) {
      var onNode = rand() < 0.52, role = rand();
      P.push({
        x: rand() * W, y: rand() * H, vx: 0, vy: 0, a: 0, r: 1, lastU: 0, lastX: 0,
        // agent: 0 = part of the model, 1 = sits on a tool, 2 = travels between the two
        kind: role < 0.26 ? 0 : role < 0.4 ? 1 : 2, tool: Math.floor(rand() * TOOLS),
        cang: rand() * TAU, crad: 0.78 + 0.5 * rand(), cspin: (rand() < 0.5 ? -1 : 1) * (0.25 + 0.3 * rand()),
        u0: rand(), speed: 0.17 + 0.12 * rand(), wob: (rand() - 0.5) * 9,
        // memory
        onNode: onNode, k: onNode ? Math.floor(rand() * NODES.length) : Math.floor(rand() * EDGES.length),
        ang: rand() * TAU, rad: Math.sqrt(-2 * Math.log(1 - rand() * 0.98)) * 0.021, spin: (rand() < 0.5 ? -1 : 1) * (0.12 + 0.2 * rand()),
        s0: rand(), drift: (rand() < 0.5 ? -1 : 1) * (0.015 + 0.02 * rand()), eoff: (rand() - 0.5) * 0.012,
        // neuro
        ch: i % CHANNELS, ph: rand()
      });
    }
  }

  // ---------- state ----------
  var form = "agent", weight = { agent: 1, memory: 0, neuro: 0 }, mix = null;
  var hot = 0, hotAt = 0, pulse = null, lastUser = -1e9, started = 0, born = 0, visible = true, running = false, last = 0;
  var pt = { x: 0, y: 0 }, pa = { x: 0, y: 0 }, pb = { x: 0, y: 0 };
  function X(u) { return PAD + u * (W - 2 * PAD); }
  function Y(u) { return PAD + u * (H - 2 * PAD); }

  function newPulse(t) {
    var a = Math.floor(hash(t * 1.3) * NODES.length), path = [a], hops = 3 + Math.floor(hash(t * 2.1) * 2);
    for (var h = 0; h < hops; h++) {
      var options = NEIGHBOURS[path[path.length - 1]].filter(function (n) { return path.indexOf(n) < 0; });
      if (!options.length) break;
      path.push(options[Math.floor(hash(t * 3.3 + h) * options.length)]);
    }
    pulse = { path: path, at: t, dur: 0.75 * (path.length - 1) };
  }
  function pulseHead(t, out) {
    if (!pulse) return -1;
    var q = (t - pulse.at) / pulse.dur;
    if (q < 0 || q > 1) return -1;
    var segs = pulse.path.length - 1, s = Math.min(segs - 1, Math.floor(q * segs)), f = q * segs - s;
    nodePos(pulse.path[s], t, pa); nodePos(pulse.path[s + 1], t, pb);
    out.x = pa.x + (pb.x - pa.x) * smooth(f); out.y = pa.y + (pb.y - pa.y) * smooth(f);
    return s + f;
  }

  // Where particle p should be at time t in the current shape. Returns true when it has to jump
  // (a particle leaving one edge of a flow and re-entering at the other).
  var head = { x: 0, y: 0 }, headAt = -1;
  function target(p, t) {
    var jump = false;
    if (form === "agent") {
      var live = p.tool === hot;
      if (p.kind === 0) {
        var ca = p.cang + t * p.cspin, cr = hub.r * p.crad;
        p.tx = hub.x + Math.cos(ca) * cr; p.ty = hub.y + Math.sin(ca) * cr;
        p.ta = 0.75; p.tr = 1.25;
      } else if (p.kind === 1) {
        var ta = p.cang + t * p.cspin * 1.6, trad = 4 + 7 * (p.crad - 0.78) * 2;
        p.tx = tool[p.tool].x + Math.cos(ta) * trad; p.ty = tool[p.tool].y + Math.sin(ta) * trad;
        p.ta = live ? 1 : 0.4; p.tr = live ? 1.6 : 1.1;
      } else {
        var u = frac(p.u0 + t * p.speed);
        callPoint(p.tool, u, pt);
        var mid = Math.sin(Math.PI * frac(u * 2));
        p.tx = pt.x + p.wob * mid * 0.5; p.ty = pt.y + p.wob * mid * 0.5;
        p.ta = live ? 1 : 0.2; p.tr = live ? 1.75 : 0.95;
      }
      return false;
    }
    if (form === "memory") {
      if (p.onNode) {
        nodePos(p.k, t, pt);
        var ang = p.ang + t * p.spin, rad = p.rad * NODES[p.k][2];
        pt.x += Math.cos(ang) * rad; pt.y += Math.sin(ang) * rad * (W / H);
        p.ta = 0.62; p.tr = 1.2;
      } else {
        var e = EDGES[p.k], s = frac(p.s0 + t * p.drift);
        nodePos(e[0], t, pa); nodePos(e[1], t, pb);
        pt.x = pa.x + (pb.x - pa.x) * s; pt.y = pa.y + (pb.y - pa.y) * s + p.eoff;
        jump = Math.abs(s - p.lastU) > 0.5; p.lastU = s;
        p.ta = 0.36; p.tr = 1;
      }
      if (headAt >= 0) {
        var dx = pt.x - head.x, dy = pt.y - head.y, near = Math.exp(-(dx * dx + dy * dy) / 0.006);
        p.ta = Math.min(1, p.ta + near); p.tr += near * 1.3;
      }
    } else {
      var t0 = t * SPEED, xs = frac(p.ph - t0 / SPAN), tw = t0 + xs * SPAN;
      var d = discharge(p.ch, tw);
      pt.x = xs; pt.y = traceY(p.ch, background(p.ch, tw) + d);
      jump = xs > p.lastX + 0.5; p.lastX = xs;
      var ev = Math.min(1, Math.abs(d) / 0.9);
      p.ta = 0.22 + 0.78 * ev; p.tr = 0.9 + 1.5 * ev;
    }
    p.tx = X(pt.x); p.ty = Y(pt.y);
    return jump;
  }

  // ---------- drawing ----------
  function drawAgent(t, w) {
    if (w < 0.02) return;
    var k, q, size = Math.max(11, Math.min(13, W / 30));
    for (k = 0; k < TOOLS; k++) {
      var live = k === hot, T = tool[k];
      ctx.strokeStyle = live ? css(color.agent, 0.5 * w) : css(color.line, 0.2 * w);
      ctx.lineWidth = live ? 1.5 : 1;
      ctx.beginPath();
      for (q = 0; q <= 40; q++) { callPoint(k, q / 40, pa); if (q === 0) ctx.moveTo(pa.x, pa.y); else ctx.lineTo(pa.x, pa.y); }
      ctx.stroke();
      ctx.beginPath(); ctx.arc(T.x, T.y, 14, 0, TAU);
      ctx.strokeStyle = live ? css(color.agent, 0.9 * w) : css(color.line, 0.45 * w); ctx.lineWidth = live ? 1.6 : 1; ctx.stroke();
      ctx.font = (live ? "650 " : "500 ") + size + "px " + fontFamily;
      ctx.textAlign = "center"; ctx.textBaseline = T.below ? "top" : "bottom";
      ctx.fillStyle = live ? css(color.ink, w) : css(color.ink2, 0.85 * w);
      ctx.fillText(TOOL_LABELS[k], T.x, T.y + (T.below ? 18 : -18));
    }
    // the model, with a ring that goes out each time a result comes back
    var age = (t - hotAt) / 1.1;
    if (age < 1) {
      ctx.beginPath(); ctx.arc(hub.x, hub.y, hub.r * 1.35 + age * hub.r * 0.9, 0, TAU);
      ctx.strokeStyle = css(color.agent, (1 - age) * 0.5 * w); ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(hub.x, hub.y, hub.r * 0.66, 0, TAU);
    ctx.fillStyle = css(color.bg, 0.92 * w); ctx.fill();
    ctx.font = "700 " + Math.max(12, Math.min(15, hub.r * 0.42)) + "px " + fontFamily;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = css(color.ink, w);
    ctx.fillText(HUB_LABEL, hub.x, hub.y + 0.5);
  }
  function drawGraph(t, w, at) {
    if (w < 0.02) return;
    var i;
    for (i = 0; i < EDGES.length; i++) {
      nodePos(EDGES[i][0], t, pa); nodePos(EDGES[i][1], t, pb);
      var lit = false;
      if (pulse && at >= 0) {
        for (var s = 0; s < pulse.path.length - 1 && s <= at; s++) {
          var a = pulse.path[s], b = pulse.path[s + 1];
          if ((a === EDGES[i][0] && b === EDGES[i][1]) || (a === EDGES[i][1] && b === EDGES[i][0])) lit = true;
        }
      }
      ctx.strokeStyle = lit ? css(color.memory, 0.7 * w) : css(color.line, 0.22 * w);
      ctx.lineWidth = lit ? 1.6 : 1;
      ctx.beginPath(); ctx.moveTo(X(pa.x), Y(pa.y)); ctx.lineTo(X(pb.x), Y(pb.y)); ctx.stroke();
    }
    if (at >= 0) {
      ctx.beginPath(); ctx.arc(X(head.x), Y(head.y), 5, 0, TAU); ctx.fillStyle = css(color.memory, w); ctx.fill();
    }
  }
  function drawTraces(t, w) {
    if (w < 0.02) return;
    ctx.strokeStyle = css(color.neuro, 0.6 * w);
    ctx.lineWidth = 1.15; ctx.lineJoin = "round";
    // one sample per pixel, taken at fixed instants of signal time
    var t0 = t * SPEED, dts = SPAN / Math.max(200, W - 2 * PAD), kFirst = Math.ceil(t0 / dts), kLast = Math.floor((t0 + SPAN) / dts);
    for (var c = 0; c < CHANNELS; c++) {
      ctx.beginPath();
      for (var k = kFirst; k <= kLast; k++) {
        var tw = k * dts, x = X((tw - t0) / SPAN), y = Y(traceY(c, background(c, tw) + discharge(c, tw)));
        if (k === kFirst) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function frame(now) {
    if (!running) return;
    var t = now / 1000, dt = Math.min(0.05, t - last || 0.016); last = t;
    step(t, dt);
    requestAnimationFrame(frame);
  }
  function step(t, dt) {
    var i, f;
    // cycle on its own while nobody is steering
    if (!reduce && t - lastUser > 11 && t - started > HOLD) setForm(FORMS[(FORMS.indexOf(form) + 1) % 3], false, t);
    if (t - hotAt > 1.9) { hot = (hot + 1 + Math.floor(hash(t) * (TOOLS - 1))) % TOOLS; hotAt = t; }
    if (form === "memory" && (!pulse || t - pulse.at > pulse.dur + 0.9)) newPulse(t);
    headAt = form === "memory" ? pulseHead(t, head) : -1;

    for (i = 0; i < 3; i++) { f = FORMS[i]; weight[f] += ((f === form ? 1 : 0) - weight[f]) * Math.min(1, dt * 4.5); }
    var want = color[form];
    if (!mix) mix = want.slice();
    for (i = 0; i < 3; i++) mix[i] += (want[i] - mix[i]) * Math.min(1, dt * 5);

    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawGraph(t, weight.memory, headAt);
    drawTraces(t, weight.neuro);

    var fade = Math.max(0, Math.min(1, (t - born) / 1.4));
    ctx.fillStyle = css(mix, 1);
    for (i = 0; i < N; i++) {
      var p = P[i];
      if (target(p, t) && t - started > 0.9) { p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0; p.a = 0; }
      if (reduce) { p.x = p.tx; p.y = p.ty; p.a = p.ta; p.r = p.tr; }
      else if (form === "neuro" && t - started > 1.1) {
        p.x = p.tx; p.y = p.ty; p.vx = p.vy = 0;
        p.a += (p.ta - p.a) * Math.min(1, dt * 5); p.r += (p.tr - p.r) * Math.min(1, dt * 6);
      } else {
        p.vx += ((p.tx - p.x) * 46 - p.vx * 10.5) * dt; p.vy += ((p.ty - p.y) * 46 - p.vy * 10.5) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.a += (p.ta - p.a) * Math.min(1, dt * 5); p.r += (p.tr - p.r) * Math.min(1, dt * 6);
      }
      ctx.globalAlpha = p.a * fade;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawAgent(t, weight.agent * fade);   // labels go on top of the particles
  }

  // ---------- choosing a shape ----------
  function mark(list, auto) {
    for (var i = 0; i < list.length; i++) {
      var on = list[i].getAttribute("data-form") === form;
      list[i].classList.toggle("is-active", on);
      list[i].setAttribute("aria-pressed", on ? "true" : "false");
      // the timer bar on a tab restarts whenever the class is taken off and put back
      list[i].classList.remove("is-timed");
      if (on && auto && !reduce) { void list[i].offsetWidth; list[i].classList.add("is-timed"); }
    }
  }
  function setForm(next, byUser, t) {
    if (t === undefined) t = performance.now() / 1000;
    if (byUser) lastUser = t;
    if (next === form && started) { if (byUser) mark(tabs, false); return; }
    form = next; started = t;
    mark(lines, false); mark(tabs, !byUser);
    if (cap) {
      cap.setAttribute("data-topic", form);
      for (var j = 0; j < lines.length; j++) {
        if (lines[j].getAttribute("data-form") !== form) continue;
        cap.querySelector("strong").textContent = lines[j].getAttribute("data-title") || "";
        cap.querySelector("span span").textContent = lines[j].getAttribute("data-caption") || "";
      }
    }
    if (reduce) still();
  }
  function still() {
    var t = 12.4; born = -10; weight = { agent: 0, memory: 0, neuro: 0 }; weight[form] = 1; mix = color[form].slice();
    if (form === "memory") newPulse(t - 1.2);
    step(t, 0.016);
  }

  function choose(el) { return function () { setForm(el.getAttribute("data-form"), true); }; }
  lines.forEach(function (el) {
    el.addEventListener("click", choose(el));
    el.addEventListener("mouseenter", choose(el));
    el.addEventListener("focus", choose(el));
  });
  tabs.forEach(function (el) { el.addEventListener("click", choose(el)); });
  canvas.addEventListener("click", function () { setForm(FORMS[(FORMS.indexOf(form) + 1) % 3], true); });

  // ---------- size, visibility, theme ----------
  function resize() {
    var box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) return;
    var first = !W;
    W = box.width; H = box.height; DPR = Math.min(2, window.devicePixelRatio || 1);
    PAD = Math.max(10, Math.min(W, H) * 0.035);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    layoutAgent();
    if (first || Math.abs(N - Math.round((W * H) / 310)) > 260) build();
    if (reduce) still();
  }
  function setRunning() {
    var should = visible && !document.hidden && !reduce;
    if (should && !running) { running = true; last = 0; requestAnimationFrame(frame); }
    else if (!should) running = false;
  }
  readColors();
  resize();
  born = performance.now() / 1000 + 0.35;
  setForm("agent", false, performance.now() / 1000);
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas); else window.addEventListener("resize", resize);
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; setRunning(); }).observe(canvas);
  document.addEventListener("visibilitychange", setRunning);
  document.addEventListener("themechange", function () { readColors(); mix = null; if (reduce) still(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { readColors(); if (reduce) still(); });
  setRunning();
  // once the page has arrived, the lines that are not showing step back
  var statement = document.querySelector(".statement");
  if (statement) window.setTimeout(function () { statement.classList.add("is-live"); }, 1500);
})();
