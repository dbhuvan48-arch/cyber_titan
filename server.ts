import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import multer from 'multer';
import os from 'node:os';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.resolve(os.tmpdir(), 'nemesis-x-uploads');
const DATA_DIR = path.resolve(process.cwd(), '.nemesis-data');
const FRAMES_DIR = path.resolve(DATA_DIR, 'frames');
const HISTORY_FILE = path.resolve(DATA_DIR, 'history.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });
fs.mkdirSync(FRAMES_DIR, { recursive: true });
if (!fs.existsSync(HISTORY_FILE)) {
  fs.writeFileSync(HISTORY_FILE, '[]', 'utf8');
}

const ALLOWED_EXTENSIONS = new Set(['.mp4', '.mov', '.avi', '.webm']);
const ALLOWED_MIME_MAP: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.mov': 'video/quicktime',
  '.avi': 'video/x-msvideo',
  '.webm': 'video/webm',
};
const ACCEPTED_MIMES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/x-msvideo',
  'video/avi',
  'video/msvideo',
  'video/webm',
  'application/octet-stream',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('permission_denied') || lower.includes('403') || lower.includes('401')) {
    return {
      status: 403,
      message: 'Gemini API key is invalid or unauthorized. Please check your key in the Settings > Secrets panel.',
    };
  }
  if (lower.includes('resource_exhausted') || lower.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API quota exceeded. Wait a moment before retrying or review your quota in Settings > Secrets.',
    };
  }
  if (lower.includes('not_found') || lower.includes('404')) {
    return {
      status: 404,
      message: 'Requested Gemini resource or uploaded video file was not found or has expired.',
    };
  }
  if (lower.includes('gemini_api_key is not configured')) {
    return { status: 500, message: rawMessage };
  }
  return {
    status: 500,
    message: rawMessage || 'Unexpected error during Gemini video intelligence processing.',
  };
}

function formatSecondsToTs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

function safeParseGeminiJson(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const stripped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(stripped) as Record<string, unknown>;
}

async function withGeminiRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
      const isTransient =
        msg.includes('503') ||
        msg.includes('unavailable') ||
        msg.includes('overloaded') ||
        msg.includes('econnreset') ||
        msg.includes('etimedout') ||
        msg.includes('429');
      if (!isTransient || attempt === maxRetries) {
        throw err;
      }
      const delayMs = 1500 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

// Persistent server-side database helpers
function readHistoryDb(): Array<Record<string, unknown>> {
  try {
    const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeHistoryDb(items: Array<Record<string, unknown>>): void {
  const tmpFile = path.resolve(DATA_DIR, `history.${crypto.randomUUID()}.tmp.json`);
  fs.writeFileSync(tmpFile, JSON.stringify(items, null, 2), 'utf8');
  fs.renameSync(tmpFile, HISTORY_FILE);
}

function persistDataUrlFrame(analysisId: string, prefix: string, dataUrl?: string): string | undefined {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/jpeg;base64,')) {
    return typeof dataUrl === 'string' && dataUrl.startsWith('/api/frames/') ? dataUrl : undefined;
  }
  const safeAnalysisId = analysisId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  if (!safeAnalysisId || !safePrefix) return undefined;

  const targetDir = path.resolve(FRAMES_DIR, safeAnalysisId);
  if (!targetDir.startsWith(FRAMES_DIR + path.sep)) return undefined;
  fs.mkdirSync(targetDir, { recursive: true });

  const fileName = `${safePrefix}.jpg`;
  const targetFile = path.resolve(targetDir, fileName);
  if (!targetFile.startsWith(targetDir + path.sep)) return undefined;

  const base64Data = dataUrl.slice('data:image/jpeg;base64,'.length);
  if (base64Data.length > 2 * 1024 * 1024) return undefined; // safety limit per frame
  fs.writeFileSync(targetFile, Buffer.from(base64Data, 'base64'));
  return `/api/frames/${safeAnalysisId}/${fileName}`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.mp4';
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500 MB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Unsupported video format. Please upload MP4, MOV, AVI, or WebM.'));
      return;
    }
    if (file.mimetype && !ACCEPTED_MIMES.has(file.mimetype.toLowerCase())) {
      cb(new Error(`Unsupported MIME type (${file.mimetype}). Supported formats: MP4, MOV, AVI, WebM.`));
      return;
    }
    cb(null, true);
  },
});

