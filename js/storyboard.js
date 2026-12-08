import { easeInOutCubic } from './camera.js';

/**
 * 8-Act Engineering Documentary Storyboard (0.0 s -> 73.0 s)
 * Defines deterministic time-to-simulation mapping, eased camera choreography,
 * component spotlights, and world-space annotation visibility.
 */

export const TOTAL_DOC_DURATION = 73.0;

export const ACTS = [
  {
    id: 'act-01',
    number: '01',
    title: 'ECE Workbench & Rig Reveal',
    shortLabel: '01 Intro',
    start: 0.0,
    end: 7.5,
    simRate: 0,
    powerOn: false,
    cameraStart: { cx: 950, cy: 380, zoom: 0.94, vpY: 360 },
    camera: { cx: 950, cy: 360, zoom: 1.0, vpY: 360 },
    caption:
      'Voltage Multiplier: Tripler (Group 4). On an ESD-safe ECE lab bench, function generator XFG1 feeds an asymmetric three-diode (1N4148), three-capacitor (100 µF) multiplier across load R1.',
    spotlight: [],
    callouts: ['section-pos', 'section-neg'],
  },
  {
    id: 'act-02',
    number: '02',
    title: 'Topology & Bench Connections',
    shortLabel: '02 Topology',
    start: 7.5,
    end: 16.0,
    simRate: 0,
    powerOn: false,
    camera: { cx: 885, cy: 365, zoom: 1.05, vpY: 360 },
    caption:
      'XFG1 drives node A against COM (0.00 V GND). Positive and negative AC half-cycles route through D1–D3 into a positive Greinacher doubler above GND and a negative peak rectifier below GND.',
    spotlight: ['Vs', 'GND', 'C1', 'D1', 'D2', 'C2', 'D3', 'C3', 'VOUT'],
    callouts: ['section-pos', 'section-neg', 'vs-ref', 'gnd-datum', 'diff-formula'],
  },
  {
    id: 'act-03',
    number: '03',
    title: 'Negative Half-Cycle: Dielectric Charge',
    shortLabel: '03 Neg Cycle',
    start: 16.0,
    end: 27.0,
    simRate: 0.5 / 11.0,
    powerOn: true,
    camera: { cx: 660, cy: 365, zoom: 1.04, vpY: 355 },
    caption:
      'D1 & D3 forward-bias while D2 blocks. Current flows only in the wires up to each capacitor—none crosses the dielectric: + charge builds on one plate as equal − charge leaves the other.',
    spotlight: ['Vs', 'C1', 'D1', 'D3', 'C3'],
    callouts: ['d1-clamp', 'c1-charge', 'd3-rect', 'd2-block'],
  },
  {
    id: 'act-04',
    number: '04',
    title: 'Positive Half-Cycle: Charge Pump',
    shortLabel: '04 Pos Cycle',
    start: 27.0,
    end: 38.5,
    simRate: 0.5 / 11.5,
    powerOn: true,
    camera: { cx: 815, cy: 335, zoom: 1.04, vpY: 355 },
    caption:
      'When node A swings positive, C1 acts in series with XFG1 so node B reaches V(A) + V(C1). D1 and D3 reverse-bias while D2 conducts, transferring charge packets into reservoir C2.',
    spotlight: ['Vs', 'C1', 'D2', 'C2'],
    callouts: ['n1-boost', 'd2-pump', 'd1-block', 'c2-reservoir'],
  },
  {
    id: 'act-05',
    number: '05',
    title: 'Multi-Cycle Stair-Step Buildup',
    shortLabel: '05 Buildup',
    start: 38.5,
    end: 49.5,
    simRate: 6.0 / 11.0,
    powerOn: true,
    camera: { cx: 890, cy: 365, zoom: 1.04, vpY: 360 },
    caption:
      'Across successive AC cycles, C1 replenishes on each negative valley and pumps C2 incrementally through D2 toward +(2Vp − 2Vf), while D3 holds C3 near −(Vp − Vf).',
    spotlight: ['C1', 'D1', 'D2', 'C2', 'C3'],
    callouts: ['section-pos', 'section-neg', 'c2-reservoir', 'c3-reservoir'],
  },
  {
    id: 'act-06',
    number: '06',
    title: 'Differential Output Summation',
    shortLabel: '06 Differential',
    start: 49.5,
    end: 59.5,
    simRate: 0.35,
    powerOn: true,
    camera: { cx: 1365, cy: 360, zoom: 1.04, vpY: 360 },
    caption:
      'Referenced to COM (0.00 V), VOUT = OUT+ − OUT− = V(C2) + V(C3) ≈ 3(Vp − Vf). Load R1 (100 kΩ) gently bleeds C2 and C3 between conduction pulses, producing small steady-state ripple.',
    spotlight: ['C2', 'C3', 'GND', 'RL', 'VOUT'],
    callouts: ['c2-reservoir', 'c3-reservoir', 'gnd-datum', 'diff-formula'],
  },
  {
    id: 'act-07',
    number: '07',
    title: 'DSO Waveform & DMM Sync',
    shortLabel: '07 Steady State',
    start: 59.5,
    end: 66.5,
    simRate: 0.45,
    powerOn: true,
    camera: { cx: 950, cy: 360, zoom: 1.0, vpY: 360 },
    caption:
      'Observe the 4-channel DSO waveforms (CH1 Vin, CH2 OUT+, CH3 OUT−, DIFF) alongside the handheld DMM reading: compare Ideal 3·Vp, Model 3(Vp − Vf), Multisim, and Bench measurements.',
    spotlight: [],
    callouts: ['section-pos', 'section-neg', 'diff-formula'],
  },
  {
    id: 'act-08',
    number: '08',
    title: 'Bench Verification & Lab Handoff',
    shortLabel: '08 Conclusion',
    start: 66.5,
    end: TOTAL_DOC_DURATION,
    simRate: 0.3,
    powerOn: true,
    camera: { cx: 950, cy: 360, zoom: 0.98, vpY: 360 },
    caption:
      'Switch to Interactive Lab mode to probe test points, adjust XFG1 Vp/f or load R1, and enter your Multisim & benchtop DMM readings on the meter.',
    spotlight: [],
    callouts: ['diff-formula'],
  },
];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smootherstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Integrates the piecewise-constant documentary simulation speed (cycles/sec)
 * into exact electrical simulation seconds so timeline scrubbing is deterministic.
 */
