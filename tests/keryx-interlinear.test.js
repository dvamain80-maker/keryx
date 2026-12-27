import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

import { defaultStageConfig, state } from '../src/core/state.js';
import { setUiLanguage } from '../src/core/i18n.js';
import {
  bindInterlinearEvents,
  buildInterlinearWordFlowElement,
  decodeMorphology,
  getInterlinearCatalog,
  getInterlinearVerse,
  importInterlinearJson,
  renderLexiconDrawer
} from '../src/modules/interlinear.js';
import { getVersionVerseText, renderBibleTabs, renderChapterVerses } from '../src/modules/bible.js';
import { addSlideToPlaylist, projectSlideLive } from '../src/modules/sermon.js';
import { renderStage } from '../src/modules/stage.js';

const rootDir = path.resolve(import.meta.dirname, '..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

describe('Keryx — Interlineal estilo LogosKLogos (BHS AT / SBLGNT NT)', () => {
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
          Génesis: { '1': { '1': 'En el principio creó Dios los cielos y la tierra.' } },
          Juan: { '3': { '16': 'Porque de tal manera amó Dios al mundo...' } }
        }
      },
      {
        id: 'nvi',
        short: 'NVI',
        name: 'NVI',
        fullName: 'Nueva Versión Internacional',
        books: {
          Génesis: { '1': { '1': 'Dios, en el principio, creó los cielos y la tierra.' } },
          Juan: { '3': { '16': 'Porque tanto amó Dios al mundo...' } }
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
  });

  it('alinea Génesis 1:1 exactamente a los 11 morfemas BHS / LogosKLogos en orden RTL', () => {
    const gen11 = getInterlinearVerse('Genesis', '1', '1');
    expect(gen11.dir).toBe('rtl');
    expect(gen11.words).toHaveLength(11);
    expect(gen11.words.map((w) => w.s)).toEqual([
      'H9001',
      'H7225',
      'H1254',
      'H430',
      'H853',
      'H9006',
      'H8064',
      'H9005',
      'H853',
      'H9006',
      'H776'
    ]);
    expect(gen11.words[0].w).toBe('בְּ');
    expect(gen11.words[10].w).toBe('אָרֶץ׃');

    expect(decodeMorphology('PREP', 'es')).toBe('Preposición');
    expect(decodeMorphology('PREP', 'en')).toBe('Preposition');
    expect(decodeMorphology('VERBO.QAL.PERF.P3.M.SG', 'es')).toContain('Perfecto');
    expect(decodeMorphology('V-AAI-3S', 'es')).toContain('Aoristo');
    expect(decodeMorphology('HNcmpa', 'es')).toContain('Sustantivo');
    expect(decodeMorphology('HVqp3ms', 'en')).toContain('Perfect');
    expect(decodeMorphology('HTd', 'es')).toBe('Artículo definido');
    // Etiquetas hebreas sin prefijo H/A (ej. morfemas secundarios tras '/')
    expect(decodeMorphology('Ncfsa', 'es')).toContain('Sustantivo');
    expect(decodeMorphology('Vqw3ms', 'en')).toContain('Wayyiqtol');
    expect(decodeMorphology('Aomsa', 'es')).toContain('Adjetivo');
    expect(decodeMorphology('Sd', 'es')).toContain('direccional');
    expect(decodeMorphology('R', 'es')).toBe('Preposición');
    expect(decodeMorphology('C', 'en')).toBe('Conjunction');
  });

  it('renderiza interlineal integrado en Leer, muestra los 3 tooltips en hover y abre drawer al clic', () => {
    state.activeBibleTab = 'read';
    state.selectedBook = 'Génesis';
    state.selectedChapter = '1';
    state.interlinear.enabled = true;
    state.interlinear.selectedWord = null;

    renderBibleTabs();
    bindInterlinearEvents({
      onProjectSlide: (sl, opts) => projectSlideLive(sl, opts),
      onAddSlide: (sl) => addSlideToPlaylist(sl),
      getAvailableVersions: () => state.versions,
      getVersionVerseText: (ver, b, c, v) => getVersionVerseText(ver, b, c, v),
      onRenderRead: () => renderChapterVerses()
    });
    renderChapterVerses();

    const genCard = document.querySelector('#versesListContainer [data-il-verse="Génesis 1:1"]');
    expect(genCard).toBeTruthy();
    expect(genCard.classList.contains('il-inline-wrap')).toBe(true);
    expect(genCard.querySelector('[dir="rtl"]')).toBeTruthy();

    // Hover sobre את (índice 4, Strong 853, PREP)
    const etCol = genCard.querySelectorAll('.il-col')[4];
    const tip = document.getElementById('interlinearHoverTooltip');

    etCol.querySelector('[data-il-hover="morph"]').dispatchEvent(new Event('mouseenter'));
    expect(tip.classList.contains('hidden')).toBe(false);
    expect(tip.querySelector('.il-tip-morph').textContent).toBe('Preposición');

    etCol.querySelector('[data-il-hover="word"]').dispatchEvent(new Event('mouseenter'));
    expect(tip.querySelector('.il-tip-lemma').textContent).toBe('אֵת');

    etCol.querySelector('[data-il-hover="strong"]').dispatchEvent(new Event('mouseenter'));
    expect(tip.querySelector('.il-tip-strong').textContent).toContain('et');

    // Clic en palabra abre drawer inferior SIN botón + Estudio
    etCol.click();
    const drawer = document.getElementById('interlinearLexiconDrawer');
    expect(drawer.classList.contains('hidden')).toBe(false);
    expect(drawer.textContent).toContain('H853');
    expect(drawer.querySelector('[data-il-proj-word]')).toBeTruthy();
    expect(drawer.querySelector('[data-il-open-dict]')).toBeTruthy();
    expect(drawer.querySelector('[data-il-add-word]')).toBeNull();

    // Idioma inglés en tooltip y drawer
    setUiLanguage('en');
    renderLexiconDrawer();
    etCol.querySelector('[data-il-hover="strong"]').dispatchEvent(new Event('mouseenter'));
    expect(tip.querySelector('.il-tip-strong').textContent).toContain('IN ');
    expect(tip.querySelector('.il-tip-strong').textContent).not.toContain('TRADUCCIÓN');

    const mainCss = fs.readFileSync(path.join(rootDir, 'src/styles/main.css'), 'utf8');
    expect(mainCss).toContain('background: var(--alba-elevated);');
    expect(mainCss).toContain('background: var(--alba-inset);');
    expect(mainCss).not.toContain('#141923');
    expect(typeof buildInterlinearWordFlowElement).toBe('function');
  });

  it('permite importar un paquete JSON interlineal personalizado', async () => {
    await expect(importInterlinearJson({ type: 'other' })).rejects.toThrow();

    const ds = await importInterlinearJson({
      id: 'custom-test-nt',
      type: 'interlinear',
      testament: 'NT',
      lang: 'grc',
      dir: 'ltr',
      books: {
        Romanos: {
          '8': {
            '1': [{ w: 'Οὐδὲν', tr: 'Ouden', s: 'G3762', m: 'A-NSN', es: 'Ninguna', en: 'No' }]
          }
        }
      }
    });
    expect(ds.id).toBe('custom-test-nt');
    expect(getInterlinearCatalog().NT.some((p) => p.book === 'Romanos')).toBe(true);
    expect(getInterlinearVerse('Romanos', '8', '1').words[0].w).toBe('Οὐδὲν');
  });
});
