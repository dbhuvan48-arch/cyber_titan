/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  Activity,
  ArrowRight,
  BookOpen,
  Box,
  Clock,
  Compass,
  Film,
  Images,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { AiAssistant } from './components/AiAssistant';
import { AnomalyChart } from './components/AnomalyChart';
import { CompleteStoryView } from './components/CompleteStoryView';
import { EventInspector } from './components/EventInspector';
import { EvidenceGallery } from './components/EvidenceGallery';
import { HistoryView } from './components/HistoryView';
import { KpiStrip } from './components/KpiStrip';
import { ObjectIntelligenceView } from './components/ObjectIntelligenceView';
import { ReasoningPanels } from './components/ReasoningPanels';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { VideoWorkspace } from './components/VideoWorkspace';
import {
  analyzeVideoWithGemini,
  uploadVideoWithProgress,
  waitForGeminiFileActive,
} from './services/videoApi';
import type {
  AnalysisStageState,
  ChatMessage,
  NavSection,
  NemesisSettings,
  SensitivityMode,
  TrackedObject,
  VideoAnalysisResult,
  VideoEvent,
} from './types/nemesis';
import {
  clearAnalysisHistory,
  deleteAnalysisFromHistory,
  loadAnalysisHistory,
  loadSettings,
  saveAnalysisToHistory,
  saveSettings,
} from './utils/storage';
import {
  extractFramesAtTimestamps,
  extractVideoMetadata,
  formatDuration,
} from './utils/videoFrames';

