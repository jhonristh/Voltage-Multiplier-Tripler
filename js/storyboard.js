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
    title: 'Tektronix CRT & DMM Sync',
    shortLabel: '07 Steady State',
    start: 59.5,
    end: 66.5,
    simRate: 0.45,
    powerOn: true,
    camera: { cx: 950, cy: 360, zoom: 1.0, vpY: 360 },
    caption:
      'Observe the Tektronix 475A CRT waveforms (CH1 Vin, CH2 OUT+, CH3 OUT−, DIFF) alongside the handheld DMM reading: compare Ideal 3·Vp, Model 3(Vp − Vf), Multisim, and Bench measurements.',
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
export function docTimeToSimTime(docTime, freq = 60) {
  const clamped = clamp(docTime, 0, TOTAL_DOC_DURATION);
  let cycles = 0;

  for (const act of ACTS) {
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
