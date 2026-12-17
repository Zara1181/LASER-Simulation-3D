// ============================================================
//  catalog/fields.js — declarative inspector fields
// ============================================================
import { MEDIA_OPTIONS } from "./media.js";
import { CRYSTAL_OPTIONS, MATERIAL_OPTIONS } from "./crystals.js";

export const rng = (key, label, min, max, step, opts = {}) => ({
  type: "range", key, label, min, max, step, ...opts,
});
export const sel = (key, label, options, opts = {}) => ({
  type: "select", key, label,
  options: options.map((o) => (typeof o === "string" ? { value: o, label: o } : o)),
  ...opts,
});
export const chk = (key, label, opts = {}) => ({ type: "check", key, label, ...opts });

const role = (r) => (c) => (c.role || "laser") === r;
const processIn = (...p) => (c) => p.includes(c.process);
const qpm = (c) => (c.role || "laser") === "nonlinear" && c.phaseMatch === "QPM";

export const LASER_FIELDS = [
  sel("medium", "Gain medium", MEDIA_OPTIONS),
  rng("wavelength", "Wavelength λ", 190, 2500, 0.1, { unit: "nm", digits: 1 }),
  rng("power", "Output power", 0.001, 10000, 0.001, { unit: "mW", digits: 3 }),
  sel("mode", "Transverse mode", ["TEM00", "TEM01", "TEM10", "TEM11", "multimode", "single-frequency", "Q-switched", "mode-locked"]),
  rng("m2", "Beam quality M²", 1, 10, 0.1, { digits: 1 }),
  sel("pol", "Polarization", [
    { value: "h", label: "Linear · horizontal" },
    { value: "v", label: "Linear · vertical" },
    { value: "45", label: "Linear · 45°" },
    { value: "circ", label: "Circular" },
  ]),
  rng("diameter", "Beam diameter", 0.1, 10, 0.1, { unit: "mm", digits: 1 }),
  sel("line_mode", "Beam display", [
    { value: "single", label: "One beam" },
    { value: "triple", label: "Three parallel beams" },
  ], {
    hint: "Display only: draws one central ray or three parallel rays. The total output power is unchanged — each ray carries a third of it in three-beam mode.",
  }),
  sel("spectrum", "Emission", [
    { value: "mono", label: "Monochromatic" },
    { value: "broadband", label: "Broadband / white" },
  ]),
];

export const MIRROR_FIELDS = [
  rng("refl", "Reflectance", 0.5, 1, 0.001, { pct: true, digits: 1 }),
  rng("roc", "Radius of curvature", -10, 10, 0.05, { unit: "m", digits: 2, hint: "0 = flat. |R| sets the focusing power f = R/2." }),
  rng("diameter", "Clear aperture", 0.12, 0.9, 0.01, { digits: 2 }),
  chk("asym", "One-way input coupler", { hint: "Transmits the incoming source from one face, but reflects the circulating cavity beam from the coated face." }),
  sel("pass_from", "Light enters travelling", [
    { value: -1, label: "against the normal (−n)" },
    { value: 1, label: "along the normal (+n)" },
  ], { when: (c) => !!c.asym }),
  rng("t_pass", "Pass-face transmission", 0, 1, 0.001, { pct: true, digits: 1, when: (c) => !!c.asym }),
];

export const DICHROIC_FIELDS = [
  sel("edge", "Edge type", [
    { value: "longpass", label: "Long-pass (reflect short λ)" },
    { value: "shortpass", label: "Short-pass (reflect long λ)" },
    { value: "notch", label: "Notch (reflect a band)" },
  ]),
  rng("cutoff", "Cutoff / centre", 300, 2500, 1, { unit: "nm", digits: 0 }),
  rng("width", "Notch width", 5, 400, 1, { unit: "nm", digits: 0, when: (c) => c.edge === "notch" }),
  rng("refl", "In-band reflectance", 0.5, 1, 0.001, { pct: true, digits: 1 }),
];

export const BEAMSPLITTER_FIELDS = [
  rng("ratio", "Reflectivity R", 0.01, 0.99, 0.01, { pct: true, digits: 0 }),
];

export const PBS_FIELDS = [
  rng("trans", "P transmission", 0.5, 1, 0.01, { pct: true, digits: 0 }),
  rng("extinction", "Extinction ratio", 10, 100000, 10, { digits: 0, hint: "s/p leakage; 1000:1 is a good cube." }),
];

export const LENS_FIELDS = [
  rng("f", "Focal length f", 0.25, 6, 0.01, { digits: 2 }),
  rng("diameter", "Clear aperture", 0.1, 0.9, 0.01, { digits: 2 }),
];

