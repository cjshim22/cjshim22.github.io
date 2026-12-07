/* Tiny SVG chart library (no internet needed). Responsive: charts redraw on resize.
   Charts.line(el, opts)  Charts.spark(el, values, color)
   Charts.donut(el, parts, center)  Charts.bars(el, opts) */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  // Categorical slots, fixed order (validated palette from the dataviz guide).
  const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
  const INK2 = "#64748b", GRID = "#eef2f7", AXIS = "#cbd5e1";

  function h(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function esc(s) { return String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function niceTicks(min, max, n) {
    const span = max - min || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= n) || mag * 10;
    const out = [];
    for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(10));
    return out;
  }
  const fmtDate = (iso, long) => {
    const d = new Date(iso + "T12:00:00");
    return d.toLocaleDateString(undefined, long ? { month: "short", day: "numeric", year: "numeric" } : { month: "short", day: "numeric" });
  };
  const observers = new WeakMap();
  function responsive(el, draw) {
    draw();
    if (observers.has(el)) observers.get(el).disconnect();
    let w = el.clientWidth, t;
    const ro = new ResizeObserver(() => {
      if (Math.abs(el.clientWidth - w) < 4) return;
      w = el.clientWidth; clearTimeout(t); t = setTimeout(draw, 80);
    });
    ro.observe(el); observers.set(el, ro);
  }

  /* ------------------------------------------------------------ line */
  function line(el, o) {
    responsive(el, () => drawLine(el, o));
  }
  function drawLine(el, o) {
    el.innerHTML = "";
    el.classList.add("chart");
    const W = Math.max(el.clientWidth, 280), H = o.height || 300;
    const pad = { l: o.yLabelWidth || 52, r: o.padRight ?? 16, t: 14, b: 28 };
    const dates = o.dates, n = dates.length;
    const fut = o.future ? o.future.days : 0;
    const total = n + fut;
    const iw = W - pad.l - pad.r, ih = H - pad.t - pad.b;
    let vals = [];
    o.series.forEach(s => s.values.forEach(v => v != null && vals.push(v)));
    (o.hlines || []).forEach(l => vals.push(l.y));
    (o.bands || []).forEach(b => vals.push(b.y0, b.y1));
    if (o.future) vals.push(o.future.low, o.future.high);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const padv = (hi - lo) * 0.08 || 1; lo -= padv; hi += padv;
    const x = i => pad.l + (total <= 1 ? 0 : (i / (total - 1)) * iw);
    const y = v => pad.t + ih - ((v - lo) / (hi - lo)) * ih;
    const svg = h("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": o.ariaLabel || "chart" }, el);
    const defs = h("defs", {}, svg);
    // grid + y axis
    const ax = h("g", { class: "axis" }, svg);
    const yf = o.yFormat || (v => v.toFixed(0));
    niceTicks(lo, hi, Math.max(3, Math.round(ih / 55))).forEach(v => {
      h("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: "gridline" }, ax);
      const t = h("text", { x: pad.l - 8, y: y(v) + 4, "text-anchor": "end" }, ax); t.textContent = yf(v);
    });
    // x labels
    const nl = Math.max(2, Math.floor(iw / 90));
    for (let k = 0; k < nl; k++) {
      const i = Math.round((k / (nl - 1)) * (n - 1));
      const t = h("text", { x: x(i), y: H - 8, "text-anchor": k === 0 ? "start" : k === nl - 1 && !fut ? "end" : "middle" }, ax);
      t.textContent = fmtDate(dates[i], o.longDates);
    }
    // bands (e.g. entry zone)
    (o.bands || []).forEach(b => {
      const r = h("rect", { x: pad.l, width: iw, y: y(Math.max(b.y0, b.y1)), height: Math.abs(y(b.y0) - y(b.y1)), fill: b.color, opacity: b.opacity ?? 0.12 }, svg);
      if (b.label) { const t = h("text", { x: pad.l + 6, y: y(Math.max(b.y0, b.y1)) + 13, fill: b.textColor || INK2, "font-size": 11, "font-weight": 600 }, svg); t.textContent = b.label; }
    });
    // future outlook cone
    if (o.future && n) {
      const f = o.future, last = o.series[0].values[n - 1];
      const p = `M${x(n - 1)},${y(last)} L${x(total - 1)},${y(f.high)} L${x(total - 1)},${y(f.low)} Z`;
      h("path", { d: p, fill: f.color || "#257de0", opacity: 0.14 }, svg);
      h("line", { x1: x(n - 1), x2: x(n - 1), y1: pad.t, y2: pad.t + ih, stroke: AXIS, "stroke-dasharray": "3 3" }, svg);
      // narrow screens: the cone is too thin for its label, so put the label just left of the divider
      const narrow = x(total - 1) - x(n - 1) < 110;
      const t = h("text", { x: x(n - 1) + (narrow ? -6 : 6), y: pad.t + 12, "text-anchor": narrow ? "end" : "start",
                            fill: INK2, "font-size": 11, "font-weight": 600 }, svg);
      t.textContent = f.label || "Estimated range";
      // keep the range labels clear of target / stop-loss labels (those sit 5px above their line, right-aligned)
      const taken = (o.hlines || []).filter(l => l.label).map(l => y(l.y) - 5);
      [["high", f.high], ["low", f.low]].forEach(([k, v]) => {
        let ly = y(v) + (k === "high" ? -6 : 14);
        for (let i = 0; i < 3 && taken.some(t => Math.abs(t - ly) < 13); i++) ly += k === "high" ? -13 : 13;
        ly = Math.min(Math.max(ly, pad.t + 10), pad.t + ih - 2);
        const tt = h("text", { x: x(total - 1) - 4, y: ly, "text-anchor": "end", fill: INK2, "font-size": 11 }, svg);
        tt.textContent = yf(v);
      });
    }
    // horizontal lines (target, stop...)
    (o.hlines || []).forEach(l => {
      h("line", { x1: pad.l, x2: W - pad.r, y1: y(l.y), y2: y(l.y), stroke: l.color, "stroke-width": 1.5, "stroke-dasharray": l.dash || "6 4" }, svg);
      if (l.label) {
        const tx = h("text", { x: W - pad.r - 4, y: y(l.y) - 5, "text-anchor": "end", fill: "#334155", "font-size": 11, "font-weight": 600 }, svg);
        tx.textContent = l.label;
      }
    });
    // series
    const endLabels = [];
    o.series.forEach((s, si) => {
      let d = "", started = false;
      s.values.forEach((v, i) => {
        if (v == null) { started = false; return; }
        d += (started ? "L" : "M") + x(i).toFixed(1) + "," + y(v).toFixed(1); started = true;
      });
      if (s.area) {
        const id = "g" + Math.random().toString(36).slice(2);
        const g = h("linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 }, defs);
        h("stop", { offset: "0%", "stop-color": s.color, "stop-opacity": 0.18 }, g);
        h("stop", { offset: "100%", "stop-color": s.color, "stop-opacity": 0 }, g);
        const first = s.values.findIndex(v => v != null);
        h("path", { d: d + `L${x(n - 1)},${pad.t + ih} L${x(first)},${pad.t + ih} Z`, fill: `url(#${id})` }, svg);
      }
      h("path", { d, fill: "none", stroke: s.color, "stroke-width": s.width || 2, "stroke-dasharray": s.dash, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      if (s.endLabel) {
        const lastI = s.values.length - 1 - [...s.values].reverse().findIndex(v => v != null);
        endLabels.push({ x: x(lastI) + 6, y: y(s.values[lastI]) + 4, text: s.endLabel });
      }
    });
    // direct end labels, nudged apart so they never overlap
    endLabels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < endLabels.length; i++) if (endLabels[i].y - endLabels[i - 1].y < 13) endLabels[i].y = endLabels[i - 1].y + 13;
    endLabels.forEach(l => { h("text", { x: l.x, y: l.y, "font-size": 11, "font-weight": 700, fill: "#334155" }, svg).textContent = l.text; });
    // markers (news dots, earnings)
    const mg = h("g", {}, svg);
    const idx = new Map(dates.map((d, i) => [d, i]));
    const findI = d => { if (idx.has(d)) return idx.get(d); for (let i = 0; i < n; i++) if (dates[i] >= d) return i; return null; };
    (o.markers || []).forEach(m => {
      const i = findI(m.date); if (i == null) return;
      const v = m.y ?? o.series[0].values[i]; if (v == null) return;
      const cx = x(i), cy = m.kind === "earn" ? pad.t + ih - 9 : y(v);
      const g = h("g", { style: "cursor:pointer" }, mg);
      if (m.kind === "earn") {
        h("rect", { x: cx - 7, y: cy - 7, width: 14, height: 14, rx: 3, fill: "#0f172a", stroke: "#fff", "stroke-width": 2 }, g);
        const t = h("text", { x: cx, y: cy + 4, "text-anchor": "middle", fill: "#fff", "font-size": 9, "font-weight": 700 }, g); t.textContent = "E";
      } else {
        h("circle", { cx, cy, r: 8, fill: m.color, stroke: "#fff", "stroke-width": 2 }, g);
        if (m.text) { const t = h("text", { x: cx, y: cy + 3.5, "text-anchor": "middle", fill: "#fff", "font-size": 9, "font-weight": 700 }, g); t.textContent = m.text; }
      }
      h("circle", { cx, cy, r: 14, fill: "transparent" }, g); // bigger hit target
      const tt = h("title", {}, g); tt.textContent = m.label || "";
      if (m.onClick) g.addEventListener("click", () => m.onClick(m));
    });
    // hover crosshair + tooltip
    const tip = document.createElement("div"); tip.className = "tip"; el.appendChild(tip);
    const cross = h("line", { y1: pad.t, y2: pad.t + ih, stroke: "#94a3b8", "stroke-width": 1, opacity: 0 }, svg);
    const dots = o.series.map(s => h("circle", { r: 4.5, fill: s.color, stroke: "#fff", "stroke-width": 2, opacity: 0 }, svg));
    const hit = h("rect", { x: pad.l, y: pad.t, width: iw * (n - 1) / Math.max(total - 1, 1), height: ih, fill: "transparent" }, svg);
    svg.insertBefore(hit, mg); // markers stay clickable above the hit area
    const move = ev => {
      const r = svg.getBoundingClientRect();
      const px = ((ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left) * (W / r.width);
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - pad.l) / iw) * (total - 1))));
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("opacity", 1);
      let rows = "";
      o.series.forEach((s, si) => {
        const v = s.values[i];
        if (v == null) { dots[si].setAttribute("opacity", 0); return; }
        dots[si].setAttribute("cx", x(i)); dots[si].setAttribute("cy", y(v)); dots[si].setAttribute("opacity", 1);
        rows += `<div><span class="sw" style="background:${s.color}"></span>${esc(s.name)}: <b>${esc((o.tipFormat || yf)(v))}</b></div>`;
      });
      tip.innerHTML = `<div style="opacity:.75">${fmtDate(dates[i], true)}</div>${rows}`;
      const left = (x(i) / W) * r.width;
      tip.style.left = Math.min(Math.max(left + 12, 0), r.width - tip.offsetWidth - 4) + "px";
      tip.style.top = "8px"; tip.style.opacity = 1;
    };
    const leave = () => { tip.style.opacity = 0; cross.setAttribute("opacity", 0); dots.forEach(d => d.setAttribute("opacity", 0)); };
    hit.addEventListener("mousemove", move); hit.addEventListener("mouseleave", leave);
    hit.addEventListener("touchstart", move, { passive: true }); hit.addEventListener("touchmove", move, { passive: true });
    hit.addEventListener("touchend", () => setTimeout(leave, 1500));
  }

  /* ----------------------------------------------------------- spark */
  function spark(el, values, color) {
    responsive(el, () => {
      el.innerHTML = "";
      const W = Math.max(el.clientWidth, 100), H = el.clientHeight || 48;
      const v = values.filter(x => x != null); if (v.length < 2) return;
      const lo = Math.min(...v), hi = Math.max(...v);
      const x = i => (i / (v.length - 1)) * (W - 4) + 2, y = val => 4 + (H - 8) * (1 - (val - lo) / (hi - lo || 1));
      const svg = h("svg", { viewBox: `0 0 ${W} ${H}`, height: H, "aria-hidden": "true" }, el);
      const id = "s" + Math.random().toString(36).slice(2);
      const g = h("linearGradient", { id, x1: 0, x2: 0, y1: 0, y2: 1 }, h("defs", {}, svg));
      h("stop", { offset: "0%", "stop-color": color, "stop-opacity": 0.22 }, g);
      h("stop", { offset: "100%", "stop-color": color, "stop-opacity": 0 }, g);
      const d = v.map((val, i) => (i ? "L" : "M") + x(i).toFixed(1) + "," + y(val).toFixed(1)).join("");
      h("path", { d: d + `L${x(v.length - 1)},${H} L${x(0)},${H} Z`, fill: `url(#${id})` }, svg);
      h("path", { d, fill: "none", stroke: color, "stroke-width": 2, "stroke-linejoin": "round" }, svg);
      h("circle", { cx: x(v.length - 1), cy: y(v[v.length - 1]), r: 3, fill: color }, svg);
    });
  }

  /* ----------------------------------------------------------- donut */
  function donut(el, parts, center) {
    el.innerHTML = "";
    const S = 150, R = 62, T = 18, C = 2 * Math.PI * R;
    const svg = h("svg", { viewBox: `0 0 ${S} ${S}`, width: S, height: S, role: "img", "aria-label": parts.map(p => `${p.label}: ${p.value}`).join(", ") }, el);
    h("circle", { cx: S / 2, cy: S / 2, r: R, fill: "none", stroke: "#f1f5f9", "stroke-width": T }, svg);
    const total = parts.reduce((a, p) => a + p.value, 0) || 1;
    let off = 0;
    parts.filter(p => p.value > 0).forEach(p => {
      const len = (p.value / total) * C;
      const c = h("circle", { cx: S / 2, cy: S / 2, r: R, fill: "none", stroke: p.color, "stroke-width": T,
        "stroke-dasharray": `${Math.max(len - 3, 1)} ${C}`, "stroke-dashoffset": -off, transform: `rotate(-90 ${S / 2} ${S / 2})` }, svg);
      h("title", {}, c).textContent = `${p.label}: ${p.value}`;
      off += len;
    });
    if (center) {
      const t1 = h("text", { x: S / 2, y: S / 2 + 2, "text-anchor": "middle", "font-size": 26, "font-weight": 800, fill: "#0f172a" }, svg); t1.textContent = center[0];
      const t2 = h("text", { x: S / 2, y: S / 2 + 20, "text-anchor": "middle", "font-size": 11, fill: INK2 }, svg); t2.textContent = center[1];
    }
  }

  /* ------------------------------------------------------------ bars */
  function bars(el, o) {
    responsive(el, () => {
      el.innerHTML = ""; el.classList.add("chart");
      const W = Math.max(el.clientWidth, 200), H = o.height || 200, pad = { l: 40, r: 8, t: 18, b: 26 };
      const vals = o.values.filter(v => v != null);
      let lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
      if (o.min != null) lo = Math.min(lo, o.min); if (o.max != null) hi = Math.max(hi, o.max);
      const ih = H - pad.t - pad.b, iw = W - pad.l - pad.r;
      const y = v => pad.t + ih - ((v - lo) / (hi - lo || 1)) * ih;
      const svg = h("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": o.ariaLabel || "bar chart" }, el);
      const ax = h("g", { class: "axis" }, svg);
      niceTicks(lo, hi, 4).forEach(v => {
        h("line", { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), class: "gridline" }, ax);
        h("text", { x: pad.l - 6, y: y(v) + 4, "text-anchor": "end" }, ax).textContent = (o.yFormat || (v => v))(v);
      });
      h("line", { x1: pad.l, x2: W - pad.r, y1: y(0), y2: y(0), stroke: AXIS }, svg);
      const n = o.values.length, slot = iw / n, bw = Math.min(o.barWidth || 34, slot * 0.6);
      const tip = document.createElement("div"); tip.className = "tip"; el.appendChild(tip);
      o.values.forEach((v, i) => {
        if (v == null) return;
        const cx = pad.l + slot * i + slot / 2, top = y(Math.max(v, 0)), bot = y(Math.min(v, 0));
        const color = Array.isArray(o.colors) ? o.colors[i] : o.colors || "#257de0";
        const r = Math.min(4, bw / 2);
        const hgt = Math.max(bot - top, 1);
        const path = v >= 0
          ? `M${cx - bw / 2},${bot} V${top + r} Q${cx - bw / 2},${top} ${cx - bw / 2 + r},${top} H${cx + bw / 2 - r} Q${cx + bw / 2},${top} ${cx + bw / 2},${top + r} V${bot} Z`
          : `M${cx - bw / 2},${top} V${bot - r} Q${cx - bw / 2},${bot} ${cx - bw / 2 + r},${bot} H${cx + bw / 2 - r} Q${cx + bw / 2},${bot} ${cx + bw / 2},${bot - r} V${top} Z`;
        const g = h("g", {}, svg);
        h("path", { d: hgt < 2 ? `M${cx - bw / 2},${top} h${bw} v1 h${-bw}Z` : path, fill: color }, g);
        h("rect", { x: cx - slot / 2, y: pad.t, width: slot, height: ih, fill: "transparent" }, g);
        if (o.valueLabels) {
          const t = h("text", { x: cx, y: v >= 0 ? top - 5 : bot + 13, "text-anchor": "middle", "font-size": 11, "font-weight": 700, fill: "#334155" }, svg);
          t.textContent = (o.labelFormat || o.yFormat || (v => v))(v);
        }
        const lt = h("text", { x: cx, y: H - 8, "text-anchor": "middle", "font-size": 11, fill: INK2 }, svg);
        lt.textContent = o.labels[i];
        g.addEventListener("mousemove", ev => {
          const rr = svg.getBoundingClientRect();
          tip.innerHTML = `<b>${esc(o.labels[i])}</b><br>${esc((o.tipFormat || o.labelFormat || o.yFormat || (v => v))(v))}`;
          tip.style.left = Math.min((cx / W) * rr.width + 10, rr.width - tip.offsetWidth - 4) + "px";
          tip.style.top = "4px"; tip.style.opacity = 1;
        });
        g.addEventListener("mouseleave", () => (tip.style.opacity = 0));
      });
    });
  }

  window.Charts = { line, spark, donut, bars, SERIES, esc, fmtDate };
})();
