// ============================================================
//  experiments/nonlinear_extra.js — OPO, QPM tuning, FWM,
//  supercontinuum, Hong–Ou–Mandel
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex, wavelengthToRGB } from "../physics.js";
import { nonlinearOutputs } from "../bench/geometry.js";
import { idealQPMPeriod } from "../catalog/crystals.js";

function spectrumColor(lam) {
  const [r, g, b] = wavelengthToRGB(lam);
  return `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`;
}

// ---------------- OPO / OPA ----------------
export const OPO = makeDemo({
  meta: {
    id: "opo", title: "Optical Parametric Oscillator", category: "NONLINEAR",
    group: "Nonlinear & quantum", icon: "⧉", tag: "OPO · signal + idler",
    blurb: "A pump photon splits into signal and idler inside a χ⁽²⁾ crystal. With a cavity, parametric gain becomes oscillation and the output tunes across the near-infrared.",
    modelNote: "The gain and threshold curves here are illustrative: a loss-over-length threshold with an exponential gain. They show the behaviour, not a plane-wave solution. Use the SHG and QPM views for phase-matched numbers.",
  },
  defaults: { pumpWl: 532, signalWl: 800, pumpPower: 2.0, length: 20, loss: 0.05 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.pumpWl), wavelength: p.pumpWl, label: "Pump laser" });
    self.xtal = self.lab.crystal({ x: -0.6, z: 0, rot: -Math.PI / 2, length: p.length, tint: 0x7dffd2, role: "nonlinear", label: "χ⁽²⁾ OPO crystal" });
    self.m1 = self.lab.mirror({ x: -1.8, z: 0, rot: -Math.PI / 2, label: "HR signal" });
    self.m2 = self.lab.mirror({ x: 0.8, z: 0, rot: Math.PI / 2, label: "Output coupler" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "OPO spectrum" });
    self.bPump = self.lab.beam([[-3.1, BEAM_Y, 0], [2.5, BEAM_Y, 0]], { color: wavelengthToHex(p.pumpWl), radius: 0.018 });
    self.bSignal = self.lab.beam([[0.8, BEAM_Y, 0], [2.5, BEAM_Y, 0.35]], { color: "#ff8ad9", radius: 0.013 });
  },
  controls() {
    return [
      { key: "pumpWl", label: "Pump wavelength", min: 355, max: 1064, step: 1, unit: "nm", digits: 0 },
      { key: "signalWl", label: "Signal wavelength", min: 600, max: 2000, step: 1, unit: "nm", digits: 0 },
      { key: "pumpPower", label: "Pump power", min: 0.01, max: 20, step: 0.01, unit: "W", digits: 2 },
      { key: "length", label: "Crystal length", min: 1, max: 60, step: 1, unit: "mm", digits: 0 },
      { key: "loss", label: "Round-trip loss", min: 0.001, max: 0.5, step: 0.001, fmt: (v) => `${(v * 100).toFixed(1)}%` },
    ];
  },
  refresh(self) {
    const p = self.params;
    const invIdler = 1 / p.pumpWl - 1 / p.signalWl;
    const idler = invIdler > 0 ? 1 / invIdler : Infinity;
    self.idler = idler;
    const threshold = (p.loss * 1e3) / Math.max(1e-6, p.length);
    const gain = Math.exp(Math.max(0, (p.pumpPower - threshold) * 0.9));
    self.gain = gain;
    self.threshold = threshold;
    if (isFinite(idler)) {
      self.bSignal.setColor(spectrumColor(p.signalWl));
      self.bSignal.setIntensity(Math.min(1, 0.2 + gain / 6));
    }
    paint(self.scr, (ctx, W, H) => {
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      const baseY = H - 42;
      const peaks = [
        { wl: p.pumpWl, h: 0.9, w: 0.8, label: "pump" },
        { wl: p.signalWl, h: Math.min(0.95, 0.25 + gain / 5), w: 1.2, label: "signal" },
      ];
      if (isFinite(idler)) peaks.push({ wl: idler, h: Math.min(0.8, 0.15 + gain / 7), w: 1.6, label: "idler" });
      const lo = 350, hi = Math.max(1700, p.signalWl * 1.25);
      for (const pk of peaks) {
        if (pk.wl < lo || pk.wl > hi) continue;
        const x = 20 + ((pk.wl - lo) / (hi - lo)) * (W - 40);
        const grd = ctx.createLinearGradient(x - 20, 0, x + 20, 0);
        grd.addColorStop(0, "rgba(0,0,0,0)");
        grd.addColorStop(0.5, spectrumColor(pk.wl));
        grd.addColorStop(1, "rgba(0,0,0,0)");
        ctx.strokeStyle = grd;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = -36; i <= 36; i++) {
          const yy = baseY - (H - 100) * pk.h * Math.exp(-Math.pow(i / (10 * pk.w), 2));
          if (i === -36) ctx.moveTo(x + i, yy); else ctx.lineTo(x + i, yy);
        }
        ctx.stroke();
        ctx.fillStyle = spectrumColor(pk.wl);
        ctx.font = "10px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText(pk.label, x, baseY + 16);
      }
      ctx.strokeStyle = "rgba(150,200,220,0.2)";
      ctx.beginPath(); ctx.moveTo(16, baseY); ctx.lineTo(W - 16, baseY); ctx.stroke();
      caption(ctx, `λ_i = ${isFinite(idler) ? idler.toFixed(0) + " nm" : "—"}`, 14, H - 10, "left", "#7fd8c4");
      caption(ctx, `gain ${gain.toFixed(1)}×`, W - 14, H - 10, "right", "#ffb454");
    });
  },
  readouts(self) {
    const p = self.params;
    const invI = 1 / p.pumpWl - 1 / p.signalWl;
    const idler = invI > 0 ? 1 / invI : Infinity;
    return [
      { k: "Signal", v: String(p.signalWl), unit: "nm" },
      { k: "Idler", v: isFinite(idler) ? idler.toFixed(0) : "non-phase-matched", unit: isFinite(idler) ? "nm" : "" },
      { k: "Parametric gain", v: `${self.gain.toFixed(1)}×`, tone: self.gain > 3 ? "cool" : "warn" },
      { k: "Threshold pump", v: fmt(self.threshold, 2), unit: "W" },
      { k: "Photon energy", v: `${(1240 / p.signalWl).toFixed(3)}`, unit: "eV" },
      { k: "Quantum defect", v: `${(100 * (1 - p.pumpWl / p.signalWl)).toFixed(1)}`, unit: "%" },
    ];
  },
  plot(self) {
    const p = self.params;
    const invI = 1 / p.pumpWl - 1 / p.signalWl;
    const idler = invI > 0 ? 1 / invI : Infinity;
    const pts = [];
    for (let i = 0; i <= 300; i++) {
      const s = p.pumpWl + 50 + (i / 300) * (Math.min(2100, idler * 1.5 || 2100) - p.pumpWl - 50);
      const ii = 1 / (1 / p.pumpWl - 1 / s);
      pts.push([s, isFinite(ii) ? ii : 0]);
    }
    return {
      title: "Energy conservation: signal ↔ idler", badge: "OPO",
      xLabel: "signal λ (nm)", yLabel: "idler λ (nm)", xRange: [p.pumpWl + 20, 2100], yRange: [0, 2100],
      series: [{ points: pts, color: "#ff8ad9", width: 1.6 }],
      marker: { x: p.signalWl, y: isFinite(idler) ? idler : 0, color: "#fff" },
      caption: "The signal and idler are linked by 1/λp = 1/λs + 1/λi. Tuning one moves the other in the opposite direction.",
    };
  },
  insight(self) {
    const p = self.params;
    const invI = 1 / p.pumpWl - 1 / p.signalWl;
    const idler = invI > 0 ? 1 / invI : NaN;
    return `A ${p.pumpWl} nm pump photon splits into a ${p.signalWl} nm signal and a <b>${isFinite(idler) ? idler.toFixed(0) + " nm" : "—"} idler</b>. The parametric gain is ${self.gain.toFixed(1)}× and the oscillation threshold is about ${self.threshold.toFixed(2)} W for this cavity.`;
  },
  theory: String.raw`
    <h3>Parametric splitting</h3>
    <p>In a χ⁽²⁾ crystal a pump photon can annihilate into two lower-energy photons. Energy and momentum conservation give</p>
    <div class="eq">$$\frac{1}{\lambda_p}=\frac{1}{\lambda_s}+\frac{1}{\lambda_i},\qquad \vec{k}_p=\vec{k}_s+\vec{k}_i$$</div>
    <p>The signal and idler are coupled: once the signal is chosen, the idler follows. Phase matching selects the pair that grows; angle or temperature tuning moves the operating point across the near-infrared.</p>
    <h3>Threshold and gain</h3>
    <p>With a cavity around the crystal, the parametric gain must exceed the round-trip loss. Above threshold the OPO oscillates and converts a large fraction of the pump. Below threshold it is an optical parametric amplifier (OPA), useful for chirped-pulse amplification and quantum squeezing.</p>
    <div class="callout"><span class="ico">◈</span><span>OPOs are the workhorse of tunable mid-infrared spectroscopy, quantum optics (squeezed and entangled light) and difference-frequency generation.</span></div>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> choose a signal close to the pump and the idler jumps far into the infrared. Then increase the pump power above threshold and watch the signal grow.</span></div>
  `,
});

