// ============================================================
//  Polarization: waveplates, Jones calculus, Malus' law
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import {
  fmt, rad, deg, cx, cabs2, jonesApply, jonesPolarizer, jonesWaveplate,
  polarizationEllipse, wavelengthToHex,
} from "../physics.js";

export default class Polarization {
  static meta = {
    id: "polarization",
    title: "Polarization & Waveplates",
    category: "POLARIZATION",
    group: "Polarization & modulation",
    icon: "◊",
    tag: "Jones calculus",
    blurb:
      "Rotate a waveplate and the beam changes from linear to circular to elliptical. The Jones vector tracks the electric field point by point.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      source: 0,        // degrees
      retardance: 0.25, // waves
      wpAngle: 45,      // degrees
      analyzer: 90,     // degrees
    };
    this.time = 0;
    this.cameras = {
      perspective: { pos: [6.2, 4.4, 6.8], target: [0, 0.95, 0] },
      top: { pos: [0.001, 8.8, 0.001], target: [0, 0.5, 0] },
      side: { pos: [0.4, 2.8, 9.4], target: [0, 0.95, 0] },
      focus: { pos: [4.0, 2.2, 4.4], target: [0, 0.98, 0] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;
    this.laser = lab.laser({ x: -3.5, z: 0, rot: Math.PI / 2, wavelength: 632.8, label: "Polarized laser" });

    // waveplate
    this.wp = new THREE.Group();
    this.wp.position.set(-0.8, BEAM_Y, 0);
    this.wp.rotation.y = Math.PI / 2;
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.3, 0.045, 40),
      new THREE.MeshStandardMaterial({
        color: 0x9fffe8, metalness: 0.15, roughness: 0.06, transparent: true,
        opacity: 0.3, emissive: 0x0c4038, emissiveIntensity: 0.9, depthWrite: false,
      })
    );
    disc.rotation.x = Math.PI / 2;
    this.wp.add(disc);
    const wpRim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0x1c2c3a, metalness: 0.85, roughness: 0.3 }));
    this.wp.add(wpRim);
    this.wpAxis = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.009),
      new THREE.MeshBasicMaterial({ color: 0x9fffe8, transparent: true, opacity: 0.9, toneMapped: false }));
    this.wpAxis.position.z = 0.025;
    this.wp.add(this.wpAxis);
    const wpPost = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, BEAM_Y - 0.3, 8),
      new THREE.MeshStandardMaterial({ color: 0x1b2736, metalness: 0.85, roughness: 0.32 }));
    wpPost.position.y = -(BEAM_Y + 0.3) / 2 + 0.15;
    this.wp.add(wpPost);
    lab.add(this.wp);
    lab.label("λ/4 waveplate", [-0.8, 1.55, 0]);

    // analyzer
    this.an = lab.polarizer({ x: 0.7, z: 0, rot: Math.PI / 2, radius: 0.3, label: "Analyzer" });
    this.det = lab.detector({ x: 2.85, z: 0, rot: -Math.PI / 2, label: "Photodetector", title: "TRANSMIT" });

    this.inBeam = lab.beam([[-3.24, BEAM_Y, 0], [-0.82, BEAM_Y, 0]], { color: 0xff3155, radius: 0.024 });
    this.midBeam = lab.beam([[-0.78, BEAM_Y, 0], [0.72, BEAM_Y, 0]], { color: 0xff3155, radius: 0.024 });
    this.outBeam = lab.beam([[0.74, BEAM_Y, 0], [2.74, BEAM_Y, 0]], { color: 0xff3155, radius: 0.024 });

    // electric-field helix
    this.N = 110;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.N * 3), 3));
    this.eGeo = g;
    this.eLine = new THREE.Line(g, new THREE.LineBasicMaterial({
      color: 0x9fffe8, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.eLine.frustumCulled = false;
    lab.add(this.eLine);

    this.tip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xd8fff7, toneMapped: false }));
    lab.add(this.tip);

    // polarization ellipse on a transverse plane after the waveplate
    this.ellipsePts = 96;
    const eg = new THREE.BufferGeometry();
    eg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.ellipsePts * 3 + 3), 3));
    this.ellipseGeo = eg;
    this.ellipse = new THREE.Line(eg, new THREE.LineBasicMaterial({
      color: 0x35e6c2, transparent: true, opacity: 0.75, toneMapped: false,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.ellipse.frustumCulled = false;
    lab.add(this.ellipse);

    this.refresh();
  }

  calc() {
    const p = this.params;
    const a = rad(p.source);
    const E0 = [cx(Math.cos(a)), cx(Math.sin(a))];
    const M = jonesWaveplate(rad(p.wpAngle), 2 * Math.PI * p.retardance);
    const E1 = jonesApply(M, E0);
    const A = jonesPolarizer(rad(p.analyzer));
    const E2 = jonesApply(A, E1);
    const I = cabs2(E2[0]) + cabs2(E2[1]);
    const pol = polarizationEllipse(E1);
    return { E0, E1, E2, I, pol };
  }

  refresh() {
    const c = this.calc();
    this.c = c;
    const p = this.params;
    this.wpAxis.rotation.z = rad(-p.wpAngle);
    this.an.setAngle(rad(p.analyzer));

    this.midBeam.setIntensity(0.9);
    this.inBeam.setIntensity(1);
    this.outBeam.setIntensity(0.12 + 0.9 * c.I);
    this.det.draw(c.I * 100, "%", c.pol.state.toUpperCase());

    // update static parts of the helix
    this._updateEllipse();
  }

  _updateEllipse() {
    const pol = this.c.pol;
    const x = 0.15;
    const scale = 0.2;
    const psi = pol.psi;
    const a = pol.a, b = pol.b;
    const arr = this.ellipseGeo.attributes.position.array;
    for (let i = 0; i <= this.ellipsePts; i++) {
      const t = (i / this.ellipsePts) * Math.PI * 2;
      const ey = a * Math.cos(t) * Math.cos(psi) - b * Math.sin(t) * Math.sin(psi);
      const ez = a * Math.cos(t) * Math.sin(psi) + b * Math.sin(t) * Math.cos(psi);
      arr[i * 3] = x;
      arr[i * 3 + 1] = BEAM_Y + ey * scale;
      arr[i * 3 + 2] = ez * scale;
    }
    this.ellipseGeo.attributes.position.needsUpdate = true;
    this.ellipseGeo.computeBoundingSphere();
  }

  controls() {
    return [
      { key: "source", label: "Source polarization", min: 0, max: 180, step: 1, unit: "°", digits: 0 },
      { key: "retardance", label: "Waveplate retardance", sub: "0.25 = quarter wave, 0.5 = half wave", min: 0, max: 1.5, step: 0.01, unit: "λ", digits: 2 },
      { key: "wpAngle", label: "Waveplate fast axis", min: 0, max: 180, step: 1, unit: "°", digits: 0 },
      { key: "analyzer", label: "Analyzer angle", min: 0, max: 180, step: 1, unit: "°", digits: 0 },
    ];
  }

  onParam() { this.refresh(); }

  update(dt) {
    this.time += dt;
    const c = this.c;
    const pol = c.pol;
    const psi = pol.psi;
    const a = pol.a, b = pol.b;
    const scale = 0.19;
    const x0 = -0.7, x1 = 0.62;
    const k = (2 * Math.PI * 5) / (x1 - x0);
    const w = this.time * 5.2;
    const pos = this.eGeo.attributes.position;
    for (let i = 0; i < this.N; i++) {
      const x = x0 + (i / (this.N - 1)) * (x1 - x0);
      const ph = k * (x - x0) - w;
      const ey = a * Math.cos(ph) * Math.cos(psi) - b * Math.sin(ph) * Math.sin(psi);
      const ez = a * Math.cos(ph) * Math.sin(psi) + b * Math.sin(ph) * Math.cos(psi);
      pos.setXYZ(i, x, BEAM_Y + ey * scale, ez * scale);
    }
    pos.needsUpdate = true;
    this.eGeo.computeBoundingSphere();
    const last = this.N - 1;
    const x = x1;
    const ph = k * (x1 - x0) - w;
    const ey = a * Math.cos(ph) * Math.cos(psi) - b * Math.sin(ph) * Math.sin(psi);
    const ez = a * Math.cos(ph) * Math.sin(psi) + b * Math.sin(ph) * Math.cos(psi);
    this.tip.position.set(x, BEAM_Y + ey * scale, ez * scale);
  }

  readouts() {
    const c = this.c;
    const pol = c.pol;
    return [
      { k: "Transmission", v: fmt(c.I * 100, 1), unit: "%", tone: "hot" },
      { k: "Polarization", v: pol.state.toUpperCase(), tone: "cool" },
      { k: "Ellipticity χ", v: fmt(Math.abs(deg(pol.chi)), 1), unit: "°" },
      { k: "Circularity S₃/S₀", v: fmt(pol.S3 / (pol.S0 || 1), 2), unit: "" },
    ];
  }

  plot() {
    const p = this.params;
    const pts = [];
    const E1 = this.c.E1;
    for (let i = 0; i <= 240; i++) {
      const ang = (i / 240) * Math.PI;
      const E2 = jonesApply(jonesPolarizer(ang), E1);
      pts.push([deg(ang), cabs2(E2[0]) + cabs2(E2[1])]);
    }
    return {
      title: "Transmission vs analyzer angle",
      badge: "JONES",
      xLabel: "analyzer angle (deg)",
      yLabel: "T",
      xRange: [0, 180],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#5de7c7", width: 1.9 }],
      marker: { x: p.analyzer, y: this.c.I, color: "#ffffff" },
      caption: "Malus' law is the special case of linear input: T = cos²(θ − θ₀). A waveplate shifts and reshapes this curve.",
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(2),
    };
  }

  insight() {
    const c = this.c;
    const p = this.params;
    const pol = c.pol;
    if (p.retardance < 0.005) {
      return `The waveplate is effectively absent. The analyzer transmits <b>${(c.I * 100).toFixed(0)} %</b>; rotate it to verify Malus' law <b>I = I₀ cos²(θ−θ₀)</b>.`;
    }
    return `After the plate, the light is <b>${pol.state}</b> with ellipticity <b>${Math.abs(deg(pol.chi)).toFixed(1)}°</b>.
      A retardance of <b>${p.retardance.toFixed(2)} λ</b> at <b>${p.wpAngle.toFixed(0)}°</b> converts the input linear state into an ellipse whose axes are rotated by <b>${deg(pol.psi).toFixed(0)}°</b>.`;
  }

  theory() {
    return String.raw`
      <h3>Jones vectors</h3>
      <p>For fully polarized light propagating along $z$, the transverse electric field is a complex two-vector:</p>
      <div class="eq">$$\mathbf{E}=\begin{pmatrix}E_x\\E_y\end{pmatrix},\qquad I=|\mathbf{E}|^2=|E_x|^2+|E_y|^2$$</div>
      <p>Linear polarization at angle $\theta$ is $\mathbf{E}=(\cos\theta,\sin\theta)^T$. Circular polarization is $(1,\pm i)^T/\sqrt2$.</p>

      <h3>Optical elements as matrices</h3>
      <p>A linear polarizer at angle $\theta$ has the Jones matrix</p>
      <div class="eq">$$P(\theta)=\begin{pmatrix}\cos^2\theta & \sin\theta\cos\theta\\ \sin\theta\cos\theta & \sin^2\theta\end{pmatrix}$$</div>
      <p>A retarder with retardance $\delta$ and fast axis at $\theta$ is</p>
      <div class="eq">$$W(\theta,\delta)=R(-\theta)\begin{pmatrix}1&0\\0&e^{i\delta}\end{pmatrix}R(\theta)$$</div>
      <p>The output is simply $\mathbf{E}_{\rm out}=P(\theta_a)\,W(\theta,\delta)\,\mathbf{E}_{\rm in}$.</p>

      <h3>Malus' law</h3>
      <p>If the input is linear at $\theta_0$ and there is no waveplate, the analyzer transmits</p>
      <div class="eq">$$I=I_0\cos^2(\theta_a-\theta_0)$$</div>
      <p>The waveplate is what makes the curve non-trivial: a quarter-wave plate turns linear into circular, a half-wave plate rotates the linear direction.</p>

      <h3>Reading the ellipse</h3>
      <p>From the Stokes parameters</p>
      <div class="eq">$$S_0=|E_x|^2+|E_y|^2,\quad S_1=|E_x|^2-|E_y|^2,\quad S_2=2\,\mathrm{Re}(E_xE_y^*),\quad S_3=-2\,\mathrm{Im}(E_xE_y^*)$$</div>
      <p>the ellipticity angle and orientation follow:</p>
      <div class="eq">$$\chi=\tfrac12\arcsin(S_3/S_0),\qquad \psi=\tfrac12\arctan(S_2/S_1)$$</div>
      <p>$\chi=0$ is linear, $\chi=\pm45^\circ$ is circular.</p>

      <div class="callout"><span class="ico">◈</span><span>Waveplates are cut from birefringent crystals such as quartz or calcite. The ordinary and extraordinary axes see different refractive indices, so one polarization accumulates phase more slowly than the other.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the source to 0°, the plate to 45° and retardance to 0.25 λ. The output is circular, so rotating the analyzer leaves the transmission constant at 50 %. Then change the retardance to 0.5 λ and watch the linear state rotate.</span></div>
    `;
  }
}
