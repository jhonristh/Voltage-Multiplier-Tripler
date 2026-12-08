import test from 'node:test';
import assert from 'node:assert/strict';
import { VoltageTriplerSimulation } from '../js/simulation.js';
import { BATCH_CLIPS, DIRECTOR_CLIPS } from '../js/storyboard.js';

test('15 kHz 4.5 Vp preset converges to ~11.59 V DC with < 1 mV (< 0.01%) ripple', () => {
  const sim = new VoltageTriplerSimulation({ vp: 4.5, freq: 15000, rLoad: 100000 });
  sim.advanceTo(6000 / 15000);
  const st = sim.getState();

  assert.ok(st.vOutPos > 7.65 && st.vOutPos < 7.8, `OUT+ ${st.vOutPos}`);
  assert.ok(st.vOutNeg < -3.8 && st.vOutNeg > -3.92, `OUT- ${st.vOutNeg}`);
  assert.ok(st.vOut > 11.45 && st.vOut < 11.7, `DIFF ${st.vOut}`);
  assert.ok(st.ripplePp !== null && st.ripplePp < 0.001, `ripple ${st.ripplePp}`);
  assert.ok(st.ripplePp / st.vOut < 0.0001, `ripple pct ${st.ripplePp / st.vOut}`);
  assert.ok(sim.getKclResidual() < 1e-10, `KCL ${sim.getKclResidual()}`);
});

test('faultMode reversed-d2 collapses output and recovers cleanly when reset to none', () => {
  const sim = new VoltageTriplerSimulation({ vp: 5, freq: 60, rLoad: 100000, faultMode: 'reversed-d2' });
  sim.advanceTo(9 / 60);
  const faultState = sim.getState();
  assert.ok(faultState.vOut < 5.0, `reversed D2 should fail to multiply, got ${faultState.vOut}`);
  assert.ok(sim.getKclResidual() < 1e-10);

  sim.setParams({ faultMode: 'none' });
  sim.advanceTo(20 / 60);
  const fixedState = sim.getState();
  assert.ok(fixedState.vOut > 12.6, `recovered output should reach ~13 V, got ${fixedState.vOut}`);

  const c1Fault = new VoltageTriplerSimulation({ vp: 5, freq: 60, rLoad: 100000, faultMode: 'reversed-c1' });
  c1Fault.advanceTo(15 / 60);
  assert.ok(c1Fault.getState().vOut < fixedState.vOut - 1.5, 'reversed C1 should degrade output');
  assert.ok(c1Fault.getKclResidual() < 1e-10);
});

test('Director clips define exact batch lineup, beat sub-clips, PiP cues, and fault tags', () => {
  assert.deepEqual(
    BATCH_CLIPS.map((c) => [c.filename, c.duration]),
    [
      ['01_segment-c-basic-operating-principle_60s', 60],
      ['02_part-1ab-opening-broll_20s', 20],
      ['03_part-2c-jiar-15khz-validation_35s', 35],
      ['04_part-3b-troubleshooting-polarity_18s', 18],
    ],
  );
  assert.equal(DIRECTOR_CLIPS.length, 9);

  // Clip 2: continuous push-in, zero PiP
  const c2Start = BATCH_CLIPS[1].evaluate(0);
  const c2End = BATCH_CLIPS[1].evaluate(20);
  assert.ok(c2End.cameraPose.zoom > c2Start.cameraPose.zoom + 0.2);
  assert.equal(c2End.pip.scope, 0);
  assert.equal(c2End.pip.dmm, 0);

  // Clip 3: overview -> scope -> scope + DMM
  const c3 = BATCH_CLIPS[2];
  assert.equal(c3.evaluate(5).pip.scope, 0);
  assert.equal(c3.evaluate(5).pip.dmm, 0);
  assert.equal(c3.evaluate(15).pip.scope, 1);
  assert.equal(c3.evaluate(15).pip.dmm, 0);
  assert.equal(c3.evaluate(28).pip.scope, 1);
  assert.equal(c3.evaluate(28).pip.dmm, 1);

  // Clip 4: fault tag -> fixed tag at 9s
  const c4 = BATCH_CLIPS[3];
  assert.equal(c4.evaluate(4).faultTag.tone, 'fault');
  assert.equal(c4.evaluate(14).faultTag.tone, 'fixed');
  assert.equal(c4.events[0].at, 9);
  assert.equal(c4.events[0].params.faultMode, 'none');

  // Individual Beat 2 sub-clip matches Clip 1 at t = 8 + localT
  const beat2 = DIRECTOR_CLIPS.find((c) => c.filename === '01b_beat2_15s');
  assert.equal(beat2.duration, 15);
  assert.equal(beat2.evaluate(5).act.id, 'segc-2');
});
