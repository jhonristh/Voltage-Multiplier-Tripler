import { VoltageTriplerSimulation } from './simulation.js';
import {
  ACTS,
  TOTAL_DOC_DURATION,
  docTimeToSimTime,
  evaluateStoryboard,
  SEGMENT_C_DURATION,
  SEGMENT_C_PRESET,
  segmentCTimeToSimTime,
  evaluateSegmentC,
  DIRECTOR_CLIPS,
  BATCH_CLIPS,
} from './storyboard.js';
import { CameraController, StageFramer } from './camera.js';
import { CircuitBlueprintView, COMPONENT_METADATA } from './circuit-svg.js';
import { OscilloscopeView } from './oscilloscope.js';
import { StageVideoRecorder } from './recorder.js';

const stageSvg = document.getElementById('stage-svg');
const sim = new VoltageTriplerSimulation({ vp: 5, freq: 60, rLoad: 100000 });
const circuitView = new CircuitBlueprintView(stageSvg);
const camera = new CameraController(circuitView.getWorldGroup(), stageSvg);
const stageFramer = new StageFramer(circuitView.getStageGroup());
const scopeView = new OscilloscopeView(circuitView.getOscilloscopeContainer());
const recorder = new StageVideoRecorder(stageSvg);

// UI elements
const modeDocBtn = document.getElementById('mode-doc-btn');
const modeLabBtn = document.getElementById('mode-lab-btn');
const playPauseBtn = document.getElementById('play-pause-btn');
const restartBtn = document.getElementById('restart-btn');
const stepHalfBtn = document.getElementById('step-half-btn');
const resetCamBtn = document.getElementById('reset-cam-btn');
const vpSelect = document.getElementById('vp-select');
const freqSelect = document.getElementById('freq-select');
const loadSelect = document.getElementById('load-select');
const speedSelect = document.getElementById('speed-select');
const multisimInput = document.getElementById('multisim-input');
const benchInput = document.getElementById('bench-input');
const timelineRow = document.getElementById('timeline-row');
const timelineSlider = document.getElementById('timeline-slider');
const timeReadout = document.getElementById('time-readout');
const actMarkersEl = document.getElementById('act-markers');
const previewSegCBtn = document.getElementById('preview-segc-btn');
const exportSegCBtn = document.getElementById('export-segc-btn');
const directorClipSelect = document.getElementById('director-clip-select');
const directorPreviewBtn = document.getElementById('director-preview-btn');
const directorExportBtn = document.getElementById('director-export-btn');
const directorBatchBtn = document.getElementById('director-batch-btn');

const inspectorCard = document.getElementById('inspector-card');
const inspectorTitle = document.getElementById('inspector-title');
const inspectorRole = document.getElementById('inspector-role');
const inspectorMetrics = document.getElementById('inspector-metrics');
const inspectorClose = document.getElementById('inspector-close');
const inspectorFocusBtn = document.getElementById('inspector-focus-btn');
const inspectorResetBtn = document.getElementById('inspector-reset-btn');

const openExportBtn = document.getElementById('open-export-btn');
const exportModal = document.getElementById('export-modal');
const closeExportBtn = document.getElementById('close-export-btn');
const exportResSelect = document.getElementById('export-res-select');
const exportFpsSelect = document.getElementById('export-fps-select');
const exportProgressBox = document.getElementById('export-progress-box');
const exportProgressFill = document.getElementById('export-progress-fill');
const exportProgressText = document.getElementById('export-progress-text');
const exportStatusMsg = document.getElementById('export-status-msg');
const exportDocBtn = document.getElementById('export-doc-btn');
const recordLiveBtn = document.getElementById('record-live-btn');
const cancelExportBtn = document.getElementById('cancel-export-btn');
const recordingPill = document.getElementById('recording-pill');
const stopLiveRecBtn = document.getElementById('stop-live-rec-btn');

const appState = {
  mode: 'documentary', // 'documentary' | 'lab' | 'segmentC' | 'director'
  directorClipId: DIRECTOR_CLIPS[0].id,
  lastEventDocTime: -1,
  isPlaying: true,
  docTime: 0,
  playbackSpeed: 1.0,
  selectedComponent: null,
  labSimCyclesPerSec: 0.45,
  exportDriving: false, // true while a timeline export owns frame stepping
};

