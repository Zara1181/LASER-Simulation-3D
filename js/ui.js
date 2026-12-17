// ============================================================
//  ui.js — inspector, control rendering, live plots, KaTeX
// ============================================================
import { fmt } from "./physics.js";

export function toast(message, type = "ok", ms = 3200) {
  const root = document.getElementById("toast-root");
  const el = document.createElement("div");
  el.className = "toast" + (type === "err" ? " err" : "");
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = "opacity .25s, transform .25s";
    el.style.opacity = "0";
    el.style.transform = "translateY(6px)";
    setTimeout(() => el.remove(), 260);
  }, ms);
}

function el(tag, cls, html) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

function numCSV(v) {
  if (!Number.isFinite(v)) return "";
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e6 || a < 1e-4)) return v.toExponential(6);
  return String(Number(v.toPrecision(8)));
}

// ---------------- python export helpers ----------------
// A number that Python can read back without losing the drawn value.
function pyNum(v) {
  if (!Number.isFinite(v)) return "float('nan')";
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e6 || a < 1e-4) return v.toExponential(6).replace(/e([+-])0*(\d)/, "e$1$2");
  return String(Number(v.toPrecision(7)));
}

function pyList(values, indent = "") {
  const rows = [];
  let line = "";
  for (const v of values) {
    const s = pyNum(v) + ",";
    if (line && line.length + s.length + 1 > 88) { rows.push(line); line = ""; }
    line += (line ? " " : "") + s;
  }
  if (line) rows.push(line);
  return "[\n" + rows.map((r) => `${indent}    ${r}`).join("\n") + `\n${indent}]`;
}

// CSS colour (hex or rgba) to a hex colour and an alpha value.
function pyColor(c, fallback = "#35e6c2") {
  if (typeof c === "string") {
    if (/^#[0-9a-f]{6}$/i.test(c)) return { hex: c.toLowerCase(), alpha: 1 };
    const m = c.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i);
    if (m) {
      const h = (v) => Math.max(0, Math.min(255, Math.round(Number(v)))).toString(16).padStart(2, "0");
      return { hex: `#${h(m[1])}${h(m[2])}${h(m[3])}`, alpha: m[4] == null ? 1 : Number(m[4]) };
    }
  }
  return { hex: fallback, alpha: 1 };
}

function pyStr(s) {
  return JSON.stringify(String(s ?? ""));
}

