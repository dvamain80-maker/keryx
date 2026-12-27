import {
  computeBackgroundCss,
  escapeHtml,
  getEffectiveAspectRatio,
  getFontFamilyCss,
  getNumericAspect,
  resolveCorners
} from '../core/utils.js';

function hexToRgba(hex, opacityPct) {
  const clean = String(hex || '#000000').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) || 0;
  const g = parseInt(full.slice(2, 4), 16) || 0;
  const b = parseInt(full.slice(4, 6), 16) || 0;
  const a = Math.max(0, Math.min(1, Number(opacityPct ?? 40) / 100));
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

export function buildStageTextHtml(slide, fontSizePx, lineHeight, align = 'center') {
  const px = Math.max(10, Math.round(fontSizePx));

  if (slide.type === 'compare' && Array.isArray(slide.comparisons) && slide.comparisons.length > 0) {
    const cols = slide.comparisons.length === 2 ? 'grid-cols-2' : 'grid-cols-3';
    const cmpPx = Math.max(12, Math.round(px * 0.62));
    const lblPx = Math.max(10, Math.round(cmpPx * 0.55));
    return `
      <div class="stage-cmp-grid ${cols}" style="display:grid; grid-template-columns: repeat(${slide.comparisons.length}, minmax(0, 1fr));">
        ${slide.comparisons
          .map(
            (c) => `
          <div class="stage-cmp-card">
            <div class="stage-cmp-label" style="font-size:${lblPx}px">${escapeHtml(c.label)}</div>
            <p style="font-size:${cmpPx}px; line-height:${lineHeight}">${escapeHtml(c.text)}</p>
          </div>
        `
          )
          .join('')}
      </div>
    `;
  }

  if (slide.type === 'wordstudy' && slide.wordStudy) {
    const ws = slide.wordStudy;
    const wordPx = Math.max(40, Math.round(px * 2.15));
    const metaPx = Math.max(20, Math.round(px * 0.62));
    const glossPx = Math.max(28, Math.round(px * 1.05));
    const defPx = Math.max(20, Math.round(px * 0.58));
    const isRtl = ws.dir === 'rtl';
    return `
      <div class="stage-wordstudy">
        <div class="stage-ws-word" dir="${isRtl ? 'rtl' : 'ltr'}" lang="${escapeHtml(ws.lang || 'grc')}" style="font-size:${wordPx}px">${escapeHtml(ws.word || '')}</div>
        <div class="stage-ws-meta" style="font-size:${metaPx}px">
          ${ws.translit ? `<span style="font-style:italic">${escapeHtml(ws.translit)}</span>` : ''}
          ${ws.strong ? `<span class="stage-ws-strong">${escapeHtml(ws.strong)}</span>` : ''}
          ${ws.morph ? `<span style="opacity:0.78">${escapeHtml(ws.morph)}</span>` : ''}
        </div>
        ${ws.gloss ? `<div class="stage-ws-gloss" style="font-size:${glossPx}px">"${escapeHtml(ws.gloss)}"</div>` : ''}
        ${ws.definition ? `<div class="stage-ws-def" style="font-size:${defPx}px">${escapeHtml(ws.definition)}</div>` : ''}
      </div>
    `;
  }

  if (slide.type === 'interlinear' && slide.interlinear) {
    const il = slide.interlinear;
    const st = il.stageStyle || {};
    const isRtl = il.dir === 'rtl' || il.lang === 'he';
    const flowDir = isRtl && st.hebrewDir === 'ltr' ? 'ltr' : il.dir || 'ltr';
    const normAlign = ['left', 'center', 'right', 'justify'].includes(align) ? align : 'center';
    const flowJustify =
      normAlign === 'center'
        ? 'center'
        : normAlign === 'justify'
          ? 'space-between'
          : normAlign === 'left'
            ? flowDir === 'rtl'
              ? 'flex-end'
              : 'flex-start'
            : flowDir === 'rtl'
              ? 'flex-start'
              : 'flex-end';
    const trTextAlign = normAlign;
    const scaleFactor = Math.max(0.45, Math.min(3.5, px / 48));
    const wordScale = Math.max(0.5, Math.min(2.0, (Number(st.wordScale) || 100) / 100));
    const metaScale = Math.max(0.5, Math.min(1.8, (Number(st.metaScale) || 100) / 100));
    const wordGapPx = Math.max(
      4,
      Math.min(64, Math.round((Number(st.wordGapPx) || 16) * Math.max(0.7, Math.min(1.6, scaleFactor))))
    );
    const origPx = Math.max(14, Math.round((isRtl ? 52 : 44) * wordScale * scaleFactor));
    const strongPx = Math.max(9, Math.round(17 * metaScale * scaleFactor));
    const morphPx = Math.max(8, Math.round(13 * metaScale * scaleFactor));
    const glossPx = Math.max(10, Math.round(21 * metaScale * scaleFactor));
    const trPx = Math.max(9, Math.round(16 * metaScale * scaleFactor));
    const trTextPx = Math.max(12, Math.round(30 * scaleFactor));
    const trLblPx = Math.max(9, Math.round(14 * scaleFactor));

    const hebStack = st.hebrewFont
      ? `'${String(st.hebrewFont).replace(/'/g, '')}', 'Frank Ruhl Libre', 'Noto Serif Hebrew', 'Times New Roman', serif`
      : `'Frank Ruhl Libre', 'Noto Serif Hebrew', 'Times New Roman', serif`;
    const grcStack = st.greekFont
      ? `'${String(st.greekFont).replace(/'/g, '')}', 'Gentium Plus', 'EB Garamond', 'Palatino Linotype', Georgia, serif`
      : `'Gentium Plus', 'EB Garamond', 'Palatino Linotype', Georgia, serif`;
    const wordFont = isRtl ? hebStack : grcStack;

    const useCustom = Boolean(st.useCustomColors);
    const wordStyle = `font-size:${origPx}px;font-family:${wordFont};${useCustom && st.wordColor ? `color:${escapeHtml(st.wordColor)};` : ''}`;
    const strongStyle = `font-size:${strongPx}px;${useCustom && st.strongColor ? `color:${escapeHtml(st.strongColor)};` : ''}`;
    const morphStyle = `font-size:${morphPx}px;${useCustom && st.morphColor ? `color:${escapeHtml(st.morphColor)};` : ''}`;
    const glossStyle = `font-size:${glossPx}px;${useCustom && st.glossColor ? `color:${escapeHtml(st.glossColor)};` : ''}`;

    const showTr = st.showTranslation !== false;
    const trs = showTr && Array.isArray(il.translations) ? il.translations : [];
    const trCols = Math.min(3, Math.max(1, trs.length));
    const trHtml =
      trs.length > 0
        ? `<div class="stage-il-translations" style="grid-template-columns: repeat(${trCols}, minmax(0, 1fr));">
            ${trs
              .map(
                (tr) => `
              <div class="stage-il-tr-card" style="text-align:${trTextAlign}">
                <div class="stage-il-tr-lbl" style="font-size:${trLblPx}px">${escapeHtml(tr.label || '')}</div>
                <p class="stage-il-tr-text" style="font-size:${trTextPx}px;text-align:${trTextAlign}">${escapeHtml(tr.text || '')}</p>
              </div>`
              )
              .join('')}
          </div>`
        : '';
    const wordsHtml = (il.words || [])
      .map(
        (w) => `
        <div class="stage-il-col">
          ${il.showStrong && w.s ? `<span class="stage-il-strong" dir="ltr" style="${strongStyle}">${escapeHtml(w.s)}</span>` : ''}
          <span class="stage-il-word" dir="${isRtl ? 'rtl' : 'ltr'}" data-hebrew="${isRtl ? '1' : '0'}" lang="${escapeHtml(il.lang || 'grc')}" style="${wordStyle}">${escapeHtml(w.w || '')}</span>
          ${il.showMorph && w.m ? `<span class="stage-il-morph" dir="ltr" style="${morphStyle}">${escapeHtml(w.m)}</span>` : ''}
          ${il.showTranslit && w.tr ? `<span class="stage-il-tr" dir="ltr" style="font-size:${trPx}px">${escapeHtml(w.tr)}</span>` : ''}
          ${il.showGloss && w.gloss ? `<span class="stage-il-gloss" dir="ltr" style="${glossStyle}">${escapeHtml(w.gloss)}</span>` : ''}
        </div>`
      )
      .join('');
    return `
      <div class="stage-interlinear-wrap">
        ${trHtml}
        <div class="stage-il-flow" dir="${flowDir}" style="justify-content:${flowJustify};gap:${Math.round(wordGapPx * 0.75)}px ${wordGapPx}px">${wordsHtml}</div>
      </div>
    `;
  }

  return `<p style="font-size:${px}px; line-height:${lineHeight}">${escapeHtml(slide.text || '')}</p>`;
}

