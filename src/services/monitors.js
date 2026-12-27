import { state } from '../core/state.js';
import { saveLocal } from '../core/storage.js';
import { platform } from '../core/platform.js';
import { showToast } from '../core/utils.js';
import { sendProjectorCommand } from './sync.js';

let screenDetailsRef = null;
let onChangeCallback = null;
let detectInFlightPromise = null;
let presentInFlightPromise = null;

export function isDetectingMonitors() {
  return Boolean(detectInFlightPromise);
}

export function isPresentingProjector() {
  return Boolean(presentInFlightPromise);
}

export function setMonitorChangeHandler(fn) {
  onChangeCallback = fn;
}

function notifyMonitorsChanged() {
  if (typeof onChangeCallback === 'function') onChangeCallback();
}

function buildFallbackDetected() {
  const list = [
    {
      id: 'primary',
      label: 'Pantalla Principal',
      width: window.screen.width || 1920,
      height: window.screen.height || 1080,
      left: window.screen.availLeft ?? 0,
      top: window.screen.availTop ?? 0,
      isPrimary: true,
      source: 'screen'
    }
  ];
  if (window.screen && window.screen.isExtended) {
    list.push({
      id: 'extended-1',
      label: 'Pantalla Secundaria (Extendida)',
      width: window.screen.width || 1920,
      height: window.screen.height || 1080,
      left: (window.screen.availLeft ?? 0) + (window.screen.width || 1920),
      top: window.screen.availTop ?? 0,
      isPrimary: false,
      source: 'extended'
    });
  }
  return list;
}

function mapScreenDetails(details) {
  return details.screens.map((s, idx) => ({
    id: `screen-${idx}-${s.isPrimary ? 'p' : 's'}`,
    label: s.label || `Pantalla ${idx + 1}${s.isPrimary ? ' (Principal)' : ' (Secundaria)'}`,
    width: s.width,
    height: s.height,
    left: s.availLeft ?? s.left ?? 0,
    top: s.availTop ?? s.top ?? 0,
    isPrimary: Boolean(s.isPrimary),
    source: 'api'
  }));
}

export async function detectMonitorsPassive() {
  try {
    const native = await platform.listNativeMonitors();
    if (native && native.length > 0) {
      state.monitors.error = '';
      state.monitors.detected = native;
      notifyMonitorsChanged();
      return state.monitors.detected;
    }
  } catch (err) {
    state.monitors.error = err?.message || String(err);
    console.error('listNativeMonitors error:', err);
  }

  try {
    if ('getScreenDetails' in window && navigator.permissions?.query) {
      const perm = await navigator.permissions.query({ name: 'window-management' });
      if (perm.state === 'granted') {
        screenDetailsRef = await window.getScreenDetails();
        screenDetailsRef.addEventListener('screenschange', () => {
          state.monitors.detected = mapScreenDetails(screenDetailsRef);
          notifyMonitorsChanged();
        });
        state.monitors.error = '';
        state.monitors.detected = mapScreenDetails(screenDetailsRef);
        notifyMonitorsChanged();
        return state.monitors.detected;
      }
    }
  } catch {
    // Usar detección pasiva estándar
  }

  state.monitors.detected = buildFallbackDetected();
  notifyMonitorsChanged();
  return state.monitors.detected;
}

