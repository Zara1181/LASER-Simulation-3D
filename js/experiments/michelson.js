// ============================================================
//  Michelson interferometer
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, wavelengthToRGB, wavelengthToHex } from "../physics.js";
import { clearScreen, makeCanvas } from "../lab.js";

const W = 512, H = 438;

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export default class Michelson {
  static meta = {
    id: "michelson",
    title: "Michelson Interferometer",
    category: "INTERFERENCE",
    group: "Interference & coherence",
    icon: "◫",
    tag: "coherence · fringes",
    blurb:
      "One beam, two arms, one recombined wavefront. Move a mirror by half a wavelength and the whole fringe pattern shifts by exactly one period.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      d: 0.8,          // µm
      lambda: 632.8,   // nm
      coherence: 40,   // µm
      density: 4,      // fringes / mm
      scan: false,
    };
    this.scanPhase = 0;
    this.time = 0;
    this.m1 = null;
    this.scr = null;
    this.beams = {};
    this.effD = this.params.d;
    this.cameras = {
      perspective: { pos: [7.4, 6.2, 7.8], target: [0, 0.95, -0.2] },
      top: { pos: [0.001, 11.5, 0.001], target: [0, 0.6, -0.2] },
      side: { pos: [0.4, 3.4, 10.2], target: [0, 0.95, 0] },
      focus: { pos: [2.2, 2.6, -6.2], target: [0, 0.95, -2.1] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;

    this.laser = lab.laser({ x: -3.6, z: 0, rot: Math.PI / 2, color: wavelengthToHex(p.lambda), wavelength: p.lambda, label: "He–Ne laser" });
    this.bs = lab.beamsplitter({ x: 0, z: 0, rot: -Math.PI / 4, label: "50 : 50 beam splitter" });
    this.m1 = lab.mirror({ x: 2.2, z: 0, rot: -Math.PI / 2, label: "M1 · movable" });
    this.m2 = lab.mirror({ x: 0, z: 2.2, rot: Math.PI, label: "M2 · fixed" });
    this.scr = lab.screen({ x: 0, z: -2.42, rot: 0, w: 1.3, h: 1.1, label: "Fringe observation screen" });

    // translation stage under M1
    const stageMat = new THREE.MeshStandardMaterial({ color: 0x18242f, metalness: 0.8, roughness: 0.4 });
    const stage = new THREE.Group();
    stage.position.set(2.2, 0.02, 0);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 0.64), stageMat);
    stage.add(plate);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.035, 0.08), stageMat);
      rail.position.set(0, 0.02, s * 0.2);
      stage.add(rail);
    }
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 20),
      new THREE.MeshStandardMaterial({ color: 0x2e3d4e, metalness: 0.9, roughness: 0.25 }));
    knob.rotation.z = Math.PI / 2;
    knob.position.set(0.42, 0.06, 0);
    stage.add(knob);
    lab.add(stage);
    this.stage = stage;
    this.knob = knob;

    // beams
    const C = wavelengthToHex(p.lambda);
    this.beams.in = lab.beam([[-3.42, BEAM_Y, 0], [0, BEAM_Y, 0]], { color: C, radius: 0.023 });
    this.beams.arm1 = lab.beam([[0, BEAM_Y, 0], [2.2, BEAM_Y, 0]], { color: C, radius: 0.023 });
    this.beams.arm2 = lab.beam([[0, BEAM_Y, 0], [0, BEAM_Y, 2.2]], { color: C, radius: 0.023 });
    this.beams.out = lab.beam([[0, BEAM_Y, 0], [0, BEAM_Y, -2.4]], { color: C, radius: 0.026 });

    // add fringes
    this.drawFringes();
    this.refresh();
  }

  controls() {
    return [
      { key: "d", label: "Mirror displacement Δd", sub: "M1 translation stage", min: 0, max: 5, step: 0.01, unit: "µm", digits: 2 },
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { key: "coherence", label: "Coherence length Lc", sub: "Shortened on purpose so visibility falls off", min: 2, max: 500, step: 1, unit: "µm", digits: 0 },
      { key: "density", label: "Fringe density", sub: "Mirror tilt on the screen", min: 0.5, max: 12, step: 0.1, unit: "/mm", digits: 1 },
      { type: "toggle", key: "scan", label: "Scan the mirror", sub: "Sweep Δd continuously" },
    ];
  }

  onParam(key, v) {
    if (key === "lambda") {
      const c = wavelengthToHex(v);
      for (const b of Object.values(this.beams)) b.setColor(c);
      this.laser.userData.wavelength = v;
    }
    if (key === "coherence" || key === "density") this.drawFringes();
  }

  drawFringes() {
    if (!this.scr) return;
    const p = this.params;
    const dEff = this.effD;
    const phi = (2 * Math.PI * (2 * dEff * 1e-6)) / (p.lambda * 1e-9);
    const V = Math.exp(-Math.abs(2 * dEff) / p.coherence);
    const nAcross = p.density * 8; // screen is 8 mm wide
    const [lr, lg, lb] = wavelengthToRGB(p.lambda);
    const col = [lr * 255, lg * 255, lb * 255];
    const ctx = this.scr.ctx;
    ctx.fillStyle = "#03060a";
    ctx.fillRect(0, 0, W, H);

    const g = ctx.createLinearGradient(0, 0, W, 0);
    const stops = 180;
    for (let i = 0; i <= stops; i++) {
      const u = i / stops;
      const I = 0.5 * (1 + V * Math.cos(phi + 2 * Math.PI * u * nAcross));
      const env = Math.exp(-Math.pow((u - 0.5) / 0.46, 2));
      const k = Math.min(1, I * 0.94 * env);
      const c = mix([5, 10, 16], col, k);
      g.addColorStop(u, `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // vignette
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.72)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    // reticle
    ctx.strokeStyle = "rgba(120,200,220,0.16)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2, 12); ctx.lineTo(W / 2, H - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, H / 2); ctx.lineTo(W - 12, H / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 26, 0, Math.PI * 2); ctx.stroke();

    ctx.fillStyle = "rgba(180,220,235,0.4)";
    ctx.font = "500 15px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`Δ = ${(2 * dEff).toFixed(2)} µm`, 18, H - 16);
    ctx.textAlign = "right";
    ctx.fillText(`V = ${(V * 100).toFixed(0)}%`, W - 18, H - 16);

    this.scr.texture.needsUpdate = true;
  }

  refresh() {
    const p = this.params;
    this.effD = p.d + (p.scan ? this.scanPhase : 0);
    const dEff = this.effD;
    const phi = (2 * Math.PI * (2 * dEff * 1e-6)) / (p.lambda * 1e-9);
    const V = Math.exp(-Math.abs(2 * dEff) / p.coherence);
    this.phi = phi;
    this.V = V;

    // move mirror + stage (exaggerated for visibility)
    const dx = -dEff * 0.022;
    if (this.m1) this.m1.position.x = 2.2 + dx;
    if (this.stage) this.stage.position.x = 2.2 + dx;
    if (this.knob) this.knob.rotation.x = (dEff / (p.lambda * 1e-3 / 2)) * Math.PI * 2;

    const C = wavelengthToHex(p.lambda);
    if (this.beams.arm1) {
      this.beams.arm1.setPath([[0, BEAM_Y, 0], [2.2 + dx, BEAM_Y, 0]]);
      this.beams.arm1.setColor(C);
      this.beams.arm2?.setColor(C);
      this.beams.in?.setColor(C);
      this.beams.out?.setColor(C);
    }
    this.drawFringes();
  }

  update(dt) {
    this.time += dt;
    if (this.params.scan) {
      this.scanPhase = 1.6 + 1.6 * Math.sin(this.time * 1.4);
      this.refresh();
    }
  }

  readouts() {
    const p = this.params;
    const I = 0.5 * (1 + this.V * Math.cos(this.phi));
    return [
      { k: "Round-trip path Δ", v: fmt(2 * this.effD, 2), unit: "µm" },
      { k: "Fringe order", v: fmt((2 * this.effD) / (p.lambda / 1000), 2), unit: "fringes", tone: "hot" },
      { k: "Visibility", v: fmt(this.V * 100, 0), unit: "%", tone: this.V > 0.5 ? "cool" : "warn" },
      { k: "Centre intensity", v: fmt(I * 100, 0), unit: "%" },
    ];
  }

  plot() {
    const p = this.params;
    const pts = [];
    const max = 5;
    for (let i = 0; i <= 400; i++) {
      const d = (i / 400) * max;
      const V = Math.exp(-Math.abs(2 * d) / p.coherence);
      const I = 0.5 * (1 + V * Math.cos((2 * Math.PI * (2 * d * 1e-6)) / (p.lambda * 1e-9)));
      pts.push([d, I]);
    }
    const I = 0.5 * (1 + this.V * Math.cos(this.phi));
    return {
      title: "Detector intensity vs mirror displacement",
      badge: "LIVE",
      xLabel: "Δd (µm)",
      yLabel: "I / I₀",
      xRange: [0, max],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#ff5d7a", width: 1.7 }],
      marker: { x: this.effD, y: I, color: "#ffffff" },
      caption: "Every λ/2 of mirror travel walks the pattern through one complete fringe. Visibility decays as the arm difference approaches the coherence length.",
      fmtX: (v) => v.toFixed(1),
      fmtY: (v) => v.toFixed(2),
    };
  }

  insight() {
    const p = this.params;
    const half = p.lambda / 2000;
    return `One full fringe = <b>λ/2 = ${half.toFixed(3)} µm</b> of mirror movement (a round trip changes the path by 2Δd).
      Current phase difference: <b>${(this.phi / (2 * Math.PI)).toFixed(2)} λ</b>.
      ${this.V < 0.3 ? "The arms are now further apart than the coherence length, so the fringes are washing out." : "Fringe contrast is high — the two arms are still mutually coherent."}`;
  }

  theory() {
    return String.raw`
      <h3>What is happening</h3>
      <p>A beam splitter divides one laser beam into two. Each beam travels down an arm, reflects from a mirror, and returns to the splitter. The two returning waves overlap and interfere on the screen. The only thing that differs between them is the optical path length.</p>
      <p>For a Michelson with a round trip in each arm, the path difference is</p>
      <div class="eq">$$\Delta = 2\,(d_2-d_1)$$</div>
      <p>The phase difference is $\varphi = 2\pi\Delta/\lambda$, so the recombined intensity for equal arm powers is</p>
      <div class="eq">$$I(\Delta)=\frac{I_0}{2}\left[1+V\cos\!\left(\frac{2\pi\Delta}{\lambda}\right)\right]$$</div>
      <p>where $V$ is the fringe visibility. With a source of coherence length $L_c$,</p>
      <div class="eq">$$V=\exp\!\left(-\frac{|\Delta|}{L_c}\right)$$</div>
      <p>Moving the mirror by $\lambda/2$ changes $\Delta$ by $\lambda$ and shifts the pattern by one complete fringe. For the red He–Ne line (632.8 nm) that is only <strong>316.4 nm</strong> — a distance you can measure with a micrometer but never see by eye.</p>

      <h3>Why the fringes are stripes</h3>
      <p>If the two mirrors are perfectly parallel, the whole screen has one intensity. Real mirrors have a tiny tilt $\alpha$, so the path difference varies linearly across the screen:</p>
      <div class="eq">$$\Delta(x)=\Delta_0+2\alpha x$$</div>
      <p>The result is a set of straight fringes with spacing</p>
      <div class="eq">$$\Lambda=\frac{\lambda}{2\alpha}$$</div>
      <p>Increasing the fringe density on the screen is exactly what tilting one mirror does.</p>

      <h3>Coherence</h3>
      <p>A real laser is not a perfect sine wave. Its finite bandwidth $\Delta\nu$ gives a coherence time $\tau_c\approx1/\Delta\nu$ and a coherence length</p>
      <div class="eq">$$L_c=c\,\tau_c\approx\frac{\lambda^2}{\Delta\lambda}$$</div>
      <p>The coherence slider is deliberately shortened (a few tens of micrometres) so you can watch the fringes lose contrast within the range of the translation stage. A stabilised He–Ne laser really has $L_c$ of tens of centimetres.</p>

      <div class="callout"><span class="ico">◈</span><span>This geometry is the ancestor of gravitational-wave interferometers. LIGO uses 4 km arms and measures a mirror motion thousands of times smaller than a proton.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set Δd = 0.316 µm. The pattern should return to where it started. Then reduce the coherence length below 2 µm and watch the visibility collapse.</span></div>
    `;
  }
}
