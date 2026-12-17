// ============================================================
//  Diffraction grating
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, rad, deg, sinc, wavelengthToRGB, wavelengthToHex, wavelengthToHex as hex } from "../physics.js";

const SW = 4.4, SH = 1.4;
const CW = 1000, CH = 318;

export default class Grating {
  static meta = {
    id: "grating",
    title: "Diffraction Grating",
    category: "DIFFRACTION",
    group: "Diffraction & gratings",
    icon: "≡",
    tag: "orders · dispersion",
    blurb:
      "Thousands of parallel slits turn a single beam into a fan of discrete orders. The angle of each order gives the wavelength to extraordinary precision.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { lambda: 632.8, lines: 600, N: 200, L: 1.4 };
    this.cameras = {
      perspective: { pos: [7.8, 5.0, 7.0], target: [0.8, 0.95, 0] },
      top: { pos: [0.001, 11.5, 0.001], target: [0.6, 0.5, 0] },
      side: { pos: [0.4, 3.4, 10.4], target: [0.6, 0.95, 0] },
      focus: { pos: [6.0, 2.6, 4.2], target: [2.6, 0.95, 0] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;
    this.laser = lab.laser({ x: -3.6, z: 0, rot: Math.PI / 2, wavelength: p.lambda, label: "Laser" });

    // grating plate
    const { canvas, ctx } = document.createElement("canvas").getContext ? (() => {
      const c = document.createElement("canvas"); c.width = 512; c.height = 512;
      return { canvas: c, ctx: c.getContext("2d") };
    })() : {};
    ctx.fillStyle = "#071019"; ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 256; i++) {
      ctx.fillStyle = i % 2 ? "rgba(90,170,210,0.35)" : "rgba(10,22,32,0.5)";
      ctx.fillRect(i * 2, 0, 1, 512);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const gGroup = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    plate.rotation.y = Math.PI / 2;
    plate.position.y = BEAM_Y;
    gGroup.add(plate);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.02, 1.02),
      new THREE.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.8, roughness: 0.4 }));
    frame.position.y = BEAM_Y;
    gGroup.add(frame);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, BEAM_Y, 10),
      new THREE.MeshStandardMaterial({ color: 0x1b2736, metalness: 0.8, roughness: 0.35 }));
    post.position.y = BEAM_Y / 2;
    gGroup.add(post);
    lab.add(gGroup);
    lab.label("Diffraction grating", [0, 1.95, 0]);

    this.scr = lab.screen({ x: 2.5, z: 0, rot: Math.PI / 2, w: SW, h: SH, label: null });
    this.lblScreen = lab.label("Grating spectrometer screen", [2.5, BEAM_Y + SH / 2 + 0.25, 0]);

    this.inBeam = lab.beam([[-3.42, BEAM_Y, 0], [0.02, BEAM_Y, 0]], {
      color: wavelengthToHex(p.lambda), radius: 0.024,
    });
    this.orderBeams = [];
    for (let m = -6; m <= 6; m++) {
      const b = lab.beam([[0.05, BEAM_Y, 0], [2.48, BEAM_Y, 0]], {
        color: wavelengthToHex(p.lambda), radius: m === 0 ? 0.03 : 0.022, photons: m === 0,
      });
      b.order = m;
      b.setVisible = (v) => { b.group.visible = v; };
      this.orderBeams.push(b);
    }

    this.refresh();
  }

  calc() {
    const p = this.params;
    const d = 1e6 / p.lines; // nm
    const lam = p.lambda;
    const mmax = Math.floor(d / lam);
    const orders = [];
    for (let m = -mmax; m <= mmax; m++) {
      const s = (m * lam) / d;
      if (Math.abs(s) > 1) continue;
      const th = Math.asin(s);
      orders.push({ m, th, I: 1 / (1 + 0.6 * m * m) });
    }
    const screenX = 0.7 + p.L * 1.15;
    return { d, lam, mmax, orders, screenX };
  }

  refresh() {
    const p = this.params;
    const c = this.calc();
    this.c = c;
    const col = wavelengthToHex(p.lambda);
    this.inBeam.setColor(col);
    this.scr.group.position.x = c.screenX;
    this.lblScreen.position.set(c.screenX, BEAM_Y + SH / 2 + 0.25, 0);

    for (const b of this.orderBeams) {
      const o = c.orders.find((q) => q.m === b.order);
      if (!o) { b.group.visible = false; continue; }
      const zEnd = (c.screenX - 0.05) * Math.tan(o.th);
      const onScreen = Math.abs(zEnd) < SW / 2 - 0.05;
      b.group.visible = onScreen;
      if (!onScreen) continue;
      b.setPath([[0.05, BEAM_Y, 0], [c.screenX - 0.02, BEAM_Y, zEnd]]);
      b.setColor(col);
      b.setIntensity(Math.min(1, o.I * 1.6));
    }
    this.drawScreen();
  }

  drawScreen() {
    if (!this.scr) return;
    const { ctx, canvas } = this.scr;
    const p = this.params;
    const c = this.c;
    const W = canvas.width, H = canvas.height;
    const pxPerUnit = W / SW;
    const [r, g, b] = wavelengthToRGB(p.lambda);
    const col = `${(r * 255) | 0},${(g * 255) | 0},${(b * 255) | 0}`;
    ctx.fillStyle = "#02050a";
    ctx.fillRect(0, 0, W, H);
    // faint grid
    ctx.strokeStyle = "rgba(60,100,125,0.10)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += pxPerUnit / 2) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(90,150,180,0.22)";
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();

    for (const o of c.orders) {
      const z = c.screenX * Math.tan(o.th);
      const x = W / 2 - z * pxPerUnit;
      if (x < 8 || x > W - 8) continue;
      const rad = Math.max(10, 18 + 14 * o.I);
      const grd = ctx.createRadialGradient(x, H / 2, 0, x, H / 2, rad * 1.8);
      grd.addColorStop(0, "rgba(255,255,255,0.98)");
      grd.addColorStop(0.25, `rgba(${col},0.95)`);
      grd.addColorStop(0.6, `rgba(${col},0.28)`);
      grd.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grd;
      ctx.fillRect(x - rad * 2, H / 2 - rad * 2, rad * 4, rad * 4);
      ctx.fillStyle = "rgba(210,235,250,0.8)";
      ctx.font = "600 12px 'JetBrains Mono', monospace";
      ctx.textAlign = "center"; ctx.textBaseline = "top";
      ctx.fillText(`m=${o.m}`, x, H / 2 + rad + 6);
      ctx.textAlign = "left"; ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(180,215,235,0.7)";
      ctx.font = "500 12px 'JetBrains Mono', monospace";
      ctx.fillText(`${deg(o.th).toFixed(2)}°`, x + 10, H / 2 - 8);
    }
    ctx.fillStyle = "rgba(150,190,215,0.65)";
    ctx.font = "500 13px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`${p.lines} lines/mm · ${p.lambda.toFixed(1)} nm`, 14, H - 12);
    ctx.textAlign = "right";
    ctx.fillText(`N = ${p.N}`, W - 14, H - 12);
    this.scr.texture.needsUpdate = true;
  }

  controls() {
    return [
      { key: "lambda", label: "Laser wavelength λ", min: 400, max: 700, step: 0.1, unit: "nm", digits: 1 },
      { key: "lines", label: "Line density", sub: "grating pitch d = 1/lines", min: 100, max: 1800, step: 10, unit: "lines/mm", digits: 0 },
      { key: "N", label: "Illuminated lines N", sub: "sets the resolving power", min: 50, max: 1000, step: 10, digits: 0 },
      { key: "L", label: "Screen distance L", min: 0.2, max: 3.0, step: 0.05, unit: "m", digits: 2 },
    ];
  }

  onParam() { this.refresh(); }
  update() {}

  readouts() {
    const c = this.c;
    const p = this.params;
    const first = c.orders.find((o) => o.m === 1);
    return [
      { k: "Grating pitch d", v: fmt(c.d / 1000, 3), unit: "µm" },
      { k: "Highest order", v: String(c.mmax), unit: "±", tone: "hot" },
      { k: "First order θ₁", v: first ? fmt(deg(first.th), 2) : "—", unit: "°" },
      { k: "Resolving power R", v: fmt(p.N, 0), tone: "cool" },
    ];
  }

  plot() {
    const c = this.c;
    const p = this.params;
    const pts = [];
    const d = c.d, lam = c.lam;
    const a = d * 0.4;
    for (let i = 0; i <= 2200; i++) {
      const th = -0.9 + (i / 2200) * 1.8; // radians ±51°
      const s = Math.sin(th);
      const delta = (2 * Math.PI * d * s) / lam;
      const beta = (Math.PI * a * s) / lam;
      let Nterm = 1;
      const den = Math.sin(delta / 2);
      if (Math.abs(den) > 1e-9) Nterm = Math.sin((p.N * delta) / 2) / (p.N * den);
      const I = Nterm * Nterm * sinc(beta) ** 2;
      pts.push([deg(th), Math.min(1, I)]);
    }
    return {
      title: "Grating angular spectrum",
      badge: "ORDERS",
      xLabel: "angle (deg)",
      yLabel: "I / I₀",
      xRange: [-51, 51],
      yRange: [0, 1.05],
      series: [{ points: pts, color: "#5de7c7", width: 1.4 }],
      caption: `${p.N} slits make each order extremely narrow. Increasing N sharpens the peaks but does not move them; the resolving power is R = mN.`,
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(1),
    };
  }

  insight() {
    const c = this.c;
    const first = c.orders.find((o) => o.m === 1);
    return `The grating equation sin θ = mλ/d gives ${c.mmax} order${c.mmax === 1 ? "" : "s"} on each side. The first order sits at <b>${first ? deg(first.th).toFixed(2) : "—"}°</b>.
      With ${this.params.N} illuminated lines, the resolving power at that order is <b>${this.params.N}</b> — enough to separate wavelengths differing by 1 part in ${this.params.N}.`;
  }

  theory() {
    return String.raw`
      <h3>Many slits, one equation</h3>
      <p>A grating is a periodic array of $N$ slits with pitch $d$. The path difference between adjacent slits is $d\sin\theta$. Constructive interference requires this to be an integer number of wavelengths:</p>
      <div class="eq">$$d\sin\theta_m=m\lambda,\qquad m=0,\pm1,\pm2,\dots$$</div>
      <p>Each non-zero order is a separate copy of the beam, diffracted at a wavelength-dependent angle. The zero order is undeflected.</p>

      <h3>Intensity</h3>
      <p>Finite slit number broadens each order. The angular intensity is the product of an $N$-slit interference factor and a single-slit envelope:</p>
      <div class="eq">$$I(\theta)=I_0\left[\frac{\sin(N\delta/2)}{N\sin(\delta/2)}\right]^2\left[\frac{\sin\beta}{\beta}\right]^2$$</div>
      <div class="eq">$$\delta=\frac{2\pi d\sin\theta}{\lambda},\qquad \beta=\frac{\pi a\sin\theta}{\lambda}$$</div>
      <p>As $N$ grows, the peaks become narrower and brighter. The angular width of an order is roughly $\lambda/(Nd\cos\theta)$.</p>

      <h3>Dispersion and resolution</h3>
      <p>Differentiating the grating equation gives the angular dispersion</p>
      <div class="eq">$$\frac{d\theta}{d\lambda}=\frac{m}{d\cos\theta}$$</div>
      <p>and the resolving power is</p>
      <div class="eq">$$R=\frac{\lambda}{\Delta\lambda}=mN$$</div>
      <p>This is why spectrometer gratings are long: resolution comes from the number of illuminated lines, not from the slit width.</p>

      <div class="callout"><span class="ico">◈</span><span>A 1200 lines/mm grating at 500 nm has $d\approx833$ nm, so only the first order propagates at normal incidence. Higher orders need a smaller pitch or oblique incidence — the basis of the echelle grating.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> raise the line density until the second order disappears. The cut-off occurs when $d/\lambda$ drops below 2. Then increase N and watch the peaks sharpen without moving.</span></div>
    `;
  }
}