// ---------------- QPM temperature tuning ----------------
function qpmEval(self, temperature, period) {
  const p = self.params;
  const comp = {
    role: "nonlinear", material: "ppln", phaseMatch: "QPM", process: "shg",
    length: p.length, aperture: 10, auto_tune: false, pm_angle: 0,
    temperature, period: period ?? p.period, seed_wl: 1550,
  };
  try {
    const res = nonlinearOutputs(comp, 1064, p.pumpPower * 1000, { wmm: 0.5, peakFactor: 1 });
    return { eta: res.eta || 0, phase: res.phase || 0, dk: res.deltaK || 0, lcoh: res.lcoh || 0 };
  } catch (e) {
    return { eta: 0, phase: 0, dk: 0, lcoh: 0 };
  }
}

export const QPMTuning = makeDemo({
  meta: {
    id: "qpm", title: "Quasi-Phase-Matching & Temperature", category: "NONLINEAR",
    group: "Nonlinear & quantum", icon: "≋", tag: "PPLN · temperature tuning",
    blurb: "Flip the crystal orientation every coherence length and the generated wave never gets a chance to cancel. The poling period and temperature decide which wavelength converts.",
  },
  defaults: { period: 6.5, temperature: 25, length: 20, pumpPower: 1.0 },
  build(self) {
    const p = self.params;
    self.basePeriod = idealQPMPeriod("ppln", 1064);
    // Keep the exact Sellmeier period: rounding to 0.01 µm detunes a 20 mm
    // crystal by nearly two coherence lengths and kills the default peak.
    self.params.period = Number(self.basePeriod.toFixed(4));
    self.lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, color: wavelengthToHex(1064), wavelength: 1064, label: "1064 nm pump" });
    self.xtal = self.lab.crystal({ x: -0.5, z: 0, rot: -Math.PI / 2, length: p.length, tint: 0x7dffd2, role: "nonlinear", label: "PPLN in oven" });
    self.psu = self.lab.psu({ x: -0.5, z: 1.35, rot: 0, label: "Oven controller" });
    self.chiller = self.lab.chiller({ x: 0.9, z: 1.35, rot: 0, label: "TEC cooler" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Temperature tuning curve" });
    self.bPump = self.lab.beam([[-3.1, BEAM_Y, 0], [2.5, BEAM_Y, 0]], { color: "#ff5d7a", radius: 0.018 });
    self.bSH = self.lab.beam([[-0.5, BEAM_Y, 0], [2.5, BEAM_Y, 0.35]], { color: "#54ff9a", radius: 0.012 });
  },
  controls() {
    return [
      { key: "temperature", label: "Crystal temperature", min: -20, max: 220, step: 0.5, unit: "°C", digits: 1 },
      { key: "period", label: "Poling period Λ", min: 3, max: 40, step: 0.01, unit: "µm", digits: 2 },
      { key: "length", label: "Crystal length", min: 1, max: 60, step: 1, unit: "mm", digits: 0 },
      { key: "pumpPower", label: "Pump power", min: 0.01, max: 5, step: 0.01, unit: "W", digits: 2 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const r = qpmEval(self, p.temperature);
    self.res = r;
    self.bSH.setIntensity(Math.min(1, 0.1 + r.eta * 6));
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 48, padB = 34, iw = W - padL - 22, ih = H - 34 - padB;
      const X = (t) => padL + ((t + 20) / 240) * iw;
      const Y = (v) => 18 + ih - v * ih;
      const pts = [];
      for (let i = 0; i <= 240; i++) {
        const t = -20 + (240 * i) / 240;
        pts.push([X(t), Y(qpmEval(self, t).eta)]);
      }
      line(ctx, pts, "#54ff9a", 1.8);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(X(p.temperature), Y(r.eta), 3.2, 0, Math.PI * 2); ctx.fill();
      caption(ctx, "T (°C)", W - 16, H - 8, "right", "#64768d");
      caption(ctx, `η = ${(r.eta * 100).toFixed(2)}%`, 14, H - 10, "left", "#7fd8c4");
    });
  },
  readouts(self) {
    const p = self.params;
    const r = self.res || { eta: 0, dk: 0, lcoh: 0, phase: 0 };
    return [
      { k: "Conversion η", v: fmt(r.eta * 100, 3), unit: "%", tone: "cool" },
      { k: "Temperature", v: fmt(p.temperature, 1), unit: "°C" },
      { k: "Poling period", v: fmt(p.period, 2), unit: "µm" },
      { k: "Δk", v: `${(r.dk / 1000).toFixed(3)}`, unit: "1/mm" },
      { k: "Coherence length", v: isFinite(r.lcoh) ? fmt(r.lcoh * 1000, 2) : "∞", unit: "mm" },
      { k: "Phase factor", v: fmt(r.phase, 3) },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 300; i++) {
      const t = -20 + (240 * i) / 300;
      pts.push([t, qpmEval(self, t).eta * 100]);
    }
    return {
      title: "Quasi-phase-matched SHG vs temperature", badge: "PPLN",
      xLabel: "temperature (°C)", yLabel: "η (%)", xRange: [-20, 220],
      series: [{ points: pts, color: "#54ff9a", width: 1.7 }],
      marker: { x: p.temperature, y: (self.res?.eta || 0) * 100, color: "#fff" },
      caption: "The poling period fixes the phase-matching wavelength; temperature fine-tunes the index and therefore the peak.",
    };
  },
  insight(self) {
    const p = self.params;
    return `At ${p.temperature.toFixed(1)} °C the conversion is <b>${((self.res?.eta || 0) * 100).toFixed(3)}%</b>. The <b>${self.basePeriod?.toFixed(2)} µm</b> poling period is designed for 1064 nm; moving temperature by a few degrees shifts the peak, which is exactly how a PPLN oven is tuned.`;
  },
  theory: String.raw`
    <h3>Why poling works</h3>
    <p>In a normal crystal the generated second harmonic accumulates a phase mismatch $\Delta k=k_{2\omega}-2k_\omega$. After one coherence length $L_c=\pi/\Delta k$ the wave starts to cancel. If the crystal orientation is flipped every $L_c$, the sign of the nonlinear coefficient reverses and the contribution adds instead of subtracting.</p>
    <div class="eq">$$\Lambda=\frac{2\pi}{\Delta k}=\frac{2\pi}{k_{2\omega}-2k_\omega}$$</div>
    <p>This is quasi-phase-matching (QPM). The efficiency follows</p>
    <div class="eq">$$\eta\propto L^2\operatorname{sinc}^2\!\left(\frac{\Delta k L}{2}\right)$$</div>
    <p>so temperature or period tuning walks the sinc² peak. PPLN is the most common QPM material because its large $d_{33}$ gives high conversion in a few centimetres.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> change the poling period by 0.2 µm and watch the temperature peak move. Then detune the temperature by 20 °C and see the conversion collapse.</span></div>
  `,
});

