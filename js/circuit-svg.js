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

  _buildSvg() {
    this.svg.innerHTML = '';

    const defs = this._buildDefs();
    this.svg.appendChild(defs);

    // 1. ESD Anti-Static Bench Mat + Calibrated Grid
    this.svg.appendChild(el('rect', { x: 0, y: 0, width: 1920, height: 1080, fill: 'url(#bg-esd-mat)' }));
    const gridGroup = el('g', { 'clip-path': 'url(#mat-clip)' }, [
      el('rect', { x: 24, y: 16, width: 1872, height: 1048, fill: 'url(#grid-minor)' }),
      el('rect', { x: 24, y: 16, width: 1872, height: 1048, fill: 'url(#grid-major)' }),
    ]);
    this.svg.appendChild(gridGroup);

    // Bench Mat Header & Border
    this.svg.appendChild(this._buildBenchFrame());

    // 2. Camera World Layer (XFG1 + Prototype FR-4 PCB Rig)
    const worldClip = el('g', { 'clip-path': 'url(#schematic-clip)' });
    const world = el('g', { id: 'camera-world' });
    this.refs.world = world;

    world.appendChild(this._buildLabBoardBase());
    world.appendChild(this._buildSectionZones());
    world.appendChild(this._buildTraces());
    world.appendChild(this._buildFlowOverlays());
    world.appendChild(this._buildComponents());
    world.appendChild(this._buildDimensionBrackets());
    world.appendChild(this._buildWorldCallouts());

    worldClip.appendChild(world);
    this.svg.appendChild(worldClip);

    // 3. Lower Benchtop Instrument Row (Lab Console + Fluke DMM + Tektronix 475A Scope)
    const hud = el('g', { id: 'documentary-hud' });
    hud.appendChild(this._buildLabConsole());
    hud.appendChild(this._buildMultimeter());

    const scopeContainer = el('g', { id: 'oscilloscope-panel' });
    this.refs.scopeContainer = scopeContainer;
    hud.appendChild(scopeContainer);

    hud.appendChild(this._buildIntroOverlay());
    hud.appendChild(this._buildConclusionOverlay());

    this.refs.hud = hud;
    this.svg.appendChild(hud);
  }

  _buildDefs() {
    const styleText = `
      .bp-label { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; fill: #9fb4c4; letter-spacing: 0.04em; }
      .bp-mono { font-family: 'Consolas', 'Courier New', monospace; }
      .bp-title { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; fill: #eef4f8; font-weight: 600; }
      .comp-designator { font-family: 'Consolas', monospace; font-size: 16px; font-weight: 700; fill: #eef4e8; }
      .comp-spec { font-family: 'Consolas', monospace; font-size: 12px; fill: #9db8aa; }
      .node-tag { font-family: 'Consolas', monospace; font-size: 12.5px; font-weight: 700; fill: #e6d8a8; letter-spacing: 0.05em; }
      .comp-hit { cursor: pointer; fill: transparent; }
      .comp-group { transition: opacity 0.25s ease; }
      .comp-group.is-dimmed { opacity: 0.34; }
      .comp-group.is-spotlight .comp-focus-ring { opacity: 0.85; }
      .comp-group.is-selected .comp-focus-ring { opacity: 1; stroke: #56e0c8; stroke-width: 2.2; }
      .comp-focus-ring { opacity: 0; fill: none; stroke: #56e0c8; stroke-width: 1.5; stroke-dasharray: 6 4; transition: opacity 0.25s ease; }
      .callout-group { pointer-events: none; }
    `;

    return el('defs', {}, [
      el('style', {}, [styleText]),

      el('radialGradient', { id: 'bg-esd-mat', cx: '50%', cy: '36%', r: '72%' }, [
        el('stop', { offset: '0%', 'stop-color': '#1d272f' }),
        el('stop', { offset: '62%', 'stop-color': '#141b22' }),
        el('stop', { offset: '100%', 'stop-color': '#0d1217' }),
      ]),

      el('linearGradient', { id: 'pcb-surface', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#152e27' }),
        el('stop', { offset: '100%', 'stop-color': '#0f221d' }),
      ]),

      el('linearGradient', { id: 'xfg-chassis', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#363f47' }),
        el('stop', { offset: '100%', 'stop-color': '#21272d' }),
      ]),

      el('linearGradient', { id: 'dmm-holster', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#e07222' }),
        el('stop', { offset: '100%', 'stop-color': '#b04e0f' }),
      ]),

      el('linearGradient', { id: 'dmm-lcd', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#a4ba98' }),
        el('stop', { offset: '100%', 'stop-color': '#8aa17e' }),
      ]),

      el('linearGradient', { id: 'cap-body-horiz', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
        el('stop', { offset: '0%', 'stop-color': '#2b61a8' }),
        el('stop', { offset: '30%', 'stop-color': '#1e4880' }),
        el('stop', { offset: '80%', 'stop-color': '#122c52' }),
        el('stop', { offset: '100%', 'stop-color': '#224f8c' }),
      ]),

      el('linearGradient', { id: 'cap-body-vert', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        el('stop', { offset: '0%', 'stop-color': '#2b61a8' }),
        el('stop', { offset: '32%', 'stop-color': '#1e4880' }),
        el('stop', { offset: '80%', 'stop-color': '#122c52' }),
        el('stop', { offset: '100%', 'stop-color': '#224f8c' }),
      ]),

      el('linearGradient', { id: 'cap-aluminum', x1: '0%', y1: '0%', x2: '100%', y2: '0%' }, [
        el('stop', { offset: '0%', 'stop-color': '#95a6b8' }),
        el('stop', { offset: '45%', 'stop-color': '#e4edf5' }),
        el('stop', { offset: '100%', 'stop-color': '#788899' }),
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
        el('stop', { offset: '0%', 'stop-color': '#9aaab8' }),
        el('stop', { offset: '50%', 'stop-color': '#e5eef7' }),
        el('stop', { offset: '100%', 'stop-color': '#72808e' }),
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
          stroke: 'rgba(135, 180, 175, 0.055)',
          'stroke-width': 0.8,
        }),
      ]),

      el('pattern', { id: 'grid-major', width: 100, height: 100, patternUnits: 'userSpaceOnUse' }, [
        el('path', {
          d: 'M 100 0 L 0 0 0 100',
          fill: 'none',
          stroke: 'rgba(145, 195, 190, 0.11)',
          'stroke-width': 1.1,
        }),
      ]),

      el('pattern', { id: 'pcb-perf-dots', width: 20, height: 20, patternUnits: 'userSpaceOnUse' }, [
        el('circle', { cx: 10, cy: 10, r: 1.1, fill: 'rgba(195, 225, 200, 0.12)' }),
      ]),

      el('clipPath', { id: 'mat-clip' }, [
        el('rect', { x: 24, y: 16, width: 1872, height: 1048 }),
      ]),

      el('clipPath', { id: 'schematic-clip' }, [
        el('rect', { x: 24, y: 54, width: 1872, height: 590 }),
      ]),

      el('filter', { id: 'soft-shadow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, [
        el('feDropShadow', { dx: 0, dy: 5, stdDeviation: 5, 'flood-color': '#020508', 'flood-opacity': 0.6 }),
      ]),

      el('filter', { id: 'cyan-glow', x: '-35%', y: '-35%', width: '170%', height: '170%' }, [
        el('feGaussianBlur', { stdDeviation: 3.2, result: 'blur' }),
        el('feMerge', {}, [el('feMergeNode', { in: 'blur' }), el('feMergeNode', { in: 'SourceGraphic' })]),
      ]),
    ]);
  }

  _buildBenchFrame() {
    const g = el('g', { id: 'bench-frame' });

    g.appendChild(
      el('rect', {
        x: 20,
        y: 14,
        width: 1880,
        height: 1052,
        rx: 8,
        fill: 'none',
        stroke: '#2c3b47',
        'stroke-width': 1.5,
      }),
    );

    g.appendChild(
      el('text', { x: 40, y: 40, class: 'bp-mono', 'font-size': 12.5, 'font-weight': 700, fill: '#9db4c4', 'letter-spacing': '0.1em' }, [
        'ECE LABORATORY BENCH  //  VOLTAGE MULTIPLIER: TRIPLER — GROUP 4',
      ]),
    );

    const liveBadge = el('text', {
      x: 1880,
      y: 40,
      'text-anchor': 'end',
      class: 'bp-mono',
      'font-size': 12.5,
      'font-weight': 700,
      fill: '#56e0c8',
      'letter-spacing': '0.08em',
    }, ['STANDBY // XFG1 OUTPUT OFF']);
    this.refs.headerStatus = liveBadge;
    g.appendChild(liveBadge);

    return g;
  }

  _buildLabBoardBase() {
    const g = el('g', { id: 'pcb-lab-board' });

    // FR-4 Solder-Mask Prototype Lab Board
    g.appendChild(
      el('rect', {
        x: 342,
        y: 68,
        width: 1506,
        height: 568,
        rx: 12,
        fill: 'url(#pcb-surface)',
        stroke: '#2d5748',
        'stroke-width': 2.2,
        filter: 'url(#soft-shadow)',
      }),
    );
    g.appendChild(
      el('rect', {
        x: 350,
        y: 76,
        width: 1490,
        height: 552,
        rx: 8,
        fill: 'url(#pcb-perf-dots)',
      }),
    );

    // 4 Brass Corner Standoffs
    const corners = [
      [362, 86],
      [1828, 86],
      [362, 616],
      [1828, 616],
    ];
    for (const [bx, by] of corners) {
      g.appendChild(el('circle', { cx: bx, cy: by, r: 9, fill: '#b89448', stroke: '#4d3a14', 'stroke-width': 1.5 }));
      g.appendChild(el('circle', { cx: bx, cy: by, r: 4, fill: '#262b30' }));
    }

    g.appendChild(
      el('text', { x: 1095, y: 626, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, fill: '#6d9986', 'letter-spacing': '0.08em' }, [
        'REV 4.0  //  FR-4 TEST RIG  //  ESD SAFE BENCH',
      ]),
    );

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
    const traceColor = '#a86744';
    const traceWidth = 3.4;

    const paths = [
      // XFG1 (+) banana output (278, 285) -> node A (390, 285) -> C1(-)
      'M 278 285 L 460 285',
      // Node A drop down with bridge hop over COM/GND at (390, 415) -> D3 cathode
      'M 390 285 L 390 403 A 12 12 0 0 1 390 427 L 390 595 L 510 595',
      // C1(+) to node B (720, 285) and D1/D2
      'M 650 285 L 720 285 L 720 315',
      'M 720 285 L 720 165 L 810 165',
      // D1 anode to COM/GND
      'M 720 385 L 720 415',
      // D2 cathode to OUT+ rail & banana terminal
      'M 950 165 L 1440 165',
      // C2 connections (+ at OUT+ 1120,165; - at GND 1120,415)
      'M 1120 165 L 1120 218',
      'M 1120 362 L 1120 415',
      // Solid COM/GND bus from XFG1 COM (278, 415) to C2/C3 node (1120, 415)
      'M 278 415 L 1120 415',
      // GND drop symbol leg
      'M 320 415 L 320 460',
      // D3 anode to OUT- rail & banana terminal
      'M 650 595 L 1440 595',
      // C3 connections (+ at GND 1120,415; - at OUT- 1120,595)
      'M 1120 415 L 1120 434',
      'M 1120 576 L 1120 595',
      // Load resistor R1 branch
      'M 1320 165 L 1320 318',
      'M 1320 442 L 1320 595',
    ];

    for (const d of paths) {
      g.appendChild(el('path', { d, stroke: '#0c1a15', 'stroke-width': 7.5 }));
      g.appendChild(el('path', { d, stroke: traceColor, 'stroke-width': traceWidth }));
    }

    // Dashed COM/GND datum extension (broken cleanly around R1 labels at 1296..1418)
    g.appendChild(
      el('path', {
        d: 'M 1120 415 L 1296 415 M 1418 415 L 1600 415',
        stroke: '#7da393',
        'stroke-width': 1.6,
        'stroke-dasharray': '7 6',
      }),
    );

    // Gold test-point turrets & solder pads
    const junctions = [
      [390, 285],
      [720, 285],
      [720, 415],
      [1120, 165],
      [1120, 415],
      [1120, 595],
      [1320, 165],
      [1320, 595],
      [320, 415],
    ];
    for (const [jx, jy] of junctions) {
      g.appendChild(el('circle', { cx: jx, cy: jy, r: 5.5, fill: '#e0bc6a', stroke: '#102019', 'stroke-width': 1.6 }));
    }

    // Silkscreen Node Labels
    g.appendChild(el('text', { x: 374, y: 270, class: 'node-tag' }, ['TP-A (VAC)']));
    g.appendChild(el('text', { x: 734, y: 275, class: 'node-tag' }, ['TP-B']));
    g.appendChild(el('text', { x: 1136, y: 150, class: 'node-tag', fill: '#ffad5c' }, ['OUT+']));
    g.appendChild(el('text', { x: 1136, y: 616, class: 'node-tag', fill: '#b89eff' }, ['OUT−']));
    g.appendChild(el('text', { x: 355, y: 438, class: 'node-tag' }, ['COM / GND (0.00 V)']));

    // IEEE Ground symbol at (320, 460)
    g.appendChild(el('line', { x1: 300, y1: 460, x2: 340, y2: 460, stroke: '#e0bc6a', 'stroke-width': 3 }));
    g.appendChild(el('line', { x1: 307, y1: 468, x2: 333, y2: 468, stroke: '#e0bc6a', 'stroke-width': 2.5 }));
    g.appendChild(el('line', { x1: 314, y1: 476, x2: 326, y2: 476, stroke: '#e0bc6a', 'stroke-width': 2.2 }));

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

    createFlow('source', 'M 278 415 L 320 415 M 278 285 L 390 285', '#ffd166');
    createFlow('c1', 'M 720 285 L 390 285', '#56e0c8');
    createFlow('d1', 'M 720 415 L 720 285', '#56e0c8');
    createFlow('d2', 'M 720 285 L 720 165 L 1120 165', '#56e0c8');
    createFlow('c2', 'M 1120 165 L 1120 415', '#ffb454');
    createFlow('d3', 'M 1120 595 L 390 595 L 390 427 A 12 12 0 0 0 390 403 L 390 285', '#b48cff');
    createFlow('c3', 'M 1120 415 L 1120 595', '#b48cff');
    createFlow('rl', 'M 1320 165 L 1320 595', '#c2ffd6');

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
          stroke: '#556370',
          'stroke-width': 2,
          filter: 'url(#soft-shadow)',
        }),
        // Header strip
        el('text', { x: 108, y: 266, class: 'bp-mono', 'font-size': 12.5, 'font-weight': 700, fill: '#dce6ee' }, ['XFG1  FUNC GEN']),
        // Recessed LCD display
        el('rect', { x: 106, y: 276, width: 142, height: 92, rx: 5, fill: '#0b181c', stroke: '#4c5e69', 'stroke-width': 1.4 }),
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
        el('text', { x: 1468, y: 142, class: 'comp-spec' }, ['OUT+ POST']),
        voutPosBadge,
        el('text', { x: 1468, y: 582, class: 'comp-spec' }, ['OUT− POST']),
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

    return this._wrapComponent(id, [
      el('rect', { x: cx - 76, y: cy - 42, width: 152, height: 80, rx: 10, class: 'comp-focus-ring' }),
      el('line', { x1: cx - 70, y1: cy, x2: x0, y2: cy, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      el('line', { x1: x0 + 84, y1: cy, x2: cx + 70, y2: cy, stroke: 'url(#metal-lead)', 'stroke-width': 4 }),
      halo,
      body,
      // Black cathode band characteristic of 1N4148
      el('rect', { x: bandX, y: y0 + 1, width: 14, height: 30, rx: 2, fill: '#12151a' }),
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
    const g = el('g', { id: 'diff-dimensions' });

    // Inner positive span (165 -> 415 at x=1610)
    g.appendChild(el('line', { x1: 1585, y1: 165, x2: 1630, y2: 165, stroke: '#ffb454', 'stroke-width': 1.2, opacity: 0.75 }));
    g.appendChild(el('line', { x1: 1610, y1: 165, x2: 1610, y2: 415, stroke: '#ffb454', 'stroke-width': 1.6 }));
    g.appendChild(el('rect', { x: 1542, y: 274, width: 136, height: 34, rx: 5, fill: '#10221c', stroke: '#8c6430', 'stroke-width': 1.2 }));
    const posSpanText = el('text', { x: 1610, y: 296, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, 'font-weight': 700, fill: '#ffb454' }, [
      'C2: +0.00 V',
    ]);
    this.refs.dimPosSpan = posSpanText;
    g.appendChild(posSpanText);

    // Inner negative span (415 -> 595 at x=1610)
    g.appendChild(el('line', { x1: 1585, y1: 595, x2: 1630, y2: 595, stroke: '#b48cff', 'stroke-width': 1.2, opacity: 0.75 }));
    g.appendChild(el('line', { x1: 1610, y1: 415, x2: 1610, y2: 595, stroke: '#b48cff', 'stroke-width': 1.6 }));
    g.appendChild(el('rect', { x: 1542, y: 488, width: 136, height: 34, rx: 5, fill: '#10221c', stroke: '#5d4a8a', 'stroke-width': 1.2 }));
    const negSpanText = el('text', { x: 1610, y: 510, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, 'font-weight': 700, fill: '#b48cff' }, [
      'C3: 0.00 V',
    ]);
    this.refs.dimNegSpan = negSpanText;
    g.appendChild(negSpanText);

    // Outer Differential Span (165 -> 595 at x=1745)
    g.appendChild(el('line', { x1: 1635, y1: 165, x2: 1765, y2: 165, stroke: '#c2ffd6', 'stroke-width': 1.2, opacity: 0.55 }));
    g.appendChild(el('line', { x1: 1635, y1: 595, x2: 1765, y2: 595, stroke: '#c2ffd6', 'stroke-width': 1.2, opacity: 0.55 }));
    g.appendChild(el('line', { x1: 1745, y1: 165, x2: 1745, y2: 595, stroke: '#c2ffd6', 'stroke-width': 2.2 }));
    g.appendChild(el('polygon', { points: '1745,165 1740,178 1750,178', fill: '#c2ffd6' }));
    g.appendChild(el('polygon', { points: '1745,595 1740,582 1750,582', fill: '#c2ffd6' }));

    g.appendChild(el('rect', { x: 1682, y: 350, width: 148, height: 62, rx: 6, fill: '#0e1d18', stroke: '#56e0c8', 'stroke-width': 1.5, filter: 'url(#soft-shadow)' }));
    g.appendChild(el('text', { x: 1756, y: 372, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 11, fill: '#96c9b8' }, ['DIFFERENTIAL VOUT']));
    const diffSpanText = el('text', { x: 1756, y: 398, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 17, 'font-weight': 700, fill: '#c2ffd6' }, [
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
      { id: 'diff-formula', x: 1558, y: 92, lx: 1682, ly: 350, title: 'VOUT = V(C2) + V(C3)', sub: 'Sum ≈ 3(Vp − Vf) across R1', accent: '#c2ffd6' },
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
    // Left Benchtop Panel (x: 28..670, y: 652..1054)
    const g = el('g', { id: 'lab-console-panel' });
    g.appendChild(
      el('rect', {
        x: 28,
        y: 652,
        width: 642,
        height: 402,
        rx: 10,
        fill: '#141c23',
        stroke: '#2e3e4d',
        'stroke-width': 1.6,
        filter: 'url(#soft-shadow)',
      }),
    );

    const miniCard = (x, title) => {
      g.appendChild(el('rect', { x, y: 666, width: 196, height: 108, rx: 6, fill: '#0e151b', stroke: '#253442', 'stroke-width': 1 }));
      g.appendChild(el('text', { x: x + 10, y: 684, class: 'bp-mono', 'font-size': 10, fill: '#8299a8', 'letter-spacing': '0.08em' }, [title]));
    };

    miniCard(42, 'XFG1 & PHASE');
    miniCard(250, '1N4148 DIODES');
    miniCard(458, '100 µF CAPACITORS');

    // Card 1: XFG1 & Half-cycle
    this.refs.telPhasePill = el('rect', { x: 52, y: 694, width: 122, height: 21, rx: 4, fill: '#1c2a36' });
    this.refs.telPhaseText = el('text', { x: 113, y: 709, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#9db4c4' }, [
      'STANDBY',
    ]);
    this.refs.telVs = el('text', { x: 52, y: 737, class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#ffd166' }, ['Vs: 0.00 V']);
    this.refs.telCycle = el('text', { x: 52, y: 758, class: 'bp-mono', 'font-size': 10.5, fill: '#8ca4b3' }, ['Cyc 0.00 | B: 0.00V']);
    g.appendChild(this.refs.telPhasePill);
    g.appendChild(this.refs.telPhaseText);
    g.appendChild(this.refs.telVs);
    g.appendChild(this.refs.telCycle);

    // Card 2: Diode states
    this.refs.telD1 = el('text', { x: 260, y: 709, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#8ca4b3' }, ['D1: IDLE']);
    this.refs.telD2 = el('text', { x: 260, y: 734, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#8ca4b3' }, ['D2: IDLE']);
    this.refs.telD3 = el('text', { x: 260, y: 759, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#8ca4b3' }, ['D3: IDLE']);
    g.appendChild(this.refs.telD1);
    g.appendChild(this.refs.telD2);
    g.appendChild(this.refs.telD3);

    // Card 3: Capacitor voltages
    this.refs.telC1 = el('text', { x: 468, y: 709, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#56e0c8' }, ['C1: 0.00 V']);
    this.refs.telC2 = el('text', { x: 468, y: 734, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#ffb454' }, ['C2: +0.00 V']);
    this.refs.telC3 = el('text', { x: 468, y: 759, class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#b48cff' }, ['C3: 0.00 V']);
    g.appendChild(this.refs.telC1);
    g.appendChild(this.refs.telC2);
    g.appendChild(this.refs.telC3);

    // Lower Documentary Procedure Plate
    g.appendChild(el('rect', { x: 42, y: 786, width: 614, height: 254, rx: 6, fill: '#0e151b', stroke: '#253442', 'stroke-width': 1 }));
    this.refs.actBadge = el('rect', { x: 56, y: 800, width: 82, height: 24, rx: 4, fill: '#172e29', stroke: '#56e0c8', 'stroke-width': 1 });
    this.refs.actBadgeText = el('text', { x: 97, y: 817, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 11.5, 'font-weight': 700, fill: '#56e0c8' }, [
      'ACT 01',
    ]);
    this.refs.actTitleText = el('text', { x: 150, y: 818, class: 'bp-title', 'font-size': 17 }, ['ECE Workbench Reveal']);
    this.refs.actCaptionText = el('text', { x: 56, y: 852, class: 'bp-label', 'font-size': 14.2, fill: '#d2e0e8', 'letter-spacing': '0.01em' });

    g.appendChild(this.refs.actBadge);
    g.appendChild(this.refs.actBadgeText);
    g.appendChild(this.refs.actTitleText);
    g.appendChild(this.refs.actCaptionText);

    g.appendChild(el('line', { x1: 56, y1: 998, x2: 642, y2: 998, stroke: '#253442', 'stroke-width': 1 }));
    this.refs.consoleFooter = el('text', { x: 56, y: 1022, class: 'bp-mono', 'font-size': 10.8, fill: '#7f98a8' }, [
      'GROUP 4  //  D1–D3: 1N4148 (Vf ≈ 0.7 V)  //  C1–C3: 100 µF  //  R1: 100 kΩ',
    ]);
    g.appendChild(this.refs.consoleFooter);

    return g;
  }

  _buildMultimeter() {
    // Center Benchtop Instrument (x: 686..1016, y: 652..1054): Fluke-style Handheld DMM
    const g = el('g', { id: 'bench-dmm' });

    // Safety-orange protective holster
    g.appendChild(
      el('rect', {
        x: 686,
        y: 652,
        width: 330,
        height: 402,
        rx: 18,
        fill: 'url(#dmm-holster)',
        stroke: '#f0893a',
        'stroke-width': 1.5,
        filter: 'url(#soft-shadow)',
      }),
    );

    // Charcoal inner meter housing
    g.appendChild(
      el('rect', {
        x: 698,
        y: 664,
        width: 306,
        height: 378,
        rx: 12,
        fill: '#232a31',
        stroke: '#13171b',
        'stroke-width': 1.5,
      }),
    );

    // Backlit sage-green LCD
    g.appendChild(
      el('rect', {
        x: 712,
        y: 676,
        width: 278,
        height: 220,
        rx: 6,
        fill: 'url(#dmm-lcd)',
        stroke: '#445240',
        'stroke-width': 2,
      }),
    );

    g.appendChild(el('text', { x: 722, y: 693, class: 'bp-mono', 'font-size': 10, 'font-weight': 700, fill: '#243828' }, ['TRUE RMS  DC VOLTS']));
    g.appendChild(el('text', { x: 980, y: 693, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 10, 'font-weight': 700, fill: '#243828' }, ['AUTO']));

    this.refs.dmmPrimary = el('text', {
      x: 978,
      y: 734,
      'text-anchor': 'end',
      class: 'bp-mono',
      'font-size': 32,
      'font-weight': 700,
      fill: '#101f14',
    }, ['0.00 V']);
    g.appendChild(el('text', { x: 722, y: 730, class: 'bp-mono', 'font-size': 12, 'font-weight': 700, fill: '#1c3021' }, ['VOUT']));
    g.appendChild(this.refs.dmmPrimary);
    g.appendChild(el('line', { x1: 720, y1: 744, x2: 982, y2: 744, stroke: 'rgba(19, 33, 22, 0.35)', 'stroke-width': 1 }));

    const addDmmRow = (idx, label) => {
      const ry = 763 + idx * 19;
      g.appendChild(el('text', { x: 722, y: ry, class: 'bp-mono', 'font-size': 11, fill: '#233627' }, [label]));
      const val = el('text', { x: 980, y: ry, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 11, 'font-weight': 700, fill: '#101f14' }, ['—']);
      g.appendChild(val);
      return val;
    };

    this.refs.dmmOutPos = addDmmRow(0, 'OUT+ / OUT−');
    this.refs.dmmRipple = addDmmRow(1, 'Ripple p-p');
    this.refs.dmmIdeal = addDmmRow(2, 'Ideal 3·Vp');
    this.refs.dmmModel = addDmmRow(3, 'Model 3(Vp−Vf)');
    this.refs.dmmMultisim = addDmmRow(4, 'Multisim Vout');
    this.refs.dmmBench = addDmmRow(5, 'Bench DMM Vout');
    this.refs.dmmGain = addDmmRow(6, 'Effective Gain');

    // Tactile Rotary Function Selector Knob + Probe Jacks
    g.appendChild(el('circle', { cx: 851, cy: 954, r: 34, fill: '#181d22', stroke: '#46525e', 'stroke-width': 2 }));
    g.appendChild(el('circle', { cx: 851, cy: 954, r: 24, fill: '#2c343d', stroke: '#5c6975', 'stroke-width': 1.2 }));
    g.appendChild(el('rect', { x: 847, y: 924, width: 8, height: 32, rx: 3, fill: '#e6ebf0' }));
    g.appendChild(el('text', { x: 851, y: 913, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#ffd166' }, ['V⎓']));

    // Red VΩ & Black COM jacks
    g.appendChild(el('circle', { cx: 760, cy: 998, r: 15, fill: '#b83227', stroke: '#e8766d', 'stroke-width': 1.8 }));
    g.appendChild(el('circle', { cx: 760, cy: 998, r: 6, fill: '#0e1114' }));
    g.appendChild(el('text', { x: 760, y: 1028, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10, fill: '#d6dde3' }, ['V Ω mA']));

    g.appendChild(el('circle', { cx: 942, cy: 998, r: 15, fill: '#15191d', stroke: '#7c8996', 'stroke-width': 1.8 }));
    g.appendChild(el('circle', { cx: 942, cy: 998, r: 6, fill: '#080a0c' }));
    g.appendChild(el('text', { x: 942, y: 1028, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10, fill: '#d6dde3' }, ['COM']));

    return g;
  }

  _buildIntroOverlay() {
    const g = el('g', { id: 'intro-overlay', opacity: 0, 'pointer-events': 'none' });
    g.appendChild(el('rect', { x: 370, y: 195, width: 1180, height: 225, rx: 14, fill: 'rgba(13, 20, 25, 0.92)', stroke: '#56e0c8', 'stroke-width': 1.5 }));
    g.appendChild(
      el('text', { x: 960, y: 246, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, fill: '#56e0c8', 'letter-spacing': '0.2em' }, [
        'ECE LABORATORY EXPERIMENT  //  VOLTAGE MULTIPLIER: TRIPLER — GROUP 4',
      ]),
    );
    g.appendChild(
      el('text', { x: 960, y: 308, 'text-anchor': 'middle', class: 'bp-title', 'font-size': 39, 'letter-spacing': '0.02em' }, [
        'Three-Diode, Three-Capacitor Voltage Tripler',
      ]),
    );
    g.appendChild(
      el('text', { x: 960, y: 354, 'text-anchor': 'middle', class: 'bp-label', 'font-size': 16.5, fill: '#c8dcd6', 'letter-spacing': '0.03em' }, [
        'XFG1 Excitation, 1N4148 Half-Cycle Conduction, Dielectric Charging & Benchtop Verification',
      ]),
    );
    g.appendChild(
      el('text', { x: 960, y: 394, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 13, fill: '#ffd166' }, [
        'VOUT = OUT+ − OUT− = V(C2) + V(C3) ≈ 3(Vp − Vf)',
      ]),
    );
    this.refs.introOverlay = g;
    return g;
  }

  _buildConclusionOverlay() {
    const g = el('g', { id: 'conclusion-overlay', opacity: 0, 'pointer-events': 'none' });
    g.appendChild(el('rect', { x: 56, y: 74, width: 410, height: 152, rx: 10, fill: 'rgba(13, 20, 25, 0.94)', stroke: '#56e0c8', 'stroke-width': 1.4 }));
    g.appendChild(el('text', { x: 76, y: 102, class: 'bp-mono', 'font-size': 11.5, fill: '#56e0c8', 'letter-spacing': '0.12em' }, [
      'LAB BENCH SUMMARY (GROUP 4)',
    ]));
    this.refs.concLine1 = el('text', { x: 76, y: 132, class: 'bp-mono', 'font-size': 13.5, fill: '#ffb454' }, ['OUT+ (C2):  +8.60 V']);
    this.refs.concLine2 = el('text', { x: 76, y: 157, class: 'bp-mono', 'font-size': 13.5, fill: '#b48cff' }, ['OUT− (C3):  −4.30 V']);
    this.refs.concLine3 = el('text', { x: 76, y: 184, class: 'bp-mono', 'font-size': 15, 'font-weight': 700, fill: '#c2ffd6' }, ['Bench VOUT: 12.90 V']);
    g.appendChild(this.refs.concLine1);
    g.appendChild(this.refs.concLine2);
    g.appendChild(this.refs.concLine3);
    g.appendChild(el('text', { x: 76, y: 210, class: 'bp-label', 'font-size': 11.5, fill: '#9db4c4' }, [
      'Use Interactive Lab mode to probe & compare Multisim/Bench.',
    ]));

    this.refs.conclusionOverlay = g;
    return g;
  }

  update(simState, storyboardFrame, dtRealSeconds, isLabMode, benchComparison = {}) {
    const {
      powerOn,
      revealProgress,
      introOverlayOpacity,
      conclusionOverlayOpacity,
      spotlight,
      callouts,
      act,
    } = storyboardFrame;

    if (isLabMode) {
      this.refs.headerStatus.textContent = `INTERACTIVE LAB  //  Vp = ${simState.vp.toFixed(1)} V  |  f = ${simState.freq} Hz  |  R1 = ${formatResistance(simState.rLoad)}`;
      this.refs.headerStatus.setAttribute('fill', '#56e0c8');
    } else if (!powerOn) {
      this.refs.headerStatus.textContent = 'STANDBY // XFG1 OUTPUT OFF';
      this.refs.headerStatus.setAttribute('fill', '#8ca4b3');
    } else {
      this.refs.headerStatus.textContent = `BENCH LIVE // CYCLE ${simState.cycle.toFixed(2)}  (${simState.freq} Hz)`;
      this.refs.headerStatus.setAttribute('fill', '#56e0c8');
    }

    this.refs.world.setAttribute('opacity', (1 - 0.72 * introOverlayOpacity).toFixed(3));
    this.refs.traceGroup.setAttribute('opacity', (0.38 + 0.62 * revealProgress).toFixed(3));
    this.refs.introOverlay.setAttribute('opacity', introOverlayOpacity.toFixed(3));
    this.refs.conclusionOverlay.setAttribute('opacity', isLabMode ? '0' : conclusionOverlayOpacity.toFixed(3));

    const hasSpotlight = !isLabMode && spotlight.size > 0;
    for (const [id, group] of Object.entries(this.refs.componentGroups)) {
      const lit = spotlight.has(id);
      group.classList.toggle('is-dimmed', hasSpotlight && !lit);
      group.classList.toggle('is-spotlight', hasSpotlight && lit);
    }

    for (const [id, cg] of Object.entries(this.refs.callouts)) {
      const show = !isLabMode && callouts.has(id);
      cg.setAttribute('opacity', show ? '1' : '0');
      cg.setAttribute('visibility', show ? 'visible' : 'hidden');
    }

    // XFG1 LCD
    const vp = simState.vp;
    const normVs = vp > 0 ? simState.vSource / vp : 0;
    const ampPx = 18 * normVs;
    this.refs.vsSineWave.setAttribute(
      'd',
      `M 122 332 Q 146 ${(332 - ampPx).toFixed(1)} 170 332 T 218 332`,
    );
    this.refs.vsVoltageBadge.textContent = formatVolts(simState.vSource, true);
    this.refs.vsFreqSpec.textContent = `Vp = ${vp.toFixed(1)} V | ${simState.freq} Hz`;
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

    // 1N4148 Diodes
    const updateDiode = (id, state, current, vd, accent) => {
      const halo = this.refs[`diode_${id}_halo`];
      const body = this.refs[`diode_${id}_body`];
      const tri = this.refs[`diode_${id}_tri`];
      const bar = this.refs[`diode_${id}_bar`];
      const badge = this.refs[`diode_${id}_badge`];

      if (state === 'conducting') {
        halo.setAttribute('opacity', '0.95');
        halo.setAttribute('stroke', accent);
        body.setAttribute('stroke', accent);
        tri.setAttribute('fill', '#ffffff');
        bar.setAttribute('stroke', '#ffffff');
        badge.setAttribute('fill', accent);
        badge.textContent = `${id}  ON (${formatCurrent(current)})`;
      } else if (state === 'blocking') {
        halo.setAttribute('opacity', '0');
        body.setAttribute('stroke', '#8c5332');
        tri.setAttribute('fill', '#d9bf9e');
        bar.setAttribute('stroke', '#d9bf9e');
        badge.setAttribute('fill', '#e6a94c');
        badge.textContent = `${id}  BLK (${vd.toFixed(1)}V)`;
      } else {
        halo.setAttribute('opacity', '0');
        body.setAttribute('stroke', '#693c14');
        tri.setAttribute('fill', '#e8d4b7');
        bar.setAttribute('stroke', '#e8d4b7');
        badge.setAttribute('fill', '#9db8aa');
        badge.textContent = `${id}  IDLE`;
      }
    };

    updateDiode('D1', simState.diodes.D1, simState.iD1, simState.vd1, '#56e0c8');
    updateDiode('D2', simState.diodes.D2, simState.iD2, simState.vd2, '#56e0c8');
    updateDiode('D3', simState.diodes.D3, simState.iD3, simState.vd3, '#b48cff');

    // Capacitors + Charge Symbols
    const chargeGlyphs = (frac, sym) => {
      const count = Math.round(Math.max(0, Math.min(1, frac)) * 4);
      return sym.repeat(count);
    };

    const c1Frac = Math.max(0, Math.min(1, simState.vC1 / Math.max(1, vp)));
    this.refs.cap_C1_bar.setAttribute('width', (100 * c1Frac).toFixed(1));
    this.refs.cap_C1_volt.textContent = formatVolts(simState.vC1);
    this.refs.cap_C1_state.textContent = `C1 // ${simState.capacitors.C1.toUpperCase()}`;
    this.refs.cap_C1_posq.textContent = chargeGlyphs(c1Frac, '+');
    this.refs.cap_C1_negq.textContent = chargeGlyphs(c1Frac, '−');

    const c2Frac = Math.max(0, Math.min(1, simState.vC2 / Math.max(1, 2 * vp)));
    const c2Meta = this.refs.cap_C2_bar_meta;
    const c2H = c2Meta.maxH * c2Frac;
    this.refs.cap_C2_bar.setAttribute('y', (c2Meta.yTop + (c2Meta.maxH - c2H)).toFixed(1));
    this.refs.cap_C2_bar.setAttribute('height', c2H.toFixed(1));
    this.refs.cap_C2_volt.textContent = formatVolts(simState.vC2, true);
    this.refs.cap_C2_state.textContent = simState.capacitors.C2.toUpperCase();
    this.refs.cap_C2_posq.textContent = chargeGlyphs(c2Frac, '+');
    this.refs.cap_C2_negq.textContent = chargeGlyphs(c2Frac, '−');

    const c3Frac = Math.max(0, Math.min(1, simState.vC3 / Math.max(1, vp)));
    const c3Meta = this.refs.cap_C3_bar_meta;
    const c3H = c3Meta.maxH * c3Frac;
    this.refs.cap_C3_bar.setAttribute('y', c3Meta.yTop.toFixed(1));
    this.refs.cap_C3_bar.setAttribute('height', c3H.toFixed(1));
    this.refs.cap_C3_volt.textContent = formatVolts(simState.vOutNeg, true);
    this.refs.cap_C3_state.textContent = simState.capacitors.C3.toUpperCase();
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
    this.refs.rlCurrent.textContent = formatCurrent(simState.iLoad);

    // Output Banana Posts & Dimension Brackets
    this.refs.voutPosBadge.textContent = formatVolts(simState.vOutPos, true);
    this.refs.voutNegBadge.textContent = formatVolts(simState.vOutNeg, true);
    this.refs.dimPosSpan.textContent = `C2: ${formatVolts(simState.vOutPos, true)}`;
    this.refs.dimNegSpan.textContent = `C3: ${formatVolts(simState.vOutNeg, true)}`;
    this.refs.dimDiffSpan.textContent = formatVolts(simState.vOut);

    // Current-Flow Overlays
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
      path.setAttribute('stroke-dashoffset', this.flowOffsets[key].toFixed(2));
      path.setAttribute('opacity', (0.3 + 0.65 * norm).toFixed(2));
      path.setAttribute('stroke-width', (2.8 + 1.8 * norm).toFixed(2));
    };

    updateFlow('source', -simState.iSource);
    updateFlow('c1', -simState.iC1);
    updateFlow('d1', simState.iD1);
    updateFlow('d2', simState.iD2);
    updateFlow('c2', simState.iC2);
    updateFlow('d3', simState.iD3);
    updateFlow('c3', simState.iC3);
    updateFlow('rl', simState.iLoad);

    // Lab Console Telemetry
    if (!powerOn) {
      this.refs.telPhasePill.setAttribute('fill', '#1c2a36');
      this.refs.telPhaseText.setAttribute('fill', '#8ca4b3');
      this.refs.telPhaseText.textContent = 'XFG1 OFF';
    } else if (simState.halfCycle === 'negative') {
      this.refs.telPhasePill.setAttribute('fill', 'rgba(180, 140, 255, 0.22)');
      this.refs.telPhaseText.setAttribute('fill', '#cbb0ff');
      this.refs.telPhaseText.textContent = 'NEG HALF';
    } else if (simState.halfCycle === 'positive') {
      this.refs.telPhasePill.setAttribute('fill', 'rgba(255, 180, 84, 0.22)');
      this.refs.telPhaseText.setAttribute('fill', '#ffc87a');
      this.refs.telPhaseText.textContent = 'POS HALF';
    } else {
      this.refs.telPhasePill.setAttribute('fill', '#223342');
      this.refs.telPhaseText.setAttribute('fill', '#dce8ee');
      this.refs.telPhaseText.textContent = 'ZERO CROSS';
    }

    this.refs.telVs.textContent = `Vs: ${formatVolts(simState.vSource, true)}`;
    this.refs.telCycle.textContent = `Cyc ${simState.cycle.toFixed(2)} | B: ${simState.vN1.toFixed(2)}V`;

    const styleTelDiode = (node, name, state, curr, accent) => {
      if (state === 'conducting') {
        node.setAttribute('fill', accent);
        node.textContent = `${name}: ON (${formatCurrent(curr)})`;
      } else if (state === 'blocking') {
        node.setAttribute('fill', '#e6a94c');
        node.textContent = `${name}: BLOCKING`;
      } else {
        node.setAttribute('fill', '#8ca4b3');
        node.textContent = `${name}: IDLE`;
      }
    };
    styleTelDiode(this.refs.telD1, 'D1', simState.diodes.D1, simState.iD1, '#56e0c8');
    styleTelDiode(this.refs.telD2, 'D2', simState.diodes.D2, simState.iD2, '#56e0c8');
    styleTelDiode(this.refs.telD3, 'D3', simState.diodes.D3, simState.iD3, '#b48cff');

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

    // Conclusion Card
    this.refs.concLine1.textContent = `OUT+ (C2):   ${formatVolts(simState.vOutPos, true)}`;
    this.refs.concLine2.textContent = `OUT− (C3):   ${formatVolts(simState.vOutNeg, true)}`;
    this.refs.concLine3.textContent = `Bench VOUT:  ${formatVolts(simState.vOut)}`;
    this.refs.consoleFooter.textContent = `GROUP 4  //  D1–D3: 1N4148 (Vf ≈ 0.7 V)  //  C1–C3: 100 µF  //  R1: ${formatResistance(simState.rLoad)}`;

    // Caption Plate
    if (isLabMode) {
      this.refs.actBadgeText.textContent = 'LAB';
      this.refs.actTitleText.textContent = 'Interactive ECE Workbench Sandbox';
      this._setWrappedCaption(
        'Click any component to inspect real-time voltages & currents, scroll to zoom, drag to pan, or adjust XFG1 Vp/f, R1 load, and Multisim/Bench comparison values.',
      );
    } else {
      this.refs.actBadgeText.textContent = `ACT ${act.number}`;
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
