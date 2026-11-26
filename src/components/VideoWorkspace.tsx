import {
  AlertCircle,
  CheckCircle2,
  FileVideo,
  Loader2,
  Play,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { AnalysisStageState, SensitivityMode, VideoAnalysisResult } from '../types/nemesis';
import { formatDuration, formatFileSize } from '../utils/videoFrames';

interface VideoWorkspaceProps {
  selectedFile: File | null;
  videoPreviewUrl: string | null;
  videoDuration: number;
  playableInBrowser: boolean;
  sensitivity: SensitivityMode;
  focusContext: string;
  stageState: AnalysisStageState;
  activeAnalysis: VideoAnalysisResult | null;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  onFileSelected: (file: File) => void;
  onSensitivityChange: (mode: SensitivityMode) => void;
  onFocusContextChange: (text: string) => void;
  onStartAnalysis: () => void;
}

const ACCEPTED_EXTENSIONS = ['.mp4', '.mov', '.avi', '.webm'];

export function VideoWorkspace({
  selectedFile,
  videoPreviewUrl,
  videoDuration,
  playableInBrowser,
  sensitivity,
  focusContext,
  stageState,
  activeAnalysis,
  videoRef,
  onFileSelected,
  onSensitivityChange,
  onFocusContextChange,
  onStartAnalysis,
}: VideoWorkspaceProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isProcessing =
    stageState.stage === 'uploading' ||
    stageState.stage === 'processing' ||
    stageState.stage === 'analyzing' ||
    stageState.stage === 'extracting_frames';

  const validateAndPick = (file: File) => {
    setLocalError(null);
    const lower = file.name.toLowerCase();
    const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!hasValidExt) {
      setLocalError('Unsupported format. Please select an MP4, MOV, AVI, or WebM video file.');
      return;
    }
    if (file.size > 500 * 1024 * 1024) {
      setLocalError('Video exceeds the 500 MB upload limit.');
      return;
    }
    onFileSelected(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) validateAndPick(file);
  };

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-stretch">
      {/* Left: Video Player / Dropzone */}
      <div className="glass-surface flex flex-col justify-between rounded-xl border border-slate-800/80 p-5 xl:col-span-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Video Input & Playback Viewport
            </h2>
            <p className="text-xs text-slate-400">
              Drag and drop MP4, MOV, AVI, or WebM recordings for full-sequence analysis
            </p>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept=".mp4,.mov,.avi,.webm,video/mp4,video/quicktime,video/x-msvideo,video/webm"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) validateAndPick(file);
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={isProcessing}
            onClick={() => inputRef.current?.click()}
            className="rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/50 hover:text-cyan-200 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {selectedFile ? 'Replace Video' : 'Select Video File'}
          </button>
        </div>

        {/* Dropzone or Active Video Player */}
        {!videoPreviewUrl ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => !isProcessing && inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`relative flex min-h-[300px] flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-lg border border-dashed p-8 text-center transition-colors ${
              isDragging
                ? 'border-cyan-400 bg-cyan-500/10'
                : 'border-slate-700/90 bg-[#070B16] hover:border-cyan-500/50'
            }`}
          >
            <img
              src="/src/assets/images/nemesis_hero_optic_1795635705060.jpg"
              alt="NEMESIS-X optical analysis grid"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-25"
            />
            <div className="relative z-10 flex max-w-md flex-col items-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-500/30 bg-slate-900/85 text-cyan-300">
                <UploadCloud className="h-6 w-6" />
              </div>
              <p className="font-display text-base font-semibold text-slate-100">
                Drop a video sequence here or click to browse
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                Supports MP4, MOV, AVI, and WebM up to 500 MB. NEMESIS-X analyses continuous visual and audio sequences without fixed event labels.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col justify-between gap-3">
            <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-black">
              {playableInBrowser ? (
                <video
                  ref={videoRef}
                  src={videoPreviewUrl}
                  controls
                  playsInline
                  className="aspect-video w-full bg-black object-contain"
                />
              ) : (
                <div className="flex aspect-video w-full flex-col items-center justify-center bg-[#070B16] p-6 text-center">
                  <FileVideo className="mb-3 h-10 w-10 text-cyan-300" />
                  <p className="text-sm font-medium text-slate-200">
                    Browser preview unavailable for this container codec
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    The file will still be uploaded and analysed directly by the Gemini multimodal engine.
                  </p>
                </div>
              )}
            </div>

            {selectedFile && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate font-medium text-slate-200">{selectedFile.name}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatFileSize(selectedFile.size)}</span>
                  {videoDuration > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-cyan-300">
                        {formatDuration(videoDuration)}
                      </span>
                    </>
                  )}
                </div>
                {activeAnalysis && (
                  <span className="text-emerald-400">Analysed with Gemini Multimodal</span>
                )}
              </div>
            )}
          </div>
        )}

        {!selectedFile && activeAnalysis && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2 text-xs text-cyan-200">
            <span>
              Viewing archived analysis: <strong className="font-semibold">{activeAnalysis.fileName}</strong> ({formatDuration(activeAnalysis.durationSeconds)} · {formatFileSize(activeAnalysis.fileSizeBytes)})
            </span>
            <span className="text-slate-400">Drop a video above to start a new analysis</span>
          </div>
        )}

        {(localError || stageState.stage === 'error') && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{localError || stageState.errorMessage}</span>
          </div>
        )}
      </div>

      {/* Right: Reasoning Parameters & Live Analysis Control */}
      <div className="glass-surface flex flex-col justify-between rounded-xl border border-slate-800/80 p-5 xl:col-span-5">
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Open-World Analysis Configuration
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Configure contextual anomaly sensitivity and optional scene context before running temporal, spatial, and semantic inference.
            </p>
          </div>

          {/* Sensitivity Mode Segmented Control */}
          <div>
            <label className="mb-2 block text-xs font-medium text-slate-300">
              Unseen Event Sensitivity
            </label>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-[#070B16] p-1">
              {(['balanced', 'high', 'strict'] as SensitivityMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => onSensitivityChange(mode)}
                  className={`rounded-md px-3 py-2 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                    sensitivity === mode
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 border border-transparent hover:text-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              {sensitivity === 'balanced' &&
                'Flags clear contextual deviations and unexpected multi-step sequences.'}
              {sensitivity === 'high' &&
                'Increases attention to subtle behavioral shifts and unusual object interactions.'}
              {sensitivity === 'strict' &&
                'Captures micro-anomalies, brief pauses, and minor environmental changes.'}
            </p>
          </div>

          {/* Optional Focus Context */}
          <div>
            <label htmlFor="focus-context" className="mb-2 block text-xs font-medium text-slate-300">
              Scene Context or Investigation Focus (Optional)
            </label>
            <textarea
              id="focus-context"
              rows={3}
              disabled={isProcessing}
              value={focusContext}
              onChange={(e) => onFocusContextChange(e.target.value)}
              placeholder="Example: Warehouse loading bay after hours; note unexpected equipment interactions or deviations from standard workflow."
              className="w-full rounded-lg border border-slate-800 bg-[#070B16] px-3 py-2.5 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/60 focus:outline-none"
            />
          </div>

          {/* Live Progress Feedback */}
          {stageState.stage !== 'idle' && (
            <div className="rounded-lg border border-slate-800 bg-[#070B16] p-3.5">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <span className="flex items-center gap-2 font-medium text-slate-200">
                  {isProcessing && <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />}
                  {stageState.stage === 'complete' && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  )}
                  {stageState.stage === 'error' && (
                    <AlertCircle className="h-3.5 w-3.5 text-rose-400" />
                  )}
                  <span>{stageState.statusLabel}</span>
                </span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {stageState.progress}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-300 ${
                    stageState.stage === 'error'
                      ? 'bg-rose-500'
                      : stageState.stage === 'complete'
                        ? 'bg-emerald-400'
                        : 'bg-gradient-to-r from-cyan-400 to-violet-500'
                  }`}
                  style={{ width: `${Math.max(4, stageState.progress)}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-800/80">
          <button
            type="button"
            disabled={!selectedFile || isProcessing}
            onClick={onStartAnalysis}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-400 via-cyan-500 to-violet-600 px-5 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
          >
            {isProcessing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analysing Video Sequence...</span>
              </>
            ) : activeAnalysis ? (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Re-Analyse Video</span>
              </>
            ) : (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span>Analyse Video</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
