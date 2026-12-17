// ============================================================
//  Young's double slit
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, sinc, wavelengthToRGB, wavelengthToHex } from "../physics.js";

const W = 512, H = 380;
const SCREEN_MM = 24;

export default class DoubleSlit {
  static meta = {
    id: "doubleslit",
    title: "Young's Double Slit",
    category: "DIFFRACTION",
    group: "Diffraction & gratings",
    icon: "∥",
    tag: "two-source interference",
    blurb:
      "Let one beam pass through two narrow slits and the screen fills with fringes. Fringe spacing is the most direct measurement of wavelength you can make with a ruler.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { lambda: 632.8, d: 0.25, a: 0.08, L: 2.0 };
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
    this.blocks = [];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), bmat);
      this.blocks.push(m);
      this.barrier.add(m);
    }
    this.blocks.forEach((b) => { b.position.x = 0; });
    lab.add(this.barrier);
    this.lblBarrier = lab.label("Double slit", [0, 1.85, 0]);

    // fan rays
    this.fanLines = [];
    for (let s = 0; s < 2; s++) {
      for (let k = 0; k < 5; k++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
        const line = new THREE.Line(g, new THREE.LineBasicMaterial({
          color: wavelengthToHex(p.lambda), transparent: true, opacity: 0.18,
          blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
        }));
        line.frustumCulled = false;
        lab.add(line);
        this.fanLines.push({ line, geo: g, slit: s, ray: k });
      }
    }

    this.scr = lab.screen({ x: 2.4, z: 0, rot: -Math.PI / 2 + 0.6, w: 2.6, h: 1.55, label: null });
    this.lblScreen = lab.label("Observation screen", [2.4, 2.3, 0]);

    this.inBeam = lab.beam([[-3.42, BEAM_Y, 0], [-0.05, BEAM_Y, 0]], { color: wavelengthToHex(p.lambda), radius: 0.045, speed: 2.8 });
    this.refresh();
  }

  calc() {
    const p = this.params;
    const lam = p.lambda * 1e-6; // mm
    const L = p.L * 1000;        // mm
    const spacing = (lam * L) / p.d; // mm
    const envelope = (lam * L) / p.a; // first single-slit minimum (mm)
    return { lam, L, spacing, envelope };
  }

  I(zmm) {
    const c = this.c;
    const p = this.params;
    const x = zmm;
    const beta = (Math.PI * p.a * x) / (c.lam * c.L);
    const delta = (Math.PI * p.d * x) / (c.lam * c.L);
    return sinc(beta) ** 2 * Math.cos(delta) ** 2;
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;

    const sep = Math.min(0.92, Math.max(0.14, 0.08 + p.d * 0.55));
    const gap = Math.min(0.16, Math.max(0.03, 0.03 + p.a * 0.3));
    const halfW = 1.0;
    const leftEnd = -(sep / 2 + gap / 2);
    const rightStart = sep / 2 + gap / 2;

    this._setBlock(0, -(halfW + leftEnd) / 2, halfW - (sep / 2 + gap / 2));
    this._setBlock(1, 0, Math.max(0.02, sep - gap));
    this._setBlock(2, (halfW + rightStart) / 2, halfW - (sep / 2 + gap / 2));

    const screenX = 0.85 + p.L * 0.72;
    this.screenX = screenX;
    this.scr.group.position.x = screenX;
    this.lblScreen.position.set(screenX, 2.25, 0);

    const col = wavelengthToHex(p.lambda);
    for (const f of this.fanLines) {
      const z0 = (f.slit === 0 ? -1 : 1) * sep / 2;
      const z1 = -1.15 + (f.ray / 4) * 2.3;
      const arr = f.geo.attributes.position.array;
      arr[0] = 0.03; arr[1] = BEAM_Y; arr[2] = z0;
      arr[3] = screenX; arr[4] = BEAM_Y; arr[5] = z1;
      f.geo.attributes.position.needsUpdate = true;
      f.geo.computeBoundingSphere();
      f.line.material.color.setHex(col);
    }
    this.inBeam.setColor(col);
    this.inBeam.setPath([[-3.42, BEAM_Y, 0], [-0.05, BEAM_Y, 0]]);
    this.lblBarrier.position.set(0, 1.85, sep / 2 + 0.4);

    this.drawScreen();
  }

  _setBlock(i, z, width) {
    const b = this.blocks[i];
    b.scale.set(0.05, 1.02, Math.max(0.01, width));
    b.position.set(0, BEAM_Y, z);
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
    const stops = 340;
    for (let i = 0; i <= stops; i++) {
      const u = i / stops;
      const zmm = (u - 0.5) * SCREEN_MM;
      const I = this.I(zmm);
      const k = Math.min(1, I * 1.05);
      grad.addColorStop(u, `rgb(${(4 + col[0] * k) | 0},${(7 + col[1] * k) | 0},${(11 + col[2] * k) | 0})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.75);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(120,180,200,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2, 10); ctx.lineTo(W / 2, H - 10); ctx.stroke();
    ctx.fillStyle = "rgba(200,230,245,0.75)";
    ctx.font = "500 14px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`Δy = ${c.spacing.toFixed(2)} mm`, 16, H - 14);
    ctx.textAlign = "right";
    ctx.fillText(`d = ${p.d.toFixed(2)} mm`, W - 16, H - 14);
    this.scr.texture.needsUpdate = true;
  }

  controls() {
    return [
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { key: "d", label: "Slit separation d", min: 0.05, max: 1.0, step: 0.01, unit: "mm", digits: 2 },
      { key: "a", label: "Slit width a", sub: "sets the diffraction envelope", min: 0.01, max: 0.3, step: 0.005, unit: "mm", digits: 3 },
      { key: "L", label: "Screen distance L", min: 0.2, max: 5.0, step: 0.05, unit: "m", digits: 2 },
    ];
  }

  onParam(key, v) {
    this.refresh();
  }

  update() {}

  readouts() {
    const c = this.c;
    const p = this.params;
    const nFringes = Math.max(0, Math.floor(SCREEN_MM / c.spacing));
    return [
      { k: "Fringe spacing", v: fmt(c.spacing, 2), unit: "mm", tone: "hot" },
      { k: "Silt separation d", v: fmt(p.d, 2), unit: "mm" },
      { k: "Envelope half-width", v: fmt(c.envelope, 1), unit: "mm" },
      { k: "Fringes visible", v: String(nFringes), unit: "across 24 mm", tone: "cool" },
    ];
  }

  plot() {
    const c = this.c;
    const pts = [];
    for (let i = 0; i <= 320; i++) {
      const z = (i / 320 - 0.5) * SCREEN_MM;
      pts.push([z, Math.min(1, this.I(z))]);
    }
    return {
      title: "Intensity across the screen",
      badge: "LIVE",
      xLabel: "position (mm)",
      yLabel: "I / I₀",
      xRange: [-SCREEN_MM / 2, SCREEN_MM / 2],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#ff6b86", width: 1.6 }],
      caption: "The fast oscillation is the two-slit interference; the broad envelope is the diffraction pattern of each individual slit. Fringes live inside the envelope.",
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(1),
    };
  }

  insight() {
    const c = this.c;
    return `Fringe spacing is <b>Δy = λL/d = ${c.spacing.toFixed(2)} mm</b>. Halving the slit separation doubles the spacing, while narrowing each slit widens the diffraction envelope.
      At this distance, the first single-slit minimum is <b>${c.envelope.toFixed(1)} mm</b> from the centre.`;
  }

  theory() {
    return String.raw`
      <h3>Two coherent sources</h3>
      <p>A plane wave hits two narrow slits separated by $d$. Each slit acts as a line source, and the two waves overlap on the screen a distance $L$ away. At a point $y$ on the screen, the path difference is approximately</p>
      <div class="eq">$$\Delta\approx\frac{d\,y}{L}$$</div>
      <p>Constructive interference occurs when $\Delta=m\lambda$, so the bright fringes are spaced by</p>
      <div class="eq">$$\Delta y=\frac{\lambda L}{d}$$</div>
      <p>and the intensity is</p>
      <div class="eq">$$I(y)=I_0\cos^2\!\left(\frac{\pi d y}{\lambda L}\right)$$</div>

      <h3>The single-slit envelope</h3>
      <p>Each slit has a finite width $a$, so it does not radiate uniformly. Its own diffraction pattern modulates the fringes:</p>
      <div class="eq">$$I(y)=I_0\left[\frac{\sin\beta}{\beta}\right]^2\cos^2\!\left(\frac{\pi d y}{\lambda L}\right),\qquad \beta=\frac{\pi a y}{\lambda L}$$</div>
      <p>The first zero of the envelope is at $y=\lambda L/a$. If $a$ is large enough, the envelope becomes narrower than one fringe spacing and the fringes disappear — the light no longer “sees” two separate sources.</p>

      <h3>Coherence requirement</h3>
      <p>The two slits must be illuminated by the same wavefront. If the source is extended or the path difference exceeds the coherence length, the fringe visibility falls. This is why Young's experiment needs a well-collimated, narrow source.</p>

      <div class="callout"><span class="ico">◈</span><span>Young's experiment (1801) was the first clean demonstration of the wave nature of light. The same geometry is now used in atom interferometers, electron biprisms and matter-wave experiments.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> keep d fixed and increase the slit width a. Watch the envelope shrink and swallow the fringes. Then reduce d to 0.05 mm and see the fringe spacing grow across the whole screen.</span></div>
    `;
  }
}
