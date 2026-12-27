import {
  ICON_ARROW_DOWN,
  ICON_ARROW_UP,
  ICON_BOOK,
  ICON_CHECK,
  ICON_COLLECTION,
  ICON_DOTS,
  ICON_EDIT,
  ICON_FOLDER,
  ICON_PAUSE,
  ICON_PLAY,
  ICON_PLUS,
  ICON_QUEUE_NEXT,
  ICON_TRASH
} from '../config/constants.js';
import { showAppConfirm, showAppPrompt } from '../core/dialogs.js';
import { platform } from '../core/platform.js';
import { state } from '../core/state.js';
import { idbClear, idbDelete, idbGet, idbGetAllEntries, idbPut, saveLocal } from '../core/storage.js';
import { blobToDataUrl, debounce, escapeHtml, fmtSize, fmtTime, normalize, openFloatingMenu, showToast } from '../core/utils.js';
import {
  addAudioFiles,
  getSortedTracks,
  nextPraise,
  onPraiseEnded,
  playTrack,
  praiseAudio,
  prevPraise,
  removeTrack,
  setAudioEngineCallbacks,
  setPraiseVolume,
  stopPraise,
  togglePraisePlay
} from '../services/audioEngine.js';
import { parsePptxFile } from '../services/pptxParser.js';
import { setFocusedSection } from './layout.js';
import { addSlideToPlaylist, renderPlaylist } from './sermon.js';
import { cachePptxMediaDataUrl, clearPptxMediaCache, renderStage, stopScreensaver } from './stage.js';
import { updateTimerProjectionButtonUI } from './timer.js';

let praiseSeeking = false;
const thumbUrlCache = new Map();
let openSettingsCallback = null;
let isImportingPptx = false;
let audioEventsBound = false;
let pptxLoadError = '';

const PPTX_INPUT_IDS = ['pptxFileInput', 'pptxFolderInput', 'cfgPptxFiles', 'cfgPptxFolder'];

function setPptxImportInputsDisabled(disabled) {
  PPTX_INPUT_IDS.forEach((id) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    inp.disabled = disabled;
    const lbl = inp.closest('label');
    if (lbl) {
      lbl.classList.toggle('opacity-50', disabled);
      lbl.classList.toggle('pointer-events-none', disabled);
    }
  });
}

export function setPraiseOpenSettingsHook(fn) {
  openSettingsCallback = fn;
}

export async function loadPptxLibraryFromIdb() {
  try {
    const entries = await idbGetAllEntries('pptxSongs');
    const rawSongs = entries.map((e) => e.value).filter((s) => s && s.id && Array.isArray(s.slides));
    rawSongs.sort((a, b) => (a.addedAt || 0) - (b.addedAt || 0));

    const upgraded = [];
    for (const song of rawSongs) {
      if ((song.parserVersion || 1) < 2) {
        const rawBlob = await idbGet('pptxRawFiles', song.id).catch(() => null);
        if (rawBlob && typeof rawBlob.arrayBuffer === 'function') {
          try {
            const parsed = await parsePptxFile({
              name: song.fileName || `${song.title}.pptx`,
              arrayBuffer: () => rawBlob.arrayBuffer()
            });
            for (const m of parsed.mediaEntries) {
              await idbPut('pptxMedia', m.id, m.blob).catch(() => {});
            }
            const nextSong = {
              ...parsed.song,
              id: song.id,
              title: song.title || parsed.song.title,
              addedAt: song.addedAt || parsed.song.addedAt,
              needsReimport: false
            };
            await idbPut('pptxSongs', nextSong.id, nextSong).catch(() => {});
            upgraded.push(nextSong);
            continue;
          } catch {
            // Si falla el re-parseo automático, marcar para reimportar manual
          }
        }
        upgraded.push({ ...song, needsReimport: true });
      } else {
        upgraded.push(song);
      }
    }

    state.praise.pptxSongs = upgraded;
    pptxLoadError = '';
  } catch (err) {
    state.praise.pptxSongs = [];
    pptxLoadError = err?.message || String(err);
    showToast('Error al cargar presentaciones PPTX guardadas', 'error');
  }
}

async function getThumbUrl(mediaId) {
  if (!mediaId) return null;
  if (thumbUrlCache.has(mediaId)) return thumbUrlCache.get(mediaId);
  try {
    const blob = await idbGet('pptxMedia', mediaId);
    if (!blob) return null;
    const url = typeof blob === 'string' ? blob : URL.createObjectURL(blob);
    thumbUrlCache.set(mediaId, url);

    return url;
  } catch {
    return null;
  }
}

function buildPptxSlidePayload(song, slideIdx) {
  const sl = song.slides[slideIdx];
  if (!sl) return null;
  return {
    id: `${song.id}-sl-${slideIdx}`,
    type: 'pptx',
    reference: `${song.title} (${slideIdx + 1}/${song.slides.length})`,
    text: sl.text || '',
    bgColor: sl.bgColor || null,
    bgGradient: sl.bgGradient || null,
    bgOpacity: sl.bgOpacity ?? 1,
    bgMediaId: sl.bgMediaId || null,
    imageMediaId: sl.imageMediaId || null,
    imageMediaIds: Array.isArray(sl.imageMediaIds) ? sl.imageMediaIds : undefined,
    hasImages: Boolean(sl.hasImages),
    isImageOnly: Boolean(sl.isImageOnly),
    slideWidthEmu: sl.slideWidthEmu,
    slideHeightEmu: sl.slideHeightEmu,
    elements: Array.isArray(sl.elements) ? sl.elements : undefined
  };
}

export function projectPptxSlide(song, slideIdx) {
  if (!song || !song.slides[slideIdx]) return;
  stopScreensaver();
  setFocusedSection('praise');
  state.activeNavSource = 'pptx';
  state.praise.selectedPptxId = song.id;
  state.praise.activePptxSlideIndex = slideIdx;
  state.activePlaylistIndex = -1;
  state.liveSlide = buildPptxSlidePayload(song, slideIdx);
  state.stage.isBlackout = false;
  state.stage.isClearText = false;
  state.stage.isTimerProjected = false;
  updateTimerProjectionButtonUI();
  renderPlaylist();
  renderPraise();
  renderStage();
}

export function navigatePptxSlide(delta) {
  const song = state.praise.pptxSongs.find((s) => s.id === state.praise.selectedPptxId);
  if (!song || !song.slides.length) return false;
  const cur = state.praise.activePptxSlideIndex >= 0 ? state.praise.activePptxSlideIndex : 0;
  const next = Math.max(0, Math.min(song.slides.length - 1, cur + delta));
  projectPptxSlide(song, next);
  return true;
}

export function sendPptxSongToSermon(song) {
  if (!song || !song.slides.length) return;
  song.slides.forEach((_, idx) => {
    const payload = buildPptxSlidePayload(song, idx);
    if (payload) addSlideToPlaylist(payload, { silent: true });
  });
  showToast(`${song.slides.length} diapositiva(s) de "${song.title}" enviadas al Estudio`, 'success');
}

export function sendPptxSlideToSermon(song, slideIdx) {
  const payload = buildPptxSlidePayload(song, slideIdx);
  if (!payload) return;
  addSlideToPlaylist(payload);
}

async function deletePptxSong(songId, opts = {}) {
  const song = state.praise.pptxSongs.find((s) => s.id === songId);
  if (song) {
    const mediaIds = new Set();
    song.slides.forEach((sl) => {
      if (sl.bgMediaId) mediaIds.add(sl.bgMediaId);
      if (sl.imageMediaId) mediaIds.add(sl.imageMediaId);
      if (Array.isArray(sl.imageMediaIds)) sl.imageMediaIds.forEach((id) => mediaIds.add(id));
      if (Array.isArray(sl.elements)) {
        sl.elements.forEach((el) => {
          if (el?.mediaId) mediaIds.add(el.mediaId);
        });
      }
    });
    for (const mId of mediaIds) {
      if (thumbUrlCache.has(mId)) {
        const u = thumbUrlCache.get(mId);
        if (typeof u === 'string' && u.startsWith('blob:')) URL.revokeObjectURL(u);
        thumbUrlCache.delete(mId);
      }
      idbDelete('pptxMedia', mId).catch(() => {});
    }
  }
  idbDelete('pptxSongs', songId).catch(() => {});
  idbDelete('pptxRawFiles', songId).catch(() => {});
  state.praise.pptxSongs = state.praise.pptxSongs.filter((s) => s.id !== songId);
  if (state.praise.selectedPptxId === songId) {
    state.praise.selectedPptxId = null;
    state.praise.activePptxSlideIndex = -1;
    if (state.activeNavSource === 'pptx') state.activeNavSource = 'playlist';
  }
  if (!opts.silent) {
    renderPraise();
    showToast('Presentación eliminada');
  }
}