export function docTimeToSimTime(docTime, freq = 60, segments = ACTS) {
  const clamped = clamp(docTime, 0, segments[segments.length - 1].end);
  let cycles = 0;

  for (const act of segments) {
    if (clamped <= act.start) break;
    if (act.simRate > 0) {
      const elapsedInAct = Math.min(clamped, act.end) - act.start;
      cycles += elapsedInAct * act.simRate;
    }
  }

  return cycles / freq;
}

export function evaluateStoryboard(docTime) {
  const t = clamp(docTime, 0, TOTAL_DOC_DURATION);
  let actIndex = ACTS.length - 1;
  for (let i = 0; i < ACTS.length; i += 1) {
    if (t < ACTS[i].end || i === ACTS.length - 1) {
      actIndex = i;
      break;
    }
  }

  const act = ACTS[actIndex];
  const prevAct = actIndex > 0 ? ACTS[actIndex - 1] : null;
  const elapsedInAct = t - act.start;
  const actDuration = Math.max(0.001, act.end - act.start);

  // Smooth camera transition over the first 1.65s of each act (or full duration of Act 01).
  let cameraPose;
  if (actIndex === 0) {
    const k = smootherstep(elapsedInAct / actDuration);
    cameraPose = {
      cx: lerp(act.cameraStart.cx, act.camera.cx, k),
      cy: lerp(act.cameraStart.cy, act.camera.cy, k),
      zoom: lerp(act.cameraStart.zoom, act.camera.zoom, k),
      vpY: lerp(act.cameraStart.vpY, act.camera.vpY, k),
    };
  } else {
    const transDur = Math.min(1.65, actDuration * 0.45);
    const k = smootherstep(elapsedInAct / transDur);
    cameraPose = {
      cx: lerp(prevAct.camera.cx, act.camera.cx, k),
      cy: lerp(prevAct.camera.cy, act.camera.cy, k),
      zoom: lerp(prevAct.camera.zoom, act.camera.zoom, k),
      vpY: lerp(prevAct.camera.vpY, act.camera.vpY, k),
    };
  }

  // Act 01 blueprint reveal progress (0 -> 1) and intro title card opacity.
  const revealProgress = actIndex === 0 ? clamp(elapsedInAct / 4.2, 0, 1) : 1;
  let introOverlayOpacity = 0;
  if (actIndex === 0) {
    const fadeIn = clamp(elapsedInAct / 0.8, 0, 1);
    const fadeOut = clamp((act.end - t) / 1.1, 0, 1);
    introOverlayOpacity = Math.min(fadeIn, fadeOut);
  }

  // Act 02 progressive spotlight sweep so components light up sequentially as discussed.
  let activeSpotlight = act.spotlight;
  if (act.id === 'act-02') {
    const phase = elapsedInAct / actDuration;
    if (phase < 0.25) activeSpotlight = ['Vs', 'GND'];
    else if (phase < 0.55) activeSpotlight = ['C1', 'D1', 'D2', 'C2'];
    else if (phase < 0.8) activeSpotlight = ['D3', 'C3'];
    else activeSpotlight = ['VOUT', 'RL'];
  }

  // Act 08 conclusion spec plate fades in cleanly during the final act.
  let conclusionOverlayOpacity = 0;
  if (actIndex === ACTS.length - 1) {
    conclusionOverlayOpacity = clamp((elapsedInAct - 0.6) / 1.1, 0, 1);
  }

  return {
    docTime: t,
    actIndex,
    act,
    cameraPose,
    powerOn: act.powerOn,
    revealProgress,
    introOverlayOpacity,
    conclusionOverlayOpacity,
    spotlight: new Set(activeSpotlight),
    callouts: new Set(act.callouts),
  };
}

