// ============================================================
//  catalog/media.js — laser gain media & source presets
//  wavelength (nm), power (mW), linewidth (display), M², pol
// ============================================================
export const MEDIA = {
  // ---- gas ----
  hene:        { name: "He–Ne",            family: "gas", wavelength: 632.8,  power: 1,     linewidth: "1.5 GHz", m2: 1.0, pol: "h", mode: "TEM00", keywords: "helium neon red 633" },
  hecd:        { name: "He–Cd",            family: "gas", wavelength: 441.6,  power: 50,    linewidth: "2 GHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "helium cadmium blue uv" },
  arion:       { name: "Ar⁺ ion",          family: "gas", wavelength: 488,    power: 100,   linewidth: "5 GHz",   m2: 1.2, pol: "v", mode: "TEM00", keywords: "argon ion blue 488 514 multiline" },
  krypton:     { name: "Kr⁺ ion",          family: "gas", wavelength: 647.1,  power: 50,    linewidth: "4 GHz",   m2: 1.2, pol: "v", mode: "TEM00", keywords: "krypton ion red" },
  co2:         { name: "CO₂",              family: "gas", wavelength: 10600,  power: 10000, linewidth: "60 MHz",  m2: 1.1, pol: "h", mode: "TEM00", keywords: "carbon dioxide infrared 10.6 um" },
  co:          { name: "CO",               family: "gas", wavelength: 5300,   power: 1000,  linewidth: "40 MHz",  m2: 1.1, pol: "h", mode: "TEM00", keywords: "carbon monoxide infrared" },
  excimer_arf: { name: "ArF excimer",      family: "gas", wavelength: 193,    power: 5000,  linewidth: "0.3 nm",  m2: 1.4, pol: "h", mode: "multimode", keywords: "excimer uv 193 pulsed" },
  excimer_krf: { name: "KrF excimer",      family: "gas", wavelength: 248,    power: 5000,  linewidth: "0.4 nm",  m2: 1.4, pol: "h", mode: "multimode", keywords: "excimer uv 248 pulsed" },
  xecl:        { name: "XeCl excimer",     family: "gas", wavelength: 308,    power: 4000,  linewidth: "0.5 nm",  m2: 1.4, pol: "h", mode: "multimode", keywords: "excimer uv 308 pulsed" },
  nitrogen:    { name: "N₂",               family: "gas", wavelength: 337.1,  power: 1000,  linewidth: "0.1 nm",  m2: 1.5, pol: "h", mode: "multimode", keywords: "nitrogen uv 337 pulsed" },
  copper:      { name: "Cu vapour",        family: "gas", wavelength: 578.2,  power: 10000, linewidth: "0.2 nm",  m2: 1.4, pol: "h", mode: "multimode", keywords: "copper vapour 511 578 green yellow pulsed" },
  iodine:      { name: "Iodine",           family: "gas", wavelength: 1315,   power: 500,   linewidth: "1 GHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "iodine infrared" },
  // ---- solid state ----
  ndyag:       { name: "Nd:YAG",           family: "solid", wavelength: 1064,  power: 1000, linewidth: "1 kHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "neodymium yag 1064 infrared" },
  ndyvo4:      { name: "Nd:YVO₄",          family: "solid", wavelength: 1064,  power: 500,  linewidth: "10 kHz",  m2: 1.1, pol: "h", mode: "TEM00", keywords: "neodymium vanadate 1064" },
  ndylf:       { name: "Nd:YLF",           family: "solid", wavelength: 1047,  power: 500,  linewidth: "5 kHz",   m2: 1.0, pol: "h", mode: "TEM00", keywords: "neodymium ylf 1047 1053" },
  ndglass:     { name: "Nd:glass",         family: "solid", wavelength: 1054,  power: 1000, linewidth: "5 nm",    m2: 1.3, pol: "h", mode: "multimode", keywords: "neodymium glass 1054 pulsed" },
  ybyag:       { name: "Yb:YAG",           family: "solid", wavelength: 1030,  power: 2000, linewidth: "2 kHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "ytterbium yag 1030" },
  ybylf:       { name: "Yb:YLF",           family: "solid", wavelength: 1025,  power: 1000, linewidth: "3 kHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "ytterbium ylf 1025" },
  ybcaf2:      { name: "Yb:CaF₂",          family: "solid", wavelength: 1030,  power: 1000, linewidth: "5 kHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "ytterbium calcium fluoride 1030" },
  ybkgw:       { name: "Yb:KGW",           family: "solid", wavelength: 1030,  power: 6500, linewidth: "15 nm",   m2: 1.1, pol: "h", mode: "mode-locked", pulse: "100 fs", rep: "76 MHz", keywords: "ytterbium potassium gadolinium tungstate 1030 femtosecond ultrafast kgw" },
  ti_sapph:    { name: "Ti:Sapphire",      family: "solid", wavelength: 800,   power: 500,  linewidth: "50 nm",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "titanium sapphire 800 tunable 700 1000" },
  alexandrite: { name: "Alexandrite",      family: "solid", wavelength: 755,   power: 100,  linewidth: "10 nm",   m2: 1.2, pol: "h", mode: "TEM00", keywords: "alexandrite 755 tunable" },
  cr_lisaf:    { name: "Cr:LiSAF",         family: "solid", wavelength: 850,   power: 100,  linewidth: "20 nm",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "chromium lisaf 850" },
  cr_licaf:    { name: "Cr:LiCAF",         family: "solid", wavelength: 780,   power: 100,  linewidth: "25 nm",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "chromium licaf 780" },
  cr_znse:     { name: "Cr:ZnSe",          family: "solid", wavelength: 2450,  power: 200,  linewidth: "50 nm",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "chromium zinc selenide mid ir 2450" },
  cr_zns:      { name: "Cr:ZnS",           family: "solid", wavelength: 2350,  power: 200,  linewidth: "50 nm",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "chromium zinc sulfide mid ir" },
  er_yag:      { name: "Er:YAG",           family: "solid", wavelength: 1645,  power: 100,  linewidth: "1 GHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "erbium yag 1645 eye safe" },
  er_glass:    { name: "Er:glass",         family: "solid", wavelength: 1535,  power: 10,   linewidth: "1 nm",    m2: 1.2, pol: "h", mode: "TEM00", keywords: "erbium glass 1535 eye safe" },
  er_yb_glass: { name: "Er:Yb:glass",      family: "solid", wavelength: 1535,  power: 100,  linewidth: "0.5 nm",  m2: 1.1, pol: "h", mode: "TEM00", keywords: "erbium ytterbium glass 1535" },
  ho_yag:      { name: "Ho:YAG",           family: "solid", wavelength: 2090,  power: 1000, linewidth: "2 GHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "holmium yag 2090" },
  tm_yag:      { name: "Tm:YAG",           family: "solid", wavelength: 2010,  power: 1000, linewidth: "2 GHz",   m2: 1.1, pol: "h", mode: "TEM00", keywords: "thulium yag 2010" },
  ruby:        { name: "Ruby",             family: "solid", wavelength: 694.3, power: 1000, linewidth: "0.1 nm",  m2: 1.3, pol: "h", mode: "multimode", keywords: "ruby 694 pulsed" },
  ce_licaf:    { name: "Ce:LiCAF",         family: "solid", wavelength: 290,   power: 10,   linewidth: "5 nm",    m2: 1.2, pol: "h", mode: "TEM00", keywords: "cerium licaf uv 290" },
  pr_ylf:      { name: "Pr:YLF",           family: "solid", wavelength: 640,   power: 100,  linewidth: "1 nm",    m2: 1.1, pol: "h", mode: "TEM00", keywords: "praseodymium ylf red 640" },
  dye:         { name: "Dye (R6G)",        family: "liquid", wavelength: 590,  power: 100,  linewidth: "10 nm",   m2: 1.2, pol: "h", mode: "TEM00", keywords: "rhodamine dye 590 tunable" },
  // ---- semiconductor / fibre ----
  diode_405:   { name: "Laser diode",       family: "diode", wavelength: 405,  power: 50,   linewidth: "1 nm",    m2: 1.2, pol: "v", mode: "multimode", keywords: "diode 405 violet" },
  diode_450:   { name: "Laser diode",       family: "diode", wavelength: 450,  power: 1000, linewidth: "2 nm",    m2: 1.2, pol: "v", mode: "multimode", keywords: "diode 450 blue" },
  diode_520:   { name: "Laser diode",       family: "diode", wavelength: 520,  power: 50,   linewidth: "1 nm",    m2: 1.2, pol: "v", mode: "multimode", keywords: "diode 520 green" },
  diode_635:   { name: "Laser diode",       family: "diode", wavelength: 635,  power: 5,    linewidth: "1 nm",    m2: 1.2, pol: "v", mode: "multimode", keywords: "diode 635 red" },
  diode_780:   { name: "Laser diode",       family: "diode", wavelength: 780,  power: 100,  linewidth: "1 nm",    m2: 1.2, pol: "v", mode: "multimode", keywords: "diode 780 infrared" },
  diode_808:   { name: "Pump diode",        family: "diode", wavelength: 808,  power: 2000, linewidth: "2 nm",    m2: 1.4, pol: "v", mode: "multimode", keywords: "pump diode 808 ndyag" },
  diode_980:   { name: "Pump diode",        family: "diode", wavelength: 980,  power: 500,  linewidth: "2 nm",    m2: 1.4, pol: "v", mode: "multimode", keywords: "pump diode 980 erbium ytterbium" },
  diode_1550:  { name: "Telecom diode",     family: "diode", wavelength: 1550, power: 10,   linewidth: "0.1 nm",  m2: 1.1, pol: "h", mode: "TEM00", keywords: "telecom 1550 infrared" },
  vcsel_850:   { name: "VCSEL",             family: "diode", wavelength: 850,  power: 1,    linewidth: "0.1 nm",  m2: 1.0, pol: "h", mode: "TEM00", keywords: "vcsel 850" },
  qcl_4500:    { name: "Quantum cascade",   family: "diode", wavelength: 4500, power: 50,   linewidth: "5 MHz",   m2: 1.2, pol: "h", mode: "TEM00", keywords: "qcl mid infrared 4.5 um" },
  fiber_1064:  { name: "Yb fibre",          family: "fibre", wavelength: 1064, power: 10000, linewidth: "0.2 nm",  m2: 1.05, pol: "h", mode: "TEM00", keywords: "fibre 1064 ytterbium" },
  fiber_1550:  { name: "Er fibre",          family: "fibre", wavelength: 1550, power: 1000, linewidth: "0.1 nm",  m2: 1.05, pol: "h", mode: "TEM00", keywords: "fibre 1550 erbium" },
  tm_fiber:    { name: "Tm fibre",          family: "fibre", wavelength: 1900, power: 5000, linewidth: "0.5 nm",  m2: 1.1, pol: "h", mode: "TEM00", keywords: "fibre 1900 thulium" },
  supercontinuum: { name: "Supercontinuum", family: "fibre", wavelength: 550, power: 100, linewidth: "400–2400 nm", m2: 1.1, pol: "h", mode: "multimode", spectrum: "broadband", keywords: "white light supercontinuum broadband" },
  white_light: { name: "White light",       family: "other", wavelength: 550,  power: 1,    linewidth: "400–700 nm", m2: 1.2, pol: "h", mode: "multimode", spectrum: "broadband", keywords: "white light lamp broadband" },
};

export const MEDIA_OPTIONS = Object.entries(MEDIA).map(([value, m]) => ({
  value,
  label: `${m.name} · ${m.wavelength} nm`,
}));
