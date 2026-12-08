/**
 * Pure electrical simulation engine for the three-diode, three-capacitor
 * asymmetric differential voltage tripler.
 *
 * Zero DOM/SVG dependencies. Uses Backward Euler capacitor companion models
 * (with ESR) and a C1-continuous Shockley-linearized diode I-V model solved
 * via damped 4x4 Newton-Raphson Modified Nodal Analysis (MNA).
 */

const DIODE_IS = 1e-11;
const DIODE_NVT = 0.032;
const DIODE_R_ON = 0.5;
const DIODE_G_ON = 1 / DIODE_R_ON;
const DIODE_G_LEAK = 1e-9;
const DIODE_V_LIN = DIODE_NVT * Math.log(DIODE_NVT / (DIODE_IS * DIODE_R_ON));
const DIODE_I_LIN = DIODE_IS * (Math.exp(DIODE_V_LIN / DIODE_NVT) - 1) + DIODE_G_LEAK * DIODE_V_LIN;

function evaluateDiode(vd) {
  if (vd <= DIODE_V_LIN) {
    const clampedArg = Math.max(vd / DIODE_NVT, -300);
    const expTerm = Math.exp(clampedArg);
    const current = DIODE_IS * (expTerm - 1) + DIODE_G_LEAK * vd;
    const conductance = (DIODE_IS / DIODE_NVT) * expTerm + DIODE_G_LEAK;
    return { current, conductance };
  }
  const dv = vd - DIODE_V_LIN;
  return {
    current: DIODE_I_LIN + (DIODE_G_ON + DIODE_G_LEAK) * dv,
    conductance: DIODE_G_ON + DIODE_G_LEAK,
  };
}

function solveLinear4x4(A, b) {
  // Partial-pivoting Gaussian elimination on a 4x4 copy.
  const m = [
    [A[0][0], A[0][1], A[0][2], A[0][3], b[0]],
    [A[1][0], A[1][1], A[1][2], A[1][3], b[1]],
    [A[2][0], A[2][1], A[2][2], A[2][3], b[2]],
    [A[3][0], A[3][1], A[3][2], A[3][3], b[3]],
  ];

  for (let col = 0; col < 4; col += 1) {
    let pivotRow = col;
    let pivotAbs = Math.abs(m[col][col]);
    for (let row = col + 1; row < 4; row += 1) {
      const candidate = Math.abs(m[row][col]);
      if (candidate > pivotAbs) {
        pivotAbs = candidate;
        pivotRow = row;
      }
    }
    if (pivotAbs < 1e-18) {
      return [0, 0, 0, 0];
    }
    if (pivotRow !== col) {
      const tmp = m[col];
      m[col] = m[pivotRow];
      m[pivotRow] = tmp;
    }

    const invPivot = 1 / m[col][col];
    for (let j = col; j < 5; j += 1) {
      m[col][j] *= invPivot;
    }

    for (let row = 0; row < 4; row += 1) {
      if (row === col) continue;
      const factor = m[row][col];
      if (factor === 0) continue;
      for (let j = col; j < 5; j += 1) {
        m[row][j] -= factor * m[col][j];
      }
    }
  }

  return [m[0][4], m[1][4], m[2][4], m[3][4]];
}

const DEFAULT_PARAMS = {
  vp: 10.0,
  freq: 60,
  rs: 2.0,
  c1: 100e-6,
  c2: 100e-6,
  c3: 100e-6,
  esr: 0.2,
  rLoad: 22000,
  phase0: Math.PI,
  stepsPerCycle: 240,
  // 'none' | 'reversed-d2' (D2 inserted backwards) | 'reversed-c1' (electrolytic C1 inserted backwards)
  faultMode: 'none',
};

// shortcut: a reverse-biased electrolytic is modeled as a fixed 100 Ω leakage path across C1, not a
// dielectric-breakdown model; upgrade if the troubleshooting clip ever needs quantitative accuracy.
const REVERSED_C1_LEAK_G = 1 / 100;
// Oscilloscope can show up to 10 AC cycles (auto timebase rounds 5 cycles up to a 1-2-5 step).
const HISTORY_CYCLES = 10.5;

export class VoltageTriplerSimulation {
  constructor(options = {}) {
    this.params = { ...DEFAULT_PARAMS, ...options };
    this.maxHistorySamples = Math.round(this.params.stepsPerCycle * HISTORY_CYCLES);
    this.reset();
  }

