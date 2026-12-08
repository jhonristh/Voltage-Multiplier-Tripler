import test from 'node:test';
import assert from 'node:assert/strict';
import { VoltageTriplerSimulation } from '../js/simulation.js';
import {
  SEGMENT_C_DURATION,
  SEGMENT_C_PRESET,
  SEGMENT_C_BEATS,
  segmentCTimeToSimTime,
  evaluateSegmentC,
} from '../js/storyboard.js';

function sweep(from, to, step = 0.02) {
  const sim = new VoltageTriplerSimulation({ ...SEGMENT_C_PRESET });
  const states = [];
  for (let t = 0; t <= to + 1e-9; t += step) {
    sim.advanceTo(segmentCTimeToSimTime(t, SEGMENT_C_PRESET.freq));
    if (t >= from - 1e-9) states.push({ t, ...sim.getState() });
  }
  return states;
}

test('Segment C defines 5 beats over 60 s in pure-circuit mode with 13 AC cycles', () => {
  assert.equal(SEGMENT_C_BEATS.length, 5);
  assert.equal(segmentCTimeToSimTime(5), 0);
  assert.ok(Math.abs(segmentCTimeToSimTime(SEGMENT_C_DURATION) * 60 - 13) < 1e-9);

  const b1Diodes = evaluateSegmentC(3.5);
  assert.equal(b1Diodes.pureCircuit, true);
  assert.equal(b1Diodes.stagePose, null);
  assert.equal(b1Diodes.activeComponents, null);
  assert.deepEqual([...b1Diodes.pulseComponents], ['D1', 'D2', 'D3']);

  const b1Caps = evaluateSegmentC(6.2);
  assert.deepEqual([...b1Caps.pulseComponents], ['C1', 'C2', 'C3']);

  const b5 = evaluateSegmentC(60);
  assert.equal(b5.act.id, 'segc-5');
  assert.equal(b5.activeComponents, null);
});

test('Beat 2 (8–23 s): D1/D3 conduct, D2 off, D2/C2 dimmed', () => {
  const frame = evaluateSegmentC(15);
  assert.equal(frame.act.id, 'segc-2');
  assert.equal(frame.activeComponents.has('D1'), true);
  assert.equal(frame.activeComponents.has('D3'), true);
  assert.equal(frame.activeComponents.has('D2'), false);
  assert.equal(frame.activeComponents.has('C2'), false);

  const s = sweep(8, 23);
  assert.ok(s.some((x) => x.diodes.D1 === 'conducting'), 'D1 should conduct');
  assert.ok(s.some((x) => x.diodes.D3 === 'conducting'), 'D3 should conduct');
  assert.ok(s.every((x) => x.diodes.D2 !== 'conducting'), 'D2 must stay off in Beat 2');
  const end = s[s.length - 1];
  assert.ok(end.vC1 > 3.9 && end.vC3 > 3.9, `C1/C3 should approach Vp − Vf, got ${end.vC1}, ${end.vC3}`);
});

test('Beat 3 (23–38 s): D2 pumps C2 while D1/D3 off and D3/C3 dimmed', () => {
  const frame = evaluateSegmentC(30);
  assert.equal(frame.act.id, 'segc-3');
  assert.equal(frame.activeComponents.has('D2'), true);
  assert.equal(frame.activeComponents.has('C2'), true);
  assert.equal(frame.activeComponents.has('D3'), false);
  assert.equal(frame.activeComponents.has('C3'), false);

  const s = sweep(23, 38);
  assert.ok(s.every((x) => x.diodes.D1 !== 'conducting' && x.diodes.D3 !== 'conducting'));
  assert.ok(s.some((x) => x.diodes.D2 === 'conducting'), 'D2 should conduct');
  assert.ok(s[s.length - 1].vC2 > 3.9, `C2 should be pumped, got ${s[s.length - 1].vC2}`);
});

test('Beat 4 stacks C2+C3 across R1/Vout and Beat 5 reaches clean steady DC', () => {
  const b4 = evaluateSegmentC(45);
  assert.equal(b4.act.id, 'segc-4');
  assert.equal(b4.activeComponents.has('C2'), true);
  assert.equal(b4.activeComponents.has('C3'), true);
  assert.equal(b4.activeComponents.has('RL'), true);
  assert.equal(b4.activeComponents.has('Vs'), false);

  const end = sweep(60, 60).pop();
  assert.ok(end.vOut > 12.5 && end.vOut < 13.8, `vOut ${end.vOut}`);
  assert.ok(end.ripplePp !== null && end.ripplePp < 0.08, `ripple ${end.ripplePp}`);
});
