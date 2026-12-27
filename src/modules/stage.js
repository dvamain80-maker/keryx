import { BIBLE_BOOKS_CATALOG } from '../config/bibleCatalog.js';
import { DEFAULT_BG_PRESETS, ICON_EYE, ICON_EYE_OFF, SYNC_CHANNEL_NAME } from '../config/constants.js';
import { enhanceAllCustomControls, syncAllCustomControls, syncCustomSliderUI } from '../core/customControls.js';
import { t } from '../core/i18n.js';
import { defaultCornerStyle, defaultInterlinearStageStyle, state } from '../core/state.js';
import { idbGet, saveLocal } from '../core/storage.js';
import { platform } from '../core/platform.js';
import {
  blobToDataUrl,
  computeBackgroundCss,
  escapeHtml,
  formatClock,
  getAspectRatioCss,
  getEffectiveAspectRatio,
  getFontFamilyCss,
  getNumericAspect,
  resolveCorners,
  showToast
} from '../core/utils.js';
import { resolveTargetMonitor } from '../services/monitors.js';
import { sendLaserSync, sendStageSync } from '../services/sync.js';
import { buildStageTextHtml, renderStageIntoDom } from './stageRenderer.js';

let fitCache = { key: '', val: { maxPx: 180 } };
const pptxMediaDataUrlCache = new Map();
const pendingMediaLoads = new Set();
let previewResizeObserver = null;
let lastPreviewPayload = null;
let lastRenderedPreviewWidth = 0;

let hooks = {
  getProjectionSlide: null,
  getActiveVersions: null,
  renderDualVersionSelects: null,
  onSlideProjected: null
};

export function setStageHooks(newHooks) {
  hooks = { ...hooks, ...newHooks };
}

export function clearPptxMediaCache() {
  pptxMediaDataUrlCache.clear();
}

export function cachePptxMediaDataUrl(mediaId, dataUrl) {
  if (mediaId && dataUrl) pptxMediaDataUrlCache.set(mediaId, dataUrl);
}

async function ensurePptxSlideMedia(slide) {
  if (!slide || slide.type !== 'pptx') return;
  const rawIds = [slide.bgMediaId, slide.imageMediaId];
  if (Array.isArray(slide.imageMediaIds)) rawIds.push(...slide.imageMediaIds);
  if (Array.isArray(slide.elements)) {
    slide.elements.forEach((el) => {
      if (el?.mediaId) rawIds.push(el.mediaId);
    });
  }
  const ids = [...new Set(rawIds.filter(Boolean))];
  let loadedAny = false;
  for (const id of ids) {
    if (pptxMediaDataUrlCache.has(id) || pendingMediaLoads.has(id)) continue;
    pendingMediaLoads.add(id);
    try {
      const blob = await idbGet('pptxMedia', id);
      if (blob) {
        const dataUrl = typeof blob === 'string' ? blob : await blobToDataUrl(blob);
        pptxMediaDataUrlCache.set(id, dataUrl);
        loadedAny = true;
      }
    } catch {
      // Ignorar fallo de carga
    } finally {
      pendingMediaLoads.delete(id);
    }
  }
  if (loadedAny) {
    renderStage();
  }
}

function enrichSlideForRender(slide) {
  if (slide?.type === 'interlinear' && slide.interlinear) {
    const liveIl = state.interlinear || {};
    return {
      ...slide,
      interlinear: {
        ...slide.interlinear,
        showStrong: liveIl.showStrong !== false,
        showMorph: liveIl.showMorph !== false,
        showTranslit: Boolean(liveIl.showTranslit),
        showGloss: liveIl.showGloss !== false,
        stageStyle: {
          ...defaultInterlinearStageStyle(),
          ...(slide.interlinear.stageStyle || {}),
          ...(liveIl.stageStyle || {})
        }
      }
    };
  }
  if (!slide || slide.type !== 'pptx') return slide;
  return {
    ...slide,
    bgImageResolved: slide.bgMediaId ? pptxMediaDataUrlCache.get(slide.bgMediaId) || null : null,
    imageResolved: slide.imageMediaId ? pptxMediaDataUrlCache.get(slide.imageMediaId) || null : null,
    elements: Array.isArray(slide.elements)
      ? slide.elements.map((el) =>
          el?.mediaId
            ? { ...el, mediaResolved: pptxMediaDataUrlCache.get(el.mediaId) || null }
            : el
        )
      : undefined
  };
}

function getStageElements(prefix) {
  return {
    stageEl: document.getElementById(`${prefix}Stage`),
    bgImg: document.getElementById(`${prefix}BgImage`),
    bgOv: document.getElementById(`${prefix}BgOverlay`),
    pptxImg: document.getElementById(`${prefix}PptxImage`),
    pptxLayer: document.getElementById(`${prefix}PptxLayer`),
    topBar: document.getElementById(`${prefix}TopBar`),
    slotTopLeft: document.getElementById(`${prefix}SlotTopLeft`),
    slotTopRight: document.getElementById(`${prefix}SlotTopRight`),
    headerEl: document.getElementById(`${prefix}Header`),
    bottomBar: document.getElementById(`${prefix}BottomBar`),
    slotBottomLeft: document.getElementById(`${prefix}SlotBottomLeft`),
    slotBottomRight: document.getElementById(`${prefix}SlotBottomRight`),
    footerEl: document.getElementById(`${prefix}Footer`),
    centerZone: document.getElementById(`${prefix}CenterZone`),
    slideWrap: document.getElementById(`${prefix}SlideContent`),
    timerWrap: document.getElementById(`${prefix}TimerContent`),
    refTop: document.getElementById(`${prefix}RefTop`),
    refBot: document.getElementById(`${prefix}RefBottom`),
    textCont: document.getElementById(`${prefix}TextContainer`),
    miniTimer: document.getElementById(`${prefix}MiniTimer`),
    versionCorner: document.getElementById(`${prefix}VersionCorner`),
    timerLabel: document.getElementById(`${prefix}TimerLabel`),
    timerClock: document.getElementById(`${prefix}TimerClock`),
    timerBar: document.getElementById(`${prefix}TimerBar`),
    blackout: document.getElementById(`${prefix}Blackout`),
    laserDot: document.getElementById(`${prefix}LaserDot`)
  };
}

export function getTargetStageDimensions() {
  const target = resolveTargetMonitor();
  const effAspect = getEffectiveAspectRatio(state.stage, target);
  const aspect = getNumericAspect(effAspect);
  const sf = Number(target?.scaleFactor ?? target?.scale_factor);
  const scaleFactor = Number.isFinite(sf) && sf > 0.1 && sf <= 10 ? sf : 1;
  const rawW = Number(target?.logicalWidth) || (Number(target?.width) || 1280) / scaleFactor;
  const stageW = Math.max(640, Math.min(3840, Math.round(rawW)));
  const stageH = Math.max(360, Math.round(stageW / aspect));
  return { stageW, stageH, effAspect, aspect, target, scaleFactor };
}

