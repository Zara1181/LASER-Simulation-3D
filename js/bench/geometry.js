// ============================================================
//  bench/geometry.js — 2D bench-plane geometry & dispersion
//  Everything is in the XZ table plane. 1 bench unit ≈ 10 cm.
// ============================================================
import {
  clamp, rad, deg, sinc, wavelengthToRGB,
  v2add as add, v2sub as sub, v2mul as mul, v2dot as dot,
  v2len as len, v2norm as vnorm, reflect2 as reflect,
} from "../physics.js";
import {
  CRYSTALS, MATERIALS, cauchy, NLO,
  crystalIndices, crystalIndexAt, idealPMAngle, idealQPMPeriod,
} from "../catalog/crystals.js";

export const MM = 0.01;                 // bench units per millimetre
export const V = (x, z) => ({ x, z });
export const tangentOf = (n) => ({ x: n.z, z: -n.x });

/** Component face normal: (sin rot, cos rot). */
export function dirOf(comp) {
  return { x: Math.sin(rad(comp.rot || 0)), z: Math.cos(rad(comp.rot || 0)) };
}
export const normalOf = dirOf;

/** Rotate a local XZ point by a component face angle. */
export function rotXZ(p, rot = 0) {
  const a = rad(rot), c = Math.cos(a), s = Math.sin(a);
  return { x: p.x * c + p.z * s, z: -p.x * s + p.z * c };
}

export const cross = (a, b) => a.x * b.z - a.z * b.x;
export const angleBetween = (a, b) => Math.acos(clamp(dot(vnorm(a), vnorm(b)), -1, 1));

/** Finite optic segment: centre c, unit normal n, half width. */
export function hitSegment(o, d, c, n, half) {
  const den = dot(d, n);
  if (Math.abs(den) < 1e-7) return null;
  const t = dot(sub(c, o), n) / den;
  if (t <= 1e-4) return null;
  const q = add(o, mul(d, t));
  const tangent = tangentOf(n);
  const u = dot(sub(q, c), tangent);
  if (Math.abs(u) > half) return null;
  return { t, q, u, tangent, n };
}

/** Ray / oriented rectangle intersection (gain rods, crystals). */
export function hitBox(o, d, c, n, halfW, halfL) {
  const tangent = tangentOf(n);
  const ol = { u: dot(sub(o, c), tangent), v: dot(sub(o, c), n) };
  const dl = { u: dot(d, tangent), v: dot(d, n) };
  let tmin = -Infinity, tmax = Infinity;
  for (const [p, q, lo, hi] of [[ol.u, dl.u, -halfW, halfW], [ol.v, dl.v, -halfL, halfL]]) {
    if (Math.abs(q) < 1e-9) {
      if (p < lo || p > hi) return null;
      continue;
    }
    let t1 = (lo - p) / q;
    let t2 = (hi - p) / q;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  const t = tmin > 1e-4 ? tmin : (tmax > 1e-4 ? tmax : null);
  if (t == null) return null;
  return { t, q: add(o, mul(d, t)), u: 0, tangent, n };
}

/** Thin-lens direction change: u' = u - h/f. */
export function lensDeflect(d, q, comp) {
  const n = normalOf(comp);
  const tangent = tangentOf(n);
  const side = dot(d, n) >= 0 ? 1 : -1;
  const a = mul(n, side);
  const den = dot(d, a);
  if (Math.abs(den) < 1e-5) return d;
  const slope = dot(d, tangent) / den;
  const off = dot(sub(q, V(comp.x, comp.z)), tangent);
  const out = slope - off / Math.max(0.15, Math.abs(comp.f ?? 1.6));
  return vnorm(add(a, mul(tangent, out)));
}

// ---------------- prism polygons ----------------
const _polyCache = new Map();

/** Local, centroid-centred CCW prism polygon for a shape/apex/size. */
export function prismLocalPolygon(shape = "triangle", apex = 60, size = 1) {
  const key = `${shape}|${apex}|${size}`;
  if (_polyCache.has(key)) return _polyCache.get(key);
  const s = clamp(Number(size) || 1, 0.15, 3);
  const a = clamp(Number(apex) || 60, 2, 150);
  let pts;
  if (shape === "right") {
    pts = [V(0, 0), V(s, 0), V(0, s)];
  } else if (shape === "wedge") {
    const h = Math.max(0.012, (s / 2) * Math.tan(rad(a) / 2));
    pts = [V(-s / 2, 0), V(s / 2, h), V(s / 2, -h)];
  } else {
    const b = Math.max(0.04, s * 0.62 * Math.tan(rad(a) / 2) / Math.tan(rad(30)));
    pts = [V(0, s * 0.55), V(-b, -s * 0.45), V(b, -s * 0.45)];
  }
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    area += p.x * q.z - q.x * p.z;
  }
  if (area < 0) pts.reverse();
  const cx = pts.reduce((s2, p) => s2 + p.x, 0) / pts.length;
  const cz = pts.reduce((s2, p) => s2 + p.z, 0) / pts.length;
  const out = pts.map((p) => V(p.x - cx, p.z - cz));
  _polyCache.set(key, out);
  return out;
}

