// ============================================================
//  Thin lens imaging and principal rays
// ============================================================
import * as THREE from "three";
import { BEAM_Y } from "../scene.js";
import { fmt, clamp } from "../physics.js";

const SCALE = 0.07; // scene units per cm

function makeArrow(color, opacity = 1) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, toneMapped: false });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.78, 10), mat);
  shaft.position.y = 0.39;
  g.add(shaft);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 14), mat);
  tip.position.y = 0.89;
  g.add(tip);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 10),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity * 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  glow.position.y = 1.0;
  g.add(glow);
  return g;
}

export default class ThinLens {
  static meta = {
    id: "lens",
    title: "Thin Lens Imaging",
    category: "BEAMS",
    group: "Beams & imaging",
    icon: "⌾",
    tag: "imaging · magnification",
    blurb:
      "Three principal rays are enough to predict where an image forms. Slide the object through the focal point and the image flips from real to virtual.",
  };

  constructor(lab) {
    this.lab = lab;
    this.params = { f: 10, do: 25, ho: 3 };
    this.cameras = {
      perspective: { pos: [5.2, 3.8, 8.4], target: [0, 1.15, 0] },
      top: { pos: [0.001, 9.5, 0.001], target: [0, 0.8, 0] },
      side: { pos: [0.2, 2.7, 9.6], target: [0, 1.15, 0] },
      focus: { pos: [3.0, 2.4, 5.0], target: [0.6, 1.15, 0] },
    };
  }

