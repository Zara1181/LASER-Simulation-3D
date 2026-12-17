# LASERLAB 3D

An interactive 3D laser-physics sandbox for undergraduate-to-graduate optics. Every experiment is a real-time simulation: move a mirror, rotate a waveplate or change a crystal temperature and the 3D apparatus, live readouts, plots and equations all respond together. A full optical-bench builder lets you assemble your own setup from a large real-world component catalogue.

## Run it

The app is a static ES-module site, so it needs to be served over HTTP (opening `index.html` directly will not work).

**Windows**

```bat
start.bat
```

**Any platform with Python 3**

```bash
cd laserlab-3d
python serve.py 8000
```

Then open <http://127.0.0.1:8000>. (On some Windows setups `localhost` can stall; the numeric address is more reliable.)

`serve.py` is a tiny static server with a large listen backlog and caching disabled. Plain `python -m http.server 8000` also works, but its default backlog can drop a few module requests when the browser opens the whole app at once.

No build step and no npm install. Three.js, KaTeX and the interface fonts are vendored under `vendor/`, so the app runs fully offline after the files are present. The only external asset is the official University of Kurdistan logo, stored locally at `assets/uok-logo.png`.

The app opens on the current experiment. The dark **home / welcome** page is available from the **Home** button in the top bar or at `#home`; **Enter the laboratory** returns to the bench you were using. The home page presents the University of Kurdistan–Iran crest and is authored by **Zardasht Kamaran**.

## Experiments

- **Resonators & gain** — Fabry–Pérot stability and modes, He–Ne gain/threshold, Q-switched pulse energy and peak power.
- **Interference & coherence** — Michelson fringes and visibility, Mach–Zehnder sample phase.
- **Diffraction & interference** — double slit, single slit, diffraction grating.
- **Beams & optics** — Gaussian beam and lens ABCD, thin-lens imaging, prism dispersion, optical fiber TIR / NA / V-number.
- **Polarization & nonlinear** — Jones calculus with waveplates and analyzer, second-harmonic generation with phase matching.

## Controls

