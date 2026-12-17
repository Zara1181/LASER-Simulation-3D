// ============================================================
//  catalog/presets.js — named catalogue entries & templates
// ============================================================
import { TYPES, makeComponent } from "./types.js";
import { MEDIA } from "./media.js";
import { CRYSTALS, NLO, idealPMAngle, idealQPMPeriod } from "./crystals.js";

function preset(key, baseKey, opts = {}) {
  const b = TYPES[baseKey];
  if (!b) return;
  TYPES[key] = {
    ...b,
    name: opts.name || b.name,
    short: opts.short || opts.name || b.short,
    defaults: { ...b.defaults, ...(opts.defaults || {}) },
    keywords: `${b.keywords || ""} ${opts.keywords || ""}`.trim(),
    description: opts.description || b.description,
  };
}

// ---------------- laser presets ----------------
const LASER_PRESETS = [
  ["laser_hene", "hene", "He–Ne laser", "He–Ne"],
  ["laser_hecd", "hecd", "He–Cd laser", "He–Cd"],
  ["laser_arion", "arion", "Ar⁺ ion laser", "Ar⁺"],
  ["laser_krypton", "krypton", "Kr⁺ ion laser", "Kr⁺"],
  ["laser_co2", "co2", "CO₂ laser", "CO₂"],
  ["laser_excimer", "excimer_arf", "Excimer laser", "Excimer"],
  ["laser_ndyag", "ndyag", "Nd:YAG laser", "Nd:YAG"],
  ["laser_ndyvo4", "ndyvo4", "Nd:YVO₄ laser", "Nd:YVO₄"],
  ["laser_ti_sapph", "ti_sapph", "Ti:Sapphire laser", "Ti:Sapphire"],
  ["laser_ybyag", "ybyag", "Yb:YAG laser", "Yb:YAG"],
  ["laser_er_glass", "er_glass", "Er:glass laser", "Er:glass"],
  ["laser_ruby", "ruby", "Ruby laser", "Ruby"],
  ["laser_diode", "diode_450", "Diode laser", "Diode"],
  ["laser_diode_ir", "diode_808", "Pump diode", "Pump diode"],
  ["laser_fiber", "fiber_1064", "Fibre laser", "Fibre"],
  ["laser_dye", "dye", "Dye laser", "Dye"],
  ["laser_supercontinuum", "supercontinuum", "Supercontinuum source", "Supercontinuum"],
  ["laser_white", "white_light", "White-light source", "White light"],
];

for (const [key, medium, name, short] of LASER_PRESETS) {
  const m = MEDIA[medium];
  preset(key, "laser", {
    name, short,
    keywords: m?.keywords || "",
    defaults: {
      medium,
      wavelength: m?.wavelength ?? 632.8,
      power: m?.power ?? 1,
      mode: m?.mode ?? "TEM00",
      m2: m?.m2 ?? 1,
      pol: m?.pol ?? "h",
      spectrum: m?.spectrum ?? "mono",
      linewidth: m?.linewidth ?? "",
    },
  });
}

// ---------------- mirror / splitter presets ----------------
preset("mirror_hr", "mirror", {
  name: "HR cavity optic", short: "HR cavity optic",
  keywords: "high reflector cavity end mirror input coupler one-way",
  defaults: { refl: 0.999, roc: 0.5, diameter: 0.5, asym: true, pass_from: -1, t_pass: 0.98 },
  description: "High reflector for a linear resonator. Its input face passes the pump/source beam, while the coated face reflects the circulating cavity beam — light goes in one way, not the other.",
});
preset("mirror_oc", "mirror", {
  name: "Output coupler", short: "Output coupler",
  keywords: "output coupler cavity transmission",
  defaults: { refl: 0.95, roc: 0.5, diameter: 0.5, asym: false, t_pass: 0.05 },
  description: "Partially transmitting cavity mirror. Reflects R and transmits 1 − R, so the resonant field leaves the cavity and reaches the detector.",
});
preset("mirror_curved", "mirror", {
  name: "Curved optic", short: "Curved optic",
  keywords: "curved concave focusing mirror roc",
  defaults: { refl: 0.99, roc: 0.3, diameter: 0.5 },
});

