import './styles/fonts.css';
import './styles/main.css';

import {
  APP_VERSION,
  ICON_EXTERNAL,
  ICON_FULLSCREEN,
  ICON_REFRESH,
  ICON_SETTINGS
} from './config/constants.js';
import { enhanceAllCustomControls, syncAllCustomControls } from './core/customControls.js';
import { closeActiveAppDialog } from './core/dialogs.js';
import { applyTranslationsToDom, bindLanguageEvents, setLanguageChangeHook, t } from './core/i18n.js';
import { platform } from './core/platform.js';
import { state } from './core/state.js';
import { flushSaveLocal, loadLocal, saveLocal } from './core/storage.js';
import { closeAnimatedEl, closeFloatingMenu, escapeHtml, isDialogOpen, openAnimatedEl, rafThrottle, showToast } from './core/utils.js';
import {
  closeExternalProjector,
  detectMonitorsInteractive,
  detectMonitorsPassive,
  focusExternalProjector,
  getAllAvailableMonitors,
  isDetectingMonitors,
  isPresentingProjector,
  presentOnTarget,
  requestExternalProjectorFullscreen,
  resolveTargetMonitor,
  setMonitorChangeHandler
} from './services/monitors.js';
import { initMainSync } from './services/sync.js';

import {
  bindBibleEvents,
  getActiveVersions,
  getPrimaryVerseText,
  getProjectionSlide,
  getVersionVerseText,
  loadSavedBiblesOnBoot,
  navigateBibleVerse,
  openVerseInReadTab,
  renderBibleTabs,
  renderChapterVerses,
  renderDualVersionSelects,
  renderMultiVerseBar,
  renderSavedVerses,
  renderVersionSelectorBar,
  resolveVerseSlideForLive,
  setBibleOpenSettingsHook,
  setBibleRefreshHook,
  syncLiveSlideWithInterlinearMode,
  updateBibleHistoryButtons,
  updateDemoModeUI,
  updateLocationLabels
} from './modules/bible.js';
import {
  bindInterlinearEvents,
  ensureInterlinearBookLoaded,
  loadCustomInterlinearFromIdb,
  loadInterlinearManifest,
  syncInterlinearSettingsCheckboxes
} from './modules/interlinear.js';
import {
  bindStrongDictEvents,
  ensureFullStrongLexiconLoaded,
  loadCustomStrongLexiconFromIdb,
  openStrongEntry,
  renderStrongDictionaryView
} from './modules/strongDict.js';
import {
  applyPanelCollapseStates,
  applySectionOrder,
  bindLayoutEvents,
  renderSectionOrderSettings,
  syncHeaderSectionChips
} from './modules/layout.js';
import {
  bindOnboardingEvents,
  closeOnboardingTour,
  maybeStartFirstRunTour,
  setOnboardingHooks
} from './modules/onboarding.js';
import {
  bindPraiseEvents,
  loadPptxLibraryFromIdb,
  navigatePptxSlide,
  renderPraise,
  setPraiseOpenSettingsHook
} from './modules/praise.js';
import { applyDefaultProfileOnBoot, bindProfileEvents, renderProfilesUI } from './modules/profiles.js';
import {
  addSlideToPlaylist,
  bindSermonEvents,
  closeSlideModal,
  projectSlideLive,
  renderHistory,
  renderPlaylist,
  renderSermonTabs,
  selectPlaylistSlide,
  setHistoryChangedHook,
  setHistoryNavigateHook,
  setResolveLiveSlideHook,
  setSermonSlideActivatedHook
} from './modules/sermon.js';
import {
  bindSettingsEvents,
  closeChangelogModal,
  closeInitialSetupModal,
  closeSettingsModal,
  maybeShowVersionModalsOnBoot,
  openSettingsModal,
  renderMonitorsList
} from './modules/settings.js';
import {
  applyAspectToFullscreenFrame,
  bindStageLaserFrames,
  closePrimaryFullscreen,
  initStagePreviewObserver,
  openPrimaryFullscreen,
  pushStageSync,
  renderBgPresets,
  renderScreensaverBookOptions,
  renderStage,
  renderStageTabs,
  setStageHooks,
  switchStageTab,
  startScreensaver,
  stopScreensaver,
  syncFreezeButtonUI,
  syncStageControlsUI,
  toggleStageFrozen,
  updateLaserState
} from './modules/stage.js';
import { bindThemeEvents, applyUiTheme } from './modules/theme.js';
import {
  bindTimerEvents,
  setTimerExtraHook,
  toggleProjectTimer,
  updateTimerHeaderUI,
  updateTimerProjectionButtonUI
} from './modules/timer.js';
import { bindUpdaterEvents, maybeAutoCheckUpdatesOnBoot } from './modules/updater.js';

