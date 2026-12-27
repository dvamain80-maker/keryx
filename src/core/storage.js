import {
  APP_VERSION,
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_WEIGHTS,
  IDB_NAME,
  IDB_VERSION,
  STORAGE_KEY
} from '../config/constants.js';
import { isDemoPlaylistSlide, isDemoSermon } from '../config/demoBibles.js';
import { defaultCornerStyle, defaultInterlinearStageStyle, defaultStageConfig } from './state.js';
import { resolveCorners, showToast } from './utils.js';

const STORE_NAMES = ['audioTracks', 'profileAssets', 'pptxSongs', 'pptxMedia', 'bibles', 'pptxRawFiles'];
let dbPromise = null;
let saveDebounceTimer = null;
let lastQuotaWarningAt = 0;

export function openAppDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          STORE_NAMES.forEach((name) => {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name);
            }
          });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (err) {
        reject(err);
      }
    });
  }
  return dbPromise;
}

async function idbOp(storeName, mode, fn) {
  const db = await openAppDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const req = fn(tx.objectStore(storeName));
    tx.oncomplete = () => resolve(req && 'result' in req ? req.result : undefined);
    tx.onerror = () => reject(tx.error);
  });
}

export const idbPut = (storeName, key, val) => idbOp(storeName, 'readwrite', (st) => st.put(val, key));
export const idbGet = (storeName, key) => idbOp(storeName, 'readonly', (st) => st.get(key));
export const idbDelete = (storeName, key) => idbOp(storeName, 'readwrite', (st) => st.delete(key));
export const idbClear = (storeName) => idbOp(storeName, 'readwrite', (st) => st.clear());

export async function idbGetAllEntries(storeName) {
  const db = await openAppDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const results = [];
    const cursorReq = store.openCursor();
    cursorReq.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        results.push({ key: cursor.key, value: cursor.value });
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    cursorReq.onerror = () => reject(cursorReq.error);
  });
}

function sanitizeSectionOrder(order) {
  if (!Array.isArray(order)) return [...DEFAULT_SECTION_ORDER];
  const valid = order.filter((k) => DEFAULT_SECTION_ORDER.includes(k));
  const unique = [...new Set(valid)];
  DEFAULT_SECTION_ORDER.forEach((k) => {
    if (!unique.includes(k)) unique.push(k);
  });
  return unique;
}

export function buildPersistablePayload(state) {
  const stageCopy = { ...state.stage };
  if (stageCopy.bgImageDataUrl && stageCopy.bgImageDataUrl.length > 400000) {
    stageCopy.bgImageDataUrl = '';
  }
  return {
    uiThemeMode: state.uiThemeMode,
    uiLanguage: state.uiLanguage === 'en' ? 'en' : 'es',
    sectionOrder: sanitizeSectionOrder(state.sectionOrder),
    sectionWeights: state.sectionWeights,
    collapsed: state.collapsed,
    hiddenSections: state.hiddenSections,
    activeStageTab: state.activeStageTab,
    onboardingCompleted: Boolean(state.onboardingCompleted),
    initialSetupCompleted: Boolean(state.initialSetupCompleted),
    autoCheckUpdates: Boolean(state.autoCheckUpdates),
    lastSeenVersion: String(state.lastSeenVersion || ''),
    selectedVersionIds: state.selectedVersionIds,
    configuredBiblePath: state.configuredBiblePath,
    demoModeEnabled: Boolean(state.demoModeEnabled),
    savedVerses: state.savedVerses,
    history: state.history,
    interlinear: state.interlinear
      ? {
          enabled: Boolean(state.interlinear.enabled),
          projectWithInterlinear: Boolean(state.interlinear.projectWithInterlinear),
          showStrong: state.interlinear.showStrong !== false,
          showMorph: state.interlinear.showMorph !== false,
          showTranslit: Boolean(state.interlinear.showTranslit),
          showGloss: state.interlinear.showGloss !== false,
          stageStyle: { ...defaultInterlinearStageStyle(), ...(state.interlinear.stageStyle || {}) }
        }
      : undefined,
    praise: {
      tracks: state.praise.tracks,
      collections: state.praise.collections,
      volume: state.praise.volume,
      shuffle: state.praise.shuffle,
      repeat: state.praise.repeat,
      fadeSec: state.praise.fadeSec,
      autoNext: state.praise.autoNext,
      sort: state.praise.sort,
      activeMode: state.praise.activeMode,
      pptxDisplayMode: state.praise.pptxDisplayMode,
      pptxViewFilter: state.praise.pptxViewFilter || 'all',
      activePptxFolder: state.praise.activePptxFolder || '',
      activePptxCollectionId: state.praise.activePptxCollectionId || '',
      audioViewFilter: state.praise.audioViewFilter || 'all',
      activeAudioFolder: state.praise.activeAudioFolder || '',
      activeAudioCollectionId: state.praise.activeAudioCollectionId || ''
    },
    screensaver: {
      source: state.screensaver.source,
      book: state.screensaver.book || '',
      order: state.screensaver.order || 'random',
      intervalSec: state.screensaver.intervalSec
    },
    playlist: state.playlist,
    sermon: state.sermon,
    stage: stageCopy,
    customBgPresets: state.customBgPresets,
    projectionProfiles: state.projectionProfiles,
    activeProfileId: state.activeProfileId,
    monitors: {
      mode: state.monitors.mode,
      sameScreenMode: state.monitors.sameScreenMode === 'fullscreen' ? 'fullscreen' : 'windowed',
      selectedId: state.monitors.selectedId,
      manual: state.monitors.manual
    }
  };
}