// ---------------- waveplate presets ----------------
preset("waveplate_half", "waveplate", {
  name: "Half-wave plate", short: "λ/2 plate",
  keywords: "half wave plate rotate polarization 180",
  defaults: { plate: "half", delta: 180, fast_axis: 0, design_wl: 632.8 },
});
preset("waveplate_quarter", "waveplate", {
  name: "Quarter-wave plate", short: "λ/4 plate",
  keywords: "quarter wave plate circular polarization 90",
  defaults: { plate: "quarter", delta: 90, fast_axis: 0, design_wl: 632.8 },
});
preset("waveplate_eighth", "waveplate", {
  name: "Eighth-wave plate", short: "λ/8 plate",
  keywords: "eighth wave plate 45 retardance",
  defaults: { plate: "eighth", delta: 45, fast_axis: 0, design_wl: 632.8 },
});

// ---------------- prism presets ----------------
const PRISM_PRESETS = [
  ["prism_bk7", "BK7 60° prism", "BK7 60°", "bk7", 60, "triangle"],
  ["prism_f2", "F2 60° prism", "F2 60°", "f2", 60, "triangle"],
  ["prism_sf11", "SF11 60° prism", "SF11 60°", "sf11", 60, "triangle"],
  ["prism_diamond", "Diamond prism", "Diamond", "diamond", 60, "triangle"],
  ["prism_water", "Water prism", "Water", "water", 60, "triangle"],
  ["prism_fused", "Fused-silica prism", "Fused silica", "fused", 60, "triangle"],
  ["prism_caf2", "CaF₂ prism", "CaF₂", "caf2", 60, "triangle"],
  ["prism_sapphire", "Sapphire prism", "Sapphire", "sapphire", 60, "triangle"],
  ["prism_right", "Right-angle prism", "Right-angle", "bk7", 90, "right"],
  ["prism_wedge", "Thin wedge", "Wedge", "bk7", 8, "wedge"],
];
for (const [key, name, short, material, apex, shape] of PRISM_PRESETS) {
  preset(key, "prism", {
    name, short, defaults: { material, apex, shape, size: 1.0 },
  });
}

