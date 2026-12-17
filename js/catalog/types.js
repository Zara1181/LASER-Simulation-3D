// ============================================================
//  catalog/types.js — base component families & defaults
// ============================================================
import { fmt } from "../physics.js";
import { MEDIA } from "./media.js";
import {
  CRYSTALS, MATERIALS, cauchy, NLO, idealPMAngle, idealQPMPeriod,
} from "./crystals.js";
import {
  LASER_FIELDS, MIRROR_FIELDS, DICHROIC_FIELDS, BEAMSPLITTER_FIELDS,
  PBS_FIELDS, LENS_FIELDS, WAVEPLATE_FIELDS, POLARIZER_FIELDS,
  PRISM_FIELDS, GRATING_FIELDS, ETALON_FIELDS, FILTER_FIELDS,
  IRIS_FIELDS, ISOLATOR_FIELDS, DUMP_FIELDS, CRYSTAL_FIELDS,
  PSU_FIELDS, CHILLER_FIELDS, GAIN_FIELDS,
} from "./fields.js";

let _uid = 0;
export function makeId(prefix = "part") {
  _uid += 1;
  return `${prefix}-${Date.now().toString(36)}-${_uid}`;
}

export const CATEGORIES = [
  { id: "sources", name: "Sources" },
  { id: "mirrors", name: "Mirrors & dumps" },
  { id: "splitters", name: "Splitters & dispersers" },
  { id: "lenses", name: "Lenses" },
  { id: "polarization", name: "Polarization" },
  { id: "crystals", name: "Crystals" },
  { id: "prisms", name: "Prisms" },
  { id: "detectors", name: "Detectors" },
  { id: "electronics", name: "Electronics" },
  { id: "utility", name: "Utility optics" },
];

const pct = (v) => `${(v * 100).toFixed(1)}%`;

export const PLATE_DELTA = {
  eighth: 45,
  quarter: 90,
  three_eighth: 135,
  half: 180,
  full: 360,
};

