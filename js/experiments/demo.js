// ============================================================
//  experiments/demo.js — tiny framework for concept demonstrations
//  Each experiment supplies build / refresh / controls / plot /
//  readouts / insight / theory functions.
// ============================================================
import { BEAM_Y } from "../scene.js";
import { fmt } from "../physics.js";

export const CAMERAS = {
  perspective: { pos: [7.4, 6.2, 7.8], target: [0, 0.95, -0.2] },
  top: { pos: [0.001, 11.5, 0.001], target: [0, 0.6, -0.2] },
  side: { pos: [0.4, 3.4, 10.2], target: [0, 0.95, 0] },
  // Close view of the instrument screen, from the side it is drawn on.
  focus: { pos: [0.5, 1.6, -1.1], target: [0.5, 0.99, -2.45] },
};

export function paint(scr, fn) {
  if (!scr) return;
  const { ctx, canvas, texture } = scr;
  const W = canvas.width, H = canvas.height;
  ctx.fillStyle = "#03060a";
  ctx.fillRect(0, 0, W, H);
  fn(ctx, W, H);
  if (texture) texture.needsUpdate = true;
}

export function grid(ctx, W, H, cols = 8, rows = 6, color = "rgba(60,100,125,0.12)") {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  for (let i = 1; i < cols; i++) {
    const x = (W * i) / cols;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let i = 1; i < rows; i++) {
    const y = (H * i) / rows;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
}

export function reticle(ctx, W, H) {
  ctx.strokeStyle = "rgba(120,200,220,0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(W / 2, H * 0.06); ctx.lineTo(W / 2, H * 0.94); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W * 0.06, H / 2); ctx.lineTo(W * 0.94, H / 2); ctx.stroke();
}

export function line(ctx, pts, color, width = 1.6, glow = true) {
  if (!pts.length) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 7; }
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  if (glow) ctx.shadowBlur = 0;
}

export function caption(ctx, text, x, y, align = "left", color = "rgba(180,220,235,0.55)") {
  ctx.fillStyle = color;
  ctx.font = "500 15px 'JetBrains Mono', monospace";
  ctx.textAlign = align;
  ctx.textBaseline = "bottom";
  ctx.fillText(text, x, y);
}

export function blankPlot(title = "Signal", xLabel = "", yLabel = "") {
  return {
    title, badge: "—", xLabel, yLabel,
    series: [], caption: "Collecting data…",
  };
}

class BaseDemo {
  constructor(lab) {
    this.lab = lab;
    this.params = { ...(this.constructor.defaults || {}) };
    this.time = 0;
    this.cameras = CAMERAS;
  }
  build() {
    this.constructor._cfg.build?.(this);
    this.refresh();
  }
  controls() {
    return this.constructor._cfg.controls?.(this) || [];
  }
  onParam(key, v) {
    this.constructor._cfg.onParam?.(this, key, v);
    this.refresh();
  }
  refresh() {
    this.constructor._cfg.refresh?.(this);
  }
  update(dt) {
    this.time += dt;
    this.constructor._cfg.update?.(this, dt);
  }
  readouts() {
    return this.constructor._cfg.readouts?.(this) || [];
  }
  plot() {
    return this.constructor._cfg.plot?.(this) || blankPlot();
  }
  insight() {
    const f = this.constructor._cfg.insight;
    return typeof f === "function" ? f(this) : (f || "");
  }
  theory() {
    const t = this.constructor._cfg.theory;
    return typeof t === "function" ? t(this) : (t || "");
  }
}

export function makeDemo(cfg) {
  return class Demo extends BaseDemo {
    static meta = cfg.meta;
    static defaults = cfg.defaults || {};
    static _cfg = cfg;
  };
}

export { BEAM_Y, fmt };
