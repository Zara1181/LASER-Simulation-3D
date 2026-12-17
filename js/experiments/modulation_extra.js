// ============================================================
//  experiments/modulation_extra.js — Faraday isolator, Pockels cell
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex } from "../physics.js";

// ---------------- Faraday isolator ----------------
export const FaradayIsolator = makeDemo({
  meta: {
    id: "faraday", title: "Faraday Isolator", category: "POLARIZATION",
    group: "Polarization & modulation", icon: "⇋", tag: "nonreciprocal · isolation",
    blurb: "A magneto-optic rotator turns polarization the same way in both directions. With two polarizers it becomes a one-way valve for light, protecting a laser from its own reflection.",
  },
  defaults: { rotation: 45, extinction: 32, lambda: 780, refl: 0.04 },
  build(self) {
    const p = self.params;
    const C = wavelengthToHex(p.lambda);
    self.lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, color: C, wavelength: p.lambda, label: "Laser" });
    self.p1 = self.lab.polarizer({ x: -2.3, z: 0, rot: -Math.PI / 2, radius: 0.26, label: "Input polarizer" });
    self.rod = self.lab.crystal({ x: -0.7, z: 0, rot: -Math.PI / 2, length: 20, tint: 0xc9b8ff, role: "eo", label: "Faraday rotator" });
    self.p2 = self.lab.polarizer({ x: 0.9, z: 0, rot: -Math.PI / 2, radius: 0.26, label: "Output analyser" });
    self.det = self.lab.detector({ x: 2.2, z: 0, rot: -Math.PI / 2, label: "Transmitted", title: "FORWARD" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Isolation window" });
    self.bIn = self.lab.beam([[-3.1, BEAM_Y, 0], [2.0, BEAM_Y, 0]], { color: C, radius: 0.020 });
    self.bBack = self.lab.beam([[2.0, BEAM_Y, 0], [-2.1, BEAM_Y, 0]], { color: "#ff8a9e", radius: 0.010 });
  },
  controls() {
    return [
      { key: "rotation", label: "Faraday rotation", min: 0, max: 90, step: 1, unit: "°", digits: 0 },
      { key: "extinction", label: "Rotator extinction", min: 10, max: 60, step: 1, unit: "dB", digits: 0 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 1600, step: 1, unit: "nm", digits: 0 },
      { key: "refl", label: "Return loss (sample)", min: 0, max: 0.2, step: 0.001, fmt: (v) => `${(v * 100).toFixed(1)}%` },
    ];
  },
  refresh(self) {
    const p = self.params;
    const theta = (p.rotation * Math.PI) / 180;
    const forward = Math.cos(theta) ** 2;
    const leak = Math.pow(10, -p.extinction / 10);
    // On the return trip the rotator adds another +θ, so the input polarizer
    // sees 2θ and rejects the beam; the finite extinction sets the floor.
    const reverse = Math.cos(2 * theta) ** 2 + leak;
    self.forward = forward; self.reverse = reverse;
    self.bIn.setIntensity(0.9);
    self.bBack.setIntensity(Math.max(0.008, 0.9 * reverse * p.refl * 8));
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 52, padB = 34, iw = W - padL - 24, ih = H - 36 - padB;
      const X = (a) => padL + (a / 90) * iw;
      const Y = (v) => 18 + ih - Math.max(-3, Math.log10(Math.max(1e-4, v))) / 0 * 0; // replaced below
      const Ylin = (v) => 18 + ih - v * ih;
      const Ydb = (v) => 18 + ih - (Math.max(-60, 10 * Math.log10(Math.max(1e-6, v))) + 60) / 60 * ih;
      ctx.strokeStyle = "rgba(150,200,220,0.25)";
      ctx.beginPath(); ctx.moveTo(padL, 18); ctx.lineTo(padL, 18 + ih); ctx.lineTo(padL + iw, 18 + ih); ctx.stroke();
      const fwd = [], rev = [];
      for (let i = 0; i <= 180; i++) {
        const a = (i / 180) * 90;
        const th = (a * Math.PI) / 180;
        fwd.push([X(a), Ydb(Math.cos(th) ** 2)]);
        rev.push([X(a), Ydb(Math.cos(2 * th) ** 2 + leak)]);
      }
      line(ctx, fwd, "#35e6c2", 1.8);
      line(ctx, rev, "#ff5d7a", 1.8);
      const curF = Ydb(forward), curR = Ydb(reverse);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(X(p.rotation), curF, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(X(p.rotation), curR, 3, 0, Math.PI * 2); ctx.fill();
      for (const [v, t] of [[0, "0"], [1, "0"], [0.5, "−3"], [0.1, "−10"], [0.01, "−20"], [0.001, "−30"], [1e-4, "−40"]]) {
        const y = Ydb(v);
        ctx.fillStyle = "#4f647c";
        ctx.font = "9px 'JetBrains Mono', monospace";
        ctx.textAlign = "right"; ctx.textBaseline = "middle";
        ctx.fillText(t, padL - 6, y);
      }
      ctx.textAlign = "left"; ctx.textBaseline = "top";
      ctx.fillStyle = "#7f9ab3";
      ctx.fillText("forward", padL + 8, 24);
      ctx.fillStyle = "#ff8a9e";
      ctx.fillText("reverse", padL + 8, 38);
      caption(ctx, "rotation (°)", W - 16, H - 8, "right", "#64768d");
    });
  },
  readouts(self) {
    const p = self.params;
    const iso = -10 * Math.log10(Math.max(1e-9, self.reverse));
    return [
      { k: "Forward transmission", v: fmt(self.forward * 100, 1), unit: "%", tone: "cool" },
      { k: "Reverse transmission", v: fmt(self.reverse * 100, 3), unit: "%", tone: "warn" },
      { k: "Isolation", v: fmt(iso, 1), unit: "dB" },
      { k: "Rotation", v: String(p.rotation), unit: "°" },
      { k: "Available", v: fmt((1 - p.refl) * 100, 1), unit: "%" },
      { k: "Return loss", v: fmt(p.refl * 100, 1), unit: "%" },
    ];
  },
  plot(self) {
    const p = self.params;
    const fwd = [], rev = [];
    const leak = Math.pow(10, -p.extinction / 10);
    for (let i = 0; i <= 300; i++) {
      const a = (i / 300) * 90;
      const th = (a * Math.PI) / 180;
      fwd.push([a, Math.cos(th) ** 2]);
      rev.push([a, Math.cos(2 * th) ** 2 + leak]);
    }
    return {
      title: "Forward vs reverse transmission", badge: "ISOLATION",
      xLabel: "Faraday rotation (°)", yLabel: "T", xRange: [0, 90], yRange: [0, 1.03],
      series: [
        { points: fwd, color: "#35e6c2", width: 1.6 },
        { points: rev, color: "#ff5d7a", width: 1.6 },
      ],
      marker: { x: p.rotation, y: self.forward, color: "#fff" },
      caption: "Forward passes when the rotation equals the analyser angle. On the return trip the rotation doubles, so the input polarizer rejects it.",
    };
  },
  insight(self) {
    const p = self.params;
    const iso = -10 * Math.log10(Math.max(1e-9, self.reverse));
    return `With ${p.rotation}° of nonreciprocal rotation, the forward beam is ${(self.forward * 100).toFixed(0)}% transmitted. The returning beam sees <b>2θ = ${2 * p.rotation}°</b> and is rejected: isolation is <b>${iso.toFixed(0)} dB</b>, limited here by the rotator extinction of ${p.extinction} dB.`;
  },
  theory: String.raw`
    <h3>Nonreciprocal rotation</h3>
    <p>A Faraday rotator uses the magneto-optic effect: a longitudinal magnetic field makes the medium circularly birefringent. The rotation angle is</p>
    <div class="eq">$$\theta=V B L$$</div>
    <p>where $V$ is the Verdet constant. Crucially, the sign of the rotation follows the magnetic field, not the propagation direction. A wave travelling backwards is rotated <em>again in the same sense</em>, so after a round trip the total is $2\theta$.</p>
    <h3>The isolator</h3>
    <p>Set $\theta=45°$. The forward beam leaves the analyser with high transmission; the reflected beam returns through the rotator and accumulates 90°, so the input polarizer extinguishes it. Real isolators reach 30–60 dB isolation with about 1 dB insertion loss.</p>
    <div class="callout"><span class="ico">◈</span><span>Faraday isolators are essential for protecting diode lasers and fibre amplifiers from back-reflections. The effect is also used in optical circulators and magneto-optic memories.</span></div>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the rotation to 45° and the extinction to 60 dB. The reverse curve drops to the −60 dB floor while the forward stays near 50%.</span></div>
  `,
});

