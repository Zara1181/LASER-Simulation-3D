// ============================================================
//  experiments/diffraction_extra.js — Airy disk, zone plate,
//  Bragg / photonic-crystal reflector
// ============================================================
import { makeDemo, paint, grid, line, caption, fmt, BEAM_Y } from "./demo.js";
import { wavelengthToHex, wavelengthToRGB } from "../physics.js";

function besselJ1(x) {
  if (Math.abs(x) < 1e-6) return 0;
  if (Math.abs(x) < 8) {
    let term = x / 2, sum = term;
    for (let k = 1; k < 30; k++) {
      term *= -(x * x) / (4 * k * (k + 1));
      sum += term;
      if (Math.abs(term) < 1e-12) break;
    }
    return sum;
  }
  return Math.sqrt(2 / (Math.PI * Math.abs(x))) * Math.cos(Math.abs(x) - (3 * Math.PI) / 4);
}

function airyI(x) {
  if (Math.abs(x) < 1e-6) return 1;
  const v = (2 * besselJ1(x)) / x;
  return v * v;
}
const AIRY_X1 = 3.83170597;

// ---------------- Airy disk ----------------
export const AiryDisk = makeDemo({
  meta: {
    id: "airy", title: "Airy Disk & Resolution", category: "DIFFRACTION",
    group: "Diffraction & gratings", icon: "◉", tag: "aperture · Rayleigh",
    blurb: "A circular aperture cannot make a point. It makes an Airy disk, and the size of that disk sets the ultimate resolution of every camera, telescope and microscope.",
  },
  defaults: { aperture: 2.0, focal: 500, lambda: 532, separation: 1.0 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Laser" });
    self.iris = self.lab.iris({ x: -0.8, z: 0, rot: -Math.PI / 2, radius: 0.3, label: "Circular aperture" });
    self.lens = self.lab.lens({ x: 0.2, z: 0, rot: -Math.PI / 2, radius: 0.34, label: "Focusing lens" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.15, label: "Airy pattern" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-0.8, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.024 });
    self.bOut = self.lab.beam([[0.2, BEAM_Y, 0], [2.7, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.018 });
  },
  controls() {
    return [
      { key: "aperture", label: "Aperture diameter D", min: 0.2, max: 20, step: 0.1, unit: "mm", digits: 1 },
      { key: "focal", label: "Focal length f", min: 50, max: 3000, step: 10, unit: "mm", digits: 0 },
      { key: "lambda", label: "Wavelength λ", min: 380, max: 750, step: 0.1, unit: "nm", digits: 1 },
      { key: "separation", label: "Double-star separation", min: 0.2, max: 5, step: 0.05, unit: "× Airy radius", digits: 2 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const airyR = (1.22 * p.lambda * 1e-9 * p.focal * 1e-3) / (p.aperture * 1e-3);
    self.airyR = airyR;
    paint(self.scr, (ctx, W, H) => {
      const cx = W / 2, cy = H / 2;
      const maxR = Math.min(W, H) * 0.46;
      const scale = (maxR * 0.72) / (airyR * 4); // pixels per metre
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      const [rr, gg, bb] = wavelengthToRGB(p.lambda);
      const draw = (ox, oy, amp) => {
        for (let y = -maxR; y <= maxR; y += 1) {
          for (let x = -maxR; x <= maxR; x += 1) {
            const r = Math.hypot(x, y);
            if (r > maxR) continue;
            const xv = AIRY_X1 * (r / scale) / airyR;
            const I = airyI(xv) * amp;
            if (I < 0.004) continue;
            ctx.fillStyle = `rgba(${rr * 255 | 0},${gg * 255 | 0},${bb * 255 | 0},${Math.min(1, I)})`;
            ctx.fillRect(cx + ox + x, cy + oy + y, 1.2, 1.2);
          }
        }
      };
      draw(0, 0, 1);
      const sepPx = airyR * p.separation * scale;
      if (sepPx > 6) {
        draw(-sepPx, 0, 0.55);
        draw(sepPx, 0, 0.55);
      }
      ctx.strokeStyle = "rgba(150,200,220,0.25)";
      ctx.beginPath(); ctx.arc(cx, cy, airyR * scale, 0, Math.PI * 2); ctx.stroke();
      caption(ctx, `Airy radius ${(airyR * 1e6).toFixed(1)} µm`, 14, H - 12, "left");
      caption(ctx, `D = ${p.aperture.toFixed(1)} mm`, W - 14, H - 12, "right");
    });
  },
  readouts(self) {
    const p = self.params;
    const airyR = (1.22 * p.lambda * 1e-9 * p.focal * 1e-3) / (p.aperture * 1e-3);
    const fno = p.focal / p.aperture;
    return [
      { k: "Airy radius", v: fmt(airyR * 1e6, 1), unit: "µm", tone: "hot" },
      { k: "Diameter", v: fmt(airyR * 2e6, 1), unit: "µm" },
      { k: "Rayleigh criterion", v: fmt(airyR * 1e6, 1), unit: "µm" },
      { k: "f-number", v: `f/${fmt(fno, 1)}` },
      { k: "Numerical aperture", v: fmt(p.aperture / (2 * p.focal), 3) },
      { k: "Depth of focus", v: fmt((2 * p.lambda * 1e-9 * fno * fno) * 1e6, 1), unit: "µm" },
    ];
  },
  plot(self) {
    const p = self.params;
    const airyR = (1.22 * p.lambda * 1e-9 * p.focal * 1e-3) / (p.aperture * 1e-3);
    const pts = [];
    for (let i = 0; i <= 400; i++) {
      const r = (i / 400) * airyR * 5;
      pts.push([r / airyR, airyI(AIRY_X1 * (r / airyR))]);
    }
    return {
      title: "Airy pattern radial profile", badge: "DIFFRACTION",
      xLabel: "r / r_Airy", yLabel: "I / I₀", xRange: [0, 5], yRange: [0, 1.03],
      series: [{ points: pts, color: "#35e6c2", width: 1.6 }],
      caption: "The first dark ring is at r = 1.22 λ f / D. Two points closer than that cannot be separated by a perfect lens.",
    };
  },
  insight(self) {
    const p = self.params;
    const r = (1.22 * p.lambda * 1e-9 * p.focal * 1e-3) / (p.aperture * 1e-3);
    return `The aperture is ${p.aperture.toFixed(1)} mm and the lens focuses at ${p.focal.toFixed(0)} mm. The Airy radius is <b>${(r * 1e6).toFixed(1)} µm</b>; the Rayleigh criterion says two points must be at least that far apart to be resolved.`;
  },
  theory: String.raw`
    <h3>Diffraction from a circular aperture</h3>
    <p>The Fraunhofer pattern of a uniformly illuminated disc is the Airy pattern,</p>
    <div class="eq">$$I(\theta)=I_0\left[\frac{2J_1(x)}{x}\right]^2,\qquad x=\frac{\pi D\sin\theta}{\lambda}$$</div>
    <p>where $J_1$ is the first-order Bessel function. The first zero is at $x=3.832$, giving the Airy radius</p>
    <div class="eq">$$r_{\rm Airy}=1.22\,\frac{\lambda f}{D}$$</div>
    <p>in the focal plane of a lens. The Rayleigh criterion uses this radius as the resolution limit. A larger aperture or a shorter wavelength shrinks the spot.</p>
    <h3>Why it matters</h3>
    <p>The same relation sets the resolution of a microscope ($r=0.61\lambda/\mathrm{NA}$), the diffraction limit of a telescope, and the minimum spot size of a laser focus. No amount of magnification can recover detail below it.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> reduce the aperture until the Airy disk fills the screen, then increase the separation to just two Airy radii — the two stars merge into one blob.</span></div>
  `,
});

// ---------------- Fresnel zone plate ----------------
export const ZonePlate = makeDemo({
  meta: {
    id: "zoneplate", title: "Fresnel Zone Plate", category: "DIFFRACTION",
    group: "Diffraction & gratings", icon: "◍", tag: "focusing · zones",
    blurb: "Alternating transparent and opaque rings can focus light without refraction. Each ring is a half-period zone of the spherical wavefront.",
  },
  defaults: { focal: 500, lambda: 532, zones: 20, mode: 1 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Laser" });
    self.plate = self.lab.etalon({ x: -0.4, z: 0, rot: -Math.PI / 2, radius: 0.30, thickness: 0.06, label: "Fresnel zone plate" });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.15, label: "Zone plate & focus" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-0.4, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.022 });
    self.bFocus = self.lab.beam([[-0.4, BEAM_Y, 0], [1.2, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.010 });
  },
  controls() {
    return [
      { key: "focal", label: "Design focal length f", min: 20, max: 3000, step: 5, unit: "mm", digits: 0 },
      { key: "lambda", label: "Wavelength λ", min: 380, max: 750, step: 0.1, unit: "nm", digits: 1 },
      { key: "zones", label: "Number of zones", min: 3, max: 80, step: 1, digits: 0 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const rN = Math.sqrt(p.zones * p.lambda * 1e-9 * p.focal * 1e-3);
    self.rN = rN;
    paint(self.scr, (ctx, W, H) => {
      ctx.fillStyle = "#03060a"; ctx.fillRect(0, 0, W, H);
      const cx = W * 0.36, cy = H * 0.5;
      const pix = (Math.min(W, H) * 0.38) / rN;
      for (let n = p.zones; n >= 1; n--) {
        const r = Math.sqrt(n * p.lambda * 1e-9 * p.focal * 1e-3) * pix;
        ctx.fillStyle = n % 2 ? "rgba(150,235,255,0.12)" : "rgba(150,235,255,0.72)";
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = "rgba(200,255,250,0.5)";
      ctx.beginPath(); ctx.arc(cx, cy, rN * pix, 0, Math.PI * 2); ctx.stroke();
      // focus spot
      const fx = W * 0.82, fy = H * 0.5;
      const grd = ctx.createRadialGradient(fx, fy, 0, fx, fy, 34);
      const [rr, gg, bb] = wavelengthToRGB(p.lambda);
      grd.addColorStop(0, "rgba(255,255,255,0.98)");
      grd.addColorStop(0.2, `rgba(${rr * 255 | 0},${gg * 255 | 0},${bb * 255 | 0},0.9)`);
      grd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(fx - 40, fy - 40, 80, 80);
      caption(ctx, "zone plate", 14, H - 12, "left");
      caption(ctx, `f = ${p.focal} mm`, W - 14, H - 12, "right");
    });
  },
  readouts(self) {
    const p = self.params;
    const rN = Math.sqrt(p.zones * p.lambda * 1e-9 * p.focal * 1e-3);
    const na = rN / Math.sqrt(rN * rN + (p.focal * 1e-3) ** 2);
    return [
      { k: "Outer radius", v: fmt(rN * 1e3, 2), unit: "mm" },
      { k: "Focal length", v: String(p.focal), unit: "mm" },
      { k: "Numerical aperture", v: fmt(na, 3) },
      { k: "Focus spot", v: fmt((1.22 * p.lambda * 1e-9) / Math.max(1e-6, na) * 1e6, 1), unit: "µm" },
      { k: "Zone count", v: String(p.zones) },
      { k: "Efficiency (first order)", v: fmt((1 / (Math.PI * Math.PI)) * 100, 1), unit: "%" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let n = 1; n <= p.zones; n++) {
      const r = Math.sqrt(n * p.lambda * 1e-9 * p.focal * 1e-3) * 1e3;
      pts.push([n, r]);
    }
    return {
      title: "Zone radius grows as √n", badge: "ZONES",
      xLabel: "zone number n", yLabel: "radius (mm)", xRange: [0, p.zones + 1],
      series: [{ points: pts, color: "#8fd8ff", width: 1.8 }],
      caption: "Each zone contributes a half-period of the spherical wave. Blocking every other zone lets the rest add in phase at the focus.",
    };
  },
  insight(self) {
    const p = self.params;
    const rN = Math.sqrt(p.zones * p.lambda * 1e-9 * p.focal * 1e-3);
    return `With ${p.zones} zones the plate is ${(rN * 1e3).toFixed(2)} mm in radius. The radii follow $r_n=\sqrt{n\lambda f}$, so the rings crowd together as $n$ grows. The focal spot is set by the outermost zone width, not by a lens surface.`;
  },
  theory: String.raw`
    <h3>Half-period zones</h3>
    <p>Divide the wavefront at the plate into annular zones such that the path to the focus increases by $\lambda/2$ from one zone edge to the next. The radius of zone $n$ is</p>
    <div class="eq">$$r_n=\sqrt{n\lambda f}$$</div>
    <p>Adjacent zones arrive at the focus exactly out of phase. If every other zone is blocked, the remaining contributions add in phase and produce a bright focus. This is a diffractive lens — no refraction required.</p>
    <h3>Resolution</h3>
    <p>The outermost zone width $\Delta r\approx\lambda f/(2r_N)$ sets the numerical aperture and therefore the spot size. Zone plates are used from X-rays (where no lens material exists) to extreme-ultraviolet lithography and compact visible-light spectrometers.</p>
    <div class="callout"><span class="ico">◈</span><span>A zone plate has multiple foci at $f/3$, $f/5$, … because the 3rd, 5th, … orders also add partially in phase. The first-order focus carries about $1/\pi^2\approx10\%$ of the light.</span></div>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> halve the design focal length and watch every zone radius shrink by √2. The plate becomes denser and the focus moves closer.</span></div>
  `,
});

// ---------------- Bragg / photonic crystal ----------------
export const BraggMirror = makeDemo({
  meta: {
    id: "bragg", title: "Bragg Mirror & Photonic Bandgap", category: "DIFFRACTION",
    group: "Diffraction & gratings", icon: "▦", tag: "multilayer · bandgap",
    blurb: "Stack quarter-wave layers of two indices and each interface adds a small reflection in phase. Twenty layers can reflect better than a metal — with almost no absorption.",
  },
  defaults: { lambda0: 600, n1: 1.45, n2: 2.35, pairs: 12, lambda: 600 },
  build(self) {
    const p = self.params;
    self.lab.laser({ x: -3.4, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "Tunable laser" });
    self.stack = self.lab.prismObject({
      x: 0.0, z: 0, rot: 0, label: "Bragg stack", tint: 0xc9b8ff,
      polygon: [{ x: -0.16, z: -0.75 }, { x: 0.16, z: -0.75 }, { x: 0.16, z: 0.75 }, { x: -0.16, z: 0.75 }],
    });
    self.scr = self.lab.screen({ x: 0.5, z: -2.4, rot: 0, w: 1.35, h: 1.05, label: "Reflection band" });
    self.bIn = self.lab.beam([[-3.0, BEAM_Y, 0], [-0.16, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.022 });
    self.bRefl = self.lab.beam([[-0.16, BEAM_Y, 0], [-1.5, BEAM_Y, -1.1]], { color: "#c9b8ff", radius: 0.016 });
    self.bTrans = self.lab.beam([[0.16, BEAM_Y, 0], [2.6, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.014 });
  },
  controls() {
    return [
      { key: "lambda", label: "Probe wavelength λ", min: 380, max: 900, step: 0.1, unit: "nm", digits: 1 },
      { key: "lambda0", label: "Design wavelength λ₀", min: 380, max: 900, step: 1, unit: "nm", digits: 0 },
      { key: "n1", label: "Low index n₁", min: 1.05, max: 2.2, step: 0.01, digits: 2 },
      { key: "n2", label: "High index n₂", min: 1.5, max: 3.5, step: 0.01, digits: 2 },
      { key: "pairs", label: "Layer pairs N", min: 1, max: 40, step: 1, digits: 0 },
    ];
  },
  refresh(self) {
    const p = self.params;
    const R = stackReflectance(p.lambda, p.lambda0, p.n1, p.n2, p.pairs);
    self.R = R;
    self.bRefl.setIntensity(Math.max(0.015, R));
    self.bTrans.setIntensity(Math.max(0.02, 1 - R));
    paint(self.scr, (ctx, W, H) => {
      grid(ctx, W, H, 8, 6);
      const padL = 42, padB = 32, iw = W - padL - 14, ih = H - 26 - padB;
      const X = (lam) => padL + ((lam - 380) / (900 - 380)) * iw;
      const Y = (v) => 14 + ih - v * ih;
      for (let x = 0; x < iw; x++) {
        const lam = 380 + (x / iw) * 520;
        const [r, g, b] = wavelengthToRGB(lam);
        ctx.fillStyle = `rgba(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0},0.2)`;
        ctx.fillRect(padL + x, 14, 1, ih);
      }
      const pts = [];
      for (let i = 0; i <= 360; i++) {
        const lam = 380 + (520 * i) / 360;
        pts.push([X(lam), Y(stackReflectance(lam, p.lambda0, p.n1, p.n2, p.pairs))]);
      }
      line(ctx, pts, "#e9fffb", 2);
      ctx.strokeStyle = "rgba(255,211,110,0.5)"; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(X(p.lambda), 14); ctx.lineTo(X(p.lambda), 14 + ih); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(X(p.lambda), Y(R), 3, 0, Math.PI * 2); ctx.fill();
      caption(ctx, "R", 14, 26, "left", "#64768d");
      caption(ctx, `${p.pairs} pairs`, W - 14, 28, "right");
      caption(ctx, "λ (nm)", W - 14, H - 8, "right", "#64768d");
    });
  },
  readouts(self) {
    const p = self.params;
    const R = stackReflectance(p.lambda, p.lambda0, p.n1, p.n2, p.pairs);
    return [
      { k: "Reflectance", v: fmt(R * 100, 1), unit: "%", tone: R > 0.9 ? "hot" : "cool" },
      { k: "Bandwidth", v: fmt((4 * p.lambda0 * (p.n2 - p.n1)) / (Math.PI * (p.n1 + p.n2)), 0), unit: "nm" },
      { k: "Stack thickness", v: fmt((p.pairs * p.lambda0 * (1 / p.n1 + 1 / p.n2)) / 2 / 1000, 2), unit: "µm" },
      { k: "Index contrast", v: fmt(p.n2 / p.n1, 2) },
      { k: "Layers", v: String(p.pairs * 2) },
      { k: "Transmission", v: fmt((1 - R) * 100, 1), unit: "%" },
    ];
  },
  plot(self) {
    const p = self.params;
    const pts = [];
    for (let i = 0; i <= 500; i++) {
      const lam = 380 + (520 * i) / 500;
      pts.push([lam, stackReflectance(lam, p.lambda0, p.n1, p.n2, p.pairs)]);
    }
    return {
      title: "Photonic bandgap of a quarter-wave stack", badge: "BRAGG",
      xLabel: "λ (nm)", yLabel: "R", xRange: [380, 900], yRange: [0, 1.02],
      series: [{ points: pts, color: "#c9b8ff", width: 1.7 }],
      marker: { x: p.lambda, y: stackReflectance(p.lambda, p.lambda0, p.n1, p.n2, p.pairs), color: "#fff" },
      caption: "Inside the stopband every interface reflection adds in phase; outside it the stack becomes transparent.",
    };
  },
  insight(self) {
    const p = self.params;
    const R = stackReflectance(p.lambda, p.lambda0, p.n1, p.n2, p.pairs);
    return `At λ = ${p.lambda.toFixed(0)} nm the stack reflects <b>${(R * 100).toFixed(1)}%</b>. The stopband width grows with the index contrast (n₂ − n₁)/(n₂ + n₁), and each additional pair adds two more in-phase interfaces.`;
  },
  theory: String.raw`
    <h3>Quarter-wave stack</h3>
    <p>Each layer is a quarter-wave thick at the design wavelength, $d_i=\lambda_0/(4n_i)$. A wave reflected from the next interface travels an extra half-wave round trip through each layer, so all the reflected contributions arrive in phase. The peak reflectance of $N$ pairs is</p>
    <div class="eq">$$R=\left(\frac{1-(n_2/n_1)^{2N}}{1+(n_2/n_1)^{2N}}\right)^2$$</div>
    <p>The stopband has width</p>
    <div class="eq">$$\Delta\lambda\approx\frac{4\lambda_0}{\pi}\frac{n_2-n_1}{n_2+n_1}$$</div>
    <p>This is a one-dimensional photonic crystal: inside the bandgap light cannot propagate, so it is reflected. The same physics gives the iridescence of beetle shells and the mirrors in vertical-cavity lasers.</p>
    <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> increase the number of pairs and watch the stopband edges steepen. With 40 pairs the reflectance exceeds 99.99% over tens of nanometres.</span></div>
  `,
});

// Complex 2×2 characteristic-matrix stack calculation.
function cAdd(a, b) { return { re: a.re + b.re, im: a.im + b.im }; }
function cMul(a, b) {
  return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}
function stackReflectance(lambdaNm, lambda0, n1, n2, pairs) {
  const d1 = lambda0 / (4 * n1), d2 = lambda0 / (4 * n2);
  let m = [
    [{ re: 1, im: 0 }, { re: 0, im: 0 }],
    [{ re: 0, im: 0 }, { re: 1, im: 0 }],
  ];
  const applyLayer = (n, d) => {
    const delta = (2 * Math.PI * n * d) / lambdaNm;
    const c = Math.cos(delta), s = Math.sin(delta);
    const L = [
      [{ re: c, im: 0 }, { re: 0, im: s / n }],
      [{ re: 0, im: n * s }, { re: c, im: 0 }],
    ];
    const out = [[null, null], [null, null]];
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        out[i][j] = cAdd(cMul(m[i][0], L[0][j]), cMul(m[i][1], L[1][j]));
      }
    }
    m = out;
  };
  for (let i = 0; i < pairs; i++) { applyLayer(n1, d1); applyLayer(n2, d2); }
  const n0 = 1, ns = 1.52;
  const a = cAdd(cAdd(m[0][0], { re: 0, im: 0 }), cMul(m[0][1], { re: ns, im: 0 }));
  const b = cAdd(m[1][0], cMul(m[1][1], { re: ns, im: 0 }));
  const num = cAdd(a, { re: -b.re, im: -b.im });
  const den = cAdd(a, b);
  const n2d = den.re * den.re + den.im * den.im;
  if (n2d < 1e-12) return 1;
  const re = (num.re * den.re + num.im * den.im) / n2d;
  const im = (num.im * den.re - num.re * den.im) / n2d;
  return Math.max(0, Math.min(1, re * re + im * im));
}
