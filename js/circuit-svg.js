/**
 * Pure-SVG ECE Laboratory Workbench renderer for the 3-diode (1N4148),
 * 3-capacitor (100 µF) differential voltage tripler (1920x1080 coordinate space).
 *
 * Self-contained SVG (zero <foreignObject>, zero external URLs) so every frame
 * serializes and rasterizes cleanly to a 16:9 offscreen canvas for video export.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (typeof child === 'string') {
      node.appendChild(document.createTextNode(child));
    } else if (child) {
      node.appendChild(child);
    }
  }
  return node;
}

function wrapTextLines(text, maxCharsPerLine) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length > maxCharsPerLine && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function formatVolts(v, signed = false) {
  const abs = Math.abs(v);
  const val = abs < 0.005 ? '0.00' : v.toFixed(2);
  if (signed && v > 0.005) return `+${val} V`;
  return `${val} V`;
}

function formatCurrent(amps) {
  const abs = Math.abs(amps);
  if (abs < 1e-4) return '0.0 mA';
  if (abs < 1.0) return `${(amps * 1000).toFixed(1)} mA`;
  return `${amps.toFixed(2)} A`;
}

function formatResistance(ohms) {
  if (ohms >= 1e6) return `${(ohms / 1e6).toFixed(0)} MΩ`;
  if (ohms >= 1000) return `${(ohms / 1000).toFixed(ohms % 1000 === 0 ? 0 : 1)} kΩ`;
  return `${ohms} Ω`;
}

const RESISTOR_BANDS = {
  1000000: ['#6b3e26', '#17191c', '#2e8b57', '#d4af37'],
  100000: ['#6b3e26', '#17191c', '#e0b828', '#d4af37'],
  22000: ['#b83227', '#b83227', '#d67322', '#d4af37'],
  4700: ['#e0b828', '#7d3c98', '#b83227', '#d4af37'],
};

export const COMPONENT_METADATA = {
  Vs: {
    name: 'XFG1 — Benchtop Function Generator',
    cx: 210,
    cy: 345,
    zoom: 1.5,
    role: 'Drives node A against COM (0.00 V GND) with Vs(t) = -Vp·sin(2πft) through Rs = 2.0 Ω.',
  },
  GND: {
    name: 'COM / GND — 0.00 V Reference Bus',
    cx: 650,
    cy: 420,
    zoom: 1.35,
    role: 'Common laboratory ground datum separating the positive Greinacher doubler above and negative rectifier below.',
  },
  C1: {
    name: 'C1 — Charge-Pump Coupling Capacitor (100 µF)',
    cx: 555,
    cy: 285,
    zoom: 1.65,
    role: 'Charges via D1 on negative half-cycles (- at A, + at B). No current crosses the dielectric; charge accumulates on opposite plates.',
  },
  D1: {
    name: 'D1 — Clamp Diode (1N4148)',
    cx: 720,
    cy: 350,
    zoom: 1.75,
    role: 'Anode at COM, cathode at B. Clamps node B near -Vf during negative peaks so C1 charges to ~(Vp - Vf).',
  },
  D2: {
    name: 'D2 — Charge-Transfer Diode (1N4148)',
    cx: 880,
    cy: 165,
    zoom: 1.7,
    role: 'Anode at B, cathode at OUT+. Conducts on positive half-cycles when V(B) > OUT+ + Vf.',
  },
  C2: {
    name: 'C2 — Positive Doubler Reservoir (100 µF)',
    cx: 1120,
    cy: 290,
    zoom: 1.6,
    role: 'Stores stepped charge-pump voltage referenced to COM, settling toward +(2Vp - 2Vf).',
  },
  D3: {
    name: 'D3 — Negative Peak Rectifier (1N4148)',
    cx: 580,
    cy: 595,
    zoom: 1.7,
    role: 'Anode at OUT-, cathode at A. Conducts on negative AC valleys to pull OUT- below COM.',
  },
  C3: {
    name: 'C3 — Negative Reservoir Capacitor (100 µF)',
    cx: 1120,
    cy: 505,
    zoom: 1.6,
    role: 'Positive plate tied to COM (GND), negative plate at OUT-. Holds -(Vp - Vf) below ground.',
  },
  RL: {
    name: 'R1 — Differential Load Resistor',
    cx: 1320,
    cy: 380,
    zoom: 1.4,
    role: 'Connected differentially across OUT+ and OUT-. Drains C2 and C3 slowly between charging pulses.',
  },
  VOUT: {
    name: 'OUT+ / OUT− — Differential Banana Posts',
    cx: 1460,
    cy: 380,
    zoom: 1.32,
    role: 'Total differential potential VOUT = OUT+ − OUT− = V(C2) + V(C3) ≈ 3(Vp − Vf).',
  },
};

export class CircuitBlueprintView {
  constructor(svgRoot) {
    this.svg = svgRoot;
    this.flowOffsets = {
      source: 0,
      c1: 0,
      d1: 0,
      d2: 0,
      c2: 0,
      d3: 0,
      c3: 0,
      rl: 0,
    };
    this.selectedId = null;
    this.onComponentSelect = null;

    this.refs = {};
    this._buildSvg();
  }

  setSelectHandler(fn) {
    this.onComponentSelect = fn;
  }

  setSelectedComponent(id) {
    this.selectedId = id;
    for (const [compId, group] of Object.entries(this.refs.componentGroups)) {
      group.classList.toggle('is-selected', compId === id);
    }
  }

  getWorldGroup() {
    return this.refs.world;
  }

  getOscilloscopeContainer() {
    return this.refs.scopeContainer;
  }

  getStageGroup() {
    return this.refs.stage;
  }

  _buildSvg() {
    this.svg.innerHTML = '';

    const defs = this._buildDefs();
    this.svg.appendChild(defs);

    // Whole-composition group so scripted presets can frame instruments as well as the rig.
    const stage = el('g', { id: 'stage-camera' });
    this.refs.stage = stage;
    this.svg.appendChild(stage);

    // 1. Canva Warm Cream Backdrop + Subtle Drafting Grid + Corner PCB Filigree
    stage.appendChild(el('rect', { x: 0, y: 0, width: 1920, height: 1080, fill: 'url(#bg-esd-mat)' }));
    const gridGroup = el('g', { 'clip-path': 'url(#mat-clip)' }, [
      el('rect', { x: 24, y: 16, width: 1872, height: 1048, fill: 'url(#grid-minor)' }),
      el('rect', { x: 24, y: 16, width: 1872, height: 1048, fill: 'url(#grid-major)' }),
    ]);
    stage.appendChild(gridGroup);
    stage.appendChild(this._buildCornerFiligree());

    // Bench Mat Header & Border
    this.refs.benchFrame = this._buildBenchFrame();
    stage.appendChild(this.refs.benchFrame);

    // 2. Camera World Layer (XFG1 + Prototype FR-4 PCB Rig)
    const worldClip = el('g', { 'clip-path': 'url(#schematic-clip)' });
    this.refs.worldClip = worldClip;
    const world = el('g', { id: 'camera-world' });
    this.refs.world = world;

    world.appendChild(this._buildLabBoardBase());
    this.refs.sectionZones = this._buildSectionZones();
    world.appendChild(this.refs.sectionZones);
    world.appendChild(this._buildTraces());
    world.appendChild(this._buildFlowOverlays());
    world.appendChild(this._buildComponents());
    world.appendChild(this._buildDimensionBrackets());
    this.refs.worldCallouts = this._buildWorldCallouts();
    world.appendChild(this.refs.worldCallouts);
    world.appendChild(this._buildFaultTag());

    worldClip.appendChild(world);
    stage.appendChild(worldClip);

    // 3. Lower Benchtop Instrument Row (Lab Console + Fluke DMM + Tektronix 475A Scope)
    const hud = el('g', { id: 'documentary-hud' });
    hud.appendChild(this._buildLabConsole());
    hud.appendChild(this._buildMultimeter());

    const scopeContainer = el('g', { id: 'oscilloscope-panel' });
    this.refs.scopeContainer = scopeContainer;

    hud.appendChild(this._buildIntroOverlay());
    hud.appendChild(this._buildConclusionOverlay());

    this.refs.hud = hud;
    stage.appendChild(hud);
    // Scope lives outside #documentary-hud so Director PiP mode can show it cleanly without <use> clipping bugs.
    stage.appendChild(scopeContainer);

    // 4. Director-mode floating PiP DMM (screen-space, hidden until a clip calls for it)
    this.svg.appendChild(this._buildPipInstruments());
  }

  _buildFaultTag() {
    // Troubleshooting tag above D2 (880, 165); lives in world space so it zooms with the camera.
    this.refs.faultTagRect = el('rect', { x: 705, y: 78, width: 350, height: 30, rx: 6, fill: '#dc2626' });
    this.refs.faultTagText = el('text', {
      x: 880, y: 98, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#ffffff',
    }, ['']);
    this.refs.faultTag = el('g', { opacity: 0, visibility: 'hidden' }, [this.refs.faultTagRect, this.refs.faultTagText]);
    return this.refs.faultTag;
  }

  _buildPipInstruments() {
    const g = el('g', { id: 'pip-instruments' });

    // Compact DMM card stacked above the scope (x 1516..1896, y 414..654).
    const x = 1516;
    const y = 414;
    const card = el('g', { visibility: 'hidden', opacity: 0 });
    card.appendChild(el('rect', { x, y, width: 380, height: 240, rx: 14, fill: '#061433', stroke: '#00aeef', 'stroke-width': 1.8 }));
    card.appendChild(el('text', { x: x + 20, y: y + 28, class: 'bp-mono', 'font-size': 14, 'font-weight': 700, fill: '#08b2f5' }, ['DMM · DC VOLTS']));
    card.appendChild(el('text', { x: x + 360, y: y + 28, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#7dd3fc' }, ['AUTO']));
    card.appendChild(el('rect', { x: x + 16, y: y + 40, width: 348, height: 74, rx: 6, fill: 'url(#dmm-lcd)', stroke: '#00aeef', 'stroke-width': 1.6 }));
    card.appendChild(el('text', { x: x + 30, y: y + 86, class: 'bp-mono', 'font-size': 16, 'font-weight': 700, fill: '#0b2252' }, ['VOUT']));
    this.refs.pipDmmPrimary = el('text', { x: x + 350, y: y + 94, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 40, 'font-weight': 700, fill: '#040b1d' }, ['0.00 V']);
    card.appendChild(this.refs.pipDmmPrimary);
    const row = (i, label) => {
      const ry = y + 144 + i * 26;
      card.appendChild(el('text', { x: x + 20, y: ry, class: 'bp-mono', 'font-size': 15, fill: '#cbd5e1' }, [label]));
      const val = el('text', { x: x + 360, y: ry, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#ffffff' }, ['—']);
      card.appendChild(val);
      return val;
    };
    this.refs.pipDmmRails = row(0, 'OUT+ / OUT−');
    this.refs.pipDmmRipple = row(1, 'Ripple p-p');
    this.refs.pipDmmIdeal = row(2, 'Ideal 3·Vp');
    this.refs.pipDmmModel = row(3, 'Model 3(Vp−Vf)');
    this.refs.pipDmm = card;
    g.appendChild(card);
    return g;
  }

  _buildDefs() {
    const styleText = `
      .bp-label { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; fill: #334e73; letter-spacing: 0.03em; }
      .bp-mono { font-family: 'Consolas', 'Courier New', monospace; }
      .bp-title { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; font-weight: 700; }
      .comp-designator { font-family: 'Consolas', monospace; font-size: 16px; font-weight: 700; fill: #eef6ff; }
      .comp-spec { font-family: 'Consolas', monospace; font-size: 12px; fill: #8fb8e6; }
      .node-tag { font-family: 'Consolas', monospace; font-size: 12.5px; font-weight: 700; fill: #e0f2fe; letter-spacing: 0.05em; }
      .comp-hit { cursor: pointer; fill: transparent; }
      .comp-group.is-dimmed { opacity: 0.28; }
      .comp-group.is-spotlight .comp-focus-ring { opacity: 0.85; }
      .comp-group.is-selected .comp-focus-ring { opacity: 1; stroke: #00aeef; stroke-width: 2.2; }
      .comp-focus-ring { opacity: 0; fill: none; stroke: #00aeef; stroke-width: 1.5; stroke-dasharray: 6 4; transition: opacity 0.25s ease; }
      .callout-group { pointer-events: none; }
    `;

    return el('defs', {}, [
      el('style', {}, [styleText]),

      el('radialGradient', { id: 'bg-esd-mat', cx: '50%', cy: '38%', r: '75%' }, [
        el('stop', { offset: '0%', 'stop-color': '#fcf7ee' }),
        el('stop', { offset: '68%', 'stop-color': '#faf3e6' }),
        el('stop', { offset: '100%', 'stop-color': '#f4ead7' }),
      ]),

      el('linearGradient', { id: 'pcb-surface', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#05112b' }),
        el('stop', { offset: '55%', 'stop-color': '#07183b' }),
        el('stop', { offset: '100%', 'stop-color': '#0a204e' }),
      ]),

      el('linearGradient', { id: 'xfg-chassis', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#0b1e45' }),
        el('stop', { offset: '100%', 'stop-color': '#040c21' }),
      ]),

      el('linearGradient', { id: 'dmm-holster', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#08b2f5' }),
        el('stop', { offset: '100%', 'stop-color': '#0082c8' }),
      ]),

      el('linearGradient', { id: 'dmm-lcd', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#eef8ff' }),
        el('stop', { offset: '100%', 'stop-color': '#d7edfc' }),
      ]),

      el('linearGradient', { id: 'cap-body-horiz', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#2b6cb8' }),
        el('stop', { offset: '30%', 'stop-color': '#1b4f8c' }),
        el('stop', { offset: '80%', 'stop-color': '#0f2f5c' }),
        el('stop', { offset: '100%', 'stop-color': '#1f5696' }),
      ]),

      el('linearGradient', { id: 'cap-body-vert', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        el('stop', { offset: '0%', 'stop-color': '#2b6cb8' }),
        el('stop', { offset: '32%', 'stop-color': '#1b4f8c' }),
        el('stop', { offset: '80%', 'stop-color': '#0f2f5c' }),
        el('stop', { offset: '100%', 'stop-color': '#1f5696' }),
      ]),

      el('linearGradient', { id: 'cap-aluminum', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        el('stop', { offset: '0%', 'stop-color': '#9bb0c7' }),
        el('stop', { offset: '45%', 'stop-color': '#eef5fc' }),
        el('stop', { offset: '100%', 'stop-color': '#7d92ab' }),
      ]),

      // 1N4148 DO-35 Glass Orange-Amber Diode Gradients
      el('linearGradient', { id: 'diode-glass-h', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#e89d4a' }),
        el('stop', { offset: '38%', 'stop-color': '#c76f22' }),
        el('stop', { offset: '85%', 'stop-color': '#7c3f11' }),
        el('stop', { offset: '100%', 'stop-color': '#a85b1c' }),
      ]),

      el('linearGradient', { id: 'diode-glass-v', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        el('stop', { offset: '0%', 'stop-color': '#e89d4a' }),
        el('stop', { offset: '38%', 'stop-color': '#c76f22' }),
        el('stop', { offset: '85%', 'stop-color': '#7c3f11' }),
        el('stop', { offset: '100%', 'stop-color': '#a85b1c' }),
      ]),

      el('linearGradient', { id: 'metal-lead', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#9cb0c9' }),
        el('stop', { offset: '50%', 'stop-color': '#eef5fc' }),
        el('stop', { offset: '100%', 'stop-color': '#7487a1' }),
      ]),

      el('linearGradient', { id: 'res-body', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        el('stop', { offset: '0%', 'stop-color': '#b09a78' }),
        el('stop', { offset: '42%', 'stop-color': '#dfc9a4' }),
        el('stop', { offset: '100%', 'stop-color': '#8c785b' }),
      ]),

      el('pattern', { id: 'grid-minor', width: 20, height: 20, patternUnits: 'userSpaceOnUse' }, [
        el('path', {
          d: 'M 20 0 L 0 0 0 20',
          fill: 'none',
          stroke: 'rgba(7, 22, 54, 0.045)',
          'stroke-width': 0.8,
        }),
      ]),

      el('pattern', { id: 'grid-major', width: 100, height: 100, patternUnits: 'userSpaceOnUse' }, [
        el('path', {
          d: 'M 100 0 L 0 0 0 100',
          fill: 'none',
          stroke: 'rgba(7, 22, 54, 0.085)',
          'stroke-width': 1.1,
        }),
      ]),

      el('pattern', { id: 'pcb-perf-dots', width: 20, height: 20, patternUnits: 'userSpaceOnUse' }, [
        el('circle', { cx: 10, cy: 10, r: 1.1, fill: 'rgba(0, 174, 239, 0.14)' }),
      ]),

      el('clipPath', { id: 'mat-clip' }, [
        el('rect', { x: 24, y: 16, width: 1872, height: 1048 }),
      ]),

      el('clipPath', { id: 'schematic-clip' }, [
        el('rect', { x: 24, y: 54, width: 1872, height: 590 }),
      ]),

      el('filter', { id: 'soft-shadow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, [
        el('feDropShadow', { dx: 0, dy: 6, stdDeviation: 6, 'flood-color': '#040b1d', 'flood-opacity': 0.28 }),
      ]),

      el('filter', { id: 'cyan-glow', x: '-35%', y: '-35%', width: '170%', height: '170%' }, [
        el('feGaussianBlur', { stdDeviation: 3.2, result: 'blur' }),
        el('feMerge', {}, [el('feMergeNode', { in: 'blur' }), el('feMergeNode', { in: 'SourceGraphic' })]),
      ]),
    ]);
  }

  _buildCornerFiligree() {
    const g = el('g', { id: 'canva-filigree', 'pointer-events': 'none' });
    // Top-left dark navy PCB traces + via dots (matching Canva Slide 2)
    const tlTraces = [
      'M 52 16 L 52 110 L 70 128 L 70 175',
      'M 64 16 L 64 98 L 86 120 L 86 195',
      'M 76 16 L 76 86 L 102 112 L 102 152',
    ];
    for (const d of tlTraces) {
      g.appendChild(el('path', { d, fill: 'none', stroke: '#132854', 'stroke-width': 1.2, opacity: 0.45 }));
    }
    [
      [70, 175],
      [86, 195],
      [102, 152],
    ].forEach(([vx, vy]) => {
      g.appendChild(el('circle', { cx: vx, cy: vy, r: 3.5, fill: '#faf3e6', stroke: '#132854', 'stroke-width': 1.4, opacity: 0.65 }));
    });

    // Bottom-right electric cyan PCB traces + 2x5 cyan dot matrix (matching Canva Slide 2)
    const brTraces = [
      'M 1865 1064 L 1865 975 L 1846 956 L 1846 910',
      'M 1852 1064 L 1852 990 L 1830 968 L 1830 932',
    ];
    for (const d of brTraces) {
      g.appendChild(el('path', { d, fill: 'none', stroke: '#00aeef', 'stroke-width': 1.2, opacity: 0.55 }));
    }
    for (let r = 0; r < 5; r += 1) {
      for (let c = 0; c < 2; c += 1) {
        g.appendChild(el('circle', { cx: 1872 + c * 12, cy: 520 + r * 14, r: 2.6, fill: '#00aeef', opacity: 0.72 }));
      }
    }
    return g;
  }

  _buildBenchFrame() {
    const g = el('g', { id: 'bench-frame' });

    g.appendChild(
      el('rect', {
        x: 20,
        y: 14,
        width: 1880,
        height: 1052,
        rx: 10,
        fill: 'none',
        stroke: '#d6cbb8',
        'stroke-width': 1.6,
      }),
    );

    // Top-left Canva navy badge + 6x1 cyan dots
    g.appendChild(el('rect', { x: 32, y: 20, width: 610, height: 28, rx: 6, fill: '#061433' }));
    for (let i = 0; i < 6; i += 1) {
      g.appendChild(el('circle', { cx: 48 + i * 11, cy: 34, r: 2.5, fill: '#00aeef' }));
    }
    this.refs.headerTitle = el('text', { x: 118, y: 38, class: 'bp-mono', 'font-size': 11.8, 'font-weight': 700, fill: '#eef6ff', 'letter-spacing': '0.09em' }, [
      'CIRCUIT SYSTEMS  //  TRIPLER VOLTAGE MULTIPLIER',
    ]);
    g.appendChild(this.refs.headerTitle);

    g.appendChild(el('rect', { x: 1510, y: 20, width: 378, height: 28, rx: 6, fill: '#061433' }));
    const liveBadge = el('text', {
      x: 1874,
      y: 38,
      'text-anchor': 'end',
      class: 'bp-mono',
      'font-size': 11.8,
      'font-weight': 700,
      fill: '#08b2f5',
      'letter-spacing': '0.08em',
    }, ['STANDBY // XFG1 OUTPUT OFF']);
    this.refs.headerStatus = liveBadge;
    g.appendChild(liveBadge);

    return g;
  }

  _buildLabBoardBase() {
    const g = el('g', { id: 'pcb-lab-board' });

    // Chamfered Deep-Navy Tech Panel (echoing Canva Slide 2 dark PCB shape)
    const boardPath = 'M 342 68 L 1818 68 L 1848 98 L 1848 636 L 372 636 L 342 606 Z';
    g.appendChild(
      el('path', {
        d: boardPath,
        fill: 'url(#pcb-surface)',
        stroke: '#00aeef',
        'stroke-width': 2.0,
        filter: 'url(#soft-shadow)',
      }),
    );
    g.appendChild(
      el('path', {
        d: 'M 352 76 L 1812 76 L 1838 102 L 1838 626 L 378 626 L 352 600 Z',
        fill: 'url(#pcb-perf-dots)',
      }),
    );

    // 4 Silver-Cyan Corner Vias
    const corners = [
      [364, 88],
      [1820, 96],
      [372, 610],
      [1826, 616],
    ];
    for (const [bx, by] of corners) {
      g.appendChild(el('circle', { cx: bx, cy: by, r: 8, fill: '#0b2252', stroke: '#00aeef', 'stroke-width': 1.6 }));
      g.appendChild(el('circle', { cx: bx, cy: by, r: 3.5, fill: '#e0f2fe' }));
    }

    this.refs.boardFooter = el('text', { x: 1095, y: 626, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, fill: '#6da8e0', 'letter-spacing': '0.08em' }, [
      'TRIPLER VOLTAGE MULTIPLIER  //  1N4148 · 100 µF · 100 kΩ',
    ]);
    g.appendChild(this.refs.boardFooter);

    return g;
  }

  _buildSectionZones() {
    const g = el('g', { id: 'section-zones' });

    // Positive Greinacher Doubler Zone
    g.appendChild(
      el('rect', {
        x: 428,
        y: 88,
        width: 770,
        height: 304,
        rx: 8,
        fill: 'rgba(86, 224, 200, 0.03)',
        stroke: 'rgba(218, 228, 212, 0.25)',
        'stroke-width': 1.2,
        'stroke-dasharray': '8 6',
      }),
    );
    g.appendChild(
      el('text', { x: 446, y: 108, class: 'bp-mono', 'font-size': 11.5, fill: '#d6e3d2', 'letter-spacing': '0.09em' }, [
        'POSITIVE DOUBLER STAGE  [ GREINACHER  +2Vp − 2Vf ]',
      ]),
    );

    // Negative Rectifier Zone
    g.appendChild(
      el('rect', {
        x: 428,
        y: 430,
        width: 770,
        height: 196,
        rx: 8,
        fill: 'rgba(180, 140, 255, 0.03)',
        stroke: 'rgba(218, 228, 212, 0.25)',
        'stroke-width': 1.2,
        'stroke-dasharray': '8 6',
      }),
    );
    g.appendChild(
      el('text', { x: 446, y: 450, class: 'bp-mono', 'font-size': 11.5, fill: '#c6cbe8', 'letter-spacing': '0.09em' }, [
        'NEGATIVE RECTIFIER STAGE  [ HALF-WAVE PEAK  −(Vp − Vf) ]',
      ]),
    );

    return g;
  }

  _buildTraces() {
    const g = el('g', { id: 'pcb-traces', fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    const traceColor = '#3b82c4';
    const traceWidth = 3.4;
    this.refs.traceBranches = {};

    const addBranch = (key, paths, junctions = []) => {
      const bg = el('g', { class: 'trace-branch', 'data-branch': key });
      for (const d of paths) {
        bg.appendChild(el('path', { d, stroke: '#030b1e', 'stroke-width': 7.5 }));
        bg.appendChild(el('path', { d, stroke: traceColor, 'stroke-width': traceWidth }));
      }
      for (const [jx, jy] of junctions) {
        bg.appendChild(el('circle', { cx: jx, cy: jy, r: 5.5, fill: '#38bdf8', stroke: '#040b1d', 'stroke-width': 1.6 }));
      }
      this.refs.traceBranches[key] = bg;
      g.appendChild(bg);
      return bg;
    };

    addBranch('source', ['M 278 285 L 390 285', 'M 278 415 L 320 415'], [[390, 285]]);
    addBranch(
      'pos-pump',
      [
        'M 390 285 L 460 285',
        'M 650 285 L 720 285 L 720 315',
        'M 720 285 L 720 165 L 810 165',
        'M 720 385 L 720 415',
      ],
      [
        [720, 285],
        [720, 415],
      ],
    );
    addBranch(
      'pos-out',
      ['M 950 165 L 1440 165', 'M 1120 165 L 1120 218', 'M 1120 362 L 1120 415'],
      [[1120, 165]],
    );
    addBranch(
      'neg-branch',
      [
        'M 390 285 L 390 403 A 12 12 0 0 1 390 427 L 390 595 L 510 595',
        'M 650 595 L 1440 595',
        'M 1120 415 L 1120 434',
        'M 1120 576 L 1120 595',
      ],
      [[1120, 595]],
    );
    addBranch(
      'load',
      ['M 1320 165 L 1320 318', 'M 1320 442 L 1320 595'],
      [
        [1320, 165],
        [1320, 595],
      ],
    );

    const gndBranch = addBranch(
      'gnd',
      ['M 320 415 L 1120 415', 'M 320 415 L 320 460'],
      [
        [320, 415],
        [1120, 415],
      ],
    );
    gndBranch.appendChild(
      el('path', {
        d: 'M 1120 415 L 1296 415 M 1418 415 L 1600 415',
        stroke: '#7da393',
        'stroke-width': 1.6,
        'stroke-dasharray': '7 6',
      }),
    );
    // IEEE Ground symbol at (320, 460) — high-contrast navy on cream backdrop
    gndBranch.appendChild(el('line', { x1: 300, y1: 460, x2: 340, y2: 460, stroke: '#071636', 'stroke-width': 3.2 }));
    gndBranch.appendChild(el('line', { x1: 307, y1: 468, x2: 333, y2: 468, stroke: '#008fd6', 'stroke-width': 2.6 }));
    gndBranch.appendChild(el('line', { x1: 314, y1: 476, x2: 326, y2: 476, stroke: '#008fd6', 'stroke-width': 2.2 }));

    // Silkscreen Node Labels
    this.refs.nodeA = el('text', { x: 374, y: 270, class: 'node-tag' }, ['TP-A (VAC)']);
    this.refs.nodeB = el('text', { x: 734, y: 275, class: 'node-tag' }, ['TP-B']);
    this.refs.nodeGnd = el('text', { x: 355, y: 438, class: 'node-tag' }, ['COM / GND (0.00 V)']);
    this.refs.traceBranches['pos-pump'].appendChild(this.refs.nodeA);
    this.refs.traceBranches['pos-pump'].appendChild(this.refs.nodeB);
    this.refs.traceBranches['pos-out'].appendChild(el('text', { x: 1136, y: 150, class: 'node-tag', fill: '#ffad5c' }, ['OUT+']));
    this.refs.traceBranches['neg-branch'].appendChild(el('text', { x: 1136, y: 616, class: 'node-tag', fill: '#b89eff' }, ['OUT−']));
    gndBranch.appendChild(this.refs.nodeGnd);

    this.refs.traceGroup = g;
    return g;
  }

  _buildFlowOverlays() {
    const g = el('g', { id: 'current-flows', fill: 'none', 'stroke-linecap': 'round' });

    const createFlow = (id, d, color) => {
      const path = el('path', {
        d,
        stroke: color,
        'stroke-width': 4,
        'stroke-dasharray': '10 14',
        opacity: 0,
      });
      this.refs[`flow_${id}`] = path;
      g.appendChild(path);
    };

    createFlow('source', 'M 278 415 L 320 415 M 278 285 L 390 285', '#fbbf24');
    createFlow('c1', 'M 720 285 L 390 285', '#08b2f5');
    createFlow('d1', 'M 720 415 L 720 285', '#08b2f5');
    createFlow('d2', 'M 720 285 L 720 165 L 1120 165', '#08b2f5');
    createFlow('c2', 'M 1120 165 L 1120 415', '#ffb454');
    createFlow('d3', 'M 1120 595 L 390 595 L 390 427 A 12 12 0 0 0 390 403 L 390 285', '#818cf8');
    createFlow('c3', 'M 1120 415 L 1120 595', '#818cf8');
    createFlow('rl', 'M 1320 165 L 1320 595', '#34d399');

    return g;
  }

  _wrapComponent(id, children) {
    const group = el(
      'g',
      {
        id: `comp-${id}`,
        class: 'comp-group',
        'data-component': id,
      },
      children,
    );
    group.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this.onComponentSelect) {
        this.onComponentSelect(id);
      }
    });
    this.refs.componentGroups[id] = group;
    const ring = children.find((c) => c?.getAttribute?.('class') === 'comp-focus-ring');
    if (ring) {
      this.refs.focusRings = this.refs.focusRings || {};
      this.refs.focusRings[id] = ring;
    }
    return group;
  }

  _buildComponents() {
    this.refs.componentGroups = {};
    const g = el('g', { id: 'components-layer' });

    // --- 1. XFG1 Benchtop Function Generator (x: 90..302, y: 244..446) ---
    const vsSignTop = el('text', { x: 254, y: 274, class: 'bp-mono', 'font-size': 13, 'font-weight': 700, fill: '#e6a94c' }, ['+']);
    const vsSignBot = el('text', { x: 248, y: 432, class: 'bp-mono', 'font-size': 11, 'font-weight': 700, fill: '#9db4c4' }, ['COM']);
    const vsSineWave = el('path', {
      d: 'M 122 332 Q 146 312 170 332 T 218 332',
      fill: 'none',
      stroke: '#ffd166',
      'stroke-width': 2.6,
    });
    const vsVoltageBadge = el('text', {
      x: 118,
      y: 298,
      class: 'bp-mono',
      'font-size': 16,
      'font-weight': 700,
      fill: '#ffd166',
    }, ['0.00 V']);
    const vsFreqSpec = el('text', {
      x: 118,
      y: 356,
      class: 'bp-mono',
      'font-size': 11,
      fill: '#7ae8d5',
    }, ['Vp = 5.0 V  |  60 Hz']);
    this.refs.vsSignTop = vsSignTop;
    this.refs.vsSignBot = vsSignBot;
    this.refs.vsSineWave = vsSineWave;
    this.refs.vsVoltageBadge = vsVoltageBadge;
    this.refs.vsFreqSpec = vsFreqSpec;

    g.appendChild(
      this._wrapComponent('Vs', [
        el('rect', { x: 84, y: 238, width: 222, height: 214, rx: 12, class: 'comp-focus-ring' }),
        // Instrument body
        el('rect', {
          x: 90,
          y: 244,
          width: 210,
          height: 202,
          rx: 10,
          fill: 'url(#xfg-chassis)',
          stroke: '#00aeef',
          'stroke-width': 2,
          filter: 'url(#soft-shadow)',
        }),
        // Header strip
        (this.refs.xfgHeader = el('text', { x: 108, y: 266, class: 'bp-mono', 'font-size': 12.5, 'font-weight': 700, fill: '#eef6ff' }, ['XFG1  FUNC GEN'])),
        // Recessed LCD display
        el('rect', { x: 106, y: 276, width: 142, height: 92, rx: 5, fill: '#030a1c', stroke: '#1d4487', 'stroke-width': 1.4 }),
        el('line', { x1: 114, y1: 332, x2: 240, y2: 332, stroke: '#1c3840', 'stroke-width': 1 }),
        vsVoltageBadge,
        vsSineWave,
        vsFreqSpec,
        // Front panel rotary amplitude/freq knobs
        el('circle', { cx: 142, cy: 406, r: 17, fill: '#1c2228', stroke: '#778896', 'stroke-width': 2 }),
        el('line', { x1: 142, y1: 406, x2: 149, y2: 394, stroke: '#ffd166', 'stroke-width': 2.2 }),
        el('circle', { cx: 202, cy: 406, r: 17, fill: '#1c2228', stroke: '#778896', 'stroke-width': 2 }),
        el('line', { x1: 202, y1: 406, x2: 212, y2: 398, stroke: '#56e0c8', 'stroke-width': 2.2 }),
        // Output Banana Jacks (+ at 278,285; COM at 278,415)
        el('circle', { cx: 278, cy: 285, r: 11, fill: '#a82c2c', stroke: '#e87878', 'stroke-width': 1.8 }),
        el('circle', { cx: 278, cy: 285, r: 4.5, fill: '#14181c' }),
        el('circle', { cx: 278, cy: 415, r: 11, fill: '#1a1f24', stroke: '#8c9aa6', 'stroke-width': 1.8 }),
        el('circle', { cx: 278, cy: 415, r: 4.5, fill: '#0a0d10' }),
        vsSignTop,
        vsSignBot,
        el('rect', { x: 84, y: 238, width: 222, height: 214, class: 'comp-hit' }),
      ]),
    );

    // --- 2. Ground Reference Hit Group ---
    g.appendChild(
      this._wrapComponent('GND', [
        el('rect', { x: 292, y: 448, width: 56, height: 42, rx: 8, class: 'comp-focus-ring' }),
        el('rect', { x: 292, y: 448, width: 56, height: 42, class: 'comp-hit' }),
      ]),
    );

    // --- 3. Electrolytic Capacitors C1 (horizontal), C2 (vertical), C3 (vertical) ---
    g.appendChild(this._buildHorizontalCap('C1', 555, 285));
    g.appendChild(this._buildVerticalCap('C2', 1120, 290, '#ffb454'));
    g.appendChild(this._buildVerticalCap('C3', 1120, 505, '#b48cff'));

    // --- 4. 1N4148 Glass Diodes D1 (vertical), D2 (horizontal), D3 (horizontal) ---
    g.appendChild(this._buildVerticalDiode('D1', 720, 350, 'top'));
    g.appendChild(this._buildHorizontalDiode('D2', 880, 165, 'right'));
    g.appendChild(this._buildHorizontalDiode('D3', 580, 595, 'left'));

    // --- 5. Load Resistor R1 (center 1320, 380) ---
    const b1 = el('rect', { x: 1305, y: 344, width: 30, height: 7, fill: '#6b3e26' });
    const b2 = el('rect', { x: 1305, y: 362, width: 30, height: 7, fill: '#17191c' });
    const b3 = el('rect', { x: 1305, y: 380, width: 30, height: 7, fill: '#e0b828' });
    const b4 = el('rect', { x: 1305, y: 407, width: 30, height: 6, fill: '#d4af37' });
    this.refs.r1Bands = [b1, b2, b3, b4];

    const rlBody = el('g', { id: 'rl-package' }, [
      el('line', { x1: 1320, y1: 312, x2: 1320, y2: 330, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      el('line', { x1: 1320, y1: 430, x2: 1320, y2: 448, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      el('rect', {
        x: 1304,
        y: 330,
        width: 32,
        height: 100,
        rx: 10,
        fill: 'url(#res-body)',
        stroke: '#594b38',
        'stroke-width': 1.5,
        filter: 'url(#soft-shadow)',
      }),
      b1,
      b2,
      b3,
      b4,
    ]);
    const rlSpec = el('text', { x: 1348, y: 362, class: 'comp-spec' }, ['100 kΩ']);
    const rlCurrent = el('text', { x: 1348, y: 380, class: 'bp-mono', 'font-size': 11.5, fill: '#c2ffd6' }, ['0.0 mA']);
    this.refs.rlBody = rlBody;
    this.refs.rlSpec = rlSpec;
    this.refs.rlCurrent = rlCurrent;

    g.appendChild(
      this._wrapComponent('RL', [
        el('rect', { x: 1292, y: 316, width: 118, height: 132, rx: 10, class: 'comp-focus-ring' }),
        rlBody,
        el('text', { x: 1348, y: 344, class: 'comp-designator' }, ['R1']),
        rlSpec,
        rlCurrent,
        el('rect', { x: 1292, y: 316, width: 118, height: 132, class: 'comp-hit' }),
      ]),
    );

    // --- 6. Differential Output Banana Posts (OUT+ at 1440,165 and OUT- at 1440,595) ---
    const voutPosBadge = el('text', { x: 1468, y: 162, class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#ffb454' }, [
      '+0.00 V',
    ]);
    const voutNegBadge = el('text', { x: 1468, y: 602, class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#b48cff' }, [
      '0.00 V',
    ]);
    this.refs.voutPosBadge = voutPosBadge;
    this.refs.voutNegBadge = voutNegBadge;

    const createBananaPost = (x, y, collar) =>
      el('g', { filter: 'url(#soft-shadow)' }, [
        el('circle', { cx: x, cy: y, r: 16, fill: '#222b33', stroke: '#8c9aa6', 'stroke-width': 2 }),
        el('circle', { cx: x, cy: y, r: 10.5, fill: collar, stroke: '#101519', 'stroke-width': 1.5 }),
        el('circle', { cx: x, cy: y, r: 4, fill: '#0b0e12' }),
      ]);

    g.appendChild(
      this._wrapComponent('VOUT', [
        el('rect', { x: 1418, y: 138, width: 145, height: 478, rx: 12, class: 'comp-focus-ring' }),
        createBananaPost(1440, 165, '#c94338'),
        createBananaPost(1440, 595, '#4b5ea8'),
        (this.refs.outPosLabel = el('text', { x: 1468, y: 142, class: 'comp-spec' }, ['OUT+ POST'])),
        voutPosBadge,
        (this.refs.outNegLabel = el('text', { x: 1468, y: 582, class: 'comp-spec' }, ['OUT− POST'])),
        voutNegBadge,
        el('rect', { x: 1418, y: 138, width: 145, height: 478, class: 'comp-hit' }),
      ]),
    );

    return g;
  }

  _buildHorizontalCap(id, cx, cy) {
    // Electrolytic: (-) on LEFT (A), (+) on RIGHT (B)
    const x0 = cx - 72;
    const y0 = cy - 30;
    const chargeBar = el('rect', {
      x: x0 + 20,
      y: cy - 11,
      width: 0,
      height: 22,
      rx: 3,
      fill: 'rgba(86, 224, 200, 0.45)',
    });
    const voltText = el('text', {
      x: cx + 8,
      y: cy + 5,
      'text-anchor': 'middle',
      class: 'bp-mono',
      'font-size': 13.5,
      'font-weight': 700,
      fill: '#eef6fa',
    }, ['0.00 V']);
    const stateText = el('text', {
      x: cx,
      y: cy - 42,
      'text-anchor': 'middle',
      class: 'bp-mono',
      'font-size': 11.5,
      fill: '#9db8aa',
    }, ['C1  //  100 µF']);

    // Dynamic plate charge glyphs (+ amber on right plate, - violet on left plate)
    const posCharges = el('text', { x: x0 + 132, y: cy - 15, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#ffb454' }, ['']);
    const negCharges = el('text', { x: x0 + 11, y: cy - 15, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#b48cff' }, ['']);

    this.refs[`cap_${id}_bar`] = chargeBar;
    this.refs[`cap_${id}_volt`] = voltText;
    this.refs[`cap_${id}_state`] = stateText;
    this.refs[`cap_${id}_posq`] = posCharges;
    this.refs[`cap_${id}_negq`] = negCharges;

    return this._wrapComponent(id, [
      el('rect', { x: cx - 102, y: cy - 58, width: 204, height: 102, rx: 10, class: 'comp-focus-ring' }),
      el('line', { x1: cx - 95, y1: cy, x2: x0, y2: cy, stroke: 'url(#metal-lead)', 'stroke-width': 4.5 }),
      el('line', { x1: cx + 72, y1: cy, x2: cx + 95, y2: cy, stroke: 'url(#metal-lead)', 'stroke-width': 4.5 }),
      el('rect', {
        x: x0,
        y: y0,
        width: 144,
        height: 60,
        rx: 9,
        fill: 'url(#cap-body-horiz)',
        stroke: '#4070ad',
        'stroke-width': 1.8,
        filter: 'url(#soft-shadow)',
      }),
      el('rect', { x: x0 + 2, y: y0 + 2, width: 18, height: 56, rx: 6, fill: 'url(#cap-aluminum)', opacity: 0.9 }),
      el('text', { x: x0 + 11, y: cy + 5, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 16, 'font-weight': 700, fill: '#10223b' }, ['−']),
      el('text', { x: x0 + 132, y: cy + 5, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 16, 'font-weight': 700, fill: '#ffb454' }, ['+']),
      posCharges,
      negCharges,
      el('rect', { x: x0 + 20, y: cy - 11, width: 100, height: 22, rx: 3, fill: '#0b192b', stroke: '#355f91', 'stroke-width': 1 }),
      chargeBar,
      voltText,
      stateText,
      el('rect', { x: cx - 102, y: cy - 58, width: 204, height: 102, class: 'comp-hit' }),
    ]);
  }

  _buildVerticalCap(id, cx, cy, accent) {
    // Electrolytic: (+) on TOP, (-) on BOTTOM
    const bodyH = id === 'C3' ? 118 : 132;
    const halfH = bodyH / 2;
    const barMaxH = bodyH - 44;
    const x0 = cx - 32;
    const y0 = cy - halfH;

    const chargeBar = el('rect', {
      x: cx - 12,
      y: y0 + 24 + barMaxH,
      width: 24,
      height: 0,
      rx: 3,
      fill: accent === '#ffb454' ? 'rgba(255, 180, 84, 0.45)' : 'rgba(180, 140, 255, 0.45)',
    });
    const voltText = el('text', {
      x: cx + 44,
      y: cy + 6,
      class: 'bp-mono',
      'font-size': 14.5,
      'font-weight': 700,
      fill: accent,
    }, ['0.00 V']);
    const stateText = el('text', {
      x: cx + 44,
      y: cy + 24,
      class: 'bp-mono',
      'font-size': 11,
      fill: '#9db8aa',
    }, ['HOLDING']);

    const posCharges = el('text', { x: cx - 42, y: y0 + 20, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#ffb454' }, ['']);
    const negCharges = el('text', { x: cx - 42, y: y0 + bodyH - 8, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#b48cff' }, ['']);

    this.refs[`cap_${id}_bar`] = chargeBar;
    this.refs[`cap_${id}_bar_meta`] = { yTop: y0 + 24, maxH: barMaxH };
    this.refs[`cap_${id}_volt`] = voltText;
    this.refs[`cap_${id}_state`] = stateText;
    this.refs[`cap_${id}_posq`] = posCharges;
    this.refs[`cap_${id}_negq`] = negCharges;

    return this._wrapComponent(id, [
      el('rect', { x: cx - 48, y: cy - halfH - 16, width: 190, height: bodyH + 32, rx: 10, class: 'comp-focus-ring' }),
      el('line', { x1: cx, y1: cy - halfH - 10, x2: cx, y2: y0, stroke: 'url(#metal-lead)', 'stroke-width': 4.5 }),
      el('line', { x1: cx, y1: y0 + bodyH, x2: cx, y2: cy + halfH + 10, stroke: 'url(#metal-lead)', 'stroke-width': 4.5 }),
      el('rect', {
        x: x0,
        y: y0,
        width: 64,
        height: bodyH,
        rx: 9,
        fill: 'url(#cap-body-vert)',
        stroke: '#4070ad',
        'stroke-width': 1.8,
        filter: 'url(#soft-shadow)',
      }),
      el('text', { x: cx, y: y0 + 18, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 16, 'font-weight': 700, fill: '#ffb454' }, ['+']),
      el('rect', { x: x0 + 2, y: y0 + bodyH - 18, width: 60, height: 16, rx: 5, fill: 'url(#cap-aluminum)', opacity: 0.9 }),
      el('text', { x: cx, y: y0 + bodyH - 6, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#10223b' }, ['−']),
      posCharges,
      negCharges,
      el('rect', { x: cx - 12, y: y0 + 24, width: 24, height: barMaxH, rx: 3, fill: '#0b192b', stroke: '#355f91', 'stroke-width': 1 }),
      chargeBar,
      el('text', { x: cx + 44, y: cy - 14, class: 'comp-designator' }, [id]),
      el('text', { x: cx + 44, y: cy - 32, class: 'comp-spec' }, ['100 µF']),
      voltText,
      stateText,
      el('rect', { x: cx - 48, y: cy - halfH - 16, width: 190, height: bodyH + 32, class: 'comp-hit' }),
    ]);
  }

  _buildHorizontalDiode(id, cx, cy, cathodeSide) {
    // 1N4148 DO-35 Glass Orange-Amber Diode with Black Cathode Band
    const x0 = cx - 42;
    const y0 = cy - 16;
    const bandX = cathodeSide === 'right' ? x0 + 64 : x0 + 6;
    const triPoints =
      cathodeSide === 'right'
        ? `${cx - 10},${cy - 8} ${cx - 10},${cy + 8} ${cx + 8},${cy}`
        : `${cx + 10},${cy - 8} ${cx + 10},${cy + 8} ${cx - 8},${cy}`;
    const barX = cathodeSide === 'right' ? cx + 9 : cx - 10;

    const halo = el('rect', {
      x: x0 - 4,
      y: y0 - 4,
      width: 92,
      height: 40,
      rx: 8,
      fill: 'none',
      stroke: '#56e0c8',
      'stroke-width': 2.5,
      opacity: 0,
      filter: 'url(#cyan-glow)',
    });
    const body = el('rect', {
      x: x0,
      y: y0,
      width: 84,
      height: 32,
      rx: 6,
      fill: 'url(#diode-glass-h)',
      stroke: '#693c14',
      'stroke-width': 1.6,
      filter: 'url(#soft-shadow)',
    });
    const symbolTri = el('polygon', { points: triPoints, fill: '#f2dec2', opacity: 0.85 });
    const symbolBar = el('line', { x1: barX, y1: cy - 8, x2: barX, y2: cy + 8, stroke: '#f2dec2', 'stroke-width': 2.4 });
    const badge = el('text', {
      x: cx,
      y: cy - 25,
      'text-anchor': 'middle',
      class: 'bp-mono',
      'font-size': 11.5,
      'font-weight': 700,
      fill: '#9db8aa',
    }, [`${id}  IDLE`]);

    this.refs[`diode_${id}_halo`] = halo;
    this.refs[`diode_${id}_body`] = body;
    this.refs[`diode_${id}_tri`] = symbolTri;
    this.refs[`diode_${id}_bar`] = symbolBar;
    this.refs[`diode_${id}_badge`] = badge;
    const band = el('rect', { x: bandX, y: y0 + 1, width: 14, height: 30, rx: 2, fill: '#12151a' });
    this.refs[`diode_${id}_band`] = band;

    return this._wrapComponent(id, [
      el('rect', { x: cx - 76, y: cy - 42, width: 152, height: 80, rx: 10, class: 'comp-focus-ring' }),
      el('line', { x1: cx - 70, y1: cy, x2: x0, y2: cy, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      el('line', { x1: x0 + 84, y1: cy, x2: cx + 70, y2: cy, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      halo,
      body,
      // Black cathode band characteristic of 1N4148
      band,
      symbolTri,
      symbolBar,
      badge,
      el('text', { x: cx, y: cy + 31, 'text-anchor': 'middle', class: 'comp-spec' }, ['1N4148']),
      el('rect', { x: cx - 76, y: cy - 42, width: 152, height: 80, class: 'comp-hit' }),
    ]);
  }

  _buildVerticalDiode(id, cx, cy, cathodeSide) {
    const x0 = cx - 16;
    const y0 = cy - 35;
    const bandY = cathodeSide === 'top' ? y0 + 5 : y0 + 52;
    const triPoints =
      cathodeSide === 'top'
        ? `${cx - 8},${cy + 10} ${cx + 8},${cy + 10} ${cx},${cy - 8}`
        : `${cx - 8},${cy - 10} ${cx + 8},${cy - 10} ${cx},${cy + 8}`;
    const barY = cathodeSide === 'top' ? cy - 9 : cy + 9;

    const halo = el('rect', {
      x: x0 - 4,
      y: y0 - 4,
      width: 40,
      height: 78,
      rx: 8,
      fill: 'none',
      stroke: '#56e0c8',
      'stroke-width': 2.5,
      opacity: 0,
      filter: 'url(#cyan-glow)',
    });
    const body = el('rect', {
      x: x0,
      y: y0,
      width: 32,
      height: 70,
      rx: 6,
      fill: 'url(#diode-glass-v)',
      stroke: '#693c14',
      'stroke-width': 1.6,
      filter: 'url(#soft-shadow)',
    });
    const symbolTri = el('polygon', { points: triPoints, fill: '#f2dec2', opacity: 0.85 });
    const symbolBar = el('line', { x1: cx - 8, y1: barY, x2: cx + 8, y2: barY, stroke: '#f2dec2', 'stroke-width': 2.4 });
    const badge = el('text', {
      x: cx + 28,
      y: cy - 3,
      class: 'bp-mono',
      'font-size': 12,
      'font-weight': 700,
      fill: '#9db8aa',
    }, [`${id}  IDLE`]);

    this.refs[`diode_${id}_halo`] = halo;
    this.refs[`diode_${id}_body`] = body;
    this.refs[`diode_${id}_tri`] = symbolTri;
    this.refs[`diode_${id}_bar`] = symbolBar;
    this.refs[`diode_${id}_badge`] = badge;

    return this._wrapComponent(id, [
      el('rect', { x: cx - 32, y: cy - 52, width: 158, height: 104, rx: 10, class: 'comp-focus-ring' }),
      el('line', { x1: cx, y1: cy - 45, x2: cx, y2: y0, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      el('line', { x1: cx, y1: y0 + 70, x2: cx, y2: cy + 45, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      halo,
      body,
      el('rect', { x: x0 + 1, y: bandY, width: 30, height: 13, rx: 2, fill: '#12151a' }),
      symbolTri,
      symbolBar,
      badge,
      el('text', { x: cx + 28, y: cy + 15, class: 'comp-spec' }, ['1N4148']),
      el('rect', { x: cx - 32, y: cy - 52, width: 158, height: 104, class: 'comp-hit' }),
    ]);
  }

  _buildDimensionBrackets() {
    const g = el('g', { id: 'diff-dimensions', class: 'trace-branch', 'data-branch': 'output' });
    this.refs.traceBranches.output = g;

    // Inner positive span (165 -> 415 at x=1610)
    g.appendChild(el('line', { x1: 1585, y1: 165, x2: 1630, y2: 165, stroke: '#ffb454', 'stroke-width': 1.2, opacity: 0.75 }));
    g.appendChild(el('line', { x1: 1610, y1: 165, x2: 1610, y2: 415, stroke: '#ffb454', 'stroke-width': 1.6 }));
    g.appendChild(el('rect', { x: 1542, y: 274, width: 136, height: 34, rx: 5, fill: '#05112b', stroke: '#d99036', 'stroke-width': 1.2 }));
    const posSpanText = el('text', { x: 1610, y: 296, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, 'font-weight': 700, fill: '#ffb454' }, [
      'C2: +0.00 V',
    ]);
    this.refs.dimPosSpan = posSpanText;
    g.appendChild(posSpanText);

    // Inner negative span (415 -> 595 at x=1610)
    g.appendChild(el('line', { x1: 1585, y1: 595, x2: 1630, y2: 595, stroke: '#818cf8', 'stroke-width': 1.2, opacity: 0.75 }));
    g.appendChild(el('line', { x1: 1610, y1: 415, x2: 1610, y2: 595, stroke: '#818cf8', 'stroke-width': 1.6 }));
    g.appendChild(el('rect', { x: 1542, y: 488, width: 136, height: 34, rx: 5, fill: '#05112b', stroke: '#6366f1', 'stroke-width': 1.2 }));
    const negSpanText = el('text', { x: 1610, y: 510, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, 'font-weight': 700, fill: '#a5b4fc' }, [
      'C3: 0.00 V',
    ]);
    this.refs.dimNegSpan = negSpanText;
    g.appendChild(negSpanText);

    // Outer Differential Span (165 -> 595 at x=1745)
    g.appendChild(el('line', { x1: 1635, y1: 165, x2: 1765, y2: 165, stroke: '#08b2f5', 'stroke-width': 1.2, opacity: 0.65 }));
    g.appendChild(el('line', { x1: 1635, y1: 595, x2: 1765, y2: 595, stroke: '#08b2f5', 'stroke-width': 1.2, opacity: 0.65 }));
    g.appendChild(el('line', { x1: 1745, y1: 165, x2: 1745, y2: 595, stroke: '#08b2f5', 'stroke-width': 2.2 }));
    g.appendChild(el('polygon', { points: '1745,165 1740,178 1750,178', fill: '#08b2f5' }));
    g.appendChild(el('polygon', { points: '1745,595 1740,582 1750,582', fill: '#08b2f5' }));

    g.appendChild(el('rect', { x: 1682, y: 350, width: 148, height: 62, rx: 6, fill: '#05112b', stroke: '#00aeef', 'stroke-width': 1.6, filter: 'url(#soft-shadow)' }));
    this.refs.dimVoutTitle = el('text', { x: 1756, y: 372, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 11, fill: '#7dd3fc' }, ['DIFFERENTIAL VOUT']);
    g.appendChild(this.refs.dimVoutTitle);
    const diffSpanText = el('text', { x: 1756, y: 398, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 17, 'font-weight': 700, fill: '#ffffff' }, [
      '0.00 V',
    ]);
    this.refs.dimDiffSpan = diffSpanText;
    g.appendChild(diffSpanText);

    return g;
  }

  _buildWorldCallouts() {
    const g = el('g', { id: 'world-callouts' });
    this.refs.callouts = {};

    const specs = [
      { id: 'vs-ref', x: 64, y: 152, lx: 195, ly: 244, title: 'XFG1 SOURCE', sub: 'Drives node A vs COM (GND)', accent: '#ffd166' },
      { id: 'gnd-datum', x: 1120, y: 385, lx: 1120, ly: 415, title: '0.00 V DATUM', sub: 'Separates +2Vp & -1Vp stages', accent: '#e0bc6a', noBox: true },
      { id: 'd1-clamp', x: 874, y: 328, lx: 737, ly: 350, title: 'D1 CLAMPS NODE B', sub: 'Holds B ≥ -0.7 V; charges C1', accent: '#56e0c8' },
      { id: 'c1-charge', x: 443, y: 144, lx: 555, ly: 227, title: 'C1 STORES Vp−Vf', sub: 'No current crosses dielectric', accent: '#56e0c8' },
      { id: 'd3-rect', x: 468, y: 472, lx: 580, ly: 560, title: 'D3 NEGATIVE RECTIFIER', sub: 'Pulls OUT− to −(Vp−Vf)', accent: '#b48cff' },
      { id: 'd2-block', x: 788, y: 214, lx: 880, ly: 182, title: 'D2 REVERSE-BIASED', sub: 'Isolates C2 during neg cycle', accent: '#e6a94c' },
      { id: 'n1-boost', x: 455, y: 144, lx: 716, ly: 280, title: 'V(B) = V(A) + VC1', sub: 'Swings up to ~2Vp − Vf', accent: '#56e0c8' },
      { id: 'd2-pump', x: 788, y: 214, lx: 880, ly: 182, title: 'D2 PUMPS CHARGE', sub: 'Transfers packet from C1 -> C2', accent: '#56e0c8' },
      { id: 'd1-block', x: 874, y: 328, lx: 737, ly: 350, title: 'D1 BLOCKS', sub: 'Withstands reverse V(B)', accent: '#e6a94c' },
      { id: 'c2-reservoir', x: 1196, y: 184, lx: 1154, ly: 242, title: 'C2 RESERVOIR', sub: 'Steps up to +(2Vp − 2Vf)', accent: '#ffb454' },
      { id: 'c3-reservoir', x: 1196, y: 534, lx: 1154, ly: 520, title: 'C3 RESERVOIR', sub: 'Holds −(Vp − Vf) below COM', accent: '#b48cff' },
      { id: 'diff-formula', x: 1595, y: 92, lx: 1745, ly: 350, title: 'VOUT = V(C2) + V(C3)', sub: 'Sum ≈ 3(Vp − Vf) across R1', accent: '#c2ffd6' },
    ];

    for (const s of specs) {
      if (s.noBox) {
        this.refs.callouts[s.id] = el('g', { class: 'callout-group', opacity: 0, visibility: 'hidden' });
        g.appendChild(this.refs.callouts[s.id]);
        continue;
      }
      const cg = el('g', { class: 'callout-group', opacity: 0, visibility: 'hidden' }, [
        el('line', {
          x1: s.x + 110,
          y1: s.y + 24,
          x2: s.lx,
          y2: s.ly,
          stroke: s.accent,
          'stroke-width': 1.2,
          'stroke-dasharray': '4 3',
          opacity: 0.75,
        }),
        el('circle', { cx: s.lx, cy: s.ly, r: 3, fill: s.accent }),
        el('rect', {
          x: s.x,
          y: s.y,
          width: 224,
          height: 46,
          rx: 6,
          fill: 'rgba(13, 21, 24, 0.94)',
          stroke: s.accent,
          'stroke-width': 1.2,
          filter: 'url(#soft-shadow)',
        }),
        el('text', { x: s.x + 10, y: s.y + 18, class: 'bp-mono', 'font-size': 11, 'font-weight': 700, fill: s.accent }, [s.title]),
        el('text', { x: s.x + 10, y: s.y + 35, class: 'bp-label', 'font-size': 10.8, fill: '#dce8e4', 'letter-spacing': '0.02em' }, [s.sub]),
      ]);
      this.refs.callouts[s.id] = cg;
      g.appendChild(cg);
    }

    return g;
  }

  _buildLabConsole() {
    // Left Benchtop Panel (x: 28..670, y: 652..1054) — Canva White/Navy Card + Cyan Callout Bar
    const g = el('g', { id: 'lab-console-panel' });
    this.refs.labConsole = g;
    g.appendChild(
      el('rect', {
        x: 28,
        y: 652,
        width: 642,
        height: 402,
        rx: 12,
        fill: '#ffffff',
        stroke: '#0b2252',
        'stroke-width': 1.8,
        filter: 'url(#soft-shadow)',
      }),
    );

    const miniCard = (x, title) => {
      g.appendChild(el('rect', { x, y: 666, width: 196, height: 108, rx: 7, fill: '#f3f7fc', stroke: '#bfd3ea', 'stroke-width': 1.1 }));
      g.appendChild(el('text', { x: x + 10, y: 684, class: 'bp-mono', 'font-size': 10, 'font-weight': 700, fill: '#355382', 'letter-spacing': '0.08em' }, [title]));
    };

    miniCard(42, 'XFG1 & PHASE');
    miniCard(250, '1N4148 DIODES');
    miniCard(458, '100 µF CAPACITORS');

    // Card 1: XFG1 & Half-cycle
    this.refs.telPhasePill = el('rect', { x: 52, y: 694, width: 122, height: 21, rx: 4, fill: '#061433' });
    this.refs.telPhaseText = el('text', { x: 113, y: 709, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#e0f2fe' }, [
      'STANDBY',
    ]);
    this.refs.telVs = el('text', { x: 52, y: 737, class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#b45309' }, ['Vs: 0.00 V']);
    this.refs.telCycle = el('text', { x: 52, y: 758, class: 'bp-mono', 'font-size': 10.5, fill: '#334e73' }, ['Cyc 0.00 | B: 0.00V']);
    g.appendChild(this.refs.telPhasePill);
    g.appendChild(this.refs.telPhaseText);
    g.appendChild(this.refs.telVs);
    g.appendChild(this.refs.telCycle);

    // Card 2: Diode states
    this.refs.telD1 = el('text', { x: 260, y: 709, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#334e73' }, ['D1: IDLE']);
    this.refs.telD2 = el('text', { x: 260, y: 734, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#334e73' }, ['D2: IDLE']);
    this.refs.telD3 = el('text', { x: 260, y: 759, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#334e73' }, ['D3: IDLE']);
    g.appendChild(this.refs.telD1);
    g.appendChild(this.refs.telD2);
    g.appendChild(this.refs.telD3);

    // Card 3: Capacitor voltages
    this.refs.telC1 = el('text', { x: 468, y: 709, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#0284c7' }, ['C1: 0.00 V']);
    this.refs.telC2 = el('text', { x: 468, y: 734, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#c2410c' }, ['C2: +0.00 V']);
    this.refs.telC3 = el('text', { x: 468, y: 759, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#4f46e5' }, ['C3: 0.00 V']);
    g.appendChild(this.refs.telC1);
    g.appendChild(this.refs.telC2);
    g.appendChild(this.refs.telC3);

    // Lower Documentary Procedure Plate (Canva cream/white with chamfered cyan header strip)
    g.appendChild(el('rect', { x: 42, y: 786, width: 614, height: 254, rx: 8, fill: '#faf3e6', stroke: '#bfd3ea', 'stroke-width': 1.2 }));
    g.appendChild(el('path', { d: 'M 42 794 Q 42 786 50 786 L 648 786 Q 656 786 656 794 L 638 830 L 42 830 Z', fill: '#00aeef' }));
    this.refs.actBadge = el('rect', { x: 54, y: 795, width: 82, height: 24, rx: 4, fill: '#061433' });
    this.refs.actBadgeText = el('text', { x: 95, y: 812, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#ffffff' }, [
      'ACT 01',
    ]);
    this.refs.actTitleText = el('text', { x: 148, y: 813, class: 'bp-title', 'font-size': 17, fill: '#040b1d' }, ['Tripler Voltage Multiplier']);
    this.refs.actCaptionText = el('text', { x: 56, y: 856, class: 'bp-label', 'font-size': 14.2, fill: '#0b2252', 'letter-spacing': '0.01em' });

    g.appendChild(this.refs.actBadge);
    g.appendChild(this.refs.actBadgeText);
    g.appendChild(this.refs.actTitleText);
    g.appendChild(this.refs.actCaptionText);

    g.appendChild(el('line', { x1: 56, y1: 998, x2: 642, y2: 998, stroke: '#cbd5e1', 'stroke-width': 1.1 }));
    this.refs.consoleFooter = el('text', { x: 56, y: 1022, class: 'bp-mono', 'font-size': 10.8, 'font-weight': 700, fill: '#355382' }, [
      'TRIPLER VOLTAGE MULTIPLIER  //  1N4148  //  100 µF  //  R1: 100 kΩ',
    ]);
    g.appendChild(this.refs.consoleFooter);

    return g;
  }

  _buildMultimeter() {
    // Center Benchtop Instrument (x: 686..1016, y: 652..1054): Canva Navy & Cyan Digital Multimeter
    const g = el('g', { id: 'bench-dmm' });

    // Electric-cyan protective bumper
    g.appendChild(
      el('rect', {
        x: 686,
        y: 652,
        width: 330,
        height: 402,
        rx: 18,
        fill: 'url(#dmm-holster)',
        stroke: '#38bdf8',
        'stroke-width': 1.5,
        filter: 'url(#soft-shadow)',
      }),
    );

    // Deep-navy inner meter housing
    g.appendChild(
      el('rect', {
        x: 698,
        y: 664,
        width: 306,
        height: 378,
        rx: 12,
        fill: '#061433',
        stroke: '#020817',
        'stroke-width': 1.5,
      }),
    );

    // High-contrast ice-blue LCD
    g.appendChild(
      el('rect', {
        x: 712,
        y: 676,
        width: 278,
        height: 220,
        rx: 6,
        fill: 'url(#dmm-lcd)',
        stroke: '#00aeef',
        'stroke-width': 2,
      }),
    );

    g.appendChild(el('text', { x: 722, y: 693, class: 'bp-mono', 'font-size': 10, 'font-weight': 700, fill: '#0b2252' }, ['TRUE RMS  DC VOLTS']));
    g.appendChild(el('text', { x: 980, y: 693, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 10, 'font-weight': 700, fill: '#0077b6' }, ['AUTO']));

    this.refs.dmmPrimary = el('text', {
      x: 978,
      y: 734,
      'text-anchor': 'end',
      class: 'bp-mono',
      'font-size': 32,
      'font-weight': 700,
      fill: '#040b1d',
    }, ['0.00 V']);
    g.appendChild(el('text', { x: 722, y: 730, class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#0b2252' }, ['VOUT']));
    g.appendChild(this.refs.dmmPrimary);
    g.appendChild(el('line', { x1: 720, y1: 744, x2: 982, y2: 744, stroke: 'rgba(6, 20, 51, 0.25)', 'stroke-width': 1 }));

    // Member-specific Multisim/Bench rows live in their own group so Segment C can hide them.
    this.refs.dmmCompare = el('g');
    g.appendChild(this.refs.dmmCompare);

    const addDmmRow = (idx, label, parent = g) => {
      const ry = 763 + idx * 19;
      parent.appendChild(el('text', { x: 722, y: ry, class: 'bp-mono', 'font-size': 11, fill: '#1e3a6d' }, [label]));
      const val = el('text', { x: 980, y: ry, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 11, 'font-weight': 700, fill: '#040b1d' }, ['—']);
      parent.appendChild(val);
      return val;
    };

    this.refs.dmmOutPos = addDmmRow(0, 'OUT+ / OUT−');
    this.refs.dmmRipple = addDmmRow(1, 'Ripple p-p');
    this.refs.dmmIdeal = addDmmRow(2, 'Ideal 3·Vp');
    this.refs.dmmModel = addDmmRow(3, 'Model 3(Vp−Vf)');
    this.refs.dmmMultisim = addDmmRow(4, 'Multisim Vout', this.refs.dmmCompare);
    this.refs.dmmBench = addDmmRow(5, 'Bench DMM Vout', this.refs.dmmCompare);
    this.refs.dmmGain = addDmmRow(6, 'Effective Gain');

    // Tactile Rotary Function Selector Knob + Probe Jacks
    g.appendChild(el('circle', { cx: 851, cy: 954, r: 34, fill: '#040b1d', stroke: '#1e3f7a', 'stroke-width': 2 }));
    g.appendChild(el('circle', { cx: 851, cy: 954, r: 24, fill: '#0c214a', stroke: '#00aeef', 'stroke-width': 1.4 }));
    g.appendChild(el('rect', { x: 847, y: 924, width: 8, height: 32, rx: 3, fill: '#ffffff' }));
    g.appendChild(el('text', { x: 851, y: 913, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#38bdf8' }, ['V⎓']));

    // Red VΩ & Black COM jacks
    g.appendChild(el('circle', { cx: 760, cy: 998, r: 15, fill: '#dc2626', stroke: '#fca5a5', 'stroke-width': 1.8 }));
    g.appendChild(el('circle', { cx: 760, cy: 998, r: 6, fill: '#040b1d' }));
    g.appendChild(el('text', { x: 760, y: 1028, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10, fill: '#cbd5e1' }, ['V Ω mA']));

    g.appendChild(el('circle', { cx: 942, cy: 998, r: 15, fill: '#0b162c', stroke: '#64748b', 'stroke-width': 1.8 }));
    g.appendChild(el('circle', { cx: 942, cy: 998, r: 6, fill: '#020612' }));
    g.appendChild(el('text', { x: 942, y: 1028, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10, fill: '#cbd5e1' }, ['COM']));

    return g;
  }

  _buildIntroOverlay() {
    // Echoes Canva Slide 1: Deep Tech Navy card, 6 cyan dots, bold white + electric cyan title
    const g = el('g', { id: 'intro-overlay', opacity: 0, 'pointer-events': 'none' });
    g.appendChild(
      el('path', {
        d: 'M 370 190 L 1518 190 L 1550 222 L 1550 426 L 402 426 L 370 394 Z',
        fill: 'rgba(4, 11, 29, 0.95)',
        stroke: '#00aeef',
        'stroke-width': 1.8,
        filter: 'url(#soft-shadow)',
      }),
    );
    for (let i = 0; i < 6; i += 1) {
      g.appendChild(el('circle', { cx: 915 + i * 18, cy: 226, r: 3.8, fill: '#00aeef' }));
    }
    g.appendChild(
      el('text', { x: 960, y: 282, 'text-anchor': 'middle', class: 'bp-title', 'font-size': 42, fill: '#ffffff', 'letter-spacing': '0.06em' }, [
        'TRIPLER VOLTAGE',
      ]),
    );
    g.appendChild(
      el('text', { x: 960, y: 332, 'text-anchor': 'middle', class: 'bp-title', 'font-size': 42, fill: '#00aeef', 'letter-spacing': '0.06em' }, [
        'MULTIPLIER',
      ]),
    );
    g.appendChild(
      el('text', { x: 960, y: 374, 'text-anchor': 'middle', class: 'bp-label', 'font-size': 15.5, fill: '#cbd5e1', 'letter-spacing': '0.04em' }, [
        'Understanding Circuits, Components, and Everyday Technology  ·  3-Diode 3-Capacitor Topology',
      ]),
    );
    g.appendChild(
      el('text', { x: 960, y: 404, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, fill: '#38bdf8' }, [
        'VOUT = OUT+ − OUT− = V(C2) + V(C3) ≈ 3(Vp − Vf)',
      ]),
    );
    this.refs.introOverlay = g;
    return g;
  }

  _buildConclusionOverlay() {
    const g = el('g', { id: 'conclusion-overlay', opacity: 0, 'pointer-events': 'none' });
    g.appendChild(el('rect', { x: 56, y: 74, width: 410, height: 152, rx: 10, fill: 'rgba(6, 20, 51, 0.95)', stroke: '#00aeef', 'stroke-width': 1.6 }));
    g.appendChild(el('text', { x: 76, y: 102, class: 'bp-mono', 'font-size': 11.5, fill: '#08b2f5', 'letter-spacing': '0.12em' }, [
      'LAB BENCH SUMMARY (GROUP 4)',
    ]));
    this.refs.concLine1 = el('text', { x: 76, y: 132, class: 'bp-mono', 'font-size': 13.5, fill: '#ffb454' }, ['OUT+ (C2):  +8.60 V']);
    this.refs.concLine2 = el('text', { x: 76, y: 157, class: 'bp-mono', 'font-size': 13.5, fill: '#a5b4fc' }, ['OUT− (C3):  −4.30 V']);
    this.refs.concLine3 = el('text', { x: 76, y: 184, class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#ffffff' }, ['Bench VOUT: 12.90 V']);
    g.appendChild(this.refs.concLine1);
    g.appendChild(this.refs.concLine2);
    g.appendChild(this.refs.concLine3);
    g.appendChild(el('text', { x: 76, y: 210, class: 'bp-label', 'font-size': 11.5, fill: '#94a3b8' }, [
      'Use Interactive Lab mode to probe & compare Multisim/Bench.',
    ]));

    this.refs.conclusionOverlay = g;
    return g;
  }

  // generic = true (Segment C) enters pure-circuit mode: zero instruments/HUD, crisp physical look, active-loop dimming.
  update(simState, storyboardFrame, dtRealSeconds, isLabMode, benchComparison = {}, generic = false) {
    const {
      powerOn,
      revealProgress,
      introOverlayOpacity,
      conclusionOverlayOpacity,
      spotlight,
      callouts,
      act,
      pureCircuit = generic,
      activeComponents = null,
      prevActiveComponents = null,
      activeBranches = null,
      prevActiveBranches = null,
      dimProgress = 1,
      pulseComponents = null,
      pulseStrength = 0,
      pip = null,
      faultTag = null,
    } = storyboardFrame;

    // Floating PiP instruments: 250 ms fade + 24 px slide-up driven by the timeline (deterministic in export).
    const scopeEl = this.refs.scopeContainer;
    if (pureCircuit) {
      const sLvl = pip?.scope ?? 0;
      scopeEl.setAttribute('visibility', sLvl > 0.01 ? 'visible' : 'hidden');
      scopeEl.setAttribute('opacity', sLvl.toFixed(3));
      scopeEl.setAttribute(
        'transform',
        `translate(1079 ${(674 + (1 - sLvl) * 24).toFixed(1)}) scale(0.95) translate(-1032 -652)`,
      );
    } else {
      scopeEl.setAttribute('visibility', 'visible');
      scopeEl.setAttribute('opacity', '1');
      scopeEl.removeAttribute('transform');
    }

    const dLvl = pureCircuit ? (pip?.dmm ?? 0) : 0;
    this.refs.pipDmm.setAttribute('visibility', dLvl > 0.01 ? 'visible' : 'hidden');
    this.refs.pipDmm.setAttribute('opacity', dLvl.toFixed(3));
    this.refs.pipDmm.setAttribute('transform', `translate(0 ${((1 - dLvl) * 24).toFixed(1)})`);

    // Troubleshooting tag + physically flipped D2 symbol when the solver runs with D2 reversed.
    this.refs.faultTag.setAttribute('visibility', faultTag ? 'visible' : 'hidden');
    if (faultTag) {
      this.refs.faultTag.setAttribute('opacity', faultTag.opacity.toFixed(3));
      this.refs.faultTagRect.setAttribute('fill', faultTag.tone === 'fixed' ? '#16a34a' : '#dc2626');
      this.refs.faultTagText.textContent = faultTag.text;
    }
    const d2Flip = simState.faultMode === 'reversed-d2' ? 'rotate(180 880 165)' : null;
    for (const part of ['tri', 'bar', 'band']) {
      const node = this.refs[`diode_D2_${part}`];
      if (d2Flip) node.setAttribute('transform', d2Flip);
      else node.removeAttribute('transform');
    }

    if (isLabMode) {
      this.refs.headerStatus.textContent = `INTERACTIVE LAB  //  Vp = ${simState.vp.toFixed(1)} V  |  f = ${simState.freq} Hz  |  R1 = ${formatResistance(simState.rLoad)}`;
      this.refs.headerStatus.setAttribute('fill', '#08b2f5');
    } else if (!powerOn) {
      this.refs.headerStatus.textContent = 'STANDBY // XFG1 OUTPUT OFF';
      this.refs.headerStatus.setAttribute('fill', '#8db4e2');
    } else {
      this.refs.headerStatus.textContent = `LIVE SIM // CYCLE ${simState.cycle.toFixed(2)}  (${simState.freq} Hz)`;
      this.refs.headerStatus.setAttribute('fill', '#08b2f5');
    }

    // Pure-circuit layout toggles (Segment C removes all instruments, HUD, zones & glow filters)
    const hideChrome = pureCircuit ? 'hidden' : 'visible';
    this.refs.benchFrame.setAttribute('visibility', hideChrome);
    this.refs.hud.setAttribute('visibility', hideChrome);
    this.refs.sectionZones.setAttribute('visibility', hideChrome);
    this.refs.boardFooter.setAttribute('visibility', hideChrome);
    this.refs.worldCallouts.setAttribute('visibility', hideChrome);
    if (pureCircuit) {
      this.refs.worldClip.removeAttribute('clip-path');
    } else {
      this.refs.worldClip.setAttribute('clip-path', 'url(#schematic-clip)');
    }

    // Minimal clean engineering silkscreen labels in pure-circuit mode
    this.refs.xfgHeader.textContent = pureCircuit ? 'AC Source' : 'XFG1  FUNC GEN';
    this.refs.nodeA.textContent = pureCircuit ? 'A' : 'TP-A (VAC)';
    this.refs.nodeB.textContent = pureCircuit ? 'B' : 'TP-B';
    this.refs.nodeGnd.textContent = pureCircuit ? 'GND' : 'COM / GND (0.00 V)';
    this.refs.outPosLabel.textContent = pureCircuit ? 'OUT+' : 'OUT+ POST';
    this.refs.outNegLabel.textContent = pureCircuit ? 'OUT−' : 'OUT− POST';
    this.refs.dimVoutTitle.textContent = pureCircuit ? 'Vout' : 'DIFFERENTIAL VOUT';

    this.refs.world.setAttribute('opacity', pureCircuit ? '1' : (1 - 0.72 * introOverlayOpacity).toFixed(3));
    this.refs.traceGroup.setAttribute('opacity', pureCircuit ? '1' : (0.38 + 0.62 * revealProgress).toFixed(3));
    this.refs.introOverlay.setAttribute('opacity', pureCircuit ? '0' : introOverlayOpacity.toFixed(3));
    this.refs.conclusionOverlay.setAttribute('opacity', isLabMode || pureCircuit ? '0' : conclusionOverlayOpacity.toFixed(3));

    const blendActiveOpacity = (prevSet, nextSet, id) => {
      const a0 = !prevSet || prevSet.has(id) ? 1 : 0.28;
      const a1 = !nextSet || nextSet.has(id) ? 1 : 0.28;
      return a0 + (a1 - a0) * dimProgress;
    };

    const hasSpotlight = !isLabMode && !pureCircuit && spotlight.size > 0;
    for (const [id, group] of Object.entries(this.refs.componentGroups)) {
      if (pureCircuit) {
        group.classList.remove('is-dimmed', 'is-spotlight');
        group.setAttribute('opacity', blendActiveOpacity(prevActiveComponents, activeComponents, id).toFixed(3));
        const ring = this.refs.focusRings?.[id];
        if (ring) {
          const pulsing = pulseComponents && pulseComponents.has(id) && pulseStrength > 0.02;
          ring.style.opacity = pulsing ? (0.8 * pulseStrength).toFixed(3) : '';
        }
      } else {
        group.removeAttribute('opacity');
        const ring = this.refs.focusRings?.[id];
        if (ring) ring.style.opacity = '';
        const lit = spotlight.has(id);
        group.classList.toggle('is-dimmed', hasSpotlight && !lit);
        group.classList.toggle('is-spotlight', hasSpotlight && lit);
      }
    }

    for (const [key, bg] of Object.entries(this.refs.traceBranches)) {
      if (pureCircuit) {
        bg.setAttribute('opacity', blendActiveOpacity(prevActiveBranches, activeBranches, key).toFixed(3));
      } else {
        bg.removeAttribute('opacity');
      }
    }

    for (const [id, cg] of Object.entries(this.refs.callouts)) {
      const show = !isLabMode && !pureCircuit && callouts.has(id);
      cg.setAttribute('opacity', show ? '1' : '0');
      cg.setAttribute('visibility', show ? 'visible' : 'hidden');
    }

    // XFG1 / AC Source LCD
    const vp = simState.vp;
    const normVs = vp > 0 ? simState.vSource / vp : 0;
    const ampPx = 18 * normVs;
    this.refs.vsSineWave.setAttribute(
      'd',
      `M 122 332 Q 146 ${(332 - ampPx).toFixed(1)} 170 332 T 218 332`,
    );
    this.refs.vsVoltageBadge.textContent = formatVolts(simState.vSource, true);
    this.refs.vsFreqSpec.textContent = `Vp = ${vp.toFixed(1)} V · ${simState.freq} Hz`;
    if (simState.halfCycle === 'positive') {
      this.refs.vsSignTop.setAttribute('fill', '#ffd166');
      this.refs.vsSignBot.setAttribute('fill', '#6f8290');
    } else if (simState.halfCycle === 'negative') {
      this.refs.vsSignTop.setAttribute('fill', '#6f8290');
      this.refs.vsSignBot.setAttribute('fill', '#b48cff');
    } else {
      this.refs.vsSignTop.setAttribute('fill', '#9db4c4');
      this.refs.vsSignBot.setAttribute('fill', '#9db4c4');
    }

    // 1N4148 Diodes (remove neon blur filter in pure-circuit mode for crisp physical zoom)
    const updateDiode = (id, state, current, vd, accent) => {
      const halo = this.refs[`diode_${id}_halo`];
      const body = this.refs[`diode_${id}_body`];
      const tri = this.refs[`diode_${id}_tri`];
      const bar = this.refs[`diode_${id}_bar`];
      const badge = this.refs[`diode_${id}_badge`];

      if (pureCircuit) {
        halo.removeAttribute('filter');
        halo.setAttribute('stroke-width', '2');
      } else {
        halo.setAttribute('filter', 'url(#cyan-glow)');
        halo.setAttribute('stroke-width', '2.5');
      }

      if (state === 'conducting') {
        halo.setAttribute('opacity', pureCircuit ? '0.88' : '0.95');
        halo.setAttribute('stroke', accent);
        body.setAttribute('stroke', accent);
        tri.setAttribute('fill', '#ffffff');
        bar.setAttribute('stroke', '#ffffff');
        badge.setAttribute('fill', accent);
        badge.textContent = pureCircuit ? `${id} ON` : `${id}  ON (${formatCurrent(current)})`;
      } else if (state === 'blocking') {
        halo.setAttribute('opacity', '0');
        body.setAttribute('stroke', '#8c5332');
        tri.setAttribute('fill', '#d9bf9e');
        bar.setAttribute('stroke', '#d9bf9e');
        badge.setAttribute('fill', '#e6a94c');
        badge.textContent = pureCircuit ? `${id} OFF` : `${id}  BLK (${vd.toFixed(1)}V)`;
      } else {
        halo.setAttribute('opacity', '0');
        body.setAttribute('stroke', '#693c14');
        tri.setAttribute('fill', '#e8d4b7');
        bar.setAttribute('stroke', '#e8d4b7');
        badge.setAttribute('fill', '#9db8aa');
        badge.textContent = pureCircuit ? id : `${id}  IDLE`;
      }
    };

    updateDiode('D1', simState.diodes.D1, simState.iD1, simState.vd1, '#08b2f5');
    updateDiode('D2', simState.diodes.D2, simState.iD2, simState.vd2, '#08b2f5');
    updateDiode('D3', simState.diodes.D3, simState.iD3, simState.vd3, '#818cf8');

    // Capacitors + Charge Symbols
    const chargeGlyphs = (frac, sym) => {
      const count = Math.round(Math.max(0, Math.min(1, frac)) * 4);
      return sym.repeat(count);
    };

    const c1Frac = Math.max(0, Math.min(1, simState.vC1 / Math.max(1, vp)));
    this.refs.cap_C1_bar.setAttribute('width', (100 * c1Frac).toFixed(1));
    this.refs.cap_C1_volt.textContent = formatVolts(simState.vC1);
    this.refs.cap_C1_state.textContent = pureCircuit ? 'C1' : `C1 // ${simState.capacitors.C1.toUpperCase()}`;
    this.refs.cap_C1_posq.textContent = chargeGlyphs(c1Frac, '+');
    this.refs.cap_C1_negq.textContent = chargeGlyphs(c1Frac, '−');

    const c2Frac = Math.max(0, Math.min(1, simState.vC2 / Math.max(1, 2 * vp)));
    const c2Meta = this.refs.cap_C2_bar_meta;
    const c2H = c2Meta.maxH * c2Frac;
    this.refs.cap_C2_bar.setAttribute('y', (c2Meta.yTop + (c2Meta.maxH - c2H)).toFixed(1));
    this.refs.cap_C2_bar.setAttribute('height', c2H.toFixed(1));
    this.refs.cap_C2_volt.textContent = formatVolts(simState.vC2, true);
    this.refs.cap_C2_state.textContent = pureCircuit
      ? simState.capacitors.C2 === 'charging' ? 'CHARGING' : ''
      : simState.capacitors.C2.toUpperCase();
    this.refs.cap_C2_posq.textContent = chargeGlyphs(c2Frac, '+');
    this.refs.cap_C2_negq.textContent = chargeGlyphs(c2Frac, '−');

    const c3Frac = Math.max(0, Math.min(1, simState.vC3 / Math.max(1, vp)));
    const c3Meta = this.refs.cap_C3_bar_meta;
    const c3H = c3Meta.maxH * c3Frac;
    this.refs.cap_C3_bar.setAttribute('y', c3Meta.yTop.toFixed(1));
    this.refs.cap_C3_bar.setAttribute('height', c3H.toFixed(1));
    this.refs.cap_C3_volt.textContent = formatVolts(simState.vOutNeg, true);
    this.refs.cap_C3_state.textContent = pureCircuit
      ? simState.capacitors.C3 === 'charging' ? 'CHARGING' : ''
      : simState.capacitors.C3.toUpperCase();
    this.refs.cap_C3_posq.textContent = chargeGlyphs(c3Frac, '+');
    this.refs.cap_C3_negq.textContent = chargeGlyphs(c3Frac, '−');

    // Load Resistor R1 + Color Bands
    const bands = RESISTOR_BANDS[simState.rLoad] || RESISTOR_BANDS[100000];
    this.refs.r1Bands.forEach((rect, idx) => rect.setAttribute('fill', bands[idx]));
    if (simState.rLoad >= 500000) {
      this.refs.rlBody.setAttribute('opacity', '0.35');
      this.refs.rlSpec.textContent = '1 MΩ (OPEN)';
    } else {
      this.refs.rlBody.setAttribute('opacity', '1');
      this.refs.rlSpec.textContent = formatResistance(simState.rLoad);
    }
    this.refs.rlCurrent.textContent = pureCircuit ? '' : formatCurrent(simState.iLoad);

    // Output Banana Posts & Dimension Brackets
    this.refs.voutPosBadge.textContent = formatVolts(simState.vOutPos, true);
    this.refs.voutNegBadge.textContent = formatVolts(simState.vOutNeg, true);
    this.refs.dimPosSpan.textContent = `C2: ${formatVolts(simState.vOutPos, true)}`;
    this.refs.dimNegSpan.textContent = `C3: ${formatVolts(simState.vOutNeg, true)}`;
    this.refs.dimDiffSpan.textContent = formatVolts(simState.vOut);

    // Current-Flow Overlays (crisp physical circular dots in pureCircuit mode)
    const flowBranchMap = {
      source: 'source',
      c1: 'pos-pump',
      d1: 'pos-pump',
      d2: 'pos-pump',
      c2: 'pos-out',
      d3: 'neg-branch',
      c3: 'neg-branch',
      rl: 'load',
    };
    const updateFlow = (key, current) => {
      const path = this.refs[`flow_${key}`];
      const mag = Math.abs(current);
      if (mag < 0.00025 || !powerOn) {
        path.setAttribute('opacity', '0');
        return;
      }
      const norm = Math.min(1, mag / 0.05);
      const speed = (65 + 210 * norm) * Math.sign(current);
      this.flowOffsets[key] = (this.flowOffsets[key] - speed * Math.min(dtRealSeconds, 0.05)) % 240;
      const branchOp = pureCircuit
        ? blendActiveOpacity(prevActiveBranches, activeBranches, flowBranchMap[key])
        : 1;
      path.setAttribute('stroke-dasharray', pureCircuit ? '0.1 16' : '10 14');
      path.setAttribute('stroke-dashoffset', this.flowOffsets[key].toFixed(2));
      path.setAttribute('opacity', ((0.35 + 0.65 * norm) * branchOp).toFixed(2));
      path.setAttribute('stroke-width', (pureCircuit ? 5.2 + 1.6 * norm : 2.8 + 1.8 * norm).toFixed(2));
    };

    updateFlow('source', -simState.iSource);
    updateFlow('c1', -simState.iC1);
    updateFlow('d1', simState.iD1);
    updateFlow('d2', simState.iD2);
    updateFlow('c2', simState.iC2);
    updateFlow('d3', simState.iD3);
    updateFlow('c3', simState.iC3);
    updateFlow('rl', simState.iLoad);

    // Lab Console Telemetry (dark-navy text on crisp #F3F7FC card)
    if (!powerOn) {
      this.refs.telPhasePill.setAttribute('fill', '#061433');
      this.refs.telPhaseText.setAttribute('fill', '#cbd5e1');
      this.refs.telPhaseText.textContent = 'XFG1 OFF';
    } else if (simState.halfCycle === 'negative') {
      this.refs.telPhasePill.setAttribute('fill', '#4f46e5');
      this.refs.telPhaseText.setAttribute('fill', '#ffffff');
      this.refs.telPhaseText.textContent = 'NEG HALF';
    } else if (simState.halfCycle === 'positive') {
      this.refs.telPhasePill.setAttribute('fill', '#00aeef');
      this.refs.telPhaseText.setAttribute('fill', '#040b1d');
      this.refs.telPhaseText.textContent = 'POS HALF';
    } else {
      this.refs.telPhasePill.setAttribute('fill', '#1e3a6d');
      this.refs.telPhaseText.setAttribute('fill', '#ffffff');
      this.refs.telPhaseText.textContent = 'ZERO CROSS';
    }

    this.refs.telVs.textContent = `Vs: ${formatVolts(simState.vSource, true)}`;
    this.refs.telCycle.textContent = `Cyc ${simState.cycle.toFixed(2)} | B: ${simState.vN1.toFixed(2)}V`;

    const styleTelDiode = (node, name, state, curr, accent) => {
      if (state === 'conducting') {
        node.setAttribute('fill', accent);
        node.textContent = `${name}: ON (${formatCurrent(curr)})`;
      } else if (state === 'blocking') {
        node.setAttribute('fill', '#b45309');
        node.textContent = `${name}: BLOCKING`;
      } else {
        node.setAttribute('fill', '#475569');
        node.textContent = `${name}: IDLE`;
      }
    };
    styleTelDiode(this.refs.telD1, 'D1', simState.diodes.D1, simState.iD1, '#0284c7');
    styleTelDiode(this.refs.telD2, 'D2', simState.diodes.D2, simState.iD2, '#0284c7');
    styleTelDiode(this.refs.telD3, 'D3', simState.diodes.D3, simState.iD3, '#4f46e5');

    this.refs.telC1.textContent = `C1: ${formatVolts(simState.vC1)}`;
    this.refs.telC2.textContent = `C2: ${formatVolts(simState.vOutPos, true)}`;
    this.refs.telC3.textContent = `C3: ${formatVolts(simState.vOutNeg, true)}`;

    // Handheld Fluke-Style DMM LCD
    this.refs.dmmPrimary.textContent = formatVolts(simState.vOut);
    this.refs.dmmOutPos.textContent = `${simState.vOutPos.toFixed(2)} / ${simState.vOutNeg.toFixed(2)} V`;
    this.refs.dmmRipple.textContent =
      simState.ripplePp === null ? 'settling' : `${(simState.ripplePp * 1000).toFixed(1)} mV`;
    this.refs.dmmIdeal.textContent = `${(3 * vp).toFixed(2)} V`;
    this.refs.dmmModel.textContent = `${(3 * (vp - 0.7)).toFixed(2)} V`;

    const msVal = parseFloat(benchComparison.multisim);
    const bnVal = parseFloat(benchComparison.bench);
    this.refs.dmmMultisim.textContent = Number.isFinite(msVal) ? `${msVal.toFixed(2)} V` : 'enter value';
    this.refs.dmmBench.textContent = Number.isFinite(bnVal) ? `${bnVal.toFixed(2)} V` : 'enter value';
    const gain = vp > 0 ? simState.vOut / vp : 0;
    this.refs.dmmGain.textContent = `${gain.toFixed(2)}× Vp`;

    // PiP DMM card
    this.refs.pipDmmPrimary.textContent = formatVolts(simState.vOut);
    this.refs.pipDmmRails.textContent = `${formatVolts(simState.vOutPos, true)} / ${formatVolts(simState.vOutNeg, true)}`;
    this.refs.pipDmmRipple.textContent =
      simState.ripplePp === null
        ? 'settling'
        : `${(simState.ripplePp * 1000).toFixed(2)} mV (${((100 * simState.ripplePp) / Math.max(1e-6, Math.abs(simState.vOut))).toFixed(3)} %)`;
    this.refs.pipDmmIdeal.textContent = `${(3 * vp).toFixed(2)} V`;
    this.refs.pipDmmModel.textContent = `${(3 * (vp - 0.7)).toFixed(2)} V`;

    // Conclusion Card
    this.refs.concLine1.textContent = `OUT+ (C2):   ${formatVolts(simState.vOutPos, true)}`;
    this.refs.concLine2.textContent = `OUT− (C3):   ${formatVolts(simState.vOutNeg, true)}`;
    this.refs.concLine3.textContent = `Bench VOUT:  ${formatVolts(simState.vOut)}`;
    this.refs.consoleFooter.textContent = generic
      ? `GENERAL PRINCIPLE  //  Vp = ${vp.toFixed(1)} V  ·  f = ${simState.freq} Hz  ·  R1 = ${formatResistance(simState.rLoad)}`
      : `GROUP 4  //  D1–D3: 1N4148 (Vf ≈ 0.7 V)  //  C1–C3: 100 µF  //  R1: ${formatResistance(simState.rLoad)}`;

    // Caption Plate
    if (isLabMode) {
      this.refs.actBadgeText.textContent = 'LAB';
      this.refs.actTitleText.textContent = 'Interactive ECE Workbench Sandbox';
      this._setWrappedCaption(
        'Click any component to inspect real-time voltages & currents, scroll to zoom, drag to pan, or adjust XFG1 Vp/f, R1 load, and Multisim/Bench comparison values.',
      );
    } else {
      this.refs.actBadgeText.textContent = act.badge || `ACT ${act.number}`;
      this.refs.actTitleText.textContent = act.title;
      this._setWrappedCaption(act.caption);
    }
  }

  _setWrappedCaption(text) {
    if (this._lastCaption === text) return;
    this._lastCaption = text;

    const container = this.refs.actCaptionText;
    container.innerHTML = '';
    const lines = wrapTextLines(text, 70);
    lines.slice(0, 4).forEach((line, idx) => {
      container.appendChild(
        el('tspan', { x: 56, dy: idx === 0 ? '0' : '22' }, [line]),
      );
    });
  }
}
