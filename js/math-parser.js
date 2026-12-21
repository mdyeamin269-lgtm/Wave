/* =====================================================================
   WaveLab — Safe Recursive-Descent Math Expression Parser
   Zero eval() / zero new Function(). Compiles equations into a fast AST
   evaluator closure and extracts custom user variables automatically.
   ===================================================================== */
(function (global) {
  'use strict';

  const CONSTANTS = {
    pi: Math.PI,
    PI: Math.PI,
    tau: Math.PI * 2,
    TAU: Math.PI * 2,
    e: Math.E,
    E: Math.E,
  };

  const BUILTIN_VARS = new Set(['x', 'y', 't', 'r']);

  function frac(v) {
    return v - Math.floor(v);
  }

  function sech(v) {
    if (Math.abs(v) > 350) return 0;
    return 1 / Math.cosh(v);
  }

  const FUNCTIONS = {
    // Trig
    sin: Math.sin,
    cos: Math.cos,
    tan: Math.tan,
    asin: Math.asin,
    acos: Math.acos,
    atan: Math.atan,
    atan2: Math.atan2,
    // Hyperbolic
    sinh: Math.sinh,
    cosh: Math.cosh,
    tanh: Math.tanh,
    sech,
    // Exp / Log / Roots
    exp: Math.exp,
    log: (v, base) => (base === undefined ? Math.log10(v) : Math.log(v) / Math.log(base)),
    ln: Math.log,
    sqrt: Math.sqrt,
    cbrt: Math.cbrt,
    pow: Math.pow,
    // Rounding / misc
    abs: Math.abs,
    sign: Math.sign,
    floor: Math.floor,
    ceil: Math.ceil,
    round: Math.round,
    min: Math.min,
    max: Math.max,
    mod: (a, b) => ((a % b) + b) % b,
    clamp: (v, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, v)),
    frac,
    // Wave & signal helpers
    step: (v) => (v >= 0 ? 1 : 0),
    heaviside: (v) => (v >= 0 ? 1 : 0),
    rect: (v) => (Math.abs(v) <= 0.5 ? 1 : 0),
    sq: (v, duty = 0.5) => (frac(v / (Math.PI * 2)) < duty ? 1 : -1),
    square: (v, duty = 0.5) => (frac(v / (Math.PI * 2)) < duty ? 1 : -1),
    tri: (v) => {
      const p = frac(v / (Math.PI * 2));
      return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
    },
    saw: (v) => 2 * frac(v / (Math.PI * 2) + 0.5) - 1,
    pulse: (v, duty = 0.25) => (frac(v / (Math.PI * 2)) < duty ? 1 : 0),
    gauss: (v, sigma = 1) => {
      const s = Math.max(0.0001, Math.abs(sigma));
      return Math.exp(-(v * v) / (2 * s * s));
    },
    gaussian: (v, sigma = 1) => {
      const s = Math.max(0.0001, Math.abs(sigma));
      return Math.exp(-(v * v) / (2 * s * s));
    },
    sinc: (v) => (Math.abs(v) < 1e-6 ? 1 : Math.sin(v) / v),
    // Pseudo-random deterministic noise (smooth-ish hash)
    noise: (v) => {
      const s = Math.sin(v * 12.9898 + 78.233) * 43758.5453;
      return (s - Math.floor(s)) * 2 - 1;
    },
    // Fourier sum helpers: fourier_sq(phase, N)
    fourier_sq: (phase, n = 5) => {
      const terms = Math.max(1, Math.min(40, Math.round(n)));
      let sum = 0;
      for (let i = 0; i < terms; i++) {
        const m = 2 * i + 1;
        sum += Math.sin(m * phase) / m;
      }
      return (4 / Math.PI) * sum;
    },
    fourier_tri: (phase, n = 5) => {
      const terms = Math.max(1, Math.min(40, Math.round(n)));
      let sum = 0;
      for (let i = 0; i < terms; i++) {
        const m = 2 * i + 1;
        const sign = i % 2 === 0 ? 1 : -1;
        sum += sign * Math.sin(m * phase) / (m * m);
      }
      return (8 / (Math.PI * Math.PI)) * sum;
    },
    fourier_saw: (phase, n = 5) => {
      const terms = Math.max(1, Math.min(40, Math.round(n)));
      let sum = 0;
      for (let m = 1; m <= terms; m++) {
        const sign = m % 2 === 1 ? 1 : -1;
        sum += sign * Math.sin(m * phase) / m;
      }
      return (2 / Math.PI) * sum;
    },
  };

  function normalizeInput(raw) {
    return String(raw || '')
      .replace(/−|–|—/g, '-')
      .replace(/×|·/g, '*')
      .replace(/÷/g, '/')
      .replace(/π/g, 'pi')
      .replace(/τ/g, 'tau')
      .replace(/ω/g, 'w')
      .replace(/φ|ϕ/g, 'phi')
      .replace(/λ/g, 'lambda')
      .replace(/γ/g, 'gamma')
      .replace(/σ/g, 'sigma')
      .replace(/β/g, 'beta')
      .replace(/α/g, 'alpha')
      .replace(/\*\*/g, '^')
      .trim();
  }

  function tokenize(expr) {
    const tokens = [];
    let i = 0;
    const len = expr.length;

    while (i < len) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }

      // Numbers (including scientific notation like 1.5e-2)
      if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(expr[i + 1] || ''))) {
        let start = i;
        while (i < len && /[0-9.]/.test(expr[i])) i++;
        if (i < len && (expr[i] === 'e' || expr[i] === 'E') && /[0-9+-]/.test(expr[i + 1] || '')) {
          i++;
          if (expr[i] === '+' || expr[i] === '-') i++;
          while (i < len && /[0-9]/.test(expr[i])) i++;
        }
        const numStr = expr.slice(start, i);
        const value = Number(numStr);
        if (!Number.isFinite(value)) throw new Error(`Invalid number "${numStr}"`);
        tokens.push({ type: 'num', value });
        continue;
      }

      // Identifiers (variables, constants, functions)
      if (/[a-zA-Z_]/.test(ch)) {
        let start = i;
        while (i < len && /[a-zA-Z0-9_]/.test(expr[i])) i++;
        tokens.push({ type: 'id', value: expr.slice(start, i) });
        continue;
      }

      if ('+-*/^(),'.includes(ch)) {
        const type = ch === '(' ? 'lp' : ch === ')' ? 'rp' : ch === ',' ? 'comma' : 'op';
        tokens.push({ type, value: ch });
        i++;
        continue;
      }

      throw new Error(`Unexpected character "${ch}" at position ${i + 1}`);
    }

    // Insert implicit multiplication tokens where natural:
    // 2x, 2sin(x), x(t), (a)(b), (a)x, 2(x+1), pi x
    const out = [];
    for (let j = 0; j < tokens.length; j++) {
      const cur = tokens[j];
      if (out.length > 0) {
        const prev = out[out.length - 1];
        const prevEndsValue =
          prev.type === 'num' ||
          prev.type === 'rp' ||
          (prev.type === 'id' && !Object.prototype.hasOwnProperty.call(FUNCTIONS, prev.value));
        const curStartsValue = cur.type === 'num' || cur.type === 'id' || cur.type === 'lp';
        if (prevEndsValue && curStartsValue) {
          out.push({ type: 'op', value: '*' });
        }
      }
      out.push(cur);
    }
    return out;
  }

  function compile(rawExpr) {
    const normalized = normalizeInput(rawExpr);
    if (!normalized) {
      return { ok: false, error: 'Enter a wave equation, e.g. A * sin(k*x - w*t)', variables: [], evaluate: null };
    }

    try {
      const tokens = tokenize(normalized);
      let pos = 0;
      const customVars = new Set();

      const peek = () => tokens[pos];
      const consume = () => tokens[pos++];

      function parseExpr() {
        let left = parseTerm();
        while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
          const op = consume().value;
          const right = parseTerm();
          const l = left;
          left = op === '+' ? (s) => l(s) + right(s) : (s) => l(s) - right(s);
        }
        return left;
      }

      function parseTerm() {
        let left = parseUnary();
        while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
          const op = consume().value;
          const right = parseUnary();
          const l = left;
          left = op === '*' ? (s) => l(s) * right(s) : (s) => {
            const d = right(s);
            return d === 0 ? NaN : l(s) / d;
          };
        }
        return left;
      }

      function parseUnary() {
        if (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
          const op = consume().value;
          const operand = parseUnary();
          return op === '-' ? (s) => -operand(s) : operand;
        }
        return parsePower();
      }

      function parsePower() {
        const base = parsePrimary();
        if (peek() && peek().type === 'op' && peek().value === '^') {
          consume();
          const exponent = parseUnary(); // right-associative, handles 2^-x
          return (s) => Math.pow(base(s), exponent(s));
        }
        return base;
      }

      function parsePrimary() {
        const tok = peek();
        if (!tok) throw new Error('Unexpected end of equation');

        if (tok.type === 'num') {
          consume();
          const v = tok.value;
          return () => v;
        }

        if (tok.type === 'lp') {
          consume();
          const inner = parseExpr();
          if (!peek() || peek().type !== 'rp') {
            throw new Error('Missing closing parenthesis ")"');
          }
          consume();
          return inner;
        }

        if (tok.type === 'id') {
          consume();
          const name = tok.value;

          // Function call
          if (peek() && peek().type === 'lp') {
            if (!Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
              throw new Error(`Unknown function "${name}"`);
            }
            const fn = FUNCTIONS[name];
            consume(); // '('
            const args = [];
            if (peek() && peek().type !== 'rp') {
              args.push(parseExpr());
              while (peek() && peek().type === 'comma') {
                consume();
                args.push(parseExpr());
              }
            }
            if (!peek() || peek().type !== 'rp') {
              throw new Error(`Missing ")" after ${name}(…)`);
            }
            consume();
            if (args.length === 0) throw new Error(`Function "${name}" requires at least 1 argument`);
            return (s) => {
              const vals = args.map((a) => a(s));
              return fn(...vals);
            };
          }

          // Constant
          if (Object.prototype.hasOwnProperty.call(CONSTANTS, name)) {
            const c = CONSTANTS[name];
            return () => c;
          }

          // Variable
          if (!BUILTIN_VARS.has(name)) {
            if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name)) {
              throw new Error(`Function "${name}" needs parentheses, e.g. ${name}(x)`);
            }
            customVars.add(name);
          }
          return (s) => {
            const v = s[name];
            return v === undefined ? 0 : v;
          };
        }

        throw new Error(`Unexpected token "${tok.value}"`);
      }

      const evaluator = parseExpr();
      if (pos < tokens.length) {
        throw new Error(`Unexpected "${tokens[pos].value}" in equation`);
      }

      return {
        ok: true,
        normalized,
        error: null,
        variables: Array.from(customVars),
        evaluate: evaluator,
      };
    } catch (err) {
      return {
        ok: false,
        normalized,
        error: err.message,
        variables: [],
        evaluate: null,
      };
    }
  }

  global.WaveMath = {
    compile,
    normalizeInput,
    FUNCTIONS: Object.keys(FUNCTIONS),
    CONSTANTS: Object.keys(CONSTANTS),
  };
})(typeof window !== 'undefined' ? window : globalThis);
