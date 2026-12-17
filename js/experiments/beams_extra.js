// ============================================================
//  experiments/beams_extra.js — beam expander, ABCD imaging
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex } from "../physics.js";

// ---------------- Beam expander ----------------
export const BeamExpander = makeDemo({
  meta: {
    id: "expander", title: "Beam Expander & Telescope", category: "BEAMS",
    group: "Beams & imaging", icon: "⌖", tag: "telescope · divergence",
    blurb: "Two lenses separated by the sum of their focal lengths trade beam diameter for divergence. A Keplerian telescope — the same layout as a laser beam expander.",
  },
  defaults: { f1: 50, f2: 200, w0: 1.0, lambda: 632.8, sep: 250 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Input beam" });
    self.l1 = self.lab.lens({ x: -1.1, z: 0, rot: -Math.PI / 2, radius: 0.22, label: "Lens 1 · f₁" });
    self.l2 = self.lab.lens({ x: 1.2, z: 0, rot: -Math.PI / 2, radius: 0.40, label: "Lens 2 · f₂" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.45, rot: 0, w: 1.35, h: 1.05, label: "Beam envelope" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-1.1, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.018 });
    self.bMid = self.lab.beam([[-1.1, BEAM_Y, 0], [1.2, BEAM_Y, 0]], { color: "#8fd8ff", radius: 0.022 });
    self.bOut = [];
    for (let i = -2; i <= 2; i++) {
      self.bOut.push(self.lab.beam([[1.2, BEAM_Y, i * 0.06], [2.85, BEAM_Y, i * 0.06]], {
        color: wavelengthToHex(p.lambda), radius: 0.010,
      }));
    }
  },
  controls() {
    return [
      { key: "f1", label: "Lens 1 focal length f₁", min: 10, max: 300, step: 1, unit: "mm", digits: 0 },
      { key: "f2", label: "Lens 2 focal length f₂", min: 20, max: 600, step: 1, unit: "mm", digits: 0 },
      { key: "w0", label: "Input beam radius w₀", min: 0.05, max: 8, step: 0.01, unit: "mm", digits: 2 },
      { key: "lambda", label: "Wavelength λ", min: 380, max: 1600, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const M = p.f2 / p.f1;
    const wOut = p.w0 * M;
    self.M = M; self.wOut = wOut;
    const sep = (p.f1 + p.f2) / 1000; // m
    self.l2.position.x = -1.1 + sep * 10 * 0.9 + 0.9;
    self.l2.position.x = Math.max(0.2, Math.min(2.0, -1.1 + (p.f1 + p.f2) / 180));
    const l2x = self.l2.position.x;
    self.bMid.setPath([[-1.1, BEAM_Y, 0], [l2x, BEAM_Y, 0]]);
    self.bOut.forEach((b, i) => {
      const off = ((i - 2) / 2) * wOut * 0.035;
      b.setPath([[l2x, BEAM_Y, off], [2.85, BEAM_Y, off * 1.2]]);
    });
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const cy = H * 0.5;
      const x0 = 60, x1 = W - 60;
      const scale = (x1 - x0) / 3.0;
      const drawBeam = (xa, xb, wa, wb, color, alpha) => {
        ctx.fillStyle = color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.moveTo(x0 + xa * scale, cy - wa);
        ctx.lineTo(x0 + xb * scale, cy - wb);
        ctx.lineTo(x0 + xb * scale, cy + wb);
        ctx.lineTo(x0 + xa * scale, cy + wa);
        ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      };
      drawBeam(0.15, 1.0, 9, 6, "rgba(255,93,122,0.6)", 0.8);
      drawBeam(1.0, 1.9, 6, wOut * 7 + 3, "rgba(143,216,255,0.4)", 0.85);
      drawBeam(1.9, 2.9, wOut * 7 + 3, wOut * 7 + 3, "rgba(53,230,194,0.35)", 0.9);
      ctx.strokeStyle = "rgba(180,230,255,0.5)";
      ctx.lineWidth = 2;
      for (const [x, h] of [[1.0, 36], [1.9, Math.max(16, Math.min(70, wOut * 7 + 8))]]) {
        ctx.beginPath(); ctx.ellipse(x0 + x * scale, cy, 4, h, 0, 0, Math.PI * 2); ctx.stroke();
      }
      caption(ctx, `M = ${M.toFixed(1)}×`, 14, H - 12, "left");
      caption(ctx, `w_out = ${wOut.toFixed(2)} mm`, W - 14, H - 12, "right", "#8fd8ff");
    });
  },
  readouts(self) {
    const p = self.params;
    const M = p.f2 / p.f1;
    const wOut = p.w0 * M;
    const thetaIn = (p.lambda * 1e-9) / (Math.PI * p.w0 * 1e-3);
    const thetaOut = thetaIn / M;
    return [
      { k: "Magnification", v: fmt(M, 2), unit: "×", tone: "cool" },
      { k: "Output radius", v: fmt(wOut, 2), unit: "mm" },
      { k: "Input divergence", v: fmt(thetaIn * 1e3, 2), unit: "mrad" },
      { k: "Output divergence", v: fmt(thetaOut * 1e3, 2), unit: "mrad" },
      { k: "Lens separation", v: fmt(p.f1 + p.f2, 0), unit: "mm" },
      { k: "Rayleigh range", v: fmt((Math.PI * (p.w0 * 1e-3) ** 2) / (p.lambda * 1e-9) * 1e3, 1), unit: "mm" },
    ];
  },
  plot(self) {
    const p = self.params;
    const M = p.f2 / p.f1;
    const wOut = p.w0 * M;
    const pts = [];
    for (let i = 0; i <= 300; i++) {
      const z = (i / 300) * 3;
      let w;
      if (z < 1) w = p.w0 + (wOut - p.w0) * (z / 1) * 0.15;
      else if (z < 1.9) w = p.w0 + (wOut - p.w0) * ((z - 1) / 0.9);
      else w = wOut;
      pts.push([z, w]);
    }
    return {
      title: "Beam radius through the telescope", badge: "ABCD",
      xLabel: "z (m)", yLabel: "w (mm)", xRange: [0, 3],
      series: [{ points: pts, color: "#35e6c2", width: 1.8 }],
      caption: "The beam grows by f₂/f₁ while the divergence shrinks by the same factor: w·θ is conserved (within the paraxial approximation).",
    };
  },
  insight(self) {
    const p = self.params;
    return `This is a Keplerian telescope with <b>M = f₂/f₁ = ${(p.f2 / p.f1).toFixed(2)}</b>. The output waist is ${(p.w0 * p.f2 / p.f1).toFixed(2)} mm and the divergence falls by the same factor. The product $w_0\theta=\lambda/\pi$ is fixed, so a bigger beam is always a less divergent beam.`;
  },
  theory: String.raw`
    <h3>Gaussian beam through a lens</h3>
    <p>A lens of focal length $f$ adds a quadratic phase and transforms the beam parameter</p>
    <div class="eq">$$\frac{1}{q'}=\frac{1}{q}-\frac{1}{f},\qquad \frac{1}{q}=\frac{1}{R}-\frac{i\lambda}{\pi w^2}$$</div>
    <p>In the Fourier plane of the first lens the beam has a waist; the second lens collimates it again. For two lenses separated by $f_1+f_2$ the magnification is simply</p>
    <div class="eq">$$M=\frac{f_2}{f_1},\qquad w_{\rm out}=M w_{\rm in},\qquad \theta_{\rm out}=\frac{\theta_{\rm in}}{M}$$</div>
    <p>The product $w\theta=\lambda/\pi$ is the beam-parameter invariant: you can trade size for divergence but not both.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> swap the lenses (f₁ > f₂) to build a beam compressor. The output is smaller and diverges faster, exactly as the invariant demands.</span></div>
  `,
});