// ---------------- Pockels cell ----------------
export const PockelsCell = makeDemo({
  meta: {
    id: "pockels", title: "Pockels Cell Modulation", category: "POLARIZATION",
    group: "Polarization & modulation", icon: "⊞", tag: "electro-optic · modulator",
    blurb: "An electric field tilts the index ellipsoid of a crystal. Between crossed polarizers, voltage becomes transmitted intensity — the fastest shutter in optics.",
  },
  defaults: { voltage: 1500, vpi: 3000, lambda: 632.8, bias: 0 },
  build(self) {
    const p = self.params;
    const C = wavelengthToHex(p.lambda);
    self.lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, color: C, wavelength: p.lambda, label: "CW laser" });
    self.p1 = self.lab.polarizer({ x: -2.2, z: 0, rot: -Math.PI / 2, radius: 0.26, label: "Polarizer 0°" });
    self.cell = self.lab.crystal({ x: -0.8, z: 0, rot: -Math.PI / 2, length: 20, tint: 0xc9b8ff, role: "eo", label: "Pockels cell" });
    self.p2 = self.lab.polarizer({ x: 0.7, z: 0, rot: -Math.PI / 2, radius: 0.26, label: "Analyser 90°" });
    self.det = self.lab.detector({ x: 2.0, z: 0, rot: -Math.PI / 2, label: "Detector", title: "MODULATED" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Modulation curve" });
    self.p1.setAngle(0);
    self.p2.setAngle(Math.PI / 2);
    self.bIn = self.lab.beam([[-3.1, BEAM_Y, 0], [1.8, BEAM_Y, 0]], { color: C, radius: 0.019 });
  },
  controls() {
    return [
      { key: "voltage", label: "Applied voltage V", min: 0, max: 6000, step: 10, unit: "V", digits: 0 },
      { key: "vpi", label: "Half-wave voltage Vπ", min: 200, max: 8000, step: 10, unit: "V", digits: 0 },
      { key: "bias", label: "Bias retardance", min: -90, max: 90, step: 1, unit: "°", digits: 0 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 1600, step: 1, unit: "nm", digits: 0 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const delta = (Math.PI * p.voltage) / Math.max(1, p.vpi) + (p.bias * Math.PI) / 180;
    const T = Math.sin(delta / 2) ** 2;
    self.delta = delta; self.T = T;
    const C = wavelengthToHex(p.lambda);
    self.bIn.setColor(C);
    self.bIn.setIntensity(0.2 + 0.8 * T);
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 48, padB = 34, iw = W - padL - 20, ih = H - 32 - padB;
      const maxV = Math.max(p.vpi * 2, 1000);
      const X = (v) => padL + (v / maxV) * iw;
      const Y = (t) => 18 + ih - t * ih;
      ctx.strokeStyle = "rgba(150,200,220,0.25)";
      ctx.beginPath(); ctx.moveTo(padL, 18); ctx.lineTo(padL, 18 + ih); ctx.lineTo(padL + iw, 18 + ih); ctx.stroke();
      const pts = [];
      for (let i = 0; i <= 240; i++) {
        const v = (i / 240) * maxV;
        const d = (Math.PI * v) / Math.max(1, p.vpi) + (p.bias * Math.PI) / 180;
        pts.push([X(v), Y(Math.sin(d / 2) ** 2)]);
      }
      line(ctx, pts, "#c9b8ff", 1.8);
      // Vπ marker
      const xpi = X(p.vpi);
      ctx.strokeStyle = "rgba(255,211,110,0.55)"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(xpi, 18); ctx.lineTo(xpi, 18 + ih); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(X(p.voltage), Y(T), 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#64768d"; ctx.font = "9px 'JetBrains Mono', monospace";
      ctx.textAlign = "right"; ctx.textBaseline = "middle";
      ctx.fillText("1.0", padL - 6, 18);
      ctx.fillText("0", padL - 6, 18 + ih);
      caption(ctx, "V (volts)", W - 16, H - 8, "right", "#64768d");
      caption(ctx, `Vπ = ${p.vpi} V`, W - 16, 28, "right", "#ffd36e");
      caption(ctx, "T = sin²(δ/2)", 14, 26, "left", "#60748c");
    });
  },
  readouts(self) {
    const p = self.params;
    const delta = (Math.PI * p.voltage) / Math.max(1, p.vpi) + (p.bias * Math.PI) / 180;
    return [
      { k: "Retardance δ", v: fmt((delta * 180) / Math.PI, 1), unit: "°" },
      { k: "Transmission", v: fmt(self.T * 100, 1), unit: "%", tone: "cool" },
      { k: "V / Vπ", v: fmt(p.voltage / p.vpi, 2) },
      { k: "Half-wave voltage", v: String(p.vpi), unit: "V" },
      { k: "Bias", v: String(p.bias), unit: "°" },
      { k: "Modulation depth", v: fmt(100, 0), unit: "%" },
    ];
  },
  plot(self) {
    const p = self.params;
    const maxV = Math.max(p.vpi * 2, 1000);
    const pts = [];
    for (let i = 0; i <= 400; i++) {
      const v = (i / 400) * maxV;
      const d = (Math.PI * v) / Math.max(1, p.vpi) + (p.bias * Math.PI) / 180;
      pts.push([v, Math.sin(d / 2) ** 2]);
    }
    return {
      title: "Pockels transmission vs voltage", badge: "EO",
      xLabel: "V (volts)", yLabel: "T", xRange: [0, maxV], yRange: [0, 1.03],
      series: [{ points: pts, color: "#c9b8ff", width: 1.7 }],
      marker: { x: p.voltage, y: self.T, color: "#fff" },
      caption: "Crossed polarizers give zero at V = 0 and full transmission at V = Vπ. The response is periodic and can be biased to linear operation.",
    };
  },
  insight(self) {
    const p = self.params;
    return `At ${p.voltage} V the retardance is <b>${((self.delta * 180) / Math.PI).toFixed(0)}°</b>, so the crossed analyser transmits <b>${(self.T * 100).toFixed(1)}%</b>. At Vπ = ${p.vpi} V the cell acts as a half-wave plate and the shutter opens fully.`;
  },
  theory: String.raw`
    <h3>Linear electro-optic effect</h3>
    <p>An applied field $E$ changes the impermeability tensor linearly (Pockels effect):</p>
    <div class="eq">$$\Delta\left(\frac{1}{n^2}\right)_{ij}=r_{ijk}E_k$$</div>
    <p>For a longitudinal KD*P cell the induced retardance between the two principal axes is</p>
    <div class="eq">$$\delta=\frac{2\pi}{\lambda}n^3r_{63}V$$</div>
    <p>The half-wave voltage $V_\pi$ is the voltage that produces $\delta=\pi$. Between crossed polarizers the transmission is</p>
    <div class="eq">$$T=\sin^2\!\left(\frac{\delta}{2}\right)=\sin^2\!\left(\frac{\pi V}{2V_\pi}\right)$$</div>
    <p>so the cell is a voltage-controlled shutter. A bias of $V_\pi/2$ puts it on the linear part of the sine for analogue modulation.</p>
    <h3>Speed</h3>
    <p>Because the effect is electronic (no moving parts), Pockels cells switch in nanoseconds and are used for Q-switching, pulse picking, regenerative amplifier injection and free-space communication.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the bias to 90° (a quarter-wave bias) and watch the curve shift. The cell now has maximum slope at V = 0, which is the linear modulation point.</span></div>
  `,
});