export function buildConfigBackupObject(state) {
  return {
    app: 'keryx',
    format: 'keryx-config',
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    state: buildPersistablePayload(state)
  };
}

function persistStateNow(state) {
  try {
    const payload = buildPersistablePayload(state);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    const lbl = document.getElementById('notesSavedLabel');
    if (lbl) {
      lbl.textContent = 'Guardado • ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
  } catch {
    const now = Date.now();
    if (now - lastQuotaWarningAt > 10000) {
      lastQuotaWarningAt = now;
      showToast('No se pudo guardar la sesión local (espacio lleno).', 'warning');
    }
  }
}

export function flushSaveLocal(state) {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  persistStateNow(state);
}

export function saveLocal(state, opts = {}) {
  if (opts.immediate) {
    flushSaveLocal(state);
    return;
  }
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    persistStateNow(state);
  }, 160);
}

export function applyLoadedDataToState(state, data) {
  if (!data || typeof data !== 'object') return false;

    if (data.uiThemeMode) state.uiThemeMode = data.uiThemeMode;
    if (data.uiLanguage === 'en' || data.uiLanguage === 'es') state.uiLanguage = data.uiLanguage;
    if (Array.isArray(data.sectionOrder)) state.sectionOrder = sanitizeSectionOrder(data.sectionOrder);
    if (data.sectionWeights && typeof data.sectionWeights === 'object') {
      const sanitizedWeights = {};
      DEFAULT_SECTION_ORDER.forEach((k) => {
        const v = Number(data.sectionWeights[k]);
        sanitizedWeights[k] = Number.isFinite(v) && v >= 0.25 && v <= 4 ? v : DEFAULT_SECTION_WEIGHTS[k];
      });
      state.sectionWeights = sanitizedWeights;
    }
    if (data.collapsed && typeof data.collapsed === 'object') {
      state.collapsed = { ...state.collapsed, ...data.collapsed };
    }
    if (data.hiddenSections && typeof data.hiddenSections === 'object') {
      const nextHidden = { ...state.hiddenSections, ...data.hiddenSections };
      if (DEFAULT_SECTION_ORDER.every((k) => nextHidden[k])) {
        nextHidden.bible = false;
      }
      state.hiddenSections = nextHidden;
    }
    if (['typo', 'bg', 'ss'].includes(data.activeStageTab)) {
      state.activeStageTab = data.activeStageTab;
    }
    if (typeof data.onboardingCompleted === 'boolean') {
      state.onboardingCompleted = data.onboardingCompleted;
    }
    if (typeof data.initialSetupCompleted === 'boolean') {
      state.initialSetupCompleted = data.initialSetupCompleted;
    }
    if (typeof data.autoCheckUpdates === 'boolean') {
      state.autoCheckUpdates = data.autoCheckUpdates;
    }
    if (typeof data.lastSeenVersion === 'string') {
      state.lastSeenVersion = data.lastSeenVersion;
    }
    if (Array.isArray(data.selectedVersionIds)) state.selectedVersionIds = data.selectedVersionIds;
    if (typeof data.configuredBiblePath === 'string') state.configuredBiblePath = data.configuredBiblePath;
    if (typeof data.demoModeEnabled === 'boolean') state.demoModeEnabled = data.demoModeEnabled;
    if (Array.isArray(data.savedVerses)) state.savedVerses = data.savedVerses;
    if (Array.isArray(data.history)) state.history = data.history;
    if (data.interlinear && typeof data.interlinear === 'object' && state.interlinear) {
      if (typeof data.interlinear.enabled === 'boolean') state.interlinear.enabled = data.interlinear.enabled;
      if (typeof data.interlinear.projectWithInterlinear === 'boolean') {
        state.interlinear.projectWithInterlinear = data.interlinear.projectWithInterlinear;
      }
      if (typeof data.interlinear.showStrong === 'boolean') state.interlinear.showStrong = data.interlinear.showStrong;
      if (typeof data.interlinear.showMorph === 'boolean') state.interlinear.showMorph = data.interlinear.showMorph;
      if (typeof data.interlinear.showTranslit === 'boolean') state.interlinear.showTranslit = data.interlinear.showTranslit;
      if (typeof data.interlinear.showGloss === 'boolean') state.interlinear.showGloss = data.interlinear.showGloss;
      if (data.interlinear.stageStyle && typeof data.interlinear.stageStyle === 'object') {
        state.interlinear.stageStyle = { ...defaultInterlinearStageStyle(), ...data.interlinear.stageStyle };
      }
    }
    if (state.activeBibleTab === 'interlinear') {
      state.activeBibleTab = 'read';
      if (state.interlinear) state.interlinear.enabled = true;
    }

    if (data.praise && typeof data.praise === 'object') {
      Object.assign(state.praise, data.praise, {
        currentId: null,
        queueNext: [],
        hist: [],
        collections: Array.isArray(data.praise.collections) ? data.praise.collections : [],
        pptxViewFilter: ['all', 'folders', 'collections'].includes(data.praise.pptxViewFilter)
          ? data.praise.pptxViewFilter
          : 'all',
        activePptxFolder: typeof data.praise.activePptxFolder === 'string' ? data.praise.activePptxFolder : '',
        activePptxCollectionId:
          typeof data.praise.activePptxCollectionId === 'string' ? data.praise.activePptxCollectionId : '',
        audioViewFilter: ['all', 'folders', 'collections'].includes(data.praise.audioViewFilter)
          ? data.praise.audioViewFilter
          : 'all',
        activeAudioFolder: typeof data.praise.activeAudioFolder === 'string' ? data.praise.activeAudioFolder : '',
        activeAudioCollectionId:
          typeof data.praise.activeAudioCollectionId === 'string' ? data.praise.activeAudioCollectionId : ''
      });
    }
    if (data.screensaver && typeof data.screensaver === 'object') {
      Object.assign(state.screensaver, data.screensaver);
      state.screensaver.book = typeof state.screensaver.book === 'string' ? state.screensaver.book : '';
      state.screensaver.order = state.screensaver.order === 'sequential' ? 'sequential' : 'random';
    }
    if (Array.isArray(data.playlist)) {
      state.playlist = data.playlist;
    }
    if (data.sermon && typeof data.sermon === 'object') {
      state.sermon = { ...state.sermon, ...data.sermon };
    }
    if (!state.demoModeEnabled) {
      state.playlist = state.playlist.filter((s) => !isDemoPlaylistSlide(s));
      if (isDemoSermon(state.sermon)) {
        state.sermon = { title: '', notes: '' };
      }
    }
    if (data.stage && typeof data.stage === 'object') {
      const merged = {
        ...defaultStageConfig(),
        ...data.stage,
        isBlackout: false,
        isClearText: false,
        isTimerProjected: false,
        isFrozen: false
      };
      merged.corners = resolveCorners(merged);
      const defCs = defaultCornerStyle();
      const rawCs = merged.cornerStyle && typeof merged.cornerStyle === 'object' ? merged.cornerStyle : {};
      merged.cornerStyle = {
        matchRefStyle: rawCs.matchRefStyle !== false,
        fontFamily: typeof rawCs.fontFamily === 'string' && rawCs.fontFamily ? rawCs.fontFamily : defCs.fontFamily,
        fontSizePx: Number.isFinite(Number(rawCs.fontSizePx))
          ? Math.max(10, Math.min(42, Number(rawCs.fontSizePx)))
          : defCs.fontSizePx,
        textColor: typeof rawCs.textColor === 'string' && rawCs.textColor ? rawCs.textColor : defCs.textColor,
        bgEnabled: rawCs.bgEnabled !== false,
        bgColor: typeof rawCs.bgColor === 'string' && rawCs.bgColor ? rawCs.bgColor : defCs.bgColor,
        bgOpacity: Number.isFinite(Number(rawCs.bgOpacity))
          ? Math.max(0, Math.min(100, Number(rawCs.bgOpacity)))
          : defCs.bgOpacity,
        bold: rawCs.bold !== false,
        italic: Boolean(rawCs.italic),
        uppercase: rawCs.uppercase !== false
      };
      merged.letterSpacingEm = Number.isFinite(Number(merged.letterSpacingEm))
        ? Math.max(-0.05, Math.min(0.25, Number(merged.letterSpacingEm)))
        : 0;
      merged.refAlign = ['inherit', 'left', 'center', 'right'].includes(merged.refAlign) ? merged.refAlign : 'inherit';
      merged.refBold = merged.refBold !== false;
      merged.refItalic = Boolean(merged.refItalic);
      merged.refUppercase = merged.refUppercase !== false;
      state.stage = merged;
    }
    if (Array.isArray(data.customBgPresets)) {
      state.customBgPresets = data.customBgPresets;
    }
    if (Array.isArray(data.projectionProfiles)) {
      state.projectionProfiles = data.projectionProfiles;
    }
    if ('activeProfileId' in data) {
      state.activeProfileId = data.activeProfileId || null;
    }
    if (data.monitors && typeof data.monitors === 'object') {
      state.monitors.mode = data.monitors.mode || 'auto';
      state.monitors.sameScreenMode = data.monitors.sameScreenMode === 'fullscreen' ? 'fullscreen' : 'windowed';
      state.monitors.selectedId = data.monitors.selectedId || null;
      state.monitors.manual = Array.isArray(data.monitors.manual) ? data.monitors.manual : [];
    }
  return true;
}

