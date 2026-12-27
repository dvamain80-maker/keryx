import { ICON_ARROW_DOWN, ICON_ARROW_UP, ICON_CLOSE_SECTION, ICON_EDIT, ICON_PLAY, ICON_TRASH } from '../config/constants.js';
import { t } from '../core/i18n.js';
import { state } from '../core/state.js';
import { saveLocal } from '../core/storage.js';
import { closeAnimatedEl, downloadJson, escapeHtml, openAnimatedEl, openFloatingMenu, showToast } from '../core/utils.js';
import { setFocusedSection } from './layout.js';
import { renderStage, stopScreensaver } from './stage.js';
import { updateTimerProjectionButtonUI } from './timer.js';

let onExternalSlideActivated = null;
let onHistoryChangedHook = null;
let onHistoryNavigateHook = null;
let onResolveLiveSlideHook = null;
let editingSlideIndex = -1;
let editingOriginalSnapshot = null;

export function setSermonSlideActivatedHook(fn) {
  onExternalSlideActivated = fn;
}

export function setHistoryChangedHook(fn) {
  onHistoryChangedHook = fn;
}

export function setHistoryNavigateHook(fn) {
  onHistoryNavigateHook = fn;
}

export function setResolveLiveSlideHook(fn) {
  onResolveLiveSlideHook = fn;
}

function resolveLiveSlideForProjection(target, slide) {
  if (target && typeof onResolveLiveSlideHook === 'function') {
    const resolved = onResolveLiveSlideHook(target, slide);
    if (resolved) return resolved;
  }
  return slide;
}

function resolveHistoryVerseTarget(h) {
  if (!h) return null;
  if (h.book && h.chapter && h.verse != null) {
    return { book: String(h.book), chapter: String(h.chapter), verse: Number(h.verse) };
  }
  if (Array.isArray(h.verseItems) && h.verseItems.length > 0) {
    const first = h.verseItems[0];
    if (first?.book && first?.chapter != null && first?.verse != null) {
      return { book: String(first.book), chapter: String(first.chapter), verse: Number(first.verse) };
    }
  }
  if (h.book && h.chapter && Array.isArray(h.verseNums) && h.verseNums.length > 0) {
    return { book: String(h.book), chapter: String(h.chapter), verse: Number(h.verseNums[0]) };
  }
  const ref = String(h.reference || '').trim();
  const match = ref.match(/^(.+?)\s+(\d+):(\d+)/);
  if (match) {
    return { book: match[1].trim(), chapter: match[2], verse: Number(match[3]) };
  }
  return null;
}

export function renderSermonTabs() {
  document.querySelectorAll('.sermon-tab-btn').forEach((btn) => {
    const active = btn.dataset.sermonTab === state.activeSermonTab;
    btn.className = `sermon-tab-btn flex-1 min-w-0 px-1.5 py-1 rounded-md text-[11px] font-semibold text-center whitespace-nowrap truncate transition ${
      active
        ? 'bg-alba-elevated text-alba-ink shadow-sm'
        : 'text-alba-ink-3 hover:text-alba-ink'
    }`;
  });
  document.getElementById('sermonViewSlides')?.classList.toggle('hidden', state.activeSermonTab !== 'slides');
  document.getElementById('sermonViewNotes')?.classList.toggle('hidden', state.activeSermonTab !== 'notes');
  document.getElementById('sermonViewHistory')?.classList.toggle('hidden', state.activeSermonTab !== 'history');
}

export function logHistory(slide) {
  if (!slide || slide.type === 'custom' || slide.type === 'pptx') return;
  const h = state.history;
  if (h[0] && h[0].reference === slide.reference && h[0].text === slide.text) return;
  h.unshift({
    reference: slide.reference,
    text: slide.text,
    type: slide.type,
    versionCode: slide.versionCode || '',
    comparisons: slide.comparisons || null,
    book: slide.book || '',
    chapter: slide.chapter || '',
    verse: slide.verse != null ? Number(slide.verse) : null,
    verseNums: Array.isArray(slide.verseNums) ? [...slide.verseNums] : null,
    verseItems: Array.isArray(slide.verseItems) ? slide.verseItems.map((x) => ({ ...x })) : null,
    at: Date.now()
  });
  if (h.length > 100) h.length = 100;
  saveLocal(state);
  renderHistory();
  if (onHistoryChangedHook) onHistoryChangedHook();
}