function updatePresentButtonUI() {
  const target = resolveTargetMonitor();
  const tag = document.getElementById('presentTargetTag');
  const dot = document.getElementById('presentTargetDot');
  const btn = document.getElementById('btnStartPresent');
  const dropBtn = document.getElementById('btnPresentDropdown');
  const presenting = isPresentingProjector();
  if (tag) {
    if (presenting) {
      tag.textContent = t('header.presentOpening');
    } else if (state.monitors.mode === 'auto') {
      tag.textContent = target.isPrimary ? t('header.presentAuto1') : t('header.presentAuto2');
    } else {
      tag.textContent = target.isPrimary ? t('header.presentScr1') : t('header.presentScr2');
    }
  }
  if (btn) {
    btn.disabled = presenting;
    btn.classList.toggle('opacity-70', presenting);
    btn.classList.toggle('cursor-not-allowed', presenting);
  }
  if (dropBtn) {
    dropBtn.disabled = presenting;
  }
  if (dot) {
    dot.classList.toggle('hidden', !state.monitors.externalOpen);
  }
  const closeHeaderBtn = document.getElementById('btnCloseProjectorHeader');
  if (closeHeaderBtn) {
    const extOpen = Boolean(state.monitors.externalOpen);
    closeHeaderBtn.disabled = !extOpen;
    closeHeaderBtn.classList.toggle('opacity-45', !extOpen);
    closeHeaderBtn.classList.toggle('cursor-not-allowed', !extOpen);
  }
}

