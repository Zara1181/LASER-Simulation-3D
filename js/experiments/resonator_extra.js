// ============================================================
//  experiments/resonator_extra.js — mode locking, frequency comb
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex } from "../physics.js";

function cavity(lab, C = 0xff5b7d) {
  lab.gainTube({ x: -0.9, z: 0, rot: Math.PI / 2, length: 1.4, radius: 0.12, color: C, label: "Gain medium" });
  lab.mirror({ x: -2.2, z: 0, rot: -Math.PI / 2, label: "HR mirror" });
  lab.mirror({ x: 1.1, z: 0, rot: Math.PI / 2, label: "Output coupler" });
  return {
    a: lab.beam([[-2.2, BEAM_Y, 0], [1.1, BEAM_Y, 0]], { color: C, radius: 0.024, intensity: 0.8 }),
    out: lab.beam([[1.1, BEAM_Y, 0], [2.7, BEAM_Y, 0]], { color: C, radius: 0.018 }),
  };
}

// ---------------- Mode locking ----------------
export const ModeLocked = makeDemo({
  meta: {
    id: "modelock", title: "Mode-Locked Laser", category: "RESONATORS",
    group: "Resonators & gain", icon: "⌁", tag: "ultrashort · pulse train",
    blurb: "Lock a million longitudinal modes in phase and their amplitudes add only once per round trip. The laser emits a train of femtosecond pulses instead of a steady beam.",
  },
  defaults: { bandwidth: 8, avgPower: 1.0, length: 1.5, lambda: 800, scan: false },
  build(self) {
    const p = self.params;
    const C = wavelengthToHex(p.lambda);
    self.optics = cavity(self.lab, C);
    self.scr = self.lab.screen({ x: 0.5, z: -2.45, rot: 0, w: 1.35, h: 1.05, label: "Pulse train" });
  },
  controls() {
    return [
      { key: "bandwidth", label: "Gain bandwidth Δλ", min: 0.1, max: 60, step: 0.1, unit: "nm", digits: 1 },
      { key: "avgPower", label: "Average power", min: 0.01, max: 20, step: 0.01, unit: "W", digits: 2 },
      { key: "length", label: "Cavity length L", min: 0.1, max: 30, step: 0.01, unit: "m", digits: 2 },
      { key: "lambda", label: "Centre wavelength", min: 500, max: 1600, step: 0.1, unit: "nm", digits: 1 },
      { type: "toggle", key: "scan", label: "Animate the pulse train" },
    ];
  },
  update(self, dt) {
    if (self.params.scan) self.refresh();
  },
  refresh(self) {
    const p = self.params;
    const freqSpan = (3e8 * p.bandwidth * 1e-9) / (p.lambda * 1e-9) ** 2;
    const tau = 0.441 / Math.max(1e3, freqSpan);
    const frep = 3e8 / (2 * p.length);
    const nmode = Math.max(1, Math.round(freqSpan / frep));
    const peak = p.avgPower * (1 / Math.max(1e-9, tau * frep));
    self.tau = tau; self.frep = frep; self.nmode = nmode; self.peak = peak;
    const C = wavelengthToHex(p.lambda);
    self.optics.a.setColor(C); self.optics.out.setColor(C);
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const cy = H / 2;
      const T = 1 / frep;
      const cycles = 3;
      const duty = Math.min(0.9, tau * frep * 6);
      const phase = p.scan ? (self.time * 0.7) % 1 : 0;
      for (let draw = 0; draw < 3; draw++) {
        const x = (((draw + phase) % 3) / 3) * W;
        const width = Math.max(1.2, duty * (W / 3));
        const grd = ctx.createLinearGradient(x - width, 0, x + width, 0);
        grd.addColorStop(0, "rgba(255,93,122,0)");
        grd.addColorStop(0.5, "#ff9a3b");
        grd.addColorStop(1, "rgba(255,93,122,0)");
        ctx.strokeStyle = grd;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = -width; i <= width; i += 1) {
          const yy = cy - 52 * Math.exp(-Math.pow((i / (width * 0.32)) ** 2, 1.1));
          if (i === -width) ctx.moveTo(x + i, yy); else ctx.lineTo(x + i, yy);
        }
        ctx.stroke();
        ctx.fillStyle = "rgba(255,154,59,0.13)";
        ctx.fillRect(x - width, cy - 52, width * 2, 52);
      }
      ctx.strokeStyle = "rgba(150,200,220,0.18)";
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();
      caption(ctx, `τ ≈ ${(tau * 1e15).toFixed(0)} fs`, 14, H - 12, "left", "#ffb454");
      caption(ctx, `${(frep / 1e6).toFixed(1)} MHz`, W - 14, H - 12, "right", "#8fd8ff");
    });
  },
  readouts(self) {
    const p = self.params;
    return [
      { k: "Pulse duration", v: `${(self.tau * 1e15).toFixed(0)}`, unit: "fs", tone: "hot" },
      { k: "Repetition rate", v: fmt(self.frep / 1e6, 1), unit: "MHz" },
      { k: "Modes locked", v: fmt(self.nmode, 0) },
      { k: "Peak power", v: `${(self.peak / 1000).toFixed(1)}`, unit: "kW" },
      { k: "Duty cycle", v: `${(self.tau * self.frep * 100).toFixed(3)}`, unit: "%" },
      { k: "Cavity round trip", v: fmt((2 * p.length / 3e8) * 1e9, 2), unit: "ns" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    const T = 2 * p.length / 3e8;
    for (let i = 0; i <= 600; i++) {
      const t = (i / 600) * 3 * T;
      const env = Math.exp(-Math.pow((t % T) / Math.max(1e-15, self.tau), 2));
      pts.push([t * 1e9, env]);
    }
    return {
      title: "Mode-locked pulse train", badge: "ULTRASHORT",
      xLabel: "time (ns)", yLabel: "I / I₀", xRange: [0, 3 * T * 1e9], yRange: [0, 1.03],
      series: [{ points: pts, color: "#ffb454", width: 1.7 }],
      caption: "Pulses repeat every cavity round-trip time. Their width is set by the Fourier transform of the gain bandwidth.",
    };
  },
  insight(self) {
    const p = self.params;
    return `With Δλ = ${p.bandwidth.toFixed(1)} nm at ${p.lambda.toFixed(0)} nm the gain supports about <b>${self.nmode.toLocaleString()} longitudinal modes</b>. Locking them in phase gives a pulse of <b>${(self.tau * 1e15).toFixed(0)} fs</b> at ${(self.frep / 1e6).toFixed(1)} MHz; the peak power is ~${(self.peak / 1000).toFixed(1)} kW from only ${p.avgPower} W average.`;
  },
  theory: String.raw`
    <h3>Longitudinal modes</h3>
    <p>A cavity of length $L$ supports frequencies $f_m=m c/(2L)$, spaced by $f_{\rm rep}=c/(2L)$. Normally the modes oscillate independently and their phases wander. If a modulator or saturable absorber forces them to share a fixed phase, the sum becomes a short pulse:</p>
    <div class="eq">$$E(t)=\sum_{m=-M}^{M}e^{i2\pi(f_0+m f_{\rm rep})t}=e^{i2\pi f_0 t}\frac{\sin((2M+1)\pi f_{\rm rep}t)}{\sin(\pi f_{\rm rep}t)}$$</div>
    <p>The pulse duration is inversely proportional to the locked bandwidth,</p>
    <div class="eq">$$\tau\approx\frac{0.441}{\Delta\nu},\qquad \Delta\nu=\frac{c}{\lambda^2}\Delta\lambda$$</div>
    <p>so a 10 nm bandwidth near 800 nm supports pulses of a few hundred femtoseconds; 100 nm supports a few optical cycles.</p>
    <div class="callout"><span class="ico">◈</span><span>Mode locking is how femtosecond lasers and optical frequency combs are made. The 2023 Nobel Prize in Physics recognised attosecond pulses produced by a related phase-locking technique.</span></div>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the bandwidth to 40 nm and watch the pulses narrow while the peak power rises. Increase the cavity length and the pulse train stretches out in time.</span></div>
  `,
});

