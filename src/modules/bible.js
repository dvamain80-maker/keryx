import { BIBLE_BOOKS_CATALOG, ENGLISH_BOOK_NAMES } from '../config/bibleCatalog.js';
import { parseBiblePackZip } from './biblePack.js';
import {
  ICON_BOOK,
  ICON_BOOKMARK,
  ICON_COPY,
  ICON_DOTS,
  ICON_LIST_ADD,
  ICON_OPEN_READ,
  ICON_PLAY,
  ICON_PLUS
} from '../config/constants.js';
import {
  BASE_DEMO_VERSION,
  DEMO_PLAYLIST,
  DEMO_SERMON,
  EXTRA_DEMO_VERSIONS,
  isDemoPlaylistSlide,
  isDemoSermon
} from '../config/demoBibles.js';
import { t } from '../core/i18n.js';
import { platform } from '../core/platform.js';
import { state } from '../core/state.js';
import { idbDelete, idbGetAllEntries, idbPut, saveLocal } from '../core/storage.js';
import {
  copyToClipboard,
  debounce,
  downloadJson,
  escapeHtml,
  normalize,
  openFloatingMenu,
  showToast
} from '../core/utils.js';
import { setFocusedSection } from './layout.js';
import {
  buildInterlinearFullSlide,
  buildInterlinearWordFlowElement,
  ensureInterlinearBookLoaded,
  getInterlinearChapter,
  getInterlinearVerse,
  hideInterlinearTooltip,
  renderLexiconDrawer
} from './interlinear.js';
import { addSlideToPlaylist, projectSlideLive, renderPlaylist } from './sermon.js';
import { renderStage } from './stage.js';

let openSettingsHook = null;
let refreshHook = null;
let bundledBiblesCache = [];
let bundledBiblesStatus = 'idle'; // 'idle' | 'loading' | 'loaded' | 'error'
let bundledBiblesError = '';
let configuredBibleError = '';
let isPickingBible = false;
let isReloadingBible = false;
let isImportingBibleJson = false;
const loadingBundledKeys = new Set();
let versionCarouselObserver = null;

function updateBibleActionButtonsUI() {
  const pickBtn = document.getElementById('btnPickNativeBible');
  if (pickBtn) {
    pickBtn.disabled = isPickingBible;
    pickBtn.textContent = isPickingBible ? 'Cargando archivo...' : 'Configurar archivo (.JSON)';
    pickBtn.classList.toggle('opacity-60', isPickingBible);
    pickBtn.classList.toggle('cursor-not-allowed', isPickingBible);
  }
  const emptyPickBtn = document.querySelector('#btnEmptyPickBible');
  if (emptyPickBtn) {
    emptyPickBtn.disabled = isPickingBible;
    emptyPickBtn.textContent = isPickingBible ? 'Cargando archivo...' : 'Cargar archivo de Biblia (.JSON)';
    emptyPickBtn.classList.toggle('opacity-60', isPickingBible);
    emptyPickBtn.classList.toggle('cursor-not-allowed', isPickingBible);
  }
  const reloadBtn = document.getElementById('btnReloadConfiguredBible');
  if (reloadBtn) {
    reloadBtn.disabled = isReloadingBible || isPickingBible;
    reloadBtn.textContent = isReloadingBible ? 'Recargando...' : 'Recargar';
    reloadBtn.classList.toggle('opacity-60', reloadBtn.disabled);
    reloadBtn.classList.toggle('cursor-not-allowed', reloadBtn.disabled);
  }
}

const SEARCH_BATCH_SIZE = 60;
const BOOK_ORDER_RANK = new Map(BIBLE_BOOKS_CATALOG.map((b, idx) => [b.name, idx]));
const versionSearchIndexCache = new WeakMap();
let currentSearchQuery = '';
let currentSearchAllMatches = [];
let currentSearchBookFilter = '';
let currentSearchRenderedCount = 0;

export function setBibleOpenSettingsHook(fn) {
  openSettingsHook = fn;
}

export function setBibleRefreshHook(fn) {
  refreshHook = fn;
}

export function getVersionById(id) {
  return state.versions.find((v) => v.id === id) || state.versions[0] || null;
}

export function getActiveVersions() {
  return state.selectedVersionIds.map(getVersionById).filter(Boolean);
}

export function getVersionDisplayCode(ver) {
  if (!ver) return 'Biblia';
  const rawName = String(ver.name || '').trim();
  if (ver.isDemo) return rawName || 'Demo';
  const sepMatch = rawName.match(/^(.+?)\s+[—–-]\s+(.+)$/);
  if (sepMatch) {
    return sepMatch[1].trim();
  }
  const rawShort = String(ver.short || '').trim();
  if (rawShort) {
    // Recuperar abreviatura completa si una versión anterior la recortó a 4 caracteres (ej. "RVR1" de "RVR1960")
    if (rawShort.length <= 4 && rawName.toUpperCase().startsWith(rawShort.toUpperCase()) && rawName.length <= 12 && !/\s/.test(rawName)) {
      return rawName;
    }
    return rawShort;
  }
  return rawName || 'Biblia';
}

function deriveShortCode(rawName, explicitShort, fullName) {
  if (explicitShort && String(explicitShort).trim()) {
    return String(explicitShort).trim();
  }
  const sepMatch = rawName.match(/^(.+?)\s+[—–-]\s+(.+)$/);
  if (sepMatch) {
    return sepMatch[1].trim();
  }
  const firstToken = rawName.split(/\s+/)[0] || '';
  if (/^[A-Z0-9]{2,12}$/i.test(firstToken) && (rawName.length > 12 || /\s/.test(rawName))) {
    return firstToken.toUpperCase();
  }
  if (fullName && rawName.length <= 12) return rawName;
  return rawName.slice(0, 10).toUpperCase();
}

const KNOWN_EN_VERSION_CODES = new Set([
  'CSB', 'ESV', 'KJV', 'NASB', 'NASB2020', 'NIV', 'NKJV', 'NLT', 'NRSV', 'AMP', 'MSG', 'NET', 'WEB', 'ASV', 'YLT'
]);
const KNOWN_ES_VERSION_CODES = new Set([
  'RVR1960', 'RVR', 'RVA2015', 'RVC', 'NVI', 'NTV', 'LBLA', 'NBLA', 'DHH94I', 'DHHS94', 'TLA', 'TLAI',
  'PDT', 'BTX', 'JBS', 'BLP', 'BLS', 'RV1909', 'CLÁ', 'CLA', 'MOD', 'VIV'
]);

/**
 * Normaliza o infiere el idioma de una Biblia cargada o incluida.
 */
export function getBibleLanguageInfo(verOrEntry) {
  if (!verOrEntry || typeof verOrEntry !== 'object') return null;
  const rawLangObj = verOrEntry.language ?? verOrEntry.lang;
  const rawLang =
    typeof rawLangObj === 'object' && rawLangObj !== null
      ? String(rawLangObj.iso_639_1 || rawLangObj.iso_639_3 || rawLangObj.language_tag || rawLangObj.local_name || '').trim()
      : String(rawLangObj || '').trim();

  if (rawLang) {
    const low = rawLang.toLowerCase();
    if (low.startsWith('es') || low === 'spa' || low.includes('español') || low.includes('spanish')) {
      return { key: 'es', code: 'ES', label: 'Español' };
    }
    if (low.startsWith('en') || low === 'eng' || low.includes('english') || low.includes('inglés') || low.includes('ingles')) {
      return { key: 'en', code: 'EN', label: 'Inglés' };
    }
    return { key: low, code: low.slice(0, 2).toUpperCase(), label: rawLang.toUpperCase() };
  }

  const candidates = [
    String(verOrEntry.short || '').trim().toUpperCase(),
    String(verOrEntry.name || '').trim().split(/\s+/)[0]?.toUpperCase() || ''
  ].filter(Boolean);

  for (const token of candidates) {
    if (KNOWN_EN_VERSION_CODES.has(token)) return { key: 'en', code: 'EN', label: 'Inglés' };
    if (KNOWN_ES_VERSION_CODES.has(token)) return { key: 'es', code: 'ES', label: 'Español' };
  }
  return null;
}

function renderLanguageBadgeHtml(item) {
  const info = getBibleLanguageInfo(item);
  if (!info) return '';
  if (info.key === 'es') {
    const lbl = t('bible.langEs');
    return `<span data-lang-badge="es" title="${escapeHtml(t('bible.langTooltip', { lang: lbl }))}" class="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 border border-amber-200/80 dark:border-amber-800/60 text-[9px] font-bold shrink-0">${escapeHtml(lbl)}</span>`;
  }
  if (info.key === 'en') {
    const lbl = t('bible.langEn');
    return `<span data-lang-badge="en" title="${escapeHtml(t('bible.langTooltip', { lang: lbl }))}" class="px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-900/40 text-sky-900 dark:text-sky-200 border border-sky-200/80 dark:border-sky-800/60 text-[9px] font-bold shrink-0">${escapeHtml(lbl)}</span>`;
  }
  return `<span data-lang-badge="${escapeHtml(info.key)}" title="${escapeHtml(t('bible.langTooltip', { lang: info.label }))}" class="px-1.5 py-0.5 rounded bg-alba-inset text-alba-ink  text-[9px] font-bold shrink-0">${escapeHtml(info.label)}</span>`;
}

export function parseBibleJsonObject(parsed, fallbackName, meta = {}) {
  let booksMap = {};
  if (Array.isArray(parsed?.books)) {
    parsed.books.forEach((b) => {
      if (b && b.name && b.chapters) booksMap[b.name] = b.chapters;
    });
  } else if (parsed?.books && typeof parsed.books === 'object') {
    booksMap = parsed.books;
  } else {
    throw new Error('El archivo JSON no contiene la propiedad "books".');
  }

  const rawName = String(parsed.name || parsed.version || fallbackName || 'Biblia Local').trim();
  const sepMatch = rawName.match(/^(.+?)\s+[—–-]\s+(.+)$/);
  const cleanName = sepMatch ? sepMatch[1].trim() : rawName;
  const fullName = String(parsed.fullName || (sepMatch ? sepMatch[2].trim() : '') || '').trim();
  const short = deriveShortCode(rawName, parsed.short, fullName);
  const langInfo = getBibleLanguageInfo({
    language: meta.language ?? parsed.language ?? parsed.lang,
    short,
    name: cleanName,
    fullName
  });
  const language = langInfo ? langInfo.key : '';

  return {
    id: meta.id || parsed.id || 'local-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
    name: cleanName,
    short,
    fullName,
    language,
    books: booksMap,
    filePath: meta.filePath || null,
    isDemo: Boolean(meta.isDemo)
  };
}

export function ensureValidLocation() {
  if (state.versions.length === 0) {
    state.selectedVersionIds = [];
    state.selectedBook = '';
    state.selectedChapter = '';
    state.selectedVerseFilter = null;
    return;
  }

  const validIds = state.selectedVersionIds.filter((id) => state.versions.some((v) => v.id === id));
  state.selectedVersionIds = validIds.length > 0 ? validIds : [state.versions[0].id];

  const active = getActiveVersions();
  const hasBook =
    state.selectedBook &&
    active.some((v) => v.books?.[state.selectedBook] && Object.keys(v.books[state.selectedBook]).length > 0);

  if (!hasBook) {
    let firstBook = '';
    for (const meta of BIBLE_BOOKS_CATALOG) {
      if (active.some((v) => v.books?.[meta.name] && Object.keys(v.books[meta.name]).length > 0)) {
        firstBook = meta.name;
        break;
      }
    }
    if (!firstBook) {
      const anyKeys = Object.keys(active[0]?.books || {});
      firstBook = anyKeys[0] || '';
    }
    state.selectedBook = firstBook;
    state.selectedChapter = '';
    state.selectedVerseFilter = null;
  }

  if (state.selectedBook) {
    const chSet = new Set();
    active.forEach((v) => {
      Object.keys(v.books?.[state.selectedBook] || {}).forEach((ch) => chSet.add(ch));
    });
    const sortedChs = Array.from(chSet).sort((a, b) => Number(a) - Number(b));
    if (!state.selectedChapter || !chSet.has(String(state.selectedChapter))) {
      state.selectedChapter = sortedChs[0] || '';
    }
  }
}

export async function loadSavedBiblesOnBoot() {
  state.versions = [];
  try {
    const entries = await idbGetAllEntries('bibles');
    entries.forEach((entry) => {
      const v = entry?.value;
      if (v && v.id && v.books && !v.isDemo) {
        state.versions.push(v);
      }
    });
  } catch {
    // Ignorar fallo de IndexedDB en entornos limitados
  }

  configuredBibleError = '';
  if (state.configuredBiblePath && platform.isDesktopNative()) {
    try {
      const raw = await platform.readTextFile(state.configuredBiblePath);
      const parsed = JSON.parse(raw);
      const fileName = state.configuredBiblePath.split(/[\\/]/).pop()?.replace(/\.json$/i, '') || 'Biblia';
      const configuredVer = parseBibleJsonObject(parsed, fileName, {
        id: parsed.id || 'configured-bible',
        filePath: state.configuredBiblePath
      });
      state.versions = state.versions.filter(
        (v) => v.id !== configuredVer.id && v.filePath !== state.configuredBiblePath
      );
      state.versions.unshift(configuredVer);
      await idbPut('bibles', configuredVer.id, configuredVer).catch(() => {});
    } catch (err) {
      configuredBibleError = err?.message || String(err);
      showToast(`No se pudo cargar la Biblia configurada en "${state.configuredBiblePath}": ${configuredBibleError}`, 'error');
    }
  }

  if (state.demoModeEnabled) {
    injectDemoVersions();
  }

  await loadBundledBiblesCatalog();
  ensureValidLocation();
}

export async function loadBundledBiblesCatalog() {
  bundledBiblesStatus = 'loading';
  bundledBiblesError = '';
  renderBundledBiblesList();
  try {
    bundledBiblesCache = await platform.listBundledBibles();
    bundledBiblesStatus = 'loaded';
  } catch (err) {
    bundledBiblesCache = [];
    bundledBiblesStatus = 'error';
    bundledBiblesError = err?.message || String(err);
    showToast(`Error al listar Biblias incluidas: ${bundledBiblesError}`, 'error');
  } finally {
    renderBundledBiblesList();
  }
  return bundledBiblesCache;
}