/** World-space prism vertices for a component. */
export function prismWorldPolygon(comp) {
  return prismLocalPolygon(comp.shape, comp.apex, comp.size)
    .map((p) => { const r = rotXZ(p, comp.rot); return V(r.x + comp.x, r.z + comp.z); });
}

export function pointInPolygon(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    const intersects = ((a.z > p.z) !== (b.z > p.z))
      && (p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x);
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Nearest ray / polygon edge hit. Normals are outward for a CCW polygon. */
export function hitPolygon(o, d, pts) {
  let best = null;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const e = sub(b, a);
    const den = cross(d, e);
    if (Math.abs(den) < 1e-9) continue;
    const ao = sub(a, o);
    const t = cross(ao, e) / den;
    const s = cross(ao, d) / den;
    if (t <= 1e-4 || s < -1e-6 || s > 1 + 1e-6) continue;
    if (best && t >= best.t) continue;
    const tangent = vnorm(e);
    const n = vnorm(V(e.z, -e.x));
    best = { t, q: add(o, mul(d, t)), n, tangent, edge: i };
  }
  return best;
}

// ---------------- grating geometry ----------------
/**
 * Diffraction orders from mλ = d(sin θm − sin θi).
 * Returns directions on the physically correct side of the plate.
 */
export function gratingOrders(d, comp, wavelength) {
  const n = normalOf(comp);
  const tangent = tangentOf(n);
  const side = dot(d, n) >= 0 ? 1 : -1;
  const cosI = Math.abs(dot(d, n));
  const sinI = dot(d, tangent);
  const dnm = 1e6 / Math.max(1, Number(comp.lines) || 600);
  const maxOrder = Math.max(0, Math.min(4, Math.round(Number(comp.orders) || 1)));
  const out = [];
  for (let m = -maxOrder; m <= maxOrder; m++) {
    const s = sinI + (m * wavelength) / dnm;
    if (Math.abs(s) > 1) continue;
    const nc = Math.sqrt(Math.max(0, 1 - s * s));
    const dir = comp.kind === "transmission"
      ? add(mul(tangent, s), mul(n, side * nc))
      : add(mul(tangent, s), mul(n, -side * nc));
    out.push({ order: m, d: vnorm(dir), s, cosI });
  }
  return out;
}

// ---------------- etalon / nonlinear crystals ----------------
export function etalonTransmission(comp, wavelength, incidenceAngle = 0) {
  const R = clamp(Number(comp.refl) || 0.9, 0, 0.9995);
  const F = (4 * R) / Math.max(1e-6, (1 - R) * (1 - R));
  const t = Math.max(1e-5, (Number(comp.thickness) || 5) * 1e-3);
  const nn = Math.max(1, Number(comp.n) || 1.5);
  const delta = (4 * Math.PI * nn * t * Math.cos(incidenceAngle)) / (wavelength * 1e-9);
  return 1 / (1 + F * Math.sin(delta / 2) ** 2);
}

