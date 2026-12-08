/**
 * Smooth 2D SVG camera controller for #camera-world.
 * Handles both scripted documentary camera poses and damped interactive pan/zoom.
 */

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function easeInOutCubic(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Frames the entire 1920x1080 composition (circuit rig + instrument row) so scripted
 * presets like Segment C can zoom onto HUD instruments such as the oscilloscope.
 */
export class StageFramer {
  constructor(stageGroup) {
    this.group = stageGroup;
  }

  apply({ cx, cy, zoom }) {
    const z = Math.max(1, zoom);
    const x = clamp(cx, 960 / z, 1920 - 960 / z);
    const y = clamp(cy, 540 / z, 1080 - 540 / z);
    this.group.setAttribute(
      'transform',
      `translate(960, 540) scale(${z.toFixed(4)}) translate(${(-x).toFixed(2)}, ${(-y).toFixed(2)})`,
    );
  }

  reset() {
    this.group.removeAttribute('transform');
  }
}

export class CameraController {
  constructor(worldGroup, svgElement) {
    this.worldGroup = worldGroup;
    this.svg = svgElement;

    this.defaultPose = { cx: 960, cy: 385, zoom: 1.0, vpY: 385 };
    this.current = { ...this.defaultPose };
    this.target = { ...this.defaultPose };

    this.interactiveEnabled = false;
    this.isDragging = false;
    this.dragMoved = false;
    this.lastClient = { x: 0, y: 0 };

    this._bindPointerHandlers();
    this.applyImmediate(this.defaultPose);
  }

  setInteractive(enabled) {
    this.interactiveEnabled = enabled;
    if (!enabled) {
      this.isDragging = false;
    }
  }

  setTarget(pose) {
    this.target = {
      cx: clamp(pose.cx, 250, 1680),
      cy: clamp(pose.cy, 120, 680),
      zoom: clamp(pose.zoom, 0.72, 2.6),
      vpY: pose.vpY ?? 385,
    };
  }

  applyImmediate(pose) {
    this.current = { ...pose };
    this.target = { ...pose };
    this._writeTransform();
  }

  focusComponent(cx, cy, zoom = 1.45) {
    this.setTarget({ cx, cy, zoom, vpY: 370 });
  }

  resetView() {
    this.setTarget(this.defaultPose);
  }

  update(dtSeconds) {
    // Exponential frame-rate-independent damping for silky Lab mode pan/zoom.
    const alpha = 1 - Math.exp(-9.5 * Math.min(dtSeconds, 0.05));
    this.current.cx += (this.target.cx - this.current.cx) * alpha;
    this.current.cy += (this.target.cy - this.current.cy) * alpha;
    this.current.zoom += (this.target.zoom - this.current.zoom) * alpha;
    this.current.vpY += (this.target.vpY - this.current.vpY) * alpha;
    this._writeTransform();
  }

  _writeTransform() {
    const vpX = 960;
    const { cx, cy, zoom, vpY } = this.current;
    this.worldGroup.setAttribute(
      'transform',
      `translate(${vpX.toFixed(2)}, ${vpY.toFixed(2)}) scale(${zoom.toFixed(4)}) translate(${(-cx).toFixed(2)}, ${(-cy).toFixed(2)})`,
    );
  }

  _bindPointerHandlers() {
    this.svg.addEventListener(
      'wheel',
      (event) => {
        if (!this.interactiveEnabled) return;
        event.preventDefault();
        const factor = event.deltaY < 0 ? 1.12 : 0.89;
        this.setTarget({
          ...this.target,
          zoom: clamp(this.target.zoom * factor, 0.75, 2.5),
        });
      },
      { passive: false },
    );

    this.svg.addEventListener('pointerdown', (event) => {
      if (!this.interactiveEnabled) return;
      if (event.button !== 0) return;
      this.isDragging = true;
      this.dragMoved = false;
      this.lastClient = { x: event.clientX, y: event.clientY };
    });

    window.addEventListener('pointermove', (event) => {
      if (!this.isDragging || !this.interactiveEnabled) return;
      const dxPx = event.clientX - this.lastClient.x;
      const dyPx = event.clientY - this.lastClient.y;
      if (Math.hypot(dxPx, dyPx) > 4) {
        this.dragMoved = true;
      }
      this.lastClient = { x: event.clientX, y: event.clientY };

      const rect = this.svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgPerPx = 1920 / rect.width;
      const worldDx = (dxPx * svgPerPx) / this.target.zoom;
      const worldDy = (dyPx * svgPerPx) / this.target.zoom;

      this.setTarget({
        ...this.target,
        cx: this.target.cx - worldDx,
        cy: this.target.cy - worldDy,
      });
    });

    window.addEventListener('pointerup', () => {
      this.isDragging = false;
    });
  }
}