// ---------------- Four-wave mixing ----------------
export const FourWaveMixing = makeDemo({
  meta: {
    id: "fwm", title: "Four-Wave Mixing", category: "NONLINEAR",
    group: "Nonlinear & quantum", icon: "⋔", tag: "χ⁽³⁾ · sidebands",
    blurb: "Two pump photons create a signal and an idler through the third-order susceptibility. In a fibre this gives parametric amplification, wavelength conversion and entangled photon pairs.",
  },
  defaults: { pumpWl: 1550, detuning: 100, pumpPower: 1.0, length: 2.0, beta2: 20 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.pumpWl), wavelength: p.pumpWl, label: "Pump" });
    self.fiber = self.lab.gainTube({ x: -0.4, z: 0, rot: Math.PI / 2, length: 1.6, radius: 0.10, color: 0x8fd8ff, label: "Highly nonlinear fibre" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "FWM sidebands" });
    self.bPump = self.lab.beam([[-3.1, BEAM_Y, 0], [2.5, BEAM_Y, 0]], { color: wavelengthToHex(p.pumpWl), radius: 0.017 });
    self.bSide = self.lab.beam([[0.6, BEAM_Y, 0], [2.5, BEAM_Y, 0.35]], { color: "#ff8ad9", radius: 0.010 });
  },
  controls() {
    return [
      { key: "pumpWl", label: "Pump wavelength", min: 780, max: 2000, step: 1, unit: "nm", digits: 0 },
      { key: "detuning", label: "Detuning Δf", min: 5, max: 1000, step: 1, unit: "GHz", digits: 0 },
      { key: "pumpPower", label: "Pump power", min: 0.01, max: 20, step: 0.01, unit: "W", digits: 2 },
      { key: "length", label: "Fibre length", min: 0.05, max: 50, step: 0.05, unit: "m", digits: 2 },
      { key: "beta2", label: "Dispersion β₂", min: -200, max: 200, step: 1, unit: "ps²/km", digits: 0 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const dw = 2 * Math.PI * p.detuning * 1e9;
    const beta2 = p.beta2 * 1e-27; // s²/m
    const dk = beta2 * dw * dw;
    self.dk = dk;
    const c = 299792458;
    const lp = p.pumpWl * 1e-9;
    const lamS = 1 / (1 / lp - p.detuning * 1e9 / c);
    const lamI = 1 / (1 / lp + p.detuning * 1e9 / c);
    self.lamS = lamS * 1e9; self.lamI = lamI * 1e9;
    const gain = 1 + 8 * p.pumpPower * Math.sqrt(p.length) * Math.exp(-Math.abs(dk) * p.length * 0.4);
    self.gain = gain;
    self.bSide.setColor(spectrumColor(self.lamS));
    self.bSide.setIntensity(Math.min(1, gain / 12));
    paint(self.scr, (ctx, W, H) => {
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      const baseY = H - 40;
      const peaks = [
        { wl: self.lamI, h: Math.min(0.8, 0.15 + gain / 14), label: "idler" },
        { wl: p.pumpWl, h: 0.9, label: "pump" },
        { wl: self.lamS, h: Math.min(0.8, 0.15 + gain / 14), label: "signal" },
      ];
      const lo = Math.min(self.lamI, p.pumpWl) * 0.92, hi = Math.max(self.lamS, p.pumpWl) * 1.08;
      for (const pk of peaks) {
        const x = 20 + ((pk.wl - lo) / (hi - lo || 1)) * (W - 40);
        const grd = ctx.createLinearGradient(x - 22, 0, x + 22, 0);
        grd.addColorStop(0, "rgba(0,0,0,0)");
        grd.addColorStop(0.5, spectrumColor(pk.wl));
        grd.addColorStop(1, "rgba(0,0,0,0)");
        ctx.strokeStyle = grd; ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = -30; i <= 30; i++) {
          const yy = baseY - (H - 96) * pk.h * Math.exp(-Math.pow(i / 9, 2));
          if (i === -30) ctx.moveTo(x + i, yy); else ctx.lineTo(x + i, yy);
        }
        ctx.stroke();
        ctx.fillStyle = spectrumColor(pk.wl);
        ctx.font = "10px 'JetBrains Mono', monospace"; ctx.textAlign = "center";
        ctx.fillText(pk.label, x, baseY + 15);
      }
      ctx.strokeStyle = "rgba(150,200,220,0.2)";
      ctx.beginPath(); ctx.moveTo(16, baseY); ctx.lineTo(W - 16, baseY); ctx.stroke();
      caption(ctx, `Δf = ${p.detuning} GHz`, 14, H - 10, "left", "#7fd8c4");
      caption(ctx, `gain ${gain.toFixed(1)}×`, W - 14, H - 10, "right", "#ffb454");
    });
  },
  readouts(self) {
    const p = self.params;
    return [
      { k: "Signal", v: self.lamS.toFixed(1), unit: "nm" },
      { k: "Idler", v: self.lamI.toFixed(1), unit: "nm" },
      { k: "Phase mismatch", v: `${(self.dk * 1e3).toFixed(2)}`, unit: "rad/m" },
      { k: "Parametric gain", v: `${self.gain.toFixed(1)}×`, tone: "cool" },
      { k: "Detuning", v: String(p.detuning), unit: "GHz" },
      { k: "Fibre length", v: fmt(p.length, 2), unit: "m" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 300; i++) {
      const df = 5 + (995 * i) / 300;
      const dw = 2 * Math.PI * df * 1e9;
      const dk = p.beta2 * 1e-27 * dw * dw;
      pts.push([df, 1 + 8 * p.pumpPower * Math.sqrt(p.length) * Math.exp(-Math.abs(dk) * p.length * 0.4)]);
    }
    return {
      title: "Parametric gain vs frequency detuning", badge: "χ⁽³⁾",
      xLabel: "Δf (GHz)", yLabel: "gain (×)", xRange: [0, 1000],
      series: [{ points: pts, color: "#8fd8ff", width: 1.6 }],
      marker: { x: p.detuning, y: self.gain, color: "#fff" },
      caption: "Phase matching limits the gain bandwidth. Near zero dispersion the sidebands can extend over many terahertz.",
    };
  },
  insight(self) {
    const p = self.params;
    return `The pump at ${p.pumpWl.toFixed(0)} nm generates a signal at <b>${self.lamS.toFixed(1)} nm</b> and an idler at <b>${self.lamI.toFixed(1)} nm</b>. The phase mismatch from β₂ = ${p.beta2} ps²/km sets the gain bandwidth; this is the same process used in fibre optical parametric oscillators and wavelength converters.`;
  },
  theory: String.raw`
    <h3>Third-order mixing</h3>
    <p>Four waves exchange energy through the χ⁽³⁾ nonlinearity. With two pump photons the process is degenerate four-wave mixing:</p>
    <div class="eq">$$2\omega_p=\omega_s+\omega_i,\qquad 2k_p=k_s+k_i+\Delta k$$</div>
    <p>Energy conservation fixes the sidebands; phase matching fixes the efficiency. Expanding the propagation constant around the pump gives</p>
    <div class="eq">$$\Delta k\approx\beta_2(\omega_s-\omega_p)^2+\tfrac{1}{12}\beta_4(\omega_s-\omega_p)^4$$</div>
    <p>When dispersion is small the gain bandwidth can be enormous, which is why highly nonlinear fibre is used for broadband parametric amplifiers and supercontinuum generation.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set β₂ = 0 and increase the detuning to 1 THz. The sidebands move far apart while the gain stays high — the hallmark of a dispersion-flattened fibre.</span></div>
  `,
});