for (const clip of DIRECTOR_CLIPS) {
  const opt = document.createElement('option');
  opt.value = clip.id;
  opt.textContent = clip.label;
  directorClipSelect.appendChild(opt);
}

const activeClip = () => DIRECTOR_CLIPS.find((c) => c.id === appState.directorClipId) || DIRECTOR_CLIPS[0];

const TIMELINES = {
  documentary: { duration: TOTAL_DOC_DURATION, toSim: docTimeToSimTime, evaluate: evaluateStoryboard },
  segmentC: { duration: SEGMENT_C_DURATION, toSim: segmentCTimeToSimTime, evaluate: evaluateSegmentC },
};
const timeline = () => (appState.mode === 'director' ? activeClip() : TIMELINES[appState.mode] || TIMELINES.documentary);

// Build clickable Act 01..08 chips
const actChips = ACTS.map((act) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'act-chip';
  btn.textContent = act.shortLabel;
  btn.addEventListener('click', () => {
    setMode('documentary');
    seekDocumentary(act.start + 0.05);
  });
  actMarkersEl.appendChild(btn);
  return btn;
});

// Moves the active timeline to docTime, stepping the simulation forward (or rebuilding it when going back).
function advanceTimeline(docTime) {
  const tl = timeline();
  appState.docTime = Math.max(0, Math.min(tl.duration, docTime));
  const events = tl.events || [];

  if (events.length > 0) {
    if (appState.docTime < appState.lastEventDocTime - 1e-9 || appState.lastEventDocTime < 0) {
      sim.reset({ ...tl.preset });
      appState.lastEventDocTime = 0;
    }
    for (const ev of events) {
      if (ev.at > appState.lastEventDocTime && ev.at <= appState.docTime) {
        const evSimT = tl.toSim(ev.at, sim.params.freq);
        if (evSimT > sim.t) sim.advanceTo(evSimT);
        sim.setParams(ev.params);
      }
    }
    const simTarget = tl.toSim(appState.docTime, sim.params.freq);
    if (simTarget > sim.t) sim.advanceTo(simTarget);
    appState.lastEventDocTime = appState.docTime;
  } else {
    const simTarget = tl.toSim(appState.docTime, sim.params.freq);
    if (simTarget < sim.t - 1e-9) sim.reset();
    if (simTarget > sim.t) sim.advanceTo(simTarget);
  }
  camera.applyImmediate(tl.evaluate(appState.docTime).cameraPose);
}

function seekDocumentary(targetDocTime) {
  if (appState.mode === 'director') {
    sim.reset({ ...activeClip().preset });
  } else if (appState.mode === 'segmentC') {
    sim.reset({ ...SEGMENT_C_PRESET, faultMode: 'none' });
  } else {
    sim.reset({ faultMode: 'none' });
  }
  appState.lastEventDocTime = -1;
  advanceTimeline(targetDocTime);
  renderCurrentFrame(0.016);
}

// Segment C and Director clips lock circuit params to their preset; the user's values come back on exit.
let savedParams = null;
const paramSelects = [vpSelect, freqSelect, loadSelect];

function applyLockedPreset(preset) {
  if (!savedParams) savedParams = paramSelects.map((s) => s.value);
  vpSelect.value = String(preset.vp);
  freqSelect.value = String(preset.freq);
  loadSelect.value = String(preset.rLoad);
  sim.reset({ faultMode: 'none', ...preset });
}

function restoreUserParams() {
  if (!savedParams) return;
  paramSelects.forEach((s, i) => {
    s.value = savedParams[i];
  });
  savedParams = null;
  sim.reset({
    vp: parseFloat(vpSelect.value),
    freq: parseFloat(freqSelect.value),
    rLoad: parseFloat(loadSelect.value),
    faultMode: 'none',
  });
}

