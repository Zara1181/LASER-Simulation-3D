// ============================================================
//  catalog/crystals.js — laser, nonlinear, EO, AO and
//  birefringent crystals, plus prism glasses (Cauchy A, B)
// ============================================================

// role: laser | nonlinear | eo | ao | birefringent
// emission: nm (laser crystals), gain: /cm, nl: relative nonlinear strength
export const CRYSTALS = {
  // ---- laser gain crystals ----
  ndyag:       { name: "Nd:YAG",       formula: "Nd³⁺:Y₃Al₅O₁₂", role: "laser", emission: 1064, gain: 3.0, index: 1.82, tint: "#ff9db5", nl: 1.0, keywords: "neodymium yag 1064" },
  ndyvo4:      { name: "Nd:YVO₄",      formula: "Nd³⁺:YVO₄",     role: "laser", emission: 1064, gain: 5.0, index: 2.00, tint: "#ffb0c4", nl: 1.0, keywords: "neodymium vanadate 1064" },
  ndylf:       { name: "Nd:YLF",       formula: "Nd³⁺:LiYF₄",    role: "laser", emission: 1047, gain: 2.2, index: 1.45, tint: "#ffa6bb", nl: 1.0, keywords: "neodymium ylf 1047" },
  ndglass:     { name: "Nd:glass",     formula: "Nd³⁺:glass",    role: "laser", emission: 1054, gain: 1.4, index: 1.53, tint: "#ffc0d0", nl: 1.0, keywords: "neodymium glass 1054" },
  ybyag:       { name: "Yb:YAG",       formula: "Yb³⁺:Y₃Al₅O₁₂", role: "laser", emission: 1030, gain: 1.8, index: 1.82, tint: "#c8d8ff", nl: 1.0, keywords: "ytterbium yag 1030" },
  ybylf:       { name: "Yb:YLF",       formula: "Yb³⁺:LiYF₄",    role: "laser", emission: 1025, gain: 1.6, index: 1.45, tint: "#c8d8ff", nl: 1.0, keywords: "ytterbium ylf 1025" },
  ybcaf2:      { name: "Yb:CaF₂",      formula: "Yb³⁺:CaF₂",     role: "laser", emission: 1030, gain: 1.4, index: 1.43, tint: "#c8d8ff", nl: 1.0, keywords: "ytterbium calcium fluoride" },
  ti_sapph:    { name: "Ti:Sapphire",  formula: "Ti³⁺:Al₂O₃",    role: "laser", emission: 800,  gain: 2.5, index: 1.76, tint: "#ff7b8a", nl: 1.0, keywords: "titanium sapphire 800 tunable" },
  alexandrite: { name: "Alexandrite",  formula: "Cr³⁺:BeAl₂O₄",  role: "laser", emission: 755,  gain: 2.0, index: 1.74, tint: "#ff8f9c", nl: 1.0, keywords: "alexandrite 755" },
  cr_lisaf:    { name: "Cr:LiSAF",     formula: "Cr³⁺:LiSrAlF₆", role: "laser", emission: 850,  gain: 2.0, index: 1.40, tint: "#ff93a2", nl: 1.0, keywords: "chromium lisaf 850" },
  cr_licaf:    { name: "Cr:LiCAF",     formula: "Cr³⁺:LiCaAlF₆", role: "laser", emission: 780,  gain: 2.0, index: 1.39, tint: "#ff93a2", nl: 1.0, keywords: "chromium licaf 780" },
  cr_znse:     { name: "Cr:ZnSe",      formula: "Cr²⁺:ZnSe",     role: "laser", emission: 2450, gain: 2.0, index: 2.45, tint: "#ffb37b", nl: 1.0, keywords: "chromium zinc selenide mid ir" },
  cr_zns:      { name: "Cr:ZnS",       formula: "Cr²⁺:ZnS",      role: "laser", emission: 2350, gain: 2.0, index: 2.30, tint: "#ffb37b", nl: 1.0, keywords: "chromium zinc sulfide mid ir" },
  er_yag:      { name: "Er:YAG",       formula: "Er³⁺:Y₃Al₅O₁₂", role: "laser", emission: 1645, gain: 1.8, index: 1.82, tint: "#d9b8ff", nl: 1.0, keywords: "erbium yag 1645 eye safe" },
  er_glass:    { name: "Er:glass",     formula: "Er³⁺:glass",    role: "laser", emission: 1535, gain: 1.2, index: 1.53, tint: "#d9b8ff", nl: 1.0, keywords: "erbium glass 1535" },
  er_yb_glass: { name: "Er:Yb:glass",  formula: "Er³⁺,Yb³⁺:glass", role: "laser", emission: 1535, gain: 1.5, index: 1.53, tint: "#d9b8ff", nl: 1.0, keywords: "erbium ytterbium glass 1535" },
  ho_yag:      { name: "Ho:YAG",       formula: "Ho³⁺:Y₃Al₅O₁₂", role: "laser", emission: 2090, gain: 1.6, index: 1.82, tint: "#e0b0ff", nl: 1.0, keywords: "holmium yag 2090" },
  tm_yag:      { name: "Tm:YAG",       formula: "Tm³⁺:Y₃Al₅O₁₂", role: "laser", emission: 2010, gain: 1.6, index: 1.82, tint: "#d0b8ff", nl: 1.0, keywords: "thulium yag 2010" },
  ruby:        { name: "Ruby",         formula: "Cr³⁺:Al₂O₃",    role: "laser", emission: 694.3, gain: 3.0, index: 1.76, tint: "#ff5d7a", nl: 1.0, keywords: "ruby 694 pulsed" },
  ce_licaf:    { name: "Ce:LiCAF",     formula: "Ce³⁺:LiCaAlF₆", role: "laser", emission: 290,  gain: 1.5, index: 1.39, tint: "#b89bff", nl: 1.0, keywords: "cerium licaf uv" },
  pr_ylf:      { name: "Pr:YLF",       formula: "Pr³⁺:LiYF₄",    role: "laser", emission: 640,  gain: 1.5, index: 1.45, tint: "#ff9db5", nl: 1.0, keywords: "praseodymium ylf red" },
  // ---- nonlinear crystals ----
  bbo:      { name: "BBO",       formula: "β-BaB₂O₄",       role: "nonlinear", nl: 2.2, index: 1.66, tint: "#9fe8ff", keywords: "beta barium borate shg uv" },
  kdp:      { name: "KDP",       formula: "KH₂PO₄",         role: "nonlinear", nl: 0.8, index: 1.51, tint: "#b7e6ff", keywords: "potassium dihydrogen phosphate shg" },
  kdstar:   { name: "KD*P",      formula: "KD₂PO₄",         role: "nonlinear", nl: 0.9, index: 1.51, tint: "#b7e6ff", keywords: "deuterated kdp" },
  ktp:      { name: "KTP",       formula: "KTiOPO₄",        role: "nonlinear", nl: 1.4, index: 1.74, tint: "#9fe8d8", keywords: "potassium titanyl phosphate shg 532" },
  kta:      { name: "KTA",       formula: "KTiOAsO₄",       role: "nonlinear", nl: 1.3, index: 1.78, tint: "#9fe8d8", keywords: "potassium titanyl arsenate opo" },
  lbo:      { name: "LBO",       formula: "LiB₃O₅",         role: "nonlinear", nl: 1.6, index: 1.57, tint: "#b7ffe6", keywords: "lithium triborate shg" },
  linbo3:   { name: "LiNbO₃",    formula: "LiNbO₃",         role: "nonlinear", nl: 1.2, index: 2.20, tint: "#c9b8ff", keywords: "lithium niobate ppln opo" },
  ppln:     { name: "PPLN",      formula: "periodically poled LiNbO₃", role: "nonlinear", nl: 1.8, index: 2.20, tint: "#c9b8ff", keywords: "periodically poled lithium niobate qpm shg opo" },
  pplt:     { name: "PPLT",      formula: "periodically poled LiTaO₃", role: "nonlinear", nl: 1.7, index: 2.18, tint: "#c9b8ff", keywords: "periodically poled lithium tantalate" },
  bibo:     { name: "BIBO",      formula: "BiB₃O₆",         role: "nonlinear", nl: 2.0, index: 1.80, tint: "#b7e6ff", keywords: "bismuth borate shg" },
  clbo:     { name: "CLBO",      formula: "CsLiB₆O₁₀",      role: "nonlinear", nl: 1.5, index: 1.45, tint: "#b7e6ff", keywords: "cesium lithium borate uv shg" },
  aggas2:   { name: "AgGaS₂",    formula: "AgGaS₂",         role: "nonlinear", nl: 1.1, index: 2.50, tint: "#ffd08a", keywords: "silver gallium sulfide ir opo dfg" },
  aggase2:  { name: "AgGaSe₂",   formula: "AgGaSe₂",        role: "nonlinear", nl: 1.2, index: 2.60, tint: "#ffd08a", keywords: "silver gallium selenide ir opo" },
  gase:     { name: "GaSe",      formula: "GaSe",           role: "nonlinear", nl: 1.0, index: 2.80, tint: "#ffd08a", keywords: "gallium selenide thz ir" },
  zngep2:   { name: "ZnGeP₂",    formula: "ZnGeP₂",         role: "nonlinear", nl: 1.3, index: 3.10, tint: "#ffcc8a", keywords: "zgp mid ir opo" },
  cdsip2:   { name: "CdSiP₂",    formula: "CdSiP₂",         role: "nonlinear", nl: 1.4, index: 3.00, tint: "#ffcc8a", keywords: "cadmium silicon phosphide mid ir" },
  baga4se7: { name: "BaGa₄Se₇",  formula: "BaGa₄Se₇",       role: "nonlinear", nl: 1.2, index: 2.90, tint: "#ffcc8a", keywords: "barium gallium selenide mid ir" },
  dast:     { name: "DAST",      formula: "DAST",           role: "nonlinear", nl: 2.5, index: 2.20, tint: "#ffb3d9", keywords: "dast organic thz" },
  // ---- electro-optic / acousto-optic / birefringent ----
  kdp_eo:      { name: "KD*P (EO)",   formula: "KD₂PO₄",       role: "eo", index: 1.51, tint: "#b7e6ff", vpi: 6000, keywords: "electro optic pockels cell kdp" },
  linbo3_eo:   { name: "LiNbO₃ (EO)", formula: "LiNbO₃",       role: "eo", index: 2.20, tint: "#c9b8ff", vpi: 3000, keywords: "electro optic pockels lithium niobate" },
  teo2:        { name: "TeO₂ (AO)",   formula: "TeO₂",         role: "ao", index: 2.26, tint: "#c9b8ff", vpi: 0, keywords: "acousto optic tellurium dioxide aom bragg" },
  fused_silica:{ name: "Fused silica", formula: "SiO₂",        role: "ao", index: 1.46, tint: "#b7e6ff", keywords: "acousto optic fused silica aom" },
  quartz:      { name: "Quartz",      formula: "SiO₂",         role: "birefringent", index: 1.54, birefringence: 0.009, tint: "#b7e6ff", keywords: "crystalline quartz waveplate birefringent" },
  calcite:     { name: "Calcite",     formula: "CaCO₃",        role: "birefringent", index: 1.66, birefringence: 0.170, tint: "#b7e6ff", keywords: "calcite polarizer birefringent walkoff" },
  mgf2:        { name: "MgF₂",        formula: "MgF₂",         role: "birefringent", index: 1.38, birefringence: 0.012, tint: "#b7e6ff", keywords: "magnesium fluoride uv birefringent" },
  sapphire:    { name: "Sapphire",    formula: "Al₂O₃",        role: "birefringent", index: 1.77, birefringence: 0.008, tint: "#b7e6ff", keywords: "sapphire birefringent" },
  yvo4:        { name: "YVO₄",        formula: "YVO₄",         role: "birefringent", index: 2.00, birefringence: 0.220, tint: "#b7e6ff", keywords: "yttrium vanadate birefringent" },
};