/* ------------------------------------------------------------------ */
/* Segment C: Basic Operating Principle (60.0 s voiceover-synced cut)  */
/* ------------------------------------------------------------------ */

export const SEGMENT_C_DURATION = 60.0;
export const SEGMENT_C_PRESET = { vp: 5, freq: 60, rLoad: 100000 };

// Beat 4 (38-50 s) pumps 7 cycles (1.0 -> 8.0) so C2/C3 reach near-steady stacked DC.
// Beat 5 (50-60 s) runs 5 steady-state cycles (8.0 -> 13.0) across the full circuit.
const SEGMENT_C_SIM = [
  { start: 0, end: 8, simRate: 0 },
  { start: 8, end: 23, simRate: 0.3 / 15 },
  { start: 23, end: 24.5, simRate: 0.2 / 1.5 },
  { start: 24.5, end: 38, simRate: 0.5 / 13.5 },
  { start: 38, end: 50, simRate: 7 / 12 },
  { start: 50, end: SEGMENT_C_DURATION, simRate: 5 / 10 },
];

export const SEGMENT_C_BEATS = [
  {
    id: 'segc-1',
    badge: 'BEAT 1',
    title: 'Topology & Core Components',
    start: 0,
    end: 8,
    powerOn: false,
    cameraPose: { cx: 969, cy: 352, zoom: 0.98, vpY: 540 },
    activeComponents: null,
    activeBranches: null,
    caption:
      'To step up an AC voltage into a higher DC output without a transformer, a voltage multiplier pairs diodes—which act as one-way current valves—with capacitors that store electrical charge.',
  },
  {
    id: 'segc-2',
    badge: 'BEAT 2',
    title: 'Negative AC Half-Cycle',
    start: 8,
    end: 23,
    powerOn: true,
    cameraPose: { cx: 656, cy: 415, zoom: 1.68, vpY: 540 },
    activeComponents: ['Vs', 'C1', 'D1', 'D3', 'C3', 'GND'],
    activeBranches: ['source', 'pos-pump', 'neg-branch', 'gnd'],
    caption:
      'During the negative AC half-cycle, D1 and D3 forward-bias while D2 stays blocked. Current charges C1 and C3 toward the AC peak minus one diode drop.',
  },
  {
    id: 'segc-3',
    badge: 'BEAT 3',
    title: 'Positive AC Half-Cycle',
    start: 23,
    end: 38,
    powerOn: true,
    cameraPose: { cx: 680, cy: 310, zoom: 1.56, vpY: 540 },
    activeComponents: ['Vs', 'C1', 'D1', 'D2', 'C2', 'GND'],
    activeBranches: ['source', 'pos-pump', 'pos-out', 'gnd'],
    caption:
      'When the AC input flips positive, D1 and D3 shut off while D2 turns on. The AC source now pushes in series with charged C1, pumping charge into C2 at a higher voltage.',
  },
  {
    id: 'segc-4',
    badge: 'BEAT 4',
    title: 'Series Voltage Stacking',
    start: 38,
    end: 50,
    powerOn: true,
    cameraPose: { cx: 1445, cy: 382, zoom: 1.75, vpY: 540 },
    activeComponents: ['C2', 'C3', 'GND', 'RL', 'VOUT'],
    activeBranches: ['pos-out', 'neg-branch', 'gnd', 'load', 'output'],
    caption:
      'Cycle after cycle, charge pumping builds up in stair-steps until steady state, stacking C2 and C3 in series across the output load.',
  },
  {
    id: 'segc-5',
    badge: 'BEAT 5',
    title: 'Full Circuit Steady State',
    start: 50,
    end: SEGMENT_C_DURATION,
    powerOn: true,
    cameraPose: { cx: 969, cy: 352, zoom: 0.98, vpY: 540 },
    activeComponents: null,
    activeBranches: null,
    caption:
      'Together, the stacked stages deliver a steady DC output that is a multiple of the original AC peak.',
  },
];