// ============================================================
//  χ⁽²⁾ three-wave mixing
//  ------------------------------------------------------------
//  The model follows the coupled-wave result
//
//     η = 8π² d_eff² L² I / (ε₀ c n₁² n₃ λ₁²) · sinc²(Δk L / 2)
//
//  with I the peak pump intensity.  Angle, temperature and
//  poling detuning enter through the measured acceptance products;
//  QPM detuning is computed from the Sellmeier indices and the
//  fabricated grating period rather than from an arbitrary factor.
// ============================================================
const EPS0 = 8.854187817e-12;
const C_LIGHT = 299792458;
const TWO_PI = Math.PI * 2;
const FWHM_TO_PEAK = 1.391557;          // sinc²(v) = 0.5 at |v| = 1.3916

const PROCESS_TYPES = new Set(["shg", "thg", "sfg", "dfg", "opo", "opa"]);

function processWavelengths(process, wavelength, seed) {
  const wl1 = Math.max(1, Number(wavelength) || 632.8);
  const s = Math.max(1, Number(seed) || 0);
  if (process === "shg") return { wl1, wl2: wl1, wl3: wl1 / 2 };
  if (process === "thg") return { wl1, wl2: wl1, wl3: wl1 / 3 };
  if (s > 0 && (process === "sfg" || process === "dfg" || process === "opo" || process === "opa")) {
    const inv = 1 / wl1 + (process === "sfg" ? 1 / s : -1 / s);
    return { wl1, wl2: s, wl3: inv > 1e-9 ? 1 / inv : 0 };
  }
  return { wl1, wl2: wl1, wl3: wl1 / 2 };
}

/** Map an obtuse cut angle (e.g. 162°) onto the equivalent acute angle to the optic axis. */
function pmAngleToAxis(angle) {
  const a = Number(angle) || 0;
  return a > 90 ? 180 - a : a;
}

/** Detuning parameter v for sinc²(v) from angle and temperature. */
function acceptanceDetune(comp, m, Lcm, wavelengthNm, effectiveAngle) {
  if (!m) return 0;
  let v = 0;
  const angleFwhmRad = (m.angularAccept || 0) * 1e-3 / Math.max(0.05, Lcm);
  const angleFwhmDeg = (angleFwhmRad * 180) / Math.PI;
  if (angleFwhmDeg > 1e-9) {
    const ideal = idealPMAngle(comp.material, wavelengthNm, comp.phaseMatch || "Type I");
    const angle = pmAngleToAxis(effectiveAngle == null ? (Number(comp.pm_angle) || 0) : effectiveAngle);
    v += (FWHM_TO_PEAK * (angle - ideal)) / angleFwhmDeg;
  }
  const tempFwhm = (m.tempAccept || 0) / Math.max(0.05, Lcm);
  if (tempFwhm > 1e-9) {
    v += (FWHM_TO_PEAK * ((Number(comp.temperature) || 25) - 25)) / tempFwhm;
  }
  return v;
}

/**
 * χ⁽²⁾ conversion for one ray. Returns the efficiency, the actual
 * output wavelengths and the phase-matching diagnostics used by
 * the inspector. `opts` carries the ray's beam radius (mm) and the
 * peak-power enhancement of a pulsed source.
 */