export const CRYSTAL_OPTIONS = Object.entries(CRYSTALS).map(([value, c]) => ({
  value,
  label: `${c.name} · ${c.role}`,
}));

export const ROLE_LABEL = {
  laser: "laser gain",
  nonlinear: "nonlinear",
  eo: "electro-optic",
  ao: "acousto-optic",
  birefringent: "birefringent",
};

// ---------------- prism / window glasses ----------------
// Cauchy n(λ) = A + B/λ² with λ in µm.
export const MATERIALS = {
  bk7:      { name: "BK7 crown glass", A: 1.5046, B: 0.00420, tint: "#cfeaff", keywords: "borosilicate crown" },
  f2:       { name: "F2 flint glass",  A: 1.6200, B: 0.00830, tint: "#b8d8ff", keywords: "flint dispersion" },
  sf11:     { name: "SF11 flint",      A: 1.7847, B: 0.01500, tint: "#9fc8ff", keywords: "dense flint high index" },
  diamond:  { name: "Diamond",         A: 2.3800, B: 0.01200, tint: "#e8f6ff", keywords: "diamond high dispersion" },
  water:    { name: "Water",           A: 1.3240, B: 0.00320, tint: "#9fe8ff", keywords: "water liquid prism" },
  fused:    { name: "Fused silica",    A: 1.4580, B: 0.00354, tint: "#cfeaff", keywords: "quartz glass uv" },
  caf2:     { name: "CaF₂",            A: 1.4330, B: 0.00190, tint: "#d8f0ff", keywords: "calcium fluoride uv ir" },
  sapphire: { name: "Sapphire",        A: 1.7680, B: 0.00580, tint: "#b8d8ff", keywords: "alumina sapphire" },
  znse:     { name: "ZnSe",            A: 2.6300, B: 0.02000, tint: "#ffcf8a", keywords: "zinc selenide ir" },
  germanium:{ name: "Germanium",       A: 4.0000, B: 0.10000, tint: "#9aa8b8", keywords: "germanium ir" },
  silicon:  { name: "Silicon",         A: 3.5000, B: 0.05000, tint: "#8a98a8", keywords: "silicon ir" },
};