function setMode(nextMode) {
  const prevMode = appState.mode;
  const isLab = nextMode === 'lab';
  const isSegC = nextMode === 'segmentC';
  const isDirector = nextMode === 'director';
  const wasLocked = prevMode === 'segmentC' || prevMode === 'director';
  const isLocked = isSegC || isDirector;
  if (wasLocked && !isLocked) restoreUserParams();

  appState.mode = nextMode;
  modeDocBtn.classList.toggle('active', nextMode === 'documentary');
  modeLabBtn.classList.toggle('active', isLab);
  previewSegCBtn.classList.toggle('active', isSegC);
  previewSegCBtn.setAttribute('aria-pressed', String(isSegC));
  directorPreviewBtn.classList.toggle('active', isDirector);
  directorPreviewBtn.setAttribute('aria-pressed', String(isDirector));
  camera.setInteractive(isLab);

  stepHalfBtn.classList.toggle('hidden', !isLab);
  resetCamBtn.classList.toggle('hidden', !isLab);
  timelineRow.classList.toggle('hidden', isLab);
  actMarkersEl.classList.toggle('hidden', isLocked);
  timelineSlider.max = String(timeline().duration);
  paramSelects.forEach((s) => {
    s.disabled = isLocked;
  });

  if (isLab) {
    if (sim.t === 0) {
      sim.advanceTo(10 / sim.params.freq);
    }
    camera.resetView();
  } else {
    inspectorCard.classList.add('hidden');
    circuitView.setSelectedComponent(null);
    appState.selectedComponent = null;
    if (isSegC) {
      applyLockedPreset({ ...SEGMENT_C_PRESET, faultMode: 'none' });
      if (prevMode !== 'segmentC') appState.docTime = 0;
    } else if (isDirector) {
      applyLockedPreset(activeClip().preset);
      if (prevMode !== 'director') appState.docTime = 0;
    }
    seekDocumentary(appState.docTime);
  }
}

function selectComponent(id) {
  if (camera.dragMoved) return;
  appState.selectedComponent = id;
  circuitView.setSelectedComponent(id);
  const meta = COMPONENT_METADATA[id];
  if (!meta) return;

  inspectorTitle.textContent = meta.name;
  inspectorRole.textContent = meta.role;
  inspectorCard.classList.remove('hidden');
  updateInspectorMetrics(sim.getState());
}

function updateInspectorMetrics(st) {
  const id = appState.selectedComponent;
  if (!id || inspectorCard.classList.contains('hidden')) return;

  let rows = [];
  if (id === 'Vs') {
    rows = [
      ['Instantaneous Vs', `${st.vSource.toFixed(2)} V`],
      ['Peak / Freq', `${st.vp.toFixed(1)} V / ${st.freq} Hz`],
      ['Source Current', `${(st.iSource * 1000).toFixed(1)} mA`],
      ['Half-Cycle', st.halfCycle.toUpperCase()],
    ];
  } else if (id === 'C1') {
    rows = [
      ['Stored V_C1', `${st.vC1.toFixed(2)} V`],
      ['Current i_C1', `${(st.iC1 * 1000).toFixed(1)} mA`],
      ['Node A (VAC)', `${st.vAC.toFixed(2)} V`],
      ['Node B (N1)', `${st.vN1.toFixed(2)} V`],
    ];
  } else if (id === 'C2') {
    rows = [
      ['Stored V_C2', `${st.vC2.toFixed(2)} V`],
      ['Current i_C2', `${(st.iC2 * 1000).toFixed(1)} mA`],
      ['Rail OUT+', `${st.vOutPos.toFixed(2)} V`],
      ['State', st.capacitors.C2.toUpperCase()],
    ];
  } else if (id === 'C3') {
    rows = [
      ['Stored V_C3', `${st.vC3.toFixed(2)} V`],
      ['Current i_C3', `${(st.iC3 * 1000).toFixed(1)} mA`],
      ['Rail OUT−', `${st.vOutNeg.toFixed(2)} V`],
      ['State', st.capacitors.C3.toUpperCase()],
    ];
  } else if (id === 'D1' || id === 'D2' || id === 'D3') {
    const vd = id === 'D1' ? st.vd1 : id === 'D2' ? st.vd2 : st.vd3;
    const iD = id === 'D1' ? st.iD1 : id === 'D2' ? st.iD2 : st.iD3;
    rows = [
      ['Diode State', st.diodes[id].toUpperCase()],
      ['Bias V_AK', `${vd.toFixed(2)} V`],
      ['Forward Current', `${(iD * 1000).toFixed(2)} mA`],
      ['Part / Vf', '1N4148 (~0.70 V)'],
    ];
  } else if (id === 'RL' || id === 'VOUT' || id === 'GND') {
    rows = [
      ['OUT+', `${st.vOutPos.toFixed(2)} V`],
      ['OUT−', `${st.vOutNeg.toFixed(2)} V`],
      ['Diff VOUT', `${st.vOut.toFixed(2)} V`],
      ['Load Current', `${(st.iLoad * 1000).toFixed(2)} mA`],
    ];
  }

  inspectorMetrics.innerHTML = rows
    .map(([k, v]) => `<div class="metric-item"><span>${k}</span><strong>${v}</strong></div>`)
    .join('');
}

