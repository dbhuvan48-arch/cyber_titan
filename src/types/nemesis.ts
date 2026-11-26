export type NavSection =
  | 'overview'
  | 'analysis'
  | 'timeline'
  | 'objects'
  | 'anomalies'
  | 'assistant'
  | 'evidence'
  | 'story'
  | 'history'
  | 'settings';

export type EventClassification =
  | 'normal_event'
  | 'unusual_event'
  | 'potentially_dangerous'
  | 'uncertain_event';

export type DangerLevel = 'none' | 'low' | 'moderate' | 'high';

export type SensitivityMode = 'balanced' | 'high' | 'strict';

export interface ObjectAppearance {
  color: string;
  shape: string;
  sizeCategory: string;
  distinguishingCharacteristics: string[];
}

export interface ObjectBehavior {
  initialPosition: string;
  movementDirection: string;
  movementPattern: string;
  positionChanges: string;
  interactions: string[];
  beforeAndAfter: string;
}

export interface ObjectAppearanceRecord {
  timestamp: string;
  timestampSeconds: number;
  activity: string;
  interaction: string;
  locationDescription: string;
}

export interface TrackedObject {
  objectId: string;
  name: string;
  category: string;
  objectType: string;
  appearance: ObjectAppearance;
  behavior: ObjectBehavior;
  firstAppearance: string;
  firstAppearanceSeconds: number;
  lastAppearance: string;
  lastAppearanceSeconds: number;
  associatedEventIds: string[];
  associatedEventTitles: string[];
  relatedObjectIds: string[];
  appearances: ObjectAppearanceRecord[];
  frameDataUrl?: string;
}

export interface EventObjectRef {
  objectId: string;
  name: string;
  color: string;
  roleInEvent: string;
}

export interface StoryBeat {
  timestamp: string;
  timestampSeconds: number;
  heading: string;
  narrative: string;
}

export interface CompleteVideoStory {
  title: string;
  howItBegins: string;
  objectsAndPeoplePresent: string;
  initialActivities: string;
  importantInteractions: string;
  behaviorChanges: string;
  unusualEvents: string;
  whatHappensAfterward: string;
  howItEnds: string;
  fullNarrative: string;
  storyBeats: StoryBeat[];
}

export interface TemporalArc {
  first: string;
  next: string;
  whatChanged: string;
  ending: string;
}

export interface SpatialDynamic {
  id: string;
  subject: string;
  relation: string;
  target: string;
  movementVector: string;
  distanceChange: string;
  timestamp: string;
  timestampSeconds: number;
  interpretation: string;
}

export interface SemanticActivity {
  id: string;
  activityTitle: string;
  startTime: string;
  endTime: string;
  startSeconds: number;
  endSeconds: number;
  atomicSteps: string[];
  holisticMeaning: string;
  participants: string[];
}

export interface VideoEvent {
  id: string;
  title: string;
  timestamp: string;
  timestampSeconds: number;
  endTimestampSeconds: number;
  classification: EventClassification;
  isUnusual: boolean;
  isUncertain: boolean;
  dangerLevel: DangerLevel;
  anomalyScore: number;
  confidence: number;
  objectsInvolved: EventObjectRef[];
  actionsPerformed: string[];
  objectInteractions: string[];
  detailedStory: string;
  aiInterpretation: string;
  whyDetected: string;
  spatialContext: string;
  temporalContext: string;
  observations: string[];
  limitationsOrUncertainty: string;
  frameDataUrl?: string;
}

export interface AnomalyTimelinePoint {
  timestamp: string;
  timestampSeconds: number;
  anomalyIntensity: number;
  activityDensity: number;
  label: string;
}

export interface ChunkedProcessingInfo {
  usedChunking: boolean;
  chunkCount: number;
  chunkDurationSeconds: number;
}

export interface VideoAnalysisResult {
  id: string;
  fileName: string;
  fileSizeBytes: number;
  durationSeconds: number;
  estimatedDurationSeconds?: number;
  analyzedAt: string;
  geminiFileUri?: string;
  geminiFileName?: string;
  mimeType: string;
  sensitivity: SensitivityMode;
  executiveSummary: string;
  sceneContext: string;
  overallConfidence: number;
  audioObserved: boolean;
  audioNotes: string;
  temporalArc: TemporalArc;
  spatialDynamics: SpatialDynamic[];
  semanticActivities: SemanticActivity[];
  trackedObjects: TrackedObject[];
  events: VideoEvent[];
  completeStory: CompleteVideoStory;
  anomalyTimelinePoints: AnomalyTimelinePoint[];
  chunkedProcessingInfo?: ChunkedProcessingInfo;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  referencedTimestamps?: string[];
}

export interface NemesisSettings {
  defaultSensitivity: SensitivityMode;
  anomalyAlertThreshold: number;
  strictUncertaintyMode: boolean;
  autoSeekOnSelect: boolean;
  maxEvidenceFrames: number;
}

export interface AnalysisStageState {
  stage: 'idle' | 'uploading' | 'processing' | 'analyzing' | 'extracting_frames' | 'complete' | 'error';
  progress: number;
  statusLabel: string;
  errorMessage?: string;
}
