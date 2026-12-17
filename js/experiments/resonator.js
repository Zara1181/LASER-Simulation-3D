// ============================================================
//  Fabry–Pérot resonator / laser cavity
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { C, fmt, wavelengthToHex, wavelengthToRGB } from "../physics.js";

export default class Resonator {
  static meta = {
    id: "resonator",
    title: "Fabry–Pérot Laser Cavity",
    category: "RESONATORS",
    group: "Resonators & gain",
    icon: "▮▮",
    tag: "stability · modes",
    blurb:
      "Two curved mirrors, a gain medium and a standing wave. Only certain cavity geometries trap light — this is where laser modes are born.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      L: 0.5,
      R1: 1.0,
      R2: 1.0,
      lambda: 632.8,
      n: 1.0,
      gainBW: 1.5,
    };
    this.time = 0;
    this.cameras = {
      perspective: { pos: [7.2, 3.9, 5.4], target: [0, 0.95, 0] },
      top: { pos: [0.001, 10.5, 0.001], target: [0, 0.5, 0] },
      side: { pos: [9.4, 3.0, 0.4], target: [0, 0.95, 0] },
      focus: { pos: [3.6, 2.2, 3.2], target: [0, 0.95, 0] },
    };
  }

  build() {
    const lab = this.lab;
    this.m1 = lab.mirror({ x: 0, z: -0.61, rot: 0, radius: 0.34, curved: true, label: null });
    this.m2 = lab.mirror({ x: 0, z: 0.61, rot: Math.PI, radius: 0.34, curved: true, label: null });
    this.lbl1 = lab.label("M1 · R₁", [0, 1.55, -0.61]);
    this.lbl2 = lab.label("M2 · R₂", [0, 1.55, 0.61]);

    this.gain = lab.gainTube({ x: 0, z: 0, rot: 0, length: 1.6, radius: 0.12, color: 0xff4f76, label: "Gain medium" });

    this.beam = lab.beam([[-0.0, BEAM_Y, -0.61], [0, BEAM_Y, 0.61]], {
      color: 0xff3155, radius: 0.024, intensity: 0.8, speed: 2.6,
    });

    // standing-wave bars
    this.N = 42;
    this.bars = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.009, 0.009, 1, 6),
      new THREE.MeshBasicMaterial({ color: 0xff8a9e, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      this.N
    );
    this.bars.frustumCulled = false;
    lab.add(this.bars);
    this._m4 = new THREE.Matrix4();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this._p = new THREE.Vector3();

    this.refresh();
  }

  calc() {
    const p = this.params;
    const L = p.L;
    const g1 = 1 - L / p.R1;
    const g2 = 1 - L / p.R2;
    const g = g1 * g2;
    const stable = g > 0.0001 && g < 0.9999;
    const den = g1 + g2 - 2 * g1 * g2;
    let w0 = 0;
    if (stable && Math.abs(den) > 1e-9) {
      const lam = p.lambda * 1e-9;
      w0 = Math.sqrt(((lam * L) / Math.PI) * (Math.sqrt(g * (1 - g)) / Math.abs(den)));
    }
    const dnu = C / (2 * p.n * L);
    const modes = Math.max(1, Math.floor((p.gainBW * 1e9) / dnu) + 1);
    return { g1, g2, g, stable, w0, dnu, modes, L };
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.calcData = c;
    const half = 0.45 + p.L * 1.6;
    this.half = half;

    if (this.m1) this.m1.position.z = -half;
    if (this.m2) this.m2.position.z = half;
    if (this.lbl1) this.lbl1.position.z = -half;
    if (this.lbl2) this.lbl2.position.z = half;
    if (this.gain) this.gain.setLength(half * 1.72);
    if (this.beam) this.beam.setPath([[0, BEAM_Y, -half + 0.05], [0, BEAM_Y, half - 0.05]]);

    const col = wavelengthToHex(p.lambda);
    this.beam?.setColor(col);
    this.bars.material.color.setHex(col);

    const glow = c.stable ? 0.75 : 0.12;
    this.gain?.setGlow(glow);
    this.beam?.setIntensity(c.stable ? 0.9 : 0.15);

    // bar positions
    for (let i = 0; i < this.N; i++) {
      const z = -half + 0.12 + (i / (this.N - 1)) * (2 * half - 0.24);
      this._p.set(0, BEAM_Y, z);
      this._s.set(1, 0.001, 1);
      this._m4.compose(this._p, this._q.identity(), this._s);
      this.bars.setMatrixAt(i, this._m4);
    }
    this.bars.instanceMatrix.needsUpdate = true;
    this.bars.visible = c.stable;
  }

  controls() {
    return [
      { key: "L", label: "Cavity length L", min: 0.1, max: 1.6, step: 0.01, unit: "m", digits: 2 },
      { key: "R1", label: "Mirror radius R₁", min: 0.3, max: 4, step: 0.05, unit: "m", digits: 2 },
      { key: "R2", label: "Mirror radius R₂", min: 0.3, max: 4, step: 0.05, unit: "m", digits: 2 },
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { key: "gainBW", label: "Gain bandwidth", sub: "Doppler-broadened emission band", min: 0.2, max: 5, step: 0.1, unit: "GHz", digits: 1 },
      { key: "n", label: "Cavity index n", min: 1, max: 1.5, step: 0.01, digits: 3 },
    ];
  }

  onParam(key, v) {
    if (key === "lambda") this.bars.material.color.setHex(wavelengthToHex(v));
    this.refresh();
  }

  update(dt) {
    this.time += dt;
    const c = this.calcData || this.calc();
    if (!c.stable) return;
    const half = this.half;
    const ph = this.time * 3.4;
    const k = (2 * Math.PI) / 0.36;
    for (let i = 0; i < this.N; i++) {
      const z = -half + 0.12 + (i / (this.N - 1)) * (2 * half - 0.24);
      const env = Math.cos((Math.PI * z) / (2 * (half + 0.15)));
      const amp = 0.22 * Math.abs(Math.sin(k * z)) * Math.abs(Math.cos(ph)) * env + 0.002;
      this._p.set(0, BEAM_Y, z);
      this._s.set(1, amp, 1);
      this._m4.compose(this._p, this._q.identity(), this._s);
      this.bars.setMatrixAt(i, this._m4);
    }
    this.bars.instanceMatrix.needsUpdate = true;
  }

  readouts() {
    const c = this.calcData;
    return [
      { k: "Stability g₁g₂", v: fmt(c.g, 3), tone: c.stable ? "hot" : "warn" },
      { k: "Cavity state", v: c.stable ? "STABLE" : "UNSTABLE", tone: c.stable ? "cool" : "warn" },
      { k: "Mode spacing Δν", v: fmt(c.dnu / 1e6, 1), unit: "MHz" },
      { k: "Waist w₀", v: c.stable ? fmt(c.w0 * 1e6, 1) : "—", unit: "µm" },
    ];
  }

  plot() {
    const p = this.params;
    const pts = [];
    const maxL = 1.6;
    for (let i = 0; i <= 300; i++) {
      const L = 0.02 + (i / 300) * maxL;
      pts.push([L, (1 - L / p.R1) * (1 - L / p.R2)]);
    }
    const c = this.calcData;
    return {
      title: "Cavity stability diagram",
      badge: c.stable ? "STABLE" : "UNSTABLE",
      xLabel: "cavity length L (m)",
      yLabel: "g₁g₂",
      xRange: [0, maxL],
      yRange: [-3, 3],
      bands: [{ x0: 0, x1: maxL, color: "rgba(53,230,194,0.055)" }],
      series: [{ points: pts, color: "#ff6b86", width: 1.8, glow: true }],
      hlines: [{ y: 0, color: "rgba(120,145,170,.5)" }, { y: 1, color: "rgba(120,145,170,.5)" }],
      marker: { x: c.L, y: Math.max(-3, Math.min(3, c.g)), color: "#c9fff5" },
      caption: "Light is trapped only while 0 < g₁g₂ < 1 (shaded). Outside that band the beam walks out of the cavity and the laser dies.",
      fmtX: (v) => v.toFixed(1),
      fmtY: (v) => v.toFixed(1),
    };
  }

  insight() {
    const c = this.calcData;
    const p = this.params;
    return `g₁ = 1 − L/R₁ = <b>${c.g1.toFixed(3)}</b>, g₂ = <b>${c.g2.toFixed(3)}</b>.
      The cavity supports <b>${c.modes}</b> longitudinal mode${c.modes === 1 ? "" : "s"} inside the ${p.gainBW.toFixed(1)} GHz gain bandwidth.
      ${c.stable
        ? `Waist <b>${(c.w0 * 1e6).toFixed(0)} µm</b>; the standing wave is a real trapped mode.`
        : "The mirrors no longer refocus the beam: this geometry is unstable, so the field escapes."}`;
  }

  theory() {
    return String.raw`
      <h3>The cavity as a resonator</h3>
      <p>Two mirrors facing each other form a Fabry–Pérot cavity. Light survives only if it reproduces itself after a round trip: same amplitude and the same phase. Curved mirrors periodically refocus the beam, which is what keeps a real laser mode from walking off the mirror.</p>
      <p>Define the stability parameters</p>
      <div class="eq">$$g_1=1-\frac{L}{R_1},\qquad g_2=1-\frac{L}{R_2}$$</div>
      <p>The cavity is stable when</p>
      <div class="eq">$$0<g_1g_2<1$$</div>
      <p>Inside that region the fundamental mode has a waist</p>
      <div class="eq">$$w_0^2=\frac{\lambda L}{\pi}\,\frac{\sqrt{g_1g_2\,(1-g_1g_2)}}{|\,g_1+g_2-2g_1g_2\,|}$$</div>

      <h3>Longitudinal modes</h3>
      <p>A round trip of length $2L$ must fit an integer number of wavelengths, $2nL=m\lambda$. In frequency:</p>
      <div class="eq">$$\nu_m=m\frac{c}{2nL},\qquad \Delta\nu=\frac{c}{2nL}$$</div>
      <p>For $L=0.5$ m this is about 300 MHz. The gain medium amplifies only a band of width $\Delta\nu_{\rm gain}$ (Doppler-broadened for a He–Ne), so the laser oscillates on every comb tooth inside that band. The number of modes is roughly</p>
      <div class="eq">$$N_{\rm modes}\approx\frac{\Delta\nu_{\rm gain}}{\Delta\nu}+1$$</div>

      <h3>Stable geometries</h3>
      <table>
        <tr><td>R₁ = R₂ = ∞</td><td>plane–plane: marginal, diffraction walks away</td></tr>
        <tr><td>R₁ = R₂ = L</td><td>confocal: smallest mode volume, very stable</td></tr>
        <tr><td>R₁ = R₂ = L/2</td><td>concentric: g₁g₂ = 1, marginal</td></tr>
      </table>

      <div class="callout"><span class="ico">◈</span><span>Real lasers sit slightly inside the stability boundary, not on it. A stable cavity with a small waist concentrates the field inside the gain medium, lowering the pump power needed to reach threshold.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> keep R₁ = R₂ = 1 m and sweep L. Find the point where g₁g₂ passes 1. Then make the cavity symmetric and watch the mode spacing change as L changes.</span></div>
    `;
  }
}