const TRACKED_OBJECT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    objectId: { type: Type.STRING, description: 'Sequential identifier such as OBJECT 01, OBJECT 02.' },
    name: { type: Type.STRING, description: 'Concise object name (e.g., Motorcycle, Car, Pedestrian).' },
    category: { type: Type.STRING, description: 'Broad category (e.g., Two-wheeler, Four-wheeler, Person, Animal, Equipment).' },
    objectType: { type: Type.STRING, description: 'Specific observable type, or Unknown / Uncertain if unclear.' },
    appearance: {
      type: Type.OBJECT,
      properties: {
        color: { type: Type.STRING, description: 'Observed visible colour, or "Unknown" / "Uncertain" if not clearly visible. Never invent colours.' },
        shape: { type: Type.STRING, description: 'Observable shape or silhouette.' },
        sizeCategory: { type: Type.STRING, description: 'Relative observable size (Compact, Medium, Large, or Unknown).' },
        distinguishingCharacteristics: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Directly observable visual traits only.',
        },
      },
      required: ['color', 'shape', 'sizeCategory', 'distinguishingCharacteristics'],
    },
    behavior: {
      type: Type.OBJECT,
      properties: {
        initialPosition: { type: Type.STRING },
        movementDirection: { type: Type.STRING },
        movementPattern: { type: Type.STRING },
        positionChanges: { type: Type.STRING },
        interactions: { type: Type.ARRAY, items: { type: Type.STRING } },
        beforeAndAfter: { type: Type.STRING, description: 'Observed behaviour before and after the key event.' },
      },
      required: ['initialPosition', 'movementDirection', 'movementPattern', 'positionChanges', 'interactions', 'beforeAndAfter'],
    },
    firstAppearance: { type: Type.STRING, description: 'Formatted HH:MM:SS or MM:SS timestamp.' },
    firstAppearanceSeconds: { type: Type.NUMBER },
    lastAppearance: { type: Type.STRING, description: 'Formatted HH:MM:SS or MM:SS timestamp.' },
    lastAppearanceSeconds: { type: Type.NUMBER },
    associatedEventIds: { type: Type.ARRAY, items: { type: Type.STRING } },
    associatedEventTitles: { type: Type.ARRAY, items: { type: Type.STRING } },
    relatedObjectIds: { type: Type.ARRAY, items: { type: Type.STRING } },
    appearances: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          timestamp: { type: Type.STRING },
          timestampSeconds: { type: Type.NUMBER },
          activity: { type: Type.STRING },
          interaction: { type: Type.STRING },
          locationDescription: { type: Type.STRING },
        },
        required: ['timestamp', 'timestampSeconds', 'activity', 'interaction', 'locationDescription'],
      },
    },
  },
  required: [
    'objectId',
    'name',
    'category',
    'objectType',
    'appearance',
    'behavior',
    'firstAppearance',
    'firstAppearanceSeconds',
    'lastAppearance',
    'lastAppearanceSeconds',
    'associatedEventIds',
    'associatedEventTitles',
    'relatedObjectIds',
    'appearances',
  ],
};

const EVENT_ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    id: { type: Type.STRING },
    title: { type: Type.STRING },
    timestamp: { type: Type.STRING, description: 'Formatted HH:MM:SS or range like 00:00:01 – 00:00:05.' },
    timestampSeconds: { type: Type.NUMBER },
    endTimestampSeconds: { type: Type.NUMBER },
    classification: {
      type: Type.STRING,
      enum: ['normal_event', 'unusual_event', 'potentially_dangerous', 'uncertain_event'],
    },
    isUnusual: { type: Type.BOOLEAN },
    isUncertain: {
      type: Type.BOOLEAN,
      description: 'True if visual/audio evidence is insufficient or ambiguous.',
    },
    dangerLevel: {
      type: Type.STRING,
      enum: ['none', 'low', 'moderate', 'high'],
      description: 'Actual safety risk level, never automatically escalated solely because an event is unfamiliar.',
    },
    anomalyScore: { type: Type.NUMBER, description: '0 to 100 AI-generated contextual deviation indicator (not a probability).' },
    confidence: { type: Type.NUMBER, description: '0 to 100 AI confidence based on visual/audio clarity.' },
    objectsInvolved: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          objectId: { type: Type.STRING },
          name: { type: Type.STRING },
          color: { type: Type.STRING, description: 'Visible colour or Unknown.' },
          roleInEvent: { type: Type.STRING },
        },
        required: ['objectId', 'name', 'color', 'roleInEvent'],
      },
    },
    actionsPerformed: { type: Type.ARRAY, items: { type: Type.STRING } },
    objectInteractions: { type: Type.ARRAY, items: { type: Type.STRING } },
    detailedStory: {
      type: Type.STRING,
      description: 'Rich chronological narrative describing strictly what is observed in the event.',
    },
    aiInterpretation: {
      type: Type.STRING,
      description: 'AI contextual interpretation, clearly separated from direct visual observations.',
    },
    whyDetected: { type: Type.STRING, description: 'Reason why this event is normal, unusual, dangerous, or uncertain.' },
    spatialContext: { type: Type.STRING },
    temporalContext: { type: Type.STRING },
    observations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Directly observed visual and audio facts.',
    },
    limitationsOrUncertainty: {
      type: Type.STRING,
      description: 'Occlusion, blur, or missing context; include "UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED." when uncertain.',
    },
  },
  required: [
    'id',
    'title',
    'timestamp',
    'timestampSeconds',
    'endTimestampSeconds',
    'classification',
    'isUnusual',
    'isUncertain',
    'dangerLevel',
    'anomalyScore',
    'confidence',
    'objectsInvolved',
    'actionsPerformed',
    'objectInteractions',
    'detailedStory',
    'aiInterpretation',
    'whyDetected',
    'spatialContext',
    'temporalContext',
    'observations',
    'limitationsOrUncertainty',
  ],
};

