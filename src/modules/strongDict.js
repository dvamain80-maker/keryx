import { ENGLISH_BOOK_NAMES, formatSmartReference } from '../config/bibleCatalog.js';
import { STRONG_LEXICON } from '../config/interlinearSamples.js';
import { getUiLanguage, t } from '../core/i18n.js';
import { platform } from '../core/platform.js';
import { state } from '../core/state.js';
import { idbGetAllEntries, idbPut } from '../core/storage.js';
import { escapeHtml, normalize } from '../core/utils.js';
import {
  buildWordStudySlide,
  getAllInterlinearDatasets,
  getInterlinearManifest,
  loadInterlinearManifest,
  setInterlinearLexiconLookup
} from './interlinear.js';

const OCC_PAGE_SIZE = 25;
const DICT_LIST_PAGE_SIZE = 50;
let customStrongLexicon = {};
const bundledLexicons = { H: null, G: null };
const bundledOcc = { H: null, G: null };
const loadingLexPromises = { H: null, G: null };
let expandedOccLimits = new Map(); // bookName -> max verses shown
let openOccBooks = new Set(); // libros actualmente expandidos en "Dónde aparece"
let lastRenderedOccCode = '';
let sdHooks = {
  onProjectSlide: null,
  onAddSlide: null,
  getPrimaryVerseText: null,
  onJumpToInterlinearVerse: null,
  onBackToInterlinear: null,
  onActivateStrongTab: null
};

function expandStepLexEntry(tuple) {
  if (!Array.isArray(tuple)) return tuple;
  if (tuple.length >= 11) {
    const [lemma, tr, pos, pronEn, derivEn, defEn, kjvEn, pronEs, derivEs, defEs, rvEs] = tuple;
    return {
      lemma: lemma || '',
      tr: tr || '',
      pos: pos || '',
      pronEn: pronEn || tr || '',
      derivEn: derivEn || '',
      en: defEn || kjvEn || '',
      kjv: kjvEn || '',
      pronEs: pronEs || pronEn || tr || '',
      derivEs: derivEs || '',
      es: defEs || rvEs || '',
      rv: rvEs || '',
      pron: pronEn || tr || ''
    };
  }
  const [lemma, tr, pos, gloss, def] = tuple;
  return {
    lemma: lemma || '',
    tr: tr || '',
    pron: tr || '',
    pronEn: tr || '',
    pronEs: tr || '',
    pos: pos || '',
    es: def || gloss || '',
    en: def || gloss || '',
    rv: gloss || '',
    kjv: gloss || ''
  };
}

function linkifyStrongRefs(text) {
  const escaped = escapeHtml(text || '');
  return escaped.replace(/\b([HG])0*(\d+)\b/g, (_, p, n) => {
    const code = `${p.toUpperCase()}${Number(n)}`;
    return `<button type="button" class="strong-inline-ref" data-sd-ref="${code}">${code}</button>`;
  });
}

function getMergedLexicon() {
  const out = {};
  if (bundledLexicons.H) Object.assign(out, bundledLexicons.H);
  if (bundledLexicons.G) Object.assign(out, bundledLexicons.G);
  Object.assign(out, STRONG_LEXICON, customStrongLexicon);
  return out;
}

export async function ensureFullStrongLexiconLoaded(langPrefix = 'H') {
  const prefix = langPrefix === 'G' ? 'G' : 'H';
  if (bundledLexicons[prefix] && bundledOcc[prefix]) return true;
  if (loadingLexPromises[prefix]) return loadingLexPromises[prefix];

  loadingLexPromises[prefix] = (async () => {
    await loadInterlinearManifest();
    const [lexRaw, occRaw] = await Promise.all([
      bundledLexicons[prefix] ? null : platform.readBundledInterlinear(`strong-${prefix}.json`),
      bundledOcc[prefix] ? null : platform.readBundledInterlinear(`occ-${prefix}.json`)
    ]);
    if (lexRaw) {
      try {
        const parsed = JSON.parse(lexRaw);
        const expanded = {};
        for (const [k, v] of Object.entries(parsed)) {
          expanded[k] = expandStepLexEntry(v);
        }
        bundledLexicons[prefix] = expanded;
      } catch {
        // ignore invalid JSON
      }
    }
    if (occRaw) {
      try {
        bundledOcc[prefix] = JSON.parse(occRaw);
      } catch {
        // ignore invalid JSON
      }
    }
    return Boolean(bundledLexicons[prefix]);
  })().finally(() => {
    loadingLexPromises[prefix] = null;
  });

  return loadingLexPromises[prefix];
}

