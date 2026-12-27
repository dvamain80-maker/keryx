/**
 * Capa de abstracción de plataforma (Web vs Tauri v2 + backend Rust).
 * En modo web local, sirve las 19 Biblias incluidas desde ./bibles/.
 */

let webProjectorWindow = null;
let nativeProjectorOpen = false;

export function isTauri() {
  return Boolean(typeof window !== 'undefined' && (window.__TAURI_INTERNALS__ || window.__TAURI__));
}

async function tauriInvoke(cmd, payload = {}) {
  const invokeFn =
    window.__TAURI_INTERNALS__?.invoke ||
    window.__TAURI__?.core?.invoke ||
    window.__TAURI__?.tauri?.invoke;
  if (typeof invokeFn !== 'function') {
    throw new Error('Tauri invoke API no disponible.');
  }
  return invokeFn(cmd, payload);
}

export const platform = {
  isDesktopNative: isTauri,

  setNativeProjectorOpen(isOpen) {
    nativeProjectorOpen = Boolean(isOpen);
  },

  async listNativeMonitors() {
    if (!isTauri()) return null;
    const list = await tauriInvoke('list_monitors');
    if (!Array.isArray(list)) return null;
    return list.map((m, idx) => {
      const sf = Number(m.scaleFactor ?? m.scale_factor);
      const scaleFactor = Number.isFinite(sf) && sf > 0.1 && sf <= 10 ? sf : 1;
      const rawW = Number(m.width) || 1920;
      const rawH = Number(m.height) || 1080;
      const logicalWidth = Number(m.logicalWidth) || Math.round(rawW / scaleFactor);
      const logicalHeight = Number(m.logicalHeight) || Math.round(rawH / scaleFactor);
      return {
        ...m,
        id: m.id || `native-${idx}`,
        label: m.label || m.name || `Pantalla ${idx + 1}`,
        width: rawW,
        height: rawH,
        logicalWidth,
        logicalHeight,
        left: Number(m.left ?? m.x ?? 0),
        top: Number(m.top ?? m.y ?? 0),
        isPrimary: Boolean(m.isPrimary ?? m.is_primary),
        scaleFactor
      };
    });
  },

  async openProjector(monitor, url = 'projector.html') {
    if (isTauri()) {
      try {
        const bounds = await tauriInvoke('open_projector_window', {
          label: 'projector',
          url,
          x: Math.round(monitor.left || 0),
          y: Math.round(monitor.top || 0),
          width: Math.round(monitor.width || 1280),
          height: Math.round(monitor.height || 720),
          fullscreen: true,
          monitorId: monitor.id || null
        });
        nativeProjectorOpen = true;
        return { ok: true, native: true, bounds, window: null };
      } catch (err) {
        const msg = err?.message || String(err);
        console.error('open_projector_window error:', err);
        return { ok: false, native: true, error: msg, window: null };
      }
    }

    const left = Math.round(monitor.left ?? 100);
    const top = Math.round(monitor.top ?? 60);
    const width = Math.max(640, Math.round(monitor.width || 1280));
    const height = Math.max(400, Math.round(monitor.height || 720));

    if (webProjectorWindow && !webProjectorWindow.closed) {
      try {
        webProjectorWindow.moveTo(left, top);
        webProjectorWindow.resizeTo(width, height);
        webProjectorWindow.focus();
      } catch {
        // Ignorar restricciones de ventana entre pantallas
      }
      return { ok: true, reused: true, window: webProjectorWindow };
    }

    const features = [
      `width=${Math.min(1440, width)}`,
      `height=${Math.min(900, height)}`,
      `left=${left}`,
      `top=${top}`,
      'menubar=no',
      'toolbar=no',
      'location=no',
      'status=no'
    ].join(',');

    const win = window.open(url, 'KeryxProjector', features);
    if (!win) {
      return { ok: false, blocked: true, window: null };
    }
    webProjectorWindow = win;
    try {
      win.moveTo(left, top);
      win.resizeTo(width, height);
      win.focus();
    } catch {
      // Algunos navegadores bloquean moveTo tras abrir popup hasta interacción
    }
    return { ok: true, reused: false, window: win };
  },

  async closeProjector() {
    if (isTauri()) {
      await tauriInvoke('close_projector_window', { label: 'projector' });
      nativeProjectorOpen = false;
      return;
    }
    if (webProjectorWindow && !webProjectorWindow.closed) {
      webProjectorWindow.close();
    }
    webProjectorWindow = null;
  },

  async focusProjector() {
    if (isTauri()) {
      await tauriInvoke('focus_projector_window', { label: 'projector' });
      return;
    }
    if (webProjectorWindow && !webProjectorWindow.closed) {
      webProjectorWindow.focus();
    }
  },

  isProjectorOpen() {
    if (isTauri()) return nativeProjectorOpen;
    return Boolean(webProjectorWindow && !webProjectorWindow.closed);
  },

  getProjectorWindow() {
    if (webProjectorWindow && webProjectorWindow.closed) {
      webProjectorWindow = null;
    }
    return webProjectorWindow;
  },

  clearProjectorWindowRef() {
    webProjectorWindow = null;
  },

  async setProjectorFullscreen(enabled) {
    if (!isTauri()) return;
    await tauriInvoke('set_projector_fullscreen', {
      label: 'projector',
      enabled: Boolean(enabled)
    });
  },

  async toggleProjectorFullscreen() {
    if (!isTauri()) return false;
    return tauriInvoke('toggle_projector_fullscreen', { label: 'projector' });
  },

  async emitStageToProjector(payload) {
    if (!isTauri()) return;
    try {
      await tauriInvoke('sync_stage_to_projector', { payload });
    } catch {
      // Ignorar si no hay ventana de proyector
    }
  },

  async emitLaserToProjector(payload) {
    if (!isTauri()) return;
    try {
      await tauriInvoke('sync_laser_to_projector', { payload });
    } catch {
      // Ignorar si no hay ventana de proyector
    }
  },

  async identifyScreens() {
    if (!isTauri()) return 0;
    return tauriInvoke('identify_screens');
  },

  async getStageState() {
    if (!isTauri()) return null;
    try {
      return await tauriInvoke('get_stage_state');
    } catch {
      return null;
    }
  },

  async setStageFrozen(frozen, payload = null) {
    if (!isTauri()) return Boolean(frozen);
    return tauriInvoke('set_stage_frozen', {
      frozen: Boolean(frozen),
      payload: payload ?? undefined
    });
  },

  async scanPptxFolder(dirPath) {
    if (!isTauri()) {
      throw new Error('Escaneo de carpeta local solo disponible en aplicación de escritorio.');
    }
    return tauriInvoke('scan_pptx_folder', { dirPath });
  },

  async readPptxFileBase64(filePath) {
    if (!isTauri()) {
      throw new Error('Lectura de PPTX local solo disponible en aplicación de escritorio.');
    }
    return tauriInvoke('read_pptx_file_base64', { filePath });
  },

  async notifyProjectorReady() {
    if (!isTauri()) return;
    try {
      await tauriInvoke('notify_projector_ready');
    } catch {
      // Ignorar
    }
  },

  async listenNativeEvent(eventName, handler) {
    if (!isTauri()) return () => {};
    const listenFn = window.__TAURI__?.event?.listen;
    if (typeof listenFn !== 'function') return () => {};
    try {
      const unlisten = await listenFn(eventName, (ev) => handler(ev?.payload));
      return unlisten;
    } catch {
      return () => {};
    }
  },

  async pickBibleFile() {
    if (!isTauri()) return null;
    return tauriInvoke('pick_bible_file');
  },

  async pickUpdateInstaller() {
    if (!isTauri()) return null;
    return tauriInvoke('pick_update_installer');
  },

  async launchInstallerAndExit(filePath) {
    if (!isTauri()) {
      throw new Error('Instalación desde archivo solo disponible en la aplicación de escritorio.');
    }
    return tauriInvoke('launch_installer_and_exit', { path: filePath });
  },

  async checkOnlineUpdate() {
    if (!isTauri()) {
      return { unsupported: true, update: null };
    }
    const { check } = await import('@tauri-apps/plugin-updater');
    const update = await check();
    return { unsupported: false, update };
  },

  async relaunchApp() {
    if (!isTauri()) return;
    const { relaunch } = await import('@tauri-apps/plugin-process');
    await relaunch();
  },

  async readTextFile(pathOrUrl) {
    if (!isTauri()) {
      if (typeof pathOrUrl === 'string' && pathOrUrl.startsWith('./bibles/')) {
        const res = await fetch(pathOrUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status} al cargar ${pathOrUrl}`);
        return res.text();
      }
      throw new Error('Lectura de ruta local solo disponible en aplicación de escritorio.');
    }
    return tauriInvoke('read_text_file', { path: pathOrUrl });
  },

  async listBundledBibles() {
    if (!isTauri()) {
      if (typeof fetch !== 'function') return [];
      try {
        const res = await fetch('./bibles/manifest.json');
        if (!res.ok) return [];
        const entries = await res.json();
        if (!Array.isArray(entries)) return [];
        return entries
          .filter((e) => e && e.id && e.fileName)
          .map((e) => ({
            ...e,
            path: `./bibles/${e.fileName}`
          }));
      } catch {
        return [];
      }
    }
    const list = await tauriInvoke('list_bundled_bibles');
    return Array.isArray(list) ? list : [];
  }
};