function renderCurrentFrame(dtRealSeconds) {
  const isLab = appState.mode === 'lab';
  const isSegC = appState.mode === 'segmentC';
  const tl = timeline();
  const sbFrame = isLab
    ? {
        docTime: TOTAL_DOC_DURATION,
        actIndex: ACTS.length - 1,
        act: ACTS[ACTS.length - 1],
        cameraPose: camera.current,
        powerOn: true,
        revealProgress: 1,
        introOverlayOpacity: 0,
        conclusionOverlayOpacity: 0,
        spotlight: new Set(),
        callouts: new Set(),
      }
    : tl.evaluate(appState.docTime);

  if (sbFrame.stagePose) {
    stageFramer.apply(sbFrame.stagePose);
  } else {
    stageFramer.reset();
  }

  const isPure = Boolean(sbFrame.pureCircuit) || isSegC;
  const st = sim.getState();
  circuitView.update(
    st,
    sbFrame,
    dtRealSeconds,
    isLab,
    { multisim: multisimInput.value, bench: benchInput.value },
    isPure,
  );
  if (!isPure || (sbFrame.pip && sbFrame.pip.scope > 0.01)) {
    scopeView.update(sim.getHistory(), st, sbFrame.powerOn);
  }
  updateInspectorMetrics(st);

  timelineSlider.value = appState.docTime.toFixed(2);
  timeReadout.textContent = `${appState.docTime.toFixed(1)}s / ${tl.duration.toFixed(1)}s`;
  actChips.forEach((chip, idx) => {
    chip.classList.toggle('active', !isPure && idx === sbFrame.actIndex);
  });
}

// Event Listeners
circuitView.setSelectHandler(selectComponent);

stageSvg.addEventListener('click', () => {
  if (camera.dragMoved) return;
  appState.selectedComponent = null;
  circuitView.setSelectedComponent(null);
  inspectorCard.classList.add('hidden');
});

inspectorClose.addEventListener('click', () => {
  inspectorCard.classList.add('hidden');
  circuitView.setSelectedComponent(null);
  appState.selectedComponent = null;
});

inspectorFocusBtn.addEventListener('click', () => {
  const meta = COMPONENT_METADATA[appState.selectedComponent];
  if (!meta) return;
  if (appState.mode !== 'lab') setMode('lab');
  camera.focusComponent(meta.cx, meta.cy, meta.zoom);
});

inspectorResetBtn.addEventListener('click', () => camera.resetView());
resetCamBtn.addEventListener('click', () => camera.resetView());

modeDocBtn.addEventListener('click', () => setMode('documentary'));
modeLabBtn.addEventListener('click', () => setMode('lab'));
previewSegCBtn.addEventListener('click', () => {
  setMode(appState.mode === 'segmentC' ? 'documentary' : 'segmentC');
  if (appState.mode === 'segmentC') {
    appState.isPlaying = true;
    playPauseBtn.textContent = 'Pause';
  }
});

directorClipSelect.addEventListener('change', () => {
  appState.directorClipId = directorClipSelect.value;
  if (appState.mode === 'director') {
    appState.docTime = 0;
    setMode('director');
    appState.isPlaying = true;
    playPauseBtn.textContent = 'Pause';
  }
});

directorPreviewBtn.addEventListener('click', () => {
  appState.directorClipId = directorClipSelect.value;
  appState.docTime = 0;
  setMode('director');
  appState.isPlaying = true;
  playPauseBtn.textContent = 'Pause';
});

playPauseBtn.addEventListener('click', () => {
  if (appState.mode !== 'lab' && appState.docTime >= timeline().duration - 0.05) {
    seekDocumentary(0);
  }
  appState.isPlaying = !appState.isPlaying;
  playPauseBtn.textContent = appState.isPlaying ? 'Pause' : 'Play';
});

restartBtn.addEventListener('click', () => {
  appState.isPlaying = true;
  playPauseBtn.textContent = 'Pause';
  if (appState.mode !== 'lab') {
    seekDocumentary(0);
  } else {
    sim.reset();
    renderCurrentFrame(0.016);
  }
});