// Exponer el diccionario completo de STEPBible al módulo interlineal (tooltips/drawer)
setInterlinearLexiconLookup((code) => {
  const clean = String(code || '').trim().toUpperCase();
  const prefix = clean.startsWith('G') ? 'G' : 'H';
  if (STRONG_LEXICON[clean]) return { code: clean, ...STRONG_LEXICON[clean] };
  if (customStrongLexicon[clean]) return { code: clean, ...customStrongLexicon[clean] };
  if (bundledLexicons[prefix]?.[clean]) return { code: clean, ...bundledLexicons[prefix][clean] };
  return null;
});

export function normalizeStrongCode(rawCode, fallbackLang = 'H') {
  const clean = String(rawCode || '').trim().toUpperCase();
  if (!clean) return '';
  if (/^[HG]\d+$/.test(clean)) return clean;
  const digits = clean.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const prefix = fallbackLang === 'G' ? 'G' : 'H';
  return `${prefix}${Number(digits)}`;
}

function parseStrongCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  const m = clean.match(/^([HG])(\d+)$/);
  if (!m) return { lang: 'H', num: 0, code: clean };
  return { lang: m[1], num: Number(m[2]), code: `${m[1]}${Number(m[2])}` };
}

export function getSortedStrongEntries(langPrefix = 'H') {
  const prefix = langPrefix === 'G' ? 'G' : 'H';
  const merged = getMergedLexicon();
  return Object.entries(merged)
    .filter(([code]) => code.startsWith(prefix) && /^[HG]\d+$/.test(code))
    .map(([code, entry]) => ({
      code,
      num: Number(code.slice(1)),
      lang: prefix,
      ...entry
    }))
    .sort((a, b) => a.num - b.num);
}

export function lookupStrongFull(code) {
  const norm = normalizeStrongCode(code, state.strongDict?.testament || 'H');
  if (!norm) return null;
  const entry = getMergedLexicon()[norm];
  const { lang, num } = parseStrongCode(norm);
  if (!entry) return { code: norm, lang, num, missing: true };
  return { code: norm, lang, num, ...entry };
}

export function searchStrongEntries(query, langPrefix = null) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const normQ = normalize(raw).replace(/^#/, '');
  if (!normQ) return [];

  let targetLang = langPrefix;
  const explicitMatch = normQ.match(/^([hg])\s*(\d+)$/);
  const numericOnly = normQ.match(/^(\d+)$/);
  if (explicitMatch) {
    targetLang = explicitMatch[1].toUpperCase();
  }

  const merged = getMergedLexicon();
  const results = [];
  for (const [code, entry] of Object.entries(merged)) {
    if (!/^[HG]\d+$/.test(code)) continue;
    const { lang, num } = parseStrongCode(code);
    if (targetLang && lang !== targetLang) continue;

    let score = 0;
    if (explicitMatch && code === `${explicitMatch[1].toUpperCase()}${Number(explicitMatch[2])}`) {
      score = 100;
    } else if (numericOnly && num === Number(numericOnly[1])) {
      score = 95;
    } else if (String(num).startsWith(normQ)) {
      score = 70;
    } else {
      const hay = normalize([
        code,
        entry.lemma || '',
        entry.tr || '',
        entry.pron || '',
        entry.es || '',
        entry.en || '',
        entry.rv || '',
        entry.kjv || '',
        entry.derivEs || '',
        entry.derivEn || ''
      ].join(' '));
      if (hay.includes(normQ)) score = 50;
    }

    if (score > 0) {
      results.push({ code, lang, num, score, ...entry });
    }
  }

  return results
    .sort((a, b) => b.score - a.score || a.num - b.num)
    .slice(0, 30);
}

