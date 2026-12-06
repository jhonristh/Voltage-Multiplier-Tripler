/**
 * Pure-SVG Tektronix 475A Benchtop CRT Oscilloscope rendered inside
 * #oscilloscope-panel (x: 1032..1892, y: 652..1054).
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

export class OscilloscopeView {
  constructor(containerGroup) {
    this.container = containerGroup;
    // Luminous phosphor-teal CRT glass screen bounds
    this.plotBox = { x: 1172, y: 696, w: 514, h: 288 };
    this.refs = {};
    this._buildPanel();
  }

  _buildPanel() {
    this.container.innerHTML = '';
    const { x, y, w, h } = this.plotBox;

    // 1. Putty-gray brushed metal Tektronix 475A faceplate
    this.container.appendChild(
      el('defs', {}, [
        el('linearGradient', { id: 'tek-faceplate', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
          el('stop', { offset: '0%', 'stop-color': '#969288' }),
          el('stop', { offset: '100%', 'stop-color': '#78746b' }),
        ]),
        el('radialGradient', { id: 'crt-phosphor-glass', cx: '50%', cy: '50%', r: '72%' }, [
          el('stop', { offset: '0%', 'stop-color': '#188087' }),
          el('stop', { offset: '65%', 'stop-color': '#0e585e' }),
          el('stop', { offset: '100%', 'stop-color': '#083a40' }),
        ]),
        el('clipPath', { id: 'scope-plot-clip' }, [
          el('rect', { x, y, width: w, height: h, rx: 10 }),
        ]),
      ]),
    );

    this.container.appendChild(
      el('rect', {
        x: 1032,
        y: 652,
        width: 860,
        height: 402,
        rx: 10,
        fill: 'url(#tek-faceplate)',
        stroke: '#524e47',
        'stroke-width': 2,
        filter: 'url(#soft-shadow)',
      }),
    );

    // Corner chassis screws
    const screws = [
      [1046, 666],
      [1878, 666],
      [1046, 1040],
      [1878, 1040],
    ];
    for (const [sx, sy] of screws) {
      this.container.appendChild(el('circle', { cx: sx, cy: sy, r: 4.5, fill: '#57544d', stroke: '#32302b', 'stroke-width': 1 }));
      this.container.appendChild(el('line', { x1: sx - 3, y1: sy - 2, x2: sx + 3, y2: sy + 2, stroke: '#222', 'stroke-width': 1 }));
    }

    // 2. Left BNC Input Bay (x: 1042..1124)
    this.container.appendChild(
      el('text', { x: 1046, y: 690, class: 'bp-mono', 'font-size': 12.5, 'font-weight': 700, fill: '#1a1a18' }, ['475A']),
    );
    this.container.appendChild(
      el('text', { x: 1046, y: 704, class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#2c2c28' }, ['OSCILLOSCOPE']),
    );

    const drawBncChannel = (cy, chLabel, ringColor) => {
      this.container.appendChild(el('text', { x: 1084, y: cy - 30, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#1e1e1c' }, [chLabel]));
      // Metallic BNC nut + probe collar
      this.container.appendChild(el('circle', { cx: 1084, cy, r: 19, fill: '#c8c5bc', stroke: '#3a3833', 'stroke-width': 1.8 }));
      this.container.appendChild(el('circle', { cx: 1084, cy, r: 12, fill: '#474642', stroke: ringColor, 'stroke-width': 2 }));
      this.container.appendChild(el('circle', { cx: 1084, cy, r: 4.5, fill: '#d9d6ce' }));
      // Probe cable exiting downward-left
      this.container.appendChild(
        el('path', {
          d: `M 1084 ${cy + 15} Q 1072 ${cy + 46} 1054 ${cy + 62}`,
          fill: 'none',
          stroke: '#d4d0c5',
          'stroke-width': 4,
          'stroke-linecap': 'round',
        }),
      );
    };

    drawBncChannel(768, 'CH1 (A)', '#ffd166');
    drawBncChannel(916, 'CH2 (OUT)', '#82f7ff');

    // 3. Recessed Off-White / Cream Molded CRT Bezel (x: 1134..1716, y: 668..1038)
    this.container.appendChild(
      el('rect', {
        x: 1132,
        y: 668,
        width: 584,
        height: 370,
        rx: 12,
        fill: '#dcd7c9',
        stroke: '#666258',
        'stroke-width': 2,
      }),
    );
    this.container.appendChild(
      el('rect', {
        x: 1148,
        y: 682,
        width: 552,
        height: 316,
        rx: 14,
        fill: '#bab4a4',
        stroke: '#8a8476',
        'stroke-width': 1.4,
      }),
    );

    // 4. Luminous Phosphor-Teal CRT Glass Tube
    this.container.appendChild(
      el('rect', { x, y, width: w, height: h, rx: 10, fill: 'url(#crt-phosphor-glass)', stroke: '#10282b', 'stroke-width': 2 }),
    );

    // Etched 10x8 CRT graticule
    for (let i = 1; i < 10; i += 1) {
      const gx = x + (w * i) / 10;
      const isCenter = i === 5;
      this.container.appendChild(
        el('line', {
          x1: gx,
          y1: y,
          x2: gx,
          y2: y + h,
          stroke: isCenter ? 'rgba(8, 36, 40, 0.72)' : 'rgba(10, 44, 48, 0.48)',
          'stroke-width': isCenter ? 1.4 : 0.9,
        }),
      );
    }
    for (let j = 1; j < 8; j += 1) {
      const gy = y + (h * j) / 8;
      this.container.appendChild(
        el('line', { x1: x, y1: gy, x2: x + w, y2: gy, stroke: 'rgba(10, 44, 48, 0.48)', 'stroke-width': 0.9 }),
      );
    }

    // 0 V Axis + Ideal 3*Vp dashed reference line
    const zeroY = this._voltsToY(0, 18);
    this.refs.zeroLine = el('line', {
      x1: x,
      y1: zeroY,
      x2: x + w,
      y2: zeroY,
      stroke: 'rgba(205, 255, 250, 0.55)',
      'stroke-width': 1.2,
      'stroke-dasharray': '5 4',
    });
    this.refs.idealLine = el('line', {
      x1: x,
      y1: y + 20,
      x2: x + w,
      y2: y + 20,
      stroke: 'rgba(255, 224, 150, 0.55)',
      'stroke-width': 1.1,
      'stroke-dasharray': '4 5',
    });
    this.container.appendChild(this.refs.zeroLine);
    this.container.appendChild(this.refs.idealLine);

    this.refs.yAxisTop = el('text', { x: x - 5, y: y + 14, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#2a2a26' }, ['+18V']);
    this.refs.yAxisZero = el('text', { x: x - 5, y: zeroY + 3, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#2a2a26' }, ['0V']);
    this.refs.yAxisBot = el('text', { x: x - 5, y: y + h - 4, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#2a2a26' }, ['-9V']);
    this.container.appendChild(this.refs.yAxisTop);
    this.container.appendChild(this.refs.yAxisZero);
    this.container.appendChild(this.refs.yAxisBot);

    // Phosphor Beam Traces
    const traceGroup = el('g', { 'clip-path': 'url(#scope-plot-clip)', fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    this.refs.chVin = el('polyline', { stroke: '#ffd166', 'stroke-width': 2.0, opacity: 0.95 });
    this.refs.chVneg = el('polyline', { stroke: '#c0adff', 'stroke-width': 2.1 });
    this.refs.chVpos = el('polyline', { stroke: '#82f7ff', 'stroke-width': 2.1 });
    this.refs.chVout = el('polyline', { stroke: '#d2ffe2', 'stroke-width': 2.9 });
    traceGroup.appendChild(this.refs.chVin);
    traceGroup.appendChild(this.refs.chVneg);
    traceGroup.appendChild(this.refs.chVpos);
    traceGroup.appendChild(this.refs.chVout);
    this.container.appendChild(traceGroup);

    // Live differential span cursor bar
    this.refs.diffBar = el('line', {
      x1: x + w - 8,
      y1: zeroY,
      x2: x + w - 8,
      y2: zeroY,
      stroke: '#ffffff',
      'stroke-width': 2.8,
      opacity: 0.88,
    });
    this.container.appendChild(this.refs.diffBar);

    // CRT Bezel Bottom Channel Readout Strip
    this.container.appendChild(el('rect', { x: 1148, y: 1004, width: 552, height: 24, rx: 4, fill: '#182226' }));
    const addReadout = (rx, color, label) => {
      this.container.appendChild(el('rect', { x: rx, y: 1011, width: 8, height: 8, rx: 2, fill: color }));
      const txt = el('text', { x: rx + 12, y: 1019, class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: color }, [label]);
      this.container.appendChild(txt);
      return txt;
    };

    this.refs.legVin = addReadout(1158, '#ffd166', 'CH1: 0.0V');
    this.refs.legVpos = addReadout(1272, '#82f7ff', 'OUT+: 0.0V');
    this.refs.legVneg = addReadout(1392, '#c0adff', 'OUT−: 0.0V');
    this.refs.legVout = addReadout(1514, '#d2ffe2', 'DIFF: 0.0V');
    this.refs.scaleLabel = el('text', { x: 1692, y: 1019, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 10, fill: '#9db4c4' }, [
      '4.5 CYC',
    ]);
    this.container.appendChild(this.refs.scaleLabel);

    // 5. Right Control Panel (x: 1726..1880): VOLTS/DIV, TIME/DIV, TRIG, POWER LED
    const drawKnob = (kx, ky, label, sub, ptrAngleDeg) => {
      this.container.appendChild(el('text', { x: kx, y: ky - 34, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#1a1a18' }, [label]));
      this.container.appendChild(el('circle', { cx: kx, cy: ky, r: 26, fill: '#303130', stroke: '#191918', 'stroke-width': 2 }));
      this.container.appendChild(el('circle', { cx: kx, cy: ky, r: 19, fill: '#6e6c66', stroke: '#242422', 'stroke-width': 1.4 }));
      // Red VAR center cap characteristic of Tektronix 475A
      this.container.appendChild(el('circle', { cx: kx, cy: ky, r: 9.5, fill: '#a62626', stroke: '#4d1111', 'stroke-width': 1.2 }));
      const rad = (ptrAngleDeg * Math.PI) / 180;
      this.container.appendChild(
        el('line', {
          x1: kx + Math.cos(rad) * 10,
          y1: ky + Math.sin(rad) * 10,
          x2: kx + Math.cos(rad) * 23,
          y2: ky + Math.sin(rad) * 23,
          stroke: '#f0ece1',
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
        }),
      );
      this.container.appendChild(el('text', { x: kx, y: ky + 38, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9, 'font-weight': 700, fill: '#262623' }, [sub]));
    };

    drawKnob(1802, 728, 'VOLTS / DIV', '5 V/div', -45);
    drawKnob(1802, 834, 'TIME / DIV', '10 ms/div', 35);

    // Trigger & Power Indicator
    this.container.appendChild(el('rect', { x: 1742, y: 902, width: 120, height: 64, rx: 6, fill: '#69665e', stroke: '#42403b', 'stroke-width': 1.2 }));
    this.container.appendChild(el('text', { x: 1802, y: 920, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#1a1a18' }, ['A TRIGGER  //  AUTO']));
    this.container.appendChild(el('rect', { x: 1756, y: 930, width: 40, height: 20, rx: 3, fill: '#dcd7c9', stroke: '#4a4740', 'stroke-width': 1 }));
    this.container.appendChild(el('text', { x: 1776, y: 944, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9, 'font-weight': 700, fill: '#1a1a18' }, ['NORM']));
    this.container.appendChild(el('rect', { x: 1806, y: 930, width: 42, height: 20, rx: 3, fill: '#ffd166', stroke: '#6b4e14', 'stroke-width': 1 }));
    this.container.appendChild(el('text', { x: 1827, y: 944, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9, 'font-weight': 700, fill: '#1a1a18' }, ['AUTO']));

    this.refs.powerLed = el('circle', { cx: 1762, cy: 1002, r: 6.5, fill: '#ff9d2e', stroke: '#4d2a08', 'stroke-width': 1.5 });
    this.container.appendChild(this.refs.powerLed);
    this.container.appendChild(el('text', { x: 1778, y: 1006, class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#1a1a18' }, ['POWER ON']));
  }

  _voltsToY(volts, vpScaleMax) {
    const { y, h } = this.plotBox;
    const vMax = vpScaleMax;
    const vMin = -0.52 * vpScaleMax;
    const frac = (vMax - volts) / (vMax - vMin);
    return y + Math.max(-0.04, Math.min(1.04, frac)) * h;
  }

  update(history, simState, powerOn) {
    const vMax = Math.max(16, simState.vp * 3.5);
    const vMin = -0.52 * vMax;

    const zeroY = this._voltsToY(0, vMax);
    const idealY = this._voltsToY(3 * simState.vp, vMax);

    this.refs.zeroLine.setAttribute('y1', zeroY.toFixed(1));
    this.refs.zeroLine.setAttribute('y2', zeroY.toFixed(1));
    this.refs.idealLine.setAttribute('y1', idealY.toFixed(1));
    this.refs.idealLine.setAttribute('y2', idealY.toFixed(1));
    this.refs.yAxisZero.setAttribute('y', (zeroY + 3).toFixed(1));
    this.refs.yAxisTop.textContent = `+${Math.round(vMax)}V`;
    this.refs.yAxisBot.textContent = `${Math.round(vMin)}V`;
    this.refs.scaleLabel.textContent = `${((4.5 / simState.freq) * 100).toFixed(1)} ms/div`;

    this.refs.powerLed.setAttribute('fill', powerOn ? '#ffaa33' : '#5e401d');

    const { x, w } = this.plotBox;
    if (!powerOn || history.length < 2) {
      const flat = `${x},${zeroY.toFixed(1)} ${x + w},${zeroY.toFixed(1)}`;
      this.refs.chVin.setAttribute('points', flat);
      this.refs.chVpos.setAttribute('points', flat);
      this.refs.chVneg.setAttribute('points', flat);
      this.refs.chVout.setAttribute('points', flat);
      this.refs.diffBar.setAttribute('y1', zeroY.toFixed(1));
      this.refs.diffBar.setAttribute('y2', zeroY.toFixed(1));
    } else {
      const windowSpan = 4.5 / simState.freq;
      const tEnd = history[history.length - 1].t;
      const tStart = Math.max(0, tEnd - windowSpan);
      const effectiveSpan = Math.max(windowSpan, tEnd - tStart);

      const stride = Math.max(1, Math.floor(history.length / 260));
      const ptsVin = [];
      const ptsVpos = [];
      const ptsVneg = [];
      const ptsVout = [];

      for (let i = 0; i < history.length; i += stride) {
        const s = history[i];
        const px = x + ((s.t - tStart) / effectiveSpan) * w;
        ptsVin.push(`${px.toFixed(1)},${this._voltsToY(s.vSource, vMax).toFixed(1)}`);
        ptsVpos.push(`${px.toFixed(1)},${this._voltsToY(s.vOutPos, vMax).toFixed(1)}`);
        ptsVneg.push(`${px.toFixed(1)},${this._voltsToY(s.vOutNeg, vMax).toFixed(1)}`);
        ptsVout.push(`${px.toFixed(1)},${this._voltsToY(s.vOut, vMax).toFixed(1)}`);
      }

      const last = history[history.length - 1];
      const lx = x + ((last.t - tStart) / effectiveSpan) * w;
      ptsVin.push(`${lx.toFixed(1)},${this._voltsToY(last.vSource, vMax).toFixed(1)}`);
      ptsVpos.push(`${lx.toFixed(1)},${this._voltsToY(last.vOutPos, vMax).toFixed(1)}`);
      ptsVneg.push(`${lx.toFixed(1)},${this._voltsToY(last.vOutNeg, vMax).toFixed(1)}`);
      ptsVout.push(`${lx.toFixed(1)},${this._voltsToY(last.vOut, vMax).toFixed(1)}`);

      this.refs.chVin.setAttribute('points', ptsVin.join(' '));
      this.refs.chVpos.setAttribute('points', ptsVpos.join(' '));
      this.refs.chVneg.setAttribute('points', ptsVneg.join(' '));
      this.refs.chVout.setAttribute('points', ptsVout.join(' '));

      this.refs.diffBar.setAttribute('x1', (lx - 3).toFixed(1));
      this.refs.diffBar.setAttribute('x2', (lx - 3).toFixed(1));
      this.refs.diffBar.setAttribute('y1', this._voltsToY(last.vOutPos, vMax).toFixed(1));
      this.refs.diffBar.setAttribute('y2', this._voltsToY(last.vOutNeg, vMax).toFixed(1));
    }

    this.refs.legVin.textContent = `CH1: ${simState.vSource.toFixed(1)}V`;
    this.refs.legVpos.textContent = `OUT+: ${simState.vOutPos.toFixed(1)}V`;
    this.refs.legVneg.textContent = `OUT−: ${simState.vOutNeg.toFixed(1)}V`;
    this.refs.legVout.textContent = `DIFF: ${simState.vOut.toFixed(1)}V`;
  }
}