export function fsFrameWidth() {
  const { aspect } = getTargetStageDimensions();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return vw / vh > aspect ? vh * aspect : vw;
}

export function applyAspectToFullscreenFrame() {
  const frame = document.getElementById('fsAspectFrame');
  if (!frame) return;
  const { aspect } = getTargetStageDimensions();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw / vh > aspect) {
    frame.style.height = '100vh';
    frame.style.width = `${Math.round(vh * aspect)}px`;
  } else {
    frame.style.width = '100vw';
    frame.style.height = `${Math.round(vw / aspect)}px`;
  }
}

export function applyFrameStyle() {
  const st = state.stage;
  const box = document.getElementById('previewFrameBox');
  if (box) {
    box.style.background = st.frameEnabled ? st.frameColor : 'transparent';
    box.style.padding = st.frameEnabled ? '8px' : '0';
    box.style.borderWidth = st.frameEnabled ? '2px' : '0';
    box.style.boxShadow = st.frameEnabled ? '' : 'none';
  }
  const fsOv = document.getElementById('fullscreenOverlay');
  if (fsOv) {
    fsOv.style.background = st.frameEnabled ? st.frameColor : computeBackgroundCss(st);
  }
  const fsFrame = document.getElementById('fsAspectFrame');
  if (fsFrame) {
    fsFrame.style.background = 'transparent';
  }
}

export function getFit(rawSlide) {
  const slide = enrichSlideForRender(rawSlide);
  const c = state.stage;
  const hasText =
    Boolean(String(slide.text || '').trim()) ||
    slide.type === 'compare' ||
    slide.type === 'interlinear' ||
    slide.type === 'wordstudy';
  const { stageW, stageH, effAspect } = getTargetStageDimensions();
  const maxAllowed = Math.max(110, Math.min(420, Math.round(stageH * 0.42)));
  if (!hasText) return { maxPx: maxAllowed };

  const corners = resolveCorners(c);
  const showHdr = Boolean(corners.header.enabled && (corners.header.text || '').trim());
  const showFtr = Boolean(corners.footer.enabled && (corners.footer.text || '').trim());
  const showMini = Boolean(corners.timer.enabled);
  const showVer = Boolean(corners.version.enabled && state.versions.length > 1 && slide.type === 'verse');

  const topHasWidget =
    (showHdr && corners.header.corner.startsWith('top')) ||
    (showMini && corners.timer.corner.startsWith('top')) ||
    (showVer && corners.version.corner.startsWith('top')) ||
    (showFtr && corners.footer.corner.startsWith('top'));

  const botHasWidget =
    (showHdr && corners.header.corner.startsWith('bottom')) ||
    (showMini && corners.timer.corner.startsWith('bottom')) ||
    (showVer && corners.version.corner.startsWith('bottom')) ||
    (showFtr && corners.footer.corner.startsWith('bottom'));

  const padPct = Number.isFinite(Number(c.paddingPct)) ? Math.max(0, Number(c.paddingPct)) : 8;
  const letterEm = Number(c.letterSpacingEm || 0);

  const key = JSON.stringify([
    stageW,
    stageH,
    effAspect,
    slide.text,
    slide.reference,
    slide.type,
    (slide.comparisons || []).length,
    c.refSizePx,
    c.lineHeight,
    letterEm,
    padPct,
    c.fontFamily,
    c.bold,
    c.italic,
    c.refPosition,
    c.refBold,
    c.refItalic,
    c.refUppercase,
    c.align,
    topHasWidget,
    botHasWidget,
    slide.type === 'interlinear'
      ? [
          slide.interlinear?.showStrong,
          slide.interlinear?.showMorph,
          slide.interlinear?.showTranslit,
          slide.interlinear?.showGloss,
          slide.interlinear?.stageStyle?.wordScale,
          slide.interlinear?.stageStyle?.metaScale,
          slide.interlinear?.stageStyle?.wordGapPx,
          slide.interlinear?.stageStyle?.hebrewFont,
          slide.interlinear?.stageStyle?.greekFont,
          slide.interlinear?.stageStyle?.hebrewDir,
          slide.interlinear?.stageStyle?.showTranslation,
          (slide.interlinear?.words || []).length,
          Array.isArray(slide.interlinear?.translations)
            ? slide.interlinear.translations.map((tr) => `${tr.label}:${tr.text}`).join('|')
            : ''
        ]
      : null
  ]);
  if (fitCache.key === key) return fitCache.val;

  let probe = document.getElementById('fitProbe');
  if (!probe) {
    probe = document.createElement('div');
    probe.id = 'fitProbe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;box-sizing:border-box;display:flex;flex-direction:column;gap:14px;';
    probe.innerHTML = [
      '<div data-p="topBar" style="display:flex;align-items:center;gap:20px;flex-shrink:0;">',
      '<div data-p="hdr" style="flex:1;font-family:Inter,sans-serif;font-size:18px;line-height:1.3;white-space:nowrap;overflow:hidden;"></div>',
      '<div data-p="mTop" style="font-family:monospace;font-size:32px;line-height:1.1;font-weight:700;padding:6px 14px;">05:00</div>',
      '</div>',
      '<div data-p="zone" style="flex:1;min-height:0;overflow:hidden"><div data-p="inner"><p data-p="rt"></p><div data-p="txt"></div><p data-p="rb"></p></div></div>',
      '<div data-p="botBar" style="display:flex;align-items:center;gap:20px;flex-shrink:0;">',
      '<div data-p="ftr" style="flex:1;font-family:Inter,sans-serif;font-size:18px;line-height:1.3;white-space:nowrap;overflow:hidden;"></div>',
      '<div data-p="mBot" style="font-family:monospace;font-size:32px;line-height:1.1;font-weight:700;padding:6px 14px;">05:00</div>',
      '</div>'
    ].join('');
    document.body.appendChild(probe);
  }

  const q = (n) => probe.querySelector(`[data-p="${n}"]`);
  const padX = Math.round((stageW * padPct) / 100);
  const padY = Math.round((stageH * padPct) / 100);
  probe.style.width = `${stageW}px`;
  probe.style.height = `${stageH}px`;
  probe.style.padding = `${padY}px ${padX}px`;
  probe.style.fontFamily = getFontFamilyCss(c.fontFamily);

  q('topBar').style.display = topHasWidget ? 'flex' : 'none';
  q('hdr').textContent = showHdr ? corners.header.text : showVer ? 'RVR1960' : '';
  q('mTop').style.display = showMini && corners.timer.corner.startsWith('top') ? 'block' : 'none';

  q('botBar').style.display = botHasWidget ? 'flex' : 'none';
  q('ftr').textContent = showFtr ? corners.footer.text : showVer ? 'RVR1960' : '';
  q('mBot').style.display = showMini && corners.timer.corner.startsWith('bottom') ? 'block' : 'none';

  const refWeight = c.refBold === false ? '400' : '700';
  const refStyle = c.refItalic ? 'italic' : 'normal';
  const refUpper = c.refUppercase !== false ? 'uppercase' : 'none';
  const refLetter = letterEm !== 0 ? `${letterEm}em` : c.refUppercase !== false ? '.12em' : 'normal';
  const refCss = `font-family:Inter,sans-serif;font-weight:${refWeight};font-style:${refStyle};letter-spacing:${refLetter};text-transform:${refUpper};line-height:1.25;font-size:${c.refSizePx}px;`;
  const rt = q('rt');
  const rb = q('rb');
  rt.style.cssText = refCss + 'margin:0 0 16px 0;' + (slide.reference && c.refPosition === 'top' ? '' : 'display:none;');
  rb.style.cssText = refCss + 'margin:20px 0 0 0;' + (slide.reference && c.refPosition === 'bottom' ? '' : 'display:none;');
  rt.textContent = rb.textContent = slide.reference || '';

  const txt = q('txt');
  const zone = q('zone');
  const inner = q('inner');
  zone.className = 'stage-center-zone';
  inner.className = 'stage-slide-content';
  txt.className = 'stage-text-body leading-relaxed';
  txt.style.fontWeight = c.bold ? '700' : '400';
  txt.style.fontStyle = c.italic ? 'italic' : 'normal';
  txt.style.letterSpacing = `${letterEm}em`;
  txt.style.whiteSpace = '';
  txt.style.overflowWrap = 'break-word';
  txt.style.wordBreak = 'break-word';

  const fits = (px) => {
    txt.innerHTML = buildStageTextHtml(slide, px, c.lineHeight, c.align);
    if (
      zone.clientHeight > 0 &&
      (inner.scrollHeight > zone.clientHeight + 1 ||
        inner.offsetHeight > zone.clientHeight + 1 ||
        zone.scrollHeight > zone.clientHeight + 1)
    ) {
      return false;
    }
    if (
      zone.clientWidth > 0 &&
      (inner.scrollWidth > zone.clientWidth + 1 ||
        txt.scrollWidth > zone.clientWidth + 1 ||
        zone.scrollWidth > zone.clientWidth + 1)
    ) {
      return false;
    }
    return true;
  };

  let lo = 10;
  let hi = maxAllowed;
  if (fits(hi)) lo = hi;
  else {
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (fits(mid)) lo = mid;
      else hi = mid - 1;
    }
  }
  fitCache = { key, val: { maxPx: lo } };
  return fitCache.val;
}

