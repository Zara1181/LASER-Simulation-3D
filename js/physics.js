// ============================================================
//  physics.js — shared constants, optics equations, helpers
// ============================================================

export const C = 299792458;          // m/s
export const H = 6.62607015e-34;     // J s
export const E_CHARGE = 1.602176634e-19;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => (v - a) / (b - a);
export const mapRange = (v, a, b, c, d) => c + ((v - a) / (b - a)) * (d - c);
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;
export const sq = (x) => x * x;

export function fmt(v, digits = 2) {
  if (!isFinite(v)) return "—";
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(digits);
  return v.toFixed(digits);
}

// A white-light / supercontinuum source is sampled at nine representative
// wavelengths so dispersion, filters and detectors see a real spectrum.
export const BROADBAND_LINES = [430, 460, 490, 520, 550, 580, 610, 640, 670];

/**
 * Spectral lines emitted by a laser source, each with its share of the
 * total output power. Broadband sources are sampled at representative
 * wavelengths; every other source emits one wavelength at full power.
 *
 * The "one beam / three parallel beams" selector is purely a display
 * choice and is handled by the tracer. It never changes this spectrum or
 * the total emitted power.
 */
export function sourceLines(comp = {}) {
  const total = Math.max(0, Number(comp.power) || 0.001);
  const wl1 = Number(comp.wavelength) || 632.8;

  if (comp.spectrum === "broadband" || String(comp.medium || "").includes("supercontinuum")) {
    const w = 1 / BROADBAND_LINES.length;
    return BROADBAND_LINES.map((wl) => ({ wl, weight: w, power: total * w }));
  }

  return [{ wl: wl1, weight: 1, power: total }];
}

/** Human-friendly number + unit auto-scaling (for readouts). */
export function auto(v, unit = "", digits = 2) {
  const a = Math.abs(v);
  let mul = 1, p = "";
  if (unit === "m") {
    if (a >= 1) { mul = 1; p = "m"; }
    else if (a >= 1e-3) { mul = 1e3; p = "mm"; }
    else if (a >= 1e-6) { mul = 1e6; p = "µm"; }
    else { mul = 1e9; p = "nm"; }
  } else if (unit === "Hz") {
    if (a >= 1e12) { mul = 1e-12; p = "THz"; }
    else if (a >= 1e9) { mul = 1e-9; p = "GHz"; }
    else if (a >= 1e6) { mul = 1e-6; p = "MHz"; }
    else if (a >= 1e3) { mul = 1e-3; p = "kHz"; }
    else p = "Hz";
  } else if (unit === "W") {
    if (a >= 1) { p = "W"; }
    else if (a >= 1e-3) { mul = 1e3; p = "mW"; }
    else if (a >= 1e-6) { mul = 1e6; p = "µW"; }
    else { mul = 1e9; p = "nW"; }
  } else if (unit === "rad") {
    return { n: fmt(v, digits), u: "rad" };
  }
  return { n: fmt(v * mul, digits), u: unit === "m" || unit === "Hz" || unit === "W" ? p : unit };
}

/** Map a visible wavelength (nm) to an approximate RGB triple 0..1. */
export function wavelengthToRGB(nm) {
  let r = 0, g = 0, b = 0;
  if (nm >= 380 && nm < 440) { r = -(nm - 440) / 60; b = 1; }
  else if (nm < 490) { g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = -(nm - 510) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = -(nm - 645) / 65; }
  else if (nm <= 780) { r = 1; }
  // intensity falloff at the ends
  let f = 1;
  if (nm >= 380 && nm < 420) f = 0.35 + (0.65 * (nm - 380)) / 40;
  else if (nm > 700 && nm <= 780) f = 0.35 + (0.65 * (780 - nm)) / 80;
  const gamma = 0.85;
  return [Math.pow(r * f, gamma), Math.pow(g * f, gamma), Math.pow(b * f, gamma)];
}