export function nonlinearOutputs(comp, wavelength, powerMW, opts = {}) {
  const process = String(comp.process || "shg").toLowerCase();
  const kind = PROCESS_TYPES.has(process) ? process : "shg";
  const m = NLO[comp.material];
  const pair = processWavelengths(kind, wavelength, comp.seed_wl);
  const wl1 = pair.wl1, wl2 = pair.wl2, wl3 = pair.wl3;

  const Lcm = Math.max(0.05, Number(comp.length) || 10) / 10;
  const L = Lcm * 1e-2;
  const qpm = comp.phaseMatch === "QPM" || comp.phaseMatch === "Quasi-phase-matched" || !!m?.qpm;
  const typeII = comp.phaseMatch === "Type II";
  // A freshly placed crystal is assumed to be angle-tuned by its mount. The
  // user can take over by moving the angle / period sliders, which clears
  // this flag in the inspector. Auto-tuning follows the actual pump
  // wavelength, so changing a source retunes the crystal like a real
  // temperature-stabilised angle stage instead of freezing at 1064 nm.
  const autoTune = comp.auto_tune !== false;

  // --- index bookkeeping -------------------------------------------------
  const idx1 = crystalIndices(comp.material, wl1);
  const idx3 = crystalIndices(comp.material, wl3 || wl1 / 2);
  const n1 = crystalIndexAt(comp.material, wl1);
  const n3 = crystalIndexAt(comp.material, wl3 || wl1 / 2);
  const e1 = idx1.e ?? n1;
  const e3 = idx3.e ?? n3;

  // --- phase mismatch ----------------------------------------------------
  let v = 0;
  let deltaK = 0;
  let designPeriod = null;
  let pmAngle = null;

  if (qpm) {
    designPeriod = idealQPMPeriod(comp.material, wl1);
    const effectivePeriod = autoTune ? designPeriod : (Number(comp.period) || designPeriod);
    const Lambda = Math.max(0.5, effectivePeriod) * 1e-6;
    const k1 = (TWO_PI * e1) / (wl1 * 1e-9);
    const k2 = (TWO_PI * (crystalIndices(comp.material, wl2).e ?? e1)) / (wl2 * 1e-9);
    const k3 = (TWO_PI * e3) / (Math.max(1, wl3) * 1e-9);
    const dkNatural = k3 - k1 - k2;
    const kGrating = TWO_PI / Lambda;
    deltaK = dkNatural - kGrating;
    v = (deltaK * L) / 2;
    const tempFwhm = (m?.tempAccept || 0) / Math.max(0.05, Lcm);
    if (tempFwhm > 1e-9) {
      v += (FWHM_TO_PEAK * ((Number(comp.temperature) || 25) - 25)) / tempFwhm;
    }
    const tiltFwhm = (m?.angularAccept || 0) * 1e-3 / Math.max(0.05, Lcm);
    if (tiltFwhm > 1e-12) v += (FWHM_TO_PEAK * (Number(comp.tilt) || 0) * 1e-3) / tiltFwhm;
    pmAngle = designPeriod;
  } else {
    pmAngle = autoTune
      ? idealPMAngle(comp.material, wl1, comp.phaseMatch || "Type I")
      : pmAngleToAxis(Number(comp.pm_angle) || 0);
    v = acceptanceDetune(comp, m, Lcm, wl1, pmAngle);
    deltaK = (2 * v) / Math.max(1e-9, L);
  }

  const phase = sinc(Math.max(-80, Math.min(80, v))) ** 2;
  const lcoh = Math.abs(deltaK) > 1e-9 ? Math.PI / Math.abs(deltaK) : Infinity;

  // --- conversion efficiency --------------------------------------------
  const deffBase = Math.max(0.01, Number(m?.deff) || 1.0);
  const deff = deffBase * (typeII ? 0.55 : 1);
  const d = deff * 1e-12;                     // pm/V -> m/V

  const w0mm = Math.max(0.015, Number(opts.wmm) || 0.5);
  const area = Math.PI * (w0mm * 1e-3) ** 2;
  const peakFactor = Math.max(1, Number(opts.peakFactor) || 1);
  const peakW = Math.max(1e-9, (Number(powerMW) || 0) / 1000) * peakFactor;
  const intensity = peakW / area;             // W/m²

  const lambda1m = wl1 * 1e-9;
  const etaPlane = (8 * Math.PI * Math.PI * d * d * L * L * intensity)
    / (EPS0 * C_LIGHT * Math.max(1, n1 * n1 * n3) * lambda1m * lambda1m);
  const rho = Math.max(0, Number(m?.walkoff) || 0) * 1e-3;   // rad
  const walkoffFactor = 1 / Math.sqrt(1 + (rho * L / (2 * w0mm * 1e-3)) ** 2);
  const eta0 = Math.max(0, etaPlane * walkoffFactor);
  const eta = Math.min(0.985, eta0 * phase);

  // --- output wavelengths and power fractions ---------------------------
  const outs = [];
  const push = (wl, frac) => {
    if (!(wl > 0) || !(frac > 1e-9)) return;
    outs.push({ wl, frac: Math.min(0.985, frac) });
  };
  if (kind === "shg") {
    push(wl1 / 2, eta);
  } else if (kind === "thg") {
    push(wl1 / 3, eta * 0.55);
  } else if (kind === "sfg") {
    push(wl3, eta);
  } else if (kind === "dfg") {
    push(wl3, eta);
  } else if (kind === "opo") {
    push(wl2, eta * 0.46);
    push(wl3, eta * 0.46);
  } else if (kind === "opa") {
    push(wl2, eta * 0.35);
    push(wl3, eta * 0.35);
  }

  // Noncollinear geometry: signal leaves at +α from the pump and the idler
  // at −β, with transverse momentum conserved (k_s sin α = k_i sin β).
  const nclAngle = Math.max(0, Math.min(30, Number(comp.ncl_angle) || 0));
  if (nclAngle > 1e-6 && (kind === "opo" || kind === "opa")) {
    const a = (nclAngle * Math.PI) / 180;
    const ns = crystalIndices(comp.material, wl2).e ?? n1;
    const ni = crystalIndices(comp.material, wl3 || wl2).e ?? e3;
    const sinBeta = (ns * (wl3 || wl2) / Math.max(1e-9, ni * wl2)) * Math.sin(a);
    const beta = Math.asin(Math.max(-1, Math.min(1, sinBeta)));
    for (const o of outs) {
      if (Math.abs(o.wl - wl2) < 1e-6) o.angle = a;
      else if (Math.abs(o.wl - wl3) < 1e-6) o.angle = -beta;
    }
  }

  return {
    eta, phase, detune: v, eta0,
    pmAngle, period: designPeriod, deff,
    n1, n3, deltaK, lcoh,
    outs, qpm, process: kind, autoTune, nclAngle,
    acceptance: {
      angleMradCm: m?.angularAccept || 0,
      tempCCm: m?.tempAccept || 0,
    },
    status: phase > 0.85 ? "phase-matched" : phase > 0.2 ? "detuned" : "out of phase",
  };
}