function closePresentDropdown() {
  const menu = document.getElementById('presentDropdownMenu');
  const btn = document.getElementById('btnPresentDropdown');
  if (menu) closeAnimatedEl(menu);
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function renderPresentDropdown() {
  const menu = document.getElementById('presentDropdownMenu');
  if (!menu) return;
  menu.innerHTML = '';

  const all = getAllAvailableMonitors();
  const resolved = resolveTargetMonitor();
  const isAuto = state.monitors.mode === 'auto';

  const makeItem = ({ title, subtitle, active, badge, badgeHtml, onClick }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 transition ${
      active
        ? 'bg-alba-accent text-alba-accent-ink'
        : 'hover:bg-alba-hover text-alba-ink'
    }`;
    const badgeMarkup = badgeHtml
      ? `<span class="inline-flex items-center justify-center p-1 rounded ${
          active ? 'bg-white/20' : 'bg-alba-inset'
        } shrink-0">${badgeHtml}</span>`
      : badge
        ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded ${
            active ? 'bg-white/20' : 'bg-alba-inset'
          } shrink-0">${escapeHtml(badge)}</span>`
        : '';
    btn.innerHTML = `
      <div class="min-w-0 flex-1">
        <p class="text-xs font-bold truncate">${escapeHtml(title)}</p>
        ${subtitle ? `<p class="text-[10px] opacity-80 truncate">${escapeHtml(subtitle)}</p>` : ''}
      </div>
      ${badgeMarkup}
    `;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onClick();
    });
    return btn;
  };

  menu.appendChild(
    makeItem({
      title: t('presentMenu.autoTitle'),
      subtitle: t('presentMenu.autoSub', { label: resolved.label }),
      active: isAuto,
      badge: isAuto ? t('monitors.active') : 'Auto',
      onClick: async () => {
        state.monitors.mode = 'auto';
        state.monitors.selectedId = null;
        saveLocal(state);
        updatePresentButtonUI();
        closePresentDropdown();
        await triggerPresent();
      }
    })
  );

  const div1 = document.createElement('div');
  div1.className = 'my-1 border-t border-alba-border';
  menu.appendChild(div1);

  // Toggle Ventana / Pantalla completa al presentar en la misma pantalla
  const modeWrap = document.createElement('div');
  modeWrap.className = 'px-1.5 py-1 space-y-1';
  const curMode = state.monitors.sameScreenMode === 'fullscreen' ? 'fullscreen' : 'windowed';
  modeWrap.innerHTML = `
    <span class="block px-1 text-[10px] font-bold uppercase tracking-wider text-alba-ink-3">${escapeHtml(t('monitors.sameScreenLabel'))}</span>
    <div class="flex bg-alba-inset p-0.5 rounded-lg gap-0.5">
      <button type="button" data-same-screen-mode="windowed" class="flex-1 px-2 py-1 rounded-md text-[10px] font-semibold transition ${curMode === 'windowed' ? 'bg-alba-elevated text-alba-ink shadow-sm' : 'text-alba-ink-3 hover:text-alba-ink'}">${escapeHtml(t('monitors.sameScreenWindowed'))}</button>
      <button type="button" data-same-screen-mode="fullscreen" class="flex-1 px-2 py-1 rounded-md text-[10px] font-semibold transition ${curMode === 'fullscreen' ? 'bg-alba-elevated text-alba-ink shadow-sm' : 'text-alba-ink-3 hover:text-alba-ink'}">${escapeHtml(t('monitors.sameScreenFullscreen'))}</button>
    </div>
  `;
  modeWrap.querySelectorAll('[data-same-screen-mode]').forEach((b) => {
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      state.monitors.sameScreenMode = b.dataset.sameScreenMode === 'fullscreen' ? 'fullscreen' : 'windowed';
      saveLocal(state);
      renderPresentDropdown();
    });
  });
  menu.appendChild(modeWrap);

  const divMode = document.createElement('div');
  divMode.className = 'my-1 border-t border-alba-border';
  menu.appendChild(divMode);

  const hdr = document.createElement('p');
  hdr.className = 'px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-alba-ink-3';
  hdr.textContent = t('presentMenu.screensHeading');
  menu.appendChild(hdr);

  all.forEach((scr) => {
    const active = state.monitors.mode === 'manual' && state.monitors.selectedId === scr.id;
    const badge = scr.isPrimary ? t('monitors.primary') : scr.source === 'manual' ? t('monitors.manual') : t('monitors.secondary');
    menu.appendChild(
      makeItem({
        title: scr.label,
        subtitle: `${scr.width} × ${scr.height} px`,
        active,
        badge,
        onClick: async () => {
          state.monitors.mode = 'manual';
          state.monitors.selectedId = scr.id;
          saveLocal(state);
          updatePresentButtonUI();
          closePresentDropdown();
          await presentOnTarget(scr, {
            openPrimaryFullscreen,
            onSyncRequest: (win) => pushStageSync(win)
          });
        }
      })
    );
  });

  const div2 = document.createElement('div');
  div2.className = 'my-1 border-t border-alba-border';
  menu.appendChild(div2);

  if (state.monitors.externalOpen) {
    menu.appendChild(
      makeItem({
        title: t('presentMenu.focusProjector'),
        subtitle: '',
        active: false,
        badgeHtml: ICON_EXTERNAL,
        onClick: () => {
          closePresentDropdown();
          focusExternalProjector();
        }
      })
    );
    menu.appendChild(
      makeItem({
        title: t('presentMenu.fullscreenProjector'),
        subtitle: '',
        active: false,
        badgeHtml: ICON_FULLSCREEN,
        onClick: () => {
          closePresentDropdown();
          requestExternalProjectorFullscreen();
        }
      })
    );
  }

  menu.appendChild(
    makeItem({
      title: isDetectingMonitors() ? t('settings.detectingScreens') : t('settings.detectScreens'),
      subtitle: t('presentMenu.detectSubtitle'),
      active: false,
      badgeHtml: ICON_REFRESH,
      onClick: async () => {
        if (isDetectingMonitors()) return;
        try {
          await detectMonitorsInteractive();
          showToast(`${state.monitors.detected.length} pantalla(s) detectada(s)`, 'success');
        } catch {
          // Error visible mostrado en toast y lista de monitores
        } finally {
          updatePresentButtonUI();
          renderPresentDropdown();
          renderMonitorsList();
          syncStageControlsUI();
          renderStage();
        }
      }
    })
  );

  menu.appendChild(
    makeItem({
      title: t('presentMenu.manualConfig'),
      subtitle: t('presentMenu.manualConfigSub'),
      active: false,
      badgeHtml: ICON_SETTINGS,
      onClick: () => {
        closePresentDropdown();
        openSettingsModal('monitors');
      }
    })
  );
}

