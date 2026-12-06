/**
 * 16:9 SVG-to-Canvas MediaRecorder video exporter.
 * Rasterizes the self-contained #stage-svg directly onto an offscreen 16:9 canvas
 * with zero DOM overlays and zero external-resource canvas tainting.
 */

const CANDIDATE_MIME_TYPES = [
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
  'video/webm',
  'video/mp4',
];

export function getSupportedVideoMimeType() {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const mime of CANDIDATE_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export class StageVideoRecorder {
  constructor(svgElement) {
    this.svg = svgElement;
    this.serializer = new XMLSerializer();
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.isRecording = false;
    this.cancelRequested = false;
    this.mediaRecorder = null;
    this.chunks = [];
  }

  async rasterizeSvgToCanvas(width, height) {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    const svgText = this.serializer.serializeToString(this.svg);
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    try {
      const img = new Image();
      img.decoding = 'sync';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = (err) => reject(new Error(`SVG rasterization failed: ${err?.message || 'load error'}`));
        img.src = url;
      });
      this.ctx.clearRect(0, 0, width, height);
      this.ctx.drawImage(img, 0, 0, width, height);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  _createRecorder(fps, width) {
    const mimeType = getSupportedVideoMimeType();
    if (mimeType === null) {
      throw new Error('MediaRecorder API is not supported in this browser.');
    }

    const stream = this.canvas.captureStream(fps);
    const options = {
      videoBitsPerSecond: width >= 1920 ? 8_000_000 : 4_500_000,
    };
    if (mimeType) {
      options.mimeType = mimeType;
    }

    const recorder = new MediaRecorder(stream, options);
    this.chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    return { recorder, stream, mimeType: recorder.mimeType || mimeType || 'video/webm' };
  }

  cancel() {
    this.cancelRequested = true;
  }

  async exportDocumentary({ duration, width = 1280, height = 720, fps = 24, onFrameStep, onProgress }) {
    if (this.isRecording) return;
    this.isRecording = true;
    this.cancelRequested = false;

    const totalFrames = Math.ceil(duration * fps);
    const frameMs = 1000 / fps;
    const { recorder, stream, mimeType } = this._createRecorder(fps, width);
    this.mediaRecorder = recorder;

    const stoppedPromise = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    // Draw initial frame before starting recorder.
    onFrameStep(0);
    await this.rasterizeSvgToCanvas(width, height);
    recorder.start(250);

    try {
      for (let frame = 0; frame <= totalFrames; frame += 1) {
        if (this.cancelRequested) break;
        const t0 = performance.now();
        const docTime = Math.min(duration, frame / fps);

        onFrameStep(docTime);
        await this.rasterizeSvgToCanvas(width, height);

        if (onProgress) {
          onProgress(frame / totalFrames, docTime);
        }

        const elapsed = performance.now() - t0;
        const waitMs = Math.max(0, frameMs - elapsed);
        if (waitMs > 1) {
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }
    } finally {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
      await stoppedPromise;
      stream.getTracks().forEach((tr) => tr.stop());
      this.isRecording = false;
      this.mediaRecorder = null;
    }

    if (!this.cancelRequested && this.chunks.length > 0) {
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(this.chunks, { type: mimeType });
      triggerDownload(blob, `voltage-tripler-documentary-${height}p.${ext}`);
      return { exported: true, bytes: blob.size, mimeType };
    }
    return { exported: false, bytes: 0, mimeType };
  }

  async startLiveRecording({ width = 1280, height = 720, fps = 24, onError }) {
    if (this.isRecording) return;
    this.isRecording = true;
    this.cancelRequested = false;

    const { recorder, stream, mimeType } = this._createRecorder(fps, width);
    this.mediaRecorder = recorder;
    this._liveStream = stream;
    this._liveMimeType = mimeType;

    await this.rasterizeSvgToCanvas(width, height);
    recorder.start(250);

    const frameMs = 1000 / fps;
    const pump = async () => {
      if (!this.isRecording || this.cancelRequested) return;
      const t0 = performance.now();
      try {
        await this.rasterizeSvgToCanvas(width, height);
      } catch (err) {
        if (onError) onError(err);
        await this.stopLiveRecording();
        return;
      }
      const waitMs = Math.max(4, frameMs - (performance.now() - t0));
      this._liveTimer = setTimeout(pump, waitMs);
    };
    this._liveTimer = setTimeout(pump, frameMs);
  }

  async stopLiveRecording() {
    if (!this.isRecording || !this.mediaRecorder) return null;
    this.isRecording = false;
    clearTimeout(this._liveTimer);

    const recorder = this.mediaRecorder;
    const stoppedPromise = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    await stoppedPromise;

    if (this._liveStream) {
      this._liveStream.getTracks().forEach((tr) => tr.stop());
    }

    const mimeType = this._liveMimeType || 'video/webm';
    this.mediaRecorder = null;
    this._liveStream = null;

    if (this.chunks.length > 0) {
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(this.chunks, { type: mimeType });
      triggerDownload(blob, `voltage-tripler-live-capture.${ext}`);
      return { exported: true, bytes: blob.size, mimeType };
    }
    return { exported: false, bytes: 0, mimeType };
  }
}
