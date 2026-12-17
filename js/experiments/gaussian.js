// ============================================================
//  Gaussian beam propagation and focusing
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import {
  fmt, clamp, rayleigh, divergence, lensTransform, wavelengthToHex, wavelengthToRGB,
} from "../physics.js";

const SCALE = 1.8; // scene units per metre
const X0 = -2.95;   // waist position on the table

function beamMesh(N, RSEG) {
  const positions = new Float32Array(N * RSEG * 3);
  const indices = [];
  for (let i = 0; i < N - 1; i++) {
    for (let j = 0; j < RSEG; j++) {
      const j2 = (j + 1) % RSEG;
      const a = i * RSEG + j, b = i * RSEG + j2;
      const c = (i + 1) * RSEG + j, d = (i + 1) * RSEG + j2;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

export default class Gaussian {
  static meta = {
    id: "gaussian",
    title: "Gaussian Beam & Lens",
    category: "BEAMS",
    group: "Beams & imaging",
    icon: "◁▷",
    tag: "waist · focusing",
    blurb:
      "A real laser beam is not a ray. It has a waist, a Rayleigh range and a divergence — and a single lens can squeeze it to a micrometre-scale focus.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { w0: 0.5, lambda: 632.8, lens: true, f: 0.15, d: 0.2, s: 0.8 };
    this.time = 0;
    this.N = 150;
    this.RSEG = 14;
    this.cameras = {
      perspective: { pos: [5.4, 4.2, 6.6], target: [-0.9, 0.95, 0] },
      top: { pos: [0.001, 9.5, 0.001], target: [-0.6, 0.5, 0] },
      side: { pos: [0.4, 2.6, 9.0], target: [-0.6, 0.95, 0] },
      focus: { pos: [2.8, 2.0, 4.2], target: [-0.4, 0.95, 0] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;
    this.laser = lab.laser({ x: -3.42, z: 0, rot: Math.PI / 2, wavelength: p.lambda, label: "Single-frequency laser" });
    this.lensObj = lab.lens({ x: X0 + p.d * SCALE, z: 0, rot: Math.PI / 2, radius: 0.34, label: null });
    this.lblLens = lab.label("Thin lens", [X0 + p.d * SCALE, 1.5, 0]);
    this.scr = lab.screen({ x: 1.4, z: 0, rot: -Math.PI / 4, w: 1.24, h: 1.1, label: null });
    this.lblScreen = lab.label("Beam profiler", [1.4, 1.7, 0]);
    this.lblWaist = lab.label("w₀", [X0, 1.45, 0]);
    this.sourceBeam = lab.beam([[-3.24, BEAM_Y, 0], [X0, BEAM_Y, 0]], {
      color: wavelengthToHex(p.lambda), radius: 0.02, photons: false,
    });

    // tapered volume
    this.geo = beamMesh(this.N, this.RSEG);
    this.beamMat = new THREE.MeshBasicMaterial({
      color: wavelengthToHex(p.lambda), transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    this.volume = new THREE.Mesh(this.geo, this.beamMat);
    this.volume.frustumCulled = false;
    lab.add(this.volume);

    this.core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 1, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    this.core.rotation.z = Math.PI / 2;
    lab.add(this.core);

    this.edgeGeos = [];
    this.edges = [];
    for (let k = 0; k < 4; k++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.N * 3), 3));
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({
        color: wavelengthToHex(p.lambda), transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      line.frustumCulled = false;
      lab.add(line);
      this.edgeGeos.push(g);
      this.edges.push(line);
    }

    this.refresh();
  }

  calc() {
    const p = this.params;
    const w0 = p.w0 * 1e-3;
    const lam = p.lambda * 1e-9;
    const zR = rayleigh(w0, lam);
    const theta = divergence(w0, lam);
    const d = p.d;
    const s = p.s;
    const zScreen = d + s;
    const t = lensTransform(w0, lam, d, p.f);
    const wScreenLens = p.lens ? this._wLens(zScreen, w0, lam, zR, t, d) : this._wFree(zScreen, w0, zR);
    const wFree = this._wFree(zScreen, w0, zR);
    return { w0, lam, zR, theta, d, s, zScreen, t, wScreenLens, wFree };
  }

  _wFree(z, w0, zR) { return w0 * Math.sqrt(1 + (z / zR) ** 2); }

  _wLens(z, w0, lam, zR, t, d) {
    if (z <= d) return this._wFree(z, w0, zR);
    const u = z - d;
    return t.w0p * Math.sqrt(1 + ((u - t.waistFromLens) / t.zRp) ** 2);
  }

  _radiusScene(wm) { return clamp(0.018 + wm * 1000 * 0.22, 0.018, 0.55); }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;
    const xLens = X0 + c.d * SCALE;
    const xScreen = X0 + c.zScreen * SCALE;

    if (this.lensObj) this.lensObj.visible = p.lens;
    if (this.lblLens) { this.lblLens.visible = p.lens; this.lblLens.position.set(xLens, 1.5, 0); }
    this.lensObj.position.x = xLens;
    if (this.lblScreen) this.lblScreen.position.set(xScreen, 1.72, 0);
    this.scr.group.position.x = xScreen;

    const col = wavelengthToHex(p.lambda);
    this.beamMat.color.setHex(col);
    this.sourceBeam?.setColor(col);
    for (const e of this.edges) e.material.color.setHex(col);

    // update tapered geometry
    const pos = this.geo.attributes.position;
    const N = this.N, RSEG = this.RSEG;
    const xStart = X0;
    const xEnd = xScreen;
    this.endX = xEnd;
    for (let i = 0; i < N; i++) {
      const x = xStart + (i / (N - 1)) * (xEnd - xStart);
      const z = (x - X0) / SCALE;
      const wm = p.lens ? this._wLens(z, c.w0, c.lam, c.zR, c.t, c.d) : this._wFree(z, c.w0, c.zR);
      const r = this._radiusScene(wm);
      for (let j = 0; j < RSEG; j++) {
        const a = (2 * Math.PI * j) / RSEG;
        const idx = (i * RSEG + j) * 3;
        pos.array[idx] = x;
        pos.array[idx + 1] = BEAM_Y + r * Math.cos(a);
        pos.array[idx + 2] = r * Math.sin(a);
      }
    }
    pos.needsUpdate = true;
    this.geo.computeBoundingSphere();

    // envelope guides
    const angles = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
    for (let k = 0; k < 4; k++) {
      const arr = this.edgeGeos[k].attributes.position.array;
      for (let i = 0; i < N; i++) {
        const x = xStart + (i / (N - 1)) * (xEnd - xStart);
        const z = (x - X0) / SCALE;
        const wm = p.lens ? this._wLens(z, c.w0, c.lam, c.zR, c.t, c.d) : this._wFree(z, c.w0, c.zR);
        const r = this._radiusScene(wm);
        arr[i * 3] = x;
        arr[i * 3 + 1] = BEAM_Y + r * Math.cos(angles[k]);
        arr[i * 3 + 2] = r * Math.sin(angles[k]);
      }
      this.edgeGeos[k].attributes.position.needsUpdate = true;
      this.edgeGeos[k].computeBoundingSphere();
    }

    this.core.position.set((xStart + xEnd) / 2, BEAM_Y, 0);
    this.core.scale.y = xEnd - xStart;
    this.core.material.color.setHex(col);

    this.drawScreen(c.wScreenLens);
    this.calcScreen = c.wScreenLens;
  }

  drawScreen(wm) {
    if (!this.scr) return;
    const { ctx, canvas } = this.scr;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = "#03060a";
    ctx.fillRect(0, 0, W, H);
    const [r, g, b] = wavelengthToRGB(this.params.lambda);
    const col = `${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0}`;
    const px = clamp((wm / 0.010) * (W / 2), 3, W * 0.48);
    const grad = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, px * 2.2);
    grad.addColorStop(0, `rgba(255,255,255,0.98)`);
    grad.addColorStop(0.18, `rgba(${col},0.9)`);
    grad.addColorStop(0.45, `rgba(${col},0.32)`);
    grad.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(120,180,200,0.18)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(W / 2, 20); ctx.lineTo(W / 2, H - 20); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(20, H / 2); ctx.lineTo(W - 20, H / 2); ctx.stroke();
    for (let i = 1; i <= 5; i++) {
      const rr = (i / 5) * (W / 2 - 8);
      ctx.beginPath(); ctx.arc(W / 2, H / 2, rr, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(220,240,255,0.75)";
    ctx.lineWidth = 2;
    const scale = W / 10;
    ctx.beginPath(); ctx.moveTo(18, H - 22); ctx.lineTo(18 + scale, H - 22); ctx.stroke();
    ctx.fillStyle = "rgba(200,225,240,0.8)";
    ctx.font = "500 14px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText("1 mm", 18, H - 28);
    ctx.fillStyle = "rgba(220,245,255,0.9)";
    ctx.font = "600 18px 'JetBrains Mono', monospace";
    ctx.textAlign = "right"; ctx.textBaseline = "bottom";
    ctx.fillText(`w = ${wm > 0.001 ? (wm * 1000).toFixed(3) : (wm * 1e6).toFixed(0)} ${wm > 0.001 ? "mm" : "µm"}`, W - 18, H - 22);
    this.scr.texture.needsUpdate = true;
  }

  controls() {
    return [
      { key: "w0", label: "Input waist w₀", min: 0.05, max: 2.0, step: 0.01, unit: "mm", digits: 2 },
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { type: "toggle", key: "lens", label: "Insert focusing lens", sub: "Toggle the thin lens in the beam" },
      { key: "f", label: "Focal length f", min: 0.03, max: 1.5, step: 0.01, unit: "m", digits: 2 },
      { key: "d", label: "Lens distance d", min: 0.02, max: 1.0, step: 0.01, unit: "m", digits: 2 },
      { key: "s", label: "Lens-to-screen distance", min: 0.02, max: 2.0, step: 0.01, unit: "m", digits: 2 },
    ];
  }

  onParam() { this.refresh(); }

  update() { /* steady-state beam */ }

  readouts() {
    const c = this.c;
    const p = this.params;
    const spot = c.wScreenLens * 1e6;
    return [
      { k: "Rayleigh range zR", v: fmt(c.zR * 1000, 1), unit: "mm" },
      { k: "Divergence θ", v: fmt(c.theta * 1000, 2), unit: "mrad" },
      { k: "Focused waist", v: p.lens ? fmt(c.t.w0p * 1e6, 0) : "—", unit: "µm", tone: "hot" },
      { k: "Spot on screen", v: spot > 1000 ? fmt(spot / 1000, 2) : fmt(spot, 0), unit: spot > 1000 ? "mm" : "µm", tone: "cool" },
    ];
  }

  plot() {
    const p = this.params;
    const c = this.c;
    const zEnd = c.zScreen;
    const withLens = [], free = [];
    for (let i = 0; i <= 240; i++) {
      const z = (i / 240) * zEnd;
      free.push([z, this._wFree(z, c.w0, c.zR) * 1000]);
      const w = p.lens ? this._wLens(z, c.w0, c.lam, c.zR, c.t, c.d) : this._wFree(z, c.w0, c.zR);
      withLens.push([z, w * 1000]);
    }
    return {
      title: "Beam radius along the bench",
      badge: p.lens ? "FOCUSING" : "FREE",
      xLabel: "distance from waist (m)",
      yLabel: "w (mm)",
      xRange: [0, zEnd],
      series: [
        { points: free, color: "#3f5872", width: 1.2, dashed: true, glow: false },
        { points: withLens, color: "#ff6b86", width: 1.9, glow: true },
      ],
      vlines: [{ x: c.d, color: "rgba(53,230,194,.45)" }],
      legend: [
        { label: "free space", color: "#3f5872" },
        { label: "with lens", color: "#ff6b86" },
      ],
      caption: p.lens
        ? `Lens at d = ${c.d.toFixed(2)} m, f = ${p.f.toFixed(2)} m. The new waist is ${(c.t.w0p * 1e6).toFixed(0)} µm, located ${(c.t.waistFromLens * 1000).toFixed(0)} mm after the lens.`
        : "No lens: the beam simply diverges with half-angle θ = λ/(πw₀).",
      fmtX: (v) => v.toFixed(2),
      fmtY: (v) => v.toFixed(2),
    };
  }

  insight() {
    const c = this.c;
    const p = this.params;
    const confocal = 2 * c.zR;
    if (!p.lens) {
      return `Free-space beam: the Rayleigh range is <b>${(c.zR * 1000).toFixed(1)} mm</b> and the confocal parameter is <b>${(confocal * 1000).toFixed(0)} mm</b>.
        At the screen, w = <b>${(c.wFree * 1000).toFixed(3)} mm</b>. Add the lens to see how a focused beam trades width for depth of focus.`;
    }
    const depth = 2 * c.t.zRp;
    return `The lens transforms the waist to <b>${(c.t.w0p * 1e6).toFixed(0)} µm</b> at <b>${(c.t.waistFromLens * 1000).toFixed(0)} mm</b> after the lens.
      Around that focus the beam stays narrow over a depth of focus of only <b>${(depth * 1000).toFixed(1)} mm</b>.
      This is the central trade-off in laser focusing: a smaller spot means a shorter working range.`;
  }

  theory() {
    return String.raw`
      <h3>The Gaussian beam</h3>
      <p>A stable laser cavity produces a transverse mode with a Gaussian intensity profile. At distance $z$ from the waist,</p>
      <div class="eq">$$w(z)=w_0\sqrt{1+\left(\frac{z}{z_R}\right)^2},\qquad z_R=\frac{\pi w_0^2}{\lambda}$$</div>
      <p>The Rayleigh range $z_R$ is the distance over which the beam area doubles. The far-field divergence is</p>
      <div class="eq">$$\theta=\frac{\lambda}{\pi w_0}$$</div>
      <p>A small waist therefore implies a large divergence. You can focus a beam very tightly, but only over a short distance.</p>

      <h3>Lens transformation</h3>
      <p>Use the complex beam parameter</p>
      <div class="eq">$$q(z)=z+i z_R,\qquad \frac{1}{q'}=\frac{1}{q}-\frac{1}{f}$$</div>
      <p>with $q'=z'+i z_R'$. The new waist is</p>
      <div class="eq">$$w_0'=\sqrt{\frac{\lambda z_R'}{\pi}},\qquad z'_{\rm waist}=-z'$$</div>
      <p>For a collimated input ($z_R\gg f$), this reduces to the familiar focusing law</p>
      <div class="eq">$$w_0'\approx\frac{\lambda f}{\pi w_0}$$</div>
      <p>and the focused spot sits at the focal plane. The depth of focus is $2z_R'$.</p>

      <h3>Why this matters</h3>
      <p>In laser cutting, microscopy, fibre coupling and optical trapping, the intensity is $I(r)=I_0e^{-2r^2/w^2}$. The peak intensity scales as $1/w^2$, so halving the spot quadruples the intensity — but it also halves the working distance. The two sliders on the left let you explore that trade-off directly.</p>

      <div class="callout"><span class="ico">◈</span><span>A 1 mm beam at 632.8 nm has $z_R\approx1.24$ m: it stays nearly collimated across a whole optical table. That is why lasers make good pointers and bad flashlights.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set w₀ = 1 mm and f = 150 mm. Note the focused waist. Now reduce w₀ to 0.2 mm. The focus gets bigger, not smaller — because the beam is diverging strongly when it reaches the lens.</span></div>
    `;
  }
}