export async function loadBundledBibleEntry(entry, opts = {}) {
  const entryKey = entry?.path || entry?.id;
  if (!entry?.path || !entryKey) return false;
  if (loadingBundledKeys.has(entryKey)) return false;

  loadingBundledKeys.add(entryKey);
  renderBundledBiblesList();
  try {
    const raw = await platform.readTextFile(entry.path);
    const parsed = JSON.parse(raw);
    const ver = parseBibleJsonObject(parsed, entry.short || entry.name, {
      id: parsed.id || entry.id,
      filePath: entry.path,
      language: entry.language
    });
    if (entry.fullName && !ver.fullName) ver.fullName = entry.fullName;
    if (entry.language && !ver.language) ver.language = entry.language;

    state.versions = state.versions.filter((v) => v.id !== ver.id && v.filePath !== entry.path);
    if (opts.makeDefault) {
      state.versions.unshift(ver);
      state.configuredBiblePath = entry.path;
      configuredBibleError = '';
      state.selectedVersionIds = [ver.id, ...state.selectedVersionIds.filter((id) => id !== ver.id)].slice(0, 3);
    } else {
      state.versions.push(ver);
      if (state.selectedVersionIds.length < 3 && !state.selectedVersionIds.includes(ver.id)) {
        state.selectedVersionIds.push(ver.id);
      }
    }

    await idbPut('bibles', ver.id, ver).catch(() => {});
    ensureValidLocation();
    saveLocal(state);
    refreshAllBibleAndStudyUI();
    showToast(`Biblia ${getVersionDisplayCode(ver)} cargada`, 'success');
    return true;
  } catch (err) {
    showToast('No se pudo cargar la Biblia incluida: ' + (err?.message || err), 'error');
    return false;
  } finally {
    loadingBundledKeys.delete(entryKey);
    renderBundledBiblesList();
  }
}

function injectDemoVersions() {
  [BASE_DEMO_VERSION, ...EXTRA_DEMO_VERSIONS].forEach((dv) => {
    if (!state.versions.some((v) => v.id === dv.id)) {
      state.versions.push({ ...dv, isDemo: true });
    }
  });
}

export function enableDemoData() {
  state.demoModeEnabled = true;
  injectDemoVersions();

  if (state.playlist.length === 0) {
    state.playlist = DEMO_PLAYLIST.map((s) => ({ ...s }));
    state.activePlaylistIndex = 0;
    state.liveSlide = state.playlist[0];
  }
  if (!state.sermon.title && !state.sermon.notes) {
    state.sermon = { ...DEMO_SERMON };
  }

  ensureValidLocation();
  saveLocal(state);
  refreshAllBibleAndStudyUI();
  showToast('Datos de prueba activados', 'success');
}

export function disableDemoData() {
  state.demoModeEnabled = false;
  state.versions = state.versions.filter((v) => !v.isDemo);
  state.selectedVersionIds = state.selectedVersionIds.filter((id) => state.versions.some((v) => v.id === id));

  state.playlist = state.playlist.filter((s) => !isDemoPlaylistSlide(s));
  if (state.activePlaylistIndex >= state.playlist.length) {
    state.activePlaylistIndex = state.playlist.length > 0 ? 0 : -1;
  }
  if (isDemoPlaylistSlide(state.liveSlide)) {
    state.liveSlide = state.playlist[0] || null;
  }
  if (isDemoSermon(state.sermon)) {
    state.sermon = { title: '', notes: '' };
  }

  ensureValidLocation();
  saveLocal(state);
  refreshAllBibleAndStudyUI();
  showToast('Datos de prueba desactivados');
}

export function refreshAllBibleAndStudyUI() {
  const titleInput = document.getElementById('sermonTitleInput');
  const notesInput = document.getElementById('sermonNotesTextarea');
  if (titleInput) titleInput.value = state.sermon.title || '';
  if (notesInput) notesInput.value = state.sermon.notes || '';

  renderVersionSelectorBar();
  renderSettingsBibleList();
  updateLocationLabels();
  renderMultiVerseBar();
  renderChapterVerses();
  renderPlaylist();
  updateDemoModeUI();
  if (state.activeBibleTab === 'search' && document.getElementById('smartSearchInput')?.value.trim()) {
    runSmartSearch({ preserveBookFilter: true });
  }
  if (refreshHook) refreshHook();
  renderStage();
}

export function updateDemoModeUI() {
  const badge = document.getElementById('cfgDemoStatusBadge');
  const btn = document.getElementById('btnToggleDemoData');
  const quickRow = document.getElementById('searchQuickCitesRow');
  const on = Boolean(state.demoModeEnabled);

  if (badge) {
    badge.textContent = on ? t('settings.demoOn') : t('settings.demoOff');
    badge.className = `px-2 py-0.5 rounded-full text-[10px] font-bold ${
      on ? 'bg-alba-accent text-alba-accent-ink' : 'bg-alba-inset text-alba-accent'
    }`;
  }
  if (btn) {
    btn.textContent = on ? t('settings.demoDisableBtn') : t('settings.demoEnableBtn');
    btn.className = `px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition ${
      on
        ? 'bg-alba-danger-soft text-alba-danger hover:bg-red-200'
        : 'bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink'
    }`;
  }
  if (quickRow) {
    quickRow.classList.toggle('hidden', state.versions.length === 0 || !on);
  }
}

export async function pickAndConfigureNativeBible() {
  if (!platform.isDesktopNative()) {
    document.getElementById('jsonFileInput')?.click();
    return false;
  }
  if (isPickingBible) return false;
  isPickingBible = true;
  updateBibleActionButtonsUI();
  try {
    const filePath = await platform.pickBibleFile();
    if (!filePath) return false;
    const raw = await platform.readTextFile(filePath);
    const parsed = JSON.parse(raw);
    const fileName = filePath.split(/[\\/]/).pop()?.replace(/\.json$/i, '') || 'Biblia';
    const ver = parseBibleJsonObject(parsed, fileName, {
      id: parsed.id || 'configured-bible',
      filePath
    });

    state.configuredBiblePath = filePath;
    configuredBibleError = '';
    state.versions = state.versions.filter((v) => v.id !== ver.id && v.filePath !== filePath);
    state.versions.unshift(ver);
    await idbPut('bibles', ver.id, ver).catch(() => {});

    if (!state.selectedVersionIds.includes(ver.id)) {
      state.selectedVersionIds = [ver.id, ...state.selectedVersionIds].slice(0, 3);
    }

    ensureValidLocation();
    saveLocal(state);
    refreshAllBibleAndStudyUI();
    showToast(`Biblia "${ver.name}" configurada`, 'success');
    return true;
  } catch (err) {
    configuredBibleError = err?.message || String(err);
    renderSettingsBibleList();
    showToast('Error al cargar archivo de Biblia: ' + configuredBibleError, 'error');
    return false;
  } finally {
    isPickingBible = false;
    updateBibleActionButtonsUI();
  }
}

export async function reloadConfiguredBible() {
  if (!state.configuredBiblePath) {
    showToast('No hay ningún archivo de Biblia configurado', 'warning');
    return false;
  }
  if (!platform.isDesktopNative()) {
    showToast('La recarga directa de ruta requiere la aplicación de escritorio', 'warning');
    return false;
  }
  if (isReloadingBible || isPickingBible) return false;
  isReloadingBible = true;
  updateBibleActionButtonsUI();
  try {
    const raw = await platform.readTextFile(state.configuredBiblePath);
    const parsed = JSON.parse(raw);
    const fileName = state.configuredBiblePath.split(/[\\/]/).pop()?.replace(/\.json$/i, '') || 'Biblia';
    const ver = parseBibleJsonObject(parsed, fileName, {
      id: parsed.id || 'configured-bible',
      filePath: state.configuredBiblePath
    });
    configuredBibleError = '';
    state.versions = state.versions.filter((v) => v.id !== ver.id && v.filePath !== state.configuredBiblePath);
    state.versions.unshift(ver);
    await idbPut('bibles', ver.id, ver).catch(() => {});
    ensureValidLocation();
    saveLocal(state);
    refreshAllBibleAndStudyUI();
    showToast(`Biblia "${ver.name}" recargada`, 'success');
    return true;
  } catch (err) {
    configuredBibleError = err?.message || String(err);
    renderSettingsBibleList();
    showToast('Error recargando Biblia: ' + configuredBibleError, 'error');
    return false;
  } finally {
    isReloadingBible = false;
    updateBibleActionButtonsUI();
  }
}

export function renderBibleTabs() {
  document.querySelectorAll('.bible-tab-btn').forEach((btn) => {
    const active = btn.dataset.bibleTab === state.activeBibleTab;
    btn.className = `bible-tab-btn flex-1 min-w-0 px-1 py-1 rounded-md text-[11px] font-semibold text-center whitespace-nowrap truncate transition ${
      active
        ? 'bg-alba-elevated text-alba-ink shadow-sm'
        : 'text-alba-ink-3 hover:text-alba-ink '
    }`;
  });
  document.getElementById('bibleViewRead')?.classList.toggle('hidden', state.activeBibleTab !== 'read');
  document.getElementById('bibleViewSearch')?.classList.toggle('hidden', state.activeBibleTab !== 'search');
  document.getElementById('bibleViewStrong')?.classList.toggle('hidden', state.activeBibleTab !== 'strong');
  document.getElementById('bibleViewSaved')?.classList.toggle('hidden', state.activeBibleTab !== 'saved');
  renderVersionSelectorBar();
  updateInterlinearToggleUI();
}

export function updateInterlinearToggleUI() {
  const btn = document.getElementById('btnToggleInterlinear');
  if (!btn) return;
  const active = Boolean(state.interlinear?.enabled);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  btn.className = active
    ? 'px-2 rounded-lg border border-alba-accent bg-alba-accent text-alba-accent-ink text-[10px] font-semibold shrink-0 inline-flex items-center gap-1 transition'
    : 'px-2 rounded-lg border border-alba-border bg-alba-elevated hover:bg-alba-hover text-[10px] font-semibold text-alba-ink shrink-0 inline-flex items-center gap-1 transition';
}

export function getVersionVerseText(versionObj, bookName, chapterStr, verseNum) {
  if (!versionObj?.books) return '';
  const chStr = String(chapterStr);
  const vStr = String(verseNum);
  const candidates = [bookName];
  const noAccent = normalize(bookName);
  const matchMeta = BIBLE_BOOKS_CATALOG.find(
    (b) => normalize(b.name) === noAccent || b.aliases.includes(noAccent)
  );
  if (matchMeta) {
    if (!candidates.includes(matchMeta.name)) candidates.push(matchMeta.name);
    const plainEs = matchMeta.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (!candidates.includes(plainEs)) candidates.push(plainEs);
    const enName = ENGLISH_BOOK_NAMES[matchMeta.name];
    if (enName && !candidates.includes(enName)) candidates.push(enName);
    if (matchMeta.name === 'Salmos' && !candidates.includes('Psalm')) candidates.push('Psalm');
    if (matchMeta.name === 'Cantares' && !candidates.includes('Song of Songs')) candidates.push('Song of Songs');
  }
  for (const name of candidates) {
    const ch = versionObj.books?.[name]?.[chStr];
    if (ch && ch[vStr] != null) return String(ch[vStr]);
  }
  return '';
}

export function getPrimaryVerseText(bookName, chapterStr, verseNum) {
  const active = getActiveVersions();
  const primary = active[0];
  if (!primary) return '';
  return getVersionVerseText(primary, bookName, chapterStr, verseNum);
}

export function renderDualVersionSelects() {
  const a = document.getElementById('cfgDualVerA');
  const b = document.getElementById('cfgDualVerB');
  if (!a || !b) return;
  const opts = state.versions
    .map((v) => `<option value="${escapeHtml(v.id)}">${escapeHtml(getVersionDisplayCode(v))}</option>`)
    .join('');
  a.innerHTML = opts;
  b.innerHTML = opts;
  const ids = state.versions.map((v) => v.id);
  const st = state.stage;
  const va = ids.includes(st.dualVerA) ? st.dualVerA : ids[0] || '';
  const vb = ids.includes(st.dualVerB) && st.dualVerB !== va ? st.dualVerB : ids.find((i) => i !== va) || ids[0] || '';
  if (va) a.value = va;
  if (vb) b.value = vb;
  const ok = state.versions.length > 1;
  [a, b, document.getElementById('cfgDualEnabled')].forEach((el) => {
    if (el) el.disabled = !ok;
  });
  const note = document.getElementById('cfgDualNote');
  if (note) {
    note.textContent = ok ? '' : 'Necesitas al menos 2 versiones cargadas (pestaña Versiones de Biblia).';
  }
}

export function updateVersionCarouselControls() {
  const container = document.getElementById('versionPillsContainer');
  const prevBtn = document.getElementById('btnVerCarouselPrev');
  const nextBtn = document.getElementById('btnVerCarouselNext');
  if (!container || !prevBtn || !nextBtn) return;

  const hasOverflow = container.scrollWidth > container.clientWidth + 2;
  [prevBtn, nextBtn].forEach((btn) => {
    btn.classList.toggle('hidden', !hasOverflow);
    btn.classList.toggle('flex', hasOverflow);
  });
  if (hasOverflow) {
    prevBtn.disabled = container.scrollLeft <= 2;
    nextBtn.disabled = container.scrollLeft + container.clientWidth >= container.scrollWidth - 2;
    prevBtn.classList.toggle('opacity-35', prevBtn.disabled);
    nextBtn.classList.toggle('opacity-35', nextBtn.disabled);
  }
}

