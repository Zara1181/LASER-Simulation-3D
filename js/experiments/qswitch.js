// ============================================================
//  Q-switched laser — pulse energy, peak power, pulse train
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt } from "../physics.js";

export default class QSwitch {
  static meta = {
    id: "qswitch",
    title: "Q-Switched Laser",
    category: "RESONATORS",
    group: "Resonators & gain",
    icon: "⚡",
    tag: "pulses · peak power",
    blurb:
      "Hold the cavity Q low while the gain medium stores energy, then switch it open. The stored inversion dumps into one giant nanosecond pulse.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = {
      pump: 20,      // W
      rep: 10,       // kHz
      width: 12,     // ns
      qswitch: true,
    };
    this.time = 0;
    this.scopeAcc = 0;
    this.cameras = {
      perspective: { pos: [7.6, 4.8, 7.4], target: [0.2, 0.95, -0.3] },
      top: { pos: [0.001, 10.6, 0.001], target: [0.1, 0.5, -0.4] },
      side: { pos: [0.4, 3.1, 9.6], target: [0.2, 0.95, -0.3] },
      focus: { pos: [3.8, 2.3, 3.9], target: [0.15, 0.98, 0] },
    };
  }

  calc() {
    const p = this.params;
    const slope = 0.12;                       // optical slope efficiency
    const extraction = p.qswitch ? 1.0 : 0.78;
    const pAvg = p.pump * slope * extraction;
    const widthEff = p.qswitch ? p.width : Math.max(80, p.width * 4);
    const ePulse = pAvg / (p.rep * 1000);
    const pPeak = ePulse / (widthEff * 1e-9);
    const duty = p.rep * 1000 * widthEff * 1e-9;
    return { pAvg, ePulse, pPeak, duty, widthEff, slope };
  }

  build() {
    const lab = this.lab;
    const p = this.params;
    const cavityColor = 0xff4d6d;

    // pump diode, aimed diagonally at the gain medium
    const pumpRot = Math.atan2(3.0, 1.4);
    this.pumpLaser = lab.laser({
      x: -3.6, z: -1.4, rot: pumpRot, color: 0x8a5cff,
      wavelength: 808, label: "808 nm pump diode", bodyColor: 0x16142a,
    });

    // rear mirror
    this.rear = lab.mirror({ x: -1.9, z: 0, rot: -Math.PI / 2, label: "Rear mirror · HR" });

    // gain medium
    this.gain = lab.gainTube({
      x: -0.85, z: 0, rot: Math.PI / 2, length: 1.4, radius: 0.11,
      color: 0xff5b7d, label: "Nd:YAG gain medium",
    });

    // acousto-optic Q-switch: an open frame so the cavity beam stays visible
    const aom = new THREE.Group();
    aom.position.set(0.2, BEAM_Y, 0);
    const aomMat = new THREE.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.88, roughness: 0.3 });
    for (const s of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.38, 0.34), aomMat);
      bar.position.x = s * 0.15;
      aom.add(bar);
    }
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.34), aomMat);
    topBar.position.y = 0.16;
    aom.add(topBar);
    const crystal = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.2, 0.2),
      new THREE.MeshStandardMaterial({
        color: 0xa8e6ff, metalness: 0.1, roughness: 0.04, transparent: true,
        opacity: 0.25, emissive: 0x0b3a4a, emissiveIntensity: 0.9, depthWrite: false,
      })
    );
    aom.add(crystal);
    const rf = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.16), aomMat);
    rf.position.set(0.28, -0.06, 0.18);
    aom.add(rf);
    const post = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.035, BEAM_Y - 0.18, 8), aomMat
    );
    post.position.y = -(BEAM_Y + 0.18) / 2 + 0.09;
    aom.add(post);
    lab.add(aom);
    this.aom = aom;
    lab.label("AOM Q-switch", [0.2, BEAM_Y + 0.52, 0]);

    // RF driver with a status LED
    const driver = new THREE.Group();
    driver.position.set(0.2, 0.0, 0.62);
    const driverBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 0.16, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x121b27, metalness: 0.8, roughness: 0.4 })
    );
    driverBody.position.y = 0.08;
    driver.add(driverBody);
    this.ledMat = new THREE.MeshBasicMaterial({ color: 0x54ff9a, toneMapped: false });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), this.ledMat);
    led.position.set(0.16, 0.13, 0.16);
    driver.add(led);
    lab.add(driver);
    lab.label("RF driver", [0.2, 0.32, 0.62], "dim");

    // output coupler
    this.oc = lab.mirror({ x: 1.28, z: 0, rot: -Math.PI / 2, label: "Output coupler · 80% R" });

    // detector
    this.det = lab.detector({ x: 2.8, z: 0, rot: -Math.PI / 2, label: "Fast photodiode", title: "AVG POWER" });

    // pulse monitor / oscilloscope
    this.scope = lab.screen({
      x: 1.7, z: -1.75, rot: 0.28, w: 1.8, h: 1.08, label: "Pulse monitor",
    });

    // beams
    this.pumpBeam = lab.beam(
      [[-3.44, BEAM_Y, -1.32], [-0.92, BEAM_Y, -0.06]],
      { color: 0x8a5cff, radius: 0.02, photonCount: 18 }
    );
    this.cavityBeam = lab.beam(
      [[-1.86, BEAM_Y, 0], [1.28, BEAM_Y, 0]],
      { color: cavityColor, radius: 0.022, photonCount: 22 }
    );
    this.outBeam = lab.beam(
      [[1.28, BEAM_Y, 0], [2.66, BEAM_Y, 0]],
      { color: cavityColor, radius: 0.025, photonCount: 26 }
    );

    this.refresh();
    this.drawScope();
  }

  controls() {
    return [
      { key: "pump", label: "Pump power", sub: "Diode power delivered to the gain medium", min: 2, max: 60, step: 0.5, unit: "W", digits: 1 },
      { key: "rep", label: "Pulse repetition rate", min: 0.5, max: 50, step: 0.5, unit: "kHz", digits: 1 },
      { key: "width", label: "Q-switched pulse width", min: 2, max: 40, step: 0.5, unit: "ns", digits: 1 },
      { type: "toggle", key: "qswitch", label: "Q-switch enabled", sub: "Off = long free-running pulses" },
    ];
  }

  onParam() { this.refresh(); }

  update(dt) {
    this.time += dt;
    this.refresh();
    const c = this.c;
    const widthVis = this.params.qswitch ? 0.045 : 0.13;
    const phase = (this.time * 0.85) % 1;
    const flash = Math.exp(-Math.pow((phase - 0.18) / widthVis, 2));
    const amp = this.params.qswitch ? 1.0 : 0.5;
    this.cavityBeam.setIntensity(0.18 + 0.82 * flash * amp);
    this.outBeam.setIntensity(0.05 + 0.95 * flash * amp);
    this.gain.setGlow(0.35 + 0.65 * flash * amp);
    this.ledMat.color.setHex(flash > 0.25 ? 0x9dffcf : 0x1f6b4a);
    this.scopeAcc += dt;
    if (this.scopeAcc > 0.06) {
      this.scopeAcc = 0;
      this.drawScope();
    }
  }

  refresh() {
    const c = this.calc();
    this.c = c;
    this.cavityBeam.setColor(0xff4d6d);
    this.outBeam.setColor(0xff4d6d);

    const unit = c.pAvg >= 1 ? "W" : "mW";
    const avg = c.pAvg >= 1 ? c.pAvg.toFixed(2) : (c.pAvg * 1000).toFixed(1);
    const peakTxt = c.pPeak >= 1e6
      ? `${(c.pPeak / 1e6).toFixed(1)} MW`
      : `${(c.pPeak / 1e3).toFixed(1)} kW`;
    this.det.draw(avg, unit, `PEAK ${peakTxt}`);
  }

  drawScope() {
    if (!this.scope) return;
    const { ctx, canvas } = this.scope;
    const W = canvas.width, H = canvas.height;
    const c = this.c;
    ctx.fillStyle = "#02070a";
    ctx.fillRect(0, 0, W, H);

    // grid
    ctx.strokeStyle = "rgba(60,130,105,0.13)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += W / 10) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += H / 6) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(84,255,154,0.22)";
    ctx.beginPath(); ctx.moveTo(0, H - 34); ctx.lineTo(W, H - 34); ctx.stroke();

    const nPulses = 5;
    const baseY = H - 34;
    const topY = 34;
    for (let i = 0; i < nPulses; i++) {
      const x = (i + 0.38) * (W / nPulses);
      const h = topY + (this.params.qswitch ? 0 : 34);
      // narrow pulse spike with a little shoulder
      ctx.save();
      ctx.strokeStyle = "#54ff9a";
      ctx.shadowColor = "#54ff9a";
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x - 7, baseY);
      ctx.lineTo(x - 1.5, h);
      ctx.lineTo(x, h - 3);
      ctx.lineTo(x + 1.5, h);
      ctx.lineTo(x + 7, baseY);
      ctx.stroke();
      ctx.restore();
    }

    // sweep cursor
    const sx = ((this.time * 0.35) % 1) * W;
    ctx.strokeStyle = "rgba(53,230,194,0.4)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(sx, 8); ctx.lineTo(sx, H - 34); ctx.stroke();

    ctx.fillStyle = "rgba(140,210,180,0.75)";
    ctx.font = "500 15px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText(`${this.params.rep.toFixed(1)} kHz · ${c.widthEff.toFixed(0)} ns`, 12, 10);
    ctx.textAlign = "right";
    ctx.fillText(`${(c.duty * 100).toFixed(3)}% duty`, W - 12, 10);
    ctx.textBaseline = "bottom";
    ctx.fillStyle = "rgba(110,180,150,0.6)";
    ctx.font = "500 12px 'JetBrains Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText("TIME →", 12, H - 8);
    ctx.textAlign = "right";
    ctx.fillText(this.params.qswitch ? "Q-SWITCHED" : "FREE-RUNNING", W - 12, H - 8);
    this.scope.texture.needsUpdate = true;
  }

  readouts() {
    const c = this.c;
    return [
      { k: "Average power", v: c.pAvg >= 1 ? fmt(c.pAvg, 2) : fmt(c.pAvg * 1000, 1), unit: c.pAvg >= 1 ? "W" : "mW" },
      { k: "Pulse energy", v: c.ePulse >= 1e-3 ? fmt(c.ePulse * 1e3, 2) : fmt(c.ePulse * 1e6, 1), unit: c.ePulse >= 1e-3 ? "mJ" : "µJ", tone: "hot" },
      { k: "Peak power", v: c.pPeak >= 1e6 ? fmt(c.pPeak / 1e6, 2) : fmt(c.pPeak / 1e3, 1), unit: c.pPeak >= 1e6 ? "MW" : "kW", tone: "hot" },
      { k: "Pulse width", v: fmt(c.widthEff, 1), unit: "ns" },
      { k: "Repetition rate", v: fmt(this.params.rep, 1), unit: "kHz" },
      { k: "Duty cycle", v: c.duty * 100 < 0.001 ? "<0.001" : fmt(c.duty * 100, 3), unit: "%" },
    ];
  }

  plot() {
    const c = this.c;
    const pts = [];
    const maxE = c.pAvg / 1000; // at 1 kHz, in J
    for (let i = 0; i <= 320; i++) {
      const f = 0.5 + (i / 320) * 49.5;
      pts.push([f, (c.pAvg / (f * 1000)) * 1e6]);
    }
    return {
      title: "Pulse energy vs repetition rate",
      badge: "LIVE",
      xLabel: "repetition rate (kHz)",
      yLabel: "E (µJ)",
      xRange: [0, 50],
      yRange: [0, Math.max(10, maxE * 1e6 * 1.1)],
      series: [{ points: pts, color: "#ff7d9c", width: 1.8, fill: "rgba(255,125,156,0.06)" }],
      marker: { x: this.params.rep, y: c.ePulse * 1e6, color: "#ffffff" },
      caption: `Average power is fixed by the pump, so pulse energy falls as 1/f. Peak power = E/τ, which is why Q-switching concentrates the same energy into a huge transient.`,
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(0),
    };
  }

  insight() {
    const c = this.c;
    const eTxt = c.ePulse >= 1e-3 ? `${(c.ePulse * 1e3).toFixed(2)} mJ` : `${(c.ePulse * 1e6).toFixed(0)} µJ`;
    const dutyPct = c.duty * 100;
    const dutyTxt = dutyPct < 0.001 ? "The duty cycle is below 0.001%" : `The duty cycle is only ${dutyPct.toFixed(3)}%`;
    return `The cavity stores <b>${eTxt}</b> per pulse and releases it in <b>${c.widthEff.toFixed(1)} ns</b>, giving a peak power of <b>${c.pPeak >= 1e6 ? (c.pPeak / 1e6).toFixed(1) + " MW" : (c.pPeak / 1e3).toFixed(1) + " kW"}</b>.
      ${dutyTxt}, so the gain medium has almost the whole period to recover. Turn the Q-switch off and the same average power spreads into much longer, lower peaks.`;
  }

  footer() {
    const c = this.c;
    return { left: `P_avg = ${c.pAvg.toFixed(2)} W · f = ${this.params.rep.toFixed(1)} kHz`, right: `${(c.duty * 100).toFixed(3)}% duty · τ = ${c.widthEff.toFixed(0)} ns` };
  }

  theory() {
    return String.raw`
      <h3>Why Q-switching makes giant pulses</h3>
      <p>A laser amplifier can store energy in the population inversion for only as long as spontaneous emission lets it. If the cavity is held at low $Q$ — for example by diffracting the beam out with an acousto-optic modulator — the field cannot build up, so stimulated emission is suppressed and the inversion keeps growing.</p>
      <p>When the Q-switch opens, the cavity loss drops abruptly. The stored energy dumps into the existing cavity field in a few round trips:</p>
      <div class="eq">$$E_{\rm pulse}\approx\eta_{\rm ext}\,P_{\rm pump}\,\Delta t_{\rm store}$$</div>
      <p>and the peak power is that energy divided by the pulse duration:</p>
      <div class="eq">$$P_{\rm peak}=\frac{E_{\rm pulse}}{\tau}\qquad P_{\rm avg}=E_{\rm pulse}f_{\rm rep}$$</div>
      <p>Duty cycle is the fraction of time the laser is actually emitting:</p>
      <div class="eq">$$D=f_{\rm rep}\tau$$</div>
      <p>A 10 ns pulse at 10 kHz has $D=10^{-4}$: the peak power is ten thousand times the average.</p>

      <h3>Rate equations</h3>
      <p>The inversion $N$ and photon number $\phi$ obey</p>
      <div class="eq">$$\frac{dN}{dt}=R_p-\frac{N}{\tau_f}-\sigma c N\phi$$</div>
      <div class="eq">$$\frac{d\phi}{dt}=\sigma c N\phi-\frac{\phi}{\tau_c}$$</div>
      <p>During the open-Q pulse, the photon term dominates, so $N$ is depleted faster than the pump can refill it. The result is a short, intense spike. After the pulse the inversion is below threshold and the laser waits for the next pump cycle.</p>

      <h3>The acousto-optic switch</h3>
      <p>A radio-frequency acoustic wave in a crystal creates a moving index grating. Light diffracts out of the cavity into a first order, so the cavity sees high loss. Removing the RF drive restores the cavity in microseconds — far faster than the nanosecond pulse that follows.</p>

      <div class="callout"><span class="ico">◈</span><span>This is how laser rangefinders, LiDAR, micromachining and tattoo removal get megawatts from a palm-sized head. The pulse is too short for the eye to track, but the peak intensity can ionise air.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> lower the repetition rate. The average power stays roughly constant but each pulse carries more energy. Then shorten the pulse width — the peak power climbs while the pulse energy is unchanged.</span></div>
    `;
  }
}
