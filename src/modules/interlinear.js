import { BIBLE_BOOKS_CATALOG, ENGLISH_BOOK_NAMES } from '../config/bibleCatalog.js';
import {
  decodeMorphology,
  INTERLINEAR_PROTOTYPE_DATASETS,
  STRONG_LEXICON
} from '../config/interlinearSamples.js';
import { syncCustomSelectUI, syncCustomSliderUI } from '../core/customControls.js';
import { getUiLanguage, t } from '../core/i18n.js';
import { platform } from '../core/platform.js';
import { defaultInterlinearStageStyle, state } from '../core/state.js';
import { idbGetAllEntries, idbPut, saveLocal } from '../core/storage.js';
import { escapeHtml, normalize, showToast } from '../core/utils.js';

const BOOK_ALIASES = {};
BIBLE_BOOKS_CATALOG.forEach((b) => {
  BOOK_ALIASES[normalize(b.name)] = b.name;
  b.aliases.forEach((a) => {
    BOOK_ALIASES[normalize(a)] = b.name;
  });
  const en = ENGLISH_BOOK_NAMES[b.name];
  if (en) BOOK_ALIASES[normalize(en)] = b.name;
});
BOOK_ALIASES.psalm = 'Salmos';
BOOK_ALIASES['song of songs'] = 'Cantares';

const MAX_CACHED_BOOKS = 6;
let ilManifest = null;
let ilManifestPromise = null;
const loadedBookCache = new Map(); // bookName -> { meta, rawChapters, expandedChapters }
const loadingBookPromises = new Map();
let extraStrongLookup = null; // Hook injected from strongDict for full STEPBible lexicon lookups

export function setInterlinearLexiconLookup(fn) {
  extraStrongLookup = typeof fn === 'function' ? fn : null;
}

export function getInterlinearManifest() {
  return ilManifest;
}

export async function loadInterlinearManifest() {
  if (ilManifest) return ilManifest;
  if (ilManifestPromise) return ilManifestPromise;
  ilManifestPromise = (async () => {
    const raw = await platform.readBundledInterlinear('manifest.json');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.books) && parsed.books.length > 0) {
        ilManifest = parsed;
        return ilManifest;
      }
    } catch {
      // ignore invalid JSON
    }
    return null;
  })().finally(() => {
    ilManifestPromise = null;
  });
  return ilManifestPromise;
}

const CLEAN_ORIG_RE = /[\u00B6\u00A7\u2E00-\u2E0D\u2E1C-\u2E2F]/g;

function cleanOrigWord(raw) {
  return String(raw || '').replace(CLEAN_ORIG_RE, '').trim();
}

function expandTupleVerse(tupleArr) {
  if (!Array.isArray(tupleArr)) return [];
  return tupleArr.map((it) => {
    if (!Array.isArray(it)) return it;
    const [w, tr, s, m, en, es] = it;
    return { w: cleanOrigWord(w), tr: tr || '', s: s || '', m: m || '', en: en || '', es: es || '' };
  });
}

function touchLruBook(bookName, entry) {
  if (loadedBookCache.has(bookName)) {
    loadedBookCache.delete(bookName);
  }
  loadedBookCache.set(bookName, entry);
  while (loadedBookCache.size > MAX_CACHED_BOOKS) {
    const oldestKey = loadedBookCache.keys().next().value;
    if (oldestKey) loadedBookCache.delete(oldestKey);
    else break;
  }
}