export function renderVersionSelectorBar() {
  const bar = document.getElementById('versionSelectorBar');
  const container = document.getElementById('versionPillsContainer');
  if (!bar || !container) return;

  if (state.versions.length === 0) {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
    state.selectedVersionIds = [];
    updateVersionCarouselControls();
    return;
  }

  if (state.versions.length === 1) {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
    state.selectedVersionIds = [state.versions[0].id];
    updateVersionCarouselControls();
    return;
  }

  if (state.activeBibleTab !== 'read') {
    bar.classList.add('hidden');
    bar.classList.remove('flex');
    updateVersionCarouselControls();
    return;
  }

  bar.classList.remove('hidden');
  bar.classList.add('flex');
  container.innerHTML = '';

  state.versions.forEach((ver) => {
    const isSelected = state.selectedVersionIds.includes(ver.id);
    const code = getVersionDisplayCode(ver);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = ver.fullName ? `${code} — ${ver.fullName}` : code;
    btn.className = `px-2.5 py-1 rounded-full text-[11px] font-semibold border transition flex items-center gap-1 shrink-0 whitespace-nowrap ${
      isSelected
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
        : 'bg-alba-elevated text-alba-accent border-alba-border-strong  hover:bg-alba-hover '
    }`;
    btn.innerHTML = `${isSelected ? '<span>&#8226;</span>' : ''}<span>${escapeHtml(code)}</span>`;

    btn.addEventListener('click', () => {
      if (isSelected) {
        if (state.selectedVersionIds.length === 1) {
          showToast('Debe permanecer al menos 1 versión activa', 'warning');
          return;
        }
        state.selectedVersionIds = state.selectedVersionIds.filter((id) => id !== ver.id);
      } else {
        if (state.selectedVersionIds.length >= 3) {
          showToast('Máximo 3 versiones simultáneas. Desmarca una primero.', 'warning');
          return;
        }
        state.selectedVersionIds.push(ver.id);
      }
      saveLocal(state);
      renderVersionSelectorBar();
      renderChapterVerses();
      if (document.getElementById('smartSearchInput')?.value.trim()) runSmartSearch();
    });

    container.appendChild(btn);
  });

  updateVersionCarouselControls();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => updateVersionCarouselControls());
  }
}

export function renderBundledBiblesList() {
  const countEl = document.getElementById('bundledBiblesCount');
  const hintEl = document.getElementById('bundledBiblesHint');
  const listEl = document.getElementById('bundledBiblesList');
  if (!listEl) return;

  const list = bundledBiblesCache || [];
  if (countEl) countEl.textContent = String(list.length);
  listEl.innerHTML = '';

  if (bundledBiblesStatus === 'loading') {
    if (hintEl) hintEl.textContent = t('bible.bundledSearching');
    listEl.innerHTML =
      `<div class="col-span-full p-3 rounded-xl border border-alba-border bg-alba-elevated text-xs text-alba-ink-3 text-center">${escapeHtml(t('bible.bundledLoading'))}</div>`;
    return;
  }

  if (bundledBiblesStatus === 'error') {
    if (hintEl) hintEl.textContent = t('bible.bundledErrorHint');
    const errBox = document.createElement('div');
    errBox.className =
      'col-span-full p-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/90 dark:bg-red-950/50 flex flex-wrap items-center justify-between gap-2';
    errBox.innerHTML = `
      <p class="text-xs text-red-800 dark:text-red-200 flex-1 min-w-0 break-words">${escapeHtml(t('bible.bundledError', { err: bundledBiblesError || '' }))}</p>
      <button type="button" id="btnRetryBundledBibles" class="px-2.5 py-1 rounded-lg bg-red-700 hover:bg-red-800 text-white text-[11px] font-semibold shrink-0 transition">${escapeHtml(t('common.retry'))}</button>
    `;
    errBox.querySelector('#btnRetryBundledBibles')?.addEventListener('click', () => {
      loadBundledBiblesCatalog();
    });
    listEl.appendChild(errBox);
    return;
  }

  if (list.length === 0) {
    if (hintEl) {
      hintEl.textContent = platform.isDesktopNative()
        ? t('bible.bundledEmptyNative')
        : t('bible.bundledEmptyWeb');
    }
    return;
  }

  if (hintEl) {
    hintEl.textContent = t('bible.bundledHint');
  }

  list.forEach((entry) => {
    const code = entry.short || entry.name;
    const isLoaded = state.versions.some((v) => v.id === entry.id || v.filePath === entry.path);
    const isPrincipal = state.configuredBiblePath === entry.path || (state.versions[0]?.id === entry.id);
    const isBusy = loadingBundledKeys.has(entry.path || entry.id);

    const card = document.createElement('div');
    card.className =
      'p-2.5 rounded-xl bg-alba-inset/60 border border-alba-border flex items-center justify-between gap-2';
    card.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="flex items-center flex-wrap gap-1.5">
          <span class="text-xs font-bold text-alba-ink">${escapeHtml(code)}</span>
          ${renderLanguageBadgeHtml(entry)}
          ${isPrincipal ? `<span class="px-1.5 py-0.5 rounded bg-alba-accent text-alba-accent-ink text-[9px] font-bold">${escapeHtml(t('bible.bundledPrimary'))}</span>` : ''}
        </div>
        <p class="text-[10px] text-alba-ink-3 truncate">${escapeHtml(entry.fullName || t('bible.bundledBooksCount', { n: entry.booksCount || 66 }))}</p>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        ${
          !isLoaded
            ? `<button type="button" data-bundle-act="load" ${isBusy ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[10px] font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed">${escapeHtml(isBusy ? t('bible.bundledLoadingBtn') : t('bible.bundledLoadBtn'))}</button>`
            : `<button type="button" data-bundle-act="default" ${isBusy ? 'disabled' : ''} class="px-2 py-1 rounded-lg bg-alba-inset hover:bg-alba-hover text-[10px] font-semibold transition disabled:opacity-50 disabled:cursor-not-allowed">${escapeHtml(isBusy ? t('bible.bundledLoadingBtn') : isPrincipal ? t('bible.bundledActive') : t('bible.bundledPrimary'))}</button>`
        }
      </div>
    `;

    card.querySelector('[data-bundle-act="load"]')?.addEventListener('click', () => {
      loadBundledBibleEntry(entry, { makeDefault: state.versions.length === 0 });
    });
    card.querySelector('[data-bundle-act="default"]')?.addEventListener('click', () => {
      loadBundledBibleEntry(entry, { makeDefault: true });
    });

    listEl.appendChild(card);
  });
}

export function renderSettingsBibleList() {
  renderDualVersionSelects();
  const countEl = document.getElementById('settingsBibleCount');
  if (countEl) countEl.textContent = String(state.versions.length);

  const pathLabel = document.getElementById('cfgBiblePathLabel');
  if (pathLabel) {
    pathLabel.textContent = state.configuredBiblePath || 'Ningún archivo configurado todavía';
  }
  const errEl = document.getElementById('cfgBibleErrorMsg');
  if (errEl) {
    if (configuredBibleError) {
      errEl.textContent = `Error al cargar: ${configuredBibleError}`;
      errEl.classList.remove('hidden');
    } else {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
  }
  const reloadBtn = document.getElementById('btnReloadConfiguredBible');
  if (reloadBtn) {
    reloadBtn.classList.toggle('hidden', !state.configuredBiblePath);
  }
  updateBibleActionButtonsUI();

  renderBundledBiblesList();

  const container = document.getElementById('settingsBibleList');
  if (!container) return;
  container.innerHTML = '';

  if (state.versions.length === 0) {
    container.innerHTML =
      `<p class="text-xs text-alba-ink-3 text-center py-4">${escapeHtml(t('bible.emptyNoBibles'))}</p>`;
    return;
  }

  state.versions.forEach((ver, idx) => {
    const code = getVersionDisplayCode(ver);
    const bookCount = Object.keys(ver.books || {}).length;
    const row = document.createElement('div');
    row.className =
      'p-3 rounded-xl bg-alba-elevated border border-alba-border flex items-center justify-between gap-2';
    row.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="flex items-center flex-wrap gap-1.5">
          <p class="text-xs font-bold text-alba-ink truncate">${escapeHtml(code)}</p>
          ${renderLanguageBadgeHtml(ver)}
          ${ver.isDemo ? '<span class="px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 text-[9px] font-bold">DEMO</span>' : ''}
          ${idx === 0 ? `<span class="px-1.5 py-0.5 rounded bg-alba-inset text-[9px] font-bold">${escapeHtml(t('bible.primaryBadge'))}</span>` : ''}
        </div>
        <p class="text-[11px] text-alba-ink-3 truncate">${ver.fullName ? `${escapeHtml(ver.fullName)} • ` : ''}${bookCount} ${escapeHtml(t('bible.booksUnit'))}${ver.filePath ? ` • ${escapeHtml(ver.filePath)}` : ''}</p>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-del-ver="${escapeHtml(ver.id)}" class="px-2.5 py-1 rounded-lg bg-alba-danger-soft text-alba-danger text-[11px] font-semibold hover:bg-red-200">${escapeHtml(t('bible.removeBtn'))}</button>
      </div>
    `;
    row.querySelector('[data-del-ver]').addEventListener('click', () => {
      state.versions = state.versions.filter((v) => v.id !== ver.id);
      state.selectedVersionIds = state.selectedVersionIds.filter((id) => id !== ver.id);
      if (ver.filePath && ver.filePath === state.configuredBiblePath) {
        state.configuredBiblePath = '';
        configuredBibleError = '';
      }
      if (!ver.isDemo) {
        idbDelete('bibles', ver.id).catch(() => {});
      }
      ensureValidLocation();
      saveLocal(state);
      renderVersionSelectorBar();
      renderSettingsBibleList();
      updateLocationLabels();
      renderChapterVerses();
      if (refreshHook) refreshHook();
      showToast(`Versión "${code}" eliminada`);
    });
    container.appendChild(row);
  });
}

function bookHasAnyData(bookName) {
  return state.versions.some((v) => v.books?.[bookName] && Object.keys(v.books[bookName]).length > 0);
}

function getChapterVersesUnion(bookName, chapterStr) {
  if (!bookName || !chapterStr) return [];
  const nums = new Set();
  getActiveVersions().forEach((ver) => {
    const chObj = ver.books?.[bookName]?.[chapterStr];
    if (chObj) Object.keys(chObj).forEach((k) => nums.add(Number(k)));
  });
  return Array.from(nums)
    .filter((n) => !isNaN(n))
    .sort((a, b) => a - b);
}

function getBookChaptersUnion(bookName) {
  if (!bookName) return [];
  const chs = new Set();
  getActiveVersions().forEach((ver) => {
    Object.keys(ver.books?.[bookName] || {}).forEach((ch) => chs.add(ch));
  });
  return Array.from(chs).sort((a, b) => Number(a) - Number(b));
}

function getOrderedAvailableBooks() {
  const active = getActiveVersions();
  const avail = new Set();
  active.forEach((ver) => {
    Object.entries(ver.books || {}).forEach(([book, chs]) => {
      if (chs && Object.keys(chs).length > 0) avail.add(book);
    });
  });
  const ordered = [];
  BIBLE_BOOKS_CATALOG.forEach((meta) => {
    if (avail.has(meta.name)) ordered.push(meta.name);
  });
  avail.forEach((b) => {
    if (!ordered.includes(b)) ordered.push(b);
  });
  return ordered;
}

export function formatVerseNumbersRanges(nums) {
  const sorted = [...new Set((nums || []).map(Number).filter((n) => !Number.isNaN(n)))].sort((a, b) => a - b);
  if (sorted.length === 0) return '';
  const parts = [];
  let start = sorted[0];
  let end = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === end + 1) {
      end = sorted[i];
    } else {
      parts.push(start === end ? `${start}` : `${start}-${end}`);
      start = sorted[i];
      end = sorted[i];
    }
  }
  parts.push(start === end ? `${start}` : `${start}-${end}`);
  return parts.join(', ');
}

export function syncCurrentChapterVerseNums() {
  const items = Array.isArray(state.selectedVerses) ? state.selectedVerses : [];
  state.selectedVerseNums = items
    .filter((it) => String(it.book) === String(state.selectedBook) && String(it.chapter) === String(state.selectedChapter))
    .map((it) => Number(it.verse))
    .filter((n) => !Number.isNaN(n))
    .sort((a, b) => a - b);
}

function getEffectiveSelectedVerseItems() {
  const items = Array.isArray(state.selectedVerses) ? state.selectedVerses : [];
  if (items.length > 0) return items;
  if (state.selectedVerseNums.length > 0 && state.selectedBook && state.selectedChapter) {
    return [...new Set(state.selectedVerseNums.map(Number).filter((n) => !Number.isNaN(n)))]
      .sort((a, b) => a - b)
      .map((verse) => ({ book: state.selectedBook, chapter: String(state.selectedChapter), verse }));
  }
  return [];
}

export function formatCrossVerseItemsRef(items) {
  if (!items || !items.length) return '';
  const groups = [];
  items.forEach((it) => {
    const last = groups[groups.length - 1];
    if (last && last.book === it.book && String(last.chapter) === String(it.chapter)) {
      last.verses.push(Number(it.verse));
    } else {
      groups.push({ book: it.book, chapter: String(it.chapter), verses: [Number(it.verse)] });
    }
  });
  return groups
    .map((g, idx) => {
      const rangeStr = formatVerseNumbersRanges(g.verses);
      if (idx > 0 && groups[idx - 1].book === g.book) {
        return `${g.chapter}:${rangeStr}`;
      }
      return `${g.book} ${g.chapter}:${rangeStr}`;
    })
    .join(' · ');
}

export function clearSmartSearch() {
  const inp = document.getElementById('smartSearchInput');
  if (inp) inp.value = '';
  document.getElementById('btnClearSmartSearch')?.classList.add('hidden');
  currentSearchQuery = '';
  currentSearchAllMatches = [];
  currentSearchBookFilter = '';
  currentSearchRenderedCount = 0;
  document.getElementById('searchBookFilterWrap')?.classList.add('hidden');
  const feedback = document.getElementById('searchFeedback');
  if (feedback) feedback.textContent = t('bible.searchFeedbackIdle');
  const resultsEl = document.getElementById('searchResultsContainer');
  if (resultsEl) resultsEl.innerHTML = '';
}

export function renderMultiVerseBar() {
  const toggleBtn = document.getElementById('btnToggleMultiVerse');
  const bar = document.getElementById('multiVerseActionBar');
  const summary = document.getElementById('multiVerseSummary');
  const btnProj = document.getElementById('btnProjectMultiVerses');
  const btnAdd = document.getElementById('btnAddMultiVersesToSermon');

  const items = getEffectiveSelectedVerseItems();
  const count = items.length;
  if (toggleBtn) {
    toggleBtn.className = `px-2 py-1 rounded-lg border text-[10px] font-semibold shrink-0 inline-flex items-center gap-1 transition ${
      state.multiSelectMode
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
        : 'border-alba-border-strong  bg-alba-elevated hover:bg-alba-hover  text-alba-ink '
    }`;
  }

  const showBar = state.multiSelectMode || count > 0;
  if (bar) {
    bar.classList.toggle('hidden', !showBar);
  }
  if (summary) {
    if (count > 0) {
      summary.textContent = `${formatCrossVerseItemsRef(items)} (${count})`;
    } else {
      summary.textContent = t('bible.multiSummaryEmpty');
    }
  }
  if (btnProj) btnProj.disabled = count === 0;
  if (btnAdd) btnAdd.disabled = count === 0;
}