export function segmentCTimeToSimTime(docTime, freq = 60) {
  return docTimeToSimTime(docTime, freq, SEGMENT_C_SIM);
}

export function evaluateSegmentC(docTime) {
  const t = clamp(docTime, 0, SEGMENT_C_DURATION);
  let idx = SEGMENT_C_BEATS.findIndex((b) => t < b.end);
  if (idx < 0) idx = SEGMENT_C_BEATS.length - 1;

  const beat = SEGMENT_C_BEATS[idx];
  const prevBeat = idx > 0 ? SEGMENT_C_BEATS[idx - 1] : null;
  const elapsed = t - beat.start;

  // Smooth cubic-bezier camera glide across beat boundaries.
  const camK = idx === 0 ? 1 : easeInOutCubic(elapsed / 1.8);
  const fromCam = prevBeat ? prevBeat.cameraPose : beat.cameraPose;
  const cameraPose = {
    cx: lerp(fromCam.cx, beat.cameraPose.cx, camK),
    cy: lerp(fromCam.cy, beat.cameraPose.cy, camK),
    zoom: lerp(fromCam.zoom, beat.cameraPose.zoom, camK),
    vpY: lerp(fromCam.vpY, beat.cameraPose.vpY, camK),
  };

  // Beat 1 subtle pulse: highlight diodes (2.0-4.5s), then capacitors (4.5-7.5s).
  let pulseComponents = null;
  let pulseStrength = 0;
  if (idx === 0 && t >= 2.0 && t < 4.5) {
    pulseComponents = new Set(['D1', 'D2', 'D3']);
    pulseStrength = Math.sin(Math.PI * ((t - 2.0) / 2.5));
  } else if (idx === 0 && t >= 4.5 && t <= 7.5) {
    pulseComponents = new Set(['C1', 'C2', 'C3']);
    pulseStrength = Math.sin(Math.PI * ((t - 4.5) / 3.0));
  }

  return {
    docTime: t,
    actIndex: idx,
    act: beat,
    cameraPose,
    stagePose: null,
    pureCircuit: true,
    powerOn: beat.powerOn,
    revealProgress: 1,
    introOverlayOpacity: 0,
    conclusionOverlayOpacity: 0,
    spotlight: new Set(),
    callouts: new Set(),
    activeComponents: beat.activeComponents ? new Set(beat.activeComponents) : null,
    prevActiveComponents: prevBeat?.activeComponents ? new Set(prevBeat.activeComponents) : null,
    activeBranches: beat.activeBranches ? new Set(beat.activeBranches) : null,
    prevActiveBranches: prevBeat?.activeBranches ? new Set(prevBeat.activeBranches) : null,
    dimProgress: idx === 0 ? 1 : easeInOutCubic(elapsed / 0.4),
    pulseComponents,
    pulseStrength,
  };
}

