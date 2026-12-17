// ============================================================
//  bench/ui.js — searchable catalogue + schema-driven editor
// ============================================================
import { TYPES, CATEGORIES } from "../catalog/index.js";
import { fmt } from "../physics.js";

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
};

function valueText(field, v) {
  const d = field.digits ?? 2;
  if (field.pct) return `${(Number(v) * 100).toFixed(d)}%`;
  if (field.unit) return `${Number(v).toFixed(d)} ${field.unit}`;
  if (typeof v === "number") return v.toFixed(d);
  return String(v ?? "");
}

export function renderBuilder(exp, host) {
  if (!host) return;
  host.innerHTML = "";
  exp._editorHost = host;

  const wrap = el("div", "builder");

  // ---------------- catalogue ----------------
  const searchRow = el("div", "catalog-search");
  const search = document.createElement("input");
  search.type = "search";
  search.className = "cat-search";
  search.placeholder = "Search sources, optics, crystals…";
  search.value = exp._catalogQuery || "";
  const count = el("div", "cat-count");
  searchRow.append(search, count);
  wrap.appendChild(searchRow);

  const scroll = el("div", "catalog-scroll");
  const catalog = el("div", "catalog");
  scroll.appendChild(catalog);
  wrap.appendChild(scroll);

  const drawCatalog = () => {
    catalog.innerHTML = "";
    const q = (exp._catalogQuery || "").trim().toLowerCase();
    const entries = Object.entries(TYPES).filter(([key, meta]) => {
      if (!q) return true;
      const hay = `${key} ${meta.name || ""} ${meta.short || ""} ${meta.keywords || ""} ${meta.cat || ""}`.toLowerCase();
      return q.split(/\s+/).every((tok) => hay.includes(tok));
    });
    count.textContent = `${entries.length} parts`;
    for (const cat of CATEGORIES) {
      const items = entries.filter(([, m]) => (m.cat || "utility") === cat.id);
      if (!items.length) continue;
      const group = el("div", "cat-group");
      const head = el("div", "cat-head");
      head.append(el("span", null, cat.name), el("em", null, String(items.length)));
      group.appendChild(head);
      const chips = el("div", "cat-chips");
      for (const [key, meta] of items) {
        const b = el("button", "add-chip", meta.short || meta.name);
        b.type = "button";
        b.title = `${meta.name || key} — ${meta.description || ""}`;
        b.addEventListener("click", () => exp._addComponent(key));
        chips.appendChild(b);
      }
      group.appendChild(chips);
      catalog.appendChild(group);
    }
    if (!entries.length) {
      catalog.appendChild(el("div", "builder-empty", "No catalogue entry matches that search."));
    }
  };
  drawCatalog();
  search.addEventListener("input", () => {
    exp._catalogQuery = search.value;
    drawCatalog();
  });

  // ---------------- part list ----------------
  const list = el("div", "builder-list");
  wrap.appendChild(list);

  const drawList = () => {
    list.innerHTML = "";
    if (!exp.comps.length) {
      list.appendChild(el("div", "builder-empty",
        "The bench is empty. Add a source and a screen, or start from a template in Add new setup."));
      return;
    }
    for (const comp of exp.comps) {
      const meta = TYPES[comp.type] || TYPES.mirror;
      const row = el("div", "comp-item" + (comp.id === exp.selectedId ? " sel" : ""));
      row.setAttribute("role", "button");
      row.tabIndex = 0;
      const dot = el("span", "comp-dot");
      dot.style.background = meta.color || "#8fa2b8";
      const name = el("span", "comp-name", comp.name || meta.name || comp.type);
      const pos = el("span", "comp-pos", `${Number(comp.x).toFixed(1)}, ${Number(comp.z).toFixed(1)}`);
      const del = el("button", "comp-x", "×");
      del.type = "button";
      del.title = "Remove this part";
      del.addEventListener("click", (e) => {
        e.stopPropagation();
        exp._removeComponent(comp.id);
      });
      row.append(dot, name, pos, del);
      row.addEventListener("click", () => exp._select(comp.id));
      row.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          exp._select(comp.id);
        }
      });
      list.appendChild(row);
    }
  };
  drawList();

  // ---------------- editor ----------------
  const ed = el("div", "comp-editor");
  wrap.appendChild(ed);
  const refs = new Map();
  const checks = new Map();

  const drawEditor = () => {
    ed.innerHTML = "";
    refs.clear();
    checks.clear();
    const sel = exp.comps.find((c) => c.id === exp.selectedId);
    if (!sel) {
      ed.appendChild(el("div", "builder-empty",
        "Select a part in the list or on the table to edit its real optical parameters."));
      return;
    }
    const meta = TYPES[sel.type] || TYPES.mirror;
    const title = el("div", "comp-editor-title", `Selected · ${sel.name || meta.name || sel.type}`);
    ed.appendChild(title);

    // Keep the description and conditional checkboxes in sync while a
    // slider is dragged (auto-tune, one-way mirrors, etc.).
    let desc = null;
    const syncDynamic = () => {
      if (desc) desc.innerHTML = meta.describe ? meta.describe(sel) : (meta.description || "");
      for (const [k, inp] of checks) inp.checked = !!sel[k];
    };

    // label
    const labelField = el("div", "field");
    labelField.appendChild(el("label", null, "Label"));
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = sel.name || "";
    nameInput.maxLength = 64;
    nameInput.addEventListener("input", () => {
      sel.name = nameInput.value;
      const node = exp.nodes[sel.id];
      if (node?.label) node.label.element.textContent = sel.name || meta.name || sel.type;
      drawList();
    });
    nameInput.addEventListener("change", () => exp._notify(true));
    labelField.appendChild(nameInput);
    ed.appendChild(labelField);

    const makeRange = (labelText, key, min, max, step, format, extra = {}) => {
      const field = el("div", "field field-range");
      const lab = el("label", null, labelText);
      const out = el("span", "field-value");
      out.textContent = format(Number(sel[key]));
      lab.appendChild(out);
      const input = document.createElement("input");
      input.type = "range";
      input.min = min;
      input.max = max;
      input.step = step;
      input.value = sel[key];
      input.addEventListener("input", () => {
        const v = Number(input.value);
        sel[key] = v;
        out.textContent = format(v);
        if (extra.onInput) extra.onInput(v);
        syncDynamic();
        drawList();
        exp._applyNodeTransform(sel);
        exp._updateSelector();
        exp._needsTrace = true;
        exp.refresh();
        // Refresh readouts, the plot and the insight immediately while the
        // slider is still being dragged, instead of waiting for the 120 ms
        // app tick. Saving is deferred to `change`.
        exp._notify(false, true);
      });
      input.addEventListener("change", () => {
        if (extra.rebuild) exp._rebuildNode(sel);
        exp._notify(true);
      });
      field.append(lab, input);
      if (extra.hint) field.appendChild(el("div", "hint-line", extra.hint));
      ed.appendChild(field);
      refs.set(key, { input, out, format });
      return { field, input, out };
    };

    // x / z / rot must stay first: the integration tests rely on x = first range.
    makeRange("Position x", "x", -5.5, 5.5, 0.05, (v) => v.toFixed(2));
    makeRange("Position z", "z", -3.6, 3.6, 0.05, (v) => v.toFixed(2));
    makeRange("Face angle", "rot", -180, 180, 1, (v) => `${v.toFixed(0)}°`);

    // schema fields
    for (const field of meta.fields || []) {
      if (field.when && !field.when(sel)) continue;
      if (field.type === "select") {
        const f = el("div", "field");
        f.appendChild(el("label", null, field.label));
        const select = document.createElement("select");
        for (const opt of field.options || []) {
          const o = document.createElement("option");
          o.value = String(opt.value);
          o.textContent = opt.label;
          if (String(sel[field.key]) === String(opt.value)) o.selected = true;
          select.appendChild(o);
        }
        select.addEventListener("change", () => {
          const match = (field.options || []).find((o) => String(o.value) === select.value);
          sel[field.key] = match ? match.value : select.value;
          meta.onChange?.(sel, field.key);
          syncDynamic();
          if (meta.rebuildOn?.includes(field.key)) exp._rebuildNode(sel);
          exp._needsTrace = true;
          exp.refresh();
          drawList();
          exp._notify(true);
          drawEditor();
        });
        f.appendChild(select);
        if (field.hint) f.appendChild(el("div", "hint-line", field.hint));
        ed.appendChild(f);
      } else if (field.type === "check") {
        const f = el("div", "field field-check");
        const lab = document.createElement("label");
        const input = document.createElement("input");
        input.type = "checkbox";
        input.checked = !!sel[field.key];
        checks.set(field.key, input);
        input.addEventListener("change", () => {
          sel[field.key] = input.checked;
          meta.onChange?.(sel, field.key);
          exp._needsTrace = true;
          exp.refresh();
          exp._notify(true);
          // Conditional fields (e.g. the one-way mirror controls) appear
          // or disappear with the checkbox, so rebuild the editor at once.
          drawEditor();
        });
        lab.append(input, document.createTextNode(" " + field.label));
        f.appendChild(lab);
        ed.appendChild(f);
      } else {
        makeRange(field.label, field.key, field.min, field.max, field.step ?? 0.01,
          (v) => valueText(field, v), {
            hint: field.hint,
            rebuild: meta.rebuildOn?.includes(field.key),
            onInput: () => meta.onChange?.(sel, field.key),
          });
      }
    }

    desc = el("div", "comp-desc");
    desc.innerHTML = meta.describe ? meta.describe(sel) : (meta.description || "");
    ed.appendChild(desc);

    const row = el("div", "btn-row");
    const dup = el("button", "mini-btn", "Duplicate");
    dup.type = "button";
    dup.addEventListener("click", () => exp._duplicateSelected());
    const rem = el("button", "mini-btn", "Remove");
    rem.type = "button";
    rem.addEventListener("click", () => exp._removeComponent(sel.id));
    row.append(dup, rem);
    ed.appendChild(row);
  };
  drawEditor();

  const sync = () => {
    const sel = exp.comps.find((c) => c.id === exp.selectedId);
    if (!sel) return;
    for (const [key, r] of refs) {
      const v = Number(sel[key]);
      r.input.value = v;
      r.out.textContent = r.format(v);
    }
    drawList();
  };

  wrap.appendChild(el("div", "drag-note",
    "Click a chip to add it · drag parts on the table · click a part to edit wavelength, power, glass, crystal, Jones state and electronics."));
  host.appendChild(wrap);

  exp._ui = { drawList, drawEditor, drawCatalog, sync };
}

export { fmt };
