// ============================================================
//  experiments/optics_basics.js — Snell, TIR, Brewster
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex } from "../physics.js";

function radians(d) { return (d * Math.PI) / 180; }
function degrees(r) { return (r * 180) / Math.PI; }

function fresnel(n1, n2, th1) {
  const s = (n1 / n2) * Math.sin(th1);
  if (Math.abs(s) > 1) return { tir: true, Rs: 1, Rp: 1, th2: NaN };
  const th2 = Math.asin(s);
  const rs = (n1 * Math.cos(th1) - n2 * Math.cos(th2)) /
             (n1 * Math.cos(th1) + n2 * Math.cos(th2));
  const rp = (n1 * Math.cos(th2) - n2 * Math.cos(th1)) /
             (n1 * Math.cos(th2) + n2 * Math.cos(th1));
  return { tir: false, Rs: rs * rs, Rp: rp * rp, th2 };
}

function paintAngleScene(scr, n1, n2, th1, tir) {
  // `th1` arrives in degrees; the drawing maths needs radians.
  const a1 = radians(th1);
  paint(scr, (ctx, W, H) => {
    grid(ctx, W, H, 8, 6);
    const cx = W * 0.5, cy = H * 0.52;
    // Solid horizontal interface, dashed vertical normal. The incident and
    // refracted rays below assume exactly this orientation.
    ctx.strokeStyle = "rgba(150,220,240,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(14, cy); ctx.lineTo(W - 14, cy); ctx.stroke();
    ctx.setLineDash([5, 6]);
    ctx.strokeStyle = "rgba(150,220,240,0.22)";
    ctx.beginPath(); ctx.moveTo(cx, 18); ctx.lineTo(cx, H - 18); ctx.stroke();
    ctx.setLineDash([]);
    const L = Math.min(W, H) * 0.34;
    const dx = Math.sin(a1), dy = Math.cos(a1);
    line(ctx, [[cx - dx * L, cy - dy * L], [cx, cy]], "#ff5d7a", 2);
    if (tir) {
      line(ctx, [[cx, cy], [cx + dx * L, cy - dy * L]], "#ff8ad9", 2);
    } else {
      const t2 = Math.asin((n1 / n2) * Math.sin(a1));
      const tx = Math.sin(t2), ty = Math.cos(t2);
      line(ctx, [[cx, cy], [cx + tx * L, cy + ty * L]], "#8fd8ff", 2);
      line(ctx, [[cx, cy], [cx + dx * L * 0.7, cy - dy * L * 0.7]], "rgba(255,93,122,0.35)", 1.2, false);
    }
    // Each angle label sits beside its own ray, offset along the ray normal so
    // it never lies on the ray, the interface or the dashed normal line.
    const tag = (text, ux, uy, px, py, color) => {
      const mx = cx + ux * L * 0.66, my = cy + uy * L * 0.66;
      const align = px < 0 ? "right" : "left";
      const x = Math.min(W - 12, Math.max(12, mx + px * 16 + (align === "right" ? -3 : 3)));
      const y = Math.min(H - 10, Math.max(18, my + py * 16 + 5));
      caption(ctx, text, x, y, align, color);
    };
    caption(ctx, n1 < n2 ? "air → glass" : "glass → air", 16, 26, "left", "#7f9ab3");
    tag(`θ₁ = ${th1.toFixed(1)}°`, -dx, -dy, dy, -dx, "#ff8a9e");
    if (!tir) {
      const t2 = Math.asin((n1 / n2) * Math.sin(a1));
      const tx = Math.sin(t2), ty = Math.cos(t2);
      tag(`θ₂ = ${degrees(t2).toFixed(1)}°`, tx, ty, -ty, tx, "#8fd8ff");
    } else {
      caption(ctx, "TOTAL INTERNAL REFLECTION", W / 2, H - 14, "center", "#ffd36e");
    }
  });
}