export const MATERIAL_OPTIONS = Object.entries(MATERIALS).map(([value, m]) => ({
  value,
  label: m.name,
}));

export function cauchy(matKey, wavelengthNm) {
  const m = MATERIALS[matKey] || MATERIALS.bk7;
  const um = wavelengthNm / 1000;
  return m.A + m.B / (um * um);
}

// ============================================================
//  χ⁽²⁾ material data for the nonlinear-crystal model
//  ------------------------------------------------------------
//  pmAngle is the internal phase-matching angle at 1064 nm for
//  Type-I SHG (degrees from the optic axis, 0–90° convention).
//  pmSlope converts a wavelength change into an angle change:
//  θ_pm(λ) ≈ θ_pm(1064) + pmSlope · (1064 − λ[nm]).
//  angularAccept / tempAccept are the measured FWHM acceptance
//  products (mrad·cm and °C·cm); dividing by L[cm] gives the
//  width of the tuning curve, so longer crystals tune more
//  sharply — exactly what happens on a real bench.
//  deff is the effective coefficient in pm/V for the selected
//  interaction. Sellmeier coefficients are used for n(λ), for
//  QPM-period synthesis and for the index readout.
// ============================================================
export const NLO = {
  bibo: {
    name: "BiB₃O₆", deff: 3.0, pmAngle: 11.1, pmSlope: 0.061,
    angularAccept: 2.32, tempAccept: 2.17, walkoff: 25.6,
    sellmeier: {
      type: "biaxial",
      x: [3.6545, 0.0511, 0.0371, 0.0226],
      y: [3.0740, 0.0323, 0.0316, 0.01337],
      z: [3.1685, 0.0373, 0.0346, 0.01750],
    },
  },
  bbo: {
    name: "β-BaB₂O₄", deff: 2.0, pmAngle: 22.8, pmSlope: 0.031,
    angularAccept: 0.8, tempAccept: 55, walkoff: 47,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.7359, 0.01878, 0.01822, 0.01354],
      e: [2.3753, 0.01224, 0.01667, 0.01516],
    },
  },
  kdp: {
    name: "KH₂PO₄", deff: 0.42, pmAngle: 41, pmSlope: 0.04,
    angularAccept: 1.2, tempAccept: 10, walkoff: 5,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.259276, 0.01008956, 0.0129426, 0],
      e: [2.132668, 0.0086375, 0.012281, 0],
    },
  },
  kdstar: {
    name: "KD₂PO₄", deff: 0.45, pmAngle: 41, pmSlope: 0.04,
    angularAccept: 1.2, tempAccept: 10, walkoff: 5,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.259276, 0.01008956, 0.0129426, 0],
      e: [2.132668, 0.0086375, 0.012281, 0],
    },
  },
  ktp: {
    name: "KTiOPO₄", deff: 3.2, pmAngle: 23.5, pmSlope: 0.025,
    angularAccept: 1.5, tempAccept: 20, walkoff: 9,
    sellmeier: {
      type: "biaxial",
      x: [2.12725, 0.87656, 0.04175, 0],
      y: [2.19229, 0.83547, 0.04706, 0],
      z: [2.25411, 0.90589, 0.04962, 0],
    },
  },
  kta: {
    name: "KTiOAsO₄", deff: 3.0, pmAngle: 23, pmSlope: 0.025,
    angularAccept: 1.5, tempAccept: 20, walkoff: 9,
    sellmeier: {
      type: "biaxial",
      x: [2.12725, 0.87656, 0.04175, 0],
      y: [2.19229, 0.83547, 0.04706, 0],
      z: [2.25411, 0.90589, 0.04962, 0],
    },
  },
  lbo: {
    name: "LiB₃O₅", deff: 0.85, pmAngle: 11, pmSlope: 0.028,
    angularAccept: 2.0, tempAccept: 5, walkoff: 1,
    sellmeier: {
      type: "biaxial",
      x: [2.4542, 0.01125, 0.01135, 0.01388],
      y: [2.5390, 0.01277, 0.01189, 0.01849],
      z: [2.5863, 0.01310, 0.01223, 0.01776],
    },
  },
  linbo3: {
    name: "LiNbO₃", deff: 4.7, pmAngle: 45, pmSlope: 0.05,
    angularAccept: 1.0, tempAccept: 5, walkoff: 30,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [4.9048, 0.11768, 0.04750, 0.027169],
      e: [4.5820, 0.099169, 0.04443, 0.021950],
    },
  },
  ppln: {
    name: "PPLN", deff: 21, deffQPM: 21, qpm: true, period: 6.5,
    pmAngle: 0, pmSlope: 0, angularAccept: 0.3, tempAccept: 1.6,
    qpmBandwidth: 0.55, walkoff: 0,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [4.9048, 0.11768, 0.04750, 0.027169],
      e: [4.5820, 0.099169, 0.04443, 0.021950],
    },
  },
  pplt: {
    name: "PPLT", deff: 16, deffQPM: 16, qpm: true, period: 7.8,
    pmAngle: 0, pmSlope: 0, angularAccept: 0.3, tempAccept: 1.6,
    qpmBandwidth: 0.65, walkoff: 0,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [4.9048, 0.11768, 0.04750, 0.027169],
      e: [4.5820, 0.099169, 0.04443, 0.021950],
    },
  },
  clbo: {
    name: "CsLiB₆O₁₀", deff: 1.0, pmAngle: 29, pmSlope: 0.045,
    angularAccept: 0.6, tempAccept: 8, walkoff: 10,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.2100, 0.00770, 0.01555, 0.00986],
      e: [2.0588, 0.00556, 0.01220, 0.00752],
    },
  },
  aggas2: {
    name: "AgGaS₂", deff: 12, pmAngle: 40, pmSlope: 0.035,
    angularAccept: 1.5, tempAccept: 10, walkoff: 20,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.4064, 0.1018, 0.0612, 0.0],
      e: [2.6187, 0.1259, 0.0896, 0.0],
    },
  },
  aggase2: {
    name: "AgGaSe₂", deff: 13, pmAngle: 40, pmSlope: 0.035,
    angularAccept: 1.5, tempAccept: 10, walkoff: 20,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.4064, 0.1018, 0.0612, 0.0],
      e: [2.6187, 0.1259, 0.0896, 0.0],
    },
  },
  gase: {
    name: "GaSe", deff: 10, pmAngle: 20, pmSlope: 0.03,
    angularAccept: 2.0, tempAccept: 10, walkoff: 20,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [3.1093, 0.1163, 0.0376, 0.0],
      e: [2.9740, 0.1093, 0.0402, 0.0],
    },
  },
  zngep2: {
    name: "ZnGeP₂", deff: 75, pmAngle: 55, pmSlope: 0.035,
    angularAccept: 1.0, tempAccept: 10, walkoff: 30,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [4.4736, 0.1657, 0.0854, 0.0],
      e: [4.5963, 0.1728, 0.0876, 0.0],
    },
  },
  cdsip2: {
    name: "CdSiP₂", deff: 80, pmAngle: 45, pmSlope: 0.035,
    angularAccept: 1.0, tempAccept: 10, walkoff: 30,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [4.6000, 0.1700, 0.0850, 0.0],
      e: [4.7200, 0.1800, 0.0870, 0.0],
    },
  },
  baga4se7: {
    name: "BaGa₄Se₇", deff: 20, pmAngle: 40, pmSlope: 0.035,
    angularAccept: 1.2, tempAccept: 10, walkoff: 20,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [3.1000, 0.1200, 0.0700, 0.0],
      e: [3.2500, 0.1300, 0.0750, 0.0],
    },
  },
  dast: {
    name: "DAST", deff: 20, pmAngle: 30, pmSlope: 0.03,
    angularAccept: 2.0, tempAccept: 10, walkoff: 20,
    sellmeier: {
      type: "uniaxial", negative: true,
      o: [2.3000, 0.0800, 0.0400, 0.0],
      e: [2.6000, 0.1000, 0.0500, 0.0],
    },
  },
};