/* ------------------------------------------------------------------ */
/* Director Studio: voiceover-synced 1080p clip shot list              */
/* ------------------------------------------------------------------ */

const WIDE_POSE = { cx: 969, cy: 352, zoom: 0.98, vpY: 540 };
const PIP_FADE_S = 0.25;

function lerpPose(a, b, k) {
  return { cx: lerp(a.cx, b.cx, k), cy: lerp(a.cy, b.cy, k), zoom: lerp(a.zoom, b.zoom, k), vpY: lerp(a.vpY, b.vpY, k) };
}

/**
 * Builds a pure-circuit clip from a shot list. Each shot: { start, end, title, camera, cameraEnd?,
 * pip?: ['scope'|'dmm'], faultTag?: { text, tone } }. Cameras glide between shots with easeInOutCubic;
 * a shot with cameraEnd pushes continuously across its whole duration. PiP instruments fade in 250 ms.
 */
function makeClip({ id, label, filename, preset, simSegments, shots, events = [], glide = 1.8 }) {
  const duration = shots[shots.length - 1].end;
  const evaluate = (docTime) => {
    const t = clamp(docTime, 0, duration);
    let idx = shots.findIndex((s) => t < s.end);
    if (idx < 0) idx = shots.length - 1;
    const shot = shots[idx];
    const prev = idx > 0 ? shots[idx - 1] : null;
    const elapsed = t - shot.start;

    let cameraPose;
    if (shot.cameraEnd) {
      cameraPose = lerpPose(shot.camera, shot.cameraEnd, easeInOutCubic(elapsed / (shot.end - shot.start)));
    } else {
      const from = prev ? prev.cameraEnd || prev.camera : shot.camera;
      cameraPose = lerpPose(from, shot.camera, prev ? easeInOutCubic(elapsed / glide) : 1);
    }

    const fadeK = prev ? easeInOutCubic(elapsed / PIP_FADE_S) : 1;
    const level = (list, key) => (list && list.includes(key) ? 1 : 0);
    const pipLevel = (key) => lerp(level(prev?.pip, key), level(shot.pip, key), fadeK);

    return {
      docTime: t,
      actIndex: idx,
      act: { badge: `SHOT ${idx + 1}`, title: shot.title, caption: '' },
      cameraPose,
      stagePose: null,
      pureCircuit: true,
      powerOn: true,
      revealProgress: 1,
      introOverlayOpacity: 0,
      conclusionOverlayOpacity: 0,
      spotlight: new Set(),
      callouts: new Set(),
      activeComponents: null,
      prevActiveComponents: null,
      activeBranches: null,
      prevActiveBranches: null,
      dimProgress: 1,
      pulseComponents: null,
      pulseStrength: 0,
      pip: { scope: pipLevel('scope'), dmm: pipLevel('dmm') },
      faultTag: shot.faultTag ? { ...shot.faultTag, opacity: prev?.faultTag ? 1 : fadeK } : null,
    };
  };
  return {
    id,
    label,
    filename,
    duration,
    preset,
    events,
    evaluate,
    toSim: (t) => docTimeToSimTime(t, preset.freq, simSegments),
  };
}

// Re-times a window of a parent clip to start at 0 s (identical frames, so beats splice back seamlessly).
function subClip(parent, start, end, id, label, filename) {
  return {
    id,
    label,
    filename,
    duration: end - start,
    preset: parent.preset,
    events: parent.events.map((e) => ({ ...e, at: e.at - start })),
    evaluate: (t) => parent.evaluate(start + clamp(t, 0, end - start)),
    toSim: (t) => parent.toSim(start + t),
  };
}

