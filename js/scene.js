// ============================================================
//  scene.js — renderer, studio, optical table, camera rig
// ============================================================
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { CSS2DRenderer, CSS2DObject } from "three/addons/renderers/CSS2DRenderer.js";

export const TABLE = { w: 12, d: 8, top: 0 };
export const BEAM_Y = 0.98;

export class LabScene {
  constructor(canvas, labelHost) {
    this.canvas = canvas;
    this.labelHost = labelHost;
    this.clock = new THREE.Clock();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x04060b);
    this.scene.fog = new THREE.FogExp2(0x04060b, 0.028);

    this.camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    this.camera.position.set(7.6, 6.2, 8.8);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.9, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.rotateSpeed = 0.7;
    this.controls.zoomSpeed = 0.75;
    this.controls.panSpeed = 0.7;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 24;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minPolarAngle = 0.04;
    this.controls.screenSpacePanning = false;

    this.css2d = new CSS2DRenderer({ element: labelHost });
    this.css2d.setSize(1, 1);

    this._buildLights();
    this._buildRoom();
    this._buildTable();
    this._buildDust();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.72, 0.62, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    this._camAnim = null;
    this.labelsVisible = true;

    // geometry cache
    this.geo = {
      cyl: new THREE.CylinderGeometry(1, 1, 1, 12, 1, true),
      cylSolid: new THREE.CylinderGeometry(1, 1, 1, 20, 1, false),
      sphere: new THREE.SphereGeometry(1, 16, 12),
      box: new THREE.BoxGeometry(1, 1, 1),
    };

