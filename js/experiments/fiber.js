// ============================================================
//  Optical fiber — total internal reflection, NA, V-number
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, wavelengthToHex } from "../physics.js";

export default class Fiber {
  static meta = {
    id: "fiber",
    title: "Optical Fiber & TIR",
    category: "WAVEGUIDES",
    group: "Beams & imaging",
    icon: "⌇",
    tag: "TIR · NA · V-number",
    blurb:
      "Launch a ray into a glass core and it bounces forward by total internal reflection. Change the launch angle and watch the fiber switch from multimode to leaky.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      diameter: 8.2,  // µm
      na: 0.14,
      angle: 1.2,     // degrees, external launch angle
      length: 1.0,    // km
      atten: 0.35,    // dB/km
      power: 1.0,     // mW
    };
    this.time = 0;
    this.cameras = {
      perspective: { pos: [7.2, 5.6, 8.0], target: [0, 0.95, 0] },
      top: { pos: [0.001, 10.8, 0.001], target: [0, 0.5, 0] },
      side: { pos: [0.4, 3.2, 9.8], target: [0, 0.95, 0] },
      focus: { pos: [2.6, 2.4, 4.6], target: [0, 0.98, 0] },
    };
  }

  calc() {
    const p = this.params;
    const lambda = 632.8e-9;                 // visible He–Ne for the demo
    const a = (p.diameter * 1e-6) / 2;       // core radius, m
    const nCore = 1.46;
    const nClad = Math.sqrt(Math.max(1e-6, nCore * nCore - p.na * p.na));
    const thetaC = Math.asin(nClad / nCore); // from the normal
    const thetaA = Math.asin(Math.min(0.999, p.na));
    const V = (2 * Math.PI * a * p.na) / lambda;
    const singleMode = V < 2.405;
    const modes = Math.max(1, Math.round((V * V) / 2));
    // Coupling rolls off once the launch ray exceeds the acceptance angle.
    const eta = Math.exp(-1.25 * Math.pow(p.angle / Math.max(0.01, (thetaA * 180) / Math.PI), 2));
    const guided = p.angle <= (thetaA * 180) / Math.PI;
    const lossDB = p.atten * p.length;
    const pOut = p.power * eta * Math.pow(10, -lossDB / 10);
    return {
      a, nCore, nClad, thetaC, thetaA, V, singleMode, modes, eta, guided,
      lossDB, pOut, lambda, totalLoss: -10 * Math.log10(Math.max(1e-9, eta)) + lossDB,
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;
    const col = wavelengthToHex(632.8);

    this.laser = lab.laser({
      x: -3.7, z: 0, rot: Math.PI / 2, color: col,
      wavelength: 632.8, label: "He–Ne launch laser",
    });

    // coupling lens
    this.lens = lab.lens({ x: -2.85, z: 0, rot: -Math.PI / 2, radius: 0.26, label: "Coupling lens" });

    // fiber body: transparent cladding + glowing core (radii exaggerated for visibility)
    const length = 4.4;
    const midX = -2.45 + length / 2;
    this.fiberGroup = new THREE.Group();
    this.fiberGroup.position.set(midX, BEAM_Y, 0);

    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x9fd8ff, metalness: 0.1, roughness: 0.04,
      transparent: true, opacity: 0.16, side: THREE.DoubleSide,
      depthWrite: false, emissive: 0x071a24, emissiveIntensity: 0.8,
    });
    const cladding = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, length, 40, 1, true), glassMat);
    cladding.rotation.z = Math.PI / 2;
    this.fiberGroup.add(cladding);

    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x67d8ff, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, length * 0.995, 28, 1, true), coreMat);
    core.rotation.z = Math.PI / 2;
    this.fiberGroup.add(core);

    // end ferrules
    const ferruleMat = new THREE.MeshStandardMaterial({ color: 0x1b2837, metalness: 0.9, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.16, 24), ferruleMat);
      f.rotation.z = Math.PI / 2;
      f.position.x = s * (length / 2 - 0.02);
      this.fiberGroup.add(f);
    }

    // mounting posts
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.035, BEAM_Y - 0.28, 10),
        ferruleMat
      );
      post.position.set(s * (length / 2 - 0.28), -(BEAM_Y + 0.28) / 2 + 0.14, 0);
      this.fiberGroup.add(post);
    }
    lab.add(this.fiberGroup);

    this.coreLabel = lab.label("Core <b>8.2 µm</b>", [midX, BEAM_Y + 0.55, 0]);
    lab.label("Cladding · n = 1.46", [-1.35, BEAM_Y - 0.4, 0.1], "dim");

    // beams
    const startX = -2.45;
    const endX = 1.95;
    this.startX = startX;
    this.endX = endX;

    this.inBeam = lab.beam([[-3.48, BEAM_Y, 0], [-2.87, BEAM_Y, 0]], { color: col, radius: 0.024 });
    this.focusBeam = lab.beam([[-2.83, BEAM_Y, 0], [startX, BEAM_Y, 0]], { color: col, radius: 0.022 });
    this.coreBeam = lab.beam([[startX, BEAM_Y, 0], [endX, BEAM_Y, 0]], { color: col, radius: 0.015, photonCount: 18 });
    this.outBeam = lab.beam([[endX, BEAM_Y, 0], [2.68, BEAM_Y, 0]], { color: col, radius: 0.022 });
    this.leakBeam = lab.beam([
      [startX, BEAM_Y, 0], [-0.7, BEAM_Y, 0], [0.25, BEAM_Y + 0.55, 0.42],
    ], { color: 0xffd166, radius: 0.013, photonCount: 8 });

    // detector / power meter
    this.det = lab.detector({ x: 2.9, z: 0, rot: -Math.PI / 2, label: "Power meter", title: "FIBER OUT" });

    // decorative acceptance ring at the launch face
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.31, 0.008, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0x67d8ff, transparent: true, opacity: 0.45, toneMapped: false })
    );
    ring.position.set(startX - 0.12, BEAM_Y, 0);
    ring.rotation.y = Math.PI / 2;
    lab.add(ring);
    this.ring = ring;

    this.refresh();
  }

  controls() {
    return [
      { key: "diameter", label: "Core diameter", sub: "Single-mode below ≈ 1.4 µm at 633 nm", min: 1, max: 50, step: 0.1, unit: "µm", digits: 1 },
      { key: "na", label: "Numerical aperture NA", sub: "NA = √(n_core² − n_clad²)", min: 0.04, max: 0.4, step: 0.005, digits: 3 },
      { key: "angle", label: "Launch angle", sub: "Angle to the fiber axis, in air", min: 0, max: 20, step: 0.05, unit: "°", digits: 2 },
      { key: "length", label: "Fiber length", min: 0.05, max: 20, step: 0.05, unit: "km", digits: 2 },
      { key: "atten", label: "Attenuation", sub: "Typical silica: 0.2–0.4 dB/km", min: 0.1, max: 5, step: 0.05, unit: "dB/km", digits: 2 },
      { key: "power", label: "Launch power", min: 0.05, max: 5, step: 0.05, unit: "mW", digits: 2 },
    ];
  }

  onParam() { this.refresh(); }
  update(dt) {
    this.time += dt;
    // subtle shimmer in the guided core
    if (this.coreBeam) this.coreBeam.setIntensity(this.c.guided ? 0.72 + 0.08 * Math.sin(this.time * 5) : 0.10);
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;

    const col = wavelengthToHex(632.8);
    const rdeg = (c.thetaA * 180) / Math.PI;

    // Labels update with the numbers.
    if (this.coreLabel) {
      this.coreLabel.element.innerHTML = `Core <b>${p.diameter.toFixed(1)} µm</b> · ${c.singleMode ? "single-mode" : c.modes + " modes"}`;
    }

    // Guided zig-zag path. Internal angle is exaggerated so the bounce is visible.
    const internal = Math.asin(Math.min(0.98, Math.sin((p.angle * Math.PI) / 180) / c.nCore));
    const visual = Math.min(0.95, Math.max(0.10, internal * 7 + 0.06));
    const Rc = 0.10;
    const spacing = (2 * Rc) / Math.tan(visual);
    const pts = [];
    const x0 = this.startX, x1 = this.endX;
    pts.push([x0, BEAM_Y, 0]);
    let ySign = -1;
    for (let x = x0 + spacing / 2; x < x1; x += spacing / 2) {
      pts.push([x, BEAM_Y + ySign * Rc, 0]);
      ySign *= -1;
    }
    pts.push([x1, BEAM_Y, 0]);

    this.coreBeam.setPath(pts);
    this.coreBeam.setColor(col);
    this.coreBeam.setIntensity(c.guided ? 0.76 : 0.12);
    this.inBeam.setColor(col);
    this.focusBeam.setColor(col);
    this.inBeam.setIntensity(1);
    this.focusBeam.setIntensity(c.guided ? 0.92 : 0.55);
    this.outBeam.setColor(col);
    this.outBeam.setIntensity(Math.min(1, 0.06 + (c.pOut / Math.max(0.02, p.power)) * 1.8));
    this.leakBeam.group.visible = !c.guided;
    this.leakBeam.setIntensity(c.guided ? 0 : Math.min(0.8, 0.25 + (1 - c.eta) * 0.6));

    if (this.ring) {
      const s = Math.min(1.6, 0.55 + c.thetaA * 1.1);
      this.ring.scale.setScalar(s);
    }

    // detector readout in mW / µW
    const unit = c.pOut >= 0.01 ? "mW" : "µW";
    const val = c.pOut >= 0.01 ? c.pOut.toFixed(3) : (c.pOut * 1000).toFixed(2);
    this.det.draw(val, unit, c.guided ? "GUIDED" : "LEAKY");
  }

  readouts() {
    const c = this.c;
    const etaPct = c.eta * 100;
    const outUw = c.pOut * 1000;
    return [
      { k: "V-number", v: fmt(c.V, 2), tone: c.singleMode ? "cool" : "hot" },
      { k: "Guided modes", v: c.singleMode ? "1" : String(c.modes), unit: c.singleMode ? "mode" : "modes" },
      { k: "Critical angle θc", v: fmt((c.thetaC * 180) / Math.PI, 1), unit: "°" },
      { k: "Acceptance angle", v: fmt((c.thetaA * 180) / Math.PI, 2), unit: "°", tone: "cool" },
      { k: "Coupling efficiency", v: etaPct < 0.005 ? "<0.01" : fmt(etaPct, etaPct < 1 ? 2 : 1), unit: "%", tone: c.guided ? "cool" : "warn" },
      { k: "Output power", v: c.pOut >= 0.01 ? fmt(c.pOut, 3) : outUw >= 0.005 ? fmt(outUw, 2) : "<0.01", unit: c.pOut >= 0.01 ? "mW" : "µW" },
    ];
  }

  plot() {
    const c = this.c;
    const p = this.params;
    const rdeg = (c.thetaA * 180) / Math.PI;
    const pts = [];
    for (let i = 0; i <= 420; i++) {
      const ang = (i / 420) * 20;
      pts.push([ang, Math.exp(-1.25 * Math.pow(ang / Math.max(0.01, rdeg), 2))]);
    }
    return {
      title: "Coupling efficiency vs launch angle",
      badge: c.guided ? "GUIDED" : "LEAKY",
      xLabel: "launch angle (deg)",
      yLabel: "η coupling",
      xRange: [0, 20],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#67d8ff", width: 1.8, fill: "rgba(103,216,255,0.08)" }],
      vlines: [{ x: rdeg, color: "rgba(53,230,194,0.55)" }],
      marker: { x: p.angle, y: c.eta, color: "#ffffff" },
      caption: `Rays inside the acceptance cone (${rdeg.toFixed(2)}° in air) are guided. Beyond it the ray refracts out through the cladding and the output collapses.`,
      fmtX: (v) => v.toFixed(1),
      fmtY: (v) => v.toFixed(2),
    };
  }

  insight() {
    const c = this.c;
    return `V = <b>${c.V.toFixed(2)}</b>. ${c.singleMode
      ? "The fiber is below the single-mode cutoff V = 2.405, so only the fundamental LP₀₁ mode is guided."
      : `The fiber supports roughly <b>${c.modes}</b> modes (V²/2 estimate for a step-index core).`}
      Light inside the core strikes the cladding at ${(90 - Math.asin(Math.min(0.98, Math.sin((this.params.angle * Math.PI) / 180) / c.nCore)) * 180 / Math.PI).toFixed(1)}° to the interface — ${c.guided ? "beyond" : "inside"} the critical angle θc = ${((c.thetaC * 180) / Math.PI).toFixed(1)}°, so it is ${c.guided ? "totally internally reflected" : "refracted out"}.`;
  }

  footer() {
    const c = this.c;
    return { left: `λ = 632.8 nm · NA = ${this.params.na.toFixed(3)}`, right: `V = ${c.V.toFixed(2)} · ${c.singleMode ? "single-mode" : "multimode"}` };
  }

  theory() {
    return String.raw`
      <h3>Light pipe: total internal reflection</h3>
      <p>A step-index fiber is a core of refractive index $n_1$ surrounded by a cladding of slightly lower index $n_2$. A ray inside the core hits the core–cladding interface at an angle $\theta_i$ measured from the <em>normal</em>. Snell's law gives</p>
      <div class="eq">$$n_1\sin\theta_i=n_2\sin\theta_t$$</div>
      <p>When $\theta_i$ exceeds the critical angle there is no transmitted ray:</p>
      <div class="eq">$$\theta_c=\sin^{-1}\!\left(\frac{n_2}{n_1}\right)$$</div>
      <p>All the light is reflected back into the core. A ray that stays beyond $\theta_c$ at every bounce is guided along the fiber, even around bends.</p>

      <h3>Numerical aperture</h3>
      <p>A ray entering from air at angle $\theta_a$ to the axis is refracted to an internal angle. The largest external angle that can still satisfy the TIR condition defines the numerical aperture:</p>
      <div class="eq">$$\mathrm{NA}=\sin\theta_a=\sqrt{n_1^2-n_2^2}$$</div>
      <p>This is why fiber datasheets quote NA: it sets both the acceptance cone and how tightly a lens must focus light into the core.</p>

      <h3>V-number and modes</h3>
      <p>Whether the fiber is single-mode or multimode is decided by the normalized frequency</p>
      <div class="eq">$$V=\frac{2\pi a}{\lambda}\,\mathrm{NA}$$</div>
      <p>For a step-index fiber the single-mode condition is $V<2.405$. Above that, the number of guided modes is approximately</p>
      <div class="eq">$$M\approx\frac{V^2}{2}$$</div>
      <p>Reduce the core diameter or the NA and the modes fall away one by one until only the fundamental LP$_{01}$ mode remains.</p>

      <h3>Loss</h3>
      <p>Real fiber attenuates exponentially. The output after length $L$ is</p>
      <div class="eq">$$P_{\mathrm{out}}=P_{\mathrm{in}}\,\eta\,10^{-\alpha L/10}$$</div>
      <p>with $\alpha$ in dB/km. Modern silica fiber reaches about 0.2 dB/km at 1550 nm — after 50 km, roughly 10% of the light remains.</p>

      <div class="callout"><span class="ico">◈</span><span>The zig-zag is drawn with an exaggerated internal angle. A real meridional ray in an 8 µm core bounces millions of times per metre, so the guided picture is better described by a mode field than by a single ray.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the launch angle just above the acceptance angle. The output beam collapses and the escaped ray appears through the cladding. Then shrink the core below 1.4 µm and watch V fall under 2.405.</span></div>
    `;
  }
}
