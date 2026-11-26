import type { AnalysisStageState, VideoAnalysisResult } from '../types/nemesis';
import { formatDuration } from '../utils/videoFrames';

interface KpiStripProps {
  analysis: VideoAnalysisResult | null;
  stageState: AnalysisStageState;
  pendingDurationSeconds: number;
}

export function KpiStrip({ analysis, stageState, pendingDurationSeconds }: KpiStripProps) {
  const durationVal = analysis?.durationSeconds || pendingDurationSeconds || 0;
  const objectsCount = analysis ? analysis.trackedObjects.length : 0;
  const eventsCount = analysis ? analysis.events.length : 0;
  const unusualCount = analysis
    ? analysis.events.filter((e) => e.classification === 'unusual_event' || (e.isUnusual && e.classification !== 'potentially_dangerous')).length
    : 0;
  const dangerousCount = analysis
    ? analysis.events.filter(
        (e) => e.classification === 'potentially_dangerous' || e.dangerLevel === 'high' || e.dangerLevel === 'moderate'
      ).length
    : 0;
  const uncertainCount = analysis
    ? analysis.events.filter((e) => e.isUncertain || e.classification === 'uncertain_event').length
    : 0;

  const progressPct =
    stageState.stage === 'idle'
      ? analysis
        ? 100
        : 0
      : stageState.stage === 'error'
        ? 0
        : stageState.progress;

  const confidenceVal = analysis ? Math.round(analysis.overallConfidence) : null;

  const items = [
    {
      label: 'Total Video Duration',
      value: durationVal > 0 ? formatDuration(durationVal) : '00:00',
      subtext: analysis ? `${analysis.mimeType.replace('video/', '').toUpperCase()} sequence` : 'Awaiting recording',
      accentClass: 'text-slate-50',
    },
    {
      label: 'Objects Identified',
      value: analysis ? String(objectsCount) : '—',
      subtext: analysis ? 'Tracked entities & IDs' : 'Open-world entity tracking',
      accentClass: 'text-cyan-300',
    },
    {
      label: 'Events Identified',
      value: analysis ? String(eventsCount) : '—',
      subtext: analysis
        ? `${analysis.semanticActivities.length} semantic activities`
        : 'Chronological story beats',
      accentClass: 'text-slate-100',
    },
    {
      label: 'Unusual Events',
      value: analysis ? String(unusualCount) : '—',
      subtext: analysis ? 'Contextual deviations' : 'Non-predefined discovery',
      accentClass: unusualCount > 0 ? 'text-cyan-300' : 'text-slate-100',
    },
    {
      label: 'Potentially Dangerous',
      value: analysis ? String(dangerousCount) : '—',
      subtext: analysis ? 'Verified hazard indicators' : 'Distinct from novelty',
      accentClass: dangerousCount > 0 ? 'text-rose-400' : 'text-slate-100',
    },
    {
      label: 'Uncertain Events',
      value: analysis ? String(uncertainCount) : '—',
      subtext: analysis ? 'Further review flagged' : 'Insufficient evidence guard',
      accentClass: uncertainCount > 0 ? 'text-amber-300' : 'text-slate-100',
    },
    {
      label: 'AI Confidence',
      value: confidenceVal !== null ? `${confidenceVal}%` : '—',
      subtext: analysis
        ? analysis.audioObserved
          ? 'Visual + audio grounded'
          : 'Visual sequence grounded'
        : 'Evidence-weighted',
      accentClass: 'text-violet-300',
    },
    {
      label: 'Analysis Progress',
      value: `${progressPct}%`,
      subtext:
        stageState.stage !== 'idle' && stageState.stage !== 'complete'
          ? stageState.statusLabel
          : analysis
            ? analysis.chunkedProcessingInfo?.usedChunking
              ? `Chunked (${analysis.chunkedProcessingInfo.chunkCount} windows)`
              : 'Reasoning complete'
            : 'Ready for upload',
      accentClass: stageState.stage === 'error' ? 'text-rose-400' : 'text-emerald-300',
    },
  ];

  return (
    <section aria-label="Key Intelligence Metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="glass-surface rounded-xl border border-slate-800/80 px-4 py-3.5"
        >
          <div className="text-xs font-medium text-slate-400">{item.label}</div>
          <div className={`mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${item.accentClass}`}>
            {item.value}
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">{item.subtext}</div>
        </div>
      ))}
    </section>
  );
}