export function loadLocal(state) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    applyLoadedDataToState(state, data);
  } catch {
    // Ignorar datos corruptos
  }
}

export function applyConfigDataToState(state, rawData) {
  if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
    throw new Error('El archivo de configuración no es un JSON válido.');
  }
  const source =
    rawData.state && typeof rawData.state === 'object' && !Array.isArray(rawData.state)
      ? rawData.state
      : rawData.alba_v1_state && typeof rawData.alba_v1_state === 'object'
        ? rawData.alba_v1_state
        : rawData;

  const knownKeys = [
    'uiThemeMode',
    'uiLanguage',
    'sectionOrder',
    'stage',
    'projectionProfiles',
    'customBgPresets',
    'monitors',
    'savedVerses',
    'history',
    'sermon',
    'playlist',
    'screensaver',
    'praise',
    'interlinear',
    'selectedVersionIds'
  ];
  const matched = knownKeys.filter((k) => k in source);
  if (matched.length === 0) {
    throw new Error('No se encontraron datos de configuración compatibles con Keryx o Daystar.');
  }
  applyLoadedDataToState(state, source);
  flushSaveLocal(state);
  return {
    sourceApp: rawData.app === 'keryx' ? 'Keryx' : 'Daystar / respaldo',
    importedKeys: matched
  };
}
