/* =====================================================================
   WaveLab — Main Application Controller
   Wires UI views, real-time variable sliders, physics coupling,
   Equation Studio with auto-detected variables, Wave Library,
   Comparison Matrix, persistence, sharing, and animation loop.
   ===================================================================== */
(function () {
  'use strict';

  const LAYER_COLORS = ['#22d3ee', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#60a5fa'];
  const STORAGE_KEY_SAVED = 'wavelab_saved_waves_v1';
  const STORAGE_KEY_THEME = 'wavelab_theme_v1';

  const { WAVES, EQUATION_SNIPPETS, MATH_CHIPS, CATEGORIES } = window.WAVE_DATA;

  const state = {
    view: 'explore',          // 'explore' | 'equation' | 'library' | 'compare'
    mode: 'preset',           // 'preset' | 'equation'
    activeWave: WAVES[0],
    params: {},
    coupling: 'free',         // 'free' | 'constV' | 'constL'
    lockedSpeed: 2.4,
    lockedLambda: 4.0,
    plotMode: 'space',        // 'space' | 'dual' | 'field2d'
    playing: true,
    t: 0,
    simSpeed: 1.0,
    xRange: 12,
    probeX: 0,
    showProbeMarker: false,
    opts: {
      particles: true,
      annotations: true,
      envelope: true,
      grid: true,
      trail: false,
    },
    hover: { active: false, px: 0, py: 0 },
    // Equation Studio
    showSum: true,
    activeLayerIdx: 0,
    equationLayers: [
      { id: 1, expr: 'A * sin(k*x - w*t)', color: LAYER_COLORS[0], visible: true, compiled: null },
      { id: 2, expr: '0.5 * sin(2*k*x + 0.8*w*t)', color: LAYER_COLORS[1], visible: false, compiled: null },
    ],
    customVarMeta: {
      A: { min: -3, max: 3, step: 0.05, value: 1.4 },
      k: { min: 0.2, max: 10, step: 0.1, value: 1.6 },
      w: { min: -8, max: 8, step: 0.1, value: 2.8 },
    },
    customVarValues: { A: 1.4, k: 1.6, w: 2.8 },
    // Library
    libraryCategory: 'All',
    librarySearch: '',
    savedWaves: [],
    nextLayerId: 3,
  };

  let renderer = null;
  let audio = null;
  let lastFrameTs = null;
  let toastTimer = null;

  // ======================== Initialization ========================
  function init() {
    loadTheme();
    loadSavedWaves();

    const canvas = document.getElementById('waveCanvas');
    renderer = new window.WaveRenderer(canvas);
    audio = new window.WaveAudio();

    populateQuickSelect();
    renderInsertChips();
    renderSnippets();
    renderFilterBar();

    // Load from URL hash if present, else load default sine wave
    if (!loadFromHash()) {
      selectPresetWave(WAVES[0].id, false);
    }
    compileAllLayers();
    renderEquationLayers();
    syncCustomVarSliders();
    renderLibrary();
    renderCompareTable();
    bindEvents();

    window.addEventListener('resize', () => {
      renderer.resize();
      renderer.render(state);
    });

    lastFrameTs = performance.now();
    requestAnimationFrame(loop);
  }

  function loadTheme() {
    const saved = localStorage.getItem(STORAGE_KEY_THEME);
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  }

  function loadSavedWaves() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SAVED);
      state.savedWaves = raw ? JSON.parse(raw) : [];
    } catch {
      state.savedWaves = [];
    }
    updateLibraryCount();
  }

  function persistSavedWaves() {
    try {
      localStorage.setItem(STORAGE_KEY_SAVED, JSON.stringify(state.savedWaves));
    } catch {}
    updateLibraryCount();
  }

  function updateLibraryCount() {
    const el = document.getElementById('libraryCount');
    if (el) el.textContent = String(WAVES.length + state.savedWaves.length);
  }

  // ======================== View Switching ========================
  function switchView(view) {
    state.view = view;
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      const active = btn.dataset.view === view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const stage = document.getElementById('workspaceStage');
    const lib = document.getElementById('viewLibrary');
    const cmp = document.getElementById('viewCompare');
    const pExplore = document.getElementById('panelExplore');
    const pEq = document.getElementById('panelEquation');

    stage.classList.toggle('hidden', view === 'library' || view === 'compare');
    lib.classList.toggle('hidden', view !== 'library');
    cmp.classList.toggle('hidden', view !== 'compare');

    if (view === 'explore') {
      state.mode = 'preset';
      pExplore.classList.remove('hidden');
      pEq.classList.add('hidden');
      updateBannerAndInfo();
      renderer.resize();
    } else if (view === 'equation') {
      state.mode = 'equation';
      pExplore.classList.add('hidden');
      pEq.classList.remove('hidden');
      updateBannerAndInfo();
      renderer.resize();
    } else if (view === 'library') {
      renderLibrary();
    } else if (view === 'compare') {
      renderCompareTable();
    }
    syncModeHint();
    syncAudio();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // ======================== Preset Wave Selection ========================
  function selectPresetWave(waveId, switchTab = true) {
    const found = WAVES.find((w) => w.id === waveId);
    if (!found) return;
    state.activeWave = found;
    state.mode = 'preset';
    state.params = {};
    for (const pr of found.params) state.params[pr.key] = pr.value;
    state.lockedSpeed = (state.params.f || 0.5) * (state.params.lambda || 4);
    state.lockedLambda = state.params.lambda || 4;

    if (found.defaultPlotMode) {
      setPlotMode(found.defaultPlotMode);
    }

    const qSelect = document.getElementById('quickWaveSelect');
    if (qSelect) qSelect.value = found.id;

    // Show coupling toggle only for waves with both f and lambda
    const hasFL = found.params.some((x) => x.key === 'f') && found.params.some((x) => x.key === 'lambda');
    document.getElementById('couplingBox').classList.toggle('hidden', !hasFL);

    renderPresetSliders();
    document.querySelectorAll('#slidersContainer [data-key="lambda"]').forEach((el) => {
      el.disabled = state.coupling === 'constL';
    });
    updateBannerAndInfo();
    updateMetrics();
    renderer.resetHistory();

    if (switchTab) switchView('explore');
    syncAudio();
  }

  function populateQuickSelect() {
    const sel = document.getElementById('quickWaveSelect');
    sel.innerHTML = '';
    const groups = {};
    for (const w of WAVES) {
      if (!groups[w.category]) groups[w.category] = [];
      groups[w.category].push(w);
    }
    Object.entries(groups).forEach(([cat, items]) => {
      const og = document.createElement('optgroup');
      og.label = cat;
      items.forEach((w) => {
        const opt = document.createElement('option');
        opt.value = w.id;
        opt.textContent = w.name;
        og.appendChild(opt);
      });
      sel.appendChild(og);
    });
  }

  function renderPresetSliders() {
    const container = document.getElementById('slidersContainer');
    container.innerHTML = '';

    for (const pr of state.activeWave.params) {
      const val = state.params[pr.key];
      const item = document.createElement('div');
      item.className = 'slider-item';
      item.innerHTML = `
        <div class="slider-top">
          <span class="slider-name">
            <span class="var-badge">${escapeHtml(pr.symbol)}</span>
            ${escapeHtml(pr.label)}
          </span>
          <input class="slider-num" type="number" step="${pr.step}" value="${val}" data-key="${pr.key}" aria-label="${escapeHtml(pr.label)} value" />
        </div>
        <input type="range" min="${pr.min}" max="${pr.max}" step="${pr.step}" value="${val}" data-key="${pr.key}" aria-label="${escapeHtml(pr.label)}" />
        <div class="slider-bounds"><span>${pr.min}</span><span>${pr.max}</span></div>
        ${pr.desc ? `<div class="slider-desc">${escapeHtml(pr.desc)}</div>` : ''}
      `;
      container.appendChild(item);

      const range = item.querySelector('input[type="range"]');
      const num = item.querySelector('input[type="number"]');

      const applyVal = (raw) => {
        let v = parseFloat(raw);
        if (!Number.isFinite(v)) return;
        if (pr.key === 'n' || pr.key === 'N') v = Math.round(v);
        state.params[pr.key] = v;
        handleCoupling(pr.key, v);
        syncSliderInputs();
        updateBannerEquationOnly();
        updateMetrics();
        syncAudio();
      };

      range.addEventListener('input', (e) => applyVal(e.target.value));
      num.addEventListener('input', (e) => applyVal(e.target.value));
    }
  }

  function handleCoupling(changedKey, newVal) {
    if (state.coupling === 'free') return;
    if (changedKey !== 'f' && changedKey !== 'lambda') return;
    if (!('f' in state.params) || !('lambda' in state.params)) return;

    if (state.coupling === 'constV') {
      if (changedKey === 'f' && newVal > 0.05) {
        const nextLam = Math.max(0.6, Math.min(12, state.lockedSpeed / newVal));
        state.params.lambda = Number(nextLam.toFixed(2));
      } else if (changedKey === 'lambda' && newVal > 0.2) {
        const nextF = Math.max(0.08, Math.min(4.0, state.lockedSpeed / newVal));
        state.params.f = Number(nextF.toFixed(2));
      }
    } else if (state.coupling === 'constL' && changedKey === 'lambda') {
      state.params.lambda = state.lockedLambda;
    }
  }

  function syncSliderInputs() {
    document.querySelectorAll('#slidersContainer .slider-item').forEach((item) => {
      const range = item.querySelector('input[type="range"]');
      const num = item.querySelector('input[type="number"]');
      const key = range.dataset.key;
      const val = state.params[key];
      if (val === undefined) return;
      range.value = val;
      if (document.activeElement !== num) num.value = Number(val.toFixed(3));
    });
  }

  // ======================== Banner, Metrics & Properties ========================
  function updateBannerAndInfo() {
    const titleEl = document.getElementById('activeWaveTitle');
    const badgesEl = document.getElementById('activeWaveBadges');
    const infoCard = document.getElementById('waveInfoCard');

    if (state.mode === 'equation') {
      titleEl.textContent = 'Custom Equation Studio';
      badgesEl.innerHTML = `
        <span class="badge cyan">Interactive Lab</span>
        <span class="badge violet">${state.equationLayers.filter((l) => l.visible).length} active layer(s)</span>
        <span class="badge green">Live Parser</span>
      `;
      infoCard.querySelector('#infoDescription').textContent =
        'Write any mathematical wave equation using x, t (and y in 2D Field view). Built-in helpers include sin, cos, exp, gauss, sinc, sech, sq, tri, saw, pulse, step, rect, fourier_sq, fourier_tri, and fourier_saw. Unknown variable names automatically become live sliders on the right.';
      infoCard.querySelector('#infoExamples').innerHTML =
        ['y = A*sin(k*x - w*t)', '2D: sin(k*sqrt(x^2+y^2) - w*t)', 'Implicit multiply: 2sin(3x - t)', 'Greek symbols: π, ω, φ, λ']
          .map((ex) => `<span class="example-chip mono">${escapeHtml(ex)}</span>`)
          .join('');
      infoCard.querySelector('#infoPropList').innerHTML = `
        <dt>Operators</dt><dd class="mono">+ − * / ^ ( )</dd>
        <dt>Constants</dt><dd class="mono">pi (π), tau (τ), e</dd>
        <dt>Coordinates</dt><dd class="mono">x, y (2D), r = √(x²+y²), t</dd>
        <dt>Superposition</dt><dd>Enable Σ yᵢ to sum multiple layers</dd>
      `;
      infoCard.querySelector('#infoMathNote').textContent =
        'Safe recursive-descent math parser (no eval). Tip: click "Save Wave" to store your equation in the Wave Library for quick recall later!';
      updateBannerEquationOnly();
      updateMetrics();
      return;
    }

    const w = state.activeWave;
    titleEl.textContent = w.name;
    badgesEl.innerHTML = `
      <span class="badge cyan">${escapeHtml(w.category)}</span>
      <span class="badge violet">${escapeHtml(w.motion)}</span>
      <span class="badge green">${escapeHtml(w.periodicity)}</span>
      <span class="badge amber">${escapeHtml(w.linearity)}</span>
    `;

    document.getElementById('infoDescription').textContent = w.description;
    document.getElementById('infoExamples').innerHTML = w.examples
      .map((ex) => `<span class="example-chip">${escapeHtml(ex)}</span>`)
      .join('');
    document.getElementById('infoPropList').innerHTML = `
      <dt>Motion Type</dt><dd>${escapeHtml(w.motion)}</dd>
      <dt>Periodicity</dt><dd>${escapeHtml(w.periodicity)}</dd>
      <dt>Medium</dt><dd>${escapeHtml(w.medium)}</dd>
      <dt>Dispersion</dt><dd>${escapeHtml(w.dispersion)}</dd>
      <dt>Key Trait</dt><dd>${escapeHtml(w.keyProperty)}</dd>
    `;
    document.getElementById('infoMathNote').textContent = w.mathNote;
    updateBannerEquationOnly();
  }

  function updateBannerEquationOnly() {
    const label = document.querySelector('#liveEquationBar .eq-label');
    const code = document.getElementById('activeFormulaDisplay');
    if (state.mode === 'equation') {
      const visible = state.equationLayers.filter((l) => l.visible && l.expr.trim());
      label.textContent = state.plotMode === 'field2d' ? 'z(x,y,t) =' : 'y(x,t) =';
      if (visible.length === 0) code.textContent = '0';
      else if (visible.length === 1 || !state.showSum) code.textContent = visible.map((l) => l.expr).join('  |  ');
      else code.textContent = visible.map((l) => `(${l.expr})`).join(' + ');
      return;
    }
    const w = state.activeWave;
    label.textContent = state.plotMode === 'field2d' ? 'z(x,y,t) =' : 'y(x,t) =';
    code.textContent = typeof w.liveFormula === 'function' ? w.liveFormula(state.params) : w.formulaText;
  }

  function updateMetrics() {
    const fmt = (val, unit = '') => (Number.isFinite(val) ? `${val.toFixed(2)}${unit}` : '—');
    if (state.mode === 'equation') {
      // Sample current equation numerically across window for live P2P & RMS
      let minY = Infinity;
      let maxY = -Infinity;
      let sqSum = 0;
      const n = 200;
      for (let i = 0; i < n; i++) {
        const x = -state.xRange / 2 + (i / (n - 1)) * state.xRange;
        const y = renderer.evalPrimary(state, x, state.t);
        if (!Number.isFinite(y)) continue;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sqSum += y * y;
      }
      const p2p = Number.isFinite(minY) ? maxY - minY : NaN;
      const rms = Math.sqrt(sqSum / n);
      const k = state.customVarValues.k;
      const w = state.customVarValues.w;
      const lam = Number.isFinite(k) && Math.abs(k) > 0.01 ? (2 * Math.PI) / Math.abs(k) : NaN;
      const f = Number.isFinite(w) ? Math.abs(w) / (2 * Math.PI) : NaN;
      document.getElementById('mLambda').textContent = fmt(lam, ' m');
      document.getElementById('mFreq').textContent = fmt(f, ' Hz');
      document.getElementById('mPeriod').textContent = fmt(f > 0.001 ? 1 / f : NaN, ' s');
      document.getElementById('mSpeed').textContent = fmt(Number.isFinite(f) && Number.isFinite(lam) ? f * lam : NaN, ' m/s');
      document.getElementById('mP2P').textContent = fmt(p2p);
      document.getElementById('mRMS').textContent = fmt(rms);
      document.getElementById('mOmegaK').textContent = Number.isFinite(w) && Number.isFinite(k) ? `${w.toFixed(2)} / ${k.toFixed(2)}` : 'custom';
      return;
    }

    const d = state.activeWave.derived(state.params);
    document.getElementById('mLambda').textContent = fmt(d.lambda, ' m');
    document.getElementById('mFreq').textContent = fmt(d.f, ' Hz');
    document.getElementById('mPeriod').textContent = fmt(d.T, ' s');
    document.getElementById('mSpeed').textContent = fmt(d.speed, ' m/s');
    document.getElementById('mP2P').textContent = fmt(d.p2p);
    document.getElementById('mRMS').textContent = fmt(d.rms);
    document.getElementById('mOmegaK').textContent = Number.isFinite(d.w) && Number.isFinite(d.k)
      ? `${d.w.toFixed(2)} / ${d.k.toFixed(2)}`
      : (d.extra || '—');
  }

  // ======================== Equation Studio ========================
  function compileAllLayers() {
    const discovered = new Set();
    for (const layer of state.equationLayers) {
      layer.compiled = window.WaveMath.compile(layer.expr);
      if (layer.compiled.ok) {
        layer.compiled.variables.forEach((v) => discovered.add(v));
      }
    }
    // Ensure metadata exists for every discovered custom variable
    for (const name of discovered) {
      if (!state.customVarMeta[name]) {
        const defaults = guessVarDefaults(name);
        state.customVarMeta[name] = defaults;
        state.customVarValues[name] = defaults.value;
      }
    }
    return Array.from(discovered);
  }

  function guessVarDefaults(name) {
    const lower = name.toLowerCase();
    if (lower === 'a' || lower === 'amp' || lower === 'e0') return { min: -3, max: 3, step: 0.05, value: 1.4 };
    if (lower === 'n') return { min: 1, max: 25, step: 1, value: 5 };
    if (lower === 'f' || lower.startsWith('f')) return { min: 0, max: 5, step: 0.05, value: 0.8 };
    if (lower === 'k' || lower.startsWith('k')) return { min: 0.1, max: 10, step: 0.1, value: 2.0 };
    if (lower === 'w' || lower.startsWith('w')) return { min: -10, max: 10, step: 0.1, value: 3.0 };
    if (lower === 'lambda' || lower === 'l') return { min: 0.5, max: 12, step: 0.1, value: 4.0 };
    if (lower === 'phi' || lower === 'phase') return { min: -3.14, max: 3.14, step: 0.05, value: 0 };
    if (lower === 'sigma' || lower === 'width') return { min: 0.2, max: 5, step: 0.05, value: 1.2 };
    if (lower === 'gamma' || lower === 'decay' || lower === 'alpha') return { min: 0, max: 2, step: 0.02, value: 0.25 };
    if (lower === 'duty') return { min: 0.05, max: 0.95, step: 0.01, value: 0.3 };
    if (lower === 'd') return { min: 0, max: 6, step: 0.1, value: 2.0 };
    return { min: -5, max: 5, step: 0.05, value: 1.0 };
  }

  function renderEquationLayers() {
    const list = document.getElementById('equationLayersList');
    list.innerHTML = '';

    state.equationLayers.forEach((layer, idx) => {
      const card = document.createElement('div');
      const invalid = layer.compiled && !layer.compiled.ok;
      card.className = `layer-card${invalid ? ' invalid' : ''}${idx === state.activeLayerIdx ? ' focused' : ''}`;
      card.innerHTML = `
        <div class="layer-head">
          <span class="layer-swatch" style="background:${layer.color}" title="Cycle color"></span>
          <span class="layer-name">y${idx + 1}(x,t) =</span>
          <button class="layer-vis-btn${layer.visible ? '' : ' off'}" title="Toggle visibility">${layer.visible ? '👁' : '🚫'}</button>
          ${state.equationLayers.length > 1 ? '<button class="layer-del-btn" title="Remove layer">✕</button>' : ''}
        </div>
        <textarea class="layer-input" rows="2" spellcheck="false" placeholder="e.g. A * sin(k*x - w*t)">${escapeHtml(layer.expr)}</textarea>
        ${invalid ? `<div class="layer-error">⚠ ${escapeHtml(layer.compiled.error)}</div>` : ''}
      `;

      const textarea = card.querySelector('.layer-input');
      const visBtn = card.querySelector('.layer-vis-btn');
      const delBtn = card.querySelector('.layer-del-btn');
      const swatch = card.querySelector('.layer-swatch');

      textarea.addEventListener('focus', () => {
        state.activeLayerIdx = idx;
        document.querySelectorAll('.layer-card').forEach((c, i) => c.classList.toggle('focused', i === idx));
      });

      textarea.addEventListener('input', (e) => {
        layer.expr = e.target.value;
        layer.compiled = window.WaveMath.compile(layer.expr);
        card.classList.toggle('invalid', !layer.compiled.ok);
        const existingErr = card.querySelector('.layer-error');
        if (!layer.compiled.ok) {
          if (existingErr) existingErr.textContent = `⚠ ${layer.compiled.error}`;
          else {
            const errEl = document.createElement('div');
            errEl.className = 'layer-error';
            errEl.textContent = `⚠ ${layer.compiled.error}`;
            card.appendChild(errEl);
          }
        } else if (existingErr) {
          existingErr.remove();
        }
        compileAllLayers();
        syncCustomVarSliders();
        updateBannerEquationOnly();
        updateMetrics();
        syncAudio();
      });

      visBtn.addEventListener('click', () => {
        layer.visible = !layer.visible;
        renderEquationLayers();
        updateBannerAndInfo();
        syncAudio();
      });

      if (delBtn) {
        delBtn.addEventListener('click', () => {
          state.equationLayers.splice(idx, 1);
          state.activeLayerIdx = Math.max(0, Math.min(state.activeLayerIdx, state.equationLayers.length - 1));
          compileAllLayers();
          renderEquationLayers();
          syncCustomVarSliders();
          updateBannerAndInfo();
          syncAudio();
        });
      }

      swatch.addEventListener('click', () => {
        const ci = LAYER_COLORS.indexOf(layer.color);
        layer.color = LAYER_COLORS[(ci + 1) % LAYER_COLORS.length];
        swatch.style.background = layer.color;
      });

      list.appendChild(card);
    });
  }

  function syncCustomVarSliders() {
    const vars = compileAllLayers();
    const container = document.getElementById('customSlidersContainer');
    const hint = document.getElementById('noCustomVarsHint');
    container.innerHTML = '';

    hint.classList.toggle('hidden', vars.length > 0);
    if (vars.length === 0) return;

    vars.forEach((name) => {
      const meta = state.customVarMeta[name];
      const val = state.customVarValues[name] ?? meta.value;
      const item = document.createElement('div');
      item.className = 'slider-item';
      item.innerHTML = `
        <div class="slider-top">
          <span class="slider-name"><span class="var-badge">${escapeHtml(name)}</span></span>
          <input class="slider-num" type="number" step="${meta.step}" value="${val}" />
        </div>
        <input type="range" min="${meta.min}" max="${meta.max}" step="${meta.step}" value="${val}" />
        <div class="slider-range-edit">
          <span>min</span><input type="number" class="min-edit" value="${meta.min}" step="any" />
          <span>max</span><input type="number" class="max-edit" value="${meta.max}" step="any" />
        </div>
      `;

      const range = item.querySelector('input[type="range"]');
      const num = item.querySelector('.slider-num');
      const minEd = item.querySelector('.min-edit');
      const maxEd = item.querySelector('.max-edit');

      const setVal = (raw) => {
        const v = parseFloat(raw);
        if (!Number.isFinite(v)) return;
        state.customVarValues[name] = v;
        range.value = v;
        if (document.activeElement !== num) num.value = Number(v.toFixed(3));
        updateMetrics();
        syncAudio();
      };

      range.addEventListener('input', (e) => setVal(e.target.value));
      num.addEventListener('input', (e) => setVal(e.target.value));

      minEd.addEventListener('change', (e) => {
        const m = parseFloat(e.target.value);
        if (Number.isFinite(m) && m < meta.max) {
          meta.min = m;
          range.min = m;
        }
      });
      maxEd.addEventListener('change', (e) => {
        const m = parseFloat(e.target.value);
        if (Number.isFinite(m) && m > meta.min) {
          meta.max = m;
          range.max = m;
        }
      });

      container.appendChild(item);
    });
  }

  function renderInsertChips() {
    const el = document.getElementById('insertChips');
    el.innerHTML = '';
    MATH_CHIPS.forEach((chip) => {
      const btn = document.createElement('button');
      btn.className = 'math-chip';
      btn.type = 'button';
      btn.textContent = chip.label;
      btn.addEventListener('click', () => {
        const idx = state.activeLayerIdx;
        const textareas = document.querySelectorAll('.layer-input');
        const ta = textareas[idx];
        if (!ta) return;
        const start = ta.selectionStart ?? ta.value.length;
        const end = ta.selectionEnd ?? ta.value.length;
        const before = ta.value.slice(0, start);
        const after = ta.value.slice(end);
        ta.value = before + chip.insert + after;
        ta.focus();
        const cursor = start + chip.insert.length;
        ta.setSelectionRange(cursor, cursor);
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      });
      el.appendChild(btn);
    });
  }

  function renderSnippets() {
    const el = document.getElementById('snippetList');
    el.innerHTML = '';
    EQUATION_SNIPPETS.forEach((sn) => {
      const btn = document.createElement('button');
      btn.className = 'snippet-btn';
      btn.type = 'button';
      btn.innerHTML = `<span>${escapeHtml(sn.name)}</span><code>${escapeHtml(sn.expr)}</code>`;
      btn.addEventListener('click', () => {
        const idx = Math.max(0, Math.min(state.activeLayerIdx, state.equationLayers.length - 1));
        state.equationLayers[idx].expr = sn.expr;
        state.equationLayers[idx].visible = true;
        if (sn.vars) {
          Object.entries(sn.vars).forEach(([k, v]) => {
            if (!state.customVarMeta[k]) state.customVarMeta[k] = guessVarDefaults(k);
            state.customVarValues[k] = v;
            state.customVarMeta[k].value = v;
          });
        }
        if (sn.name.startsWith('2D')) setPlotMode('field2d');
        else if (state.plotMode === 'field2d') setPlotMode('space');

        compileAllLayers();
        renderEquationLayers();
        syncCustomVarSliders();
        updateBannerAndInfo();
        updateMetrics();
        syncAudio();
        showToast(`Loaded "${sn.name}" into Equation Studio`);
      });
      el.appendChild(btn);
    });
  }

  function sendCurrentWaveToEquationStudio() {
    const w = state.activeWave;
    const expr = w.customTemplate || 'A * sin(k*x - w*t)';
    state.equationLayers = [
      { id: state.nextLayerId++, expr, color: w.color || LAYER_COLORS[0], visible: true, compiled: null },
    ];
    state.activeLayerIdx = 0;
    // Carry over matching current variable values
    Object.entries(state.params).forEach(([k, v]) => {
      const meta = state.activeWave.params.find((p) => p.key === k);
      state.customVarMeta[k] = meta
        ? { min: meta.min, max: meta.max, step: meta.step, value: v }
        : guessVarDefaults(k);
      state.customVarValues[k] = v;
    });
    compileAllLayers();
    renderEquationLayers();
    syncCustomVarSliders();
    switchView('equation');
    showToast(`Sent ${w.name} to Equation Studio`);
  }

  // ======================== Wave Library ========================
  function renderFilterBar() {
    const bar = document.getElementById('libraryFilterBar');
    bar.innerHTML = '';
    CATEGORIES.forEach((cat) => {
      const btn = document.createElement('button');
      btn.className = `filter-chip${state.libraryCategory === cat ? ' active' : ''}`;
      btn.textContent = cat === 'Saved' ? `My Saved (${state.savedWaves.length})` : cat;
      btn.addEventListener('click', () => {
        state.libraryCategory = cat;
        renderFilterBar();
        renderLibrary();
      });
      bar.appendChild(btn);
    });
  }

  function renderLibrary() {
    renderFilterBar();
    const grid = document.getElementById('waveLibraryGrid');
    grid.innerHTML = '';
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    const q = state.librarySearch.trim().toLowerCase();

    const savedAsCards = state.savedWaves.map((sw) => ({
      ...sw,
      isSaved: true,
      category: 'Saved',
      motion: sw.plotMode === 'field2d' ? '2D Custom' : 'Custom Equation',
      periodicity: 'User-defined',
      formulaText: sw.layers.map((l) => l.expr).join(' + '),
      defaultPlotMode: sw.plotMode || 'space',
      color: sw.layers[0]?.color || '#22d3ee',
      eval1D(x, t) {
        let sum = 0;
        for (const l of sw.layers) {
          if (!l.visible) continue;
          const comp = window.WaveMath.compile(l.expr);
          if (comp.ok) {
            const val = comp.evaluate({ x, y: 0, t, r: Math.abs(x), ...sw.vars });
            if (Number.isFinite(val)) sum += val;
          }
        }
        return sum;
      },
      eval2D(x, y, t) {
        let sum = 0;
        for (const l of sw.layers) {
          if (!l.visible) continue;
          const comp = window.WaveMath.compile(l.expr);
          if (comp.ok) {
            const val = comp.evaluate({ x, y, t, r: Math.hypot(x, y), ...sw.vars });
            if (Number.isFinite(val)) sum += val;
          }
        }
        return sum;
      },
    }));

    const pool = [...WAVES, ...savedAsCards];
    const filtered = pool.filter((w) => {
      const catOk = state.libraryCategory === 'All' || w.category === state.libraryCategory;
      if (!catOk) return false;
      if (!q) return true;
      const hay = `${w.name} ${w.category} ${w.description} ${w.formulaText} ${w.motion} ${w.keyProperty || ''} ${(w.examples || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-hint" style="grid-column: 1 / -1;">${
        state.libraryCategory === 'Saved'
          ? 'No saved custom waves yet. Build one in Equation Studio and click "Save Wave"!'
          : 'No waves matched your search.'
      }</div>`;
      return;
    }

    filtered.forEach((w) => {
      const card = document.createElement('article');
      card.className = `wave-card${state.mode === 'preset' && state.activeWave.id === w.id ? ' active' : ''}`;
      card.innerHTML = `
        <div class="wave-card-preview">
          <canvas></canvas>
          <span class="wave-card-cat">${escapeHtml(w.category)}</span>
          ${w.isSaved ? '<button class="wave-card-del" title="Delete saved wave">✕</button>' : ''}
        </div>
        <div class="wave-card-body">
          <h3>${escapeHtml(w.name)}</h3>
          <div class="wave-card-eq">${escapeHtml(w.formulaText)}</div>
          <p class="wave-card-desc">${escapeHtml(w.description || 'Custom user wave equation.')}</p>
          <div class="wave-card-tags">
            <span class="mini-tag">${escapeHtml(w.motion)}</span>
            <span class="mini-tag">${escapeHtml(w.periodicity)}</span>
            ${w.linearity ? `<span class="mini-tag">${escapeHtml(w.linearity)}</span>` : ''}
          </div>
        </div>
      `;

      const delBtn = card.querySelector('.wave-card-del');
      if (delBtn) {
        delBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          state.savedWaves = state.savedWaves.filter((item) => item.id !== w.id);
          persistSavedWaves();
          renderLibrary();
          showToast('Deleted saved wave');
        });
      }

      card.addEventListener('click', () => {
        if (w.isSaved) {
          state.equationLayers = w.layers.map((l) => ({ ...l, id: state.nextLayerId++, compiled: null }));
          state.customVarValues = { ...w.vars };
          Object.entries(w.vars || {}).forEach(([k, v]) => {
            state.customVarMeta[k] = state.customVarMeta[k] || guessVarDefaults(k);
            state.customVarMeta[k].value = v;
          });
          setPlotMode(w.plotMode || 'space');
          compileAllLayers();
          renderEquationLayers();
          syncCustomVarSliders();
          switchView('equation');
          showToast(`Loaded saved wave "${w.name}"`);
        } else {
          selectPresetWave(w.id, true);
        }
      });

      grid.appendChild(card);
      const miniCanvas = card.querySelector('canvas');
      window.WaveRenderer.renderThumbnail(miniCanvas, w, isLight);
    });
  }

  // ======================== Properties Comparison Matrix ========================
  function renderCompareTable() {
    const body = document.getElementById('compareTableBody');
    const filter = document.getElementById('comparePropFilter').value;
    body.innerHTML = '';

    const rows = WAVES.filter((w) => {
      if (filter === 'all') return true;
      if (filter === 'Longitudinal') return w.motion.includes('Longitudinal');
      if (filter === '2D') return w.motion.includes('2D');
      if (filter === 'Transverse') return w.motion.includes('Transverse');
      if (filter === 'Non-linear') return w.linearity.toLowerCase().includes('non-linear');
      return w.periodicity === filter;
    });

    rows.forEach((w) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="name-cell">${escapeHtml(w.name)}</td>
        <td>${escapeHtml(w.category)}</td>
        <td class="eq-cell">${escapeHtml(w.formulaText)}</td>
        <td>${escapeHtml(w.motion)}</td>
        <td>${escapeHtml(w.periodicity)}</td>
        <td>${escapeHtml(w.medium)}</td>
        <td>${escapeHtml(w.keyProperty)}</td>
        <td><button class="load-link">Load</button></td>
      `;
      tr.querySelector('.load-link').addEventListener('click', () => selectPresetWave(w.id, true));
      body.appendChild(tr);
    });
  }

  // ======================== Plot Mode & Display ========================
  function setPlotMode(mode) {
    state.plotMode = mode;
    document.querySelectorAll('.seg-btn[data-plotmode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.plotmode === mode);
    });
    updateBannerEquationOnly();
    syncModeHint();
  }

  function syncModeHint() {
    const hint = document.getElementById('modeHint');
    if (state.plotMode === 'field2d') {
      hint.textContent = state.mode === 'equation'
        ? '2D Field: write z(x, y, t) using x, y, r, t'
        : '2D Top-Down Wave Field';
    } else if (state.plotMode === 'dual') {
      hint.textContent = 'Click upper graph to move time-trace probe x₀';
    } else {
      hint.textContent = '';
    }
  }

  // ======================== Sound Sonification ========================
  function syncAudio() {
    if (!audio || !audio.enabled) return;
    const baseFreq = state.mode === 'equation'
      ? Math.abs(state.customVarValues.w || 2.8) * 65 + 140
      : (state.params.f || state.params.f1 || state.params.fm || 0.6) * 260 + 120;
    audio.update((x) => renderer.evalPrimary(state, x, state.t), baseFreq);
  }

  // ======================== URL Sharing & Saving ========================
  function copyShareUrl() {
    const payload = state.mode === 'equation'
      ? { m: 'eq', pm: state.plotMode, l: state.equationLayers.map((x) => ({ e: x.expr, c: x.color, v: x.visible })), vs: state.customVarValues }
      : { m: 'p', id: state.activeWave.id, pm: state.plotMode, p: state.params };
    try {
      const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      const url = `${window.location.origin}${window.location.pathname}#w=${encoded}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => showToast('Shareable wave link copied!'));
      } else {
        window.location.hash = `w=${encoded}`;
        showToast('URL updated — copy from address bar!');
      }
    } catch {
      showToast('Could not generate share link');
    }
  }

  function loadFromHash() {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#w=')) return false;
    try {
      const raw = decodeURIComponent(escape(atob(hash.slice(3))));
      const payload = JSON.parse(raw);
      if (payload.m === 'eq' && Array.isArray(payload.l)) {
        state.equationLayers = payload.l.map((l) => ({
          id: state.nextLayerId++,
          expr: l.e || 'sin(x - t)',
          color: l.c || LAYER_COLORS[0],
          visible: l.v !== false,
          compiled: null,
        }));
        if (payload.vs) {
          Object.entries(payload.vs).forEach(([k, v]) => {
            state.customVarMeta[k] = guessVarDefaults(k);
            state.customVarValues[k] = v;
          });
        }
        setPlotMode(payload.pm || 'space');
        switchView('equation');
        return true;
      }
      if (payload.m === 'p' && payload.id) {
        selectPresetWave(payload.id, true);
        if (payload.p) {
          Object.assign(state.params, payload.p);
          syncSliderInputs();
        }
        if (payload.pm) setPlotMode(payload.pm);
        updateMetrics();
        return true;
      }
    } catch {}
    return false;
  }

  function exportSnapshot() {
    const canvas = document.getElementById('waveCanvas');
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.download = `wavelab-${state.mode === 'equation' ? 'custom' : state.activeWave.id}.png`;
    a.href = url;
    a.click();
    showToast('Saved wave snapshot as PNG');
  }

  // ======================== Animation Loop ========================
  function loop(ts) {
    const dt = Math.min(0.05, Math.max(0, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    if (state.playing && (state.view === 'explore' || state.view === 'equation')) {
      state.t += dt * state.simSpeed;
      const scrub = document.getElementById('timeScrub');
      if (scrub && document.activeElement !== scrub) {
        scrub.value = (state.t % 20).toFixed(2);
      }
      document.getElementById('timeDisplay').textContent = `t = ${state.t.toFixed(2)} s`;
    }

    if (state.view === 'explore' || state.view === 'equation') {
      renderer.render(state);
    }
    requestAnimationFrame(loop);
  }

  // ======================== Event Binding ========================
  function bindEvents() {
    // Top mode tabs
    document.querySelectorAll('.mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });

    // Plot mode buttons
    document.querySelectorAll('.seg-btn[data-plotmode]').forEach((btn) => {
      btn.addEventListener('click', () => setPlotMode(btn.dataset.plotmode));
    });

    // Theme toggle
    document.getElementById('btnTheme').addEventListener('click', () => {
      const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem(STORAGE_KEY_THEME, next);
      if (state.view === 'library') renderLibrary();
    });

    // Sound toggle
    document.getElementById('btnSound').addEventListener('click', (e) => {
      const btn = e.currentTarget;
      const baseFreq = state.mode === 'equation'
        ? Math.abs(state.customVarValues.w || 2.8) * 65 + 140
        : (state.params.f || state.params.f1 || 0.6) * 260 + 120;
      const on = audio.toggle((x) => renderer.evalPrimary(state, x, state.t), baseFreq);
      btn.setAttribute('aria-pressed', String(on));
      showToast(on ? 'Audio synthesis ON (click again to mute)' : 'Audio muted');
    });

    document.getElementById('btnSnapshot').addEventListener('click', exportSnapshot);
    document.getElementById('btnShare').addEventListener('click', copyShareUrl);

    // Canvas overlay options
    const bindOpt = (id, key) => {
      document.getElementById(id).addEventListener('change', (e) => { state.opts[key] = e.target.checked; });
    };
    bindOpt('optParticles', 'particles');
    bindOpt('optAnnotations', 'annotations');
    bindOpt('optEnvelope', 'envelope');
    bindOpt('optGrid', 'grid');
    bindOpt('optTrail', 'trail');

    // Canvas hover readout & click-to-move probe in dual mode
    const canvas = document.getElementById('waveCanvas');
    const readout = document.getElementById('hoverReadout');
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      state.hover = { active: true, px, py };
      const wx = (px / rect.width - 0.5) * state.xRange;
      if (state.plotMode === 'field2d') {
        const ySpan = state.xRange * (rect.height / rect.width);
        const wy = (0.5 - py / rect.height) * ySpan;
        const wz = renderer.evalField2D(state, wx, wy, state.t);
        readout.textContent = `x=${wx.toFixed(2)}  y=${wy.toFixed(2)}  z=${wz.toFixed(2)}`;
      } else {
        const wy = renderer.evalPrimary(state, wx, state.t);
        readout.textContent = `x=${wx.toFixed(2)}  y=${Number.isFinite(wy) ? wy.toFixed(3) : '—'}  t=${state.t.toFixed(2)}s`;
      }
    });
    canvas.addEventListener('mouseleave', () => {
      state.hover.active = false;
      readout.textContent = 'Move cursor over wave';
    });
    canvas.addEventListener('click', (e) => {
      if (state.plotMode !== 'dual') return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      state.probeX = (px / rect.width - 0.5) * state.xRange;
      showToast(`Moved probe to x₀ = ${state.probeX.toFixed(2)} m`);
    });

    // Transport controls
    const playBtn = document.getElementById('btnPlayPause');
    const togglePlay = () => {
      state.playing = !state.playing;
      playBtn.classList.toggle('paused', !state.playing);
    };
    playBtn.addEventListener('click', togglePlay);
    document.getElementById('btnResetTime').addEventListener('click', () => {
      state.t = 0;
      document.getElementById('timeScrub').value = 0;
      document.getElementById('timeDisplay').textContent = 't = 0.00 s';
    });
    document.getElementById('btnStepBack').addEventListener('click', () => {
      state.playing = false;
      playBtn.classList.add('paused');
      state.t = Math.max(0, state.t - 0.1);
      document.getElementById('timeDisplay').textContent = `t = ${state.t.toFixed(2)} s`;
    });
    document.getElementById('btnStepFwd').addEventListener('click', () => {
      state.playing = false;
      playBtn.classList.add('paused');
      state.t += 0.1;
      document.getElementById('timeDisplay').textContent = `t = ${state.t.toFixed(2)} s`;
    });
    document.getElementById('timeScrub').addEventListener('input', (e) => {
      state.t = parseFloat(e.target.value) || 0;
      document.getElementById('timeDisplay').textContent = `t = ${state.t.toFixed(2)} s`;
    });
    document.getElementById('simSpeed').addEventListener('change', (e) => {
      state.simSpeed = parseFloat(e.target.value) || 1;
    });
    document.getElementById('xRangeSelect').addEventListener('change', (e) => {
      state.xRange = parseFloat(e.target.value) || 12;
      updateMetrics();
    });

    // Quick wave select & reset vars
    document.getElementById('quickWaveSelect').addEventListener('change', (e) => {
      selectPresetWave(e.target.value, false);
    });
    document.getElementById('btnResetVars').addEventListener('click', () => {
      selectPresetWave(state.activeWave.id, false);
      showToast('Variables reset to defaults');
    });

    // Coupling mode buttons
    document.querySelectorAll('.pill-opt[data-couple]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.coupling = btn.dataset.couple;
        if (state.coupling === 'constV') {
          state.lockedSpeed = (state.params.f || 0.5) * (state.params.lambda || 4);
    state.lockedLambda = state.params.lambda || 4;
        } else if (state.coupling === 'constL') {
          state.lockedLambda = state.params.lambda || 4;
        }
        document.querySelectorAll('#slidersContainer [data-key="lambda"]').forEach((el) => {
          el.disabled = state.coupling === 'constL';
        });
        document.querySelectorAll('.pill-opt[data-couple]').forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    // Send preset to equation studio
    document.getElementById('btnEditInEquation').addEventListener('click', sendCurrentWaveToEquationStudio);

    // Equation Studio controls
    document.getElementById('optShowSum').addEventListener('change', (e) => {
      state.showSum = e.target.checked;
      updateBannerEquationOnly();
    });
    document.getElementById('btnAddLayer').addEventListener('click', () => {
      const color = LAYER_COLORS[state.equationLayers.length % LAYER_COLORS.length];
      state.equationLayers.push({
        id: state.nextLayerId++,
        expr: '0.6 * cos(1.5*k*x + w*t)',
        color,
        visible: true,
        compiled: null,
      });
      state.activeLayerIdx = state.equationLayers.length - 1;
      compileAllLayers();
      renderEquationLayers();
      syncCustomVarSliders();
      updateBannerAndInfo();
    });
    document.getElementById('btnResetCustomVars').addEventListener('click', () => {
      Object.entries(state.customVarMeta).forEach(([k, m]) => {
        state.customVarValues[k] = m.value;
      });
      syncCustomVarSliders();
      updateMetrics();
      showToast('Custom variables reset');
    });

    // Save Custom Wave modal
    const modal = document.getElementById('saveModal');
    const closeModal = () => modal.classList.add('hidden');
    document.getElementById('btnSaveCustom').addEventListener('click', () => {
      document.getElementById('saveWaveName').value = '';
      document.getElementById('saveWaveDesc').value = '';
      document.getElementById('saveModalEqPreview').textContent = state.equationLayers
        .filter((l) => l.visible)
        .map((l) => l.expr)
        .join(' + ');
      modal.classList.remove('hidden');
      document.getElementById('saveWaveName').focus();
    });
    document.getElementById('btnCloseSaveModal').addEventListener('click', closeModal);
    document.getElementById('btnCancelSave').addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.getElementById('btnConfirmSave').addEventListener('click', () => {
      const name = document.getElementById('saveWaveName').value.trim() || `Custom Wave ${state.savedWaves.length + 1}`;
      const description = document.getElementById('saveWaveDesc').value.trim();
      state.savedWaves.push({
        id: `saved_${Date.now()}`,
        name,
        description,
        plotMode: state.plotMode,
        layers: state.equationLayers.map((l) => ({ expr: l.expr, color: l.color, visible: l.visible })),
        vars: { ...state.customVarValues },
      });
      persistSavedWaves();
      closeModal();
      showToast(`Saved "${name}" to My Saved in Wave Library`);
    });

    // Library search & Compare filter
    document.getElementById('librarySearch').addEventListener('input', (e) => {
      state.librarySearch = e.target.value;
      renderLibrary();
    });
    document.getElementById('comparePropFilter').addEventListener('change', renderCompareTable);

    // Spacebar to play/pause
    document.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
        e.preventDefault();
        togglePlay();
      }
    });
  }

  // ======================== Helpers ========================
  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