// ---------------- crystal presets ----------------
const CRYSTAL_PRESETS = [
  ["crystal_ndyag", "ndyag", "Nd:YAG crystal", "Nd:YAG"],
  ["crystal_ndyvo4", "ndyvo4", "Nd:YVO₄ crystal", "Nd:YVO₄"],
  ["crystal_ybyag", "ybyag", "Yb:YAG crystal", "Yb:YAG"],
  ["crystal_ti_sapph", "ti_sapph", "Ti:Sapphire crystal", "Ti:Sapphire"],
  ["crystal_ruby", "ruby", "Ruby crystal", "Ruby"],
  ["crystal_er_glass", "er_glass", "Er:glass crystal", "Er:glass"],
  ["crystal_bbo", "bbo", "BBO crystal", "BBO"],
  ["crystal_kdp", "kdp", "KDP crystal", "KDP"],
  ["crystal_ktp", "ktp", "KTP crystal", "KTP"],
  ["crystal_lbo", "lbo", "LBO crystal", "LBO"],
  ["crystal_linbo3", "linbo3", "LiNbO₃ crystal", "LiNbO₃"],
  ["crystal_ppln", "ppln", "PPLN crystal", "PPLN"],
  ["crystal_bibo", "bibo", "BIBO crystal", "BIBO"],
  ["crystal_clbo", "clbo", "CLBO crystal", "CLBO"],
  ["crystal_aggase2", "aggase2", "AgGaSe₂ crystal", "AgGaSe₂"],
  ["crystal_zngep2", "zngep2", "ZnGeP₂ crystal", "ZnGeP₂"],
  ["crystal_gase", "gase", "GaSe crystal", "GaSe"],
  ["crystal_calcite", "calcite", "Calcite crystal", "Calcite"],
  ["crystal_quartz", "quartz", "Quartz crystal", "Quartz"],
  ["crystal_mgf2", "mgf2", "MgF₂ crystal", "MgF₂"],
  ["crystal_teo2", "teo2", "TeO₂ AOM crystal", "TeO₂ AOM"],
  ["crystal_kdp_eo", "kdp_eo", "KD*P Pockels cell", "KD*P EOM"],
];
for (const [key, material, name, short] of CRYSTAL_PRESETS) {
  const c = CRYSTALS[material];
  const defaults = {
    role: c.role,
    material,
    length: c.role === "nonlinear" ? 10 : c.role === "laser" ? 5 : 20,
    aperture: 10,
    gain: c.gain || 2,
    pump: 10,
    process: "shg",
    phaseMatch: NLO[material]?.qpm ? "QPM" : "Type I",
    auto_tune: true,
    pm_angle: Number(idealPMAngle(material, 1064, "Type I").toFixed(2)),
    temperature: 25,
    ncl_angle: 0,
    period: Number(idealQPMPeriod(material, 1064).toFixed(2)),
    seed_wl: 1550,
    voltage: 0,
    vpi: c.vpi || 3000,
    rf_freq: 80,
    rf_power: 10,
    deflection: 10,
    walkoff: 5,
  };
  preset(key, "crystal", { name, short, defaults, keywords: c.keywords || "" });
}

// ---------------- filter presets ----------------
preset("filter_longpass", "filter", {
  name: "Long-pass filter", short: "Long-pass",
  defaults: { kind: "longpass", cutoff: 600, od: 3, trans: 0.95 },
});
preset("filter_shortpass", "filter", {
  name: "Short-pass filter", short: "Short-pass",
  defaults: { kind: "shortpass", cutoff: 600, od: 3, trans: 0.95 },
});
preset("filter_bandpass", "filter", {
  name: "Band-pass filter", short: "Band-pass",
  defaults: { kind: "bandpass", cutoff: 532, width: 10, od: 4, trans: 0.9 },
});
preset("filter_nd", "filter", {
  name: "Neutral-density filter", short: "ND filter",
  defaults: { kind: "nd", cutoff: 550, width: 40, od: 2, trans: 0.95 },
});

// ---------------- power-supply presets ----------------
const PSU_PRESETS = [
  ["psu_diode", "diode", "Laser-diode driver", "Diode driver", 12],
  ["psu_flash", "flash", "Flashlamp driver", "Flashlamp driver", 1200],
  ["psu_hv", "hv", "HV capacitor charger", "HV charger", 2500],
  ["psu_rf", "rf", "RF driver", "RF driver", 100],
  ["psu_tec", "tec", "TEC controller", "TEC controller", 24],
  ["psu_qs", "qs", "Q-switch driver", "Q-switch driver", 500],
  ["psu_oven", "oven", "Crystal oven controller", "Oven controller", 48],
];
for (const [key, kind, name, short, voltage] of PSU_PRESETS) {
  preset(key, "psu", {
    name, short,
    defaults: { kind, voltage, current: kind === "flash" ? 50 : kind === "hv" ? 2 : 10, ripple: 0.1 },
  });
}