export async function clearAllPptxSongs() {
  state.praise.pptxSongs = [];
  state.praise.selectedPptxId = null;
  state.praise.activePptxSlideIndex = -1;
  if (state.activeNavSource === 'pptx') state.activeNavSource = 'playlist';
  thumbUrlCache.forEach((u) => {
    if (typeof u === 'string' && u.startsWith('blob:')) URL.revokeObjectURL(u);
  });
  thumbUrlCache.clear();
  clearPptxMediaCache();
  await Promise.all([
    idbClear('pptxSongs').catch(() => {}),
    idbClear('pptxMedia').catch(() => {}),
    idbClear('pptxRawFiles').catch(() => {})
  ]);
  renderPraise();
  showToast('Biblioteca PPTX vaciada');
}

function syncUpdatedPptxPlaylistEntries(oldSong, newSong) {
  let changed = false;
  state.playlist = state.playlist.map((item) => {
    if (item?.type !== 'pptx') return item;
    const idPrefix = `${oldSong.id}-sl-`;
    let idx = -1;
    if (String(item.id || '').startsWith(idPrefix)) {
      idx = Number(String(item.id).slice(idPrefix.length));
    } else if (String(item.reference || '').startsWith(`${oldSong.title} (`)) {
      const m = String(item.reference).match(/\((\d+)\/\d+\)$/);
      if (m) idx = Number(m[1]) - 1;
    }
    if (idx >= 0 && newSong.slides[idx]) {
      const fresh = buildPptxSlidePayload(newSong, idx);
      if (fresh) {
        changed = true;
        return { ...fresh, id: item.id };
      }
    }
    return item;
  });
  if (changed) {
    saveLocal(state);
    renderPlaylist();
  }
}

export async function importPptxFiles(fileList, opts = {}) {
  if (isImportingPptx) {
    showToast('Ya hay una importación PPTX en curso...', 'warning');
    return;
  }
  const targetCollectionId = opts.collectionId || '';
  const allFiles = Array.from(fileList || []).filter((f) => /\.(pptx|ppt)$/i.test(f.name));
  if (!allFiles.length) {
    showToast('Selecciona archivos de PowerPoint (.pptx)', 'warning');
    return;
  }

  isImportingPptx = true;
  setPptxImportInputsDisabled(true);
  const progWrap = document.getElementById('pptxImportProgressWrap');
  const progText = document.getElementById('pptxImportProgressText');
  const progBar = document.getElementById('pptxImportProgressBar');
  if (progWrap) progWrap.classList.remove('hidden');

  let imported = 0;
  let updated = 0;
  let legacyCount = 0;
  let errorCount = 0;
  let lastReplacedMeta = null;
  let lastTouchedSong = null;

  try {
    for (let i = 0; i < allFiles.length; i++) {
      const file = allFiles[i];
      if (progText) progText.textContent = `Importando ${i + 1} de ${allFiles.length}: ${file.name}`;
      if (progBar) progBar.style.width = `${Math.round(((i + 1) / allFiles.length) * 100)}%`;

      // Permitir repintado fluido durante cargas masivas
      await new Promise((r) => setTimeout(r, 0));

      try {
        const rel = String(file.webkitRelativePath || '').replace(/\\/g, '/');
        const relParts = rel.split('/').filter(Boolean);
        if (relParts.length > 1) relParts.pop();
        const relFolderPath = relParts.length > 0 && rel.includes('/') ? relParts.join('/') : '';

        const { song, mediaEntries } = await parsePptxFile(file);
        const existing = state.praise.pptxSongs.find((s) => s.fileName === song.fileName);

        if (existing) {
          const wasSelected = state.praise.selectedPptxId === existing.id;
          const prevSlideIdx = state.praise.activePptxSlideIndex;
          const wasLive = state.activeNavSource === 'pptx' && wasSelected;
          const wasLegacyUpgrade = (existing.parserVersion || 1) < 2 || Boolean(existing.needsReimport);
          song.folderPath = relFolderPath || existing.folderPath || '';
          const colSet = new Set(Array.isArray(existing.collections) ? existing.collections : []);
          if (targetCollectionId) colSet.add(targetCollectionId);
          song.collections = Array.from(colSet);
          await deletePptxSong(existing.id, { silent: true });
          lastReplacedMeta = { wasSelected, prevSlideIdx, wasLive, wasLegacyUpgrade };
          syncUpdatedPptxPlaylistEntries(existing, song);
          updated++;
        } else {
          song.folderPath = relFolderPath;
          song.collections = targetCollectionId ? [targetCollectionId] : [];
          imported++;
        }

        if (targetCollectionId) {
          const col = state.praise.collections.find((c) => c.id === targetCollectionId);
          if (col) {
            if (!Array.isArray(col.itemIds)) col.itemIds = [];
            if (!col.itemIds.includes(song.id)) col.itemIds.push(song.id);
          }
        }

        for (const m of mediaEntries) {
          await idbPut('pptxMedia', m.id, m.blob).catch(() => {});
          const dataUrl = await blobToDataUrl(m.blob).catch(() => null);
          if (dataUrl) cachePptxMediaDataUrl(m.id, dataUrl);
        }
        if (typeof file?.arrayBuffer === 'function' && (file instanceof Blob || file?.constructor?.name === 'File')) {
          await idbPut('pptxRawFiles', song.id, file).catch(() => {});
        }
        await idbPut('pptxSongs', song.id, song).catch(() => {});
        state.praise.pptxSongs.push(song);
        lastTouchedSong = song;
      } catch (err) {
        if (err?.code === 'LEGACY_PPT') {
          legacyCount++;
        } else {
          errorCount++;
        }
      }
    }

    pptxLoadError = '';
    if (lastTouchedSong && (lastReplacedMeta?.wasSelected || ((imported + updated) === 1 && allFiles.length === 1))) {
      state.praise.selectedPptxId = lastTouchedSong.id;
      if (lastReplacedMeta && (lastReplacedMeta.wasLive || lastReplacedMeta.wasLegacyUpgrade)) {
        const targetIdx = Math.max(
          0,
          Math.min(
            lastTouchedSong.slides.length - 1,
            lastReplacedMeta.prevSlideIdx >= 0 ? lastReplacedMeta.prevSlideIdx : 0
          )
        );
        projectPptxSlide(lastTouchedSong, targetIdx);
      } else {
        state.praise.activePptxSlideIndex = -1;
        renderPraise();
      }
    } else {
      renderPraise();
    }

    if (imported > 0 && updated > 0) {
      showToast(`${imported} cargada(s) y ${updated} actualizada(s)`, 'success');
    } else if (updated > 0) {
      showToast(`${updated} alabanza(s) PPTX actualizada(s)`, 'success');
    } else if (imported > 0) {
      showToast(`${imported} alabanza(s) PPTX cargada(s)`, 'success');
    }

    if (legacyCount > 0) {
      showToast(
        `${legacyCount} archivo(s) .ppt antiguos omitidos. Conviértelos a .pptx para usarlos sin abrir PowerPoint.`,
        'warning'
      );
    } else if (errorCount > 0 && imported === 0 && updated === 0) {
      showToast('No se pudieron leer los archivos .pptx seleccionados.', 'error');
    } else if (errorCount > 0) {
      showToast(`${errorCount} archivo(s) .pptx no pudieron leerse.`, 'warning');
    }
  } finally {
    isImportingPptx = false;
    setPptxImportInputsDisabled(false);
    if (progWrap) progWrap.classList.add('hidden');
  }
}