async function triggerPresent() {
  if (isPresentingProjector()) return;
  if (platform.isDesktopNative()) {
    await detectMonitorsPassive();
  }
  const target = resolveTargetMonitor();
  const promise = presentOnTarget(target, {
    openPrimaryFullscreen,
    onSyncRequest: (win) => pushStageSync(win)
  });
  updatePresentButtonUI();
  try {
    await promise;
  } finally {
    updatePresentButtonUI();
  }
}

function navigatePlaylistByDelta(delta) {
  if (!state.playlist.length) return false;
  if (state.activePlaylistIndex < 0) {
    selectPlaylistSlide(delta >= 0 ? 0 : state.playlist.length - 1);
  } else {
    const nextIdx = Math.max(0, Math.min(state.playlist.length - 1, state.activePlaylistIndex + delta));
    selectPlaylistSlide(nextIdx);
  }
  return true;
}

function navigateByActiveSource(delta) {
  if (state.activeNavSource === 'pptx') {
    if (navigatePptxSlide(delta)) return true;
  }
  if (state.activeNavSource === 'bible') {
    if (navigateBibleVerse(delta)) return true;
  }
  return navigatePlaylistByDelta(delta);
}

function navigateByFocusedSection(delta) {
  const fsOv = document.getElementById('fullscreenOverlay');
  if (fsOv && !fsOv.classList.contains('hidden')) {
    return navigateByActiveSource(delta);
  }

  switch (state.activeFocusSection) {
    case 'bible':
      return navigateBibleVerse(delta);
    case 'praise':
      return navigatePptxSlide(delta);
    case 'sermon':
      return navigatePlaylistByDelta(delta);
    case 'stage':
    default:
      return navigateByActiveSource(delta);
  }
}

function nextSlide() {
  navigateByActiveSource(1);
}

function prevSlide() {
  navigateByActiveSource(-1);
}