export function updateFontLimitUI() {
  const mx = Math.max(22, state.fitMax || 180);
  ['fontSizeSlider', 'fontSizeNumber'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.max = String(mx);
  });
  const l = document.getElementById('fontLimitLabel');
  if (!l) return;
  l.textContent =
    state.stage.fontSizePx > mx
      ? t('stage.fontLimitClamped', { max: mx, fit: state.fitPx })
      : t('stage.fontLimit', { max: mx });
}

export function buildSyncPayload() {
  const slide = enrichSlideForRender(
    state.liveSlide ||
      state.playlist[0] || {
        type: 'custom',
        reference: '',
        text: ''
      }
  );
  const { stageW, stageH, effAspect, target } = getTargetStageDimensions();
  const clockText = formatClock(state.timer.remainingSeconds);
  const pct =
    state.timer.totalSeconds > 0
      ? Math.max(0, Math.min(100, (state.timer.remainingSeconds / state.timer.totalSeconds) * 100))
      : 0;
  const sectionTitle = state.timer.label.trim() || 'TIEMPO';

  return {
    slide,
    stage: {
      ...state.stage,
      effectiveAspectRatio: effAspect
    },
    stageWidth: stageW,
    stageHeight: stageH,
    targetMonitor: target
      ? { id: target.id, label: target.label, width: target.width, height: target.height, isPrimary: Boolean(target.isPrimary) }
      : null,
    versionsCount: state.versions.length,
    fitPx: state.fitPx,
    pptxDisplayMode: state.praise.pptxDisplayMode,
    timer: { label: sectionTitle, clock: clockText, pct },
    laser: state.laser ? { ...state.laser } : { enabled: false, visible: false, xPct: 50, yPct: 50 }
  };
}

export function pushStageSync(explicitWindow = null) {
  const payload = buildSyncPayload();
  sendStageSync(payload, explicitWindow || platform.getProjectorWindow());
}

function applyPreviewAspectFrameSize() {
  const pf = document.getElementById('previewAspectFrame');
  if (!pf) return null;
  const { effAspect, aspect } = getTargetStageDimensions();
  const maxPreviewH = typeof window !== 'undefined' && window.innerHeight <= 760 ? 172 : typeof window !== 'undefined' && window.innerHeight <= 900 ? 200 : 230;
  pf.style.aspectRatio = getAspectRatioCss(effAspect);
  pf.style.width = `min(100%, ${Math.round(maxPreviewH * aspect)}px)`;
  pf.style.height = 'auto';
  pf.style.flexShrink = '0';
  return pf;
}

function measurePreviewFrameWidth(pf) {
  if (!pf) return 444;
  const rect = typeof pf.getBoundingClientRect === 'function' ? pf.getBoundingClientRect() : null;
  const measured = rect && rect.width > 0 ? rect.width : pf.clientWidth;
  return measured > 0 ? measured : 444;
}

export function rescalePreviewStage() {
  const pf = applyPreviewAspectFrameSize();
  const previewEls = getStageElements('preview');
  if (!pf || !previewEls.stageEl) return;

  const w = measurePreviewFrameWidth(pf);
  if (lastPreviewPayload && Math.abs(w - lastRenderedPreviewWidth) > 0.25) {
    lastRenderedPreviewWidth = w;
    renderStageIntoDom(previewEls, lastPreviewPayload, w);
  } else {
    const { stageW, stageH } = getTargetStageDimensions();
    const scale = Math.max(0.05, w / stageW);
    previewEls.stageEl.style.width = `${stageW}px`;
    previewEls.stageEl.style.height = `${stageH}px`;
    previewEls.stageEl.style.transformOrigin = '0 0';
    previewEls.stageEl.style.transform = `scale(${scale})`;
    lastRenderedPreviewWidth = w;
  }
}