export function renderHistory() {
  const countEl = document.getElementById('historyCount');
  if (countEl) countEl.textContent = String(state.history.length);
  const c = document.getElementById('historyContainer');
  if (!c) return;
  c.innerHTML = '';

  if (state.history.length === 0) {
    c.innerHTML = `<p class="text-xs text-alba-ink-3 text-center py-8">${escapeHtml(t('sermon.emptyHistory'))}</p>`;
    return;
  }

  state.history.forEach((h) => {
    const time = new Date(h.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const target = resolveHistoryVerseTarget(h);
    const card = document.createElement('div');
    card.className = 'rounded-xl p-2.5 border bg-alba-elevated border-alba-border hover:border-alba-border-strong cursor-pointer transition';
    if (target) card.title = t('sermon.historyJumpTitle');
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs font-bold truncate">${escapeHtml(h.reference)}</p>
        <span class="text-[10px] font-mono opacity-70 shrink-0">${time}</span>
      </div>
      <p class="text-xs opacity-80 alba-clamp-2 mt-0.5">${escapeHtml(h.text)}</p>
      <div class="flex items-center gap-1.5 pt-1.5">
        <button type="button" data-act="proj" class="px-2.5 py-1 rounded-lg bg-alba-accent text-alba-accent-ink text-[11px] font-semibold">${escapeHtml(t('sermon.project'))}</button>
      </div>
    `;
    const slide = {
      type: h.type || 'verse',
      reference: h.reference,
      text: h.text,
      versionCode: h.versionCode || '',
      comparisons: h.comparisons || null,
      book: h.book || '',
      chapter: h.chapter || '',
      verse: h.verse != null ? Number(h.verse) : null,
      verseNums: Array.isArray(h.verseNums) ? [...h.verseNums] : null,
      verseItems: Array.isArray(h.verseItems) ? h.verseItems.map((x) => ({ ...x })) : null
    };
    card.addEventListener('click', () => {
      if (target && onHistoryNavigateHook) {
        onHistoryNavigateHook(target, slide);
      } else {
        projectSlideLive(slide);
      }
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openFloatingMenu(e, [
        { label: t('sermon.project'), icon: ICON_PLAY, run: () => projectSlideLive(resolveLiveSlideForProjection(target, slide)) },
        { label: t('menu.addToStudy'), icon: ICON_PLUS, run: () => addSlideToPlaylist(slide) }
      ]);
    });
    card.querySelector('[data-act="proj"]').addEventListener('click', (e) => {
      e.stopPropagation();
      projectSlideLive(resolveLiveSlideForProjection(target, slide));
    });
    c.appendChild(card);
  });
}

export function addSlideToPlaylist(slideObj, opts = {}) {
  const entry = {
    id: 'slide-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
    type: slideObj.type || 'verse',
    reference: slideObj.reference || '',
    text: slideObj.text || '',
    comparisons: slideObj.comparisons || null,
    bgColor: slideObj.bgColor || null,
    bgGradient: slideObj.bgGradient || null,
    bgOpacity: slideObj.bgOpacity ?? 1,
    bgMediaId: slideObj.bgMediaId || null,
    imageMediaId: slideObj.imageMediaId || null,
    imageMediaIds: Array.isArray(slideObj.imageMediaIds) ? slideObj.imageMediaIds : undefined,
    hasImages: Boolean(slideObj.hasImages),
    isImageOnly: Boolean(slideObj.isImageOnly),
    slideWidthEmu: slideObj.slideWidthEmu,
    slideHeightEmu: slideObj.slideHeightEmu,
    elements: Array.isArray(slideObj.elements) ? slideObj.elements : undefined
  };
  state.playlist.push(entry);
  saveLocal(state);
  renderPlaylist();
  if (!opts.silent) {
    showToast(`Agregado: ${entry.reference || 'Diapositiva'}`, 'success');
  }
}

export function selectPlaylistSlide(idx) {
  if (idx < 0 || idx >= state.playlist.length) return;
  stopScreensaver();
  setFocusedSection('sermon');
  state.activeNavSource = 'playlist';
  state.activePlaylistIndex = idx;
  const rawSlide = state.playlist[idx];
  state.liveSlide = resolveLiveSlideForProjection(resolveHistoryVerseTarget(rawSlide), rawSlide);
  logHistory(state.liveSlide);
  state.stage.isBlackout = false;
  state.stage.isClearText = false;
  state.stage.isTimerProjected = false;
  updateTimerProjectionButtonUI();
  renderPlaylist();
  if (onExternalSlideActivated) onExternalSlideActivated();
  renderStage();
}

export function projectSlideLive(slideObj, opts = {}) {
  if (!opts.auto) stopScreensaver();
  state.activeNavSource = opts.navSource || 'playlist';
  state.liveSlide = { id: 'adhoc', ...slideObj };
  if (!opts.auto && !opts.skipHistory) logHistory(state.liveSlide);
  state.activePlaylistIndex = -1;
  state.stage.isBlackout = false;
  state.stage.isClearText = false;
  state.stage.isTimerProjected = false;
  updateTimerProjectionButtonUI();
  renderPlaylist();
  if (onExternalSlideActivated) onExternalSlideActivated();
  renderStage();
}

export function renderPlaylist() {
  const countEl = document.getElementById('slidesCount');
  if (countEl) countEl.textContent = String(state.playlist.length);
  const titlePrev = document.getElementById('sermonTitlePreview');
  if (titlePrev) titlePrev.textContent = state.sermon.title || t('sermon.untitled');
  const container = document.getElementById('playlistContainer');
  if (!container) return;
  container.innerHTML = '';

  if (state.playlist.length === 0) {
    container.innerHTML =
      `<p class="text-xs text-alba-ink-3 text-center py-8">${escapeHtml(t('sermon.emptySlides'))}</p>`;
    return;
  }

  state.playlist.forEach((slide, idx) => {
    const isActive =
      !state.stage.isTimerProjected &&
      state.activeNavSource === 'playlist' &&
      state.activePlaylistIndex === idx &&
      state.liveSlide?.id === slide.id;

    const badge =
      slide.type === 'compare'
        ? `<span class="px-1.5 py-0.5 rounded bg-alba-inset text-alba-ink border border-alba-border text-[10px] font-bold">${escapeHtml(t('sermon.badgeCompare'))}</span>`
        : slide.type === 'pptx'
          ? `<span class="px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200 text-[10px] font-bold">${escapeHtml(t('sermon.badgeWorship'))}</span>`
          : slide.type === 'custom'
            ? `<span class="px-1.5 py-0.5 rounded bg-alba-inset text-alba-ink text-[10px] font-bold">${escapeHtml(t('sermon.badgeTitle'))}</span>`
            : `<span class="px-1.5 py-0.5 rounded bg-alba-accent text-alba-accent-ink text-[10px] font-bold">${escapeHtml(t('sermon.badgeVerse'))}</span>`;

    const previewText = slide.text || (slide.isImageOnly ? t('sermon.imageSlideFallback') : '');

    const card = document.createElement('div');
    card.dataset.playlistIdx = String(idx);
    card.className = `rounded-xl p-2.5 border transition cursor-pointer ${
      isActive
        ? 'bg-alba-accent-soft border-alba-accent'
        : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
    }`;
    card.innerHTML = `
      <div class="flex items-center flex-wrap justify-between gap-1.5 mb-1">
        <div class="flex items-center flex-wrap gap-1.5 min-w-0">
          <span class="w-5 h-5 rounded-md bg-alba-inset text-[11px] font-mono font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
          ${badge}
          ${isActive ? `<span class="text-[10px] font-bold text-red-600 dark:text-red-400">${escapeHtml(t('sermon.badgeLive'))}</span>` : ''}
        </div>
        <div class="flex items-center gap-0.5 shrink-0">
          ${slide.type !== 'pptx' ? `<button type="button" data-edit="1" title="${escapeHtml(t('tooltip.editSlide'))}" aria-label="${escapeHtml(t('tooltip.editSlide'))}" class="p-1 rounded hover:bg-alba-hover text-xs">${ICON_EDIT}</button>` : ''}
          <button type="button" data-mv="-1" title="${escapeHtml(t('tooltip.moveUp'))}" aria-label="${escapeHtml(t('tooltip.moveUp'))}" class="p-1 rounded hover:bg-alba-hover text-xs">${ICON_ARROW_UP}</button>
          <button type="button" data-mv="1" title="${escapeHtml(t('tooltip.moveDown'))}" aria-label="${escapeHtml(t('tooltip.moveDown'))}" class="p-1 rounded hover:bg-alba-hover text-xs">${ICON_ARROW_DOWN}</button>
          <button type="button" data-del="1" title="${escapeHtml(t('tooltip.delete'))}" aria-label="${escapeHtml(t('tooltip.delete'))}" class="p-1 rounded hover:bg-red-200 dark:hover:bg-red-900/50 text-xs">${ICON_CLOSE_SECTION}</button>
        </div>
      </div>
      <p class="text-xs font-bold truncate" data-slide-ref>${escapeHtml(slide.reference || 'Diapositiva')}</p>
      <p class="text-xs opacity-80 alba-clamp-2 mt-0.5" data-slide-txt>${escapeHtml(previewText)}</p>
    `;
    card.addEventListener('click', () => selectPlaylistSlide(idx));
    card.querySelector('[data-edit="1"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openSlideModalForEdit(idx);
    });
    card.querySelector('[data-mv="-1"]').addEventListener('click', (e) => {
      e.stopPropagation();
      moveSlide(idx, -1);
    });
    card.querySelector('[data-mv="1"]').addEventListener('click', (e) => {
      e.stopPropagation();
      moveSlide(idx, 1);
    });
    card.querySelector('[data-del="1"]').addEventListener('click', (e) => {
      e.stopPropagation();
      deleteSlide(idx);
    });
    card.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const items = [
        { label: 'Proyectar', icon: ICON_PLAY, run: () => selectPlaylistSlide(idx) }
      ];
      if (slide.type !== 'pptx') {
        items.push({ label: 'Editar', icon: ICON_EDIT, run: () => openSlideModalForEdit(idx) });
      }
      items.push(
        { label: 'Subir', icon: ICON_ARROW_UP, run: () => moveSlide(idx, -1) },
        { label: 'Bajar', icon: ICON_ARROW_DOWN, run: () => moveSlide(idx, 1) },
        { divider: true },
        { label: 'Eliminar', icon: ICON_TRASH, danger: true, run: () => deleteSlide(idx) }
      );
      openFloatingMenu(e, items);
    });
    container.appendChild(card);
  });

  if (state.activeNavSource === 'playlist' && state.activePlaylistIndex >= 0) {
    const activeCard = container.querySelector(`[data-playlist-idx="${state.activePlaylistIndex}"]`);
    if (activeCard && typeof activeCard.scrollIntoView === 'function') {
      activeCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

function moveSlide(idx, dir) {
  const t = idx + dir;
  if (t < 0 || t >= state.playlist.length) return;
  [state.playlist[idx], state.playlist[t]] = [state.playlist[t], state.playlist[idx]];
  if (state.activePlaylistIndex === idx) state.activePlaylistIndex = t;
  else if (state.activePlaylistIndex === t) state.activePlaylistIndex = idx;
  saveLocal(state);
  renderPlaylist();
}

function deleteSlide(idx) {
  state.playlist.splice(idx, 1);
  if (idx < state.activePlaylistIndex) {
    state.activePlaylistIndex -= 1;
  } else if (idx === state.activePlaylistIndex) {
    state.activePlaylistIndex = -1;
  }
  if (state.activePlaylistIndex >= state.playlist.length) {
    state.activePlaylistIndex = state.playlist.length - 1;
  }
  saveLocal(state);
  renderPlaylist();
}

export function openSlideModalForEdit(idx) {
  const slide = state.playlist[idx];
  if (!slide) return;
  editingSlideIndex = idx;
  editingOriginalSnapshot = { reference: slide.reference || '', text: slide.text || '' };

  const titleEl = document.getElementById('customSlideModalTitle');
  const saveBtn = document.getElementById('btnSaveSlideModal');
  const sub = document.getElementById('customSlideSub');
  const txt = document.getElementById('customSlideText');
  if (titleEl) titleEl.textContent = 'Editar diapositiva en vivo';
  if (saveBtn) saveBtn.textContent = 'Guardar';
  if (sub) sub.value = slide.reference || '';
  if (txt) txt.value = slide.text || '';

  const modal = document.getElementById('customSlideModal');
  openAnimatedEl(modal);
  txt?.focus();
}

export function closeSlideModal({ revertIfEditing = true } = {}) {
  if (revertIfEditing && editingSlideIndex >= 0 && editingOriginalSnapshot) {
    const slide = state.playlist[editingSlideIndex];
    if (slide) {
      slide.reference = editingOriginalSnapshot.reference;
      slide.text = editingOriginalSnapshot.text;
      if (state.liveSlide && state.liveSlide.id === slide.id) {
        state.liveSlide.reference = editingOriginalSnapshot.reference;
        state.liveSlide.text = editingOriginalSnapshot.text;
        renderStage();
      }
      renderPlaylist();
    }
  }
  editingSlideIndex = -1;
  editingOriginalSnapshot = null;
  closeAnimatedEl(document.getElementById('customSlideModal'));
}

export function bindSermonEvents() {
  document.querySelectorAll('.sermon-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeSermonTab = btn.dataset.sermonTab;
      renderSermonTabs();
    });
  });

  document.getElementById('sermonTitleInput')?.addEventListener('input', (e) => {
    state.sermon.title = e.target.value;
    const prev = document.getElementById('sermonTitlePreview');
    if (prev) prev.textContent = state.sermon.title || 'Sin título';
    saveLocal(state);
  });

  document.getElementById('sermonNotesTextarea')?.addEventListener('input', (e) => {
    state.sermon.notes = e.target.value;
    saveLocal(state);
  });

  document.getElementById('btnInsertLiveToNotes')?.addEventListener('click', () => {
    if (!state.liveSlide) return;
    const ta = document.getElementById('sermonNotesTextarea');
    if (!ta) return;
    ta.value += `\n[${state.liveSlide.reference || 'Cita'}]: "${state.liveSlide.text}"\n`;
    state.sermon.notes = ta.value;
    saveLocal(state);
    showToast('Cita insertada', 'success');
  });

  document.getElementById('importSermonInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(String(ev.target?.result || '{}'));
        if (!parsed || typeof parsed !== 'object') throw new Error('Formato inválido');
        if (parsed.sermon && typeof parsed.sermon === 'object') {
          state.sermon = {
            title: String(parsed.sermon.title || ''),
            notes: String(parsed.sermon.notes || '')
          };
          const tEl = document.getElementById('sermonTitleInput');
          const nEl = document.getElementById('sermonNotesTextarea');
          if (tEl) tEl.value = state.sermon.title;
          if (nEl) nEl.value = state.sermon.notes;
        }
        if (Array.isArray(parsed.playlist)) {
          state.playlist = parsed.playlist.filter((s) => s && typeof s === 'object');
          state.activePlaylistIndex = state.playlist.length > 0 ? 0 : -1;
        }
        if (Array.isArray(parsed.savedVerses)) {
          state.savedVerses = parsed.savedVerses.filter((v) => v && v.reference && v.text);
        }
        saveLocal(state);
        renderPlaylist();
        showToast('Bosquejo importado correctamente', 'success');
      } catch (err) {
        showToast('Error al importar sermón: ' + (err?.message || err), 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  document.getElementById('btnExportSermon')?.addEventListener('click', () => {
    downloadJson('sermon_keryx.json', {
      sermon: state.sermon,
      playlist: state.playlist,
      savedVerses: state.savedVerses
    });
    showToast('Sermón exportado', 'success');
  });

  document.getElementById('btnAddCustomSlide')?.addEventListener('click', () => {
    editingSlideIndex = -1;
    editingOriginalSnapshot = null;
    const titleEl = document.getElementById('customSlideModalTitle');
    const saveBtn = document.getElementById('btnSaveSlideModal');
    const sub = document.getElementById('customSlideSub');
    const txt = document.getElementById('customSlideText');
    if (titleEl) titleEl.textContent = 'Nueva Diapositiva de Título / Punto';
    if (saveBtn) saveBtn.textContent = 'Agregar';
    if (sub) sub.value = '';
    if (txt) txt.value = '';
    openAnimatedEl(document.getElementById('customSlideModal'));
    txt?.focus();
  });

  const applyLiveSlideEdit = () => {
    if (editingSlideIndex < 0) return;
    const slide = state.playlist[editingSlideIndex];
    if (!slide) return;
    const nextRef = document.getElementById('customSlideSub')?.value ?? '';
    const nextTxt = document.getElementById('customSlideText')?.value ?? '';
    slide.reference = nextRef;
    slide.text = nextTxt;
    if (
      state.activeNavSource === 'playlist' &&
      state.activePlaylistIndex === editingSlideIndex &&
      state.liveSlide &&
      state.liveSlide.id === slide.id
    ) {
      state.liveSlide = { ...state.liveSlide, reference: nextRef, text: nextTxt };
      renderStage();
    }
    const card = document.querySelector(`[data-playlist-idx="${editingSlideIndex}"]`);
    if (card) {
      const rEl = card.querySelector('[data-slide-ref]');
      const tEl = card.querySelector('[data-slide-txt]');
      if (rEl) rEl.textContent = nextRef || 'Diapositiva';
      if (tEl) tEl.textContent = nextTxt || (slide.isImageOnly ? '(Diapositiva con imagen)' : '');
    }
  };

  document.getElementById('customSlideSub')?.addEventListener('input', applyLiveSlideEdit);
  document.getElementById('customSlideText')?.addEventListener('input', applyLiveSlideEdit);

  document.getElementById('btnCloseSlideModal')?.addEventListener('click', () => closeSlideModal({ revertIfEditing: true }));
  document.getElementById('btnCancelSlideModal')?.addEventListener('click', () => closeSlideModal({ revertIfEditing: true }));
  document.getElementById('btnSaveSlideModal')?.addEventListener('click', () => {
    const text = document.getElementById('customSlideText')?.value.trim();
    const ref = document.getElementById('customSlideSub')?.value.trim();
    if (!text) return showToast('Escribe el texto de la diapositiva', 'warning');
    if (editingSlideIndex >= 0 && state.playlist[editingSlideIndex]) {
      state.playlist[editingSlideIndex].reference = ref || '';
      state.playlist[editingSlideIndex].text = text;
      if (
        state.activeNavSource === 'playlist' &&
        state.activePlaylistIndex === editingSlideIndex &&
        state.liveSlide &&
        state.liveSlide.id === state.playlist[editingSlideIndex].id
      ) {
        state.liveSlide = { ...state.liveSlide, reference: ref || '', text };
        renderStage();
      }
      saveLocal(state);
      renderPlaylist();
      showToast('Diapositiva actualizada', 'success');
      closeSlideModal({ revertIfEditing: false });
      return;
    }
    addSlideToPlaylist({ type: 'custom', reference: ref, text });
    closeSlideModal({ revertIfEditing: false });
  });

  document.getElementById('btnClearHistory')?.addEventListener('click', () => {
    state.history = [];
    state.bibleHistoryIndex = -1;
    saveLocal(state);
    renderHistory();
    if (onHistoryChangedHook) onHistoryChangedHook();
  });
}
