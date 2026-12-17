// ============================================================
//  custom.js — the user-built MSc/PhD-style optical bench
//  Searchable catalogue, stateful ray tracer, draggable 3D parts.
// ============================================================
import * as THREE from "three";
import { BEAM_Y, TABLE } from "./scene.js";
import { rad, fmt, clamp } from "./physics.js";
import {
  TYPES, CATEGORIES, BENCH_TEMPLATES, makeId, makeComponent, MEDIA, CRYSTALS,
  idealPMAngle, idealQPMPeriod,
} from "./catalog/index.js";
import {
  V, add, sub, mul, dirOf, normalOf, tangentOf, prismLocalPolygon, prismWorldPolygon,
  materialTint, spectralHex, spectralCss, spectralColor, powerParts, nonlinearOutputs,
} from "./bench/geometry.js";
import { traceBench, halfOf } from "./bench/tracer.js";
import { renderBuilder } from "./bench/ui.js";

export { TYPES, CATEGORIES, BENCH_TEMPLATES, makeId, makeComponent };

const DISPLAY_MM = 0.01;

function familyOf(comp) {
  return (TYPES[comp.type] || {}).family || comp.type;
}
function wavelengthOf(comp) {
  return Number(comp.wavelength) || 632.8;
}

// ============================================================
//  CustomExperiment
// ============================================================
export class CustomExperiment {
  static meta = {
    id: "custom",
    title: "Custom Optical Bench",
    category: "CUSTOM BENCH",
    group: "My custom setups",
    icon: "✎",
    tag: "user-built · catalogue bench",
    blurb: "A blank optical table with a full laser-lab catalogue: gas, solid-state, diode and fibre sources, cavity optics, dichroics, waveplates, prisms, gratings, χ⁽²⁾ crystals, electronics and detectors.",
  };