export function initStagePreviewObserver() {
  if (previewResizeObserver) {
    previewResizeObserver.disconnect();
    previewResizeObserver = null;
  }
  if (typeof ResizeObserver !== 'function') return;
  const box = document.getElementById('previewFrameBox');
  const pf = document.getElementById('previewAspectFrame');
  if (!box && !pf) return;
  previewResizeObserver = new ResizeObserver(() => {
    rescalePreviewStage();
  });
  if (box) previewResizeObserver.observe(box);
  if (pf) previewResizeObserver.observe(pf);
}

export function renderStageTabs() {
  const activeTab = ['typo', 'bg', 'ss'].includes(state.activeStageTab) ? state.activeStageTab : 'typo';
  state.activeStageTab = activeTab;
  document.querySelectorAll('.stage-tab-btn').forEach((btn) => {
    const active = btn.dataset.stageTab === activeTab;
    btn.className = `stage-tab-btn flex-1 min-w-0 px-1.5 py-1 rounded-md text-[11px] font-semibold text-center whitespace-nowrap truncate ${
      active
        ? 'bg-alba-elevated text-alba-ink shadow-sm'
        : 'text-alba-ink-3 hover:text-alba-ink'
    }`;
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.getElementById('stagePane-typo')?.classList.toggle('hidden', activeTab !== 'typo');
  document.getElementById('stagePane-bg')?.classList.toggle('hidden', activeTab !== 'bg');
  document.getElementById('stagePane-ss')?.classList.toggle('hidden', activeTab !== 'ss');
}

export function switchStageTab(tab) {
  if (!['typo', 'bg', 'ss'].includes(tab)) return;
  state.activeStageTab = tab;
  renderStageTabs();
  saveLocal(state);
}
export function renderStage() {
  const rawSlide =
    state.liveSlide ||
    state.playlist[0] || {
      type: 'custom',
      reference: '',
      text: ''
    };
  if (!state.liveSlide && state.playlist[0]) {
    state.liveSlide = state.playlist[0];
  }

  if (rawSlide.type === 'pptx') {
    ensurePptxSlideMedia(rawSlide);
  }

  const pf = applyPreviewAspectFrameSize();
  applyFrameStyle();
  const { effAspect } = getTargetStageDimensions();
  const aspectBadge = document.getElementById('aspectBadge');
  if (aspectBadge) {
    aspectBadge.textContent = state.stage.aspectRatio === 'auto' ? `Auto · ${effAspect}` : state.stage.aspectRatio;
  }
  applyAspectToFullscreenFrame();

  const fit = getFit(rawSlide);
  state.fitMax = fit.maxPx;
  const hasTextForForce =
    Boolean(String(rawSlide.text || '').trim()) ||
    rawSlide.type === 'compare' ||
    rawSlide.type === 'interlinear' ||
    rawSlide.type === 'wordstudy';
  state.fitPx = state.stage.forceMaxFontSize && hasTextForForce
    ? fit.maxPx
    : Math.min(state.stage.fontSizePx, fit.maxPx);
  updateFontLimitUI();
  const slider = document.getElementById('fontSizeSlider');
  const numInp = document.getElementById('fontSizeNumber');
  const displayPx = state.stage.forceMaxFontSize && hasTextForForce ? fit.maxPx : state.stage.fontSizePx;
  if (slider) {
    slider.value = String(displayPx);
    syncCustomSliderUI(slider);
  }
  if (numInp) numInp.value = String(displayPx);

  const payload = buildSyncPayload();
  lastPreviewPayload = payload;
  const previewEls = getStageElements('preview');
  if (previewEls.stageEl && pf) {
    const frameW = measurePreviewFrameWidth(pf);
    lastRenderedPreviewWidth = frameW;
    renderStageIntoDom(previewEls, payload, frameW);
  }

  const fsOv = document.getElementById('fullscreenOverlay');
  if (fsOv && !fsOv.classList.contains('hidden')) {
    const fsEls = getStageElements('fs');
    if (fsEls.stageEl) {
      renderStageIntoDom(fsEls, payload, fsFrameWidth());
    }
  }

  const fsCounter = document.getElementById('fsCounter');
  if (fsCounter) {
    if (state.activeNavSource === 'pptx') {
      const song = state.praise.pptxSongs.find((s) => s.id === state.praise.selectedPptxId);
      const total = song ? song.slides.length : 1;
      const idx = Math.max(0, state.praise.activePptxSlideIndex);
      fsCounter.textContent = `${idx + 1} / ${total}`;
    } else if (state.activeNavSource === 'bible' && state.selectedBook && state.activeBibleVerseNum) {
      fsCounter.textContent = `${state.selectedBook} ${state.selectedChapter}:${state.activeBibleVerseNum}`;
    } else {
      fsCounter.textContent =
        state.activePlaylistIndex >= 0 ? `${state.activePlaylistIndex + 1} / ${state.playlist.length}` : t('stage.liveBadge');
    }
  }

  const badge = document.getElementById('liveModeBadge');
  if (badge) {
    if (state.stage.isBlackout) {
      badge.textContent = t('stage.badgeBlackout');
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-neutral-800 text-neutral-200';
    } else if (state.stage.isClearText) {
      badge.textContent = t('stage.badgeClear');
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-alba-inset text-alba-ink';
    } else if (state.stage.isTimerProjected) {
      badge.textContent = t('stage.badgeTimer');
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-700 text-amber-50';
    } else if (state.screensaver.running) {
      badge.textContent = t('stage.badgeScreensaver');
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-alba-accent-soft text-alba-accent';
    } else if (rawSlide.type === 'pptx') {
      badge.textContent = t('stage.badgeWorship');
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-alba-accent text-alba-accent-ink';
    } else {
      badge.textContent = rawSlide.type === 'compare' ? t('stage.badgeCompare') : t('stage.liveBadge');
      badge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-alba-accent text-alba-accent-ink';
    }
  }

  const frozenBadge = document.getElementById('frozenModeBadge');
  if (frozenBadge) {
    frozenBadge.textContent = t('stage.frozenBadge');
    frozenBadge.classList.toggle('hidden', !state.stage.isFrozen);
  }
  document.getElementById('btnToggleBlackout')?.setAttribute('aria-pressed', state.stage.isBlackout ? 'true' : 'false');
  document.getElementById('btnToggleClear')?.setAttribute('aria-pressed', state.stage.isClearText ? 'true' : 'false');
  document.getElementById('btnToggleLaser')?.setAttribute('aria-pressed', state.laser?.enabled ? 'true' : 'false');

  if (state.stage.isFrozen) {
    if (platform.isDesktopNative()) {
      platform.emitStageToProjector({
        channel: SYNC_CHANNEL_NAME,
        type: 'STAGE_SYNC_V6',
        ...payload
      });
    }
  } else {
    sendStageSync(payload, platform.getProjectorWindow());
  }
}

export function syncFreezeButtonUI() {
  const btn = document.getElementById('btnFreezeStage');
  const lbl = document.getElementById('btnFreezeStageLabel');
  const on = Boolean(state.stage.isFrozen);
  if (btn) {
    btn.className = `h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition shrink-0 ${
      on
        ? 'bg-alba-freeze hover:opacity-90 border-alba-freeze text-white'
        : 'bg-alba-elevated hover:bg-alba-hover border-alba-border text-alba-ink'
    }`;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  if (lbl) {
    lbl.textContent = on ? t('header.frozen') : t('header.freeze');
  }
  const badge = document.getElementById('frozenModeBadge');
  if (badge) {
    badge.classList.toggle('hidden', !on);
  }
}

export async function toggleStageFrozen() {
  const nextFrozen = !state.stage.isFrozen;
  const payload = buildSyncPayload();

  if (nextFrozen) {
    state.stage.isFrozen = true;
    state.frozenSlideSnapshot = payload;
    if (platform.isDesktopNative()) {
      try {
        await platform.setStageFrozen(true, {
          channel: SYNC_CHANNEL_NAME,
          type: 'STAGE_SYNC_V6',
          ...payload
        });
      } catch (err) {
        state.stage.isFrozen = false;
        state.frozenSlideSnapshot = null;
        syncFreezeButtonUI();
        showToast('No se pudo congelar la proyección: ' + (err?.message || err), 'error');
        return false;
      }
    }
    syncFreezeButtonUI();
    showToast('Proyección externa congelada. Puedes navegar sin cambiar la pantalla.', 'default');
    return true;
  }

  state.stage.isFrozen = false;
  state.frozenSlideSnapshot = null;
  if (platform.isDesktopNative()) {
    try {
      await platform.setStageFrozen(false, null);
    } catch (err) {
      showToast('Error al descongelar proyector: ' + (err?.message || err), 'error');
    }
  }
  syncFreezeButtonUI();
  renderStage();
  showToast('Proyección en vivo reanudada', 'success');
  return false;
}

/* ---------------- Salvapantallas ---------------- */
export function updateScreensaverUI() {
  const btn = document.getElementById('btnSsToggle');
  if (!btn) return;
  const on = state.screensaver.running;
  btn.textContent = on ? t('stage.ssStop') : t('stage.ssStart');
  btn.className = `w-full py-2 rounded-lg text-xs font-semibold transition ${
    on ? 'bg-red-700 hover:bg-red-800 text-white' : 'bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink'
  }`;
}

export function renderScreensaverBookOptions() {
  const sel = document.getElementById('ssBook');
  const orderSel = document.getElementById('ssOrder');
  const row = document.getElementById('ssBibleOptionsRow');
  if (row) {
    row.classList.toggle('hidden', state.screensaver.source !== 'random');
  }
  if (orderSel) {
    orderSel.value = state.screensaver.order === 'sequential' ? 'sequential' : 'random';
  }
  if (!sel) return;

  const ver = hooks.getActiveVersions ? hooks.getActiveVersions()[0] : state.versions[0];
  const availSet = new Set(
    Object.entries(ver?.books || {})
      .filter(([, chs]) => chs && Object.keys(chs).length > 0)
      .map(([b]) => b)
  );
  const ordered = [];
  BIBLE_BOOKS_CATALOG.forEach((meta) => {
    if (availSet.has(meta.name)) ordered.push(meta.name);
  });
  availSet.forEach((b) => {
    if (!ordered.includes(b)) ordered.push(b);
  });

  if (state.screensaver.book && !availSet.has(state.screensaver.book)) {
    state.screensaver.book = '';
  }

  sel.innerHTML = '';
  const allOpt = document.createElement('option');
  allOpt.value = '';
  allOpt.textContent = t('stage.ssOptAllBible');
  sel.appendChild(allOpt);

  ordered.forEach((bookName) => {
    const opt = document.createElement('option');
    opt.value = bookName;
    opt.textContent = bookName;
    sel.appendChild(opt);
  });

  sel.value = state.screensaver.book || '';
}

function getOrderedBiblePool(ver, filterBook = '') {
  const pool = [];
  if (!ver?.books) return pool;
  const bookOrder = [];
  BIBLE_BOOKS_CATALOG.forEach((meta) => {
    if (ver.books[meta.name]) bookOrder.push(meta.name);
  });
  Object.keys(ver.books).forEach((b) => {
    if (!bookOrder.includes(b)) bookOrder.push(b);
  });

  const targetBooks = filterBook ? bookOrder.filter((b) => b === filterBook) : bookOrder;
  targetBooks.forEach((b) => {
    const chs = ver.books[b] || {};
    Object.keys(chs)
      .sort((a, bCh) => Number(a) - Number(bCh))
      .forEach((c) => {
        const vs = chs[c] || {};
        Object.keys(vs)
          .sort((a, bVs) => Number(a) - Number(bVs))
          .forEach((v) => {
            pool.push([b, c, v]);
          });
      });
  });
  return pool;
}

function pickScreensaverSlide() {
  const ss = state.screensaver;
  if (ss.source === 'random') {
    const ver = hooks.getActiveVersions ? hooks.getActiveVersions()[0] : state.versions[0];
    const pool = getOrderedBiblePool(ver, ss.book || '');
    if (!pool.length) return null;
    let pick;
    if (ss.order === 'sequential') {
      pick = pool[ss.idx % pool.length];
      ss.idx++;
    } else {
      let tries = 0;
      do {
        pick = pool[Math.floor(Math.random() * pool.length)];
        tries++;
      } while (pool.length > 1 && tries < 8 && String(pick) === ss.lastKey);
      ss.lastKey = String(pick);
    }
    return hooks.getProjectionSlide ? hooks.getProjectionSlide(pick[0], pick[1], pick[2]) : null;
  }
  const list =
    ss.source === 'saved' ? state.savedVerses : state.playlist.filter((x) => x.type !== 'custom');
  if (!list.length) return null;
  const it = list[ss.idx % list.length];
  ss.idx++;
  return {
    type: it.type || 'verse',
    reference: it.reference,
    text: it.text,
    comparisons: it.comparisons || null
  };
}

function screensaverTick() {
  const sl = pickScreensaverSlide();
  if (!sl) {
    stopScreensaver();
    renderStage();
    showToast('No hay versículos en la fuente elegida', 'warning');
    return;
  }
  if (hooks.onSlideProjected) hooks.onSlideProjected(sl, { auto: true });
}

export function startScreensaver() {
  stopScreensaver();
  const ss = state.screensaver;
  ss.running = true;
  ss.idx = 0;
  screensaverTick();
  if (ss.running) {
    ss.timerId = setInterval(screensaverTick, Math.max(3, Number(ss.intervalSec) || 20) * 1000);
  }
  updateScreensaverUI();
  renderStage();
}

export function stopScreensaver() {
  const ss = state.screensaver;
  if (ss.timerId) {
    clearInterval(ss.timerId);
    ss.timerId = null;
  }
  if (!ss.running) return;
  ss.running = false;
  updateScreensaverUI();
}

/* ---------------- Presets de fondo y controles UI ---------------- */
export function renderBgPresets() {
  const container = document.getElementById('bgPresetsContainer');
  if (!container) return;
  container.innerHTML = '';
  const all = [...DEFAULT_BG_PRESETS, ...state.customBgPresets];

  all.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.title = p.name;
    btn.className =
      'w-7 h-7 rounded-lg border-2 border-alba-border-strong hover:scale-105 transition shadow-sm';
    btn.style.background =
      p.mode === 'solid'
        ? p.solidColor
        : `linear-gradient(${p.angle || 135}deg, ${p.color1} 0%, ${p.color2} 100%)`;

    btn.addEventListener('click', () => {
      state.stage.bgMode = p.mode;
      if (p.mode === 'solid') state.stage.solidColor = p.solidColor;
      else {
        state.stage.gradColor1 = p.color1;
        state.stage.gradColor2 = p.color2;
        state.stage.gradAngle = p.angle || 135;
      }
      if (p.textColor) state.stage.textColor = p.textColor;
      if (p.refColor) state.stage.refColor = p.refColor;
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
    if (p.id && String(p.id).startsWith('custom-')) {
      btn.title = `${p.name} (clic derecho para eliminar)`;
      btn.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        state.customBgPresets = state.customBgPresets.filter((x) => x.id !== p.id);
        saveLocal(state);
        renderBgPresets();
        showToast('Fondo personalizado eliminado');
      });
    }
    container.appendChild(btn);
  });
}

export function renderLaserOverlayLocally() {
  const show = Boolean(state.laser?.enabled && state.laser?.visible);
  ['preview', 'fs'].forEach((prefix) => {
    const dot = document.getElementById(`${prefix}LaserDot`);
    if (!dot) return;
    dot.classList.toggle('hidden', !show);
    if (show) {
      dot.style.left = `${Number(state.laser.xPct) || 50}%`;
      dot.style.top = `${Number(state.laser.yPct) || 50}%`;
    }
  });
}

export function syncLaserButtonsUI() {
  const on = Boolean(state.laser?.enabled);
  const btn = document.getElementById('btnToggleLaser');
  if (btn) {
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  const fsBtn = document.getElementById('fsBtnLaser');
  if (fsBtn) {
    fsBtn.className = `px-3 py-1 rounded-lg text-xs transition ${
      on ? 'bg-red-600 hover:bg-red-700 text-white font-semibold' : 'bg-white/15 hover:bg-white/25'
    }`;
  }
  ['previewAspectFrame', 'fsAspectFrame'].forEach((id) => {
    const frame = document.getElementById(id);
    if (frame) {
      frame.classList.toggle('cursor-crosshair', on);
      frame.dataset.laserActive = on ? 'true' : 'false';
    }
  });
}

export function updateLaserState(partial) {
  state.laser = {
    enabled: Boolean(state.laser?.enabled),
    visible: Boolean(state.laser?.visible),
    xPct: Number.isFinite(Number(state.laser?.xPct)) ? Number(state.laser.xPct) : 50,
    yPct: Number.isFinite(Number(state.laser?.yPct)) ? Number(state.laser.yPct) : 50,
    ...partial
  };
  if (!state.laser.enabled) state.laser.visible = false;
  syncLaserButtonsUI();
  renderLaserOverlayLocally();
  sendLaserSync(state.laser, platform.getProjectorWindow());
}

export function bindStageLaserFrames() {
  const attach = (frameId) => {
    const frame = document.getElementById(frameId);
    if (!frame || frame.dataset.laserBound === '1') return;
    frame.dataset.laserBound = '1';

    const updateFromPointer = (clientX, clientY) => {
      if (!state.laser?.enabled) return;
      const rect = frame.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));
      updateLaserState({ visible: true, xPct, yPct });
    };

    frame.addEventListener('pointermove', (e) => updateFromPointer(e.clientX, e.clientY));
    frame.addEventListener('pointerdown', (e) => {
      if (state.laser?.enabled) updateFromPointer(e.clientX, e.clientY);
    });
    frame.addEventListener('pointerleave', () => {
      if (state.laser?.enabled && state.laser.visible) {
        updateLaserState({ visible: false });
      }
    });
  };
  attach('previewAspectFrame');
  attach('fsAspectFrame');
}

