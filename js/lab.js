// ============================================================
//  lab.js — optical components, mounts, animated laser beams
// ============================================================
import * as THREE from "three";
import { BEAM_Y, TABLE } from "./scene.js";
import { wavelengthToRGB } from "./physics.js";

// ---------- shared canvas helpers ----------
export function makeCanvas(w = 512, h = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext("2d") };
}

export function canvasTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

let _photonTex = null;
function photonTexture() {
  if (_photonTex) return _photonTex;
  const { canvas, ctx } = makeCanvas(64, 64);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.9)");
  g.addColorStop(0.6, "rgba(255,255,255,0.22)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _photonTex = new THREE.CanvasTexture(canvas);
  _photonTex.colorSpace = THREE.SRGBColorSpace;
  return _photonTex;
}

// ============================================================
//  Beam
// ============================================================
export class Beam {
  constructor(lab, points, opts = {}) {
    this.lab = lab;
    this.color = new THREE.Color(opts.color ?? 0xff2b55);
    this.coreWhite = opts.coreWhite ?? 0.55;
    this.glowMul = opts.glowMul ?? 3.2;
    this.hazeMul = opts.hazeMul ?? 7;
    this.baseRadius = opts.radius ?? 0.021;
    this.intensity = opts.intensity ?? 1;
    this.spread = opts.spread ?? 1;
    this.speed = opts.speed ?? 2.2;
    this.flow = Math.random() * 10;
    this.photonCount = opts.photons === false ? 0 : opts.photonCount ?? 26;
    this.points = [];
    this.group = new THREE.Group();
    this.group.renderOrder = 2;

    this.coreMat = new THREE.MeshBasicMaterial({
      color: this.color.clone().lerp(new THREE.Color(0xffffff), this.coreWhite),
      transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending,
      depthWrite: false, toneMapped: false,
    });
    this.glowMat = new THREE.MeshBasicMaterial({
      color: this.color, transparent: true, opacity: 0.15,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    this.hazeMat = new THREE.MeshBasicMaterial({
      color: this.color, transparent: true, opacity: 0.05,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });

    this.segments = [];
    this.vertexSprites = [];
    this._setPoints(this._norm(points));
    this._buildPhotons();
    lab.root.add(this.group);
  }

  _norm(points) {
    return points.map((p) => (p.isVector3 ? p.clone() : new THREE.Vector3(p[0], p[1], p[2])));
  }

  _seg(first, last) {
    const mid = first.clone().add(last).multiplyScalar(0.5);
    const dir = last.clone().sub(first);
    const len = dir.length();
    if (len < 1e-5) return;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    for (const [mat, rMul] of [[this.coreMat, 1], [this.glowMat, this.glowMul], [this.hazeMat, this.hazeMul]]) {
      const mesh = new THREE.Mesh(this.lab.scene.geo.cyl, mat);
      mesh.position.copy(mid);
      mesh.quaternion.copy(q);
      mesh.scale.set(this.baseRadius * rMul, len, this.baseRadius * rMul);
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.segments.push(mesh);
    }
  }

  _setPoints(points) {
    this.points = points;
    // remove old segment meshes
    for (const s of this.segments) this.group.remove(s);
    this.segments = [];
    for (const s of this.vertexSprites) this.group.remove(s);
    this.vertexSprites = [];
    for (let i = 0; i < points.length - 1; i++) this._seg(points[i], points[i + 1]);
    this._computeLengths();
    // soft sparkle at reflection / split points
    for (let i = 1; i < points.length - 1; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({
        map: photonTexture(), color: this.color, transparent: true,
        opacity: 0.55 * this.intensity, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      s.position.copy(points[i]);
      s.scale.setScalar(0.24);
      this.group.add(s);
      this.vertexSprites.push(s);
    }
  }

  _computeLengths() {
    this.cum = [0];
    let total = 0;
    for (let i = 1; i < this.points.length; i++) {
      total += this.points[i].distanceTo(this.points[i - 1]);
      this.cum.push(total);
    }
    this.total = total;
  }

  _buildPhotons() {
    if (!this.photonCount) return;
    const positions = new Float32Array(this.photonCount * 3);
    this.offsets = [];
    for (let i = 0; i < this.photonCount; i++) {
      this.offsets.push(Math.random());
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      map: photonTexture(), color: this.color, size: 0.085,
      transparent: true, opacity: 0.9, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true, alphaTest: 0.02,
      toneMapped: false,
    });
    this.photons = new THREE.Points(geo, mat);
    this.photons.frustumCulled = false;
    this.group.add(this.photons);
  }

  setPath(points) {
    this._setPoints(this._norm(points));
    if (!this.photons) this._buildPhotons();
    this.setIntensity(this.intensity);
  }

  setIntensity(v) {
    this.intensity = Math.max(0, v);
    this.coreMat.opacity = 0.95 * Math.min(1, this.intensity);
    this.glowMat.opacity = 0.15 * this.intensity;
    this.hazeMat.opacity = 0.05 * this.intensity;
    if (this.photons) this.photons.material.opacity = 0.9 * Math.min(1, this.intensity);
    if (this.photons) this.photons.visible = this.intensity > 0.02;
    for (const s of this.vertexSprites) s.material.opacity = 0.5 * this.intensity;
  }

  setColor(c) {
    this.color.set(c);
    this.coreMat.color.copy(this.color).lerp(new THREE.Color(0xffffff), this.coreWhite);
    this.glowMat.color.copy(this.color);
    this.hazeMat.color.copy(this.color);
    if (this.photons) this.photons.material.color.copy(this.color);
  }

  pointAt(d) {
    d = ((d % this.total) + this.total) % this.total;
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < d) i++;
    const a = this.points[i - 1], b = this.points[i];
    const seg = Math.max(1e-6, this.cum[i] - this.cum[i - 1]);
    const t = (d - this.cum[i - 1]) / seg;
    return a.clone().lerp(b, t);
  }

  update(dt) {
    if (!this.photons || this.total < 1e-4) return;
    this.flow += dt * this.speed;
    const pos = this.photons.geometry.attributes.position;
    for (let i = 0; i < this.photonCount; i++) {
      let d = ((this.offsets[i] + this.flow * 0.12) % 1) * this.total;
      const p = this.pointAt(d);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
  }

  dispose() {
    this.lab.root.remove(this.group);
    this.coreMat.dispose(); this.glowMat.dispose(); this.hazeMat.dispose();
    for (const s of this.vertexSprites) s.material.dispose();
    if (this.photons) { this.photons.geometry.dispose(); this.photons.material.dispose(); }
  }
}

// ============================================================
//  Lab
// ============================================================
export class Lab {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = "experiment";
    scene.scene.add(this.root);
    this.labels = [];
    this.beams = [];
    this.extras = [];
  }

  clear() {
    // remove CSS2D labels (they live directly on the scene, not the experiment root)
    for (const l of this.labels) {
      l.removeFromParent?.();
      l.element?.remove?.();
    }
    // dispose every child we created
    this.root.traverse((o) => {
      if (o.isMesh || o.isSprite || o.isPoints || o.isLine) {
        if (o.geometry && !Object.values(this.scene.geo).includes(o.geometry)) {
          // shared geometry from scene.geo is intentionally kept
          if (o.userData.keepGeometry !== true) o.geometry.dispose?.();
        }
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m.map && !m.map.userData?.keep) m.map.dispose?.();
            m.dispose?.();
          }
        }
      }
      if (o.userData.isLabel) {
        o.element?.remove();
      }
    });
    this.scene.scene.remove(this.root);
    this.root = new THREE.Group();
    this.root.name = "experiment";
    this.scene.scene.add(this.root);
    this.labels = [];
    this.beams = [];
    this.extras = [];
  }

  add(obj) { this.root.add(obj); return obj; }

  label(text, pos, cls = "") {
    const l = this.scene.addLabel(text, new THREE.Vector3(...pos), cls);
    this.labels.push(l);
    return l;
  }

  setLabelsVisible(v) {
    for (const l of this.labels) l.visible = v;
  }

  // ---------- mounting hardware ----------
  mount(group, radius = 0.3, height = BEAM_Y) {
    const postH = Math.max(0.12, height - radius);
    const postMat = new THREE.MeshStandardMaterial({ color: 0x1b2736, metalness: 0.85, roughness: 0.32 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, postH, 10), postMat);
    post.position.y = -height + postH / 2;
    group.add(post);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.035, 18), postMat);
    base.position.y = -height + 0.02;
    group.add(base);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12), postMat);
    collar.position.y = -radius + 0.01;
    group.add(collar);
    return group;
  }

  // ---------- laser source ----------
  laser(opts = {}) {
    const {
      x = -3, z = 0, rot = Math.PI / 2, color = 0xff2b55,
      label = "Laser", wavelength = 632.8, bodyColor = 0x121c2a,
    } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, metalness: 0.8, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.38, 0.98), bodyMat);
    body.position.set(0, 0, -0.5);
    g.add(body);

    const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.2, 20), bodyMat);
    shoulder.rotation.x = Math.PI / 2;
    shoulder.position.set(0, 0, -0.12);
    g.add(shoulder);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.26, 20), bodyMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0, 0.05);
    g.add(barrel);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a3848, metalness: 0.9, roughness: 0.25 }));
    ring.position.set(0, 0, 0.18);
    g.add(ring);

    const col = new THREE.Color(color);
    const aperture = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24),
      new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.7), toneMapped: false }));
    aperture.position.set(0, 0, 0.182);
    g.add(aperture);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: photonTexture(), color: col, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    halo.position.set(0, 0, 0.2);
    halo.scale.setScalar(0.55);
    g.add(halo);

    // top status LED
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.012, 0.3),
      new THREE.MeshBasicMaterial({ color: 0x35e6c2, toneMapped: false }));
    led.position.set(0.12, 0.195, -0.45);
    g.add(led);

    // base
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0a111b, metalness: 0.8, roughness: 0.4 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.75), baseMat);
    base.position.set(0, -0.215, -0.5);
    g.add(base);
    for (const bx of [-0.1, 0.1]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), baseMat);
      foot.position.set(bx, -0.25, -0.25);
      g.add(foot);
    }

    // small warning plate
    const { canvas, ctx } = makeCanvas(128, 64);
    ctx.fillStyle = "#e8b23c"; ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = "#1a1200"; ctx.font = "bold 26px Inter, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("LASER", 64, 24);
    ctx.font = "bold 18px Inter, sans-serif"; ctx.fillText("CLASS 4", 64, 47);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.1),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas) }));
    plate.position.set(0.223, 0.02, -0.55);
    plate.rotation.y = Math.PI / 2;
    g.add(plate);

    this.add(g);
    if (label) this.label(`${label} <b>${wavelength.toFixed(0)} nm</b>`, [x, BEAM_Y + 0.62, z]);
    return g;
  }

  // ---------- mirror ----------
  mirror(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.36, label = "Mirror", curved = false } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const { canvas, ctx } = makeCanvas(256, 256);
    const grad = ctx.createRadialGradient(128, 118, 6, 128, 128, 126);
    grad.addColorStop(0, "#f1fbff");
    grad.addColorStop(0.35, "#a8d8f0");
    grad.addColorStop(0.72, "#3d7396");
    grad.addColorStop(1, "#12293c");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(180,235,255,0.5)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(128, 128, 120, 0, Math.PI * 2); ctx.stroke();
    const tex = canvasTexture(canvas);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.045, 48),
      [new THREE.MeshStandardMaterial({ color: 0x22303f, metalness: 0.9, roughness: 0.3 }),
       new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
       new THREE.MeshStandardMaterial({ color: 0x22303f, metalness: 0.9, roughness: 0.3 })]
    );
    disc.rotation.x = Math.PI / 2;
    disc.position.z = 0;
    g.add(disc);
    // rotate the top face (index 1 = +Y before rotation) toward +Z
    disc.rotation.z = 0;

    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.022, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0x2c3a4c, metalness: 0.9, roughness: 0.28 }));
    g.add(rim);

    if (curved) {
      const rim2 = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.72, 0.008, 8, 40),
        new THREE.MeshBasicMaterial({ color: 0x4fd8ff, transparent: true, opacity: 0.35 }));
      rim2.position.z = 0.02;
      g.add(rim2);
    }

    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.24, z]);
    return g;
  }

  // ---------- lens ----------
  lens(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.32, label = "Lens", tint = 0x9fe8ff } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const glassMat = new THREE.MeshStandardMaterial({
      color: tint, metalness: 0.15, roughness: 0.06,
      transparent: true, opacity: 0.32, emissive: 0x0a2a36, emissiveIntensity: 0.8,
      side: THREE.DoubleSide, depthWrite: false,
    });
    const lens = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), glassMat);
    lens.scale.set(radius, radius, radius * 0.2);
    g.add(lens);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0x183244, metalness: 0.7, roughness: 0.35 }));
    g.add(rim);

    const shine = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.62, 0.004, 6, 40),
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.35, toneMapped: false }));
    shine.position.z = 0.065;
    g.add(shine);

    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.24, z]);
    return g;
  }

  // ---------- beam splitter ----------
  beamsplitter(opts = {}) {
    const { x = 0, z = 0, rot = Math.PI / 4, size = 0.44, label = "Beam splitter", ratio = 0.5 } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const glass = new THREE.Mesh(new THREE.BoxGeometry(size, size, 0.026),
      new THREE.MeshStandardMaterial({
        color: 0x9fe8ff, metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.28,
        emissive: 0x0d3340, emissiveIntensity: 0.9, depthWrite: false,
      }));
    g.add(glass);

    const frame = new THREE.Mesh(new THREE.TorusGeometry(size * 0.54, 0.012, 8, 4),
      new THREE.MeshBasicMaterial({ color: 0x2f5f72, transparent: true, opacity: 0.8 }));
    frame.rotation.z = Math.PI / 4;
    g.add(frame);

    const tint = new THREE.Mesh(new THREE.PlaneGeometry(size * 0.9, size * 0.9),
      new THREE.MeshBasicMaterial({ color: 0x46e0ff, transparent: true, opacity: 0.05 + ratio * 0.04, blending: THREE.AdditiveBlending, depthWrite: false }));
    tint.position.z = 0.016;
    g.add(tint);

    this.mount(g, size / 2);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.52, z]);
    return g;
  }

  // ---------- screen (canvas display) ----------
  screen(opts = {}) {
    const { x = 0, z = 0, rot = 0, w = 1.24, h = 1.06, label = "Screen", texture = null } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const { canvas, ctx } = makeCanvas(512, Math.round((512 * h) / w));
    const tex = texture || canvasTexture(canvas);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })
    );
    panel.position.z = 0.012;
    g.add(panel);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x131d2a, metalness: 0.75, roughness: 0.4 });
    const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.07, h + 0.07, 0.05), frameMat);
    back.position.z = -0.02;
    g.add(back);

    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.16, h + 0.16),
      new THREE.MeshBasicMaterial({ color: 0x35e6c2, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.z = -0.055;
    g.add(glow);

    this.mount(g, h / 2);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + h / 2 + 0.2, z]);
    return { group: g, canvas, ctx, texture: tex };
  }

  // ---------- detector ----------
  detector(opts = {}) {
    const { x = 0, z = 0, rot = 0, label = "Detector", title = "POWER" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const mat = new THREE.MeshStandardMaterial({ color: 0x16212e, metalness: 0.8, roughness: 0.35 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.42), mat);
    body.position.z = -0.22;
    g.add(body);

    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.16, 24), mat);
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.06;
    g.add(head);

    const sensor = new THREE.Mesh(new THREE.CircleGeometry(0.115, 24),
      new THREE.MeshBasicMaterial({ color: 0x061018, toneMapped: false }));
    sensor.position.z = 0.145;
    g.add(sensor);

    // little live display
    const { canvas, ctx } = makeCanvas(256, 128);
    const dtex = canvasTexture(canvas);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15),
      new THREE.MeshBasicMaterial({ map: dtex, toneMapped: false }));
    disp.position.set(0, 0.12, 0.0);
    disp.rotation.x = -0.35;
    g.add(disp);

    this.mount(g, 0.25);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.5, z]);
    return { group: g, canvas, ctx, texture: dtex, draw: (power, unit = "mW", label2 = "") => {
      ctx.fillStyle = "#04110d"; ctx.fillRect(0, 0, 256, 128);
      ctx.strokeStyle = "#0e3a2c"; ctx.strokeRect(3, 3, 250, 122);
      ctx.fillStyle = "#3f6a5e"; ctx.font = "600 16px 'JetBrains Mono', monospace";
      ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(title, 12, 10);
      const t = typeof power === "number" ? power.toFixed(2) : power;
      ctx.fillStyle = "#7dffd2"; ctx.font = "700 46px 'JetBrains Mono', monospace";
      ctx.fillText(t, 12, 38);
      ctx.fillStyle = "#4f8b7c"; ctx.font = "500 18px 'JetBrains Mono', monospace";
      ctx.fillText(unit, 12, 92);
      if (label2) { ctx.fillStyle = "#355c52"; ctx.font = "500 12px 'JetBrains Mono', monospace"; ctx.fillText(label2, 12, 112); }
      dtex.needsUpdate = true;
    } };
  }

  // ---------- gain medium / plasma tube ----------
  gainTube(opts = {}) {
    const { x = 0, z = 0, rot = Math.PI / 2, length = 2.4, radius = 0.11, color = 0xff5b7d, label = "Gain medium" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, length, 24, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x9fb6c8, transparent: true, opacity: 0.13, roughness: 0.05,
        metalness: 0.1, side: THREE.DoubleSide, depthWrite: false,
      })
    );
    tube.rotation.x = Math.PI / 2;
    g.add(tube);

    const plasma = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, length * 0.96, 18, 1, false),
      new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false,
      })
    );
    plasma.rotation.x = Math.PI / 2;
    g.add(plasma);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.18, radius * 0.18, length * 0.96, 12),
      new THREE.MeshBasicMaterial({ color: 0xffc2cf, transparent: true, opacity: 0.7, toneMapped: false })
    );
    core.rotation.x = Math.PI / 2;
    g.add(core);

    const capMat = new THREE.MeshStandardMaterial({ color: 0x1d2a38, metalness: 0.85, roughness: 0.35 });
    const caps = [];
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.5, radius * 1.5, 0.12, 18), capMat);
      cap.rotation.x = Math.PI / 2;
      cap.position.z = (s * length) / 2;
      g.add(cap);
      caps.push(cap);
    }

    this.mount(g, radius, BEAM_Y);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.42, z]);
    return {
      group: g, plasma, core, tube, caps,
      setGlow: (v) => {
        plasma.material.opacity = 0.08 + 0.55 * v;
        core.material.opacity = 0.15 + 0.75 * v;
      },
      setLength: (len) => {
        const s = len / length;
        tube.scale.y = s;
        plasma.scale.y = s;
        core.scale.y = s;
        caps[0].position.z = -len / 2;
        caps[1].position.z = len / 2;
      },
    };
  }

  // ---------- polarizer ----------
  polarizer(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.3, label = "Polarizer", angle = 0 } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const { canvas, ctx } = makeCanvas(128, 128);
    ctx.fillStyle = "#071019"; ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(80,200,230,0.5)"; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) {
      ctx.beginPath(); ctx.moveTo(8 + i * 4.4, 10); ctx.lineTo(8 + i * 4.4, 118); ctx.stroke();
    }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, opacity: 0.9 }));
    disc.position.z = 0.02;
    g.add(disc);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x243646, metalness: 0.85, roughness: 0.3 }));
    g.add(rim);

    const axis = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.7, 0.012, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.75, toneMapped: false }));
    axis.position.z = 0.026;
    g.add(axis);

    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.22, z]);
    return { group: g, disc, rim, axis, setAngle: (a) => { disc.rotation.z = a; axis.rotation.z = a; } };
  }

  // ---------- dichroic / wavelength-selective mirror ----------
  dichroic(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.28, edge = "longpass", cutoff = 600, label = "Dichroic" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const { canvas, ctx } = makeCanvas(256, 256);
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, "#ffd88a");
    grad.addColorStop(0.45, "#ff9f43");
    grad.addColorStop(0.55, "#7e5cff");
    grad.addColorStop(1, "#2d235c");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(255,230,180,0.65)"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(128, 128, 116, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(10,8,20,0.72)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "600 24px 'JetBrains Mono', monospace";
    ctx.fillText(`${edge === "shortpass" ? "SP" : edge === "notch" ? "NF" : "LP"} ${Math.round(cutoff)}`, 128, 128);
    ctx.font = "500 15px 'JetBrains Mono', monospace";
    ctx.fillText("nm", 128, 154);

    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, 0.04, 40),
      new THREE.MeshStandardMaterial({ color: 0x3a2c18, metalness: 0.65, roughness: 0.3 })
    );
    disc.rotation.x = Math.PI / 2;
    g.add(disc);
    const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.96, 40),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), toneMapped: false }));
    face.position.z = 0.022;
    g.add(face);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x6b5128, metalness: 0.9, roughness: 0.25 })));
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.24, z]);
    return g;
  }

  // ---------- waveplate ----------
  waveplate(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.28, plate = "quarter", fastAxis = 0, label = "Waveplate" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;

    const { canvas, ctx } = makeCanvas(256, 256);
    const grad = ctx.createRadialGradient(96, 88, 8, 128, 128, 126);
    grad.addColorStop(0, "#efdcff");
    grad.addColorStop(0.35, "#b995ff");
    grad.addColorStop(0.75, "#5d3e9c");
    grad.addColorStop(1, "#1d1530");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(225,205,255,0.5)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(128, 128, 116, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "rgba(16,10,28,0.8)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 38px 'JetBrains Mono', monospace";
    const txt = plate === "half" ? "λ/2" : plate === "quarter" ? "λ/4" : plate === "eighth" ? "λ/8" : plate === "three_eighth" ? "3λ/8" : "λ";
    ctx.fillText(txt, 128, 128);

    const glass = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.035, 40),
      new THREE.MeshStandardMaterial({
        color: 0x9f7bff, metalness: 0.15, roughness: 0.05, transparent: true, opacity: 0.36,
        emissive: 0x24124a, emissiveIntensity: 1.0, depthWrite: false,
      }));
    glass.rotation.x = Math.PI / 2;
    g.add(glass);
    const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.94, 40),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, opacity: 0.92, toneMapped: false }));
    face.position.z = 0.02;
    g.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.019, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x4c3a68, metalness: 0.9, roughness: 0.28 }));
    g.add(rim);
    const axis = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.65, 0.012, 0.008),
      new THREE.MeshBasicMaterial({ color: 0xe3c9ff, transparent: true, opacity: 0.8, toneMapped: false }));
    axis.position.z = 0.028;
    axis.rotation.z = Math.PI - (fastAxis * Math.PI) / 180;
    g.add(axis);
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.24, z]);
    return g;
  }

  // ---------- beam dump ----------
  beamDump(opts = {}) {
    const { x = 0, z = 0, rot = Math.PI / 2, radius = 0.24, label = "Beam dump" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x11161d, metalness: 0.55, roughness: 0.62 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.26), bodyMat);
    body.position.z = -0.06;
    g.add(body);
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.17, 0.2, 24, 1, true), bodyMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = 0.12;
    g.add(cone);
    for (let i = -2; i <= 2; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x1d2732, metalness: 0.6, roughness: 0.5 }));
      fin.position.set(0, 0.13 + i * 0.025, -0.08);
      g.add(fin);
    }
    const mouth = new THREE.Mesh(new THREE.CircleGeometry(0.034, 20),
      new THREE.MeshBasicMaterial({ color: 0x02060a, toneMapped: false }));
    mouth.position.z = 0.221;
    g.add(mouth);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.345, 0.045, 0.012),
      new THREE.MeshBasicMaterial({ color: 0xd9a12b, toneMapped: false }));
    stripe.position.set(0, 0.1, 0.071);
    g.add(stripe);
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.2, z]);
    return g;
  }

  // ---------- iris diaphragm ----------
  iris(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.24, aperture = 10, label = "Iris" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const f = Math.min(0.74, Math.max(0.1, (aperture * 0.01) / (radius * 2)));
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.clearRect(0, 0, 256, 256);
    const grad = ctx.createRadialGradient(128, 120, 10, 128, 128, 126);
    grad.addColorStop(0.0, "#d5dde6");
    grad.addColorStop(0.55, "#7c8998");
    grad.addColorStop(1, "#303a46");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(128, 128, 124, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#020507";
    ctx.beginPath(); ctx.arc(128, 128, 124 * f, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(230,245,255,0.5)"; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118);
      ctx.lineTo(128 + Math.cos(a + 0.9) * 124 * f, 128 + Math.sin(a + 0.9) * 124 * f);
      ctx.stroke();
    }
    const plate = new THREE.Mesh(new THREE.CircleGeometry(radius, 40),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, toneMapped: false }));
    plate.position.z = 0.018;
    g.add(plate);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a3644, metalness: 0.85, roughness: 0.3 }));
    g.add(rim);
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.2, z]);
    return g;
  }

  // ---------- optical filter ----------
  filter(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.28, kind = "bandpass", cutoff = 532, label = "Filter" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const hue = kind === "longpass" ? 30 : kind === "shortpass" ? 205 : kind === "notch" ? 285 : kind === "nd" ? 0 : 145;
    const col = new THREE.Color().setHSL(hue / 360, 0.72, 0.54);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.03, 40),
      new THREE.MeshStandardMaterial({
        color: col, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.42,
        emissive: col.clone().multiplyScalar(0.15), emissiveIntensity: 1, depthWrite: false,
      }));
    glass.rotation.x = Math.PI / 2;
    g.add(glass);
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = "rgba(4,10,16,0.72)"; ctx.fillRect(18, 88, 220, 80);
    ctx.fillStyle = "#d9ecff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 26px 'JetBrains Mono', monospace";
    ctx.fillText(kind === "nd" ? "ND" : kind.slice(0, 4).toUpperCase(), 128, 118);
    ctx.font = "500 18px 'JetBrains Mono', monospace";
    ctx.fillText(kind === "nd" ? "" : `${Math.round(cutoff)} nm`, 128, 146);
    const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.94, 40),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), transparent: true, toneMapped: false }));
    face.position.z = 0.022;
    g.add(face);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a3a48, metalness: 0.85, roughness: 0.3 })));
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.22, z]);
    return g;
  }

  // ---------- diffraction grating ----------
  grating(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.28, lines = 600, kind = "reflection", label = "Grating" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const { canvas, ctx } = makeCanvas(256, 256);
    ctx.fillStyle = kind === "reflection" ? "#1b2029" : "#0a1620";
    ctx.fillRect(0, 0, 256, 256);
    const n = 56;
    for (let i = 0; i < n; i++) {
      const xx = (i + 0.5) * (256 / n);
      ctx.strokeStyle = kind === "reflection"
        ? (i % 2 ? "rgba(255,215,140,0.42)" : "rgba(120,150,190,0.18)")
        : "rgba(150,235,255,0.34)";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, 256); ctx.stroke();
    }
    ctx.fillStyle = "rgba(4,8,14,0.8)"; ctx.fillRect(26, 96, 204, 64);
    ctx.fillStyle = "#cfeaff"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.font = "700 26px 'JetBrains Mono', monospace";
    ctx.fillText(`${Math.round(lines)}`, 128, 118);
    ctx.font = "500 15px 'JetBrains Mono', monospace";
    ctx.fillText("lines / mm", 128, 144);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.04, 40),
      new THREE.MeshStandardMaterial({
        color: kind === "reflection" ? 0x3a3322 : 0x274456, metalness: 0.8,
        roughness: 0.28, transparent: kind === "transmission", opacity: kind === "transmission" ? 0.42 : 1,
      }));
    plate.rotation.x = Math.PI / 2;
    g.add(plate);
    const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.95, 40),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), toneMapped: false }));
    face.position.z = 0.026;
    g.add(face);
    g.add(new THREE.Mesh(new THREE.TorusGeometry(radius, 0.02, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x2d3846, metalness: 0.9, roughness: 0.25 })));
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.22, z]);
    return g;
  }

  // ---------- etalon ----------
  etalon(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.26, thickness = 0.12, label = "Etalon" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(radius * 1.6, radius * 1.6, thickness),
      new THREE.MeshStandardMaterial({
        color: 0x9fe8ff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.32,
        emissive: 0x0d3340, emissiveIntensity: 0.8, depthWrite: false,
      }));
    g.add(glass);
    for (const s of [-1, 1]) {
      const coat = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.56, radius * 1.56),
        new THREE.MeshBasicMaterial({ color: 0xffc879, transparent: true, opacity: 0.32, side: THREE.DoubleSide, toneMapped: false }));
      coat.position.z = s * (thickness / 2 + 0.002);
      g.add(coat);
    }
    const frame = new THREE.Mesh(new THREE.TorusGeometry(radius * 1.08, 0.018, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0x2a3a48, metalness: 0.9, roughness: 0.3 }));
    frame.rotation.z = Math.PI / 4;
    g.add(frame);
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.2, z]);
    return g;
  }

  // ---------- retroreflector ----------
  retro(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.22, label = "Retroreflector" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const cube = new THREE.Mesh(new THREE.OctahedronGeometry(radius * 1.1, 0),
      new THREE.MeshStandardMaterial({ color: 0x9fc6df, metalness: 0.95, roughness: 0.15 }));
    cube.rotation.z = Math.PI / 4;
    g.add(cube);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.018, 10, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a3a48, metalness: 0.9, roughness: 0.3 }));
    g.add(rim);
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.2, z]);
    return g;
  }

  // ---------- Faraday isolator ----------
  isolator(opts = {}) {
    const { x = 0, z = 0, rot = 0, radius = 0.17, label = "Faraday isolator" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a2634, metalness: 0.82, roughness: 0.34 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.42, 26), mat);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.008, 0.012, 8, 26),
        new THREE.MeshStandardMaterial({ color: 0x3a4a5e, metalness: 0.9, roughness: 0.25 }));
      ring.position.z = s * 0.19;
      g.add(ring);
    }
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.12, 4),
      new THREE.MeshBasicMaterial({ color: 0xc9b8ff, toneMapped: false }));
    arrow.rotation.x = Math.PI / 2;
    arrow.position.z = 0.225;
    g.add(arrow);
    this.mount(g, radius);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + radius + 0.26, z]);
    return g;
  }

  // ---------- crystal / Pockels cell / AOM body ----------
  crystal(opts = {}) {
    const { x = 0, z = 0, rot = 0, length = 10, tint = 0x9fe8ff, role = "nonlinear", label = "Crystal" } = opts;
    const visLen = Math.min(0.95, Math.max(0.18, Number(length) * 0.012));
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, visLen),
      new THREE.MeshStandardMaterial({
        color: tint, metalness: 0.18, roughness: 0.06, transparent: true, opacity: 0.42,
        emissive: new THREE.Color(tint).multiplyScalar(0.16), emissiveIntensity: 1, depthWrite: false,
      }));
    g.add(glass);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, visLen * 0.94, 12),
      new THREE.MeshBasicMaterial({
        color: role === "nonlinear" ? 0x7dffd2 : role === "eo" ? 0xc9b8ff : role === "ao" ? 0x8fd8ff : 0xff7d9c,
        transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
    core.rotation.x = Math.PI / 2;
    g.add(core);
    const edge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.268, 0.228, visLen)),
      new THREE.LineBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.36 })
    );
    g.add(edge);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1d2a38, metalness: 0.85, roughness: 0.35 });
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.045), capMat);
      cap.position.z = s * (visLen / 2 + 0.018);
      g.add(cap);
    }
    this.mount(g, 0.2);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.36, z]);
    return g;
  }

  // ---------- prism (extruded real polygon) ----------
  prismObject(opts = {}) {
    const { x = 0, z = 0, rot = 0, polygon = [], tint = 0x9fe8ff, label = "Prism" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    if (!polygon.length) return g;
    const shape = new THREE.Shape();
    polygon.forEach((p, i) => {
      if (i === 0) shape.moveTo(p.x, p.z); else shape.lineTo(p.x, p.z);
    });
    shape.closePath();
    const depth = 0.42;
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, depth / 2, 0);
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: tint, metalness: 0.18, roughness: 0.05, transparent: true, opacity: 0.34,
      emissive: new THREE.Color(tint).multiplyScalar(0.08), emissiveIntensity: 1,
      side: THREE.DoubleSide, depthWrite: false,
    }));
    g.add(mesh);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(geo, 25),
      new THREE.LineBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.42 })
    );
    g.add(edges);
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x1b2736, metalness: 0.85, roughness: 0.35 }));
    bottom.position.y = -0.28;
    g.add(bottom);
    this.mount(g, 0.2);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.7, z]);
    return g;
  }

  // ---------- polarizing beam splitter ----------
  pbs(opts = {}) {
    const { x = 0, z = 0, rot = Math.PI / 4, size = 0.42, label = "Polarizing splitter" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(size, size, 0.24),
      new THREE.MeshStandardMaterial({
        color: 0xc9b8ff, metalness: 0.25, roughness: 0.05, transparent: true, opacity: 0.3,
        emissive: 0x1c1440, emissiveIntensity: 0.9, depthWrite: false,
      }));
    g.add(glass);
    const diag = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.28, size * 1.28),
      new THREE.MeshBasicMaterial({ color: 0xc9b8ff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    diag.rotation.z = Math.PI / 4;
    g.add(diag);
    const frame = new THREE.Mesh(new THREE.TorusGeometry(size * 0.56, 0.012, 8, 4),
      new THREE.MeshBasicMaterial({ color: 0x5b4f8a, transparent: true, opacity: 0.9 }));
    frame.rotation.z = Math.PI / 4;
    g.add(frame);
    this.mount(g, size / 2);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.52, z]);
    return g;
  }

  // ---------- bench electronics: DC / driver / HV / RF / TEC ----------
  psu(opts = {}) {
    const { x = 0, z = 0, rot = 0, kind = "dc", voltage = 12, current = 5, label = "Power supply" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a2432, metalness: 0.62, roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.34, 0.36), mat);
    body.position.y = -0.78;
    g.add(body);
    const { canvas, ctx } = makeCanvas(256, 96);
    ctx.fillStyle = "#04110d"; ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = "#0e3a2c"; ctx.strokeRect(2, 2, 252, 92);
    ctx.fillStyle = "#3f6a5e"; ctx.font = "600 13px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillText(kind.toUpperCase(), 10, 8);
    ctx.fillStyle = "#7dffd2"; ctx.font = "700 32px 'JetBrains Mono', monospace";
    ctx.fillText(`${Math.round(voltage)} V`, 10, 28);
    ctx.fillStyle = "#4f8b7c"; ctx.font = "500 15px 'JetBrains Mono', monospace";
    ctx.fillText(`${Number(current).toFixed(1)} A`, 10, 66);
    const dtex = canvasTexture(canvas);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.14),
      new THREE.MeshBasicMaterial({ map: dtex, toneMapped: false }));
    disp.position.set(-0.04, -0.72, 0.184);
    g.add(disp);
    for (const [i, dz] of [[0, 0.12], [1, 0.18]]) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 18),
        new THREE.MeshStandardMaterial({ color: 0x3a4a5e, metalness: 0.8, roughness: 0.3 }));
      knob.rotation.x = Math.PI / 2;
      knob.position.set(0.18, -0.72 - i * 0.09, 0.19);
      g.add(knob);
    }
    const led = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16),
      new THREE.MeshBasicMaterial({ color: 0x35e6c2, toneMapped: false }));
    led.position.set(0.22, -0.62, 0.182);
    g.add(led);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.34, z]);
    return g;
  }

  // ---------- water chiller ----------
  chiller(opts = {}) {
    const { x = 0, z = 0, rot = 0, setpoint = 20, label = "Chiller" } = opts;
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    g.rotation.y = rot;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.36, 0.42),
      new THREE.MeshStandardMaterial({ color: 0x16242d, metalness: 0.55, roughness: 0.5 }));
    body.position.y = -0.77;
    g.add(body);
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24),
      new THREE.MeshStandardMaterial({ color: 0x2a4c5c, metalness: 0.7, roughness: 0.35 }));
    fan.rotation.x = Math.PI / 2;
    fan.position.set(-0.14, -0.77, 0.22);
    g.add(fan);
    const { canvas, ctx } = makeCanvas(200, 72);
    ctx.fillStyle = "#031018"; ctx.fillRect(0, 0, 200, 72);
    ctx.strokeStyle = "#12384a"; ctx.strokeRect(2, 2, 196, 68);
    ctx.fillStyle = "#46e0ff"; ctx.font = "700 28px 'JetBrains Mono', monospace";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(`${Number(setpoint).toFixed(1)}°C`, 100, 36);
    const disp = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.09),
      new THREE.MeshBasicMaterial({ map: canvasTexture(canvas), toneMapped: false }));
    disp.position.set(0.12, -0.77, 0.215);
    g.add(disp);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + 0.34, z]);
    return g;
  }

  // ---------- arbitrary simple box (for modulators etc.) ----------
  boxAt(x, z, w, h, d, color = 0x16212e, label = null) {
    const g = new THREE.Group();
    g.position.set(x, BEAM_Y, z);
    const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.38 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    g.add(box);
    this.add(g);
    if (label) this.label(label, [x, BEAM_Y + h / 2 + 0.16, z]);
    return g;
  }

  beam(points, opts = {}) {
    const b = new Beam(this, points, opts);
    this.beams.push(b);
    return b;
  }

  removeBeam(b) {
    const i = this.beams.indexOf(b);
    if (i >= 0) this.beams.splice(i, 1);
    b.dispose();
  }

  update(dt) {
    for (const b of this.beams) b.update(dt);
  }
}

// ---------- screen drawing helpers ----------
export function clearScreen(screen, fill = "#02050a") {
  const { ctx, canvas } = screen;
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

export function screenGlow(screen, x, y, r, color = "255,80,110", alpha = 1) {
  const { ctx } = screen;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${color},${alpha})`);
  g.addColorStop(0.35, `rgba(${color},${alpha * 0.35})`);
  g.addColorStop(1, `rgba(${color},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

export function screenGrid(screen, step = 64) {
  const { ctx, canvas } = screen;
  ctx.strokeStyle = "rgba(80,120,150,0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += step) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += step) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke();
  }
}
