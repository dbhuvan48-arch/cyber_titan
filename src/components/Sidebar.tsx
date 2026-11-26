import {
  Activity,
  AlertTriangle,
  BookOpen,
  Bot,
  Box,
  Clock,
  Film,
  History,
  Images,
  LayoutDashboard,
  Settings,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/nemesis';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  historyCount: number;
  hasActiveAnalysis: boolean;
  unusualCount: number;
  objectCount: number;
  evidenceCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'analysis', label: 'Video Analysis', icon: Film },
  { id: 'timeline', label: 'Event Timeline', icon: Clock },
  { id: 'objects', label: 'Object Intelligence', icon: Box },
  { id: 'anomalies', label: 'Anomaly Detection', icon: AlertTriangle },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'evidence', label: 'Evidence Gallery', icon: Images },
  { id: 'story', label: 'Complete Video Story', icon: BookOpen },
  { id: 'history', label: 'Analysis History', icon: History },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  historyCount,
  hasActiveAnalysis,
  unusualCount,
  objectCount,
  evidenceCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNav = (id: NavSection) => {
    onSelectSection(id);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800/80 bg-[#080D1B] transition-transform duration-200 ease-out lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-400/30 bg-gradient-to-br from-cyan-500/20 via-slate-900 to-violet-600/25">
              <Activity className="h-5 w-5 text-cyan-300" />
            </div>
            <div className="min-w-0">
              <div className="font-display text-base font-bold tracking-tight text-slate-50">
                NEMESIS-X
              </div>
              <div className="truncate text-[11px] text-slate-400">
                Open-World Video Intelligence
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800/70 hover:text-slate-100 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`group flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
                  isActive
                    ? 'bg-gradient-to-r from-cyan-500/15 to-violet-500/10 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-400 border border-transparent hover:bg-slate-800/45 hover:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? 'text-cyan-300' : 'text-slate-500 group-hover:text-slate-300'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>

                {item.id === 'objects' && hasActiveAnalysis && objectCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-cyan-300">
                    {objectCount}
                  </span>
                )}
                {item.id === 'anomalies' && hasActiveAnalysis && unusualCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-amber-300">
                    {unusualCount}
                  </span>
                )}
                {item.id === 'evidence' && hasActiveAnalysis && evidenceCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-slate-400">
                    {evidenceCount}
                  </span>
                )}
                {item.id === 'history' && historyCount > 0 && (
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {historyCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Tagline Footer */}
        <div className="border-t border-slate-800/80 px-5 py-4">
          <p className="text-xs leading-relaxed text-slate-400">
            Understanding Events That Have Never Been Seen Before.
          </p>
        </div>
      </aside>
    </>
  );
}
