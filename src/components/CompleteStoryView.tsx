import { BookOpen, Clock } from 'lucide-react';
import type { CompleteVideoStory } from '../types/nemesis';
import { parseTimestampToSeconds } from '../utils/videoFrames';

interface CompleteStoryViewProps {
  story: CompleteVideoStory;
  fileName: string;
  onSeekTimestamp: (seconds: number) => void;
}

function renderNarrativeWithTimestamps(
  text: string,
  onSeekTimestamp: (seconds: number) => void
) {
  const regex = /\b(\d{1,2}:\d{2}(?::\d{2})?)\b/g;
  const parts: Array<string | { ts: string; key: number }> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let keyCounter = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    parts.push({ ts: match[1], key: keyCounter++ });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < text.length) {
    parts.push(text.slice(lastIdx));
  }

  return parts.map((part, idx) => {
    if (typeof part === 'string') {
      return <span key={idx}>{part}</span>;
    }
    return (
      <button
        key={`story-ts-${part.key}-${idx}`}
        type="button"
        onClick={() => onSeekTimestamp(parseTimestampToSeconds(part.ts))}
        className="mx-0.5 inline-flex items-center rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-cyan-200 hover:bg-cyan-500/25"
        title={`Jump video to ${part.ts}`}
      >
        {part.ts}
      </button>
    );
  });
}

export function CompleteStoryView({
  story,
  fileName,
  onSeekTimestamp,
}: CompleteStoryViewProps) {
  const chapters = [
    { label: '01. How the Video Begins', content: story.howItBegins },
    { label: '02. Objects and People Present', content: story.objectsAndPeoplePresent },
    { label: '03. Initial Activities', content: story.initialActivities },
    { label: '04. Important Interactions', content: story.importantInteractions },
    { label: '05. Changes in Behaviour', content: story.behaviorChanges },
    { label: '06. Unusual Events Observed', content: story.unusualEvents },
    { label: '07. What Happens Afterward', content: story.whatHappensAfterward },
    { label: '08. How the Video Ends', content: story.howItEnds },
  ].filter((c) => Boolean(c.content && c.content.trim()));

  return (
    <div className="space-y-6">
      {/* Main Narrative Card */}
      <section className="glass-surface rounded-xl border border-slate-800/80 p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <div className="text-xs font-medium text-cyan-300">THE COMPLETE STORY</div>
              <h2 className="font-display text-lg font-bold text-slate-50">
                {story.title || `Chronological Narrative — ${fileName}`}
              </h2>
            </div>
          </div>
          <span className="text-xs text-slate-400">
            Visual & audio evidence synthesis · Click any timestamp to jump playback
          </span>
        </div>

        <div className="space-y-4 text-sm leading-relaxed text-slate-200 whitespace-pre-line">
          {renderNarrativeWithTimestamps(story.fullNarrative, onSeekTimestamp)}
        </div>
      </section>

      {/* Structured Story Arc Grid */}
      {chapters.length > 0 && (
        <section className="glass-surface rounded-xl border border-slate-800/80 p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-slate-100">
            Narrative Sequence Breakdown
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {chapters.map((chapter) => (
              <div
                key={chapter.label}
                className="rounded-lg border border-slate-800/90 bg-[#070B16] p-4"
              >
                <div className="font-display text-xs font-semibold text-cyan-300">
                  {chapter.label}
                </div>
                <p className="mt-2 text-xs leading-relaxed text-slate-300">
                  {renderNarrativeWithTimestamps(chapter.content, onSeekTimestamp)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Chronological Story Beats */}
      {story.storyBeats && story.storyBeats.length > 0 && (
        <section className="glass-surface rounded-xl border border-slate-800/80 p-6">
          <h3 className="mb-4 font-display text-base font-semibold text-slate-100">
            Timestamped Story Chapters
          </h3>
          <div className="space-y-3">
            {story.storyBeats.map((beat, idx) => (
              <div
                key={`${beat.timestamp}-${idx}`}
                className="flex flex-col gap-2 rounded-lg border border-slate-800/90 bg-[#070B16] p-4 sm:flex-row sm:items-start sm:gap-4"
              >
                <button
                  type="button"
                  onClick={() => onSeekTimestamp(beat.timestampSeconds)}
                  className="inline-flex shrink-0 items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-cyan-300 hover:underline"
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>{beat.timestamp}</span>
                </button>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-sm font-semibold text-slate-100">
                    {beat.heading}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">{beat.narrative}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