export function wavelengthToHex(nm) {
  const [r, g, b] = wavelengthToRGB(nm);
  return (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
}

export const sinc = (x) => (Math.abs(x) < 1e-12 ? 1 : Math.sin(x) / x);

// ---------------- Gaussian (ABCD) beam optics ----------------
/** Rayleigh range for waist w0 and wavelength lambda (metres). */
export function rayleigh(w0, lambda) {
  return (Math.PI * w0 * w0) / lambda;
}
/** Beam radius at distance z from the waist. */
export function beamRadius(w0, lambda, z) {
  const zR = rayleigh(w0, lambda);
  return w0 * Math.sqrt(1 + (z / zR) ** 2);
}
/** Half-angle divergence (radians). */
export function divergence(w0, lambda) {
  return lambda / (Math.PI * w0);
}
/**
 * Thin lens transformation of a Gaussian beam.
 * q = d + i zR  ->  1/q' = 1/q - 1/f
 * Returns { w0p, zRp, waistFromLens, qp }.
 */
export function lensTransform(w0, lambda, d, f) {
  const zR = rayleigh(w0, lambda);
  const q = { re: d, im: zR };
  // 1/q = (d - i zR) / (d^2 + zR^2)
  const den = d * d + zR * zR;
  let invRe = d / den - 1 / f;
  let invIm = -zR / den;
  // q' = 1 / (invRe + i invIm)
  const iden = invRe * invRe + invIm * invIm;
  const qp = { re: invRe / iden, im: -invIm / iden };
  const zRp = qp.im;
  const w0p = Math.sqrt((lambda * zRp) / Math.PI);
  return { w0p, zRp, waistFromLens: -qp.re, qp, zR };
}

// ---------------- Jones calculus ----------------
export const cx = (re = 0, im = 0) => ({ re, im });
export const cadd = (a, b) => cx(a.re + b.re, a.im + b.im);
export const cmul = (a, b) => cx(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
export const cabs2 = (a) => a.re * a.re + a.im * a.im;

export function jonesRot(a) {
  // column-major [[cos, sin], [-sin, cos]] applied to (x,y)
  const c = Math.cos(a), s = Math.sin(a);
  return [[cx(c), cx(-s)], [cx(s), cx(c)]];
}

export function jonesPolarizer(theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  return [
    [cx(c * c), cx(s * c)],
    [cx(s * c), cx(s * s)],
  ];
}

export function jonesWaveplate(theta, delta) {
  // R(-theta) · diag(1, e^{i delta}) · R(theta)
  const c = Math.cos(theta), s = Math.sin(theta);
  const e = cx(Math.cos(delta), Math.sin(delta));
  // Combined analytically:
  return [
    [cx(c * c + e.re * s * s, e.im * s * s), cx(c * s - e.re * c * s, -e.im * c * s)],
    [cx(c * s - e.re * c * s, -e.im * c * s), cx(s * s + e.re * c * c, e.im * c * c)],
  ];
}

export function jonesApply(M, v) {
  return [
    cadd(cmul(M[0][0], v[0]), cmul(M[0][1], v[1])),
    cadd(cmul(M[1][0], v[0]), cmul(M[1][1], v[1])),
  ];
}

/** Polarization ellipse parameters from a Jones vector. */
export function polarizationEllipse(v) {
  const ex = v[0], ey = v[1];
  const S0 = cabs2(ex) + cabs2(ey);
  if (S0 < 1e-15) {
    return { S0: 0, S1: 0, S2: 0, S3: 0, psi: 0, chi: 0, a: 0, b: 0, state: "no light" };
  }
  const S1 = cabs2(ex) - cabs2(ey);
  const cross = cmul(ex, { re: ey.re, im: -ey.im }); // Ex Ey*
  const S2 = 2 * cross.re;
  const S3 = -2 * cross.im;
  const psi = 0.5 * Math.atan2(S2, S1);
  const chi = 0.5 * Math.asin(clamp(S3 / S0, -1, 1));
  const a = Math.sqrt(Math.max(0, (S0 + Math.abs(S3)) / 2));
  const b = Math.sqrt(Math.max(0, (S0 - Math.abs(S3)) / 2));
  const degChi = Math.abs(deg(chi));
  let state = "elliptical";
  if (degChi < 0.6) state = "linear";
  else if (degChi > 44.4) state = "circular";
  return { S0, S1, S2, S3, psi, chi, a, b, state, handedness: S3 >= 0 ? "left" : "right" };
}

// ---------------- 2D geometry (XZ plane) ----------------
export function vec2(x, z) { return { x, z }; }
export function v2add(a, b) { return { x: a.x + b.x, z: a.z + b.z }; }
export function v2sub(a, b) { return { x: a.x - b.x, z: a.z - b.z }; }
export function v2mul(a, s) { return { x: a.x * s, z: a.z * s }; }
export function v2dot(a, b) { return a.x * b.x + a.z * b.z; }
export function v2len(a) { return Math.hypot(a.x, a.z); }
export function v2norm(a) { const l = v2len(a) || 1; return { x: a.x / l, z: a.z / l }; }
export function v2rot(a, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return { x: a.x * c - a.z * s, z: a.x * s + a.z * c };
}

/** Refract a unit direction across a surface with normal n (pointing against the incident ray). */
export function refract2(d, n, n1, n2) {
  // convention: n faces the incoming medium
  let cosi = -v2dot(d, n);
  let nn = n;
  if (cosi < 0) { nn = v2mul(n, -1); cosi = -cosi; }
  const eta = n1 / n2;
  const k = 1 - eta * eta * (1 - cosi * cosi);
  if (k < 0) return null; // total internal reflection
  const t = v2add(v2mul(d, eta), v2mul(nn, eta * cosi - Math.sqrt(k)));
  return v2norm(t);
}

/** Reflect a direction about a unit normal n. */
export function reflect2(d, n) {
  return v2norm(v2sub(d, v2mul(n, 2 * v2dot(d, n))));
}