export async function detectMonitorsInteractive() {
  if (detectInFlightPromise) {
    return detectInFlightPromise;
  }

  state.monitors.detecting = true;
  state.monitors.error = '';
  notifyMonitorsChanged();

  detectInFlightPromise = (async () => {
    try {
      if (platform.isDesktopNative()) {
        const native = await platform.listNativeMonitors();
        if (native && native.length > 0) {
          state.monitors.detected = native;
          state.monitors.error = '';
          notifyMonitorsChanged();
          platform.identifyScreens().catch((err) => {
            showToast('No se pudieron identificar las pantallas: ' + (err?.message || err), 'error');
          });
          return state.monitors.detected;
        }
        throw new Error('No se encontraron pantallas conectadas.');
      }

      try {
        if ('getScreenDetails' in window) {
          let timerId = null;
          const timeoutPromise = new Promise((_, reject) => {
            timerId = setTimeout(() => {
              reject(new Error('screen-details-timeout'));
            }, 3500);
          });
          try {
            screenDetailsRef = await Promise.race([window.getScreenDetails(), timeoutPromise]);
          } finally {
            if (timerId) clearTimeout(timerId);
          }
          screenDetailsRef.addEventListener('screenschange', () => {
            state.monitors.detected = mapScreenDetails(screenDetailsRef);
            notifyMonitorsChanged();
          });
          state.monitors.detected = mapScreenDetails(screenDetailsRef);
          state.monitors.error = '';
          notifyMonitorsChanged();
          return state.monitors.detected;
        }
      } catch (err) {
        if (err?.message === 'screen-details-timeout') {
          showToast('El navegador no respondió al permiso multi-pantalla. Usando detección estándar; también puedes agregar una pantalla manual.', 'warning');
        } else {
          showToast('No se otorgó permiso multi-pantalla. Puedes usar la pantalla extendida o configurar una manual.', 'warning');
        }
      }

      state.monitors.detected = buildFallbackDetected();
      notifyMonitorsChanged();
      return state.monitors.detected;
    } catch (err) {
      const msg = err?.message || String(err);
      state.monitors.error = msg;
      showToast(`Error al detectar pantallas: ${msg}`, 'error');
      throw err;
    } finally {
      state.monitors.detecting = false;
      detectInFlightPromise = null;
      notifyMonitorsChanged();
    }
  })();

  return detectInFlightPromise;
}

function resolveManualCoords(m, primary) {
  const pw = primary?.width || window.screen.width || 1920;
  const ph = primary?.height || window.screen.height || 1080;
  const px = primary?.left || 0;
  const py = primary?.top || 0;
  const mw = Number(m.width) || pw;
  const mh = Number(m.height) || ph;

  let left = Number(m.left) || 0;
  let top = Number(m.top) || 0;

  if (m.position === 'right') {
    left = px + pw;
    top = py;
  } else if (m.position === 'left') {
    left = px - mw;
    top = py;
  } else if (m.position === 'top') {
    left = px;
    top = py - mh;
  } else if (m.position === 'bottom') {
    left = px;
    top = py + ph;
  }

  return {
    id: m.id,
    label: m.label || 'Pantalla Manual',
    width: mw,
    height: mh,
    left,
    top,
    isPrimary: false,
    enabled: m.enabled !== false,
    position: m.position || 'right',
    source: 'manual'
  };
}

export function getAllAvailableMonitors() {
  const detected = state.monitors.detected.length > 0 ? state.monitors.detected : buildFallbackDetected();
  const primary = detected.find((d) => d.isPrimary) || detected[0];
  const manuals = (state.monitors.manual || [])
    .filter((m) => m.enabled !== false)
    .map((m) => resolveManualCoords(m, primary));
  return [...detected, ...manuals];
}

export function isCurrentHostMonitor(monitor, allMonitors = null) {
  if (!monitor) return false;
  const list = Array.isArray(allMonitors) && allMonitors.length > 0 ? allMonitors : getAllAvailableMonitors();
  const hasExplicitCurrent = list.some((m) => m.isCurrentWindow === true);
  if (hasExplicitCurrent) {
    return Boolean(monitor.isCurrentWindow);
  }
  return Boolean(monitor.isPrimary);
}

export function resolveTargetMonitor() {
  const all = getAllAvailableMonitors();
  if (state.monitors.mode === 'manual' && state.monitors.selectedId) {
    const exact = all.find((m) => m.id === state.monitors.selectedId);
    if (exact) return exact;
  }

  // Modo automático: priorizar monitor que NO contiene la ventana principal, luego manual habilitado, luego actual
  const otherDetected = all.find((m) => !isCurrentHostMonitor(m, all) && m.source !== 'manual');
  if (otherDetected) return otherDetected;

  const otherManual = all.find((m) => !isCurrentHostMonitor(m, all) && m.source === 'manual');
  if (otherManual) return otherManual;

  return all.find((m) => isCurrentHostMonitor(m, all)) || all[0];
}

