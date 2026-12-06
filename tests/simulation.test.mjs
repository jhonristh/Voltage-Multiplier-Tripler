import test from 'node:test';
import assert from 'node:assert/strict';
import { VoltageTriplerSimulation } from '../js/simulation.js';

test('KCL residual stays below 1e-6 A during transient and steady state', () => {
  const sim = new VoltageTriplerSimulation({ vp: 10, rLoad: 22000 });
  const subDt = 1 / (60 * 240);
  let maxResidual = 0;

  for (let i = 0; i < 240 * 10; i += 1) {
    sim.step(subDt);
    const res = sim.getKclResidual();
    if (res > maxResidual) maxResidual = res;
  }

  assert.ok(maxResidual < 1e-6, `Expected KCL residual < 1e-6 A, got ${maxResidual}`);
});

test('First negative half-cycle charges C1 and C3 via D1 and D3 while D2 blocks', () => {
  const sim = new VoltageTriplerSimulation({ vp: 10, rLoad: 1e6 });
  // Peak of first negative half-cycle occurs at 0.25 cycle.
  sim.advanceTo(0.25 / 60);
  const peakNeg = sim.getState();

  assert.equal(peakNeg.halfCycle, 'negative');
  assert.equal(peakNeg.diodes.D1, 'conducting');
  assert.equal(peakNeg.diodes.D3, 'conducting');
  assert.equal(peakNeg.diodes.D2, 'blocking');

  assert.ok(peakNeg.vC1 > 8.7 && peakNeg.vC1 < 9.6, `Expected vC1 ~ 9.0 V at neg peak, got ${peakNeg.vC1}`);
  assert.ok(peakNeg.vC3 > 8.7 && peakNeg.vC3 < 9.6, `Expected vC3 ~ 9.0 V at neg peak, got ${peakNeg.vC3}`);
  assert.ok(Math.abs(peakNeg.vC2) < 0.1, `Expected vC2 near 0 V at neg peak, got ${peakNeg.vC2}`);

  // End of first negative half-cycle (0.50 cycle): C3 holds ~9.1 V, and C1 has begun sharing into C2 as Vs rose toward 0 V.
  sim.advanceTo(0.5 / 60);
  const endNeg = sim.getState();

  assert.ok(endNeg.vC3 > 8.8 && endNeg.vC3 < 9.6, `Expected vC3 ~ 9.15 V, got ${endNeg.vC3}`);
  assert.ok(endNeg.vOutNeg < -8.8 && endNeg.vOutNeg > -9.6, `Expected vOutNeg ~ -9.15 V, got ${endNeg.vOutNeg}`);
  assert.ok(endNeg.vC1 + endNeg.vC2 > 8.8, `Expected conserved pump charge vC1 + vC2 > 8.8 V, got ${endNeg.vC1 + endNeg.vC2}`);
});

test('First positive half-cycle conducts D2, blocks D1/D3, and boosts C2 without reversing C1 beyond diode drop', () => {
  const sim = new VoltageTriplerSimulation({ vp: 10, rLoad: 1e6 });
  sim.advanceTo(0.75 / 60);
  const peakPos = sim.getState();

  assert.equal(peakPos.halfCycle, 'positive');
  assert.equal(peakPos.diodes.D2, 'conducting');
  assert.equal(peakPos.diodes.D1, 'blocking');
  assert.equal(peakPos.diodes.D3, 'blocking');

  sim.advanceTo(1.0 / 60);
  const endPos = sim.getState();

  assert.ok(endPos.vC2 > 8.8 && endPos.vC2 < 10.0, `Expected C2 pumped to ~9.2 V on cycle 1, got ${endPos.vC2}`);
  assert.ok(endPos.vC1 >= -0.15, `Expected C1 reverse excursion < 0.15 V, got ${endPos.vC1}`);
});

