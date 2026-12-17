// ============================================================
//  He–Ne laser: gain, threshold and output coupling
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, clamp } from "../physics.js";

export default class HeNe {
  static meta = {
    id: "hene",
    title: "He–Ne Laser Gain",
    category: "RESONATORS",
    group: "Resonators & gain",
    icon: "◉",
    tag: "threshold · gain",
    blurb:
      "Pump a helium–neon plasma tube and cross the lasing threshold. Too little gain and the beam dies; too much output coupling and you throw photons away.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      pump: 80,
      L: 0.3,
      T: 2.0,
      alpha: 0.2,
    };
    this.time = 0;
    this.cameras = {
      perspective: { pos: [6.4, 4.8, 6.6], target: [0, 0.95, 0] },
      top: { pos: [0.001, 10.5, 0.001], target: [0, 0.5, 0] },
      side: { pos: [0.4, 3.4, 10.4], target: [0, 0.95, 0] },
      focus: { pos: [4.6, 2.4, 4.6], target: [1.6, 0.95, 0] },
    };
  }

  build() {
    const lab = this.lab;
    this.len = 1.2 + this.params.L * 2.4;

    this.gain = lab.gainTube({
      x: 0, z: 0, rot: Math.PI / 2, length: this.len, radius: 0.13,
      color: 0xff5b7d, label: "He–Ne plasma tube",
    });

    this.mL = lab.mirror({ x: -this.len / 2, z: 0, rot: Math.PI / 2, radius: 0.3, label: null });
    this.mR = lab.mirror({ x: this.len / 2, z: 0, rot: -Math.PI / 2, radius: 0.3, label: null });
    this.lblL = lab.label("HR mirror", [-this.len / 2, 1.5, 0]);
    this.lblR = lab.label("Output coupler", [this.len / 2, 1.5, 0]);

    // electrodes
    this.electrodes = [];
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xa06a3c, metalness: 0.9, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.02, 8, 24), ringMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = s * this.len * 0.33;
      ring.position.y = BEAM_Y;
      lab.add(ring);
      this.electrodes.push(ring);
    }

    // power supply
    this.psu = lab.boxAt(-1.7, 1.35, 0.72, 0.52, 0.6, 0x1a2633, "HV / RF supply");
    const psuLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.02),
      new THREE.MeshBasicMaterial({ color: 0x35e6c2, toneMapped: false }));
    psuLed.position.set(-1.7, BEAM_Y + 0.16, 1.06);
    lab.add(psuLed);

    this.det = lab.detector({ x: 3.35, z: 0, rot: -Math.PI / 2, label: "Optical power meter", title: "OUTPUT" });

    this.beam = lab.beam([[this.len / 2 + 0.03, BEAM_Y, 0], [3.18, BEAM_Y, 0]], {
      color: 0xff3155, radius: 0.026, speed: 3.0,
    });

    this.refresh();
  }

  calc() {
    const p = this.params;
    const L = p.L;
    const Tf = p.T / 100;
    const A = (p.alpha / 100) * L;
    const G = 0.06 * (p.pump / 100) * L;
    const denom = A + Tf / 2;
    const ratio = denom > 0 ? G / denom : 0;
    const Pout = Math.max(0, 1200 * (Tf / 2) * (ratio - 1)); // mW
    const pth = (denom / (0.06 * L)) * 100;
    const slope = denom > 0 ? (1200 * (Tf / 2) * (0.06 * L)) / denom / 100 : 0; // mW per % pump
    // The optimum coupling only exists when the gain beats the fixed loss.
    const topt = G > A ? 2 * (Math.sqrt(G * A) - A) * 100 : NaN; // %
    return { L, Tf, A, G, Pout, pth, slope, topt, lasing: G > denom };
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;
    const len = 1.2 + p.L * 2.4;
    if (Math.abs(len - this.len) > 1e-4) {
      this.len = len;
      this.gain.setLength(len);
      this.mL.position.x = -len / 2;
      this.mR.position.x = len / 2;
      this.lblL.position.x = -len / 2;
      this.lblR.position.x = len / 2;
      this.electrodes[0].position.x = -len * 0.33;
      this.electrodes[1].position.x = len * 0.33;
      this.beam.setPath([[len / 2 + 0.03, BEAM_Y, 0], [3.18, BEAM_Y, 0]]);
    }

    const pump = p.pump / 100;
    const on = c.lasing ? 1 : 0.35;
    this.gain.setGlow(clamp(pump * on, 0, 1));
    const inten = clamp(c.Pout / 8, 0, 1);
    this.beam.setIntensity(0.08 + inten * 0.95);
    this.det.draw(c.Pout, "mW", c.lasing ? "LASING" : "BELOW THRESHOLD");
  }

  controls() {
    return [
      { key: "pump", label: "Discharge pump", sub: "fraction of the nominal excitation", min: 0, max: 150, step: 1, unit: "%", digits: 0 },
      { key: "L", label: "Tube length L", min: 0.1, max: 0.8, step: 0.01, unit: "m", digits: 2 },
      { key: "T", label: "Output coupling T", min: 0.1, max: 8, step: 0.1, unit: "%", digits: 1 },
      { key: "alpha", label: "Distributed loss α", min: 0.02, max: 0.6, step: 0.01, unit: "%/m", digits: 2 },
    ];
  }

  onParam() { this.refresh(); }

  update(dt) {
    this.time += dt;
    const c = this.c;
    if (!c) return;
    const shimmer = 0.94 + 0.06 * Math.sin(this.time * 9.0) + 0.03 * Math.sin(this.time * 23.0);
    this.gain.setGlow(clamp((this.params.pump / 100) * (c.lasing ? 1 : 0.35) * shimmer, 0, 1));
    this.beam.setIntensity(clamp(0.08 + (c.Pout / 8) * 0.95 * (0.96 + 0.04 * Math.sin(this.time * 17)), 0, 1));
  }

  readouts() {
    const c = this.c;
    return [
      { k: "Output power", v: fmt(c.Pout, 1), unit: "mW", tone: c.lasing ? "hot" : "warn" },
      { k: "Threshold pump", v: c.pth > 150 ? "> 150" : fmt(c.pth, 0), unit: "%", tone: c.pth > 150 ? "warn" : undefined },
      { k: "Single-pass gain", v: fmt(c.G * 100, 3), unit: "%" },
      { k: "Slope efficiency", v: fmt(c.slope, 2), unit: "mW/%", tone: "cool" },
    ];
  }

  plot() {
    const p = this.params;
    const pts = [];
    for (let i = 0; i <= 260; i++) {
      const T = 0.05 + (i / 260) * 8;
      const Tf = T / 100;
      const A = (p.alpha / 100) * p.L;
      const G = 0.06 * (p.pump / 100) * p.L;
      const P = Math.max(0, 1200 * (Tf / 2) * (G / (A + Tf / 2) - 1));
      pts.push([T, P]);
    }
    const c = this.c;
    return {
      title: "Output power vs output coupling",
      badge: c.lasing ? "LASING" : "OFF",
      xLabel: "output coupling T (%)",
      yLabel: "P (mW)",
      xRange: [0, 8],
      series: [{ points: pts, color: "#ff6b86", width: 1.8 }],
      vlines: isFinite(c.topt) ? [{ x: c.topt, color: "rgba(53,230,194,.55)" }] : [],
      marker: { x: p.T, y: c.Pout, color: "#ffffff" },
      caption: isFinite(c.topt)
        ? `Optimum coupling for this gain is T ≈ ${c.topt.toFixed(2)} %. Below it you waste available gain; above it you lose photons through the mirror faster than the tube can replace them.`
        : "This tube is below threshold, so the power stays at zero for every coupling. Raise the pump first, then look for the peak.",
      fmtX: (v) => v.toFixed(1),
      fmtY: (v) => v.toFixed(1),
    };
  }

  insight() {
    const c = this.c;
    const p = this.params;
    if (!c.lasing) {
      if (c.pth > 150) {
        return `The losses are too large for this pump range: threshold would need <b>${c.pth.toFixed(0)} %</b> of pump, and the slider stops at 150 %.
          Lower the output coupling T or the distributed loss α to bring the threshold back into range.`;
      }
      return `The tube is <b>below threshold</b>: the small-signal gain ${(c.G * 100).toFixed(2)} % is smaller than the round-trip loss ${((c.A + c.Tf / 2) * 100).toFixed(2)} %.
        Raise the pump above <b>${c.pth.toFixed(0)} %</b> to start lasing.`;
    }
    return `You are <b>${(p.pump - c.pth).toFixed(0)} percentage points</b> above threshold. The output coupler transmits
      <b>${p.T.toFixed(2)} %</b> per pass; the curve peaks near <b>${c.topt.toFixed(2)} %</b>, where the extracted power is maximised.`;
  }

  theory() {
    return String.raw`
      <h3>Population inversion</h3>
      <p>A He–Ne tube is a mixture of helium and neon. An electrical discharge excites helium atoms into the $2^1S$ and $2^3S$ metastable states. Those states lie close to the neon $3s$ and $2s$ levels, so collisions transfer energy efficiently. Neon then emits at 632.8 nm on the $3s_2\to2p_4$ transition.</p>
      <p>Amplification requires a population inversion, $N_2>N_1$ (more atoms in the upper level). The small-signal gain coefficient is</p>
      <div class="eq">$$\gamma_0(\nu)=\sigma_{21}\,\Delta N$$</div>
      <p>and the single-pass gain is $G=\gamma_0 L$. In this model the pump sets $\gamma_0$ linearly: $\gamma_0\propto P_{\rm pump}$.</p>

      <h3>Threshold</h3>
      <p>A round trip must more than replace its losses. With mirror transmission $T$, distributed loss $\alpha$ and length $L$:</p>
      <div class="eq">$$2\gamma_0 L \;>\; 2\alpha L + T$$</div>
      <p>so the threshold gain per unit length is</p>
      <div class="eq">$$\gamma_{\rm th}=\alpha+\frac{T}{2L}$$</div>
      <p>Below it, spontaneous emission dominates and you have a glow discharge, not a laser.</p>

      <h3>Output power</h3>
      <p>Above threshold the gain is clamped at the threshold value, and the useful output is</p>
      <div class="eq">$$P_{\rm out}\approx I_s A\,\frac{T}{2}\left(\frac{\gamma_0}{\alpha+T/2L}-1\right)$$</div>
      <p>where $I_s$ is the saturation intensity and $A$ the mode area. There is an optimum output coupling: too little $T$ and the photons never leave the cavity; too much and the losses push the laser back below threshold.</p>
      <div class="eq">$$T_{\rm opt}=2\left(\sqrt{\gamma_0\alpha}-\alpha\right)$$</div>

      <div class="callout"><span class="ico">◈</span><span>A real 1 mW He–Ne consumes tens of watts of electrical power. The wall-plug efficiency is only a few parts in $10^4$ — but the beam is spectrally pure and spatially coherent, which is what matters.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set the pump just above threshold, then sweep the output coupling. Watch the power collapse once T exceeds the available gain. Then find the peak of the P–T curve and compare it with the green optimum marker.</span></div>
    `;
  }
}