export async function ensureInterlinearBookLoaded(bookName) {
  const canon = normalizeInterlinearBook(bookName);
  if (!canon) return false;
  if (loadedBookCache.has(canon)) {
    touchLruBook(canon, loadedBookCache.get(canon));
    return true;
  }
  const manifest = await loadInterlinearManifest();
  const meta = manifest?.books?.find((b) => b.book === canon);
  if (!meta) return false;
  if (loadingBookPromises.has(canon)) return loadingBookPromises.get(canon);

  const p = (async () => {
    const raw = await platform.readBundledInterlinear(meta.file);
    if (!raw) return false;
    try {
      const rawChapters = JSON.parse(raw);
      touchLruBook(canon, { meta, rawChapters, expandedChapters: new Map() });
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    loadingBookPromises.delete(canon);
  });
  loadingBookPromises.set(canon, p);
  return p;
}

let customDatasets = [];
let ilHooks = {
  onProjectSlide: null,
  onAddSlide: null,
  getAvailableVersions: null,
  getVersionVerseText: null,
  getTranslationText: null,
  onOpenStrongDict: null,
  onRenderRead: null
};

export { decodeMorphology };

export function normalizeInterlinearBook(bookName) {
  const raw = String(bookName || '').trim();
  if (!raw) return '';
  const key = normalize(raw);
  return BOOK_ALIASES[key] || raw;
}

export function getAllInterlinearDatasets() {
  return [...customDatasets, ...INTERLINEAR_PROTOTYPE_DATASETS];
}

function getAllDatasets() {
  return getAllInterlinearDatasets();
}

export function getInterlinearCatalog() {
  if (ilManifest && Array.isArray(ilManifest.books) && ilManifest.books.length > 0) {
    const ot = [];
    const nt = [];
    for (const b of ilManifest.books) {
      const item = {
        book: b.book,
        chapters: b.chapters || [1],
        chapter: String(b.chapters?.[0] || 1),
        rangeLabel: `${b.chapters?.length || 0} cap.`,
        testament: b.testament === 'OT' ? 'OT' : 'NT',
        lang: b.lang || (b.testament === 'OT' ? 'he' : 'grc'),
        dir: b.dir || (b.testament === 'OT' ? 'rtl' : 'ltr')
      };
      if (item.testament === 'OT') ot.push(item);
      else nt.push(item);
    }
    return { OT: ot, NT: nt };
  }

  const ot = [];
  const nt = [];
  const seen = new Set();

  for (const ds of getAllDatasets()) {
    const books = ds?.books || {};
    for (const [book, chapters] of Object.entries(books)) {
      if (!chapters || typeof chapters !== 'object') continue;
      const chList = Object.keys(chapters).sort((a, b) => Number(a) - Number(b));
      for (const ch of chList) {
        const key = `${book}|${ch}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const verses = Object.keys(chapters[ch] || {}).sort((a, b) => Number(a) - Number(b));
        const item = {
          book,
          chapters: chList.map(Number),
          chapter: String(ch),
          verses,
          rangeLabel: verses.length > 1 ? `${verses[0]}–${verses[verses.length - 1]}` : verses[0] || '',
          testament: ds.testament === 'OT' ? 'OT' : 'NT',
          lang: ds.lang || (ds.testament === 'OT' ? 'he' : 'grc'),
          dir: ds.dir || (ds.testament === 'OT' ? 'rtl' : 'ltr')
        };
        if (item.testament === 'OT') ot.push(item);
        else nt.push(item);
      }
    }
  }
  return { OT: ot, NT: nt };
}

export function getInterlinearChapter(book, chapter) {
  const targetBook = normalizeInterlinearBook(book);
  const targetCh = String(chapter || '').trim();
  if (!targetBook || !targetCh) return null;

  // 1) Datos importados personalizados tienen máxima prioridad
  for (const ds of customDatasets) {
    const chObj = ds?.books?.[targetBook]?.[targetCh];
    if (chObj && typeof chObj === 'object') {
      return {
        datasetId: ds.id,
        testament: ds.testament === 'OT' ? 'OT' : 'NT',
        lang: ds.lang || (ds.testament === 'OT' ? 'he' : 'grc'),
        dir: ds.dir || (ds.testament === 'OT' ? 'rtl' : 'ltr'),
        title: ds.title || '',
        book: targetBook,
        chapter: targetCh,
        verses: chObj
      };
    }
  }

  // 2) Libro completo STEPBible cargado en caché LRU
  if (loadedBookCache.has(targetBook)) {
    const cached = loadedBookCache.get(targetBook);
    const rawCh = cached.rawChapters?.[targetCh];
    if (rawCh && typeof rawCh === 'object') {
      if (!cached.expandedChapters.has(targetCh)) {
        const expanded = {};
        for (const [vn, arr] of Object.entries(rawCh)) {
          expanded[vn] = expandTupleVerse(arr);
        }
        cached.expandedChapters.set(targetCh, expanded);
      }
      return {
        datasetId: `stepbible-${cached.meta.id}`,
        testament: cached.meta.testament,
        lang: cached.meta.lang,
        dir: cached.meta.dir,
        title: 'STEPBible (CC BY 4.0)',
        book: targetBook,
        chapter: targetCh,
        verses: cached.expandedChapters.get(targetCh)
      };
    }
  }

  // 3) Fallback al prototipo integrado (tests unitarios o carga inicial)
  for (const ds of INTERLINEAR_PROTOTYPE_DATASETS) {
    const chObj = ds?.books?.[targetBook]?.[targetCh];
    if (chObj && typeof chObj === 'object') {
      return {
        datasetId: ds.id,
        testament: ds.testament === 'OT' ? 'OT' : 'NT',
        lang: ds.lang || (ds.testament === 'OT' ? 'he' : 'grc'),
        dir: ds.dir || (ds.testament === 'OT' ? 'rtl' : 'ltr'),
        title: ds.title || '',
        book: targetBook,
        chapter: targetCh,
        verses: chObj
      };
    }
  }
  return null;
}

export function getInterlinearVerse(book, chapter, verse) {
  const ch = getInterlinearChapter(book, chapter);
  if (!ch) return null;
  const words = ch.verses[String(verse)];
  if (!Array.isArray(words)) return null;
  return {
    testament: ch.testament,
    lang: ch.lang,
    dir: ch.dir,
    book: ch.book,
    chapter: ch.chapter,
    verse: String(verse),
    words
  };
}

export function lookupStrong(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return null;
  const entry = STRONG_LEXICON[clean];
  if (entry) return { code: clean, ...entry };
  if (extraStrongLookup) {
    const extra = extraStrongLookup(clean);
    if (extra && !extra.missing) return extra;
  }
  return { code: clean, lemma: '', tr: '', pos: '', es: '', en: '', rv: '' };
}

export function formatStrongDisplay(code) {
  return String(code || '').trim().replace(/^[HG]/i, '');
}

export async function importInterlinearJson(parsed) {
  if (!parsed || typeof parsed !== 'object' || parsed.type !== 'interlinear') {
    throw new Error('El archivo no tiene el formato interlinear esperado.');
  }
  if (!parsed.books || typeof parsed.books !== 'object' || Object.keys(parsed.books).length === 0) {
    throw new Error('El archivo interlineal no contiene libros válidos.');
  }
  const id = String(parsed.id || `custom-il-${Date.now()}`).trim();
  const dataset = {
    id,
    type: 'interlinear',
    testament: parsed.testament === 'OT' ? 'OT' : 'NT',
    lang: parsed.lang || (parsed.testament === 'OT' ? 'he' : 'grc'),
    dir: parsed.dir || (parsed.testament === 'OT' ? 'rtl' : 'ltr'),
    title: parsed.title || id,
    books: parsed.books
  };
  customDatasets = customDatasets.filter((d) => d.id !== id);
  customDatasets.unshift(dataset);
  await idbPut('bibles', `interlinear::${id}`, dataset).catch(() => {});
  return dataset;
}

export async function loadCustomInterlinearFromIdb() {
  try {
    const entries = await idbGetAllEntries('bibles');
    const loaded = [];
    for (const { key, value } of entries) {
      if (String(key).startsWith('interlinear::') && value?.type === 'interlinear' && value?.books) {
        loaded.push(value);
      }
    }
    customDatasets = loaded;
  } catch {
    customDatasets = [];
  }
}

function getWordGloss(word, lang) {
  return lang === 'en' ? word.en || word.es || '' : word.es || word.en || '';
}

function getSelectedComparisonVersions() {
  const all = typeof ilHooks.getAvailableVersions === 'function' ? ilHooks.getAvailableVersions() : [];
  if (!Array.isArray(all) || all.length === 0) return [];

  let ids = Array.isArray(state.interlinear?.compareVersionIds) ? state.interlinear.compareVersionIds : [];
  ids = ids.filter((id) => all.some((v) => v.id === id));

  if (ids.length === 0) {
    const activeFallback = (state.selectedVersionIds || []).filter((id) => all.some((v) => v.id === id)).slice(0, 3);
    ids = activeFallback.length > 0 ? activeFallback : [all[0].id];
    if (state.interlinear) state.interlinear.compareVersionIds = [...ids];
  }
  return ids.map((id) => all.find((v) => v.id === id)).filter(Boolean);
}

function getVerseTranslations(book, chapter, verse) {
  const selected = getSelectedComparisonVersions();
  const out = [];
  for (const ver of selected) {
    let text = '';
    if (typeof ilHooks.getVersionVerseText === 'function') {
      text = ilHooks.getVersionVerseText(ver, book, chapter, verse);
    } else if (typeof ilHooks.getTranslationText === 'function') {
      text = ilHooks.getTranslationText(book, chapter, verse);
    }
    if (text) {
      out.push({
        id: ver.id,
        label: ver.fullName || ver.name || ver.short || ver.id,
        short: ver.short || ver.name || ver.id,
        text
      });
    }
  }
  return out;
}

export function buildWordStudySlide(wordEntry, verseRef, meta = {}, uiLang = getUiLanguage()) {
  const lex = lookupStrong(wordEntry?.s);
  const gloss = getWordGloss(wordEntry, uiLang);
  const def = lex ? (uiLang === 'en' ? lex.en || lex.es : lex.es || lex.en) : '';
  return {
    type: 'wordstudy',
    reference: verseRef || '',
    text: `${wordEntry?.w || ''} — ${gloss}`,
    wordStudy: {
      word: wordEntry?.w || '',
      lemma: lex?.lemma || '',
      translit: wordEntry?.tr || lex?.tr || '',
      strong: wordEntry?.s || '',
      morph: wordEntry?.m || lex?.pos || '',
      morphDesc: decodeMorphology(wordEntry?.m || lex?.pos || '', uiLang),
      gloss,
      definition: def,
      dir: meta.dir || 'ltr',
      lang: meta.lang || 'grc'
    }
  };
}

export function getEffectiveInterlinearStageStyle() {
  const merged = { ...defaultInterlinearStageStyle(), ...(state.interlinear?.stageStyle || {}) };
  if (merged.hebrewFont === 'Noto Serif Hebrew') {
    merged.hebrewFont = 'Frank Ruhl Libre';
  }
  merged.hebrewDir = merged.hebrewDir === 'ltr' ? 'ltr' : 'rtl';
  return merged;
}

export function applyInterlinearFontsToRoot() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const st = getEffectiveInterlinearStageStyle();
  const heb = `'${String(st.hebrewFont || 'Frank Ruhl Libre').replace(/'/g, '')}', 'Frank Ruhl Libre', 'Noto Serif Hebrew', 'Times New Roman', serif`;
  const grc = `'${String(st.greekFont || 'Gentium Plus').replace(/'/g, '')}', 'Gentium Plus', 'EB Garamond', 'Palatino Linotype', Georgia, serif`;
  document.documentElement.style.setProperty('--keryx-font-hebrew', heb);
  document.documentElement.style.setProperty('--keryx-font-greek', grc);
}

let ilPreviewLang = 'OT';

export function renderInterlinearSettingsPreview() {
  const wrap = document.getElementById('ilSettingsPreviewWrap');
  if (!wrap) return;
  const il = state.interlinear || {};
  const st = getEffectiveInterlinearStageStyle();
  const lang = getUiLanguage();
  const isOt = ilPreviewLang !== 'NT';
  const dir = isOt && st.hebrewDir === 'ltr' ? 'ltr' : isOt ? 'rtl' : 'ltr';
  const textLang = isOt ? 'he' : 'grc';
  const hebStack = `'${String(st.hebrewFont || 'Frank Ruhl Libre').replace(/'/g, '')}', 'Frank Ruhl Libre', 'Noto Serif Hebrew', serif`;
  const grcStack = `'${String(st.greekFont || 'Gentium Plus').replace(/'/g, '')}', 'Gentium Plus', 'EB Garamond', serif`;
  const wordFont = isOt ? hebStack : grcStack;
  const wordScale = (Number(st.wordScale) || 100) / 100;
  const metaScale = (Number(st.metaScale) || 100) / 100;
  const wordGapPx = Math.max(4, Math.min(36, Number(st.wordGapPx) || 16));
  const useCustom = Boolean(st.useCustomColors);

  const sampleVerse = isOt
    ? {
        ref: lang === 'en' ? 'Genesis 1:1' : 'Génesis 1:1',
        tr: lang === 'en' ? 'In the beginning God created the heavens and the earth.' : 'En el principio creó Dios los cielos y la tierra.',
        words: [
          { s: '9003', w: 'בְּ', m: 'HR', tr: 'be', gloss: lang === 'en' ? 'in' : 'en' },
          { s: '7225', w: 'רֵאשִׁית', m: 'Ncfsa', tr: 'reshit', gloss: lang === 'en' ? 'beginning' : 'principio' },
          { s: '1254', w: 'בָּרָא', m: 'Vqp3ms', tr: 'bara', gloss: lang === 'en' ? 'created' : 'creó' },
          { s: '430', w: 'אֱלֹהִים', m: 'Ncmpa', tr: 'elohim', gloss: lang === 'en' ? 'God' : 'Dios' }
        ]
      }
    : {
        ref: lang === 'en' ? 'John 3:16' : 'Juan 3:16',
        tr: lang === 'en' ? 'For God so loved the world...' : 'Porque de tal manera amó Dios al mundo...',
        words: [
          { s: '3779', w: 'οὕτως', m: 'ADV', tr: 'houtōs', gloss: lang === 'en' ? 'so' : 'así' },
          { s: '25', w: 'ἠγάπησεν', m: 'V-AAI-3S', tr: 'ēgapēsen', gloss: lang === 'en' ? 'loved' : 'amó' },
          { s: '2316', w: 'θεὸς', m: 'N-NSM', tr: 'theos', gloss: lang === 'en' ? 'God' : 'Dios' },
          { s: '2889', w: 'κόσμον', m: 'N-ASM', tr: 'kosmon', gloss: lang === 'en' ? 'world' : 'mundo' }
        ]
      };

  const wColor = useCustom && st.wordColor ? st.wordColor : '#6ee7b7';
  const sColor = useCustom && st.strongColor ? st.strongColor : '#7dd3fc';
  const mColor = useCustom && st.morphColor ? st.morphColor : '#fcd34d';
  const gColor = useCustom && st.glossColor ? st.glossColor : '#fdba74';

  const colsHtml = sampleVerse.words
    .map(
      (w) => `
      <div style="display:inline-flex;flex-direction:column;align-items:${dir === 'rtl' ? 'flex-end' : 'flex-start'};">
        ${il.showStrong !== false ? `<span dir="ltr" style="font-family:monospace;font-weight:700;font-size:${Math.round(10 * metaScale)}px;color:${escapeHtml(sColor)};line-height:1.1">${escapeHtml(w.s)}</span>` : ''}
        <span dir="${isOt ? 'rtl' : 'ltr'}" lang="${textLang}" style="font-family:${wordFont};font-weight:${isOt ? 400 : 600};font-size:${Math.round((isOt ? 26 : 22) * wordScale)}px;color:${escapeHtml(wColor)};line-height:1.25">${escapeHtml(w.w)}</span>
        ${il.showMorph !== false ? `<span dir="ltr" style="font-family:monospace;font-weight:700;font-size:${Math.round(9 * metaScale)}px;color:${escapeHtml(mColor)};line-height:1.1">${escapeHtml(w.m)}</span>` : ''}
        ${il.showTranslit ? `<span dir="ltr" style="font-family:Inter,sans-serif;font-style:italic;font-size:${Math.round(10 * metaScale)}px;color:#d6d3d1;line-height:1.1">${escapeHtml(w.tr)}</span>` : ''}
        ${il.showGloss !== false ? `<span dir="ltr" style="font-family:Inter,sans-serif;font-weight:600;font-size:${Math.round(11 * metaScale)}px;color:${escapeHtml(gColor)};line-height:1.15;margin-top:2px">${escapeHtml(w.gloss)}</span>` : ''}
      </div>`
    )
    .join('');

  wrap.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:10px;color:#f6f1e9;">
      ${
        st.showTranslation !== false
          ? `<div style="padding:8px 10px;border-radius:8px;background:rgba(255,255,255,0.06);border:1px solid rgba(255,255,255,0.12);">
              <div style="font-size:10px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#dfb98a;margin-bottom:2px">${escapeHtml(sampleVerse.ref)}</div>
              <div style="font-size:12px;line-height:1.35">${escapeHtml(sampleVerse.tr)}</div>
            </div>`
          : ''
      }
      <div dir="${dir}" style="display:flex;flex-wrap:wrap;justify-content:center;gap:${Math.round(wordGapPx * 0.6)}px ${wordGapPx}px;padding:4px 2px;">
        ${colsHtml}
      </div>
    </div>
  `;
}

export function buildInterlinearFullSlide({ book, chapter, verse, words, meta, translations = [], uiLang = getUiLanguage() }) {
  const il = state.interlinear || {};
  const verseRef = `${book} ${chapter}:${verse}`;
  return {
    type: 'interlinear',
    reference: verseRef,
    book: String(book),
    chapter: String(chapter),
    verse: Number(verse),
    text: words.map((w) => cleanOrigWord(w.w)).join(' '),
    interlinear: {
      dir: meta.dir || 'ltr',
      lang: meta.lang || 'grc',
      showStrong: il.showStrong !== false,
      showMorph: il.showMorph !== false,
      showTranslit: Boolean(il.showTranslit),
      showGloss: il.showGloss !== false,
      stageStyle: getEffectiveInterlinearStageStyle(),
      translations: translations.map((tr) => ({ label: tr.short || tr.label, text: tr.text })),
      words: words.map((w) => ({
        s: formatStrongDisplay(w.s),
        strongCode: w.s || '',
        w: cleanOrigWord(w.w),
        m: w.m || '',
        tr: w.tr || '',
        gloss: getWordGloss(w, uiLang)
      }))
    }
  };
}

/* ---------------- Hover Tooltips (estilo LogosKLogos) ---------------- */
export function hideInterlinearTooltip() {
  const tip = document.getElementById('interlinearHoverTooltip');
  if (!tip) return;
  tip.classList.add('hidden');
  tip.innerHTML = '';
}

export function showInterlinearTooltip(kind, targetEl, word, meta) {
  const tip = document.getElementById('interlinearHoverTooltip');
  if (!tip || !targetEl || !word) return;
  const lang = getUiLanguage();
  const lex = lookupStrong(word.s);
  const isRtl = meta?.dir === 'rtl';

  let html = '';
  if (kind === 'morph') {
    const desc = decodeMorphology(word.m || lex?.pos || '', lang);
    if (!desc) return;
    html = `<div class="il-tip-morph">${escapeHtml(desc)}</div>`;
  } else if (kind === 'word') {
    const lemma = lex?.lemma || word.w;
    html = `<div class="il-tip-lemma" dir="${isRtl ? 'rtl' : 'ltr'}" lang="${escapeHtml(meta?.lang || 'grc')}">${escapeHtml(lemma)}</div>`;
  } else if (kind === 'strong') {
    const lemma = lex?.lemma || word.w;
    const tr = lex?.tr || word.tr || '';
    const availableVers = typeof ilHooks.getAvailableVersions === 'function' ? ilHooks.getAvailableVersions() : [];
    const matchVer =
      lang === 'en'
        ? availableVers.find((v) => String(v.language || '').toLowerCase() === 'en')
        : availableVers.find((v) => String(v.language || '').toLowerCase() === 'es') || availableVers[0];
    const verShort = matchVer?.short || (lang === 'en' ? 'KJV / EN' : '');
    const boxLabel = verShort ? t('interlinear.translationLabel', { ver: verShort }) : t('interlinear.glossLabel');
    const rvText = lang === 'en' ? (lex?.kjv || getWordGloss(word, 'en')) : (lex?.rv || getWordGloss(word, 'es'));
    const defText = lex ? (lang === 'en' ? lex.en || lex.es : lex.es || lex.en) : '';
    html = `
      <div class="il-tip-strong">
        <div class="il-tip-strong-head" dir="${isRtl ? 'rtl' : 'ltr'}" lang="${escapeHtml(meta?.lang || 'grc')}">${escapeHtml(lemma)}</div>
        ${tr ? `<div class="il-tip-strong-tr">${escapeHtml(tr)}</div>` : ''}
        <div class="il-tip-strong-box">
          <div class="il-tip-strong-lbl">${escapeHtml(boxLabel)}</div>
          <div class="il-tip-strong-rv">${escapeHtml(rvText)}</div>
          ${defText ? `<div class="il-tip-strong-def">${escapeHtml(defText)}</div>` : ''}
        </div>
      </div>
    `;
  } else {
    return;
  }

  tip.innerHTML = html;
  tip.classList.remove('hidden');

  const rect = targetEl.getBoundingClientRect ? targetEl.getBoundingClientRect() : { left: 100, top: 100, right: 140, bottom: 120, width: 40 };
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;
  const tipW = tip.offsetWidth || (kind === 'strong' ? 230 : 120);
  const tipH = tip.offsetHeight || (kind === 'strong' ? 110 : 32);

  let left = Math.round(rect.left + rect.width / 2 - tipW / 2);
  let top = kind === 'morph' ? Math.round(rect.bottom + 8) : Math.round(rect.top - tipH - 8);

  if (top < 8) top = Math.round(rect.bottom + 8);
  if (top + tipH > vh - 8) top = Math.max(8, Math.round(rect.top - tipH - 8));
  left = Math.max(8, Math.min(vw - tipW - 8, left));

  tip.style.left = `${left}px`;
  tip.style.top = `${top}px`;
}

function renderVersionsBar() {
  const bar = document.getElementById('interlinearVersionsBar');
  if (!bar) return;
  const all = typeof ilHooks.getAvailableVersions === 'function' ? ilHooks.getAvailableVersions() : [];
  bar.innerHTML = '';

  if (!all.length) {
    bar.innerHTML = `<span class="text-[10px] text-alba-ink-3">${escapeHtml(t('interlinear.noVersions'))}</span>`;
    return;
  }

  const label = document.createElement('span');
  label.className = 'text-[10px] font-semibold uppercase tracking-wider text-alba-ink-3 mr-0.5 shrink-0';
  label.textContent = t('interlinear.versionsLabel');
  bar.appendChild(label);

  const selectedIds = new Set(getSelectedComparisonVersions().map((v) => v.id));

  all.forEach((ver) => {
    const active = selectedIds.has(ver.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.dataset.ilVerId = ver.id;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    btn.className = `px-2 py-0.5 rounded-full text-[10px] font-semibold border transition shrink-0 ${
      active
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
        : 'bg-alba-elevated text-alba-ink-2 border-alba-border hover:border-alba-border-strong'
    }`;
    btn.textContent = ver.short || ver.name || ver.id;
    btn.title = ver.fullName || ver.name || ver.id;
    btn.addEventListener('click', () => {
      const cur = Array.isArray(state.interlinear.compareVersionIds) ? [...state.interlinear.compareVersionIds] : [];
      if (cur.includes(ver.id)) {
        if (cur.length <= 1) return; // Mantener al menos 1 versión seleccionada
        state.interlinear.compareVersionIds = cur.filter((id) => id !== ver.id);
      } else {
        if (cur.length >= 3) cur.shift();
        cur.push(ver.id);
        state.interlinear.compareVersionIds = cur;
      }
      saveLocal(state);
      renderInterlinearView();
    });
    bar.appendChild(btn);
  });
}

export function syncInterlinearSettingsCheckboxes() {
  const il = state.interlinear || {};
  const st = getEffectiveInterlinearStageStyle();
  const syncChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };
  syncChk('ilToggleProjectWithFlow', Boolean(il.projectWithInterlinear));
  syncChk('ilToggleStrong', il.showStrong !== false);
  syncChk('ilToggleMorph', il.showMorph !== false);
  syncChk('ilToggleGloss', il.showGloss !== false);
  syncChk('ilToggleTranslit', Boolean(il.showTranslit));
  syncChk('ilShowTranslationAbove', st.showTranslation !== false);
  syncChk('ilUseCustomColors', Boolean(st.useCustomColors));

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && val != null) el.value = String(val);
    return el;
  };
  const hebSel = setVal('ilHebrewFontSelect', st.hebrewFont);
  const grcSel = setVal('ilGreekFontSelect', st.greekFont);
  const dirSel = setVal('ilHebrewDirSelect', st.hebrewDir || 'rtl');
  syncCustomSelectUI(hebSel);
  syncCustomSelectUI(grcSel);
  syncCustomSelectUI(dirSel);
  const wordRng = setVal('ilWordScaleRange', st.wordScale);
  const metaRng = setVal('ilMetaScaleRange', st.metaScale);
  const gapRng = setVal('ilWordGapRange', st.wordGapPx);
  syncCustomSliderUI(wordRng);
  syncCustomSliderUI(metaRng);
  syncCustomSliderUI(gapRng);
  setVal('ilWordColor', st.wordColor);
  setVal('ilStrongColor', st.strongColor);
  setVal('ilMorphColor', st.morphColor);
  setVal('ilGlossColor', st.glossColor);

  const wLbl = document.getElementById('ilWordScaleVal');
  if (wLbl) wLbl.textContent = `${st.wordScale}%`;
  const mLbl = document.getElementById('ilMetaScaleVal');
  if (mLbl) mLbl.textContent = `${st.metaScale}%`;
  const gLbl = document.getElementById('ilWordGapVal');
  if (gLbl) gLbl.textContent = `${st.wordGapPx}px`;

  document.getElementById('ilCustomColorsRow')?.classList.toggle('hidden', !st.useCustomColors);
  applyInterlinearFontsToRoot();
  renderInterlinearSettingsPreview();
}

export function renderLexiconDrawer() {
  const drawer = document.getElementById('interlinearLexiconDrawer');
  if (!drawer) return;
  const sel = state.interlinear?.selectedWord;
  if (!sel || !sel.word || (state.interlinear && state.interlinear.enabled === false && state.activeBibleTab === 'read')) {
    drawer.classList.add('hidden');
    drawer.innerHTML = '';
    return;
  }
  const lang = getUiLanguage();
  const w = sel.word;
  const lex = lookupStrong(w.s);
  const gloss = getWordGloss(w, lang);
  const def = lex ? (lang === 'en' ? lex.en || lex.es : lex.es || lex.en) : '';
  const morphDesc = decodeMorphology(w.m || lex?.pos || '', lang);
  const isRtl = sel.meta?.dir === 'rtl';

  drawer.classList.remove('hidden');
  drawer.innerHTML = `
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0 flex-1">
        <div class="flex items-center flex-wrap gap-1.5">
          <span class="interlinear-glyph is-drawer ${isRtl ? 'is-hebrew' : 'is-greek'}" dir="${isRtl ? 'rtl' : 'ltr'}" lang="${escapeHtml(sel.meta?.lang || 'grc')}">${escapeHtml(w.w)}</span>
          ${w.s ? `<span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-700 dark:text-sky-300 text-[10px] font-mono font-bold">${escapeHtml(w.s)}</span>` : ''}
          <span class="text-[11px] font-mono italic text-alba-ink-3">${escapeHtml(w.tr || '')}</span>
          ${w.m ? `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300">${escapeHtml(w.m)}</span>` : ''}
        </div>
        ${morphDesc ? `<p class="text-[10px] font-medium text-sky-700 dark:text-sky-400 mt-0.5">${escapeHtml(morphDesc)}</p>` : ''}
        <p class="text-xs font-semibold text-alba-ink mt-0.5">${escapeHtml(gloss)}${lex?.lemma && lex.lemma !== w.w ? ` <span class="font-normal text-alba-ink-3">(${escapeHtml(t('interlinear.lemma'))}: <span class="interlinear-glyph" dir="${isRtl ? 'rtl' : 'ltr'}">${escapeHtml(lex.lemma)}</span>)</span>` : ''}</p>
        ${def ? `<p class="text-[11px] text-alba-ink-2 leading-snug mt-0.5">${escapeHtml(def)}</p>` : ''}
      </div>
      <button type="button" data-il-close-lex aria-label="${escapeHtml(t('common.close'))}" class="p-1 rounded hover:bg-alba-hover text-alba-ink-3 shrink-0">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    </div>
    <div class="flex items-center flex-wrap gap-1.5 pt-1">
      <button type="button" data-il-proj-word class="px-2.5 py-1 rounded-lg bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[11px] font-semibold">
        ${escapeHtml(t('interlinear.projectWord'))}
      </button>
      ${
        w.s
          ? `<button type="button" data-il-open-dict class="px-2.5 py-1 rounded-lg bg-alba-elevated hover:bg-alba-hover border border-alba-accent/50 text-alba-accent text-[11px] font-semibold">
              ${escapeHtml(t('strong.openInDict'))}
            </button>`
          : ''
      }
      <span class="ml-auto text-[10px] font-mono text-alba-ink-3">${escapeHtml(sel.verseRef || '')}</span>
    </div>
  `;

  drawer.querySelector('[data-il-close-lex]')?.addEventListener('click', () => {
    state.interlinear.selectedWord = null;
    renderLexiconDrawer();
    document.querySelectorAll('.il-col.is-selected').forEach((el) => el.classList.remove('is-selected'));
  });
  drawer.querySelector('[data-il-proj-word]')?.addEventListener('click', () => {
    const sl = buildWordStudySlide(w, sel.verseRef, sel.meta, getUiLanguage());
    if (ilHooks.onProjectSlide) ilHooks.onProjectSlide(sl, { navSource: 'bible' });
  });
  drawer.querySelector('[data-il-open-dict]')?.addEventListener('click', () => {
    hideInterlinearTooltip();
    if (w.s && typeof ilHooks.onOpenStrongDict === 'function') {
      ilHooks.onOpenStrongDict(w.s, {
        testament: sel.meta?.testament || (String(w.s).startsWith('H') ? 'OT' : 'NT'),
        book: sel.book || state.selectedBook || state.interlinear.book,
        chapter: sel.chapter || state.selectedChapter || state.interlinear.chapter,
        verse: sel.verse || '',
        verseRef: sel.verseRef || ''
      });
    }
  });
}

export function buildInterlinearWordFlowElement(bookName, chapterNum, verseNum, { onSelectWord, onOpenStrong } = {}) {
  const ch = getInterlinearChapter(bookName, chapterNum);
  const words = ch?.verses?.[String(verseNum)];
  if (!ch || !Array.isArray(words) || words.length === 0) return null;

  const il = state.interlinear || {};
  const lang = getUiLanguage();
  const isRtl = ch.dir === 'rtl';
  const verseRef = `${ch.book} ${ch.chapter}:${verseNum}`;
  const meta = { dir: ch.dir, lang: ch.lang, testament: ch.testament };

  const wrap = document.createElement('div');
  wrap.className = 'il-inline-wrap';
  wrap.dataset.ilVerse = verseRef;
  wrap.addEventListener('click', (e) => e.stopPropagation());

  const badge = document.createElement('div');
  badge.className = 'flex items-center justify-between gap-2 mb-1';
  badge.innerHTML = `<span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-alba-inset text-alba-ink-3 uppercase">${isRtl ? 'BHS · עברית' : 'SBLGNT · Ελληνικά'}</span>`;
  wrap.appendChild(badge);

  const flowDir = isRtl && getEffectiveInterlinearStageStyle().hebrewDir === 'ltr' ? 'ltr' : isRtl ? 'rtl' : 'ltr';
  const grid = document.createElement('div');
  grid.className = 'il-word-flow';
  grid.setAttribute('dir', flowDir);

  words.forEach((w, idx) => {
    const isSelected =
      il.selectedWord?.verseRef === verseRef && il.selectedWord?.wordIdx === idx;

    const col = document.createElement('div');
    col.className = `il-col ${isSelected ? 'is-selected' : ''}`;
    col.dataset.ilWordIdx = String(idx);
    col.setAttribute('role', 'button');
    col.setAttribute('tabindex', '0');

    const strongNum = formatStrongDisplay(w.s);
    col.innerHTML = `
      ${il.showStrong !== false && strongNum ? `<button type="button" class="il-strong" data-il-hover="strong" data-il-strong-code="${escapeHtml(w.s)}" title="${escapeHtml(t('strong.clickToOpenDict'))}" dir="ltr">${escapeHtml(strongNum)}</button>` : ''}
      <span class="il-word ${isRtl ? 'is-hebrew' : 'is-greek'}" dir="${isRtl ? 'rtl' : 'ltr'}" data-il-hover="word" lang="${escapeHtml(ch.lang)}">${escapeHtml(cleanOrigWord(w.w))}</span>
      ${il.showMorph !== false && w.m ? `<span class="il-morph" data-il-hover="morph" dir="ltr">${escapeHtml(w.m)}</span>` : ''}
      ${il.showTranslit && w.tr ? `<span class="il-tr" dir="ltr">${escapeHtml(w.tr)}</span>` : ''}
      ${il.showGloss !== false ? `<span class="il-gloss" dir="ltr">${escapeHtml(getWordGloss(w, lang))}</span>` : ''}
    `;

    col.querySelector('.il-strong')?.addEventListener('click', (e) => {
      e.stopPropagation();
      hideInterlinearTooltip();
      if (!w.s) return;
      const ctx = {
        testament: ch.testament,
        book: ch.book,
        chapter: ch.chapter,
        verse: String(verseNum),
        verseRef
      };
      if (typeof onOpenStrong === 'function') {
        onOpenStrong(w.s, ctx);
      } else if (typeof ilHooks.onOpenStrongDict === 'function') {
        ilHooks.onOpenStrongDict(w.s, ctx);
      }
    });

    col.querySelectorAll('[data-il-hover]').forEach((part) => {
      const kind = part.dataset.ilHover;
      part.addEventListener('pointerenter', () => showInterlinearTooltip(kind, part, w, meta));
      part.addEventListener('pointerleave', hideInterlinearTooltip);
      part.addEventListener('mouseenter', () => showInterlinearTooltip(kind, part, w, meta));
      part.addEventListener('mouseleave', hideInterlinearTooltip);
    });

    const selectWord = (e) => {
      if (e) e.stopPropagation();
      hideInterlinearTooltip();
      state.interlinear.selectedWord = {
        verseRef,
        book: ch.book,
        chapter: ch.chapter,
        verse: String(verseNum),
        wordIdx: idx,
        word: w,
        meta
      };
      document.querySelectorAll('.il-col.is-selected').forEach((el) => el.classList.remove('is-selected'));
      col.classList.add('is-selected');
      renderLexiconDrawer();
      if (typeof onSelectWord === 'function') {
        onSelectWord(state.interlinear.selectedWord);
      }
    };

    col.addEventListener('click', selectWord);
    col.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        selectWord(e);
      }
    });

    grid.appendChild(col);
  });

  wrap.appendChild(grid);
  return wrap;
}