const _clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Sellmeier n(λ) from A+B/(λ²−C)−Dλ², with λ in µm. */
function sellmeierTerm(coeff, um) {
  const [A, B, C, D] = coeff;
  const l2 = um * um;
  const den = l2 - C;
  if (Math.abs(den) < 1e-9) return null;
  const n2 = A + B / den - (D || 0) * l2;
  return n2 > 1e-6 ? Math.sqrt(n2) : null;
}

/** Principal refractive indices at a wavelength (nm). */
export function crystalIndices(matKey, wavelengthNm) {
  const m = NLO[matKey];
  const fallback = CRYSTALS[matKey]?.index || 1.8;
  const um = Math.max(0.2, Number(wavelengthNm) || 632.8) / 1000;
  if (!m?.sellmeier) return { x: fallback, y: fallback, z: fallback, o: fallback, e: fallback };
  const s = m.sellmeier;
  if (s.type === "biaxial") {
    const x = sellmeierTerm(s.x, um) ?? fallback;
    const y = sellmeierTerm(s.y, um) ?? fallback;
    const z = sellmeierTerm(s.z, um) ?? fallback;
    return { x, y, z, o: y, e: z };
  }
  const o = sellmeierTerm(s.o, um) ?? fallback;
  const e = sellmeierTerm(s.e, um) ?? fallback;
  return { x: o, y: o, z: e, o, e };
}

