import { ArrowRight, Compass, Layers, MoveHorizontal } from 'lucide-react';
import type { VideoAnalysisResult } from '../types/nemesis';

interface ReasoningPanelsProps {
  analysis: VideoAnalysisResult;
  onSeekTimestamp: (seconds: number) => void;
}

export function ReasoningPanels({ analysis, onSeekTimestamp }: ReasoningPanelsProps) {
  const temporalStages = [
    { step: '01. First', text: analysis.temporalArc.first },
    { step: '02. Next', text: analysis.temporalArc.next },
    { step: '03. What Changed', text: analysis.temporalArc.whatChanged },
    { step: '04. Ending', text: analysis.temporalArc.ending },
  ];

  return (
    <div className="space-y-6">
      {/* Executive Summary & Scene Context */}
      <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h3 className="font-display text-base font-semibold text-slate-100">
              Narrative Sequence Summary
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              {analysis.executiveSummary}
            </p>
          </div>
          <div className="border-t border-slate-800/80 pt-4 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
            <h3 className="font-display text-sm font-semibold text-slate-200">
              Environmental & Baseline Context
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              {analysis.sceneContext}
            </p>
            <div className="mt-3 pt-3 border-t border-slate-800/60 text-xs text-slate-400">
              <span className="font-medium text-slate-300">Audio Channel: </span>
              <span>{analysis.audioNotes}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Temporal Reasoning Progression */}
      <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Temporal Reasoning Arc
            </h3>
            <p className="text-xs text-slate-400">
              Causal progression across the full recording rather than isolated frame labels
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {temporalStages.map((stage, idx) => (
            <div
              key={stage.step}
              className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#070B16] p-4"
            >
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-cyan-300">
                    {stage.step}
                  </span>
                  {idx < temporalStages.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 text-slate-600 xl:block" />
                  )}
                </div>
                <p className="text-xs leading-relaxed text-slate-300">{stage.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Semantic Reasoning (Holistic Multi-Step Activities) */}
      <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <Layers className="h-4 w-4 text-violet-300" />
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Semantic Activity Synthesis
            </h3>
            <p className="text-xs text-slate-400">
              Atomic movements unified into coherent, goal-directed activities
            </p>
          </div>
        </div>

        {analysis.semanticActivities.length === 0 ? (
          <p className="text-xs text-slate-400">
            No multi-step semantic activity clusters were identified.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {analysis.semanticActivities.map((act) => (
              <div
                key={act.id}
                className="rounded-lg border border-slate-800/90 bg-[#070B16] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display text-sm font-semibold text-slate-100">
                    {act.activityTitle}
                  </h4>
                  <button
                    type="button"
                    onClick={() => onSeekTimestamp(act.startSeconds)}
                    className="font-mono text-xs tabular-nums text-cyan-300 hover:underline whitespace-nowrap shrink-0"
                  >
                    {act.startTime} – {act.endTime}
                  </button>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {act.holisticMeaning}
                </p>

                <div className="mt-3 space-y-1 border-t border-slate-800/70 pt-3">
                  <div className="text-[11px] font-medium text-slate-400">
                    Observed Sequence Steps
                  </div>
                  <ol className="space-y-1 text-xs text-slate-400">
                    {act.atomicSteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-[11px] tabular-nums text-slate-500">
                          {i + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>

                {act.participants.length > 0 && (
                  <div className="mt-3 text-[11px] text-slate-500">
                    Entities: {act.participants.join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Spatial Reasoning Table */}
      <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
        <div className="mb-4 flex items-center gap-2.5">
          <Compass className="h-4 w-4 text-cyan-300" />
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Spatial Dynamics & Relationship Shifts
            </h3>
            <p className="text-xs text-slate-400">
              Object positions, movement trajectories, inter-entity distances, and spatial changes
            </p>
          </div>
        </div>

        {analysis.spatialDynamics.length === 0 ? (
          <p className="text-xs text-slate-400">
            No significant spatial shifts recorded in this recording.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Timestamp</th>
                  <th className="py-2.5 pr-4 font-medium">Entity Interaction</th>
                  <th className="py-2.5 pr-4 font-medium">Trajectory</th>
                  <th className="py-2.5 pr-4 font-medium">Distance Shift</th>
                  <th className="py-2.5 font-medium">Spatial Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {analysis.spatialDynamics.map((sp) => (
                  <tr key={sp.id} className="hover:bg-slate-800/25">
                    <td className="py-3 pr-4 align-top">
                      <button
                        type="button"
                        onClick={() => onSeekTimestamp(sp.timestampSeconds)}
                        className="font-mono tabular-nums text-cyan-300 hover:underline whitespace-nowrap"
                      >
                        {sp.timestamp}
                      </button>
                    </td>
                    <td className="py-3 pr-4 align-top text-slate-200">
                      <span className="font-medium">{sp.subject}</span>{' '}
                      <span className="text-slate-400">{sp.relation}</span>{' '}
                      <span className="font-medium">{sp.target}</span>
                    </td>
                    <td className="py-3 pr-4 align-top text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <MoveHorizontal className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                        <span>{sp.movementVector}</span>
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top text-slate-300">{sp.distanceChange}</td>
                    <td className="py-3 align-top leading-relaxed text-slate-400">
                      {sp.interpretation}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