/** Rotate a direction by an angle in radians (positive = toward +tangent). */
export function rotateDir(d, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return vnorm(V(d.x * c - d.z * s, d.x * s + d.z * c));
}

// ---------------- display helpers ----------------
export function spectralColor(nm) {
  if (nm >= 380 && nm <= 780) return wavelengthToRGB(nm);
  if (nm < 380) return [0.55, 0.42, 1.0];
  if (nm < 1100) return [1.0, 0.14, 0.10];
  if (nm < 3000) return [0.95, 0.30, 0.10];
  return [1.0, 0.55, 0.18];
}

export function spectralHex(nm) {
  const [r, g, b] = spectralColor(nm);
  return (Math.round(clamp(r, 0, 1) * 255) << 16)
    | (Math.round(clamp(g, 0, 1) * 255) << 8)
    | Math.round(clamp(b, 0, 1) * 255);
}

export function spectralCss(nm) {
  const [r, g, b] = spectralColor(nm);
  return `rgb(${Math.round(clamp(r, 0, 1) * 255)},${Math.round(clamp(g, 0, 1) * 255)},${Math.round(clamp(b, 0, 1) * 255)})`;
}

export function powerParts(mW) {
  const a = Math.abs(mW);
  if (a >= 1000) return { n: (mW / 1000).toFixed(a >= 10000 ? 1 : 2), u: "W" };
  if (a >= 1) return { n: mW.toFixed(a >= 100 ? 0 : 2), u: "mW" };
  if (a >= 0.001) return { n: (mW * 1000).toFixed(2), u: "µW" };
  return { n: (mW * 1e6).toFixed(2), u: "nW" };
}

export function materialIndex(comp, nm) {
  return cauchy(comp.material || "bk7", nm);
}

export function materialTint(comp) {
  return MATERIALS[comp.material]?.tint || "#9fe8ff";
}

export { deg };

// Re-export the plane-vector helpers so bench modules can import all of
// their 2D maths from one place (tracer.js and custom.js rely on this).
export { add, sub, mul, dot, len, vnorm };
