// ============================================================
//  main.js — app controller: experiments, UI, custom benches
// ============================================================
import { LabScene } from "./scene.js";
import { Lab } from "./lab.js";
import { UI, toast } from "./ui.js";
import { GraphWindow } from "./plotwindow.js";
import { BUILTINS, GROUPS } from "./experiments/index.js";
import {
  BENCH_TEMPLATES, TYPES, customExperimentClass, makeId,
} from "./custom.js";

const STORAGE_KEY = "laserlab.customSetups.v1";
const PANEL_KEY = "laserlab.panels.v1";
const PREFS_KEY = "laserlab.prefs.v1";
const DEFAULT_ID = "michelson";

// Optional learning path. Steps use real experiment ids; the button can be
// turned off, and nothing shows until the reader opens it.
const LEARNING_PATH = [
  { id: "lens", title: "Thin lens: make a real image", goal: "Move the object and the screen. Watch s, s′ and the magnification follow the thin-lens equation." },
  { id: "michelson", title: "Michelson: count the fringes", goal: "Move M1 by half a wavelength and the pattern shifts by one full fringe. Then shorten the coherence length and watch the fringes fade." },
  { id: "doubleslit", title: "Two slits: orders and spacing", goal: "Change the slit spacing and the wavelength, and check the order positions against d sin θ = mλ." },
  { id: "polarization", title: "Polarizers and Jones vectors", goal: "Rotate a polarizer and test Malus law, then add a wave plate and follow the polarization state." },
  { id: "resonator", title: "Resonator: stability and modes", goal: "Move the curved mirrors and find where the g-parameter product leaves the stable range." },
  { id: "shg", title: "Second harmonic: phase matching", goal: "Tune the angle or the temperature and watch the sinc² acceptance decide the converted power." },
  { id: "opo", title: "OPO: gain above threshold", goal: "Find the oscillation threshold, then tune signal and idler with the energy-conservation rule. This view uses an illustrative gain model." },
];

// ---------------- helpers ----------------
function cloneTemplate(key) {
  const t = BENCH_TEMPLATES[key] || BENCH_TEMPLATES.free;
  return t.components.map((c) => {
    const copy = JSON.parse(JSON.stringify(c));
    copy.id = makeId(copy.type);
    return copy;
  });
}

function normalizeConfig(c) {
  if (!c || !Array.isArray(c.components)) return null;
  const cfgWave = Math.min(2500, Math.max(190, Number(c.wavelength) || 632.8));
  const cfgPower = Math.min(100000, Math.max(0.001, Number(c.power) || 1));
  const components = c.components
    .filter((x) => x && TYPES[x.type])
    .map((x) => {
      const meta = TYPES[x.type];
      // Merge the catalogue defaults so benches saved before the catalogue
      // refactor (or before a preset gained a field) still load complete.
      const merged = { ...(meta.defaults || {}), ...x };
      if ((meta.family || x.type) === "laser") {
        if (!Number.isFinite(Number(x.wavelength))) merged.wavelength = cfgWave;
        if (!Number.isFinite(Number(x.power))) merged.power = cfgPower;
        merged.wavelength = Math.min(2500, Math.max(190, Number(merged.wavelength) || cfgWave));
        merged.power = Math.min(100000, Math.max(0.001, Number(merged.power) || cfgPower));
      }
      return {
        ...merged,
        id: x.id || makeId(x.type),
        name: x.name || meta.name,
        x: Number(x.x) || 0,
        z: Number(x.z) || 0,
        rot: Number.isFinite(Number(x.rot)) ? Number(x.rot) : (meta.defaultRot ?? 0),
      };
    });
  return {
    id: c.id || makeId("setup"),
    title: String(c.title || "Custom bench").slice(0, 70),
    description: String(c.description || "").slice(0, 420),
    wavelength: cfgWave,
    power: cfgPower,
    createdAt: Number(c.createdAt) || Date.now(),
    components,
  };
}

