import { Menu, Upload } from 'lucide-react';
import type { NavSection } from '../types/nemesis';
import { formatDuration } from '../utils/videoFrames';

interface TopBarProps {
  activeSection: NavSection;
  activeVideoName?: string;
  activeDurationSeconds?: number;
  onOpenMobileMenu: () => void;
  onNewAnalysisClick: () => void;
}

const SECTION_LABELS: Record<NavSection, string> = {
  overview: 'Overview',
  analysis: 'Video Analysis',
  timeline: 'Event Timeline',
  objects: 'Object Intelligence',
  anomalies: 'Anomaly Detection',
  assistant: 'AI Assistant',
  evidence: 'Evidence Gallery',
  story: 'Complete Video Story',
  history: 'Analysis History',
  settings: 'Settings',
};

export function TopBar({
  activeSection,
  activeVideoName,
  activeDurationSeconds,
  onOpenMobileMenu,
  onNewAnalysisClick,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-slate-800/80 bg-[#060913]/90 px-4 py-3.5 backdrop-blur-md sm:px-6">
      {/* Zone 1: Mobile Menu + Breadcrumb Title */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="rounded-lg border border-slate-800 p-2 text-slate-300 hover:bg-slate-800/60 hover:text-white lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-4 w-4" />
        </button>
        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="font-display font-semibold text-slate-400 whitespace-nowrap shrink-0">
            NEMESIS-X
          </span>
          <span className="text-slate-600" aria-hidden="true">
            /
          </span>
          <h1 className="truncate font-display font-semibold text-slate-100">
            {SECTION_LABELS[activeSection]}
          </h1>
        </div>
      </div>

      {/* Zone 2: Quiet Active Recording Context */}
      {activeVideoName ? (
        <div className="hidden min-w-0 items-center gap-2 text-xs text-slate-400 md:flex">
          <span className="max-w-[260px] truncate text-slate-300">{activeVideoName}</span>
          {typeof activeDurationSeconds === 'number' && activeDurationSeconds > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-400">
                {formatDuration(activeDurationSeconds)}
              </span>
            </>
          )}
        </div>
      ) : (
        <div className="hidden text-xs text-slate-500 md:block">
          No active recording loaded
        </div>
      )}

      {/* Zone 3: Primary Action */}
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={onNewAnalysisClick}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5 text-white" />
          <span>Upload Video</span>
        </button>
      </div>
    </header>
  );
}