export function computeStrongOccurrences(strongCode) {
  const norm = normalizeStrongCode(strongCode, state.strongDict?.testament || 'H');
  if (!norm) return { totalCount: 0, verseCount: 0, bookCount: 0, books: [] };

  const prefix = norm.startsWith('G') ? 'G' : 'H';
  const manifest = getInterlinearManifest();
  const occIndex = bundledOcc[prefix];

  // Ruta rápida O(1) usando el índice invertido precomputado de STEPBible
  if (occIndex && manifest?.books?.length) {
    const rows = occIndex[norm];
    if (!Array.isArray(rows) || rows.length === 0) {
      return { totalCount: 0, verseCount: 0, bookCount: 0, books: [] };
    }
    const bookMap = new Map();
    let totalCount = 0;
    let verseCount = 0;
    for (const [bIdx, ch, v, cnt] of rows) {
      const bMeta = manifest.books[bIdx];
      if (!bMeta) continue;
      totalCount += Number(cnt) || 1;
      verseCount += 1;
      if (!bookMap.has(bMeta.book)) {
        bookMap.set(bMeta.book, {
          book: bMeta.book,
          testament: bMeta.testament,
          lang: bMeta.lang,
          dir: bMeta.dir,
          verseCount: 0,
          occurrenceCount: 0,
          verses: []
        });
      }
      const bEntry = bookMap.get(bMeta.book);
      bEntry.verseCount += 1;
      bEntry.occurrenceCount += Number(cnt) || 1;
      bEntry.verses.push({
        book: bMeta.book,
        chapter: String(ch),
        verse: String(v),
        ref: `${bMeta.book} ${ch}:${v}`,
        testament: bMeta.testament,
        matchedWords: [],
        gloss: ''
      });
    }
    const books = Array.from(bookMap.values());
    return { totalCount, verseCount, bookCount: books.length, books };
  }

  // Fallback para tests unitarios o datasets personalizados en memoria
  const datasets = getAllInterlinearDatasets();
  const bookMap = new Map();
  let totalCount = 0;
  let verseCount = 0;

  for (const ds of datasets) {
    const books = ds?.books || {};
    const testament = ds.testament === 'OT' ? 'OT' : 'NT';
    for (const [book, chapters] of Object.entries(books)) {
      if (!chapters || typeof chapters !== 'object') continue;
      for (const [chapter, versesObj] of Object.entries(chapters)) {
        if (!versesObj || typeof versesObj !== 'object') continue;
        const vNums = Object.keys(versesObj).sort((a, b) => Number(a) - Number(b));
        for (const vn of vNums) {
          const words = Array.isArray(versesObj[vn]) ? versesObj[vn] : [];
          const matched = words.filter((w) => String(w?.s || '').trim().toUpperCase() === norm);
          if (!matched.length) continue;

          totalCount += matched.length;
          verseCount += 1;

          if (!bookMap.has(book)) {
            bookMap.set(book, {
              book,
              testament,
              lang: ds.lang || (testament === 'OT' ? 'he' : 'grc'),
              dir: ds.dir || (testament === 'OT' ? 'rtl' : 'ltr'),
              verseCount: 0,
              occurrenceCount: 0,
              verses: []
            });
          }
          const bEntry = bookMap.get(book);
          bEntry.verseCount += 1;
          bEntry.occurrenceCount += matched.length;
          bEntry.verses.push({
            book,
            chapter: String(chapter),
            verse: String(vn),
            ref: `${book} ${chapter}:${vn}`,
            testament,
            matchedWords: matched.map((w) => w.w).filter(Boolean),
            gloss: matched.map((w) => (getUiLanguage() === 'en' ? w.en || w.es : w.es || w.en)).filter(Boolean).join(' · ')
          });
        }
      }
    }
  }

  const books = Array.from(bookMap.values());
  return {
    totalCount,
    verseCount,
    bookCount: books.length,
    books
  };
}

export async function importStrongLexiconJson(parsed) {
  if (!parsed || typeof parsed !== 'object' || parsed.type !== 'strong_lexicon' || !parsed.entries) {
    throw new Error('El archivo no tiene el formato de diccionario Strong esperado.');
  }
  const normalizedEntries = {};
  for (const [k, v] of Object.entries(parsed.entries)) {
    const code = normalizeStrongCode(k);
    if (code && v && typeof v === 'object') {
      normalizedEntries[code] = v;
    }
  }
  customStrongLexicon = { ...customStrongLexicon, ...normalizedEntries };
  await idbPut('bibles', `strong_lexicon::${parsed.id || 'custom'}`, {
    type: 'strong_lexicon',
    id: parsed.id || 'custom',
    entries: normalizedEntries
  }).catch(() => {});
  return Object.keys(normalizedEntries).length;
}

export async function loadCustomStrongLexiconFromIdb() {
  try {
    const entries = await idbGetAllEntries('bibles');
    let merged = {};
    for (const { key, value } of entries) {
      if (String(key).startsWith('strong_lexicon::') && value?.entries && typeof value.entries === 'object') {
        merged = { ...merged, ...value.entries };
      }
    }
    customStrongLexicon = merged;
  } catch {
    customStrongLexicon = {};
  }
}

function getShortGloss(entry, lang) {
  if (!entry) return '';
  if (lang === 'en') {
    const txt = entry.kjv || entry.en || entry.es || '';
    const first = String(txt).split(/[.,;]/)[0].trim();
    return first.length > 34 ? `${first.slice(0, 34)}…` : first;
  }
  // Preferir encabezado léxico limpio en ES (antes del punto o "Usado en RV como:")
  const rawEs = String(entry.es || entry.rv || entry.en || '');
  const cleaned = rawEs
    .replace(/^(?:Sustantivo|Verbo|Adjetivo|Adverbio|Preposición|Conjunción|Pronombre|Artículo|Partícula|Nombre propio|Interjección|Numeral)(?:\s*\([^)]+\))?\s*:\s*/i, '')
    .split(/\.\s+Usado en RV/i)[0]
    .split(/[.;]/)[0]
    .trim();
  return cleaned.length > 34 ? `${cleaned.slice(0, 34)}…` : cleaned;
}