stepHalfBtn.addEventListener('click', () => {
  appState.isPlaying = false;
  playPauseBtn.textContent = 'Play';
  sim.advanceTo(sim.t + 0.5 / sim.params.freq);
  renderCurrentFrame(0.016);
});

timelineSlider.addEventListener('input', () => {
  const val = parseFloat(timelineSlider.value);
  if (appState.mode === 'lab') {
    setMode('documentary');
  }
  seekDocumentary(val);
});

const applyCircuitParams = () => {
  const vp = parseFloat(vpSelect.value);
  const freq = parseFloat(freqSelect.value);
  const rLoad = parseFloat(loadSelect.value);
  if (appState.mode === 'documentary') {
    sim.reset({ vp, freq, rLoad });
    seekDocumentary(appState.docTime);
  } else {
    sim.setParams({ vp, freq, rLoad });
    renderCurrentFrame(0.016);
  }
};

vpSelect.addEventListener('change', applyCircuitParams);
freqSelect.addEventListener('change', applyCircuitParams);
loadSelect.addEventListener('change', applyCircuitParams);
speedSelect.addEventListener('change', () => {
  appState.playbackSpeed = parseFloat(speedSelect.value);
});

multisimInput.addEventListener('input', () => renderCurrentFrame(0.016));
benchInput.addEventListener('input', () => renderCurrentFrame(0.016));

// Export Modal Controls
openExportBtn.addEventListener('click', () => {
  exportStatusMsg.textContent = '';
  exportProgressBox.classList.add('hidden');
  exportModal.classList.remove('hidden');
});

closeExportBtn.addEventListener('click', () => {
  if (!recorder.isRecording) {
    exportModal.classList.add('hidden');
  }
});

const exportButtons = [
  exportDocBtn,
  recordLiveBtn,
  exportSegCBtn,
  previewSegCBtn,
  directorClipSelect,
  directorPreviewBtn,
  directorExportBtn,
  directorBatchBtn,
];

// Records a scripted timeline (Documentary, Segment C, or a Director clip) from t = 0 to its end.
async function runTimelineExport({ mode, clipId, width, height, fps, filename, statusPrefix = '' }) {
  if (recorder.isRecording) return { exported: false, bytes: 0, mimeType: '' };
  const prevMode = appState.mode;
  const prevClipId = appState.directorClipId;
  const wasPlaying = appState.isPlaying;
  appState.isPlaying = false;
  playPauseBtn.textContent = 'Play';

  if (clipId) {
    appState.directorClipId = clipId;
    directorClipSelect.value = clipId;
  }
  appState.docTime = 0;
  setMode(mode);
  seekDocumentary(0);
  appState.exportDriving = true;
  const duration = timeline().duration;

  exportModal.classList.remove('hidden');
  exportProgressBox.classList.remove('hidden');
  exportProgressFill.style.width = '0%';
  exportButtons.forEach((b) => {
    b.disabled = true;
  });
  cancelExportBtn.classList.remove('hidden');
  exportStatusMsg.textContent = `${statusPrefix}Recording ${filename} (${width}×${height} @ ${fps} fps, ${duration.toFixed(0)} s). Keep this tab visible.`;

  let lastT = 0;
  let result = { exported: false, bytes: 0, mimeType: '' };
  try {
    result = await recorder.exportDocumentary({
      duration,
      width,
      height,
      fps,
      filename,
      onFrameStep: (docTime) => {
        advanceTimeline(docTime);
        renderCurrentFrame(Math.max(0.001, docTime - lastT));
        lastT = docTime;
      },
      onProgress: (frac, docTime) => {
        exportProgressFill.style.width = `${(frac * 100).toFixed(1)}%`;
        exportProgressText.textContent = `${statusPrefix}${(frac * 100).toFixed(0)}%  (${docTime.toFixed(1)}s / ${duration.toFixed(1)}s)`;
      },
    });
    exportStatusMsg.textContent = result.exported
      ? `${statusPrefix}Download complete: ${filename} (${(result.bytes / (1024 * 1024)).toFixed(2)} MB, ${result.mimeType}).`
      : 'Export cancelled.';
  } catch (err) {
    exportStatusMsg.textContent = `Export failed: ${err.message}`;
  } finally {
    appState.exportDriving = false;
    exportButtons.forEach((b) => {
      b.disabled = false;
    });
    cancelExportBtn.classList.add('hidden');
    appState.directorClipId = prevClipId;
    directorClipSelect.value = prevClipId;
    appState.docTime = 0;
    setMode(prevMode);
    appState.isPlaying = wasPlaying;
    playPauseBtn.textContent = appState.isPlaying ? 'Pause' : 'Play';
  }
  return result;
}

