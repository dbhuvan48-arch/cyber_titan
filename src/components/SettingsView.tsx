import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { NemesisSettings, SensitivityMode } from '../types/nemesis';

interface SettingsViewProps {
  settings: NemesisSettings;
  onUpdateSettings: (next: NemesisSettings) => void;
  onClearHistory: () => Promise<void>;
  historyCount: number;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  onClearHistory,
  historyCount,
}: SettingsViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const update = (patch: Partial<NemesisSettings>) => {
    onUpdateSettings({ ...settings, ...patch });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="max-w-3xl space-y-6">
      <section className="glass-surface rounded-xl border border-slate-800/80 p-6">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Analysis & Detection Preferences
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Configure default sensitivity, anomaly indicator thresholds, uncertainty safeguards, and evidence extraction
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
              <Check className="h-3.5 w-3.5" />
              <span>Saved</span>
            </span>
          )}
        </div>

        <div className="space-y-6">
          {/* Default Sensitivity */}
          <div className="flex flex-col justify-between gap-3 border-b border-slate-800/70 pb-5 sm:flex-row sm:items-center">
            <div>
              <div className="text-sm font-medium text-slate-200">Default Sensitivity Profile</div>
              <div className="text-xs text-slate-400">
                Starting anomaly sensitivity applied to newly uploaded videos
              </div>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070B16] p-1">
              {(['balanced', 'high', 'strict'] as SensitivityMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => update({ defaultSensitivity: mode })}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                    settings.defaultSensitivity === mode
                      ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                      : 'text-slate-400 border border-transparent hover:text-slate-200'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Anomaly Alert Threshold */}
          <div className="border-b border-slate-800/70 pb-5">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <div className="text-sm font-medium text-slate-200">
                  Anomaly Indicator Highlight Threshold
                </div>
                <div className="text-xs text-slate-400">
                  Minimum AI-generated contextual deviation score (0–100) highlighted in timeline charts
                </div>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-cyan-300">
                {settings.anomalyAlertThreshold}
              </span>
            </div>
            <input
              type="range"
              min={20}
              max={90}
              step={5}
              value={settings.anomalyAlertThreshold}
              onChange={(e) => update({ anomalyAlertThreshold: Number(e.target.value) })}
              className="w-full accent-cyan-400"
            />
          </div>

          {/* Max Evidence Frames */}
          <div className="flex flex-col justify-between gap-3 border-b border-slate-800/70 pb-5 sm:flex-row sm:items-center">
            <div>
              <div className="text-sm font-medium text-slate-200">
                Max Extracted Evidence Keyframes
              </div>
              <div className="text-xs text-slate-400">
                Maximum video frames captured per analysis for events and object intelligence
              </div>
            </div>
            <select
              value={settings.maxEvidenceFrames}
              onChange={(e) => update({ maxEvidenceFrames: Number(e.target.value) })}
              className="rounded-lg border border-slate-800 bg-[#070B16] px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
            >
              <option value={12}>12 frames</option>
              <option value={24}>24 frames</option>
              <option value={36}>36 frames</option>
              <option value={48}>48 frames</option>
            </select>
          </div>

          {/* Strict Uncertainty Mode */}
          <div className="flex items-center justify-between gap-4 border-b border-slate-800/70 pb-5">
            <div>
              <div className="text-sm font-medium text-slate-200">
                Strict Uncertainty Guard
              </div>
              <div className="text-xs text-slate-400">
                Automatically flag low-confidence observations as &ldquo;UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED.&rdquo;
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.strictUncertaintyMode}
              onClick={() => update({ strictUncertaintyMode: !settings.strictUncertaintyMode })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.strictUncertaintyMode ? 'bg-cyan-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block h-4 w-4 translate-y-0.5 rounded-full bg-white transition-transform ${
                  settings.strictUncertaintyMode ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Auto-seek Toggle */}
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-200">
                Auto-Seek Video on Timeline Selection
              </div>
              <div className="text-xs text-slate-400">
                Jump the video player automatically when clicking an event, object appearance, or evidence frame
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.autoSeekOnSelect}
              onClick={() => update({ autoSeekOnSelect: !settings.autoSeekOnSelect })}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                settings.autoSeekOnSelect ? 'bg-cyan-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`block h-4 w-4 translate-y-0.5 rounded-full bg-white transition-transform ${
                  settings.autoSeekOnSelect ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Database History Management */}
      <section className="glass-surface rounded-xl border border-slate-800/80 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-100">
              Analysis Database & Evidence Cache
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Currently storing {historyCount} analysed video report{historyCount === 1 ? '' : 's'} across the server database and local cache.
            </p>
          </div>
          {!confirmClear ? (
            <button
              type="button"
              disabled={historyCount === 0}
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-950/50 disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Stored History</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearHistory();
                  setConfirmClear(false);
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500 whitespace-nowrap shrink-0"
              >
                Confirm Delete All
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