function base64ToArrayBuffer(b64) {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

export async function importPptxFromNativeFolder(dirPath, opts = {}) {
  const entries = await platform.scanPptxFolder(dirPath);
  if (!Array.isArray(entries) || entries.length === 0) {
    showToast('No se encontraron archivos .pptx en esa carpeta', 'warning');
    return 0;
  }
  const pseudoFiles = [];
  for (const entry of entries) {
    const b64 = await platform.readPptxFileBase64(entry.fullPath);
    const buf = base64ToArrayBuffer(b64);
    pseudoFiles.push({
      name: entry.name,
      webkitRelativePath: entry.relativePath || entry.name,
      size: entry.size || buf.byteLength,
      arrayBuffer: async () => buf
    });
  }
  await importPptxFiles(pseudoFiles, opts);
  return pseudoFiles.length;
}

export function sortCollectionSongs(colId, direction = 'asc') {
  const col = state.praise.collections.find((c) => c.id === colId && c.kind === 'pptx');
  if (!col) return;
  const colSongs = state.praise.pptxSongs.filter(
    (s) => Array.isArray(s.collections) && s.collections.includes(colId)
  );
  colSongs.sort((a, b) =>
    direction === 'desc'
      ? b.title.localeCompare(a.title, 'es')
      : a.title.localeCompare(b.title, 'es')
  );
  col.itemIds = colSongs.map((s) => s.id);
  saveLocal(state);
  renderPraise();
}

export function moveCollectionSong(colId, songId, delta) {
  const col = state.praise.collections.find((c) => c.id === colId && c.kind === 'pptx');
  if (!col) return;
  const colSongs = state.praise.pptxSongs.filter(
    (s) => Array.isArray(s.collections) && s.collections.includes(colId)
  );
  const currentOrder = Array.isArray(col.itemIds) ? col.itemIds.filter((id) => colSongs.some((s) => s.id === id)) : [];
  colSongs.forEach((s) => {
    if (!currentOrder.includes(s.id)) currentOrder.push(s.id);
  });
  const idx = currentOrder.indexOf(songId);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= currentOrder.length) return;
  [currentOrder[idx], currentOrder[nextIdx]] = [currentOrder[nextIdx], currentOrder[idx]];
  col.itemIds = currentOrder;
  saveLocal(state);
  renderPraise();
}

export function assignFolderToCollection(folderPath, colId) {
  const col = state.praise.collections.find((c) => c.id === colId && c.kind === 'pptx');
  if (!col) return 0;
  if (!Array.isArray(col.itemIds)) col.itemIds = [];
  let added = 0;
  state.praise.pptxSongs.forEach((s) => {
    if (s.folderPath === folderPath || (folderPath && String(s.folderPath || '').startsWith(`${folderPath}/`))) {
      if (!Array.isArray(s.collections)) s.collections = [];
      if (!s.collections.includes(colId)) {
        s.collections.push(colId);
        idbPut('pptxSongs', s.id, s).catch(() => {});
        added++;
      }
      if (!col.itemIds.includes(s.id)) col.itemIds.push(s.id);
    }
  });
  saveLocal(state);
  renderPraise();
  showToast(
    added ? `${added} presentación(es) de "${folderPath}" agregadas a "${col.name}"` : 'Las presentaciones de esa carpeta ya estaban en la colección',
    added ? 'success' : 'default'
  );
  return added;
}

export function updatePraiseProgress() {
  const dur = praiseAudio.duration;
  const cur = praiseAudio.currentTime;
  const curEl = document.getElementById('praiseTimeCur');
  const durEl = document.getElementById('praiseTimeDur');
  const seekEl = document.getElementById('praiseSeek');
  if (curEl) curEl.textContent = fmtTime(cur);
  if (durEl) durEl.textContent = fmtTime(dur);
  if (seekEl && !praiseSeeking) {
    seekEl.value = isFinite(dur) && dur > 0 ? String(Math.round((cur / dur) * 1000)) : '0';
  }
}

export function syncPraiseSettingsUI() {
  const p = state.praise;
  const vol = Math.round(p.volume * 100);
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v;
  };
  const setTxt = (id, t) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t;
  };

  setVal('praiseVolume', String(vol));
  setTxt('praiseVolumeVal', `${vol}%`);
  setVal('cfgPraiseVolume', String(vol));
  setTxt('cfgPraiseVolumeVal', `${vol}%`);
  setVal('cfgPraiseRepeat', p.repeat);
  const shChk = document.getElementById('cfgPraiseShuffle');
  if (shChk) shChk.checked = p.shuffle;
  const anChk = document.getElementById('cfgPraiseAutoNext');
  if (anChk) anChk.checked = p.autoNext;
  setVal('cfgPraiseFade', String(p.fadeSec));
  setVal('cfgPraiseSort', p.sort);
  setVal('cfgPptxDisplayMode', p.pptxDisplayMode);

  const on = 'px-2.5 py-1.5 rounded-lg bg-alba-accent text-alba-accent-ink text-[11px] font-semibold transition';
  const off =
    'px-2.5 py-1.5 rounded-lg bg-alba-inset hover:bg-alba-hover  text-alba-ink  text-[11px] font-semibold transition';
  const sh = document.getElementById('btnPraiseShuffle');
  const rp = document.getElementById('btnPraiseRepeat');
  if (sh) sh.className = p.shuffle ? on : off;
  if (rp) {
    rp.className = p.repeat !== 'off' ? on : off;
    rp.textContent = `Repetir: ${{ off: 'No', all: 'Todo', one: 'Una' }[p.repeat]}`;
  }
}

function renderPraiseTabs() {
  document.querySelectorAll('.praise-mode-btn').forEach((btn) => {
    const active = btn.dataset.praiseMode === state.praise.activeMode;
    btn.className = `praise-mode-btn flex-1 min-w-0 px-1.5 py-1 rounded-md text-[11px] font-semibold text-center whitespace-nowrap truncate transition ${
      active
        ? 'bg-alba-elevated text-alba-ink shadow-sm'
        : 'text-alba-ink-3 hover:text-alba-ink '
    }`;
  });
  document.getElementById('praiseModeAudio')?.classList.toggle('hidden', state.praise.activeMode !== 'audio');
  document.getElementById('praiseModePptx')?.classList.toggle('hidden', state.praise.activeMode !== 'pptx');
}

function ensurePraiseOrganizationState() {
  const p = state.praise;
  if (!Array.isArray(p.collections)) p.collections = [];
  if (!p.pptxViewFilter) p.pptxViewFilter = 'all';
  if (typeof p.activePptxFolder !== 'string') p.activePptxFolder = '';
  if (typeof p.activePptxCollectionId !== 'string') p.activePptxCollectionId = '';
  if (!p.audioViewFilter) p.audioViewFilter = 'all';
  if (typeof p.activeAudioFolder !== 'string') p.activeAudioFolder = '';
  if (typeof p.activeAudioCollectionId !== 'string') p.activeAudioCollectionId = '';
}