// ---------------- Frequency comb ----------------
export const FrequencyComb = makeDemo({
  meta: {
    id: "comb", title: "Optical Frequency Comb", category: "RESONATORS",
    group: "Resonators & gain", icon: "⋮⋮", tag: "metrology · f_rep · f_ceo",
    blurb: "A mode-locked laser in the frequency domain is a ruler of equally spaced lines. Two radio frequencies — f_rep and f_ceo — completely determine the optical spectrum.",
  },
  defaults: { frep: 100, fceo: 10, span: 3, lambda: 1550 },
  build(self) {
    const p = self.params;
    const C = wavelengthToHex(p.lambda);
    cavity(self.lab, C);
    self.scr = self.lab.screen({ x: 0.5, z: -2.45, rot: 0, w: 1.35, h: 1.05, label: "Comb spectrum" });
  },
  controls() {
    return [
      { key: "frep", label: "Repetition rate f_rep", min: 10, max: 1000, step: 1, unit: "MHz", digits: 0 },
      { key: "fceo", label: "Offset frequency f_ceo", min: 0, max: 100, step: 0.1, unit: "MHz", digits: 1 },
      { key: "span", label: "Displayed span", min: 0.2, max: 20, step: 0.1, unit: "THz", digits: 1 },
      { key: "lambda", label: "Centre wavelength", min: 500, max: 2000, step: 1, unit: "nm", digits: 0 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const spanHz = p.span * 1e12;
    const total = Math.max(3, Math.round(spanHz / (p.frep * 1e6)));
    self.lines = total;
    // A 3 THz span holds tens of thousands of teeth. Draw a light, even subset.
    const shown = Math.min(total, 160);
    self.shown = shown;
    // One spacing is frep, so f_ceo moves the teeth by a fraction of a spacing.
    const phase = Math.max(0, Math.min(0.999, p.fceo / p.frep));
    const C = wavelengthToHex(p.lambda);
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const baseY = H - 42;
      const maxH = H - 96;
      const x0 = 24;
      const span = W - 48;
      const step = span / shown;
      const half = (shown - 1) / 2;
      ctx.strokeStyle = C;
      ctx.shadowColor = C;
      ctx.shadowBlur = 6;
      ctx.lineWidth = Math.max(0.6, Math.min(1.4, step * 0.6));
      ctx.beginPath();
      for (let i = 0; i < shown; i++) {
        const x = x0 + (i + 0.5 + phase) * step;
        const env = Math.exp(-Math.pow((i - half) / (shown * 0.42), 2));
        const h = maxH * (0.3 + 0.7 * env);
        ctx.moveTo(x, baseY);
        ctx.lineTo(x, baseY - h);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(150,200,220,0.22)";
      ctx.beginPath(); ctx.moveTo(18, baseY); ctx.lineTo(W - 18, baseY); ctx.stroke();
      caption(ctx, `f_rep = ${p.frep} MHz`, 14, H - 12, "left", "#7fd8c4");
      caption(ctx, `f_ceo = ${p.fceo.toFixed(1)} MHz`, W - 14, H - 12, "right", "#ffb454");
      if (shown < total) {
        caption(ctx, `${Math.round(total).toLocaleString("en-US")} lines in span · ${shown} drawn`, 14, 26, "left", "#64768d");
      }
    });
  },
  readouts(self) {
    const p = self.params;
    return [
      { k: "Line spacing", v: String(p.frep), unit: "MHz" },
      { k: "Offset f_ceo", v: fmt(p.fceo, 1), unit: "MHz" },
      { k: "Lines in span", v: Math.round(self.lines).toLocaleString("en-US") },
      { k: "Centre λ", v: String(p.lambda), unit: "nm" },
      { k: "Line spacing in λ", v: fmt((p.lambda * 1e-9) ** 2 / 3e8 * p.frep * 1e6 * 1e12, 2), unit: "pm" },
      { k: "Pulse period", v: fmt(1000 / p.frep, 2), unit: "ns" },
    ];
  },
  plot(self) {
    const p = self.params;
    const total = Math.max(3, Math.round((p.span * 1e12) / (p.frep * 1e6)));
    const N = Math.min(total, 40);
    const spacing = p.frep;
    const sig = Math.max(1e-9, spacing * 0.012);
    const offs = [0, 0.004, 0.012, 0.03, 0.1, 0.35];
    const pts = [];
    for (let n = 0; n < N; n++) {
      const c = n * spacing + p.fceo;
      const left = offs.slice().reverse().map((o) => -o * spacing).filter((dx) => c + dx >= 0);
      for (const dx of left) pts.push([c + dx, Math.exp(-Math.pow(dx / sig, 2))]);
      for (const o of offs) pts.push([c + o * spacing, Math.exp(-Math.pow((o * spacing) / sig, 2))]);
    }
    const xMax = (N - 1) * spacing + p.fceo + spacing * 0.4;
    return {
      title: "Frequency-domain ruler", badge: "COMB",
      xLabel: "frequency offset (MHz)", yLabel: "comb line", xRange: [0, xMax], yRange: [0, 1.05],
      series: [{ points: pts, color: "#8fd8ff", width: 1.3 }],
      caption: N < total
        ? `Teeth sit at f_n = n·f_rep + f_ceo. This view shows the first ${N} of ${Math.round(total).toLocaleString("en-US")} lines in the span.`
        : "The absolute frequency of line n is f_n = n f_rep + f_ceo. This links optical frequencies to a microwave clock.",
    };
  },
  insight(self) {
    const p = self.params;
    return `The comb is fully described by <b>f_n = n f_rep + f_ceo</b>. With f_rep = ${p.frep} MHz and f_ceo = ${p.fceo.toFixed(1)} MHz, every line is known to the accuracy of a microwave reference — which is how optical clocks and exoplanet spectrographs are calibrated.`;
  },
  theory: String.raw`
    <h3>The comb equation</h3>
    <p>A pulse circulating in a mode-locked cavity has a carrier wave and an envelope. The carrier slips by a phase $\Delta\varphi$ per round trip, so the spectral lines are not exact harmonics of $f_{\rm rep}$:</p>
    <div class="eq">$$f_n=n f_{\rm rep}+f_{\rm ceo},\qquad f_{\rm ceo}=\frac{\Delta\varphi}{2\pi}f_{\rm rep}$$</div>
    <p>The two radio frequencies $f_{\rm rep}$ and $f_{\rm ceo}$ can be measured and locked. Once they are known, the frequency of every optical line is determined to extraordinary precision, bridging the ~10¹⁴ Hz optical gap and the ~10⁹ Hz electronic world.</p>
    <h3>Applications</h3>
    <p>Frequency combs underpin optical atomic clocks, precision spectroscopy, the redefinition of the metre, and the search for tiny drifts in fundamental constants. A comb can also be used as a highly parallel spectrometer, with each tooth acting as a separate calibration channel.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> change f_ceo and watch the whole comb shift sideways while the spacing stays fixed. That is the difference between a carrier-envelope phase and a repetition rate.</span></div>
  `,
});