export const WAVEPLATE_FIELDS = [
  sel("plate", "Retardance", [
    { value: "eighth", label: "λ/8 · 45°" },
    { value: "quarter", label: "λ/4 · 90°" },
    { value: "three_eighth", label: "3λ/8 · 135°" },
    { value: "half", label: "λ/2 · 180°" },
    { value: "full", label: "λ · 360°" },
    { value: "custom", label: "Custom δ" },
  ]),
  rng("delta", "Retardance δ", 0, 360, 1, { unit: "°", digits: 0, when: (c) => c.plate === "custom" }),
  rng("fast_axis", "Fast axis", 0, 180, 1, { unit: "°", digits: 0 }),
  rng("design_wl", "Design wavelength", 200, 2500, 1, { unit: "nm", digits: 0 }),
];

export const POLARIZER_FIELDS = [
  rng("axis", "Transmission axis", 0, 180, 1, { unit: "°", digits: 0 }),
  rng("trans", "Passband transmission", 0.1, 1, 0.01, { pct: true, digits: 0 }),
  rng("extinction", "Extinction ratio", 10, 100000, 10, { digits: 0 }),
];

export const PRISM_FIELDS = [
  sel("shape", "Prism shape", [
    { value: "triangle", label: "Isosceles" },
    { value: "right", label: "Right-angle" },
    { value: "wedge", label: "Wedge" },
  ]),
  rng("apex", "Apex / wedge angle", 5, 120, 0.5, { unit: "°", digits: 1 }),
  sel("material", "Glass", MATERIAL_OPTIONS),
  rng("size", "Size", 0.3, 1.8, 0.05, { digits: 2 }),
];

export const GRATING_FIELDS = [
  rng("lines", "Groove density", 50, 2400, 10, { unit: "lines/mm", digits: 0 }),
  sel("kind", "Grating type", [
    { value: "reflection", label: "Reflection" },
    { value: "transmission", label: "Transmission" },
  ]),
  rng("orders", "Diffracted orders", 1, 3, 1, { digits: 0, hint: "±m orders are traced on both sides." }),
  rng("efficiency", "First-order efficiency", 0.05, 0.95, 0.01, { pct: true, digits: 0 }),
];

export const ETALON_FIELDS = [
  rng("refl", "Mirror reflectance", 0.3, 0.999, 0.001, { pct: true, digits: 1 }),
  rng("thickness", "Spacer / thickness", 0.1, 50, 0.1, { unit: "mm", digits: 2 }),
  rng("n", "Spacer index", 1, 2.5, 0.01, { digits: 2 }),
];

export const FILTER_FIELDS = [
  sel("kind", "Filter type", [
    { value: "longpass", label: "Long-pass" },
    { value: "shortpass", label: "Short-pass" },
    { value: "bandpass", label: "Band-pass" },
    { value: "notch", label: "Notch" },
    { value: "nd", label: "Neutral density" },
  ]),
  rng("cutoff", "Cutoff / centre", 300, 2500, 1, { unit: "nm", digits: 0, when: (c) => c.kind !== "nd" }),
  rng("width", "Bandwidth", 5, 500, 1, { unit: "nm", digits: 0, when: (c) => c.kind === "bandpass" || c.kind === "notch" }),
  rng("od", "Optical density OD", 0, 6, 0.1, { digits: 1 }),
  rng("trans", "Passband transmission", 0.05, 1, 0.01, { pct: true, digits: 0 }),
];

export const IRIS_FIELDS = [
  rng("aperture", "Aperture", 1, 50, 0.5, { unit: "mm", digits: 1 }),
];

export const ISOLATOR_FIELDS = [
  rng("isolation", "Isolation", 10, 60, 1, { unit: "dB", digits: 0 }),
  rng("trans", "Forward transmission", 0.5, 1, 0.01, { pct: true, digits: 0 }),
  sel("direction", "Forward direction", [
    { value: -1, label: "Along −normal" },
    { value: 1, label: "Along +normal" },
  ]),
];

export const DUMP_FIELDS = [
  rng("aperture", "Acceptance aperture", 5, 60, 0.5, { unit: "mm", digits: 0 }),
];