const ANALYSIS_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    estimatedDurationSeconds: {
      type: Type.NUMBER,
      description: 'Total observed duration of the video in seconds.',
    },
    executiveSummary: {
      type: Type.STRING,
      description: 'Concise high-level summary of the video sequence.',
    },
    sceneContext: {
      type: Type.STRING,
      description: 'Description of the physical environment, baseline expected activity, lighting, and setting.',
    },
    overallConfidence: {
      type: Type.NUMBER,
      description: 'Overall confidence score (0-100) based on visual clarity, occlusion, and contextual completeness.',
    },
    audioObserved: {
      type: Type.BOOLEAN,
      description: 'True if audible speech, ambient sounds, or acoustic cues were clearly present and analyzed.',
    },
    audioNotes: {
      type: Type.STRING,
      description: 'Summary of relevant audio cues observed, or note that no significant audio track was detected.',
    },
    temporalArc: {
      type: Type.OBJECT,
      properties: {
        first: { type: Type.STRING, description: 'What happened first in the video.' },
        next: { type: Type.STRING, description: 'How the sequence developed next.' },
        whatChanged: { type: Type.STRING, description: 'Key transitions, shifts, or unexpected changes over time.' },
        ending: { type: Type.STRING, description: 'How the video sequence concluded.' },
      },
      required: ['first', 'next', 'whatChanged', 'ending'],
    },
    spatialDynamics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          subject: { type: Type.STRING },
          relation: { type: Type.STRING, description: 'Spatial relationship (e.g., approaches, circumvents, stops near).' },
          target: { type: Type.STRING },
          movementVector: { type: Type.STRING, description: 'Trajectory and direction of motion.' },
          distanceChange: { type: Type.STRING, description: 'Qualitative relative distance shift without inventing exact measurements.' },
          timestamp: { type: Type.STRING, description: 'Formatted HH:MM:SS or MM:SS.' },
          timestampSeconds: { type: Type.NUMBER },
          interpretation: { type: Type.STRING, description: 'Why this spatial relationship matters in context.' },
        },
        required: [
          'id',
          'subject',
          'relation',
          'target',
          'movementVector',
          'distanceChange',
          'timestamp',
          'timestampSeconds',
          'interpretation',
        ],
      },
    },
    semanticActivities: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          id: { type: Type.STRING },
          activityTitle: { type: Type.STRING },
          startTime: { type: Type.STRING },
          endTime: { type: Type.STRING },
          startSeconds: { type: Type.NUMBER },
          endSeconds: { type: Type.NUMBER },
          atomicSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
          holisticMeaning: { type: Type.STRING },
          participants: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'id',
          'activityTitle',
          'startTime',
          'endTime',
          'startSeconds',
          'endSeconds',
          'atomicSteps',
          'holisticMeaning',
          'participants',
        ],
      },
    },
    trackedObjects: {
      type: Type.ARRAY,
      description: 'Every significant person, vehicle, animal, or object observed across the recording with consistent temporary IDs.',
      items: TRACKED_OBJECT_SCHEMA,
    },
    events: {
      type: Type.ARRAY,
      description: 'Chronological list of story-based events covering normal, unusual, potentially dangerous, and uncertain events.',
      items: EVENT_ITEM_SCHEMA,
    },
    completeStory: {
      type: Type.OBJECT,
      description: 'THE COMPLETE STORY: one cohesive, chronological narrative explaining the entire video.',
      properties: {
        title: { type: Type.STRING },
        howItBegins: { type: Type.STRING },
        objectsAndPeoplePresent: { type: Type.STRING },
        initialActivities: { type: Type.STRING },
        importantInteractions: { type: Type.STRING },
        behaviorChanges: { type: Type.STRING },
        unusualEvents: { type: Type.STRING },
        whatHappensAfterward: { type: Type.STRING },
        howItEnds: { type: Type.STRING },
        fullNarrative: {
          type: Type.STRING,
          description: 'Cohesive multi-paragraph chronological story connecting all related activities seamlessly.',
        },
        storyBeats: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              timestamp: { type: Type.STRING },
              timestampSeconds: { type: Type.NUMBER },
              heading: { type: Type.STRING },
              narrative: { type: Type.STRING },
            },
            required: ['timestamp', 'timestampSeconds', 'heading', 'narrative'],
          },
        },
      },
      required: [
        'title',
        'howItBegins',
        'objectsAndPeoplePresent',
        'initialActivities',
        'importantInteractions',
        'behaviorChanges',
        'unusualEvents',
        'whatHappensAfterward',
        'howItEnds',
        'fullNarrative',
        'storyBeats',
      ],
    },
    anomalyTimelinePoints: {
      type: Type.ARRAY,
      description: 'Time-series points spanning the video duration (8 to 24 evenly distributed points plus event peaks).',
      items: {
        type: Type.OBJECT,
        properties: {
          timestamp: { type: Type.STRING },
          timestampSeconds: { type: Type.NUMBER },
          anomalyIntensity: { type: Type.NUMBER },
          activityDensity: { type: Type.NUMBER },
          label: { type: Type.STRING },
        },
        required: ['timestamp', 'timestampSeconds', 'anomalyIntensity', 'activityDensity', 'label'],
      },
    },
  },
  required: [
    'executiveSummary',
    'sceneContext',
    'overallConfidence',
    'audioObserved',
    'audioNotes',
    'temporalArc',
    'spatialDynamics',
    'semanticActivities',
    'trackedObjects',
    'events',
    'completeStory',
    'anomalyTimelinePoints',
  ],
};