function templateIcon(key) {
  const base = `viewBox="0 0 120 54" width="120" height="54" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"`;
  if (key === "free") {
    return `<svg ${base}><rect x="7" y="21" width="17" height="12" rx="3"/><path d="M24 27h64" stroke="#ff5d7a"/><rect x="90" y="10" width="22" height="34" rx="2"/></svg>`;
  }
  if (key === "corner") {
    return `<svg ${base}><rect x="6" y="9" width="17" height="12" rx="3"/><path d="M23 15h58" stroke="#ff5d7a"/><path d="M84 15l14 14" stroke="#9fe8ff"/><path d="M84 15l14 12" stroke="#9fe8ff"/><path d="M97 27v16" stroke="#ff5d7a"/><rect x="86" y="42" width="22" height="4" rx="1"/></svg>`;
  }
  if (key === "michelson") {
    return `<svg ${base}><rect x="5" y="8" width="16" height="11" rx="3"/><path d="M21 13h32" stroke="#ff5d7a"/><path d="M53 8v10" stroke="#46e0ff"/><path d="M53 13h34" stroke="#ff5d7a"/><path d="M53 13v22" stroke="#ff5d7a"/><path d="M88 6v14" stroke="#9fe8ff"/><path d="M53 30v10" stroke="#9fe8ff"/><rect x="43" y="42" width="20" height="4" rx="1"/></svg>`;
  }
  if (key === "cavity") {
    return `<svg ${base}><rect x="5" y="10" width="15" height="10" rx="3"/><path d="M20 15h12" stroke="#ff5d7a"/><path d="M32 5v20" stroke="#9fe8ff"/><rect x="42" y="10" width="28" height="14" rx="3" stroke="#ffb347"/><path d="M70 17h12" stroke="#ff5d7a"/><path d="M82 5v20" stroke="#9fe8ff"/><rect x="97" y="12" width="15" height="10" rx="2" stroke="#54ff9a"/></svg>`;
  }
  if (key === "shg") {
    return `<svg ${base}><rect x="4" y="10" width="15" height="10" rx="3"/><path d="M19 15h18" stroke="#ff5d7a"/><path d="M37 5c6 4 6 16 0 20" stroke="#8fd8ff"/><rect x="48" y="8" width="18" height="14" rx="3" stroke="#5de7c7"/><path d="M66 15h14" stroke="#54ff9a"/><rect x="80" y="9" width="10" height="12" rx="2" stroke="#5de7c7"/><path d="M90 15h12" stroke="#54ff9a"/><rect x="102" y="10" width="13" height="10" rx="2" stroke="#54ff9a"/></svg>`;
  }
  if (key === "polarization") {
    return `<svg ${base}><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M19 15h14" stroke="#ff5d7a"/><circle cx="41" cy="15" r="7" stroke="#c9b8ff"/><path d="M39 9v12" stroke="#c9b8ff"/><circle cx="60" cy="15" r="7" stroke="#c9b8ff"/><path d="M57 11l6 8" stroke="#c9b8ff"/><circle cx="79" cy="15" r="7" stroke="#c9b8ff"/><path d="M77 9v12" stroke="#c9b8ff"/><path d="M86 15h14" stroke="#54ff9a"/><rect x="100" y="10" width="14" height="11" rx="2" stroke="#54ff9a"/></svg>`;
  }
  if (key === "prism") {
    return `<svg ${base}><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M19 15h23" stroke="#ff5d7a"/><path d="M42 30l16-24 16 24z" stroke="#9fe8ff"/><path d="M58 6v24" stroke="#9fe8ff"/><path d="M58 30l20 6" stroke="#ff7ad9"/><path d="M58 30l16 12" stroke="#ffb347"/><path d="M58 30l8 16" stroke="#5de7c7"/><rect x="90" y="44" width="24" height="4" rx="1"/></svg>`;
  }
  if (key === "grating") {
    return `<svg ${base}><rect x="5" y="10" width="14" height="10" rx="3"/><path d="M19 15h24" stroke="#ff5d7a"/><rect x="43" y="4" width="7" height="22" rx="2" stroke="#9fe8ff"/><path d="M46 6v18M48 6v18" stroke="#5de7c7"/><path d="M50 15l18-9" stroke="#ff7ad9"/><path d="M50 15h22" stroke="#ffd36e"/><path d="M50 15l18 9" stroke="#5de7c7"/><rect x="88" y="4" width="20" height="22" rx="2"/></svg>`;
  }
  return `<svg ${base}><rect x="6" y="21" width="16" height="12" rx="3"/><path d="M22 27h34" stroke="#ff5d7a"/><path d="M58 11c7 9 7 23 0 32" stroke="#8fd8ff"/><path d="M58 11c7 9 7 23 0 32" stroke="#8fd8ff"/><path d="M65 14l24 13M65 40l24-13M65 27h28" stroke="#ff5d7a"/><rect x="94" y="20" width="18" height="14" rx="2"/></svg>`;
}

// ============================================================
//  App
// ============================================================
class App {
  constructor() {
    this.scene = new LabScene(
      document.getElementById("scene"),
      document.getElementById("labels")
    );
    this.lab = new Lab(this.scene);
    this.ui = new UI();
    this.graph = new GraphWindow();

    this.custom = this._loadCustom();
    this.prefs = this._loadPrefs();
    this.exp = null;
    this.expClass = null;
    this.currentId = null;
    this.playing = true;
    this.speed = 1;
    this.simTime = 0;
    this.labelsVisible = true;
    this.query = "";
    this.fps = 0;
    this._fpsAcc = 0;
    this._fpsFrames = 0;
    this._lastRefresh = 0;
    this._lastFrame = performance.now();

    this.setPlaying(true);
    this._bind();
    this._applyQuality();
    this._restorePanels();
    this.renderSidebar();
    this._initFromHash();
    this._loop();
  }

