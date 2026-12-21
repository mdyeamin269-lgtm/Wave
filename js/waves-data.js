/* =====================================================================
   WaveLab — Comprehensive Wave Library (20 distinct wave types)
   Each wave has physics parameters, real-world metadata, classification
   tags, equation templates, and direct evaluation logic.
   ===================================================================== */
(function (global) {
  'use strict';

  const PI = Math.PI;
  const TAU = Math.PI * 2;
  const frac = (v) => v - Math.floor(v);
  const sech = (v) => (Math.abs(v) > 300 ? 0 : 1 / Math.cosh(v));

  function p(key, label, symbol, min, max, step, value, desc = '') {
    return { key, label, symbol, min, max, step, value, desc };
  }

  const WAVES = [
    {
      id: 'sine',
      name: 'Sine Wave',
      category: 'Mechanical',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Linear',
      medium: 'Elastic / Vacuum (EM)',
      dispersion: 'Non-dispersive',
      keyProperty: 'Pure single frequency (no harmonics)',
      formulaText: 'A · sin(k·x − ω·t + φ) + y₀',
      customTemplate: 'A * sin(2*pi*x/lambda - 2*pi*f*t + phi) + y0',
      description: 'The fundamental building block of all waves. By Fourier’s theorem, any periodic or complex waveform can be built by summing pure sine waves of different frequencies, amplitudes, and phases.',
      examples: ['Tuning fork sound', 'AC mains electricity', 'Ripples on calm water', 'Monochromatic laser light'],
      mathNote: 'Its derivative is a phase-shifted cosine, and its spectrum contains only a single impulse at frequency f.',
      defaultPlotMode: 'space',
      color: '#22d3ee',
      params: [
        p('A', 'Amplitude', 'A', 0.1, 3.0, 0.05, 1.4, 'Peak displacement from equilibrium'),
        p('f', 'Frequency', 'f', 0.1, 3.0, 0.05, 0.6, 'Oscillations per second (Hz)'),
        p('lambda', 'Wavelength', 'λ', 0.8, 10.0, 0.1, 4.0, 'Distance between consecutive crests'),
        p('phi', 'Phase Shift', 'φ', -3.14, 3.14, 0.05, 0, 'Horizontal starting angle (rad)'),
        p('y0', 'Vertical Offset', 'y₀', -1.5, 1.5, 0.05, 0, 'Equilibrium baseline shift'),
      ],
      eval1D(x, t, v) {
        const k = TAU / v.lambda;
        const w = TAU * v.f;
        return v.A * Math.sin(k * x - w * t + v.phi) + v.y0;
      },
      eval2D(x, y, t, v) {
        const k = TAU / v.lambda;
        const w = TAU * v.f;
        return v.A * Math.sin(k * (x * Math.cos(v.phi) + y * Math.sin(v.phi)) - w * t);
      },
      derived(v) {
        const k = TAU / v.lambda;
        const w = TAU * v.f;
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A / Math.SQRT2, w, k };
      },
      liveFormula(v) {
        const k = (TAU / v.lambda).toFixed(2);
        const w = (TAU * v.f).toFixed(2);
        return `${v.A.toFixed(2)}·sin(${k}x − ${w}t ${v.phi >= 0 ? '+' : '−'} ${Math.abs(v.phi).toFixed(2)})${v.y0 ? ` ${v.y0 > 0 ? '+' : '−'} ${Math.abs(v.y0).toFixed(2)}` : ''}`;
      },
    },
    {
      id: 'cosine',
      name: 'Cosine Wave',
      category: 'Mechanical',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Linear',
      medium: 'Elastic / Vacuum (EM)',
      dispersion: 'Non-dispersive',
      keyProperty: 'Even symmetry — peak at x = 0, t = 0',
      formulaText: 'A · cos(k·x − ω·t + φ)',
      customTemplate: 'A * cos(2*pi*x/lambda - 2*pi*f*t + phi)',
      description: 'Identical in shape to a sine wave, shifted left by a quarter cycle (π/2 radians or 90°). Cosine starts at a maximum amplitude at the origin, making it the standard choice for even-symmetric functions.',
      examples: ['Pendulum starting from release angle', 'Phase-quadrature (I/Q) radio signals', 'Fourier cosine series'],
      mathNote: 'cos(θ) = sin(θ + π/2). Sine and cosine together form an orthogonal basis for all signals.',
      defaultPlotMode: 'space',
      color: '#38bdf8',
      params: [
        p('A', 'Amplitude', 'A', 0.1, 3.0, 0.05, 1.4),
        p('f', 'Frequency', 'f', 0.1, 3.0, 0.05, 0.55),
        p('lambda', 'Wavelength', 'λ', 0.8, 10.0, 0.1, 4.5),
        p('phi', 'Phase Shift', 'φ', -3.14, 3.14, 0.05, 0),
      ],
      eval1D(x, t, v) {
        return v.A * Math.cos((TAU / v.lambda) * x - TAU * v.f * t + v.phi);
      },
      eval2D(x, y, t, v) {
        const k = TAU / v.lambda;
        return v.A * Math.cos(k * (x * Math.cos(v.phi) + y * Math.sin(v.phi)) - TAU * v.f * t);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A / Math.SQRT2, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'longitudinal',
      name: 'Longitudinal (Sound) Wave',
      category: 'Mechanical',
      motion: 'Longitudinal',
      periodicity: 'Periodic',
      linearity: 'Linear',
      medium: 'Air, Liquids & Solids',
      dispersion: 'Non-dispersive (in air)',
      keyProperty: 'Particles oscillate parallel to propagation',
      formulaText: 'Δx(x,t) = A · sin(k·x − ω·t)',
      customTemplate: 'A * sin(2*pi*x/lambda - 2*pi*f*t)',
      description: 'In a longitudinal wave (like sound in air or seismic P-waves), particles of the medium vibrate back and forth along the same direction the wave travels, creating alternating high-pressure compressions and low-pressure rarefactions.',
      examples: ['Human speech & music', 'Ultrasound medical imaging', 'Seismic P-waves', 'Slinky push pulse'],
      mathNote: 'Sound cannot travel through a vacuum. In air at 20°C, speed is ≈ 343 m/s regardless of pitch.',
      defaultPlotMode: 'space',
      particleMode: 'longitudinal',
      color: '#34d399',
      params: [
        p('A', 'Displacement Amp', 'A', 0.1, 2.0, 0.05, 1.0, 'Max particle push from rest position'),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.5),
        p('lambda', 'Wavelength', 'λ', 1.2, 8.0, 0.1, 3.6, 'Distance between compressions'),
        p('phi', 'Phase', 'φ', -3.14, 3.14, 0.05, 0),
      ],
      eval1D(x, t, v) {
        return v.A * Math.sin((TAU / v.lambda) * x - TAU * v.f * t + v.phi);
      },
      eval2D(x, y, t, v) {
        const r = Math.hypot(x, y);
        return v.A * Math.sin((TAU / v.lambda) * r - TAU * v.f * t + v.phi);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A / Math.SQRT2, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'standing',
      name: 'Standing Wave (Resonance)',
      category: 'Mechanical',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Linear',
      medium: 'Bounded string / cavity',
      dispersion: 'Non-dispersive',
      keyProperty: 'Stationary nodes & oscillating antinodes',
      formulaText: '2A · sin(n·π·x / L) · cos(ω·t)',
      customTemplate: '2 * A * sin(n * pi * x / L) * cos(2 * pi * f * t)',
      description: 'Formed when two identical waves travel in opposite directions (usually from reflection at fixed ends). Energy does not travel down the string—instead, fixed Nodes remain still while Antinodes oscillate at maximum amplitude.',
      examples: ['Guitar & violin strings', 'Flute & organ air columns', 'Microwave oven cavity hot-spots', 'Laser resonators'],
      mathNote: 'Harmonic mode n creates n+1 nodes and n antinodes across string length L.',
      defaultPlotMode: 'space',
      showNodes: true,
      color: '#a78bfa',
      params: [
        p('A', 'Component Amp', 'A', 0.1, 1.5, 0.05, 0.85, 'Antinode reaches 2A peak'),
        p('n', 'Harmonic Mode', 'n', 1, 9, 1, 3, 'Number of half-wavelength loops'),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.55),
        p('L', 'Cavity Length', 'L', 4, 24, 0.5, 12, 'Distance between fixed walls'),
      ],
      eval1D(x, t, v) {
        const u = x + v.L / 2;
        if (Math.abs(x) > v.L / 2) return 0;
        return 2 * v.A * Math.sin((v.n * PI * u) / v.L) * Math.cos(TAU * v.f * t);
      },
      envelope(x, _t, v) {
        if (Math.abs(x) > v.L / 2) return 0;
        const u = x + v.L / 2;
        return Math.abs(2 * v.A * Math.sin((v.n * PI * u) / v.L));
      },
      eval2D(x, y, t, v) {
        const nx = Math.max(1, Math.round(v.n));
        return 2 * v.A * Math.sin((nx * PI * (x + v.L / 2)) / v.L) * Math.sin((nx * PI * (y + v.L / 2)) / v.L) * Math.cos(TAU * v.f * t);
      },
      derived(v) {
        const lam = (2 * v.L) / v.n;
        return { lambda: lam, f: v.f, T: 1 / v.f, speed: v.f * lam, p2p: 4 * v.A, rms: (2 * v.A) / Math.SQRT2, w: TAU * v.f, k: TAU / lam };
      },
    },
    {
      id: 'damped',
      name: 'Damped Traveling Wave',
      category: 'Mechanical',
      motion: 'Transverse',
      periodicity: 'Aperiodic (decaying)',
      linearity: 'Linear',
      medium: 'Lossy / dissipative medium',
      dispersion: 'Slightly dispersive',
      keyProperty: 'Exponential amplitude decay with distance',
      formulaText: 'A · e^(−γ·(x+x₀)) · sin(k·x − ω·t + φ)',
      customTemplate: 'A * exp(-gamma * (x + 6)) * sin(2*pi*x/lambda - 2*pi*f*t)',
      description: 'Real waves lose energy to friction, heat, or absorption as they propagate through a medium. The decay constant γ controls how quickly the dashed exponential envelope shrinks.',
      examples: ['Sound fading across a room', 'Seismic waves weakening over distance', 'Attenuated light in fiber optics', 'Shock absorbers'],
      mathNote: 'At distance Δx = 1/γ (the attenuation length), amplitude drops to 1/e ≈ 36.8% of its initial value.',
      defaultPlotMode: 'space',
      color: '#fb923c',
      params: [
        p('A', 'Initial Amplitude', 'A', 0.2, 3.0, 0.05, 2.0),
        p('gamma', 'Damping Factor', 'γ', 0.0, 0.6, 0.01, 0.16, 'Higher γ = faster decay'),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.65),
        p('lambda', 'Wavelength', 'λ', 0.8, 8.0, 0.1, 2.8),
        p('x0', 'Source Start x', 'x₀', -6, 6, 0.2, -5.5),
      ],
      eval1D(x, t, v) {
        const d = Math.max(-1.5, x - v.x0);
        const env = v.A * Math.exp(-v.gamma * Math.max(0, d));
        return env * Math.sin((TAU / v.lambda) * x - TAU * v.f * t);
      },
      envelope(x, _t, v) {
        const d = x - v.x0;
        return v.A * Math.exp(-v.gamma * Math.max(0, d));
      },
      eval2D(x, y, t, v) {
        const r = Math.hypot(x, y);
        return v.A * Math.exp(-v.gamma * r) * Math.sin((TAU / v.lambda) * r - TAU * v.f * t);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: null, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'water_gerstner',
      name: 'Ocean / Water Surface Wave',
      category: 'Mechanical',
      motion: 'Longitudinal & Transverse (Orbital)',
      periodicity: 'Periodic',
      linearity: 'Non-linear',
      medium: 'Water surface',
      dispersion: 'Dispersive (deep water)',
      keyProperty: 'Particles trace circular orbits; sharp crests',
      formulaText: 'x = u − Q·A·sin(θ),  y = A·cos(θ)',
      customTemplate: 'A * cos(2*pi*x/lambda - 2*pi*f*t) + 0.25*A*cos(4*pi*x/lambda - 4*pi*f*t)',
      description: 'Deep-water surface waves are neither purely transverse nor purely longitudinal. Each water parcel moves in a circle—forward at the crest, backward in the trough—producing the iconic trochoidal shape with sharper crests and broader troughs.',
      examples: ['Open-ocean swells', 'Beach surf', 'Computer graphics Gerstner waves'],
      mathNote: 'Orbit radius decays exponentially with depth. Try raising Steepness (Q) to sharpen the crests!',
      defaultPlotMode: 'space',
      particleMode: 'orbital',
      color: '#06b6d4',
      params: [
        p('A', 'Wave Height (Amp)', 'A', 0.2, 2.0, 0.05, 1.05),
        p('Q', 'Steepness (Q)', 'Q', 0.0, 0.95, 0.05, 0.65, 'Controls trochoidal sharpness'),
        p('f', 'Frequency', 'f', 0.1, 2.0, 0.05, 0.45),
        p('lambda', 'Wavelength', 'λ', 2.0, 10.0, 0.1, 4.5),
      ],
      eval1D(x, t, v) {
        const k = TAU / v.lambda;
        const w = TAU * v.f;
        const theta = k * x - w * t;
        // First-order Stokes/trochoid approximation for y(x)
        return v.A * Math.cos(theta) + v.Q * 0.28 * v.A * Math.cos(2 * theta);
      },
      eval2D(x, y, t, v) {
        const k = TAU / v.lambda;
        const th = k * (x + 0.35 * y) - TAU * v.f * t;
        return v.A * Math.cos(th) + v.Q * 0.25 * v.A * Math.cos(2 * th);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A / Math.SQRT2, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'square',
      name: 'Square Wave (Fourier)',
      category: 'Signal / Periodic',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Linear superposition',
      medium: 'Digital circuits / Synthesizers',
      dispersion: 'N/A',
      keyProperty: 'Odd harmonics decaying as 1/n; Gibbs ringing',
      formulaText: '(4A/π) · Σ sin((2m−1)θ) / (2m−1)',
      customTemplate: 'A * fourier_sq(2*pi*x/lambda - 2*pi*f*t, N)',
      description: 'Alternates sharply between +A and −A. Slide Harmonics (N) from 1 to 30 to watch pure odd sine waves build a sharp square edge—notice the persistent ~9% overshoot (Gibbs phenomenon) right at every jump!',
      examples: ['Digital clock signals', 'Square-wave synth bass (hollow sound)', 'PWM motor control'],
      mathNote: 'Harmonic amplitudes scale as 1, 1/3, 1/5, 1/7… yielding a hollow, clarinet-like timbre.',
      defaultPlotMode: 'space',
      color: '#facc15',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.5, 0.05, 1.3),
        p('N', 'Fourier Harmonics', 'N', 1, 35, 1, 7, '1 = pure sine, 35 = near-ideal square'),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.45),
        p('lambda', 'Wavelength', 'λ', 1.2, 10.0, 0.1, 4.8),
      ],
      eval1D(x, t, v) {
        const theta = (TAU / v.lambda) * x - TAU * v.f * t;
        const terms = Math.max(1, Math.round(v.N));
        let sum = 0;
        for (let i = 0; i < terms; i++) {
          const m = 2 * i + 1;
          sum += Math.sin(m * theta) / m;
        }
        return (4 * v.A / PI) * sum;
      },
      eval2D(x, _y, t, v) {
        return this.eval1D(x, t, v);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'triangle',
      name: 'Triangle Wave (Fourier)',
      category: 'Signal / Periodic',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Linear superposition',
      medium: 'Analog / Audio circuits',
      dispersion: 'N/A',
      keyProperty: 'Odd harmonics decaying rapidly as 1/n²',
      formulaText: '(8A/π²) · Σ (−1)^(m) sin((2m+1)θ)/(2m+1)²',
      customTemplate: 'A * fourier_tri(2*pi*x/lambda - 2*pi*f*t, N)',
      description: 'Linear ramps up and down with sharp corners. Because its odd harmonics fall off as 1/n² (much faster than a square wave’s 1/n), it looks smooth even with just a few harmonics and sounds mellow and flute-like.',
      examples: ['Analog synthesizer mellow leads', 'CRT scan deflection ramps', 'Function generator test signals'],
      mathNote: 'Its RMS value is A / √3 ≈ 0.577·A — identical to a sawtooth wave.',
      defaultPlotMode: 'space',
      color: '#4ade80',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.5, 0.05, 1.5),
        p('N', 'Fourier Harmonics', 'N', 1, 25, 1, 5),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.45),
        p('lambda', 'Wavelength', 'λ', 1.2, 10.0, 0.1, 4.8),
      ],
      eval1D(x, t, v) {
        const theta = (TAU / v.lambda) * x - TAU * v.f * t;
        const terms = Math.max(1, Math.round(v.N));
        let sum = 0;
        for (let i = 0; i < terms; i++) {
          const m = 2 * i + 1;
          sum += (i % 2 === 0 ? 1 : -1) * Math.sin(m * theta) / (m * m);
        }
        return (8 * v.A / (PI * PI)) * sum;
      },
      eval2D(x, _y, t, v) {
        return this.eval1D(x, t, v);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A / Math.sqrt(3), w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'sawtooth',
      name: 'Sawtooth Wave (Fourier)',
      category: 'Signal / Periodic',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Linear superposition',
      medium: 'Audio / Electronics',
      dispersion: 'N/A',
      keyProperty: 'Contains BOTH even and odd harmonics (1/n)',
      formulaText: '(2A/π) · Σ (−1)^(m−1) sin(mθ)/m',
      customTemplate: 'A * fourier_saw(2*pi*x/lambda - 2*pi*f*t, N)',
      description: 'Ramps steadily upward and snaps straight down each period. Unlike square and triangle waves, the sawtooth contains every integer harmonic (both even and odd), giving it a bright, buzzy sound ideal for brass and string synthesis.',
      examples: ['Violin bow slip-stick motion', 'Oscilloscope horizontal time-base', 'Classic analog synth brass'],
      mathNote: 'Harmonic amplitudes scale as 1, 1/2, 1/3, 1/4… making it the richest standard periodic waveform.',
      defaultPlotMode: 'space',
      color: '#f472b6',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.5, 0.05, 1.35),
        p('N', 'Fourier Harmonics', 'N', 1, 35, 1, 9),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.45),
        p('lambda', 'Wavelength', 'λ', 1.2, 10.0, 0.1, 4.8),
      ],
      eval1D(x, t, v) {
        const theta = (TAU / v.lambda) * x - TAU * v.f * t;
        const terms = Math.max(1, Math.round(v.N));
        let sum = 0;
        for (let m = 1; m <= terms; m++) {
          sum += (m % 2 === 1 ? 1 : -1) * Math.sin(m * theta) / m;
        }
        return (2 * v.A / PI) * sum;
      },
      eval2D(x, _y, t, v) {
        return this.eval1D(x, t, v);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: v.A / Math.sqrt(3), w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'pulse',
      name: 'Pulse Train (PWM)',
      category: 'Signal / Periodic',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Non-sinusoidal',
      medium: 'Digital electronics',
      dispersion: 'N/A',
      keyProperty: 'Adjustable duty cycle controls DC average',
      formulaText: 'A · pulse(k·x − ω·t, duty)',
      customTemplate: 'A * (2*pulse(2*pi*x/lambda - 2*pi*f*t, duty) - 1)',
      description: 'A rectangular wave where you control the fraction of each cycle spent “high” (the duty cycle). At 50% duty cycle it becomes a square wave; lower duty cycles create crisp bursts used for power and motor control.',
      examples: ['LED dimming (PWM)', 'Servo motor control signals', 'Radar pulse trains', 'DC-DC buck converters'],
      mathNote: 'For a 0→A unipolar pulse train, average voltage is A × duty and RMS is A × √duty.',
      defaultPlotMode: 'space',
      color: '#e879f9',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.5, 0.05, 1.4),
        p('duty', 'Duty Cycle', 'D', 0.05, 0.95, 0.01, 0.25, 'Fraction of each period spent high'),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.5),
        p('lambda', 'Wavelength', 'λ', 1.2, 10.0, 0.1, 4.0),
      ],
      eval1D(x, t, v) {
        const u = frac((x / v.lambda) - v.f * t);
        return u < v.duty ? v.A : -v.A * 0.25;
      },
      eval2D(x, _y, t, v) {
        return this.eval1D(x, t, v);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: v.A * 1.25, rms: v.A * Math.sqrt(v.duty), w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'beat',
      name: 'Beat Wave (Interference)',
      category: 'Non-Linear & Modulated',
      motion: 'Transverse',
      periodicity: 'Quasi-periodic / Periodic',
      linearity: 'Linear superposition',
      medium: 'Air / Elastic',
      dispersion: 'Non-dispersive',
      keyProperty: 'Pulsing envelope at |f₁ − f₂|',
      formulaText: 'A·sin(k₁x − ω₁t) + A·sin(k₂x − ω₂t)',
      customTemplate: 'A * (sin(k1*x - w1*t) + sin(k2*x - w2*t))',
      description: 'When two waves with slightly different frequencies overlap, they drift in and out of phase—alternately reinforcing (loud) and canceling (quiet). Musicians tune instruments by listening for these slow pulsing beats to disappear.',
      examples: ['Tuning a guitar or piano', 'Binaural acoustic beats', 'Dual-frequency Doppler radar'],
      mathNote: 'Beat frequency is f_beat = |f₁ − f₂|, while the rapid inner carrier oscillates at (f₁ + f₂)/2.',
      defaultPlotMode: 'space',
      color: '#2dd4bf',
      params: [
        p('A', 'Wave Amplitude', 'A', 0.2, 1.8, 0.05, 0.9, 'Combined peak reaches 2A'),
        p('k1', 'Wave #1 k₁', 'k₁', 0.8, 8.0, 0.1, 3.6),
        p('k2', 'Wave #2 k₂', 'k₂', 0.8, 8.0, 0.1, 4.3),
        p('f1', 'Freq #1 f₁', 'f₁', 0.2, 3.0, 0.05, 0.9),
        p('f2', 'Freq #2 f₂', 'f₂', 0.2, 3.0, 0.05, 1.1),
      ],
      eval1D(x, t, v) {
        return v.A * (Math.sin(v.k1 * x - TAU * v.f1 * t) + Math.sin(v.k2 * x - TAU * v.f2 * t));
      },
      envelope(x, t, v) {
        return Math.abs(2 * v.A * Math.cos(0.5 * ((v.k1 - v.k2) * x - TAU * (v.f1 - v.f2) * t)));
      },
      eval2D(x, y, t, v) {
        return v.A * (Math.sin(v.k1 * x - TAU * v.f1 * t) + Math.sin(v.k2 * (x * 0.98 + y * 0.2) - TAU * v.f2 * t));
      },
      derived(v) {
        const fc = 0.5 * (v.f1 + v.f2);
        const kc = 0.5 * (v.k1 + v.k2);
        const lam = TAU / Math.max(0.01, kc);
        return { lambda: lam, f: fc, T: 1 / fc, speed: (TAU * fc) / kc, p2p: 4 * v.A, rms: v.A, w: TAU * fc, k: kc, extra: `Beat |Δf| = ${Math.abs(v.f1 - v.f2).toFixed(2)} Hz` };
      },
    },
    {
      id: 'am',
      name: 'AM Wave (Amplitude Modulation)',
      category: 'Non-Linear & Modulated',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Multiplicative modulation',
      medium: 'Vacuum (EM radio)',
      dispersion: 'Non-dispersive',
      keyProperty: 'Information encoded in carrier envelope',
      formulaText: 'A · [1 + m·cos(k_m·x − ω_m·t)] · sin(k_c·x − ω_c·t)',
      customTemplate: 'A * (1 + m * cos(0.8*x - 2*pi*fm*t)) * sin(6*x - 2*pi*fc*t)',
      description: 'AM radio multiplies a fast carrier wave by a slow message wave. The modulation index m determines depth: m = 1 is 100% modulation; m > 1 causes over-modulation distortion.',
      examples: ['AM broadcast radio', 'Aviation VHF voice comms', 'Tremolo guitar effect'],
      mathNote: 'AM creates two symmetric sidebands at f_c − f_m and f_c + f_m alongside the main carrier.',
      defaultPlotMode: 'space',
      color: '#fb7185',
      params: [
        p('A', 'Carrier Amp', 'A', 0.2, 2.0, 0.05, 1.0),
        p('m', 'Modulation Index', 'm', 0.0, 1.4, 0.05, 0.75, '0 = unmodulated, 1 = 100%, >1 over-mod'),
        p('kc', 'Carrier k_c', 'kᶜ', 2.0, 12.0, 0.2, 6.2),
        p('km', 'Message k_m', 'kᵐ', 0.2, 2.5, 0.05, 0.85),
        p('fm', 'Message Freq', 'fᵐ', 0.05, 1.5, 0.05, 0.25),
      ],
      eval1D(x, t, v) {
        const env = v.A * (1 + v.m * Math.cos(v.km * x - TAU * v.fm * t));
        return env * Math.sin(v.kc * x - TAU * v.fm * 5 * t);
      },
      envelope(x, t, v) {
        return Math.abs(v.A * (1 + v.m * Math.cos(v.km * x - TAU * v.fm * t)));
      },
      eval2D(x, y, t, v) {
        const r = Math.hypot(x, y);
        return v.A * (1 + v.m * Math.cos(v.km * r - TAU * v.fm * t)) * Math.sin(v.kc * r - TAU * v.fm * 5 * t);
      },
      derived(v) {
        const lam = TAU / v.kc;
        const fc = v.fm * 5;
        return { lambda: lam, f: fc, T: 1 / Math.max(0.01, fc), speed: (TAU * fc) / v.kc, p2p: 2 * v.A * (1 + v.m), rms: null, w: TAU * fc, k: v.kc };
      },
    },
    {
      id: 'fm',
      name: 'FM Wave (Frequency Modulation)',
      category: 'Non-Linear & Modulated',
      motion: 'Transverse',
      periodicity: 'Periodic',
      linearity: 'Non-linear phase',
      medium: 'Vacuum (EM radio)',
      dispersion: 'Non-dispersive',
      keyProperty: 'Constant amplitude; frequency carries signal',
      formulaText: 'A · sin(k_c·x − ω_c·t + β·sin(k_m·x − ω_m·t))',
      customTemplate: 'A * sin(kc*x - 2*pi*fc*t + beta*sin(km*x - 2*pi*fm*t))',
      description: 'Instead of changing wave height, FM encodes information by stretching and compressing the instantaneous wavelength while keeping amplitude rock-steady—making it dramatically more immune to static noise than AM.',
      examples: ['FM music radio', 'Vibrato in singing/strings', 'FM synthesis (classic DX7 keys)', 'Telemetry links'],
      mathNote: 'Carson’s rule estimates FM bandwidth as BW ≈ 2(β + 1)f_m.',
      defaultPlotMode: 'space',
      color: '#c084fc',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.5, 0.05, 1.4),
        p('beta', 'Mod Index (β)', 'β', 0.0, 8.0, 0.1, 3.5, 'Strength of frequency swing'),
        p('kc', 'Carrier k_c', 'kᶜ', 1.5, 10.0, 0.1, 4.2),
        p('km', 'Message k_m', 'kᵐ', 0.2, 2.5, 0.05, 0.8),
        p('fm', 'Message Freq', 'fᵐ', 0.05, 1.5, 0.05, 0.35),
      ],
      eval1D(x, t, v) {
        return v.A * Math.sin(v.kc * x - TAU * v.fm * 2.5 * t + v.beta * Math.sin(v.km * x - TAU * v.fm * t));
      },
      eval2D(x, _y, t, v) {
        return this.eval1D(x, t, v);
      },
      derived(v) {
        const fc = v.fm * 2.5;
        return { lambda: TAU / v.kc, f: fc, T: 1 / Math.max(0.01, fc), speed: (TAU * fc) / v.kc, p2p: 2 * v.A, rms: v.A / Math.SQRT2, w: TAU * fc, k: v.kc };
      },
    },
    {
      id: 'packet',
      name: 'Gaussian Wave Packet',
      category: 'Quantum & Packets',
      motion: 'Transverse',
      periodicity: 'Localized / Aperiodic',
      linearity: 'Linear superposition',
      medium: 'Vacuum / Quantum / Fiber',
      dispersion: 'Dispersive (v_g ≠ v_p)',
      keyProperty: 'Envelope moves at v_g; ripples at v_p',
      formulaText: 'A · e^(−(x − v_g·t)² / 2σ²) · cos(k·(x − v_p·t))',
      customTemplate: 'A * gauss(x - vg*t, sigma) * cos(k * (x - vp*t))',
      description: 'A localized bundle of waves confined inside a Gaussian bell envelope. Crucial in quantum mechanics (de Broglie matter waves) and optics (ultrashort laser pulses): notice how inner ripples can slide right through the moving envelope when v_p ≠ v_g!',
      examples: ['Quantum electron probability wave', 'Ultrafast femtosecond laser pulses', 'Tsunami wave groups'],
      mathNote: 'Heisenberg uncertainty: narrowing σ in space necessarily broadens the packet’s spread in wave number Δk (Δx·Δk ≥ ½).',
      defaultPlotMode: 'space',
      color: '#60a5fa',
      params: [
        p('A', 'Peak Amplitude', 'A', 0.3, 2.8, 0.05, 1.8),
        p('sigma', 'Packet Width', 'σ', 0.4, 3.5, 0.05, 1.35, 'Spatial spread of the envelope'),
        p('k', 'Wave Number', 'k', 1.5, 10.0, 0.1, 4.8),
        p('vg', 'Group Velocity', 'vᵍ', -2.5, 2.5, 0.05, 0.9, 'Speed of the bell envelope'),
        p('vp', 'Phase Velocity', 'vᵖ', -3.0, 3.0, 0.05, 1.8, 'Speed of the inner crests'),
      ],
      eval1D(x, t, v) {
        const span = 12;
        // Wrap smoothly around window so the packet continuously re-enters
        const center = (((v.vg * t + span / 2) % span) + span) % span - span / 2;
        const dx = x - center;
        const env = v.A * Math.exp(-(dx * dx) / (2 * v.sigma * v.sigma));
        return env * Math.cos(v.k * (x - v.vp * t));
      },
      envelope(x, t, v) {
        const span = 12;
        const center = (((v.vg * t + span / 2) % span) + span) % span - span / 2;
        const dx = x - center;
        return v.A * Math.exp(-(dx * dx) / (2 * v.sigma * v.sigma));
      },
      eval2D(x, y, t, v) {
        const span = 12;
        const center = (((v.vg * t + span / 2) % span) + span) % span - span / 2;
        const d2 = (x - center) * (x - center) + y * y;
        return v.A * Math.exp(-d2 / (2 * v.sigma * v.sigma)) * Math.cos(v.k * (x - v.vp * t));
      },
      derived(v) {
        const lam = TAU / v.k;
        const f = Math.abs(v.vp) / lam;
        return { lambda: lam, f, T: f > 0 ? 1 / f : Infinity, speed: v.vp, p2p: 2 * v.A, rms: null, w: Math.abs(v.vp * v.k), k: v.k };
      },
    },
    {
      id: 'soliton',
      name: 'Soliton (KdV sech²)',
      category: 'Quantum & Packets',
      motion: 'Transverse',
      periodicity: 'Localized / Aperiodic',
      linearity: 'Non-linear',
      medium: 'Shallow water / Optical fiber',
      dispersion: 'Balanced by non-linearity',
      keyProperty: 'Holds its shape indefinitely; taller = faster',
      formulaText: 'A · sech²( √(A/4) · (x − v·t) )',
      customTemplate: 'A * sech(w * (x - c * t))^2',
      description: 'A remarkable self-reinforcing solitary wave where non-linear steepening exactly cancels dispersion. Discovered in 1834 in a Scottish canal, optical solitons carry data across transoceanic fiber cables for thousands of kilometers without spreading out.',
      examples: ['Tidal bores in rivers', 'Long-haul optical fiber pulses', 'Plasma ion-acoustic waves'],
      mathNote: 'In the Korteweg–de Vries (KdV) equation, taller solitons travel faster and survive collisions with other solitons unchanged!',
      defaultPlotMode: 'space',
      color: '#f59e0b',
      params: [
        p('A', 'Peak Height', 'A', 0.4, 3.0, 0.05, 2.0, 'Also increases width tightness & speed'),
        p('c', 'Wave Speed', 'v', -3.0, 3.0, 0.05, 1.4),
        p('w', 'Sharpness', 'w', 0.4, 2.5, 0.05, 0.95),
      ],
      eval1D(x, t, v) {
        const span = 14;
        const cx = (((v.c * t + span / 2) % span) + span) % span - span / 2;
        const s = sech(v.w * (x - cx));
        return v.A * s * s - 0.5;
      },
      eval2D(x, y, t, v) {
        const span = 14;
        const cx = (((v.c * t + span / 2) % span) + span) % span - span / 2;
        const s = sech(v.w * (x - cx + 0.25 * y));
        return v.A * s * s - 0.5;
      },
      derived(v) {
        return { lambda: null, f: null, T: null, speed: v.c, p2p: v.A, rms: null, w: null, k: null };
      },
    },
    {
      id: 'chirp',
      name: 'Linear Chirp Wave',
      category: 'Non-Linear & Modulated',
      motion: 'Transverse',
      periodicity: 'Aperiodic (swept freq)',
      linearity: 'Non-stationary',
      medium: 'Air / Vacuum / Space-time',
      dispersion: 'Frequency-swept',
      keyProperty: 'Frequency rises or falls smoothly over space/time',
      formulaText: 'A · sin( 2π · (f₀·x + ½·c·x²) − ω·t )',
      customTemplate: 'A * sin(2*pi*(f0*(x+6) + 0.5*sweep*(x+6)^2) - 2*pi*ft*t)',
      description: 'A wave whose frequency sweeps continuously upward (up-chirp) or downward (down-chirp). Bats use ultrasonic chirps for echolocation, and colliding black holes produce iconic rising gravitational-wave chirps detected by LIGO.',
      examples: ['Gravitational waves (LIGO)', 'Bat & dolphin sonar', 'Pulse-compression radar', 'Bird song'],
      mathNote: 'Instantaneous frequency increases linearly at rate c: f(x) = f₀ + c·x.',
      defaultPlotMode: 'space',
      color: '#38bdf8',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.5, 0.05, 1.35),
        p('f0', 'Start Spatial Freq', 'f₀', 0.05, 1.0, 0.02, 0.12),
        p('sweep', 'Chirp Rate', 'c', -0.15, 0.25, 0.005, 0.095, 'Positive = tighter waves to the right'),
        p('ft', 'Temporal Freq', 'fᵗ', 0.1, 2.0, 0.05, 0.65),
      ],
      eval1D(x, t, v) {
        const u = x + 6;
        return v.A * Math.sin(TAU * (v.f0 * u + 0.5 * v.sweep * u * u) - TAU * v.ft * t);
      },
      eval2D(x, y, t, v) {
        const r = Math.hypot(x, y);
        return v.A * Math.sin(TAU * (v.f0 * r + 0.5 * v.sweep * r * r) - TAU * v.ft * t);
      },
      derived(v) {
        return { lambda: 1 / Math.max(0.02, v.f0), f: v.ft, T: 1 / v.ft, speed: v.ft / Math.max(0.02, v.f0), p2p: 2 * v.A, rms: v.A / Math.SQRT2, w: TAU * v.ft, k: TAU * v.f0 };
      },
    },
    {
      id: 'sinc',
      name: 'Sinc Wave (Diffraction)',
      category: 'Electromagnetic & Optical',
      motion: 'Transverse',
      periodicity: 'Localized / Aperiodic',
      linearity: 'Linear',
      medium: 'Vacuum / Optics / DSP',
      dispersion: 'N/A',
      keyProperty: 'Fourier transform of a rectangular slit',
      formulaText: 'A · sin(k·(x − x₀)) / (k·(x − x₀))',
      customTemplate: 'A * sinc(k * (x - 0.5*sin(2*pi*f*t)))',
      description: 'The cardinal sine function appears everywhere in optics and digital signal processing. Its square, sinc²(x), gives the exact single-slit laser diffraction intensity pattern, and sinc is the ideal brick-wall low-pass filter impulse response.',
      examples: ['Single-slit diffraction pattern', 'Audio DAC reconstruction filter', 'Wi-Fi / OFDM pulse shaping'],
      mathNote: 'Defined as 1 at x = 0 via L’Hôpital’s rule. Zero-crossings occur at exact multiples of π/k.',
      defaultPlotMode: 'space',
      color: '#818cf8',
      params: [
        p('A', 'Peak Amplitude', 'A', 0.3, 2.8, 0.05, 2.0),
        p('k', 'Scale / Sharpness', 'k', 0.8, 8.0, 0.1, 3.2),
        p('f', 'Oscillation Rate', 'f', 0.0, 2.0, 0.05, 0.45, 'Subtle pulse breathing motion'),
        p('drift', 'Center Drift', 'd', 0.0, 3.0, 0.1, 1.0),
      ],
      eval1D(x, t, v) {
        const cx = v.drift * Math.sin(TAU * v.f * t);
        const u = v.k * (x - cx);
        return v.A * (Math.abs(u) < 1e-5 ? 1 : Math.sin(u) / u);
      },
      eval2D(x, y, t, v) {
        const r = v.k * Math.hypot(x, y) - TAU * v.f * t * 0.5;
        return v.A * (Math.abs(r) < 1e-5 ? 1 : Math.sin(r) / r);
      },
      derived(v) {
        return { lambda: TAU / v.k, f: v.f, T: v.f > 0 ? 1 / v.f : Infinity, speed: 0, p2p: v.A * 1.22, rms: null, w: TAU * v.f, k: v.k };
      },
    },
    {
      id: 'em_light',
      name: 'Electromagnetic Wave',
      category: 'Electromagnetic & Optical',
      motion: 'Transverse (E ⊥ B)',
      periodicity: 'Periodic',
      linearity: 'Linear',
      medium: 'Vacuum (no medium needed!)',
      dispersion: 'Non-dispersive in vacuum',
      keyProperty: 'Travels at speed of light c; orthogonal E & B fields',
      formulaText: 'E(x,t) = E₀·sin(kx − ωt),  B ⊥ E',
      customTemplate: 'E0 * sin(2*pi*x/lambda - 2*pi*f*t)',
      description: 'Self-propagating oscillations of electric (E) and magnetic (B) fields perpendicular to each other and to the direction of travel. Unlike sound or water waves, EM waves require NO physical medium and race through vacuum at c ≈ 299,792,458 m/s.',
      examples: ['Visible light', 'Radio & 5G signals', 'X-rays & Gamma rays', 'Wi-Fi & Bluetooth'],
      mathNote: 'In vacuum, E₀ / B₀ = c, and changing E induces B while changing B induces E (Maxwell’s equations).',
      defaultPlotMode: 'space',
      showDualField: true,
      color: '#f97316',
      params: [
        p('E0', 'Electric Field E₀', 'E₀', 0.2, 2.5, 0.05, 1.5),
        p('B_scale', 'Magnetic Field B₀', 'B₀', 0.1, 2.0, 0.05, 0.9, 'Shown in perpendicular projection'),
        p('f', 'Frequency', 'f', 0.1, 3.0, 0.05, 0.7),
        p('lambda', 'Wavelength', 'λ', 0.8, 10.0, 0.1, 3.8),
      ],
      eval1D(x, t, v) {
        return v.E0 * Math.sin((TAU / v.lambda) * x - TAU * v.f * t);
      },
      evalSecondary(x, t, v) {
        return v.B_scale * Math.sin((TAU / v.lambda) * x - TAU * v.f * t);
      },
      eval2D(x, y, t, v) {
        return v.E0 * Math.sin((TAU / v.lambda) * x - TAU * v.f * t) * Math.exp(-0.08 * y * y);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.E0, rms: v.E0 / Math.SQRT2, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'ripple2d',
      name: '2D Circular Ripple',
      category: '2D Waves',
      motion: 'Transverse (2D)',
      periodicity: 'Periodic',
      linearity: 'Linear',
      medium: '2D surface / 3D space slice',
      dispersion: 'Non-dispersive',
      keyProperty: 'Radial wavefronts spreading from a point source',
      formulaText: 'z(x,y,t) = A·sin(k·r − ω·t) / √(1 + α·r)',
      customTemplate: 'A * sin(2*pi*sqrt(x^2 + y^2)/lambda - 2*pi*f*t) / sqrt(1 + 0.35*sqrt(x^2+y^2))',
      description: 'When a pebble drops into a pond or an antenna radiates isotropically, circular wavefronts expand outward from the origin. Energy spreads around a growing circle of circumference 2πr, so amplitude decays gently as 1/√r.',
      examples: ['Pebble dropped in a pond', 'Point-source sound waves', 'Seismic epicenter surface waves'],
      mathNote: 'Switch to 2D Field view to see the concentric rings, or y(x) for a cross-section slice through the center.',
      defaultPlotMode: 'field2d',
      color: '#06b6d4',
      params: [
        p('A', 'Amplitude', 'A', 0.2, 2.8, 0.05, 1.8),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.75),
        p('lambda', 'Wavelength', 'λ', 0.6, 5.0, 0.05, 1.8),
        p('atten', 'Radial Falloff', 'α', 0.0, 0.8, 0.02, 0.25),
      ],
      eval1D(x, t, v) {
        const r = Math.abs(x);
        return (v.A * Math.sin((TAU / v.lambda) * r - TAU * v.f * t)) / Math.sqrt(1 + v.atten * r);
      },
      eval2D(x, y, t, v) {
        const r = Math.hypot(x, y);
        return (v.A * Math.sin((TAU / v.lambda) * r - TAU * v.f * t)) / Math.sqrt(1 + v.atten * r);
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 2 * v.A, rms: null, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
    {
      id: 'double_slit',
      name: '2D Double-Slit Interference',
      category: '2D Waves',
      motion: 'Transverse (2D)',
      periodicity: 'Periodic',
      linearity: 'Linear superposition',
      medium: 'Vacuum / Water / Quantum',
      dispersion: 'Non-dispersive',
      keyProperty: 'Constructive & destructive nodal lines',
      formulaText: 'z = A·[sin(k·r₁ − ωt) + sin(k·r₂ − ωt)]',
      customTemplate: 'A * (sin(2*pi*sqrt((x+d/2)^2+y^2)/lambda - 2*pi*f*t) + sin(2*pi*sqrt((x-d/2)^2+y^2)/lambda - 2*pi*f*t))',
      description: 'Thomas Young’s iconic 1801 experiment proving the wave nature of light (and later electrons!). Two coherent sources separated by distance d interfere to create stationary bright anti-nodal bands and dark nodal rays radiating across space.',
      examples: ['Laser double-slit diffraction', 'Phased-array radar/5G beamforming', 'Quantum wave-particle duality'],
      mathNote: 'Bright constructive maxima occur whenever the path-length difference |r₁ − r₂| equals an integer multiple of λ.',
      defaultPlotMode: 'field2d',
      color: '#a78bfa',
      params: [
        p('A', 'Source Amplitude', 'A', 0.2, 2.0, 0.05, 0.95),
        p('d', 'Slit Separation', 'd', 0.6, 8.0, 0.1, 3.2, 'Distance between the two sources'),
        p('lambda', 'Wavelength', 'λ', 0.5, 4.0, 0.05, 1.35),
        p('f', 'Frequency', 'f', 0.1, 2.5, 0.05, 0.7),
      ],
      eval1D(x, t, v) {
        const k = TAU / v.lambda;
        const w = TAU * v.f;
        const r1 = Math.hypot(x + v.d / 2, 2.2);
        const r2 = Math.hypot(x - v.d / 2, 2.2);
        return v.A * (Math.sin(k * r1 - w * t) + Math.sin(k * r2 - w * t));
      },
      eval2D(x, y, t, v) {
        const k = TAU / v.lambda;
        const w = TAU * v.f;
        const r1 = Math.hypot(x + v.d / 2, y);
        const r2 = Math.hypot(x - v.d / 2, y);
        return v.A * (Math.sin(k * r1 - w * t) + Math.sin(k * r2 - w * t));
      },
      derived(v) {
        return { lambda: v.lambda, f: v.f, T: 1 / v.f, speed: v.f * v.lambda, p2p: 4 * v.A, rms: null, w: TAU * v.f, k: TAU / v.lambda };
      },
    },
  ];

  const EQUATION_SNIPPETS = [
    { name: 'Traveling Sine', expr: 'A * sin(k*x - w*t)', vars: { A: 1.4, k: 1.6, w: 2.8 } },
    { name: 'Gaussian Packet', expr: 'A * gauss(x - sin(0.6*t)*3, sigma) * cos(k*x - w*t)', vars: { A: 1.9, sigma: 1.2, k: 4.5, w: 5.0 } },
    { name: 'Damped Echo', expr: 'A * exp(-decay * abs(x)) * cos(k*x - w*t)', vars: { A: 2.0, decay: 0.35, k: 3.2, w: 4.0 } },
    { name: 'Beats (2-tone)', expr: '0.8 * (sin(k1*x - w1*t) + sin(k2*x - w2*t))', vars: { k1: 3.0, k2: 3.7, w1: 3.0, w2: 4.1 } },
    { name: 'Square (Fourier)', expr: 'A * fourier_sq(k*x - w*t, N)', vars: { A: 1.3, k: 1.2, w: 2.2, N: 6 } },
    { name: 'Soliton sech²', expr: 'A * sech(b * (x - c*sin(0.5*t)))^2', vars: { A: 2.0, b: 1.1, c: 2.5 } },
    { name: '2D Ripple', expr: 'A * sin(k * sqrt(x^2 + y^2) - w*t)', vars: { A: 1.4, k: 3.0, w: 3.5 } },
    { name: '2D Interference', expr: 'sin(k*sqrt((x-d)^2+y^2) - w*t) + sin(k*sqrt((x+d)^2+y^2) - w*t)', vars: { k: 3.4, d: 1.8, w: 3.2 } },
  ];

  const MATH_CHIPS = [
    { label: 'sin(', insert: 'sin(' },
    { label: 'cos(', insert: 'cos(' },
    { label: 'exp(', insert: 'exp(' },
    { label: 'gauss(', insert: 'gauss(' },
    { label: 'sinc(', insert: 'sinc(' },
    { label: 'sech(', insert: 'sech(' },
    { label: 'sq(', insert: 'sq(' },
    { label: 'tri(', insert: 'tri(' },
    { label: 'saw(', insert: 'saw(' },
    { label: 'pulse(', insert: 'pulse(' },
    { label: 'abs(', insert: 'abs(' },
    { label: 'sqrt(', insert: 'sqrt(' },
    { label: 'fourier_sq(', insert: 'fourier_sq(' },
    { label: 'π', insert: 'pi' },
    { label: '^', insert: '^' },
    { label: 'x', insert: 'x' },
    { label: 'y', insert: 'y' },
    { label: 't', insert: 't' },
  ];

  const CATEGORIES = ['All', 'Mechanical', 'Electromagnetic & Optical', 'Signal / Periodic', 'Non-Linear & Modulated', 'Quantum & Packets', '2D Waves', 'Saved'];

  global.WAVE_DATA = {
    WAVES,
    EQUATION_SNIPPETS,
    MATH_CHIPS,
    CATEGORIES,
  };
})(typeof window !== 'undefined' ? window : globalThis);