function assignCornerPosition(widgetKey, targetCorner) {
  const s = state.stage;
  if (!s.corners) s.corners = resolveCorners(s);
  const prevCorner = s.corners[widgetKey]?.corner || 'top-left';
  if (prevCorner === targetCorner) return;

  // Si otra esquina ocupaba el destino, intercambiar limpiamente
  const occupantKey = ['header', 'timer', 'version', 'footer'].find(
    (k) => k !== widgetKey && s.corners[k]?.corner === targetCorner
  );
  s.corners[widgetKey].corner = targetCorner;
  if (occupantKey && s.corners[occupantKey]) {
    s.corners[occupantKey].corner = prevCorner;
  }

  // Mantener espejos heredados sincronizados
  s.headerPos = s.corners.header.corner.endsWith('right') ? 'right' : 'left';
  s.footerPos = s.corners.footer.corner.endsWith('left') ? 'left' : 'right';
  s.timerPos = s.corners.timer.corner;
}

function toggleCornerEnabled(widgetKey, nextState = null) {
  const s = state.stage;
  if (!s.corners) s.corners = resolveCorners(s);
  const item = s.corners[widgetKey];
  if (!item) return;
  item.enabled = nextState !== null ? Boolean(nextState) : !item.enabled;
  if (widgetKey === 'header') s.headerEnabled = item.enabled;
  if (widgetKey === 'footer') s.footerEnabled = item.enabled;
  if (widgetKey === 'timer') s.timerWithVerse = item.enabled;
}