function ensureNormalizedReport(item: VideoAnalysisResult): VideoAnalysisResult {
  return {
    ...item,
    trackedObjects: Array.isArray(item.trackedObjects) ? item.trackedObjects : [],
    completeStory: item.completeStory || {
      title: `The Complete Story — ${item.fileName}`,
      howItBegins: item.executiveSummary || '',
      objectsAndPeoplePresent: '',
      initialActivities: '',
      importantInteractions: '',
      behaviorChanges: '',
      unusualEvents: '',
      whatHappensAfterward: '',
      howItEnds: '',
      fullNarrative: item.executiveSummary || '',
      storyBeats: [],
    },
    events: (item.events || []).map((ev) => ({
      ...ev,
      classification:
        ev.classification ||
        (ev.isUncertain
          ? 'uncertain_event'
          : ev.dangerLevel === 'high' || ev.dangerLevel === 'moderate'
            ? 'potentially_dangerous'
            : ev.isUnusual
              ? 'unusual_event'
              : 'normal_event'),
      objectsInvolved: Array.isArray(ev.objectsInvolved) ? ev.objectsInvolved : [],
      actionsPerformed: Array.isArray(ev.actionsPerformed) ? ev.actionsPerformed : [],
      objectInteractions: Array.isArray(ev.objectInteractions) ? ev.objectInteractions : [],
      detailedStory: ev.detailedStory || '',
      aiInterpretation: ev.aiInterpretation || '',
      observations: Array.isArray(ev.observations) ? ev.observations : [],
    })),
  };
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<NemesisSettings>(() => loadSettings());
  const [sensitivity, setSensitivity] = useState<SensitivityMode>(() => loadSettings().defaultSensitivity);
  const [focusContext, setFocusContext] = useState('');

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState(0);
  const [playableInBrowser, setPlayableInBrowser] = useState(true);

  const [stageState, setStageState] = useState<AnalysisStageState>({
    stage: 'idle',
    progress: 0,
    statusLabel: 'Ready',
  });

  const [activeAnalysis, setActiveAnalysis] = useState<VideoAnalysisResult | null>(null);
  const [history, setHistory] = useState<VideoAnalysisResult[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [modalEvent, setModalEvent] = useState<VideoEvent | null>(null);
  const [seekNotice, setSeekNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const secondaryVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    loadAnalysisHistory().then((items) => {
      setHistory(items.map(ensureNormalizedReport));
    });
  }, []);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) {
        URL.revokeObjectURL(videoPreviewUrl);
      }
    };
  }, [videoPreviewUrl]);

  const handleFileSelected = async (file: File) => {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setVideoPreviewUrl(nextUrl);
    setActiveAnalysis(null);
    setChatMessages([]);
    setStageState({
      stage: 'idle',
      progress: 0,
      statusLabel: 'Video loaded — ready to analyse',
    });

    const meta = await extractVideoMetadata(file);
    setVideoDuration(meta.durationSeconds);
    setPlayableInBrowser(meta.playableInBrowser);
  };

  const handleStartAnalysis = async () => {
    if (!selectedFile) return;

    try {
      setStageState({
        stage: 'uploading',
        progress: 5,
        statusLabel: 'Uploading video to analysis server...',
      });

      const uploaded = await uploadVideoWithProgress(selectedFile, (pct) => {
        const mapped = Math.min(35, Math.max(5, Math.round(pct * 0.35)));
        setStageState({
          stage: 'uploading',
          progress: mapped,
          statusLabel: `Uploading video (${pct}%)...`,
        });
      });

      setStageState({
        stage: 'processing',
        progress: 42,
        statusLabel: 'Preparing multimodal frames and audio stream...',
      });

      const activeFile = await waitForGeminiFileActive(uploaded.fileName, (state) => {
        setStageState({
          stage: 'processing',
          progress: state === 'ACTIVE' ? 56 : 48,
          statusLabel:
            state === 'ACTIVE'
              ? 'Video stream indexed'
              : 'Processing long-sequence video buffers...',
        });
      });

      setStageState({
        stage: 'analyzing',
        progress: 64,
        statusLabel:
          videoDuration > 240
            ? 'Running chronological chunked open-world reasoning...'
            : 'Running open-world temporal, spatial & semantic reasoning...',
      });

      const rawReport = await analyzeVideoWithGemini({
        fileUri: activeFile.fileUri,
        mimeType: activeFile.mimeType,
        fileName: selectedFile.name,
        durationSeconds: videoDuration,
        sensitivity,
        focusContext,
        strictUncertaintyMode: settings.strictUncertaintyMode,
      });

      let enrichedEvents: VideoEvent[] = rawReport.events || [];
      let enrichedObjects: TrackedObject[] = rawReport.trackedObjects || [];

      if (videoPreviewUrl && playableInBrowser && (enrichedEvents.length > 0 || enrichedObjects.length > 0)) {
        setStageState({
          stage: 'extracting_frames',
          progress: 88,
          statusLabel: 'Extracting evidence keyframes for events and tracked objects...',
        });

        const prioritizedEventTargets = enrichedEvents.map((e) => ({
          id: `evt::${e.id}`,
          timestampSeconds: e.timestampSeconds,
        }));
        const prioritizedObjectTargets = enrichedObjects.map((o) => ({
          id: `obj::${o.objectId}`,
          timestampSeconds: o.firstAppearanceSeconds,
        }));
        const frameLimit = Math.max(settings.maxEvidenceFrames, prioritizedEventTargets.length);
        const frameTargets = [...prioritizedEventTargets, ...prioritizedObjectTargets].slice(0, frameLimit);

        const frameMap = await extractFramesAtTimestamps(
          videoPreviewUrl,
          frameTargets,
          frameLimit
        );

        enrichedEvents = enrichedEvents.map((ev) => ({
          ...ev,
          frameDataUrl: frameMap[`evt::${ev.id}`] || ev.frameDataUrl,
        }));

        enrichedObjects = enrichedObjects.map((obj) => ({
          ...obj,
          frameDataUrl: frameMap[`obj::${obj.objectId}`] || obj.frameDataUrl,
        }));
      }

      const resolvedDuration =
        videoDuration > 0
          ? videoDuration
          : rawReport.estimatedDurationSeconds && rawReport.estimatedDurationSeconds > 0
            ? rawReport.estimatedDurationSeconds
            : Math.max(0, ...enrichedEvents.map((e) => e.endTimestampSeconds || e.timestampSeconds));

      const fullResult = ensureNormalizedReport({
        id: `nmx-${Date.now()}`,
        fileName: selectedFile.name,
        fileSizeBytes: selectedFile.size,
        durationSeconds: resolvedDuration,
        estimatedDurationSeconds: rawReport.estimatedDurationSeconds,
        analyzedAt: new Date().toISOString(),
        geminiFileUri: activeFile.fileUri,
        geminiFileName: activeFile.fileName,
        mimeType: activeFile.mimeType,
        sensitivity,
        executiveSummary: rawReport.executiveSummary,
        sceneContext: rawReport.sceneContext,
        overallConfidence: rawReport.overallConfidence,
        audioObserved: rawReport.audioObserved,
        audioNotes: rawReport.audioNotes,
        temporalArc: rawReport.temporalArc,
        spatialDynamics: rawReport.spatialDynamics || [],
        semanticActivities: rawReport.semanticActivities || [],
        trackedObjects: enrichedObjects,
        events: enrichedEvents,
        completeStory: rawReport.completeStory,
        anomalyTimelinePoints: rawReport.anomalyTimelinePoints || [],
        chunkedProcessingInfo: rawReport.chunkedProcessingInfo,
      });

      const persisted = await saveAnalysisToHistory(fullResult);
      setActiveAnalysis(persisted);
      setChatMessages([]);
      const updatedHistory = await loadAnalysisHistory();
      setHistory(updatedHistory.map(ensureNormalizedReport));

      setStageState({
        stage: 'complete',
        progress: 100,
        statusLabel: 'Open-world analysis complete',
      });
    } catch (err) {
      setStageState({
        stage: 'error',
        progress: 0,
        statusLabel: 'Analysis failed',
        errorMessage:
          err instanceof Error ? err.message : 'Unable to complete video intelligence analysis.',
      });
    }
  };

  const handleSeekTimestamp = (seconds: number) => {
    const target = Math.max(0, seconds);
    const activePlayer = videoRef.current || secondaryVideoRef.current;
    if (activePlayer && videoPreviewUrl && playableInBrowser) {
      setSeekNotice(null);
      activePlayer.currentTime = target;
      activePlayer.play().catch(() => {});
      if (settings.autoSeekOnSelect) {
        activePlayer.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    if (activeAnalysis && activeAnalysis.events.length > 0) {
      const nearestEvent = activeAnalysis.events.reduce((best, curr) => {
        const bestDist = Math.abs(best.timestampSeconds - target);
        const currDist = Math.abs(curr.timestampSeconds - target);
        return currDist < bestDist ? curr : best;
      }, activeAnalysis.events[0]);
      if (nearestEvent.frameDataUrl) {
        setModalEvent(nearestEvent);
      }
    }

    setSeekNotice(
      `Live playback stream is unavailable for archived or non-browser-playable video (${formatDuration(target)}). Showing extracted frame evidence where available.`
    );
    window.setTimeout(() => setSeekNotice(null), 4500);
  };

  const handleLoadFromHistory = (item: VideoAnalysisResult) => {
    if (videoPreviewUrl) {
      URL.revokeObjectURL(videoPreviewUrl);
      setVideoPreviewUrl(null);
    }
    setSelectedFile(null);
    setVideoDuration(item.durationSeconds);
    setActiveAnalysis(ensureNormalizedReport(item));
    setChatMessages([]);
    setStageState({
      stage: 'complete',
      progress: 100,
      statusLabel: 'Loaded archived intelligence report',
    });
    setActiveSection('overview');
  };

  const handleDeleteHistoryItem = async (id: string) => {
    await deleteAnalysisFromHistory(id);
    const updated = await loadAnalysisHistory();
    setHistory(updated.map(ensureNormalizedReport));
    if (activeAnalysis?.id === id) {
      setActiveAnalysis(null);
    }
  };

  const handleClearHistory = async () => {
    await clearAnalysisHistory();
    setHistory([]);
  };

  const handleUpdateSettings = (next: NemesisSettings) => {
    setSettings(next);
    saveSettings(next);
  };

  const unusualCount = activeAnalysis
    ? activeAnalysis.events.filter(
        (e) =>
          e.classification === 'unusual_event' ||
          e.classification === 'potentially_dangerous' ||
          e.isUnusual ||
          e.anomalyScore >= settings.anomalyAlertThreshold
      ).length
    : 0;

  const objectCount = activeAnalysis ? activeAnalysis.trackedObjects.length : 0;
  const evidenceCount = activeAnalysis
    ? activeAnalysis.events.filter((e) => Boolean(e.frameDataUrl)).length
    : 0;

  return (
    <div className="flex min-h-screen bg-[#060913] text-slate-100">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        historyCount={history.length}
        hasActiveAnalysis={Boolean(activeAnalysis)}
        unusualCount={unusualCount}
        objectCount={objectCount}
        evidenceCount={evidenceCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          activeSection={activeSection}
          activeVideoName={activeAnalysis?.fileName || selectedFile?.name}
          activeDurationSeconds={activeAnalysis?.durationSeconds || videoDuration}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNewAnalysisClick={() => setActiveSection('analysis')}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 py-6 sm:px-6">
          {/* Always visible KPI Strip on analytical views */}
          {activeSection !== 'settings' && activeSection !== 'history' && (
            <KpiStrip
              analysis={activeAnalysis}
              stageState={stageState}
              pendingDurationSeconds={videoDuration}
            />
          )}

          {seekNotice && (
            <div
              role="status"
              className="flex items-center justify-between gap-3 rounded-lg border border-cyan-500/35 bg-cyan-950/35 px-4 py-2.5 text-xs text-cyan-200"
            >
              <span>{seekNotice}</span>
              <button
                type="button"
                onClick={() => setSeekNotice(null)}
                className="text-slate-400 hover:text-white whitespace-nowrap shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <motion.div
            key={activeSection}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {/* 1. OVERVIEW */}
            {activeSection === 'overview' && (
              <div className="space-y-6">
                {!activeAnalysis && (
                  <section className="relative overflow-hidden rounded-xl border border-slate-800/80 bg-[#0A1020] p-6 sm:p-8">
                    <img
                      src="/src/assets/images/nemesis_hero_optic_1795635705060.jpg"
                      alt="NEMESIS-X optical analysis architecture"
                      referrerPolicy="no-referrer"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-[#060913]/95 via-[#060913]/80 to-[#060913]/45" />
                    <div className="relative z-10 max-w-2xl space-y-3">
                      <h2 className="font-display text-2xl font-bold tracking-tight text-slate-50 sm:text-3xl text-balance">
                        Understanding Events That Have Never Been Seen Before.
                      </h2>
                      <p className="text-sm leading-relaxed text-slate-300">
                        NEMESIS-X performs open-world video intelligence: tracking actual objects and colours, understanding temporal and spatial interactions, discovering unexpected events without predefined labels, and writing evidence-grounded chronological stories.
                      </p>
                      <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-slate-300">
                        <span className="inline-flex items-center gap-2">
                          <Box className="h-4 w-4 text-cyan-300" />
                          <span>Object Intelligence</span>
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <Clock className="h-4 w-4 text-violet-300" />
                          <span>Temporal & Spatial Reasoning</span>
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-cyan-300" />
                          <span>Unseen Event Discovery</span>
                        </span>
                      </div>
                    </div>
                  </section>
                )}

                <VideoWorkspace
                  selectedFile={selectedFile}
                  videoPreviewUrl={videoPreviewUrl}
                  videoDuration={videoDuration}
                  playableInBrowser={playableInBrowser}
                  sensitivity={sensitivity}
                  focusContext={focusContext}
                  stageState={stageState}
                  activeAnalysis={activeAnalysis}
                  videoRef={videoRef}
                  onFileSelected={handleFileSelected}
                  onSensitivityChange={setSensitivity}
                  onFocusContextChange={setFocusContext}
                  onStartAnalysis={handleStartAnalysis}
                />

                {activeAnalysis && (
                  <>
                    <AnomalyChart
                      points={activeAnalysis.anomalyTimelinePoints}
                      threshold={settings.anomalyAlertThreshold}
                      onSeekTimestamp={handleSeekTimestamp}
                    />

                    {/* Object Intelligence Summary + Complete Story Preview */}
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      <section className="glass-surface flex flex-col justify-between rounded-xl border border-slate-800/80 p-5 lg:col-span-5">
                        <div>
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <h3 className="font-display text-base font-semibold text-slate-100">
                              Object Intelligence Summary
                            </h3>
                            <span className="font-mono text-xs tabular-nums text-cyan-300">
                              {activeAnalysis.trackedObjects.length} tracked
                            </span>
                          </div>
                          {activeAnalysis.trackedObjects.length === 0 ? (
                            <p className="text-xs text-slate-400">
                              No tracked objects recorded for this video.
                            </p>
                          ) : (
                            <div className="space-y-2.5">
                              {activeAnalysis.trackedObjects.slice(0, 4).map((obj) => (
                                <div
                                  key={obj.objectId}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-800/80 bg-[#070B16] px-3 py-2.5 text-xs"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="font-mono font-semibold text-cyan-300">
                                        {obj.objectId}
                                      </span>
                                      <span className="truncate font-medium text-slate-100">
                                        {obj.name}
                                      </span>
                                    </div>
                                    <div className="truncate text-[11px] text-slate-400">
                                      {obj.category} · {obj.appearance.color || 'Unknown'}
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => handleSeekTimestamp(obj.firstAppearanceSeconds)}
                                    className="shrink-0 font-mono text-[11px] tabular-nums text-slate-400 hover:text-cyan-300"
                                  >
                                    {obj.firstAppearance}
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSection('objects')}
                          className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:border-cyan-500/50"
                        >
                          <span>Open Object Intelligence</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </section>

                      <section className="glass-surface flex flex-col justify-between rounded-xl border border-slate-800/80 p-5 lg:col-span-7">
                        <div>
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-cyan-300">
                              THE COMPLETE STORY
                            </div>
                            <span className="text-xs text-slate-500">Chronological narrative</span>
                          </div>
                          <h3 className="font-display text-base font-semibold text-slate-100">
                            {activeAnalysis.completeStory.title}
                          </h3>
                          <p className="mt-2 line-clamp-6 text-xs leading-relaxed text-slate-300 whitespace-pre-line">
                            {activeAnalysis.completeStory.fullNarrative}
                          </p>
                        </div>
                        <div className="mt-4 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setActiveSection('story')}
                            className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>Read Complete Story</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveSection('timeline')}
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/80 px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>Inspect Story-Based Event Timeline</span>
                          </button>
                        </div>
                      </section>
                    </div>

                    <ReasoningPanels
                      analysis={activeAnalysis}
                      onSeekTimestamp={handleSeekTimestamp}
                    />

                    {/* Dashboard Chronological Event Timeline Preview */}
                    <section className="glass-surface rounded-xl border border-slate-800/80 p-5">
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="font-display text-base font-semibold text-slate-100">
                            Chronological Event Timeline
                          </h3>
                          <p className="text-xs text-slate-400">
                            Story-based sequence of normal, unusual, potentially dangerous, and uncertain events
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveSection('timeline')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:border-cyan-500/50 whitespace-nowrap shrink-0"
                        >
                          <span>Full Event Inspector</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {activeAnalysis.events.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No discrete events recorded for this video.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {activeAnalysis.events.slice(0, 6).map((ev) => (
                            <div
                              key={ev.id}
                              className="flex flex-col justify-between gap-3 rounded-lg border border-slate-800/90 bg-[#070B16] p-4 sm:flex-row sm:items-start"
                            >
                              <div className="min-w-0 flex-1 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <button
                                    type="button"
                                    onClick={() => handleSeekTimestamp(ev.timestampSeconds)}
                                    className="font-mono font-semibold tabular-nums text-cyan-300 hover:underline"
                                  >
                                    {ev.timestamp}
                                  </button>
                                  <span className="text-slate-600" aria-hidden="true">·</span>
                                  <span
                                    className={
                                      ev.classification === 'potentially_dangerous'
                                        ? 'text-rose-300 font-medium'
                                        : ev.isUncertain || ev.classification === 'uncertain_event'
                                          ? 'text-amber-300 font-medium'
                                          : ev.isUnusual || ev.classification === 'unusual_event'
                                            ? 'text-cyan-300 font-medium'
                                            : 'text-emerald-300 font-medium'
                                    }
                                  >
                                    {ev.classification.replace(/_/g, ' ')}
                                  </span>
                                  <span className="text-slate-600" aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums text-slate-400">
                                    Anomaly {Math.round(ev.anomalyScore)}/100 · Conf {Math.round(ev.confidence)}%
                                  </span>
                                </div>
                                <div className="font-display text-sm font-semibold text-slate-100">
                                  {ev.title}
                                </div>
                                <p className="line-clamp-2 text-xs leading-relaxed text-slate-300">
                                  {ev.detailedStory}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {ev.frameDataUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setModalEvent(ev)}
                                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-500/40 whitespace-nowrap"
                                  >
                                    View Evidence
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    <EvidenceGallery
                      events={activeAnalysis.events}
                      selectedModalEvent={modalEvent}
                      onSelectModalEvent={setModalEvent}
                      onSeekTimestamp={handleSeekTimestamp}
                    />
                  </>
                )}
              </div>
            )}

            {/* 2. VIDEO ANALYSIS WORKSPACE */}
            {activeSection === 'analysis' && (
              <div className="space-y-6">
                <VideoWorkspace
                  selectedFile={selectedFile}
                  videoPreviewUrl={videoPreviewUrl}
                  videoDuration={videoDuration}
                  playableInBrowser={playableInBrowser}
                  sensitivity={sensitivity}
                  focusContext={focusContext}
                  stageState={stageState}
                  activeAnalysis={activeAnalysis}
                  videoRef={videoRef}
                  onFileSelected={handleFileSelected}
                  onSensitivityChange={setSensitivity}
                  onFocusContextChange={setFocusContext}
                  onStartAnalysis={handleStartAnalysis}
                />

                {activeAnalysis && (
                  <>
                    <ReasoningPanels
                      analysis={activeAnalysis}
                      onSeekTimestamp={handleSeekTimestamp}
                    />
                    <EvidenceGallery
                      events={activeAnalysis.events}
                      selectedModalEvent={modalEvent}
                      onSelectModalEvent={setModalEvent}
                      onSeekTimestamp={handleSeekTimestamp}
                    />
                  </>
                )}
              </div>
            )}

            {/* 3. EVENT TIMELINE */}
            {activeSection === 'timeline' && (
              <div className="space-y-6">
                {videoPreviewUrl && playableInBrowser && (
                  <div className="glass-surface grid grid-cols-1 gap-4 rounded-xl border border-slate-800/80 p-4 lg:grid-cols-12 items-center">
                    <div className="lg:col-span-5">
                      <video
                        ref={secondaryVideoRef}
                        src={videoPreviewUrl}
                        controls
                        playsInline
                        className="aspect-video w-full rounded-lg border border-slate-800 bg-black object-contain"
                      />
                    </div>
                    <div className="space-y-2 lg:col-span-7">
                      <div className="text-xs font-medium text-cyan-300">
                        Synchronized Playback Monitor
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        {activeAnalysis?.fileName || selectedFile?.name}
                      </h2>
                      <p className="text-xs leading-relaxed text-slate-400">
                        Click any event timestamp, curve coordinate, or evidence frame below to scrub this player directly to the exact moment.
                      </p>
                    </div>
                  </div>
                )}

                {activeAnalysis ? (
                  <>
                    <AnomalyChart
                      points={activeAnalysis.anomalyTimelinePoints}
                      threshold={settings.anomalyAlertThreshold}
                      onSeekTimestamp={handleSeekTimestamp}
                    />
                    <EventInspector
                      events={activeAnalysis.events}
                      defaultFilter="all"
                      anomalyThreshold={settings.anomalyAlertThreshold}
                      onSeekTimestamp={handleSeekTimestamp}
                      onOpenFrameModal={setModalEvent}
                    />
                  </>
                ) : (
                  <EmptyAnalysisPrompt
                    icon={Clock}
                    title="Story-Based Event Timeline"
                    description="Upload and analyse a video recording to reconstruct its chronological story-based timeline, object interactions, and evidence frames."
                    onAction={() => setActiveSection('analysis')}
                  />
                )}
              </div>
            )}

            {/* 4. OBJECT INTELLIGENCE */}
            {activeSection === 'objects' && (
              <div className="space-y-6">
                {videoPreviewUrl && playableInBrowser && (
                  <div className="glass-surface grid grid-cols-1 gap-4 rounded-xl border border-slate-800/80 p-4 lg:grid-cols-12 items-center">
                    <div className="lg:col-span-5">
                      <video
                        ref={secondaryVideoRef}
                        src={videoPreviewUrl}
                        controls
                        playsInline
                        className="aspect-video w-full rounded-lg border border-slate-800 bg-black object-contain"
                      />
                    </div>
                    <div className="space-y-2 lg:col-span-7">
                      <div className="text-xs font-medium text-cyan-300">
                        Open-World Object Intelligence
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        {activeAnalysis?.fileName || selectedFile?.name}
                      </h2>
                      <p className="text-xs leading-relaxed text-slate-400">
                        Inspect every identified person, vehicle, animal, and object with its assigned ID, observed colour, physical characteristics, movement trajectory, and chronological appearances.
                      </p>
                    </div>
                  </div>
                )}

                {activeAnalysis ? (
                  <ObjectIntelligenceView
                    objects={activeAnalysis.trackedObjects}
                    onSeekTimestamp={handleSeekTimestamp}
                  />
                ) : (
                  <EmptyAnalysisPrompt
                    icon={Box}
                    title="Object Intelligence"
                    description="Upload and analyse a video recording to inspect object identities, visible colours, appearance details, and movement behaviour over time."
                    onAction={() => setActiveSection('analysis')}
                  />
                )}
              </div>
            )}

            {/* 5. ANOMALY DETECTION */}
            {activeSection === 'anomalies' && (
              <div className="space-y-6">
                {videoPreviewUrl && playableInBrowser && (
                  <div className="glass-surface grid grid-cols-1 gap-4 rounded-xl border border-slate-800/80 p-4 lg:grid-cols-12 items-center">
                    <div className="lg:col-span-5">
                      <video
                        ref={secondaryVideoRef}
                        src={videoPreviewUrl}
                        controls
                        playsInline
                        className="aspect-video w-full rounded-lg border border-slate-800 bg-black object-contain"
                      />
                    </div>
                    <div className="space-y-2 lg:col-span-7">
                      <div className="text-xs font-medium text-amber-300">
                        Open-World Unseen Event Inspection
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        Unusualness vs. Safety Risk Separation
                      </h2>
                      <p className="text-xs leading-relaxed text-slate-400">
                        NEMESIS-X evaluates contextual novelty independently from physical danger. Unfamiliar events are never automatically escalated to threats, and insufficient evidence triggers &ldquo;UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED.&rdquo;
                      </p>
                    </div>
                  </div>
                )}

                {activeAnalysis ? (
                  <>
                    <AnomalyChart
                      points={activeAnalysis.anomalyTimelinePoints}
                      threshold={settings.anomalyAlertThreshold}
                      onSeekTimestamp={handleSeekTimestamp}
                    />
                    <EventInspector
                      events={activeAnalysis.events}
                      defaultFilter="anomalies"
                      anomalyThreshold={settings.anomalyAlertThreshold}
                      onSeekTimestamp={handleSeekTimestamp}
                      onOpenFrameModal={setModalEvent}
                    />
                  </>
                ) : (
                  <EmptyAnalysisPrompt
                    icon={ShieldAlert}
                    title="Unseen Event & Anomaly Detection"
                    description="Upload and analyse a video recording to detect unusual movement patterns, unexpected object interactions, and contextual contradictions."
                    onAction={() => setActiveSection('analysis')}
                  />
                )}
              </div>
            )}

            {/* 6. AI ASSISTANT */}
            {activeSection === 'assistant' && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className={videoPreviewUrl && playableInBrowser ? 'xl:col-span-7' : 'xl:col-span-12'}>
                  <AiAssistant
                    analysis={activeAnalysis}
                    messages={chatMessages}
                    onMessagesChange={setChatMessages}
                    onSeekTimestamp={handleSeekTimestamp}
                  />
                </div>

                {videoPreviewUrl && playableInBrowser && (
                  <div className="glass-surface flex flex-col gap-3 rounded-xl border border-slate-800/80 p-4 xl:col-span-5">
                    <div>
                      <h3 className="font-display text-sm font-semibold text-slate-100">
                        Synchronized Video Reference
                      </h3>
                      <p className="text-xs text-slate-400">
                        Timestamps cited by the assistant jump directly to this player
                      </p>
                    </div>
                    <video
                      ref={secondaryVideoRef}
                      src={videoPreviewUrl}
                      controls
                      playsInline
                      className="aspect-video w-full rounded-lg border border-slate-800 bg-black object-contain"
                    />
                    {activeAnalysis && (
                      <div className="rounded-lg border border-slate-800 bg-[#070B16] p-3 text-xs text-slate-400">
                        <div className="font-medium text-slate-200">{activeAnalysis.fileName}</div>
                        <div className="mt-1 font-mono tabular-nums">
                          Duration {formatDuration(activeAnalysis.durationSeconds)} ·{' '}
                          {activeAnalysis.trackedObjects.length} objects ·{' '}
                          {activeAnalysis.events.length} events
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* 7. EVIDENCE GALLERY */}
            {activeSection === 'evidence' && (
              <div className="space-y-6">
                {videoPreviewUrl && playableInBrowser && (
                  <div className="glass-surface grid grid-cols-1 gap-4 rounded-xl border border-slate-800/80 p-4 lg:grid-cols-12 items-center">
                    <div className="lg:col-span-5">
                      <video
                        ref={secondaryVideoRef}
                        src={videoPreviewUrl}
                        controls
                        playsInline
                        className="aspect-video w-full rounded-lg border border-slate-800 bg-black object-contain"
                      />
                    </div>
                    <div className="space-y-2 lg:col-span-7">
                      <div className="text-xs font-medium text-cyan-300">
                        Authentic Visual Evidence
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        {activeAnalysis?.fileName || selectedFile?.name}
                      </h2>
                      <p className="text-xs leading-relaxed text-slate-400">
                        Every frame below is extracted directly from your uploaded video recording. Click &ldquo;Jump to frame&rdquo; on any card to seek this player to that exact timestamp.
                      </p>
                    </div>
                  </div>
                )}

                {activeAnalysis ? (
                  <EvidenceGallery
                    events={activeAnalysis.events}
                    selectedModalEvent={modalEvent}
                    onSelectModalEvent={setModalEvent}
                    onSeekTimestamp={handleSeekTimestamp}
                  />
                ) : (
                  <EmptyAnalysisPrompt
                    icon={Images}
                    title="Evidence Gallery"
                    description="Upload and analyse a playable video recording to extract authentic visual keyframes linked to every detected event."
                    onAction={() => setActiveSection('analysis')}
                  />
                )}
              </div>
            )}

            {/* 8. COMPLETE VIDEO STORY */}
            {activeSection === 'story' && (
              <div className="space-y-6">
                {videoPreviewUrl && playableInBrowser && (
                  <div className="glass-surface grid grid-cols-1 gap-4 rounded-xl border border-slate-800/80 p-4 lg:grid-cols-12 items-center">
                    <div className="lg:col-span-5">
                      <video
                        ref={secondaryVideoRef}
                        src={videoPreviewUrl}
                        controls
                        playsInline
                        className="aspect-video w-full rounded-lg border border-slate-800 bg-black object-contain"
                      />
                    </div>
                    <div className="space-y-2 lg:col-span-7">
                      <div className="text-xs font-medium text-cyan-300">
                        Synchronized Narrative Playback
                      </div>
                      <h2 className="font-display text-base font-semibold text-slate-100">
                        {activeAnalysis?.fileName || selectedFile?.name}
                      </h2>
                      <p className="text-xs leading-relaxed text-slate-400">
                        Click any timestamp embedded inside &ldquo;THE COMPLETE STORY&rdquo; to seek the video directly to that narrative beat.
                      </p>
                    </div>
                  </div>
                )}

                {activeAnalysis ? (
                  <CompleteStoryView
                    story={activeAnalysis.completeStory}
                    fileName={activeAnalysis.fileName}
                    onSeekTimestamp={handleSeekTimestamp}
                  />
                ) : (
                  <EmptyAnalysisPrompt
                    icon={BookOpen}
                    title="Complete Video Story"
                    description="Upload and analyse a video recording to generate THE COMPLETE STORY — a cohesive chronological narrative connecting every object, interaction, and outcome."
                    onAction={() => setActiveSection('analysis')}
                  />
                )}
              </div>
            )}

            {/* 9. ANALYSIS HISTORY */}
            {activeSection === 'history' && (
              <HistoryView
                items={history}
                activeId={activeAnalysis?.id}
                onSelectAnalysis={handleLoadFromHistory}
                onDeleteAnalysis={handleDeleteHistoryItem}
                onGoToUpload={() => setActiveSection('analysis')}
              />
            )}

            {/* 10. SETTINGS */}
            {activeSection === 'settings' && (
              <SettingsView
                settings={settings}
                onUpdateSettings={handleUpdateSettings}
                onClearHistory={handleClearHistory}
                historyCount={history.length}
              />
            )}
          </motion.div>

          {/* Shared Lightbox Modal when triggered outside Overview/Analysis/Evidence */}
          {modalEvent &&
            activeSection !== 'overview' &&
            activeSection !== 'analysis' &&
            activeSection !== 'evidence' &&
            activeAnalysis && (
              <EvidenceGallery
                events={[modalEvent]}
                selectedModalEvent={modalEvent}
                onSelectModalEvent={setModalEvent}
                onSeekTimestamp={handleSeekTimestamp}
              />
            )}
        </main>
      </div>
    </div>
  );
}

function EmptyAnalysisPrompt({
  icon: Icon,
  title,
  description,
  onAction,
}: {
  icon: typeof Activity;
  title: string;
  description: string;
  onAction: () => void;
}) {
  return (
    <div className="glass-surface flex min-h-[340px] flex-col items-center justify-center rounded-xl border border-slate-800/80 p-8 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-cyan-300">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="font-display text-base font-semibold text-slate-100">{title}</h3>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-400">{description}</p>
      <button
        type="button"
        onClick={onAction}
        className="mt-4 inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-95"
      >
        <Film className="h-3.5 w-3.5" />
        <span>Go to Video Analysis</span>
      </button>
    </div>
  );
}
