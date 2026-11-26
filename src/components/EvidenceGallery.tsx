import { Clock, Film, Play, X } from 'lucide-react';
import type { EventClassification, VideoEvent } from '../types/nemesis';

interface EvidenceGalleryProps {
  events: VideoEvent[];
  selectedModalEvent: VideoEvent | null;
  onSelectModalEvent: (ev: VideoEvent | null) => void;
  onSeekTimestamp: (seconds: number) => void;
}

const CATEGORY_TEXT: Record<EventClassification, string> = {
  normal_event: 'Normal Event',
  unusual_event: 'Unusual Event',
  potentially_dangerous: 'Potentially Dangerous',
  uncertain_event: 'Uncertain Event',
};

export function EvidenceGallery({
  events,
  selectedModalEvent,
  onSelectModalEvent,
  onSeekTimestamp,
}: EvidenceGalleryProps) {
  const frameEvents = events.filter((e) => Boolean(e.frameDataUrl));

  return (
    <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-100">
            Video Evidence Gallery
          </h3>
          <p className="text-xs text-slate-400">
            Actual frames extracted from the uploaded recording. Click any frame to inspect evidence or jump directly to its timestamp.
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-400">
          {frameEvents.length} captured frames
        </span>
      </div>

      {frameEvents.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-800 bg-[#070B16] py-10 text-center">
          <Film className="mb-2 h-6 w-6 text-slate-500" />
          <p className="text-xs text-slate-400">
            Authentic video evidence frames will appear here once a playable recording is analysed.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {frameEvents.map((ev) => {
            const objList = ev.objectsInvolved
              .map((o) => `${o.objectId} (${o.name}${o.color && o.color !== 'Unknown' ? `, ${o.color}` : ''})`)
              .join(' · ');

            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between overflow-hidden rounded-lg border border-slate-800/90 bg-[#070B16] transition-colors hover:border-cyan-500/50"
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onSelectModalEvent(ev)}
                    className="group relative block aspect-video w-full overflow-hidden bg-black text-left focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    <img
                      src={ev.frameDataUrl}
                      alt={`Evidence frame at ${ev.timestamp} — ${ev.title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <div className="absolute right-2.5 bottom-2 left-2.5 flex items-center justify-between font-mono text-[11px] tabular-nums">
                      <span className="text-cyan-300">{ev.timestamp}</span>
                      <span className="text-slate-200">
                        Conf {Math.round(ev.confidence)}%
                      </span>
                    </div>
                  </button>

                  <div className="space-y-1.5 p-3">
                    <div className="text-[11px] font-medium text-slate-400">
                      {CATEGORY_TEXT[ev.classification]}
                    </div>
                    <div className="truncate text-xs font-semibold text-slate-100">{ev.title}</div>
                    {objList && (
                      <div className="line-clamp-1 font-mono text-[11px] text-cyan-300/90">
                        {objList}
                      </div>
                    )}
                    <div className="line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                      {ev.detailedStory}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-slate-800/70 px-3 py-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onSeekTimestamp(ev.timestampSeconds)}
                    className="inline-flex items-center gap-1 font-mono text-cyan-300 hover:underline"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    <span>Jump to frame</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectModalEvent(ev)}
                    className="text-slate-400 hover:text-slate-100"
                  >
                    Details
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Frame Inspection Lightbox */}
      {selectedModalEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Evidence frame inspection for ${selectedModalEvent.title}`}
        >
          <div className="glass-surface-elevated max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-slate-700/80 p-5 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-cyan-300">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{selectedModalEvent.timestamp}</span>
                  <span className="text-slate-500">·</span>
                  <span>{CATEGORY_TEXT[selectedModalEvent.classification]}</span>
                  <span className="text-slate-500">·</span>
                  <span>Anomaly Indicator {Math.round(selectedModalEvent.anomalyScore)}/100</span>
                  <span className="text-slate-500">·</span>
                  <span>Confidence {Math.round(selectedModalEvent.confidence)}%</span>
                </div>
                <h4 className="mt-1 font-display text-lg font-semibold text-slate-50">
                  {selectedModalEvent.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => onSelectModalEvent(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
                aria-label="Close frame inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedModalEvent.frameDataUrl && (
              <div className="mb-4 overflow-hidden rounded-lg border border-slate-800 bg-black">
                <img
                  src={selectedModalEvent.frameDataUrl}
                  alt={selectedModalEvent.title}
                  referrerPolicy="no-referrer"
                  className="max-h-[420px] w-full object-contain"
                />
              </div>
            )}

            <div className="space-y-3 text-xs leading-relaxed">
              {selectedModalEvent.objectsInvolved.length > 0 && (
                <div>
                  <span className="font-semibold text-slate-200">Objects Involved: </span>
                  <span className="text-slate-300">
                    {selectedModalEvent.objectsInvolved
                      .map((o) => `${o.objectId} (${o.name}, ${o.color || 'Unknown'})`)
                      .join(' · ')}
                  </span>
                </div>
              )}
              <div>
                <span className="font-semibold text-slate-200">Event Story: </span>
                <span className="text-slate-300">{selectedModalEvent.detailedStory}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-200">AI Interpretation: </span>
                <span className="text-slate-300">{selectedModalEvent.aiInterpretation}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-200">Detection Reasoning: </span>
                <span className="text-slate-300">{selectedModalEvent.whyDetected}</span>
              </div>
              {selectedModalEvent.observations.length > 0 && (
                <div>
                  <div className="mb-1 font-semibold text-slate-200">Observed Evidence:</div>
                  <ul className="space-y-1 text-slate-300">
                    {selectedModalEvent.observations.map((obs, idx) => (
                      <li key={idx}>• {obs}</li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedModalEvent.isUncertain && (
                <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 p-3 font-medium text-amber-200">
                  UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED.{' '}
                  {selectedModalEvent.limitationsOrUncertainty}
                </div>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-3 border-t border-slate-800 pt-4">
              <button
                type="button"
                onClick={() => {
                  onSeekTimestamp(selectedModalEvent.timestampSeconds);
                  onSelectModalEvent(null);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Jump Video to {selectedModalEvent.timestamp}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