export const Snell = makeDemo({
  meta: {
    id: "snell", title: "Snell's Law & Refraction", category: "FOUNDATIONS",
    group: "Foundations & light", icon: "◺", tag: "refraction · index",
    blurb: "A ray crosses an interface and bends. The ratio of the sines is fixed by the two refractive indices — the oldest quantitative law in optics.",
  },
  defaults: { angle: 35, n1: 1, n2: 1.5, lambda: 632.8 },
  build(self) {
    const p = self.params;
    self.laser = self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Probe laser" });
    self.slab = self.lab.prismObject({
      x: 1.1, z: 0, rot: 0, label: "Glass block",
      polygon: [{ x: -0.5, z: -0.95 }, { x: 0.5, z: -0.95 }, { x: 0.5, z: 0.95 }, { x: -0.5, z: 0.95 }],
      tint: 0x7fd8ff,
    });
    self.scr = self.lab.screen({ x: 0.5, z: -2.55, rot: 0, w: 1.35, h: 1.05, label: "Ray diagram" });
    self.bIn = self.lab.beam([[-3.2, BEAM_Y, 0], [0.6, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.024 });
    self.bRefr = self.lab.beam([[0.6, BEAM_Y, 0], [2.6, BEAM_Y, 0.4]], { color: "#8fd8ff", radius: 0.020 });
    self.bRefl = self.lab.beam([[0.6, BEAM_Y, 0], [2.2, BEAM_Y, -1.0]], { color: "#ff8a9e", radius: 0.014 });
  },
  controls() {
    return [
      { key: "angle", label: "Incident angle θ₁", min: 0, max: 89, step: 0.1, unit: "°", digits: 1 },
      { key: "n1", label: "Index n₁", min: 1, max: 2.5, step: 0.01, digits: 2 },
      { key: "n2", label: "Index n₂", min: 1, max: 2.5, step: 0.01, digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const th1 = radians(p.angle);
    const { tir, th2 } = fresnel(p.n1, p.n2, th1);
    self.tir = tir;
    const d = { x: Math.cos(th1), z: Math.sin(th1) };
    const s = { x: 0.6, z: 0 };
    const start = { x: s.x - 2.4 * d.x, z: s.z - 2.4 * d.z };
    self.laser.position.set(start.x, BEAM_Y, start.z);
    self.laser.rotation.y = Math.PI / 2 - th1;
    self.bIn.setPath([[start.x, BEAM_Y, start.z], [s.x, BEAM_Y, s.z]]);
    self.bIn.setColor(wavelengthToHex(p.lambda));
    if (tir) {
      const r = { x: -Math.cos(th1), z: Math.sin(th1) };
      self.bRefr.setPath([[s.x, BEAM_Y, s.z], [s.x + 1.9 * r.x, BEAM_Y, s.z + 1.9 * r.z]]);
      self.bRefr.setColor("#ff8ad9");
      self.bRefr.setIntensity(0.9);
      self.bRefl.setPath([[s.x, BEAM_Y, s.z], [s.x, BEAM_Y, s.z]]);
      self.bRefl.setIntensity(0);
    } else {
      const t = { x: Math.cos(th2), z: Math.sin(th2) };
      self.bRefr.setPath([[s.x, BEAM_Y, s.z], [s.x + 1.9 * t.x, BEAM_Y, s.z + 1.9 * t.z]]);
      self.bRefr.setColor(wavelengthToHex(p.lambda));
      self.bRefr.setIntensity(0.78);
      const r = { x: -Math.cos(th1), z: Math.sin(th1) };
      self.bRefl.setPath([[s.x, BEAM_Y, s.z], [s.x + 1.4 * r.x, BEAM_Y, s.z + 1.4 * r.z]]);
      self.bRefl.setIntensity(0.22);
    }
    paintAngleScene(self.scr, p.n1, p.n2, p.angle, tir);
  },
  readouts(self) {
    const p = self.params;
    const th1 = radians(p.angle);
    const { tir, th2, Rs, Rp } = fresnel(p.n1, p.n2, th1);
    const critical = p.n1 > p.n2 ? degrees(Math.asin(p.n2 / p.n1)) : NaN;
    return [
      { k: "Incident θ₁", v: fmt(p.angle, 1), unit: "°" },
      { k: "Refracted θ₂", v: tir ? "—" : fmt(degrees(th2), 1), unit: tir ? "" : "°" },
      { k: "Critical angle", v: isFinite(critical) ? fmt(critical, 1) : "none", unit: isFinite(critical) ? "°" : "" },
      { k: "Reflectance Rs", v: fmt(Rs * 100, 1), unit: "%", tone: Rs > 0.5 ? "hot" : "cool" },
      { k: "Reflectance Rp", v: fmt(Rp * 100, 1), unit: "%", tone: Rp > 0.5 ? "hot" : "cool" },
      { k: "Refractive ratio", v: fmt(p.n2 / p.n1, 3) },
    ];
  },
  plot(self) {
    const p = self.params;
    const Rs = [], Rp = [];
    for (let i = 0; i <= 300; i++) {
      const a = (i / 300) * 89.5;
      const f = fresnel(p.n1, p.n2, radians(a));
      Rs.push([a, f.Rs]);
      Rp.push([a, f.Rp]);
    }
    return {
      title: "Fresnel reflectance vs incident angle", badge: "LIVE",
      xLabel: "θ₁ (°)", yLabel: "R", xRange: [0, 90], yRange: [0, 1.05],
      series: [
        { points: Rs, color: "#ff5d7a", width: 1.6 },
        { points: Rp, color: "#35e6c2", width: 1.6 },
      ],
      marker: { x: p.angle, y: fresnel(p.n1, p.n2, radians(p.angle)).Rs, color: "#fff" },
      caption: "s-polarized (red) and p-polarized (teal) reflectance. Above the critical angle both reach 100%.",
    };
  },
  insight(self) {
    const p = self.params;
    const th1 = radians(p.angle);
    const { tir, th2 } = fresnel(p.n1, p.n2, th1);
    if (tir) return `The ray is beyond the critical angle, so no light propagates into medium 2. The interface reflects everything and a short-lived evanescent field decays into the second medium.`;
    return `Snell's law gives <b>n₁ sin θ₁ = n₂ sin θ₂</b>. Here ${p.n1.toFixed(2)} × sin ${p.angle.toFixed(1)}° = ${p.n2.toFixed(2)} × sin ${degrees(th2).toFixed(1)}°. The ray bends ${p.n2 > p.n1 ? "toward" : "away from"} the normal.`;
  },
  theory: String.raw`
    <h3>Snell's law</h3>
    <p>At a smooth interface the tangential component of the wave vector is continuous. That single condition gives Snell's law:</p>
    <div class="eq">$$n_1\sin\theta_1=n_2\sin\theta_2$$</div>
    <p>Light slows to $v=c/n$ in the denser medium, so the wavefronts bunch up and the ray bends toward the normal. The index itself depends on wavelength — that is dispersion, and it is why a prism makes a rainbow.</p>
    <h3>Fresnel coefficients</h3>
    <p>The reflected fraction depends on polarization. For the electric field perpendicular to the plane of incidence (s-pol),</p>
    <div class="eq">$$r_s=\frac{n_1\cos\theta_1-n_2\cos\theta_2}{n_1\cos\theta_1+n_2\cos\theta_2}$$</div>
    <p>and for the parallel case (p-pol),</p>
    <div class="eq">$$r_p=\frac{n_1\cos\theta_2-n_2\cos\theta_1}{n_1\cos\theta_2+n_2\cos\theta_1}$$</div>
    <p>Reflectance is $R=|r|^2$. At Brewster's angle $r_p=0$ and the reflected light is purely s-polarized.</p>
    <h3>Total internal reflection</h3>
    <p>When $n_1>n_2$ and $\theta_1>\theta_c=\sin^{-1}(n_2/n_1)$, the refracted angle has no real solution. All power is reflected; the transmitted field is evanescent and decays within a fraction of a wavelength.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set n₁ = 1.5 and n₂ = 1.0, then sweep the angle past 41.8°. Both Fresnel curves snap to 100% and the refracted beam disappears.</span></div>
  `,
});

export const TotalInternalReflection = makeDemo({
  meta: {
    id: "tir", title: "Total Internal Reflection", category: "FOUNDATIONS",
    group: "Foundations & light", icon: "◭", tag: "critical angle · fibre",
    blurb: "Inside a dense medium, a steep enough ray cannot escape. The interface becomes a perfect mirror, with only a whisper of evanescent field beyond it.",
  },
  defaults: { angle: 52, n1: 1.52, n2: 1.0, lambda: 532 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.2, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Laser" });
    self.block = self.lab.prismObject({
      x: -0.4, z: 0, rot: 0, label: "Dense glass block", tint: 0x7fd8ff,
      polygon: [{ x: -1.25, z: -1.5 }, { x: 1.0, z: -1.5 }, { x: 1.0, z: 1.5 }, { x: -1.25, z: 1.5 }],
    });
    self.scr = self.lab.screen({ x: 0.5, z: -2.55, rot: 0, w: 1.35, h: 1.05, label: "Critical-angle diagram" });
    self.bIn = self.lab.beam([[-2.9, BEAM_Y, 0], [-1.65, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.022 });
    self.bInside = self.lab.beam([[-1.65, BEAM_Y, 0], [0.6, BEAM_Y, 0]], { color: "#8fd8ff", radius: 0.022 });
    self.bRefl = self.lab.beam([[0.6, BEAM_Y, 0], [-0.5, BEAM_Y, 0.8]], { color: "#ff8ad9", radius: 0.020 });
    self.bOut = self.lab.beam([[0.6, BEAM_Y, 0], [2.6, BEAM_Y, 0.7]], { color: "#ffd36e", radius: 0.014 });
  },
  controls() {
    return [
      { key: "angle", label: "Internal angle θ", min: 0, max: 88, step: 0.1, unit: "°", digits: 1 },
      { key: "n1", label: "Dense index n₁", min: 1.05, max: 2.5, step: 0.01, digits: 2 },
      { key: "n2", label: "Outer index n₂", min: 1, max: 2, step: 0.01, digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const th = radians(p.angle);
    const f = fresnel(p.n1, p.n2, th);
    self.tir = f.tir;
    const d = { x: Math.cos(th), z: Math.sin(th) };
    const r = { x: -Math.cos(th), z: Math.sin(th) };
    // Glass faces: x from -1.65 to 0.6, z = ±1.5. The ray leaves at P on the
    // right face and starts where the same line meets the glass boundary.
    const P = { x: 0.6, z: 0 };
    // Start the internal ray no further back than the glass boundary.
    let len = 2.0;
    if (d.z > 1e-4) len = Math.min(len, 1.5 / d.z);
    len = Math.min(len, 2.25 / Math.max(1e-3, d.x));
    const E = { x: P.x - len * d.x, z: P.z - len * d.z };
    self.bInside.setPath([[E.x, BEAM_Y, E.z], [P.x, BEAM_Y, P.z]]);
    self.bInside.setColor("#8fd8ff");
    self.bRefl.setPath([[P.x, BEAM_Y, P.z], [P.x + 1.5 * r.x, BEAM_Y, P.z + 1.5 * r.z]]);
    self.bRefl.setIntensity(f.tir ? 0.95 : 0.25);
    if (f.tir) {
      self.bOut.setPath([[P.x, BEAM_Y, P.z], [P.x, BEAM_Y, P.z]]);
      self.bOut.setIntensity(0);
    } else {
      const t = { x: Math.cos(f.th2), z: Math.sin(f.th2) };
      self.bOut.setPath([[P.x, BEAM_Y, P.z], [P.x + 1.7 * t.x, BEAM_Y, P.z + 1.7 * t.z]]);
      self.bOut.setIntensity(0.55);
    }
    paintAngleScene(self.scr, p.n1, p.n2, p.angle, f.tir);
  },
  readouts(self) {
    const p = self.params;
    const th = radians(p.angle);
    const f = fresnel(p.n1, p.n2, th);
    const tc = p.n1 > p.n2 ? degrees(Math.asin(p.n2 / p.n1)) : NaN;
    const pen = f.tir
      ? (p.lambda / (4 * Math.PI)) / Math.sqrt((p.n1 * Math.sin(th)) ** 2 - p.n2 ** 2)
      : 0;
    return [
      { k: "Internal angle", v: fmt(p.angle, 1), unit: "°" },
      { k: "Critical angle θc", v: isFinite(tc) ? fmt(tc, 1) : "—", unit: isFinite(tc) ? "°" : "" },
      { k: "Regime", v: f.tir ? "TIR" : "refracting", tone: f.tir ? "cool" : "warn" },
      { k: "Evanescent depth", v: f.tir ? fmt(pen, 0) : "—", unit: f.tir ? "nm" : "" },
      { k: "Reflectance", v: fmt(Math.max(f.Rs, f.Rp) * 100, 1), unit: "%", tone: "hot" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    const tc = p.n1 > p.n2 ? degrees(Math.asin(p.n2 / p.n1)) : 90;
    for (let i = 0; i <= 300; i++) {
      const a = (i / 300) * 89.5;
      const f = fresnel(p.n1, p.n2, radians(a));
      pts.push([a, Math.max(f.Rs, f.Rp)]);
    }
    const f = fresnel(p.n1, p.n2, radians(p.angle));
    return {
      title: "Reflectance at a dense-to-rare interface", badge: "TIR",
      xLabel: "Internal angle θ (°)", yLabel: "R", xRange: [0, 90], yRange: [0, 1.05],
      series: [{ points: pts, color: "#ff8ad9", width: 1.7 }],
      marker: { x: p.angle, y: Math.max(f.Rs, f.Rp), color: "#fff" },
      caption: p.n1 > p.n2
        ? `Critical angle ${tc.toFixed(1)}°. Beyond it the interface is a perfect mirror.`
        : `No critical angle here: n₁ = ${p.n1.toFixed(2)} is not larger than n₂ = ${p.n2.toFixed(2)}, so light always leaves the glass.`,
    };
  },
  insight(self) {
    const p = self.params;
    const th = radians(p.angle);
    const f = fresnel(p.n1, p.n2, th);
    if (p.n1 <= p.n2) {
      return `Here n₁ = ${p.n1.toFixed(2)} is not larger than n₂ = ${p.n2.toFixed(2)}, so there is no critical angle. Light always leaves the dense medium. Raise n₁ above n₂ to see total internal reflection.`;
    }
    const tc = degrees(Math.asin(p.n2 / p.n1));
    return f.tir
      ? `θ = ${p.angle.toFixed(1)}° is past θc = ${tc.toFixed(1)}°, so the wave cannot propagate in the outer medium. The reflected beam carries essentially 100% of the power; the evanescent tail only reaches a few hundred nanometres.`
      : `θ = ${p.angle.toFixed(1)}° is still below θc = ${tc.toFixed(1)}°. Part of the wave refracts out; raise the angle until the exit beam vanishes.`;
  },
  theory: String.raw`
    <h3>The critical angle</h3>
    <p>Going from dense ($n_1$) to rare ($n_2<n_1$), Snell's law gives $\sin\theta_2=(n_1/n_2)\sin\theta_1$. The largest possible $\sin\theta_2$ is 1, so propagation stops when</p>
    <div class="eq">$$\sin\theta_c=\frac{n_2}{n_1}$$</div>
    <p>For glass–air ($n_1=1.52$) that is $\theta_c=41.1°$. Beyond it the transmitted wave vector becomes imaginary in the normal direction and the field decays as $e^{-z/\delta}$ with</p>
    <div class="eq">$$\delta=\frac{\lambda}{4\pi\sqrt{n_1^2\sin^2\theta_1-n_2^2}}$$</div>
    <p>This is the physical basis of optical fibres, prisms in binoculars, and the frustration-based sensing used in total-internal-reflection microscopy.</p>
    <div class="callout"><span class="ico">◈</span><span>Even in TIR the field does not stop dead at the surface. The evanescent tail is what allows fibre couplers, surface-plasmon sensors and frustrated-TIR modulators to work.</span></div>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the angle just below the critical angle and watch the reflected beam dim while the transmitted beam brightens. Cross the critical angle and the transmitted beam switches off.</span></div>
  `,
});

export const BrewsterAngle = makeDemo({
  meta: {
    id: "brewster", title: "Brewster Angle & Polarization", category: "FOUNDATIONS",
    group: "Foundations & light", icon: "◩", tag: "polarization · Fresnel",
    blurb: "At one special angle the p-polarized reflection vanishes completely. The reflected beam is then pure s-polarization — a free polarizer made of a tilted window.",
  },
  defaults: { angle: 56.3, n: 1.5, lambda: 632.8 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Unpolarized laser" });
    self.plate = self.lab.prismObject({
      x: 0.5, z: 0, rot: 0, label: "Tilted glass window", tint: 0x9fe8ff,
      polygon: [{ x: -0.06, z: -0.95 }, { x: 0.06, z: -0.95 }, { x: 0.06, z: 0.95 }, { x: -0.06, z: 0.95 }],
    });
    self.scr = self.lab.screen({ x: 0.5, z: -2.5, rot: 0, w: 1.35, h: 1.05, label: "Reflectance vs angle" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [0.45, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.022 });
    self.bTrans = self.lab.beam([[0.55, BEAM_Y, 0], [2.6, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.020 });
    self.bRefl = self.lab.beam([[0.5, BEAM_Y, 0], [1.6, BEAM_Y, -1.3]], { color: "#ff8ad9", radius: 0.018 });
  },
  controls() {
    return [
      { key: "angle", label: "Incidence angle θ", min: 5, max: 85, step: 0.1, unit: "°", digits: 1 },
      { key: "n", label: "Glass index n", min: 1.05, max: 2.5, step: 0.01, digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const th = radians(p.angle);
    const f = fresnel(1, p.n, th);
    self.bRefl.setIntensity(Math.max(0.015, 0.9 * f.Rs));
    const r = { x: -Math.cos(th), z: Math.sin(th) };
    self.bRefl.setPath([[0.5, BEAM_Y, 0], [0.5 + 1.35 * r.x, BEAM_Y, 1.35 * r.z]]);
    self.plate.rotation.y = Math.PI / 2 - th;
    self.bTrans.setIntensity(1 - 0.5 * (f.Rs + f.Rp));
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 44, padB = 34, iw = W - padL - 16, ih = H - 30 - padB;
      ctx.strokeStyle = "rgba(150,200,220,0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padL, 14); ctx.lineTo(padL, 14 + ih); ctx.lineTo(padL + iw, 14 + ih); ctx.stroke();
      const X = (a) => padL + (a / 90) * iw;
      const Y = (v) => 14 + ih - v * ih;
      const Rs = [], Rp = [];
      for (let i = 0; i <= 180; i++) {
        const a = (i / 180) * 89.5;
        const ff = fresnel(1, p.n, radians(a));
        Rs.push([X(a), Y(ff.Rs)]);
        Rp.push([X(a), Y(ff.Rp)]);
      }
      line(ctx, Rs, "#ff5d7a", 2);
      line(ctx, Rp, "#35e6c2", 2);
      const tb = degrees(Math.atan(p.n));
      ctx.strokeStyle = "rgba(255,211,110,0.55)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(X(tb), 14); ctx.lineTo(X(tb), 14 + ih); ctx.stroke();
      ctx.setLineDash([]);
      cursor(ctx, X(p.angle), Y(f.Rs), "#fff");
      caption(ctx, "R", 16, 26, "left", "#64768d");
      caption(ctx, `θ_B = ${tb.toFixed(1)}°`, X(tb) + 6, 28, "left", "#ffd36e");
      caption(ctx, "θ (°)", W - 18, H - 8, "right", "#64768d");
      caption(ctx, "s-pol", W - 18, 28, "right", "#ff8a9e");
    });
  },
  readouts(self) {
    const p = self.params;
    const f = fresnel(1, p.n, radians(p.angle));
    const tb = degrees(Math.atan(p.n));
    return [
      { k: "Incidence angle", v: fmt(p.angle, 1), unit: "°" },
      { k: "Brewster angle", v: fmt(tb, 1), unit: "°" },
      { k: "Reflectance s", v: fmt(f.Rs * 100, 1), unit: "%", tone: "hot" },
      { k: "Reflectance p", v: fmt(f.Rp * 100, 2), unit: "%", tone: "cool" },
      { k: "Reflected polarization", v: f.Rp < 1e-3 ? "pure s" : "mixed" },
      { k: "Transmitted", v: fmt((1 - 0.5 * (f.Rs + f.Rp)) * 100, 1), unit: "%" },
    ];
  },
  plot(self) {
    const p = self.params;
    const Rs = [], Rp = [];
    for (let i = 0; i <= 300; i++) {
      const a = (i / 300) * 89.5;
      const f = fresnel(1, p.n, radians(a));
      Rs.push([a, f.Rs]);
      Rp.push([a, f.Rp]);
    }
    return {
      title: "Brewster angle: s vs p reflectance", badge: "LIVE",
      xLabel: "θ (°)", yLabel: "R", xRange: [0, 90], yRange: [0, 1.02],
      series: [
        { points: Rs, color: "#ff5d7a", width: 1.6 },
        { points: Rp, color: "#35e6c2", width: 1.6 },
      ],
      marker: { x: p.angle, y: fresnel(1, p.n, radians(p.angle)).Rs, color: "#fff" },
      caption: `At θ_B = ${degrees(Math.atan(p.n)).toFixed(1)}° the p curve touches zero.`,
    };
  },
  insight(self) {
    const p = self.params;
    const tb = degrees(Math.atan(p.n));
    return `For n = ${p.n.toFixed(2)}, Brewster's angle is <b>θ_B = arctan n = ${tb.toFixed(1)}°</b>. At this angle the p-polarized dipoles radiate along their own axis, so no p-polarized light can leave the surface. The reflected beam is 100% s-polarized.`;
  },
  theory: String.raw`
    <h3>Why p-polarization can vanish</h3>
    <p>At an interface, the transmitted wave drives oscillating dipoles. The p-polarized dipole axis lies in the plane of incidence; its radiation pattern has a null along the axis. When the reflected and transmitted directions are exactly 90° apart, the reflected direction falls on that null, so $R_p=0$.</p>
    <div class="eq">$$\theta_B=\tan^{-1}\!\left(\frac{n_2}{n_1}\right)$$</div>
    <p>For air–glass ($n=1.5$) that is $56.3°$. At the same angle the s-polarized reflectance is about 15%, so the reflected beam is a clean s-polarized beam without any filter.</p>
    <h3>Where it matters</h3>
    <p>Brewster windows are used in laser cavities to introduce a polarizing loss for one polarization while passing the other with almost no loss. The same effect causes the glare from water and glass to be strongly polarized — which is why polaroid sunglasses are oriented to block the s-direction.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set θ to the Brewster angle and watch the reflected beam fade out while the transmitted beam is slightly weaker. Then detune by a few degrees and the reflection returns.</span></div>
  `,
});

function cursor(ctx, x, y, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + 5, y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x, y + 5); ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
}