export function buildMultiVerseSlideFromItems(items) {
  if (!items || !items.length) return null;
  if (items.length === 1) {
    return getProjectionSlide(items[0].book, String(items[0].chapter), Number(items[0].verse));
  }

  const allSameChapter = items.every(
    (it) => it.book === items[0].book && String(it.chapter) === String(items[0].chapter)
  );
  const ordered = allSameChapter
    ? [...new Map(items.map((it) => [Number(it.verse), it])).values()].sort((a, b) => Number(a.verse) - Number(b.verse))
    : items;

  const ref = formatCrossVerseItemsRef(ordered);
  const sameChapNums = allSameChapter ? ordered.map((it) => Number(it.verse)) : null;

  const compVers = getComparisonVersions();
  if (compVers) {
    const comps = compVers
      .map((v) => {
        const lines = ordered
          .map((it) => {
            const t = v.books?.[it.book]?.[String(it.chapter)]?.[String(it.verse)];
            if (!t) return null;
            return allSameChapter ? `${it.verse} ${t}` : `${it.book} ${it.chapter}:${it.verse} — ${t}`;
          })
          .filter(Boolean);
        return lines.length > 0 ? { label: getVersionDisplayCode(v), text: lines.join('\n') } : null;
      })
      .filter(Boolean);
    if (comps.length >= 2) {
      return {
        type: 'compare',
        reference: ref,
        book: ordered[0].book,
        chapter: String(ordered[0].chapter),
        verse: Number(ordered[0].verse),
        comparisons: comps,
        text: comps.map((c) => c.text).join(' | '),
        verseNums: sameChapNums,
        verseItems: ordered.map((it) => ({ ...it }))
      };
    }
  }

  const primaryVer = getActiveVersions()[0];
  if (!primaryVer) return null;
  const lines = ordered
    .map((it) => {
      const t = primaryVer.books?.[it.book]?.[String(it.chapter)]?.[String(it.verse)];
      if (!t) return null;
      return allSameChapter ? `${it.verse} ${t}` : `${it.book} ${it.chapter}:${it.verse} — ${t}`;
    })
    .filter(Boolean);
  if (!lines.length) return null;

  const code = getVersionDisplayCode(primaryVer);
  return {
    type: 'verse',
    reference: ref,
    versionCode: state.versions.length > 1 ? code : '',
    book: ordered[0].book,
    chapter: String(ordered[0].chapter),
    verse: Number(ordered[0].verse),
    text: lines.join('\n'),
    verseNums: sameChapNums,
    verseItems: ordered.map((it) => ({ ...it }))
  };
}

export function getMultiVerseProjectionSlide(book, ch, verseNums) {
  const sorted = [...new Set((verseNums || []).map(Number).filter((n) => !Number.isNaN(n)))].sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  return buildMultiVerseSlideFromItems(
    sorted.map((vn) => ({ book, chapter: String(ch), verse: vn }))
  );
}

export function projectSelectedVerses() {
  const items = getEffectiveSelectedVerseItems();
  if (items.length === 0) return false;
  const sl = buildMultiVerseSlideFromItems(items);
  if (!sl) return false;
  clearSmartSearch();
  const curChapItems = items.filter(
    (it) => String(it.book) === String(state.selectedBook) && String(it.chapter) === String(state.selectedChapter)
  );
  state.activeBibleVerseNum = curChapItems.length > 0 ? curChapItems[0].verse : items[0].verse;
  setFocusedSection('bible');
  projectSlideLive(sl, { navSource: 'bible' });
  renderMultiVerseBar();
  renderChapterVerses();
  return true;
}

function getBibleHistoryEntries() {
  return (state.history || []).filter(
    (h) => (h.book && h.chapter) || (Array.isArray(h.verseItems) && h.verseItems.length > 0) || parseCitationQuery(h.reference || '')
  );
}

export function updateBibleHistoryButtons() {
  const prevBtn = document.getElementById('btnBibleHistPrev');
  const nextBtn = document.getElementById('btnBibleHistNext');
  if (!prevBtn && !nextBtn) return;

  const entries = getBibleHistoryEntries();
  let idx = Number(state.bibleHistoryIndex || 0);
  if (idx < 0 || idx >= entries.length) idx = 0;

  if (prevBtn) {
    prevBtn.disabled = entries.length <= 1 || idx + 1 >= entries.length;
    prevBtn.classList.toggle('opacity-40', prevBtn.disabled);
  }
  if (nextBtn) {
    nextBtn.disabled = entries.length === 0 || idx <= 0;
    nextBtn.classList.toggle('opacity-40', nextBtn.disabled);
  }
}

export function navigateBibleHistory(delta) {
  const entries = getBibleHistoryEntries();
  if (entries.length === 0) return false;
  let curIdx = Number(state.bibleHistoryIndex || 0);
  if (curIdx < 0 || curIdx >= entries.length) curIdx = 0;
  const targetIdx = curIdx + delta;
  if (targetIdx < 0 || targetIdx >= entries.length) return false;

  const entry = entries[targetIdx];
  state.bibleHistoryIndex = targetIdx;

  let book = entry.book;
  let chapter = entry.chapter;
  let verse = entry.verse;
  if (!book || !chapter) {
    const parsed = parseCitationQuery(entry.reference || '');
    if (parsed) {
      book = parsed.book;
      chapter = parsed.chapter;
      verse = parsed.verseStart || 1;
    }
  }
  if (!book || !chapter) return false;

  state.selectedBook = book;
  state.selectedChapter = String(chapter);
  state.selectedVerseFilter = null;
  state.activeBibleVerseNum = verse != null ? Number(verse) : 1;
  state.activeBibleTab = 'read';
  setActivePicker(null);

  let slide = null;
  if (Array.isArray(entry.verseItems) && entry.verseItems.length > 0) {
    slide = buildMultiVerseSlideFromItems(entry.verseItems);
  } else if (Array.isArray(entry.verseNums) && entry.verseNums.length > 0) {
    slide = getMultiVerseProjectionSlide(book, String(chapter), entry.verseNums);
  } else if (verse != null) {
    slide = getProjectionSlide(book, String(chapter), Number(verse));
  }
  if (!slide) {
    slide = {
      type: 'verse',
      reference: entry.reference,
      versionCode: entry.versionCode || '',
      text: entry.text
    };
  }

  projectSlideLive(slide, { navSource: 'bible', skipHistory: true });
  if (verse != null && !(Array.isArray(entry.verseItems) && entry.verseItems.length > 1) && !(Array.isArray(entry.verseNums) && entry.verseNums.length > 1)) {
    maybeUpgradeLiveSlideToInterlinear(book, String(chapter), Number(verse), { navSource: 'bible' });
  }
  renderBibleTabs();
  updateLocationLabels();
  renderMultiVerseBar();
  renderChapterVerses();
  updateBibleHistoryButtons();
  saveLocal(state);

  const focusNum = state.activeBibleVerseNum;
  if (focusNum != null) {
    const card = document.getElementById(`verse-card-${focusNum}`);
    card?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }
  return true;
}