async function createPraiseCollection(kind) {
  ensurePraiseOrganizationState();
  const name = await showAppPrompt({
    title: 'Nueva colección',
    message: kind === 'pptx' ? 'Agrupa tus presentaciones PPTX por tema o culto.' : 'Agrupa pistas de audio en una colección.',
    placeholder: 'Ej. Culto Domingo, Cena del Señor...',
    confirmLabel: 'Crear colección'
  });
  if (!name || !name.trim()) return null;
  const col = {
    id: `col-${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    name: name.trim(),
    kind
  };
  state.praise.collections.push(col);
  saveLocal(state);
  renderPraise();
  showToast(`Colección "${col.name}" creada`, 'success');
  return col;
}

function openAssignCollectionMenu(anchor, item, kind, onPersist) {
  ensurePraiseOrganizationState();
  const cols = state.praise.collections.filter((c) => c.kind === kind);
  const current = Array.isArray(item.collections) ? item.collections : [];
  const entries = cols.map((c) => {
    const has = current.includes(c.id);
    return {
      label: c.name,
      icon: has ? ICON_CHECK : ICON_COLLECTION,
      run: () => {
        const set = new Set(Array.isArray(item.collections) ? item.collections : []);
        if (set.has(c.id)) set.delete(c.id);
        else set.add(c.id);
        item.collections = Array.from(set);
        onPersist();
        renderPraise();
      }
    };
  });
  if (entries.length) entries.push({ divider: true });
  entries.push({
    label: 'Nueva colección...',
    icon: ICON_PLUS,
    run: async () => {
      const col = await createPraiseCollection(kind);
      if (col) {
        const set = new Set(Array.isArray(item.collections) ? item.collections : []);
        set.add(col.id);
        item.collections = Array.from(set);
        onPersist();
        renderPraise();
      }
    }
  });
  openFloatingMenu(anchor, entries);
}

function renderHierarchySubViewBar(kind) {
  ensurePraiseOrganizationState();
  const p = state.praise;
  const isPptx = kind === 'pptx';
  const modeKey = isPptx ? 'pptxViewFilter' : 'audioViewFilter';
  const folderKey = isPptx ? 'activePptxFolder' : 'activeAudioFolder';
  const colKey = isPptx ? 'activePptxCollectionId' : 'activeAudioCollectionId';
  const barId = isPptx ? 'pptxSubViewBar' : 'audioSubViewBar';
  const crumbId = isPptx ? 'pptxHierarchyBreadcrumb' : 'audioHierarchyBreadcrumb';

  const bar = document.getElementById(barId);
  if (bar) {
    bar.querySelectorAll('[data-subview]').forEach((btn) => {
      const active = p[modeKey] === btn.dataset.subview;
      btn.className = `px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
        active
          ? 'bg-alba-elevated text-alba-ink shadow-sm'
          : 'text-alba-ink-3 hover:text-alba-ink'
      }`;
    });
  }

  const crumb = document.getElementById(crumbId);
  if (!crumb) return;
  const viewMode = p[modeKey];
  if (viewMode === 'folders') {
    const activeFolder = p[folderKey] || '';
    const parts = activeFolder ? activeFolder.split('/').filter(Boolean) : [];
    crumb.classList.remove('hidden');
    crumb.innerHTML = '';
    const rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.className = 'text-[10px] font-semibold text-alba-ink  hover:underline inline-flex items-center gap-1';
    rootBtn.innerHTML = `${ICON_FOLDER}<span>Raíz</span>`;
    rootBtn.addEventListener('click', () => {
      p[folderKey] = '';
      saveLocal(state);
      renderPraise();
    });
    crumb.appendChild(rootBtn);

    let acc = '';
    parts.forEach((seg) => {
      acc = acc ? `${acc}/${seg}` : seg;
      const targetPath = acc;
      const sep = document.createElement('span');
      sep.className = 'text-[10px] opacity-50';
      sep.textContent = '/';
      crumb.appendChild(sep);

      const segBtn = document.createElement('button');
      segBtn.type = 'button';
      segBtn.className = 'text-[10px] font-semibold text-alba-ink  hover:underline truncate max-w-[110px]';
      segBtn.textContent = seg;
      segBtn.addEventListener('click', () => {
        p[folderKey] = targetPath;
        saveLocal(state);
        renderPraise();
      });
      crumb.appendChild(segBtn);
    });
  } else if (viewMode === 'collections' && p[colKey]) {
    const col = p.collections.find((c) => c.id === p[colKey]);
    crumb.classList.remove('hidden');
    crumb.innerHTML = '';
    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'text-[10px] font-semibold text-alba-ink  hover:underline inline-flex items-center gap-1';
    backBtn.innerHTML = `${ICON_COLLECTION}<span>Colecciones</span>`;
    backBtn.addEventListener('click', () => {
      p[colKey] = '';
      saveLocal(state);
      renderPraise();
    });
    crumb.appendChild(backBtn);

    if (col) {
      const sep = document.createElement('span');
      sep.className = 'text-[10px] opacity-50';
      sep.textContent = '/';
      crumb.appendChild(sep);
      const lbl = document.createElement('span');
      lbl.className = 'text-[10px] font-bold text-alba-ink  truncate';
      lbl.textContent = col.name;
      crumb.appendChild(lbl);
    }
  } else {
    crumb.classList.add('hidden');
    crumb.innerHTML = '';
  }
}

function getFolderEntriesAtPath(items, activeFolder) {
  const prefix = activeFolder ? `${activeFolder}/` : '';
  const childFolderCounts = new Map();
  const directItems = [];

  items.forEach((it) => {
    const fp = String(it.folderPath || '').replace(/^\/+|\/+$/g, '');
    if (fp === activeFolder) {
      directItems.push(it);
      return;
    }
    if (activeFolder === '' && fp) {
      const top = fp.split('/')[0];
      childFolderCounts.set(top, (childFolderCounts.get(top) || 0) + 1);
      return;
    }
    if (activeFolder && fp.startsWith(prefix)) {
      const rest = fp.slice(prefix.length);
      const nextSeg = rest.split('/')[0];
      const fullNext = `${activeFolder}/${nextSeg}`;
      childFolderCounts.set(fullNext, (childFolderCounts.get(fullNext) || 0) + 1);
    }
  });

  const folders = Array.from(childFolderCounts.entries())
    .sort((a, b) => a[0].localeCompare(b[0], 'es'))
    .map(([fullPath, count]) => ({
      fullPath,
      name: fullPath.split('/').pop(),
      count
    }));

  return { folders, directItems };
}

function appendFolderCards(container, folders, onOpenFolder) {
  folders.forEach((fld) => {
    const el = document.createElement('div');
    el.className =
      'rounded-xl px-2.5 py-2 border border-alba-border-strong  bg-alba-elevated  hover:border-alba-border-strong cursor-pointer transition flex items-center justify-between gap-2';
    el.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="p-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 shrink-0">${ICON_FOLDER}</span>
        <span class="text-xs font-bold truncate">${escapeHtml(fld.name)}</span>
      </div>
      <span class="px-1.5 py-0.5 rounded bg-alba-inset text-[10px] font-mono font-semibold shrink-0">${fld.count}</span>
    `;
    el.addEventListener('click', () => onOpenFolder(fld.fullPath));
    container.appendChild(el);
  });
}

