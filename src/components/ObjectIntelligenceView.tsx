import { Box, Clock, Compass, Eye, Layers, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { TrackedObject } from '../types/nemesis';

interface ObjectIntelligenceViewProps {
  objects: TrackedObject[];
  onSeekTimestamp: (seconds: number) => void;
}

type CategoryFilter = 'all' | 'person' | 'vehicle' | 'animal' | 'other';

function classifyObjectBucket(obj: TrackedObject): CategoryFilter {
  const hay = `${obj.category} ${obj.name} ${obj.objectType}`.toLowerCase();
  if (hay.includes('person') || hay.includes('pedestrian') || hay.includes('rider') || hay.includes('human') || hay.includes('worker')) {
    return 'person';
  }
  if (
    hay.includes('car') ||
    hay.includes('vehicle') ||
    hay.includes('motorcycle') ||
    hay.includes('bike') ||
    hay.includes('truck') ||
    hay.includes('bus') ||
    hay.includes('wheeler') ||
    hay.includes('forklift')
  ) {
    return 'vehicle';
  }
  if (hay.includes('animal') || hay.includes('dog') || hay.includes('cat') || hay.includes('bird')) {
    return 'animal';
  }
  return 'other';
}

export function ObjectIntelligenceView({
  objects,
  onSeekTimestamp,
}: ObjectIntelligenceViewProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedObject, setSelectedObject] = useState<TrackedObject | null>(null);

  const filteredObjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return objects.filter((obj) => {
      if (filter !== 'all' && classifyObjectBucket(obj) !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        obj.objectId.toLowerCase().includes(q) ||
        obj.name.toLowerCase().includes(q) ||
        obj.category.toLowerCase().includes(q) ||
        obj.appearance.color.toLowerCase().includes(q) ||
        obj.behavior.movementPattern.toLowerCase().includes(q)
      );
    });
  }, [objects, filter, searchQuery]);

  if (objects.length === 0) {
    return (
      <div className="glass-surface flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-slate-800/80 p-8 text-center">
        <Box className="mb-3 h-7 w-7 text-slate-500" />
        <h3 className="font-display text-base font-semibold text-slate-100">
          No Tracked Objects Recorded
        </h3>
        <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">
          Analyse a video sequence to identify objects, people, vehicles, and animals along with their appearance attributes, movement patterns, and chronological interactions.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filter & Search Bar */}
      <div className="glass-surface flex flex-col justify-between gap-3 rounded-xl border border-slate-800/80 p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#070B16] p-1">
          {[
            { id: 'all', label: `All Objects (${objects.length})` },
            {
              id: 'person',
              label: `People (${objects.filter((o) => classifyObjectBucket(o) === 'person').length})`,
            },
            {
              id: 'vehicle',
              label: `Vehicles (${objects.filter((o) => classifyObjectBucket(o) === 'vehicle').length})`,
            },
            {
              id: 'animal',
              label: `Animals (${objects.filter((o) => classifyObjectBucket(o) === 'animal').length})`,
            },
            {
              id: 'other',
              label: `Other Objects (${objects.filter((o) => classifyObjectBucket(o) === 'other').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id as CategoryFilter)}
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

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, object, or colour..."
            className="w-full rounded-lg border border-slate-800 bg-[#070B16] py-2 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
          />
        </div>
      </div>

      {/* Object Cards Grid */}
      {filteredObjects.length === 0 ? (
        <div className="glass-surface rounded-xl border border-slate-800/80 p-8 text-center text-xs text-slate-400">
          No identified objects match the active filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredObjects.map((obj) => {
            const isSelected = selectedObject?.objectId === obj.objectId;
            return (
              <article
                key={obj.objectId}
                className={`glass-surface flex flex-col justify-between rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-cyan-400/70 bg-cyan-950/10'
                    : 'border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div>
                  {/* Frame Preview */}
                  <button
                    type="button"
                    onClick={() => setSelectedObject(obj)}
                    className="group relative block aspect-video w-full overflow-hidden rounded-t-xl border-b border-slate-800/80 bg-[#070B16] text-left focus-visible:outline-2 focus-visible:outline-cyan-400"
                  >
                    {obj.frameDataUrl ? (
                      <img
                        src={obj.frameDataUrl}
                        alt={`${obj.objectId} — ${obj.name}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-[#060913] p-4">
                        <Box className="mb-1.5 h-6 w-6 text-slate-600" />
                        <span className="font-mono text-[11px] text-slate-500">
                          {obj.objectId} · {obj.firstAppearance}
                        </span>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                    <div className="absolute right-3 bottom-2.5 left-3 flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold tabular-nums text-cyan-300">
                        {obj.objectId}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-200">
                        <Eye className="h-3.5 w-3.5" />
                        <span>Chronology ({obj.appearances.length})</span>
                      </span>
                    </div>
                  </button>

                  {/* Card Body */}
                  <div className="space-y-3 p-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <span>{obj.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>Colour: {obj.appearance.color || 'Unknown'}</span>
                      </div>
                      <h3 className="mt-1 font-display text-base font-semibold text-slate-50">
                        {obj.name}
                      </h3>
                      {obj.objectType && obj.objectType !== obj.name && (
                        <div className="text-xs text-slate-400">{obj.objectType}</div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/70 pt-3 font-mono text-xs tabular-nums">
                      <button
                        type="button"
                        onClick={() => onSeekTimestamp(obj.firstAppearanceSeconds)}
                        className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
                      >
                        <Clock className="h-3 w-3" />
                        <span>First {obj.firstAppearance}</span>
                      </button>
                      <span className="text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <button
                        type="button"
                        onClick={() => onSeekTimestamp(obj.lastAppearanceSeconds)}
                        className="text-slate-300 hover:text-cyan-200 hover:underline"
                      >
                        Last {obj.lastAppearance}
                      </button>
                    </div>

                    <div className="text-xs leading-relaxed text-slate-300">
                      <span className="font-medium text-slate-400">Movement: </span>
                      <span>
                        {obj.behavior.movementDirection} — {obj.behavior.movementPattern}
                      </span>
                    </div>

                    {obj.associatedEventTitles.length > 0 && (
                      <div className="text-[11px] leading-relaxed text-slate-400">
                        <span className="font-medium text-slate-300">Associated Events: </span>
                        <span>{obj.associatedEventTitles.join(' · ')}</span>
                      </div>
                    )}

                    {obj.relatedObjectIds.length > 0 && (
                      <div className="text-[11px] font-mono text-slate-400">
                        <span className="font-sans font-medium text-slate-300">Related Objects: </span>
                        <span>{obj.relatedObjectIds.join(' · ')}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-800/70 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => setSelectedObject(obj)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs font-medium text-cyan-200 transition-colors hover:border-cyan-500/50 hover:bg-cyan-500/10"
                  >
                    Inspect Identification, Appearance & Behaviour
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Selected Object Chronological Inspector Modal */}
      {selectedObject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedObject.objectId} ${selectedObject.name} intelligence details`}
        >
          <div className="glass-surface-elevated max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700/80 p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-cyan-300">
                  <span>{selectedObject.objectId}</span>
                  <span className="text-slate-600">·</span>
                  <span>
                    {selectedObject.firstAppearance} – {selectedObject.lastAppearance}
                  </span>
                </div>
                <h3 className="mt-1 font-display text-xl font-bold text-slate-50">
                  {selectedObject.name}
                </h3>
                <p className="text-xs text-slate-400">
                  {selectedObject.category} · {selectedObject.objectType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedObject(null)}
                className="rounded-lg border border-slate-700 p-1.5 text-slate-400 hover:text-white"
                aria-label="Close object inspector"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left Column: Visual Frame + Identification + Appearance */}
              <div className="space-y-4 lg:col-span-5">
                {selectedObject.frameDataUrl && (
                  <div className="overflow-hidden rounded-lg border border-slate-800 bg-black">
                    <img
                      src={selectedObject.frameDataUrl}
                      alt={`${selectedObject.objectId} frame`}
                      referrerPolicy="no-referrer"
                      className="aspect-video w-full object-cover"
                    />
                  </div>
                )}

                <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2.5 text-xs">
                  <div className="font-display text-xs font-semibold text-cyan-300">
                    A. Object Identification
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">Object ID</span>
                      <div className="font-mono text-slate-200">{selectedObject.objectId}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Name</span>
                      <div className="text-slate-200">{selectedObject.name}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Category</span>
                      <div className="text-slate-200">{selectedObject.category}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Type</span>
                      <div className="text-slate-200">{selectedObject.objectType || 'Unknown'}</div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-2.5 text-xs">
                  <div className="font-display text-xs font-semibold text-violet-300">
                    B. Object Appearance
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-slate-500">Visible Colour</span>
                      <div className="text-slate-200">{selectedObject.appearance.color || 'Unknown'}</div>
                    </div>
                    <div>
                      <span className="text-slate-500">Size Category</span>
                      <div className="text-slate-200">{selectedObject.appearance.sizeCategory || 'Unknown'}</div>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Shape</span>
                    <div className="text-slate-300">{selectedObject.appearance.shape || 'Unknown'}</div>
                  </div>
                  {selectedObject.appearance.distinguishingCharacteristics.length > 0 && (
                    <div>
                      <span className="text-slate-500">Distinguishing Characteristics</span>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {selectedObject.appearance.distinguishingCharacteristics.map((c, idx) => (
                          <li key={idx}>• {c}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Behaviour + Chronological Appearances */}
              <div className="space-y-4 lg:col-span-7">
                <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-display text-xs font-semibold text-cyan-300">
                    <Compass className="h-3.5 w-3.5" />
                    <span>C. Object Behaviour</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <span className="text-slate-500">Initial Position</span>
                      <p className="mt-0.5 text-slate-200">{selectedObject.behavior.initialPosition}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Movement Direction</span>
                      <p className="mt-0.5 text-slate-200">{selectedObject.behavior.movementDirection}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Movement Pattern</span>
                      <p className="mt-0.5 text-slate-200">{selectedObject.behavior.movementPattern}</p>
                    </div>
                    <div>
                      <span className="text-slate-500">Changes in Position</span>
                      <p className="mt-0.5 text-slate-200">{selectedObject.behavior.positionChanges}</p>
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-500">Behaviour Before & After Event</span>
                    <p className="mt-0.5 leading-relaxed text-slate-300">
                      {selectedObject.behavior.beforeAndAfter}
                    </p>
                  </div>
                  {selectedObject.behavior.interactions.length > 0 && (
                    <div>
                      <span className="text-slate-500">Interactions with Other Objects</span>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {selectedObject.behavior.interactions.map((inter, idx) => (
                          <li key={idx}>• {inter}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {/* Chronological Appearances */}
                <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-display text-xs font-semibold text-slate-100">
                    <Layers className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Chronological Appearances & Interactions</span>
                  </div>
                  {selectedObject.appearances.length === 0 ? (
                    <p className="text-slate-400">No discrete appearance log recorded.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedObject.appearances.map((app, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800/80 bg-[#0B1120] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                onSeekTimestamp(app.timestampSeconds);
                                setSelectedObject(null);
                              }}
                              className="inline-flex items-center gap-1 font-mono font-semibold tabular-nums text-cyan-300 hover:underline"
                            >
                              <Clock className="h-3 w-3" />
                              <span>{app.timestamp}</span>
                            </button>
                            <span className="text-[11px] text-slate-500">
                              {app.locationDescription}
                            </span>
                          </div>
                          <p className="mt-1.5 text-slate-200">{app.activity}</p>
                          {app.interaction && (
                            <p className="mt-1 text-slate-400">
                              <span className="text-slate-300">Interaction: </span>
                              {app.interaction}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {selectedObject.relatedObjectIds.length > 0 && (
                  <div className="rounded-lg border border-slate-800 bg-[#070B16] p-4 text-xs">
                    <div className="mb-2 font-display font-semibold text-slate-200">
                      Related Tracked Objects
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedObject.relatedObjectIds.map((relId) => {
                        const target = objects.find((o) => o.objectId === relId);
                        return (
                          <button
                            key={relId}
                            type="button"
                            disabled={!target}
                            onClick={() => target && setSelectedObject(target)}
                            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300 transition-colors hover:border-cyan-500/50 hover:bg-cyan-500/10 disabled:cursor-default disabled:opacity-60"
                          >
                            {relId}
                            {target ? ` · ${target.name}` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