function renderSearchResults() {
  const box = document.getElementById('strongSearchResults');
  const clearBtn = document.getElementById('btnClearStrongSearch');
  if (!box) return;
  const q = String(state.strongDict?.query || '').trim();
  if (clearBtn) clearBtn.classList.toggle('hidden', !q);

  if (!q) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }

  const lang = getUiLanguage();
  const activeLang = state.strongDict?.testament === 'G' ? 'G' : 'H';
  const hasExplicitPrefix = /^[hg]\s*\d+$/i.test(q);
  const hits = searchStrongEntries(q, hasExplicitPrefix ? null : activeLang);
  box.classList.remove('hidden');
  box.innerHTML = '';

  if (!hits.length) {
    box.innerHTML = `<p class="text-[11px] text-alba-ink-3 px-2 py-2 text-center">${escapeHtml(t('strong.noMatches'))}</p>`;
    return;
  }

  hits.forEach((h) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'w-full text-left px-2.5 py-1.5 rounded-lg bg-alba-elevated hover:bg-alba-hover border border-alba-border flex items-center justify-between gap-2 transition';
    btn.innerHTML = `
      <div class="min-w-0 flex items-center gap-2">
        <span class="text-[10px] font-mono font-bold text-alba-accent shrink-0">${escapeHtml(h.code)}</span>
        <span class="interlinear-glyph ${h.lang === 'H' ? 'is-hebrew' : 'is-greek'} shrink-0" dir="${h.lang === 'H' ? 'rtl' : 'ltr'}" style="font-size:16px">${escapeHtml(h.lemma || '')}</span>
        <span class="text-[11px] text-alba-ink truncate">${escapeHtml(getShortGloss(h, lang))}</span>
      </div>
      <span class="text-[10px] italic text-alba-ink-3 shrink-0">${escapeHtml(h.tr || '')}</span>
    `;
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
    });
    btn.addEventListener('click', () => {
      openStrongEntry(h.code, { fromInterlinear: state.strongDict.returnContext });
    });
    box.appendChild(btn);
  });
}

