// ============================================================
//  bench/tracer.js — stateful 2D ray tracer for custom benches
//  Carries power (mW), wavelength (nm) and a Jones vector.
// ============================================================
import {
  cx, cabs2, cmul, jonesPolarizer, jonesWaveplate, jonesApply, reflect2 as reflect,
  refract2 as refract, sourceLines,
} from "../physics.js";
import { TYPES, MEDIA, CRYSTALS } from "../catalog/index.js";
import {
  V, add, sub, mul, dot, len, vnorm, dirOf, normalOf, tangentOf,
  hitSegment, hitBox, hitPolygon, prismWorldPolygon, pointInPolygon,
  lensDeflect, gratingOrders, etalonTransmission, nonlinearOutputs,
  rotateDir, angleBetween, materialIndex, MM,
} from "./geometry.js";

const EPS = 0.0024;
const RAY_OFFSETS = [-0.13, 0, 0.13];

// ---------------- Jones helpers (x = p/in-plane, y = s/vertical) ----------------
export const JONES_BASE = {
  h: [cx(1), cx(0)],
  v: [cx(0), cx(1)],
  "45": [cx(Math.SQRT1_2), cx(Math.SQRT1_2)],
  circ: [cx(Math.SQRT1_2), cx(0, Math.SQRT1_2)],
};

function jonesUnit(pol) {
  return (JONES_BASE[pol] || JONES_BASE.h).map((z) => ({ ...z }));
}
function jonesPower(v) {
  return cabs2(v[0]) + cabs2(v[1]);
}
function jonesNormalize(v) {
  const p = jonesPower(v);
  if (p < 1e-14) return jonesUnit("h");
  const s = Math.sqrt(p);
  return v.map((z) => ({ re: z.re / s, im: z.im / s }));
}

// ---------------- component hit test ----------------
export function halfOf(comp) {
  const meta = TYPES[comp.type] || {};
  const fam = meta.family || comp.type;
  switch (fam) {
    case "screen": return Math.max(0.15, (Number(comp.w) || 1) / 2);
    case "mirror": return Math.max(0.08, Number(comp.diameter) || 0.56) / 2;
    case "lens": return Math.max(0.06, Number(comp.diameter) || 0.56) / 2;
    case "crystal": return Math.max(0.15, (Number(comp.aperture) || 10) * 0.02);
    case "gain": return Math.max(0.08, Number(meta.half) || 0.1);
    default: return Math.max(0.1, Number(meta.half) || 0.24);
  }
}

function hitComponent(comp, o, d) {
  const c = V(comp.x, comp.z);
  const n = normalOf(comp);
  const meta = TYPES[comp.type] || {};
  const fam = meta.family || comp.type;
  if (fam === "gain") {
    return hitBox(o, d, c, n, halfOf(comp), Math.max(0.02, Number(comp.length) || 0.9) / 2);
  }
  if (fam === "prism") {
    const pts = prismWorldPolygon(comp);
    const h = hitPolygon(o, d, pts);
    return h ? { ...h, isPrism: true } : null;
  }
  return hitSegment(o, d, c, n, halfOf(comp));
}

function dichroicInBand(comp, wl) {
  const cut = Number(comp.cutoff) || 600;
  if (comp.edge === "shortpass") return wl > cut;
  if (comp.edge === "notch") return Math.abs(wl - cut) <= Math.max(1, Number(comp.width) || 40) / 2;
  return wl < cut;
}

function filterTransmission(comp, wl) {
  const od = Math.max(0, Number(comp.od) || 0);
  const blocked = Math.pow(10, -od);
  const kind = comp.kind || "longpass";
  if (kind === "nd") return Math.pow(10, -od);
  const cut = Number(comp.cutoff) || 600;
  const half = Math.max(0, Number(comp.width) || 0) / 2;
  let pass;
  if (kind === "shortpass") pass = wl <= cut;
  else if (kind === "bandpass") pass = Math.abs(wl - cut) <= half;
  else if (kind === "notch") pass = Math.abs(wl - cut) >= half;
  else pass = wl >= cut;
  return pass ? Math.max(0, Math.min(1, Number(comp.trans) || 1)) : blocked;
}

// Pulsed sources have a much higher peak power than their average power,
// which is what drives χ⁽²⁾ conversion. The factors are deliberately modest
// so the display stays in the low-depletion regime.
const PEAK_FACTORS = { "Q-switched": 1200, "mode-locked": 8000 };

