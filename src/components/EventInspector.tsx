import { AlertTriangle, CheckCircle2, Clock, Eye, HelpCircle, Search, ShieldAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { EventClassification, VideoEvent } from '../types/nemesis';

export type EventFilterMode = 'all' | 'anomalies' | EventClassification;

interface EventInspectorProps {
  events: VideoEvent[];
  defaultFilter?: EventFilterMode;
  anomalyThreshold: number;
  onSeekTimestamp: (seconds: number) => void;
  onOpenFrameModal: (event: VideoEvent) => void;
}

const CLASSIFICATION_LABELS: Record<EventClassification, string> = {
  normal_event: 'Normal Event',
  unusual_event: 'Unusual Event',
  potentially_dangerous: 'Potentially Dangerous Event',
  uncertain_event: 'Uncertain Event',
};

function isUnusualEvent(ev: VideoEvent, anomalyThreshold: number): boolean {
  return (
    ev.classification === 'unusual_event' ||
    (ev.isUnusual && ev.classification !== 'potentially_dangerous' && ev.classification !== 'uncertain_event') ||
    (ev.anomalyScore >= anomalyThreshold && ev.classification === 'normal_event')
  );
}

function isDangerousEvent(ev: VideoEvent): boolean {
  return (
    ev.classification === 'potentially_dangerous' ||
    ev.dangerLevel === 'high' ||
    ev.dangerLevel === 'moderate'
  );
}

function isUncertainEvent(ev: VideoEvent): boolean {
  return ev.isUncertain || ev.classification === 'uncertain_event';
}

export function EventInspector({
  events,
  defaultFilter = 'all',
  anomalyThreshold,
  onSeekTimestamp,
  onOpenFrameModal,
}: EventInspectorProps) {
  const [filter, setFilter] = useState<EventFilterMode>(defaultFilter);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (filter === 'anomalies') {
        if (!isUnusualEvent(ev, anomalyThreshold) && !isDangerousEvent(ev) && !isUncertainEvent(ev)) {
          return false;
        }
      } else if (filter === 'unusual_event') {
        if (!isUnusualEvent(ev, anomalyThreshold)) return false;
      } else if (filter === 'potentially_dangerous') {
        if (!isDangerousEvent(ev)) return false;
      } else if (filter === 'uncertain_event') {
        if (!isUncertainEvent(ev)) return false;
      } else if (filter !== 'all' && ev.classification !== filter) {
        return false;
      }

      if (!q) return true;
      const objText = ev.objectsInvolved
        .map((o) => `${o.objectId} ${o.name} ${o.color}`)
        .join(' ')
        .toLowerCase();

      return (
        ev.title.toLowerCase().includes(q) ||
        ev.detailedStory.toLowerCase().includes(q) ||
        ev.whyDetected.toLowerCase().includes(q) ||
        ev.timestamp.toLowerCase().includes(q) ||
        objText.includes(q)
      );
    });
  }, [events, filter, searchQuery, anomalyThreshold]);

  const counts = useMemo(() => {
    const anomaliesCount = events.filter(
      (e) => isUnusualEvent(e, anomalyThreshold) || isDangerousEvent(e) || isUncertainEvent(e)
    ).length;
    return {
      all: events.length,
      anomalies: anomaliesCount,
      normal_event: events.filter((e) => e.classification === 'normal_event').length,
      unusual_event: events.filter((e) => isUnusualEvent(e, anomalyThreshold)).length,
      potentially_dangerous: events.filter((e) => isDangerousEvent(e)).length,
      uncertain_event: events.filter((e) => isUncertainEvent(e)).length,
    };
  }, [events, anomalyThreshold]);

  return (
    <section className="space-y-4">
      {/* Header & Filter Controls */}
      <div className="glass-surface flex flex-col justify-between gap-3 rounded-xl border border-slate-800/80 p-4 lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#070B16] p-1">
          {(
            [
              { id: 'all', label: `All Events (${counts.all})` },
              { id: 'anomalies', label: `Anomalies & Flags (${counts.anomalies})` },
              { id: 'normal_event', label: `Normal (${counts.normal_event})` },
              { id: 'unusual_event', label: `Unusual (${counts.unusual_event})` },
              { id: 'potentially_dangerous', label: `Potentially Dangerous (${counts.potentially_dangerous})` },
              { id: 'uncertain_event', label: `Uncertain (${counts.uncertain_event})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === tab.id
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 border border-transparent hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter events, objects, colours..."
            className="w-full rounded-lg border border-slate-800 bg-[#070B16] py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Story-Based Event Cards */}
      {filteredEvents.length === 0 ? (
        <div className="glass-surface rounded-xl border border-slate-800/80 p-8 text-center text-xs text-slate-400">
          No events match the selected classification or search query.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredEvents.map((ev) => {
            const isDanger =
              ev.classification === 'potentially_dangerous' ||
              ev.dangerLevel === 'high' ||
              ev.dangerLevel === 'moderate';
            const isUncertain = ev.isUncertain || ev.classification === 'uncertain_event';
            const isUnusual = ev.classification === 'unusual_event' || ev.isUnusual;

            const statusColorClass = isDanger
              ? 'text-rose-300'
              : isUncertain
                ? 'text-amber-300'
                : isUnusual
                  ? 'text-cyan-300'
                  : 'text-emerald-300';

            const StatusIcon = isDanger
              ? ShieldAlert
              : isUncertain
                ? HelpCircle
                : isUnusual
                  ? AlertTriangle
                  : CheckCircle2;

            return (
              <article
                key={ev.id}
                className="glass-surface rounded-xl border border-slate-800/80 p-5 transition-colors hover:border-slate-700"
              >
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Left: Story-Based Evidence Details */}
                  <div className="space-y-4 lg:col-span-8">
                    {/* Metadata Lead-in (Zero-Pill unboxed text with separators) */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onSeekTimestamp(ev.timestampSeconds)}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold tabular-nums text-cyan-300 hover:underline"
                        title="Jump video player to this event"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>{ev.timestamp}</span>
                      </button>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className={`inline-flex items-center gap-1.5 font-medium ${statusColorClass}`}>
                        <StatusIcon className="h-3.5 w-3.5" />
                        <span>{CLASSIFICATION_LABELS[ev.classification]}</span>
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span
                        className="font-mono tabular-nums text-slate-300"
                        title="AI-generated contextual deviation indicator (not a verified probability)"
                      >
                        Anomaly Indicator {Math.round(ev.anomalyScore)}/100
                      </span>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        AI Confidence {Math.round(ev.confidence)}%
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-semibold text-slate-50">
                      {ev.title}
                    </h3>

                    {isUncertain && (
                      <div className="rounded-lg border border-amber-500/35 bg-amber-950/25 px-3.5 py-2 text-xs font-semibold text-amber-200">
                        UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED.
                      </div>
                    )}

                    {/* Objects Involved (ID, Name, Visible Colour, Role) */}
                    {ev.objectsInvolved.length > 0 && (
                      <div className="rounded-lg border border-slate-800/90 bg-[#070B16] p-3.5">
                        <div className="mb-2 text-[11px] font-semibold text-slate-400">
                          Objects Involved
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {ev.objectsInvolved.map((obj, idx) => (
                            <div key={`${obj.objectId}-${idx}`} className="text-xs text-slate-300">
                              <span className="font-mono font-semibold text-cyan-300">
                                {obj.objectId}
                              </span>
                              <span className="text-slate-500"> · </span>
                              <span className="font-medium text-slate-100">{obj.name}</span>
                              <span className="text-slate-400">
                                {' '}
                                ({obj.color || 'Unknown'})
                              </span>
                              {obj.roleInEvent && (
                                <div className="mt-0.5 text-[11px] text-slate-400">
                                  {obj.roleInEvent}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Detailed Event Story (Directly Observed Narrative) */}
                    <div>
                      <div className="text-[11px] font-semibold text-cyan-300">
                        Detailed Event Story (Observed Sequence)
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-200 whitespace-pre-line">
                        {ev.detailedStory}
                      </p>
                    </div>

                    {/* Actions Performed & Object Interactions */}
                    {(ev.actionsPerformed.length > 0 || ev.objectInteractions.length > 0) && (
                      <div className="grid grid-cols-1 gap-3 border-t border-slate-800/70 pt-3 sm:grid-cols-2">
                        {ev.actionsPerformed.length > 0 && (
                          <div>
                            <div className="text-[11px] font-medium text-slate-400">
                              Actions Performed
                            </div>
                            <ul className="mt-1 space-y-1 text-xs text-slate-300">
                              {ev.actionsPerformed.map((act, idx) => (
                                <li key={idx}>• {act}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {ev.objectInteractions.length > 0 && (
                          <div>
                            <div className="text-[11px] font-medium text-slate-400">
                              Interactions Between Objects
                            </div>
                            <ul className="mt-1 space-y-1 text-xs text-slate-300">
                              {ev.objectInteractions.map((inter, idx) => (
                                <li key={idx}>• {inter}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {/* AI Interpretation vs Why Unusual */}
                    <div className="grid grid-cols-1 gap-3 border-t border-slate-800/70 pt-3 sm:grid-cols-2">
                      <div>
                        <div className="text-[11px] font-medium text-violet-300">
                          AI Interpretation (Separated from Direct Facts)
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {ev.aiInterpretation}
                        </p>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-400">
                          Why Detected / Unusualness Reasoning
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {ev.whyDetected}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Anomaly scores are AI-generated contextual deviation indicators, not verified probabilities.
                        </p>
                      </div>
                    </div>

                    {/* Temporal & Spatial Context */}
                    <div className="grid grid-cols-1 gap-3 border-t border-slate-800/70 pt-3 sm:grid-cols-2">
                      <div>
                        <div className="text-[11px] font-medium text-slate-400">Temporal Context</div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {ev.temporalContext}
                        </p>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-400">Spatial Context</div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {ev.spatialContext}
                        </p>
                      </div>
                    </div>

                    {ev.observations.length > 0 && (
                      <div className="border-t border-slate-800/70 pt-3">
                        <div className="text-[11px] font-medium text-slate-400">
                          Directly Observed Visual & Audio Evidence
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs text-slate-300">
                          {ev.observations.map((obs, idx) => (
                            <li key={idx}>• {obs}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {ev.limitationsOrUncertainty && (
                      <div className="text-[11px] leading-relaxed text-slate-400">
                        <span className="font-medium text-slate-300">Evidence Note: </span>
                        <span>{ev.limitationsOrUncertainty}</span>
                      </div>
                    )}
                  </div>

                  {/* Right: Extracted Supporting Video Evidence Frame */}
                  <div className="flex flex-col justify-between lg:col-span-4">
                    {ev.frameDataUrl ? (
                      <div className="space-y-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenFrameModal(ev)}
                          className="group relative aspect-video w-full overflow-hidden rounded-lg border border-slate-800 bg-black text-left focus-visible:outline-2 focus-visible:outline-cyan-400"
                        >
                          <img
                            src={ev.frameDataUrl}
                            alt={`Video frame at ${ev.timestamp} for ${ev.title}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                          <div className="absolute right-2.5 bottom-2 left-2.5 flex items-center justify-between text-xs">
                            <span className="font-mono tabular-nums text-cyan-200">
                              Evidence · {ev.timestamp}
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-200">
                              <Eye className="h-3.5 w-3.5" />
                              <span>Inspect</span>
                            </span>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onSeekTimestamp(ev.timestampSeconds)}
                          className="w-full rounded-lg border border-slate-800 bg-[#070B16] px-3 py-2 font-mono text-xs text-cyan-300 transition-colors hover:border-cyan-500/40 hover:bg-cyan-500/10"
                        >
                          Jump Video to {ev.timestamp}
                        </button>
                      </div>
                    ) : (
                      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-lg border border-slate-800 bg-[#070B16] p-4 text-center">
                        <Clock className="mb-2 h-5 w-5 text-slate-500" />
                        <span className="text-xs text-slate-400">
                          Frame preview unavailable for this container
                        </span>
                        <button
                          type="button"
                          onClick={() => onSeekTimestamp(ev.timestampSeconds)}
                          className="mt-2 font-mono text-xs text-cyan-300 hover:underline"
                        >
                          Jump to {ev.timestamp}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