function appendCollectionCards(container, kind, items, onOpenCollection) {
  const cols = state.praise.collections.filter((c) => c.kind === kind);
  if (!cols.length) {
    const empty = document.createElement('div');
    empty.className = 'text-center py-6 space-y-2';
    empty.innerHTML = `
      <p class="text-xs text-alba-ink-3">Sin colecciones creadas aún.</p>
      <button type="button" data-quick-new-col class="px-3 py-1.5 rounded-xl bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[11px] font-semibold transition inline-flex items-center gap-1">
        ${ICON_PLUS}<span>Crear primera colección</span>
      </button>
    `;
    empty.querySelector('[data-quick-new-col]')?.addEventListener('click', () => createPraiseCollection(kind));
    container.appendChild(empty);
    return;
  }

  cols.forEach((col) => {
    const count = items.filter((it) => Array.isArray(it.collections) && it.collections.includes(col.id)).length;
    const card = document.createElement('div');
    card.className =
      'rounded-xl px-2.5 py-2 border border-alba-border-strong  bg-alba-elevated  hover:border-alba-border-strong cursor-pointer transition flex items-center justify-between gap-2';
    card.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <span class="p-1.5 rounded-lg bg-alba-inset text-alba-ink  shrink-0">${ICON_COLLECTION}</span>
        <div class="min-w-0">
          <p class="text-xs font-bold truncate">${escapeHtml(col.name)}</p>
          <p class="text-[10px] opacity-65">${count} elemento(s)</p>
        </div>
      </div>
      <button type="button" data-col-menu class="p-1 rounded-lg hover:bg-alba-hover  text-alba-ink-3">${ICON_DOTS}</button>
    `;
    card.addEventListener('click', () => onOpenCollection(col.id));
    const openColMenu = (anchor) => {
      openFloatingMenu(anchor, [
        {
          label: 'Abrir',
          icon: ICON_BOOK,
          run: () => onOpenCollection(col.id)
        },
        {
          label: 'Renombrar',
          icon: ICON_EDIT,
          run: async () => {
            const next = await showAppPrompt({
              title: 'Renombrar colección',
              defaultValue: col.name,
              confirmLabel: 'Guardar'
            });
            if (!next || !next.trim()) return;
            col.name = next.trim();
            saveLocal(state);
            renderPraise();
          }
        },
        { divider: true },
        {
          label: 'Eliminar',
          icon: ICON_TRASH,
          danger: true,
          run: async () => {
            const ok = await showAppConfirm({
              title: 'Eliminar colección',
              message: `¿Eliminar la colección "${col.name}"? Los archivos permanecerán en tu biblioteca.`,
              confirmLabel: 'Eliminar',
              danger: true
            });
            if (!ok) return;
            state.praise.collections = state.praise.collections.filter((c) => c.id !== col.id);
            state.praise.pptxSongs.forEach((s) => {
              if (Array.isArray(s.collections)) s.collections = s.collections.filter((id) => id !== col.id);
            });
            state.praise.tracks.forEach((t) => {
              if (Array.isArray(t.collections)) t.collections = t.collections.filter((id) => id !== col.id);
            });
            if (state.praise.activePptxCollectionId === col.id) state.praise.activePptxCollectionId = '';
            if (state.praise.activeAudioCollectionId === col.id) state.praise.activeAudioCollectionId = '';
            saveLocal(state);
            renderPraise();
          }
        }
      ]);
    };
    card.querySelector('[data-col-menu]').addEventListener('click', (e) => {
      e.stopPropagation();
      openColMenu(e.currentTarget);
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openColMenu(e);
    });
    container.appendChild(card);
  });
}

function renderPptxArea() {
  const p = state.praise;
  const libraryView = document.getElementById('pptxLibraryView');
  const slidesView = document.getElementById('pptxSlidesView');
  if (!libraryView || !slidesView) return;

  const selectedSong = p.pptxSongs.find((s) => s.id === p.selectedPptxId) || null;
  if (!selectedSong) p.selectedPptxId = null;

  libraryView.classList.toggle('hidden', Boolean(selectedSong));
  slidesView.classList.toggle('hidden', !selectedSong);

  document.querySelectorAll('.pptx-display-btn').forEach((btn) => {
    const active = btn.dataset.pptxDisplay === p.pptxDisplayMode;
    btn.className = `pptx-display-btn px-2 py-0.5 rounded-md text-[10px] font-semibold transition ${
      active
        ? 'bg-alba-elevated text-alba-ink shadow-sm'
        : 'text-alba-ink-3'
    }`;
  });

  if (!selectedSong) {
    renderHierarchySubViewBar('pptx');
    const colActionsRow = document.getElementById('pptxCollectionActionsRow');
    const inActiveCollection = Boolean(!normalize(state.pptxFilter) && p.pptxViewFilter === 'collections' && p.activePptxCollectionId);
    if (colActionsRow) {
      colActionsRow.classList.toggle('hidden', !inActiveCollection);
    }

    const listBox = document.getElementById('pptxListContainer');
    if (!listBox) return;
    listBox.innerHTML = '';

    const q = normalize(state.pptxFilter);
    let filtered = p.pptxSongs.filter((song) => {
      if (!q) return true;
      if (normalize(song.title).includes(q)) return true;
      return song.slides.some((sl) => normalize(sl.text).includes(q));
    });

    let activeColObj = null;
    if (!q && p.pptxViewFilter === 'collections') {
      if (!p.activePptxCollectionId) {
        appendCollectionCards(listBox, 'pptx', p.pptxSongs, (colId) => {
          p.activePptxCollectionId = colId;
          saveLocal(state);
          renderPraise();
        });
        return;
      }
      activeColObj = p.collections.find((c) => c.id === p.activePptxCollectionId) || null;
      filtered = filtered.filter((s) => Array.isArray(s.collections) && s.collections.includes(p.activePptxCollectionId));
      if (activeColObj && Array.isArray(activeColObj.itemIds) && activeColObj.itemIds.length > 0) {
        const rank = new Map(activeColObj.itemIds.map((id, idx) => [id, idx]));
        filtered.sort((a, b) => (rank.has(a.id) ? rank.get(a.id) : 99999) - (rank.has(b.id) ? rank.get(b.id) : 99999));
      }
    } else if (!q && p.pptxViewFilter === 'folders') {
      const { folders, directItems } = getFolderEntriesAtPath(filtered, p.activePptxFolder || '');
      appendFolderCards(listBox, folders, (fullPath) => {
        p.activePptxFolder = fullPath;
        saveLocal(state);
        renderPraise();
      });
      filtered = directItems;
      if (!folders.length && !filtered.length) {
        const empty = document.createElement('p');
        empty.className = 'text-xs text-alba-ink-3 text-center py-8';
        empty.textContent = p.activePptxFolder ? 'Carpeta vacía.' : 'Importa carpetas o asigna presentaciones a una carpeta.';
        listBox.appendChild(empty);
        return;
      }
    }

    if (!filtered.length && (p.pptxViewFilter !== 'folders' || q)) {
      if (pptxLoadError && !p.pptxSongs.length) {
        listBox.innerHTML = `<p class="text-xs text-red-700 dark:text-red-300 text-center py-6 break-words">Error al cargar biblioteca PPTX: ${escapeHtml(pptxLoadError)}</p>`;
      } else {
        listBox.innerHTML = `<p class="text-xs text-alba-ink-3 text-center py-8">${
          p.pptxSongs.length
            ? 'Sin resultados para este filtro.'
            : 'Arrastra archivos .pptx aquí o usa Agregar PPTX / Carpeta.'
        }</p>`;
      }
      return;
    }

    filtered.forEach((song, songIdx) => {
      const firstLine = (song.slides.find((sl) => sl.text)?.text || '').split('\n')[0] || 'Diapositivas gráficas';
      const isCurrentSong = state.activeNavSource === 'pptx' && p.selectedPptxId === song.id;
      const needsUpgrade = Boolean(song.needsReimport) || (song.parserVersion || 1) < 2;
      const folderBadge = song.folderPath
        ? `<span class="px-1.5 py-0.5 rounded bg-alba-inset  text-[9px] font-medium inline-flex items-center gap-1 max-w-[100px]" title="${escapeHtml(song.folderPath)}">${ICON_FOLDER}<span class="truncate">${escapeHtml(song.folderPath.split('/').pop())}</span></span>`
        : '';
      const colReorderBtns = activeColObj
        ? `<button type="button" data-col-mv="-1" ${songIdx === 0 ? 'disabled' : ''} title="Subir en colección" aria-label="Subir en colección" class="p-1 rounded hover:bg-alba-hover  disabled:opacity-30 text-alba-ink ">${ICON_ARROW_UP}</button>
           <button type="button" data-col-mv="1" ${songIdx === filtered.length - 1 ? 'disabled' : ''} title="Bajar en colección" aria-label="Bajar en colección" class="p-1 rounded hover:bg-alba-hover  disabled:opacity-30 text-alba-ink ">${ICON_ARROW_DOWN}</button>`
        : '';
      const card = document.createElement('div');
      card.className = `rounded-xl p-2.5 border cursor-pointer transition flex items-center justify-between gap-2 ${
        isCurrentSong
          ? 'bg-alba-accent-soft border-alba-accent'
          : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
      }`;
      card.innerHTML = `
        <div class="min-w-0 flex-1">
          <div class="flex items-center flex-wrap gap-1.5">
            <p class="text-xs font-bold truncate max-w-full">${escapeHtml(song.title)}</p>
            <span class="px-1.5 py-0.5 rounded bg-alba-inset text-[10px] font-mono font-semibold shrink-0">${song.slideCount} diap.</span>
            ${folderBadge}
            ${needsUpgrade ? '<span class="px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[9px] font-bold shrink-0">Actualizar .pptx</span>' : ''}
          </div>
          <p class="text-[11px] opacity-70 truncate mt-0.5">${escapeHtml(firstLine)}</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          ${colReorderBtns}
          <button type="button" data-send-study title="Enviar todo al Estudio" class="px-2 py-1 rounded-lg bg-alba-inset hover:bg-alba-hover text-[10px] font-semibold">+ Estudio</button>
          <button type="button" data-menu class="p-1 rounded-lg hover:bg-alba-hover  text-alba-ink-3">${ICON_DOTS}</button>
        </div>
      `;
      card.addEventListener('click', () => {
        p.selectedPptxId = song.id;
        renderPraise();
      });
      card.querySelector('[data-col-mv="-1"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        moveCollectionSong(activeColObj.id, song.id, -1);
      });
      card.querySelector('[data-col-mv="1"]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        moveCollectionSong(activeColObj.id, song.id, 1);
      });
      card.querySelector('[data-send-study]').addEventListener('click', (e) => {
        e.stopPropagation();
        sendPptxSongToSermon(song);
      });
      const openSongMenu = (anchorBtn) => {
        openFloatingMenu(anchorBtn, [
          {
            label: 'Abrir',
            icon: ICON_BOOK,
            run: () => {
              p.selectedPptxId = song.id;
              renderPraise();
            }
          },
          {
            label: 'Presentar',
            icon: ICON_PLAY,
            run: () => projectPptxSlide(song, 0)
          },
          {
            label: 'Estudio',
            icon: ICON_PLUS,
            run: () => sendPptxSongToSermon(song)
          },
          {
            label: 'A colección',
            icon: ICON_COLLECTION,
            run: () => openAssignCollectionMenu(anchorBtn, song, 'pptx', () => idbPut('pptxSongs', song.id, song).catch(() => {}))
          },
          {
            label: 'Carpeta',
            icon: ICON_FOLDER,
            run: async () => {
              const nextFolder = await showAppPrompt({
                title: 'Carpeta de la presentación',
                message: 'Usa "/" para subcarpetas (ej. Domingo/Júbilo). Déjalo vacío para mover a raíz.',
                defaultValue: song.folderPath || '',
                placeholder: 'Ej. Adoración/Domingo',
                confirmLabel: 'Mover'
              });
              if (nextFolder === null) return;
              song.folderPath = nextFolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
              idbPut('pptxSongs', song.id, song).catch(() => {});
              renderPraise();
            }
          },
          {
            label: 'Renombrar',
            icon: ICON_EDIT,
            run: async () => {
              const nextTitle = await showAppPrompt({
                title: 'Renombrar presentación',
                defaultValue: song.title,
                confirmLabel: 'Guardar'
              });
              if (!nextTitle || !nextTitle.trim()) return;
              song.title = nextTitle.trim();
              idbPut('pptxSongs', song.id, song).catch(() => {});
              renderPraise();
            }
          },
          { divider: true },
          {
            label: 'Eliminar',
            icon: ICON_TRASH,
            danger: true,
            run: () => deletePptxSong(song.id)
          }
        ]);
      };
      card.querySelector('[data-menu]').addEventListener('click', (e) => {
        e.stopPropagation();
        openSongMenu(e.currentTarget);
      });
      card.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openSongMenu(e);
      });
      listBox.appendChild(card);
    });
    return;
  }

  // Vista detalle de diapositivas de un canto (Grid visual sin volcar texto + contador)
  const titleEl = document.getElementById('pptxSelectedTitle');
  if (titleEl) titleEl.textContent = selectedSong.title;
  const counterEl = document.getElementById('pptxSlidesCounter');
  if (counterEl) {
    const activeNum = p.activePptxSlideIndex >= 0 ? p.activePptxSlideIndex + 1 : 0;
    counterEl.textContent = `${activeNum} / ${selectedSong.slides.length}`;
  }

  const slidesContainer = document.getElementById('pptxSlidesContainer');
  if (!slidesContainer) return;
  slidesContainer.innerHTML = '';

  if (selectedSong.needsReimport || (selectedSong.parserVersion || 1) < 2) {
    const notice = document.createElement('div');
    notice.id = 'pptxUpgradeNotice';
    notice.className =
      'col-span-full rounded-xl p-2.5 border border-amber-400/70 dark:border-amber-600 bg-amber-100/70 dark:bg-amber-900/30 flex flex-wrap items-center justify-between gap-2';
    notice.innerHTML = `
      <p class="text-[11px] text-amber-950 dark:text-amber-100 leading-snug flex-1">
        Esta presentación se importó con una versión anterior (sin partituras ni formato completo). Vuelve a cargar el archivo .pptx para ver todas las imágenes y el diseño original.
      </p>
      <button type="button" id="btnReimportLegacyPptx" class="px-2.5 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-[11px] font-semibold shrink-0 transition">
        Reimportar .pptx
      </button>
    `;
    notice.querySelector('#btnReimportLegacyPptx')?.addEventListener('click', () => {
      document.getElementById('pptxFileInput')?.click();
    });
    slidesContainer.appendChild(notice);
  }

  selectedSong.slides.forEach((sl, idx) => {
    const isActive =
      !state.stage.isTimerProjected &&
      state.activeNavSource === 'pptx' &&
      p.selectedPptxId === selectedSong.id &&
      p.activePptxSlideIndex === idx;

    const card = document.createElement('div');
    card.dataset.pptxSlideIdx = String(idx);
    card.className = `rounded-xl p-1.5 border cursor-pointer transition space-y-1.5 ${
      isActive
        ? 'bg-alba-accent-soft border-alba-accent  ring-2 ring-alba-accent shadow-sm'
        : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
    }`;

    const mediaId = sl.imageMediaId || sl.bgMediaId || sl.elements?.find((el) => el?.mediaId)?.mediaId;
    const bgStyle = sl.bgGradient || sl.bgColor || 'linear-gradient(135deg, #3B281B 0%, #170E09 100%)';

    card.innerHTML = `
      <div class="relative aspect-video w-full rounded-lg overflow-hidden border border-alba-border-strong  flex items-center justify-center" style="background:${escapeHtml(bgStyle)}">
        ${mediaId ? '<img data-thumb class="w-full h-full object-contain hidden" alt="" />' : ''}
        <div data-visual-placeholder class="${mediaId ? '' : 'flex'} w-full h-full flex-col items-center justify-center gap-1.5 px-3 pointer-events-none">
          <span class="w-3/4 h-1.5 rounded-full bg-white/30"></span>
          <span class="w-1/2 h-1.5 rounded-full bg-white/20"></span>
        </div>
        <span class="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-mono font-bold">${idx + 1}</span>
        ${isActive ? '<span class="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold">EN VIVO</span>' : ''}
        <button type="button" data-add-slide title="Agregar al Estudio" aria-label="Agregar al Estudio" class="absolute bottom-1 right-1 p-1 rounded-md bg-black/60 hover:bg-black/80 text-white transition">${ICON_PLUS}</button>
      </div>
    `;

    if (mediaId) {
      const imgEl = card.querySelector('[data-thumb]');
      const placeholderEl = card.querySelector('[data-visual-placeholder]');
      getThumbUrl(mediaId).then((url) => {
        if (url && imgEl) {
          imgEl.src = url;
          imgEl.classList.remove('hidden');
          if (placeholderEl) placeholderEl.classList.add('hidden');
        }
      });
    }

    card.addEventListener('click', () => projectPptxSlide(selectedSong, idx));
    card.querySelector('[data-add-slide]').addEventListener('click', (e) => {
      e.stopPropagation();
      sendPptxSlideToSermon(selectedSong, idx);
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openFloatingMenu(e, [
        { label: 'Presentar diapositiva', icon: ICON_PLAY, run: () => projectPptxSlide(selectedSong, idx) },
        { label: 'Estudio', icon: ICON_PLUS, run: () => sendPptxSlideToSermon(selectedSong, idx) }
      ]);
    });
    slidesContainer.appendChild(card);
  });

  if (p.activePptxSlideIndex >= 0) {
    const activeCard = slidesContainer.querySelector(`[data-pptx-slide-idx="${p.activePptxSlideIndex}"]`);
    if (activeCard && typeof activeCard.scrollIntoView === 'function') {
      activeCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

export function updateAudioPlayStateUI() {
  const p = state.praise;
  const cur = p.tracks.find((t) => t.id === p.currentId);
  const playing = Boolean(cur) && !praiseAudio.paused;
  const titleEl = document.getElementById('praiseNowTitle');
  const subEl = document.getElementById('praiseNowSub');
  const playBtn = document.getElementById('btnPraisePlay');
  const railDot = document.getElementById('praiseRailDot');
  if (titleEl) titleEl.textContent = cur ? cur.name : 'Sin reproducción';
  if (subEl) subEl.textContent = cur ? (playing ? 'Reproduciendo' : 'En pausa') : 'Elige una alabanza de la biblioteca';
  if (playBtn) playBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  if (railDot) railDot.classList.toggle('hidden', !playing);
  const miniBar = document.getElementById('pptxAudioMiniBar');
  const miniTitle = document.getElementById('pptxAudioMiniTitle');
  const miniPlayBtn = document.getElementById('btnPptxAudioMiniPlay');
  if (miniBar && miniTitle && miniPlayBtn) {
    miniBar.classList.toggle('hidden', !cur);
    if (cur) {
      miniTitle.textContent = `${playing ? 'Sonando: ' : 'Pausado: '}${cur.name}`;
      miniPlayBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    }
  }
}
export function renderPraise() {
  const p = state.praise;
  renderPraiseTabs();

  const totalCount = p.activeMode === 'pptx' ? p.pptxSongs.length : p.tracks.length;
  const pc = document.getElementById('praiseCount');
  if (pc) pc.textContent = String(totalCount);

  const audioTabCount = document.getElementById('praiseAudioTabCount');
  if (audioTabCount) audioTabCount.textContent = String(p.tracks.length);
  const pptxTabCount = document.getElementById('praisePptxTabCount');
  if (pptxTabCount) pptxTabCount.textContent = String(p.pptxSongs.length);

  const cfgAudioCount = document.getElementById('cfgPraiseCount');
  if (cfgAudioCount) cfgAudioCount.textContent = String(p.tracks.length);
  const cfgPptxCount = document.getElementById('cfgPptxCount');
  if (cfgPptxCount) cfgPptxCount.textContent = String(p.pptxSongs.length);

  const cur = p.tracks.find((t) => t.id === p.currentId);
  const playing = Boolean(cur) && !praiseAudio.paused;

  const titleEl = document.getElementById('praiseNowTitle');
  const subEl = document.getElementById('praiseNowSub');
  const playBtn = document.getElementById('btnPraisePlay');
  const railDot = document.getElementById('praiseRailDot');

  if (titleEl) titleEl.textContent = cur ? cur.name : 'Sin reproducción';
  if (subEl) subEl.textContent = cur ? (playing ? 'Reproduciendo' : 'En pausa') : 'Elige una alabanza de la biblioteca';
  if (playBtn) playBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
  if (railDot) railDot.classList.toggle('hidden', !playing);

  // Mini barra de audio dentro de modo PPTX cuando hay pista activa
  const miniBar = document.getElementById('pptxAudioMiniBar');
  const miniTitle = document.getElementById('pptxAudioMiniTitle');
  const miniPlayBtn = document.getElementById('btnPptxAudioMiniPlay');
  if (miniBar && miniTitle && miniPlayBtn) {
    miniBar.classList.toggle('hidden', !cur);
    if (cur) {
      miniTitle.textContent = `${playing ? 'Sonando: ' : 'Pausado: '}${cur.name}`;
      miniPlayBtn.innerHTML = playing ? ICON_PAUSE : ICON_PLAY;
    }
  }

  syncPraiseSettingsUI();

  // Lista de audio (con carpetas y colecciones)
  renderHierarchySubViewBar('audio');
  const box = document.getElementById('praiseListContainer');
  if (box) {
    box.innerHTML = '';
    const q = normalize(state.praiseFilter);
    let list = getSortedTracks().filter((t) => !q || normalize(t.name).includes(q));

    let renderedFolders = false;
    if (!q && p.audioViewFilter === 'collections') {
      if (!p.activeAudioCollectionId) {
        appendCollectionCards(box, 'audio', p.tracks, (colId) => {
          p.activeAudioCollectionId = colId;
          saveLocal(state);
          renderPraise();
        });
        list = null;
      } else {
        list = list.filter((t) => Array.isArray(t.collections) && t.collections.includes(p.activeAudioCollectionId));
      }
    } else if (!q && p.audioViewFilter === 'folders') {
      const { folders, directItems } = getFolderEntriesAtPath(list, p.activeAudioFolder || '');
      appendFolderCards(box, folders, (fullPath) => {
        p.activeAudioFolder = fullPath;
        saveLocal(state);
        renderPraise();
      });
      renderedFolders = folders.length > 0;
      list = directItems;
    }

    if (list !== null) {
      if (!list.length && !renderedFolders) {
        box.innerHTML = `<p class="text-xs text-alba-ink-3 text-center py-8">${
          p.tracks.length ? 'Sin resultados.' : 'La biblioteca está vacía. Usa Agregar para cargar tus alabanzas.'
        }</p>`;
      }
      list.forEach((t, i) => {
        const active = t.id === p.currentId;
        const folderMeta = t.folderPath ? ` · ${escapeHtml(t.folderPath.split('/').pop())}` : '';
        const row = document.createElement('div');
        row.className = `flex items-center gap-2 rounded-xl px-2.5 py-2 border cursor-pointer transition ${
          active
            ? 'bg-alba-accent-soft border-alba-accent '
            : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
        }`;
        row.innerHTML = `
          <span class="w-5 text-[11px] font-mono opacity-60 shrink-0">${i + 1}</span>
          <div class="flex-1 min-w-0">
            <p class="text-xs font-semibold truncate">${escapeHtml(t.name)}</p>
            <p class="text-[10px] opacity-60 truncate">${fmtTime(t.duration)}${active && playing ? ' · Reproduciendo' : ''}${folderMeta}</p>
          </div>
          <button type="button" data-menu class="p-1.5 rounded-lg hover:bg-alba-hover  text-alba-ink-3" aria-label="Más acciones">${ICON_DOTS}</button>
        `;
        row.addEventListener('click', () => playTrack(t.id));
        const openTrackMenu = (anchorBtn) => {
          openFloatingMenu(anchorBtn, [
            { label: 'Reproducir', icon: ICON_PLAY, run: () => playTrack(t.id) },
            {
              label: 'Siguiente en cola',
              icon: ICON_QUEUE_NEXT,
              run: () => {
                p.queueNext.push(t.id);
                showToast(`A continuación: ${t.name}`, 'success');
              }
            },
            {
              label: 'A colección',
              icon: ICON_COLLECTION,
              run: () => openAssignCollectionMenu(anchorBtn, t, 'audio', () => saveLocal(state))
            },
            {
              label: 'Carpeta',
              icon: ICON_FOLDER,
              run: async () => {
                const nextFolder = await showAppPrompt({
                  title: 'Carpeta del audio',
                  message: 'Usa "/" para subcarpetas (ej. Adoración/Domingo). Déjalo vacío para mover a raíz.',
                  defaultValue: t.folderPath || '',
                  placeholder: 'Ej. Adoración',
                  confirmLabel: 'Mover'
                });
                if (nextFolder === null) return;
                t.folderPath = nextFolder.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
                saveLocal(state);
                renderPraise();
              }
            },
            {
              label: 'Renombrar',
              icon: ICON_EDIT,
              run: async () => {
                const nextName = await showAppPrompt({
                  title: 'Renombrar pista',
                  defaultValue: t.name,
                  confirmLabel: 'Guardar'
                });
                if (!nextName || !nextName.trim()) return;
                t.name = nextName.trim();
                saveLocal(state);
                renderPraise();
              }
            },
            { divider: true },
            { label: 'Quitar', icon: ICON_TRASH, danger: true, run: () => removeTrack(t.id) }
          ]);
        };
        row.querySelector('[data-menu]').addEventListener('click', (e) => {
          e.stopPropagation();
          openTrackMenu(e.currentTarget);
        });
        row.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openTrackMenu(e);
        });
        box.appendChild(row);
      });
    }
  }

  // Administrador en Configuración > Alabanzas
  const mg = document.getElementById('cfgPraiseList');
  if (mg) {
    mg.innerHTML = p.tracks.length
      ? ''
      : '<p class="text-xs text-alba-ink-3 text-center py-4">Aún no hay audios en la biblioteca.</p>';
    p.tracks.forEach((t) => {
      const row = document.createElement('div');
      row.className =
        'p-2.5 rounded-xl bg-alba-elevated border border-alba-border flex items-center gap-2';
      row.innerHTML = `
        <input type="text" value="${escapeHtml(t.name)}" class="flex-1 min-w-0 bg-alba-elevated  border border-alba-border-strong  rounded-lg px-2 py-1 text-xs" aria-label="Nombre de la alabanza" />
        <span class="text-[10px] font-mono opacity-70 shrink-0">${fmtTime(t.duration)} · ${fmtSize(t.size || 0)}</span>
        <button type="button" data-del class="px-2.5 py-1 rounded-lg bg-alba-danger-soft text-alba-danger text-[11px] font-semibold hover:bg-red-200 shrink-0">Quitar</button>
      `;
      row.querySelector('input').addEventListener('change', (e) => {
        t.name = e.target.value.trim() || t.name;
        saveLocal(state);
        renderPraise();
      });
      row.querySelector('[data-del]').addEventListener('click', () => removeTrack(t.id));
      mg.appendChild(row);
    });
  }

  renderPptxArea();
}

export function bindPraiseEvents() {
  setAudioEngineCallbacks({
    onRender: renderPraise,
    onProgress: updatePraiseProgress
  });

  if (!audioEventsBound) {
    audioEventsBound = true;
    praiseAudio.addEventListener('timeupdate', updatePraiseProgress);
    praiseAudio.addEventListener('loadedmetadata', updatePraiseProgress);
    praiseAudio.addEventListener('play', updateAudioPlayStateUI);
    praiseAudio.addEventListener('pause', updateAudioPlayStateUI);
    praiseAudio.addEventListener('ended', onPraiseEnded);
  }

  const $ = (id) => document.getElementById(id);

  // Cambio Audio / PPTX
  document.querySelectorAll('.praise-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.praise.activeMode = btn.dataset.praiseMode;
      saveLocal(state);
      renderPraise();
    });
  });

  $('btnPraisePlay')?.addEventListener('click', togglePraisePlay);
  $('btnPptxAudioMiniPlay')?.addEventListener('click', togglePraisePlay);
  $('btnPraisePrev')?.addEventListener('click', prevPraise);
  $('btnPraiseNext')?.addEventListener('click', nextPraise);
  $('btnPraiseStop')?.addEventListener('click', stopPraise);
  $('btnPraiseSettings')?.addEventListener('click', () => {
    if (openSettingsCallback) openSettingsCallback('praise');
  });

  $('praiseSeek')?.addEventListener('input', (e) => {
    praiseSeeking = true;
    const d = praiseAudio.duration;
    if (isFinite(d) && $('praiseTimeCur')) {
      $('praiseTimeCur').textContent = fmtTime((d * Number(e.target.value)) / 1000);
    }
  });
  $('praiseSeek')?.addEventListener('change', (e) => {
    const d = praiseAudio.duration;
    if (isFinite(d)) praiseAudio.currentTime = (d * Number(e.target.value)) / 1000;
    praiseSeeking = false;
  });

  $('praiseVolume')?.addEventListener('input', (e) => {
    setPraiseVolume(Number(e.target.value) / 100);
    syncPraiseSettingsUI();
  });
  $('cfgPraiseVolume')?.addEventListener('input', (e) => {
    setPraiseVolume(Number(e.target.value) / 100);
    syncPraiseSettingsUI();
  });

  const setP = (k, v) => {
    state.praise[k] = v;
    saveLocal(state);
    renderPraise();
  };

  $('btnPraiseShuffle')?.addEventListener('click', () => setP('shuffle', !state.praise.shuffle));
  $('btnPraiseRepeat')?.addEventListener('click', () =>
    setP('repeat', { off: 'all', all: 'one', one: 'off' }[state.praise.repeat])
  );
  $('cfgPraiseShuffle')?.addEventListener('change', (e) => setP('shuffle', e.target.checked));
  $('cfgPraiseRepeat')?.addEventListener('change', (e) => setP('repeat', e.target.value));
  $('cfgPraiseAutoNext')?.addEventListener('change', (e) => setP('autoNext', e.target.checked));
  $('cfgPraiseSort')?.addEventListener('change', (e) => setP('sort', e.target.value));
  $('cfgPraiseFade')?.addEventListener('change', (e) => {
    setP('fadeSec', Math.max(0, Math.min(10, Number(e.target.value) || 0)));
  });

  { const ps = debounce((v) => { state.praiseFilter = v; renderPraise(); }, 120); $('praiseSearch')?.addEventListener('input', (e) => ps(e.target.value)); }

  ['praiseFileInput', 'praiseAudioFolderInput', 'cfgPraiseFiles', 'cfgPraiseFolder'].forEach((id) => {
    $(id)?.addEventListener('change', (e) => {
      addAudioFiles(e.target.files);
      e.target.value = '';
    });
  });

  $('audioSubViewBar')?.querySelectorAll('[data-subview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.praise.audioViewFilter = btn.dataset.subview;
      saveLocal(state);
      renderPraise();
    });
  });
  $('btnAudioNewCollection')?.addEventListener('click', () => createPraiseCollection('audio'));

  $('pptxSubViewBar')?.querySelectorAll('[data-subview]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.praise.pptxViewFilter = btn.dataset.subview;
      saveLocal(state);
      renderPraise();
    });
  });
  $('btnPptxNewCollection')?.addEventListener('click', () => createPraiseCollection('pptx'));

  $('btnPraiseClearAll')?.addEventListener('click', async () => {
    if (!state.praise.tracks.length) return;
    const ok = await showAppConfirm({
      title: 'Vaciar biblioteca de audio',
      message: '¿Seguro que quieres quitar todos los audios cargados?',
      confirmLabel: 'Vaciar todo',
      danger: true
    });
    if (!ok) return;
    state.praise.tracks.slice().forEach((t) => removeTrack(t.id));
  });

  // Eventos PPTX
  { const qs = debounce((v) => { state.pptxFilter = v; renderPraise(); }, 120); $('pptxSearch')?.addEventListener('input', (e) => qs(e.target.value)); }

  ['pptxFileInput', 'pptxFolderInput', 'cfgPptxFiles', 'cfgPptxFolder'].forEach((id) => {
    $(id)?.addEventListener('change', (e) => {
      importPptxFiles(e.target.files);
      e.target.value = '';
    });
  });

  ['pptxCollectionFileInput', 'pptxCollectionFolderInput'].forEach((id) => {
    $(id)?.addEventListener('change', (e) => {
      const colId = state.praise.activePptxCollectionId;
      importPptxFiles(e.target.files, { collectionId: colId });
      e.target.value = '';
    });
  });

  $('btnPptxColSortAZ')?.addEventListener('click', () => {
    if (state.praise.activePptxCollectionId) {
      sortCollectionSongs(state.praise.activePptxCollectionId, 'asc');
    }
  });
  $('btnPptxColSortZA')?.addEventListener('click', () => {
    if (state.praise.activePptxCollectionId) {
      sortCollectionSongs(state.praise.activePptxCollectionId, 'desc');
    }
  });
  $('btnPptxAssignFolderToCol')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const colId = state.praise.activePptxCollectionId;
    if (!colId) return;
    const folders = [...new Set(state.praise.pptxSongs.map((s) => s.folderPath).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'es')
    );
    if (!folders.length) {
      showToast('Aún no hay carpetas de PPTX importadas', 'warning');
      return;
    }
    openFloatingMenu(
      e.currentTarget,
      folders.map((fld) => ({
        label: fld,
        icon: ICON_FOLDER,
        run: () => assignFolderToCollection(fld, colId)
      }))
    );
  });

  // Arrastrar y soltar archivos PPTX sobre la zona PPTX
  const dropZone = $('praiseModePptx');
  if (dropZone) {
    dropZone.addEventListener('dragover', (e) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        dropZone.classList.add('ring-2', 'ring-alba-accent');
      }
    });
    dropZone.addEventListener('dragleave', () => {
      dropZone.classList.remove('ring-2', 'ring-alba-accent');
    });
    dropZone.addEventListener('drop', (e) => {
      dropZone.classList.remove('ring-2', 'ring-alba-accent');
      if (e.dataTransfer?.files?.length) {
        e.preventDefault();
        importPptxFiles(e.dataTransfer.files);
      }
    });
  }

  $('btnPptxBackToList')?.addEventListener('click', () => {
    state.praise.selectedPptxId = null;
    renderPraise();
  });

  $('btnPptxSendAllToStudy')?.addEventListener('click', () => {
    const song = state.praise.pptxSongs.find((s) => s.id === state.praise.selectedPptxId);
    if (song) sendPptxSongToSermon(song);
  });

  document.querySelectorAll('.pptx-display-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.praise.pptxDisplayMode = btn.dataset.pptxDisplay;
      saveLocal(state);
      renderPraise();
      renderStage();
    });
  });

  $('cfgPptxDisplayMode')?.addEventListener('change', (e) => {
    state.praise.pptxDisplayMode = e.target.value;
    saveLocal(state);
    renderPraise();
    renderStage();
  });

  $('btnPptxClearAll')?.addEventListener('click', async () => {
    if (!state.praise.pptxSongs.length) return;
    const ok = await showAppConfirm({
      title: 'Vaciar presentaciones PPTX',
      message: '¿Seguro que quieres eliminar todas las presentaciones PowerPoint importadas?',
      confirmLabel: 'Vaciar todo',
      danger: true
    });
    if (!ok) return;
    clearAllPptxSongs();
  });
}
