import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mockIPC, clearMocks } from '@tauri-apps/api/mocks';
import fs from 'fs';
import path from 'path';

import { defaultStageConfig, state } from '../src/core/state.js';
import { enhanceAllCustomControls } from '../src/core/customControls.js';
import {
  bindBibleEvents,
  enableDemoData,
  loadBundledBiblesCatalog,
  renderChapterVerses,
  renderSavedVerses,
  runSmartSearch,
  toggleSavedVerse
} from '../src/modules/bible.js';
import { applyPanelCollapseStates, applySectionOrder, bindLayoutEvents } from '../src/modules/layout.js';
import { bindPraiseEvents, renderPraise } from '../src/modules/praise.js';
import { bindSermonEvents, logHistory, renderHistory, renderPlaylist, setHistoryNavigateHook } from '../src/modules/sermon.js';
import {
  renderStage,
  renderStageTabs,
  switchStageTab,
  toggleStageFrozen
} from '../src/modules/stage.js';

const rootDir = path.resolve(import.meta.dirname, '..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

describe('Alba v1.0.0 — Flujos integrados de consola y Tauri mockIPC', () => {
  beforeEach(() => {
    localStorage.clear();
    document.open();
    document.write(indexHtml);
    document.close();

    state.stage = defaultStageConfig();
    state.versions = [];
    state.selectedVersionIds = [];
    state.demoModeEnabled = false;
    state.playlist = [];
    state.activePlaylistIndex = -1;
    state.savedVerses = [];
    state.history = [];
    state.liveSlide = null;
    state.activeStageTab = 'typo';
    state.collapsed = { sermon: false, bible: false, stage: false, praise: true };
    state.hiddenSections = { sermon: false, bible: false, stage: false, praise: false };
    state.praise = {
      ...state.praise,
      tracks: [],
      pptxSongs: [],
      collections: [],
      activeMode: 'audio',
      pptxViewFilter: 'all',
      audioViewFilter: 'all'
    };
  });

  afterEach(() => {
    clearMocks();
  });

  it('proyecta versículos al instante con 1 clic, agrega al Estudio con + y guarda favoritos', () => {
    enableDemoData();
    bindBibleEvents();
    bindSermonEvents();
    renderChapterVerses();

    const firstCard = document.querySelector('#versesListContainer .verse-card');
    expect(firstCard).toBeTruthy();

    // 1 clic proyecta de inmediato sin esperar 220ms
    firstCard.click();
    expect(state.liveSlide).toBeTruthy();
    expect(state.liveSlide.type).toBe('verse');
    expect(state.activeNavSource).toBe('bible');

    // No debe existir botón explícito + en la tarjeta (se usa menú contextual)
    const quickAddBtn = firstCard.querySelector('[data-action="quick-add"]');
    expect(quickAddBtn).toBeNull();
    expect(firstCard.querySelector('[data-action="menu"]')).toBeTruthy();

    // Toggle Interlineal existe dentro de Leer y reemplaza a Varios
    expect(document.getElementById('btnToggleInterlinear')).toBeTruthy();
    expect(document.getElementById('btnToggleMultiVerse')).toBeNull();

    // Búsqueda por cita
    document.getElementById('smartSearchInput').value = 'Juan 3:16';
    runSmartSearch();
    expect(document.getElementById('searchFeedback').textContent).toContain('Juan 3:16');

    // Favoritos
    toggleSavedVerse('Juan 3:16', 'Tanto amó Dios...');
    renderSavedVerses();
    expect(state.savedVerses.length).toBe(1);
    expect(document.getElementById('savedCount').textContent).toBe('1');
  });

  it('cambia pestañas del Inspector de Proyección y sincroniza aria-pressed', () => {
    state.liveSlide = { type: 'verse', reference: 'Juan 3:16', text: 'Porque de tal manera amó Dios...' };
    renderStageTabs();
    expect(document.getElementById('stagePane-typo').classList.contains('hidden')).toBe(false);
    expect(document.getElementById('stagePane-bg').classList.contains('hidden')).toBe(true);

    switchStageTab('bg');
    expect(document.getElementById('stagePane-bg').classList.contains('hidden')).toBe(false);
    expect(document.getElementById('stagePane-typo').classList.contains('hidden')).toBe(true);

    switchStageTab('ss');
    expect(document.getElementById('stagePane-ss').classList.contains('hidden')).toBe(false);

    state.stage.isBlackout = true;
    state.laser.enabled = true;
    renderStage();
    expect(document.getElementById('btnToggleBlackout').getAttribute('aria-pressed')).toBe('true');
    expect(document.getElementById('btnToggleLaser').getAttribute('aria-pressed')).toBe('true');
  });

  it('chips de sección en header alternan colapso y restauran foco', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    bindLayoutEvents();
    applyPanelCollapseStates();

    const praiseChip = document.querySelector('[data-header-section="praise"]');
    expect(praiseChip.dataset.state).toBe('collapsed');

    praiseChip.click();
    expect(state.collapsed.praise).toBe(false);
    expect(state.activeFocusSection).toBe('praise');
    expect(praiseChip.dataset.state).toBe('focused');

    praiseChip.click();
    expect(state.collapsed.praise).toBe(true);
    expect(praiseChip.dataset.state).toBe('collapsed');
  });

  it('soporta navegación por teclado en selects personalizados sin MutationObserver', () => {
    const sel = document.getElementById('stageFontFamily');
    enhanceAllCustomControls();
    const trigger = sel.nextElementSibling;
    expect(trigger.getAttribute('role')).toBe('combobox');

    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const menu = document.querySelector('.alba-select-menu');
    expect(menu).toBeTruthy();
    const options = menu.querySelectorAll('[role="option"]');
    expect(options.length).toBeGreaterThan(5);

    options[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('preserva metadatos al reproyectar desde Historial en Estudio', () => {
    bindSermonEvents();
    logHistory({
      type: 'verse',
      reference: 'Romanos 8:28',
      text: 'Todas las cosas ayudan a bien.',
      versionCode: 'RVR1960',
      book: 'Romanos',
      chapter: '8',
      verse: 28
    });
    renderHistory();

    const projBtn = document.querySelector('#historyContainer [data-act="proj"]');
    expect(projBtn).toBeTruthy();
    projBtn.click();

    expect(state.liveSlide.reference).toBe('Romanos 8:28');
    expect(state.liveSlide.versionCode).toBe('RVR1960');
    expect(state.liveSlide.book).toBe('Romanos');
    expect(state.liveSlide.chapter).toBe('8');
    expect(state.liveSlide.verse).toBe(28);
  });

  it('cambia entre Audio y PPTX en Alabanzas y respeta filtros de vista', () => {
    bindPraiseEvents();
    renderPraise();

    const pptxBtn = document.querySelector('[data-praise-mode="pptx"]');
    pptxBtn.click();
    expect(state.praise.activeMode).toBe('pptx');
    expect(document.getElementById('praiseModePptx').classList.contains('hidden')).toBe(false);

    const foldersBtn = document.querySelector('#pptxSubViewBar [data-subview="folders"]');
    foldersBtn.click();
    expect(state.praise.pptxViewFilter).toBe('folders');
  });

  it('congela/descongela y lista Biblias incluidas vía Tauri mockIPC', async () => {
    const calls = [];
    mockIPC(async (cmd, payload) => {
      calls.push({ cmd, payload });
      if (cmd === 'set_stage_frozen') return payload.frozen;
      if (cmd === 'list_bundled_bibles') {
        return [{ id: 'rvr1960', short: 'RVR1960', name: 'RVR1960', fullName: 'Reina Valera 1960', language: 'es', fileName: 'RVR1960.json', path: 'C:/bibles/RVR1960.json', booksCount: 66, versesCount: 31203 }];
      }
      return null;
    });

    state.liveSlide = { type: 'verse', reference: 'Salmos 23:1', text: 'El Señor es mi pastor.' };
    await toggleStageFrozen();
    expect(state.stage.isFrozen).toBe(true);
    expect(calls.some((c) => c.cmd === 'set_stage_frozen' && c.payload.frozen === true)).toBe(true);

    await toggleStageFrozen();
    expect(state.stage.isFrozen).toBe(false);

    const catalog = await loadBundledBiblesCatalog();
    expect(catalog).toHaveLength(1);
    expect(document.getElementById('bundledBiblesCount').textContent).toBe('1');
  });

  it('reordena los chips del header cuando cambia sectionOrder', () => {
    state.sectionOrder = ['bible', 'stage', 'praise', 'sermon'];
    applySectionOrder();
    const order = Array.from(document.querySelectorAll('#headerSectionNav [data-header-section]')).map(
      (el) => el.dataset.headerSection
    );
    expect(order).toEqual(['bible', 'stage', 'praise', 'sermon']);
  });

  it('al hacer clic en una tarjeta del Historial dispara la navegación hacia Leer', () => {
    let navigated = null;
    setHistoryNavigateHook((target) => {
      navigated = target;
    });
    state.history = [
      {
        reference: 'Juan 3:16',
        text: 'Porque de tal manera amó Dios al mundo...',
        type: 'verse',
        book: 'Juan',
        chapter: '3',
        verse: 16,
        at: Date.now()
      }
    ];
    renderHistory();
    const card = document.querySelector('#historyContainer > div');
    expect(card).toBeTruthy();
    card.click();
    expect(navigated).toEqual({ book: 'Juan', chapter: '3', verse: 16 });
    setHistoryNavigateHook(null);
  });
});