- **Drag** orbits, **scroll** zooms, **right-drag** pans.
- **Space** pauses/plays, **Step** advances one frame, **R** resets.
- **1–4** camera presets; **/** focuses the experiment search; **Esc** closes dialogs.
- The **TIME** slider changes the simulation speed without changing the physics.
- Readouts and plots are computed from the current parameters and updated live.
- **Labels** toggles the in-scene annotations, **Share** copies a direct link to the current experiment, and each experiment has a camera preset row (Persp / Top / Side / Focus).
- **List** and **Panel** in the top bar show/hide the left experiment list and the right controls/data panel independently. Hiding both leaves the full canvas and the transport bar untouched; the choice is remembered between sessions. Below 1120 px the panels become slide-in drawers, opened from the two round buttons at the bottom corners and closed by tapping the dimmed stage.

## What each experiment does

Slider ranges are deliberately wide enough to leave the comfortable regime. For example, the Fabry–Pérot bench crosses into an unstable cavity, the He–Ne controls drop below threshold, the Q-switched laser can be run free-running, and the prism can be pushed into total internal reflection. Readouts switch to **—**, **TIR** or **<0.01** instead of printing meaningless very large or very small numbers.

The prism bench keeps its screen on the central 589 nm exit ray and turns it square to the beam, so the dispersed fan stays visible while the apex angle or glass is changed. The screen and readouts use the same Snell trace; the on-table fan is drawn with a small number of representative wavelengths.

## Custom benches

Press **Add new setup** in the top-right corner. Pick one of nine starter templates — Free bench, Corner fold, Interferometer, Focusing bench, Nd:YAG cavity, SHG bench, Polarization lab, Prism spectrometer and Grating spectrometer — or start from an empty bench, then name it and create it. Setups are stored in `localStorage` under `laserlab.customSetups.v1`.

Inside a custom bench:

- **Drag** any part directly on the optical table, or click it and edit its real parameters in the inspector. The inspector shows a searchable, grouped catalogue and a live top-down ray map.
- **Catalogue** — the palette holds 90 components grouped by family: sources (20 preset laser types from He–Ne to excimer, plus a custom laser whose media include Yb:KGW, and gain rods), mirrors & dumps (HR, output couplers, dichroics, retroreflectors, beam dumps), splitters & dispersers (beam splitters, polarizing splitters, etalons, reflection and transmission gratings), lenses, polarization (polarizers, λ/2 · λ/4 · λ/8 · variable waveplates, Faraday isolators), crystals (Nd:YAG, Ti:Sapphire, BBO, KDP, KTP, LBO, PPLN, LiNbO₃ and more), prisms (any apex/shape/glass), detectors, electronics (DC supplies, chillers) and utility optics (filters, irises).
- **Per-source control** — every laser carries its own wavelength, power, polarization, gain medium and emission spectrum. A display selector draws either one central beam or three parallel beams; the total output power is unchanged and each ray carries its share (a third in three-beam mode). The tracer carries power (mW), wavelength and a Jones vector through the whole path.
- **Real physics per element** — Snell refraction with Cauchy dispersion and total internal reflection through arbitrary prisms, the grating equation `mλ = d(sin θm − sin θi)`, thin-lens kicks, Jones calculus for polarizers and waveplates, dichroic/filter passbands, and χ⁽²⁾ conversion (SHG, THG, SFG, DFG, OPO/OPA) in nonlinear crystals with the full coupled-wave efficiency, angle/temperature acceptance and QPM phase mismatch described below.
- **Cavity mirrors** — ordinary mirrors reflect `R` and transmit `1 − R`, so an output coupler really delivers power to a detector. The **HR cavity optic** is a one-way input coupler: light entering from the chosen side passes through, while the circulating beam hitting the coated face reflects. This lets a source outside a linear resonator inject a beam while the cavity still resonates.
- **Immediate crystal edits** — changing a crystal material or matching scheme re-tunes the phase-matching angle / poling period at once (for example BiBO jumps straight to its 11.1° peak); every slider also refreshes the readouts, plot and inspector while it is being dragged, with no stale value.
- Screens render the spectrum of wavelengths that reach them, additively combining overlapping rays (three parallel beams of one wavelength paint one spot); detectors report collected power and either the dominant wavelength or the number of significant wavelengths. The bench is saved automatically.

### Live graph window

Custom benches have a **Graph** button in the top bar. It opens a non-modal, draggable window that samples the running experiment about 18 times per second and auto-plots while the bench plays. Pick a preset (detector power, harmonic power, efficiency, phase mismatch, …) or type any X and Y expressions using the available signals:

```
t  source_mW  detector_mW  harmonic_mW  harmonic_pct  eta_pct
phase_factor  delta_k_mm  lcoh_mm  pm_angle  temperature_C
period_um  segments  parts  wavelength_nm
```

Expressions may use `Math` functions (`sin`, `sqrt`, `log`, …). The graph clears on open, refits automatically, and can be cleared or closed without stopping the bench. It is shown only for custom setups, because built-in experiments have their own dedicated plots.

User setups appear under **My custom setups** in the sidebar and can be deleted with the × button. Older saved benches are migrated automatically: missing fields fall back to the catalogue defaults and legacy lasers inherit the config-level wavelength and power.

## Layout

```
index.html              app shell, local import map, home overlay
serve.py                static server with a large listen backlog
styles.css              dark optical-lab UI, responsive panels, graph & home
assets/uok-logo.png     official University of Kurdistan–Iran seal
vendor/                 local Three.js, KaTeX and web-font files (offline)
vendor/fonts/fonts.css  self-hosted Inter / Space Grotesk / JetBrains Mono
js/main.js              app controller, sidebar, transport, modals, panels, home routing, storage
js/scene.js             renderer, studio, optical table, camera rig, bloom
js/lab.js               optical components, mounts, animated photon beams
js/ui.js                inspector, controls, live plots, KaTeX
js/plotwindow.js        user-defined live graph window (expressions, sampling, canvas)
js/physics.js           constants, Gaussian/ABCD, Jones, 2D optics helpers
js/custom.js            custom bench: components, visuals, screen/detector rendering
js/bench/tracer.js      stateful 2D ray tracer (power, wavelength, Jones)
js/bench/geometry.js    geometry, prisms, gratings, dispersion, nonlinear estimates
js/bench/ui.js          searchable catalogue and schema-driven component editor
js/catalog/             media, crystals, fields, component types, presets/templates
js/experiments/         one module per experiment + registry
```

## Physics notes

Parameters are kept in SI units inside each experiment; the 3D scene uses its own scale mapping. The equations shown in the Theory tab are the same expressions that drive the readouts and plots. A few visual effects are deliberately exaggerated for legibility (fiber zig-zag angle, mirror travel, pulse-train width), and the interface says so where it matters.

### Nonlinear χ⁽²⁾ model

The bench tracer uses the coupled-wave result for three-wave mixing,

```
η = 8π² d_eff² L² I / (ε₀ c n₁² n₃ λ₁²) · sinc²(Δk L / 2)
```

where `I` is the **peak** pump intensity. A Gaussian focus is tracked through every lens and curved mirror (`w₀′ = λf/πw`), and pulsed sources carry a peak-power factor (Q-switched ×1200, mode-locked ×8000), so a focused, Q-switched beam converts far more efficiently than a continuous one. A walk-off factor `1/√(1 + (ρL/2w₀)²)` reduces the plane-wave result.

Phase matching is handled honestly per crystal:

- **Birefringent crystals** use real Sellmeier indices and the measured angular/temperature acceptance products. For **BiBO** (BiB₃O₆), Type-I SHG of 1064 → 532 nm is phase-matched at **11.1°** with `d_eff ≈ 3.0 pm/V`, a 2.32 mrad·cm angular acceptance, a 2.17 °C·cm temperature acceptance and 25.6 mrad walk-off. Detuning the angle or temperature by a few acceptance widths collapses the sinc² factor and the conversion.
- **QPM crystals** (PPLN, PPLT) synthesise the design poling period from the Sellmeier data, `Λ = λ / (2|n_e(2ω) − n_e(ω)|)` (≈6.8 µm for PPLN at 1064 nm), and compute `Δk = k₃ − k₁ − k₂ − 2π/Λ`. The inspector reports the actual `Δk`, coherence length `L_coh = π/|Δk|`, phase factor, status and efficiency.

The inspector and the live graph expose `η`, phase factor, `Δk`, `L_coh`, `d_eff`, the ideal angle/period and the acceptance widths, so the numbers can be checked against a nonlinear-optics text rather than trusted as animation.

## Verification

The site is exercised with headless Chrome / Playwright at 1280×900 and 900×800:

- all 35 built-in experiments load, render Theory with KaTeX, and report finite readouts and non-empty plots while sliders are swept;
- the full 90-component catalogue adds every part without errors, and the base chips (Lens, Mirror, Detector, Screen, Beam splitter) stay unique;
- the SHG, polarization, prism and grating templates produce the expected physics — the SHG bench detects the frequency-doubled beam (532 nm alongside the 1064 nm fundamental), the polarization bench attenuates through crossed waveplates, and both spectrometers deliver a full 430–670 nm spectrum to their screens with zero total-internal-reflection artefacts;
- catalogue search, add, drag, save/reload persistence and legacy-setup migration all work through `localStorage`;
- the responsive layout switches to off-canvas sidebars below 1120 px and the builder modal fits the viewport;
- the desktop **List** / **Panel** switches hide and restore the side panels independently, including both at once;
- the home overlay opens from the top bar and `#home`, shows the university crest and the author credit, and **Enter the laboratory** returns to the previous bench;
- the custom-bench live graph opens only for custom setups, samples while the bench runs, accepts custom X/Y expressions, and closes/reopens cleanly;
- the beam-display selector changes only the number of parallel rays: one-beam and three-beam modes deliver the same total power to a detector, and every ray keeps the source wavelength;
- browser console and page errors are collected during the run and must stay empty.

## Safety

This is a simulation. A real Class 4 laser can cause permanent eye damage from a direct beam or even a specular reflection. Never look into a laser beam or its reflection, and always follow your laboratory's laser-safety rules.
