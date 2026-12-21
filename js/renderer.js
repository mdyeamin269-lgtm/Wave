/* =====================================================================
   WaveLab — High-DPI Canvas 2D Wave Renderer
   Supports 1D spatial waves, dual space+time oscilloscope, 2D field
   heatmaps, longitudinal & orbital particles, envelopes & annotations.
   ===================================================================== */
(function (global) {
  'use strict';

  function getThemeColors() {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    return {
      isLight,
      bg: isLight ? '#fcfdff' : '#070b13',
      gridMinor: isLight ? 'rgba(15, 23, 42, 0.055)' : 'rgba(148, 163, 184, 0.065)',
      gridMajor: isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(148, 163, 184, 0.15)',
      axis: isLight ? 'rgba(15, 23, 42, 0.45)' : 'rgba(203, 213, 225, 0.44)',
      text: isLight ? '#475569' : '#93a4be',
      textBright: isLight ? '#0f172a' : '#e8eef7',
      envelope: isLight ? 'rgba(124, 58, 237, 0.55)' : 'rgba(167, 139, 250, 0.6)',
      sumStroke: isLight ? '#0f172a' : '#f8fafc',
      annotation: isLight ? '#d97706' : '#fbbf24',
      node: isLight ? '#dc2626' : '#f87171',
      antinode: isLight ? '#059669' : '#34d399',
      bField: isLight ? '#0284c7' : '#38bdf8',
    };
  }

  class WaveRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.offscreen = document.createElement('canvas');
      this.offCtx = this.offscreen.getContext('2d');
      this.width = 800;
      this.height = 410;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.timeHistory = [];
      this.lastProbeX = 0;
      this.resize();
    }

    resize() {
      const rect = this.canvas.parentElement.getBoundingClientRect();
      this.width = Math.max(300, Math.floor(rect.width));
      this.height = Math.max(240, Math.floor(rect.height));
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    resetHistory() {
      this.timeHistory = [];
    }

    render(state) {
      const { plotMode } = state;
      const colors = getThemeColors();
      const ctx = this.ctx;
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, this.width, this.height);

      if (plotMode === 'field2d') {
        this.renderField2D(state, colors);
      } else if (plotMode === 'dual') {
        this.renderDual(state, colors);
      } else {
        this.renderSpace1D(state, colors, { x: 0, y: 0, w: this.width, h: this.height });
      }
    }

    // Evaluate primary Y at (x, t) for either preset wave or Equation Studio
    evalPrimary(state, x, t) {
      if (state.mode === 'equation') {
        const layers = state.equationLayers.filter((l) => l.visible && l.compiled && l.compiled.ok);
        if (layers.length === 0) return 0;
        let sum = 0;
        const scope = Object.assign({ x, y: 0, t, r: Math.abs(x) }, state.customVarValues);
        for (const l of layers) {
          const val = safeEval(l.compiled.evaluate, scope);
          sum += val;
        }
        return sum;
      }
      return state.activeWave.eval1D(x, t, state.params);
    }

    evalLayer(layer, state, x, y, t) {
      if (!layer.compiled || !layer.compiled.ok) return NaN;
      const scope = Object.assign({ x, y, t, r: Math.hypot(x, y) }, state.customVarValues);
      return safeEval(layer.compiled.evaluate, scope);
    }

    evalField2D(state, x, y, t) {
      if (state.mode === 'equation') {
        const layers = state.equationLayers.filter((l) => l.visible && l.compiled && l.compiled.ok);
        let sum = 0;
        const scope = Object.assign({ x, y, t, r: Math.hypot(x, y) }, state.customVarValues);
        for (const l of layers) {
          sum += safeEval(l.compiled.evaluate, scope);
        }
        return sum;
      }
      return state.activeWave.eval2D(x, y, t, state.params);
    }

    drawGrid(ctx, rect, xMin, xMax, yMin, yMax, colors, opts = {}) {
      const { showGrid = true, xLabel = 'x', yLabel = 'y(x,t)' } = opts;
      const toX = (x) => rect.x + ((x - xMin) / (xMax - xMin)) * rect.w;
      const toY = (y) => rect.y + ((yMax - y) / (yMax - yMin)) * rect.h;

      const xSpan = xMax - xMin;
      const majorX = xSpan <= 8 ? 1 : xSpan <= 20 ? 2 : xSpan <= 36 ? 4 : 5;
      const minorX = majorX / 2;

      const ySpan = yMax - yMin;
      const majorY = ySpan <= 6 ? 1 : 2;
      const minorY = majorY / 2;

      if (showGrid) {
        ctx.lineWidth = 1;
        // Minor grid
        ctx.strokeStyle = colors.gridMinor;
        ctx.beginPath();
        for (let gx = Math.ceil(xMin / minorX) * minorX; gx <= xMax; gx += minorX) {
          const px = Math.round(toX(gx)) + 0.5;
          ctx.moveTo(px, rect.y);
          ctx.lineTo(px, rect.y + rect.h);
        }
        for (let gy = Math.ceil(yMin / minorY) * minorY; gy <= yMax; gy += minorY) {
          const py = Math.round(toY(gy)) + 0.5;
          ctx.moveTo(rect.x, py);
          ctx.lineTo(rect.x + rect.w, py);
        }
        ctx.stroke();

        // Major grid
        ctx.strokeStyle = colors.gridMajor;
        ctx.beginPath();
        for (let gx = Math.ceil(xMin / majorX) * majorX; gx <= xMax; gx += majorX) {
          const px = Math.round(toX(gx)) + 0.5;
          ctx.moveTo(px, rect.y);
          ctx.lineTo(px, rect.y + rect.h);
        }
        for (let gy = Math.ceil(yMin / majorY) * majorY; gy <= yMax; gy += majorY) {
          const py = Math.round(toY(gy)) + 0.5;
          ctx.moveTo(rect.x, py);
          ctx.lineTo(rect.x + rect.w, py);
        }
        ctx.stroke();
      }

      // Main axes
      const zeroY = toY(0);
      const zeroX = toX(0);
      ctx.strokeStyle = colors.axis;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      if (zeroY >= rect.y && zeroY <= rect.y + rect.h) {
        ctx.moveTo(rect.x, zeroY);
        ctx.lineTo(rect.x + rect.w, zeroY);
      }
      if (zeroX >= rect.x && zeroX <= rect.x + rect.w) {
        ctx.moveTo(zeroX, rect.y);
        ctx.lineTo(zeroX, rect.y + rect.h);
      }
      ctx.stroke();

      // Axis ticks & labels
      ctx.fillStyle = colors.text;
      ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const labelY = Math.min(rect.y + rect.h - 15, Math.max(rect.y + 4, zeroY + 5));
      for (let gx = Math.ceil(xMin / majorX) * majorX; gx <= xMax; gx += majorX) {
        if (Math.abs(gx) < 1e-6) continue;
        const px = toX(gx);
        if (px < rect.x + 20 || px > rect.x + rect.w - 20) continue;
        ctx.fillText(Number(gx.toFixed(1)).toString(), px, labelY);
      }

      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const labelX = Math.max(rect.x + 26, Math.min(rect.x + rect.w - 6, zeroX - 6));
      for (let gy = Math.ceil(yMin / majorY) * majorY; gy <= yMax; gy += majorY) {
        if (Math.abs(gy) < 1e-6) continue;
        const py = toY(gy);
        if (py < rect.y + 12 || py > rect.y + rect.h - 12) continue;
        ctx.fillText(Number(gy.toFixed(1)).toString(), labelX, py);
      }

      // Axis titles
      ctx.fillStyle = colors.text;
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(xLabel, rect.x + rect.w - 10, labelY - 8 < rect.y + 16 ? rect.y + 16 : Math.min(rect.y + rect.h - 18, zeroY - 6));
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(yLabel, rect.x + 12, rect.y + 8);

      return { toX, toY };
    }

    renderSpace1D(state, colors, rect) {
      const ctx = this.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.clip();

      const xSpan = state.xRange;
      const xMin = -xSpan / 2;
      const xMax = xSpan / 2;
      const isLongitudinal = state.mode !== 'equation' && state.activeWave.particleMode === 'longitudinal';
      const isOrbital = state.mode !== 'equation' && state.activeWave.particleMode === 'orbital';
      const yMax = 3.2;
      const yMin = -yMax;

      const waveRect = isLongitudinal
        ? { x: rect.x, y: rect.y + rect.h * 0.44, w: rect.w, h: rect.h * 0.56 }
        : rect;

      if (isLongitudinal) {
        this.drawLongitudinalBand(ctx, state, colors, { x: rect.x, y: rect.y, w: rect.w, h: rect.h * 0.42 }, xMin, xMax);
        ctx.strokeStyle = colors.gridMajor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(rect.x, waveRect.y);
        ctx.lineTo(rect.x + rect.w, waveRect.y);
        ctx.stroke();
      }

      const { toX, toY } = this.drawGrid(ctx, waveRect, xMin, xMax, yMin, yMax, colors, {
        showGrid: state.opts.grid,
        xLabel: 'x (m)',
        yLabel: isLongitudinal ? 'displacement Δx(x,t)' : 'y(x,t)',
      });

      const t = state.t;
      const samples = Math.min(900, Math.max(360, Math.floor(waveRect.w * 1.1)));

      // Trace ghost trails (previous moments in time)
      if (state.opts.trail) {
        for (let g = 3; g >= 1; g--) {
          const gt = t - g * 0.14;
          const alpha = (4 - g) * 0.09;
          ctx.strokeStyle = state.mode === 'equation'
            ? `rgba(148, 163, 184, ${alpha})`
            : hexToRgba(state.activeWave.color, alpha);
          ctx.lineWidth = 1.6;
          this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => this.evalPrimary(state, x, gt));
        }
      }

      // Envelope curve (if preset wave defines one)
      if (state.opts.envelope && state.mode !== 'equation' && typeof state.activeWave.envelope === 'function') {
        ctx.save();
        ctx.setLineDash([6, 5]);
        ctx.strokeStyle = colors.envelope;
        ctx.lineWidth = 1.5;
        this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => state.activeWave.envelope(x, t, state.params));
        this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => -state.activeWave.envelope(x, t, state.params));
        ctx.restore();
      }

      // Draw Equation Studio multi-layers
      if (state.mode === 'equation') {
        const visibleLayers = state.equationLayers.filter((l) => l.visible && l.compiled && l.compiled.ok);
        for (const layer of visibleLayers) {
          ctx.strokeStyle = layer.color;
          ctx.lineWidth = state.showSum && visibleLayers.length > 1 ? 1.8 : 2.6;
          ctx.globalAlpha = state.showSum && visibleLayers.length > 1 ? 0.68 : 1;
          this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => this.evalLayer(layer, state, x, 0, t));
        }
        ctx.globalAlpha = 1;

        // Combined superposition curve
        if (state.showSum && visibleLayers.length > 1) {
          ctx.save();
          ctx.shadowColor = colors.isLight ? 'rgba(15,23,42,0.18)' : 'rgba(248,250,252,0.45)';
          ctx.shadowBlur = 10;
          ctx.strokeStyle = colors.sumStroke;
          ctx.lineWidth = 2.8;
          this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => this.evalPrimary(state, x, t));
          ctx.restore();
        }
      } else {
        const wColor = state.activeWave.color;

        // Soft fill under curve to equilibrium axis
        const grad = ctx.createLinearGradient(0, waveRect.y, 0, waveRect.y + waveRect.h);
        grad.addColorStop(0, hexToRgba(wColor, colors.isLight ? 0.14 : 0.22));
        grad.addColorStop(0.5, hexToRgba(wColor, 0.02));
        grad.addColorStop(1, hexToRgba(wColor, colors.isLight ? 0.14 : 0.22));
        ctx.fillStyle = grad;
        ctx.beginPath();
        const y0Px = toY(0);
        let started = false;
        for (let i = 0; i <= samples; i++) {
          const x = xMin + (i / samples) * (xMax - xMin);
          const y = state.activeWave.eval1D(x, t, state.params);
          if (!Number.isFinite(y)) continue;
          const px = toX(x);
          const py = toY(clampPlot(y, yMin * 2, yMax * 2));
          if (!started) { ctx.moveTo(px, y0Px); started = true; }
          ctx.lineTo(px, py);
        }
        ctx.lineTo(toX(xMax), y0Px);
        ctx.closePath();
        ctx.fill();

        // EM secondary perpendicular B-field visualization
        if (state.activeWave.showDualField && typeof state.activeWave.evalSecondary === 'function') {
          ctx.save();
          ctx.strokeStyle = colors.bField;
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 3]);
          this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => 0.52 * state.activeWave.evalSecondary(x, t, state.params));
          ctx.restore();
          // Vertical E / angled B field lines
          ctx.strokeStyle = hexToRgba(wColor, 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let gx = xMin; gx <= xMax; gx += 0.45) {
            const ev = state.activeWave.eval1D(gx, t, state.params);
            const px = toX(gx);
            ctx.moveTo(px, y0Px);
            ctx.lineTo(px, toY(ev));
          }
          ctx.stroke();

          ctx.strokeStyle = hexToRgba(colors.bField, 0.32);
          ctx.beginPath();
          for (let gx = xMin; gx <= xMax; gx += 0.45) {
            const bv = 0.52 * state.activeWave.evalSecondary(gx, t, state.params);
            const px = toX(gx);
            ctx.moveTo(px, y0Px);
            ctx.lineTo(px + bv * 24, toY(bv));
          }
          ctx.stroke();
        }

        // Main wave curve with subtle glow
        ctx.save();
        ctx.shadowColor = hexToRgba(wColor, colors.isLight ? 0.25 : 0.65);
        ctx.shadowBlur = colors.isLight ? 4 : 12;
        ctx.strokeStyle = wColor;
        ctx.lineWidth = 2.8;
        ctx.lineJoin = 'round';
        this.strokeCurve(ctx, samples, xMin, xMax, toX, toY, (x) => state.activeWave.eval1D(x, t, state.params));
        ctx.restore();

        // Standing wave walls, nodes & antinodes
        if (state.activeWave.showNodes) {
          this.drawStandingNodes(ctx, state, colors, toX, toY, t);
        }
      }

      // Medium particles (transverse dots or orbital Gerstner circles)
      if (state.opts.particles && !isLongitudinal) {
        if (isOrbital) {
          this.drawOrbitalParticles(ctx, state, colors, toX, toY, xMin, xMax, t);
        } else {
          this.drawTransverseParticles(ctx, state, colors, toX, toY, xMin, xMax, t);
        }
      }

      // Annotations (Amplitude A & Wavelength λ brackets)
      if (state.opts.annotations && state.mode !== 'equation') {
        this.drawAnnotations(ctx, state, colors, toX, toY, xMin, xMax, waveRect);
      }

      // Interactive hover probe crosshair
      if (state.hover && state.hover.active && state.hover.px >= waveRect.x && state.hover.px <= waveRect.x + waveRect.w) {
        const hx = xMin + ((state.hover.px - waveRect.x) / waveRect.w) * (xMax - xMin);
        const hy = this.evalPrimary(state, hx, t);
        if (Number.isFinite(hy)) {
          const px = toX(hx);
          const py = toY(hy);
          ctx.save();
          ctx.strokeStyle = hexToRgba(colors.annotation, 0.55);
          ctx.lineWidth = 1;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(px, waveRect.y);
          ctx.lineTo(px, waveRect.y + waveRect.h);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = colors.annotation;
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = colors.bg;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }

      // Dual-mode probe indicator line
      if (state.showProbeMarker) {
        const px = toX(state.probeX);
        const py = toY(this.evalPrimary(state, state.probeX, t));
        ctx.save();
        ctx.strokeStyle = colors.annotation;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(px, waveRect.y);
        ctx.lineTo(px, waveRect.y + waveRect.h);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = colors.annotation;
        ctx.beginPath();
        ctx.arc(px, py, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 10px ui-monospace, monospace';
        ctx.fillText(`probe x₀=${state.probeX.toFixed(1)}`, px + 8, waveRect.y + 18);
        ctx.restore();
      }

      ctx.restore();
    }

    drawLongitudinalBand(ctx, state, colors, rect, xMin, xMax) {
      const toX = (x) => rect.x + ((x - xMin) / (xMax - xMin)) * rect.w;
      const v = state.params;
      const t = state.t;

      ctx.fillStyle = colors.isLight ? 'rgba(15, 23, 42, 0.025)' : 'rgba(15, 23, 42, 0.45)';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

      // Draw subtle pressure density shading
      const cols = 120;
      const dxSample = (xMax - xMin) / cols;
      for (let i = 0; i < cols; i++) {
        const x = xMin + i * dxSample;
        const eps = 0.05;
        // Compression is negative spatial derivative of displacement
        const deriv = -(state.activeWave.eval1D(x + eps, t, v) - state.activeWave.eval1D(x - eps, t, v)) / (2 * eps);
        const norm = Math.max(-1, Math.min(1, deriv * 0.55));
        if (norm > 0.04) {
          ctx.fillStyle = hexToRgba(state.activeWave.color, norm * 0.22);
          ctx.fillRect(toX(x), rect.y, (rect.w / cols) + 1, rect.h);
        }
      }

      // Draw medium particles in rows
      const rows = 5;
      const count = 42;
      for (let r = 0; r < rows; r++) {
        const py = rect.y + 24 + (r / (rows - 1)) * (rect.h - 46);
        for (let i = 0; i <= count; i++) {
          const restX = xMin + (i / count) * (xMax - xMin);
          const disp = state.activeWave.eval1D(restX, t, v) * 0.42;
          const px = toX(restX + disp);
          const isHighlight = i === Math.floor(count / 2);
          ctx.beginPath();
          ctx.arc(px, py, isHighlight ? 5 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = isHighlight ? colors.annotation : hexToRgba(state.activeWave.color, 0.85);
          ctx.fill();
        }
      }

      ctx.fillStyle = colors.text;
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('PARTICLE COMPRESSION & RAREFACTION (shaded = high pressure)', rect.x + 12, rect.y + 14);
    }

    drawTransverseParticles(ctx, state, colors, toX, toY, xMin, xMax, t) {
      const count = Math.min(34, Math.max(18, Math.floor(this.width / 34)));
      const col = state.mode === 'equation' ? colors.sumStroke : state.activeWave.color;
      for (let i = 0; i <= count; i++) {
        const x = xMin + (i / count) * (xMax - xMin);
        const y = this.evalPrimary(state, x, t);
        if (!Number.isFinite(y)) continue;
        const px = toX(x);
        const py = toY(y);
        const isCenter = i === Math.floor(count / 2);
        ctx.beginPath();
        ctx.arc(px, py, isCenter ? 5.2 : 3.0, 0, Math.PI * 2);
        ctx.fillStyle = isCenter ? colors.annotation : col;
        ctx.fill();
        if (isCenter) {
          ctx.strokeStyle = colors.bg;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Vertical guide showing pure transverse oscillation
          ctx.strokeStyle = hexToRgba(colors.annotation, 0.35);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(px, toY(0));
          ctx.lineTo(px, py);
          ctx.stroke();
        }
      }
    }

    drawOrbitalParticles(ctx, state, colors, toX, toY, xMin, xMax, t) {
      const v = state.params;
      const k = (Math.PI * 2) / v.lambda;
      const w = Math.PI * 2 * v.f;
      const depthRows = [0, -0.75, -1.55];

      depthRows.forEach((baseY, rowIdx) => {
        const radius = v.A * 0.42 * Math.exp(baseY * 0.55);
        const cols = 14;
        for (let i = 0; i <= cols; i++) {
          const ux = xMin + (i / cols) * (xMax - xMin);
          const theta = k * ux - w * t;
          const cx = toX(ux);
          const cy = toY(baseY);
          const rx = cx - radius * Math.sin(theta) * ((this.width / (xMax - xMin)) * 0.9);
          const ry = toY(baseY + radius * Math.cos(theta) * (rowIdx === 0 ? 1.6 : 1.1));

          // Orbit ring on every other particle
          if (i % 2 === 0 && rowIdx < 2) {
            ctx.strokeStyle = hexToRgba(state.activeWave.color, 0.22);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(
              cx,
              cy,
              Math.abs(radius * ((this.width / (xMax - xMin)) * 0.9)),
              Math.abs(toY(baseY + radius * (rowIdx === 0 ? 1.6 : 1.1)) - cy),
              0,
              0,
              Math.PI * 2
            );
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(rx, ry, rowIdx === 0 ? 4.4 : 2.8, 0, Math.PI * 2);
          ctx.fillStyle = rowIdx === 0 && i === Math.floor(cols / 2)
            ? colors.annotation
            : hexToRgba(state.activeWave.color, rowIdx === 0 ? 0.95 : 0.5);
          ctx.fill();
        }
      });
    }

    drawStandingNodes(ctx, state, colors, toX, toY, t) {
      const v = state.params;
      const halfL = v.L / 2;
      const leftPx = toX(-halfL);
      const rightPx = toX(halfL);

      // Fixed end walls
      ctx.fillStyle = hexToRgba(colors.axis, 0.22);
      ctx.fillRect(leftPx - 8, toY(2.6), 8, toY(-2.6) - toY(2.6));
      ctx.fillRect(rightPx, toY(2.6), 8, toY(-2.6) - toY(2.6));

      // Nodes
      const n = Math.round(v.n);
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i <= n; i++) {
        const nx = -halfL + (i / n) * v.L;
        const px = toX(nx);
        const py = toY(0);
        ctx.fillStyle = colors.node;
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = colors.bg;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (i === 1 && n <= 8) {
          ctx.fillStyle = colors.node;
          ctx.fillText('Node', px, py + 15);
        }
      }
      // Antinode marker on first loop
      const ax = -halfL + v.L / (2 * n);
      const ay = state.activeWave.eval1D(ax, t, v);
      ctx.fillStyle = colors.antinode;
      ctx.beginPath();
      ctx.arc(toX(ax), toY(ay), 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillText('Antinode', toX(ax), toY(2 * v.A + 0.35));
    }

    drawAnnotations(ctx, state, colors, toX, toY, xMin, xMax, rect) {
      const v = state.params;
      const d = state.activeWave.derived(v);
      const amp = v.A ?? v.E0;

      ctx.save();
      ctx.strokeStyle = colors.annotation;
      ctx.fillStyle = colors.annotation;
      ctx.lineWidth = 1.4;
      ctx.font = '700 11px ui-monospace, SFMono-Regular, Menlo, monospace';

      // Wavelength bracket if defined & fits nicely
      if (d && Number.isFinite(d.lambda) && d.lambda > 0.7 && d.lambda < (xMax - xMin) * 0.85) {
        const startX = -d.lambda / 2;
        const endX = d.lambda / 2;
        const by = rect.y + 32;
        const p1 = toX(startX);
        const p2 = toX(endX);
        ctx.beginPath();
        ctx.moveTo(p1, by + 5);
        ctx.lineTo(p1, by);
        ctx.lineTo(p2, by);
        ctx.lineTo(p2, by + 5);
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(`λ = ${d.lambda.toFixed(2)}`, (p1 + p2) / 2, by - 4);
      }

      // Amplitude vertical bracket
      if (Number.isFinite(amp) && amp > 0.15 && amp < 2.8) {
        const ax = toX(xMin + (xMax - xMin) * 0.08);
        const y0 = toY(0);
        const y1 = toY(amp);
        ctx.beginPath();
        ctx.moveTo(ax - 4, y0);
        ctx.lineTo(ax + 4, y0);
        ctx.moveTo(ax, y0);
        ctx.lineTo(ax, y1);
        ctx.moveTo(ax - 4, y1);
        ctx.lineTo(ax + 4, y1);
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const ampLabel = `A=${amp.toFixed(2)}`;
        const tw = ctx.measureText(ampLabel).width;
        const lx = ax + 6;
        const ly = (y0 + y1) / 2;
        ctx.fillStyle = hexToRgba(colors.isLight ? '#fcfdff' : '#070b13', 0.82);
        ctx.fillRect(lx - 3, ly - 8, tw + 6, 16);
        ctx.fillStyle = colors.annotation;
        ctx.fillText(ampLabel, lx, ly);
      }
      ctx.restore();
    }

    renderDual(state, colors) {
      const ctx = this.ctx;
      const topH = Math.floor(this.height * 0.56);
      const botH = this.height - topH;

      // Top: spatial profile with probe marker
      const prevProbeFlag = state.showProbeMarker;
      state.showProbeMarker = true;
      this.renderSpace1D(state, colors, { x: 0, y: 0, w: this.width, h: topH });
      state.showProbeMarker = prevProbeFlag;

      // Divider
      ctx.strokeStyle = colors.gridMajor;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, topH);
      ctx.lineTo(this.width, topH);
      ctx.stroke();

      // Bottom: scrolling time trace y(t) at probe x0
      const botRect = { x: 0, y: topH, w: this.width, h: botH };
      const tWindow = 6.0;
      const tEnd = state.t;
      const tStart = tEnd - tWindow;
      const { toX, toY } = this.drawGrid(ctx, botRect, tStart, tEnd, -3.0, 3.0, colors, {
        showGrid: state.opts.grid,
        xLabel: 'time t (s)',
        yLabel: `y(x₀=${state.probeX.toFixed(1)}, t)`,
      });

      ctx.save();
      ctx.beginPath();
      ctx.rect(botRect.x, botRect.y, botRect.w, botRect.h);
      ctx.clip();

      const col = colors.annotation;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      this.strokeCurve(ctx, 320, tStart, tEnd, toX, toY, (tt) => this.evalPrimary(state, state.probeX, tt));

      // Current time dot
      const curY = this.evalPrimary(state, state.probeX, tEnd);
      if (Number.isFinite(curY)) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(toX(tEnd - 0.04), toY(curY), 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    renderField2D(state, colors) {
      const ctx = this.ctx;
      const scale = 3; // render at 1/3 pixel resolution for silky 60fps
      const rw = Math.max(80, Math.floor(this.width / scale));
      const rh = Math.max(60, Math.floor(this.height / scale));
      if (this.offscreen.width !== rw || this.offscreen.height !== rh) {
        this.offscreen.width = rw;
        this.offscreen.height = rh;
      }

      const img = this.offCtx.createImageData(rw, rh);
      const data = img.data;
      const xSpan = state.xRange;
      const ySpan = xSpan * (this.height / this.width);
      const t = state.t;

      // Determine rough normalization scale
      const norm = state.mode === 'equation' ? 1.8 : Math.max(1.2, (state.params.A ?? state.params.E0 ?? 1.5) * 1.45);

      for (let py = 0; py < rh; py++) {
        const wy = (0.5 - py / rh) * ySpan;
        for (let px = 0; px < rw; px++) {
          const wx = (px / rw - 0.5) * xSpan;
          const val = this.evalField2D(state, wx, wy, t);
          const u = Number.isFinite(val) ? Math.max(-1, Math.min(1, val / norm)) : 0;
          const idx = (py * rw + px) * 4;
          const rgb = colormapWave(u, colors.isLight);
          data[idx] = rgb[0];
          data[idx + 1] = rgb[1];
          data[idx + 2] = rgb[2];
          data[idx + 3] = 255;
        }
      }

      this.offCtx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.offscreen, 0, 0, this.width, this.height);

      // Subtle axes overlay
      if (state.opts.grid) {
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, this.height / 2);
        ctx.lineTo(this.width, this.height / 2);
        ctx.moveTo(this.width / 2, 0);
        ctx.lineTo(this.width / 2, this.height);
        ctx.stroke();
      }

      // Colorbar legend
      const barW = 140;
      const barH = 10;
      const bx = 14;
      const by = this.height - 26;
      const grad = ctx.createLinearGradient(bx, 0, bx + barW, 0);
      grad.addColorStop(0, '#4f46e5');
      grad.addColorStop(0.5, colors.isLight ? '#e2e8f0' : '#0f172a');
      grad.addColorStop(1, '#22d3ee');
      ctx.fillStyle = grad;
      ctx.fillRect(bx, by, barW, barH);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.strokeRect(bx, by, barW, barH);
      ctx.fillStyle = colors.isLight ? '#0f172a' : '#f1f5f9';
      ctx.font = '600 10px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('− trough', bx, by - 5);
      ctx.textAlign = 'right';
      ctx.fillText('+ crest', bx + barW, by - 5);
    }

    strokeCurve(ctx, samples, xMin, xMax, toX, toY, fn) {
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= samples; i++) {
        const x = xMin + (i / samples) * (xMax - xMin);
        const y = fn(x);
        if (!Number.isFinite(y) || Math.abs(y) > 25) {
          started = false;
          continue;
        }
        const px = toX(x);
        const py = toY(y);
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.stroke();
    }

    // Mini static/animated thumbnail for Wave Library cards
    static renderThumbnail(canvas, wave, isLight = false) {
      const ctx = canvas.getContext('2d');
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.clientWidth || 280;
      const h = canvas.clientHeight || 112;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = isLight ? '#f8fafc' : '#070b13';
      ctx.fillRect(0, 0, w, h);

      // Default parameter bag
      const params = {};
      for (const pr of wave.params || []) params[pr.key] = pr.value;

      if (wave.defaultPlotMode === 'field2d') {
        const rw = 90;
        const rh = 38;
        const off = document.createElement('canvas');
        off.width = rw;
        off.height = rh;
        const octx = off.getContext('2d');
        const img = octx.createImageData(rw, rh);
        const norm = Math.max(1.2, (params.A || 1.4) * 1.4);
        for (let py = 0; py < rh; py++) {
          const wy = (0.5 - py / rh) * 7;
          for (let px = 0; px < rw; px++) {
            const wx = (px / rw - 0.5) * 14;
            const val = wave.eval2D ? wave.eval2D(wx, wy, 0.4, params) : 0;
            const u = Math.max(-1, Math.min(1, val / norm));
            const rgb = colormapWave(u, isLight);
            const i = (py * rw + px) * 4;
            img.data[i] = rgb[0];
            img.data[i + 1] = rgb[1];
            img.data[i + 2] = rgb[2];
            img.data[i + 3] = 255;
          }
        }
        octx.putImageData(img, 0, 0);
        ctx.drawImage(off, 0, 0, w, h);
        return;
      }

      // Baseline axis
      ctx.strokeStyle = isLight ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      // Wave curve
      ctx.strokeStyle = wave.color || '#22d3ee';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      const samples = 140;
      const xMin = -6;
      const xMax = 6;
      for (let i = 0; i <= samples; i++) {
        const x = xMin + (i / samples) * (xMax - xMin);
        const y = wave.eval1D(x, 0.35, params);
        const px = (i / samples) * w;
        const py = h / 2 - (clampPlot(y, -3, 3) / 3.0) * (h * 0.42);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  function colormapWave(u, isLight) {
    // u in [-1, 1] -> deep indigo (negative), dark slate/light neutral (0), bright cyan (positive)
    if (u >= 0) {
      const a = u;
      if (isLight) {
        return [
          Math.round(230 * (1 - a) + 2 * a),
          Math.round(236 * (1 - a) + 132 * a),
          Math.round(245 * (1 - a) + 199 * a),
        ];
      }
      return [
        Math.round(11 * (1 - a) + 34 * a),
        Math.round(18 * (1 - a) + 211 * a),
        Math.round(32 * (1 - a) + 238 * a),
      ];
    }
    const a = -u;
    if (isLight) {
      return [
        Math.round(230 * (1 - a) + 109 * a),
        Math.round(236 * (1 - a) + 40 * a),
        Math.round(245 * (1 - a) + 217 * a),
      ];
    }
    return [
      Math.round(11 * (1 - a) + 99 * a),
      Math.round(18 * (1 - a) + 60 * a),
      Math.round(32 * (1 - a) + 225 * a),
    ];
  }

  function safeEval(fn, scope) {
    try {
      const v = fn(scope);
      return Number.isFinite(v) ? v : 0;
    } catch {
      return 0;
    }
  }

  function clampPlot(v, lo, hi) {
    if (!Number.isFinite(v)) return 0;
    return Math.max(lo, Math.min(hi, v));
  }

  function hexToRgba(hex, alpha) {
    if (!hex || hex[0] !== '#') return `rgba(34, 211, 238, ${alpha})`;
    const clean = hex.length === 4
      ? hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3]
      : hex.slice(1);
    const num = parseInt(clean, 16);
    const r = (num >> 16) & 255;
    const g = (num >> 8) & 255;
    const b = num & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  global.WaveRenderer = WaveRenderer;
})(typeof window !== 'undefined' ? window : globalThis);