function buildPptxSheetHtml(slide, sheetW, sheetH, { isOriginal, appFontCss }) {
  const slideHeightPt = (slide.slideHeightEmu || 6858000) / 12700;
  const ptToPx = sheetH / Math.max(1, slideHeightPt);

  const bgCss = isOriginal
    ? slide.bgGradient || slide.bgColor || '#FFFFFF'
    : 'rgba(255, 255, 255, 0.96)';

  const sheetExtraStyle = isOriginal
    ? `width:${sheetW}px;height:${sheetH}px;background:${bgCss};`
    : `width:${sheetW}px;height:${sheetH}px;background:${bgCss};border-radius:18px;box-shadow:0 14px 38px rgba(0,0,0,0.42);`;

  const bgImgHtml =
    isOriginal && slide.bgImageResolved
      ? `<img src="${escapeHtml(slide.bgImageResolved)}" alt="" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:${slide.bgOpacity ?? 1};pointer-events:none;" />`
      : '';

  const elementsHtml = (slide.elements || [])
    .map((el) => {
      const boxBase = `left:${el.xPct}%;top:${el.yPct}%;width:${el.wPct}%;height:${el.hPct}%;${
        el.rot ? `transform:rotate(${el.rot}deg);` : ''
      }`;

      if (el.kind === 'image' && el.mediaResolved) {
        return `<img class="stage-pptx-el" src="${escapeHtml(el.mediaResolved)}" alt="" style="${boxBase}object-fit:fill;opacity:${el.opacity ?? 1};pointer-events:none;" />`;
      }

      if (el.kind === 'text' && Array.isArray(el.paragraphs)) {
        const bgShape = el.fillColor ? `background:${escapeHtml(el.fillColor)};` : '';
        const vAlign = el.vAlign || 'flex-start';
        const whiteSpace = el.wrap === 'none' ? 'pre' : 'pre-wrap';
        const padX = Math.max(2, Math.round(4 * ptToPx));
        const padY = Math.max(1, Math.round(2 * ptToPx));
        const pHtml = el.paragraphs
          .map((p) => {
            const spans = (p.runs || [])
              .map((r) => {
                if (r.text === '\n') return '<br />';
                const fs = Math.max(8, (r.fontSizePt || 18) * ptToPx).toFixed(1);
                const fw = r.bold ? '700' : '400';
                const fst = r.italic ? 'italic' : 'normal';
                const td = r.underline ? 'underline' : 'none';
                const col = isOriginal
                  ? escapeHtml(r.color || '#000000')
                  : escapeHtml(r.color || '#1F140C');
                const ff =
                  isOriginal && r.fontFamily
                    ? `'${escapeHtml(r.fontFamily)}', serif`
                    : isOriginal
                      ? "'Times New Roman', Georgia, serif"
                      : appFontCss;
                return `<span style="font-size:${fs}px;font-weight:${fw};font-style:${fst};text-decoration:${td};color:${col};font-family:${ff};">${escapeHtml(r.text)}</span>`;
              })
              .join('');
            return `<p style="margin:0;text-align:${escapeHtml(p.align || 'left')};line-height:${p.lineHeight || 1.15};white-space:${whiteSpace};word-break:break-word;">${spans}</p>`;
          })
          .join('');
        return `<div class="stage-pptx-el" style="${boxBase}${bgShape}display:flex;flex-direction:column;justify-content:${vAlign};padding:${padY}px ${padX}px;overflow:visible;">${pHtml}</div>`;
      }
      return '';
    })
    .join('');

  return `<div class="stage-pptx-sheet" style="${sheetExtraStyle}">${bgImgHtml}${elementsHtml}</div>`;
}

