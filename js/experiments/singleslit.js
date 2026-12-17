// ============================================================
//  Single-slit diffraction
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, sinc, wavelengthToRGB, wavelengthToHex } from "../physics.js";

const W = 512, H = 380;
const SCREEN_MM = 30;

export default class SingleSlit {
  static meta = {
    id: "singleslit",
    title: "Single-Slit Diffraction",
    category: "DIFFRACTION",
    group: "Diffraction & gratings",
    icon: "▯",
    tag: "sinc² envelope",
    blurb:
      "Even one opening spreads the light. The narrower the slit, the wider the central maximum — a direct consequence of the uncertainty between position and momentum.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { lambda: 632.8, a: 0.2, L: 2.0 };
    this.cameras = {
      perspective: { pos: [7.6, 5.2, 7.4], target: [1.1, 0.95, 0] },
      top: { pos: [0.001, 10.5, 0.001], target: [1.1, 0.5, 0] },
      side: { pos: [0.4, 3.2, 10.0], target: [1.1, 0.95, 0] },
      focus: { pos: [5.4, 3.0, 5.6], target: [2.6, 0.95, 0] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;
    this.laser = lab.laser({ x: -3.6, z: 0, rot: Math.PI / 2, wavelength: p.lambda, label: "Laser" });
    this.lens = lab.lens({ x: -2.35, z: 0, rot: Math.PI / 2, radius: 0.22, label: "Beam expander" });

    this.barrier = new THREE.Group();
    const bmat = new THREE.MeshStandardMaterial({ color: 0x1b2836, metalness: 0.8, roughness: 0.35 });
    this.b1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 1), bmat);
    this.b2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 1), bmat);
    this.barrier.add(this.b1, this.b2);
    lab.add(this.barrier);
    this.lblBarrier = lab.label("Single slit", [0, 1.85, 0]);

    this.fanLines = [];
    for (let k = 0; k < 7; k++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({
        color: wavelengthToHex(p.lambda), transparent: true, opacity: 0.16,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      line.frustumCulled = false;
      lab.add(line);
      this.fanLines.push({ line, geo: g, k });
    }

    this.scr = lab.screen({ x: 2.4, z: 0, rot: -Math.PI / 2 + 0.6, w: 2.7, h: 1.55, label: null });
    this.lblScreen = lab.label("Observation screen", [2.4, 2.3, 0]);
    this.inBeam = lab.beam([[-3.42, BEAM_Y, 0], [-0.05, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.045 });
    this.refresh();
  }

  calc() {
    const p = this.params;
    const lam = p.lambda * 1e-6;
    const L = p.L * 1000;
    const firstMin = (lam * L) / p.a;
    const angle = Math.atan(firstMin / L);
    return { lam, L, firstMin, angle };
  }

  I(y) {
    const c = this.c;
    const p = this.params;
    const beta = (Math.PI * p.a * y) / (c.lam * c.L);
    return sinc(beta) ** 2;
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;
    const gap = Math.min(0.34, Math.max(0.035, 0.03 + p.a * 0.3));
    this.b1.scale.z = 1.02 - gap / 2;
    this.b2.scale.z = 1.02 - gap / 2;
    this.b1.position.set(0, BEAM_Y, -(gap / 2 + (1.02 - gap / 2) / 2));
    this.b2.position.set(0, BEAM_Y, (gap / 2 + (1.02 - gap / 2) / 2));

    const screenX = 0.85 + p.L * 0.72;
    this.scr.group.position.x = screenX;
    this.lblScreen.position.set(screenX, 2.25, 0);
    const col = wavelengthToHex(p.lambda);
    for (const f of this.fanLines) {
      const z1 = -1.25 + (f.k / 6) * 2.5;
      const arr = f.geo.attributes.position.array;
      arr[0] = 0.03; arr[1] = BEAM_Y; arr[2] = 0;
      arr[3] = screenX; arr[4] = BEAM_Y; arr[5] = z1;
      f.geo.attributes.position.needsUpdate = true;
      f.geo.computeBoundingSphere();
      f.line.material.color.setHex(col);
    }
    this.inBeam.setColor(col);
    this.lblBarrier.position.set(0, 1.85, 0);
    this.drawScreen();
  }

  drawScreen() {
    if (!this.scr) return;
    const { ctx } = this.scr;
    const p = this.params;
    const c = this.c;
    const [r, g, b] = wavelengthToRGB(p.lambda);
    const col = [r * 255, g * 255, b * 255];
    ctx.fillStyle = "#02050a";
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    const stops = 360;
    for (let i = 0; i <= stops; i++) {
      const u = i / stops;
      const y = (u - 0.5) * SCREEN_MM;
      const I = this.I(y);
      const k = Math.min(1, I);
      grad.addColorStop(u, `rgb(${(4 + col[0] * k) | 0},${(7 + col[1] * k) | 0},${(11 + col[2] * k) | 0})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.78);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.6)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(120,180,200,0.18)";
    ctx.beginPath(); ctx.moveTo(W / 2, 10); ctx.lineTo(W / 2, H - 10); ctx.stroke();
    ctx.fillStyle = "rgba(200,230,245,0.75)";
    ctx.font = "500 14px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`a = ${p.a.toFixed(2)} mm`, 16, H - 14);
    ctx.textAlign = "right";
    ctx.fillText(`y₁ = ${c.firstMin.toFixed(2)} mm`, W - 16, H - 14);
    this.scr.texture.needsUpdate = true;
  }

  controls() {
    return [
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { key: "a", label: "Slit width a", sub: "narrower slit → wider spread", min: 0.02, max: 1.0, step: 0.01, unit: "mm", digits: 2 },
      { key: "L", label: "Screen distance L", min: 0.2, max: 5.0, step: 0.05, unit: "m", digits: 2 },
    ];
  }

  onParam() { this.refresh(); }
  update() {}

  readouts() {
    const c = this.c;
    const nMin = Math.max(0, Math.floor(SCREEN_MM / 2 / c.firstMin));
    return [
      { k: "First minimum y₁", v: fmt(c.firstMin, 2), unit: "mm", tone: "hot" },
      { k: "Central width 2y₁", v: fmt(2 * c.firstMin, 2), unit: "mm" },
      { k: "Angular half-width", v: fmt(c.angle * 1000, 2), unit: "mrad" },
      { k: "Minima per side", v: String(nMin), unit: "visible", tone: "cool" },
    ];
  }

  plot() {
    const pts = [];
    for (let i = 0; i <= 320; i++) {
      const y = (i / 320 - 0.5) * SCREEN_MM;
      pts.push([y, this.I(y)]);
    }
    return {
      title: "Single-slit intensity profile",
      badge: "LIVE",
      xLabel: "position (mm)",
      yLabel: "I / I₀",
      xRange: [-SCREEN_MM / 2, SCREEN_MM / 2],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#ffb454", width: 1.7 }],
      caption: "The central maximum contains about 84 % of the transmitted power; the side lobes fall off as 1/y².",
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(1),
    };
  }

  insight() {
    const c = this.c;
    return `The slit width is <b>${this.params.a.toFixed(3)} mm</b>. The first dark fringe appears at <b>y₁ = λL/a = ${c.firstMin.toFixed(2)} mm</b>.
      Narrowing the slit pushes the pattern wider; widening it squeezes the light into a narrow central peak, approaching geometrical optics.`;
  }

  theory() {
    return String.raw`
      <h3>Huygens' principle</h3>
      <p>Every point across the slit acts as a source of a spherical wavelet. On the screen, the contributions from different parts of the slit arrive with different phases. Summing them gives the Fraunhofer diffraction pattern</p>
      <div class="eq">$$I(\theta)=I_0\left[\frac{\sin\beta}{\beta}\right]^2,\qquad \beta=\frac{\pi a\sin\theta}{\lambda}$$</div>
      <p>For a screen at distance $L\gg a^2/\lambda$, $\sin\theta\approx y/L$, so</p>
      <div class="eq">$$\beta=\frac{\pi a y}{\lambda L}$$</div>
      <p>Minima occur when $\beta=m\pi$:</p>
      <div class="eq">$$a\sin\theta=m\lambda,\qquad y_m=m\frac{\lambda L}{a}$$</div>
      <p>The central maximum is twice as wide as the side lobes and contains roughly 84 % of the power.</p>

      <h3>The diffraction limit</h3>
      <p>The angular half-width of the central maximum is $\theta\approx\lambda/a$. Optics cannot focus a wave to a spot smaller than about $\lambda/(2\,\mathrm{NA})$. This is not a manufacturing limitation — it is a property of waves, and it is why microscopes and photolithography tools use shorter wavelengths and larger apertures.</p>

      <div class="callout"><span class="ico">◈</span><span>For a circular aperture the pattern is an Airy disk, with the first minimum at $\theta=1.22\lambda/D$. The 1.22 factor comes from the circular geometry; the physics is the same as here.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> halve the slit width and watch the central maximum double in width. Then change the wavelength and note that the pattern scales linearly with λ.</span></div>
    `;
  }
}