    this.resize();
  }

  _buildLights() {
    this.scene.add(new THREE.AmbientLight(0x7f95b8, 0.55));

    const hemi = new THREE.HemisphereLight(0x9dc7ff, 0x05070c, 1.15);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(6, 10, 7);
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x6a9dff, 1.35);
    fill.position.set(-9, 5, 6);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0x2b6dff, 1.1);
    rim.position.set(4, 4, -9);
    this.scene.add(rim);

    const cyan = new THREE.PointLight(0x1fe0ff, 34, 26, 2);
    cyan.position.set(-6.5, 4.4, 4.6);
    this.scene.add(cyan);

    const rose = new THREE.PointLight(0xff2255, 26, 22, 2);
    rose.position.set(7, 3.4, -6);
    this.scene.add(rose);

    const top = new THREE.PointLight(0xdfefff, 20, 20, 2);
    top.position.set(0, 8, 1.5);
    this.scene.add(top);
  }

  _buildRoom() {
    // floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x05080e, roughness: 0.96, metalness: 0.05,
    });
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 64), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -3.25;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(44, 44, 0x0b1624, 0x080f18);
    grid.position.y = -3.24;
    grid.material.transparent = true;
    grid.material.opacity = 0.55;
    this.scene.add(grid);

    // soft glow pad under the table
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, "rgba(55,120,180,0.28)");
    rg.addColorStop(0.45, "rgba(30,70,120,0.1)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(17, 13),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = -3.23;
    this.scene.add(pad);

    // distant wall light strips
    const stripMat = new THREE.MeshBasicMaterial({ color: 0x0d2436, transparent: true, opacity: 0.7 });
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 4.2, 0.06), stripMat);
      strip.position.set(i * 5.4, -1, -13);
      this.scene.add(strip);
    }
  }

  _buildTable() {
    const g = new THREE.Group();
    g.name = "optical-table";

    const topMat = new THREE.MeshStandardMaterial({
      color: 0x101826, metalness: 0.72, roughness: 0.42,
    });
    const top = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w, 0.24, TABLE.d), topMat);
    top.position.y = -0.12;
    g.add(top);

    const skirtMat = new THREE.MeshStandardMaterial({
      color: 0x070c14, metalness: 0.6, roughness: 0.55,
    });
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w + 0.3, 0.42, TABLE.d + 0.3), skirtMat);
    skirt.position.y = -0.46;
    g.add(skirt);

    const trimMat = new THREE.MeshBasicMaterial({ color: 0x17344a, transparent: true, opacity: 0.55 });
    const trim = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w + 0.34, 0.012, TABLE.d + 0.34), trimMat);
    trim.position.y = -0.26;
    g.add(trim);

    // mounting-hole grid
    const holeGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.014, 10);
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x02040a, roughness: 0.8, metalness: 0.4 });
    const cols = 31, rows = 21;
    const holes = new THREE.InstancedMesh(holeGeo, holeMat, cols * rows);
    const m = new THREE.Matrix4();
    let i = 0;
    for (let x = 0; x < cols; x++) {
      for (let z = 0; z < rows; z++) {
        m.makeTranslation(-5.58 + x * 0.372, 0.004, -3.72 + z * 0.372);
        holes.setMatrixAt(i++, m);
      }
    }
    holes.instanceMatrix.needsUpdate = true;
    g.add(holes);

    // edge line
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(TABLE.w, 0.24, TABLE.d)),
      new THREE.LineBasicMaterial({ color: 0x2a4b66, transparent: true, opacity: 0.5 })
    );
    edges.position.y = -0.12;
    g.add(edges);

    // legs
    const legMat = new THREE.MeshStandardMaterial({ color: 0x080e16, metalness: 0.8, roughness: 0.4 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 2.8, 12), legMat);
        leg.position.set(sx * 5.2, -1.95, sz * 3.2);
        g.add(leg);
        const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.12, 14), legMat);
        foot.position.set(sx * 5.2, -3.18, sz * 3.2);
        g.add(foot);
      }
    }

    // nameplate on the front edge
    const nc = document.createElement("canvas");
    nc.width = 1024; nc.height = 96;
    const ng = nc.getContext("2d");
    ng.fillStyle = "#060b12"; ng.fillRect(0, 0, 1024, 96);
    ng.strokeStyle = "#123044"; ng.lineWidth = 2; ng.strokeRect(4, 4, 1016, 88);
    ng.font = "600 30px 'JetBrains Mono', monospace";
    ng.fillStyle = "#3f6f8a";
    ng.textAlign = "center"; ng.textBaseline = "middle";
    ng.fillText("L A S E R L A B   ·   O P T I C A L   T A B L E   ·   M6", 512, 50);
    const ntex = new THREE.CanvasTexture(nc);
    ntex.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 0.3),
      new THREE.MeshBasicMaterial({ map: ntex, transparent: true, opacity: 0.8 })
    );
    plate.position.set(0, -0.46, TABLE.d / 2 + 0.155);
    g.add(plate);

    this.scene.add(g);
    this.table = g;
  }

  _buildDust() {
    const N = 340;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 22;
      pos[i * 3 + 1] = Math.random() * 9 - 2.4;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 16;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0x8fc3ff, size: 0.018, transparent: true, opacity: 0.32,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.dust = new THREE.Points(geo, mat);
    this.scene.add(this.dust);
  }

  addLabel(text, position, cls = "") {
    const div = document.createElement("div");
    div.className = "scene-label " + cls;
    div.innerHTML = text;
    const obj = new CSS2DObject(div);
    obj.position.copy(position);
    obj.userData.isLabel = true;
    this.scene.add(obj);
    return obj;
  }

  flyTo(pos, target, duration = 0.85) {
    this._camAnim = {
      t: 0,
      dur: duration,
      fromPos: this.camera.position.clone(),
      toPos: new THREE.Vector3(...pos),
      fromTgt: this.controls.target.clone(),
      toTgt: new THREE.Vector3(...target),
    };
  }

  setView(name) {
    const presets = {
      perspective: { pos: [7.6, 6.2, 8.8], tgt: [0, 0.85, 0] },
      top: { pos: [0.001, 11.2, 0.001], tgt: [0, 0.5, 0] },
      side: { pos: [0.5, 3.2, 10.2], tgt: [0, 0.95, 0] },
      front: { pos: [10.4, 3.2, 0.5], tgt: [0, 0.95, 0] },
      focus: { pos: [5.2, 2.6, 5.6], tgt: [1.2, 0.95, 1.2] },
      closeup: { pos: [3.2, 2.2, 3.6], tgt: [0, 0.95, 0] },
    };
    const p = presets[name] || presets.perspective;
    this.flyTo(p.pos, p.tgt);
    return p;
  }

  resize() {
    const canvas = this.renderer.domElement;
    const parent = canvas.parentElement;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // A tall phone screen has a narrow horizontal view. Open the vertical
    // field of view so the whole optical table stays in frame.
    const baseFov = 42;
    const refAspect = 1.15;
    this.camera.fov = aspect < refAspect
      ? Math.min(80, THREE.MathUtils.radToDeg(2 * Math.atan(
          Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) * refAspect / aspect
        )))
      : baseFov;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.css2d.setSize(w, h);
    this._w = w;
    this._h = h;
  }

  // Quality switch: "lite" turns off bloom and drops the render scale.
  setQuality(mode = "high") {
    const lite = mode === "lite";
    this.lite = lite;
    if (this.bloom) this.bloom.enabled = !lite;
    this.renderer.setPixelRatio(lite ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
    if (this.composer?.setPixelRatio) this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.resize();
  }

  render(dt) {
    if (this._camAnim) {
      const a = this._camAnim;
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      const e = 1 - Math.pow(1 - k, 3);
      this.camera.position.lerpVectors(a.fromPos, a.toPos, e);
      this.controls.target.lerpVectors(a.fromTgt, a.toTgt, e);
      if (k >= 1) this._camAnim = null;
    }
    if (this.dust) {
      this.dust.rotation.y += dt * 0.0035;
      this.dust.position.y = Math.sin(this.clock.elapsedTime * 0.12) * 0.08;
    }
    this.controls.update();
    this.composer.render();
    this.css2d.render(this.scene, this.camera);
  }
}