export function navigateBibleVerse(delta) {
  if (state.versions.length === 0 || !state.selectedBook || !state.selectedChapter) return false;
  const dir = delta >= 0 ? 1 : -1;
  const verses = getChapterVersesUnion(state.selectedBook, state.selectedChapter);
  if (verses.length === 0) return false;

  const curNum =
    state.activeBibleVerseNum != null
      ? Number(state.activeBibleVerseNum)
      : state.selectedVerseFilter != null
        ? Number(state.selectedVerseFilter)
        : null;

  let targetBook = String(state.selectedBook);
  let targetChapter = String(state.selectedChapter);
  let targetVerse = null;

  if (curNum === null || Number.isNaN(curNum)) {
    targetVerse = dir > 0 ? verses[0] : verses[verses.length - 1];
  } else {
    const idx = verses.indexOf(curNum);
    if (idx === -1) {
      targetVerse = dir > 0 ? verses[0] : verses[verses.length - 1];
    } else {
      const nextIdx = idx + dir;
      if (nextIdx >= 0 && nextIdx < verses.length) {
        targetVerse = verses[nextIdx];
      } else {
        const chapters = getBookChaptersUnion(targetBook);
        const chIdx = chapters.indexOf(targetChapter);
        const nextChIdx = chIdx + dir;
        if (chIdx >= 0 && nextChIdx >= 0 && nextChIdx < chapters.length) {
          targetChapter = chapters[nextChIdx];
          const nextVerses = getChapterVersesUnion(targetBook, targetChapter);
          if (nextVerses.length > 0) {
            targetVerse = dir > 0 ? nextVerses[0] : nextVerses[nextVerses.length - 1];
          }
        } else {
          // Avanzar al siguiente libro o retroceder al libro anterior
          const orderedBooks = getOrderedAvailableBooks();
          const bIdx = orderedBooks.indexOf(targetBook);
          const nextBIdx = bIdx + dir;
          if (bIdx >= 0 && nextBIdx >= 0 && nextBIdx < orderedBooks.length) {
            targetBook = orderedBooks[nextBIdx];
            const nextBookChapters = getBookChaptersUnion(targetBook);
            if (nextBookChapters.length > 0) {
              targetChapter = dir > 0 ? nextBookChapters[0] : nextBookChapters[nextBookChapters.length - 1];
              const nextBookVerses = getChapterVersesUnion(targetBook, targetChapter);
              if (nextBookVerses.length > 0) {
                targetVerse = dir > 0 ? nextBookVerses[0] : nextBookVerses[nextBookVerses.length - 1];
              }
            }
          }
        }

        if (targetVerse === null) {
          targetBook = String(state.selectedBook);
          targetChapter = String(state.selectedChapter);
          targetVerse = verses[idx];
        }
      }
    }
  }

  if (targetVerse === null) return false;
  state.selectedBook = targetBook;
  state.selectedChapter = targetChapter;
  state.selectedVerseFilter = null;
  if (state.multiSelectMode) {
    syncCurrentChapterVerseNums();
  } else {
    state.selectedVerses = [];
    state.selectedVerseNums = [];
  }

  const slide = getProjectionSlide(targetBook, targetChapter, targetVerse);
  if (!slide) return false;

  state.activeBibleVerseNum = targetVerse;
  updateLocationLabels();
  renderMultiVerseBar();
  projectSlideLive(slide, { navSource: 'bible' });
  maybeUpgradeLiveSlideToInterlinear(targetBook, targetChapter, targetVerse, { navSource: 'bible' });
  renderChapterVerses();

  const card = document.getElementById(`verse-card-${targetVerse}`);
  if (card && typeof card.scrollIntoView === 'function') {
    card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  return true;
}

export function updateLocationLabels() {
  const b = document.getElementById('labelSelectedBook');
  const c = document.getElementById('labelSelectedChapter');
  const v = document.getElementById('labelSelectedVerse');
  if (b) b.textContent = state.selectedBook || '—';
  if (c) c.textContent = state.selectedChapter || '—';
  if (v) v.textContent = state.selectedVerseFilter ? `v.${state.selectedVerseFilter}` : t('bible.all');
}

function setActivePicker(name) {
  if (state.versions.length === 0) {
    state.activePicker = null;
    document.getElementById('pickerPanelBook')?.classList.add('hidden');
    document.getElementById('pickerPanelChapter')?.classList.add('hidden');
    document.getElementById('pickerPanelVerse')?.classList.add('hidden');
    if (name) showToast('Configura primero un archivo de Biblia (.JSON)', 'warning');
    return;
  }

  state.activePicker = state.activePicker === name ? null : name;
  document.getElementById('pickerPanelBook')?.classList.toggle('hidden', state.activePicker !== 'book');
  document.getElementById('pickerPanelChapter')?.classList.toggle('hidden', state.activePicker !== 'chapter');
  document.getElementById('pickerPanelVerse')?.classList.toggle('hidden', state.activePicker !== 'verse');

  if (state.activePicker === 'book') {
    clearSmartSearch();
    const bf = document.getElementById('bookFilterInput');
    if (bf) bf.value = '';
    renderBookList('');
    bf?.focus();
  } else if (state.activePicker === 'chapter') {
    renderChapterGrid();
    const ci = document.getElementById('chapterNumberInput');
    if (ci) {
      ci.value = '';
      ci.focus();
    }
  } else if (state.activePicker === 'verse') {
    renderVerseGrid();
    const vi = document.getElementById('verseNumberInput');
    if (vi) {
      vi.value = '';
      vi.focus();
    }
  }
}

function renderBookList(filterText = '') {
  const container = document.getElementById('bookListContainer');
  if (!container) return;
  container.innerHTML = '';
  const q = normalize(filterText);
  const filtered = BIBLE_BOOKS_CATALOG.filter(
    (b) => !q || normalize(b.name).includes(q) || b.aliases.some((a) => normalize(a).includes(q))
  );

  if (filtered.length === 0) {
    container.innerHTML = '<p class="col-span-full text-xs text-alba-ink-3 text-center py-4">No se encontró ese libro.</p>';
    return;
  }

  let lastTestament = null;
  filtered.forEach((book) => {
    const t = book.testament || 'AT';
    if (t !== lastTestament) {
      lastTestament = t;
      const sep = document.createElement('div');
      sep.dataset.testamentHeader = t;
      sep.className = 'col-span-full flex items-center gap-2 pt-1.5 pb-0.5 first:pt-0';
      sep.innerHTML = `
        <span class="text-[10px] font-bold uppercase tracking-wider text-alba-accent shrink-0">${
          t === 'AT' ? 'Antiguo Testamento' : 'Nuevo Testamento'
        }</span>
        <span class="h-px flex-1 bg-alba-inset "></span>
      `;
      container.appendChild(sep);
    }

    const hasData = bookHasAnyData(book.name);
    const isCurrent = book.name === state.selectedBook;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `px-2.5 py-1.5 rounded-lg text-xs text-left flex items-center justify-between gap-1 border transition ${
      isCurrent
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent font-semibold'
        : 'bg-alba-elevated  hover:bg-alba-hover  text-alba-ink  border-alba-border '
    }`;
    btn.innerHTML = `
      <span class="truncate">${escapeHtml(book.name)}</span>
      ${hasData ? `<span class="w-1.5 h-1.5 rounded-full shrink-0 ${isCurrent ? 'bg-alba-inset' : 'bg-alba-accent'}"></span>` : ''}
    `;
    btn.addEventListener('click', () => {
      state.selectedBook = book.name;
      const avail = Object.keys(getActiveVersions()[0]?.books?.[book.name] || {});
      state.selectedChapter = avail.length > 0 ? avail[0] : '1';
      state.selectedVerseFilter = null;
      if (state.multiSelectMode) {
        syncCurrentChapterVerseNums();
      } else {
        state.selectedVerses = [];
        state.selectedVerseNums = [];
      }
      const bf = document.getElementById('bookFilterInput');
      if (bf) bf.value = '';
      updateLocationLabels();
      renderMultiVerseBar();
      renderChapterVerses();
      setActivePicker('chapter');
    });
    container.appendChild(btn);
  });
}

function renderChapterGrid() {
  const container = document.getElementById('chapterGridContainer');
  if (!container) return;
  container.innerHTML = '';
  const meta = BIBLE_BOOKS_CATALOG.find((b) => b.name === state.selectedBook);
  const total = meta ? meta.chapters : 1;

  for (let c = 1; c <= total; c++) {
    const chStr = String(c);
    const hasText = state.versions.some((v) => v.books?.[state.selectedBook]?.[chStr]);
    const isCurrent = state.selectedChapter === chStr;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `py-1.5 rounded-lg text-xs font-semibold border transition ${
      isCurrent
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
        : hasText
          ? 'bg-alba-inset  hover:bg-alba-hover text-alba-ink border-alba-border-strong '
          : 'bg-alba-elevated  hover:bg-alba-hover text-alba-ink-3  border-alba-border '
    }`;
    btn.textContent = chStr;
    btn.addEventListener('click', () => {
      selectChapter(chStr);
      setActivePicker('verse');
    });
    container.appendChild(btn);
  }
}

function selectChapter(chStr) {
  const meta = BIBLE_BOOKS_CATALOG.find((b) => b.name === state.selectedBook);
  const num = Number(chStr);
  if (!num || num < 1 || (meta && num > meta.chapters)) {
    showToast(`${state.selectedBook} tiene capítulos del 1 al ${meta ? meta.chapters : 1}`, 'warning');
    return;
  }
  state.selectedChapter = String(num);
  state.selectedVerseFilter = null;
  if (state.multiSelectMode) {
    syncCurrentChapterVerseNums();
  } else {
    state.selectedVerses = [];
    state.selectedVerseNums = [];
  }
  updateLocationLabels();
  renderMultiVerseBar();
  renderChapterVerses();
}

function renderVerseGrid() {
  const container = document.getElementById('verseGridContainer');
  if (!container) return;
  container.innerHTML = '';
  const verseNums = getChapterVersesUnion(state.selectedBook, state.selectedChapter);
  if (verseNums.length === 0) {
    container.innerHTML = '<p class="col-span-full text-xs text-alba-ink-3 text-center py-3">Sin versículos en este capítulo.</p>';
    return;
  }
  verseNums.forEach((vNum) => {
    const isSel = String(state.selectedVerseFilter) === String(vNum);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `py-1.5 rounded-lg text-xs font-semibold border transition ${
      isSel
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
        : 'bg-alba-elevated hover:bg-alba-hover text-alba-ink border-alba-border-strong '
    }`;
    btn.textContent = String(vNum);
    btn.addEventListener('click', () => {
      jumpToVerse(vNum);
      setActivePicker(null);
    });
    container.appendChild(btn);
  });
}

export function jumpToVerse(vNum) {
  const verseNums = getChapterVersesUnion(state.selectedBook, state.selectedChapter);
  const targetNum = Number(vNum);
  if (!verseNums.includes(targetNum)) {
    showToast(`El versículo ${vNum} no está cargado en ${state.selectedBook} ${state.selectedChapter}`, 'warning');
    return;
  }
  clearSmartSearch();
  state.selectedVerseFilter = String(targetNum);
  if (state.multiSelectMode) {
    syncCurrentChapterVerseNums();
  } else {
    state.selectedVerses = [];
    state.selectedVerseNums = [];
  }
  state.activeBibleVerseNum = targetNum;
  setFocusedSection('bible');

  const sl = getProjectionSlide(state.selectedBook, state.selectedChapter, targetNum);
  if (sl) {
    projectSlideLive(sl, { navSource: 'bible' });
  }

  updateLocationLabels();
  renderMultiVerseBar();
  renderChapterVerses();
  setTimeout(() => {
    const card = document.getElementById(`verse-card-${targetNum}`);
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, 40);
}

export function openVerseInReadTab(bookName, chapterStr, verseNum, { project = true, singleVersion = null } = {}) {
  const targetNum = Number(verseNum);
  clearSmartSearch();
  state.selectedBook = bookName;
  state.selectedChapter = String(chapterStr);
  state.selectedVerseFilter = String(targetNum);
  state.selectedVerses = [];
  state.selectedVerseNums = [];
  state.multiSelectMode = false;
  state.activeBibleVerseNum = targetNum;
  state.activeBibleTab = 'read';

  setActivePicker(null);
  setFocusedSection('bible');

  if (singleVersion) {
    const sl = getProjectionSlide(bookName, chapterStr, targetNum, { singleVersion });
    if (sl) {
      projectSlideLive(sl, { navSource: 'bible' });
      maybeUpgradeLiveSlideToInterlinear(bookName, chapterStr, targetNum, { singleVersion, navSource: 'bible' });
    }
  } else if (project) {
    const sl = getProjectionSlide(state.selectedBook, state.selectedChapter, targetNum);
    if (sl) {
      projectSlideLive(sl, { navSource: 'bible' });
      maybeUpgradeLiveSlideToInterlinear(state.selectedBook, state.selectedChapter, targetNum, { navSource: 'bible' });
    }
  }

  renderBibleTabs();
  updateLocationLabels();
  renderMultiVerseBar();
  renderChapterVerses();
  saveLocal(state);

  const focusAndScroll = () => {
    const targetCard = document.getElementById(`verse-card-${targetNum}`);
    if (targetCard) {
      targetCard.tabIndex = -1;
      targetCard.focus?.({ preventScroll: true });
      targetCard.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    }
  };
  focusAndScroll();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(focusAndScroll);
  }
}

function buildVerseEntries(bookName, chapterStr, verseNum) {
  return getActiveVersions()
    .map((ver) => {
      const code = getVersionDisplayCode(ver);
      return {
        versionId: ver.id,
        versionName: code,
        short: code,
        text: ver.books?.[bookName]?.[chapterStr]?.[String(verseNum)] || null
      };
    })
    .filter((e) => e.text !== null);
}

function getComparisonVersions() {
  const st = state.stage;
  if (state.versions.length < 2) return null;
  if (st.dualEnabled) {
    const a = state.versions.find((v) => v.id === st.dualVerA) || state.versions[0];
    const b = state.versions.find((v) => v.id === st.dualVerB && v.id !== a.id) || state.versions.find((v) => v.id !== a.id);
    return b ? [a, b] : null;
  }
  const active = getActiveVersions();
  return active.length >= 2 ? active : null;
}

export function isInterlinearProjectionActive() {
  return Boolean(state.interlinear?.enabled && state.interlinear?.projectWithInterlinear);
}

export function getProjectionSlide(book, ch, vn, { allowInterlinear = true, singleVersion = null } = {}) {
  const ref = `${book} ${ch}:${vn}`;
  const chStr = String(ch);
  const vNum = Number(vn);
  const compVers = singleVersion ? null : getComparisonVersions();

  if (allowInterlinear && isInterlinearProjectionActive()) {
    const ilVerse = getInterlinearVerse(book, chStr, vNum);
    if (ilVerse && Array.isArray(ilVerse.words) && ilVerse.words.length > 0) {
      let translations = [];
      if (singleVersion) {
        const label = singleVersion.versionName || singleVersion.short || singleVersion.label || '';
        translations = [{ short: label, label, text: singleVersion.text || '' }];
      } else if (compVers) {
        translations = compVers
          .map((v) => {
            const label = getVersionDisplayCode(v);
            const text = v.books?.[book]?.[chStr]?.[String(vNum)];
            return text ? { short: label, label, text } : null;
          })
          .filter(Boolean);
      } else {
        translations = buildVerseEntries(book, chStr, vNum).map((e) => ({
          short: e.versionName,
          label: e.versionName,
          text: e.text
        }));
      }
      return buildInterlinearFullSlide({
        book: ilVerse.book,
        chapter: ilVerse.chapter,
        verse: ilVerse.verse,
        words: ilVerse.words,
        meta: { dir: ilVerse.dir, lang: ilVerse.lang, testament: ilVerse.testament },
        translations
      });
    }
  }

  if (singleVersion) {
    return {
      type: 'verse',
      reference: ref,
      versionCode: singleVersion.versionName || '',
      book,
      chapter: chStr,
      verse: vNum,
      text: singleVersion.text
    };
  }

  if (compVers) {
    const comps = compVers
      .map((v) => ({ label: getVersionDisplayCode(v), text: v.books?.[book]?.[chStr]?.[String(vNum)] }))
      .filter((c) => c.text);
    if (comps.length >= 2) {
      return {
        type: 'compare',
        reference: ref,
        book,
        chapter: chStr,
        verse: vNum,
        comparisons: comps,
        text: comps.map((c) => c.text).join(' | ')
      };
    }
  }
  const e = buildVerseEntries(book, chStr, vNum)[0];
  if (!e) return null;
  return {
    type: 'verse',
    reference: ref,
    versionCode: state.versions.length > 1 ? e.versionName : '',
    book,
    chapter: chStr,
    verse: vNum,
    text: e.text
  };
}

export function maybeUpgradeLiveSlideToInterlinear(book, ch, vn, { singleVersion = null, navSource = 'bible' } = {}) {
  if (!isInterlinearProjectionActive() || !book || ch == null || vn == null) return;
  const chStr = String(ch);
  const vNum = Number(vn);
  const existing = getInterlinearVerse(book, chStr, vNum);
  if (existing && Array.isArray(existing.words) && existing.words.length > 0) return;

  ensureInterlinearBookLoaded(book).then((ok) => {
    if (!ok || !isInterlinearProjectionActive()) return;
    const live = state.liveSlide;
    if (!live) return;
    const liveRefParsed = parseCitationQuery(live.reference || '');
    const liveBook = live.book || liveRefParsed?.book;
    const liveCh = live.chapter != null && live.chapter !== '' ? String(live.chapter) : liveRefParsed ? String(liveRefParsed.chapter) : '';
    const liveV = live.verse != null ? Number(live.verse) : liveRefParsed?.verseStart;
    if (String(liveBook) !== String(book) || liveCh !== chStr || Number(liveV) !== vNum) return;

    const ilSlide = getProjectionSlide(book, chStr, vNum, { singleVersion });
    if (ilSlide?.type === 'interlinear') {
      projectSlideLive(ilSlide, { navSource: state.activeNavSource || navSource, skipHistory: true });
    }
  });
}

export function resolveVerseSlideForLive(target, fallbackSlide, opts = {}) {
  if (!target?.book || target.chapter == null || target.verse == null) return fallbackSlide;
  const isMulti =
    (Array.isArray(fallbackSlide?.verseItems) && fallbackSlide.verseItems.length > 1) ||
    (Array.isArray(fallbackSlide?.verseNums) && fallbackSlide.verseNums.length > 1);
  if (isMulti) return fallbackSlide;
  if (!isInterlinearProjectionActive()) return fallbackSlide;

  const chStr = String(target.chapter);
  const vNum = Number(target.verse);
  const ilSlide = getProjectionSlide(target.book, chStr, vNum);
  if (ilSlide?.type === 'interlinear') return ilSlide;
  maybeUpgradeLiveSlideToInterlinear(target.book, chStr, vNum, { navSource: opts.navSource || 'bible' });
  return fallbackSlide;
}

export function syncLiveSlideWithInterlinearMode() {
  const live = state.liveSlide;
  if (!live || !['verse', 'compare', 'interlinear'].includes(live.type)) return false;
  const isMulti =
    (Array.isArray(live.verseItems) && live.verseItems.length > 1) ||
    (Array.isArray(live.verseNums) && live.verseNums.length > 1);
  if (isMulti) return false;

  let book = live.book || '';
  let ch = live.chapter != null && live.chapter !== '' ? String(live.chapter) : '';
  let vn = live.verse != null ? Number(live.verse) : null;
  if (!book || !ch || vn == null || Number.isNaN(vn)) {
    const parsed = parseCitationQuery(live.reference || '');
    if (!parsed || (parsed.verseEnd && parsed.verseEnd !== parsed.verseStart)) return false;
    book = parsed.book;
    ch = String(parsed.chapter);
    vn = Number(parsed.verseStart || 1);
  }
  const next = getProjectionSlide(book, ch, vn);
  if (!next) return false;
  projectSlideLive(next, { navSource: state.activeNavSource || 'bible', skipHistory: true });
  maybeUpgradeLiveSlideToInterlinear(book, ch, vn, { navSource: state.activeNavSource || 'bible' });
  return true;
}

function toggleMultiVerseItem(verseNum, bookName = state.selectedBook, chapterStr = state.selectedChapter) {
  const n = Number(verseNum);
  const b = String(bookName);
  const c = String(chapterStr);
  if (!Array.isArray(state.selectedVerses)) state.selectedVerses = [];

  if (state.selectedVerses.length === 0 && state.selectedVerseNums.length > 0) {
    state.selectedVerses = state.selectedVerseNums.map((num) => ({
      book: b,
      chapter: c,
      verse: Number(num)
    }));
  }

  const idx = state.selectedVerses.findIndex(
    (it) => String(it.book) === b && String(it.chapter) === c && Number(it.verse) === n
  );
  if (idx >= 0) {
    state.selectedVerses.splice(idx, 1);
  } else {
    state.selectedVerses.push({ book: b, chapter: c, verse: n });
  }
  syncCurrentChapterVerseNums();
  renderMultiVerseBar();
  renderChapterVerses();
}

function createMultiVersionVerseCard(bookName, chapterStr, verseNum, highlight = false, opts = {}) {
  const fromSearch = Boolean(opts.fromSearch);
  const entries = buildVerseEntries(bookName, chapterStr, verseNum);
  if (entries.length === 0) return null;

  const baseRef = `${bookName} ${chapterStr}:${verseNum}`;
  const primary = entries[0];
  const isSaved = state.savedVerses.some((s) => s.reference === baseRef);
  const isCompareMode = entries.length > 1;

  const isMultiSelected =
    !fromSearch &&
    ((Array.isArray(state.selectedVerses) &&
      state.selectedVerses.some(
        (it) => String(it.book) === String(bookName) && String(it.chapter) === String(chapterStr) && Number(it.verse) === Number(verseNum)
      )) ||
      (String(state.selectedBook) === String(bookName) &&
        String(state.selectedChapter) === String(chapterStr) &&
        state.selectedVerseNums.includes(Number(verseNum))));

  const liveItems = Array.isArray(state.liveSlide?.verseItems) ? state.liveSlide.verseItems : null;
  const liveVerseNums = Array.isArray(state.liveSlide?.verseNums) ? state.liveSlide.verseNums : null;
  const isLiveVerse =
    !state.stage.isTimerProjected &&
    state.activeNavSource === 'bible' &&
    (liveItems
      ? liveItems.some(
          (it) =>
            String(it.book) === String(bookName) &&
            String(it.chapter) === String(chapterStr) &&
            Number(it.verse) === Number(verseNum)
        )
      : String(state.selectedBook) === String(bookName) &&
        String(state.selectedChapter) === String(chapterStr) &&
        (liveVerseNums
          ? liveVerseNums.includes(Number(verseNum))
          : Number(state.activeBibleVerseNum) === Number(verseNum)));

  const card = document.createElement('div');
  if (!fromSearch) {
    card.id = `verse-card-${verseNum}`;
  } else {
    card.dataset.searchResultCard = `${bookName}|${chapterStr}|${verseNum}`;
    card.title = 'Clic para abrir y proyectar en la pestaña Leer';
  }
  card.className = `verse-card rounded-xl px-2.5 py-2 border transition ${
    isLiveVerse
      ? 'bg-alba-accent-soft border-alba-accent'
      : isMultiSelected
        ? 'bg-alba-accent-soft border-alba-accent ring-1 ring-alba-accent'
        : highlight
          ? 'bg-alba-accent-soft border-alba-accent/60'
          : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
  }`;

  const liveDotHtml = isLiveVerse
    ? '<span class="verse-live-dot w-2 h-2 rounded-full bg-red-600 inline-block shrink-0" title="En vivo" aria-label="En vivo"></span>'
    : '';
  const multiBadgeHtml =
    !fromSearch && (state.multiSelectMode || isMultiSelected)
      ? `<span class="inline-flex items-center justify-center w-3.5 h-3.5 rounded shrink-0 ${
          isMultiSelected
            ? 'bg-alba-accent text-alba-accent-ink'
            : 'border border-alba-border-strong  text-transparent'
        }"><svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" stroke-width="3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg></span>`
      : '';

  let bodyHtml = '';
  if (!isCompareMode) {
    bodyHtml = `
      <p class="text-sm text-alba-ink leading-relaxed break-words">
        <span class="inline-flex items-center gap-1.5 font-bold text-alba-accent mr-1 text-xs align-baseline">${liveDotHtml}${multiBadgeHtml}<span>${escapeHtml(baseRef)}</span></span>
        ${escapeHtml(primary.text)}
      </p>
    `;
  } else {
    const gridCols = entries.length === 2 ? 'verse-cmp-grid verse-cmp-2' : 'verse-cmp-grid verse-cmp-3';
    bodyHtml = `
      <div class="flex items-center flex-wrap gap-1.5 text-xs font-bold text-alba-accent mb-2">${liveDotHtml}${multiBadgeHtml}<span>${escapeHtml(baseRef)} • Comparación (${entries.length} versiones)</span></div>
      <div class="grid grid-cols-1 ${gridCols} gap-2">
        ${entries
          .map(
            (e) => `
          <div class="min-w-0 bg-alba-inset/60 border border-alba-border rounded-lg p-2.5 flex flex-col justify-between gap-1.5">
            <div class="min-w-0">
              <span class="inline-block px-1.5 py-0.5 rounded bg-alba-inset text-alba-ink  text-[10px] font-bold mb-1">${escapeHtml(e.versionName)}</span>
              <p class="text-xs text-alba-ink leading-relaxed break-words">${escapeHtml(e.text)}</p>
            </div>
            <button type="button" data-project-single="${escapeHtml(e.versionId)}" class="self-start text-[10px] font-semibold text-alba-accent hover:underline">
              Proyectar solo esta
            </button>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  card.innerHTML = `
    <div class="flex items-start gap-2">
      <div class="flex-1 min-w-0">${bodyHtml}</div>
      <div class="flex items-center gap-0.5 shrink-0 -mt-0.5 -mr-1">
        <button type="button" data-action="menu" title="${escapeHtml(t('menu.moreActions'))}" aria-label="${escapeHtml(t('menu.moreActions'))}" class="p-1 rounded-md hover:bg-alba-hover text-alba-ink-3 hover:text-alba-ink">${ICON_DOTS}</button>
      </div>
    </div>
  `;

  if (!fromSearch && state.interlinear?.enabled) {
    const ilFlow = buildInterlinearWordFlowElement(bookName, chapterStr, verseNum);
    if (ilFlow) card.appendChild(ilFlow);
  }

  card.classList.add('cursor-pointer', 'select-none');
  const buildSlideObj = () => getProjectionSlide(bookName, chapterStr, verseNum, { allowInterlinear: !fromSearch });
  const projectIt = () => {
    const sl = buildSlideObj();
    if (sl) {
      clearSmartSearch();
      state.selectedVerseFilter = null;
      if (!state.multiSelectMode) {
        state.selectedVerses = [];
        state.selectedVerseNums = [];
      }
      state.activeBibleVerseNum = verseNum;
      setFocusedSection('bible');
      projectSlideLive(sl, { navSource: 'bible' });
      maybeUpgradeLiveSlideToInterlinear(bookName, chapterStr, verseNum, { navSource: 'bible' });
      updateLocationLabels();
      renderMultiVerseBar();
      renderChapterVerses();
    }
  };
  const addIt = () => {
    const sl = buildSlideObj();
    if (sl) addSlideToPlaylist(sl);
  };
  const copyTxt = () => {
    const txt = isCompareMode
      ? entries.map((x) => `${x.versionName} (${baseRef}): "${x.text}"`).join('\n')
      : `"${primary.text}" — ${baseRef}`;
    copyToClipboard(txt);
  };

  if (fromSearch) {
    card.addEventListener('click', () => {
      openVerseInReadTab(bookName, chapterStr, verseNum, { project: true });
    });

    card.querySelectorAll('[data-project-single]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const found = entries.find((x) => x.versionId === btn.dataset.projectSingle);
        if (found) {
          openVerseInReadTab(bookName, chapterStr, verseNum, { project: true, singleVersion: found });
        }
      });
    });

    card.querySelector('[data-action="quick-add"]')?.addEventListener('click', (e) => { e.stopPropagation(); addIt(); });
    card.querySelector('[data-action="menu"]').addEventListener('click', (e) => {
      e.stopPropagation();
      openFloatingMenu(e.currentTarget, [
        { label: 'Abrir y proyectar', icon: ICON_OPEN_READ, run: () => openVerseInReadTab(bookName, chapterStr, verseNum, { project: true }) },
        { label: 'Ir a Leer', icon: ICON_BOOK, run: () => openVerseInReadTab(bookName, chapterStr, verseNum, { project: false }) },
        { label: 'Estudio', icon: ICON_PLUS, run: addIt },
        { label: 'Copiar', icon: ICON_COPY, run: copyTxt },
        { divider: true },
        { label: isSaved ? 'Quitar guardado' : 'Guardar', icon: ICON_BOOKMARK, run: () => toggleSavedVerse(baseRef, primary.text) }
      ]);
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openFloatingMenu(e, [
        { label: 'Abrir y proyectar', icon: ICON_OPEN_READ, run: () => openVerseInReadTab(bookName, chapterStr, verseNum, { project: true }) },
        { label: 'Ir a Leer', icon: ICON_BOOK, run: () => openVerseInReadTab(bookName, chapterStr, verseNum, { project: false }) },
        { label: 'Estudio', icon: ICON_PLUS, run: addIt },
        { label: 'Copiar', icon: ICON_COPY, run: copyTxt },
        { divider: true },
        { label: isSaved ? 'Quitar guardado' : 'Guardar', icon: ICON_BOOKMARK, run: () => toggleSavedVerse(baseRef, primary.text) }
      ]);
    });

    return card;
  }

  card.querySelector('[data-action="quick-add"]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    addIt();
  });

  card.addEventListener('click', (e) => {
    if (e.shiftKey) {
      const anchor =
        state.selectedVerseNums.length > 0
          ? state.selectedVerseNums[state.selectedVerseNums.length - 1]
          : state.activeBibleVerseNum != null
            ? Number(state.activeBibleVerseNum)
            : Number(verseNum);
      const lo = Math.min(anchor, Number(verseNum));
      const hi = Math.max(anchor, Number(verseNum));
      const range = getChapterVersesUnion(bookName, chapterStr).filter((n) => n >= lo && n <= hi);
      state.selectedBook = bookName;
      state.selectedChapter = chapterStr;
      state.selectedVerses = range.map((num) => ({ book: bookName, chapter: String(chapterStr), verse: num }));
      syncCurrentChapterVerseNums();
      projectSelectedVerses();
      return;
    }

    if (e.ctrlKey || e.metaKey || state.multiSelectMode) {
      if ((e.ctrlKey || e.metaKey) && (!state.selectedVerses || state.selectedVerses.length === 0) && state.activeBibleVerseNum != null) {
        const prev = Number(state.activeBibleVerseNum);
        if (prev !== Number(verseNum)) {
          state.selectedVerses = [{ book: bookName, chapter: String(chapterStr), verse: prev }];
        }
      }
      state.selectedBook = bookName;
      state.selectedChapter = chapterStr;
      toggleMultiVerseItem(verseNum, bookName, chapterStr);
      return;
    }

    projectIt();
  });

  card.querySelectorAll('[data-project-single]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const found = entries.find((x) => x.versionId === btn.dataset.projectSingle);
      if (found) {
        clearSmartSearch();
        state.selectedVerseFilter = null;
        state.selectedVerses = [];
        state.selectedVerseNums = [];
        state.activeBibleVerseNum = verseNum;
        setFocusedSection('bible');
        const singleSlide = getProjectionSlide(bookName, chapterStr, verseNum, { singleVersion: found });
        if (singleSlide) {
          projectSlideLive(singleSlide, { navSource: 'bible' });
          maybeUpgradeLiveSlideToInterlinear(bookName, chapterStr, verseNum, { singleVersion: found, navSource: 'bible' });
        }
        updateLocationLabels();
        renderMultiVerseBar();
        renderChapterVerses();
      }
    });
  });

  const openVerseContextMenu = (anchor) => {
    openFloatingMenu(anchor, [
      { label: 'Proyectar', icon: ICON_PLAY, run: projectIt },
      {
        label: isMultiSelected ? 'Quitar selección' : 'Seleccionar varios',
        icon: ICON_LIST_ADD,
        run: () => {
          state.multiSelectMode = true;
          state.selectedBook = bookName;
          state.selectedChapter = chapterStr;
          toggleMultiVerseItem(verseNum, bookName, chapterStr);
        }
      },
      { label: 'Estudio', icon: ICON_PLUS, run: addIt },
      { label: 'Copiar', icon: ICON_COPY, run: copyTxt },
      { divider: true },
      { label: isSaved ? 'Quitar guardado' : 'Guardar', icon: ICON_BOOKMARK, run: () => toggleSavedVerse(baseRef, primary.text) }
    ]);
  };

  card.querySelector('[data-action="menu"]').addEventListener('click', (e) => {
    e.stopPropagation();
    openVerseContextMenu(e.currentTarget);
  });
  card.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openVerseContextMenu(e);
  });

  return card;
}

