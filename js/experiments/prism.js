// ============================================================
//  Prism dispersion — Cauchy index + Snell tracing
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import {
  fmt, deg, rad, clamp, wavelengthToRGB, wavelengthToHex,
  vec2, v2sub, v2dot, v2norm, v2mul, refract2, reflect2,
} from "../physics.js";

const MATERIALS = {
  bk7: { name: "BK7 crown glass", A: 1.5046, B: 0.00420 },
  f2: { name: "F2 flint glass", A: 1.6200, B: 0.00830 },
  diamond: { name: "Diamond", A: 2.3800, B: 0.01200 },
  water: { name: "Water", A: 1.3240, B: 0.00320 },
};

function cauchy(mat, nm) {
  const um = nm / 1000;
  return mat.A + mat.B / (um * um);
}

function edgeNormal(a, b, centroid) {
  const e = { x: b.x - a.x, z: b.z - a.z };
  let n = v2norm({ x: e.z, z: -e.x });
  const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  if (v2dot(n, v2sub(mid, centroid)) < 0) n = v2mul(n, -1);
  return n;
}

function raySeg(p, d, a, b) {
  const ex = b.x - a.x, ez = b.z - a.z;
  const den = d.x * ez - d.z * ex;
  if (Math.abs(den) < 1e-9) return null;
  const px = a.x - p.x, pz = a.z - p.z;
  const t = (px * ez - pz * ex) / den;
  const u = (px * d.z - pz * d.x) / den;
  if (t > 1e-4 && u >= -1e-6 && u <= 1 + 1e-6) {
    return { t, point: { x: p.x + d.x * t, z: p.z + d.z * t } };
  }
  return null;
}

export default class Prism {
  static meta = {
    id: "prism",
    title: "Prism Dispersion",
    category: "BEAMS",
    group: "Beams & imaging",
    icon: "△",
    tag: "chromatic dispersion",
    blurb:
      "White light enters a prism and leaves as a rainbow. Snell's law plus a wavelength-dependent refractive index explains every colour in the fan.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { apex: 60, incidence: 45, material: "bk7" };
    this.time = 0;
    this.cameras = {
      perspective: { pos: [-5.0, 4.2, 4.4], target: [1.6, 1.0, 1.3] },
      top: { pos: [0.001, 12.0, 0.001], target: [0.6, 0.5, 0.6] },
      side: { pos: [-5.2, 3.0, 2.4], target: [1.6, 1.0, 1.3] },
      focus: { pos: [-2.6, 2.8, 3.6], target: [2.5, 1.15, 1.8] },
    };
  }