export const CRYSTAL_FIELDS = [
  sel("role", "Crystal role", [
    { value: "laser", label: "Laser gain" },
    { value: "nonlinear", label: "Nonlinear" },
    { value: "eo", label: "Electro-optic" },
    { value: "ao", label: "Acousto-optic" },
    { value: "birefringent", label: "Birefringent" },
  ]),
  sel("material", "Crystal", CRYSTAL_OPTIONS),
  rng("length", "Length", 0.5, 60, 0.5, { unit: "mm", digits: 1 }),
  rng("aperture", "Clear aperture", 1, 40, 0.5, { unit: "mm", digits: 1 }),
  rng("gain", "Small-signal gain", 0, 10, 0.05, { unit: "/cm", digits: 2, when: role("laser") }),
  rng("pump", "Pump power", 0, 100, 0.1, { unit: "W", digits: 1, when: role("laser") }),
  sel("process", "Nonlinear process", [
    { value: "shg", label: "SHG · 2ω" },
    { value: "thg", label: "THG · 3ω" },
    { value: "sfg", label: "SFG · sum" },
    { value: "dfg", label: "DFG · difference" },
    { value: "opo", label: "OPO · signal + idler" },
    { value: "opa", label: "OPA · parametric gain" },
  ], { when: role("nonlinear") }),
  sel("phaseMatch", "Phase matching", [
    { value: "Type I", label: "Type I" },
    { value: "Type II", label: "Type II" },
    { value: "QPM", label: "Quasi-phase-matched" },
    { value: "Noncritical", label: "Non-critical" },
  ], { when: role("nonlinear") }),
  chk("auto_tune", "Auto phase-match", {
    when: role("nonlinear"),
    hint: "Tracks the incident pump wavelength like a motorised angle / temperature stage. Moving the angle, period or temperature slider switches to manual tuning.",
  }),
  rng("pm_angle", "Phase-matching angle", 0, 180, 0.01, {
    unit: "°", digits: 2, when: role("nonlinear"),
    hint: "0–90° from the optic axis. Angles above 90° are read as the equivalent obtuse cut (162° ≡ 18°), matching how crystals are usually specified.",
  }),
  rng("temperature", "Temperature", -50, 300, 0.5, { unit: "°C", digits: 1, when: role("nonlinear") }),
  rng("ncl_angle", "Noncollinear angle α", 0, 20, 0.1, {
    unit: "°", digits: 1,
    when: (c) => role("nonlinear")(c) && processIn("sfg", "dfg", "opo", "opa")(c),
    hint: "External pump–signal angle. In OPO/OPA the idler leaves on the opposite side so transverse momentum is conserved.",
  }),
  rng("period", "Poling period", 1, 50, 0.01, { unit: "µm", digits: 2, when: qpm }),
  rng("seed_wl", "Seed / signal λ", 300, 5000, 1, { unit: "nm", digits: 0, when: (c) => (c.role || "laser") === "nonlinear" && processIn("sfg", "dfg", "opo", "opa")(c) }),
  rng("voltage", "Applied voltage", 0, 6000, 1, { unit: "V", digits: 0, when: role("eo") }),
  rng("vpi", "Vπ", 50, 8000, 10, { unit: "V", digits: 0, when: role("eo") }),
  rng("rf_freq", "RF frequency", 10, 300, 1, { unit: "MHz", digits: 0, when: role("ao") }),
  rng("rf_power", "RF power", 0.1, 50, 0.1, { unit: "W", digits: 1, when: role("ao") }),
  rng("deflection", "Deflection angle", 0, 50, 0.1, { unit: "mrad", digits: 1, when: role("ao") }),
  rng("walkoff", "Walk-off angle", 0, 50, 0.1, { unit: "mrad", digits: 1, when: role("birefringent") }),
];

export const PSU_FIELDS = [
  sel("kind", "Supply type", [
    { value: "dc", label: "Bench DC supply" },
    { value: "diode", label: "Laser-diode driver" },
    { value: "flash", label: "Flashlamp driver" },
    { value: "hv", label: "HV capacitor charger" },
    { value: "rf", label: "RF driver" },
    { value: "tec", label: "TEC controller" },
    { value: "qs", label: "Q-switch driver" },
    { value: "oven", label: "Oven / crystal controller" },
  ]),
  rng("voltage", "Voltage", 0, 6000, 1, { unit: "V", digits: 0 }),
  rng("current", "Current", 0, 100, 0.1, { unit: "A", digits: 1 }),
  rng("ripple", "Ripple", 0, 5, 0.01, { unit: "%", digits: 2 }),
];

export const CHILLER_FIELDS = [
  rng("setpoint", "Set point", 5, 80, 0.5, { unit: "°C", digits: 1 }),
  rng("capacity", "Cooling capacity", 0, 2000, 10, { unit: "W", digits: 0 }),
];

export const GAIN_FIELDS = [
  sel("medium", "Gain medium", MEDIA_OPTIONS),
  rng("gain", "Single-pass gain", 1.01, 4, 0.01, { digits: 2 }),
  rng("length", "Rod length", 0.3, 1.8, 0.05, { digits: 2 }),
  rng("pump", "Pump power", 0, 100, 0.1, { unit: "W", digits: 1 }),
];