export function renderVisualCornersEditor() {
  const host = document.getElementById('visualCornersEditor');
  if (!host) return;
  const corners = resolveCorners(state.stage);
  state.stage.corners = corners;

  const cornerSlots = [
    { key: 'top-left', title: t('corners.topLeft') },
    { key: 'top-right', title: t('corners.topRight') },
    { key: 'bottom-left', title: t('corners.bottomLeft') },
    { key: 'bottom-right', title: t('corners.bottomRight') }
  ];
  const widgetLabels = {
    header: t('corners.header'),
    timer: t('corners.timer'),
    version: t('corners.version'),
    footer: t('corners.footer')
  };
  const widgetKeys = ['header', 'timer', 'version', 'footer'];

  const getWidgetForCorner = (cornerKey) =>
    widgetKeys.find((k) => corners[k]?.corner === cornerKey) || null;

  const { effAspect } = getTargetStageDimensions();
  const hasMultiVersions = state.versions.length > 1;

  host.innerHTML = `
    <div class="rounded-xl border border-alba-border-strong bg-gradient-to-br from-[#2b1d15] to-[#1a110c] p-2.5 text-alba-accent-ink select-none">
      <div class="flex items-center justify-between text-[10px] text-alba-ink-3 mb-2">
        <span>${escapeHtml(t('corners.visualTitle', { aspect: effAspect }))}</span>
        <span>${escapeHtml(hasMultiVersions ? t('corners.multiAvailable') : t('corners.multiHint'))}</span>
      </div>
      <div class="grid grid-cols-2 gap-2">
        ${cornerSlots
          .map((slot) => {
            const wKey = getWidgetForCorner(slot.key);
            const item = wKey ? corners[wKey] : null;
            const enabled = Boolean(item?.enabled);
            const isVersionDimmed = wKey === 'version' && !hasMultiVersions;
            let sample = '';
            if (wKey === 'header' || wKey === 'footer') {
              sample = (item?.text || '').trim() || t('corners.noTextYet');
            } else if (wKey === 'timer') {
              sample = '05:00';
            } else if (wKey === 'version') {
              sample = 'RVR1960';
            }
            return `
              <div data-corner-drop="${slot.key}" class="p-2 rounded-lg border transition ${
                enabled && !isVersionDimmed
                  ? 'border-amber-400/70 bg-white/10'
                  : 'border-white/15 bg-black/25 opacity-80'
              }">
                <div class="flex items-center justify-between gap-1 mb-1">
                  <span class="text-[9px] uppercase tracking-wider text-amber-200/80 font-bold">${slot.title}</span>
                  ${
                    wKey
                      ? `<button type="button" data-corner-toggle="${wKey}" class="px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 transition ${
                          enabled ? 'bg-amber-600 text-white' : 'bg-white/15 text-alba-ink-3 hover:bg-white/25'
                        }">${enabled ? ICON_EYE : ICON_EYE_OFF}<span>${enabled ? 'Activo' : 'Oculto'}</span></button>`
                      : ''
                  }
                </div>
                ${
                  wKey
                    ? `<div draggable="true" data-corner-drag="${wKey}" class="cursor-grab active:cursor-grabbing flex items-center justify-between gap-1.5">
                        <div class="min-w-0">
                          <div class="text-[11px] font-bold text-white truncate">${widgetLabels[wKey]}</div>
                          <div class="text-[10px] text-alba-ink-3 truncate">${escapeHtml(sample)}</div>
                        </div>
                        <select data-corner-move="${wKey}" title="Mover a esquina" class="bg-alba-elevated border border-white/20 rounded px-1 py-0.5 text-[10px] text-alba-ink shrink-0">
                          ${cornerSlots
                            .map(
                              (opt) =>
                                `<option value="${opt.key}" ${opt.key === slot.key ? 'selected' : ''}>${opt.title}</option>`
                            )
                            .join('')}
                        </select>
                      </div>`
                    : `<p class="text-[10px] text-alba-ink-3">Sin asignar</p>`
                }
              </div>
            `;
          })
          .join('')}
      </div>
    </div>
  `;

  host.querySelectorAll('[data-corner-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      toggleCornerEnabled(btn.dataset.cornerToggle);
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });

  host.querySelectorAll('[data-corner-move]').forEach((sel) => {
    sel.addEventListener('change', () => {
      assignCornerPosition(sel.dataset.cornerMove, sel.value);
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });

  let draggingWidget = null;
  host.querySelectorAll('[data-corner-drag]').forEach((el) => {
    el.addEventListener('dragstart', (e) => {
      draggingWidget = el.dataset.cornerDrag;
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggingWidget);
      }
    });
  });
  host.querySelectorAll('[data-corner-drop]').forEach((zone) => {
    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('ring-2', 'ring-amber-400');
    });
    zone.addEventListener('dragleave', () => {
      zone.classList.remove('ring-2', 'ring-amber-400');
    });
    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('ring-2', 'ring-amber-400');
      const wKey = draggingWidget || e.dataTransfer?.getData('text/plain');
      draggingWidget = null;
      if (!wKey) return;
      assignCornerPosition(wKey, zone.dataset.cornerDrop);
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });
  enhanceAllCustomControls(host);
}