export function renderStrongDictionaryView() {
  if (!state.strongDict) {
    state.strongDict = { testament: 'H', viewMode: 'list', page: 1, selectedCode: 'H1', query: '', returnContext: null };
  }
  const sd = state.strongDict;
  const lang = getUiLanguage();
  const activeLang = sd.testament === 'G' ? 'G' : 'H';
  const viewMode = sd.viewMode === 'detail' ? 'detail' : 'list';

  document.querySelectorAll('[data-strong-lang]').forEach((btn) => {
    const active = btn.dataset.strongLang === activeLang;
    btn.className = `flex-1 px-2 py-1 rounded-md text-[11px] font-semibold transition ${
      active ? 'bg-alba-elevated text-alba-ink shadow-sm' : 'text-alba-ink-3 hover:text-alba-ink'
    }`;
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const backListBtn = document.getElementById('btnStrongBackToList');
  if (backListBtn) {
    backListBtn.classList.toggle('hidden', viewMode !== 'detail');
  }

  const backBtn = document.getElementById('btnStrongBackToInterlinear');
  const backLbl = document.getElementById('btnStrongBackLabel');
  if (backBtn) {
    const ctx = sd.returnContext;
    const hasCtx = Boolean(ctx?.book || ctx?.verseRef);
    backBtn.classList.toggle('hidden', !(viewMode === 'detail' && hasCtx));
    if (backLbl && hasCtx) {
      const smartRef = ctx.book
        ? formatSmartReference(ctx.book, ctx.chapter, ctx.verse, lang, 14)
        : ctx.verseRef;
      const fullRef = ctx.book
        ? `${lang === 'en' ? (ENGLISH_BOOK_NAMES[ctx.book] || ctx.book) : ctx.book}${ctx.chapter ? (ctx.verse ? ` ${ctx.chapter}:${ctx.verse}` : ` ${ctx.chapter}`) : ''}`
        : ctx.verseRef;
      backLbl.textContent = t('strong.backToInterlinear', { ref: smartRef });
      backBtn.title = t('strong.backToInterlinear', { ref: fullRef || smartRef });
    }
  }

  const searchInp = document.getElementById('strongSearchInput');
  if (searchInp && document.activeElement !== searchInp && searchInp.value !== (sd.query || '')) {
    searchInp.value = sd.query || '';
  }
  renderSearchResults();

  const container = document.getElementById('strongEntryContainer');
  if (!container) return;

  const sorted = getSortedStrongEntries(activeLang);

  // ======== VISTA PRINCIPAL: LISTA PAGINADA DEL DICCIONARIO ========
  if (viewMode === 'list') {
    const total = sorted.length;
    const totalPages = Math.max(1, Math.ceil(total / DICT_LIST_PAGE_SIZE));
    const page = Math.max(1, Math.min(totalPages, Number(sd.page) || 1));
    sd.page = page;
    const start = (page - 1) * DICT_LIST_PAGE_SIZE;
    const slice = sorted.slice(start, start + DICT_LIST_PAGE_SIZE);

    container.innerHTML = `
      <div class="flex items-center justify-between gap-2 text-[11px] text-alba-ink-3 px-0.5">
        <span>${escapeHtml(t('strong.listCount', { total: total.toLocaleString() }))}</span>
        <span class="font-mono tabular-nums">${escapeHtml(t('strong.pageInfo', { page, totalPages }))}</span>
      </div>
      <div class="space-y-1">
        ${slice
          .map((item) => {
            const summary = getShortGloss(item, lang) || (lang === 'en' ? item.en : item.es) || '';
            return `
              <button type="button" data-sd-open-code="${escapeHtml(item.code)}"
                class="strong-list-item w-full text-left px-2.5 py-2 rounded-xl bg-alba-elevated hover:bg-alba-hover border border-alba-border flex items-center justify-between gap-2.5 transition">
                <div class="min-w-0 flex items-center gap-2.5 flex-1">
                  <span class="px-1.5 py-0.5 rounded bg-alba-inset border border-alba-border text-[10px] font-mono font-bold text-alba-accent shrink-0">${escapeHtml(item.code)}</span>
                  <span class="interlinear-glyph ${activeLang === 'H' ? 'is-hebrew' : 'is-greek'} text-alba-ink shrink-0" dir="${activeLang === 'H' ? 'rtl' : 'ltr'}" style="font-size:17px">${escapeHtml(item.lemma || '')}</span>
                  <div class="min-w-0 flex-1">
                    <div class="text-xs font-semibold text-alba-ink truncate">${escapeHtml(summary)}</div>
                    ${item.tr ? `<div class="text-[10px] italic text-alba-ink-3 truncate">${escapeHtml(item.tr)}</div>` : ''}
                  </div>
                </div>
                <svg class="w-3.5 h-3.5 text-alba-ink-3 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
              </button>
            `;
          })
          .join('')}
      </div>
      <div class="flex items-center justify-between gap-2 pt-2">
        <button type="button" id="btnStrongPagePrev" ${page <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-alba-elevated hover:bg-alba-hover border border-alba-border text-xs font-semibold text-alba-ink disabled:opacity-40 disabled:cursor-not-allowed">
          ${escapeHtml(t('common.prev'))}
        </button>
        <span class="text-[11px] font-mono text-alba-ink-2 tabular-nums">${escapeHtml(t('strong.pageInfo', { page, totalPages }))}</span>
        <button type="button" id="btnStrongPageNext" ${page >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-alba-elevated hover:bg-alba-hover border border-alba-border text-xs font-semibold text-alba-ink disabled:opacity-40 disabled:cursor-not-allowed">
          ${escapeHtml(t('common.next'))}
        </button>
      </div>
    `;

    container.querySelectorAll('[data-sd-open-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.sdOpenCode;
        if (code) openStrongEntry(code, { fromInterlinear: null });
      });
    });
    container.querySelector('#btnStrongPagePrev')?.addEventListener('click', () => {
      if (sd.page > 1) {
        sd.page -= 1;
        renderStrongDictionaryView();
        container.scrollTop = 0;
      }
    });
    container.querySelector('#btnStrongPageNext')?.addEventListener('click', () => {
      if (sd.page < totalPages) {
        sd.page += 1;
        renderStrongDictionaryView();
        container.scrollTop = 0;
      }
    });
    return;
  }

  // ======== VISTA DETALLE DE PALABRA ========
  let curCode = normalizeStrongCode(sd.selectedCode, activeLang);
  if (!curCode || !curCode.startsWith(activeLang)) {
    curCode = sorted[0]?.code || `${activeLang}1`;
    sd.selectedCode = curCode;
  }

  const entry = lookupStrongFull(curCode);
  const idx = sorted.findIndex((e) => e.code === curCode);
  const prevEntry = idx > 0 ? sorted[idx - 1] : null;
  const nextEntry = idx >= 0 && idx < sorted.length - 1 ? sorted[idx + 1] : null;

  const isHebrew = activeLang === 'H';
  const dir = isHebrew ? 'rtl' : 'ltr';
  const textLang = isHebrew ? 'he' : 'grc';
  const headerTitle = isHebrew
    ? t('strong.headerHebrew', { num: entry?.num || curCode.slice(1) })
    : t('strong.headerGreek', { num: entry?.num || curCode.slice(1) });

  const pronVal = (lang === 'en' ? entry?.pronEn || entry?.pron || entry?.tr : entry?.pronEs || entry?.pron || entry?.tr) || '—';
  const derivVal = (lang === 'en' ? entry?.derivEn || entry?.derivEs : entry?.derivEs || entry?.derivEn) || '—';
  const defVal = (lang === 'en' ? entry?.en || entry?.es : entry?.es || entry?.en) || t('strong.notFound');
  const usageVal = (lang === 'en' ? entry?.kjv || entry?.en : entry?.rv || entry?.es) || '—';
  const shortLabel = `${entry?.num || curCode.slice(1)} ${getShortGloss(entry, lang)}`;

  const occ = computeStrongOccurrences(curCode);
  if (lastRenderedOccCode !== curCode) {
    openOccBooks = new Set();
    if (occ.books[0]?.book) openOccBooks.add(occ.books[0].book);
    lastRenderedOccCode = curCode;
  }

  container.innerHTML = `
    <div class="strong-hero space-y-2">
      <div class="flex flex-wrap items-center justify-center gap-2.5 text-center">
        <span class="text-sm font-bold text-alba-ink">${escapeHtml(headerTitle)}</span>
        ${entry?.lemma ? `<span class="strong-hero-lemma" dir="${dir}" lang="${textLang}">${escapeHtml(entry.lemma)}</span>` : ''}
        ${entry?.tr ? `<span class="text-sm font-serif italic text-alba-ink-2">${escapeHtml(entry.tr)}</span>` : ''}
      </div>
      ${
        entry && !entry.missing
          ? `<div class="flex items-center justify-center gap-1.5 pt-0.5">
              <button type="button" data-sd-proj class="px-2.5 py-1 rounded-lg bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[11px] font-semibold">
                ${escapeHtml(t('interlinear.projectWord'))}
              </button>
            </div>`
          : ''
      }
    </div>

    <div class="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-alba-inset/60 border border-alba-border">
      <button type="button" data-sd-nav="${prevEntry ? escapeHtml(prevEntry.code) : ''}" ${prevEntry ? '' : 'disabled'} title="${escapeHtml(t('strong.prevEntry'))}" aria-label="${escapeHtml(t('strong.prevEntry'))}"
        class="h-7 px-2 rounded-md bg-alba-elevated border border-alba-border hover:bg-alba-hover text-alba-ink text-xs font-semibold disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 shrink-0">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
      </button>
      <span class="text-xs font-semibold text-alba-ink truncate text-center">${escapeHtml(shortLabel)}</span>
      <button type="button" data-sd-nav="${nextEntry ? escapeHtml(nextEntry.code) : ''}" ${nextEntry ? '' : 'disabled'} title="${escapeHtml(t('strong.nextEntry'))}" aria-label="${escapeHtml(t('strong.nextEntry'))}"
        class="h-7 px-2 rounded-md bg-alba-elevated border border-alba-border hover:bg-alba-hover text-alba-ink text-xs font-semibold disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 shrink-0">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
      </button>
    </div>

    <div class="rounded-xl border border-alba-border bg-alba-elevated p-3 space-y-2.5">
      <div class="grid grid-cols-1 sm:grid-cols-[118px_1fr] gap-1.5 sm:gap-3 items-start">
        <span class="strong-field-badge w-fit sm:w-full">${escapeHtml(t('strong.pronunciation'))}</span>
        <p class="text-xs text-alba-ink leading-relaxed pt-0.5">${escapeHtml(pronVal)}</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-[118px_1fr] gap-1.5 sm:gap-3 items-start">
        <span class="strong-field-badge w-fit sm:w-full">${escapeHtml(t('strong.derivation'))}</span>
        <p class="text-xs text-alba-ink leading-relaxed pt-0.5 whitespace-pre-wrap break-words">${linkifyStrongRefs(derivVal)}</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-[118px_1fr] gap-1.5 sm:gap-3 items-start">
        <span class="strong-field-badge w-fit sm:w-full">${escapeHtml(t('strong.definition'))}</span>
        <p class="text-xs text-alba-ink leading-relaxed pt-0.5 whitespace-pre-wrap break-words">${linkifyStrongRefs(defVal)}</p>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-[118px_1fr] gap-1.5 sm:gap-3 items-start">
        <span class="strong-field-badge w-fit sm:w-full">${escapeHtml(t('strong.rvDef'))}</span>
        <p class="text-xs text-alba-ink leading-relaxed pt-0.5 whitespace-pre-wrap break-words">${escapeHtml(usageVal)}</p>
      </div>
    </div>

    <div class="space-y-2">
      <div>
        <h3 class="text-xs font-bold text-alba-ink">${escapeHtml(t('strong.occurrencesTitle'))}</h3>
        <p class="text-[11px] text-alba-ink-2">${escapeHtml(t('strong.occurrencesSummary', { verses: occ.verseCount, count: occ.totalCount, books: occ.bookCount }))}</p>
      </div>
      <div id="strongOccurrencesList" class="space-y-1.5">
        ${
          occ.books.length === 0
            ? `<p class="text-xs text-alba-ink-3 bg-alba-inset/50 border border-alba-border rounded-xl px-3 py-4 text-center">${escapeHtml(t('strong.noOccurrences'))}</p>`
            : occ.books
                .map((b, bIdx) => {
                  const limit = expandedOccLimits.get(b.book) || OCC_PAGE_SIZE;
                  const visibleVerses = b.verses.slice(0, limit);
                  const remaining = b.verses.length - visibleVerses.length;
                  const displayBook = lang === 'en' ? (ENGLISH_BOOK_NAMES[b.book] || b.book) : b.book;
                  return `
                  <details class="strong-occ-details" data-sd-occ-book="${escapeHtml(b.book)}" ${openOccBooks.has(b.book) ? 'open' : ''}>
                    <summary class="strong-occ-summary">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="strong-occ-chev text-[10px]">▶</span>
                        <span class="text-xs font-bold text-alba-ink truncate">${escapeHtml(displayBook)}</span>
                      </div>
                      <div class="flex items-center gap-1.5 shrink-0">
                        <span class="text-[10px] text-alba-ink-3">${escapeHtml(t('strong.versesCount', { n: b.verseCount }))}</span>
                        <span class="px-1.5 py-0.5 rounded-full bg-alba-inset border border-alba-border text-[10px] font-mono font-bold text-alba-ink-2">${escapeHtml(t('strong.timesCount', { n: b.occurrenceCount }))}</span>
                      </div>
                    </summary>
                    <div class="border-t border-alba-border p-1.5 space-y-1 bg-alba-inset/30">
                      ${visibleVerses
                        .map((v) => {
                          const preview =
                            typeof sdHooks.getPrimaryVerseText === 'function'
                              ? sdHooks.getPrimaryVerseText(v.book, v.chapter, v.verse)
                              : '';
                          const dispRef = lang === 'en' ? `${ENGLISH_BOOK_NAMES[v.book] || v.book} ${v.chapter}:${v.verse}` : v.ref;
                          return `
                            <button type="button" data-sd-jump-book="${escapeHtml(v.book)}" data-sd-jump-ch="${escapeHtml(v.chapter)}" data-sd-jump-v="${escapeHtml(v.verse)}" data-sd-jump-test="${escapeHtml(v.testament)}"
                              class="w-full text-left px-2.5 py-1.5 rounded-lg bg-alba-elevated hover:bg-alba-hover border border-alba-border transition space-y-0.5">
                              <div class="flex items-center justify-between gap-2">
                                <span class="text-[11px] font-bold text-alba-accent">${escapeHtml(dispRef)}</span>
                                ${v.matchedWords?.length ? `<span class="interlinear-glyph ${b.dir === 'rtl' ? 'is-hebrew' : 'is-greek'} text-alba-ink" dir="${b.dir}" style="font-size:15px">${escapeHtml(v.matchedWords.join(' · '))}</span>` : ''}
                              </div>
                              ${preview || v.gloss ? `<p class="text-[11px] text-alba-ink-2 alba-clamp-2">${escapeHtml(preview || v.gloss)}</p>` : ''}
                            </button>
                          `;
                        })
                        .join('')}
                      ${
                        remaining > 0
                          ? `<button type="button" data-sd-more-book="${escapeHtml(b.book)}" class="w-full py-1.5 rounded-lg bg-alba-elevated hover:bg-alba-hover border border-dashed border-alba-border-strong text-[11px] font-semibold text-alba-accent">
                              ${escapeHtml(lang === 'en' ? `Show more (${remaining} remaining)…` : `Mostrar más (${remaining} restantes)…`)}
                            </button>`
                          : ''
                      }
                    </div>
                  </details>
                `;
                })
                .join('')
        }
      </div>
      <p class="text-[10px] text-alba-ink-3 text-center pt-1">STEPBible (CC BY 4.0) · Open Scriptures · RV1865 (CC0)</p>
    </div>
  `;

  container.querySelectorAll('[data-sd-nav]').forEach((btn) => {
    const targetCode = btn.dataset.sdNav;
    if (!targetCode) return;
    btn.addEventListener('click', () => {
      openStrongEntry(targetCode, { fromInterlinear: sd.returnContext });
    });
  });

  container.querySelectorAll('[data-sd-ref]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const refCode = btn.dataset.sdRef;
      if (refCode) openStrongEntry(refCode, { fromInterlinear: sd.returnContext });
    });
  });

  const makeSlide = () => {
    if (!entry || entry.missing) return null;
    return buildWordStudySlide(
      { w: entry.lemma || curCode, tr: entry.tr || '', s: curCode, m: entry.pos || '', es: entry.rv || entry.es || '', en: entry.kjv || entry.en || '' },
      headerTitle,
      { dir, lang: textLang },
      lang
    );
  };

  container.querySelector('[data-sd-proj]')?.addEventListener('click', () => {
    const sl = makeSlide();
    if (sl && sdHooks.onProjectSlide) sdHooks.onProjectSlide(sl, { navSource: 'bible' });
  });

  container.querySelectorAll('.strong-occ-details').forEach((det) => {
    det.addEventListener('toggle', () => {
      const bName = det.dataset.sdOccBook;
      if (!bName) return;
      if (det.open) openOccBooks.add(bName);
      else openOccBooks.delete(bName);
    });
  });

  container.querySelectorAll('[data-sd-more-book]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bName = btn.dataset.sdMoreBook;
      if (!bName) return;
      const prevScroll = container.scrollTop;
      openOccBooks.add(bName);
      expandedOccLimits.set(bName, (expandedOccLimits.get(bName) || OCC_PAGE_SIZE) + OCC_PAGE_SIZE);
      renderStrongDictionaryView();
      container.scrollTop = prevScroll;
    });
  });

  container.querySelectorAll('[data-sd-jump-book]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const payload = {
        testament: btn.dataset.sdJumpTest || 'NT',
        book: btn.dataset.sdJumpBook,
        chapter: btn.dataset.sdJumpCh,
        verse: btn.dataset.sdJumpV
      };
      if (typeof sdHooks.onJumpToInterlinearVerse === 'function') {
        await sdHooks.onJumpToInterlinearVerse(payload);
      }
    });
  });
}