function buildSystemInstruction(params: {
  safeDuration: number;
  sensitivityGuidance: string;
  strictUncertaintyMode: boolean;
}): string {
  return `You are NEMESIS-X, an open-world video intelligence engine designed to understand complex video sequences and identify events that have never been defined in advance.

CORE ANALYTICAL PRINCIPLES:
1. OPEN-WORLD REASONING (NOT CLOSED-SET LABELS): Never treat analysis as isolated frame-by-frame object detection. Analyze continuous visual sequences and any audible cues across the video (${params.safeDuration > 0 ? `${params.safeDuration} seconds` : 'full recording'}).
2. ADVANCED OBJECT INTELLIGENCE:
   - Assign sequential temporary IDs (OBJECT 01, OBJECT 02, OBJECT 03...) and maintain identity across timestamps ONLY when visual evidence supports continuity.
   - Provide Object Identification (name, category, objectType), Object Appearance (visible colour, shape, sizeCategory, distinguishingCharacteristics), and Object Behaviour (initialPosition, movementDirection, movementPattern, positionChanges, interactions, beforeAndAfter), plus chronological appearances.
   - CRITICAL ACCURACY RULE: NEVER invent an object's colour, type, characteristics, or behaviour. If colour or object type is unclear, blurry, or obscured, output "Unknown" or "Uncertain".
3. STORY-BASED EVENT TIMELINE & SEPARATION OF FACTS VS INTERPRETATION:
   - Write each event's detailedStory as a vivid, chronological, factual story referencing the exact OBJECT IDs, their visible colours, actions, and interactions.
   - Keep directly observed facts (observations & detailedStory) strictly separate from aiInterpretation.
4. OPEN-WORLD UNSEEN EVENT CLASSIFICATION:
   - Explicitly distinguish between:
     * 'normal_event': Routine expected behaviour in context.
     * 'unusual_event': Unexpected interactions, unusual movement patterns, contextual contradictions, or unfamiliar activity sequences.
     * 'potentially_dangerous': Verified physical hazard, collision, injury risk, fire/smoke, or immediate safety danger.
     * 'uncertain_event': Ambiguous, occluded, low-visibility, or insufficient evidence.
   - NEVER automatically classify an unfamiliar or unusual activity as dangerous.
   - ${params.strictUncertaintyMode ? 'Whenever confidence is below 55 or visual evidence is insufficient/occluded, classify as "uncertain_event", set isUncertain: true, and include "UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED." in limitationsOrUncertainty.' : 'Whenever evidence is genuinely ambiguous or occluded, classify as "uncertain_event", set isUncertain: true, and include "UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED." in limitationsOrUncertainty.'}
   - ${params.sensitivityGuidance}
5. TEMPORAL, SPATIAL & SEMANTIC REASONING:
   - Temporal: Identify what happened first, next, what changed, and how it ended.
   - Spatial: Analyze relative positions, directions, and qualitative distance changes without claiming exact physical measurements unless visually calibrated.
   - Semantic: Group connected atomic actions (e.g., approaching a vehicle, opening door, entering, driving away) into holistic meaningful activities.
6. COMPLETE VIDEO STORY ("THE COMPLETE STORY"):
   - Synthesize one cohesive, non-repetitive chronological narrative explaining the entire video from beginning to end grounded strictly in visual and audio evidence.
7. GROUNDED TIMESTAMPS: Every timestampSeconds must be within 0 and ${params.safeDuration > 0 ? params.safeDuration : 3600} seconds and strictly ordered chronologically.`;
}

function normalizeAnalysisPayload(
  parsed: Record<string, unknown>,
  safeDuration: number,
  strictUncertaintyMode: boolean
) {
  const estimatedDur =
    typeof parsed.estimatedDurationSeconds === 'number' &&
    Number.isFinite(parsed.estimatedDurationSeconds) &&
    parsed.estimatedDurationSeconds > 0
      ? Math.round(parsed.estimatedDurationSeconds)
      : 0;
  const resolvedDuration = safeDuration > 0 ? safeDuration : estimatedDur;
  const maxDur = resolvedDuration > 0 ? resolvedDuration : 36000;
  parsed.estimatedDurationSeconds = resolvedDuration;

  if (Array.isArray(parsed.events)) {
    parsed.events = parsed.events.map((rawEv: Record<string, unknown>, idx: number) => {
      const confidenceNum = typeof rawEv.confidence === 'number' ? rawEv.confidence : 50;
      const classificationRaw = typeof rawEv.classification === 'string' ? rawEv.classification : 'normal_event';
      const lowConfUncertain = strictUncertaintyMode && confidenceNum < 50;
      const isUncertain =
        Boolean(rawEv.isUncertain) ||
        classificationRaw === 'uncertain_event' ||
        lowConfUncertain;

      const classification = isUncertain
        ? 'uncertain_event'
        : classificationRaw === 'potentially_dangerous' ||
            classificationRaw === 'unusual_event' ||
            classificationRaw === 'normal_event'
          ? classificationRaw
          : 'normal_event';

      const existingLimitation =
        typeof rawEv.limitationsOrUncertainty === 'string' ? rawEv.limitationsOrUncertainty.trim() : '';

      const startSec =
        typeof rawEv.timestampSeconds === 'number' && Number.isFinite(rawEv.timestampSeconds)
          ? Math.min(maxDur, Math.max(0, rawEv.timestampSeconds))
          : 0;
      const endSec =
        typeof rawEv.endTimestampSeconds === 'number' && Number.isFinite(rawEv.endTimestampSeconds)
          ? Math.min(maxDur, Math.max(startSec, rawEv.endTimestampSeconds))
          : startSec;

      const uncertainPrefix = 'UNCERTAIN EVENT – FURTHER INVESTIGATION REQUIRED.';

      return {
        ...rawEv,
        id: typeof rawEv.id === 'string' && rawEv.id ? rawEv.id : `evt-${idx + 1}`,
        timestampSeconds: startSec,
        endTimestampSeconds: endSec,
        timestamp:
          typeof rawEv.timestamp === 'string' && rawEv.timestamp
            ? rawEv.timestamp
            : endSec > startSec
              ? `${formatSecondsToTs(startSec)} – ${formatSecondsToTs(endSec)}`
              : formatSecondsToTs(startSec),
        classification,
        isUncertain,
        isUnusual:
          Boolean(rawEv.isUnusual) ||
          classification === 'unusual_event' ||
          classification === 'potentially_dangerous',
        objectsInvolved: Array.isArray(rawEv.objectsInvolved) ? rawEv.objectsInvolved : [],
        actionsPerformed: Array.isArray(rawEv.actionsPerformed) ? rawEv.actionsPerformed : [],
        objectInteractions: Array.isArray(rawEv.objectInteractions) ? rawEv.objectInteractions : [],
        observations: Array.isArray(rawEv.observations) ? rawEv.observations : [],
        detailedStory:
          typeof rawEv.detailedStory === 'string' && rawEv.detailedStory
            ? rawEv.detailedStory
            : '',
        aiInterpretation:
          typeof rawEv.aiInterpretation === 'string' ? rawEv.aiInterpretation : '',
        limitationsOrUncertainty:
          isUncertain && !existingLimitation.toUpperCase().includes('UNCERTAIN EVENT')
            ? `${uncertainPrefix} ${existingLimitation}`.trim()
            : existingLimitation,
      };
    });
  } else {
    parsed.events = [];
  }

  if (!Array.isArray(parsed.trackedObjects)) {
    parsed.trackedObjects = [];
  } else {
    parsed.trackedObjects = parsed.trackedObjects.map((obj: Record<string, unknown>, idx: number) => ({
      ...obj,
      objectId:
        typeof obj.objectId === 'string' && obj.objectId.trim()
          ? obj.objectId
          : `OBJECT ${String(idx + 1).padStart(2, '0')}`,
      associatedEventIds: Array.isArray(obj.associatedEventIds) ? obj.associatedEventIds : [],
      associatedEventTitles: Array.isArray(obj.associatedEventTitles) ? obj.associatedEventTitles : [],
      relatedObjectIds: Array.isArray(obj.relatedObjectIds) ? obj.relatedObjectIds : [],
      appearances: Array.isArray(obj.appearances) ? obj.appearances : [],
    }));
  }

  if (!parsed.completeStory || typeof parsed.completeStory !== 'object') {
    const summary = typeof parsed.executiveSummary === 'string' ? parsed.executiveSummary : '';
    parsed.completeStory = {
      title: 'The Complete Story',
      howItBegins: summary,
      objectsAndPeoplePresent: 'See Object Intelligence for identified entities.',
      initialActivities: '',
      importantInteractions: '',
      behaviorChanges: '',
      unusualEvents: '',
      whatHappensAfterward: '',
      howItEnds: '',
      fullNarrative: summary,
      storyBeats: [],
    };
  }

  return parsed;
}

