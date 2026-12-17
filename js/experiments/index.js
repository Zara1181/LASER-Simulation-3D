// ============================================================
//  experiments/index.js — built-in experiment registry
// ============================================================
import Resonator from "./resonator.js";
import HeNe from "./hene.js";
import QSwitch from "./qswitch.js";
import Michelson from "./michelson.js";
import MachZehnder from "./machzehnder.js";
import DoubleSlit from "./doubleslit.js";
import SingleSlit from "./singleslit.js";
import Grating from "./grating.js";
import Gaussian from "./gaussian.js";
import ThinLens from "./thinlens.js";
import Prism from "./prism.js";
import Fiber from "./fiber.js";
import Polarization from "./polarization.js";
import SHG from "./shg.js";

import { Snell, TotalInternalReflection, BrewsterAngle } from "./optics_basics.js";
import { FabryPerot, Sagnac, NewtonsRings, ThinFilm } from "./interference_extra.js";
import { AiryDisk, ZonePlate, BraggMirror } from "./diffraction_extra.js";
import { BeamExpander, ABCDImaging } from "./beams_extra.js";
import { ModeLocked, FrequencyComb } from "./resonator_extra.js";
import { FaradayIsolator, PockelsCell } from "./modulation_extra.js";
import { OPO, QPMTuning, FourWaveMixing, Supercontinuum, HOM } from "./nonlinear_extra.js";

/** Sidebar group order, simple → advanced. */
export const GROUPS = [
  "Foundations & light",
  "Interference & coherence",
  "Diffraction & gratings",
  "Beams & imaging",
  "Resonators & gain",
  "Polarization & modulation",
  "Nonlinear & quantum",
  "My custom setups",
];

/** Built-in experiments in display order (simple → advanced within each group). */
export const BUILTINS = [
  // Foundations & light
  Snell,
  TotalInternalReflection,
  BrewsterAngle,
  // Interference & coherence
  Michelson,
  MachZehnder,
  FabryPerot,
  Sagnac,
  NewtonsRings,
  ThinFilm,
  HOM,
  // Diffraction & gratings
  SingleSlit,
  DoubleSlit,
  Grating,
  AiryDisk,
  ZonePlate,
  BraggMirror,
  // Beams & imaging
  Gaussian,
  ThinLens,
  BeamExpander,
  ABCDImaging,
  Prism,
  Fiber,
  // Resonators & gain
  Resonator,
  HeNe,
  QSwitch,
  ModeLocked,
  FrequencyComb,
  // Polarization & modulation
  Polarization,
  FaradayIsolator,
  PockelsCell,
  // Nonlinear & quantum
  SHG,
  OPO,
  QPMTuning,
  FourWaveMixing,
  Supercontinuum,
];

export function findBuiltin(id) {
  return BUILTINS.find((E) => E.meta.id === id) || null;
}
