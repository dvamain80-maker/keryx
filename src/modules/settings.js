import { APP_VERSION } from '../config/constants.js';
import { showAppConfirm } from '../core/dialogs.js';
import { setUiLanguage, t } from '../core/i18n.js';
import { platform } from '../core/platform.js';
import { defaultCornerStyle, defaultStageConfig, state } from '../core/state.js';
import { applyConfigDataToState, buildConfigBackupObject, saveLocal } from '../core/storage.js';
import { closeDialogModal, downloadJson, escapeHtml, openDialogModal, showToast } from '../core/utils.js';
import {
  addManualMonitor,
  closeExternalProjector,
  detectMonitorsInteractive,
  getAllAvailableMonitors,
  isDetectingMonitors,
  isPresentingProjector,
  presentOnTarget,
  removeManualMonitor,
  resolveTargetMonitor,
  toggleManualMonitor
} from '../services/monitors.js';
import { disableDemoData, enableDemoData, renderChapterVerses, renderSavedVerses, renderSettingsBibleList, updateDemoModeUI } from './bible.js';
import { applyInterlinearFontsToRoot, syncInterlinearSettingsCheckboxes } from './interlinear.js';
import { applyPanelCollapseStates, applySectionOrder, resetSectionOrder } from './layout.js';
import { startOnboardingTour } from './onboarding.js';
import { renderPraise } from './praise.js';
import { renderProfilesUI } from './profiles.js';
import { renderHistory, renderPlaylist } from './sermon.js';
import {
  openPrimaryFullscreen,
  pushStageSync,
  renderStage,
  renderVisualCornersEditor,
  syncStageControlsUI
} from './stage.js';
import { applyUiTheme } from './theme.js';

