import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { enhanceAllCustomControls, syncCustomSliderUI } from '../src/core/customControls.js';
import { buildInterlinearFullSlide, getEffectiveInterlinearStageStyle } from '../src/modules/interlinear.js';
import {
  getProjectionSlide,
  navigateBibleHistory,
  navigateBibleVerse,
  syncLiveSlideWithInterlinearMode
} from '../src/modules/bible.js';
import { TOUR_STEPS } from '../src/modules/onboarding.js';
import { state } from '../src/core/state.js';
import { applyConfigDataToState, buildConfigBackupObject } from '../src/core/storage.js';
import { buildStageTextHtml, renderStageIntoDom } from '../src/modules/stageRenderer.js';

describe('Keryx polish regressions', () => {
  it('strips pilcrow and critical markers in interlinear data and slide builder', () => {
    const revPath = path.resolve('src-tauri/resources/interlinear/nt-66-apocalipsis.json');
    if (fs.existsSync(revPath)) {
      const rev = JSON.parse(fs.readFileSync(revPath, 'utf8'));
      const lastWord = rev['9']['12'].at(-1)[0];
      expect(lastWord).toBe('ταῦτα.');
      expect(lastWord).not.toMatch(/[\u00B6\u00A7\u2E00-\u2E0D\u2E1C-\u2E2F]/);
    }

    const slide = buildInterlinearFullSlide({
      book: 'Apocalipsis',
      chapter: '9',
      verse: '12',
      words: [{ w: 'ταῦτα.¶', tr: 'tauta', s: 'G3778', m: 'D-APN', es: 'estas cosas', en: 'these things' }],
      meta: { dir: 'ltr', lang: 'grc', testament: 'NT' },
      uiLang: 'es'
    });
    expect(slide.text).toBe('ταῦτα.');
    expect(slide.interlinear.words[0].w).toBe('ταῦτα.');
  });

  it('scales interlinear stage HTML with Stage fontSizePx and tolerates missing stageStyle', () => {
    const slide = {
      type: 'interlinear',
      reference: 'Apocalipsis 9:12',
      text: 'ταῦτα.',
      interlinear: {
        dir: 'ltr',
        lang: 'grc',
        showStrong: true,
        showMorph: true,
        showTranslit: false,
        showGloss: true,
        translations: [{ label: 'RVR1960', text: 'El primer ay pasó.' }],
        words: [{ s: '3778', w: 'ταῦτα.', m: 'D-APN', gloss: 'estas cosas' }]
      }
    };
    const small = buildStageTextHtml(slide, 48, 1.4);
    const large = buildStageTextHtml(slide, 96, 1.4);
    expect(small).toContain('font-size:44px');
    expect(large).toContain('font-size:88px');
    expect(small).toContain('font-size:30px');
    expect(large).toContain('font-size:60px');
  });

  it('keeps label-wrapped custom select menu open on trigger click and updates slider fill', () => {
    document.body.innerHTML = `
      <label class="block text-xs">
        <span>Fuente</span>
        <select id="testFontSel">
          <option value="A">Font A</option>
          <option value="B">Font B</option>
        </select>
      </label>
      <input id="testRange" type="range" min="0" max="100" value="80" />
    `;
    enhanceAllCustomControls(document);

    const trigger = document.querySelector('.alba-select-trigger');
    expect(trigger).not.toBeNull();
    trigger.click();
    expect(document.querySelector('.alba-select-menu')).not.toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    const range = document.getElementById('testRange');
    range.value = '25';
    syncCustomSliderUI(range);
    expect(range.style.getPropertyValue('--range-pct')).toBe('25.00%');
  });

  it('defines 13 onboarding steps with separate search and saved steps', () => {
    expect(TOUR_STEPS.length).toBe(13);
    expect(TOUR_STEPS.some((s) => s.bibleTab === 'strong' && s.selector === '[data-bible-tab="strong"]')).toBe(true);
    expect(TOUR_STEPS.some((s) => s.bibleTab === 'search' && s.selector === '[data-bible-tab="search"]')).toBe(true);
    expect(TOUR_STEPS.some((s) => s.bibleTab === 'saved' && s.selector === '[data-bible-tab="saved"]')).toBe(true);
  });

  it('imports distinct Hebrew fonts and migrates Noto Serif Hebrew to Frank Ruhl Libre', () => {
    const fontsCss = fs.readFileSync(path.resolve('src/styles/fonts.css'), 'utf8');
    expect(fontsCss).toContain('@fontsource/cardo/hebrew-400.css');
    expect(fontsCss).toContain('@fontsource/cardo/hebrew-700.css');
    expect(fontsCss).toContain('@fontsource/miriam-libre/hebrew-400.css');
    expect(fontsCss).toContain('@fontsource/miriam-libre/hebrew-700.css');

    state.interlinear.stageStyle = { ...state.interlinear.stageStyle, hebrewFont: 'Noto Serif Hebrew' };
    expect(getEffectiveInterlinearStageStyle().hebrewFont).toBe('Frank Ruhl Libre');
  });

  it('uses explicit pixel padding in renderStageIntoDom independent of frameWidth', () => {
    const makeDom = () => {
      const stageEl = document.createElement('div');
      const mk = () => document.createElement('div');
      return {
        stageEl,
        bgImg: mk(),
        bgOv: mk(),
        pptxImg: mk(),
        pptxLayer: mk(),
        topBar: mk(),
        slotTopLeft: mk(),
        slotTopRight: mk(),
        headerEl: mk(),
        bottomBar: mk(),
        slotBottomLeft: mk(),
        slotBottomRight: mk(),
        footerEl: mk(),
        centerZone: mk(),
        slideWrap: mk(),
        timerWrap: mk(),
        refTop: mk(),
        refBot: mk(),
        textCont: mk(),
        miniTimer: mk(),
        versionCorner: mk(),
        timerLabel: mk(),
        timerClock: mk(),
        timerBar: mk(),
        blackout: mk(),
        laserDot: mk()
      };
    };
    const payload = {
      slide: { type: 'custom', reference: 'Génesis 1:2', text: 'Test' },
      stage: { paddingPct: 8, effectiveAspectRatio: '16:9', textColor: '#fff', fontFamily: 'merriweather', fontSizePx: 48, lineHeight: 1.4 },
      stageWidth: 1920,
      stageHeight: 1080,
      fitPx: 48
    };
    const previewEls = makeDom();
    const projEls = makeDom();
    renderStageIntoDom(previewEls, payload, 220);
    renderStageIntoDom(projEls, payload, 1920);
    expect(previewEls.stageEl.style.padding).toBe('86px 154px');
    expect(projEls.stageEl.style.padding).toBe('86px 154px');
  });

  it('obeys Stage alignment and hebrewDir in interlinear stage HTML', () => {
    const baseSlide = {
      type: 'interlinear',
      reference: 'Génesis 1:1',
      text: 'בְּ',
      interlinear: {
        dir: 'rtl',
        lang: 'he',
        showStrong: true,
        showMorph: true,
        showTranslit: false,
        showGloss: true,
        stageStyle: { hebrewDir: 'rtl' },
        translations: [{ label: 'RVR1960', text: 'En el principio.' }],
        words: [{ s: '9003', w: 'בְּ', m: 'HR', gloss: 'en' }]
      }
    };
    expect(buildStageTextHtml(baseSlide, 48, 1.4, 'left')).toContain('justify-content:flex-end');
    expect(buildStageTextHtml(baseSlide, 48, 1.4, 'right')).toContain('justify-content:flex-start');
    expect(buildStageTextHtml(baseSlide, 48, 1.4, 'center')).toContain('justify-content:center');
    expect(buildStageTextHtml(baseSlide, 48, 1.4, 'justify')).toContain('justify-content:space-between');
    expect(buildStageTextHtml(baseSlide, 48, 1.4, 'right')).toContain('text-align:right');

    const ltrHebSlide = {
      ...baseSlide,
      interlinear: { ...baseSlide.interlinear, stageStyle: { hebrewDir: 'ltr' } }
    };
    const htmlLtr = buildStageTextHtml(ltrHebSlide, 48, 1.4, 'left');
    expect(htmlLtr).toContain('class="stage-il-flow" dir="ltr"');
    expect(htmlLtr).toContain('justify-content:flex-start');
    expect(htmlLtr).toContain('class="stage-il-word" dir="rtl" data-hebrew="1"');
  });

  it('couples interlinear projection toggle to getProjectionSlide, navigation, history, and live sync', () => {
    const prevVersions = state.versions;
    const prevSelIds = state.selectedVersionIds;
    const prevBook = state.selectedBook;
    const prevCh = state.selectedChapter;
    const prevV = state.activeBibleVerseNum;
    const prevHist = state.history;
    const prevHistIdx = state.bibleHistoryIndex;
    const prevIl = { ...state.interlinear };

    state.versions = [
      {
        id: 'test-rv',
        name: 'RVR1960',
        short: 'RVR1960',
        books: {
          Génesis: {
            '1': {
              '1': 'En el principio creó Dios los cielos y la tierra.',
              '2': 'Y la tierra estaba desordenada y vacía.'
            }
          }
        }
      }
    ];
    state.selectedVersionIds = ['test-rv'];
    state.selectedBook = 'Génesis';
    state.selectedChapter = '1';
    state.activeBibleVerseNum = 1;
    state.history = [];
    state.bibleHistoryIndex = 0;
    state.interlinear.enabled = true;
    state.interlinear.projectWithInterlinear = true;

    const s1 = getProjectionSlide('Génesis', '1', 1);
    expect(s1.type).toBe('interlinear');
    expect(s1.book).toBe('Génesis');
    expect(s1.chapter).toBe('1');
    expect(s1.verse).toBe(1);

    state.liveSlide = s1;
    state.history = [
      { type: 'interlinear', reference: 'Génesis 1:1', text: s1.text, book: 'Génesis', chapter: '1', verse: 1, at: Date.now() },
      { type: 'interlinear', reference: 'Génesis 1:2', text: 'Y la tierra...', book: 'Génesis', chapter: '1', verse: 2, at: Date.now() - 1000 }
    ];

    expect(navigateBibleVerse(1)).toBe(true);
    expect(state.liveSlide.type).toBe('interlinear');
    expect(state.liveSlide.reference).toBe('Génesis 1:2');

    expect(navigateBibleHistory(1)).toBe(true);
    expect(state.liveSlide.type).toBe('interlinear');
    expect(state.liveSlide.reference).toBe('Génesis 1:1');

    state.interlinear.enabled = false;
    expect(syncLiveSlideWithInterlinearMode()).toBe(true);
    expect(state.liveSlide.type).toBe('verse');

    state.interlinear.enabled = true;
    expect(syncLiveSlideWithInterlinearMode()).toBe(true);
    expect(state.liveSlide.type).toBe('interlinear');

    state.versions = prevVersions;
    state.selectedVersionIds = prevSelIds;
    state.selectedBook = prevBook;
    state.selectedChapter = prevCh;
    state.activeBibleVerseNum = prevV;
    state.history = prevHist;
    state.bibleHistoryIndex = prevHistIdx;
    state.interlinear = prevIl;
  });

  it('exports Keryx config and imports both Keryx and Daystar config formats', () => {
    const prevFont = state.stage.fontFamily;
    const prevTheme = state.uiThemeMode;
    const prevSaved = [...state.savedVerses];

    const backup = buildConfigBackupObject(state);
    expect(backup.app).toBe('keryx');
    expect(backup.format).toBe('keryx-config');
    expect(backup.state).toBeTruthy();

    // Keryx backup format
    const keryxImport = {
      ...backup,
      state: { ...backup.state, uiThemeMode: 'dark', stage: { ...backup.state.stage, fontFamily: 'lora' } }
    };
    const r1 = applyConfigDataToState(state, keryxImport);
    expect(r1.sourceApp).toBe('Keryx');
    expect(state.uiThemeMode).toBe('dark');
    expect(state.stage.fontFamily).toBe('lora');

    // Daystar raw/legacy localStorage format
    const daystarImport = {
      alba_v1_state: {
        uiThemeMode: 'light',
        savedVerses: [{ reference: 'Salmos 23:1', text: 'Jehová es mi pastor.' }]
      }
    };
    const r2 = applyConfigDataToState(state, daystarImport);
    expect(r2.sourceApp).toContain('Daystar');
    expect(state.uiThemeMode).toBe('light');
    expect(state.savedVerses[0].reference).toBe('Salmos 23:1');

    // Rejects incompatible JSON
    expect(() => applyConfigDataToState(state, { foo: 'bar' })).toThrow();

    state.stage.fontFamily = prevFont;
    state.uiThemeMode = prevTheme;
    state.savedVerses = prevSaved;
  });
});