test('Steady-state reaches ~3*Vp - 3*Vf differential output with positive capacitor polarities', () => {
  const sim = new VoltageTriplerSimulation({ vp: 10, rLoad: 1e6 });
  sim.advanceTo(15 / 60);
  const st = sim.getState();

  assert.ok(st.vOutPos >= 18.2 && st.vOutPos <= 19.0, `Expected vOutPos in [18.2, 19.0], got ${st.vOutPos}`);
  assert.ok(st.vOutNeg >= -9.6 && st.vOutNeg <= -9.0, `Expected vOutNeg in [-9.6, -9.0], got ${st.vOutNeg}`);
  assert.ok(st.vOut >= 27.2 && st.vOut <= 28.6, `Expected vOut in [27.2, 28.6], got ${st.vOut}`);
  assert.ok(st.vC1 >= 0 && st.vC2 >= 0 && st.vC3 >= 0, 'All electrolytic capacitors must maintain >= 0 V polarity');
});

test('Heavier load increases ripple and lowers mean differential output', () => {
  const noLoad = new VoltageTriplerSimulation({ vp: 10, rLoad: 1e6 });
  const heavyLoad = new VoltageTriplerSimulation({ vp: 10, rLoad: 4700 });

  noLoad.advanceTo(20 / 60);
  heavyLoad.advanceTo(20 / 60);

  const measureLastCycle = (sim) => {
    const samples = [];
    const subDt = 1 / (60 * 240);
    for (let i = 0; i < 240; i += 1) {
      sim.step(subDt);
      samples.push(sim.getState().vOut);
    }
    const min = Math.min(...samples);
    const max = Math.max(...samples);
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    return { ripple: max - min, mean };
  };

  const nl = measureLastCycle(noLoad);
  const hl = measureLastCycle(heavyLoad);

  assert.ok(hl.ripple > nl.ripple * 5, `Expected much higher ripple under 4.7k load (${hl.ripple} vs ${nl.ripple})`);
  assert.ok(hl.mean < nl.mean - 0.5, `Expected lower mean Vout under 4.7k load (${hl.mean} vs ${nl.mean})`);
});

test('Input peak scaling tracks 3*Vp - 3*Vf across Vp = 5 V and Vp = 15 V', () => {
  const sim5 = new VoltageTriplerSimulation({ vp: 5, rLoad: 1e6 });
  const sim15 = new VoltageTriplerSimulation({ vp: 15, rLoad: 1e6 });

  sim5.advanceTo(18 / 60);
  sim15.advanceTo(18 / 60);

  const v5 = sim5.getState().vOut;
  const v15 = sim15.getState().vOut;

  assert.ok(v5 >= 12.6 && v5 <= 14.0, `Expected Vout(Vp=5) ~ 13.0 V, got ${v5}`);
  assert.ok(v15 >= 42.0 && v15 <= 44.0, `Expected Vout(Vp=15) ~ 43.0 V, got ${v15}`);
});

test('Multisim Group 4 lab configuration (Vp=5 V, f=60 Hz / 120 Hz, R1=100 kOhm) settles accurately', () => {
  const sim60 = new VoltageTriplerSimulation({ vp: 5, freq: 60, rLoad: 100000 });
  assert.equal(sim60.getState().ripplePp, null, 'ripplePp should be null while cycle < 2');

  sim60.advanceTo(20 / 60);
  const st60 = sim60.getState();
  assert.ok(st60.vOut >= 12.5 && st60.vOut <= 13.8, `Expected Vout in [12.5, 13.8] V, got ${st60.vOut}`);
  assert.ok(st60.ripplePp !== null && st60.ripplePp < 0.08, `Expected small ripple < 0.08 V, got ${st60.ripplePp}`);

  const sim120 = new VoltageTriplerSimulation({ vp: 5, freq: 120, rLoad: 100000 });
  const subDt120 = 1 / (120 * 240);
  let maxRes = 0;
  for (let i = 0; i < 240 * 15; i += 1) {
    sim120.step(subDt120);
    maxRes = Math.max(maxRes, sim120.getKclResidual());
  }
  assert.ok(maxRes < 1e-6, `Expected 120 Hz KCL residual < 1e-6 A, got ${maxRes}`);
  const st120 = sim120.getState();
  assert.ok(st120.vOut >= 12.5 && st120.vOut <= 13.8, `Expected 120 Hz Vout in [12.5, 13.8] V, got ${st120.vOut}`);
});
