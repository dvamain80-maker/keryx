import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

import { defaultStageConfig, state } from '../src/core/state.js';
import { setUiLanguage } from '../src/core/i18n.js';
import { getVersionVerseText, renderBibleTabs } from '../src/modules/bible.js';
import {
  bindInterlinearEvents,
  jumpToInterlinearVerse,
  renderInterlinearView
} from '../src/modules/interlinear.js';
import {
  bindStrongDictEvents,
  computeStrongOccurrences,
  openStrongEntry,
  renderStrongDictionaryView,
  searchStrongEntries
} from '../src/modules/strongDict.js';
import { addSlideToPlaylist, projectSlideLive } from '../src/modules/sermon.js';
import { renderStage } from '../src/modules/stage.js';

const rootDir = path.resolve(import.meta.dirname, '..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

describe('Keryx — Diccionario Strong integrado + navegación desde Interlineal', () => {
  beforeEach(() => {
    localStorage.clear();
    document.open();
    document.write(indexHtml);
    document.close();

    state.uiLanguage = 'es';
    state.stage = defaultStageConfig();
    state.playlist = [];
    state.activePlaylistIndex = -1;
    state.liveSlide = null;
    state.activeBibleTab = 'interlinear';
    state.versions = [
      {
        id: 'rvr1960',
        short: 'RVR1960',
        name: 'RVR1960',
        fullName: 'Reina Valera 1960',
        books: {
          Génesis: {
            '1': {
              '1': 'En el principio creó Dios los cielos y la tierra.',
              '2': 'Y la tierra estaba desordenada y vacía...'
            }
          }
        }
      }
    ];
    state.selectedVersionIds = ['rvr1960'];
    state.interlinear = {
      testament: 'OT',
      book: 'Génesis',
      chapter: '1',
      compareVersionIds: ['rvr1960'],
      showStrong: true,
      showMorph: true,
      showTranslit: false,
      showGloss: true,
      selectedWord: null
    };
    state.strongDict = {
      testament: 'H',
      selectedCode: 'H1',
      query: '',
      returnContext: null
    };

    bindInterlinearEvents({
      onProjectSlide: (sl, opts) => projectSlideLive(sl, opts),
      onAddSlide: (sl) => addSlideToPlaylist(sl),
      getAvailableVersions: () => state.versions,
      getVersionVerseText: (ver, b, c, v) => getVersionVerseText(ver, b, c, v),
      onOpenStrongDict: (code, ctx) => openStrongEntry(code, { fromInterlinear: ctx })
    });
    bindStrongDictEvents({
      onProjectSlide: (sl, opts) => projectSlideLive(sl, opts),
      onAddSlide: (sl) => addSlideToPlaylist(sl),
      getPrimaryVerseText: (b, c, v) => state.versions[0]?.books?.[b]?.[String(c)]?.[String(v)] || '',
      onActivateStrongTab: () => renderBibleTabs(),
      onJumpToInterlinearVerse: (target) => {
        jumpToInterlinearVerse(target);
        renderBibleTabs();
      },
      onBackToInterlinear: (ctx) => {
        jumpToInterlinearVerse(ctx);
        renderBibleTabs();
      }
    });
  });

  it('muestra la lista de palabras por defecto y al abrir desde Interlineal muestra detalle sin leyenda ni + Estudio', () => {
    renderBibleTabs();

    // Pantalla principal de Diccionario debe ser lista paginada
    state.strongDict.viewMode = 'list';
    state.activeBibleTab = 'strong';
    renderBibleTabs();
    renderStrongDictionaryView();
    expect(document.getElementById('bibleViewStrong').classList.contains('hidden')).toBe(false);
    expect(document.querySelectorAll('#strongEntryContainer .strong-list-item').length).toBeGreaterThan(0);

    // Abrir H430 como si viniera desde un link del interlineal en Génesis 1:1
    openStrongEntry('H430', { fromInterlinear: { book: 'Génesis', chapter: '1', verse: '1', verseRef: 'Génesis 1:1' } });
    expect(state.activeBibleTab).toBe('strong');
    expect(state.strongDict.viewMode).toBe('detail');

    const backBtn = document.getElementById('btnStrongBackToInterlinear');
    expect(backBtn.classList.contains('hidden')).toBe(false);
    expect(backBtn.textContent).toContain('Génesis 1:1');

    const backListBtn = document.getElementById('btnStrongBackToList');
    expect(backListBtn.classList.contains('hidden')).toBe(false);

    const entryBox = document.getElementById('strongEntryContainer');
    expect(entryBox.textContent).toContain('Strong hebreo #430');
    expect(entryBox.textContent).toContain('Pronunciación');
    expect(entryBox.textContent).toContain('Derivación');
    expect(entryBox.textContent).toContain('Definición');
    expect(entryBox.textContent).toContain('Def. en RV');
    expect(entryBox.textContent).toContain('Dónde aparece');
    expect(entryBox.textContent).not.toContain('Calculado sobre los pasajes interlineales cargados');
    expect(entryBox.querySelector('[data-sd-add]')).toBeNull();

    // Las apariciones calculadas deben coincidir con Genesis 1:1-5
    const occ = computeStrongOccurrences('H430');
    expect(occ.totalCount).toBeGreaterThanOrEqual(5);
    expect(occ.books[0].book).toBe('Génesis');

    // Proyectar palabra desde el diccionario Strong
    entryBox.querySelector('[data-sd-proj]').click();
    renderStage();
    expect(state.liveSlide.type).toBe('wordstudy');
    expect(state.liveSlide.wordStudy.strong).toBe('H430');

    // Volver a la lista desde el botón Lista
    backListBtn.click();
    expect(state.strongDict.viewMode).toBe('list');
    expect(document.querySelectorAll('#strongEntryContainer .strong-list-item').length).toBeGreaterThan(0);
  });

  it('soporta búsqueda sin acentos, navegación Hebreo/Griego e idioma Inglés', () => {
    const abHits = searchStrongEntries('H1');
    expect(abHits[0]?.code).toBe('H1');
    expect(abHits[0]?.lemma).toBe('אָב');

    const keryxHits = searchStrongEntries('keryx');
    expect(keryxHits.some((h) => h.code === 'G2784')).toBe(true);

    // Abrir H1 en español y cambiar a inglés
    openStrongEntry('H1');
    expect(document.getElementById('strongEntryContainer').textContent).toContain('abuelo');

    setUiLanguage('en');
    renderStrongDictionaryView();
    const enText = document.getElementById('strongEntryContainer').textContent;
    expect(enText).toContain('Hebrew Strong #1');
    expect(enText).toContain('Pronunciation');
    expect(enText).toContain('Derivation');
    expect(enText).toContain('Definition');
    expect(enText).toContain('Usage (KJV/EN)');
    expect(enText).toContain('Occurrences');

    // Cambiar a Griego Strong desde el toggle
    document.querySelector('[data-strong-lang="G"]').click();
    expect(state.strongDict.testament).toBe('G');
    expect(document.getElementById('strongEntryContainer').textContent).toContain('Greek Strong #1');
  });
});
