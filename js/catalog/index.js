// ============================================================
//  catalog/index.js — one import surface for the bench catalogue
// ============================================================
// presets.js mutates TYPES (adds named entries), so it must be
// evaluated before consumers read the catalogue.
import "./presets.js";

export * from "./media.js";
export * from "./crystals.js";
export * from "./fields.js";
export * from "./types.js";
export { BENCH_TEMPLATES } from "./presets.js";