// ---------------- ABCD ray transfer ----------------
export const ABCDImaging = makeDemo({
  meta: {
    id: "abcd", title: "ABCD Matrix & Imaging", category: "BEAMS",
    group: "Beams & imaging", icon: "⇄", tag: "ray transfer · lens equation",
    blurb: "Every paraxial optical element is a 2×2 matrix acting on (height, angle). Multiply the matrices and the image position falls out of the lens equation.",
  },
  defaults: { object: 300, focal: 150, height: 8, lambda: 632.8 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Point source" });
    self.lens = self.lab.lens({ x: 0.0, z: 0, rot: -Math.PI / 2, radius: 0.36, label: "Thin lens · f" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.45, rot: 0, w: 1.35, h: 1.05, label: "Ray fan / image" });
    self.rays = [];
    for (let i = -2; i <= 2; i++) {
      self.rays.push(self.lab.beam([[-2.6, BEAM_Y, i * 0.10], [0, BEAM_Y, i * 0.10]], {
        color: i === 0 ? "#fff" : "#ff8a9e", radius: 0.007,
      }));
    }
    self.out = [];
    for (let i = -2; i <= 2; i++) {
      self.out.push(self.lab.beam([[0, BEAM_Y, i * 0.10], [2.6, BEAM_Y, 0]], {
        color: "#8fd8ff", radius: 0.007,
      }));
    }
  },
  controls() {
    return [
      { key: "object", label: "Object distance u", min: 20, max: 1200, step: 5, unit: "mm", digits: 0 },
      { key: "focal", label: "Focal length f", min: 10, max: 800, step: 1, unit: "mm", digits: 0 },
      { key: "height", label: "Object height h", min: 0.5, max: 20, step: 0.1, unit: "mm", digits: 1 },
      { key: "lambda", label: "Wavelength λ", min: 380, max: 1600, step: 0.1, unit: "nm", digits: 1 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const inv = 1 / p.focal - 1 / p.object;
    const v = Math.abs(inv) < 1e-9 ? Infinity : 1 / inv;
    self.v = v;
    const mag = isFinite(v) ? -v / p.object : -Infinity;
    self.mag = mag;
    self.lens.position.x = 0;
    const y0 = p.height;
    self.rays.forEach((b, i) => {
      const off = ((i - 2) / 2) * 0.16;
      b.setPath([[-2.6, BEAM_Y, off], [0, BEAM_Y, off * 2.2]]);
    });
    const outX = isFinite(v) ? Math.max(0.1, Math.min(2.7, v / 200)) : 2.6;
    self.out.forEach((b, i) => {
      const off = ((i - 2) / 2) * 0.16 * 2.2;
      b.setPath([[0, BEAM_Y, off], [outX, BEAM_Y, off - off * 2]]);
    });
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const axis = H * 0.52;
      const x0 = 50, x1 = W - 30;
      const scale = (x1 - x0) / 3.2;
      const mapX = (z) => x0 + z * scale;
      // object
      ctx.fillStyle = "#ff8a9e";
      ctx.beginPath(); ctx.arc(mapX(0.5), axis, 4, 0, Math.PI * 2); ctx.fill();
      // lens plane
      ctx.strokeStyle = "rgba(143,216,255,0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mapX(1.4), 24); ctx.lineTo(mapX(1.4), H - 24); ctx.stroke();
      const uPix = 1.4;
      const rays = 7;
      for (let i = 0; i < rays; i++) {
        const t = (i - (rays - 1) / 2) / ((rays - 1) / 2);
        const yLens = t * 0.55 * (H / 2 - 30);
        // object → lens
        line(ctx, [[mapX(0.5), axis], [mapX(1.4), axis - yLens]], "rgba(255,138,158,0.55)", 1, false);
        // lens → image
        const vPix = isFinite(v) ? Math.min(3.0, Math.max(1.5, v / 200 + 1.4)) : 3.0;
        line(ctx, [[mapX(1.4), axis - yLens], [mapX(vPix), axis - yLens * (mag < 0 ? 0.35 : 1)]], "rgba(143,216,255,0.55)", 1, false);
      }
      caption(ctx, `u = ${p.object} mm`, 14, H - 12, "left");
      caption(ctx, isFinite(v) ? `v = ${v.toFixed(1)} mm · m = ${mag.toFixed(2)}` : "image at infinity", W - 14, H - 12, "right", "#8fd8ff");
    });
  },
  readouts(self) {
    const p = self.params;
    const v = self.v;
    const mag = self.mag;
    const M = [
      [1, v / 1000],
      [-1 / (p.focal / 1000), 1 - v / p.focal],
    ];
    return [
      { k: "Image distance v", v: isFinite(v) ? fmt(v, 1) : "∞", unit: isFinite(v) ? "mm" : "" },
      { k: "Magnification m", v: isFinite(mag) ? fmt(mag, 2) : "—", tone: "cool" },
      { k: "Lens equation", v: "1/f = 1/u + 1/v" },
      { k: "ABCD · A", v: fmt(M[0][0], 3) },
      { k: "ABCD · D", v: fmt(M[1][1], 3) },
      { k: "Det", v: fmt(M[0][0] * M[1][1] - M[0][1] * M[1][0], 3) },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 300; i++) {
      const u = 20 + (1180 * i) / 300;
      const inv = 1 / p.focal - 1 / u;
      const v = Math.abs(inv) < 1e-9 ? 1e9 : 1 / inv;
      if (isFinite(v) && v > 0) pts.push([u, Math.min(2000, v)]);
    }
    return {
      title: "Thin-lens image distance", badge: "ABCD",
      xLabel: "u (mm)", yLabel: "v (mm)", xRange: [0, 1200], yRange: [0, 2000],
      series: [{ points: pts, color: "#35e6c2", width: 1.6 }],
      marker: { x: p.object, y: isFinite(self.v) ? Math.min(2000, self.v) : 2000, color: "#fff" },
      caption: "As the object approaches the focal point the image runs to infinity; inside f the image becomes virtual (negative v).",
    };
  },
  insight(self) {
    const p = self.params;
    return `With u = ${p.object} mm and f = ${p.focal} mm, the lens equation gives <b>v = ${isFinite(self.v) ? self.v.toFixed(1) + " mm" : "infinity"}</b> and magnification <b>m = ${isFinite(self.mag) ? self.mag.toFixed(2) : "—"}</b>. The image is ${isFinite(self.mag) && self.mag < 0 ? "real and inverted" : "virtual and upright"}.`;
  },
  theory: String.raw`
    <h3>Ray-transfer matrices</h3>
    <p>Represent a paraxial ray by its height $y$ and angle $\theta$. Free propagation over distance $d$ and a thin lens of focal length $f$ act as</p>
    <div class="eq">$$M_{\rm free}=\begin{pmatrix}1&d\\0&1\end{pmatrix},\qquad M_{\rm lens}=\begin{pmatrix}1&0\\-1/f&1\end{pmatrix}$$</div>
    <p>Any system is the product of such matrices. An image forms where the output height is independent of input angle, i.e. $B=0$. For one lens followed by distance $v$,</p>
    <div class="eq">$$M=\begin{pmatrix}1&v\\0&1\end{pmatrix}\begin{pmatrix}1&0\\-1/f&1\end{pmatrix}=\begin{pmatrix}1-v/f&v\\-1/f&1\end{pmatrix}$$</div>
    <p>Setting $B=0$ would be wrong here; the correct imaging condition includes the object distance $u$ and yields</p>
    <div class="eq">$$\frac{1}{f}=\frac{1}{u}+\frac{1}{v}$$</div>
    <p>This is the lens equation, derived purely from matrix algebra. The determinant is always 1 for lossless paraxial systems.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set u = 2f. The image lands at v = 2f with magnification −1: a classic 1:1 imaging system.</span></div>
  `,
});
