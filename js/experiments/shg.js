// ============================================================
//  Second-harmonic generation — χ² mixing and phase matching
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, sinc } from "../physics.js";

const IR_COLOR = 0xb8244a;
const GREEN = 0x54ff9a;

const CRYSTALS = {
  KDP: { dEff: 0.32, tPM: 32, eff: 0.16, tint: 0x9fd8ff, label: "KDP" },
  BBO: { dEff: 2.0, tPM: 45, eff: 0.35, tint: 0xbfb5ff, label: "β-BaB₂O₄" },
  PPLN: { dEff: 17, tPM: 24, eff: 0.78, tint: 0xffd08a, label: "PPLN" },
};

export default class SHG {
  static meta = {
    id: "shg",
    title: "Second-Harmonic Generation",
    category: "NONLINEAR OPTICS",
    group: "Nonlinear & quantum",
    icon: "λ",
    tag: "χ² · phase matching",
    blurb:
      "Two infrared photons become one green photon inside a nonlinear crystal. The conversion peaks only when the fundamental and harmonic stay in phase.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      crystal: "BBO",
      temp: 45,     // °C
      length: 10,   // mm
      power: 1.0,   // W fundamental
    };
    this.time = 0;
    this.cameras = {
      perspective: { pos: [7.0, 4.6, 7.0], target: [0.2, 0.95, 0] },
      top: { pos: [0.001, 10.2, 0.001], target: [0, 0.5, 0] },
      side: { pos: [0.4, 2.9, 9.0], target: [0, 0.95, 0] },
      focus: { pos: [3.4, 2.2, 4.2], target: [0, 0.98, 0] },
    };
  }

  crystal() { return CRYSTALS[this.params.crystal] || CRYSTALS.BBO; }

  calc() {
    const p = this.params;
    const cr = this.crystal();
    // Phase mismatch: a small temperature error walks away from sinc² = 1.
    const delta = 0.09 * (p.temp - cr.tPM) * p.length; // ΔkL/2, rad
    const phaseFactor = sinc(delta) ** 2;
    const eta = Math.min(0.86, cr.eff * (p.length / 10) ** 2 * (p.power / 1) * phaseFactor);
    const p2 = eta * p.power;
    const p1 = p.power * (1 - eta);
    const lc = Math.abs(delta) < 1e-6 ? Infinity : (Math.PI * p.length) / (2 * Math.abs(delta)); // mm
    return { cr, delta, phaseFactor, eta, p2, p1, lc, dk: (2 * delta) / p.length };
  }

  build() {
    const lab = this.lab;
    const p = this.params;

    this.laser = lab.laser({
      x: -3.8, z: 0, rot: Math.PI / 2, color: IR_COLOR,
      wavelength: 1064, label: "Nd:YAG fundamental",
    });
    this.lens = lab.lens({ x: -2.95, z: 0, rot: -Math.PI / 2, radius: 0.28, label: "Focusing lens" });

    // nonlinear crystal
    this.crystalGroup = new THREE.Group();
    this.crystalGroup.position.set(0, BEAM_Y, 0);
    const cr = this.crystal();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: cr.tint, metalness: 0.15, roughness: 0.04,
      transparent: true, opacity: 0.22, side: THREE.DoubleSide,
      depthWrite: false, emissive: 0x1a1a40, emissiveIntensity: 0.8,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.34), bodyMat);
    this.crystalGroup.add(body);

    this.glowMat = new THREE.MeshBasicMaterial({
      color: GREEN, transparent: true, opacity: 0.1,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    this.crystalGlow = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.18, 0.18), this.glowMat);
    this.crystalGroup.add(this.crystalGlow);

    const capMat = new THREE.MeshStandardMaterial({ color: 0x22303f, metalness: 0.9, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.38, 0.38), capMat);
      cap.position.x = s * 0.5;
      this.crystalGroup.add(cap);
    }
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, BEAM_Y - 0.2, 10), capMat
    );
    post.position.y = -(BEAM_Y + 0.2) / 2 + 0.1;
    this.crystalGroup.add(post);
    lab.add(this.crystalGroup);

    this.crystalLabel = lab.label("BBO crystal · <b>10 mm</b>", [0, BEAM_Y + 0.58, 0]);

    // filter that blocks the residual infrared
    const filterGroup = new THREE.Group();
    filterGroup.position.set(2.05, BEAM_Y, 0);
    filterGroup.rotation.y = -Math.PI / 2;
    const filter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.26, 0.03, 36),
      new THREE.MeshStandardMaterial({
        color: 0x39ff9a, metalness: 0.2, roughness: 0.05,
        transparent: true, opacity: 0.28, emissive: 0x0a6a3a,
        emissiveIntensity: 1.2, depthWrite: false,
      })
    );
    filter.rotation.x = Math.PI / 2;
    filterGroup.add(filter);
    const filterRim = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.018, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0x233442, metalness: 0.85, roughness: 0.3 })
    );
    filterGroup.add(filterRim);
    const fpost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, BEAM_Y - 0.26, 8),
      new THREE.MeshStandardMaterial({ color: 0x1b2736, metalness: 0.85, roughness: 0.32 })
    );
    fpost.position.y = -(BEAM_Y + 0.26) / 2 + 0.13;
    filterGroup.add(fpost);
    lab.add(filterGroup);
    lab.label("532 nm filter", [2.05, BEAM_Y + 0.48, 0]);

    this.det = lab.detector({ x: 3.15, z: 0, rot: -Math.PI / 2, label: "Green power meter", title: "532 nm" });

    this.inBeam = lab.beam([[-3.56, BEAM_Y, 0], [-3.0, BEAM_Y, 0]], { color: IR_COLOR, radius: 0.024 });
    this.focusBeam = lab.beam([[-2.9, BEAM_Y, 0], [-0.5, BEAM_Y, 0]], { color: IR_COLOR, radius: 0.022 });
    this.insideGreen = lab.beam([[-0.45, BEAM_Y, 0], [0.45, BEAM_Y, 0]], { color: GREEN, radius: 0.016, photonCount: 16 });
    this.irOut = lab.beam([[0.5, BEAM_Y, 0], [2.0, BEAM_Y, 0]], { color: IR_COLOR, radius: 0.019 });
    this.greenOut = lab.beam([[0.5, BEAM_Y, 0], [3.0, BEAM_Y, 0]], { color: GREEN, radius: 0.023, photonCount: 28 });

    // a faint green halo on the output face
    const { canvas, ctx } = document.createElement("canvas").getContext ? (() => {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      return { canvas: c, ctx: c.getContext("2d") };
    })() : {};
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(160,255,200,1)");
    g.addColorStop(0.4, "rgba(84,255,154,0.55)");
    g.addColorStop(1, "rgba(84,255,154,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: GREEN, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.halo.position.set(0.52, BEAM_Y, 0);
    this.halo.scale.setScalar(0.6);
    lab.add(this.halo);

    this.refresh();
  }

  controls() {
    return [
      {
        type: "select", key: "crystal", label: "Nonlinear crystal", numeric: false,
        options: [
          { value: "KDP", label: "KDP · d_eff = 0.32 pm/V" },
          { value: "BBO", label: "BBO · d_eff = 2.0 pm/V" },
          { value: "PPLN", label: "PPLN · d_eff = 17 pm/V" },
        ],
      },
      { key: "temp", label: "Crystal temperature", sub: "Phase matching is temperature-tuned", min: 18, max: 70, step: 0.1, unit: "°C", digits: 1 },
      { key: "length", label: "Crystal length L", min: 2, max: 30, step: 0.5, unit: "mm", digits: 1 },
      { key: "power", label: "Fundamental power Pω", min: 0.05, max: 4, step: 0.05, unit: "W", digits: 2 },
    ];
  }

  onParam(key, v) {
    if (key === "crystal") {
      const cr = this.crystal();
      this.crystalLabel.element.innerHTML = `${cr.label} crystal · <b>${this.params.length.toFixed(1)} mm</b>`;
    }
    if (key === "length" && this.crystalLabel) {
      this.crystalLabel.element.innerHTML = `${this.crystal().label} crystal · <b>${Number(v).toFixed(1)} mm</b>`;
    }
    this.refresh();
  }

  update(dt) {
    this.time += dt;
    const c = this.c;
    const s = 0.92 + 0.08 * Math.sin(this.time * 4.2);
    this.glowMat.opacity = 0.05 + 0.66 * c.eta * s;
    this.halo.material.opacity = 0.12 + 0.55 * c.eta * s;
    this.halo.scale.setScalar(0.35 + 0.5 * Math.min(1, c.eta * 2));
    this.greenOut.setIntensity(0.05 + 1.0 * c.eta * s);
    this.insideGreen.setIntensity(0.05 + 0.9 * c.eta * s);
  }

  refresh() {
    const c = this.calc();
    this.c = c;
    const p = this.params;
    const cr = c.cr;

    // crystal visual changes with the selected material
    this.crystalGroup.children[0].material.color.set(cr.tint);
    this.crystalLabel.element.innerHTML = `${cr.label} crystal · <b>${p.length.toFixed(1)} mm</b>`;

    this.inBeam.setIntensity(1);
    this.focusBeam.setIntensity(0.9);
    this.irOut.setIntensity(Math.min(1, 0.10 + (1 - c.eta) * 0.65));
    this.greenOut.setIntensity(Math.min(1.2, 0.04 + c.eta * 1.6));
    this.insideGreen.setIntensity(0.04 + c.eta * 1.2);

    const unit = c.p2 >= 0.1 ? "W" : "mW";
    const val = c.p2 >= 0.1 ? c.p2.toFixed(3) : (c.p2 * 1000).toFixed(1);
    this.det.draw(val, unit, `η ${(c.eta * 100).toFixed(1)}%`);
  }

  readouts() {
    const c = this.c;
    const p = this.params;
    return [
      { k: "Conversion η", v: fmt(c.eta * 100, 2), unit: "%", tone: c.eta > 0.15 ? "cool" : "" },
      { k: "Green output", v: c.p2 >= 0.1 ? fmt(c.p2, 3) : fmt(c.p2 * 1000, 1), unit: c.p2 >= 0.1 ? "W" : "mW", tone: "hot" },
      { k: "Phase mismatch ΔkL/2", v: fmt(c.delta, 2), unit: "rad", tone: Math.abs(c.delta) < 0.5 ? "cool" : "warn" },
      { k: "Coherence length", v: isFinite(c.lc) ? fmt(c.lc, 2) : "∞", unit: "mm" },
      { k: "d_eff", v: fmt(c.cr.dEff, 2), unit: "pm/V" },
      { k: "Phase-match temp", v: fmt(c.cr.tPM, 0), unit: "°C" },
    ];
  }

  plot() {
    const c = this.c;
    const p = this.params;
    const pts = [];
    const cr = c.cr;
    for (let i = 0; i <= 420; i++) {
      const temp = 18 + (i / 420) * 52;
      const d = 0.09 * (temp - cr.tPM) * p.length;
      const eta = Math.min(0.86, cr.eff * (p.length / 10) ** 2 * (p.power / 1) * sinc(d) ** 2);
      pts.push([temp, eta * 100]);
    }
    return {
      title: "Conversion efficiency vs crystal temperature",
      badge: "χ²",
      xLabel: "temperature (°C)",
      yLabel: "η (%)",
      xRange: [18, 70],
      yRange: [0, Math.max(5, Math.min(90, c.cr.eff * (p.length / 10) ** 2 * p.power * 100 * 1.15))],
      series: [{ points: pts, color: "#54ff9a", width: 1.9, fill: "rgba(84,255,154,0.08)" }],
      vlines: [{ x: cr.tPM, color: "rgba(53,230,194,0.5)" }],
      marker: { x: p.temp, y: c.eta * 100, color: "#ffffff" },
      caption: `The sinc² peak is the phase-matching window. For this ${p.length.toFixed(1)} mm ${p.crystal} crystal the acceptance is only a few degrees wide.`,
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(0),
    };
  }

  insight() {
    const c = this.c;
    const p = this.params;
    return `${p.crystal} is phase matched at <b>${c.cr.tPM}°C</b>. At ${p.temp.toFixed(1)}°C the accumulated mismatch is ΔkL/2 = <b>${c.delta.toFixed(2)} rad</b>, so the sinc² factor is ${(c.phaseFactor * 100).toFixed(1)}%.
      ${Math.abs(c.delta) < 0.6 ? "The fundamental and the green wave stay in step across the whole crystal, so the green grows quadratically with length." : "The waves drift out of phase before the exit face and the green generated in the second half cancels part of the first half."}`;
  }

  footer() {
    const c = this.c;
    return { left: "λω = 1064 nm → λ₂ω = 532 nm", right: `${this.params.crystal} · η = ${(c.eta * 100).toFixed(1)}%` };
  }

  theory() {
    return String.raw`
      <h3>A nonlinear polarization</h3>
      <p>In an ordinary medium the induced polarization is linear in the electric field, $P=\epsilon_0\chi^{(1)}E$. In a non-centrosymmetric crystal there is also a quadratic term:</p>
      <div class="eq">$$P(t)=\epsilon_0\chi^{(1)}E+\epsilon_0\chi^{(2)}E^2+\cdots$$</div>
      <p>Substitute $E=E_0\cos\omega t$. The square produces a component at $2\omega$:</p>
      <div class="eq">$$E^2=\tfrac{E_0^2}{2}\left(1+\cos 2\omega t\right)$$</div>
      <p>That $2\omega$ polarization radiates a new wave at exactly twice the frequency — green light from infrared input. This is second-harmonic generation (SHG).</p>

      <h3>Phase matching</h3>
      <p>The generated green wave must stay in step with the driving polarization. Because the crystal is dispersive, $n(2\omega)\neq n(\omega)$, so after a distance the newly generated wave is out of phase and begins to interfere destructively. The phase mismatch is</p>
      <div class="eq">$$\Delta k = k_{2\omega}-2k_\omega=\frac{4\pi}{\lambda_\omega}\left[n(2\omega)-n(\omega)\right]$$</div>
      <p>The green intensity after length $L$ is</p>
      <div class="eq">$$I_{2\omega}\propto I_\omega^2\,L^2\,\mathrm{sinc}^2\!\left(\frac{\Delta k L}{2}\right)$$</div>
      <p>The sinc² factor is the entire tuning curve in the plot. Its first zero occurs at $\Delta kL/2=\pi$, defining the coherence length</p>
      <div class="eq">$$L_c=\frac{\pi}{\Delta k}=\frac{\lambda_\omega}{4\left[n(2\omega)-n(\omega)\right]}$$</div>

      <h3>How to satisfy it</h3>
      <p>There are three standard tricks:</p>
      <p><strong>Birefringent phase matching</strong> — choose a propagation angle where the extraordinary index at $2\omega$ equals the ordinary index at $\omega$. The temperature slider changes the crystal's indices, mimicking angle tuning.</p>
      <p><strong>Quasi-phase matching</strong> — periodically invert the crystal's ferroelectric domains every coherence length. PPLN does this and reaches much higher efficiency.</p>
      <p><strong>Waveguide confinement</strong> — keep both beams tightly overlapped over centimetres, raising the intensity and therefore the conversion.</p>
      <p>For a focused Gaussian beam the low-depletion efficiency scales as</p>
      <div class="eq">$$\eta\approx\frac{8\pi^2 d_{\rm eff}^2 L^2 I_\omega}{n^3\lambda_\omega^2\epsilon_0 c}$$</div>
      <p>so doubling the crystal length quadruples the green, until depletion or phase mismatch limits it.</p>

      <div class="callout"><span class="ico">◈</span><span>Green laser pointers use exactly this process: a 808 nm diode pumps a Nd:YAG crystal to 1064 nm, and a small KTP or PPLN crystal doubles it to 532 nm.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> switch from KDP to PPLN and compare the peak height. Then detune the temperature by 3°C. The green collapses even though the crystal is still transparent — phase matching, not absorption, is doing the switching.</span></div>
    `;
  }
}
