/**
 * Pure-SVG Canva Tech 4-Channel Digital Oscilloscope rendered inside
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

// Smallest 1-2-5 step >= x (scope knob detents).
function niceStep(x) {
  const p = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= x * (1 - 1e-9));
}

export class OscilloscopeView {
  constructor(containerGroup) {
    this.container = containerGroup;
    this.plotBox = { x: 1172, y: 696, w: 514, h: 288 };
    this.refs = {};
    this._buildPanel();
  }

  _buildPanel() {
    this.container.innerHTML = '';
    const { x, y, w, h } = this.plotBox;

    // 1. Canva Tech Navy Instrument Chassis & Midnight Screen Gradients
    this.container.appendChild(
      el('defs', {}, [
        el('linearGradient', { id: 'tek-faceplate', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, [
          el('stop', { offset: '0%', 'stop-color': '#0b204a' }),
          el('stop', { offset: '100%', 'stop-color': '#05112b' }),
        ]),
        el('radialGradient', { id: 'crt-phosphor-glass', cx: '50%', cy: '50%', r: '75%' }, [
          el('stop', { offset: '0%', 'stop-color': '#081b42' }),
          el('stop', { offset: '65%', 'stop-color': '#051230' }),
          el('stop', { offset: '100%', 'stop-color': '#030a1c' }),
        ]),
        el('clipPath', { id: 'scope-plot-clip' }, [
          el('rect', { x, y, width: w, height: h, rx: 8 }),
        ]),
      ]),
    );

    this.container.appendChild(
      el('rect', {
        x: 1032,
        y: 652,
        width: 860,
        height: 402,
        rx: 12,
        fill: 'url(#tek-faceplate)',
        stroke: '#00aeef',
        'stroke-width': 1.8,
        filter: 'url(#soft-shadow)',
      }),
    );

    // Corner fasteners
    const screws = [
      [1046, 666],
      [1878, 666],
      [1046, 1040],
      [1878, 1040],
    ];
    for (const [sx, sy] of screws) {
      this.container.appendChild(el('circle', { cx: sx, cy: sy, r: 4.5, fill: '#0b2252', stroke: '#00aeef', 'stroke-width': 1.2 }));
    }

    // 2. Left BNC Input Bay (x: 1042..1124)
    this.container.appendChild(
      el('text', { x: 1046, y: 690, class: 'bp-mono', 'font-size': 12.5, 'font-weight': 700, fill: '#ffffff' }, ['DSO-4CH']),
    );
    this.container.appendChild(
      el('text', { x: 1046, y: 704, class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#08b2f5' }, ['CIRCUIT SCOPE']),
    );

    const drawBncChannel = (cy, chLabel, ringColor) => {
      this.container.appendChild(el('text', { x: 1084, y: cy - 30, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#cbd5e1' }, [chLabel]));
      this.container.appendChild(el('circle', { cx: 1084, cy, r: 19, fill: '#1e3a6d', stroke: '#38bdf8', 'stroke-width': 1.6 }));
      this.container.appendChild(el('circle', { cx: 1084, cy, r: 12, fill: '#040b1d', stroke: ringColor, 'stroke-width': 2.2 }));
      this.container.appendChild(el('circle', { cx: 1084, cy, r: 4.5, fill: '#e0f2fe' }));
      this.container.appendChild(
        el('path', {
          d: `M 1084 ${cy + 15} Q 1072 ${cy + 46} 1054 ${cy + 62}`,
          fill: 'none',
          stroke: '#38bdf8',
          'stroke-width': 3.5,
          'stroke-linecap': 'round',
          opacity: 0.75,
        }),
      );
    };

    drawBncChannel(768, 'CH1 (A)', '#fbbf24');
    drawBncChannel(916, 'CH2 (OUT)', '#08b2f5');

    // 3. Recessed Clean Slate-Ice Bezel (x: 1132..1716, y: 668..1038)
    this.container.appendChild(
      el('rect', {
        x: 1132,
        y: 668,
        width: 584,
        height: 370,
        rx: 12,
        fill: '#eef5fc',
        stroke: '#00aeef',
        'stroke-width': 1.8,
      }),
    );
    this.container.appendChild(
      el('rect', {
        x: 1148,
        y: 682,
        width: 552,
        height: 316,
        rx: 12,
        fill: '#d8e7f6',
        stroke: '#94b8e0',
        'stroke-width': 1.4,
      }),
    );

    // 4. Deep Midnight-Navy Screen
    this.container.appendChild(
      el('rect', { x, y, width: w, height: h, rx: 8, fill: 'url(#crt-phosphor-glass)', stroke: '#071636', 'stroke-width': 2 }),
    );

    // Crisp 10x8 navy-cyan graticule
    for (let i = 1; i < 10; i += 1) {
      const gx = x + (w * i) / 10;
      const isCenter = i === 5;
      this.container.appendChild(
        el('line', {
          x1: gx,
          y1: y,
          x2: gx,
          y2: y + h,
          stroke: isCenter ? 'rgba(56, 189, 248, 0.35)' : 'rgba(56, 189, 248, 0.14)',
          'stroke-width': isCenter ? 1.3 : 0.9,
        }),
      );
    }
    for (let j = 1; j < 8; j += 1) {
      const gy = y + (h * j) / 8;
      this.container.appendChild(
        el('line', { x1: x, y1: gy, x2: x + w, y2: gy, stroke: 'rgba(56, 189, 248, 0.14)', 'stroke-width': 0.9 }),
      );
    }

    // 0 V Axis + Ideal 3*Vp dashed reference line
    const zeroY = this._voltsToY(0, 5);
    this.refs.zeroLine = el('line', {
      x1: x,
      y1: zeroY,
      x2: x + w,
      y2: zeroY,
      stroke: 'rgba(224, 242, 254, 0.55)',
      'stroke-width': 1.2,
      'stroke-dasharray': '5 4',
    });
    this.refs.idealLine = el('line', {
      x1: x,
      y1: y + 20,
      x2: x + w,
      y2: y + 20,
      stroke: 'rgba(251, 191, 36, 0.6)',
      'stroke-width': 1.1,
      'stroke-dasharray': '4 5',
    });
    this.container.appendChild(this.refs.zeroLine);
    this.container.appendChild(this.refs.idealLine);

    this.refs.yAxisTop = el('text', { x: x - 5, y: y + 14, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#071636' }, ['+18V']);
    this.refs.yAxisZero = el('text', { x: x - 5, y: zeroY + 3, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#071636' }, ['0V']);
    this.refs.yAxisBot = el('text', { x: x - 5, y: y + h - 4, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#071636' }, ['-9V']);
    this.container.appendChild(this.refs.yAxisTop);
    this.container.appendChild(this.refs.yAxisZero);
    this.container.appendChild(this.refs.yAxisBot);

    // Canva High-Contrast Waveform Traces
    const traceGroup = el('g', { 'clip-path': 'url(#scope-plot-clip)', fill: 'none', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    this.refs.chVin = el('polyline', { stroke: '#fbbf24', 'stroke-width': 2.0, opacity: 0.95 });
    this.refs.chVneg = el('polyline', { stroke: '#818cf8', 'stroke-width': 2.1 });
    this.refs.chVpos = el('polyline', { stroke: '#08b2f5', 'stroke-width': 2.2 });
    this.refs.chVout = el('polyline', { stroke: '#ffffff', 'stroke-width': 2.9 });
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
      stroke: '#00aeef',
      'stroke-width': 2.8,
      opacity: 0.9,
    });
    this.container.appendChild(this.refs.diffBar);

    // Bezel Bottom Channel Readout Strip
    this.container.appendChild(el('rect', { x: 1148, y: 1004, width: 552, height: 24, rx: 4, fill: '#061433' }));
    const addReadout = (rx, color, label) => {
      this.container.appendChild(el('rect', { x: rx, y: 1011, width: 8, height: 8, rx: 2, fill: color }));
      const txt = el('text', { x: rx + 12, y: 1019, class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: color }, [label]);
      this.container.appendChild(txt);
      return txt;
    };

    this.refs.legVin = addReadout(1158, '#fbbf24', 'CH1: 0.0V');
    this.refs.legVpos = addReadout(1272, '#08b2f5', 'OUT+: 0.0V');
    this.refs.legVneg = addReadout(1392, '#a5b4fc', 'OUT−: 0.0V');
    this.refs.legVout = addReadout(1514, '#ffffff', 'DIFF: 0.0V');
    this.refs.scaleLabel = el('text', { x: 1692, y: 1019, 'text-anchor': 'end', class: 'bp-mono', 'font-size': 10, fill: '#7dd3fc' }, [
      '4.5 CYC',
    ]);
    this.container.appendChild(this.refs.scaleLabel);

    // 5. Right Control Panel (x: 1726..1880)
    const drawKnob = (kx, ky, label, sub, ptrAngleDeg) => {
      this.container.appendChild(el('text', { x: kx, y: ky - 34, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#cbd5e1' }, [label]));
      this.container.appendChild(el('circle', { cx: kx, cy: ky, r: 26, fill: '#040b1d', stroke: '#1e3f7a', 'stroke-width': 2 }));
      this.container.appendChild(el('circle', { cx: kx, cy: ky, r: 19, fill: '#0c214a', stroke: '#00aeef', 'stroke-width': 1.4 }));
      this.container.appendChild(el('circle', { cx: kx, cy: ky, r: 9.5, fill: '#00aeef', stroke: '#040b1d', 'stroke-width': 1.2 }));
      const rad = (ptrAngleDeg * Math.PI) / 180;
      this.container.appendChild(
        el('line', {
          x1: kx + Math.cos(rad) * 10,
          y1: ky + Math.sin(rad) * 10,
          x2: kx + Math.cos(rad) * 23,
          y2: ky + Math.sin(rad) * 23,
          stroke: '#ffffff',
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
        }),
      );
      this.container.appendChild(el('text', { x: kx, y: ky + 38, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9, 'font-weight': 700, fill: '#7dd3fc' }, [sub]));
      return this.container.lastChild;
    };

    this.refs.voltsKnobLabel = drawKnob(1802, 728, 'VOLTS / DIV', '5 V/div', -45);
    this.refs.timeKnobLabel = drawKnob(1802, 834, 'TIME / DIV', '10 ms/div', 35);

    // Trigger & Power Indicator
    this.container.appendChild(el('rect', { x: 1742, y: 902, width: 120, height: 64, rx: 6, fill: '#040b1d', stroke: '#1e3f7a', 'stroke-width': 1.2 }));
    this.container.appendChild(el('text', { x: 1802, y: 920, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9.5, 'font-weight': 700, fill: '#94a3b8' }, ['A TRIGGER  //  AUTO']));
    this.container.appendChild(el('rect', { x: 1756, y: 930, width: 40, height: 20, rx: 3, fill: '#0b2252', stroke: '#334e73', 'stroke-width': 1 }));
    this.container.appendChild(el('text', { x: 1776, y: 944, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9, 'font-weight': 700, fill: '#cbd5e1' }, ['NORM']));
    this.container.appendChild(el('rect', { x: 1806, y: 930, width: 42, height: 20, rx: 3, fill: '#00aeef', stroke: '#38bdf8', 'stroke-width': 1 }));
    this.container.appendChild(el('text', { x: 1827, y: 944, 'text-anchor': 'middle', class: 'bp-mono', 'font-size': 9, 'font-weight': 700, fill: '#040b1d' }, ['AUTO']));

    this.refs.powerLed = el('circle', { cx: 1762, cy: 1002, r: 6.5, fill: '#00aeef', stroke: '#040b1d', 'stroke-width': 1.5 });
    this.container.appendChild(this.refs.powerLed);
    this.container.appendChild(el('text', { x: 1778, y: 1006, class: 'bp-mono', 'font-size': 10.5, 'font-weight': 700, fill: '#cbd5e1' }, ['POWER ON']));
  }

  // Graticule is 10 x 8 divisions with 0 V three divisions above the bottom edge.
  _voltsToY(volts, voltsPerDiv) {
    const { y, h } = this.plotBox;
    const vMax = 5 * voltsPerDiv;
    const vMin = -3 * voltsPerDiv;
    const frac = (vMax - volts) / (vMax - vMin);
    return y + Math.max(-0.04, Math.min(1.04, frac)) * h;
  }

  update(history, simState, powerOn) {
    // Auto-set 1-2-5 scales: 5 positive divisions hold ~3.15·Vp; 10 time divisions hold >= 5 AC cycles.
    const vDiv = niceStep((3.15 * simState.vp) / 5);
    const tDiv = niceStep(5 / simState.freq / 10);

    const zeroY = this._voltsToY(0, vDiv);
    const idealY = this._voltsToY(3 * simState.vp, vDiv);

    this.refs.zeroLine.setAttribute('y1', zeroY.toFixed(1));
    this.refs.zeroLine.setAttribute('y2', zeroY.toFixed(1));
    this.refs.idealLine.setAttribute('y1', idealY.toFixed(1));
    this.refs.idealLine.setAttribute('y2', idealY.toFixed(1));
    this.refs.yAxisZero.setAttribute('y', (zeroY + 3).toFixed(1));
    this.refs.yAxisTop.textContent = `+${5 * vDiv}V`;
    this.refs.yAxisBot.textContent = `${-3 * vDiv}V`;
    const tLabel = tDiv >= 1e-3 ? `${+(tDiv * 1e3).toPrecision(3)} ms/div` : `${+(tDiv * 1e6).toPrecision(3)} µs/div`;
    this.refs.scaleLabel.textContent = tLabel;
    this.refs.timeKnobLabel.textContent = tLabel;
    this.refs.voltsKnobLabel.textContent = `${vDiv} V/div`;

    this.refs.powerLed.setAttribute('fill', powerOn ? '#00aeef' : '#1e3a6d');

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
      const windowSpan = 10 * tDiv;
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
        if (s.t < tStart) continue;
        const px = x + ((s.t - tStart) / effectiveSpan) * w;
        ptsVin.push(`${px.toFixed(1)},${this._voltsToY(s.vSource, vDiv).toFixed(1)}`);
        ptsVpos.push(`${px.toFixed(1)},${this._voltsToY(s.vOutPos, vDiv).toFixed(1)}`);
        ptsVneg.push(`${px.toFixed(1)},${this._voltsToY(s.vOutNeg, vDiv).toFixed(1)}`);
        ptsVout.push(`${px.toFixed(1)},${this._voltsToY(s.vOut, vDiv).toFixed(1)}`);
      }

      const last = history[history.length - 1];
      const lx = x + ((last.t - tStart) / effectiveSpan) * w;
      ptsVin.push(`${lx.toFixed(1)},${this._voltsToY(last.vSource, vDiv).toFixed(1)}`);
      ptsVpos.push(`${lx.toFixed(1)},${this._voltsToY(last.vOutPos, vDiv).toFixed(1)}`);
      ptsVneg.push(`${lx.toFixed(1)},${this._voltsToY(last.vOutNeg, vDiv).toFixed(1)}`);
      ptsVout.push(`${lx.toFixed(1)},${this._voltsToY(last.vOut, vDiv).toFixed(1)}`);

      this.refs.chVin.setAttribute('points', ptsVin.join(' '));
      this.refs.chVpos.setAttribute('points', ptsVpos.join(' '));
      this.refs.chVneg.setAttribute('points', ptsVneg.join(' '));
      this.refs.chVout.setAttribute('points', ptsVout.join(' '));

      this.refs.diffBar.setAttribute('x1', (lx - 3).toFixed(1));
      this.refs.diffBar.setAttribute('x2', (lx - 3).toFixed(1));
      this.refs.diffBar.setAttribute('y1', this._voltsToY(last.vOutPos, vDiv).toFixed(1));
      this.refs.diffBar.setAttribute('y2', this._voltsToY(last.vOutNeg, vDiv).toFixed(1));
    }

    this.refs.legVin.textContent = `CH1: ${simState.vSource.toFixed(1)}V`;
    this.refs.legVpos.textContent = `OUT+: ${simState.vOutPos.toFixed(1)}V`;
    this.refs.legVneg.textContent = `OUT−: ${simState.vOutNeg.toFixed(1)}V`;
    this.refs.legVout.textContent = `DIFF: ${simState.vOut.toFixed(1)}V`;
  }
}