function bindStageControls() {
  const toggleBlack = () => {
    state.stage.isBlackout = !state.stage.isBlackout;
    renderStage();
  };
  const toggleClear = () => {
    state.stage.isClearText = !state.stage.isClearText;
    renderStage();
  };

  document.getElementById('btnPrevSlide')?.addEventListener('click', prevSlide);
  document.getElementById('btnNextSlide')?.addEventListener('click', nextSlide);
  document.getElementById('btnToggleBlackout')?.addEventListener('click', toggleBlack);
  document.getElementById('btnToggleClear')?.addEventListener('click', toggleClear);
  document.getElementById('btnToggleLaser')?.addEventListener('click', () => {
    updateLaserState({ enabled: !state.laser?.enabled, visible: false });
  });
  bindStageLaserFrames();

  const setFontSize = (px) => {
    const want = Number(px) || 48;
    const mx = Math.max(22, state.fitMax || 180);
    if (want > mx) showToast(`Tamaño máximo para esta diapositiva: ${mx}px`, 'warning');
    state.stage.fontSizePx = Math.max(22, Math.min(mx, want));
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  };
  document.getElementById('fontSizeSlider')?.addEventListener('input', (e) => setFontSize(e.target.value));
  document.getElementById('fontSizeNumber')?.addEventListener('change', (e) => setFontSize(e.target.value));
  document.getElementById('btnFontDec')?.addEventListener('click', () => setFontSize(state.stage.fontSizePx - 2));
  document.getElementById('btnFontInc')?.addEventListener('click', () => setFontSize(state.stage.fontSizePx + 2));

  document.getElementById('stageFontFamily')?.addEventListener('change', (e) => {
    state.stage.fontFamily = e.target.value;
    saveLocal(state);
    renderStage();
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => renderStage());
    }
  });
  document.getElementById('refSizeSlider')?.addEventListener('input', (e) => {
    state.stage.refSizePx = Number(e.target.value);
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('refAlignSelect')?.addEventListener('change', (e) => {
    state.stage.refAlign = e.target.value;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('btnRefBold')?.addEventListener('click', () => {
    state.stage.refBold = state.stage.refBold === false;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('btnRefItalic')?.addEventListener('click', () => {
    state.stage.refItalic = !state.stage.refItalic;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('btnRefUpper')?.addEventListener('click', () => {
    state.stage.refUppercase = state.stage.refUppercase === false;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('lineHeightSlider')?.addEventListener('input', (e) => {
    state.stage.lineHeight = Number(e.target.value);
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('letterSpacingSlider')?.addEventListener('input', (e) => {
    state.stage.letterSpacingEm = Number(e.target.value);
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('textShadowToggle')?.addEventListener('change', (e) => {
    state.stage.textShadow = e.target.checked;
    saveLocal(state);
    renderStage();
  });
  document.getElementById('forceMaxFontToggle')?.addEventListener('change', (e) => {
    state.stage.forceMaxFontSize = Boolean(e.target.checked);
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.querySelectorAll('.stage-tab-btn').forEach((btn) => btn.addEventListener('click', () => switchStageTab(btn.dataset.stageTab)));
  document.getElementById('btnStageSettings')?.addEventListener('click', () => openSettingsModal('projection'));
  document.getElementById('btnFreezeStage')?.addEventListener('click', toggleStageFrozen);
  document.getElementById('btnCloseProjectorHeader')?.addEventListener('click', async () => {
    if (!state.monitors.externalOpen) return;
    await closeExternalProjector();
    updatePresentButtonUI();
  });
  document.querySelectorAll('.align-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.stage.align = btn.dataset.align;
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });
  document.getElementById('btnMoreStageSettings')?.addEventListener('click', () => openSettingsModal('projection'));

  document.getElementById('btnBold')?.addEventListener('click', () => {
    state.stage.bold = !state.stage.bold;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('btnItalic')?.addEventListener('click', () => {
    state.stage.italic = !state.stage.italic;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });

  // Fondos
  document.querySelectorAll('.bg-mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.stage.bgMode = btn.dataset.bgMode;
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });
  document.getElementById('bgSolidColor')?.addEventListener('input', (e) => {
    state.stage.solidColor = e.target.value;
    saveLocal(state);
    renderStage();
  });
  document.getElementById('bgGradColor1')?.addEventListener('input', (e) => {
    state.stage.gradColor1 = e.target.value;
    saveLocal(state);
    renderStage();
  });
  document.getElementById('bgGradColor2')?.addEventListener('input', (e) => {
    state.stage.gradColor2 = e.target.value;
    saveLocal(state);
    renderStage();
  });
  document.getElementById('bgGradAngle')?.addEventListener('input', (e) => {
    state.stage.gradAngle = Number(e.target.value) || 0;
    saveLocal(state);
    renderStage();
  });
  document.getElementById('stageTextColor')?.addEventListener('input', (e) => {
    state.stage.textColor = e.target.value;
    saveLocal(state);
    renderStage();
  });
  document.getElementById('stageRefColor')?.addEventListener('input', (e) => {
    state.stage.refColor = e.target.value;
    saveLocal(state);
    renderStage();
  });

  document.getElementById('bgImageInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = (ev) => {
      state.stage.bgImageDataUrl = ev.target.result;
      state.stage.bgMode = 'image';
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
      showToast('Imagen de fondo aplicada', 'success');
    };
    r.readAsDataURL(file);
    e.target.value = '';
  });
  document.getElementById('btnClearBgImage')?.addEventListener('click', () => {
    state.stage.bgImageDataUrl = '';
    state.stage.bgMode = 'gradient';
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('bgOverlaySlider')?.addEventListener('input', (e) => {
    state.stage.bgOverlayOpacity = Number(e.target.value);
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });
  document.getElementById('bgBlurSlider')?.addEventListener('input', (e) => {
    state.stage.bgBlur = Number(e.target.value);
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
  });

  document.getElementById('btnSaveBgPreset')?.addEventListener('click', () => {
    if (state.stage.bgMode === 'image') {
      return showToast('Los presets rápidos guardan sólidos y degradados. Para imágenes usa Perfiles.', 'warning');
    }
    state.customBgPresets.push({
      id: 'custom-' + Date.now(),
      name: 'Fondo personalizado',
      mode: state.stage.bgMode,
      solidColor: state.stage.solidColor,
      color1: state.stage.gradColor1,
      color2: state.stage.gradColor2,
      angle: state.stage.gradAngle,
      textColor: state.stage.textColor,
      refColor: state.stage.refColor
    });
    saveLocal(state);
    renderBgPresets();
    showToast('Fondo guardado en tus presets', 'success');
  });

  // Salvapantallas
  document.getElementById('ssSource')?.addEventListener('change', (e) => {
    state.screensaver.source = e.target.value;
    state.screensaver.idx = 0;
    renderScreensaverBookOptions();
    saveLocal(state);
    if (state.screensaver.running) startScreensaver();
  });
  document.getElementById('ssBook')?.addEventListener('change', (e) => {
    state.screensaver.book = e.target.value;
    state.screensaver.idx = 0;
    state.screensaver.lastKey = '';
    saveLocal(state);
    if (state.screensaver.running) startScreensaver();
  });
  document.getElementById('ssOrder')?.addEventListener('change', (e) => {
    state.screensaver.order = e.target.value;
    state.screensaver.idx = 0;
    saveLocal(state);
    if (state.screensaver.running) startScreensaver();
  });
  document.getElementById('ssInterval')?.addEventListener('change', (e) => {
    state.screensaver.intervalSec = Math.max(3, Math.min(600, Number(e.target.value) || 20));
    e.target.value = String(state.screensaver.intervalSec);
    saveLocal(state);
    if (state.screensaver.running) startScreensaver();
  });
  document.getElementById('btnSsToggle')?.addEventListener('click', () => {
    if (state.screensaver.running) {
      stopScreensaver();
      renderStage();
    } else {
      startScreensaver();
    }
  });

  // Controles de pantalla completa local y Split Button Presentar
  document.getElementById('btnStartPresent')?.addEventListener('click', triggerPresent);
  document.getElementById('btnPresentDropdown')?.addEventListener('click', async (e) => {
    e.stopPropagation();
    const btn = e.currentTarget;
    const menu = document.getElementById('presentDropdownMenu');
    const isHidden = menu?.classList.contains('hidden');
    if (isHidden) {
      if (platform.isDesktopNative()) {
        await detectMonitorsPassive();
      }
      renderPresentDropdown();
      openAnimatedEl(menu);
      btn?.setAttribute('aria-expanded', 'true');
    } else {
      closePresentDropdown();
    }
  });

  document.getElementById('fsBtnPrev')?.addEventListener('click', prevSlide);
  document.getElementById('fsBtnNext')?.addEventListener('click', nextSlide);
  document.getElementById('fsBtnTimer')?.addEventListener('click', toggleProjectTimer);
  document.getElementById('fsBtnBlack')?.addEventListener('click', toggleBlack);
  document.getElementById('fsBtnClear')?.addEventListener('click', toggleClear);
  document.getElementById('fsBtnLaser')?.addEventListener('click', () => {
    updateLaserState({ enabled: !state.laser?.enabled, visible: false });
  });
  document.getElementById('fsBtnExit')?.addEventListener('click', closePrimaryFullscreen);

  // Atajos de teclado
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeActiveAppDialog(null);
      closeOnboardingTour({ markCompleted: true });
      closeFloatingMenu();
      closePresentDropdown();
      closePrimaryFullscreen();
      closeSettingsModal();
      closeSlideModal();
      closeChangelogModal();
      closeInitialSetupModal({ markCompleted: true });
      return;
    }
    const activeEl = document.activeElement;
    const tag = activeEl?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || activeEl?.isContentEditable) return;

    const modalIds = ['appDialogModal', 'onboardingOverlay', 'settingsModal', 'saveProfileModal', 'customSlideModal', 'changelogModal', 'initialSetupModal'];
    if (modalIds.some((id) => isDialogOpen(document.getElementById(id)))) {
      return;
    }

    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      navigateByFocusedSection(1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      navigateByFocusedSection(-1);
    } else if (e.key.toLowerCase() === 'c') {
      e.preventDefault();
      toggleStageFrozen();
    } else if (e.key.toLowerCase() === 't') {
      e.preventDefault();
      toggleProjectTimer();
    } else if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      const fsOv = document.getElementById('fullscreenOverlay');
      if (fsOv && !fsOv.classList.contains('hidden')) {
        closePrimaryFullscreen();
      } else {
        triggerPresent();
      }
    }
  });

  document.addEventListener('click', (e) => {
    closeFloatingMenu();
    if (!e.target.closest('#presentSplitWrap')) {
      closePresentDropdown();
    }
  });
  document.addEventListener('scroll', closeFloatingMenu, true);

  window.addEventListener('resize', rafThrottle(() => {
    applyPanelCollapseStates();
    applyAspectToFullscreenFrame();
    renderStage();
  }));
}

async function init() {
  document.addEventListener('contextmenu', (e) => { if (!e.target?.closest?.('input, textarea, [contenteditable]')) e.preventDefault(); });
  ['smartSearchInput', 'praiseSearch', 'pptxSearch', 'bookFilterInput'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });

  loadLocal(state);
  await applyDefaultProfileOnBoot();
  await loadPptxLibraryFromIdb();
  await loadSavedBiblesOnBoot();
  await loadCustomInterlinearFromIdb();
  await loadCustomStrongLexiconFromIdb();
  loadInterlinearManifest().then((m) => {
    if (!m) return;
    ensureInterlinearBookLoaded(state.selectedBook || state.interlinear.book).then(() => {
      if (state.interlinear?.enabled) renderChapterVerses();
    });
    ensureFullStrongLexiconLoaded('H').then(() => renderStrongDictionaryView());
    ensureFullStrongLexiconLoaded('G').then(() => renderStrongDictionaryView());
  });

  // Conectar hooks entre módulos
  setStageHooks({
    getProjectionSlide,
    getActiveVersions,
    renderDualVersionSelects,
    onSlideProjected: (sl, opts) => projectSlideLive(sl, opts)
  });
  setTimerExtraHook(() => {
    renderPlaylist();
    renderPraise();
  });
  setSermonSlideActivatedHook(() => renderPraise());
  setHistoryChangedHook(() => {
    state.bibleHistoryIndex = 0;
    updateBibleHistoryButtons();
  });
  setResolveLiveSlideHook((target, slide) =>
    resolveVerseSlideForLive(target, slide, { navSource: state.activeNavSource })
  );
  setHistoryNavigateHook((target, slide) => {
    if (target?.book && target?.chapter && target?.verse != null) {
      if (state.hiddenSections?.bible || state.collapsed?.bible) {
        if (state.hiddenSections) state.hiddenSections.bible = false;
        state.collapsed.bible = false;
        applyPanelCollapseStates();
        saveLocal(state);
      }
      openVerseInReadTab(target.book, target.chapter, target.verse, { project: true });
    } else if (slide) {
      projectSlideLive(slide);
    }
  });
  setPraiseOpenSettingsHook((tab) => openSettingsModal(tab));
  setBibleOpenSettingsHook((tab) => openSettingsModal(tab));
  setBibleRefreshHook(() => {
    renderScreensaverBookOptions();
    renderChapterVerses();
  });
  setMonitorChangeHandler(() => {
    updatePresentButtonUI();
    renderMonitorsList();
    syncStageControlsUI();
    renderStage();
  });

  await initMainSync({
    onProjectorReady: () => {
      state.monitors.externalOpen = true;
      updatePresentButtonUI();
      pushStageSync();
    },
    onProjectorClosed: () => {
      state.monitors.externalOpen = false;
      updatePresentButtonUI();
    }
  });

  applyUiTheme();
  applyTranslationsToDom();
  applySectionOrder();

  setLanguageChangeHook(() => {
    syncHeaderSectionChips();
    renderSectionOrderSettings();
    updateTimerHeaderUI();
    updateTimerProjectionButtonUI();
    syncFreezeButtonUI();
    updatePresentButtonUI();
    renderMonitorsList();
    renderChapterVerses();
    renderStrongDictionaryView();
    syncInterlinearSettingsCheckboxes();
    renderPlaylist();
    renderHistory();
    updateLocationLabels();
    renderMultiVerseBar();
    updateDemoModeUI();
    renderStage();
    syncStageControlsUI();
    renderPraise();
    syncAllCustomControls();
    const verEl = document.getElementById('cfgAppVersionLabel');
    if (verEl) verEl.textContent = t('settings.versionLabel', { version: APP_VERSION });
  });

  const titleInput = document.getElementById('sermonTitleInput');
  const notesInput = document.getElementById('sermonNotesTextarea');
  if (titleInput) titleInput.value = state.sermon.title || '';
  if (notesInput) notesInput.value = state.sermon.notes || '';

  renderBibleTabs();
  renderSermonTabs();
  applyPanelCollapseStates();
  renderVersionSelectorBar();
  updateLocationLabels();
  renderChapterVerses();
  syncInterlinearSettingsCheckboxes();
  renderStrongDictionaryView();
  renderSavedVerses();
  renderPlaylist();
  renderBgPresets();
  renderHistory();
  renderPraise();
  renderProfilesUI();
  updateDemoModeUI();
  renderStageTabs();
  syncStageControlsUI();
  syncFreezeButtonUI();
  updateTimerHeaderUI();
  updateTimerProjectionButtonUI();

  initStagePreviewObserver();

  if (state.playlist.length > 0) selectPlaylistSlide(0);
  else renderStage();

  await detectMonitorsPassive();
  updatePresentButtonUI();

  bindThemeEvents();
  bindLanguageEvents();
  bindLayoutEvents();
  bindBibleEvents();
  bindInterlinearEvents({
    onProjectSlide: (sl, opts) => projectSlideLive(sl, opts),
    onAddSlide: (sl) => addSlideToPlaylist(sl),
    getAvailableVersions: () => state.versions || [],
    getVersionVerseText: (ver, b, c, v) => getVersionVerseText(ver, b, c, v),
    getTranslationText: (b, c, v) => getPrimaryVerseText(b, c, v),
    onOpenStrongDict: (code, ctx) => openStrongEntry(code, { fromInterlinear: ctx }),
    onRenderRead: () => {
      renderChapterVerses();
      if (!syncLiveSlideWithInterlinearMode() && state.liveSlide?.type === 'interlinear') {
        state.liveSlide.interlinear = {
          ...state.liveSlide.interlinear,
          showStrong: state.interlinear.showStrong !== false,
          showMorph: state.interlinear.showMorph !== false,
          showTranslit: Boolean(state.interlinear.showTranslit),
          showGloss: state.interlinear.showGloss !== false,
          stageStyle: { ...state.interlinear.stageStyle }
        };
        renderStage();
      }
    }
  });
  bindStrongDictEvents({
    onProjectSlide: (sl, opts) => projectSlideLive(sl, opts),
    onAddSlide: (sl) => addSlideToPlaylist(sl),
    getPrimaryVerseText: (b, c, v) => getPrimaryVerseText(b, c, v),
    onActivateStrongTab: () => renderBibleTabs(),
    onJumpToInterlinearVerse: async (target) => {
      if (target?.book) {
        state.interlinear.enabled = true;
        openVerseInReadTab(target.book, target.chapter || '1', target.verse || 1, { project: false });
      }
      renderBibleTabs();
    },
    onBackToInterlinear: async (ctx) => {
      if (ctx?.book) {
        state.interlinear.enabled = true;
        openVerseInReadTab(ctx.book, ctx.chapter || '1', ctx.verse || 1, { project: false });
      }
      renderBibleTabs();
    }
  });

  document.getElementById('btnOpenGithubRepo')?.addEventListener('click', (e) => {
    const url = e.currentTarget?.dataset?.url || 'https://github.com/dvamain80-maker/keryx';
    platform.openExternalUrl(url).catch(() => {});
  });
  bindSermonEvents();
  bindPraiseEvents();
  bindTimerEvents();
  bindProfileEvents();
  bindSettingsEvents();
  bindUpdaterEvents();
  bindStageControls();
  enhanceAllCustomControls();
  setOnboardingHooks({
    onPrepareStep: (step) => {
      if (step?.sectionKey && !state.hiddenSections?.[step.sectionKey] && state.collapsed?.[step.sectionKey]) {
        state.collapsed[step.sectionKey] = false;
        applyPanelCollapseStates();
      }
      if (step?.bibleTab && state.activeBibleTab !== step.bibleTab) {
        state.activeBibleTab = step.bibleTab;
        renderBibleTabs();
      }
      if (step?.stageTab) {
        switchStageTab(step.stageTab);
      }
    }
  });
  bindOnboardingEvents();
  updateBibleHistoryButtons();
  const shownModal = maybeShowVersionModalsOnBoot();
  if (!shownModal) {
    maybeStartFirstRunTour();
  }
  maybeAutoCheckUpdatesOnBoot();
}

window.addEventListener('beforeunload', () => flushSaveLocal(state));
window.addEventListener('pagehide', () => flushSaveLocal(state));
window.addEventListener('DOMContentLoaded', init);
