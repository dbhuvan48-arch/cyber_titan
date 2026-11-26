import { ArrowUpRight, Download, Film, Trash2 } from 'lucide-react';
import type { VideoAnalysisResult } from '../types/nemesis';
import { formatDuration, formatFileSize } from '../utils/videoFrames';

interface HistoryViewProps {
  items: VideoAnalysisResult[];
  activeId?: string;
  onSelectAnalysis: (analysis: VideoAnalysisResult) => void;
  onDeleteAnalysis: (id: string) => void;
  onGoToUpload: () => void;
}

function downloadJsonReport(item: VideoAnalysisResult) {
  const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${item.fileName.replace(/\.[^.]+$/, '')}-nemesis-x-report.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function HistoryView({
  items,
  activeId,
  onSelectAnalysis,
  onDeleteAnalysis,
  onGoToUpload,
}: HistoryViewProps) {
  if (items.length === 0) {
    return (
      <div className="glass-surface flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-slate-800/80 p-8 text-center">
        <Film className="mb-3 h-8 w-8 text-slate-500" />
        <h3 className="font-display text-base font-semibold text-slate-100">
          No Saved Video Analyses
        </h3>
        <p className="mt-1.5 max-w-md text-xs text-slate-400">
          Completed open-world video analyses, object records, complete stories, and extracted evidence frames are persisted to the intelligence database for review.
        </p>
        <button
          type="button"
          onClick={onGoToUpload}
          className="mt-4 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
        >
          Analyse First Video
        </button>
      </div>
    );
  }

  return (
    <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-100">
            Saved Analysis History
          </h2>
          <p className="text-xs text-slate-400">
            Load previous video intelligence reports, tracked objects, complete stories, and evidence frames
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {items.length} reports
        </span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-400">
              <th className="py-2.5 pr-4 font-medium">Recording</th>
              <th className="py-2.5 pr-4 font-medium">Analysed</th>
              <th className="py-2.5 pr-4 font-medium text-right">Duration</th>
              <th className="py-2.5 pr-4 font-medium text-right">Objects</th>
              <th className="py-2.5 pr-4 font-medium text-right">Events</th>
              <th className="py-2.5 pr-4 font-medium text-right">Unusual</th>
              <th className="py-2.5 pr-4 font-medium text-right">Confidence</th>
              <th className="py-2.5 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {items.map((item) => {
              const unusualCount = item.events.filter((e) => e.isUnusual).length;
              const objectCount = Array.isArray(item.trackedObjects) ? item.trackedObjects.length : 0;
              const isCurrent = item.id === activeId;
              return (
                <tr
                  key={item.id}
                  className={isCurrent ? 'bg-cyan-500/10' : 'hover:bg-slate-800/25'}
                >
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-100">{item.fileName}</div>
                    <div className="text-[11px] text-slate-500">
                      {formatFileSize(item.fileSizeBytes)} · {item.sensitivity} sensitivity
                    </div>
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums text-slate-400">
                    {new Date(item.analyzedAt).toLocaleString()}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-300">
                    {formatDuration(item.durationSeconds)}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-cyan-300">
                    {objectCount}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-200">
                    {item.events.length}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-amber-300">
                    {unusualCount}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-violet-300">
                    {Math.round(item.overallConfidence)}%
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectAnalysis(item)}
                        className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                      >
                        <span>{isCurrent ? 'Viewing' : 'Load'}</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadJsonReport(item)}
                        className="rounded-md border border-slate-800 p-1.5 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-200"
                        title="Export full JSON intelligence report"
                        aria-label={`Export JSON report for ${item.fileName}`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAnalysis(item.id)}
                        className="rounded-md border border-slate-800 p-1.5 text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                        aria-label={`Delete analysis ${item.fileName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