// ---------------- starter templates ----------------
export const BENCH_TEMPLATES = {
  free: {
    name: "Free bench",
    description: "A laser and a screen. Add anything you like.",
    components: [
      makeComponent("laser", -3.8, 0, { rot: 90 }),
      makeComponent("screen", 3.2, 0, { rot: -90 }),
    ],
  },
  corner: {
    name: "Corner fold",
    description: "One 45° mirror sends the beam across the table.",
    components: [
      makeComponent("laser", -3.8, 0, { rot: 90 }),
      makeComponent("mirror", 0, 0, { rot: 45 }),
      makeComponent("screen", 0, -2.6, { rot: 0 }),
    ],
  },
  michelson: {
    name: "Interferometer",
    description: "Split, delay, recombine. A miniature Michelson.",
    components: [
      makeComponent("laser", -3.8, 0, { rot: 90 }),
      makeComponent("beamsplitter", 0, 0, { rot: -45 }),
      makeComponent("mirror", 2.4, 0, { rot: -90 }),
      makeComponent("mirror", 0, 2.4, { rot: 180 }),
      makeComponent("screen", 0, -2.6, { rot: 0 }),
    ],
  },
  focus: {
    name: "Focusing bench",
    description: "A lens converges three parallel rays onto a screen.",
    components: [
      makeComponent("laser", -3.8, 0, { rot: 90, line_mode: "triple" }),
      makeComponent("lens", -1.4, 0, { rot: -90, f: 1.3 }),
      makeComponent("screen", 0.1, 0, { rot: -90 }),
    ],
  },
  cavity: {
    name: "Nd:YAG cavity",
    description: "HR, gain crystal and output coupler in a linear resonator.",
    components: [
      makeComponent("laser_ndyag", -3.8, 0, { rot: 90 }),
      makeComponent("mirror_hr", -2.6, 0, { rot: -90 }),
      makeComponent("crystal_ndyag", -1.3, 0, { rot: -90 }),
      makeComponent("mirror_oc", 1.0, 0, { rot: -90 }),
      makeComponent("detector", 2.4, 0, { rot: -90 }),
    ],
  },
  shg: {
    name: "SHG bench",
    description: "Focus 1064 nm into BBO and detect the green second harmonic.",
    components: [
      makeComponent("laser_ndyag", -3.8, 0, { rot: 90, mode: "Q-switched" }),
      makeComponent("lens", -2.5, 0, { rot: -90, f: 1.4 }),
      makeComponent("crystal_bbo", -1.2, 0, { rot: -90 }),
      makeComponent("filter_shortpass", 0.4, 0, { rot: -90, cutoff: 700, od: 5 }),
      makeComponent("detector", 1.8, 0, { rot: -90 }),
      makeComponent("dump", 3.0, 0.7, { rot: -45 }),
    ],
  },
  polarization: {
    name: "Polarization lab",
    description: "Polarizer, quarter-wave plate and analyzer in series.",
    components: [
      makeComponent("laser_hene", -3.8, 0, { rot: 90 }),
      makeComponent("polarizer", -2.2, 0, { rot: -90, axis: 0 }),
      makeComponent("waveplate_quarter", -0.8, 0, { rot: -90, fast_axis: 45 }),
      makeComponent("polarizer", 0.6, 0, { rot: -90, axis: 90 }),
      makeComponent("detector", 2.2, 0, { rot: -90 }),
    ],
  },
  prism: {
    name: "Prism spectrometer",
    description: "White light dispersed by a BK7 prism onto a tilted screen.",
    components: [
      makeComponent("laser_white", -3.8, 0, { rot: 90 }),
      makeComponent("prism_bk7", -1.2, 0, { rot: 20, size: 1.6 }),
      makeComponent("screen", 1.2, -2.16, { rot: -47.5, w: 1.8 }),
    ],
  },
  grating: {
    name: "Grating spectrometer",
    description: "White light dispersed by a transmission grating into its orders.",
    components: [
      makeComponent("laser_white", -3.8, 0, { rot: 90 }),
      makeComponent("grating_t", -1.2, 0, { rot: -90, lines: 600 }),
      makeComponent("screen", 1.16, -0.83, { rot: -70.7, w: 2.0 }),
    ],
  },
};