export function renderInterlinearView() {
  hideInterlinearTooltip();
  const il = state.interlinear;
  if (!il) return;
  const lang = getUiLanguage();
  const catalog = getInterlinearCatalog();
  const activeTestament = il.testament === 'OT' ? 'OT' : 'NT';

  document.querySelectorAll('[data-il-testament]').forEach((btn) => {
    const active = btn.dataset.ilTestament === activeTestament;
    btn.className = `flex-1 px-2 py-1 rounded-md text-[11px] font-semibold transition ${
      active ? 'bg-alba-elevated text-alba-ink shadow-sm' : 'text-alba-ink-3 hover:text-alba-ink'
    }`;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  renderVersionsBar();

  const list = catalog[activeTestament] || [];
  let current = getInterlinearChapter(il.book, il.chapter);
  if (current && current.testament !== activeTestament) {
    current = null;
  }
  const selectedBookEntry =
    list.find((p) => p.book === (current?.book || il.book)) || list[0] || null;

  if (selectedBookEntry && !current) {
    il.book = selectedBookEntry.book;
    il.chapter = String(selectedBookEntry.chapters?.includes(Number(il.chapter)) ? il.chapter : (selectedBookEntry.chapters?.[0] || 1));
    current = getInterlinearChapter(il.book, il.chapter);
    // Si tenemos el manifest completo pero el libro aún no está en caché LRU, cargarlo bajo demanda
    if (!current && ilManifest && !loadedBookCache.has(il.book) && !loadingBookPromises.has(il.book)) {
      ensureInterlinearBookLoaded(il.book).then((ok) => {
        if (ok) renderInterlinearView();
      });
    }
  }

  const bookSel = document.getElementById('ilBookSelect');
  const chSel = document.getElementById('ilChapterSelect');
  if (bookSel) {
    bookSel.innerHTML = '';
    const uniqueBooks = [];
    const seenB = new Set();
    list.forEach((p) => {
      if (seenB.has(p.book)) return;
      seenB.add(p.book);
      uniqueBooks.push(p);
    });
    uniqueBooks.forEach((p) => {
      const opt = document.createElement('option');
      opt.value = p.book;
      opt.textContent = lang === 'en' ? (ENGLISH_BOOK_NAMES[p.book] || p.book) : p.book;
      bookSel.appendChild(opt);
    });
    if (selectedBookEntry) bookSel.value = selectedBookEntry.book;
    syncCustomSelectUI(bookSel);
  }
  if (chSel && selectedBookEntry) {
    chSel.innerHTML = '';
    const chList =
      Array.isArray(selectedBookEntry.chapters) && selectedBookEntry.chapters.length > 0
        ? selectedBookEntry.chapters
        : list.filter((p) => p.book === selectedBookEntry.book).map((p) => Number(p.chapter));
    [...new Set(chList)].sort((a, b) => a - b).forEach((chNum) => {
      const opt = document.createElement('option');
      opt.value = String(chNum);
      opt.textContent = String(chNum);
      chSel.appendChild(opt);
    });
    chSel.value = String(il.chapter || chList[0] || 1);
    syncCustomSelectUI(chSel);
  }

  const pillsBox = document.getElementById('interlinearPassagePills');
  if (pillsBox) {
    pillsBox.classList.toggle('hidden', Boolean(ilManifest));
    pillsBox.innerHTML = '';
    if (!ilManifest) {
      list.forEach((p) => {
        const active = current && p.book === current.book && p.chapter === current.chapter;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold border transition ${
          active
            ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
            : 'bg-alba-elevated text-alba-ink-2 border-alba-border hover:border-alba-border-strong'
        }`;
        btn.textContent = `${p.book} ${p.chapter}:${p.rangeLabel}`;
        btn.addEventListener('click', () => {
          il.book = p.book;
          il.chapter = p.chapter;
          il.selectedWord = null;
          renderInterlinearView();
        });
        pillsBox.appendChild(btn);
      });
    }
  }

  const syncChk = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(val);
  };
  syncChk('ilToggleStrong', il.showStrong !== false);
  syncChk('ilToggleMorph', il.showMorph !== false);
  syncChk('ilToggleGloss', il.showGloss !== false);
  syncChk('ilToggleTranslit', Boolean(il.showTranslit));

  const container = document.getElementById('interlinearVersesContainer');
  if (!container) return;
  container.innerHTML = '';

  if (!current) {
    container.innerHTML = `<p class="text-xs text-alba-ink-3 text-center py-8">${escapeHtml(t('interlinear.notAvailable'))}</p>`;
    renderLexiconDrawer();
    return;
  }

  const verseNums = Object.keys(current.verses).sort((a, b) => Number(a) - Number(b));
  const isRtl = current.dir === 'rtl';

  verseNums.forEach((vn) => {
    const words = current.verses[vn] || [];
    const verseRef = `${current.book} ${current.chapter}:${vn}`;
    const translations = getVerseTranslations(current.book, current.chapter, vn);

    const card = document.createElement('div');
    card.className = 'rounded-xl p-2.5 border bg-alba-elevated border-alba-border space-y-2';
    card.dataset.ilVerse = verseRef;

    const header = document.createElement('div');
    header.className = 'flex items-center justify-between gap-2 flex-wrap';
    header.innerHTML = `
      <div class="flex items-center gap-1.5 min-w-0">
        <span class="text-xs font-bold text-alba-accent">${escapeHtml(verseRef)}</span>
        <span class="text-[9px] font-mono px-1.5 py-0.5 rounded bg-alba-inset text-alba-ink-3 uppercase">${isRtl ? 'BHS · עברית' : 'SBLGNT · Ελληνικά'}</span>
      </div>
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" data-il-proj-verse class="px-2 py-0.5 rounded-md bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[10px] font-semibold">
          ${escapeHtml(t('interlinear.projectFull'))}
        </button>
        <button type="button" data-il-add-verse class="px-2 py-0.5 rounded-md bg-alba-inset hover:bg-alba-hover border border-alba-border text-[10px] font-semibold text-alba-ink">
          + ${escapeHtml(t('section.sermon'))}
        </button>
      </div>
    `;
    const makeFullSlide = () =>
      buildInterlinearFullSlide({
        book: current.book,
        chapter: current.chapter,
        verse: vn,
        words,
        meta: { dir: current.dir, lang: current.lang, testament: current.testament },
        translations,
        uiLang: getUiLanguage()
      });

    header.querySelector('[data-il-proj-verse]')?.addEventListener('click', () => {
      if (ilHooks.onProjectSlide) ilHooks.onProjectSlide(makeFullSlide(), { navSource: 'bible' });
    });
    header.querySelector('[data-il-add-verse]')?.addEventListener('click', () => {
      if (ilHooks.onAddSlide) ilHooks.onAddSlide(makeFullSlide());
    });
    card.appendChild(header);

    // Traducciones contrastadas (1, 2 o 3 columnas arriba del interlineal)
    if (translations.length > 0) {
      const trGrid = document.createElement('div');
      const cols =
        translations.length === 1
          ? 'grid-cols-1'
          : translations.length === 2
            ? 'grid-cols-1 sm:grid-cols-2'
            : 'grid-cols-1 sm:grid-cols-3';
      trGrid.className = `grid ${cols} gap-1.5 pb-2 border-b border-alba-border`;
      translations.forEach((tr) => {
        const box = document.createElement('div');
        box.className = 'rounded-lg px-2.5 py-1.5 bg-alba-inset/70 border border-alba-border';
        box.innerHTML = `
          <span class="block text-[9px] font-bold uppercase tracking-wider text-alba-accent mb-0.5">${escapeHtml(tr.label)}</span>
          <p class="text-xs text-alba-ink leading-relaxed">${escapeHtml(tr.text)}</p>
        `;
        trGrid.appendChild(box);
      });
      card.appendChild(trGrid);
    }

    // Flujo interlineal limpio estilo LogosKLogos
    const flowDir = isRtl && getEffectiveInterlinearStageStyle().hebrewDir === 'ltr' ? 'ltr' : isRtl ? 'rtl' : 'ltr';
    const grid = document.createElement('div');
    grid.className = 'il-word-flow';
    grid.setAttribute('dir', flowDir);

    words.forEach((w, idx) => {
      const isSelected =
        il.selectedWord?.verseRef === verseRef && il.selectedWord?.wordIdx === idx;
      const meta = { dir: current.dir, lang: current.lang, testament: current.testament };

      const col = document.createElement('div');
      col.className = `il-col ${isSelected ? 'is-selected' : ''}`;
      col.dataset.ilWordIdx = String(idx);
      col.setAttribute('role', 'button');
      col.setAttribute('tabindex', '0');

      const strongNum = formatStrongDisplay(w.s);
      col.innerHTML = `
        ${il.showStrong !== false && strongNum ? `<button type="button" class="il-strong" data-il-hover="strong" data-il-strong-code="${escapeHtml(w.s)}" title="${escapeHtml(t('strong.clickToOpenDict'))}" dir="ltr">${escapeHtml(strongNum)}</button>` : ''}
        <span class="il-word ${isRtl ? 'is-hebrew' : 'is-greek'}" dir="${isRtl ? 'rtl' : 'ltr'}" data-il-hover="word" lang="${escapeHtml(current.lang)}">${escapeHtml(w.w)}</span>
        ${il.showMorph !== false && w.m ? `<span class="il-morph" data-il-hover="morph" dir="ltr">${escapeHtml(w.m)}</span>` : ''}
        ${il.showTranslit && w.tr ? `<span class="il-tr" dir="ltr">${escapeHtml(w.tr)}</span>` : ''}
        ${il.showGloss !== false ? `<span class="il-gloss" dir="ltr">${escapeHtml(getWordGloss(w, lang))}</span>` : ''}
      `;

      // Clic en código Strong abre el Diccionario Strong sin seleccionar solo el drawer
      col.querySelector('.il-strong')?.addEventListener('click', (e) => {
        e.stopPropagation();
        hideInterlinearTooltip();
        if (w.s && typeof ilHooks.onOpenStrongDict === 'function') {
          ilHooks.onOpenStrongDict(w.s, {
            testament: current.testament,
            book: current.book,
            chapter: current.chapter,
            verse: vn,
            verseRef
          });
        }
      });

      // Hover interactivo por capa (Strong azul / palabra roja / morfología azul)
      col.querySelectorAll('[data-il-hover]').forEach((part) => {
        const kind = part.dataset.ilHover;
        part.addEventListener('pointerenter', () => showInterlinearTooltip(kind, part, w, meta));
        part.addEventListener('pointerleave', hideInterlinearTooltip);
        part.addEventListener('mouseenter', () => showInterlinearTooltip(kind, part, w, meta));
        part.addEventListener('mouseleave', hideInterlinearTooltip);
      });

      const selectWord = () => {
        hideInterlinearTooltip();
        il.selectedWord = { verseRef, book: current.book, chapter: current.chapter, verse: vn, wordIdx: idx, word: w, meta };
        renderInterlinearView();
      };
      col.addEventListener('click', selectWord);
      col.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectWord();
        }
      });

      grid.appendChild(col);
    });

    card.appendChild(grid);
    container.appendChild(card);
  });

  renderLexiconDrawer();
}

export function bindInterlinearEvents(hooks = {}) {
  ilHooks = { ...ilHooks, ...hooks };

  document.querySelectorAll('[data-il-testament]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.interlinear.testament = btn.dataset.ilTestament === 'OT' ? 'OT' : 'NT';
      state.interlinear.selectedWord = null;
      renderInterlinearView();
    });
  });

  const notifyStyleChanged = () => {
    saveLocal(state);
    applyInterlinearFontsToRoot();
    renderInterlinearSettingsPreview();
    if (typeof ilHooks.onRenderRead === 'function') ilHooks.onRenderRead();
    if (typeof ilHooks.onStyleChanged === 'function') ilHooks.onStyleChanged();
  };

  const bindToggle = (id, key) => {
    document.getElementById(id)?.addEventListener('change', (e) => {
      state.interlinear[key] = Boolean(e.target.checked);
      notifyStyleChanged();
    });
  };
  bindToggle('ilToggleProjectWithFlow', 'projectWithInterlinear');
  bindToggle('ilToggleStrong', 'showStrong');
  bindToggle('ilToggleMorph', 'showMorph');
  bindToggle('ilToggleGloss', 'showGloss');
  bindToggle('ilToggleTranslit', 'showTranslit');

  const ensureStageStyle = () => {
    if (!state.interlinear.stageStyle) state.interlinear.stageStyle = defaultInterlinearStageStyle();
    return state.interlinear.stageStyle;
  };
  document.getElementById('ilHebrewFontSelect')?.addEventListener('change', (e) => {
    ensureStageStyle().hebrewFont = e.target.value;
    notifyStyleChanged();
  });
  document.getElementById('ilGreekFontSelect')?.addEventListener('change', (e) => {
    ensureStageStyle().greekFont = e.target.value;
    notifyStyleChanged();
  });
  document.getElementById('ilHebrewDirSelect')?.addEventListener('change', (e) => {
    ensureStageStyle().hebrewDir = e.target.value === 'ltr' ? 'ltr' : 'rtl';
    notifyStyleChanged();
  });
  const bindRange = (id, key, labelId, suffix) => {
    document.getElementById(id)?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      ensureStageStyle()[key] = val;
      const lbl = document.getElementById(labelId);
      if (lbl) lbl.textContent = `${val}${suffix}`;
      notifyStyleChanged();
    });
  };
  bindRange('ilWordScaleRange', 'wordScale', 'ilWordScaleVal', '%');
  bindRange('ilMetaScaleRange', 'metaScale', 'ilMetaScaleVal', '%');
  bindRange('ilWordGapRange', 'wordGapPx', 'ilWordGapVal', 'px');

  document.getElementById('ilShowTranslationAbove')?.addEventListener('change', (e) => {
    ensureStageStyle().showTranslation = Boolean(e.target.checked);
    notifyStyleChanged();
  });
  document.getElementById('ilUseCustomColors')?.addEventListener('change', (e) => {
    ensureStageStyle().useCustomColors = Boolean(e.target.checked);
    document.getElementById('ilCustomColorsRow')?.classList.toggle('hidden', !e.target.checked);
    notifyStyleChanged();
  });
  ['Word', 'Strong', 'Morph', 'Gloss'].forEach((name) => {
    const key = `${name.toLowerCase()}Color`;
    document.getElementById(`il${name}Color`)?.addEventListener('input', (e) => {
      ensureStageStyle()[key] = e.target.value;
      notifyStyleChanged();
    });
  });
  document.getElementById('btnResetInterlinearStyle')?.addEventListener('click', () => {
    state.interlinear.stageStyle = defaultInterlinearStageStyle();
    syncInterlinearSettingsCheckboxes();
    notifyStyleChanged();
  });
  document.querySelectorAll('[data-il-preview-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ilPreviewLang = btn.dataset.ilPreviewLang === 'NT' ? 'NT' : 'OT';
      document.querySelectorAll('[data-il-preview-lang]').forEach((b) => {
        const active = b.dataset.ilPreviewLang === ilPreviewLang;
        b.className = active
          ? 'px-2 py-0.5 rounded-md text-[10px] font-semibold bg-alba-elevated text-alba-ink shadow-sm'
          : 'px-2 py-0.5 rounded-md text-[10px] font-semibold text-alba-ink-3 hover:text-alba-ink';
      });
      renderInterlinearSettingsPreview();
    });
  });

  document.getElementById('ilBookSelect')?.addEventListener('change', async (e) => {
    const nextBook = e.target.value;
    if (!nextBook) return;
    state.interlinear.book = nextBook;
    state.interlinear.selectedWord = null;
    const cat = getInterlinearCatalog();
    const list = cat[state.interlinear.testament === 'OT' ? 'OT' : 'NT'] || [];
    const meta = list.find((p) => p.book === nextBook);
    state.interlinear.chapter = String(meta?.chapters?.[0] || meta?.chapter || 1);
    await ensureInterlinearBookLoaded(nextBook);
    renderInterlinearView();
  });

  document.getElementById('ilChapterSelect')?.addEventListener('change', async (e) => {
    const nextCh = e.target.value;
    if (!nextCh) return;
    state.interlinear.chapter = String(nextCh);
    state.interlinear.selectedWord = null;
    await ensureInterlinearBookLoaded(state.interlinear.book);
    renderInterlinearView();
  });

  const stepChapter = async (delta) => {
    const chSel = document.getElementById('ilChapterSelect');
    if (!chSel || !chSel.options.length) return;
    const nextIdx = Math.max(0, Math.min(chSel.options.length - 1, chSel.selectedIndex + delta));
    if (nextIdx === chSel.selectedIndex) return;
    state.interlinear.chapter = chSel.options[nextIdx].value;
    state.interlinear.selectedWord = null;
    await ensureInterlinearBookLoaded(state.interlinear.book);
    renderInterlinearView();
  };
  document.getElementById('btnIlChPrev')?.addEventListener('click', () => stepChapter(-1));
  document.getElementById('btnIlChNext')?.addEventListener('click', () => stepChapter(1));

  document.getElementById('btnInterlinearSyncRead')?.addEventListener('click', async () => {
    const targetBook = normalizeInterlinearBook(state.selectedBook);
    const targetCh = String(state.selectedChapter || '1');
    if (ilManifest) {
      await ensureInterlinearBookLoaded(targetBook);
    }
    const ch = getInterlinearChapter(targetBook, targetCh);
    if (!ch) {
      showToast(t('interlinear.syncNotFound'), 'warning');
      return;
    }
    state.interlinear.testament = ch.testament;
    state.interlinear.book = ch.book;
    state.interlinear.chapter = ch.chapter;
    state.interlinear.selectedWord = null;
    renderInterlinearView();
  });

  document.getElementById('interlinearVersesContainer')?.addEventListener('scroll', hideInterlinearTooltip);
}

export async function jumpToInterlinearVerse({ testament, book, chapter, verse } = {}) {
  const targetBook = normalizeInterlinearBook(book);
  if (ilManifest) {
    await ensureInterlinearBookLoaded(targetBook);
  }
  const ch = getInterlinearChapter(targetBook, chapter);
  if (!ch) return false;
  state.interlinear.testament = testament || ch.testament;
  state.interlinear.book = ch.book;
  state.interlinear.chapter = ch.chapter;
  state.interlinear.selectedWord = null;
  state.activeBibleTab = 'interlinear';
  renderInterlinearView();
  if (verse != null) {
    const card = document.querySelector(`[data-il-verse="${ch.book} ${ch.chapter}:${verse}"]`);
    card?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }
  return true;
}