export function renderChapterVerses() {
  hideInterlinearTooltip();
  const container = document.getElementById('versesListContainer');
  if (!container) return;
  container.innerHTML = '';
  updateInterlinearToggleUI();

  if (state.versions.length === 0) {
    container.innerHTML = `
      <div class="rounded-2xl bg-alba-elevated  border border-alba-border  p-5 text-center space-y-3">
        <p class="text-sm font-bold text-alba-ink">${escapeHtml(t('bible.emptyNoBibles'))}</p>
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          <button type="button" id="btnEmptyPickBible" class="px-3.5 py-2 rounded-xl bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-xs font-semibold transition">
            ${escapeHtml(t('settings.pickBibleFile'))}
          </button>
          <button type="button" id="btnEmptyOpenSettings" class="px-3.5 py-2 rounded-xl bg-alba-inset hover:bg-alba-hover text-xs font-semibold transition">
            ${escapeHtml(t('settings.title'))}
          </button>
        </div>
      </div>
    `;
    container.querySelector('#btnEmptyPickBible')?.addEventListener('click', pickAndConfigureNativeBible);
    container.querySelector('#btnEmptyOpenSettings')?.addEventListener('click', () => {
      if (openSettingsHook) openSettingsHook('bibles');
    });
    updateBibleActionButtonsUI();
    return;
  }

  const verseNums = getChapterVersesUnion(state.selectedBook, state.selectedChapter);
  if (verseNums.length === 0) {
    container.innerHTML = `
      <div class="rounded-2xl bg-alba-elevated  border border-alba-border  p-5 text-center space-y-2">
        <p class="text-sm font-bold">${escapeHtml(state.selectedBook || 'Biblia')} ${escapeHtml(state.selectedChapter || '')}</p>
        <p class="text-xs text-alba-ink-3">Este capítulo no tiene versículos cargados en las versiones activas.</p>
      </div>
    `;
    return;
  }

  verseNums.forEach((vNum) => {
    const isHl = state.selectedVerseFilter && String(vNum) === String(state.selectedVerseFilter);
    const card = createMultiVersionVerseCard(state.selectedBook, state.selectedChapter, vNum, isHl);
    if (card) container.appendChild(card);
  });

  if (state.interlinear?.enabled && state.selectedBook) {
    const ch = getInterlinearChapter(state.selectedBook, state.selectedChapter);
    if (!ch) {
      ensureInterlinearBookLoaded(state.selectedBook).then((loaded) => {
        if (loaded && state.interlinear?.enabled && state.activeBibleTab === 'read') {
          renderChapterVerses();
        }
      });
    }
    renderLexiconDrawer();
  } else {
    renderLexiconDrawer();
  }
}