export function openStrongEntry(code, opts = {}) {
  const norm = normalizeStrongCode(code, state.strongDict?.testament || 'H');
  if (!norm) return false;
  const { lang } = parseStrongCode(norm);
  if (!state.strongDict) {
    state.strongDict = { testament: 'H', viewMode: 'list', page: 1, selectedCode: 'H1', query: '', returnContext: null };
  }
  state.strongDict.testament = lang;
  state.strongDict.viewMode = 'detail';
  state.strongDict.selectedCode = norm;
  state.strongDict.query = '';
  state.strongDict.returnContext = opts.fromInterlinear || null;
  state.activeBibleTab = 'strong';
  expandedOccLimits = new Map();

  if (typeof sdHooks.onActivateStrongTab === 'function') {
    sdHooks.onActivateStrongTab();
  }
  renderStrongDictionaryView();
  ensureFullStrongLexiconLoaded(lang).then((loaded) => {
    if (loaded && state.activeBibleTab === 'strong') {
      renderStrongDictionaryView();
    }
  });
  const scrollBox = document.getElementById('strongEntryContainer');
  if (scrollBox) scrollBox.scrollTop = 0;
  return true;
}

export function bindStrongDictEvents(hooks = {}) {
  sdHooks = { ...sdHooks, ...hooks };

  document.querySelectorAll('[data-strong-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextLang = btn.dataset.strongLang === 'G' ? 'G' : 'H';
      state.strongDict.testament = nextLang;
      state.strongDict.page = 1;
      expandedOccLimits = new Map();
      const sorted = getSortedStrongEntries(nextLang);
      state.strongDict.selectedCode = sorted[0]?.code || `${nextLang}1`;
      renderStrongDictionaryView();
      ensureFullStrongLexiconLoaded(nextLang).then((loaded) => {
        if (loaded && state.activeBibleTab === 'strong') {
          renderStrongDictionaryView();
        }
      });
    });
  });

  document.getElementById('btnStrongBackToList')?.addEventListener('click', () => {
    state.strongDict.viewMode = 'list';
    state.strongDict.returnContext = null;
    renderStrongDictionaryView();
    const scrollBox = document.getElementById('strongEntryContainer');
    if (scrollBox) scrollBox.scrollTop = 0;
  });

  const searchInp = document.getElementById('strongSearchInput');
  const syncSearch = (val) => {
    const next = String(val || '');
    if (next === state.strongDict.query) return;
    state.strongDict.query = next;
    renderSearchResults();
  };
  searchInp?.addEventListener('input', (e) => syncSearch(e.target.value));
  searchInp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const hasExplicitPrefix = /^[hg]\s*\d+$/i.test(state.strongDict.query.trim());
      const hits = searchStrongEntries(
        state.strongDict.query,
        hasExplicitPrefix ? null : (state.strongDict.testament === 'G' ? 'G' : 'H')
      );
      if (hits[0]) {
        e.preventDefault();
        openStrongEntry(hits[0].code, { fromInterlinear: state.strongDict.returnContext });
      }
    }
  });

  document.getElementById('btnClearStrongSearch')?.addEventListener('click', () => {
    state.strongDict.query = '';
    if (searchInp) searchInp.value = '';
    renderSearchResults();
    searchInp?.focus();
  });

  document.getElementById('btnStrongBackToInterlinear')?.addEventListener('click', () => {
    const ctx = state.strongDict.returnContext;
    if (ctx && typeof sdHooks.onBackToInterlinear === 'function') {
      sdHooks.onBackToInterlinear(ctx);
    }
  });
}