  build() {
    const lab = this.lab;
    const p = this.params;

    this.laser = lab.laser({ x: -3.7, z: 0, rot: Math.PI / 2, color: 0xfff2d0, wavelength: 550, label: "White-light source", bodyColor: 0x1a1f2b });

    this.prismGroup = new THREE.Group();
    this.prismGroup.position.set(0, 0, 0);
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xcdefff, metalness: 0.0, roughness: 0.03, transparent: true, opacity: 0.34,
      emissive: 0x08222e, emissiveIntensity: 0.9, side: THREE.DoubleSide,
      clearcoat: 1, clearcoatRoughness: 0.05,
    });
    this.prismMesh = new THREE.Mesh(new THREE.BufferGeometry(), this.glassMat);
    this.prismGroup.add(this.prismMesh);
    this.edgeMesh = new THREE.LineSegments(new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x7fdcf5, transparent: true, opacity: 0.35 }));
    this.prismGroup.add(this.edgeMesh);
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 1.7),
      new THREE.MeshStandardMaterial({ color: 0x121c28, metalness: 0.8, roughness: 0.4 }));
    base.position.y = 0.03;
    this.prismGroup.add(base);
    lab.add(this.prismGroup);
    this.lblPrism = lab.label("Dispersive prism", [0, 1.65, 0]);

    this.scr = lab.screen({ x: 2.6, z: 0.9, rot: -2.2, w: 0.8, h: 0.6, label: null });
    this.lblScreen = lab.label("Spectrum screen", [2.6, BEAM_Y + 0.5, 0.9]);

    this.inBeam = lab.beam([[-3.4, BEAM_Y, 0], [-0.1, BEAM_Y, 0]], {
      color: 0xfff0cf, radius: 0.028, speed: 3.2,
    });

    this.colorBeams = [];
    this.displayWL = [405, 480, 540, 600, 675];
    for (let i = 0; i < this.displayWL.length; i++) {
      const b = lab.beam([[-0.1, BEAM_Y, 0], [2.9, BEAM_Y, 0.4]], {
        color: wavelengthToHex(this.displayWL[i]), radius: 0.0065, photons: i % 2 === 0,
        coreWhite: 0.05, glowMul: 1.7, hazeMul: 3.2,
      });
      this.colorBeams.push(b);
    }

    this.refresh();
  }

  geom(A) {
    const h = 1.3;
    const half = h * Math.tan(rad(A) / 2);
    return { h, half, verts: [{ x: 0, z: -h / 2 }, { x: -half, z: h / 2 }, { x: half, z: h / 2 }] };
  }

  rotatedVerts(A, phi) {
    const g = this.geom(A);
    const c = Math.cos(phi), s = Math.sin(phi);
    return g.verts.map((v) => ({ x: v.x * c + v.z * s, z: -v.x * s + v.z * c }));
  }

  trace(A, incidence, n) {
    const phi = rad(A) / 2 - rad(incidence);
    const raw = this.rotatedVerts(A, phi);
    // Centre the entry face on the incident ray. Rotating about the centroid
    // alone lets the base swing into the beam at steep incidence angles.
    const shift = {
      x: -(raw[0].x + raw[1].x) / 2,
      z: -(raw[0].z + raw[1].z) / 2,
    };
    const verts = raw.map((v) => ({ x: v.x + shift.x, z: v.z + shift.z }));
    const centroid = { x: (verts[0].x + verts[1].x + verts[2].x) / 3, z: (verts[0].z + verts[1].z + verts[2].z) / 3 };
    const origin = { x: -4.5, z: 0 };
    const dir0 = { x: 1, z: 0 };

    let best = null, bestEdge = -1;
    for (let i = 0; i < 3; i++) {
      const a = verts[i], b = verts[(i + 1) % 3];
      const h = raySeg(origin, dir0, a, b);
      if (h && (!best || h.t < best.t)) { best = h; bestEdge = i; }
    }
    if (!best) {
      return { entry: { x: -0.1, z: 0 }, points: [{ x: -0.1, z: 0 }, { x: 3.2, z: 0 }], dir: dir0, dev: 0, tir: false, missed: true, shift };
    }
    const entry = best.point;
    // Refract into the glass at the entry face before tracing the interior.
    const entryNormal = edgeNormal(verts[bestEdge], verts[(bestEdge + 1) % 3], centroid);
    let d = refract2(dir0, entryNormal, 1, n) || dir0;
    const points = [entry];
    let tir = false;
    let cur = entry;

    const nIn = n, nOut = 1;
    for (let bounce = 0; bounce < 5; bounce++) {
      // which face are we leaving through?
      let hit = null, hitNormal = null;
      for (let i = 0; i < 3; i++) {
        const a = verts[i], b = verts[(i + 1) % 3];
        const h = raySeg(cur, d, a, b);
        if (h && h.t > 1e-3 && (!hit || h.t < hit.t)) {
          hit = h; hitNormal = edgeNormal(a, b, centroid);
        }
      }
      if (!hit) break;
      const t = refract2(d, hitNormal, nIn, nOut);
      points.push(hit.point);
      cur = hit.point;
      if (!t) {
        tir = true;
        d = reflect2(d, hitNormal);
        continue;
      }
      d = t;
      break;
    }
    let dev = Math.acos(clamp(d.x, -1, 1));
    if (Math.abs(dev) < 1e-9) dev = 0;
    return { entry, points, dir: d, dev: deg(dev), tir, missed: false, shift };
  }

  screenHit(point, dir) {
    const C = { x: this.scr.group.position.x, z: this.scr.group.position.z };
    const r = this.scr.group.rotation.y;
    const n = { x: Math.sin(r), z: Math.cos(r) };
    const den = v2dot(dir, n);
    if (Math.abs(den) < 1e-6) return null;
    const t = ((C.x - point.x) * n.x + (C.z - point.z) * n.z) / den;
    if (t < 0) return null;
    return { x: point.x + dir.x * t, z: point.z + dir.z * t, t };
  }

  refresh() {
    const p = this.params;
    const mat = MATERIALS[p.material];
    const n589 = cauchy(mat, 589);
    const tr = this.trace(p.apex, p.incidence, n589);
    this.tr = tr;
    this.n589 = n589;

    // Stand the viewing screen on the central (589 nm) exit ray and face it
    // back towards the prism — the way you would align it on a real bench.
    const exitP = tr.points[tr.points.length - 1] || tr.entry;
    const throwLen = 2.8;
    const sx = exitP.x + tr.dir.x * throwLen;
    const sz = exitP.z + tr.dir.z * throwLen;
    this.scr.group.position.set(sx, BEAM_Y, sz);
    this.scr.group.rotation.y = Math.atan2(-tr.dir.x, -tr.dir.z);
    this.lblScreen.position.set(sx, BEAM_Y + 0.5, sz);

    // prism mesh
    const A = p.apex;
    const g = this.geom(A);
    const shape = new THREE.Shape();
    shape.moveTo(0, g.h / 2);
    shape.lineTo(-g.half, -g.h / 2);
    shape.lineTo(g.half, -g.h / 2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 1.24, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 });
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, 0);
    this.prismMesh.geometry.dispose();
    this.prismMesh.geometry = geo;
    const phi = rad(A) / 2 - rad(p.incidence);
    this.prismGroup.rotation.y = phi;
    this.prismGroup.position.set(tr.shift.x, 0, tr.shift.z);
    const edges = new THREE.EdgesGeometry(geo, 20);
    this.edgeMesh.geometry.dispose();
    this.edgeMesh.geometry = edges;
    this.lblPrism.position.set(tr.shift.x, 1.62, tr.shift.z);

    // update color beams
    for (let i = 0; i < this.colorBeams.length; i++) {
      const wl = this.displayWL[i];
      const n = cauchy(mat, wl);
      const t = this.trace(A, p.incidence, n);
      const hit = this.screenHit(t.points[t.points.length - 1], t.dir);
      const end = hit || { x: 3.4, z: 0 };
      const pts = t.points.map((q) => [q.x, BEAM_Y, q.z]);
      pts.push([end.x, BEAM_Y, end.z]);
      this.colorBeams[i].setPath(pts);
      this.colorBeams[i].setIntensity(t.tir ? 0.12 : 0.6);
    }
    this.inBeam.setPath([[-3.4, BEAM_Y, 0], [tr.entry.x, BEAM_Y, tr.entry.z]]);

    // readouts
    const t400 = this.trace(A, p.incidence, cauchy(mat, 400));
    const t700 = this.trace(A, p.incidence, cauchy(mat, 700));
    this.spread = t400.dev - t700.dev;
    this.spreadTir = t400.tir || t700.tir;

    let minDev = Infinity, minAt = 0;
    for (let a = 10; a <= 80; a += 0.5) {
      const t = this.trace(A, a, n589);
      if (!t.tir && t.dev < minDev) { minDev = t.dev; minAt = a; }
    }
    this.minDev = minDev;
    this.minAt = minAt;

    this.drawScreen(mat);
  }

  drawScreen(mat) {
    if (!this.scr) return;
    const { ctx, canvas } = this.scr;
    const W = canvas.width, H = canvas.height;
    const p = this.params;
    const r = this.scr.group.rotation.y;
    const xAxis = { x: Math.cos(r), z: -Math.sin(r) };
    const C = { x: this.scr.group.position.x, z: this.scr.group.position.z };
    const screenW = 0.8;
    const A = p.apex;

    ctx.fillStyle = "#081018";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(90,150,180,0.28)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, W - 2, H - 2);
    ctx.strokeStyle = "rgba(60,100,125,0.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += W / 12) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(90,150,180,0.25)";
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();

    // continuous spectrum band
    for (let wl = 400; wl <= 700; wl += 4) {
      const n = cauchy(mat, wl);
      const t = this.trace(A, p.incidence, n);
      const point = t.points[t.points.length - 1];
      const hit = this.screenHit(point, t.dir);
      if (!hit) continue;
      const u = (hit.x - C.x) * xAxis.x + (hit.z - C.z) * xAxis.z;
      if (Math.abs(u) > screenW / 2) continue;
      const px = W / 2 + (u / screenW) * W;
      const [rr, gg, bb] = wavelengthToRGB(wl);
      const radPx = 3.4;
      const grd = ctx.createRadialGradient(px, H / 2, 0, px, H / 2, radPx * 2.4);
      grd.addColorStop(0, `rgba(${(rr * 255) | 0},${(gg * 255) | 0},${(bb * 255) | 0},0.9)`);
      grd.addColorStop(0.45, `rgba(${(rr * 255) | 0},${(gg * 255) | 0},${(bb * 255) | 0},0.3)`);
      grd.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grd;
      ctx.fillRect(px - 14, H / 2 - 14, 28, 28);
    }

    ctx.fillStyle = "rgba(200,230,245,0.7)";
    ctx.font = "500 13px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillText(`${mat.name} · A = ${p.apex.toFixed(0)}°`, 14, H - 12);
    ctx.textAlign = "right";
    ctx.fillText(`n₅₈₉ = ${this.n589.toFixed(4)}`, W - 14, H - 12);
    this.scr.texture.needsUpdate = true;
  }

  controls() {
    return [
      { key: "apex", label: "Apex angle A", min: 30, max: 75, step: 1, unit: "°", digits: 0 },
      { key: "incidence", label: "Incidence angle θᵢ", min: 20, max: 80, step: 1, unit: "°", digits: 0 },
      { type: "select", key: "material", label: "Prism glass", numeric: false, options: [
        { value: "bk7", label: "BK7 crown glass" },
        { value: "f2", label: "F2 flint glass" },
        { value: "diamond", label: "Diamond" },
        { value: "water", label: "Water" },
      ] },
    ];
  }

  onParam() { this.refresh(); }
  update() {}

  readouts() {
    const tir = this.tr.tir;
    const spreadOk = !this.spreadTir && !tir;
    return [
      { k: "Index at 589 nm", v: fmt(this.n589, 4), tone: "cool" },
      { k: "Deviation δ₅₈₉", v: tir ? "TIR" : fmt(this.tr.dev, 2), unit: tir ? "" : "°", tone: tir ? "warn" : "hot" },
      { k: "Angular spread", v: spreadOk ? fmt(this.spread, 2) : "—", unit: spreadOk ? "°" : "" },
      { k: "Minimum deviation", v: isFinite(this.minDev) ? fmt(this.minDev, 2) : "—", unit: isFinite(this.minDev) ? "°" : "" },
    ];
  }

  plot() {
    const mat = MATERIALS[this.params.material];
    const p = this.params;
    const pts = [];
    for (let wl = 400; wl <= 700; wl += 2) {
      const t = this.trace(p.apex, p.incidence, cauchy(mat, wl));
      if (!t.tir) pts.push([wl, t.dev]);
    }
    const cur = this.trace(p.apex, p.incidence, cauchy(mat, 550));
    return {
      title: "Deviation angle vs wavelength",
      badge: mat.name.split(" ")[0].toUpperCase(),
      xLabel: "wavelength (nm)",
      yLabel: "δ (deg)",
      xRange: [400, 700],
      series: [{ points: pts, color: "#5de7c7", width: 1.8 }],
      marker: { x: 550, y: cur.dev, color: "#ffffff" },
      caption: "Shorter wavelengths see a higher refractive index and bend more. The slope of this curve is the angular dispersion that separates colours.",
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(1),
    };
  }

  insight() {
    const p = this.params;
    const mat = MATERIALS[p.material];
    const minTxt = isFinite(this.minDev)
      ? `The minimum deviation (${this.minDev.toFixed(2)}°) occurs at an incidence of about ${this.minAt.toFixed(0)}°.`
      : `With this apex angle n·sin(A/2) > 1, so no symmetric ray can pass — lower the apex angle to reach minimum deviation.`;
    const tirTxt = this.tr.tir
      ? `At this angle the 589 nm ray is totally internally reflected inside the prism, so the simple deviation formula no longer applies.`
      : `At 589 nm the ${mat.name} index is <b>${this.n589.toFixed(4)}</b>. The beam is deviated by <b>${this.tr.dev.toFixed(2)}°</b>, and the 400–700 nm spread is <b>${this.spreadTir ? "cut off by TIR" : this.spread.toFixed(2) + "°"}</b>.`;
    return `${tirTxt}
      ${minTxt}
      ${this.spreadTir && !this.tr.tir ? "The red or violet end of the spectrum is lost to total internal reflection, which is why the fan ends abruptly." : ""}`;
  }

  theory() {
    return String.raw`
      <h3>Snell's law at two faces</h3>
      <p>A prism deviates light twice: once entering the glass and once leaving it. At each interface,</p>
      <div class="eq">$$n_1\sin\theta_1=n_2\sin\theta_2$$</div>
      <p>For a prism of apex angle $A$, the total deviation is</p>
      <div class="eq">$$\delta=\theta_1+\theta_2-A$$</div>
      <p>where $\theta_1$ is the external incidence angle at the first face and $\theta_2$ the external exit angle at the second.</p>

      <h3>Why colours separate</h3>
      <p>The refractive index is not constant — it grows towards the blue end of the spectrum. A useful approximation is the Cauchy formula</p>
      <div class="eq">$$n(\lambda)=A+\frac{B}{\lambda^2}$$</div>
      <p>so $dn/d\lambda<0$: blue light is refracted more than red. The angular dispersion is</p>
      <div class="eq">$$\frac{d\delta}{d\lambda}=\frac{d\delta}{dn}\frac{dn}{d\lambda}$$</div>
      <p>and is larger for high-dispersion glasses such as flint (F2) than for crown (BK7). Diamond wins because it combines a very high index with strong dispersion.</p>

      <h3>Minimum deviation</h3>
      <p>The deviation is smallest when the ray passes symmetrically through the prism:</p>
      <div class="eq">$$n=\frac{\sin\left(\frac{A+\delta_{\min}}{2}\right)}{\sin(A/2)}$$</div>
      <p>Measuring $\delta_{\min}$ is a classic way to determine the refractive index of a prism.</p>

      <div class="callout"><span class="ico">◈</span><span>At the second face the ray can undergo total internal reflection if the internal angle exceeds $\theta_c=\arcsin(1/n)$. That is why high-index prisms can act as polarizing beam splitters and retroreflectors, not just as dispersers.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> switch from BK7 to diamond and watch the fan widen. Then raise the apex angle until the blue end of the spectrum disappears — that is total internal reflection cutting off the short wavelengths.</span></div>
    `;
  }
}