const CLIP_1 = {
  id: 'clip1',
  label: 'Clip 1 · Segment C Basic Operating Principle (60 s)',
  filename: '01_segment-c-basic-operating-principle_60s',
  duration: SEGMENT_C_DURATION,
  preset: { ...SEGMENT_C_PRESET, faultMode: 'none' },
  events: [],
  evaluate: evaluateSegmentC,
  toSim: (t) => segmentCTimeToSimTime(t, SEGMENT_C_PRESET.freq),
};

// 19.2 AC cycles: slow startup charging, then a steady build to ~13 V while the camera pushes in.
const CLIP_2 = makeClip({
  id: 'clip2',
  label: 'Clip 2 · Part 1A/1B Opening B-Roll (20 s)',
  filename: '02_part-1ab-opening-broll_20s',
  preset: { vp: 5, freq: 60, rLoad: 100000, faultMode: 'none' },
  simSegments: [
    { start: 0, end: 6, simRate: 0.4 },
    { start: 6, end: 20, simRate: 1.2 },
  ],
  shots: [
    { start: 0, end: 20, title: 'Hero push-in', camera: WIDE_POSE, cameraEnd: { cx: 990, cy: 352, zoom: 1.225, vpY: 540 } },
  ],
});

// 15 kHz settles over ~6000 cycles (RC-limited pumping), so 10-12.5 s fast-forwards while the scope pops in.
const CLIP_3 = makeClip({
  id: 'clip3',
  label: 'Clip 3 · Part 2C 4.5 Vp / 15 kHz Validation (35 s)',
  filename: '03_part-2c-jiar-15khz-validation_35s',
  preset: { vp: 4.5, freq: 15000, rLoad: 100000, faultMode: 'none' },
  simSegments: [
    { start: 0, end: 10, simRate: 0.5 },
    { start: 10, end: 12.5, simRate: 6000 / 2.5 },
    { start: 12.5, end: 35, simRate: 0.5 },
  ],
  shots: [
    { start: 0, end: 10, title: 'Split-rail tripler overview', camera: WIDE_POSE },
    { start: 10, end: 23, title: 'Oscilloscope check', camera: { cx: 1177, cy: 352, zoom: 0.85, vpY: 281 }, pip: ['scope'] },
    { start: 23, end: 35, title: 'Output stage + DMM', camera: { cx: 1560, cy: 370, zoom: 1.35, vpY: 470 }, pip: ['scope', 'dmm'] },
  ],
});

const CLIP_4 = makeClip({
  id: 'clip4',
  label: 'Clip 4 · Part 3B Troubleshooting: Reversed D2 (18 s)',
  filename: '04_part-3b-troubleshooting-polarity_18s',
  preset: { vp: 5, freq: 60, rLoad: 100000, faultMode: 'reversed-d2' },
  events: [{ at: 9, params: { faultMode: 'none' } }],
  simSegments: [
    { start: 0, end: 9, simRate: 1.0 },
    { start: 9, end: 18, simRate: 1.2 },
  ],
  shots: [
    {
      start: 0,
      end: 9,
      title: 'Fault: reversed D2',
      camera: { cx: 950, cy: 220, zoom: 1.6, vpY: 330 },
      pip: ['scope', 'dmm'],
      faultTag: { text: 'Fault: Reversed Diode Orientation', tone: 'fault' },
    },
    {
      start: 9,
      end: 18,
      title: 'Fixed: correct polarity',
      camera: { cx: 1087, cy: 260, zoom: 1.3, vpY: 340 },
      pip: ['scope', 'dmm'],
      faultTag: { text: 'Fixed: Correct Polarity', tone: 'fixed' },
    },
  ],
});

const BEAT_FILES = ['01a_beat1_08s', '01b_beat2_15s', '01c_beat3_15s', '01d_beat4_12s', '01e_beat5_10s'];
const CLIP_1_BEATS = SEGMENT_C_BEATS.map((b, i) =>
  subClip(CLIP_1, b.start, b.end, `clip1-beat${i + 1}`, `Clip 1 · Beat ${i + 1} only — ${b.title} (${b.end - b.start} s)`, BEAT_FILES[i]),
);

export const BATCH_CLIPS = [CLIP_1, CLIP_2, CLIP_3, CLIP_4];
export const DIRECTOR_CLIPS = [...BATCH_CLIPS, ...CLIP_1_BEATS];