export function syncStageControlsUI() {
  const s = state.stage;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v;
  };
  const setText = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.textContent = v;
  };
  const setChecked = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(v);
  };

  setVal('stageFontFamily', s.fontFamily);
  const dispFontPx = s.forceMaxFontSize && state.fitPx ? state.fitPx : s.fontSizePx;
  setVal('fontSizeSlider', dispFontPx);
  setVal('fontSizeNumber', dispFontPx);
  setVal('refSizeSlider', s.refSizePx);
  setText('refSizeLabel', `${s.refSizePx}px`);
  setVal('refAlignSelect', s.refAlign || 'inherit');
  setVal('lineHeightSlider', s.lineHeight);
  setText('lineHeightLabel', Number(s.lineHeight).toFixed(2));
  const letterEm = Number(s.letterSpacingEm || 0);
  setVal('letterSpacingSlider', letterEm);
  setText('letterSpacingLabel', `${letterEm.toFixed(2)}em`);
  setChecked('textShadowToggle', s.textShadow);
  setChecked('forceMaxFontToggle', s.forceMaxFontSize);
  setChecked('cfgForceMaxFont', s.forceMaxFontSize);
  const lockFont = Boolean(s.forceMaxFontSize);
  ['fontSizeSlider', 'fontSizeNumber', 'btnFontDec', 'btnFontInc'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.disabled = lockFont;
  });

  const cs = { ...defaultCornerStyle(), ...(s.cornerStyle || {}) };
  s.cornerStyle = cs;
  setChecked('cfgCornerMatchRef', cs.matchRefStyle);
  setVal('cfgCornerFontFamily', cs.fontFamily);
  setVal('cfgCornerFontSize', cs.fontSizePx);
  setText('cfgCornerFontSizeVal', `${cs.fontSizePx}px`);
  setVal('cfgCornerTextColor', cs.textColor);
  setChecked('cfgCornerBgEnabled', cs.bgEnabled);
  setVal('cfgCornerBgColor', cs.bgColor);
  setVal('cfgCornerBgOpacity', cs.bgOpacity);
  setText('cfgCornerBgOpacityVal', `${cs.bgOpacity}%`);
  const customBox = document.getElementById('cfgCornerCustomBox');
  if (customBox) {
    customBox.classList.toggle('hidden', Boolean(cs.matchRefStyle));
    customBox.classList.toggle('opacity-50', Boolean(cs.matchRefStyle));
    customBox.classList.toggle('pointer-events-none', Boolean(cs.matchRefStyle));
  }
  [
    ['btnCornerBold', cs.bold],
    ['btnCornerItalic', cs.italic],
    ['btnCornerUpper', cs.uppercase]
  ].forEach(([id, on]) => {
    const el = document.getElementById(id);
    if (el) {
      el.className = `px-2 py-1 text-[11px] rounded-md transition ${
        on ? 'bg-alba-accent text-alba-accent-ink' : 'text-alba-ink-3'
      }`;
    }
  });

  syncFreezeButtonUI();

  document.querySelectorAll('.align-btn').forEach((btn) => {
    const active = btn.dataset.align === s.align;
    btn.className = `align-btn px-2 py-1 text-[11px] rounded-md inline-flex items-center justify-center transition ${
      active
        ? 'bg-alba-elevated text-alba-ink font-semibold shadow-sm'
        : 'text-alba-ink-3 hover:text-alba-ink'
    }`;
  });

  document.querySelectorAll('.bg-mode-btn').forEach((btn) => {
    const active = btn.dataset.bgMode === s.bgMode;
    btn.className = `bg-mode-btn px-2 py-0.5 text-[10px] font-semibold rounded-md transition ${
      active
        ? 'bg-alba-elevated text-alba-ink shadow-sm'
        : 'text-alba-ink-3'
    }`;
  });
  document.getElementById('bgControlSolid')?.classList.toggle('hidden', s.bgMode !== 'solid');
  document.getElementById('bgControlGradient')?.classList.toggle('hidden', s.bgMode !== 'gradient');
  document.getElementById('bgControlImage')?.classList.toggle('hidden', s.bgMode !== 'image');

  setVal('bgSolidColor', s.solidColor);
  setVal('bgGradColor1', s.gradColor1);
  setVal('bgGradColor2', s.gradColor2);
  setVal('bgGradAngle', s.gradAngle);
  setVal('bgOverlaySlider', s.bgOverlayOpacity);
  setText('bgOverlayVal', `${s.bgOverlayOpacity}%`);
  setVal('bgBlurSlider', s.bgBlur);
  setText('bgBlurVal', `${s.bgBlur}px`);
  setVal('stageTextColor', s.textColor);
  setVal('stageRefColor', s.refColor);

  document.querySelectorAll('.aspect-opt-btn').forEach((btn) => {
    const active = btn.dataset.aspect === s.aspectRatio;
    btn.className = `aspect-opt-btn py-2 px-2 rounded-xl border text-xs font-semibold transition ${
      active
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent shadow-sm'
        : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
    }`;
  });
  const autoOpt = document.getElementById('aspectOptAuto');
  if (autoOpt) {
    const detected = getEffectiveAspectRatio({ ...s, aspectRatio: 'auto' }, resolveTargetMonitor());
    autoOpt.textContent = `Auto (${detected})`;
  }

  setVal('cfgVerticalAlign', s.verticalAlign);
  setVal('cfgRefPosition', s.refPosition);
  const padVal = Number.isFinite(Number(s.paddingPct)) ? Number(s.paddingPct) : 8;
  setVal('cfgPaddingSlider', padVal);
  setText('cfgPaddingLabel', `${padVal}%`);

  const corners = resolveCorners(s);
  s.corners = corners;
  setVal('cfgHeaderText', corners.header.text);
  setVal('cfgFooterText', corners.footer.text);
  setChecked('cfgFrameEnabled', s.frameEnabled);
  setVal('cfgFrameColor', s.frameColor);
  setChecked('cfgDualEnabled', s.dualEnabled);
  if (hooks.renderDualVersionSelects) hooks.renderDualVersionSelects();
  renderStageTabs();
  [
    ['btnBold', s.bold],
    ['btnItalic', s.italic],
    ['btnRefBold', s.refBold !== false],
    ['btnRefItalic', Boolean(s.refItalic)],
    ['btnRefUpper', s.refUppercase !== false]
  ].forEach(([id, on]) => {
    const el = document.getElementById(id);
    if (el) {
      el.className = `px-2 py-1 text-[11px] rounded-md transition ${
        on ? 'bg-alba-accent text-alba-accent-ink' : 'text-alba-ink-3'
      }`;
    }
  });
  syncLaserButtonsUI();
  setVal('ssSource', state.screensaver.source);
  setVal('ssInterval', state.screensaver.intervalSec);
  renderScreensaverBookOptions();
  updateScreensaverUI();
  syncAllCustomControls();
}