directorExportBtn.addEventListener('click', () => {
  appState.directorClipId = directorClipSelect.value;
  const clip = activeClip();
  runTimelineExport({
    mode: 'director',
    clipId: clip.id,
    width: 1920,
    height: 1080,
    fps: 30,
    filename: clip.filename,
  });
});

directorBatchBtn.addEventListener('click', async () => {
  if (recorder.isRecording) return;
  const completed = [];
  for (let i = 0; i < BATCH_CLIPS.length; i += 1) {
    const clip = BATCH_CLIPS[i];
    const res = await runTimelineExport({
      mode: 'director',
      clipId: clip.id,
      width: 1920,
      height: 1080,
      fps: 30,
      filename: clip.filename,
      statusPrefix: `[${i + 1}/${BATCH_CLIPS.length}] `,
    });
    if (!res.exported) {
      exportStatusMsg.textContent = `Batch stopped after ${completed.length}/${BATCH_CLIPS.length} clips.`;
      return;
    }
    completed.push(clip.filename);
    if (i < BATCH_CLIPS.length - 1) {
      await new Promise((r) => setTimeout(r, 450));
    }
  }
  exportStatusMsg.textContent = `Batch complete: exported all ${completed.length} clips (1920×1080 @ 30 fps).`;
});

exportDocBtn.addEventListener('click', () => {
  const [wStr, hStr] = exportResSelect.value.split('x');
  const height = parseInt(hStr, 10);
  runTimelineExport({
    mode: 'documentary',
    width: parseInt(wStr, 10),
    height,
    fps: parseInt(exportFpsSelect.value, 10),
    filename: `voltage-tripler-documentary-${height}p`,
  });
});

exportSegCBtn.addEventListener('click', () => {
  runTimelineExport({
    mode: 'segmentC',
    width: 1920,
    height: 1080,
    fps: 30,
    filename: 'segment-c-operating-principle-1080p',
  });
});

cancelExportBtn.addEventListener('click', () => {
  recorder.cancel();
});

recordLiveBtn.addEventListener('click', async () => {
  const [wStr, hStr] = exportResSelect.value.split('x');
  const width = parseInt(wStr, 10);
  const height = parseInt(hStr, 10);
  const fps = parseInt(exportFpsSelect.value, 10);

  exportModal.classList.add('hidden');
  recordingPill.classList.remove('hidden');
  try {
    await recorder.startLiveRecording({
      width,
      height,
      fps,
      onError: (err) => {
        recordingPill.classList.add('hidden');
        exportStatusMsg.textContent = `Recording error: ${err.message}`;
      },
    });
  } catch (err) {
    recordingPill.classList.add('hidden');
    exportModal.classList.remove('hidden');
    exportStatusMsg.textContent = `Could not start recording: ${err.message}`;
  }
});

stopLiveRecBtn.addEventListener('click', async () => {
  await recorder.stopLiveRecording();
  recordingPill.classList.add('hidden');
});

// Main animation loop
let lastRafTime = performance.now();
function tick(now) {
  const dtReal = Math.min(0.05, Math.max(0.001, (now - lastRafTime) / 1000));
  lastRafTime = now;

  // Timeline exports step frames themselves; live recording keeps animating here.
  if (!appState.exportDriving) {
    if (appState.mode !== 'lab') {
      if (appState.isPlaying) {
        const duration = timeline().duration;
        advanceTimeline(appState.docTime + dtReal * appState.playbackSpeed);
        if (appState.docTime >= duration) {
          appState.isPlaying = false;
          playPauseBtn.textContent = 'Play';
        }
      }
    } else {
      camera.update(dtReal);
      if (appState.isPlaying) {
        const simAdvance = (dtReal * appState.playbackSpeed * appState.labSimCyclesPerSec) / sim.params.freq;
        sim.advanceTo(sim.t + simAdvance);
      }
    }
    renderCurrentFrame(dtReal);
  }

  requestAnimationFrame(tick);
}

playPauseBtn.textContent = 'Pause';
seekDocumentary(0);
requestAnimationFrame(tick);