export async function presentOnTarget(target, { openPrimaryFullscreen, onSyncRequest } = {}) {
  if (presentInFlightPromise) {
    return presentInFlightPromise;
  }

  presentInFlightPromise = (async () => {
    if (platform.isDesktopNative()) {
      await detectMonitorsPassive();
    }
    const all = getAllAvailableMonitors();
    if (!target) {
      target = resolveTargetMonitor();
    } else {
      const refreshed = all.find((m) => m.id === target.id);
      if (refreshed) target = refreshed;
    }
    const isSameScreen = isCurrentHostMonitor(target, all);
    if (isSameScreen && state.monitors.sameScreenMode === 'fullscreen') {
      if (openPrimaryFullscreen) openPrimaryFullscreen();
      return { ok: true, target, mode: 'fullscreen-overlay' };
    }

    const useFullscreen = !isSameScreen;

    // Enviar estado actual antes de abrir para que get_stage_state lo tenga listo
    if (onSyncRequest) {
      onSyncRequest(null);
    }

    const res = await platform.openProjector(target, 'projector.html', { fullscreen: useFullscreen });
    if (!res.ok) {
      if (res.native) {
        showToast(`No se pudo abrir en ${target.label}: ${res.error || 'error desconocido'}`, 'error');
      } else {
        showToast('El navegador bloqueó la ventana del proyector. Permite ventanas emergentes o presenta en la pantalla principal.', 'warning');
      }
      return { ok: false, error: res.error, target };
    }

    state.monitors.externalOpen = true;
    if (onSyncRequest) {
      onSyncRequest(res.window);
      setTimeout(() => onSyncRequest(platform.getProjectorWindow()), 250);
      setTimeout(() => onSyncRequest(platform.getProjectorWindow()), 700);
    }
    notifyMonitorsChanged();

    if (res.native) {
      showToast(`Presentando en pantalla completa en ${target.label}`, 'success');
    } else if (res.reused) {
      showToast(`Proyector actualizado en ${target.label}`, 'success');
    } else {
      showToast(`Presentando en ${target.label}. Doble clic o tecla F en el proyector para pantalla completa.`, 'success');
    }
    return { ok: true, target };
  })().finally(() => {
    presentInFlightPromise = null;
    notifyMonitorsChanged();
  });

  return presentInFlightPromise;
}

export async function closeExternalProjector() {
  try {
    await platform.closeProjector();
    state.monitors.externalOpen = false;
    notifyMonitorsChanged();
    return true;
  } catch (err) {
    showToast(`No se pudo cerrar la proyección externa: ${err?.message || err}`, 'error');
    return false;
  }
}

export async function focusExternalProjector() {
  try {
    await platform.focusProjector();
    return true;
  } catch (err) {
    showToast(`No se pudo enfocar la ventana del proyector: ${err?.message || err}`, 'error');
    return false;
  }
}

export function requestExternalProjectorFullscreen() {
  if (platform.isDesktopNative()) {
    platform.setProjectorFullscreen(true).catch((err) => {
      showToast(`No se pudo activar pantalla completa: ${err?.message || err}`, 'error');
    });
    platform.focusProjector().catch(() => {});
    return;
  }
  sendProjectorCommand('PROJECTOR_REQUEST_FS', platform.getProjectorWindow());
  platform.focusProjector().catch(() => {});
}

export function addManualMonitor({ label, position = 'right', width = 1920, height = 1080, left = 1920, top = 0 }) {
  const item = {
    id: 'manual-' + Date.now(),
    label: (label || '').trim() || 'Pantalla Manual',
    position,
    width: Math.max(320, Number(width) || 1920),
    height: Math.max(240, Number(height) || 1080),
    left: Number(left) || 0,
    top: Number(top) || 0,
    enabled: true
  };
  state.monitors.manual.push(item);
  saveLocal(state);
  notifyMonitorsChanged();
  return item;
}

export function removeManualMonitor(id) {
  state.monitors.manual = state.monitors.manual.filter((m) => m.id !== id);
  if (state.monitors.selectedId === id) {
    state.monitors.selectedId = null;
    state.monitors.mode = 'auto';
  }
  saveLocal(state);
  notifyMonitorsChanged();
}

export function toggleManualMonitor(id, enabled) {
  const found = state.monitors.manual.find((m) => m.id === id);
  if (!found) return;
  found.enabled = Boolean(enabled);
  if (!found.enabled && state.monitors.selectedId === id) {
    state.monitors.selectedId = null;
    state.monitors.mode = 'auto';
  }
  saveLocal(state);
  notifyMonitorsChanged();
}