  reset(options = {}) {
    if (Object.keys(options).length > 0) {
      this.params = { ...this.params, ...options };
      this.maxHistorySamples = Math.round(this.params.stepsPerCycle * HISTORY_CYCLES);
    }

    this.t = 0;
    this.vVAC = 0;
    this.vN1 = 0;
    this.vPos = 0;
    this.vNeg = 0;

    this.vC1 = 0;
    this.vC2 = 0;
    this.vC3 = 0;

    this.iC1 = 0;
    this.iC2 = 0;
    this.iC3 = 0;
    this.iD1 = 0;
    this.iD2 = 0;
    this.iD3 = 0;
    this.iSource = 0;
    this.iLoad = 0;
    this.vSource = 0;
    this.kclResidual = 0;

    this.history = [];
    this._recordHistory();
  }

  setParams(partial) {
    this.params = { ...this.params, ...partial };
    this.maxHistorySamples = Math.round(this.params.stepsPerCycle * HISTORY_CYCLES);
  }

  // +1 normal, -1 when D2 is inserted backwards (anode at OUT+, cathode at B).
  _d2Sign() {
    return this.params.faultMode === 'reversed-d2' ? -1 : 1;
  }

  _computeSourceVoltage(time) {
    return this.params.vp * Math.sin(2 * Math.PI * this.params.freq * time + this.params.phase0);
  }

  _assembleMna(v, vSource, dt) {
    const [vVAC, vN1, vPos, vNeg] = v;
    const { rs, c1, c2, c3, esr, rLoad } = this.params;

    const gs = 1 / rs;
    const gc1 = 1 / (esr + dt / c1);
    const gc2 = 1 / (esr + dt / c2);
    const gc3 = 1 / (esr + dt / c3);
    const gLoad = 1 / rLoad;

    const iSource = gs * (vVAC - vSource);
    const iC1 = gc1 * (vN1 - vVAC - this.vC1);
    const iC2 = gc2 * (vPos - this.vC2);
    const iC3 = gc3 * (-vNeg - this.vC3);
    const iLoad = gLoad * (vPos - vNeg);

    const s2 = this._d2Sign();
    const d1 = evaluateDiode(-vN1);
    const d2 = evaluateDiode(s2 * (vN1 - vPos));
    const d3 = evaluateDiode(vNeg - vVAC);
    const iD2Node = s2 * d2.current; // B -> OUT+ direction; d(s·I(s·v))/dv = G, so J is unchanged

    const gLeak = this.params.faultMode === 'reversed-c1' ? REVERSED_C1_LEAK_G : 0;
    const iLeak = gLeak * (vN1 - vVAC); // B -> A, bypasses the dielectric so it never charges C1

    // KCL residuals (sum of currents leaving each node).
    const f = [
      iSource - iC1 - iLeak - d3.current,
      iC1 + iLeak - d1.current + iD2Node,
      iC2 - iD2Node + iLoad,
      -iC3 + d3.current - iLoad,
    ];

    const J = [
      [gs + gc1 + gLeak + d3.conductance, -gc1 - gLeak, 0, -d3.conductance],
      [-gc1 - gLeak, gc1 + gLeak + d1.conductance + d2.conductance, -d2.conductance, 0],
      [0, -d2.conductance, gc2 + d2.conductance + gLoad, -gLoad],
      [-d3.conductance, 0, -gLoad, gc3 + d3.conductance + gLoad],
    ];

    return { f, J, iSource, iC1, iC2, iC3, iLoad, d1, d2, d3, iD2Node };
  }

  step(dt) {
    if (dt <= 0) return;

    const nextT = this.t + dt;
    const vSource = this._computeSourceVoltage(nextT);
    const v = [this.vVAC, this.vN1, this.vPos, this.vNeg];

    let assembled;
    for (let iter = 0; iter < 40; iter += 1) {
      assembled = this._assembleMna(v, vSource, dt);
      const negF = [-assembled.f[0], -assembled.f[1], -assembled.f[2], -assembled.f[3]];
      const dv = solveLinear4x4(assembled.J, negF);

      let maxDv = 0;
      for (let i = 0; i < 4; i += 1) {
        const absDv = Math.abs(dv[i]);
        if (absDv > maxDv) maxDv = absDv;
      }

      // Limit per-iteration voltage excursion so exponential diode jumps stay well-conditioned.
      const damp = maxDv > 0.25 ? 0.25 / maxDv : 1.0;
      for (let i = 0; i < 4; i += 1) {
        v[i] += dv[i] * damp;
      }

      if (maxDv < 1e-8) {
        break;
      }
    }

    assembled = this._assembleMna(v, vSource, dt);
    this.t = nextT;
    this.vSource = vSource;
    [this.vVAC, this.vN1, this.vPos, this.vNeg] = v;

    this.iSource = assembled.iSource;
    this.iC1 = assembled.iC1;
    this.iC2 = assembled.iC2;
    this.iC3 = assembled.iC3;
    this.iD1 = assembled.d1.current;
    this.iD2 = assembled.iD2Node;
    this.iD3 = assembled.d3.current;
    this.iLoad = assembled.iLoad;

    this.vC1 += (dt / this.params.c1) * this.iC1;
    this.vC2 += (dt / this.params.c2) * this.iC2;
    this.vC3 += (dt / this.params.c3) * this.iC3;

    this.kclResidual = Math.max(
      Math.abs(assembled.f[0]),
      Math.abs(assembled.f[1]),
      Math.abs(assembled.f[2]),
      Math.abs(assembled.f[3]),
    );

    this._recordHistory();
  }

