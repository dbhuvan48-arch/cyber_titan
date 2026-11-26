export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '00:00';
  const rounded = Math.floor(totalSeconds);
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secs = rounded % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function parseTimestampToSeconds(ts: string): number {
  const parts = ts.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return parts[0] || 0;
}

export async function extractVideoMetadata(
  file: File
): Promise<{ durationSeconds: number; width: number; height: number; playableInBrowser: boolean }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;

      const timeout = window.setTimeout(() => {
        resolve({ durationSeconds: 0, width: 0, height: 0, playableInBrowser: false });
      }, 4500);

      video.onloadedmetadata = () => {
        window.clearTimeout(timeout);
        resolve({
          durationSeconds: Number.isFinite(video.duration) ? video.duration : 0,
          width: video.videoWidth || 0,
          height: video.videoHeight || 0,
          playableInBrowser: true,
        });
      };

      video.onerror = () => {
        window.clearTimeout(timeout);
        resolve({ durationSeconds: 0, width: 0, height: 0, playableInBrowser: false });
      };

      video.src = objectUrl;
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractFramesAtTimestamps(
  videoUrl: string,
  targets: Array<{ id: string; timestampSeconds: number }>,
  maxFrames = 16
): Promise<Record<string, string>> {
  const results: Record<string, string> = {};
  if (!videoUrl || targets.length === 0) return results;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.preload = 'auto';

  const loaded = await new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => resolve(false), 6000);
    video.onloadeddata = () => {
      window.clearTimeout(timer);
      resolve(video.videoWidth > 0 && video.videoHeight > 0);
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      resolve(false);
    };
    video.src = videoUrl;
  });

  if (!loaded) {
    return results;
  }

  const canvas = document.createElement('canvas');
  const targetWidth = Math.min(640, video.videoWidth || 640);
  const aspect = (video.videoHeight || 360) / (video.videoWidth || 640);
  canvas.width = targetWidth;
  canvas.height = Math.max(180, Math.round(targetWidth * aspect));
  const ctx = canvas.getContext('2d');
  if (!ctx) return results;

  const limitedTargets = targets.slice(0, maxFrames);
  const safeDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;

  for (const item of limitedTargets) {
    const clampedTime =
      safeDuration > 0
        ? Math.min(Math.max(0.05, item.timestampSeconds), Math.max(0.05, safeDuration - 0.1))
        : Math.max(0, item.timestampSeconds);

    const frameUrl = await new Promise<string | null>((resolve) => {
      const seekTimeout = window.setTimeout(() => resolve(null), 2500);
      video.onseeked = () => {
        window.clearTimeout(seekTimeout);
        try {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.78));
        } catch {
          resolve(null);
        }
      };
      video.onerror = () => {
        window.clearTimeout(seekTimeout);
        resolve(null);
      };
      video.currentTime = clampedTime;
    });

    if (frameUrl) {
      results[item.id] = frameUrl;
    }
  }

  video.src = '';
  return results;
}