export function renderMonitorsList() {
  const container = document.getElementById('monitorsListContainer');
  const detectBtn = document.getElementById('btnDetectMonitors');
  const detecting = Boolean(state.monitors.detecting) || isDetectingMonitors();
  if (detectBtn) {
    detectBtn.disabled = detecting;
    detectBtn.textContent = detecting ? t('settings.detectingScreens') : t('settings.detectScreens');
    detectBtn.classList.toggle('opacity-60', detecting);
    detectBtn.classList.toggle('cursor-not-allowed', detecting);
  }
  const launchBtn = document.getElementById('btnLaunchSelectedMonitor');
  if (launchBtn) {
    const presenting = isPresentingProjector();
    launchBtn.disabled = presenting;
    launchBtn.textContent = presenting ? t('settings.opening') : t('settings.presentNow');
    launchBtn.classList.toggle('opacity-60', presenting);
    launchBtn.classList.toggle('cursor-not-allowed', presenting);
  }
  const sameMode = state.monitors.sameScreenMode === 'fullscreen' ? 'fullscreen' : 'windowed';
  document.querySelectorAll('[data-cfg-same-screen]').forEach((b) => {
    const active = b.dataset.cfgSameScreen === sameMode;
    b.className = active
      ? 'px-2 py-1 rounded-md text-[10px] font-semibold bg-alba-accent text-alba-accent-ink transition'
      : 'px-2 py-1 rounded-md text-[10px] font-semibold text-alba-ink-3 hover:text-alba-ink transition';
    b.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (!container) return;
  container.innerHTML = '';

  if (detecting) {
    const loadBanner = document.createElement('div');
    loadBanner.className =
      'p-3 rounded-xl border border-alba-border-strong  bg-alba-elevated  text-xs text-alba-ink  font-medium';
    loadBanner.textContent = t('monitors.detectingBanner');
    container.appendChild(loadBanner);
  }

  if (state.monitors.error) {
    const errBanner = document.createElement('div');
    errBanner.className =
      'p-3 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/90 dark:bg-red-950/50 text-xs text-red-800 dark:text-red-200 break-words';
    errBanner.textContent = `No se pudieron actualizar todas las pantallas: ${state.monitors.error}`;
    container.appendChild(errBanner);
  }

  const all = getAllAvailableMonitors();
  if (!all.length) {
    const emptyEl = document.createElement('p');
    emptyEl.className = 'text-xs text-alba-ink-3 text-center py-4';
    emptyEl.textContent = t('monitors.noneAvailable');
    container.appendChild(emptyEl);
    return;
  }
  const resolved = resolveTargetMonitor();

  // Tarjeta modo Automático
  const isAuto = state.monitors.mode === 'auto';
  const autoCard = document.createElement('button');
  autoCard.type = 'button';
  autoCard.className = `w-full p-3 rounded-xl border text-left flex items-center justify-between gap-2 transition ${
    isAuto
      ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
      : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
  }`;
  autoCard.innerHTML = `
    <div>
      <p class="text-xs font-bold">${escapeHtml(t('monitors.autoTitle'))}</p>
      <p class="text-[11px] opacity-80">${escapeHtml(t('monitors.autoTarget', { label: resolved.label, w: resolved.width, h: resolved.height }))}</p>
    </div>
    <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${isAuto ? 'bg-white/20' : 'bg-alba-inset'}">
      ${escapeHtml(isAuto ? t('monitors.active') : t('monitors.useAuto'))}
    </span>
  `;
  autoCard.addEventListener('click', () => {
    state.monitors.mode = 'auto';
    state.monitors.selectedId = null;
    saveLocal(state);
    renderMonitorsList();
  });
  container.appendChild(autoCard);

  // Pantallas detectadas + configuradas manualmente
  all.forEach((scr) => {
    const isSel = state.monitors.mode === 'manual' && state.monitors.selectedId === scr.id;
    const isManual = scr.source === 'manual';
    const card = document.createElement('div');
    card.className = `w-full p-3 rounded-xl border flex items-center justify-between gap-2 transition cursor-pointer ${
      isSel
        ? 'bg-alba-accent text-alba-accent-ink border-alba-accent'
        : 'bg-alba-elevated border-alba-border hover:border-alba-border-strong'
    }`;

    const badgeText = scr.isPrimary ? t('monitors.primary') : isManual ? t('monitors.manual') : t('monitors.secondary');
    card.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="flex items-center flex-wrap gap-1.5">
          <p class="text-xs font-bold truncate max-w-full">${escapeHtml(scr.label)}</p>
          <span class="text-[10px] px-1.5 py-0.5 rounded ${isSel ? 'bg-white/20' : 'bg-alba-inset'} font-semibold shrink-0">${escapeHtml(badgeText)}</span>
        </div>
        <p class="text-[11px] opacity-80 break-words">${escapeHtml(t('monitors.resolutionPos', { w: scr.width, h: scr.height, x: scr.left, y: scr.top }))}</p>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <span class="text-[11px] font-semibold px-2 py-0.5 rounded-full ${isSel ? 'bg-white/20' : 'bg-alba-inset'}">
          ${escapeHtml(isSel ? t('monitors.selected') : t('monitors.use'))}
        </span>
        ${
          isManual
            ? `<button type="button" data-del-mon="${escapeHtml(scr.id)}" class="px-2 py-1 rounded-lg bg-alba-danger-soft text-alba-danger text-[10px] font-semibold hover:bg-red-200">${escapeHtml(t('monitors.remove'))}</button>`
            : ''
        }
      </div>
    `;

    card.addEventListener('click', () => {
      state.monitors.mode = 'manual';
      state.monitors.selectedId = scr.id;
      saveLocal(state);
      renderMonitorsList();
    });

    const delBtn = card.querySelector('[data-del-mon]');
    if (delBtn) {
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        removeManualMonitor(scr.id);
      });
    }
    container.appendChild(card);
  });

  // Mostrar monitores manuales deshabilitados si existen
  const disabledManuals = (state.monitors.manual || []).filter((m) => m.enabled === false);
  disabledManuals.forEach((m) => {
    const row = document.createElement('div');
    row.className =
      'w-full p-2.5 rounded-xl border border-dashed border-alba-border-strong  flex items-center justify-between gap-2 opacity-75';
    row.innerHTML = `
      <span class="text-xs">${escapeHtml(m.label)} ${escapeHtml(t('monitors.disabledSuffix'))}</span>
      <div class="flex gap-1.5">
        <button type="button" data-en class="px-2 py-0.5 rounded bg-alba-inset text-[11px] font-semibold">${escapeHtml(t('monitors.enable'))}</button>
        <button type="button" data-rm class="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[11px] font-semibold">${escapeHtml(t('monitors.delete'))}</button>
      </div>
    `;
    row.querySelector('[data-en]').addEventListener('click', () => toggleManualMonitor(m.id, true));
    row.querySelector('[data-rm]').addEventListener('click', () => removeManualMonitor(m.id));
    container.appendChild(row);
  });
}

export function switchSettingsTab(tab) {
  state.activeSettingsTab = tab;
  document.querySelectorAll('.settings-tab-btn').forEach((btn) => {
    const active = btn.dataset.settingsTab === tab;
    btn.className = `settings-tab-btn shrink-0 text-left px-3 py-2 text-xs font-semibold rounded-lg ${
      active
        ? 'bg-alba-accent-soft text-alba-accent'
        : 'text-alba-ink-2 hover:bg-alba-hover hover:text-alba-ink'
    }`;
  });
  document.querySelectorAll('.settings-pane').forEach((p) => {
    p.classList.toggle('hidden', p.id !== `settingsPane-${tab}`);
  });
  if (tab === 'appearance') updateDemoModeUI();
  if (tab === 'monitors') renderMonitorsList();
  if (tab === 'projection') {
    renderProfilesUI();
    renderVisualCornersEditor();
  }
  if (tab === 'bibles') renderSettingsBibleList();
  if (tab === 'interlinear') syncInterlinearSettingsCheckboxes();
  if (tab === 'praise') renderPraise();
}

export function openSettingsModal(initialTab = 'appearance') {
  const verEl = document.getElementById('cfgAppVersionLabel');
  if (verEl) verEl.textContent = t('settings.versionLabel', { version: APP_VERSION });
  openDialogModal(document.getElementById('settingsModal'));
  switchSettingsTab(initialTab);
}

export function closeSettingsModal() {
  closeDialogModal(document.getElementById('settingsModal'));
}

export function bindSettingsEvents() {
  document.getElementById('btnOpenSettings')?.addEventListener('click', () => openSettingsModal('appearance'));
  document.getElementById('btnCloseSettings')?.addEventListener('click', closeSettingsModal);
  document.getElementById('btnDoneSettings')?.addEventListener('click', closeSettingsModal);
  document.querySelectorAll('.settings-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchSettingsTab(btn.dataset.settingsTab));
  });

  document.getElementById('btnExportFullConfig')?.addEventListener('click', () => {
    const backup = buildConfigBackupObject(state);
    downloadJson(`keryx_config_v${APP_VERSION}.json`, backup);
    showToast(`Configuración exportada (keryx_config_v${APP_VERSION}.json)`, 'success');
  });

  document.getElementById('importFullConfigInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = applyConfigDataToState(state, parsed);
      applyUiTheme();
      setUiLanguage(state.uiLanguage);
      applySectionOrder();
      applyPanelCollapseStates();
      applyInterlinearFontsToRoot();
      syncInterlinearSettingsCheckboxes();
      syncStageControlsUI();
      renderProfilesUI();
      renderMonitorsList();
      renderSavedVerses();
      renderPlaylist();
      renderHistory();
      renderChapterVerses();
      renderPraise();
      renderStage();
      showToast(`Configuración importada desde ${res.sourceApp} (${res.importedKeys.length} secciones)`, 'success');
    } catch (err) {
      showToast('No se pudo importar la configuración: ' + (err?.message || err), 'error');
    }
  });

  document.getElementById('btnResetDefaults')?.addEventListener('click', async () => {
    const ok = await showAppConfirm({
      title: 'Restablecer valores de fábrica',
      message: '¿Seguro que deseas restaurar el tema, aspecto y ajustes de proyección a sus valores iniciales?',
      confirmLabel: 'Restablecer',
      danger: true
    });
    if (!ok) return;
    state.stage = defaultStageConfig();
    state.uiThemeMode = 'light';
    state.activeProfileId = null;
    applyUiTheme();
    syncStageControlsUI();
    renderProfilesUI();
    saveLocal(state);
    renderStage();
    showToast('Configuración restablecida', 'success');
  });

  document.getElementById('btnResetLayoutInSettings')?.addEventListener('click', resetSectionOrder);
  document.getElementById('btnRestartOnboarding')?.addEventListener('click', () => {
    closeSettingsModal();
    startOnboardingTour({ stepIndex: 0 });
  });
  document.getElementById('btnRestartInitialSetup')?.addEventListener('click', () => {
    closeSettingsModal();
    openInitialSetupModal();
  });
  document.getElementById('btnToggleDemoData')?.addEventListener('click', () => {
    if (state.demoModeEnabled) disableDemoData();
    else enableDemoData();
  });

  // Controles de Proyección y Aspecto
  document.querySelectorAll('.aspect-opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.stage.aspectRatio = btn.dataset.aspect;
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });

  const onCfg = (id, evt, fn) => {
    document.getElementById(id)?.addEventListener(evt, (e) => {
      fn(e.target);
      saveLocal(state);
      renderStage();
    });
  };
  onCfg('cfgVerticalAlign', 'change', (t) => {
    state.stage.verticalAlign = t.value;
  });
  onCfg('cfgRefPosition', 'change', (t) => {
    state.stage.refPosition = t.value;
  });
  onCfg('cfgPaddingSlider', 'input', (t) => {
    state.stage.paddingPct = Number(t.value);
    syncStageControlsUI();
  });
  onCfg('cfgHeaderText', 'input', (t) => {
    state.stage.headerText = t.value;
    if (state.stage.corners?.header) state.stage.corners.header.text = t.value;
    renderVisualCornersEditor();
  });
  onCfg('cfgFooterText', 'input', (t) => {
    state.stage.footerText = t.value;
    if (state.stage.corners?.footer) state.stage.corners.footer.text = t.value;
    renderVisualCornersEditor();
  });
  onCfg('cfgFrameEnabled', 'change', (t) => {
    state.stage.frameEnabled = t.checked;
  });
  onCfg('cfgFrameColor', 'input', (t) => {
    state.stage.frameColor = t.value;
  });
  onCfg('cfgDualEnabled', 'change', (t) => {
    state.stage.dualEnabled = t.checked;
  });
  onCfg('cfgDualVerA', 'change', (t) => {
    state.stage.dualVerA = t.value;
  });
  onCfg('cfgDualVerB', 'change', (t) => {
    state.stage.dualVerB = t.value;
  });
  onCfg('cfgForceMaxFont', 'change', (t) => {
    state.stage.forceMaxFontSize = Boolean(t.checked);
    syncStageControlsUI();
  });

  // Estilo de las 4 Esquinas
  const ensureCornerStyle = () => {
    if (!state.stage.cornerStyle || typeof state.stage.cornerStyle !== 'object') {
      state.stage.cornerStyle = defaultCornerStyle();
    }
    return state.stage.cornerStyle;
  };
  onCfg('cfgCornerMatchRef', 'change', (t) => {
    ensureCornerStyle().matchRefStyle = Boolean(t.checked);
    syncStageControlsUI();
  });
  onCfg('cfgCornerFontFamily', 'change', (t) => {
    ensureCornerStyle().fontFamily = t.value;
  });
  onCfg('cfgCornerFontSize', 'input', (t) => {
    ensureCornerStyle().fontSizePx = Number(t.value);
    syncStageControlsUI();
  });
  onCfg('cfgCornerTextColor', 'input', (t) => {
    ensureCornerStyle().textColor = t.value;
  });
  onCfg('cfgCornerBgEnabled', 'change', (t) => {
    ensureCornerStyle().bgEnabled = Boolean(t.checked);
    syncStageControlsUI();
  });
  onCfg('cfgCornerBgColor', 'input', (t) => {
    ensureCornerStyle().bgColor = t.value;
  });
  onCfg('cfgCornerBgOpacity', 'input', (t) => {
    ensureCornerStyle().bgOpacity = Number(t.value);
    syncStageControlsUI();
  });
  [
    ['btnCornerBold', 'bold'],
    ['btnCornerItalic', 'italic'],
    ['btnCornerUpper', 'uppercase']
  ].forEach(([id, prop]) => {
    document.getElementById(id)?.addEventListener('click', () => {
      const cs = ensureCornerStyle();
      cs[prop] = !cs[prop];
      syncStageControlsUI();
      saveLocal(state);
      renderStage();
    });
  });

  // Pantallas
  let isIdentifyingScreens = false;
  let isClosingExternal = false;

  document.getElementById('btnDetectMonitors')?.addEventListener('click', async () => {
    if (isDetectingMonitors()) return;
    const pending = detectMonitorsInteractive();
    renderMonitorsList();
    try {
      await pending;
      showToast(`${state.monitors.detected.length} pantalla(s) detectada(s)`, 'success');
    } catch {
      // El error visible ya se muestra mediante toast y banner en renderMonitorsList()
    } finally {
      renderMonitorsList();
      syncStageControlsUI();
      renderStage();
    }
  });

  document.getElementById('btnIdentifyScreens')?.addEventListener('click', async (e) => {
    if (isIdentifyingScreens) return;
    const btn = e.currentTarget;
    isIdentifyingScreens = true;
    btn.disabled = true;
    btn.textContent = t('settings.identifyingBtn');
    try {
      const all = getAllAvailableMonitors();
      const count = await platform.identifyScreens(all);
      if (count > 0) {
        showToast(`Identificando ${count} pantalla(s)`, 'default');
      } else {
        showToast('La identificación numerada de pantallas requiere la app de escritorio Keryx.', 'warning');
      }
    } catch (err) {
      showToast('Error al identificar pantallas: ' + (err?.message || err), 'error');
    } finally {
      isIdentifyingScreens = false;
      btn.disabled = false;
      btn.textContent = 'Identificar';
    }
  });

  document.querySelectorAll('[data-cfg-same-screen]').forEach((b) => {
    b.addEventListener('click', () => {
      state.monitors.sameScreenMode = b.dataset.cfgSameScreen === 'fullscreen' ? 'fullscreen' : 'windowed';
      saveLocal(state);
      renderMonitorsList();
    });
  });

  document.getElementById('btnLaunchSelectedMonitor')?.addEventListener('click', async () => {
    if (isPresentingProjector()) return;
    const target = resolveTargetMonitor();
    closeSettingsModal();
    await presentOnTarget(target, {
      openPrimaryFullscreen,
      onSyncRequest: (win) => pushStageSync(win)
    });
  });

  document.getElementById('btnCloseExternalMonitorSettings')?.addEventListener('click', async (e) => {
    if (isClosingExternal) return;
    const btn = e.currentTarget;
    isClosingExternal = true;
    btn.disabled = true;
    try {
      const closed = await closeExternalProjector();
      if (closed) showToast('Proyección externa cerrada');
    } finally {
      isClosingExternal = false;
      btn.disabled = false;
    }
  });

  // Formulario de monitor secundario manual
  const posSelect = document.getElementById('manualMonitorPosition');
  const coordsBox = document.getElementById('manualMonitorCoordsBox');
  posSelect?.addEventListener('change', () => {
    coordsBox?.classList.toggle('hidden', posSelect.value !== 'custom');
  });

  document.getElementById('btnAddManualMonitor')?.addEventListener('click', () => {
    const label = document.getElementById('manualMonitorLabel')?.value || '';
    const position = document.getElementById('manualMonitorPosition')?.value || 'right';
    const width = document.getElementById('manualMonitorWidth')?.value || 1920;
    const height = document.getElementById('manualMonitorHeight')?.value || 1080;
    const left = document.getElementById('manualMonitorLeft')?.value || 1920;
    const top = document.getElementById('manualMonitorTop')?.value || 0;

    const created = addManualMonitor({ label, position, width, height, left, top });
    state.monitors.mode = 'manual';
    state.monitors.selectedId = created.id;
    saveLocal(state);
    renderMonitorsList();
    const lblInput = document.getElementById('manualMonitorLabel');
    if (lblInput) lblInput.value = '';
    showToast(`Pantalla "${created.label}" configurada`, 'success');
  });

  bindVersionAndSetupEvents();
}

let setupStep = 0;

function renderInitialSetupStep() {
  const stepEls = document.querySelectorAll('[data-setup-step]');
  stepEls.forEach((el) => {
    el.classList.toggle('hidden', Number(el.dataset.setupStep) !== setupStep);
  });
  const badge = document.getElementById('setupStepBadge');
  if (badge) badge.textContent = `Paso ${setupStep + 1} de 3`;
  const prev = document.getElementById('btnSetupPrev');
  const next = document.getElementById('btnSetupNext');
  if (prev) prev.disabled = setupStep === 0;
  if (next) next.textContent = setupStep >= 2 ? 'Finalizar configuración' : 'Siguiente';
}

export function openInitialSetupModal() {
  const modal = document.getElementById('initialSetupModal');
  if (!modal) return;
  setupStep = 0;
  renderInitialSetupStep();
  openDialogModal(modal);
}

export function closeInitialSetupModal({ markCompleted = true } = {}) {
  const modal = document.getElementById('initialSetupModal');
  if (modal) closeDialogModal(modal);
  if (markCompleted) {
    state.initialSetupCompleted = true;
    state.lastSeenVersion = APP_VERSION;
    saveLocal(state);
  }
}

export function openChangelogModal() {
  const modal = document.getElementById('changelogModal');
  if (!modal) return;
  openDialogModal(modal);
}

export function closeChangelogModal({ showSetupAfter = false } = {}) {
  const modal = document.getElementById('changelogModal');
  if (modal) closeDialogModal(modal);
  state.lastSeenVersion = APP_VERSION;
  saveLocal(state);
  if (showSetupAfter) {
    openInitialSetupModal();
  }
}

export function maybeShowVersionModalsOnBoot() {
  const isFirstInstall = !state.initialSetupCompleted && !state.lastSeenVersion;
  const isUpgrade = Boolean(state.lastSeenVersion && state.lastSeenVersion !== APP_VERSION);
  const needsSetupForUpdate = !state.initialSetupCompleted || isUpgrade;

  if (isUpgrade) {
    openChangelogModal();
    return 'changelog';
  }
  if (isFirstInstall || needsSetupForUpdate) {
    openInitialSetupModal();
    return 'setup';
  }
  return null;
}

function bindVersionAndSetupEvents() {
  document.getElementById('btnCloseChangelog')?.addEventListener('click', () => {
    closeChangelogModal({ showSetupAfter: !state.initialSetupCompleted || state.lastSeenVersion !== APP_VERSION });
  });
  document.getElementById('btnContinueChangelog')?.addEventListener('click', () => {
    const needSetup = !state.initialSetupCompleted || state.lastSeenVersion !== APP_VERSION;
    closeChangelogModal({ showSetupAfter: needSetup });
  });

  document.getElementById('btnCloseInitialSetup')?.addEventListener('click', () => closeInitialSetupModal({ markCompleted: true }));
  document.getElementById('btnSkipInitialSetup')?.addEventListener('click', () => closeInitialSetupModal({ markCompleted: true }));
  document.getElementById('btnSetupPrev')?.addEventListener('click', () => {
    if (setupStep > 0) {
      setupStep--;
      renderInitialSetupStep();
    }
  });
  document.getElementById('btnSetupNext')?.addEventListener('click', () => {
    if (setupStep < 2) {
      setupStep++;
      renderInitialSetupStep();
    } else {
      closeInitialSetupModal({ markCompleted: true });
      showToast('Configuración inicial guardada', 'success');
    }
  });
  document.getElementById('btnSetupOpenBibles')?.addEventListener('click', () => {
    closeInitialSetupModal({ markCompleted: false });
    openSettingsModal('bibles');
  });
  document.getElementById('btnSetupDetectMonitors')?.addEventListener('click', async () => {
    try {
      await detectMonitorsInteractive();
      renderMonitorsList();
      syncStageControlsUI();
      renderStage();
      showToast(`${state.monitors.detected.length} pantalla(s) detectada(s)`, 'success');
    } catch {
      // Toast ya mostrado
    }
  });
}
