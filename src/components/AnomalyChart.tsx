import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnomalyTimelinePoint } from '../types/nemesis';

interface AnomalyChartProps {
  points: AnomalyTimelinePoint[];
  threshold: number;
  onSeekTimestamp: (seconds: number) => void;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    value?: number;
    dataKey?: string;
    payload?: AnomalyTimelinePoint;
  }>;
}

function ChartTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="glass-surface-elevated rounded-lg border border-slate-700/90 px-3.5 py-2.5 text-xs shadow-xl">
      <div className="mb-1 flex items-center gap-2">
        <span className="font-mono font-semibold tabular-nums text-cyan-300">
          {point.timestamp}
        </span>
        <span className="text-slate-500" aria-hidden="true">
          ·
        </span>
        <span className="max-w-[200px] truncate font-medium text-slate-200">{point.label}</span>
      </div>
      <div className="space-y-0.5 text-slate-300">
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Anomaly intensity</span>
          <span className="font-mono font-semibold tabular-nums text-cyan-300">
            {point.anomalyIntensity}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-slate-400">Activity density</span>
          <span className="font-mono font-semibold tabular-nums text-violet-300">
            {point.activityDensity}
          </span>
        </div>
      </div>
    </div>
  );
}

export function AnomalyChart({ points, threshold, onSeekTimestamp }: AnomalyChartProps) {
  if (!points || points.length === 0) {
    return (
      <div className="glass-surface flex h-64 items-center justify-center rounded-xl border border-slate-800/80 p-6 text-center">
        <p className="text-xs text-slate-400">
          Upload and analyse a video to generate temporal anomaly intensity and activity curves.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-surface rounded-xl border border-slate-800/80 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-100">
            Temporal Anomaly & Activity Profile
          </h3>
          <p className="text-xs text-slate-400">
            AI-generated contextual deviation indicators (not verified probabilities) · Click any point to seek playback
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-400">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-cyan-400" aria-hidden="true" />
            <span>Anomaly Intensity</span>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-violet-400" aria-hidden="true" />
            <span>Activity Density</span>
          </span>
        </div>
      </div>

      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={points}
            margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
            onClick={(state) => {
              const idx =
                typeof state?.activeTooltipIndex === 'number' ? state.activeTooltipIndex : -1;
              if (idx >= 0 && points[idx]) {
                onSeekTimestamp(points[idx].timestampSeconds);
              }
            }}
          >
            <defs>
              <linearGradient id="nemesisAnomalyGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#22d3ee" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#22d3ee" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="nemesisActivityGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.28} />
                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="rgba(148, 163, 184, 0.1)" strokeDasharray="3 3" />
            <XAxis
              dataKey="timestamp"
              tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              stroke="rgba(148, 163, 184, 0.2)"
            />
            <YAxis
              domain={[0, 100]}
              tick={{ fill: '#94a3b8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
              stroke="rgba(148, 163, 184, 0.2)"
            />
            <Tooltip content={<ChartTooltip />} />
            <ReferenceLine
              y={threshold}
              stroke="#f59e0b"
              strokeDasharray="4 4"
              strokeOpacity={0.65}
            />
            <Area
              type="monotone"
              dataKey="activityDensity"
              stroke="#8b5cf6"
              strokeWidth={1.75}
              fill="url(#nemesisActivityGrad)"
              activeDot={{ r: 4, fill: '#a78bfa' }}
            />
            <Area
              type="monotone"
              dataKey="anomalyIntensity"
              stroke="#22d3ee"
              strokeWidth={2}
              fill="url(#nemesisAnomalyGrad)"
              activeDot={{ r: 5, fill: '#22d3ee', stroke: '#060913', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
