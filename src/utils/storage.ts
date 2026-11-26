import type { NemesisSettings, VideoAnalysisResult } from '../types/nemesis';

const DB_NAME = 'nemesis_x_intelligence_db';
const STORE_NAME = 'analyses';
const DB_VERSION = 1;
const SETTINGS_KEY = 'nemesis_x_settings_v1';

export const DEFAULT_SETTINGS: NemesisSettings = {
  defaultSensitivity: 'balanced',
  anomalyAlertThreshold: 55,
  strictUncertaintyMode: true,
  autoSeekOnSelect: true,
  maxEvidenceFrames: 24,
};

export function loadSettings(): NemesisSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: NemesisSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveToIndexedDb(analysis: VideoAnalysisResult): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(analysis);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore IndexedDB unavailability
  }
}

async function loadFromIndexedDb(): Promise<VideoAnalysisResult[]> {
  try {
    const db = await openDatabase();
    const items = await new Promise<VideoAnalysisResult[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as VideoAnalysisResult[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items;
  } catch {
    return [];
  }
}

export async function saveAnalysisToHistory(analysis: VideoAnalysisResult): Promise<VideoAnalysisResult> {
  let savedRecord = analysis;
  try {
    const res = await fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(analysis),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.item) {
        savedRecord = data.item as VideoAnalysisResult;
      }
    }
  } catch {
    // Fall back to local IndexedDB persistence
  }
  await saveToIndexedDb(savedRecord);
  return savedRecord;
}

export async function loadAnalysisHistory(): Promise<VideoAnalysisResult[]> {
  let serverItems: VideoAnalysisResult[] = [];
  try {
    const res = await fetch('/api/history');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.items)) {
        serverItems = data.items as VideoAnalysisResult[];
      }
    }
  } catch {
    // Ignore network error and fall back to IndexedDB
  }

  const localItems = await loadFromIndexedDb();
  const mergedMap = new Map<string, VideoAnalysisResult>();
  for (const item of localItems) {
    mergedMap.set(item.id, item);
  }
  for (const item of serverItems) {
    mergedMap.set(item.id, item);
  }

  return Array.from(mergedMap.values()).sort(
    (a, b) => new Date(b.analyzedAt).getTime() - new Date(a.analyzedAt).getTime()
  );
}

export async function deleteAnalysisFromHistory(id: string): Promise<void> {
  try {
    await fetch(`/api/history/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // Ignore network error
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}

export async function clearAnalysisHistory(): Promise<void> {
  try {
    await fetch('/api/history', { method: 'DELETE' });
  } catch {
    // Ignore network error
  }
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