function peakFactorOf(comp) {
  return PEAK_FACTORS[comp.mode] || 1;
}

/**
 * Gaussian focus radius after a thin lens (all lengths in mm).
 * w0' = λ f / (π w_in), the standard 1/e² waist of a focused TEM00 beam.
 */
function focusedRadiusMm(wInMm, fBench, wavelengthNm) {
  const wIn = Math.max(0.01, Number(wInMm) || 0.5);
  const fMm = Math.abs(Number(fBench) || 1.6) * 100;
  const lambdaMm = Math.max(1, Number(wavelengthNm) || 632.8) * 1e-6;
  const waist = (lambdaMm * fMm) / (Math.PI * wIn);
  return Math.max(0.015, Math.min(wIn, waist));
}

function sourceRadiusMm(comp) {
  const d = Number(comp.diameter);
  return Math.max(0.05, (Number.isFinite(d) && d > 0 ? d : 1) / 2);
}

// ============================================================
//  traceBench
// ============================================================
export function traceBench(exp) {
  const comps = exp.comps || [];
  const paths = [];
  const screenHits = new Map();
  const detectorHits = new Map();
  const stats = {
    rays: 0, segments: 0, tir: 0, clipped: 0, absorbed: 0,
    prism: new Map(), nonlinear: new Map(), budgetHit: false,
    wlMin: Infinity, wlMax: 0,
  };
  for (const c of comps) {
    if ((TYPES[c.type] || {}).family === "screen") screenHits.set(c.id, []);
    if ((TYPES[c.type] || {}).family === "detector") detectorHits.set(c.id, { power: 0, wl: new Map() });
  }
  for (const c of comps) {
    if ((TYPES[c.type] || {}).family === "prism") {
      stats.prism.set(c.id, { n: materialIndex(c, 589), dev: 0, tir: 0, rays: 0 });
    }
  }

  let segmentCount = 0;
  const pushPath = (a, b, wl, power) => {
    if (power <= 0 || len(sub(b, a)) < 0.018) return;
    paths.push({ a, b, wl, power });
    segmentCount += 1;
  };

  const traceRay = (ray, depth = 0, ignoreId = null) => {
    if (depth > 11 || ray.power <= 1e-7) return;
    if (stats.rays > 6000 || segmentCount > 2600) { stats.budgetHit = true; return; }
    stats.rays += 1;

    let best = null;
    for (const comp of comps) {
      if (comp.id === ignoreId) continue;
      const h = hitComponent(comp, ray.o, ray.d);
      if (h && h.t > 1e-4 && (!best || h.t < best.t)) best = { comp, ...h };
    }
    if (!best) {
      pushPath(ray.o, add(ray.o, mul(ray.d, 16)), ray.wl, ray.power);
      return;
    }

    const comp = best.comp;
    const q = best.q;
    const fam = (TYPES[comp.type] || {}).family || comp.type;
    pushPath(ray.o, q, ray.wl, ray.power);
    stats.wlMin = Math.min(stats.wlMin, ray.wl);
    stats.wlMax = Math.max(stats.wlMax, ray.wl);

    const next = (dir, power, jones = ray.jones, wl = ray.wl, extra = {}) =>
      traceRay({ ...ray, ...extra, o: add(q, mul(dir, EPS)), d: dir, power, jones, wl }, depth + 1, extra.ignoreId ?? comp.id);
    const passthrough = (power, jones = ray.jones, wl = ray.wl, dir = ray.d) => {
      traceRay({ ...ray, o: add(q, mul(dir, EPS)), d: dir, power, jones, wl }, depth + 1, comp.id);
    };

    switch (fam) {
      case "mirror": {
        const R = Math.min(1, Math.max(0, Number(comp.refl) ?? 0.995));
        const side = dot(ray.d, best.n) >= 0 ? 1 : -1;
        const asym = !!comp.asym;
        // A one-way cavity optic transmits from its designated side and
        // reflects like an HR coating from the other. This is what lets a
        // source outside a linear resonator inject a beam through the end
        // mirror while the circulating beam is still reflected.
        if (asym && side === (Number(comp.pass_from) >= 0 ? 1 : -1)) {
          const T = Math.min(1, Math.max(0, Number(comp.t_pass) ?? 0.98));
          passthrough(ray.power * T);
          break;
        }
        let r = reflect(ray.d, best.n);
        let extra = {};
        const roc = Math.abs(Number(comp.roc) || 0);
        if (roc > 0.03) {
          r = lensDeflect(r, q, { ...comp, f: roc / 2 });
          const w2 = focusedRadiusMm(ray.wmm ?? 0.5, roc / 2, ray.wl);
          extra = { focused: true, wmm: Math.min(Number(ray.wmm) || 0.5, w2) };
        }
        next(r, ray.power * R, ray.jones, ray.wl, extra);
        // Real mirrors transmit the non-reflected fraction. This is how an
        // output coupler delivers power to the detector outside the cavity.
        if (!asym && R < 0.9995 && ray.power * (1 - R) > 1e-9) {
          traceRay({
            ...ray, o: add(q, mul(ray.d, EPS)), d: ray.d,
            power: ray.power * (1 - R),
          }, depth + 1, comp.id);
        }
        break;
      }
      case "dichroic": {
        const inBand = dichroicInBand(comp, ray.wl);
        const R = Math.min(1, Math.max(0, Number(comp.refl) ?? 0.98));
        const r = reflect(ray.d, best.n);
        if (inBand) {
          next(r, ray.power * R);
          passthrough(ray.power * (1 - R) * 0.98);
        } else {
          next(r, ray.power * (1 - 0.98) * 0.5);
          passthrough(ray.power * 0.98);
        }
        break;
      }
      case "retro": {
        next(mul(ray.d, -1), ray.power * 0.92);
        break;
      }
      case "dump": {
        stats.absorbed += ray.power;
        break;
      }
      case "beamsplitter": {
        const R = Math.min(1, Math.max(0, Number(comp.ratio) ?? 0.5));
        const r = reflect(ray.d, best.n);
        next(r, ray.power * R * 0.995);
        passthrough(ray.power * (1 - R) * 0.995);
        break;
      }
      case "pbs": {
        const p = jonesPower(ray.jones);
        const px = p > 0 ? cabs2(ray.jones[0]) / p : 0.5;
        const py = p > 0 ? cabs2(ray.jones[1]) / p : 0.5;
        const T = Math.min(1, Math.max(0, Number(comp.trans) ?? 0.98));
        const r = reflect(ray.d, best.n);
        if (px > 1e-5) passthrough(ray.power * px * T, jonesUnit("h"));
        if (py > 1e-5) next(r, ray.power * py * 0.995, jonesUnit("v"));
        break;
      }
      case "etalon": {
        const inc = Math.acos(Math.min(1, Math.abs(dot(ray.d, best.n))));
        const T = etalonTransmission(comp, ray.wl, inc);
        passthrough(ray.power * T);
        break;
      }
      case "grating": {
        const orders = gratingOrders(ray.d, comp, ray.wl);
        const eff = Math.min(0.95, Math.max(0.02, Number(comp.efficiency) ?? 0.6));
        const maxOrder = Math.max(0, Math.min(4, Math.round(Number(comp.orders) || 1)));
        let total = 0;
        const weighted = orders.map((o) => {
          const w = o.order === 0 ? Math.max(0.02, 1 - eff) : eff / Math.max(1, 2 * maxOrder);
          total += w;
          return { ...o, w };
        });
        for (const o of weighted) {
          const power = ray.power * (o.w / Math.max(1e-6, total));
          if (power <= 1e-8) continue;
          traceRay({ ...ray, o: add(q, mul(o.d, EPS)), d: o.d, power }, depth + 1, comp.id);
        }
        break;
      }
      case "lens": {
        const d2 = lensDeflect(ray.d, q, comp);
        const w2 = focusedRadiusMm(ray.wmm ?? 0.5, comp.f, ray.wl);
        traceRay({
          ...ray, o: add(q, mul(d2, EPS)), d: d2,
          power: ray.power * 0.985,
          focused: true, wmm: Math.min(Number(ray.wmm) || 0.5, w2),
        }, depth + 1, comp.id);
        break;
      }
      case "screen": {
        const arr = screenHits.get(comp.id);
        if (arr) arr.push({ u: best.u || 0, power: ray.power, wl: ray.wl });
        break;
      }
      case "detector": {
        const rec = detectorHits.get(comp.id);
        if (rec) {
          rec.power += ray.power;
          rec.wl.set(ray.wl, (rec.wl.get(ray.wl) || 0) + ray.power);
        }
        break;
      }
      case "polarizer": {
        const M = jonesPolarizer(((Number(comp.axis) || 0) * Math.PI) / 180);
        const ideal = jonesApply(M, ray.jones);
        const before = Math.max(1e-14, jonesPower(ray.jones));
        const leak = Math.sqrt(1 / Math.max(1, Number(comp.extinction) || 1000));
        const total = [cx(ideal[0].re + (ray.jones[0].re - ideal[0].re) * leak,
          ideal[0].im + (ray.jones[0].im - ideal[0].im) * leak),
        cx(ideal[1].re + (ray.jones[1].re - ideal[1].re) * leak,
          ideal[1].im + (ray.jones[1].im - ideal[1].im) * leak)];
        const frac = jonesPower(total) / before;
        passthrough(ray.power * frac * (Number(comp.trans) ?? 0.95), jonesNormalize(total));
        break;
      }
      case "waveplate": {
        const design = Math.max(1, Number(comp.design_wl) || 632.8);
        const delta = ((Number(comp.delta) || 0) * Math.PI / 180) * (design / Math.max(1, ray.wl));
        const M = jonesWaveplate((((Number(comp.fast_axis) || 0) * Math.PI) / 180), delta);
        passthrough(ray.power * 0.995, jonesNormalize(jonesApply(M, ray.jones)));
        break;
      }
      case "isolator": {
        const side = dot(ray.d, best.n) >= 0 ? 1 : -1;
        const forward = (Number(comp.direction) || -1) < 0 ? side < 0 : side > 0;
        const factor = forward
          ? Math.min(1, Math.max(0, Number(comp.trans) ?? 0.95))
          : Math.pow(10, -(Number(comp.isolation) || 35) / 10);
        passthrough(ray.power * factor);
        break;
      }
      case "filter": {
        passthrough(ray.power * filterTransmission(comp, ray.wl));
        break;
      }
      case "iris": {
        const limit = Math.max(0.5, Number(comp.aperture) || 10) * MM / 2;
        if (Math.abs(best.u || 0) > limit) {
          stats.clipped += ray.power;
          break;
        }
        passthrough(ray.power * 0.995);
        break;
      }
      case "prism": {
        const pts = prismWorldPolygon(comp);
        const inside = pointInPolygon(ray.o, pts);
        const n = best.n;
        if (!inside) {
          const n2 = materialIndex(comp, ray.wl);
          const d2 = refract(ray.d, n, 1, n2);
          if (d2) {
            traceRay({
              ...ray, o: add(q, mul(d2, EPS)), d: d2,
              prismEntry: { id: comp.id, dir: ray.d },
            }, depth + 1, null);
          } else {
            const r = reflect(ray.d, n);
            traceRay({ ...ray, o: add(q, mul(r, EPS)), d: r }, depth + 1, null);
          }
        } else {
          const n1 = materialIndex(comp, ray.wl);
          const d2 = refract(ray.d, n, n1, 1);
          const st = stats.prism.get(comp.id);
          if (d2) {
            if (st) {
              st.n = n1;
              st.rays += 1;
              if (ray.prismEntry && ray.prismEntry.id === comp.id) {
                const dev = (angleBetween(ray.prismEntry.dir, d2) * 180) / Math.PI;
                st.dev = Math.max(st.dev, dev);
              }
            }
            traceRay({ ...ray, o: add(q, mul(d2, EPS)), d: d2 }, depth + 1, null);
          } else {
            const r = reflect(ray.d, n);
            stats.tir += 1;
            if (st) st.tir += 1;
            traceRay({ ...ray, o: add(q, mul(r, EPS)), d: r }, depth + 1, null);
          }
        }
        break;
      }
      case "gain": {
        const target = (MEDIA[comp.medium] || {}).wavelength || ray.wl;
        const near = Math.abs(target - ray.wl) < 45;
        const gain = Math.min(8, Math.max(1, Number(comp.gain) || 1));
        passthrough(ray.power * (near ? gain : 0.99));
        break;
      }
      case "crystal": {
        const role = comp.role || "laser";
        const cr = CRYSTALS[comp.material] || {};
        if (role === "laser") {
          const near = Math.abs((cr.emission || ray.wl) - ray.wl) < 55;
          const g = Math.max(0, Number(comp.gain) || 0);
          const pump = Math.max(0, Number(comp.pump) || 0);
          const factor = near ? Math.exp(0.11 * g * Math.max(0.1, Number(comp.length) || 5) / 10) * (pump > 0 ? 1 : 0.96) : 0.99;
          passthrough(ray.power * factor);
        } else if (role === "nonlinear") {
          const res = nonlinearOutputs(comp, ray.wl, ray.power, {
            wmm: Number(ray.wmm) || 0.5,
            peakFactor: Number(ray.peakFactor) || 1,
          });
          let used = 0;
          for (const o of res.outs) {
            if (o.frac <= 1e-5) continue;
            used += o.frac;
            const dir = o.angle ? rotateDir(ray.d, o.angle) : ray.d;
            traceRay({
              ...ray, o: add(q, mul(dir, EPS)), d: dir,
              power: ray.power * o.frac, wl: o.wl,
            }, depth + 1, comp.id);
          }
          const rest = Math.max(0, 1 - used);
          // Aggregate the three probe rays (and any recycled passes) so the
          // inspector and graph show the crystal's real total conversion,
          // not the value of whichever ray happened to arrive last.
          const outPower = ray.power * Math.min(1, used);
          const prev = stats.nonlinear.get(comp.id);
          if (prev) {
            prev.inPower += ray.power;
            prev.outPower += outPower;
            prev.eta = prev.inPower > 0 ? prev.outPower / prev.inPower : res.eta;
          } else {
            stats.nonlinear.set(comp.id, { ...res, inPower: ray.power, outPower });
          }
          if (rest > 1e-4) passthrough(ray.power * rest);
        } else if (role === "eo") {
          const delta = ((Number(comp.voltage) || 0) / Math.max(1, Number(comp.vpi) || 3000)) * Math.PI;
          const M = jonesWaveplate(0, delta);
          passthrough(ray.power * 0.98, jonesNormalize(jonesApply(M, ray.jones)));
        } else if (role === "ao") {
          const eff = Math.min(0.85, Math.max(0, (Number(comp.rf_power) || 0) / 20) * 0.55);
          const angle = Math.max(0, Number(comp.deflection) || 0) * 1e-3;
          const defl = rotateDir(ray.d, angle);
          if (eff > 1e-4) traceRay({ ...ray, o: add(q, mul(defl, EPS)), d: defl, power: ray.power * eff }, depth + 1, comp.id);
          passthrough(ray.power * (1 - eff));
        } else {
          const p = Math.max(1e-14, jonesPower(ray.jones));
          const px = cabs2(ray.jones[0]) / p;
          const py = cabs2(ray.jones[1]) / p;
          const angle = Math.max(0, Number(comp.walkoff) || 0) * 1e-3;
          if (px > 0.02) {
            const dd = rotateDir(ray.d, angle);
            traceRay({ ...ray, o: add(q, mul(dd, EPS)), d: dd, power: ray.power * px, jones: jonesUnit("h") }, depth + 1, comp.id);
          }
          if (py > 0.02) {
            const dd = rotateDir(ray.d, -angle);
            traceRay({ ...ray, o: add(q, mul(dd, EPS)), d: dd, power: ray.power * py, jones: jonesUnit("v") }, depth + 1, comp.id);
          }
        }
        break;
      }
      default:
        passthrough(ray.power);
    }
  };

  const lasers = comps.filter((c) => (TYPES[c.type] || {}).family === "laser");
  for (const comp of lasers) {
    const lines = sourceLines(comp);
    const d = dirOf(comp);
    const tang = tangentOf(d);
    const peakFactor = peakFactorOf(comp);
    const wmm = sourceRadiusMm(comp);
    // Purely visual: one central ray, or three parallel rays. The total
    // power is divided between them, so the detector reading does not
    // depend on how many beams are drawn.
    const offsets = comp.line_mode === "triple" ? RAY_OFFSETS : [0];
    for (const line of lines) {
      if (line.power <= 0) continue;
      for (const off of offsets) {
        const o = add(add(V(comp.x, comp.z), mul(d, 0.2)), mul(tang, off));
        traceRay({
          o, d, wl: line.wl,
          power: line.power / offsets.length,
          jones: jonesUnit(comp.pol),
          focused: false, wmm, peakFactor,
        }, 0, comp.id);
      }
    }
  }

  if (!isFinite(stats.wlMin)) stats.wlMin = 0;
  stats.segments = paths.length;
  return { paths, screenHits, detectorHits, stats };
}