function parseCitationQuery(rawQuery) {
  const match = rawQuery
    .trim()
    .match(/^([1-3]?\s*[a-zA-ZáéíóúÁÉÍÓÚñÑ\.]+(?:\s+[a-zA-ZáéíóúÁÉÍÓÚñÑ]+)?)\s+(\d+)(?:\s*[:\.\s]\s*(\d+)(?:\s*[-–]\s*(\d+))?)?$/);
  if (!match) return null;
  const bookToken = normalize(match[1].replace(/\./g, ''));
  const bookMeta = BIBLE_BOOKS_CATALOG.find(
    (b) =>
      normalize(b.name) === bookToken ||
      normalize(b.name).startsWith(bookToken) ||
      b.aliases.some((a) => normalize(a) === bookToken)
  );
  if (!bookMeta) return null;
  const vStart = match[3] ? Number(match[3]) : null;
  return {
    book: bookMeta.name,
    chapter: match[2],
    verseStart: vStart,
    verseEnd: match[4] ? Number(match[4]) : vStart
  };
}

function getVersionSearchIndex(ver) {
  if (!ver || !ver.books) return [];
  const cached = versionSearchIndexCache.get(ver);
  if (cached) return cached;
  const entries = [];
  Object.entries(ver.books).forEach(([book, chs]) => {
    const bookRank = BOOK_ORDER_RANK.has(book) ? BOOK_ORDER_RANK.get(book) : 999;
    Object.entries(chs || {}).forEach(([chapter, verses]) => {
      const chNum = Number(chapter);
      Object.entries(verses || {}).forEach(([vStr, text]) => {
        const verse = Number(vStr);
        if (!text || Number.isNaN(verse)) return;
        entries.push({
          book,
          bookRank,
          chapter,
          chNum,
          verse,
          key: `${book}|${chapter}|${verse}`,
          normText: normalize(text),
          normRef: normalize(`${book} ${chapter}:${verse}`)
        });
      });
    });
  });
  entries.sort((a, b) => a.bookRank - b.bookRank || a.chNum - b.chNum || a.verse - b.verse);
  versionSearchIndexCache.set(ver, entries);
  return entries;
}

function getFilteredSearchMatches() {
  if (!currentSearchBookFilter) return currentSearchAllMatches;
  return currentSearchAllMatches.filter((m) => m.book === currentSearchBookFilter);
}

function updateSearchFeedbackText(rendered, total) {
  const feedback = document.getElementById('searchFeedback');
  if (!feedback) return;
  const bookSuffix = currentSearchBookFilter ? ` en ${currentSearchBookFilter}` : '';
  if (rendered < total) {
    feedback.textContent = `Mostrando ${rendered} de ${total} coincidencia(s) para "${currentSearchQuery}"${bookSuffix}`;
  } else {
    feedback.textContent = `${total} coincidencia(s) para "${currentSearchQuery}"${bookSuffix}`;
  }
}

function renderSearchBookFilterOptions(matches) {
  const wrap = document.getElementById('searchBookFilterWrap');
  const select = document.getElementById('searchBookFilter');
  if (!wrap || !select) return;

  const bookCounts = new Map();
  matches.forEach((m) => {
    bookCounts.set(m.book, (bookCounts.get(m.book) || 0) + 1);
  });

  if (currentSearchBookFilter && !bookCounts.has(currentSearchBookFilter)) {
    currentSearchBookFilter = '';
  }

  select.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = `Todos los libros (${matches.length})`;
  select.appendChild(allOpt);

  Array.from(bookCounts.entries())
    .sort((a, b) => (BOOK_ORDER_RANK.get(a[0]) ?? 999) - (BOOK_ORDER_RANK.get(b[0]) ?? 999))
    .forEach(([book, count]) => {
      const opt = document.createElement('option');
      opt.value = book;
      opt.textContent = `${book} (${count})`;
      select.appendChild(opt);
    });

  select.value = currentSearchBookFilter;
  wrap.classList.toggle('hidden', bookCounts.size < 2);
}

function appendSearchBatch(showAll = false) {
  const resultsEl = document.getElementById('searchResultsContainer');
  if (!resultsEl) return;

  resultsEl.querySelector('[data-search-load-more-wrap]')?.remove();

  const filtered = getFilteredSearchMatches();
  const nextLimit = showAll
    ? filtered.length
    : Math.min(filtered.length, currentSearchRenderedCount + SEARCH_BATCH_SIZE);

  const frag = document.createDocumentFragment();
  for (let i = currentSearchRenderedCount; i < nextLimit; i++) {
    const m = filtered[i];
    const card = createMultiVersionVerseCard(m.book, m.chapter, m.verse, false, { fromSearch: true });
    if (card) frag.appendChild(card);
  }
  resultsEl.appendChild(frag);
  currentSearchRenderedCount = nextLimit;

  updateSearchFeedbackText(currentSearchRenderedCount, filtered.length);

  if (currentSearchRenderedCount < filtered.length) {
    const remaining = filtered.length - currentSearchRenderedCount;
    const footer = document.createElement('div');
    footer.setAttribute('data-search-load-more-wrap', '1');
    footer.className = 'pt-2 pb-1 flex flex-wrap items-center justify-center gap-2';
    footer.innerHTML = `
      <button type="button" data-search-act="more"
        class="px-3 py-1.5 rounded-xl bg-alba-inset hover:bg-alba-hover  text-alba-ink text-xs font-semibold transition">
        Cargar más (+${Math.min(SEARCH_BATCH_SIZE, remaining)})
      </button>
      <button type="button" data-search-act="all"
        class="px-3 py-1.5 rounded-xl bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-xs font-semibold transition">
        Mostrar todos (${filtered.length})
      </button>
    `;
    footer.querySelector('[data-search-act="more"]')?.addEventListener('click', () => appendSearchBatch(false));
    footer.querySelector('[data-search-act="all"]')?.addEventListener('click', () => appendSearchBatch(true));
    resultsEl.appendChild(footer);
  }
}

function renderFilteredSearchResults() {
  const resultsEl = document.getElementById('searchResultsContainer');
  if (!resultsEl) return;
  resultsEl.innerHTML = '';
  currentSearchRenderedCount = 0;

  const filtered = getFilteredSearchMatches();
  if (filtered.length === 0) {
    updateSearchFeedbackText(0, 0);
    resultsEl.innerHTML =
      '<p class="text-xs text-alba-ink-3 text-center py-8">Sin resultados para esa búsqueda.</p>';
    return;
  }

  appendSearchBatch(false);
}

export function runSmartSearch(opts = {}) {
  const input = document.getElementById('smartSearchInput');
  const raw = input ? input.value.trim() : '';
  document.getElementById('btnClearSmartSearch')?.classList.toggle('hidden', raw.length === 0);
  const feedback = document.getElementById('searchFeedback');
  const resultsEl = document.getElementById('searchResultsContainer');
  const filterWrap = document.getElementById('searchBookFilterWrap');
  if (!feedback || !resultsEl) return;
  resultsEl.innerHTML = '';

  const resetSearchState = () => {
    currentSearchAllMatches = [];
    currentSearchBookFilter = '';
    currentSearchRenderedCount = 0;
    filterWrap?.classList.add('hidden');
  };

  if (state.versions.length === 0) {
    resetSearchState();
    feedback.textContent = 'Carga primero una Biblia (.JSON) en Configuración.';
    return;
  }

  if (raw.length < 2) {
    resetSearchState();
    feedback.textContent = 'Escribe una cita bíblica o palabra clave.';
    return;
  }

  const parsedCite = parseCitationQuery(raw);
  if (parsedCite) {
    const avail = getChapterVersesUnion(parsedCite.book, parsedCite.chapter);
    const targets = parsedCite.verseStart
      ? avail.filter((v) => v >= parsedCite.verseStart && v <= (parsedCite.verseEnd || parsedCite.verseStart))
      : avail;
    const citeLabel = parsedCite.verseStart
      ? parsedCite.verseEnd && parsedCite.verseEnd !== parsedCite.verseStart
        ? `${parsedCite.book} ${parsedCite.chapter}:${parsedCite.verseStart}-${parsedCite.verseEnd}`
        : `${parsedCite.book} ${parsedCite.chapter}:${parsedCite.verseStart}`
      : `${parsedCite.book} ${parsedCite.chapter}`;

    if (targets.length > 0) {
      resetSearchState();
      feedback.textContent = `Cita encontrada: ${citeLabel}`;
      if (targets.length > 1) {
        const primaryVer = getActiveVersions()[0];
        const combined = targets
          .map((vn) => `${vn} ${primaryVer.books?.[parsedCite.book]?.[parsedCite.chapter]?.[String(vn)] || ''}`)
          .join(' ');
        const box = document.createElement('div');
        box.className = 'rounded-xl p-3 bg-alba-inset  border border-alba-border-strong  space-y-2';
        box.innerHTML = `
          <span class="text-xs font-bold">Pasaje completo: ${escapeHtml(citeLabel)}</span>
          <p class="text-xs leading-relaxed">${escapeHtml(combined)}</p>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" id="btnProjRange" class="px-2.5 py-1 rounded-lg bg-alba-accent text-alba-accent-ink text-[11px] font-semibold">${escapeHtml(t('bible.projectRange'))}</button>
          </div>
        `;
        box.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          openFloatingMenu(e, [
            { label: t('menu.project'), icon: ICON_PLAY, run: () => box.querySelector('#btnProjRange')?.click() },
            { label: t('menu.addToStudy'), icon: ICON_PLUS, run: () => addSlideToPlaylist({ type: 'verse', reference: citeLabel, text: combined }) }
          ]);
        });
        box.querySelector('#btnProjRange').addEventListener('click', () => {
          clearSmartSearch();
          state.selectedBook = parsedCite.book;
          state.selectedChapter = String(parsedCite.chapter);
          state.selectedVerseFilter = String(targets[0]);
          state.selectedVerseNums = [...targets];
          state.selectedVerses = targets.map((num) => ({ book: parsedCite.book, chapter: String(parsedCite.chapter), verse: Number(num) }));
          state.multiSelectMode = false;
          state.activeBibleVerseNum = targets[0];
          state.activeBibleTab = 'read';
          setActivePicker(null);
          setFocusedSection('bible');
          projectSlideLive(
            { type: 'verse', reference: citeLabel, text: combined, verseNums: [...targets] },
            { navSource: 'bible' }
          );
          renderBibleTabs();
          updateLocationLabels();
          renderMultiVerseBar();
          renderChapterVerses();
          saveLocal(state);
          const firstCard = document.getElementById(`verse-card-${targets[0]}`);
          if (firstCard) {
            firstCard.tabIndex = -1;
            firstCard.focus?.({ preventScroll: true });
            firstCard.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
          }
        });
        resultsEl.appendChild(box);
      }
      targets.forEach((vn) => {
        const card = createMultiVersionVerseCard(parsedCite.book, parsedCite.chapter, vn, true, { fromSearch: true });
        if (card) resultsEl.appendChild(card);
      });
      return;
    }
  }

  if (!opts.preserveBookFilter || raw !== currentSearchQuery) {
    currentSearchBookFilter = '';
  }
  currentSearchQuery = raw;

  const qNorm = normalize(raw);
  const foundKeys = new Set();
  const matches = [];
  const activeVersions = getActiveVersions();
  activeVersions.forEach((ver) => {
    const idxEntries = getVersionSearchIndex(ver);
    for (let i = 0; i < idxEntries.length; i++) {
      const entry = idxEntries[i];
      if (foundKeys.has(entry.key)) continue;
      if (entry.normText.includes(qNorm) || entry.normRef.includes(qNorm)) {
        foundKeys.add(entry.key);
        matches.push({
          book: entry.book,
          bookRank: entry.bookRank,
          chapter: entry.chapter,
          chNum: entry.chNum,
          verse: entry.verse
        });
      }
    }
  });

  if (activeVersions.length > 1) {
    matches.sort((a, b) => a.bookRank - b.bookRank || a.chNum - b.chNum || a.verse - b.verse);
  }

  currentSearchAllMatches = matches;

  if (matches.length === 0) {
    filterWrap?.classList.add('hidden');
    currentSearchRenderedCount = 0;
    feedback.textContent = `0 coincidencia(s) para "${raw}"`;
    resultsEl.innerHTML =
      '<p class="text-xs text-alba-ink-3 text-center py-8">Sin resultados para esa búsqueda.</p>';
    return;
  }

  renderSearchBookFilterOptions(matches);
  renderFilteredSearchResults();
}

export function toggleSavedVerse(reference, text) {
  const idx = state.savedVerses.findIndex((v) => v.reference === reference);
  if (idx >= 0) {
    state.savedVerses.splice(idx, 1);
    showToast(`Quitado: ${reference}`);
  } else {
    state.savedVerses.unshift({ reference, text });
    showToast(`Guardado: ${reference}`, 'success');
  }
  saveLocal(state);
  renderSavedVerses();
  renderChapterVerses();
}

