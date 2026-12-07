export interface CanvasRecorderHandle {
  stop: () => void;
}

export interface StartCanvasRecordingOptions {
  canvas: HTMLCanvasElement;
  filenameBase: string;
  durationSec?: number; // If omitted or <= 0, records until manual stop()
  fps?: number;
  onProgress?: (progress01: number) => void;
  onComplete: (filename: string, sizeBytes: number) => void;
  onError: (message: string) => void;
}

function pickSupportedWebmMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function startCanvasWebmRecording(
  options: StartCanvasRecordingOptions
): CanvasRecorderHandle | null {
  const {
    canvas,
    filenameBase,
    durationSec = 0,
    fps = 30,
    onProgress,
    onComplete,
    onError,
  } = options;

  if (typeof canvas.captureStream !== 'function') {
    onError('Canvas captureStream is not supported in this browser.');
    return null;
  }
  if (typeof MediaRecorder === 'undefined') {
    onError('MediaRecorder WebM export is not supported in this browser.');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = canvas.captureStream(fps);
  } catch (err) {
    onError(err instanceof Error ? err.message : 'Unable to capture 3D viewport stream.');
    return null;
  }

  const mimeType = pickSupportedWebmMime();
  let recorder: MediaRecorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 })
      : new MediaRecorder(stream);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    onError(err instanceof Error ? err.message : 'Failed to initialize WebM MediaRecorder.');
    return null;
  }

  const chunks: BlobPart[] = [];
  let finished = false;
  let progressTimer = 0;
  let stopTimeout = 0;

  const cleanup = () => {
    window.clearInterval(progressTimer);
    window.clearTimeout(stopTimeout);
    stream.getTracks().forEach((t) => t.stop());
  };

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) {
      chunks.push(ev.data);
    }
  };

  recorder.onerror = () => {
    if (finished) return;
    finished = true;
    cleanup();
    onError('Recording failed while encoding WebM preview.');
  };

  recorder.onstop = () => {
    if (finished) return;
    finished = true;
    cleanup();
    onProgress?.(1);
    const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
    const safeSlug = (filenameBase.split(':').pop() || 'preview').replace(/[^a-z0-9_-]/gi, '_');
    const filename = `${safeSlug}.preview.webm`;
    triggerBlobDownload(blob, filename);
    onComplete(filename, blob.size);
  };

  try {
    recorder.start(100);
  } catch (err) {
    cleanup();
    onError(err instanceof Error ? err.message : 'Unable to start WebM recording.');
    return null;
  }

  const startedAt = performance.now();
  if (durationSec > 0) {
    const totalMs = Math.max(400, Math.round(durationSec * 1000));
    progressTimer = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      onProgress?.(Math.min(0.99, elapsed / totalMs));
    }, 60);

    stopTimeout = window.setTimeout(() => {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    }, totalMs);
  }

  return {
    stop: () => {
      if (finished) return;
      if (recorder.state !== 'inactive') {
        recorder.stop();
      } else {
        cleanup();
      }
    },
  };
}