  advanceTo(targetSimTime) {
    if (targetSimTime <= this.t) return;
    const subDt = 1 / (this.params.freq * this.params.stepsPerCycle);
    while (this.t + subDt < targetSimTime) {
      this.step(subDt);
    }
    const rem = targetSimTime - this.t;
    if (rem > 1e-12) {
      this.step(rem);
    }
  }

  _recordHistory() {
    this.history.push({
      t: this.t,
      vSource: this.vSource,
      vAC: this.vVAC,
      vN1: this.vN1,
      vOutPos: this.vPos,
      vOutNeg: this.vNeg,
      vOut: this.vPos - this.vNeg,
      iD1: this.iD1,
      iD2: this.iD2,
      iD3: this.iD3,
    });
    if (this.history.length > this.maxHistorySamples) {
      this.history.shift();
    }
  }

  getHistory() {
    return this.history;
  }

  getKclResidual() {
    return this.kclResidual;
  }

  _classifyDiode(vd, id) {
    if (id > 0.0005) return 'conducting';
    if (vd < -0.1) return 'blocking';
    return 'idle';
  }

  _classifyCap(ic) {
    if (ic > 0.0005) return 'charging';
    if (ic < -0.0005) return 'discharging';
    return 'holding';
  }

  getState() {
    const vd1 = -this.vN1;
    const s2 = this._d2Sign();
    const vd2 = s2 * (this.vN1 - this.vPos); // device anode-cathode bias
    const vd3 = this.vNeg - this.vVAC;
    const cycle = this.t * this.params.freq;
    const halfCycle =
      this.vSource > 0.05 ? 'positive' : this.vSource < -0.05 ? 'negative' : 'zero';

    let ripplePp = null;
    if (cycle >= 2.0 && this.history.length > 2) {
      const windowStart = this.t - 1 / this.params.freq;
      let vMin = Infinity;
      let vMax = -Infinity;
      let count = 0;
      for (let i = this.history.length - 1; i >= 0; i -= 1) {
        const sample = this.history[i];
        if (sample.t < windowStart) break;
        if (sample.vOut < vMin) vMin = sample.vOut;
        if (sample.vOut > vMax) vMax = sample.vOut;
        count += 1;
      }
      if (count >= 2) {
        ripplePp = vMax - vMin;
      }
    }

    return {
      t: this.t,
      cycle,
      vp: this.params.vp,
      freq: this.params.freq,
      rLoad: this.params.rLoad,
      faultMode: this.params.faultMode,
      vSource: this.vSource,
      vAC: this.vVAC,
      vN1: this.vN1,
      vOutPos: this.vPos,
      vOutNeg: this.vNeg,
      vOut: this.vPos - this.vNeg,
      ripplePp,
      halfCycle,
      vC1: this.vC1,
      vC2: this.vC2,
      vC3: this.vC3,
      iC1: this.iC1,
      iC2: this.iC2,
      iC3: this.iC3,
      vd1,
      vd2,
      vd3,
      iD1: this.iD1,
      iD2: this.iD2,
      iD3: this.iD3,
      iSource: this.iSource,
      iLoad: this.iLoad,
      diodes: {
        D1: this._classifyDiode(vd1, this.iD1),
        D2: this._classifyDiode(vd2, s2 * this.iD2),
        D3: this._classifyDiode(vd3, this.iD3),
      },
      capacitors: {
        C1: this._classifyCap(this.iC1),
        C2: this._classifyCap(this.iC2),
        C3: this._classifyCap(this.iC3),
      },
    };
  }
}