  build() {
    const lab = this.lab;
    this.lens = lab.lens({ x: 0, z: 0, rot: Math.PI / 2, radius: 0.44, label: null });
    this.lblLens = lab.label("Thin lens", [0, 1.7, 0]);
    this.lblF = lab.label("f", [0.25, 0.72, 0]);

    this.object = makeArrow(0xffb454, 1);
    this.object.position.set(-1.75, BEAM_Y, 0);
    lab.add(this.object);
    this.lblObj = lab.label("Object", [-1.75, 1.9, 0]);

    this.image = makeArrow(0x5de7c7, 0.9);
    this.image.visible = false;
    lab.add(this.image);
    this.lblImg = lab.label("Image", [1.2, 1.9, 0]);
    this.lblImg.visible = false;

    this.rayMat = [
      new THREE.LineBasicMaterial({ color: 0xffb454, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      new THREE.LineBasicMaterial({ color: 0x5de7c7, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
      new THREE.LineBasicMaterial({ color: 0xa78bfa, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
    ];
    this.rays = [];
    this.exts = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
      const line = new THREE.Line(g, this.rayMat[i]);
      line.frustumCulled = false;
      lab.add(line);
      this.rays.push({ line, geo: g });

      const g2 = new THREE.BufferGeometry();
      g2.setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
      const ext = new THREE.Line(g2, new THREE.LineDashedMaterial({
        color: this.rayMat[i].color, dashSize: 0.08, gapSize: 0.06,
        transparent: true, opacity: 0.55, depthWrite: false,
      }));
      ext.frustumCulled = false;
      ext.visible = false;
      lab.add(ext);
      this.exts.push({ line: ext, geo: g2 });
    }

    this.refresh();
  }

  calc() {
    const p = this.params;
    const f = p.f, dObj = p.do;
    let di, m;
    if (Math.abs(dObj - f) < 1e-6) { di = Infinity; m = -Infinity; }
    else {
      di = 1 / (1 / f - 1 / dObj);
      m = -di / dObj;
    }
    const hi = m * p.ho;
    const type = !isFinite(di) ? "at infinity" : di > 0 ? "real, inverted" : "virtual, upright";
    return { f, dObj, di, m, hi, type };
  }

  refresh() {
    const c = this.calc();
    this.c = c;
    const p = this.params;
    const xObj = -p.do * SCALE;
    const diDraw = isFinite(c.di) ? clamp(c.di, -80, 120) : 120;
    const xImg = diDraw * SCALE;
    const hoS = p.ho * SCALE;

    this.object.position.x = xObj;
    this.object.scale.y = hoS;
    this.lblObj.position.set(xObj, BEAM_Y + hoS + 0.35, 0);
    this.lens.position.x = 0;
    this.lblF.position.set(0.25, BEAM_Y - 0.55, 0);

    const yTip = BEAM_Y + hoS;
    const showImg = isFinite(c.di) && Math.abs(xImg) < 5.6;
    this.image.visible = showImg;
    this.lblImg.visible = showImg;
    if (showImg) {
      const hiS = Math.sign(c.hi) * Math.min(3.4, Math.abs(c.hi) * SCALE);
      this.image.position.set(xImg, BEAM_Y, 0);
      this.image.scale.y = hiS;
      this.image.children.forEach((ch) => {
        if (ch.material) ch.material.color.setHex(c.di > 0 ? 0x5de7c7 : 0xa78bfa);
      });
      this.lblImg.position.set(xImg, BEAM_Y + Math.abs(hiS) + 0.35, 0);
      this.lblImg.element.innerHTML = c.di > 0 ? "Real image" : "Virtual image";
    }

    const fS = p.f * SCALE;
    const farX = 4.7;
    // ray 1: parallel then through back focal point
    const y1 = (x) => yTip + ((BEAM_Y - yTip) * (x - 0)) / fS;
    // ray 2: through lens centre
    const y2 = (x) => yTip + ((BEAM_Y - yTip) * (x - xObj)) / (0 - xObj);
    // ray 3: through front focal point, then parallel
    const xF = -fS;
    const denom3 = xF - xObj;
    const yAtLens3 = Math.abs(denom3) < 1e-4
      ? yTip
      : yTip + ((BEAM_Y - yTip) * (0 - xObj)) / denom3;
    const y3 = (x) => yAtLens3;

    const paths = [
      [[xObj, yTip], [0, yTip], [farX, y1(farX)]],
      [[xObj, yTip], [0, BEAM_Y], [farX, y2(farX)]],
      [[xObj, yTip], [0, yAtLens3], [farX, yAtLens3]],
    ];
    for (let i = 0; i < 3; i++) {
      const arr = this.rays[i].geo.attributes.position.array;
      paths[i].forEach((pt, k) => {
        arr[k * 3] = pt[0]; arr[k * 3 + 1] = pt[1]; arr[k * 3 + 2] = 0;
      });
      this.rays[i].geo.attributes.position.needsUpdate = true;
      this.rays[i].geo.computeBoundingSphere();

      // dashed backward extension for a virtual image
      const ext = this.exts[i];
      if (showImg && c.di < 0) {
        ext.line.visible = true;
        const yLens = paths[i][1][1];
        const arr2 = ext.geo.attributes.position.array;
        arr2[0] = 0; arr2[1] = yLens; arr2[2] = 0;
        arr2[3] = xImg; arr2[4] = BEAM_Y + (c.hi * SCALE); arr2[5] = 0;
        ext.geo.attributes.position.needsUpdate = true;
        ext.geo.computeBoundingSphere();
        ext.line.computeLineDistances();
      } else {
        ext.line.visible = false;
      }
    }
  }

  controls() {
    return [
      { key: "f", label: "Focal length f", min: 2, max: 50, step: 0.5, unit: "cm", digits: 1 },
      { key: "do", label: "Object distance dₒ", min: 2, max: 80, step: 0.5, unit: "cm", digits: 1 },
      { key: "ho", label: "Object height hₒ", min: 0.5, max: 8, step: 0.1, unit: "cm", digits: 1 },
    ];
  }

  onParam() { this.refresh(); }
  update() {}

  readouts() {
    const c = this.c;
    const diTxt = !isFinite(c.di) ? "∞" : fmt(c.di, 1);
    return [
      { k: "Image distance", v: diTxt, unit: "cm", tone: "hot" },
      { k: "Magnification m", v: isFinite(c.m) ? fmt(c.m, 2) : "—", unit: "×" },
      { k: "Image height", v: isFinite(c.hi) ? fmt(c.hi, 2) : "—", unit: "cm" },
      { k: "Image type", v: c.type, tone: "cool" },
    ];
  }

  plot() {
    const p = this.params;
    const pts = [];
    for (let i = 0; i <= 320; i++) {
      const d = 3 + (i / 320) * 62;
      let di = 1 / (1 / p.f - 1 / d);
      if (!isFinite(di)) di = 0;
      di = clamp(di, -80, 80);
      pts.push([d, di]);
    }
    let di = 1 / (1 / p.f - 1 / p.do);
    return {
      title: "Image distance vs object distance",
      badge: "THIN LENS",
      xLabel: "object distance d₀ (cm)",
      yLabel: "image distance dᵢ (cm)",
      xRange: [0, 65],
      yRange: [-80, 80],
      series: [{ points: pts, color: "#5de7c7", width: 1.8 }],
      vlines: [{ x: p.f, color: "rgba(255,180,84,.55)" }],
      marker: { x: p.do, y: clamp(isFinite(di) ? di : 0, -80, 80), color: "#ffffff" },
      caption: "The vertical dashed line is the focal point. Approaching it sends the image to infinity; passing through it flips the image from real to virtual.",
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(0),
    };
  }

  insight() {
    const c = this.c;
    const p = this.params;
    if (!isFinite(c.di)) {
      return `The object sits exactly at the focal point. The outgoing rays are parallel, so the image is at <b>infinity</b> — this is a collimator.`;
    }
    if (c.di > 0) {
      return `The image is <b>real and inverted</b>, ${Math.abs(c.di).toFixed(1)} cm behind the lens, magnified <b>${Math.abs(c.m).toFixed(2)}×</b>.
        It can be projected onto a screen. Because $d_o>f$, the rays actually converge there.`;
    }
    return `The object is <b>inside the focal length</b>. The image is <b>virtual and upright</b> on the same side, magnified <b>${Math.abs(c.m).toFixed(2)}×</b>.
      No light actually converges at that point — this is a magnifying glass.`;
  }

  theory() {
    return String.raw`
      <h3>The thin-lens equation</h3>
      <p>For a thin lens in air, the object and image distances are related by</p>
      <div class="eq">$$\frac{1}{f}=\frac{1}{d_o}+\frac{1}{d_i}$$</div>
      <p>and the transverse magnification is</p>
      <div class="eq">$$m=\frac{h_i}{h_o}=-\frac{d_i}{d_o}$$</div>
      <p>A positive $d_i$ means a real image on the far side of the lens. A negative $d_i$ means a virtual image on the same side as the object. The minus sign in $m$ is why a real image is upside down.</p>

      <h3>The three principal rays</h3>
      <ul>
        <li>A ray parallel to the axis passes through the far focal point.</li>
        <li>A ray through the centre of the lens continues undeviated.</li>
        <li>A ray through the near focal point emerges parallel to the axis.</li>
      </ul>
      <p>All three meet at the image point. The construction works for virtual images too, if you extend the outgoing rays backwards (dashed lines in the scene).</p>

      <h3>Lens maker's equation</h3>
      <p>For a thin lens of refractive index $n$ with radii $R_1,R_2$,</p>
      <div class="eq">$$\frac{1}{f}=(n-1)\left(\frac{1}{R_1}-\frac{1}{R_2}\right)$$</div>
      <p>so a shorter focal length means more strongly curved surfaces or a higher index.</p>

      <div class="callout"><span class="ico">◈</span><span>At $d_o=f$ the image distance diverges. That is not a mathematical curiosity: it is the collimator setting used to turn a point source into a plane wave, and the reason a camera lens focuses at infinity.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> set f = 10 cm and slide the object from 50 cm down to 5 cm. Watch the image race to infinity at 10 cm and reappear as a virtual, upright image below it.</span></div>
    `;
  }
}