// Read a plain x,y file: comma, semicolon, tab or space separated.
function parseXY(text) {
  const pts = [];
  for (const line of String(text).split(/\r?\n/)) {
    const s = line.trim();
    if (!s || s.startsWith("#") || s.startsWith("//")) continue;
    const cells = s.split(/[,;\t ]+/).map(Number);
    if (cells.length < 2) continue;
    const x = cells[0], y = cells[1];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    pts.push([x, y]);
  }
  return pts;
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export class UI {
  constructor() {
    this.expTitle = document.getElementById("exp-title");
    this.expCat = document.getElementById("exp-category");
    this.expBlurb = document.getElementById("exp-blurb");
    this.stageTitle = document.getElementById("stage-title");
    this.stageSub = document.getElementById("stage-sub");
    this.readouts = document.getElementById("readouts");
    this.controls = document.getElementById("controls");
    this.plotCanvas = document.getElementById("plot");
    this.plotTitle = document.getElementById("plot-title");
    this.plotBadge = document.getElementById("plot-badge");
    this.plotCaption = document.getElementById("plot-caption");
    this.theory = document.getElementById("tab-theory");
    this.insight = document.getElementById("insight");
    this.footEq = document.getElementById("foot-eq");
    this.footMode = document.getElementById("foot-mode");
    this.expModel = document.getElementById("exp-model");
    this.exp = null;
    this.overlay = null;
    this._bindPlotTools();

    this.tabs = document.querySelectorAll(".tab");
    this.tabs.forEach((t) => {
      t.addEventListener("click", () => this.setTab(t.dataset.tab));
    });

    this._plotResize = () => this.drawPlot(this._lastPlot);
    window.addEventListener("resize", this._plotResize);
  }

  setTab(name) {
    this.tabs.forEach((t) => t.classList.toggle("active", t.dataset.tab === name));
    document.getElementById("tab-controls").classList.toggle("active", name === "controls");
    document.getElementById("tab-theory").classList.toggle("active", name === "theory");
    if (name === "theory") this.typeset();
  }

  typeset() {
    if (window.renderMathInElement) {
      try {
        window.renderMathInElement(this.theory, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false },
          ],
          throwOnError: false,
        });
      } catch (e) { /* no-op */ }
    }
  }

  showExperiment(exp) {
    this.exp = exp;
    const m = exp.meta || exp.constructor?.meta || {};
    this.expTitle.textContent = m.title;
    this.expCat.textContent = m.category;
    this.expBlurb.textContent = m.blurb;
    this.stageTitle.textContent = m.title;
    this.stageSub.textContent = exp.stageSubtitle || "Live optical bench · drag to orbit";
    document.getElementById("stat-exp").textContent = m.title;
    this.overlay = null;
    this._syncOverlayButtons();
    this.renderControls(exp);
    this.refresh(exp);
    let spec = null;
    try { spec = exp.plot?.(); } catch (e) { /* a broken plot must not stop the panel */ }
    this._renderModelNote(m, spec);
    const note = m.modelNote || m.model;
    this.theory.innerHTML = (note ? `<p class="model-note"><span class="model-badge">SIMPLIFIED MODEL</span><span>${escapeHtml(note)}</span></p>` : "")
      + exp.theory();
    this.typeset();
    this.setTab("controls");
    const body = document.querySelector(".inspector-body");
    if (body) body.scrollTop = 0;
  }

  renderControls(exp) {
    this.controls.innerHTML = "";
    const specs = exp.controls?.() || [];
    for (const spec of specs) {
      if (spec.type === "custom") {
        const host = el("div");
        spec.render(host, exp);
        this.controls.appendChild(host);
        continue;
      }
      if (spec.type === "group") {
        const g = el("div", "control-group");
        g.appendChild(el("div", "control-group-title", spec.label));
        this.controls.appendChild(g);
        continue;
      }
      if (spec.type === "button") {
        const row = el("div", "btn-row");
        const b = el("button", "mini-btn", spec.label);
        b.addEventListener("click", () => {
          spec.onClick?.(exp);
          this.renderControls(exp);
          this.refresh(exp);
        });
        row.appendChild(b);
        this.controls.appendChild(row);
        continue;
      }
      if (spec.type === "toggle") {
        const row = el("div", "control-row control");
        row.appendChild(el("div", "control-label", `${spec.label}${spec.sub ? `<small>${spec.sub}</small>` : ""}`));
        const sw = el("label", "switch");
        const inp = document.createElement("input");
        inp.type = "checkbox";
        inp.checked = !!exp.params[spec.key];
        inp.addEventListener("change", () => {
          exp.params[spec.key] = inp.checked;
          exp.onParam?.(spec.key, inp.checked);
          exp.refresh();
          this.refresh(exp);
        });
        sw.appendChild(inp);
        sw.appendChild(el("span"));
        row.appendChild(sw);
        this.controls.appendChild(row);
        continue;
      }
      if (spec.type === "select") {
        const c = el("div", "control");
        c.appendChild(el("div", "control-label", spec.label));
        const sel = document.createElement("select");
        for (const o of spec.options) {
          const opt = document.createElement("option");
          opt.value = o.value;
          opt.textContent = o.label;
          if (String(exp.params[spec.key]) === String(o.value)) opt.selected = true;
          sel.appendChild(opt);
        }
        sel.addEventListener("change", () => {
          const raw = spec.numeric === false ? sel.value : Number(sel.value);
          exp.params[spec.key] = raw;
          exp.onParam?.(spec.key, raw);
          exp.refresh();
          this.refresh(exp);
        });
        c.appendChild(sel);
        this.controls.appendChild(c);
        continue;
      }

      // slider (default)
      const c = el("div", "control");
      const top = el("div", "control-top");
      const lab = el("div", "control-label", `${spec.label}${spec.sub ? `<small>${spec.sub}</small>` : ""}`);
      const val = el("div", "control-value");
      const format = (v) => (spec.fmt ? spec.fmt(v) : `${Number(v).toFixed(spec.digits ?? 2)}${spec.unit ? " " + spec.unit : ""}`);
      val.textContent = format(exp.params[spec.key]);
      top.appendChild(lab);
      top.appendChild(val);
      c.appendChild(top);

      const inp = document.createElement("input");
      inp.type = "range";
      inp.min = spec.min;
      inp.max = spec.max;
      inp.step = spec.step ?? 0.01;
      inp.value = exp.params[spec.key];
      inp.addEventListener("input", () => {
        const v = Number(inp.value);
        exp.params[spec.key] = v;
        val.textContent = format(v);
        exp.onParam?.(spec.key, v);
        exp.refresh();
        this.refresh(exp, true);
      });
      c.appendChild(inp);
      this.controls.appendChild(c);
    }
  }

  refresh(exp, live = false) {
    this.exp = exp;
    this.updateReadouts(exp.readouts());
    this._lastPlot = exp.plot();
    this.drawPlot(this._lastPlot);
    this.insight.innerHTML = exp.insight ? exp.insight() : "";
    if (exp.footer) {
      const f = exp.footer();
      this.footEq.textContent = f.left;
      this.footMode.textContent = f.right;
    } else {
      this.footEq.textContent = "Real-time solver";
      this.footMode.textContent = "ABCD / Fresnel / Jones";
    }
    if (!live) {
      // update subtitle if the experiment changes it
      this.stageSub.textContent = exp.stageSubtitle || "Live optical bench · drag to orbit";
    }
  }

  updateReadouts(list) {
    this.readouts.innerHTML = "";
    for (const r of list || []) {
      const card = el("div", "readout" + (r.tone ? " " + r.tone : ""));
      card.appendChild(el("span", "readout-k", r.k));
      let v = r.v;
      let unit = "";
      if (v && typeof v === "object") { unit = v.u || ""; v = v.n; }
      else if (r.unit) unit = r.unit;
      const val = el("div", "readout-v");
      val.textContent = v == null ? "—" : String(v);
      if (unit) {
        const s = document.createElement("small");
        s.textContent = unit;
        val.appendChild(s);
      }
      card.appendChild(val);
      this.readouts.appendChild(card);
    }
  }

  // ---------------- plot tools: export, measured overlay ----------------
  _bindPlotTools() {
    this.overlayInput = document.getElementById("plot-data-file");
    document.getElementById("btn-plot-csv")?.addEventListener("click", () => this.exportPlotCSV());
    document.getElementById("btn-plot-png")?.addEventListener("click", () => this.exportPlotPNG());
    document.getElementById("btn-plot-py")?.addEventListener("click", () => this.exportPlotPython());
    document.getElementById("btn-plot-data")?.addEventListener("click", () => this.overlayInput?.click());
    document.getElementById("btn-plot-clear")?.addEventListener("click", () => {
      this.overlay = null;
      this._syncOverlayButtons();
      this.drawPlot(this._lastPlot);
      toast("Measured data removed");
    });
    this.overlayInput?.addEventListener("change", async () => {
      const file = this.overlayInput.files?.[0];
      if (!file) return;
      try {
        const pts = parseXY(await file.text());
        if (pts.length < 2) {
          toast("No x,y rows found in that file", "err");
          return;
        }
        this.overlay = { name: file.name, points: pts };
        this._syncOverlayButtons();
        this.drawPlot(this._lastPlot);
        toast(`Overlaid ${pts.length} measured points from ${file.name}`);
      } catch (e) {
        console.error(e);
        toast("Could not read that file", "err");
      } finally {
        this.overlayInput.value = "";
      }
    });
  }

  _syncOverlayButtons() {
    const clear = document.getElementById("btn-plot-clear");
    if (clear) clear.hidden = !this.overlay;
  }

  _exportName(ext) {
    const t = this.exp?.meta?.title || this.exp?.constructor?.meta?.title || "plot";
    const safe = String(t).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
    return `laserlab-${safe || "plot"}-${stamp}.${ext}`;
  }

  exportPlotCSV() {
    const spec = this._lastPlot;
    const series = spec?.series?.filter((s) => s.points?.length) || [];
    if (!series.length && !this.overlay?.points?.length) {
      toast("No data to export yet", "err");
      return;
    }
    const cols = series.map((s, i) => [s.label || s.name || `series ${i + 1}`, s.points]);
    if (this.overlay?.points?.length) cols.push(["measured", this.overlay.points]);
    const rows = Math.max(...cols.map(([, pts]) => pts.length));
    const head = [`# LASERLAB 3D · ${spec?.title || "plot"}`];
    const exp = this.exp?.meta?.title || this.exp?.constructor?.meta?.title;
    if (exp) head.push(`# experiment: ${exp}`);
    if (spec?.xLabel || spec?.yLabel) head.push(`# axes: ${spec?.xLabel || "x"} / ${spec?.yLabel || "y"}`);
    head.push(`# exported: ${new Date().toISOString()}`);
    const out = [...head, cols.map(([name]) => `${name}.x,${name}.y`).join(",")];
    for (let i = 0; i < rows; i++) {
      out.push(cols.map(([, pts]) => {
        const p = pts[i];
        return p ? `${numCSV(p[0])},${numCSV(p[1])}` : ",";
      }).join(","));
    }
    download(new Blob([out.join("\n")], { type: "text/csv;charset=utf-8" }), this._exportName("csv"));
    toast("CSV downloaded");
  }

  exportPlotPNG() {
    const canvas = this.plotCanvas;
    if (!canvas) return;
    if (!canvas.toBlob) {
      toast("This browser cannot save the image", "err");
      return;
    }
    canvas.toBlob((blob) => {
      if (!blob) {
        toast("Could not make the image", "err");
        return;
      }
      download(blob, this._exportName("png"));
      toast("PNG downloaded");
    }, "image/png");
  }

  // ---------------- python export: rebuild the current graph in matplotlib ----------------
  plotPython() {
    const spec = this._lastPlot || {};
    const series = (spec.series || [])
      .map((s) => {
        const pts = (s.points || []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
        const hit = (spec.legend || []).find((l) => l.color && s.color && String(l.color).toLowerCase() === String(s.color).toLowerCase());
        return { ...s, clean: pts, label: s.label || hit?.label || "" };
      })
      .filter((s) => s.clean.length > 1);
    const overlay = (this.overlay?.points || []).filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (!series.length && overlay.length < 2) return "";

    const title = spec.title || "LASERLAB 3D graph";
    const expName = this.exp?.meta?.title || this.exp?.constructor?.meta?.title || "";
    const L = [];
    const push = (s = "") => L.push(s);

    push("# Python + matplotlib code from LASERLAB 3D");
    if (expName) push(`# Experiment: ${expName}`);
    push(`# Graph: ${title}`);
    if (spec.xLabel || spec.yLabel) push(`# Axes: ${spec.xLabel || "x"} | ${spec.yLabel || "y"}`);
    push(`# Exported: ${new Date().toISOString()}`);
    push("# The arrays below are the points that were on the graph when you pressed PY.");
    push("# Paste this code into a Jupyter notebook cell and run it.");
    push();
    push("import numpy as np");
    push("import matplotlib.pyplot as plt");
    push();
    push("# ----- data from the graph -----");

    series.forEach((s, i) => {
      const n = i + 1;
      push(`x_${n} = np.array(${pyList(s.clean.map((p) => p[0]))})`);
      push(`y_${n} = np.array(${pyList(s.clean.map((p) => p[1]))})`);
      push();
    });
    if (overlay.length >= 2) {
      push(`x_meas = np.array(${pyList(overlay.map((p) => p[0]))})`);
      push(`y_meas = np.array(${pyList(overlay.map((p) => p[1]))})`);
      push();
    }

    push("# ----- figure -----");
    push("fig, ax = plt.subplots(figsize=(7.5, 4.0), dpi=120)");

    let hasLabel = false;
    series.forEach((s, i) => {
      const n = i + 1;
      const col = pyColor(s.color);
      const parts = [`color=${pyStr(col.hex)}`, `linewidth=${pyNum(s.width || 1.8)}`];
      if (s.dashed) parts.push('linestyle="--"');
      if (s.label) { parts.push(`label=${pyStr(s.label)}`); hasLabel = true; }
      push(`ax.plot(x_${n}, y_${n}, ${parts.join(", ")})`);
    });

    if (spec.marker && Number.isFinite(spec.marker.x) && Number.isFinite(spec.marker.y)) {
      const col = pyColor(spec.marker.color, "#ffffff");
      push(`ax.plot([${pyNum(spec.marker.x)}], [${pyNum(spec.marker.y)}], "o", ms=6, color=${pyStr(col.hex)}, label="operating point")`);
      hasLabel = true;
    }
    for (const v of spec.vlines || []) {
      if (!Number.isFinite(v.x)) continue;
      const col = pyColor(v.color);
      push(`ax.axvline(${pyNum(v.x)}, color=${pyStr(col.hex)}, alpha=${pyNum(Math.min(1, col.alpha || 0.5))}, linestyle="--", linewidth=1)`);
    }
    for (const h of spec.hlines || []) {
      if (!Number.isFinite(h.y)) continue;
      const col = pyColor(h.color);
      push(`ax.axhline(${pyNum(h.y)}, color=${pyStr(col.hex)}, alpha=${pyNum(Math.min(1, col.alpha || 0.5))}, linestyle="--", linewidth=1)`);
    }
    for (const b of spec.bands || []) {
      if (!Number.isFinite(b.x0) || !Number.isFinite(b.x1)) continue;
      const col = pyColor(b.color);
      push(`ax.axvspan(${pyNum(Math.min(b.x0, b.x1))}, ${pyNum(Math.max(b.x0, b.x1))}, color=${pyStr(col.hex)}, alpha=${pyNum(col.alpha || 0.08)}, linewidth=0)`);
    }
    if (overlay.length >= 2) {
      push('ax.scatter(x_meas, y_meas, s=14, color="#ffd36e", edgecolors="none", zorder=5, label="measured")');
      hasLabel = true;
    }

    push();
    push("# ----- axes and labels -----");
    push(`ax.set_title(${pyStr(title)}, fontsize=11)`);
    if (spec.xLabel) push(`ax.set_xlabel(${pyStr(spec.xLabel)})`);
    if (spec.yLabel) push(`ax.set_ylabel(${pyStr(spec.yLabel)})`);

    const xs = [], ys = [];
    for (const s of series) for (const p of s.clean) { xs.push(p[0]); ys.push(p[1]); }
    for (const p of overlay) { xs.push(p[0]); ys.push(p[1]); }
    if (Array.isArray(spec.xRange)) {
      push(`ax.set_xlim(${pyNum(spec.xRange[0])}, ${pyNum(spec.xRange[1])})`);
    } else if (xs.length) {
      let lo = Math.min(...xs), hi = Math.max(...xs);
      if (hi === lo) { lo -= 0.5; hi += 0.5; }
      push(`ax.set_xlim(${pyNum(lo)}, ${pyNum(hi)})`);
    }
    if (Array.isArray(spec.yRange)) {
      push(`ax.set_ylim(${pyNum(spec.yRange[0])}, ${pyNum(spec.yRange[1])})`);
    } else if (ys.length) {
      let lo = Math.min(...ys), hi = Math.max(...ys);
      if (hi === lo) { lo -= 0.5; hi += 0.5; }
      else { const pad = (hi - lo) * 0.08; lo -= pad; hi += pad; }
      push(`ax.set_ylim(${pyNum(lo)}, ${pyNum(hi)})`);
    }
    push('ax.grid(True, alpha=0.3)');
    push('ax.set_facecolor("#070c14")');
    push('fig.patch.set_facecolor("#070c14")');
    push('ax.tick_params(colors="#8fa2b8")');
    push('for sp in ax.spines.values(): sp.set_color("#26374a")');
    push('ax.xaxis.label.set_color("#8fa2b8")');
    push('ax.yaxis.label.set_color("#8fa2b8")');
    push('ax.title.set_color("#dceaf7")');
    if (hasLabel) push('ax.legend(fontsize=8, facecolor="#0b1220", edgecolor="#223247", labelcolor="#dceaf7")');
    push("plt.tight_layout()");
    push("plt.show()");
    push();

    return L.join("\n");
  }

  exportPlotPython() {
    const code = this.plotPython();
    if (!code) {
      toast("This graph has no curve to export yet", "err");
      return;
    }
    this._pythonModal(code);
  }

  _pythonModal(code) {
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.innerHTML = "";
    document.body.classList.add("modal-open");

    const backdrop = el("div", "modal-backdrop");
    const modal = el("div", "modal");
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    const head = el("div", "modal-head");
    head.appendChild(el("div", "", `<h2>Python code for this graph</h2><p>Copy the code into a Jupyter notebook cell. It holds the points on the graph now. Move the controls, press PY again, and you get the new graph.</p>`));
    const x = el("button", "modal-x", "×");
    x.type = "button";
    x.title = "Close";
    head.appendChild(x);

    const body = el("div", "modal-body");
    const pre = el("pre", "code-pre");
    pre.textContent = code;
    body.appendChild(pre);

    const foot = el("div", "modal-foot");
    foot.appendChild(el("span", "spacer", `${code.split("\n").length} lines · matplotlib`));
    const copy = el("button", "mini-btn", "Copy code");
    copy.type = "button";
    const save = el("button", "mini-btn", "Download .py");
    save.type = "button";
    foot.append(copy, save);

    modal.append(head, body, foot);
    backdrop.appendChild(modal);
    root.appendChild(backdrop);

    const close = () => {
      const focused = document.activeElement;
      if (focused && modal.contains(focused)) focused.blur();
      root.innerHTML = "";
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    x.addEventListener("click", close);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
    document.addEventListener("keydown", onKey);

    const copyText = () => {
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(code).then(() => toast("Python code copied")).catch(legacy);
      } else legacy();
      function legacy() {
        const range = document.createRange();
        range.selectNodeContents(pre);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        let ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        toast(ok ? "Python code copied" : "Select the code and press Ctrl+C", ok ? "ok" : "err");
      }
    };
    copy.addEventListener("click", copyText);
    save.addEventListener("click", () => {
      download(new Blob([code], { type: "text/x-python;charset=utf-8" }), this._exportName("py"));
      toast("Python file downloaded");
    });
  }

  _renderModelNote(meta, spec) {
    const node = this.expModel;
    if (!node) return;
    const explicit = meta?.modelNote || meta?.model;
    let kind = "";
    let text = "";
    if (explicit) {
      kind = "SIMPLIFIED MODEL";
      text = explicit;
    } else if (!spec || !Array.isArray(spec.series) || !spec.series.length) {
      kind = "CONCEPT VIEW";
      text = "This view shows the layout and the idea. It does not compute a live signal curve.";
    }
    node.innerHTML = "";
    node.hidden = !kind;
    if (!kind) return;
    node.appendChild(el("span", "model-badge", kind));
    const body = document.createElement("span");
    body.textContent = text;
    node.appendChild(body);
  }

  drawPlot(spec) {
    const canvas = this.plotCanvas;
    if (!canvas) return;
    const parentW = canvas.parentElement?.clientWidth || 360;
    const w = Math.max(120, parentW);
    const h = 148;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#070c14";
    ctx.fillRect(0, 0, w, h);

    if (!spec || !spec.series || !spec.series.length) {
      this.plotTitle.textContent = spec?.title || "Signal";
      this.plotCaption.textContent = spec?.caption || "";
      ctx.fillStyle = "#2e3d50";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("NO SIGNAL", w / 2, h / 2);
      return;
    }

    const padL = 42, padR = 12, padT = 14, padB = 33;
    const iw = w - padL - padR;
    const ih = h - padT - padB;

    // domains
    let xs = [], ys = [];
    for (const s of spec.series) for (const p of s.points) { xs.push(p[0]); ys.push(p[1]); }
    if (spec.marker) { xs.push(spec.marker.x); ys.push(spec.marker.y); }
    for (const p of this.overlay?.points || []) { xs.push(p[0]); ys.push(p[1]); }
    let x0 = spec.xRange ? spec.xRange[0] : Math.min(...xs);
    let x1 = spec.xRange ? spec.xRange[1] : Math.max(...xs);
    let y0 = spec.yRange ? spec.yRange[0] : Math.min(...ys);
    let y1 = spec.yRange ? spec.yRange[1] : Math.max(...ys);
    if (!isFinite(x0) || !isFinite(x1) || x1 === x0) { x0 = 0; x1 = 1; }
    if (!isFinite(y0) || !isFinite(y1) || y1 === y0) { y0 = 0; y1 = 1; }
    if (!spec.yRange) { const pad = (y1 - y0) * 0.08 || 0.5; y0 -= pad; y1 += pad; }
    if (!spec.xRange) { /* keep */ }

    const X = (x) => padL + ((x - x0) / (x1 - x0)) * iw;
    const Y = (y) => padT + ih - ((y - y0) / (y1 - y0)) * ih;

    // bands
    for (const b of spec.bands || []) {
      ctx.fillStyle = b.color || "rgba(53,230,194,0.06)";
      const bx0 = X(Math.max(x0, b.x0)), bx1 = X(Math.min(x1, b.x1));
      ctx.fillRect(bx0, padT, Math.max(0, bx1 - bx0), ih);
    }

    // grid
    ctx.strokeStyle = "rgba(35,52,72,0.55)";
    ctx.lineWidth = 1;
    ctx.font = "8.5px 'JetBrains Mono', monospace";
    ctx.fillStyle = "#56677d";
    const yTicks = spec.yTicks || 4;
    for (let i = 0; i <= yTicks; i++) {
      const yy = padT + (ih * i) / yTicks;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + iw, yy); ctx.stroke();
      const val = y1 - ((y1 - y0) * i) / yTicks;
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText(spec.fmtY ? spec.fmtY(val) : fmt(val, 1), padL - 6, yy);
    }
    const xTicks = spec.xTicks || 5;
    for (let i = 0; i <= xTicks; i++) {
      const xx = padL + (iw * i) / xTicks;
      ctx.beginPath(); ctx.moveTo(xx, padT); ctx.lineTo(xx, padT + ih); ctx.stroke();
      const val = x0 + ((x1 - x0) * i) / xTicks;
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(spec.fmtX ? spec.fmtX(val) : fmt(val, 1), xx, padT + ih + 6);
    }
    // axis labels
    if (spec.xLabel) {
      ctx.fillStyle = "#64768d"; ctx.textAlign = "right"; ctx.textBaseline = "bottom";
      ctx.font = "8px 'JetBrains Mono', monospace";
      ctx.fillText(spec.xLabel, padL + iw, h - 2);
    }
    if (spec.yLabel) {
      ctx.save();
      ctx.translate(12, padT + ih / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = "#64768d"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.font = "8px 'JetBrains Mono', monospace";
      ctx.fillText(spec.yLabel, 0, 0);
      ctx.restore();
    }

    // h/v lines
    for (const l of spec.vlines || []) {
      const xx = X(l.x);
      if (xx < padL || xx > padL + iw) continue;
      ctx.save();
      ctx.strokeStyle = l.color || "rgba(53,230,194,0.5)";
      ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(xx, padT); ctx.lineTo(xx, padT + ih); ctx.stroke();
      ctx.restore();
    }
    for (const l of spec.hlines || []) {
      const yy = Y(l.y);
      if (yy < padT || yy > padT + ih) continue;
      ctx.save();
      ctx.strokeStyle = l.color || "rgba(53,230,194,0.5)";
      ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + iw, yy); ctx.stroke();
      ctx.restore();
    }

    // series
    ctx.save();
    ctx.beginPath(); ctx.rect(padL, padT - 1, iw, ih + 2); ctx.clip();
    for (const s of spec.series) {
      if (!s.points || s.points.length < 2) continue;
      const path = new Path2D();
      s.points.forEach((p, i) => {
        const xx = X(p[0]), yy = Y(p[1]);
        if (i === 0) path.moveTo(xx, yy); else path.lineTo(xx, yy);
      });
      if (s.fill) {
        const fp = new Path2D(path);
        fp.lineTo(X(s.points[s.points.length - 1][0]), padT + ih);
        fp.lineTo(X(s.points[0][0]), padT + ih);
        fp.closePath();
        ctx.fillStyle = s.fill;
        ctx.fill(fp);
      }
      ctx.strokeStyle = s.color || "#35e6c2";
      ctx.lineWidth = s.width || 1.8;
      ctx.lineJoin = "round";
      if (s.glow !== false) { ctx.shadowColor = s.color || "#35e6c2"; ctx.shadowBlur = 9; }
      else ctx.shadowBlur = 0;
      if (s.dashed) ctx.setLineDash([4, 4]); else ctx.setLineDash([]);
      ctx.stroke(path);
      ctx.shadowBlur = 0;
      ctx.setLineDash([]);
    }

    // measured data: dots over the live curve
    const meas = this.overlay?.points;
    if (meas && meas.length) {
      const r = meas.length > 900 ? 1.4 : 2.2;
      ctx.fillStyle = "#ffd36e";
      ctx.shadowColor = "#ffd36e";
      ctx.shadowBlur = 6;
      for (const p of meas) {
        const xx = X(p[0]), yy = Y(p[1]);
        if (xx < padL - 2 || xx > padL + iw + 2 || yy < padT - 2 || yy > padT + ih + 2) continue;
        ctx.beginPath();
        ctx.arc(xx, yy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
    ctx.restore();

    // marker
    if (spec.marker) {
      const xx = X(spec.marker.x), yy = Y(spec.marker.y);
      if (xx >= padL - 4 && xx <= padL + iw + 4) {
        ctx.fillStyle = spec.marker.color || "#ffffff";
        ctx.shadowColor = spec.marker.color || "#fff";
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(xx, yy, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(xx, yy, 6, 0, Math.PI * 2); ctx.stroke();
      }
    }

    // legend
    if (spec.legend && spec.legend.length) {
      let lx = padL + 6, ly = padT + 4;
      ctx.font = "8px 'JetBrains Mono', monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "middle";
      for (const l of spec.legend) {
        ctx.fillStyle = l.color || "#35e6c2";
        ctx.fillRect(lx, ly - 2, 7, 3);
        ctx.fillStyle = "#8093a9";
        ctx.fillText(l.label, lx + 11, ly);
        lx += ctx.measureText(l.label).width + 24;
        if (lx > padL + iw - 40) { lx = padL + 6; ly += 11; }
      }
    }

    this.plotTitle.textContent = spec.title || "Signal";
    this.plotBadge.textContent = spec.badge || "LIVE";
    const caption = spec.caption || "";
    this.plotCaption.textContent = this.overlay
      ? `${caption}${caption ? " · " : ""}Measured overlay: ${this.overlay.points.length} points (${this.overlay.name})`
      : caption;
  }
}