// ---------------- Supercontinuum ----------------
function scSpectrum(self, lam) {
  const p = self.params;
  const l0 = p.pumpWl;
  const width = 180 + 60 * Math.log10(1 + p.peakPower) + 320 * p.length;
  const soliton = Math.exp(-Math.pow((lam - l0) / (width * 0.55), 2));
  const blue = 0.45 * Math.exp(-Math.pow((lam - l0 * 0.62) / (width * 0.28), 2));
  const red = 0.55 * Math.exp(-Math.pow((lam - l0 * 1.42) / (width * 0.24), 2));
  const raman = 0.28 * Math.exp(-Math.pow((lam - l0 * 1.17) / (width * 0.16), 2));
  const edge = Math.exp(-Math.pow((lam - l0) / (width * 2.2), 6));
  return Math.max(0, (soliton + blue + red + raman) * edge);
}

export const Supercontinuum = makeDemo({
  meta: {
    id: "supercontinuum", title: "Supercontinuum Generation", category: "NONLINEAR",
    group: "Nonlinear & quantum", icon: "≋≋", tag: "photonic fibre · octave",
    blurb: "A femtosecond pulse in a photonic-crystal fibre can broaden into an octave-spanning white-light continuum. Soliton fission, Raman scattering and dispersive waves all contribute.",
  },
  defaults: { pumpWl: 1064, peakPower: 10, length: 0.5, pulse: 0.15, gamma: 10 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.pumpWl), wavelength: p.pumpWl, label: "fs pump" });
    self.fiber = self.lab.gainTube({ x: -0.3, z: 0, rot: Math.PI / 2, length: 1.8, radius: 0.08, color: 0xffffff, label: "Photonic-crystal fibre" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Supercontinuum spectrum" });
    self.bIn = self.lab.beam([[-3.1, BEAM_Y, 0], [-1.2, BEAM_Y, 0]], { color: wavelengthToHex(p.pumpWl), radius: 0.016 });
    self.bOut = self.lab.beam([[0.6, BEAM_Y, 0], [2.5, BEAM_Y, 0]], { color: "#ffffff", radius: 0.022 });
  },
  controls() {
    return [
      { key: "pumpWl", label: "Pump wavelength", min: 700, max: 1600, step: 1, unit: "nm", digits: 0 },
      { key: "peakPower", label: "Peak power", min: 0.1, max: 200, step: 0.1, unit: "kW", digits: 1 },
      { key: "length", label: "Fibre length", min: 0.02, max: 5, step: 0.01, unit: "m", digits: 2 },
      { key: "pulse", label: "Pulse duration", min: 0.02, max: 2, step: 0.01, unit: "ps", digits: 2 },
      { key: "gamma", label: "Nonlinearity γ", min: 1, max: 100, step: 0.5, unit: "1/(W·km)", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    self.bOut.setColor("#ffffff");
    self.bOut.setIntensity(Math.min(1, 0.3 + Math.log10(1 + p.peakPower) / 3));
    paint(self.scr, (ctx, W, H) => {
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      const padL = 18, padB = 34, iw = W - padL - 16, ih = H - 30 - padB;
      const lo = 350, hi = 2600;
      const X = (lam) => padL + ((lam - lo) / (hi - lo)) * iw;
      const Y = (v) => 14 + ih - v * ih;
      for (let x = 0; x < iw; x++) {
        const lam = lo + (x / iw) * (hi - lo);
        const [r, g, b] = wavelengthToRGB(lam);
        ctx.fillStyle = `rgba(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0},0.16)`;
        ctx.fillRect(padL + x, 14, 1, ih);
      }
      const pts = [];
      for (let i = 0; i <= 500; i++) {
        const lam = lo + ((hi - lo) * i) / 500;
        pts.push([X(lam), Y(scSpectrum(self, lam))]);
      }
      line(ctx, pts, "#ffffff", 2);
      const xm = X(p.pumpWl);
      ctx.strokeStyle = "rgba(255,211,110,0.5)"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(xm, 14); ctx.lineTo(xm, 14 + ih); ctx.stroke();
      ctx.setLineDash([]);
      caption(ctx, "350 nm", padL, H - 8, "left", "#64768d");
      caption(ctx, "2600 nm", W - 16, H - 8, "right", "#64768d");
      caption(ctx, `${p.peakPower} kW · ${p.pulse} ps`, W - 16, 26, "right", "#8fd8ff");
    });
  },
  readouts(self) {
    const p = self.params;
    const ld = (p.pulse * 1e-12) ** 2 / 20e-27; // rough dispersion length
    const lnl = 1 / (p.gamma * p.peakPower * 1e3);
    return [
      { k: "Peak power", v: fmt(p.peakPower, 1), unit: "kW", tone: "hot" },
      { k: "Soliton order N", v: fmt(Math.sqrt(ld / Math.max(1e-9, lnl)), 1) },
      { k: "Dispersion length", v: fmt(ld * 1e3, 2), unit: "mm" },
      { k: "Nonlinear length", v: fmt(lnl * 1e3, 2), unit: "mm" },
      { k: "Bandwidth", v: fmt(350 + 320 * p.length, 0), unit: "nm" },
      { k: "Pulse energy", v: fmt(p.peakPower * p.pulse, 3), unit: "nJ" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 500; i++) {
      const lam = 350 + (2250 * i) / 500;
      pts.push([lam, scSpectrum(self, lam)]);
    }
    return {
      title: "Octave-spanning continuum", badge: "SC",
      xLabel: "λ (nm)", yLabel: "spectral density", xRange: [350, 2600], yRange: [0, 1.05],
      series: [{ points: pts, color: "#ffffff", width: 1.8 }],
      caption: "Soliton fission creates a broad blue-shifted dispersive wave while Raman scattering pushes energy to the red.",
    };
  },
  insight(self) {
    const p = self.params;
    return `A ${p.pulse} ps, ${p.peakPower} kW pulse in ${p.length} m of photonic fibre reaches a soliton order of about ${Math.sqrt((((p.pulse * 1e-12) ** 2 / 20e-27)) / (1 / (p.gamma * p.peakPower * 1e3))).toFixed(1)}. The continuum spans roughly ${(350 + 320 * p.length).toFixed(0)} nm, enough for OCT, spectroscopy and frequency-comb self-referencing.`;
  },
  theory: String.raw`
    <h3>Nonlinear fibre optics</h3>
    <p>An ultrashort pulse in a fibre obeys the nonlinear Schrödinger equation. The two key lengths are</p>
    <div class="eq">$$L_D=\frac{T_0^2}{|\beta_2|},\qquad L_{\rm NL}=\frac{1}{\gamma P_0}$$</div>
    <p>The soliton order $N=\sqrt{L_D/L_{\rm NL}}$ tells you how strongly the pulse is reshaped. When $N\gg1$ the pulse undergoes soliton fission, emitting dispersive waves and Raman-shifted solitons; the spectrum can span more than an octave.</p>
    <h3>Photonic-crystal fibre</h3>
    <p>An array of air holes surrounds a tiny silica core. The large index contrast lets the dispersion zero move into the visible and enhances the nonlinearity through the small effective area. A few centimetres of PCF can turn a 100 fs pulse into a white-light continuum.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> raise the peak power and fibre length: the blue and red wings expand. Drop the power below a few kilowatts and the continuum collapses back to the pump line.</span></div>
  `,
});

// ---------------- Hong–Ou–Mandel ----------------
export const HOM = makeDemo({
  meta: {
    id: "hom", title: "Hong–Ou–Mandel Dip", category: "QUANTUM",
    group: "Nonlinear & quantum", icon: "∧", tag: "two photons · bunching",
    blurb: "Two indistinguishable photons enter a 50:50 splitter from opposite ports. They always leave together — the coincidence rate drops to zero when their delays match.",
  },
  defaults: { delay: 0, coherence: 0.35, visibility: 0.98, rate: 1.0 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.5, z: 1.2, rot: Math.PI / 2, color: wavelengthToHex(810), wavelength: 810, label: "Pump / SPDC" });
    self.xtal = self.lab.crystal({ x: -1.6, z: 1.2, rot: -Math.PI / 2, length: 4, tint: 0x7dffd2, role: "nonlinear", label: "SPDC crystal" });
    self.bs = self.lab.beamsplitter({ x: 0.4, z: 0, rot: -Math.PI / 4, label: "50 : 50 fibre splitter" });
    self.d1 = self.lab.detector({ x: 0.4, z: -2.0, rot: Math.PI, label: "Detector 1", title: "COINC" });
    self.d2 = self.lab.detector({ x: 2.4, z: 0, rot: -Math.PI / 2, label: "Detector 2", title: "COINC" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "HOM coincidence dip" });
    self.b1 = self.lab.beam([[-1.6, BEAM_Y, 1.2], [0.4, BEAM_Y, 0.4]], { color: "#8fd8ff", radius: 0.014 });
    self.b2 = self.lab.beam([[-1.6, BEAM_Y, 0.8], [0.4, BEAM_Y, -0.4]], { color: "#ff8ad9", radius: 0.014 });
    self.bOut1 = self.lab.beam([[0.4, BEAM_Y, 0], [0.4, BEAM_Y, -1.9]], { color: "#8fd8ff", radius: 0.012 });
    self.bOut2 = self.lab.beam([[0.4, BEAM_Y, 0], [2.3, BEAM_Y, 0]], { color: "#ff8ad9", radius: 0.012 });
  },
  controls() {
    return [
      { key: "delay", label: "Relative delay Δτ", min: -1.5, max: 1.5, step: 0.005, unit: "ps", digits: 3 },
      { key: "coherence", label: "Coherence time τc", min: 0.02, max: 2, step: 0.01, unit: "ps", digits: 2 },
      { key: "visibility", label: "Dip visibility", min: 0, max: 1, step: 0.01, pct: true, digits: 0 },
      { key: "rate", label: "Pair rate", min: 0.01, max: 5, step: 0.01, unit: "MHz", digits: 2 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const dip = 1 - p.visibility * Math.exp(-Math.pow(p.delay / (p.coherence * Math.SQRT2), 2));
    self.dip = dip;
    self.bOut1.setIntensity(Math.max(0.02, dip * 0.8));
    self.bOut2.setIntensity(Math.max(0.02, dip * 0.8));
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 46, padB = 34, iw = W - padL - 20, ih = H - 32 - padB;
      const X = (d) => padL + ((d + 1.5) / 3) * iw;
      const Y = (v) => 18 + ih - v * ih;
      const pts = [];
      for (let i = 0; i <= 300; i++) {
        const d = -1.5 + (3 * i) / 300;
        const v = 1 - p.visibility * Math.exp(-Math.pow(d / (p.coherence * Math.SQRT2), 2));
        pts.push([X(d), Y(v)]);
      }
      line(ctx, pts, "#ff8ad9", 1.8);
      ctx.strokeStyle = "rgba(150,200,220,0.25)";
      ctx.beginPath(); ctx.moveTo(padL, 18); ctx.lineTo(padL, 18 + ih); ctx.lineTo(padL + iw, 18 + ih); ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(X(p.delay), Y(dip), 3.2, 0, Math.PI * 2); ctx.fill();
      for (const v of [0, 0.5, 1]) {
        ctx.fillStyle = "#4f647c"; ctx.font = "9px 'JetBrains Mono', monospace";
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(v.toFixed(1), padL - 6, Y(v));
      }
      caption(ctx, "Δτ (ps)", W - 16, H - 8, "right", "#64768d");
      caption(ctx, `coincidence ${(dip * 100).toFixed(1)}%`, 14, H - 10, "left", "#ffb454");
    });
  },
  readouts(self) {
    const p = self.params;
    return [
      { k: "Coincidence", v: fmt(self.dip * 100, 1), unit: "%", tone: self.dip < 0.2 ? "cool" : "warn" },
      { k: "Dip depth", v: fmt(p.visibility * 100, 1), unit: "%" },
      { k: "Coherence time", v: fmt(p.coherence, 2), unit: "ps" },
      { k: "Delay", v: fmt(p.delay, 3), unit: "ps" },
      { k: "Pair rate", v: fmt(p.rate, 2), unit: "MHz" },
      { k: "Coinc. rate", v: fmt(p.rate * self.dip, 3), unit: "MHz" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 500; i++) {
      const d = -1.5 + (3 * i) / 500;
      pts.push([d, 1 - p.visibility * Math.exp(-Math.pow(d / (p.coherence * Math.SQRT2), 2))]);
    }
    return {
      title: "Hong–Ou–Mandel coincidence dip", badge: "QUANTUM",
      xLabel: "delay Δτ (ps)", yLabel: "coincidence", xRange: [-1.5, 1.5], yRange: [0, 1.03],
      series: [{ points: pts, color: "#ff8ad9", width: 1.7 }],
      marker: { x: p.delay, y: self.dip, color: "#fff" },
      caption: "At zero delay the two photons are indistinguishable and bunch at the splitter; the coincidence rate vanishes.",
    };
  },
  insight(self) {
    const p = self.params;
    return self.dip < 0.2
      ? `At Δτ ≈ 0 the photons are indistinguishable, so their amplitudes cancel at the splitter and they leave together. The coincidence rate is down to <b>${(self.dip * 100).toFixed(1)}%</b> — a direct signature of two-photon interference.`
      : `Once the delay exceeds the coherence time (${p.coherence.toFixed(2)} ps) the photons become distinguishable, the interference washes out, and the coincidence rate returns to <b>${(self.dip * 100).toFixed(1)}%</b>.`;
  },
  theory: String.raw`
    <h3>Two-photon interference</h3>
    <p>Send one photon into each input port of a 50:50 beam splitter. The amplitudes for both photons leaving the same output port interfere destructively; the amplitude for one photon at each port interferes constructively. The result is</p>
    <div class="eq">$$P_{\rm coinc}(\tau)=P_0\left[1-V e^{-\tau^2/2\tau_c^2}\right]$$</div>
    <p>At zero delay the coincidence probability goes to zero for indistinguishable photons. This is the Hong–Ou–Mandel effect, and the width of the dip measures the coherence time of the photons.</p>
    <h3>Why it is quantum</h3>
    <p>The effect cannot be explained by classical wave interference: each photon interferes with itself, but the two-photon amplitude is what cancels. It is the standard test of photon indistinguishability and a key resource for linear-optical quantum computing, Bell-state measurement and quantum repeaters.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> reduce the visibility to 50% — the dip no longer reaches zero, which is what happens when the photons are only partially indistinguishable. Then change τc and watch the dip width.</span></div>
  `,
});
