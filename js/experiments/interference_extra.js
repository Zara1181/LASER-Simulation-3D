// ============================================================
//  experiments/interference_extra.js — Fabry–Pérot, Sagnac,
//  Newton's rings, thin-film interference
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex, wavelengthToRGB } from "../physics.js";

function rings(scr, fn) {
  paint(scr, (ctx, W, H) => {
    const cx = W / 2, cy = H / 2;
    fn(ctx, W, H, cx, cy);
  });
}

const PHASE_UNITS = [[1, "rad"], [1e-3, "mrad"], [1e-6, "µrad"], [1e-9, "nrad"], [1e-12, "prad"]];
const LENGTH_UNITS = [[1, "m"], [1e-3, "mm"], [1e-6, "µm"], [1e-9, "nm"], [1e-12, "pm"]];

/** Pick the largest unit that keeps the value above 1. */
function readable(value, ladder) {
  const abs = Math.abs(value);
  for (const [factor, unit] of ladder) {
    if (abs >= factor) return { v: value / factor, unit };
  }
  const [factor, unit] = ladder[ladder.length - 1];
  return { v: value / factor, unit };
}

// ---------------- Fabry–Pérot ----------------
export const FabryPerot = makeDemo({
  meta: {
    id: "etalon", title: "Fabry–Pérot Etalon", category: "INTERFERENCE",
    group: "Interference & coherence", icon: "▤", tag: "cavity · Airy",
    blurb: "Two parallel mirrors make a wavelength filter. The transmission is a comb of extremely narrow Airy peaks whose sharpness is set by the mirror reflectance.",
  },
  defaults: { gap: 2.0, refl: 0.9, n: 1.0, lambda: 632.8 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Laser" });
    self.etalon = self.lab.etalon({ x: 0.2, z: 0, rot: -Math.PI / 2, radius: 0.28, thickness: 0.14, label: "Fabry–Pérot etalon" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Airy fringes" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-0.26, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.021 });
    self.bOut = self.lab.beam([[0.66, BEAM_Y, 0], [2.6, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.018 });
    self.bounce = self.lab.beam([[0.2, BEAM_Y, 0], [0.2, BEAM_Y, 0]], { color: "#ffd36e", radius: 0.008 });
  },
  controls() {
    return [
      { key: "gap", label: "Mirror spacing d", min: 0.05, max: 12, step: 0.01, unit: "mm", digits: 2 },
      { key: "refl", label: "Mirror reflectance R", min: 0.05, max: 0.995, step: 0.005, fmt: (v) => `${(v * 100).toFixed(1)}%` },
      { key: "n", label: "Cavity index n", min: 1, max: 2.5, step: 0.01, digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const F = (4 * p.refl) / Math.pow(1 - p.refl, 2);
    self.F = F;
    const OPD = 2 * p.n * p.gap * 1e6; // nm
    self.phase = (2 * Math.PI * OPD) / p.lambda;
    self.T = 1 / (1 + F * Math.pow(Math.sin(self.phase / 2), 2));
    rings(self.scr, (ctx, W, H, cx, cy) => {
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      const maxR = Math.min(W, H) * 0.47;
      for (let r = maxR; r >= 0; r -= 1.2) {
        const th = (r / maxR) * 0.22; // divergence angle rad
        const dphi = (4 * Math.PI * p.n * p.gap * 1e-3 * Math.cos(th)) / (p.lambda * 1e-9);
        const I = 1 / (1 + F * Math.pow(Math.sin(dphi / 2), 2));
        const [rr, gg, bb] = wavelengthToRGB(p.lambda);
        const a = Math.min(1, I * 0.95);
        ctx.fillStyle = `rgba(${Math.round(rr * 255)},${Math.round(gg * 255)},${Math.round(bb * 255)},${a})`;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath(); ctx.arc(cx, cy, maxR, 0, Math.PI * 2); ctx.stroke();
      caption(ctx, `F = ${F.toFixed(0)}`, 14, H - 12, "left");
      caption(ctx, `T = ${(self.T * 100).toFixed(1)}%`, W - 14, H - 12, "right");
    });
  },
  readouts(self) {
    const p = self.params;
    const F = self.F || 1;
    const finesse = (Math.PI * Math.sqrt(p.refl)) / (1 - p.refl);
    const fsrNm = (p.lambda * p.lambda) / (2 * p.n * p.gap * 1e6);
    return [
      { k: "Free spectral range", v: fmt(fsrNm, 3), unit: "nm" },
      { k: "Finesse", v: fmt(finesse, 0), tone: "cool" },
      { k: "Peak transmission", v: fmt((self.T || 0) * 100, 1), unit: "%" },
      { k: "Coefficient F", v: fmt(F, 0) },
      { k: "Resolving power", v: `${(p.lambda / fsrNm * finesse / 1000).toFixed(1)}k` },
      { k: "Round-trip phase", v: `${((self.phase || 0) / (2 * Math.PI)).toFixed(2)} λ` },
    ];
  },
  plot(self) {
    const p = self.params;
    const F = (4 * p.refl) / Math.pow(1 - p.refl, 2);
    const pts = [];
    const span = 2.0; // nm around the line
    for (let i = 0; i <= 600; i++) {
      const lam = p.lambda - span + (2 * span * i) / 600;
      const dphi = (4 * Math.PI * p.n * p.gap * 1e6) / lam;
      pts.push([lam, 1 / (1 + F * Math.pow(Math.sin(dphi / 2), 2))]);
    }
    return {
      title: "Airy transmission around the laser line", badge: "AIRY",
      xLabel: "λ (nm)", yLabel: "T", xRange: [p.lambda - span, p.lambda + span], yRange: [0, 1.03],
      series: [{ points: pts, color: "#35e6c2", width: 1.6 }],
      marker: { x: p.lambda, y: self.T || 0, color: "#fff" },
      caption: "Narrow peaks repeat every free spectral range. Higher reflectance means a sharper, higher-finesse comb.",
    };
  },
  insight(self) {
    const p = self.params;
    const finesse = (Math.PI * Math.sqrt(p.refl)) / (1 - p.refl);
    return `With R = ${(p.refl * 100).toFixed(1)}% the finesse is <b>${finesse.toFixed(0)}</b>. The etalon transmits only wavelengths that fit an integer number of half-waves in ${p.gap.toFixed(2)} mm, so it slices a broadband source into a comb of narrow lines.`;
  },
  theory: String.raw`
    <h3>The Airy function</h3>
    <p>A plane wave bouncing between two mirrors accumulates phase $\delta=4\pi n d\cos\theta/\lambda$ per round trip. Summing all transmitted partial waves gives</p>
    <div class="eq">$$T=\frac{1}{1+F\sin^2(\delta/2)},\qquad F=\frac{4R}{(1-R)^2}$$</div>
    <p>Transmission peaks whenever $\delta=2\pi m$. The spacing between peaks is the free spectral range</p>
    <div class="eq">$$\Delta\lambda_{\rm FSR}=\frac{\lambda^2}{2nd}$$</div>
    <p>and the peak width is reduced by the finesse</p>
    <div class="eq">$$\mathcal{F}=\frac{\pi\sqrt{R}}{1-R}$$</div>
    <p>so the resolving power is $\mathcal{R}=\lambda/\delta\lambda=m\mathcal{F}$. This is exactly how a scanning Fabry–Pérot spectrum analyser resolves individual longitudinal modes of a laser.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> raise R toward 99% and watch the peaks collapse into needle-thin spikes. Then change the spacing and see the whole comb re-scale.</span></div>
  `,
});

// ---------------- Sagnac ----------------
export const Sagnac = makeDemo({
  meta: {
    id: "sagnac", title: "Sagnac Interferometer", category: "INTERFERENCE",
    group: "Interference & coherence", icon: "⟳", tag: "rotation · gyroscope",
    blurb: "Two counter-propagating waves share one loop. Rotate the loop and one path gets longer than the other — the principle behind every fibre-optic gyroscope.",
  },
  defaults: { rate: 2.0, area: 1.0, lambda: 632.8, perimeter: 4.0 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Laser" });
    self.bs = self.lab.beamsplitter({ x: -1.4, z: 0, rot: -Math.PI / 4, label: "50 : 50 splitter" });
    self.m1 = self.lab.mirror({ x: 0.9, z: 1.5, rot: Math.PI * 0.75, label: "M1" });
    self.m2 = self.lab.mirror({ x: 2.9, z: -0.2, rot: -Math.PI * 0.75, label: "M2" });
    self.m3 = self.lab.mirror({ x: 0.8, z: -1.7, rot: Math.PI * 0.25, label: "M3" });
    self.scr = self.lab.screen({ x: -1.4, z: -2.5, rot: 0, w: 1.35, h: 1.05, label: "Sagnac fringes" });
    const C = wavelengthToHex(p.lambda);
    self.b1 = self.lab.beam([[-3.0, BEAM_Y, 0], [-1.4, BEAM_Y, 0]], { color: C, radius: 0.020 });
    self.bLoopA = self.lab.beam([[-1.4, BEAM_Y, 0], [0.9, BEAM_Y, 1.5], [2.9, BEAM_Y, -0.2], [0.8, BEAM_Y, -1.7], [-1.4, BEAM_Y, 0]], { color: C, radius: 0.014 });
    self.bLoopB = self.lab.beam([[-1.4, BEAM_Y, 0], [0.8, BEAM_Y, -1.7], [2.9, BEAM_Y, -0.2], [0.9, BEAM_Y, 1.5], [-1.4, BEAM_Y, 0]], { color: "#8fd8ff", radius: 0.010 });
    self.bOut = self.lab.beam([[-1.4, BEAM_Y, 0], [-1.4, BEAM_Y, -2.35]], { color: C, radius: 0.020 });
  },
  controls() {
    return [
      { key: "rate", label: "Rotation rate Ω", min: -60, max: 60, step: 0.1, unit: "°/s", digits: 1 },
      { key: "area", label: "Loop area A", min: 0.05, max: 100, step: 0.05, unit: "m²", digits: 2 },
      { key: "perimeter", label: "Fibre length L", min: 0.5, max: 5000, step: 0.5, unit: "m", digits: 1 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 1600, step: 0.1, unit: "nm", digits: 1 },
      { type: "toggle", key: "scan", label: "Rotate continuously" },
    ];
  },
  update(self, dt) {
    if (self.params.scan) {
      self.params.rate = 20 * Math.sin(self.time * 0.7);
      self.refresh();
    }
  },
  refresh(self) {
    const p = self.params;
    const omega = (p.rate * Math.PI) / 180;
    const dphi = (8 * Math.PI * omega * p.area) / (p.lambda * 1e-9 * 299792458);
    const dL = (dphi * p.lambda * 1e-9) / (2 * Math.PI);
    const ph = readable(dphi, PHASE_UNITS);
    self.dphi = dphi;
    self.dL = dL;
    const shift = dphi / (2 * Math.PI);
    self.shift = shift;
    paint(self.scr, (ctx, W, H) => {
      const n = 360;
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < n; i++) {
        const u = i / n;
        const I = 0.5 * (1 + Math.cos(2 * Math.PI * (u * 12 + shift)));
        const c = Math.round(255 * Math.min(1, I * 0.9 + 0.06));
        ctx.fillStyle = `rgb(${Math.round(c * 0.35)},${Math.round(c * 0.96)},${Math.round(c * 0.82)})`;
        ctx.fillRect((u * W), H * 0.1, W / n + 1, H * 0.8);
      }
      grid(ctx, W, H, 8, 6, "rgba(0,0,0,0.18)");
      caption(ctx, `Ω = ${p.rate.toFixed(1)} °/s`, 14, H - 12, "left");
      caption(ctx, `Δφ = ${ph.v.toFixed(2)} ${ph.unit}`, W - 14, H - 12, "right");
    });
  },
  readouts(self) {
    const p = self.params;
    const omega = (p.rate * Math.PI) / 180;
    const dphi = (8 * Math.PI * omega * p.area) / (p.lambda * 1e-9 * 299792458);
    const dL = (dphi * p.lambda * 1e-9) / (2 * Math.PI);
    const phase = readable(dphi, PHASE_UNITS);
    const path = readable(dL, LENGTH_UNITS);
    // Phase slope per degree/second, independent of the instantaneous rate.
    const scale = readable(
      ((8 * Math.PI * p.area) / (p.lambda * 1e-9 * 299792458)) * (Math.PI / 180),
      PHASE_UNITS,
    );
    return [
      { k: "Rotation rate", v: fmt(p.rate, 1), unit: "°/s" },
      { k: "Sagnac phase", v: phase.v.toFixed(3), unit: phase.unit },
      { k: "Path difference", v: path.v.toFixed(2), unit: path.unit },
      { k: "Fringe shift", v: fmt(self.shift || 0, 4), unit: "fringes" },
      { k: "Scale factor", v: scale.v.toFixed(2), unit: `${scale.unit}/(°/s)` },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    const omega = (p.rate * Math.PI) / 180;
    const dphi = (8 * Math.PI * omega * p.area) / (p.lambda * 1e-9 * 299792458);
    for (let i = 0; i <= 240; i++) {
      const u = i / 240;
      pts.push([u, 0.5 * (1 + Math.cos(2 * Math.PI * (u * 12 + dphi / (2 * Math.PI))))]);
    }
    return {
      title: "Counter-propagating interference", badge: "SAGNAC",
      xLabel: "Screen position", yLabel: "I / I₀", xRange: [0, 1], yRange: [0, 1.03],
      series: [{ points: pts, color: "#35e6c2", width: 1.5 }],
      caption: "Rotation shifts the whole fringe pattern. A real fibre gyro folds kilometres of fibre into a small coil to amplify the shift.",
    };
  },
  insight(self) {
    const p = self.params;
    const phase = readable(self.dphi || 0, PHASE_UNITS);
    return `For Ω = ${p.rate.toFixed(1)} °/s, area ${p.area.toFixed(2)} m² and λ = ${p.lambda.toFixed(0)} nm, the Sagnac phase is <b>${phase.v.toFixed(2)} ${phase.unit}</b>. The effect is tiny for a table-top loop, which is why gyroscopes use hundreds of metres of coiled fibre and resonant cavities.`;
  },
  theory: String.raw`
    <h3>Two directions around one loop</h3>
    <p>When the loop rotates at angular velocity $\Omega$, the co-rotating wave arrives slightly later than the counter-rotating one. The Sagnac phase difference for a loop of area $A$ is</p>
    <div class="eq">$$\Delta\phi=\frac{8\pi A\Omega}{\lambda c}$$</div>
    <p>More generally $\Delta\phi=4\pi R L\Omega/(\lambda c)$ for a coil. The two waves recombine at the splitter and produce a fringe shift proportional to rotation.</p>
    <h3>Fibre-optic gyroscope</h3>
    <p>A 1 km fibre coil boosts the enclosed area by a factor of thousands. Even so the phase is only milliradians for Earth-rate rotation; the readout is usually a closed-loop phase null measured with a phase modulator. This is the same reciprocity argument that makes ring-laser gyroscopes work.</p>
    <div class="callout"><span class="ico">◈</span><span>The Sagnac effect is a purely geometric consequence of the finite speed of light — no medium is needed, and it works equally well in vacuum.</span></div>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> reverse the rotation sign and watch the fringes slide the other way. Then set the rate to zero: the pattern freezes at maximum contrast.</span></div>
  `,
});

// ---------------- Newton's rings ----------------
export const NewtonsRings = makeDemo({
  meta: {
    id: "newton", title: "Newton's Rings", category: "INTERFERENCE",
    group: "Interference & coherence", icon: "◎", tag: "curved gap · fringes",
    blurb: "A curved lens rests on a flat plate. The microscopic air gap grows with radius, producing concentric rings that measure the curvature to nanometre precision.",
  },
  defaults: { radius: 1.0, lambda: 632.8, order: 0, offset: 0 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Laser" });
    self.lens = self.lab.lens({ x: 0.0, z: 0, rot: -Math.PI / 2, radius: 0.3, focal: 0.2, label: "Plano-convex lens" });
    self.plate = self.lab.beamsplitter({ x: 1.5, z: -1.2, rot: Math.PI / 4, label: "Viewing plate" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.5, rot: 0, w: 1.35, h: 1.15, label: "Newton's rings" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-0.24, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.020 });
    self.bOut = self.lab.beam([[0.24, BEAM_Y, 0], [1.5, BEAM_Y, -1.2]], { color: wavelengthToHex(p.lambda), radius: 0.016 });
  },
  controls() {
    return [
      { key: "radius", label: "Lens radius R", min: 0.05, max: 10, step: 0.01, unit: "m", digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { key: "offset", label: "Plate tilt / gap", min: 0, max: 3, step: 0.01, unit: "µm", digits: 2 },
      { key: "order", label: "Central order", min: -5, max: 5, step: 1, digits: 0 },
    ];
  },
  refresh(self) {
    const p = self.params;
    rings(self.scr, (ctx, W, H, cx, cy) => {
      const maxR = Math.min(W, H) * 0.47;
      const [rr, gg, bb] = wavelengthToRGB(p.lambda);
      for (let r = maxR; r >= 0; r -= 1.0) {
        const gap = (r / maxR) ** 2 * 2.2e-6 + p.offset * 1e-6;
        const dphi = (4 * Math.PI * gap) / (p.lambda * 1e-9) + p.order * 2 * Math.PI;
        const I = 0.5 * (1 - Math.cos(dphi));
        const a = 0.03 + 0.9 * I;
        ctx.fillStyle = `rgba(${rr * 255 | 0},${gg * 255 | 0},${bb * 255 | 0},${a})`;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = "rgba(3,6,10,0.85)";
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
      caption(ctx, "central contact", 14, H - 12, "left");
      caption(ctx, `R = ${p.radius.toFixed(2)} m`, W - 14, H - 12, "right");
    });
  },
  readouts(self) {
    const p = self.params;
    const firstRadius = Math.sqrt((p.lambda * 1e-9 * p.radius) / 1e-3) * 1e3; // mm
    return [
      { k: "Wavelength", v: fmt(p.lambda, 1), unit: "nm" },
      { k: "First dark ring", v: fmt(firstRadius, 2), unit: "mm" },
      { k: "Second dark ring", v: fmt(firstRadius * Math.SQRT2, 2), unit: "mm" },
      { k: "Gap at 1 mm", v: fmt((1e-6 / (2 * p.radius)) * 1e9, 1), unit: "nm" },
      { k: "Central order", v: String(p.order) },
      { k: "Fringe order", v: fmt((2 * p.offset) / (p.lambda / 1000) + p.order, 2), tone: "hot" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    const maxR = Math.sqrt(2 * p.lambda * 1e-9 * p.radius) * 1e3;
    for (let i = 0; i <= 300; i++) {
      const r = (i / 300) * maxR;
      const gap = (r * 1e-3) ** 2 / (2 * p.radius) + p.offset * 1e-6;
      pts.push([r, 0.5 * (1 - Math.cos((4 * Math.PI * gap) / (p.lambda * 1e-9) + p.order * 2 * Math.PI))]);
    }
    return {
      title: "Ring intensity across the gap", badge: "RINGS",
      xLabel: "radius r (mm)", yLabel: "I / I₀", yRange: [0, 1.03],
      series: [{ points: pts, color: "#35e6c2", width: 1.5 }],
      caption: "The ring spacing shrinks with radius because the air gap grows quadratically.",
    };
  },
  insight(self) {
    const p = self.params;
    const r1 = Math.sqrt((p.lambda * 1e-9 * p.radius) / 1e-3) * 1e3;
    return `At the contact point the gap is zero, so the reflected wave undergoes a π phase flip and the centre is dark (for an air gap). The first dark ring sits at <b>r₁ = √(λR) = ${r1.toFixed(2)} mm</b>; each following ring is at $\sqrt{m}\,r_1$.`;
  },
  theory: String.raw`
    <h3>Geometry of the gap</h3>
    <p>For a lens of radius $R$ resting on a flat plate, the air gap at radius $r$ is</p>
    <div class="eq">$$t(r)\approx\frac{r^2}{2R}$$</div>
    <p>Reflection at the lower surface flips the phase by π (low-to-high index), while the upper surface does not, so the total phase difference is</p>
    <div class="eq">$$\Delta\phi=\frac{4\pi t}{\lambda}+\pi$$</div>
    <p>Dark rings occur when $2t=m\lambda$, giving</p>
    <div class="eq">$$r_m=\sqrt{m\lambda R}$$</div>
    <p>Since the radii grow as $\sqrt{m}$, the rings get closer together. Measuring a few ring radii is a classic way to determine the radius of curvature of a lens or the flatness of an optical flat.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> change the wavelength to 450 nm and watch every ring contract. The ratio of radii is exactly the ratio of the square roots of the wavelengths.</span></div>
  `,
});

// ---------------- Thin-film interference ----------------
export const ThinFilm = makeDemo({
  meta: {
    id: "thin-film", title: "Thin-Film Interference", category: "INTERFERENCE",
    group: "Interference & coherence", icon: "▥", tag: "coating · antireflection",
    blurb: "A layer a quarter-wave thick can cancel reflection completely. The colour of soap bubbles and the purple sheen of camera lenses both come from this effect.",
  },
  defaults: { thickness: 100, n: 1.38, lambda: 550, angle: 0 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "White / tunable source" });
    self.slide = self.lab.prismObject({
      x: 0.0, z: 0, rot: 0, label: "Coated glass slide", tint: 0x9fe8ff,
      polygon: [{ x: -0.1, z: -0.9 }, { x: 0.1, z: -0.9 }, { x: 0.1, z: 0.9 }, { x: -0.1, z: 0.9 }],
    });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Reflectance spectrum" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-0.15, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.021 });
    self.bRefl = self.lab.beam([[-0.1, BEAM_Y, 0], [-1.2, BEAM_Y, -1.2]], { color: "#8fd8ff", radius: 0.014 });
    self.bTrans = self.lab.beam([[0.1, BEAM_Y, 0], [2.6, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.018 });
  },
  controls() {
    return [
      { key: "thickness", label: "Film thickness d", min: 10, max: 1200, step: 1, unit: "nm", digits: 0 },
      { key: "n", label: "Film index n", min: 1.05, max: 2.5, step: 0.01, digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 380, max: 750, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const R = reflectance(p.thickness, p.n, p.lambda);
    self.R = R;
    self.bRefl.setIntensity(Math.max(0.015, R * 0.95));
    self.bTrans.setIntensity(1 - 0.7 * R);
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 42, padB = 32, iw = W - padL - 14, ih = H - 26 - padB;
      const X = (lam) => padL + ((lam - 380) / (750 - 380)) * iw;
      const Y = (v) => 14 + ih - v * ih;
      // spectrum backdrop
      for (let x = 0; x < iw; x++) {
        const lam = 380 + (x / iw) * 370;
        const [r, g, b] = wavelengthToRGB(lam);
        ctx.fillStyle = `rgba(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0},0.22)`;
        ctx.fillRect(padL + x, 14, 1, ih);
      }
      const pts = [];
      for (let i = 0; i <= 300; i++) {
        const lam = 380 + (370 * i) / 300;
        pts.push([X(lam), Y(reflectance(p.thickness, p.n, lam))]);
      }
      line(ctx, pts, "#e9fffb", 2);
      const xm = X(p.lambda);
      ctx.strokeStyle = "rgba(255,211,110,0.55)"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(xm, 14); ctx.lineTo(xm, 14 + ih); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(xm, Y(R), 3, 0, Math.PI * 2); ctx.fill();
      caption(ctx, "R", 14, 26, "left", "#64768d");
      caption(ctx, "λ (nm)", W - 14, H - 8, "right", "#64768d");
      caption(ctx, `${p.thickness} nm · n=${p.n.toFixed(2)}`, W - 14, 28, "right", "#8fd8ff");
    });
  },
  readouts(self) {
    const p = self.params;
    const R = reflectance(p.thickness, p.n, p.lambda);
    const qw = 550 / (4 * p.n);
    return [
      { k: "Reflectance", v: fmt(R * 100, 2), unit: "%", tone: R < 0.03 ? "cool" : "hot" },
      { k: "Transmission", v: fmt((1 - R) * 100, 2), unit: "%" },
      { k: "Optical thickness", v: fmt(p.n * p.thickness, 0), unit: "nm" },
      { k: "Quarter-wave at 550", v: fmt(qw, 0), unit: "nm" },
      { k: "Phase thickness", v: fmt((4 * Math.PI * p.n * p.thickness) / p.lambda, 2), unit: "rad" },
      { k: "Coating type", v: R < 0.03 ? "anti-reflection" : p.thickness > 300 ? "high reflector" : "partial" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 500; i++) {
      const lam = 380 + (370 * i) / 500;
      pts.push([lam, reflectance(p.thickness, p.n, lam)]);
    }
    return {
      title: "Coating reflectance across the visible", badge: "FILM",
      xLabel: "λ (nm)", yLabel: "R", xRange: [380, 750], yRange: [0, 1.02],
      series: [{ points: pts, color: "#a78bfa", width: 1.7 }],
      marker: { x: p.lambda, y: reflectance(p.thickness, p.n, p.lambda), color: "#fff" },
      caption: "A quarter-wave layer at the design wavelength cancels the two reflected waves and creates a broadband antireflection dip.",
    };
  },
  insight(self) {
    const p = self.params;
    const R = reflectance(p.thickness, p.n, p.lambda);
    return R < 0.03
      ? `The two reflections are almost perfectly out of phase, so the coating cancels reflection: R = <b>${(R * 100).toFixed(2)}%</b>. This is an antireflection coating.`
      : `At this thickness the reflected waves add partly in phase (R = ${(R * 100).toFixed(1)}%). A quarter-wave layer $d=\lambda/(4n)$ gives the deepest antireflection minimum.`;
  },
  theory: String.raw`
    <h3>Two reflections interfere</h3>
    <p>Light reflects from the top and bottom of a thin film. Their amplitude reflection coefficients are $r_{12}$ and $r_{23}$, and the film adds a round-trip phase $2\beta$ with</p>
    <div class="eq">$$\beta=\frac{2\pi n d\cos\theta}{\lambda}$$</div>
    <p>The total amplitude reflectance is</p>
    <div class="eq">$$r=\frac{r_{12}+r_{23}e^{2i\beta}}{1+r_{12}r_{23}e^{2i\beta}}$$</div>
    <p>At normal incidence a quarter-wave film has $2\beta=\pi$, so the two reflections are exactly out of phase. If the indices are chosen so that the amplitudes also match, $r=0$ and the surface disappears.</p>
    <h3>The antireflection condition</h3>
    <div class="eq">$$d=\frac{\lambda}{4n},\qquad n_{\rm film}=\sqrt{n_{\rm air}n_{\rm glass}}$$</div>
    <p>For glass ($n\approx1.5$) the ideal coating index is about 1.22; MgF₂ ($n=1.38$) is close enough to cut the reflection from 4% to about 1.3%.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set d = 100 nm and n = 1.38, then sweep the wavelength across the visible. The reflection minimum moves through the spectrum — the same reason a coated lens looks purple.</span></div>
  `,
});

function reflectance(dNm, nFilm, lambdaNm) {
  const n0 = 1, n2 = 1.52;
  const r12 = (n0 - nFilm) / (n0 + nFilm);
  const r23 = (nFilm - n2) / (nFilm + n2);
  const beta = (2 * Math.PI * nFilm * dNm) / lambdaNm;
  const re = r12 + r23 * Math.cos(2 * beta);
  const im = r23 * Math.sin(2 * beta);
  const denRe = 1 + r12 * r23 * Math.cos(2 * beta);
  const denIm = r12 * r23 * Math.sin(2 * beta);
  const num = re * re + im * im;
  const den = denRe * denRe + denIm * denIm;
  return Math.max(0, Math.min(1, num / den));
}