export const TYPES = {
  // ======================= SOURCES =======================
  laser: {
    name: "Custom laser", short: "Custom laser", cat: "sources", family: "laser",
    icon: "●", color: "#ff5d7a", half: 0.2, height: 0.62, defaultRot: 90,
    keywords: "source emitter hene ndyag diode ti sapphire co2 excimer dye fibre supercontinuum yb:kgw ybkgw ytterbium kgw tungstate 1030",
    description: "Any laser source. Choose the gain medium, then override wavelength, power, mode and polarization — or display one beam or three parallel beams at the same total power.",
    fields: LASER_FIELDS,
    rebuildOn: ["spectrum", "line_mode"],
    defaults: {
      medium: "hene", wavelength: 632.8, power: 1, mode: "TEM00",
      m2: 1, pol: "h", diameter: 1, spectrum: "mono", linewidth: "1.5 GHz",
      pulse: "", rep: "",
      line_mode: "single",
    },
    onChange(comp, key) {
      if (key !== "medium") return;
      const m = MEDIA[comp.medium];
      if (!m) return;
      comp.wavelength = m.wavelength;
      comp.power = m.power;
      comp.mode = m.mode || "TEM00";
      comp.m2 = m.m2 ?? 1;
      comp.pol = m.pol || "h";
      comp.spectrum = m.spectrum || "mono";
      comp.linewidth = m.linewidth || "";
      comp.pulse = m.pulse || "";
      comp.rep = m.rep || "";
      comp.name = m.name;
    },
    describe(c) {
      const m = MEDIA[c.medium] || { name: "Custom" };
      const beams = c.line_mode === "triple" ? " · 3 parallel beams" : "";
      const pulse = c.pulse ? ` · ${c.pulse}${c.rep ? ` @ ${c.rep}` : ""}` : "";
      return `<b>${m.name}</b> · ${fmt(c.wavelength, 1)} nm · ${fmt(c.power, 3)} mW · ${c.mode} · M² ${fmt(c.m2, 1)}${pulse} · ${c.spectrum === "broadband" ? "broadband" : c.pol.toUpperCase() + " polarization"}${beams}`;
    },
  },
  gain: {
    name: "Gain medium rod", short: "Gain rod", cat: "sources", family: "gain",
    icon: "▮", color: "#ff7d9c", half: 0.1, height: 0.42, defaultRot: 90,
    keywords: "gain rod amplifier medium ndyag hene ti sapphire",
    description: "A pumped gain rod. Each pass multiplies the signal when the wavelength matches the medium.",
    fields: GAIN_FIELDS,
    defaults: { medium: "ndyag", gain: 1.6, length: 0.9, pump: 10 },
    describe(c) {
      const m = MEDIA[c.medium] || { name: "Custom" };
      return `<b>${m.name}</b> rod · ${fmt(c.length, 2)} units · single-pass gain ${fmt(c.gain, 2)}× · pump ${fmt(c.pump, 1)} W`;
    },
  },

  // ======================= MIRRORS =======================
  mirror: {
    name: "Mirror", short: "Mirror", cat: "mirrors", family: "mirror",
    icon: "◐", color: "#9fe8ff", half: 0.28, height: 0.62, defaultRot: 45,
    keywords: "fold steering silver protected aluminium reflective optic",
    description: "A broadband mirror. Reflectance, curvature and a one-way input-coupler mode are editable; R = 0 is flat, and non-reflected power is transmitted.",
    fields: MIRROR_FIELDS,
    defaults: { refl: 0.995, roc: 0, diameter: 0.56, asym: false, pass_from: -1, t_pass: 0.98 },
    describe(c) {
      const oneWay = c.asym
        ? ` · one-way: light travelling ${Number(c.pass_from) >= 0 ? "along" : "against"} the normal passes ${pct(c.t_pass ?? 0.98)}`
        : "";
      return `Reflectance <b>${pct(c.refl)}</b> · ${Math.abs(c.roc) < 0.02 ? "flat" : `R = ${fmt(c.roc, 2)} m (f = ${fmt(c.roc / 2, 2)} m)`} · aperture ${fmt(c.diameter, 2)}${oneWay}`;
    },
  },
  dichroic: {
    name: "Dichroic optic", short: "Dichroic", cat: "mirrors", family: "dichroic",
    icon: "◑", color: "#ffb347", half: 0.28, height: 0.62, defaultRot: 45,
    keywords: "dichroic filter hot mirror cold mirror longpass shortpass notch wavelength",
    description: "A wavelength-selective mirror. Short wavelengths reflect or transmit depending on the edge type.",
    fields: DICHROIC_FIELDS,
    defaults: { edge: "longpass", cutoff: 600, width: 40, refl: 0.98 },
    describe(c) {
      if (c.edge === "notch") return `Notch at <b>${fmt(c.cutoff, 0)} nm</b> · width ${fmt(c.width, 0)} nm · R ${pct(c.refl)}`;
      return `${c.edge === "longpass" ? "Long-pass" : "Short-pass"} edge at <b>${fmt(c.cutoff, 0)} nm</b> · in-band R ${pct(c.refl)}`;
    },
  },
  retro: {
    name: "Retroreflector", short: "Retro", cat: "mirrors", family: "retro",
    icon: "◈", color: "#9fe8ff", half: 0.22, height: 0.62, defaultRot: -90,
    keywords: "corner cube hollow retro return beam parallel",
    description: "Returns an incident ray parallel to itself. Used for alignment and double-pass benches.",
    fields: [],
    defaults: {},
    describe() { return "Corner-cube retroreflector · returns the ray parallel to itself."; },
  },
  dump: {
    name: "Beam dump", short: "Beam dump", cat: "mirrors", family: "dump",
    icon: "⬛", color: "#6b7788", half: 0.24, height: 0.48, defaultRot: -90,
    keywords: "dump absorber block beam stop power sink",
    description: "Absorbs the beam safely. The ray ends here and its power leaves the optical train.",
    fields: DUMP_FIELDS,
    defaults: { aperture: 30 },
    describe(c) { return `Absorbs up to <b>${fmt(c.aperture, 0)} mm</b> aperture. Ray terminates here.`; },
  },

  // ======================= SPLITTERS =======================
  beamsplitter: {
    name: "Beam splitter", short: "Beam splitter", cat: "splitters", family: "beamsplitter",
    icon: "◫", color: "#46e0ff", half: 0.2, height: 0.52, defaultRot: 45,
    keywords: "splitter nonpolarizing cube plate ratio reflect transmit",
    description: "Splits power between a transmitted and a reflected ray. Used for interferometers and pick-offs.",
    fields: BEAMSPLITTER_FIELDS,
    defaults: { ratio: 0.5 },
    describe(c) { return `R = <b>${pct(c.ratio)}</b> reflected · ${pct(1 - c.ratio)} transmitted.`; },
  },
  pbs: {
    name: "Polarizing splitter", short: "Polarizing BS", cat: "splitters", family: "pbs",
    icon: "◨", color: "#c9b8ff", half: 0.2, height: 0.52, defaultRot: 45,
    keywords: "pbs polarizing cube s p polarization splitter",
    description: "Sends p-polarization straight through and reflects s-polarization. A Jones-calculus component.",
    fields: PBS_FIELDS,
    defaults: { trans: 0.98, extinction: 1000 },
    describe(c) { return `p transmitted (${pct(c.trans)}) · s reflected · extinction ${fmt(c.extinction, 0)}:1.`; },
  },
  etalon: {
    name: "Etalon", short: "Etalon", cat: "splitters", family: "etalon",
    icon: "▥", color: "#46e0ff", half: 0.24, height: 0.52, defaultRot: -90,
    keywords: "etalon fabry perot interferometer fringes fsr finesse",
    description: "Two parallel high-reflectance surfaces. Produces periodic transmission and a tunable optical delay.",
    fields: ETALON_FIELDS,
    defaults: { refl: 0.9, thickness: 5, n: 1.5 },
    describe(c) {
      const fsr = 299792458 / (2 * (c.thickness * 1e-3) * c.n) / 1e9;
      return `R = <b>${pct(c.refl)}</b> · ${fmt(c.thickness, 2)} mm · FSR ≈ ${fmt(fsr, 2)} GHz.`;
    },
  },
  grating: {
    name: "Reflection grating", short: "Reflection grating", cat: "splitters", family: "grating",
    icon: "≡", color: "#5de7c7", half: 0.28, height: 0.55, defaultRot: -90,
    keywords: "grating diffraction lines mm spectrometer monochromator",
    description: "Diffracts the beam into ±m orders. The angle follows mλ = d(sin θm − sin θi).",
    fields: GRATING_FIELDS,
    rebuildOn: ["kind", "lines"],
    defaults: { lines: 600, kind: "reflection", orders: 1, efficiency: 0.6 },
    describe(c) {
      const d = 1e6 / Math.max(1, c.lines);
      return `${fmt(c.lines, 0)} lines/mm · d = ${fmt(d, 2)} nm · ±${c.orders} orders · first-order η ${pct(c.efficiency)}.`;
    },
  },
  grating_t: {
    name: "Transmission grating", short: "Transmission grating", cat: "splitters", family: "grating",
    icon: "≡", color: "#5de7c7", half: 0.28, height: 0.55, defaultRot: -90,
    keywords: "grating transmission diffraction lines spectrometer",
    description: "A transmission diffraction grating. Orders emerge on the far side of the plate.",
    fields: GRATING_FIELDS,
    rebuildOn: ["kind", "lines"],
    defaults: { lines: 1200, kind: "transmission", orders: 1, efficiency: 0.65 },
    describe(c) {
      const d = 1e6 / Math.max(1, c.lines);
      return `Transmission · ${fmt(c.lines, 0)} lines/mm · d = ${fmt(d, 2)} nm · ±${c.orders} orders.`;
    },
  },

  // ======================= LENSES =======================
  lens: {
    name: "Lens", short: "Lens", cat: "lenses", family: "lens",
    icon: "◯", color: "#8fd8ff", half: 0.28, height: 0.58, defaultRot: -90,
    keywords: "lens focus focal length plano convex imaging",
    description: "Thin lens. Applies the ray transfer u′ = u − h/f, so parallel rays meet at the focal plane.",
    fields: LENS_FIELDS,
    defaults: { f: 1.6, diameter: 0.56 },
    describe(c) { return `f = <b>${fmt(c.f, 2)}</b> · aperture ${fmt(c.diameter, 2)} · power ${fmt(1 / c.f, 2)} dioptres (bench units).`; },
  },

  // ======================= POLARIZATION =======================
  polarizer: {
    name: "Polarizer", short: "Polarizer", cat: "polarization", family: "polarizer",
    icon: "▥", color: "#c9b8ff", half: 0.28, height: 0.52, defaultRot: -90,
    keywords: "polarizer analyzer glan calcite wire grid extinction",
    description: "Projects the Jones vector onto its transmission axis. Rotate the analyzer to see Malus' law.",
    fields: POLARIZER_FIELDS,
    defaults: { axis: 0, trans: 0.95, extinction: 1000 },
    describe(c) { return `Axis <b>${fmt(c.axis, 0)}°</b> · T ${pct(c.trans)} · extinction ${fmt(c.extinction, 0)}:1.`; },
  },
  waveplate: {
    name: "Variable waveplate", short: "Variable λ plate", cat: "polarization", family: "waveplate",
    icon: "◍", color: "#c9b8ff", half: 0.28, height: 0.52, defaultRot: -90,
    keywords: "waveplate retarder half quarter eighth birefringent polarization jones",
    description: "Retards one polarization component by δ. λ/8, λ/4, λ/2 or any custom retardance.",
    fields: WAVEPLATE_FIELDS,
    rebuildOn: ["plate"],
    defaults: { plate: "custom", delta: 90, fast_axis: 0, design_wl: 632.8 },
    onChange(comp, key) {
      if (key === "plate" && PLATE_DELTA[comp.plate] !== undefined) comp.delta = PLATE_DELTA[comp.plate];
    },
    describe(c) {
      const label = c.plate === "custom" ? `δ = ${fmt(c.delta, 0)}°` : `${c.plate.replace("_", " ")} · δ = ${fmt(c.delta, 0)}°`;
      return `<b>${label}</b> · fast axis ${fmt(c.fast_axis, 0)}° · design λ ${fmt(c.design_wl, 0)} nm.`;
    },
  },
  isolator: {
    name: "Faraday isolator", short: "Faraday isolator", cat: "polarization", family: "isolator",
    icon: "⇥", color: "#c9b8ff", half: 0.22, height: 0.5, defaultRot: -90,
    keywords: "faraday isolator optical diode one way protection",
    description: "Passes one direction and blocks the return beam. Protects a laser from back-reflections.",
    fields: ISOLATOR_FIELDS,
    defaults: { isolation: 35, trans: 0.95, direction: -1 },
    describe(c) { return `Forward T <b>${pct(c.trans)}</b> · isolation ${fmt(c.isolation, 0)} dB · ${c.direction === -1 ? "−normal" : "+normal"} pass.`; },
  },

  // ======================= PRISMS =======================
  prism: {
    name: "Custom prism", short: "Custom prism", cat: "prisms", family: "prism",
    icon: "△", color: "#9fe8ff", half: 0.42, height: 0.75, defaultRot: 0,
    keywords: "prism dispersion snell cauchy equilateral right angle wedge glass",
    description: "A real refracting prism. Choose shape, apex angle and glass; dispersion follows Cauchy n(λ).",
    fields: PRISM_FIELDS,
    rebuildOn: ["shape", "apex", "material", "size"],
    defaults: { shape: "triangle", apex: 60, material: "bk7", size: 1.0 },
    describe(c) {
      const n = cauchy(c.material, 589);
      return `${MATERIALS[c.material]?.name || c.material} · ${c.shape} · apex <b>${fmt(c.apex, 1)}°</b> · n(589) = ${n.toFixed(4)}.`;
    },
  },

  // ======================= CRYSTALS =======================
  crystal: {
    name: "Custom crystal", short: "Custom crystal", cat: "crystals", family: "crystal",
    icon: "▬", color: "#5de7c7", half: 0.28, height: 0.5, defaultRot: -90,
    keywords: "crystal laser gain nonlinear shg thg sfg dfg opo bbo kdp ktp lbo ppln linbo3 eo ao birefringent",
    description: "One physical crystal with a selectable role. Laser gain, χ⁽²⁾ conversion, electro-optic, acousto-optic or birefringent.",
    fields: CRYSTAL_FIELDS,
    rebuildOn: ["role", "material"],
    defaults: {
      role: "nonlinear", material: "bbo", length: 10, aperture: 10,
      gain: 2, pump: 10, process: "shg", phaseMatch: "Type I", auto_tune: true,
      pm_angle: 22.8, temperature: 25, period: 6.5, seed_wl: 1550, ncl_angle: 0,
      voltage: 0, vpi: 3000, rf_freq: 80, rf_power: 10, deflection: 10, walkoff: 5,
    },
    onChange(comp, key) {
      const mat = CRYSTALS[comp.material];
      const nlo = NLO[comp.material];
      // Moving the angle, poling-period or temperature slider means the user
      // is now tuning the mount by hand, so stop auto-tracking the pump.
      if (key === "pm_angle" || key === "period" || key === "temperature") comp.auto_tune = false;
      if (key === "auto_tune" && comp.auto_tune !== false && nlo) {
        // Re-acquire the ideal angle / period and thermal set point.
        comp.pm_angle = Number(idealPMAngle(comp.material, 1064, comp.phaseMatch || "Type I").toFixed(2));
        comp.period = Number(idealQPMPeriod(comp.material, 1064).toFixed(2));
        comp.temperature = 25;
      }
      if (key === "material" && mat) {
        comp.role = mat.role === "laser" && mat.emission ? "laser" : mat.role;
        comp.name = mat.name;
        comp.auto_tune = true;
        if (mat.role === "laser") comp.gain = mat.gain || 2;
        if (mat.role === "eo") comp.vpi = mat.vpi || 3000;
        if (mat.role === "nonlinear") {
          comp.phaseMatch = nlo?.qpm ? "QPM" : (comp.phaseMatch === "QPM" ? "Type I" : comp.phaseMatch || "Type I");
        }
      }
      if (key === "role") {
        comp.name = mat ? mat.name : "Crystal";
      }
      // Keep the crystal on its measured phase-matching angle / poling period
      // immediately when the material or matching scheme changes. Without this
      // a newly selected BiBO crystal sits kilometres away from its 11.1° peak.
      if ((key === "material" || key === "phaseMatch") && nlo) {
        comp.pm_angle = Number(idealPMAngle(comp.material, 1064, comp.phaseMatch || "Type I").toFixed(2));
        comp.period = Number(idealQPMPeriod(comp.material, 1064).toFixed(2));
        comp.temperature = 25;
      }
    },
    describe(c) {
      const m = CRYSTALS[c.material] || { name: "Crystal" };
      if ((c.role || "laser") === "nonlinear") {
        const nlo = NLO[c.material];
        const q = c.phaseMatch === "QPM" || c.phaseMatch === "Quasi-phase-matched";
        const auto = c.auto_tune !== false;
        const tuning = q
          ? `Λ = ${fmt(c.period, 2)} µm (design ${fmt(idealQPMPeriod(c.material, 1064), 2)} µm at 1064 nm)`
          : `θ = ${fmt(c.pm_angle, 2)}°${Number(c.pm_angle) > 90 ? ` (≡ ${fmt(180 - Number(c.pm_angle), 2)}° to axis)` : ""} (θ_pm ${fmt(nlo ? idealPMAngle(c.material, 1064, c.phaseMatch || "Type I") : 0, 2)}° at 1064 nm)`;
        const mode = auto
          ? `<span class="tone-auto">auto-tracking pump λ</span>`
          : "manual tuning";
        const ncl = Number(c.ncl_angle) > 0 ? ` · NCL α = ${fmt(c.ncl_angle, 1)}°` : "";
        return `<b>${m.name}</b> · ${String(c.process || "shg").toUpperCase()} · ${c.phaseMatch} · L = ${fmt(c.length, 1)} mm · ${tuning} · ${fmt(c.temperature, 1)} °C · ${mode}${ncl}${nlo ? ` · d_eff ${fmt(nlo.deff, 1)} pm/V` : ""}.`;
      }
      if (c.role === "laser") return `<b>${m.name}</b> gain crystal · emission ${fmt(m.emission || 0, 1)} nm · gain ${fmt(c.gain, 2)} /cm · L = ${fmt(c.length, 1)} mm.`;
      if (c.role === "eo") return `<b>${m.name}</b> Pockels cell · V = ${fmt(c.voltage, 0)} V / Vπ ${fmt(c.vpi, 0)} V · δ = ${fmt((c.voltage / Math.max(1, c.vpi)) * 360, 0)}°.`;
      if (c.role === "ao") return `<b>${m.name}</b> AOM · ${fmt(c.rf_freq, 0)} MHz · RF ${fmt(c.rf_power, 1)} W · deflection ${fmt(c.deflection, 1)} mrad.`;
      return `<b>${m.name}</b> birefringent optic · walk-off ${fmt(c.walkoff, 1)} mrad · L = ${fmt(c.length, 1)} mm.`;
    },
  },

  // ======================= DETECTORS =======================
  screen: {
    name: "Screen", short: "Screen", cat: "detectors", family: "screen",
    icon: "▭", color: "#e6eefb", half: 0.5, height: 0.7, defaultRot: -90,
    keywords: "screen card beam profile spot align ir card",
    description: "A fluorescent / white card. Shows the transverse beam position and colour at the plane.",
    fields: [
      { type: "range", key: "w", label: "Width", min: 0.3, max: 2.2, step: 0.05, digits: 2 },
    ],
    rebuildOn: ["w"],
    defaults: { w: 1.0 },
    describe(c) { return `Screen width <b>${fmt(c.w, 2)}</b> · records each ray's transverse position and wavelength.`; },
  },
  detector: {
    name: "Detector", short: "Detector", cat: "detectors", family: "detector",
    icon: "◉", color: "#54ff9a", half: 0.16, height: 0.5, defaultRot: -90,
    keywords: "detector photodiode power meter sensor readout",
    description: "A power meter / photodiode. Sums the power of every ray that lands on its active area.",
    fields: [],
    defaults: {},
    describe() { return "Photodiode power meter · sums all incident ray power and displays it live."; },
  },

  // ======================= UTILITY OPTICS =======================
  filter: {
    name: "Optical filter", short: "Filter", cat: "utility", family: "filter",
    icon: "▦", color: "#5de7c7", half: 0.28, height: 0.52, defaultRot: -90,
    keywords: "filter longpass shortpass bandpass notch neutral density od",
    description: "Wavelength filter. Blocks or attenuates according to edge, band or optical density.",
    fields: FILTER_FIELDS,
    rebuildOn: ["kind", "cutoff"],
    defaults: { kind: "longpass", cutoff: 600, width: 40, od: 3, trans: 0.95 },
    describe(c) {
      if (c.kind === "nd") return `Neutral density · OD ${fmt(c.od, 1)} · T ${pct(Math.pow(10, -c.od))}.`;
      return `${c.kind} · ${fmt(c.cutoff, 0)} nm${c.width ? ` ± ${fmt(c.width / 2, 0)} nm` : ""} · OD ${fmt(c.od, 1)}.`;
    },
  },
  iris: {
    name: "Iris diaphragm", short: "Iris", cat: "utility", family: "iris",
    icon: "◎", color: "#8fa2b8", half: 0.22, height: 0.5, defaultRot: -90,
    keywords: "iris aperture stop spatial filter clip beam",
    description: "A variable aperture. Rays outside the opening are stopped at the plane.",
    fields: IRIS_FIELDS,
    defaults: { aperture: 10 },
    describe(c) { return `Clear aperture <b>${fmt(c.aperture, 1)} mm</b> · rays outside are clipped.`; },
  },

  // ======================= ELECTRONICS =======================
  psu: {
    name: "DC power supply", short: "DC supply", cat: "electronics", family: "psu",
    icon: "▣", color: "#ffb347", half: 0.3, height: 0.5, defaultRot: 0,
    keywords: "power supply psu dc driver flashlamp hv rf tec qswitch oven voltage current",
    description: "Bench electronics. Records voltage, current and ripple; not in the optical path.",
    fields: PSU_FIELDS,
    rebuildOn: ["kind", "voltage", "current"],
    defaults: { kind: "dc", voltage: 12, current: 5, ripple: 0.1 },
    describe(c) {
      return `${c.kind.toUpperCase()} supply · <b>${fmt(c.voltage, 0)} V</b> / ${fmt(c.current, 1)} A · ${fmt(c.voltage * c.current, 0)} W · ripple ${fmt(c.ripple, 2)}%.`;
    },
  },
  chiller: {
    name: "Water chiller", short: "Chiller", cat: "electronics", family: "chiller",
    icon: "❄", color: "#46e0ff", half: 0.3, height: 0.5, defaultRot: 0,
    keywords: "chiller cooling water temperature tec thermal management",
    description: "Cooling loop for the laser head or crystal oven. Thermal bookkeeping only.",
    fields: CHILLER_FIELDS,
    rebuildOn: ["setpoint"],
    defaults: { setpoint: 20, capacity: 500 },
    describe(c) { return `Coolant set point <b>${fmt(c.setpoint, 1)} °C</b> · capacity ${fmt(c.capacity, 0)} W.`; },
  },
};

export function makeComponent(type, x, z, overrides = {}) {
  const meta = TYPES[type] || TYPES.mirror;
  const comp = {
    id: makeId(type),
    type,
    name: meta.name,
    x, z,
    rot: meta.defaultRot ?? 0,
  };
  Object.assign(comp, meta.defaults || {});
  Object.assign(comp, overrides);
  return comp;
}
