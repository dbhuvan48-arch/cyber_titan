import type { ChatMessage, SensitivityMode, VideoAnalysisResult } from '../types/nemesis';

export interface UploadedGeminiFile {
  fileName: string;
  fileUri: string;
  mimeType: string;
  state: string;
}

export function uploadVideoWithProgress(
  file: File,
  onProgress: (percent: number) => void
): Promise<UploadedGeminiFile> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos/upload', true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.round((event.loaded / event.total) * 100);
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed as UploadedGeminiFile);
        } else {
          reject(new Error(parsed.error || `Upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading video.'));
    };

    const formData = new FormData();
    formData.append('video', file);
    xhr.send(formData);
  });
}

export async function waitForGeminiFileActive(
  fileName: string,
  onStateChange?: (state: string) => void
): Promise<UploadedGeminiFile> {
  const maxAttempts = 120; // up to ~4 minutes for long recordings
  for (let i = 0; i < maxAttempts; i += 1) {
    const res = await fetch(`/api/videos/status?name=${encodeURIComponent(fileName)}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to check video processing status.');
    }
    if (onStateChange) {
      onStateChange(data.state);
    }
    if (data.state === 'ACTIVE') {
      return data as UploadedGeminiFile;
    }
    if (data.state === 'FAILED') {
      throw new Error(data.error || 'Gemini video processing failed. Try a standard MP4 or WebM file.');
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error('Video processing timed out. Try a shorter clip or check your connection.');
}

export async function analyzeVideoWithGemini(params: {
  fileUri: string;
  mimeType: string;
  fileName: string;
  durationSeconds: number;
  sensitivity: SensitivityMode;
  focusContext: string;
  strictUncertaintyMode: boolean;
}): Promise<
  Omit<
    VideoAnalysisResult,
    'id' | 'fileName' | 'fileSizeBytes' | 'durationSeconds' | 'analyzedAt' | 'geminiFileUri' | 'geminiFileName' | 'mimeType' | 'sensitivity'
  >
> {
  const res = await fetch('/api/videos/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Analysis failed (${res.status}).`);
  }
  return data;
}

export async function queryVideoAssistant(params: {
  message: string;
  history: ChatMessage[];
  analysis: VideoAnalysisResult;
}): Promise<{ reply: string; usedVideoDirectly: boolean }> {
  const compactContext = {
    fileName: params.analysis.fileName,
    durationSeconds: params.analysis.durationSeconds,
    executiveSummary: params.analysis.executiveSummary,
    sceneContext: params.analysis.sceneContext,
    completeStory: params.analysis.completeStory,
    temporalArc: params.analysis.temporalArc,
    spatialDynamics: params.analysis.spatialDynamics,
    semanticActivities: params.analysis.semanticActivities,
    trackedObjects: params.analysis.trackedObjects.map((o) => ({
      objectId: o.objectId,
      name: o.name,
      category: o.category,
      objectType: o.objectType,
      appearance: o.appearance,
      behavior: o.behavior,
      firstAppearance: o.firstAppearance,
      lastAppearance: o.lastAppearance,
      appearances: o.appearances,
    })),
    events: params.analysis.events.map((e) => ({
      title: e.title,
      timestamp: e.timestamp,
      classification: e.classification,
      isUnusual: e.isUnusual,
      isUncertain: e.isUncertain,
      dangerLevel: e.dangerLevel,
      anomalyScore: e.anomalyScore,
      confidence: e.confidence,
      objectsInvolved: e.objectsInvolved,
      actionsPerformed: e.actionsPerformed,
      objectInteractions: e.objectInteractions,
      detailedStory: e.detailedStory,
      aiInterpretation: e.aiInterpretation,
      whyDetected: e.whyDetected,
      observations: e.observations,
      limitationsOrUncertainty: e.limitationsOrUncertainty,
    })),
  };

  const res = await fetch('/api/videos/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      history: params.history.map((m) => ({ role: m.role, content: m.content })),
      fileUri: params.analysis.geminiFileUri,
      mimeType: params.analysis.mimeType,
      analysisContext: compactContext,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Assistant query failed (${res.status}).`);
  }
  return data;
}