async function analyzeChunkedLongVideo(params: {
  ai: GoogleGenAI;
  fileUri: string;
  mimeType: string;
  safeDuration: number;
  sensitivityGuidance: string;
  strictUncertaintyMode: boolean;
  safeFocus: string;
}) {
  const { ai, fileUri, mimeType, safeDuration, sensitivityGuidance, strictUncertaintyMode, safeFocus } = params;
  const CHUNK_SECONDS = 180;
  const OVERLAP_SECONDS = 10;

  const windows: Array<{ start: number; end: number; index: number }> = [];
  let cursor = 0;
  let idx = 0;
  while (cursor < safeDuration) {
    const end = Math.min(safeDuration, cursor + CHUNK_SECONDS);
    windows.push({ start: cursor, end, index: idx });
    if (end >= safeDuration) break;
    cursor = Math.max(cursor + CHUNK_SECONDS - OVERLAP_SECONDS, end - OVERLAP_SECONDS);
    idx += 1;
  }

  const systemInstruction = buildSystemInstruction({
    safeDuration,
    sensitivityGuidance,
    strictUncertaintyMode,
  });

  const chunkSummaries: Array<Record<string, unknown>> = [];
  let rollingObjectRegistry = 'None established yet.';
  let rollingContext = 'Video starts at 00:00:00.';

  for (const win of windows) {
    const chunkPrompt = `Analyze chronological segment ${win.index + 1} of ${windows.length} covering ${formatSecondsToTs(win.start)} to ${formatSecondsToTs(win.end)} (${win.start}s to ${win.end}s of ${safeDuration}s total).
${safeFocus ? `Analyst Focus Context: ${safeFocus}\n` : ''}
Prior Chronological Context: ${rollingContext}
Previously Assigned Object IDs (maintain consistency if the same object reappears with visual evidence): ${rollingObjectRegistry}

Return structured JSON matching the schema for this segment. Ensure all timestampSeconds values are absolute offsets in seconds (${win.start} to ${win.end}).`;

    const response = await withGeminiRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              fileData: {
                fileUri,
                mimeType,
              },
              videoMetadata: {
                startOffset: `${win.start}s`,
                endOffset: `${win.end}s`,
              },
            },
            { text: chunkPrompt },
          ],
        },
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          responseMimeType: 'application/json',
          responseSchema: ANALYSIS_RESPONSE_SCHEMA,
        },
      })
    );

    const rawChunk = (response.text ?? '').trim();
    if (rawChunk) {
      const parsedChunk = safeParseGeminiJson(rawChunk);
      chunkSummaries.push(parsedChunk);
      const objs = Array.isArray(parsedChunk.trackedObjects) ? parsedChunk.trackedObjects : [];
      if (objs.length > 0) {
        rollingObjectRegistry = objs
          .slice(0, 20)
          .map((o: Record<string, unknown>) => {
            const app = (o.appearance as Record<string, unknown>) || {};
            return `${String(o.objectId)}: ${String(o.name)} (${String(app.color || 'Unknown')})`;
          })
          .join('; ');
      }
      if (typeof parsedChunk.executiveSummary === 'string') {
        rollingContext = parsedChunk.executiveSummary.slice(0, 800);
      }
    }
  }

  // Synthesize chronological chunks into one unified, non-repetitive complete analysis
  const compactSegments = chunkSummaries.map((seg, i) => ({
    segmentIndex: i + 1,
    executiveSummary: seg.executiveSummary,
    sceneContext: seg.sceneContext,
    audioObserved: seg.audioObserved,
    audioNotes: seg.audioNotes,
    temporalArc: seg.temporalArc,
    spatialDynamics: seg.spatialDynamics,
    semanticActivities: seg.semanticActivities,
    trackedObjects: seg.trackedObjects,
    events: seg.events,
    completeStory: seg.completeStory,
  }));

  const synthesisPrompt = `You received ${chunkSummaries.length} chronological segment analyses of a ${safeDuration}-second video (${formatSecondsToTs(safeDuration)}).
Merge and synthesize them into ONE unified, non-repetitive open-world intelligence report:
1. Deduplicate overlapping events around chunk boundaries while keeping all distinct chronological events ordered by timestampSeconds.
2. Unify Object IDs (OBJECT 01, OBJECT 02...) and merge each object's chronological appearances across all segments without inventing any visual details.
3. Produce ONE cohesive "completeStory" ("THE COMPLETE STORY") connecting the entire video from beginning to end.
4. Produce unified temporalArc, spatialDynamics, semanticActivities, and 12-24 evenly distributed anomalyTimelinePoints spanning 0s to ${safeDuration}s.

Segment Data:
${JSON.stringify(compactSegments)}`;

  const synthResponse = await withGeminiRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: synthesisPrompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        responseMimeType: 'application/json',
        responseSchema: ANALYSIS_RESPONSE_SCHEMA,
      },
    })
  );

  const rawSynth = (synthResponse.text ?? '').trim();
  const parsedSynth = rawSynth ? safeParseGeminiJson(rawSynth) : chunkSummaries[0] || {};

  return {
    parsed: parsedSynth,
    chunkedProcessingInfo: {
      usedChunking: true,
      chunkCount: windows.length,
      chunkDurationSeconds: CHUNK_SECONDS,
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '50mb' }));

  // Health / History Database Endpoints
  app.get('/api/history', (_req, res) => {
    try {
      const items = readHistoryDb();
      items.sort(
        (a, b) =>
          new Date(String(b.analyzedAt || 0)).getTime() -
          new Date(String(a.analyzedAt || 0)).getTime()
      );
      res.json({ items });
    } catch {
      res.status(500).json({ error: 'Failed to read analysis history database.' });
    }
  });

  app.post('/api/history', (req, res) => {
    try {
      const item = req.body as Record<string, unknown>;
      if (!item || typeof item.id !== 'string' || typeof item.fileName !== 'string') {
        res.status(400).json({ error: 'Invalid analysis report payload.' });
        return;
      }

      const safeId = item.id.replace(/[^a-zA-Z0-9_-]/g, '');
      if (!safeId) {
        res.status(400).json({ error: 'Invalid analysis ID.' });
        return;
      }

      // Persist extracted evidence frames on disk and rewrite URLs cleanly
      const sanitizedEvents = Array.isArray(item.events)
        ? item.events.map((ev: Record<string, unknown>, idx: number) => ({
            ...ev,
            frameDataUrl: persistDataUrlFrame(
              safeId,
              `evt-${idx}-${String(ev.id || idx)}`,
              typeof ev.frameDataUrl === 'string' ? ev.frameDataUrl : undefined
            ),
          }))
        : [];

      const sanitizedObjects = Array.isArray(item.trackedObjects)
        ? item.trackedObjects.map((obj: Record<string, unknown>, idx: number) => ({
            ...obj,
            frameDataUrl: persistDataUrlFrame(
              safeId,
              `obj-${idx}-${String(obj.objectId || idx)}`,
              typeof obj.frameDataUrl === 'string' ? obj.frameDataUrl : undefined
            ),
          }))
        : [];

      const normalizedRecord: Record<string, unknown> = {
        ...item,
        id: safeId,
        events: sanitizedEvents,
        trackedObjects: sanitizedObjects,
      };

      const db = readHistoryDb().filter((existing) => existing.id !== safeId);
      db.unshift(normalizedRecord);
      writeHistoryDb(db.slice(0, 100));

      res.json({ item: normalizedRecord });
    } catch {
      res.status(500).json({ error: 'Failed to save analysis to server database.' });
    }
  });

  app.delete('/api/history/:id', (req, res) => {
    try {
      const safeId = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
      if (!safeId) {
        res.status(400).json({ error: 'Invalid analysis ID.' });
        return;
      }
      const db = readHistoryDb().filter((item) => item.id !== safeId);
      writeHistoryDb(db);

      const frameSubDir = path.resolve(FRAMES_DIR, safeId);
      if (frameSubDir.startsWith(FRAMES_DIR + path.sep)) {
        fs.rmSync(frameSubDir, { recursive: true, force: true });
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete analysis from database.' });
    }
  });

  app.delete('/api/history', (_req, res) => {
    try {
      writeHistoryDb([]);
      fs.rmSync(FRAMES_DIR, { recursive: true, force: true });
      fs.mkdirSync(FRAMES_DIR, { recursive: true });
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Failed to clear analysis history.' });
    }
  });

  app.get('/api/frames/:analysisId/:fileName', (req, res) => {
    const safeId = String(req.params.analysisId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const safeFile = path.basename(String(req.params.fileName || ''));
    if (!safeId || !/^[a-zA-Z0-9_-]+\.jpg$/.test(safeFile)) {
      res.status(400).json({ error: 'Invalid frame path.' });
      return;
    }
    const resolved = path.resolve(FRAMES_DIR, safeId, safeFile);
    if (!resolved.startsWith(FRAMES_DIR + path.sep)) {
      res.status(403).json({ error: 'Forbidden path.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Frame not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // 1. Upload video to server temp storage -> transfer to Gemini File API -> clean up temp file
  app.post('/api/videos/upload', upload.single('video'), async (req, res) => {
    const uploadedTempPath = req.file?.path;
    try {
      if (!req.file || !uploadedTempPath) {
        res.status(400).json({ error: 'No video file provided.' });
        return;
      }

      const resolvedPath = path.resolve(uploadedTempPath);
      if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload file path.' });
        return;
      }

      const ext = path.extname(req.file.originalname).toLowerCase();
      const rawMime = req.file.mimetype ? req.file.mimetype.toLowerCase() : '';
      const resolvedMime =
        rawMime && rawMime !== 'application/octet-stream'
          ? rawMime === 'video/msvideo' || rawMime === 'video/avi'
            ? 'video/x-msvideo'
            : rawMime
          : ALLOWED_MIME_MAP[ext] || 'video/mp4';

      const ai = getGeminiClient();
      const geminiFile = await withGeminiRetry(() =>
        ai.files.upload({
          file: resolvedPath,
          config: {
            mimeType: resolvedMime,
            displayName: path.basename(req.file!.originalname).slice(0, 120),
          },
        })
      );

      res.json({
        fileName: geminiFile.name,
        fileUri: geminiFile.uri,
        mimeType: geminiFile.mimeType || resolvedMime,
        state: geminiFile.state || 'PROCESSING',
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    } finally {
      if (uploadedTempPath) {
        fs.promises.unlink(uploadedTempPath).catch(() => {});
      }
    }
  });

  // 2. Poll Gemini File API processing state
  app.get('/api/videos/status', async (req, res) => {
    try {
      const name = typeof req.query.name === 'string' ? req.query.name.trim() : '';
      if (!/^files\/[a-zA-Z0-9_-]+$/.test(name)) {
        res.status(400).json({ error: 'Invalid Gemini file identifier.' });
        return;
      }

      const ai = getGeminiClient();
      const fileInfo = await ai.files.get({ name });

      res.json({
        fileName: fileInfo.name,
        fileUri: fileInfo.uri,
        mimeType: fileInfo.mimeType,
        state: fileInfo.state,
        error: fileInfo.error?.message,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 3. Run Open-World Video Intelligence Analysis via Gemini Multimodal
  app.post('/api/videos/analyze', async (req, res) => {
    try {
      const { fileUri, mimeType, durationSeconds, sensitivity, focusContext, strictUncertaintyMode } =
        req.body ?? {};

      if (typeof fileUri !== 'string' || !fileUri.startsWith('https://generativelanguage.googleapis.com/')) {
        res.status(400).json({ error: 'Invalid or missing Gemini file URI.' });
        return;
      }
      if (typeof mimeType !== 'string' || !mimeType.startsWith('video/')) {
        res.status(400).json({ error: 'Invalid video MIME type.' });
        return;
      }

      const safeDuration =
        typeof durationSeconds === 'number' && Number.isFinite(durationSeconds) && durationSeconds > 0
          ? Math.round(durationSeconds)
          : 0;
      const safeSensitivity =
        sensitivity === 'high' || sensitivity === 'strict' ? sensitivity : 'balanced';
      const safeFocus = typeof focusContext === 'string' ? focusContext.trim().slice(0, 600) : '';
      const strictUncertainty = strictUncertaintyMode !== false;

      const sensitivityGuidance =
        safeSensitivity === 'strict'
          ? 'Apply strict sensitivity to subtle spatial shifts, brief pauses, micro-interactions, and minor environmental deviations.'
          : safeSensitivity === 'high'
            ? 'Flag moderate-to-subtle contextual deviations, unexpected multi-step sequences, and behavioral changes.'
            : 'Focus on clear contextual anomalies, unexpected object interactions, and meaningful behavioral or environmental shifts.';

      const ai = getGeminiClient();

      // Use chronological chunked processing for long recordings (> 4 minutes)
      if (safeDuration > 240) {
        const chunked = await analyzeChunkedLongVideo({
          ai,
          fileUri,
          mimeType,
          safeDuration,
          sensitivityGuidance,
          strictUncertaintyMode: strictUncertainty,
          safeFocus,
        });

        const normalized = normalizeAnalysisPayload(
          chunked.parsed,
          safeDuration,
          strictUncertainty
        );
        res.json({
          ...normalized,
          chunkedProcessingInfo: chunked.chunkedProcessingInfo,
        });
        return;
      }

      const systemInstruction = buildSystemInstruction({
        safeDuration,
        sensitivityGuidance,
        strictUncertaintyMode: strictUncertainty,
      });

      const userPrompt = `Perform a complete NEMESIS-X open-world video intelligence analysis on this video.${
        safeFocus ? `\n\nAnalyst Focus Context: ${safeFocus}` : ''
      }

Return structured JSON matching the exact schema, including:
- executiveSummary & sceneContext
- temporalArc (first, next, whatChanged, ending)
- spatialDynamics (object positions, movement directions, relative distance changes)
- semanticActivities (complete multi-step activities understood holistically)
- trackedObjects (all actual objects, people, vehicles, and animals with IDs OBJECT 01, OBJECT 02..., visible colours or "Unknown", appearance, behaviour, and chronological appearances)
- events (chronological story-based event timeline with objectsInvolved, actionsPerformed, objectInteractions, detailedStory, aiInterpretation, whyDetected, anomalyScore, confidence, classification, observations, and uncertainty notes)
- completeStory ("THE COMPLETE STORY": cohesive chronological narrative explaining the whole video from beginning to end)
- anomalyTimelinePoints (time-series curve spanning the full video duration).`;

      const response = await withGeminiRetry(() =>
        ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: {
            parts: [
              {
                fileData: {
                  fileUri,
                  mimeType,
                },
              },
              { text: userPrompt },
            ],
          },
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
            responseMimeType: 'application/json',
            responseSchema: ANALYSIS_RESPONSE_SCHEMA,
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Gemini returned an empty analysis response.' });
        return;
      }

      const parsed = safeParseGeminiJson(rawText);
      const normalized = normalizeAnalysisPayload(parsed, safeDuration, strictUncertainty);

      res.json({
        ...normalized,
        chunkedProcessingInfo: {
          usedChunking: false,
          chunkCount: 1,
          chunkDurationSeconds: safeDuration,
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 4. Interactive AI Assistant Q&A grounded on the uploaded video
  app.post('/api/videos/chat', async (req, res) => {
    try {
      const { message, history, fileUri, mimeType, analysisContext } = req.body ?? {};
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Question message cannot be empty.' });
        return;
      }

      const ai = getGeminiClient();
      const safeHistory = Array.isArray(history)
        ? history
            .slice(-10)
            .filter(
              (m): m is { role: 'user' | 'assistant'; content: string } =>
                Boolean(m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
            )
        : [];

      const historyTranscript =
        safeHistory.length > 0
          ? `\n\nPrior Conversation:\n${safeHistory
              .map((m) => `${m.role === 'user' ? 'Analyst' : 'NEMESIS-X'}: ${m.content}`)
              .join('\n')}`
          : '';

      const contextSummary =
        analysisContext && typeof analysisContext === 'object'
          ? `\n\nExtracted Analysis Context:\n${JSON.stringify(analysisContext).slice(0, 24000)}`
          : '';

      const systemInstruction = `You are NEMESIS-X AI Assistant, an expert open-world video intelligence analyst.
Answer the user's question strictly using observable visual and audio evidence from the uploaded video and its extracted analysis context.
Rules:
- Always cite exact timestamps in HH:MM:SS or MM:SS format when referencing moments in the video (e.g., 00:00:05, 00:14, 01:22).
- Reference tracked Object IDs (e.g., OBJECT 01) and observed colours accurately when answering about objects or vehicles.
- Use temporal, spatial, and semantic reasoning rather than listing bare object labels.
- Never invent or extrapolate unseen visual facts, colours, or actions.
- Never automatically label an unusual or unfamiliar activity as dangerous unless clear hazard evidence exists.
- If the requested information is unavailable, occluded, or cannot be verified from the video evidence, respond explicitly with:
"I cannot confidently determine this from the available video evidence." and explain what detail is missing or unclear.`;

      const hasValidFileUri =
        typeof fileUri === 'string' &&
        fileUri.startsWith('https://generativelanguage.googleapis.com/') &&
        typeof mimeType === 'string' &&
        mimeType.startsWith('video/');

      const promptText = `${contextSummary}${historyTranscript}\n\nAnalyst Question: ${message.trim()}`;

      let answerText = '';
      let usedVideoDirectly = false;

      if (hasValidFileUri) {
        try {
          const response = await withGeminiRetry(() =>
            ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [
                  {
                    fileData: {
                      fileUri,
                      mimeType,
                    },
                  },
                  { text: promptText },
                ],
              },
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              },
            })
          );
          answerText = (response.text ?? '').trim();
          usedVideoDirectly = true;
        } catch (videoErr) {
          const msg = videoErr instanceof Error ? videoErr.message.toLowerCase() : '';
          if ((msg.includes('404') || msg.includes('not_found') || msg.includes('permission')) && analysisContext) {
            const fallbackResponse = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: `${promptText}\n\nNote: Raw video file cache expired; answer strictly from the verified Extracted Analysis Context above and state "I cannot confidently determine this from the available video evidence." if any requested detail is not present.`,
              config: {
                systemInstruction,
                thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
              },
            });
            answerText = (fallbackResponse.text ?? '').trim();
          } else {
            throw videoErr;
          }
        }
      } else if (analysisContext) {
        const fallbackResponse = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: promptText,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          },
        });
        answerText = (fallbackResponse.text ?? '').trim();
      } else {
        res.status(400).json({ error: 'No analyzed video context available for chat.' });
        return;
      }

      res.json({
        reply: answerText || 'I cannot confidently determine this from the available video evidence.',
        usedVideoDirectly,
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Multer & Express error middleware
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        res.status(413).json({ error: 'Video exceeds the 500 MB upload limit.' });
        return;
      }
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error.';
    res.status(400).json({ error: message });
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NEMESIS-X server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start NEMESIS-X server:', err);
  process.exit(1);
});