export function renderStageIntoDom(els, payload, frameWidth) {
  const cfg = payload.stage;
  const slide = payload.slide || { type: 'custom', reference: '', text: '' };
  const timer = payload.timer || { label: 'TIEMPO', clock: '05:00', pct: 100 };
  const fitPx = payload.fitPx || cfg.fontSizePx;
  const pptxMode = payload.pptxDisplayMode || 'theme';

  const effAspect = cfg.effectiveAspectRatio || getEffectiveAspectRatio(cfg, payload.targetMonitor);
  const aspect = getNumericAspect(effAspect);
  const stageW = Math.max(640, Number(payload.stageWidth) || 1280);
  const stageH = Math.max(360, Number(payload.stageHeight) || Math.round(stageW / aspect));
  const stageEl = els.stageEl;

  const scale = Math.max(0.05, (frameWidth || 444) / stageW);
  const paddingPct = Number.isFinite(Number(cfg.paddingPct)) ? Math.max(0, Number(cfg.paddingPct)) : 8;
  stageEl.style.position = 'absolute';
  stageEl.style.left = '0';
  stageEl.style.top = '0';
  stageEl.style.width = `${stageW}px`;
  stageEl.style.height = `${stageH}px`;
  stageEl.style.transformOrigin = '0 0';
  stageEl.style.transform = `scale(${scale})`;
  const padX = Math.round((stageW * paddingPct) / 100);
  const padY = Math.round((stageH * paddingPct) / 100);
  stageEl.style.padding = `${padY}px ${padX}px`;
  stageEl.style.color = cfg.textColor;
  const appFontCss = getFontFamilyCss(cfg.fontFamily);
  stageEl.style.fontFamily = appFontCss;
  stageEl.classList.toggle('stage-text-shadow', Boolean(cfg.textShadow));

  const hasStructuredPptx =
    slide.type === 'pptx' && Array.isArray(slide.elements) && slide.elements.length > 0;
  const isPptxOriginal = slide.type === 'pptx' && pptxMode === 'original';
  const hidePptxContent = Boolean(cfg.isTimerProjected || cfg.isClearText || cfg.isBlackout);

  const useRichPptxLayer =
    hasStructuredPptx && !hidePptxContent && (isPptxOriginal || Boolean(slide.hasImages));

  const showLegacyImageLayer =
    !useRichPptxLayer &&
    !hidePptxContent &&
    slide.type === 'pptx' &&
    Boolean(slide.imageResolved) &&
    (isPptxOriginal || (!String(slide.text || '').trim() && slide.isImageOnly));

  if (!hidePptxContent && useRichPptxLayer && isPptxOriginal) {
    stageEl.style.background = slide.bgColor || '#111111';
  } else if (!hidePptxContent && isPptxOriginal && slide.bgColor && !slide.bgImageResolved) {
    stageEl.style.background = slide.bgColor;
  } else if (!hidePptxContent && showLegacyImageLayer) {
    stageEl.style.background = '#FFFFFF';
  } else if (!hidePptxContent && isPptxOriginal && (slide.bgImageResolved || slide.imageResolved)) {
    stageEl.style.background = '#111111';
  } else {
    stageEl.style.background = computeBackgroundCss(cfg);
  }

  if (!hidePptxContent && !useRichPptxLayer && isPptxOriginal && slide.bgImageResolved) {
    els.bgImg.classList.remove('hidden');
    els.bgImg.style.backgroundImage = `url("${slide.bgImageResolved}")`;
    els.bgImg.style.backgroundSize = 'cover';
    els.bgImg.style.filter = 'none';
    els.bgImg.style.transform = 'none';
    if (slide.text) {
      els.bgOv.classList.remove('hidden');
      els.bgOv.style.opacity = '0.24';
    } else {
      els.bgOv.classList.add('hidden');
    }
  } else if (!hidePptxContent && showLegacyImageLayer && !slide.bgImageResolved && slide.text) {
    els.bgImg.classList.remove('hidden');
    els.bgImg.style.backgroundImage = `url("${slide.imageResolved}")`;
    els.bgImg.style.backgroundSize = 'contain';
    els.bgImg.style.filter = 'none';
    els.bgImg.style.transform = 'none';
    els.bgOv.classList.add('hidden');
  } else if (cfg.bgMode === 'image' && cfg.bgImageDataUrl && (!isPptxOriginal || hidePptxContent)) {
    els.bgImg.classList.remove('hidden');
    els.bgImg.style.backgroundImage = `url("${cfg.bgImageDataUrl}")`;
    els.bgImg.style.backgroundSize = 'cover';
    els.bgImg.style.filter = cfg.bgBlur > 0 ? `blur(${cfg.bgBlur}px)` : 'none';
    els.bgImg.style.transform = cfg.bgBlur > 0 ? 'scale(1.06)' : 'none';
    els.bgOv.classList.remove('hidden');
    els.bgOv.style.opacity = String((cfg.bgOverlayOpacity ?? 45) / 100);
  } else {
    els.bgImg.classList.add('hidden');
    els.bgImg.style.backgroundImage = '';
    els.bgOv.classList.add('hidden');
  }

  if (els.pptxImg) {
    const showFullImg =
      !useRichPptxLayer && !hidePptxContent && showLegacyImageLayer && !String(slide.text || '').trim();
    if (showFullImg) {
      els.pptxImg.src = slide.imageResolved;
      els.pptxImg.classList.remove('hidden');
    } else {
      els.pptxImg.classList.add('hidden');
      els.pptxImg.removeAttribute('src');
    }
  }

  const corners = resolveCorners(cfg);
  const showHeaderText = Boolean(corners.header.enabled && (corners.header.text || '').trim() && !cfg.isClearText);
  const showFooterText = Boolean(corners.footer.enabled && (corners.footer.text || '').trim() && !cfg.isClearText);
  const showMiniTimer = Boolean(corners.timer.enabled && !cfg.isTimerProjected && !cfg.isBlackout && !cfg.isClearText);
  const hasMultipleBibles = Number(payload.versionsCount || 0) > 1;
  const verCode = String(slide.versionCode || '').trim();
  const showVersionCorner = Boolean(
    corners.version.enabled &&
      hasMultipleBibles &&
      verCode &&
      slide.type === 'verse' &&
      !cfg.isClearText &&
      !cfg.isBlackout &&
      !cfg.isTimerProjected
  );

  const cornerSlotEls = {
    'top-left': els.slotTopLeft || els.topBar,
    'top-right': els.slotTopRight || els.topBar,
    'bottom-left': els.slotBottomLeft || els.bottomBar,
    'bottom-right': els.slotBottomRight || els.bottomBar
  };

  let hasTopWidget = false;
  let hasBottomWidget = false;

  const placeCornerWidget = (el, active, cornerKey, textContent, { hideInsteadOfNone = false } = {}) => {
    if (!el) return;
    if (active) {
      const slot = cornerSlotEls[cornerKey];
      if (slot && el.parentElement !== slot) {
        slot.appendChild(el);
      }
      el.textContent = textContent;
      el.style.textAlign = cornerKey.endsWith('right') ? 'right' : 'left';
      el.classList.remove('hidden');
      el.style.display = '';
      el.style.visibility = 'visible';
      if (cornerKey.startsWith('top')) hasTopWidget = true;
      else hasBottomWidget = true;
    } else {
      el.textContent = '';
      el.classList.add('hidden');
      if (hideInsteadOfNone) el.style.visibility = 'hidden';
      else el.style.display = 'none';
    }
  };

  const letterEm = Number(cfg.letterSpacingEm || 0);
  const refWeight = cfg.refBold === false ? '400' : '700';
  const refStyle = cfg.refItalic ? 'italic' : 'normal';
  const refUpper = cfg.refUppercase !== false;

  const cs = cfg.cornerStyle && typeof cfg.cornerStyle === 'object' ? cfg.cornerStyle : {};
  const matchRef = cs.matchRefStyle !== false;
  const cornerFontCss = matchRef ? appFontCss : getFontFamilyCss(cs.fontFamily || 'sans');
  const cornerColor = matchRef ? cfg.refColor : cs.textColor || '#FDF8F2';
  const cornerWeight = matchRef ? refWeight : cs.bold !== false ? '700' : '400';
  const cornerItalic = matchRef ? refStyle : cs.italic ? 'italic' : 'normal';
  const cornerUpper = matchRef ? refUpper : cs.uppercase !== false;
  const cornerPx = Math.max(10, Math.min(42, Number(cs.fontSizePx) || 16));
  const cornerBgEnabled = cs.bgEnabled !== false;
  const cornerBgCss = cornerBgEnabled ? hexToRgba(cs.bgColor || '#000000', cs.bgOpacity ?? 40) : 'transparent';

  const applyCornerStyling = (el, isTimer = false) => {
    if (!el) return;
    el.style.color = cornerColor;
    el.style.background = cornerBgCss;
    el.style.borderColor = cornerBgEnabled ? 'rgba(255, 255, 255, 0.18)' : 'transparent';
    if (!isTimer) {
      el.style.fontFamily = cornerFontCss;
      el.style.fontSize = `${cornerPx}px`;
      el.style.fontWeight = cornerWeight;
      el.style.fontStyle = cornerItalic;
      el.style.textTransform = cornerUpper ? 'uppercase' : 'none';
      if (cornerBgEnabled) {
        el.style.padding = '4px 12px';
        el.style.borderRadius = '9999px';
      } else {
        el.style.padding = '0';
        el.style.borderRadius = '0';
      }
    } else {
      el.style.fontSize = `${Math.max(18, Math.round(cornerPx * 1.45))}px`;
    }
  };

  placeCornerWidget(els.headerEl, showHeaderText, corners.header.corner, corners.header.text, { hideInsteadOfNone: true });
  placeCornerWidget(els.miniTimer, showMiniTimer, corners.timer.corner, timer.clock);
  placeCornerWidget(els.versionCorner, showVersionCorner, corners.version.corner, verCode);
  placeCornerWidget(els.footerEl, showFooterText, corners.footer.corner, corners.footer.text, { hideInsteadOfNone: true });

  applyCornerStyling(els.headerEl, false);
  applyCornerStyling(els.footerEl, false);
  applyCornerStyling(els.versionCorner, false);
  applyCornerStyling(els.miniTimer, true);

  if (els.topBar) {
    els.topBar.classList.toggle('hidden', !hasTopWidget);
    els.topBar.style.display = hasTopWidget ? 'flex' : 'none';
  }
  if (els.bottomBar) {
    els.bottomBar.classList.toggle('hidden', !hasBottomWidget);
    els.bottomBar.style.display = hasBottomWidget ? 'flex' : 'none';
  }

  if (els.pptxLayer) {
    if (useRichPptxLayer) {
      const pptxAspect =
        (slide.slideWidthEmu || 9144000) / Math.max(1, slide.slideHeightEmu || 6858000);
      const padFrac = isPptxOriginal ? 0 : Math.max(0, Math.min(0.22, paddingPct / 100));
      const extraTop = hasTopWidget && !isPptxOriginal ? 66 : 0;
      const extraBot = hasBottomWidget && !isPptxOriginal ? 66 : 0;
      const availW = Math.max(200, stageW * (1 - 2 * padFrac));
      const availH = Math.max(160, stageH * (1 - 2 * padFrac) - extraTop - extraBot);

      let sheetW;
      let sheetH;
      if (availW / availH > pptxAspect) {
        sheetH = availH;
        sheetW = sheetH * pptxAspect;
      } else {
        sheetW = availW;
        sheetH = sheetW / pptxAspect;
      }

      els.pptxLayer.style.paddingTop = isPptxOriginal ? '0' : `${Math.round(stageH * padFrac + extraTop)}px`;
      els.pptxLayer.style.paddingBottom = isPptxOriginal ? '0' : `${Math.round(stageH * padFrac + extraBot)}px`;
      els.pptxLayer.style.paddingLeft = isPptxOriginal ? '0' : `${Math.round(stageW * padFrac)}px`;
      els.pptxLayer.style.paddingRight = isPptxOriginal ? '0' : `${Math.round(stageW * padFrac)}px`;
      els.pptxLayer.innerHTML = buildPptxSheetHtml(slide, Math.round(sheetW), Math.round(sheetH), {
        isOriginal: isPptxOriginal,
        appFontCss
      });
      els.pptxLayer.classList.remove('hidden');
      els.pptxLayer.style.display = 'flex';
    } else {
      els.pptxLayer.classList.add('hidden');
      els.pptxLayer.style.display = 'none';
      els.pptxLayer.innerHTML = '';
    }
  }

  const justifyMap = { top: 'flex-start', center: 'center', bottom: 'flex-end' };
  els.centerZone.style.justifyContent = cfg.isTimerProjected
    ? 'center'
    : justifyMap[cfg.verticalAlign] || 'center';
  els.centerZone.style.textAlign = cfg.isTimerProjected ? 'center' : cfg.align || 'center';

  const hideSlideTextWrap = Boolean(cfg.isTimerProjected) || useRichPptxLayer;
  els.slideWrap.classList.toggle('hidden', hideSlideTextWrap);
  els.slideWrap.style.display = hideSlideTextWrap ? 'none' : 'block';
  els.timerWrap.classList.toggle('hidden', !cfg.isTimerProjected);
  els.timerWrap.style.display = cfg.isTimerProjected ? 'flex' : 'none';
  els.slideWrap.classList.toggle('opacity-0', Boolean(cfg.isClearText));
  els.timerWrap.classList.toggle('opacity-0', Boolean(cfg.isClearText));
  els.blackout.classList.toggle('hidden', !cfg.isBlackout);
  els.blackout.style.display = cfg.isBlackout ? 'flex' : 'none';

  const hasVisibleText = !useRichPptxLayer && (Boolean(String(slide.text || '').trim()) || slide.type === 'compare' || slide.type === 'wordstudy' || slide.type === 'interlinear');
  els.textCont.style.fontWeight = cfg.bold ? '700' : '400';
  els.textCont.style.fontStyle = cfg.italic ? 'italic' : 'normal';
  els.textCont.style.letterSpacing = `${letterEm}em`;
  els.textCont.style.textAlign = cfg.align === 'justify' ? 'justify' : cfg.align || 'center';
  els.textCont.style.textJustify = cfg.align === 'justify' ? 'inter-word' : '';
  els.textCont.style.overflowWrap = 'break-word';
  els.textCont.style.wordBreak = 'break-word';
  els.textCont.innerHTML = hasVisibleText ? buildStageTextHtml(slide, fitPx, cfg.lineHeight, cfg.align) : '';

  const hideRefForPptxGraphic =
    useRichPptxLayer || (slide.type === 'pptx' && !String(slide.text || '').trim() && showLegacyImageLayer);
  const hasRef = Boolean(slide.reference) && !hideRefForPptxGraphic;
  const refPx = Math.max(8, Math.round(cfg.refSizePx || 22));
  const refAlign =
    cfg.refAlign && cfg.refAlign !== 'inherit'
      ? cfg.refAlign
      : cfg.align === 'justify'
        ? 'left'
        : cfg.align || 'center';

  [els.refTop, els.refBot].forEach((refEl, idx) => {
    if (!refEl) return;
    refEl.textContent = slide.reference || '';
    refEl.style.color = cfg.refColor;
    refEl.style.fontSize = `${refPx}px`;
    refEl.style.textAlign = refAlign;
    refEl.style.fontWeight = refWeight;
    refEl.style.fontStyle = refStyle;
    refEl.style.textTransform = refUpper ? 'uppercase' : 'none';
    refEl.style.letterSpacing = letterEm !== 0 ? `${letterEm}em` : refUpper ? '0.12em' : 'normal';
    const wantPos = idx === 0 ? 'top' : 'bottom';
    refEl.classList.toggle('hidden', !(hasRef && cfg.refPosition === wantPos));
  });

  if (
    hasVisibleText &&
    !cfg.isTimerProjected &&
    els.centerZone &&
    els.centerZone.clientHeight > 0 &&
    els.centerZone.clientWidth > 0
  ) {
    const overflows = () =>
      els.slideWrap.scrollHeight > els.centerZone.clientHeight + 1 ||
      els.slideWrap.offsetHeight > els.centerZone.clientHeight + 1 ||
      els.centerZone.scrollHeight > els.centerZone.clientHeight + 1 ||
      els.slideWrap.scrollWidth > els.centerZone.clientWidth + 1 ||
      els.textCont.scrollWidth > els.centerZone.clientWidth + 1 ||
      els.centerZone.scrollWidth > els.centerZone.clientWidth + 1;
    if (overflows()) {
      let lo = 10;
      let hi = Math.max(10, Math.round(fitPx) - 1);
      let best = 10;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        els.textCont.innerHTML = buildStageTextHtml(slide, mid, cfg.lineHeight, cfg.align);
        if (!overflows()) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      els.textCont.innerHTML = buildStageTextHtml(slide, best, cfg.lineHeight, cfg.align);
    }
  }

  els.timerLabel.textContent = timer.label;
  els.timerClock.textContent = timer.clock;
  els.timerBar.style.width = `${timer.pct}%`;

  if (els.laserDot && payload.laser) {
    const showLaser = Boolean(payload.laser.enabled && payload.laser.visible);
    els.laserDot.classList.toggle('hidden', !showLaser);
    if (showLaser) {
      els.laserDot.style.left = `${Number(payload.laser.xPct) || 50}%`;
      els.laserDot.style.top = `${Number(payload.laser.yPct) || 50}%`;
    }
  }
}