  constructor(lab, config) {
    this.lab = lab;
    this.config = config;
    this.comps = config.components || (config.components = []);
    this.params = {
      wavelength: Number(config.wavelength) || 632.8,
      power: Number(config.power) || 1.0,
    };
    this.nodes = {};
    this.rayBeams = [];
    this.rayPaths = [];
    this.screenHits = new Map();
    this.detectorHits = new Map();
    this.stats = { prism: new Map(), nonlinear: new Map(), rays: 0, segments: 0, tir: 0, clipped: 0, absorbed: 0 };
    this.selectedId = null;
    this.time = 0;
    this._needsTrace = true;
    this._dragging = null;
    this._editorHost = null;
    this._catalogQuery = "";
    this._ui = null;
    this._detectorTotal = 0;
    this.stageSubtitle = "Custom optical bench · catalogue parts · live ray trace";

    this.cameras = {
      perspective: { pos: [7.6, 6.0, 8.4], target: [0, 0.95, 0] },
      top: { pos: [0.001, 11.2, 0.001], target: [0, 0.5, 0] },
      side: { pos: [0.4, 3.4, 10.2], target: [0, 0.95, 0] },
      focus: { pos: [4.6, 2.8, 5.0], target: [0, 0.98, 0] },
    };

    this.raycaster = new THREE.Raycaster();
    this.tablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -BEAM_Y);
    this._tmpVec = new THREE.Vector3();
    this._ndc = new THREE.Vector2();

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);
  }

  // ---------------- scene ----------------
  build() {
    this.hitMat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, depthWrite: false, colorWrite: false,
    });
    this.nodes = {};
    this.rayBeams = [];
    for (const comp of this.comps) this._buildComponent(comp);
    this._buildSelector();
    this._attachPointer();
    this._traceNow();
  }

  _buildComponent(comp) {
    const lab = this.lab;
    const meta = TYPES[comp.type] || TYPES.mirror;
    const rot = rad(comp.rot);
    const node = { comp, meta };
    const label = null;
    // Catalogue presets (laser_ndyag, mirror_hr, prism_bk7, …) share a
    // builder with their base family; switch on the family, not the key.
    const family = familyOf(comp);

    switch (family) {
      case "laser": {
        const wl = wavelengthOf(comp);
        const sourceColor = spectralHex(wl);
        node.group = lab.laser({
          x: comp.x, z: comp.z, rot,
          color: sourceColor, wavelength: wl, label,
        });
        node.group.traverse((o) => {
          if (o.isMesh && o.geometry?.type === "CircleGeometry" && !node.aperture) node.aperture = o;
          if (o.isSprite && !node.halo) node.halo = o;
        });
        break;
      }
      case "gain": {
        const wl = (MEDIA[comp.medium] || {}).wavelength || 632.8;
        const g = lab.gainTube({
          x: comp.x, z: comp.z, rot,
          length: comp.length ?? 0.9, radius: 0.1,
          color: spectralHex(wl), label,
        });
        node.group = g.group;
        node.gain = g;
        break;
      }
      case "mirror":
        node.group = lab.mirror({
          x: comp.x, z: comp.z, rot,
          radius: Math.max(0.08, Number(comp.diameter) || 0.56) / 2,
          curved: Math.abs(Number(comp.roc) || 0) > 0.03, label,
        });
        break;
      case "dichroic":
        node.group = lab.dichroic({
          x: comp.x, z: comp.z, rot, radius: 0.28,
          edge: comp.edge, cutoff: comp.cutoff, label,
        });
        break;
      case "retro":
        node.group = lab.retro({ x: comp.x, z: comp.z, rot, radius: 0.22, label });
        break;
      case "dump":
        node.group = lab.beamDump({ x: comp.x, z: comp.z, rot, radius: 0.24, label });
        break;
      case "beamsplitter":
        node.group = lab.beamsplitter({
          x: comp.x, z: comp.z, rot, size: 0.4, ratio: comp.ratio, label,
        });
        break;
      case "pbs":
        node.group = lab.pbs({ x: comp.x, z: comp.z, rot, size: 0.4, label });
        break;
      case "etalon":
        node.group = lab.etalon({ x: comp.x, z: comp.z, rot, radius: 0.26, label });
        break;
      case "grating":
        node.group = lab.grating({
          x: comp.x, z: comp.z, rot, radius: 0.28,
          lines: comp.lines, kind: comp.kind, label,
        });
        break;
      case "lens":
        node.group = lab.lens({
          x: comp.x, z: comp.z, rot,
          radius: Math.max(0.06, Number(comp.diameter) || 0.56) / 2, label,
        });
        break;
      case "polarizer": {
        const pol = lab.polarizer({
          x: comp.x, z: comp.z, rot, radius: 0.28,
          angle: rad(comp.axis || 0), label,
        });
        node.group = pol.group;
        node.pol = pol;
        break;
      }
      case "waveplate":
        node.group = lab.waveplate({
          x: comp.x, z: comp.z, rot, radius: 0.28,
          plate: comp.plate, fastAxis: comp.fast_axis, label,
        });
        break;
      case "isolator":
        node.group = lab.isolator({ x: comp.x, z: comp.z, rot, radius: 0.17, label });
        break;
      case "prism":
        node.group = lab.prismObject({
          x: comp.x, z: comp.z, rot,
          polygon: prismLocalPolygon(comp.shape, comp.apex, comp.size),
          tint: materialTint(comp), label,
        });
        break;
      case "crystal":
        node.group = lab.crystal({
          x: comp.x, z: comp.z, rot,
          length: comp.length, role: comp.role,
          tint: (CRYSTALS[comp.material] || {}).tint || "#9fe8ff", label,
        });
        break;
      case "screen": {
        const scr = lab.screen({
          x: comp.x, z: comp.z, rot,
          w: comp.w ?? 1.0, h: (comp.w ?? 1.0) * 0.86, label,
        });
        node.group = scr.group;
        node.screen = scr;
        break;
      }
      case "detector": {
        const det = lab.detector({ x: comp.x, z: comp.z, rot, label, title: "CUSTOM" });
        node.group = det.group;
        node.det = det;
        break;
      }
      case "psu":
        node.group = lab.psu({
          x: comp.x, z: comp.z, rot, kind: comp.kind,
          voltage: comp.voltage, current: comp.current, label,
        });
        break;
      case "chiller":
        node.group = lab.chiller({
          x: comp.x, z: comp.z, rot, setpoint: comp.setpoint, label,
        });
        break;
      default:
        node.group = lab.boxAt(comp.x, comp.z, 0.36, 0.3, 0.36, 0x16212e, label);
        break;
    }

    node.label = lab.label(comp.name || meta.name || comp.type,
      [comp.x, BEAM_Y + (meta.height || 0.5), comp.z]);
    node.proxy = new THREE.Mesh(
      new THREE.CylinderGeometry(
        Math.min(0.78, Math.max(meta.half || 0.2, (comp.w ? comp.w / 2 : 0)) + 0.14),
        Math.min(0.78, Math.max(meta.half || 0.2, (comp.w ? comp.w / 2 : 0)) + 0.14),
        0.95, 10),
      this.hitMat
    );
    node.proxy.position.set(comp.x, BEAM_Y, comp.z);
    node.proxy.userData.compId = comp.id;
    node.proxy.userData.isCustomProxy = true;
    lab.add(node.proxy);
    this.nodes[comp.id] = node;
    this._applyNodeTransform(comp);
  }

  _buildSelector() {
    this.selMat = new THREE.MeshBasicMaterial({
      color: 0x35e6c2, transparent: true, opacity: 0.75,
      depthWrite: false, toneMapped: false,
    });
    this.selRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.011, 8, 48), this.selMat);
    this.selRing.rotation.x = Math.PI / 2;
    this.selRing.position.y = 0.025;
    this.selRing.visible = false;
    this.lab.add(this.selRing);
  }

  _applyNodeTransform(comp) {
    const node = this.nodes[comp.id];
    if (!node) return;
    const meta = TYPES[comp.type] || TYPES.mirror;
    node.group.position.x = comp.x;
    node.group.position.z = comp.z;
    node.group.rotation.y = rad(comp.rot);
    node.label.position.set(comp.x, BEAM_Y + (meta.height || 0.5), comp.z);
    node.proxy.position.set(comp.x, BEAM_Y, comp.z);
    const fam = familyOf(comp);
    if (fam === "gain" && node.gain?.setLength) node.gain.setLength(comp.length ?? 0.9);
    if (fam === "polarizer" && node.pol?.setAngle) node.pol.setAngle(rad(comp.axis || 0));
    if (fam === "laser") {
      const base = new THREE.Color(spectralHex(wavelengthOf(comp)));
      if (node.aperture) node.aperture.material.color.copy(base.clone().lerp(new THREE.Color(0xffffff), 0.7));
      if (node.halo) node.halo.material.color.copy(base);
    }
  }

  _updateSelector() {
    if (!this.selRing) return;
    const comp = this.comps.find((c) => c.id === this.selectedId);
    this.selRing.visible = !!comp;
    if (comp) {
      const meta = TYPES[comp.type] || TYPES.mirror;
      const scale = Math.min(2.2, Math.max(0.9, ((meta.half || 0.24) + 0.2) / 0.52));
      this.selRing.scale.setScalar(scale);
      this.selRing.position.set(comp.x, 0.025, comp.z);
    }
  }

  _destroyNode(comp) {
    const node = this.nodes[comp.id];
    if (!node) return;
    if (node.group) {
      this.lab.root.remove(node.group);
      node.group.traverse((o) => {
        if (o.isMesh || o.isSprite || o.isPoints || o.isLine) {
          o.geometry?.dispose?.();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!m) continue;
            if (m.map) m.map.dispose?.();
            m.dispose?.();
          }
        }
      });
    }
    if (node.proxy) {
      this.lab.root.remove(node.proxy);
      node.proxy.geometry?.dispose?.();
    }
    if (node.label) {
      this.lab.labels = this.lab.labels.filter((l) => l !== node.label);
      node.label.removeFromParent?.();
      node.label.element?.remove?.();
    }
    delete this.nodes[comp.id];
  }

  _rebuildNode(comp) {
    this._destroyNode(comp);
    this._buildComponent(comp);
    this._updateSelector();
    this._needsTrace = true;
    this.refresh();
  }

  _reloadScene() {
    this._detachPointer();
    this.lab.clear();
    this.nodes = {};
    this.rayBeams = [];
    this.build();
    this._renderBuilder();
    this._notify(true);
  }

  // ---------------- pointer interaction ----------------
  _attachPointer() {
    const el = this.lab.scene.renderer.domElement;
    this._canvas = el;
    el.addEventListener("pointerdown", this._onPointerDown, true);
    window.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("pointercancel", this._onPointerUp);
  }

  _detachPointer() {
    if (this._canvas) this._canvas.removeEventListener("pointerdown", this._onPointerDown, true);
    window.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerUp);
    if (this.lab.scene.controls) this.lab.scene.controls.enabled = true;
  }

  _setNdc(e) {
    const rect = this._canvas.getBoundingClientRect();
    this._ndc.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(this._ndc, this.lab.scene.camera);
  }

  _onPointerDown(e) {
    if (e.button !== 0) return;
    if (!this.comps.length) return;
    this._setNdc(e);
    const proxies = Object.values(this.nodes).map((n) => n.proxy).filter(Boolean);
    const hits = this.raycaster.intersectObjects(proxies, false);
    if (!hits.length) {
      if (this.selectedId) {
        this.selectedId = null;
        this._updateSelector();
        this._renderBuilder();
      }
      return;
    }
    e.stopPropagation();
    e.preventDefault();
    const compId = hits[0].object.userData.compId;
    this.selectedId = compId;
    this._updateSelector();
    const comp = this.comps.find((c) => c.id === compId);
    if (!comp) return;
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.tablePlane, point)) return;
    this._dragging = { id: compId, offX: comp.x - point.x, offZ: comp.z - point.z };
    this.lab.scene.controls.enabled = false;
    this._renderBuilder();
    this._notify(false);
  }

  _onPointerMove(e) {
    if (!this._dragging) return;
    this._setNdc(e);
    const point = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.tablePlane, point)) return;
    const comp = this.comps.find((c) => c.id === this._dragging.id);
    if (!comp) return;
    const x = clamp(point.x + this._dragging.offX, -TABLE.w / 2 + 0.32, TABLE.w / 2 - 0.32);
    const z = clamp(point.z + this._dragging.offZ, -TABLE.d / 2 + 0.32, TABLE.d / 2 - 0.32);
    comp.x = Math.round(x * 100) / 100;
    comp.z = Math.round(z * 100) / 100;
    this._applyNodeTransform(comp);
    this._syncEditor();
    this._updateSelector();
    this._needsTrace = true;
  }

  _onPointerUp() {
    if (!this._dragging) return;
    this._dragging = null;
    if (this.lab.scene.controls) this.lab.scene.controls.enabled = true;
    this._traceNow();
    this._renderBuilder();
    this._notify(true);
  }

  // ---------------- trace & visuals ----------------
  _traceNow() {
    const { paths, screenHits, detectorHits, stats } = traceBench(this);
    this.rayPaths = paths;
    this.screenHits = screenHits;
    this.detectorHits = detectorHits;
    this.stats = stats;

    let maxSeg = 0;
    for (const p of paths) maxSeg = Math.max(maxSeg, p.power);
    if (maxSeg <= 0) maxSeg = 1;

    for (let i = 0; i < paths.length; i++) {
      const p = paths[i];
      if (!this.rayBeams[i]) {
        this.rayBeams[i] = this.lab.beam(
          [[p.a.x, BEAM_Y, p.a.z], [p.b.x, BEAM_Y, p.b.z]],
          {
            color: spectralHex(p.wl), radius: 0.010, photonCount: 3, speed: 1.9,
            coreWhite: 0.42, glowMul: 2.1, hazeMul: 4.2,
          },
        );
      }
      const b = this.rayBeams[i];
      b.setPath([[p.a.x, BEAM_Y, p.a.z], [p.b.x, BEAM_Y, p.b.z]]);
      b.setColor(spectralHex(p.wl));
      const rel = Math.pow(Math.max(0, p.power) / maxSeg, 0.38);
      b.setIntensity(clamp(0.06 + 0.94 * rel, 0.06, 1));
      b.group.visible = true;
    }
    for (let i = paths.length; i < this.rayBeams.length; i++) {
      this.rayBeams[i].group.visible = false;
    }

    for (const comp of this.comps) {
      if (familyOf(comp) === "screen") this._drawScreen(comp, screenHits.get(comp.id) || []);
    }

    let total = 0;
    for (const comp of this.comps) {
      if (familyOf(comp) !== "detector") continue;
      const rec = detectorHits.get(comp.id) || { power: 0, wl: new Map() };
      total += rec.power;
      const node = this.nodes[comp.id];
      if (node?.det) {
        const p = powerParts(rec.power);
        let dom = 0, best = 0, lines = 0;
        for (const [wl, pw] of rec.wl) {
          if (pw > best) { best = pw; dom = wl; }
        }
        for (const [, pw] of rec.wl) if (best > 0 && pw >= best * 0.05) lines += 1;
        node.det.draw(p.n, p.u, lines > 1 ? `${lines} lines` : dom ? `λ ${Math.round(dom)} nm` : "NO SIGNAL");
      }
    }
    this._detectorTotal = total;
    this._needsTrace = false;
  }

  _drawScreen(comp, hits) {
    const node = this.nodes[comp.id];
    if (!node?.screen) return;
    const { ctx, canvas, texture } = node.screen;
    const W = canvas.width, H = canvas.height;
    ctx.fillStyle = "#02050a";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(60,100,125,0.10)";
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += W / 8) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += H / 6) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(90,150,180,0.22)";
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();

    let maxP = 0;
    for (const h of hits) maxP = Math.max(maxP, h.power);
    if (maxP <= 0) maxP = 1;
    // Combine rays that land on the same screen spot. Parallel beams of the
    // same wavelength therefore paint one additive colour instead of
    // whichever ray happened to be drawn last, while a dispersed spectrum
    // still produces separate spots.
    const spots = new Map();
    for (const hit of hits) {
      const key = Math.round((hit.u || 0) * 120);
      let spot = spots.get(key);
      if (!spot) {
        spot = { u: hit.u || 0, power: 0, r: 0, g: 0, b: 0 };
        spots.set(key, spot);
      }
      const [r, g, b] = spectralColor(hit.wl);
      spot.power += hit.power;
      spot.r += r * hit.power;
      spot.g += g * hit.power;
      spot.b += b * hit.power;
    }
    for (const spot of spots.values()) {
      const x = W / 2 + (spot.u / Math.max(0.1, comp.w ?? 1.0)) * W * 0.96;
      const y = H / 2;
      const total = Math.max(1e-12, spot.power);
      const r = spot.r / total, g = spot.g / total, b = spot.b / total;
      const col = `${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)}`;
      const rel = Math.pow(Math.min(4, spot.power / maxP), 0.35);
      const rr = 10 + 26 * rel;
      const grd = ctx.createRadialGradient(x, y, 0, x, y, rr);
      grd.addColorStop(0, "rgba(255,255,255,0.98)");
      grd.addColorStop(0.22, `rgba(${col},0.95)`);
      grd.addColorStop(0.58, `rgba(${col},0.28)`);
      grd.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = grd;
      ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }

    ctx.fillStyle = "rgba(150,190,215,0.68)";
    ctx.font = "500 13px 'JetBrains Mono', monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    let txt = "NO SIGNAL";
    if (hits.length) {
      let lo = Infinity, hi = 0;
      for (const h of hits) { lo = Math.min(lo, h.wl); hi = Math.max(hi, h.wl); }
      txt = Math.abs(hi - lo) < 0.5
        ? `${lo.toFixed(1)} nm · ${hits.length} hit${hits.length === 1 ? "" : "s"}`
        : `${lo.toFixed(0)}–${hi.toFixed(0)} nm · ${hits.length} rays`;
    }
    ctx.fillText(txt, 14, H - 12);
    ctx.textAlign = "right";
    ctx.fillText("CUSTOM BENCH", W - 14, H - 12);
    texture.needsUpdate = true;
  }

  // ---------------- experiment contract ----------------
  controls() {
    return [
      { type: "group", label: "Source defaults" },
      { key: "wavelength", label: "Default source λ", min: 190, max: 2500, step: 0.1, unit: "nm", digits: 1 },
      { key: "power", label: "Default source power", min: 0.01, max: 10000, step: 0.01, unit: "mW", digits: 2 },
      { type: "custom", render: (host, exp) => exp._renderBuilder(host) },
      { type: "button", label: "Clear the bench", onClick: (exp) => {
        if (!exp.comps.length) return;
        exp.comps.length = 0;
        exp.selectedId = null;
        exp._reloadScene();
      } },
    ];
  }

  onParam(key, v) {
    if (key === "wavelength" || key === "power") {
      this.params[key] = v;
      this.config[key] = v;
      for (const comp of this.comps) {
        if (familyOf(comp) === "laser") {
          comp[key] = v;
          this._applyNodeTransform(comp);
        }
      }
      this._needsTrace = true;
      this._notify(true, false);
    }
  }

  refresh() {
    this._traceNow();
  }

  update(dt) {
    this.time += dt;
    if (this._needsTrace) this._traceNow();
    if (this.selRing && this.selRing.visible) {
      this.selMat.opacity = 0.55 + 0.25 * Math.sin(this.time * 4);
    }
  }

  readouts() {
    const detected = this._detectorTotal || 0;
    const dp = powerParts(detected);
    let pathLen = 0;
    for (const p of this.rayPaths || []) pathLen += Math.hypot(p.b.x - p.a.x, p.b.z - p.a.z);
    const sources = this.comps.filter((c) => familyOf(c) === "laser").length;
    const s = this.stats || {};
    let spectrum = "—";
    if ((this.rayPaths || []).length && s.wlMax > 0) {
      spectrum = Math.abs(s.wlMax - s.wlMin) < 0.5
        ? `${fmt(s.wlMin, 1)} nm`
        : `${fmt(s.wlMin, 0)}–${fmt(s.wlMax, 0)} nm`;
    }
    return [
      { k: "Bench parts", v: String(this.comps.length) },
      { k: "Sources", v: String(sources) },
      { k: "Ray segments", v: String((this.rayPaths || []).length) },
      { k: "Optical path", v: fmt(pathLen, 1), unit: "units" },
      {
        k: "Detected", v: dp.n, unit: dp.u,
        tone: detected > 1e-7 ? "cool" : "warn",
      },
      { k: "Spectrum", v: spectrum },
    ];
  }

  /** Signals for the user-defined live graph window. */
  graphSignals() {
    const s = this.stats || {};
    let source = 0;
    for (const comp of this.comps) {
      if (familyOf(comp) === "laser") source += Math.max(0, Number(comp.power) || 0);
    }
    let harmonic = 0;
    let eta = 0;
    let pick = null;
    for (const [id, st] of s.nonlinear || []) {
      harmonic += Math.max(0, Number(st.outPower) || 0);
      if ((Number(st.eta) || 0) >= eta) { eta = Number(st.eta) || 0; pick = { id, ...st }; }
    }
    const sel = this.comps.find((c) => c.id === this.selectedId);
    if (sel && familyOf(sel) === "crystal" && s.nonlinear?.has(sel.id)) {
      pick = { id: sel.id, ...s.nonlinear.get(sel.id) };
    }
    const pickComp = pick ? this.comps.find((c) => c.id === pick.id) : null;
    const spectrum = (this.rayPaths || []).length
      ? Math.abs((s.wlMax || 0) - (s.wlMin || 0)) < 0.5 ? (s.wlMin || 0) : (s.wlMin + s.wlMax) / 2
      : 0;
    const out = {
      t: this.time,
      source_mW: source,
      detector_mW: this._detectorTotal || 0,
      harmonic_mW: harmonic,
      harmonic_pct: source > 0 ? (harmonic / source) * 100 : 0,
      eta_pct: eta * 100,
      phase_factor: pick ? Number(pick.phase) || 0 : 0,
      delta_k_mm: pick ? (Number(pick.deltaK) || 0) / 1000 : 0,
      lcoh_mm: pick && isFinite(pick.lcoh) ? pick.lcoh * 1000 : 0,
      pm_angle: pickComp ? Number(pickComp.pm_angle) || 0 : 0,
      temperature_C: pickComp ? Number(pickComp.temperature) || 25 : 25,
      period_um: pick ? Number(pick.period) || 0 : 0,
      segments: (this.rayPaths || []).length,
      parts: this.comps.length,
      wavelength_nm: spectrum,
    };

    // One named channel per detector, so any number of power meters can be
    // plotted together, against each other, or against any other signal.
    this._detectors().forEach((comp, i) => {
      const rec = this.detectorHits?.get(comp.id) || { power: 0, wl: new Map() };
      const k = i + 1;
      let dom = 0, best = 0;
      for (const [wl, pw] of rec.wl) if (pw > best) { best = pw; dom = wl; }
      out[`d${k}_mW`] = Math.max(0, Number(rec.power) || 0);
      out[`d${k}_wl_nm`] = dom;
      out[`d${k}_share_pct`] = out.detector_mW > 0 ? ((rec.power || 0) / out.detector_mW) * 100 : 0;
    });

    // One channel set per nonlinear crystal. These include the live
    // conversion values plus the physical tuning parameters.
    this._nonlinearCrystals().forEach((comp, i) => {
      const st = s.nonlinear?.get(comp.id) || {};
      const k = i + 1;
      out[`c${k}_out_mW`] = Math.max(0, Number(st.outPower) || 0);
      out[`c${k}_in_mW`] = Math.max(0, Number(st.inPower) || 0);
      out[`c${k}_eta_pct`] = (Number(st.eta) || 0) * 100;
      out[`c${k}_phase`] = Number(st.phase) || 0;
      out[`c${k}_dk_permm`] = (Number(st.deltaK) || 0) / 1000;
      out[`c${k}_lcoh_mm`] = st.lcoh != null && isFinite(st.lcoh) ? st.lcoh * 1000 : 0;
      out[`c${k}_angle_deg`] = Number(comp.pm_angle) || 0;
      out[`c${k}_temp_C`] = Number(comp.temperature) || 25;
      out[`c${k}_period_um`] = Number(st.period) || Number(comp.period) || 0;
      out[`c${k}_ncl_deg`] = Number(st.nclAngle) || 0;
      const outs = Array.isArray(st.outs) ? st.outs : [];
      const fracSum = outs.reduce((a, o) => a + (Number(o.frac) || 0), 0) || 1;
      for (let j = 0; j < 2; j += 1) {
        const o = outs[j];
        out[`c${k}_out${j + 1}_nm`] = o ? Number(o.wl) || 0 : 0;
        out[`c${k}_out${j + 1}_mW`] = o ? ((Number(st.outPower) || 0) * (Number(o.frac) || 0)) / fracSum : 0;
      }
    });
    return out;
  }

  _detectors() {
    return this.comps.filter((c) => familyOf(c) === "detector");
  }

  _nonlinearCrystals() {
    return this.comps.filter((c) => familyOf(c) === "crystal" && (c.role || "laser") === "nonlinear");
  }

  /** Human-readable catalogue of every signal `graphSignals()` exposes. */
  graphSignalCatalog() {
    const list = [
      { key: "t", label: "Time", unit: "s", group: "Bench" },
      { key: "source_mW", label: "Source power", unit: "mW", group: "Bench" },
      { key: "detector_mW", label: "All detectors", unit: "mW", group: "Bench" },
      { key: "harmonic_mW", label: "Total harmonic", unit: "mW", group: "Bench" },
      { key: "harmonic_pct", label: "Harmonic fraction", unit: "%", group: "Bench" },
      { key: "eta_pct", label: "Best conversion", unit: "%", group: "Bench" },
      { key: "segments", label: "Ray segments", unit: "", group: "Bench" },
      { key: "parts", label: "Bench parts", unit: "", group: "Bench" },
      { key: "wavelength_nm", label: "Mean wavelength", unit: "nm", group: "Bench" },
    ];
    this._detectors().forEach((comp, i) => {
      const k = i + 1;
      const name = comp.name || `Detector ${k}`;
      list.push(
        { key: `d${k}_mW`, label: `${name} · power`, unit: "mW", group: "Detectors" },
        { key: `d${k}_wl_nm`, label: `${name} · dominant λ`, unit: "nm", group: "Detectors" },
        { key: `d${k}_share_pct`, label: `${name} · share of light`, unit: "%", group: "Detectors" },
      );
    });
    this._nonlinearCrystals().forEach((comp, i) => {
      const k = i + 1;
      const name = comp.name || `Crystal ${k}`;
      list.push(
        { key: `c${k}_out_mW`, label: `${name} · output`, unit: "mW", group: "Crystals" },
        { key: `c${k}_in_mW`, label: `${name} · pump in`, unit: "mW", group: "Crystals" },
        { key: `c${k}_eta_pct`, label: `${name} · efficiency`, unit: "%", group: "Crystals" },
        { key: `c${k}_phase`, label: `${name} · phase factor`, unit: "", group: "Crystals" },
        { key: `c${k}_dk_permm`, label: `${name} · Δk`, unit: "1/mm", group: "Crystals" },
        { key: `c${k}_lcoh_mm`, label: `${name} · coherence length`, unit: "mm", group: "Crystals" },
        { key: `c${k}_angle_deg`, label: `${name} · angle`, unit: "°", group: "Crystals" },
        { key: `c${k}_temp_C`, label: `${name} · temperature`, unit: "°C", group: "Crystals" },
        { key: `c${k}_period_um`, label: `${name} · poling period`, unit: "µm", group: "Crystals" },
        { key: `c${k}_ncl_deg`, label: `${name} · noncollinear α`, unit: "°", group: "Crystals" },
        { key: `c${k}_out1_nm`, label: `${name} · output 1 λ`, unit: "nm", group: "Crystals" },
        { key: `c${k}_out1_mW`, label: `${name} · output 1 power`, unit: "mW", group: "Crystals" },
        { key: `c${k}_out2_nm`, label: `${name} · output 2 λ`, unit: "nm", group: "Crystals" },
        { key: `c${k}_out2_mW`, label: `${name} · output 2 power`, unit: "mW", group: "Crystals" },
      );
    });
    return list;
  }

  /** Nonlinear crystals available for a static tuning sweep. */
  graphCrystals() {
    return this._nonlinearCrystals().map((c, i) => ({
      id: c.id,
      name: c.name || `${(CRYSTALS[c.material] || {}).name || "Crystal"} ${i + 1}`,
      material: c.material,
      phaseMatch: c.phaseMatch,
      auto: c.auto_tune !== false,
    }));
  }

  /** Pump wavelength / power currently entering a given crystal. */
  _pumpFor(comp) {
    const st = this.stats?.nonlinear?.get(comp.id);
    let wl = 0, power = 0;
    const lasers = this.comps.filter((c) => familyOf(c) === "laser");
    if (lasers.length) {
      let best = 0;
      for (const l of lasers) {
        const p = Math.max(0, Number(l.power) || 0);
        if (p >= best) { best = p; wl = Number(l.wavelength) || 632.8; }
        power += p;
      }
    }
    if (!wl) {
      const p = this.rayPaths?.find((r) => r.wl > 0);
      wl = p?.wl || 1064;
    }
    if (st?.inPower > 0) power = st.inPower;
    if (!power) power = 10;
    return { wl, power };
  }

  /**
   * Static tuning curve for one nonlinear crystal.
   * control: wavelength | angle | period | temperature | length
   * metric: eta_pct | out_mW | phase | lcoh_mm
   */
  graphSweep(compId, control = "wavelength", metric = "eta_pct") {
    const comp = this.comps.find((c) => c.id === compId) || this._nonlinearCrystals()[0];
    if (!comp) return null;
    const { wl: pumpWl, power: pumpPower } = this._pumpFor(comp);
    const clone = JSON.parse(JSON.stringify(comp));
    clone.auto_tune = false;
    const auto = comp.auto_tune !== false;
    const designAngle = auto
      ? Number(idealPMAngle(comp.material, pumpWl, comp.phaseMatch || "Type I").toFixed(2))
      : Number(comp.pm_angle) || 0;
    const designPeriod = auto
      ? Number(idealQPMPeriod(comp.material, pumpWl).toFixed(2))
      : Number(comp.period) || 6.5;
    const designTemp = Number(comp.temperature) || 25;
    let from, to, xLabel, current;
    switch (control) {
      case "angle":
        from = Math.max(0, designAngle - 12);
        to = Math.min(90, designAngle + 12);
        if (to - from < 2) { from = 0; to = 30; }
        xLabel = "Phase-matching angle θ (°)";
        current = designAngle;
        clone.phaseMatch = "Type I";
        break;
      case "period":
        from = Math.max(0.5, designPeriod * 0.65);
        to = designPeriod * 1.35;
        xLabel = "Poling period Λ (µm)";
        current = designPeriod;
        clone.phaseMatch = "QPM";
        break;
      case "temperature":
        from = Math.max(-50, designTemp - 80);
        to = Math.min(300, designTemp + 80);
        if (to - from < 10) { from = 0; to = 100; }
        xLabel = "Crystal temperature (°C)";
        current = designTemp;
        break;
      case "length":
        from = 0.5;
        to = Math.max(6, Math.min(60, (Number(comp.length) || 10) * 3));
        xLabel = "Crystal length L (mm)";
        current = Number(comp.length) || 10;
        break;
      default:
        from = Math.max(250, pumpWl * 0.72);
        to = Math.min(2500, pumpWl * 1.28);
        xLabel = "Pump wavelength λ (nm)";
        current = pumpWl;
        // A wavelength sweep should follow the crystal's angle tuning at
        // the design point, otherwise it would just show the fixed-angle
        // acceptance curve far from the pump.
        clone.phaseMatch = comp.phaseMatch;
        if (comp.phaseMatch !== "QPM") clone.pm_angle = designAngle;
    }
    const N = 180;
    const points = [];
    for (let i = 0; i <= N; i++) {
      const x = from + ((to - from) * i) / N;
      if (control === "wavelength") clone.wl1 = x;
      else if (control === "angle") clone.pm_angle = x;
      else if (control === "period") clone.period = x;
      else if (control === "temperature") clone.temperature = x;
      else if (control === "length") clone.length = x;
      const inputWl = control === "wavelength" ? x : pumpWl;
      let res;
      try {
        res = nonlinearOutputs(clone, inputWl, Math.max(1e-6, pumpPower), {
          wmm: 0.5, peakFactor: 1,
        });
      } catch (e) { continue; }
      let y;
      if (metric === "out_mW") y = (Number(res.eta) || 0) * pumpPower;
      else if (metric === "phase") y = Number(res.phase) || 0;
      else if (metric === "lcoh_mm") y = isFinite(res.lcoh) ? res.lcoh * 1000 : 0;
      else y = (Number(res.eta) || 0) * 100;
      if (isFinite(x) && isFinite(y)) points.push([x, y]);
    }
    const metricMeta = {
      eta_pct: { label: "Conversion efficiency (%)", fmt: (v) => `${v.toFixed(2)} %` },
      out_mW: { label: "Generated output (mW)", fmt: (v) => `${v.toFixed(3)} mW` },
      phase: { label: "Phase factor sinc²", fmt: (v) => v.toFixed(3) },
      lcoh_mm: { label: "Coherence length (mm)", fmt: (v) => `${v.toFixed(2)} mm` },
    }[metric] || { label: "Conversion efficiency (%)", fmt: (v) => v.toFixed(2) };
    let marker = null;
    if (points.length) {
      let best = points[0];
      for (const p of points) if (p[1] > best[1]) best = p;
      marker = { x: current, y: null, best };
    }
    return {
      title: `${comp.name || (CRYSTALS[comp.material] || {}).name || "Crystal"} · ${control} sweep`,
      xLabel,
      yLabel: metricMeta.label,
      fmtY: metricMeta.fmt,
      points,
      marker,
      badge: "CRYSTAL SWEEP",
      caption: `Auto-tuned at ${pumpWl.toFixed(1)} nm with ${pumpPower.toFixed(2)} mW of pump. This is a static physics curve — move the bench controls to compare the live marker.`,
    };
  }

  plot() {
    const series = [];
    for (const p of this.rayPaths || []) {
      series.push({
        points: [[p.a.x, p.a.z], [p.b.x, p.b.z]],
        color: spectralCss(p.wl), width: 1.0, glow: false,
      });
    }
    const addLine = (a, b, color, width = 1.7) => {
      series.push({ points: [[a.x, a.z], [b.x, b.z]], color, width, glow: false });
    };
    for (const comp of this.comps) {
      const meta = TYPES[comp.type] || TYPES.mirror;
      const c = V(comp.x, comp.z);
      const n = normalOf(comp);
      const t = tangentOf(n);
      const color = comp.id === this.selectedId ? "#ffffff" : (meta.color || "#8fa2b8");
      const width = comp.id === this.selectedId ? 2.8 : 1.7;
      const fam = familyOf(comp);
      if (fam === "prism") {
        const pts = prismWorldPolygon(comp);
        for (let i = 0; i < pts.length; i++) addLine(pts[i], pts[(i + 1) % pts.length], color, width);
      } else if (fam === "psu" || fam === "chiller") {
        addLine(sub(c, mul(t, 0.22)), add(c, mul(t, 0.22)), color, width);
        addLine(sub(c, mul(n, 0.16)), add(c, mul(n, 0.16)), color, width);
      } else if (fam === "gain" || fam === "crystal") {
        const halfW = Math.max(0.08, halfOf(comp) * 0.72);
        const halfL = Math.max(0.06, (Number(comp.length) || 2) * 0.012);
        const corners = [
          add(add(c, mul(t, halfW)), mul(n, halfL)),
          add(add(c, mul(t, -halfW)), mul(n, halfL)),
          add(add(c, mul(t, -halfW)), mul(n, -halfL)),
          add(add(c, mul(t, halfW)), mul(n, -halfL)),
        ];
        for (let i = 0; i < 4; i++) addLine(corners[i], corners[(i + 1) % 4], color, width);
      } else if (fam === "laser") {
        addLine(c, add(c, mul(n, 0.42)), color, width);
      } else {
        const half = fam === "screen" ? (comp.w ?? 1) / 2 : halfOf(comp);
        addLine(sub(c, mul(t, half)), add(c, mul(t, half)), color, width);
      }
    }
    const sel = this.comps.find((c) => c.id === this.selectedId);
    return {
      title: "Top-down ray map",
      badge: "LIVE",
      xLabel: "x (bench units)",
      yLabel: "z (bench units)",
      xRange: [-6, 6],
      yRange: [-4, 4],
      // Six x-ticks and four y-ticks land on whole bench units, so the tick
      // labels line up with the 12 × 8 table instead of rounding to odd values.
      xTicks: 6,
      yTicks: 4,
      series,
      marker: sel ? { x: sel.x, y: sel.z, color: "#ffffff" } : undefined,
      caption: "Top-down view of the same catalogue bench. Geometry is traced in the table plane; colour is wavelength, not a legend.",
      fmtX: (v) => v.toFixed(0),
      fmtY: (v) => v.toFixed(0),
    };
  }

  insight() {
    const sel = this.comps.find((c) => c.id === this.selectedId);
    const detected = this._detectorTotal || 0;
    const p = powerParts(detected);
    let selectedText = "No part selected. Click a part in the 3D view or in the list to edit it.";
    if (sel) {
      const meta = TYPES[sel.type] || TYPES.mirror;
      let desc = meta.describe ? meta.describe(sel) : (meta.description || "");
      if (familyOf(sel) === "prism") {
        const st = this.stats?.prism?.get(sel.id);
        if (st) desc += ` <br>Trace: n(λ) = ${Number(st.n).toFixed(4)} · max deviation ${Number(st.dev).toFixed(1)}° · ${st.tir} TIR event${st.tir === 1 ? "" : "s"}.`;
      }
      if (familyOf(sel) === "crystal" && (sel.role || "laser") === "nonlinear") {
        const st = this.stats?.nonlinear?.get(sel.id);
        if (st) {
          const tuning = st.qpm
            ? `Λ = ${fmt(st.period, 2)} µm`
            : `θ_pm = ${fmt(st.pmAngle, 2)}°`;
          const lcoh = isFinite(st.lcoh) ? `${fmt(st.lcoh * 1000, 2)} mm` : "∞";
          desc += ` <br>χ⁽²⁾: η ≈ <b>${(st.eta * 100).toFixed(2)}%</b> · phase ${Number(st.phase).toFixed(3)} (${st.status}) · d_eff ${fmt(st.deff, 1)} pm/V · ${tuning} · Δk ${fmt(st.deltaK / 1000, 3)} mm⁻¹ · L_coh ${lcoh}.`;
        }
      }
      selectedText = `Selected: <b>${sel.name || meta.name || sel.type}</b>. ${desc}`;
    }
    return `${this.comps.length} parts, ${(this.rayPaths || []).length} ray segments. ${detected > 1e-7
      ? `The detector collects <b>${p.n} ${p.u}</b>.`
      : "No ray reaches a detector yet — put a detector in the beam path."} ${selectedText}`;
  }

  footer() {
    return {
      left: `${this.comps.length} parts · ${(this.stats?.rays || 0)} rays`,
      right: `Catalogue bench · ${(this.rayPaths || []).length} segments`,
    };
  }

  theory() {
    return String.raw`
      <h3>A catalogue bench, not a toy</h3>
      <p>The custom bench is a real 2D optical layout: every part is placed on the table, ray-traced in the horizontal plane, and described by the same equations used in an optics lab. The catalogue covers gas, solid-state, diode, dye and fibre sources; cavity and dichroic mirrors; polarizing optics; dispersive prisms and gratings; χ⁽²⁾ crystals; electro-optic and acousto-optic modulators; and the electronics that drive them.</p>

      <h3>Refraction and dispersion</h3>
      <p>At a dielectric interface Snell's law holds, and the glass index follows a Cauchy expansion with $\lambda$ in micrometres:</p>
      <div class="eq">$$n_1\sin\theta_1=n_2\sin\theta_2,\qquad n(\lambda)=A+\frac{B}{\lambda^2}$$</div>
      <p>The prism tracer follows every face of the polygon, including total internal reflection when the exit angle exceeds the critical angle. Different wavelengths therefore leave at different angles — the basis of a prism spectrometer.</p>

      <h3>Diffraction gratings</h3>
      <p>A grating with groove spacing $d$ sends order $m$ to</p>
      <div class="eq">$$m\lambda=d\left(\sin\theta_m-\sin\theta_i\right)$$</div>
      <p>Reflection and transmission gratings are both supported; orders whose sine exceeds unity are evanescent and are dropped from the trace.</p>

      <h3>Polarization: Jones calculus</h3>
      <p>Each ray carries a two-component Jones vector $(E_x,E_y)$ in the plane/vertical basis. A retarder with fast-axis angle $\theta$ and retardance $\delta$ is</p>
      <div class="eq">$$J(\theta,\delta)=R(-\theta)\begin{pmatrix}1&amp;0\\0&amp;e^{i\delta}\end{pmatrix}R(\theta)$$</div>
      <p>Waveplates use $\delta=45^\circ,90^\circ,180^\circ,360^\circ$ for $\lambda/8,\lambda/4,\lambda/2,\lambda$, scaled by the design wavelength. A polarizer projects onto its axis, and a polarizing splitter separates the $p$ and $s$ components. Malus' law emerges directly from $I=I_0\cos^2\theta$.</p>

      <h3>Nonlinear crystals</h3>
      <p>For three-wave mixing, energy conservation fixes the new wavelength and the conversion efficiency scales with length, pump intensity and the phase-matching sinc² factor:</p>
      <div class="eq">$$\frac{1}{\lambda_3}=\frac{1}{\lambda_1}+\frac{1}{\lambda_2},\qquad \eta\propto\frac{L^2P}{A}\operatorname{sinc}^2\!\left(\frac{\Delta kL}{2}\right)$$</div>
      <p>SHG, THG, SFG, DFG, OPO and OPA processes are available. Type-I/II angle tuning and quasi-phase-matched (QPM) period tuning both move the phase factor; detune the angle, temperature or poling period and the harmonic beam fades. For OPO/OPA a noncollinear pump–signal angle α can be set: the signal leaves at +α and the idler at −β, conserving transverse momentum. Obtuse cut angles above 90° are read as the equivalent angle to the optic axis (175° ≡ 5°).</p>

      <h3>Etalons and filters</h3>
      <p>A high-finesse etalon transmits according to the Airy function, where $F=4R/(1-R)^2$ and $\delta$ is the round-trip phase:</p>
      <div class="eq">$$T=\frac{1}{1+F\sin^2(\delta/2)},\qquad \mathrm{FSR}=\frac{c}{2nt}$$</div>
      <p>Long-pass, short-pass, band-pass, notch and neutral-density filters use the same wavelength bookkeeping; the display only shows rays whose power survives the element.</p>

      <h3>Power accounting</h3>
      <p>Every ray carries absolute power in milliwatts. Mirrors use $P'=RP$, splitters divide power, and detectors sum every ray that lands on them. A beam dump terminates the ray; an iris clips it; a retroreflector sends it back parallel; an isolator blocks the reverse direction.</p>

      <div class="callout"><span class="ico">◈</span><span>The bench is stored in this browser's <code>localStorage</code> under <em>My custom setups</em>. Every catalogue part and every parameter survives a reload.</span></div>
      <div class="callout try"><span class="ico">✎</span><span><strong>Try this:</strong> create a bench with a Nd:YAG source, a BBO crystal, a short-pass filter and a detector. Detune the phase-matching angle and watch the green second harmonic disappear; then open the Prism spectrometer template and compare the spread from BK7 and SF11.</span></div>
    `;
  }

  dispose() {
    this._detachPointer();
    this._editorHost = null;
    this._ui = null;
  }

  // ---------------- inspector builder UI ----------------
  _notify(save, refresh = true) {
    // Guarantee that readouts / plots / insight see the post-edit trace
    // even when the caller only changed a component property.
    if (this._needsTrace) this._traceNow();
    window.dispatchEvent(new CustomEvent("laserlab:custom-change", {
      detail: { exp: this, save: !!save, refresh },
    }));
  }

  _renderBuilder(host) {
    if (host) this._editorHost = host;
    if (!this._editorHost) return;
    renderBuilder(this, this._editorHost);
  }

  _renderListOnly() {
    this._ui?.drawList();
  }

  _syncEditor() {
    this._ui?.sync();
  }

  _select(id) {
    this.selectedId = id;
    this._updateSelector();
    this._renderBuilder();
    this._notify(false);
  }

  _addComponent(type) {
    const n = this.comps.length;
    const x = -2.2 + (n % 5) * 1.1;
    const z = 1.4 - Math.floor(n / 5) * 1.4;
    const comp = makeComponent(type,
      clamp(x, -5.2, 5.2), clamp(z, -3.4, 3.4));
    this.comps.push(comp);
    this.selectedId = comp.id;
    this._reloadScene();
  }

  _removeComponent(id) {
    const i = this.comps.findIndex((c) => c.id === id);
    if (i < 0) return;
    this.comps.splice(i, 1);
    if (this.selectedId === id) this.selectedId = null;
    this._reloadScene();
  }

  _duplicateSelected() {
    const sel = this.comps.find((c) => c.id === this.selectedId);
    if (!sel) return;
    const copy = JSON.parse(JSON.stringify(sel));
    copy.id = makeId(sel.type);
    copy.x = Math.round(Math.min(5.2, sel.x + 0.5) * 100) / 100;
    copy.z = Math.round(Math.min(3.4, sel.z + 0.5) * 100) / 100;
    copy.name = `${sel.name || TYPES[sel.type]?.name || sel.type} copy`;
    this.comps.push(copy);
    this.selectedId = copy.id;
    this._reloadScene();
  }
}

/** Build a fresh experiment class bound to one stored setup config. */
export function customExperimentClass(config) {
  return class extends CustomExperiment {
    static meta = {
      id: config.id,
      title: config.title || "Custom bench",
      category: "CUSTOM BENCH",
      group: "My custom setups",
      icon: "✎",
      tag: config.tag || "user-built · catalogue bench",
      blurb: config.description || "A user-built optical bench. Drag parts on the table and watch the rays re-trace.",
    };
    constructor(lab) { super(lab, config); }
  };
}

