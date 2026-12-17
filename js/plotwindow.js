// ============================================================
//  plotwindow.js — free-form live graph for custom benches
//  Multi-series · arbitrary X/Y · per-series colours · detector
//  and crystal channels · static crystal tuning sweeps.
// ============================================================
import { fmt } from "./physics.js";

const PALETTE = [
  "#35e6c2", "#ff5d7a", "#ffd36e", "#8fd8ff", "#c9b8ff",
  "#54ff9a", "#ff9a3b", "#ff7ad9", "#5de7c7", "#9fb4ff",
];

const PRESETS = [
  { value: "det_t", label: "Detector power vs time" },
  { value: "source_t", label: "Source power vs time" },
  { value: "harm_t", label: "Harmonic power vs time" },
  { value: "harm_pct", label: "Harmonic fraction vs time" },
  { value: "pump_harm", label: "Pump → harmonic" },
  { value: "det_all", label: "All detectors vs time" },
  { value: "det_vs_pump", label: "Every detector vs source power" },
  { value: "crystal_eta", label: "Crystal efficiency vs time" },
  { value: "crystal_out", label: "Crystal output power vs time" },
  { value: "crystal_phase", label: "Crystal phase / Δk vs time" },
  { value: "rays_t", label: "Ray count vs time" },
];

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function nice(v) {
  if (!isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(1);
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}

export class GraphWindow {
  constructor() {
    this.exp = null;
    this.acc = 0;
    this.drawAcc = 0;
    this.mode = "live";
    this.sweep = null;
    this.sweepControl = "wavelength";
    this.sweepMetric = "eta_pct";
    this.sweepCrystal = "";
    this.axis = { auto: true, logY: false, xmin: "", xmax: "", ymin: "", ymax: "" };
    this.series = [{ x: "t", y: "detector_mW", color: PALETTE[0], label: "All detectors" }];
    this.data = [[]];
    this._keys = [];
    this._keysSig = "";
    this._fns = [];

    this.el = el("div", "graph-panel");
    this.el.setAttribute("aria-hidden", "true");

    const head = el("div", "graph-head");
    const title = el("div", "graph-title");
    title.append(el("b", null, "Live graph"), el("small", "graph-sub", "no bench"));
    this.sub = title.querySelector(".graph-sub");
    const spacer = el("div", "spacer");
    const close = el("button", "graph-close", "×");
    close.type = "button";
    close.title = "Close the graph";
    head.append(title, spacer, close);

    const body = el("div", "graph-body");
    const form = el("div", "graph-form");

    const presetField = el("div", "graph-field wide");
    presetField.appendChild(el("label", null, "Preset"));
    this.preset = document.createElement("select");
    for (const p of PRESETS) {
      const o = document.createElement("option");
      o.value = p.value;
      o.textContent = p.label;
      this.preset.appendChild(o);
    }
    presetField.appendChild(this.preset);
    form.appendChild(presetField);

    const seriesHead = el("div", "graph-series-head wide");
    seriesHead.appendChild(el("span", null, "Series"));
    this.addBtn = el("button", "graph-mini", "+ Add series");
    this.addBtn.type = "button";
    this.addBtn.title = "Plot another signal in its own colour";
    seriesHead.appendChild(this.addBtn);
    form.appendChild(seriesHead);

    this.seriesList = el("div", "graph-series-list wide");
    form.appendChild(this.seriesList);

    const axisRow = el("div", "graph-axis-row wide");
    this.autoChk = this._check("Auto scale", this.axis.auto, (v) => {
      this.axis.auto = v;
      this._draw();
    });
    this.logChk = this._check("Log Y", this.axis.logY, (v) => {
      this.axis.logY = v;
      this._draw();
    });
    axisRow.append(this.autoChk.wrap, this.logChk.wrap);
    this.axisInputs = {};
    for (const key of ["xmin", "xmax", "ymin", "ymax"]) {
      const f = el("div", "graph-axis-field");
      f.appendChild(el("label", null, key.toUpperCase()));
      const inp = document.createElement("input");
      inp.type = "number";
      inp.step = "any";
      inp.placeholder = "auto";
      inp.value = this.axis[key];
      inp.addEventListener("input", () => {
        this.axis[key] = inp.value;
        this.axis.auto = false;
        this.autoChk.input.checked = false;
        this._draw();
      });
      f.appendChild(inp);
      axisRow.appendChild(f);
      this.axisInputs[key] = inp;
    }
    form.appendChild(axisRow);

    const sweepRow = el("div", "graph-sweep-row wide");
    this.sweepCrystalSel = document.createElement("select");
    this.sweepControlSel = document.createElement("select");
    for (const [v, t] of [
      ["wavelength", "λ sweep"], ["angle", "Angle sweep"], ["period", "Period sweep"],
      ["temperature", "Temperature sweep"], ["length", "Length sweep"],
    ]) {
      const o = document.createElement("option");
      o.value = v; o.textContent = t;
      this.sweepControlSel.appendChild(o);
    }
    this.sweepControlSel.value = this.sweepControl;
    this.sweepMetricSel = document.createElement("select");
    for (const [v, t] of [
      ["eta_pct", "Efficiency %"], ["out_mW", "Output mW"],
      ["phase", "Phase"], ["lcoh_mm", "Coherence mm"],
    ]) {
      const o = document.createElement("option");
      o.value = v; o.textContent = t;
      this.sweepMetricSel.appendChild(o);
    }
    this.sweepMetricSel.value = this.sweepMetric;
    this.sweepBtn = el("button", "graph-mini accent", "Plot crystal sweep");
    this.sweepBtn.type = "button";
    this.liveBtn = el("button", "graph-mini", "Back to live");
    this.liveBtn.type = "button";
    sweepRow.append(
      el("span", "graph-sweep-label", "Crystal"),
      this.sweepCrystalSel, this.sweepControlSel, this.sweepMetricSel,
      this.sweepBtn, this.liveBtn,
    );
    form.appendChild(sweepRow);

    body.appendChild(form);

    const wrap = el("div", "graph-canvas-wrap");
    this.canvas = document.createElement("canvas");
    this.canvas.id = "graph-canvas";
    wrap.appendChild(this.canvas);
    body.appendChild(wrap);

    const foot = el("div", "graph-foot");
    this.note = el("div", "graph-note", "X and Y accept any signal name, arithmetic and Math functions.");
    const spacer2 = el("div", "spacer");
    const buttons = el("div", "graph-btn-row");
    this.clearBtn = el("button", "graph-btn", "Clear");
    this.clearBtn.type = "button";
    this.autoBtn = el("button", "graph-btn accent", "Auto-fit");
    this.autoBtn.type = "button";
    buttons.append(this.clearBtn, this.autoBtn);
    foot.append(this.note, spacer2, buttons);
    body.appendChild(foot);

    this.el.append(head, body);

    close.addEventListener("click", () => this.close());
    this.addBtn.addEventListener("click", () => this._addSeries());
    this.preset.addEventListener("change", () => this._applyPreset(this.preset.value));
    this.sweepControlSel.addEventListener("change", () => {
      this.sweepControl = this.sweepControlSel.value;
      if (this.mode === "sweep") this._plotSweep();
    });
    this.sweepMetricSel.addEventListener("change", () => {
      this.sweepMetric = this.sweepMetricSel.value;
      if (this.mode === "sweep") this._plotSweep();
    });
    this.sweepCrystalSel.addEventListener("change", () => {
      this.sweepCrystal = this.sweepCrystalSel.value;
      this._refreshSweepControls();
      if (this.mode === "sweep") this._plotSweep();
    });
    this.sweepBtn.addEventListener("click", () => this._plotSweep());
    this.liveBtn.addEventListener("click", () => this._backToLive());
    this.clearBtn.addEventListener("click", () => {
      this.data = this.series.map(() => []);
      this._draw();
    });
    this.autoBtn.addEventListener("click", () => {
      this.axis = { auto: true, logY: this.axis.logY, xmin: "", xmax: "", ymin: "", ymax: "" };
      this.autoChk.input.checked = true;
      for (const k of Object.keys(this.axisInputs)) this.axisInputs[k].value = "";
      this._draw();
    });

    this._bindDrag(head);
    document.body.appendChild(this.el);
    window.addEventListener("resize", () => this._draw());
    this._renderSeries();
  }

  get open() {
    return this.el.classList.contains("open");
  }

  _check(label, checked, onChange) {
    const wrap = el("label", "graph-check");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = checked;
    input.addEventListener("change", () => onChange(input.checked));
    wrap.append(input, el("span", null, label));
    return { wrap, input };
  }

  _bindDrag(head) {
    let start = null;
    head.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      if (e.target.closest("button, select, input")) return;
      const r = this.el.getBoundingClientRect();
      start = { x: e.clientX, y: e.clientY, left: r.left, top: r.top };
      head.classList.add("dragging");
      head.setPointerCapture?.(e.pointerId);
    });
    head.addEventListener("pointermove", (e) => {
      if (!start) return;
      const w = this.el.offsetWidth;
      const h = this.el.offsetHeight;
      const left = Math.min(window.innerWidth - w - 8, Math.max(8, start.left + e.clientX - start.x));
      const top = Math.min(window.innerHeight - h - 8, Math.max(8, start.top + e.clientY - start.y));
      this.el.style.left = `${left}px`;
      this.el.style.top = `${top}px`;
      this.el.style.right = "auto";
      this.el.style.bottom = "auto";
    });
    const end = () => {
      start = null;
      head.classList.remove("dragging");
    };
    head.addEventListener("pointerup", end);
    head.addEventListener("pointercancel", end);
  }

  _catalog() {
    try { return this.exp?.graphSignalCatalog?.() || []; } catch (e) { return []; }
  }

  _catalogLabel(key) {
    const hit = this._catalog().find((s) => s.key === key);
    return hit ? `${hit.label}${hit.unit ? ` (${hit.unit})` : ""}` : key;
  }

  _renderSeries() {
    if (!this.seriesList) return;
    this.seriesList.innerHTML = "";
    if (this.mode === "sweep" && this.sweep) {
      const box = el("div", "graph-sweep-summary");
      box.append(
        el("b", null, this.sweep.title),
        el("span", null, `${this.sweep.points.length} points · static physics curve`),
      );
      this.seriesList.appendChild(box);
      return;
    }
    const chips = this._catalog().slice(0, 60);
    this.series.forEach((s, i) => {
      const row = el("div", "graph-series");
      const color = document.createElement("input");
      color.type = "color";
      color.className = "graph-color";
      color.value = s.color;
      color.title = "Series colour";
      color.addEventListener("input", () => {
        s.color = color.value;
        this._draw();
      });

      const xf = el("div", "graph-series-field");
      xf.appendChild(el("label", null, "X"));
      const xin = document.createElement("input");
      xin.type = "text";
      xin.spellcheck = false;
      xin.value = s.x;
      xin.placeholder = "t";
      xin.setAttribute("list", "graph-signal-list");
      xin.addEventListener("input", () => {
        s.x = xin.value.trim() || "t";
        this._compile();
        this.data[i] = [];
      });
      xf.appendChild(xin);

      const yf = el("div", "graph-series-field");
      yf.appendChild(el("label", null, "Y"));
      const yin = document.createElement("input");
      yin.type = "text";
      yin.spellcheck = false;
      yin.value = s.y;
      yin.placeholder = "detector_mW";
      yin.setAttribute("list", "graph-signal-list");
      yin.addEventListener("input", () => {
        s.y = yin.value.trim() || "0";
        s.label = s.y;
        this._compile();
        this.data[i] = [];
      });
      yf.appendChild(yin);

      const rm = el("button", "graph-remove", "×");
      rm.type = "button";
      rm.title = "Remove this series";
      rm.addEventListener("click", () => {
        if (this.series.length <= 1) return;
        this.series.splice(i, 1);
        this.data.splice(i, 1);
        this._renderSeries();
        this._compile();
        this._draw();
      });

      row.append(color, xf, yf, rm);
      this.seriesList.appendChild(row);
    });

    // One shared datalist for expression autocompletion.
    let dl = document.getElementById("graph-signal-list");
    if (!dl) {
      dl = document.createElement("datalist");
      dl.id = "graph-signal-list";
      document.body.appendChild(dl);
    }
    dl.innerHTML = "";
    for (const c of chips) {
      const o = document.createElement("option");
      o.value = c.key;
      o.label = `${c.group} · ${c.label}`;
      dl.appendChild(o);
    }
  }

  _addSeries(x = "t", y = null, color = null) {
    if (!y) {
      const cats = this._catalog();
      const det = cats.find((c) => /^d\d+_mW$/.test(c.key) && !this.series.some((s) => s.y === c.key));
      y = det?.key || "harmonic_mW";
    }
    const s = {
      x,
      y,
      color: color || PALETTE[this.series.length % PALETTE.length],
      label: this._catalogLabel(y),
    };
    this.series.push(s);
    this.data.push([]);
    this._renderSeries();
    this._compile();
    this._draw();
  }

  _setSeries(rows) {
    this.series = rows.map((r, i) => ({
      x: r.x || "t",
      y: r.y || "detector_mW",
      color: r.color || PALETTE[i % PALETTE.length],
      label: r.label || this._catalogLabel(r.y || "detector_mW"),
    }));
    if (!this.series.length) {
      this.series = [{ x: "t", y: "detector_mW", color: PALETTE[0], label: "All detectors" }];
    }
    this.data = this.series.map(() => []);
    this._renderSeries();
    this._compile();
    this._draw();
  }

  _detectorKeys() {
    return this._catalog()
      .filter((c) => /^d\d+_mW$/.test(c.key))
      .map((c) => c.key);
  }

  _crystalKeys(re) {
    return this._catalog()
      .filter((c) => re.test(c.key))
      .map((c) => c.key);
  }

  _applyPreset(value) {
    this.mode = "live";
    this.sweep = null;
    const dets = this._detectorKeys();
    const crystalEta = this._crystalKeys(/^c\d+_eta_pct$/);
    const crystalOut = this._crystalKeys(/^c\d+_out_mW$/);
    switch (value) {
      case "det_all":
        if (dets.length) {
          this._setSeries(dets.map((k) => ({ x: "t", y: k })));
          break;
        }
        this._setSeries([{ x: "t", y: "detector_mW" }]);
        break;
      case "det_vs_pump":
        if (dets.length) {
          this._setSeries(dets.map((k) => ({ x: "source_mW", y: k })));
          break;
        }
        this._setSeries([{ x: "source_mW", y: "detector_mW" }]);
        break;
      case "crystal_eta":
        this._setSeries(crystalEta.length
          ? crystalEta.map((k) => ({ x: "t", y: k }))
          : [{ x: "t", y: "eta_pct" }]);
        break;
      case "crystal_out":
        this._setSeries(crystalOut.length
          ? crystalOut.map((k) => ({ x: "t", y: k }))
          : [{ x: "t", y: "harmonic_mW" }]);
        break;
      case "crystal_phase":
        this._setSeries(crystalEta.length
          ? this._crystalKeys(/^c\d+_phase$/).map((k) => ({ x: "t", y: k }))
          : [{ x: "t", y: "phase_factor" }]);
        break;
      case "det_t":
        this._setSeries([{ x: "t", y: "detector_mW" }]);
        break;
      case "source_t":
        this._setSeries([{ x: "t", y: "source_mW" }]);
        break;
      case "harm_t":
        this._setSeries([{ x: "t", y: "harmonic_mW" }]);
        break;
      case "harm_pct":
        this._setSeries([{ x: "t", y: "harmonic_pct" }]);
        break;
      case "pump_harm":
        this._setSeries([{ x: "source_mW", y: "harmonic_mW" }]);
        break;
      case "rays_t":
        this._setSeries([{ x: "t", y: "segments" }]);
        break;
      default:
        this._setSeries([{ x: "t", y: "detector_mW" }]);
    }
  }

  _sampleSignals() {
    if (!this.exp?.graphSignals) return { t: 0 };
    try { return this.exp.graphSignals(); } catch (e) { return { t: 0 }; }
  }

  _compile() {
    if (this.mode === "sweep") {
      this._fns = [];
      return;
    }
    const sample = this._sampleSignals();
    const cat = this._catalog();
    const keys = new Set([...Object.keys(sample), ...cat.map((c) => c.key)]);
    this._keys = [...keys].filter((k) => /^[A-Za-z_$][\w$]*$/.test(k));
    this._keysSig = this._keys.slice().sort().join("|");
    const decl = `"use strict";const {abs,min,max,sin,cos,tan,asin,acos,atan,atan2,sqrt,cbrt,log,log10,log2,exp,floor,ceil,round,pow,hypot,sign,PI,E}=Math;`;
    this._fns = this.series.map((s) => {
      try {
        const fx = new Function(...this._keys, decl + `return (${s.x || "t"});`);
        const fy = new Function(...this._keys, decl + `return (${s.y || "0"});`);
        return { fx, fy, err: null };
      } catch (e) {
        return { fx: null, fy: null, err: e.message };
      }
    });
    const bad = this._fns.find((f) => f.err);
    if (bad) {
      this.note.textContent = `Expression error: ${bad.err}`;
      this.note.style.color = "#ff8a9e";
    } else {
      const dets = this._detectorKeys().length;
      const crystals = this._crystalKeys(/^c\d+_eta_pct$/).length;
      this.note.textContent =
        `${this._keys.length} signals · ${dets} detector${dets === 1 ? "" : "s"} · ${crystals} nonlinear crystal${crystals === 1 ? "" : "s"} · type any signal name`;
      this.note.style.color = "#596c84";
    }
  }

  _eval(fn, vars) {
    return fn(...this._keys.map((k) => {
      const v = vars[k];
      return typeof v === "number" && isFinite(v) ? v : 0;
    }));
  }

  _ensureCompiled(vars) {
    const sig = Object.keys(vars).sort().join("|");
    if (sig !== this._sigOfSample) {
      this._sigOfSample = sig;
      this._compile();
    }
  }

  openFor(exp) {
    if (!exp?.graphSignals) return false;
    this.exp = exp;
    this.acc = 0;
    this.drawAcc = 0;
    this.mode = "live";
    this.sweep = null;
    this.selName = exp.meta?.title || "custom bench";
    const s = this._sampleSignals();
    this._sigOfSample = Object.keys(s).sort().join("|");
    this._compile();
    this._refreshCrystals();
    // Start with every detector if there is more than one, otherwise a
    // sensible single trace. The user can add or remove rows freely.
    const dets = this._detectorKeys();
    if (dets.length) {
      this._setSeries(dets.map((k) => ({ x: "t", y: k })));
    } else {
      // No detector on the bench: plot the first signal that carries a value,
      // so the graph never opens on a trace that is zero everywhere.
      const pick = ["harmonic_mW", "eta_pct", "source_mW", "segments", "parts"]
        .find((k) => Number(s[k]) > 0) || "source_mW";
      this._setSeries([{ x: "t", y: pick }]);
    }
    this.el.classList.add("open");
    document.body.classList.add("graph-open");
    this.el.setAttribute("aria-hidden", "false");
    this.sub.textContent = `${this.selName} · ${Object.keys(s).length} signals`;
    this._draw();
    return true;
  }

  _refreshCrystals() {
    const list = (() => {
      try { return this.exp?.graphCrystals?.() || []; } catch (e) { return []; }
    })();
    const prev = this.sweepCrystal;
    this.sweepCrystalSel.innerHTML = "";
    if (!list.length) {
      const o = document.createElement("option");
      o.value = "";
      o.textContent = "No nonlinear crystal";
      this.sweepCrystalSel.appendChild(o);
      this.sweepCrystal = "";
      this.sweepBtn.disabled = true;
      this._refreshSweepControls();
      return;
    }
    this.sweepBtn.disabled = false;
    for (const c of list) {
      const o = document.createElement("option");
      o.value = c.id;
      o.textContent = `${c.name}${c.auto ? " · auto" : ""}`;
      this.sweepCrystalSel.appendChild(o);
    }
    const keep = list.some((c) => c.id === prev) ? prev : list[0].id;
    this.sweepCrystal = keep;
    this.sweepCrystalSel.value = keep;
    this._refreshSweepControls();
  }

  // A periodically poled crystal tunes by poling period, not by angle; a
  // birefringent crystal tunes by angle, not by period. Offer only the
  // controls that actually change that crystal, so a sweep is never a flat line.
  _refreshSweepControls() {
    let list = [];
    try { list = this.exp?.graphCrystals?.() || []; } catch (e) { list = []; }
    const hit = list.find((c) => c.id === this.sweepCrystal) || (list.length ? list[0] : null);
    const qpm = !!hit && /^quasi|qpm/i.test(String(hit.phaseMatch || ""));
    const opts = qpm
      ? [["period", "Period Λ sweep"], ["wavelength", "λ sweep"], ["temperature", "Temperature sweep"], ["length", "Length sweep"]]
      : [["wavelength", "λ sweep"], ["angle", "Angle sweep"], ["temperature", "Temperature sweep"], ["length", "Length sweep"]];
    const keep = opts.some(([v]) => v === this.sweepControl) ? this.sweepControl : opts[0][0];
    this.sweepControl = keep;
    this.sweepControlSel.innerHTML = "";
    for (const [v, t] of opts) {
      const o = document.createElement("option");
      o.value = v;
      o.textContent = t;
      this.sweepControlSel.appendChild(o);
    }
    this.sweepControlSel.value = keep;
  }

  _plotSweep() {
    if (!this.exp?.graphSweep) return;
    if (this.sweepCrystalSel.value) this.sweepCrystal = this.sweepCrystalSel.value;
    const res = this.exp.graphSweep(this.sweepCrystal, this.sweepControl, this.sweepMetric);
    if (!res || !res.points?.length) {
      this.note.textContent = "No crystal sweep available — add a nonlinear crystal and pump it.";
      this.note.style.color = "#ffb454";
      return;
    }
    this.mode = "sweep";
    this.sweep = res;
    this.data = [res.points];
    this.series = [{
      x: res.xLabel,
      y: res.yLabel,
      color: PALETTE[0],
      label: res.title,
    }];
    this._renderSeries();
    this._compile();
    this.preset.value = "det_t";
    this.note.textContent = res.caption;
    this.note.style.color = "#7fd8c4";
    this._draw();
  }

  _backToLive() {
    this.mode = "live";
    this.sweep = null;
    this.preset.value = "det_all";
    this._applyPreset("det_all");
    this._compile();
    this._draw();
  }

  toggle(exp) {
    if (this.open && this.exp === exp) {
      this.close();
      return false;
    }
    return this.openFor(exp);
  }

  close() {
    this.el.classList.remove("open");
    document.body.classList.remove("graph-open");
    this.el.setAttribute("aria-hidden", "true");
    // Drop any dragged position so the panel always reopens on screen.
    this.el.style.left = "";
    this.el.style.top = "";
    this.el.style.right = "";
    this.el.style.bottom = "";
    this.exp = null;
  }

  update(exp, dt = 0) {
    if (!this.open || !exp || exp !== this.exp) return;
    this.drawAcc += dt;
    if (dt > 0 && this.mode === "live") {
      this.acc += dt;
      if (this.acc >= 0.055) {
        this.acc = 0;
        this._sample();
      }
    }
    if (this.drawAcc >= 0.09) {
      this.drawAcc = 0;
      this._draw();
    }
  }

  _sample() {
    if (this.mode !== "live") return;
    const s = this._sampleSignals();
    s.t = Number(s.t) || 0;
    this._ensureCompiled(s);
    this._fns.forEach((f, i) => {
      if (!f.fx || !f.fy) return;
      let x, y;
      try {
        x = Number(this._eval(f.fx, s));
        y = Number(this._eval(f.fy, s));
      } catch (e) {
        this.note.textContent = `Evaluation error: ${e.message}`;
        this.note.style.color = "#ff8a9e";
        return;
      }
      if (!isFinite(x) || !isFinite(y)) return;
      const arr = this.data[i] || (this.data[i] = []);
      const last = arr[arr.length - 1];
      if (last && Math.abs(last[0] - x) < 1e-9 && Math.abs(last[1] - y) < 1e-9) return;
      arr.push([x, y]);
      if (arr.length > 2000) arr.splice(0, arr.length - 2000);
    });
  }

  _draw() {
    const canvas = this.canvas;
    const parentW = canvas.parentElement?.clientWidth || 400;
    const w = Math.max(260, parentW);
    const h = 210;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "#040810";
    ctx.fillRect(0, 0, w, h);

    const padL = 46, padR = 12, padT = 14, padB = 30;
    const iw = w - padL - padR;
    const ih = h - padT - padB;

    const all = [];
    for (const arr of this.data) for (const p of arr) all.push(p);
    if (this.sweep?.marker?.best) all.push([this.sweep.marker.best[0], this.sweep.marker.best[1]]);

    if (all.length < 2) {
      this._grid(ctx, padL, padT, iw, ih);
      ctx.fillStyle = "#3f556d";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(this.mode === "sweep" ? "no sweep data" : "run the bench to plot", w / 2, h / 2);
      return;
    }

    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (const [x, yRaw] of all) {
      const y = this.axis.logY ? (yRaw > 0 ? Math.log10(yRaw) : NaN) : yRaw;
      if (!isFinite(y)) continue;
      xmin = Math.min(xmin, x); xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
    }
    if (!isFinite(xmin) || !isFinite(ymin)) {
      ctx.fillStyle = "#3f556d";
      ctx.font = "10px 'JetBrains Mono', monospace";
      ctx.textAlign = "center";
      ctx.fillText("signals are zero or negative on a log axis", w / 2, h / 2);
      return;
    }
    if (!this.axis.auto) {
      const v = (k) => { const n = Number(this.axis[k]); return this.axis[k] !== "" && isFinite(n) ? n : null; };
      const x0 = v("xmin"), x1 = v("xmax"), y0 = v("ymin"), y1 = v("ymax");
      if (x0 != null) xmin = x0;
      if (x1 != null) xmax = x1;
      if (y0 != null) ymin = this.axis.logY && y0 > 0 ? Math.log10(y0) : y0;
      if (y1 != null) ymax = this.axis.logY && y1 > 0 ? Math.log10(y1) : y1;
    }
    if (xmax - xmin < 1e-9) { xmin -= 0.5; xmax += 0.5; }
    if (ymax - ymin < 1e-9) {
      const pad = Math.max(0.5, Math.abs(ymin) * 0.1);
      ymin -= pad; ymax += pad;
    }
    const xp = (xmax - xmin) * 0.03;
    const yp = (ymax - ymin) * 0.07;
    if (this.axis.auto) { xmin -= xp; xmax += xp; ymin -= yp; ymax += yp; }

    const X = (v) => padL + ((v - xmin) / (xmax - xmin)) * iw;
    const Y = (v) => padT + ih - ((v - ymin) / (ymax - ymin)) * ih;

    this._grid(ctx, padL, padT, iw, ih);

    // axis tick labels
    ctx.fillStyle = "#5b728a";
    ctx.font = "8.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i <= 4; i++) {
      const raw = ymax - ((ymax - ymin) * i) / 4;
      const val = this.axis.logY ? Math.pow(10, raw) : raw;
      ctx.fillText(nice(val), padL - 6, padT + (ih * i) / 4);
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i <= 4; i++) {
      const val = xmin + ((xmax - xmin) * i) / 4;
      ctx.fillText(nice(val), padL + (iw * i) / 4, padT + ih + 6);
    }

    // series lines
    this.series.forEach((s, i) => {
      const pts = this.data[i] || [];
      if (pts.length < 1) return;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = this.mode === "sweep" ? 2.0 : 1.6;
      ctx.shadowColor = s.color;
      ctx.shadowBlur = this.mode === "sweep" ? 8 : 5;
      ctx.beginPath();
      let started = false;
      for (const [x, yRaw] of pts) {
        const y = this.axis.logY ? (yRaw > 0 ? Math.log10(yRaw) : NaN) : yRaw;
        if (!isFinite(y) || !isFinite(x)) { started = false; continue; }
        const px = X(x), py = Y(y);
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      if (this.mode === "live") {
        const last = pts[pts.length - 1];
        const y = this.axis.logY ? (last[1] > 0 ? Math.log10(last[1]) : NaN) : last[1];
        if (isFinite(y)) {
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(X(last[0]), Y(y), 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });

    // sweep optimum marker
    if (this.mode === "sweep" && this.sweep?.marker?.best) {
      const [bx, by] = this.sweep.marker.best;
      const y = this.axis.logY ? (by > 0 ? Math.log10(by) : NaN) : by;
      if (isFinite(y)) {
        ctx.strokeStyle = "rgba(255,255,255,0.55)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(X(bx), padT); ctx.lineTo(X(bx), padT + ih);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(X(bx), Y(y), 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // legend
    const labels = this.series.map((s, i) => ({
      color: s.color,
      text: this.mode === "sweep" ? s.y : (s.label || s.y),
      n: (this.data[i] || []).length,
    }));
    ctx.font = "8.5px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    let ly = padT + 6;
    for (const l of labels.slice(0, 7)) {
      ctx.fillStyle = l.color;
      ctx.fillRect(padL + 5, ly - 1, 7, 2);
      ctx.fillStyle = "#9db3c8";
      const txt = l.text.length > 34 ? l.text.slice(0, 32) + "…" : l.text;
      ctx.fillText(`${txt}${this.mode === "live" ? ` · ${l.n}` : ""}`, padL + 17, ly);
      ly += 11;
    }

    // axis title
    ctx.fillStyle = "#64768d";
    ctx.font = "8px 'JetBrains Mono', monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    const xLabel = this.mode === "sweep" ? this.sweep.xLabel : (this.series[0]?.x || "t");
    const yLabel = this.mode === "sweep" ? this.sweep.yLabel : (this.series.length === 1 ? this.series[0].y : "multiple Y");
    ctx.fillText(`${xLabel}  →  ${yLabel}`, padL + iw, h - 2);
  }

  _grid(ctx, padL, padT, iw, ih) {
    ctx.strokeStyle = "rgba(70,104,128,0.16)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const yy = padT + (ih * i) / 4;
      ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + iw, yy); ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const xx = padL + (iw * i) / 4;
      ctx.beginPath(); ctx.moveTo(xx, padT); ctx.lineTo(xx, padT + ih); ctx.stroke();
    }
  }
}
