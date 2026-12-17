// ============================================================
//  Mach–Zehnder interferometer
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, wavelengthToRGB, wavelengthToHex } from "../physics.js";

const W = 512, H = 454;

export default class MachZehnder {
  static meta = {
    id: "machzehnder",
    title: "Mach–Zehnder Interferometer",
    category: "INTERFERENCE",
    group: "Interference & coherence",
    icon: "◇",
    tag: "phase · refractometry",
    blurb:
      "Two separate paths, recombined at a second beam splitter. Put a sample in one arm and count the fringe shift to measure its refractive index.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { t: 10, n: 1.50, imbalance: 0, lambda: 632.8, scan: false };
    this.time = 0;
    this.scanPhase = 0;
    this.cameras = {
      perspective: { pos: [8.2, 6.4, 8.6], target: [0, 0.95, 1.1] },
      top: { pos: [0.001, 12.0, 0.001], target: [0, 0.5, 0.8] },
      side: { pos: [0.4, 3.4, 10.6], target: [0, 0.95, 1.0] },
      focus: { pos: [5.0, 2.8, 6.6], target: [3.0, 0.95, 2.4] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;

    this.laser = lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, wavelength: p.lambda, label: "Laser" });
    this.bs1 = lab.beamsplitter({ x: -1.5, z: 0, rot: -Math.PI / 4, label: "BS1" });
    this.bs2 = lab.beamsplitter({ x: 1.5, z: 2.4, rot: -Math.PI / 4, label: "BS2" });
    this.m1 = lab.mirror({ x: 1.5, z: 0, rot: -Math.PI / 4, radius: 0.32, label: "M1" });
    this.m2 = lab.mirror({ x: -1.5, z: 2.4, rot: Math.PI / 4, radius: 0.32, label: "M2" });

    this.scr = lab.screen({ x: 3.3, z: 2.4, rot: -Math.PI / 4, w: 1.28, h: 1.12, label: "Interference screen" });

    // sample cell
    this.sampleGroup = new THREE.Group();
    this.sampleGroup.position.set(-1.5, BEAM_Y, 1.1);
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.12),
      new THREE.MeshStandardMaterial({
        color: 0xbdf3ff, metalness: 0.1, roughness: 0.05, transparent: true,
        opacity: 0.26, emissive: 0x0d3340, emissiveIntensity: 0.7, depthWrite: false,
      })
    );
    this.sampleMesh = glass;
    this.sampleGroup.add(glass);
    const holderMat = new THREE.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.8, roughness: 0.38 });
    const holder = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.5), holderMat);
    holder.position.y = -0.32;
    this.sampleGroup.add(holder);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, BEAM_Y - 0.4, 8), holderMat);
    post.position.y = -(BEAM_Y + 0.3) / 2 + 0.12;
    this.sampleGroup.add(post);
    lab.add(this.sampleGroup);
    lab.label("Sample cell", [-1.5, 1.72, 1.1]);

    const C = wavelengthToHex(p.lambda);
    this.beams = {
      in: lab.beam([[-3.24, BEAM_Y, 0], [-1.5, BEAM_Y, 0]], { color: C, radius: 0.022 }),
      a1: lab.beam([[-1.5, BEAM_Y, 0], [1.5, BEAM_Y, 0]], { color: C, radius: 0.022 }),
      a2: lab.beam([[1.5, BEAM_Y, 0], [1.5, BEAM_Y, 2.4]], { color: C, radius: 0.022 }),
      b1: lab.beam([[-1.5, BEAM_Y, 0], [-1.5, BEAM_Y, 2.4]], { color: C, radius: 0.022 }),
      b2: lab.beam([[-1.5, BEAM_Y, 2.4], [1.5, BEAM_Y, 2.4]], { color: C, radius: 0.022 }),
      out: lab.beam([[1.5, BEAM_Y, 2.4], [3.25, BEAM_Y, 2.4]], { color: C, radius: 0.026 }),
    };

    this.refresh();
  }

  calc() {
    const p = this.params;
    const tEff = p.t + (p.scan ? this.scanPhase : 0); // mm
    const opd = (p.n - 1) * tEff + p.imbalance;        // mm
    const phi = (2 * Math.PI * opd * 1e-3) / (p.lambda * 1e-9);
    const I = Math.cos(phi / 2) ** 2;
    return { tEff, opd, phi, I };
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;

    const thick = 0.06 + c.tEff * 0.012;
    if (this.sampleMesh) this.sampleMesh.scale.z = thick / 0.12;

    const col = wavelengthToHex(p.lambda);
    for (const b of Object.values(this.beams)) b.setColor(col);
    this.drawScreen(c);

    // relative arm intensities: one arm carries the sample
    const vis = 0.92;
    this.beams.out.setIntensity(0.35 + 0.8 * (0.5 + 0.5 * c.I * 2 - 0.5) * vis + 0.2);
  }

  drawScreen(c) {
    if (!this.scr) return;
    const { ctx } = this.scr;
    const p = this.params;
    const phase = c.phi;
    const nAcross = 14;
    const [r, g, b] = wavelengthToRGB(p.lambda);
    const col = [r * 255, g * 255, b * 255];
    ctx.fillStyle = "#03060a";
    ctx.fillRect(0, 0, W, H);
    const grad = ctx.createLinearGradient(0, 0, W, 0);
    const stops = 180;
    for (let i = 0; i <= stops; i++) {
      const u = i / stops;
      const I = 0.5 * (1 + Math.cos(phase + 2 * Math.PI * u * nAcross));
      const env = 0.72 + 0.28 * Math.sin(Math.PI * u);
      const k = I * env;
      grad.addColorStop(u, `rgb(${(5 + col[0] * k) | 0},${(9 + col[1] * k) | 0},${(14 + col[2] * k) | 0})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // vignette and reticle
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, W * 0.7);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.65)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(120,200,220,0.15)";
    ctx.beginPath(); ctx.moveTo(W / 2, 12); ctx.lineTo(W / 2, H - 12); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, H / 2); ctx.lineTo(W - 12, H / 2); ctx.stroke();

    ctx.fillStyle = "rgba(190,225,240,0.75)";
    ctx.font = "500 15px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`φ = ${(c.phi / (2 * Math.PI)).toFixed(2)} λ`, 18, H - 16);
    ctx.textAlign = "right";
    ctx.fillText(`I = ${(c.I * 100).toFixed(0)}%`, W - 18, H - 16);

    this.scr.texture.needsUpdate = true;
  }

  controls() {
    return [
      { key: "t", label: "Sample thickness t", min: 0.1, max: 30, step: 0.1, unit: "mm", digits: 1 },
      { key: "n", label: "Sample refractive index n", min: 1.0, max: 2.0, step: 0.001, digits: 3 },
      { key: "imbalance", label: "Arm-path imbalance", sub: "sub-wavelength path offset", min: -0.02, max: 0.02, step: 0.0005, unit: "mm", digits: 4 },
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { type: "toggle", key: "scan", label: "Scan the sample", sub: "Sweep the thickness by ±1.6 µm" },
    ];
  }

  onParam(key, v) {
    if (key === "lambda") {
      const col = wavelengthToHex(v);
      for (const b of Object.values(this.beams)) b.setColor(col);
    }
    this.refresh();
  }

  update(dt) {
    this.time += dt;
    if (this.params.scan) {
      this.scanPhase = 0.0016 * Math.sin(this.time * 1.2);
      this.refresh();
    }
  }

  readouts() {
    const c = this.c;
    return [
      { k: "Optical path diff.", v: fmt(c.opd, 3), unit: "mm" },
      { k: "Phase shift", v: fmt(c.phi / (2 * Math.PI), 2), unit: "λ", tone: "hot" },
      { k: "Fringe shift", v: fmt(Math.abs(c.opd) / (this.params.lambda / 1e6), 0), unit: "fringes" },
      { k: "Output intensity", v: fmt(c.I * 100, 1), unit: "%", tone: "cool" },
    ];
  }

  plot() {
    const p = this.params;
    const c = this.c;
    const span = 0.002; // mm
    const pts = [];
    for (let i = 0; i <= 300; i++) {
      const t = c.tEff - span + (i / 300) * 2 * span;
      const opd = (p.n - 1) * t + p.imbalance;
      const phi = (2 * Math.PI * opd * 1e-3) / (p.lambda * 1e-9);
      pts.push([t, Math.cos(phi / 2) ** 2]);
    }
    return {
      title: "Transmission vs sample thickness",
      badge: "LIVE",
      xLabel: "t (mm)",
      yLabel: "I / I₀",
      xRange: [c.tEff - span, c.tEff + span],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#5de7c7", width: 1.7 }],
      marker: { x: c.tEff, y: c.I, color: "#ffffff" },
      caption: "A zoom of ±2 µm around the current thickness. Each full period is λ/[2(n−1)] of sample thickness — a few hundred nanometres.",
      fmtX: (v) => (v * 1000).toFixed(1),
      fmtY: (v) => v.toFixed(2),
    };
  }

  insight() {
    const p = this.params;
    const c = this.c;
    const perFringe = p.lambda / 1000 / (2 * (p.n - 1)); // µm
    return `The sample adds <b>${((p.n - 1) * c.tEff).toFixed(3)} mm</b> of optical path.
      One full fringe corresponds to only <b>${perFringe.toFixed(3)} µm</b> of thickness change at this index.
      ${p.scan ? "The sample is scanning; watch the stripes sweep across the screen." : "Enable “Scan sample” to sweep the fringes."}`;
  }

  theory() {
    return String.raw`
      <h3>Two independent paths</h3>
      <p>A Mach–Zehnder interferometer splits the beam once, sends the two halves along separate paths, and recombines them at a second beam splitter. Unlike a Michelson, light passes through each arm only once. That makes it ideal for putting a sample in one arm without disturbing the other.</p>
      <p>If the two paths are identical, the output intensity is</p>
      <div class="eq">$$I=\frac{I_0}{2}\left[1+\cos\varphi\right]=I_0\cos^2\!\left(\frac{\varphi}{2}\right)$$</div>
      <p>where the phase difference is</p>
      <div class="eq">$$\varphi=\frac{2\pi}{\lambda}\left[(n-1)t+\Delta L\right]$$</div>
      <p>Here $t$ is the sample thickness, $n$ its refractive index and $\Delta L$ any path imbalance.</p>

      <h3>Counting fringes</h3>
      <p>If the sample thickness changes by $\delta t$, the number of fringes that pass a fixed point is</p>
      <div class="eq">$$N=\frac{(n-1)\,\delta t}{\lambda}$$</div>
      <p>This is the basis of interferometric refractometry: measure $N$, know $t$, and you have $n$ to a precision limited by fringe counting. For a 10 mm sample and 632.8 nm light, one fringe corresponds to only about 0.6 µm of thickness.</p>

      <h3>Visibility</h3>
      <p>With equal arm intensities and perfect coherence, $V=1$ and the dark fringes go to zero. Any imbalance in intensity or polarization, or a path difference beyond $L_c$, reduces the contrast. The fringe pattern is then</p>
      <div class="eq">$$I=\frac{I_0}{2}\left[1+V\cos\varphi\right]$$</div>

      <div class="callout"><span class="ico">◈</span><span>Mach–Zehnder interferometers are used for measuring air density, plasma electron density, optofluidic sensors and integrated photonic modulators. The same geometry, with a phase modulator in one arm, becomes an electro-optic switch.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set n = 1.50 and t = 10 mm. Then enable scanning and count how many fringes pass as the thickness sweeps by 1.6 µm. Compare with the prediction N = (n−1)δt/λ.</span></div>
    `;
  }
}