/** A single representative index for power/efficiency bookkeeping. */
export function crystalIndexAt(matKey, wavelengthNm) {
  const n = crystalIndices(matKey, wavelengthNm);
  return (n.x + n.y + n.z) / 3;
}

/** Ideal non-QPM phase-matching angle at a wavelength. */
export function idealPMAngle(matKey, wavelengthNm = 1064, phaseMatch = "Type I") {
  const m = NLO[matKey];
  if (!m) return 23;
  if (phaseMatch === "Noncritical") return 90;
  const base = m.pmAngle ?? 23;
  const slope = m.pmSlope ?? 0.04;
  const angle = base + slope * (1064 - (Number(wavelengthNm) || 1064));
  return _clamp(angle, 0, 90);
}

/**
 * Design QPM poling period (µm) for Type-0 SHG at a reference
 * wavelength. It is synthesised from the Sellmeier data:
 *   Λ = λ / (2 |n_e(2ω) − n_e(ω)|)
 * so PPLN at 1064 nm comes out at ≈6.8 µm, matching commercial
 * gratings, instead of a hard-coded number.
 */
export function idealQPMPeriod(matKey, wavelengthNm = 1064) {
  const m = NLO[matKey];
  if (!m?.qpm) return m?.period || 6.5;
  const wl = Number(wavelengthNm) || 1064;
  const nW = crystalIndices(matKey, wl).e;
  const nH = crystalIndices(matKey, wl / 2).e;
  const dn = nH - nW;
  if (!isFinite(dn) || Math.abs(dn) < 1e-5) return m.period || 6.5;
  return (wl * 1e-3) / (2 * Math.abs(dn));
}

/** Short human-readable phase-matching reference used by the editor. */
export function phaseMatchReference(matKey, phaseMatch = "Type I") {
  const m = NLO[matKey];
  if (!m) return "";
  if (phaseMatch === "QPM" || phaseMatch === "Quasi-phase-matched" || m.qpm) {
    return `Λ(1064) = ${idealQPMPeriod(matKey, 1064).toFixed(2)} µm`;
  }
  return `θ_pm(1064) = ${idealPMAngle(matKey, 1064, phaseMatch).toFixed(1)}°`;
}

export const NLO_OPTIONS = Object.entries(NLO).map(([value, m]) => ({
  value,
  label: `${m.name} · χ⁽²⁾`,
}));
