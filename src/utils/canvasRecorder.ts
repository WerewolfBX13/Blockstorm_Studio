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

interface SupportedVideoFormat {
  mimeType: string;
  extension: 'webm' | 'mp4';
}

function pickSupportedVideoFormat(): SupportedVideoFormat {
  if (typeof MediaRecorder === 'undefined') {
    return { mimeType: '', extension: 'webm' };
  }
  const candidates: SupportedVideoFormat[] = [
    { mimeType: 'video/webm;codecs=vp9', extension: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', extension: 'webm' },
    { mimeType: 'video/webm', extension: 'webm' },
    { mimeType: 'video/mp4;codecs=h264', extension: 'mp4' },
    { mimeType: 'video/mp4', extension: 'mp4' },
  ];
  for (const candidate of candidates) {
    if (
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(candidate.mimeType)
    ) {
      return candidate;
    }
  }
  return { mimeType: '', extension: 'webm' };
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
    onError('Video capture is not supported in this mobile browser.');
    return null;
  }
  if (typeof MediaRecorder === 'undefined') {
    onError('Video preview recording is not supported in this browser.');
    return null;
  }

  let stream: MediaStream;
  try {
    stream = canvas.captureStream(fps);
  } catch (err) {
    onError(err instanceof Error ? err.message : 'Unable to capture 3D viewport stream.');
    return null;
  }

  const { mimeType, extension } = pickSupportedVideoFormat();
  let recorder: MediaRecorder;
  try {
    recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 })
      : new MediaRecorder(stream);
  } catch (err) {
    stream.getTracks().forEach((t) => t.stop());
    onError(err instanceof Error ? err.message : 'Failed to initialize video recorder.');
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
    onError('Recording failed while encoding preview video.');
  };

  recorder.onstop = () => {
    if (finished) return;
    finished = true;
    cleanup();
    onProgress?.(1);
    const resolvedMime = mimeType || recorder.mimeType || (extension === 'mp4' ? 'video/mp4' : 'video/webm');
    const resolvedExt = resolvedMime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type: resolvedMime });
    const safeSlug = (filenameBase.split(':').pop() || 'preview').replace(/[^a-z0-9_-]/gi, '_');
    const filename = `${safeSlug}.preview.${resolvedExt}`;
    triggerBlobDownload(blob, filename);
    onComplete(filename, blob.size);
  };

  try {
    recorder.start(100);
  } catch (err) {
    cleanup();
    onError(err instanceof Error ? err.message : 'Unable to start video recording.');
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