export function renderSavedVerses() {
  const countEl = document.getElementById('savedCount');
  if (countEl) countEl.textContent = String(state.savedVerses.length);
  const container = document.getElementById('savedListContainer');
  if (!container) return;
  container.innerHTML = '';

  if (state.savedVerses.length === 0) {
    container.innerHTML = '<p class="text-xs text-alba-ink-3 text-center py-8">Aún no has guardado versículos.</p>';
    return;
  }

  state.savedVerses.forEach((item) => {
    const card = document.createElement('div');
    card.className = 'rounded-xl p-3 bg-alba-elevated border border-alba-border space-y-2';
    card.innerHTML = `
      <p class="text-xs font-bold text-alba-accent">${escapeHtml(item.reference)}</p>
      <p class="text-xs leading-relaxed">${escapeHtml(item.text)}</p>
      <div class="flex items-center gap-1.5 pt-1">
        <button type="button" data-act="proj" class="px-2.5 py-1 rounded-lg bg-alba-accent text-alba-accent-ink text-[11px] font-semibold">Proyectar</button>
        <button type="button" data-act="add" class="px-2.5 py-1 rounded-lg bg-alba-inset text-[11px] font-medium">+ Estudio</button>
        <button type="button" data-act="del" class="ml-auto text-[11px] text-alba-ink-3 hover:text-red-600">Quitar</button>
      </div>
    `;
    card.querySelector('[data-act="proj"]').addEventListener('click', () => {
      const parsed = parseCitationQuery(item.reference || '');
      if (parsed && (!parsed.verseEnd || parsed.verseEnd === parsed.verseStart)) {
        const sl = getProjectionSlide(parsed.book, String(parsed.chapter), parsed.verseStart);
        if (sl) {
          projectSlideLive(sl, { navSource: 'bible' });
          maybeUpgradeLiveSlideToInterlinear(parsed.book, String(parsed.chapter), parsed.verseStart, { navSource: 'bible' });
          return;
        }
      }
      projectSlideLive({ type: 'verse', reference: item.reference, text: item.text });
    });
    card.querySelector('[data-act="add"]').addEventListener('click', () =>
      addSlideToPlaylist({ type: 'verse', reference: item.reference, text: item.text })
    );
    card.querySelector('[data-act="del"]').addEventListener('click', () => toggleSavedVerse(item.reference, item.text));
    container.appendChild(card);
  });
}

export function setBiblePackStatus(text, tone = 'neutral') {
  const el = document.getElementById('biblePackImportStatus');
  if (!el) return;
  if (!text) {
    el.textContent = '';
    el.classList.add('hidden');
    return;
  }
  el.textContent = text;
  el.className = 'text-[11px] leading-relaxed ' + (
    tone === 'success'
      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
      : tone === 'error'
        ? 'text-alba-danger font-medium'
        : 'text-alba-ink-3'
  );
}

async function upsertImportedBibleVersion(newVer) {
  const existed = state.versions.some((v) => v.id === newVer.id);
  state.versions = state.versions.filter((v) => v.id !== newVer.id);
  state.versions.push(newVer);
  await idbPut('bibles', newVer.id, newVer).catch(() => {});
  if (state.selectedVersionIds.length < 3 && !state.selectedVersionIds.includes(newVer.id)) {
    state.selectedVersionIds.push(newVer.id);
  }
  return existed ? 'updated' : 'imported';
}

export async function handleBiblePackZipImport(fileOrBuffer) {
  if (!fileOrBuffer || isImportingBibleJson) return null;
  isImportingBibleJson = true;
  setBiblePackStatus('Leyendo paquete de Biblias (.zip)...');
  try {
    const buffer =
      typeof fileOrBuffer.arrayBuffer === 'function' ? await fileOrBuffer.arrayBuffer() : fileOrBuffer;
    const { items, skipped } = await parseBiblePackZip(buffer, parseBibleJsonObject);
    if (!items.length) {
      const reason = skipped[0]?.reason ? ` (${skipped[0].reason})` : '';
      setBiblePackStatus(`No se encontraron Biblias válidas en el paquete${reason}.`, 'error');
      showToast('El paquete ZIP no contiene Biblias válidas.', 'warning');
      return { imported: [], updated: [], skipped };
    }

    const imported = [];
    const updated = [];
    for (const ver of items) {
      const kind = await upsertImportedBibleVersion(ver);
      if (kind === 'updated') updated.push(ver.name);
      else imported.push(ver.name);
    }

    ensureValidLocation();
    saveLocal(state);
    refreshAllBibleAndStudyUI();

    const parts = [];
    if (imported.length) parts.push(`${imported.length} importada(s)`);
    if (updated.length) parts.push(`${updated.length} actualizada(s)`);
    if (skipped.length) parts.push(`${skipped.length} omitida(s)`);
    const summary = `Paquete procesado: ${parts.join(', ')}.`;
    setBiblePackStatus(summary, 'success');
    showToast(summary, 'success');
    return { imported, updated, skipped };
  } catch (err) {
    const msg = `Error al importar paquete ZIP: ${err?.message || err}`;
    setBiblePackStatus(msg, 'error');
    showToast(msg, 'error');
    return null;
  } finally {
    isImportingBibleJson = false;
  }
}

export function handleJsonImport(file) {
  if (!file || isImportingBibleJson) return;
  isImportingBibleJson = true;
  const reader = new FileReader();
  reader.onerror = () => {
    isImportingBibleJson = false;
    showToast('No se pudo leer el archivo JSON seleccionado.', 'error');
  };
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const newVer = parseBibleJsonObject(parsed, file.name.replace(/\.json$/i, ''));
      await upsertImportedBibleVersion(newVer);
      ensureValidLocation();
      saveLocal(state);
      refreshAllBibleAndStudyUI();
      showToast(`Biblia "${newVer.name}" importada`, 'success');
    } catch (err) {
      showToast('Error al leer JSON: ' + err.message, 'error');
    } finally {
      isImportingBibleJson = false;
    }
  };
  reader.readAsText(file);
}

export async function handleMultiJsonImport(fileList) {
  const files = Array.from(fileList || []).filter(Boolean);
  if (!files.length || isImportingBibleJson) return;
  if (files.length === 1) {
    handleJsonImport(files[0]);
    return;
  }
  isImportingBibleJson = true;
  const imported = [];
  const updated = [];
  const skipped = [];
  try {
    for (const file of files) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text);
        const newVer = parseBibleJsonObject(parsed, file.name.replace(/\.json$/i, ''));
        const kind = await upsertImportedBibleVersion(newVer);
        if (kind === 'updated') updated.push(newVer.name);
        else imported.push(newVer.name);
      } catch {
        skipped.push(file.name);
      }
    }
    ensureValidLocation();
    saveLocal(state);
    refreshAllBibleAndStudyUI();
    const parts = [];
    if (imported.length) parts.push(`${imported.length} importada(s)`);
    if (updated.length) parts.push(`${updated.length} actualizada(s)`);
    if (skipped.length) parts.push(`${skipped.length} con error`);
    const summary = `Archivos procesados: ${parts.join(', ')}.`;
    setBiblePackStatus(summary, imported.length || updated.length ? 'success' : 'error');
    showToast(summary, imported.length || updated.length ? 'success' : 'warning');
  } finally {
    isImportingBibleJson = false;
  }
}

export function renderBibleControlsCollapse() {
  return;
  const wrap = document.getElementById('bibleControlsCollapseWrap');
  const btn = document.getElementById('btnToggleBibleControls');
  const icon = document.getElementById('bibleControlsChevron');
  const collapsed = Boolean(state.bibleControlsCollapsed);
  if (wrap) {
    wrap.classList.toggle('hidden', collapsed);
  }
  if (btn) {
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    btn.title = collapsed ? 'Mostrar comparación, historial y selección múltiple' : 'Ocultar controles adicionales';
  }
  if (icon) {
    icon.style.transform = collapsed ? 'rotate(0deg)' : 'rotate(180deg)';
  }
}

export function bindBibleEvents() {
  document.querySelectorAll('.bible-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeBibleTab = btn.dataset.bibleTab;
      renderBibleTabs();
      if (state.activeBibleTab === 'search') document.getElementById('smartSearchInput')?.focus();
    });
  });

  document.getElementById('btnPickerBook')?.addEventListener('click', () => setActivePicker('book'));
  document.getElementById('btnPickerChapter')?.addEventListener('click', () => setActivePicker('chapter'));
  document.getElementById('btnPickerVerse')?.addEventListener('click', () => setActivePicker('verse'));
  document.querySelectorAll('[data-close-pickers]').forEach((b) => b.addEventListener('click', () => setActivePicker(null)));
  document.getElementById('bookFilterInput')?.addEventListener('input', (e) => renderBookList(e.target.value));

  const goCh = () => {
    const v = document.getElementById('chapterNumberInput')?.value.trim();
    if (v) {
      selectChapter(v);
      setActivePicker('verse');
    }
  };
  document.getElementById('btnGoChapterNumber')?.addEventListener('click', goCh);
  document.getElementById('chapterNumberInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') goCh();
  });

  const goVs = () => {
    const v = document.getElementById('verseNumberInput')?.value.trim();
    if (v) {
      jumpToVerse(v);
      setActivePicker(null);
    }
  };
  document.getElementById('btnGoVerseNumber')?.addEventListener('click', goVs);
  document.getElementById('verseNumberInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') goVs();
  });
  document.getElementById('btnResetVerseFilter')?.addEventListener('click', () => {
    state.selectedVerseFilter = null;
    updateLocationLabels();
    renderChapterVerses();
    setActivePicker(null);
  });

  const smartSearchEl = document.getElementById('smartSearchInput');
  if (smartSearchEl) {
    const debouncedSearch = debounce(() => runSmartSearch(), 150);
    smartSearchEl.addEventListener('input', () => debouncedSearch());
    smartSearchEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        debouncedSearch.cancel();
        runSmartSearch();
      }
    });
  }
  const searchBookFilterEl = document.getElementById('searchBookFilter');
  if (searchBookFilterEl && !searchBookFilterEl.dataset.filterBound) {
    searchBookFilterEl.dataset.filterBound = '1';
    searchBookFilterEl.addEventListener('change', (e) => {
      currentSearchBookFilter = e.target.value;
      renderFilteredSearchResults();
    });
  }
  const searchResultsCont = document.getElementById('searchResultsContainer');
  if (searchResultsCont && !searchResultsCont.dataset.scrollBound) {
    searchResultsCont.dataset.scrollBound = '1';
    searchResultsCont.addEventListener('scroll', () => {
      if (currentSearchAllMatches.length === 0) return;
      const filtered = getFilteredSearchMatches();
      if (currentSearchRenderedCount >= filtered.length) return;
      if (searchResultsCont.scrollTop + searchResultsCont.clientHeight >= searchResultsCont.scrollHeight - 160) {
        appendSearchBatch(false);
      }
    });
  }
  document.getElementById('btnClearSmartSearch')?.addEventListener('click', () => {
    const inp = document.getElementById('smartSearchInput');
    if (inp) inp.value = '';
    runSmartSearch();
  });
  document.querySelectorAll('[data-quick-cite]').forEach((b) => {
    b.addEventListener('click', () => {
      const inp = document.getElementById('smartSearchInput');
      if (inp) inp.value = b.dataset.quickCite;
      runSmartSearch();
    });
  });

  document.getElementById('btnSendAllSavedToSermon')?.addEventListener('click', () => {
    if (state.savedVerses.length === 0) return showToast('No hay versículos guardados', 'warning');
    state.savedVerses.forEach((s) => addSlideToPlaylist({ type: 'verse', reference: s.reference, text: s.text }));
  });

  document.getElementById('btnPickNativeBible')?.addEventListener('click', pickAndConfigureNativeBible);
  document.getElementById('btnReloadConfiguredBible')?.addEventListener('click', reloadConfiguredBible);
  document.getElementById('btnLoadDemoVersions')?.addEventListener('click', enableDemoData);

  // Historial rápido en Leer
  document.getElementById('btnBibleHistPrev')?.addEventListener('click', () => navigateBibleHistory(1));
  document.getElementById('btnBibleHistNext')?.addEventListener('click', () => navigateBibleHistory(-1));
  updateBibleHistoryButtons();

  // Toggle modo Interlineal dentro de Leer
  document.getElementById('btnToggleInterlinear')?.addEventListener('click', () => {
    if (!state.interlinear) return;
    state.interlinear.enabled = !state.interlinear.enabled;
    if (!state.interlinear.enabled) {
      state.interlinear.selectedWord = null;
      hideInterlinearTooltip();
    }
    saveLocal(state);
    updateInterlinearToggleUI();
    renderChapterVerses();
    syncLiveSlideWithInterlinearMode();
  });
  document.getElementById('versesListContainer')?.addEventListener('scroll', hideInterlinearTooltip);

  // Selección múltiple de versículos (incluso entre diferentes libros/capítulos)
  document.getElementById('btnToggleMultiVerse')?.addEventListener('click', () => {
    state.multiSelectMode = !state.multiSelectMode;
    renderMultiVerseBar();
    renderChapterVerses();
  });
  document.getElementById('btnProjectMultiVerses')?.addEventListener('click', projectSelectedVerses);
  document.getElementById('btnAddMultiVersesToSermon')?.addEventListener('click', () => {
    const items = getEffectiveSelectedVerseItems();
    if (items.length === 0) return;
    const sl = buildMultiVerseSlideFromItems(items);
    if (sl) addSlideToPlaylist(sl);
  });
  document.getElementById('btnClearMultiVerses')?.addEventListener('click', () => {
    state.selectedVerses = [];
    state.selectedVerseNums = [];
    state.multiSelectMode = false;
    renderMultiVerseBar();
    renderChapterVerses();
  });

  // Carrusel horizontal de versiones
  const verCont = document.getElementById('versionPillsContainer');
  document.getElementById('btnVerCarouselPrev')?.addEventListener('click', () => {
    verCont?.scrollBy?.({ left: -140, behavior: 'smooth' });
  });
  document.getElementById('btnVerCarouselNext')?.addEventListener('click', () => {
    verCont?.scrollBy?.({ left: 140, behavior: 'smooth' });
  });
  if (verCont) {
    verCont.addEventListener('scroll', updateVersionCarouselControls);
    verCont.addEventListener(
      'wheel',
      (e) => {
        if (verCont.scrollWidth > verCont.clientWidth + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          verCont.scrollLeft += e.deltaY;
        }
      },
      { passive: false }
    );
    if (versionCarouselObserver) versionCarouselObserver.disconnect();
    if (typeof ResizeObserver === 'function') {
      versionCarouselObserver = new ResizeObserver(updateVersionCarouselControls);
      versionCarouselObserver.observe(verCont);
    }
  }
  document.getElementById('jsonFileInput')?.addEventListener('change', (e) => {
    if (e.target.files?.length) {
      handleMultiJsonImport(e.target.files);
      e.target.value = '';
    }
  });
  document.getElementById('biblePackZipInput')?.addEventListener('change', (e) => {
    if (e.target.files?.[0]) {
      handleBiblePackZipImport(e.target.files[0]);
      e.target.value = '';
    }
  });
  document.getElementById('btnDownloadTemplate')?.addEventListener('click', () => {
    downloadJson('plantilla_rvr1960_keryx.json', {
      id: 'rvr1960',
      name: 'RVR1960',
      books: { Juan: { '3': { '16': 'Texto del versículo...' } } }
    });
    showToast('Plantilla descargada', 'success');
  });
}