  // ---------------- storage ----------------
  _loadCustom() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.map(normalizeConfig).filter(Boolean);
    } catch (e) {
      console.warn("Could not load custom setups", e);
      return [];
    }
  }

  saveCustom() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.custom));
    } catch (e) {
      console.warn("Could not save custom setups", e);
      toast("Could not save the bench (storage full or blocked)", "err");
    }
  }

  // ---------------- preferences (quality, learning path) ----------------
  _loadPrefs() {
    const base = { lite: false, learnPath: true };
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      return raw ? { ...base, ...JSON.parse(raw) } : base;
    } catch (e) {
      return base;
    }
  }

  _savePrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(this.prefs));
    } catch (e) { /* storage may be blocked */ }
  }

  toggleLite() {
    this.prefs.lite = !this.prefs.lite;
    this._savePrefs();
    this._applyQuality();
    toast(this.prefs.lite ? "Lite mode: bloom off, lower render scale" : "Full quality: bloom on");
  }

  _applyQuality() {
    this.scene.setQuality?.(this.prefs.lite ? "lite" : "high");
    const btn = document.getElementById("btn-quality");
    if (btn) btn.setAttribute("aria-pressed", String(!!this.prefs.lite));
    this._syncPathButtons();
  }

  _syncPathButtons() {
    const on = this.prefs.learnPath !== false;
    const btn = document.getElementById("home-path");
    if (btn) btn.hidden = !on;
  }

  // ---------------- desktop panel visibility ----------------
  _restorePanels() {
    try {
      const st = JSON.parse(localStorage.getItem(PANEL_KEY) || "{}");
      document.body.classList.toggle("hide-sidebar", st.sidebar === false);
      document.body.classList.toggle("hide-inspector", st.inspector === false);
    } catch (e) { /* ignore malformed settings */ }
    this._syncPanelButtons();
  }

  _savePanels() {
    try {
      localStorage.setItem(PANEL_KEY, JSON.stringify({
        sidebar: !document.body.classList.contains("hide-sidebar"),
        inspector: !document.body.classList.contains("hide-inspector"),
      }));
    } catch (e) { /* storage may be unavailable */ }
  }

  _syncPanelButtons() {
    const left = document.getElementById("btn-panel-left");
    const right = document.getElementById("btn-panel-right");
    if (left) left.setAttribute("aria-pressed", String(!document.body.classList.contains("hide-sidebar")));
    if (right) right.setAttribute("aria-pressed", String(!document.body.classList.contains("hide-inspector")));
  }

  _resizeSceneSoon() {
    requestAnimationFrame(() => this.scene.resize());
  }

  _closeMobilePanels() {
    document.getElementById("sidebar")?.classList.remove("open");
    document.getElementById("inspector")?.classList.remove("open");
    this._syncMobilePanels();
  }

  _syncMobilePanels() {
    const sb = document.getElementById("sidebar");
    const ins = document.getElementById("inspector");
    const any = !!(sb?.classList.contains("open") || ins?.classList.contains("open"));
    document.body.classList.toggle("mobile-panel-open", any);
    const bd = document.getElementById("panel-backdrop");
    if (bd) bd.hidden = !any;
  }

  toggleDesktopPanel(which) {
    if (window.innerWidth <= 1120) {
      const sb = document.getElementById("sidebar");
      const ins = document.getElementById("inspector");
      if (which === "left") {
        const willOpen = !sb.classList.contains("open");
        sb.classList.toggle("open", willOpen);
        ins.classList.remove("open");
      } else {
        const willOpen = !ins.classList.contains("open");
        ins.classList.toggle("open", willOpen);
        sb.classList.remove("open");
      }
      this._syncMobilePanels();
      return;
    }
    const cls = which === "left" ? "hide-sidebar" : "hide-inspector";
    document.body.classList.toggle(cls);
    this._savePanels();
    this._syncPanelButtons();
    this._resizeSceneSoon();
  }

  // ---------------- home overlay ----------------
  _showHome() {
    document.body.classList.add("home-open");
    document.getElementById("home")?.setAttribute("aria-hidden", "false");
    if (this.graph?.open) this.graph.close();
  }

  _hideHome() {
    document.body.classList.remove("home-open");
    document.getElementById("home")?.setAttribute("aria-hidden", "true");
  }

  _enterLab() {
    this._hideHome();
    const id = this.currentId || DEFAULT_ID;
    const target = "#" + encodeURIComponent(id);
    if (location.hash !== target) location.hash = id;
    this._resizeSceneSoon();
  }

  // ---------------- registry ----------------
  findClass(id) {
    const builtin = BUILTINS.find((E) => E.meta.id === id);
    if (builtin) return builtin;
    const config = this.custom.find((c) => c.id === id);
    if (config) return customExperimentClass(config);
    return null;
  }

  entries() {
    const builtins = BUILTINS.map((E) => ({ id: E.meta.id, meta: E.meta, custom: false, config: null }));
    const custom = this.custom.map((c) => ({
      id: c.id,
      custom: true,
      config: c,
      meta: {
        id: c.id,
        title: c.title,
        category: "CUSTOM BENCH",
        group: "My custom setups",
        icon: "✎",
        tag: c.description ? c.description.slice(0, 46) : "user-built · drag to move",
        blurb: c.description || "A user-built optical bench.",
      },
    }));
    return [...builtins, ...custom];
  }

  // ---------------- sidebar ----------------
  renderSidebar() {
    const list = document.getElementById("exp-list");
    const q = this.query.trim().toLowerCase();
    const entries = this.entries().filter((e) => {
      if (!q) return true;
      const m = e.meta;
      return (
        m.title.toLowerCase().includes(q) ||
        (m.tag || "").toLowerCase().includes(q) ||
        (m.group || "").toLowerCase().includes(q) ||
        (m.blurb || "").toLowerCase().includes(q)
      );
    });

    list.innerHTML = "";
    let rendered = 0;

    const groups = [...GROUPS];
    for (const e of entries) {
      if (e.meta.group && !groups.includes(e.meta.group)) groups.push(e.meta.group);
    }

    for (const groupName of groups) {
      const items = entries.filter((e) => e.meta.group === groupName);
      if (!items.length) continue;
      const group = document.createElement("div");
      group.className = "exp-group";
      const title = document.createElement("div");
      title.className = "exp-group-title";
      title.textContent = groupName;
      group.appendChild(title);
      for (const item of items) {
        group.appendChild(this._sidebarItem(item));
        rendered += 1;
      }
      list.appendChild(group);
    }

    if (!rendered) {
      const empty = document.createElement("div");
      empty.className = "builder-empty";
      empty.style.padding = "18px 10px";
      empty.textContent = q ? `No experiment matches “${this.query}”.` : "No experiments.";
      list.appendChild(empty);
    }

    const total = BUILTINS.length + this.custom.length;
    const sf = document.getElementById("sf-count");
    if (sf) sf.textContent = `${total} simulations online`;
    const hc = document.getElementById("home-builtin-count");
    if (hc) hc.textContent = String(BUILTINS.length);
  }

  _sidebarItem(item) {
    const m = item.meta;
    const row = document.createElement("div");
    row.className = "exp-item" + (item.id === this.currentId ? " active" : "");
    row.setAttribute("role", "button");
    row.tabIndex = 0;

    const ico = document.createElement("span");
    ico.className = "exp-ico";
    ico.textContent = m.icon || "◈";

    const meta = document.createElement("span");
    meta.className = "exp-meta";
    const name = document.createElement("span");
    name.className = "exp-name";
    name.textContent = m.title;
    const tag = document.createElement("span");
    tag.className = "exp-tag";
    tag.textContent = m.tag || "";
    meta.append(name, tag);

    row.append(ico, meta);

    if (item.custom) {
      const badge = document.createElement("span");
      badge.className = "exp-badge";
      badge.textContent = "CUSTOM";
      row.appendChild(badge);
      const del = document.createElement("button");
      del.type = "button";
      del.className = "exp-del";
      del.title = "Delete this setup";
      del.setAttribute("aria-label", `Delete setup ${m.title}`);
      del.textContent = "×";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        this.confirmDelete(item.config);
      });
      row.appendChild(del);
    }

    const activate = () => {
      this.loadExperiment(item.id);
      if (window.innerWidth <= 1120) this._closeMobilePanels();
    };
    row.addEventListener("click", activate);
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activate();
      }
    });
    return row;
  }

  // ---------------- experiment loading ----------------
  // A link looks like #michelson?d=0.8&lambda=632.8
  _parseHash() {
    const raw = location.hash.replace(/^#\/?/, "");
    const cut = raw.indexOf("?");
    const idPart = cut === -1 ? raw : raw.slice(0, cut);
    let id = idPart;
    try { id = decodeURIComponent(idPart); } catch (e) { /* keep the raw text */ }
    return { id, params: new URLSearchParams(cut === -1 ? "" : raw.slice(cut + 1)) };
  }

  _initFromHash() {
    const { id, params } = this._parseHash();
    if (id === "home") {
      this.loadExperiment(DEFAULT_ID, { fromHash: true, keepHome: true });
      this._showHome();
      return;
    }
    this._hideHome();
    const target = id && this.findClass(id) ? id : DEFAULT_ID;
    this.loadExperiment(target, { fromHash: true, params });
  }

  // Write every current parameter into a short query string.
  _shareQuery() {
    const p = this.exp?.params;
    if (!p) return "";
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(p)) {
      if (typeof v === "number" && Number.isFinite(v)) q.set(k, String(Number(v.toPrecision(7))));
      else if (typeof v === "boolean") q.set(k, v ? "1" : "0");
      else if (typeof v === "string" && v.length <= 80) q.set(k, v);
    }
    return q.toString();
  }

  // Apply parameters from a shared link. Keys the experiment does not have are skipped.
  _applyParams(params) {
    const exp = this.exp;
    if (!exp?.params || !params) return 0;
    let n = 0;
    for (const [k, raw] of params) {
      if (!Object.prototype.hasOwnProperty.call(exp.params, k)) continue;
      const cur = exp.params[k];
      let value;
      if (typeof cur === "number") {
        value = Number(raw);
        if (!Number.isFinite(value)) continue;
      } else if (typeof cur === "boolean") {
        value = raw === "1" || raw === "true" || raw === "yes";
      } else {
        value = String(raw);
      }
      exp.params[k] = value;
      exp.onParam?.(k, value);
      n += 1;
    }
    if (n) {
      try { exp.refresh?.(); } catch (e) { console.error(e); }
      this.ui.renderControls(exp);
      this.ui.refresh(exp);
    }
    return n;
  }

  loadExperiment(id, opts = {}) {
    const Cls = this.findClass(id);
    if (!Cls) {
      toast(`No experiment called “${id}”`, "err");
      return;
    }
    if (this.currentId === id && !opts.force) {
      if (!opts.keepHome) this._hideHome();
      return;
    }
    if (!opts.keepHome) this._hideHome();
    if (this.graph) this.graph.close();

    // tear down
    try { this.exp?.dispose?.(); } catch (e) { console.warn(e); }
    this.lab.clear();
    if (this.scene.controls) this.scene.controls.enabled = true;

    let exp;
    try {
      exp = new Cls(this.lab);
    } catch (e) {
      console.error(e);
      toast("Could not create this experiment", "err");
      return;
    }
    exp.meta = Cls.meta;
    this.exp = exp;
    this.currentId = id;
    this.expClass = Cls;
    this.simTime = 0;

    try {
      exp.build();
    } catch (e) {
      console.error(e);
      toast(`Could not build ${Cls.meta.title}`, "err");
    }

    this.lab.setLabelsVisible(this.labelsVisible);
    this.ui.showExperiment(exp);
    this._applyParams(opts.params);
    const graphBtn = document.getElementById("btn-graph");
    if (graphBtn) graphBtn.hidden = typeof exp.graphSignals !== "function";
    // The inspector can be scrolled by focus restoration when a modal closes;
    // reset after layout so a freshly loaded experiment starts at the top.
    requestAnimationFrame(() => {
      const body = document.querySelector(".inspector-body");
      if (body) body.scrollTop = 0;
    });
    this.setPlaying(true);
    this.applyCamera("perspective", 0.55);

    document.getElementById("stat-exp").textContent = Cls.meta.title;
    document.getElementById("stat-clock").textContent = "0.0 s";
    this.renderSidebar();

    if (!opts.fromHash) {
      history.replaceState(null, "", "#" + encodeURIComponent(id));
    }
    if (window.innerWidth <= 1120 && !opts.keepPanel) {
      this._closeMobilePanels();
    }
  }

  applyCamera(name, duration = 0.85) {
    if (!this.exp) return;
    const cam = this.exp.cameras?.[name];
    if (cam) {
      const pos = cam.pos || cam.position;
      const target = cam.target || cam.tgt || [0, 0.95, 0];
      if (pos) this.scene.flyTo(pos, target, duration);
    } else {
      this.scene.setView(name);
    }
    document.querySelectorAll("#camera-actions .cam-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.cam === name);
    });
  }

  // ---------------- transport ----------------
  setPlaying(v) {
    this.playing = v;
    const btn = document.getElementById("btn-play");
    if (!btn) return;
    const pause = btn.querySelector(".ic-pause");
    const play = btn.querySelector(".ic-play");
    if (pause) pause.style.display = v ? "" : "none";
    if (play) play.style.display = v ? "none" : "";
    btn.title = v ? "Pause (Space)" : "Play (Space)";
  }

  step() {
    if (!this.exp) return;
    if (this.playing) this.setPlaying(false);
    const dt = 1 / 60;
    this.simTime += dt;
    try { this.exp.update?.(dt); } catch (e) { console.error(e); }
    this.lab.update(dt);
    this.ui.refresh(this.exp, true);
  }

  reset() {
    if (!this.currentId) return;
    // Keep the controls panel open on phones so the user stays where they were.
    this.loadExperiment(this.currentId, { force: true, keepPanel: true });
    toast("Experiment reset");
  }

  toggleLabels() {
    this.labelsVisible = !this.labelsVisible;
    this.lab.setLabelsVisible(this.labelsVisible);
    const btn = document.getElementById("btn-labels");
    if (btn) btn.setAttribute("aria-pressed", String(this.labelsVisible));
  }

  async share() {
    const id = this.currentId || DEFAULT_ID;
    const qs = this._shareQuery();
    const hash = `#${encodeURIComponent(id)}${qs ? "?" + qs : ""}`;
    const url = `${location.origin}${location.pathname}${hash}`;
    history.replaceState(null, "", hash);
    const done = () => toast(qs ? "Link copied with the current settings" : "Link copied to clipboard");
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        done();
        return;
      }
    } catch (e) { /* fall through */ }
    const ta = document.createElement("textarea");
    ta.value = url;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); }
    catch (e) { toast(url, "ok", 6000); }
    ta.remove();
  }

  // ---------------- event wiring ----------------
  _bind() {
    document.getElementById("exp-search").addEventListener("input", (e) => {
      this.query = e.target.value;
      this.renderSidebar();
    });

    document.getElementById("btn-add-setup").addEventListener("click", () => this.openAddModal());
    document.getElementById("btn-help").addEventListener("click", () => this.openHelp());
    document.getElementById("btn-labels").addEventListener("click", () => this.toggleLabels());
    document.getElementById("btn-quality").addEventListener("click", () => this.toggleLite());
    document.getElementById("btn-play").addEventListener("click", () => this.setPlaying(!this.playing));
    document.getElementById("btn-step").addEventListener("click", () => this.step());
    document.getElementById("btn-reset-exp").addEventListener("click", () => this.reset());
    document.getElementById("btn-share").addEventListener("click", () => this.share());

    const speed = document.getElementById("speed");
    speed.addEventListener("input", () => {
      this.speed = Number(speed.value);
      document.getElementById("speed-val").textContent = `${this.speed.toFixed(1)}×`;
    });

    document.getElementById("camera-actions").addEventListener("click", (e) => {
      const btn = e.target.closest(".cam-btn");
      if (!btn) return;
      this.applyCamera(btn.dataset.cam);
    });

    document.getElementById("toggle-left").addEventListener("click", () => this.toggleDesktopPanel("left"));
    document.getElementById("toggle-right").addEventListener("click", () => this.toggleDesktopPanel("right"));
    document.getElementById("panel-backdrop").addEventListener("click", () => this._closeMobilePanels());
    document.getElementById("btn-panel-left").addEventListener("click", () => this.toggleDesktopPanel("left"));
    document.getElementById("btn-panel-right").addEventListener("click", () => this.toggleDesktopPanel("right"));

    document.getElementById("btn-graph").addEventListener("click", () => {
      if (typeof this.exp?.graphSignals !== "function") {
        toast("Open a custom setup to use the live graph", "err");
        return;
      }
      const opened = this.graph.toggle(this.exp);
      if (opened) toast("Live graph open · edit X and Y to plot any signal", "ok", 4200);
    });

    const goHome = () => {
      location.hash = "home";
      if (location.hash === "#home") this._showHome();
    };
    document.getElementById("btn-home").addEventListener("click", goHome);
    document.getElementById("home-brand").addEventListener("click", () => {
      document.getElementById("home").scrollTo({ top: 0, behavior: "smooth" });
    });
    document.getElementById("home-enter").addEventListener("click", () => this._enterLab());
    document.getElementById("home-enter-top").addEventListener("click", () => this._enterLab());
    document.getElementById("home-to-lab").addEventListener("click", () => this._enterLab());
    document.getElementById("home-to-help").addEventListener("click", () => {
      this._enterLab();
      setTimeout(() => this.openHelp(), 180);
    });
    document.getElementById("home-catalog").addEventListener("click", () => {
      this._enterLab();
      setTimeout(() => this.openAddModal(), 180);
    });
    document.getElementById("home-path").addEventListener("click", () => this.openLearningPath());

    window.addEventListener("resize", () => {
      this.scene.resize();
      this._syncPanelButtons();
      if (window.innerWidth > 1120) this._closeMobilePanels();
    });
    window.addEventListener("hashchange", () => {
      const { id, params } = this._parseHash();
      if (id === "home") {
        this._showHome();
        return;
      }
      this._hideHome();
      if (id && id !== this.currentId) this.loadExperiment(id, { fromHash: true, params });
      else if (params.toString()) this._applyParams(params);
    });

    window.addEventListener("keydown", (e) => {
      // Never run bench shortcuts behind a dialog or the welcome page.
      if (document.body.classList.contains("modal-open") || document.body.classList.contains("home-open")) return;
      if (e.key === "Escape") { this._closeMobilePanels(); return; }
      const target = e.target;
      const tag = (target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) return;
      // Space and Enter belong to a focused button or link, not the bench.
      if (target?.closest?.("button, a, [role=button]")) return;
      if (e.code === "Space") {
        e.preventDefault();
        this.setPlaying(!this.playing);
      } else if (e.key.toLowerCase() === "r") {
        this.reset();
      } else if (e.key === "1") this.applyCamera("perspective");
      else if (e.key === "2") this.applyCamera("top");
      else if (e.key === "3") this.applyCamera("side");
      else if (e.key === "4") this.applyCamera("focus");
      else if (e.key === "/") {
        e.preventDefault();
        document.getElementById("exp-search").focus();
      }
    });

    window.addEventListener("laserlab:custom-change", (e) => {
      const d = e.detail;
      if (!d || d.exp !== this.exp) return;
      if (d.save) this.saveCustom();
      if (d.refresh !== false) {
        try { this.ui.refresh(this.exp, true); } catch (err) { console.error(err); }
      }
    });
  }

  // ---------------- render loop ----------------
  _loop() {
    const tick = (now) => {
      const dt = Math.min(0.05, Math.max(0.0001, (now - this._lastFrame) / 1000));
      this._lastFrame = now;

      if (this.playing && this.exp) {
        this.simTime += dt * this.speed;
        try { this.exp.update?.(dt * this.speed); } catch (e) { console.error(e); }
        this.lab.update(dt * this.speed);
      }

      if (this.graph) this.graph.update(this.exp, this.playing ? dt * this.speed : 0);

      this.scene.render(dt);

      this._fpsAcc += dt;
      this._fpsFrames += 1;
      if (this._fpsAcc > 0.5) {
        this.fps = this._fpsFrames / this._fpsAcc;
        this._fpsAcc = 0;
        this._fpsFrames = 0;
        const f = document.getElementById("stat-fps");
        if (f) f.textContent = `${Math.round(this.fps)} fps`;
      }
      const clock = document.getElementById("stat-clock");
      if (clock) clock.textContent = `${this.simTime.toFixed(1)} s`;

      if (now - this._lastRefresh > 120 && this.exp) {
        this._lastRefresh = now;
        try { this.ui.refresh(this.exp, true); } catch (e) { console.error(e); }
      }

      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------------- modals ----------------
  _modal({ title, subtitle = "", body = null, footer = null }) {
    const root = document.getElementById("modal-root");
    root.innerHTML = "";
    document.body.classList.add("modal-open");

    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    const modal = document.createElement("div");
    modal.className = "modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");

    const head = document.createElement("div");
    head.className = "modal-head";
    const info = document.createElement("div");
    const h2 = document.createElement("h2");
    h2.textContent = title;
    info.appendChild(h2);
    if (subtitle) {
      const p = document.createElement("p");
      p.textContent = subtitle;
      info.appendChild(p);
    }
    const x = document.createElement("button");
    x.className = "modal-x";
    x.type = "button";
    x.title = "Close";
    x.setAttribute("aria-label", "Close dialog");
    x.textContent = "×";
    head.append(info, x);

    const bodyEl = document.createElement("div");
    bodyEl.className = "modal-body";
    if (body) bodyEl.appendChild(body);
    const foot = document.createElement("div");
    foot.className = "modal-foot";
    if (footer) foot.appendChild(footer);
    modal.append(head, bodyEl, foot);
    backdrop.appendChild(modal);
    root.appendChild(backdrop);

    const close = () => {
      const focused = document.activeElement;
      if (focused && modal.contains(focused)) focused.blur();
      root.innerHTML = "";
      document.body.classList.remove("modal-open");
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    x.addEventListener("click", close);
    backdrop.addEventListener("click", (e) => { if (e.target === backdrop) close(); });
    document.addEventListener("keydown", onKey);

    const first = bodyEl.querySelector("input, textarea, select, button");
    if (first) setTimeout(() => first.focus(), 30);
    return { close, body: bodyEl, foot };
  }

  openAddModal() {
    const body = document.createElement("div");

    const nameField = document.createElement("div");
    nameField.className = "field";
    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Setup name";
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.placeholder = "e.g. My Michelson";
    nameInput.maxLength = 70;
    nameField.append(nameLabel, nameInput);

    const descField = document.createElement("div");
    descField.className = "field";
    const descLabel = document.createElement("label");
    descLabel.textContent = "Description";
    const desc = document.createElement("textarea");
    desc.placeholder = "What are you building? This appears under the setup name.";
    desc.maxLength = 420;
    descField.append(descLabel, desc);

    const waveField = document.createElement("div");
    waveField.className = "field";
    const waveLabel = document.createElement("label");
    waveLabel.textContent = "Laser wavelength";
    const wave = document.createElement("input");
    wave.type = "number";
    wave.inputMode = "decimal";
    wave.min = "190";
    wave.max = "2500";
    wave.step = "0.1";
    wave.required = true;
    wave.value = "632.8";
    const waveHint = document.createElement("div");
    waveHint.className = "hint-line";
    waveHint.textContent = "190–2500 nm (UV to IR). Every source starts here and can be overridden per laser after creation.";
    waveField.append(waveLabel, wave, waveHint);

    const tplField = document.createElement("div");
    tplField.className = "field";
    const tplLabel = document.createElement("label");
    tplLabel.textContent = "Starting template";
    const grid = document.createElement("div");
    grid.className = "template-grid";
    let selectedTemplate = "free";
    const cards = {};
    for (const [key, t] of Object.entries(BENCH_TEMPLATES)) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "template-card" + (key === selectedTemplate ? " sel" : "");
      card.innerHTML = `${templateIcon(key)}<span class="tname">${t.name}</span><span class="tdesc">${t.description}</span>`;
      card.addEventListener("click", () => {
        selectedTemplate = key;
        for (const [k, el] of Object.entries(cards)) el.classList.toggle("sel", k === key);
      });
      cards[key] = card;
      grid.appendChild(card);
    }
    tplField.append(tplLabel, grid);

    body.append(nameField, descField, waveField, tplField);

    const foot = document.createElement("div");
    foot.style.cssText = "display:flex;align-items:center;gap:8px;width:100%";
    const spacer = document.createElement("div");
    spacer.className = "spacer";
    spacer.textContent = "Saved in this browser. You can add, drag and re-angle parts after creating it.";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "mini-btn";
    cancel.textContent = "Cancel";
    const create = document.createElement("button");
    create.type = "button";
    create.className = "accent-btn";
    create.textContent = "Create setup";
    foot.append(spacer, cancel, create);

    const modal = this._modal({
      title: "Add a new setup",
      subtitle: "Start from a working layout, then make it yours.",
      body,
      footer: foot,
    });

    cancel.addEventListener("click", modal.close);
    const submit = () => {
      const rawWave = wave.value.trim();
      const wNum = Number(rawWave);
      if (rawWave === "" || !Number.isFinite(wNum) || wNum < 190 || wNum > 2500) {
        toast("Wavelength must be between 190 and 2500 nm", "err");
        wave.focus();
        wave.select?.();
        return;
      }
      const title = nameInput.value.trim() || "Untitled bench";
      const wavelength = wNum;
      const config = {
        id: makeId("setup"),
        title,
        description: desc.value.trim(),
        wavelength,
        power: 1.0,
        createdAt: Date.now(),
        components: cloneTemplate(selectedTemplate),
      };
      this.custom.push(config);
      this.saveCustom();
      this.renderSidebar();
      this.loadExperiment(config.id, { force: true });
      modal.close();
      toast(`Created “${title}”`);
    };
    create.addEventListener("click", submit);
    nameInput.addEventListener("keydown", (e) => { if (e.key === "Enter") submit(); });
  }

  confirmDelete(config) {
    const body = document.createElement("div");
    const p = document.createElement("p");
    p.style.cssText = "margin:0;font-size:12px;line-height:1.6;color:#93a6bc";
    p.textContent = `Delete “${config.title}”? The bench and all of its parts will be removed from this browser.`;
    body.appendChild(p);

    const foot = document.createElement("div");
    foot.style.cssText = "display:flex;align-items:center;gap:8px;width:100%";
    const spacer = document.createElement("div");
    spacer.className = "spacer";
    spacer.textContent = "This cannot be undone.";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "mini-btn";
    cancel.textContent = "Cancel";
    const del = document.createElement("button");
    del.type = "button";
    del.className = "mini-btn danger";
    del.textContent = "Delete setup";
    foot.append(spacer, cancel, del);

    const modal = this._modal({
      title: "Delete setup?",
      subtitle: "Remove a user-built bench.",
      body,
      footer: foot,
    });
    cancel.addEventListener("click", modal.close);
    del.addEventListener("click", () => {
      this.custom = this.custom.filter((c) => c.id !== config.id);
      this.saveCustom();
      if (this.currentId === config.id) {
        this.loadExperiment(DEFAULT_ID, { force: true });
      } else {
        this.renderSidebar();
      }
      modal.close();
      toast("Setup deleted");
    });
  }

  // Optional guided order of experiments. Nothing is shown until it is opened.
  openLearningPath() {
    const body = document.createElement("div");
    body.className = "path-list";

    const modal = this._modal({
      title: "Learning path",
      subtitle: "One suggested order for a first pass through the lab.",
      body,
    });

    LEARNING_PATH.forEach((step, i) => {
      const known = !!this.findClass(step.id);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "path-step";
      btn.disabled = !known;

      const num = document.createElement("span");
      num.className = "path-num";
      num.textContent = String(i + 1).padStart(2, "0");

      const wrap = document.createElement("span");
      wrap.className = "path-body";
      const title = document.createElement("span");
      title.className = "path-title";
      title.textContent = step.title;
      const goal = document.createElement("span");
      goal.className = "path-goal";
      goal.textContent = step.goal;
      const target = document.createElement("span");
      target.className = "path-target";
      target.textContent = known ? `open · ${step.id}` : "not available in this build";
      wrap.append(title, goal, target);
      btn.append(num, wrap);

      if (known) {
        btn.addEventListener("click", () => {
          modal.close();
          this.loadExperiment(step.id, { force: true });
          history.replaceState(null, "", `#${encodeURIComponent(step.id)}`);
        });
      }
      body.appendChild(btn);
    });

    const foot = document.createElement("div");
    foot.style.cssText = "display:flex;align-items:center;gap:10px;width:100%";
    const toggle = document.createElement("label");
    toggle.className = "path-toggle";
    const chk = document.createElement("input");
    chk.type = "checkbox";
    chk.checked = this.prefs.learnPath !== false;
    chk.addEventListener("change", () => {
      this.prefs.learnPath = chk.checked;
      this._savePrefs();
      this._syncPathButtons();
    });
    toggle.append(chk, document.createTextNode("Show the Learning path button on the home page"));
    const spacer = document.createElement("div");
    spacer.className = "spacer";
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "accent-btn";
    ok.textContent = "Close";
    ok.addEventListener("click", modal.close);
    foot.append(toggle, spacer, ok);
    document.querySelector(".modal-foot")?.appendChild(foot);
  }

  openHelp() {
    const body = document.createElement("div");
    body.innerHTML = `
      <div class="help-grid">
        <div class="help-card">
          <h4>Move around the bench</h4>
          <p>Left-drag orbits, scroll zooms, right-drag pans. Use the <span class="kbd">Persp</span> <span class="kbd">Top</span> <span class="kbd">Side</span> <span class="kbd">Focus</span> buttons for fixed views.</p>
        </div>
        <div class="help-card">
          <h4>Run the simulation</h4>
          <p><span class="kbd">Space</span> pauses and plays. <span class="kbd">Step</span> advances one frame. <span class="kbd">R</span> resets the parameters. The TIME slider slows or speeds the physics.</p>
        </div>
        <div class="help-card">
          <h4>Read the physics</h4>
          <p>Every readout and plot is computed live. Open the <strong>Theory</strong> tab for the equations, and watch the plot marker move as you drag a slider.</p>
        </div>
        <div class="help-card">
          <h4>Build your own bench</h4>
          <p>Press <em>Add new setup</em>, choose a template, then search the catalogue for any source, optic, crystal or electronic part. Click a part to edit its real parameters; drag it directly on the table.</p>
        </div>
        <div class="help-card">
          <h4>What is in the catalogue?</h4>
          <p>Gas, solid-state, diode, dye, fibre and supercontinuum sources; cavity, dichroic and curved mirrors; λ/8–λ plates; polarizers and PBS; prisms and gratings; χ⁽²⁾, laser, EO, AO and birefringent crystals; filters, irises, detectors and bench electronics.</p>
        </div>
        <div class="help-card">
          <h4>Keyboard</h4>
          <p><span class="kbd">1</span>–<span class="kbd">4</span> camera presets · <span class="kbd">/</span> search · <span class="kbd">Esc</span> close a dialog.</p>
        </div>
        <div class="help-card">
          <h4>Safety</h4>
          <p>This is a simulation. A real Class 4 laser can blind you instantly, even from a diffuse reflection. Never look into a beam or its specular reflection.</p>
        </div>
      </div>
    `;
    const foot = document.createElement("div");
    foot.style.cssText = "display:flex;align-items:center;gap:8px;width:100%";
    const spacer = document.createElement("div");
    spacer.className = "spacer";
    spacer.textContent = "LASERLAB 3D · MSc/PhD-style laser physics workbench";
    const ok = document.createElement("button");
    ok.type = "button";
    ok.className = "accent-btn";
    ok.textContent = "Got it";
    foot.append(spacer, ok);
    const modal = this._modal({
      title: "How to use LASERLAB 3D",
      subtitle: "Experiments, controls and shortcuts.",
      body,
      footer: foot,
    });
    ok.addEventListener("click", modal.close);
  }
}

// ---------------- boot ----------------
function registerOffline() {
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => { /* offline cache is optional */ });
  });
}

function boot() {
  const canvas = document.getElementById("scene");
  if (!canvas) return;
  registerOffline();
  try {
    // eslint-disable-next-line no-new
    new App();
  } catch (e) {
    console.error(e);
    toast("WebGL could not start. Try a browser with hardware acceleration.", "err", 9000);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