export function setupCollapsibleCards() {
  document.querySelectorAll('[data-collapsible-card]').forEach((card) => {
    const header = card.firstElementChild;
    const title = header.querySelector('span');
    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'accordion-body-wrap';
    const bodyInner = document.createElement('div');
    bodyInner.className = 'accordion-body-inner space-y-3';
    Array.from(card.children)
      .slice(1)
      .forEach((ch) => bodyInner.appendChild(ch));
    bodyWrap.appendChild(bodyInner);
    card.appendChild(bodyWrap);
    const chev = document.createElement('span');
    chev.innerHTML = ICON_CHEVRON;
    if (chev.firstChild) chev.firstChild.classList.add('transition-transform', 'duration-200');
    title.prepend(chev);
    title.classList.add('inline-flex', 'items-center', 'gap-1.5', 'cursor-pointer', 'select-none');
    const apply = (collapsed) => {
      card.dataset.collapsed = collapsed ? '1' : '0';
      bodyWrap.classList.toggle('accordion-collapsed', collapsed);
      bodyWrap.setAttribute('aria-hidden', collapsed ? 'true' : 'false');
      chev.firstChild.style.transform = collapsed ? 'rotate(-90deg)' : '';
      Array.from(header.children).forEach((c) => {
        if (c !== title) c.classList.toggle('hidden', collapsed);
      });
    };
    title.addEventListener('click', () => apply(card.dataset.collapsed !== '1'));
    apply(card.dataset.startCollapsed === '1');
  });
}

export function openPrimaryFullscreen() {
  const ov = document.getElementById('fullscreenOverlay');
  if (!ov) return;
  ov.classList.remove('hidden');
  applyAspectToFullscreenFrame();
  renderStage();
  if (ov.requestFullscreen) ov.requestFullscreen().catch(() => {});
}

export function closePrimaryFullscreen() {
  const ov = document.getElementById('fullscreenOverlay');
  if (ov) ov.classList.add('hidden');
  if (document.fullscreenElement && document.exitFullscreen) {
    document.exitFullscreen().catch(() => {});
  }
}
