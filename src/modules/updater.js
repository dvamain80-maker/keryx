import { APP_VERSION } from '../config/constants.js';
import { showAppConfirm } from '../core/dialogs.js';
import { t } from '../core/i18n.js';
import { platform } from '../core/platform.js';
import { state } from '../core/state.js';
import { saveLocal } from '../core/storage.js';
import { showToast } from '../core/utils.js';

let pendingUpdate = null;
let isCheckingUpdate = false;
let isInstallingUpdate = false;

function setUpdateStatus(text, tone = 'neutral') {
  const el = document.getElementById('updateStatusMsg');
  if (!el) return;
  el.textContent = text;
  el.className = 'text-[11px] leading-relaxed ' + (
    tone === 'success'
      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
      : tone === 'error'
        ? 'text-alba-danger font-medium'
        : tone === 'accent'
          ? 'text-alba-accent font-semibold'
          : 'text-alba-ink-3'
  );
}

function setUpdateProgress(pct, visible) {
  const wrap = document.getElementById('updateProgressWrap');
  const bar = document.getElementById('updateProgressBar');
  const label = document.getElementById('updateProgressLabel');
  if (wrap) wrap.classList.toggle('hidden', !visible);
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (bar) bar.style.width = `${clamped}%`;
  if (label) label.textContent = `${clamped}%`;
}

function syncUpdaterButtons() {
  const checkBtn = document.getElementById('btnCheckUpdates');
  const dlBtn = document.getElementById('btnDownloadInstallUpdate');
  const fileBtn = document.getElementById('btnInstallUpdateFromFile');
  const autoChk = document.getElementById('cfgAutoCheckUpdates');

  if (checkBtn) {
    checkBtn.disabled = isCheckingUpdate || isInstallingUpdate;
    checkBtn.textContent = isCheckingUpdate ? t('about.checkingUpdates') : t('about.checkUpdates');
  }
  if (dlBtn) {
    dlBtn.classList.toggle('hidden', !pendingUpdate);
    dlBtn.disabled = isInstallingUpdate;
    dlBtn.textContent = isInstallingUpdate
      ? t('about.downloading')
      : pendingUpdate
        ? `${t('about.downloadAndInstall')} v${pendingUpdate.version}`
        : t('about.downloadAndInstall');
  }
  if (fileBtn) {
    fileBtn.disabled = isInstallingUpdate;
  }
  if (autoChk) {
    autoChk.checked = Boolean(state.autoCheckUpdates);
  }
}

export async function checkForUpdates({ silent = false } = {}) {
  if (isCheckingUpdate || isInstallingUpdate) return null;
  if (!platform.isDesktopNative()) {
    if (!silent) {
      setUpdateStatus(
        'La búsqueda automática de actualizaciones solo está disponible en la aplicación de escritorio (Windows).',
        'neutral'
      );
      showToast('Actualizaciones disponibles en la app de escritorio.', 'info');
    }
    return null;
  }

  isCheckingUpdate = true;
  pendingUpdate = null;
  setUpdateProgress(0, false);
  if (!silent) setUpdateStatus('Comprobando actualizaciones en GitHub Releases...');
  syncUpdaterButtons();

  try {
    const res = await platform.checkOnlineUpdate();
    if (res?.unsupported) {
      if (!silent) setUpdateStatus('Actualizador no disponible en este entorno.', 'neutral');
      return null;
    }
    if (res?.update) {
      pendingUpdate = res.update;
      const notes = res.update.body ? ` — ${String(res.update.body).slice(0, 140)}` : '';
      setUpdateStatus(
        `Nueva versión disponible: v${res.update.version} (actual: v${APP_VERSION})${notes}`,
        'accent'
      );
      showToast(`Nueva versión v${res.update.version} disponible`, 'success');
      return res.update;
    }
    if (!silent) {
      setUpdateStatus(`Tienes la versión más reciente (v${APP_VERSION}).`, 'success');
    }
    return null;
  } catch (err) {
    if (!silent) {
      const raw = err?.message || String(err);
      const isNetwork = /network|connect|dns|fetch|timeout|offline|error sending request/i.test(raw);
      setUpdateStatus(
        isNetwork
          ? 'Sin conexión o servidor de actualizaciones no accesible. También puedes instalar una actualización desde un archivo .exe.'
          : `No se pudo comprobar actualizaciones: ${raw}`,
        'error'
      );
    }
    return null;
  } finally {
    isCheckingUpdate = false;
    syncUpdaterButtons();
  }
}

export async function downloadAndInstallPendingUpdate() {
  if (!pendingUpdate || isInstallingUpdate) return false;
  const targetVer = pendingUpdate.version;
  const ok = await showAppConfirm({
    title: `Instalar Keryx v${targetVer}`,
    message: `Se descargará la actualización verificada (v${targetVer}), se cerrará Keryx para instalarla y se volverá a abrir automáticamente. Tus Biblias, ajustes y bosquejos se conservan.`,
    confirmLabel: 'Descargar e instalar'
  });
  if (!ok) return false;

  isInstallingUpdate = true;
  setUpdateProgress(0, true);
  setUpdateStatus(`Descargando v${targetVer}...`, 'accent');
  syncUpdaterButtons();

  try {
    let downloaded = 0;
    let total = 0;
    await pendingUpdate.downloadAndInstall((event) => {
      if (event.event === 'Started') {
        total = Number(event.data?.contentLength) || 0;
        downloaded = 0;
        setUpdateProgress(2, true);
      } else if (event.event === 'Progress') {
        downloaded += Number(event.data?.chunkLength) || 0;
        if (total > 0) {
          setUpdateProgress((downloaded / total) * 100, true);
        }
      } else if (event.event === 'Finished') {
        setUpdateProgress(100, true);
        setUpdateStatus('Instalación completada. Reiniciando Keryx...', 'success');
      }
    });
    await platform.relaunchApp();
    return true;
  } catch (err) {
    setUpdateProgress(0, false);
    setUpdateStatus(`Error al descargar o instalar: ${err?.message || err}`, 'error');
    showToast('No se pudo completar la actualización', 'error');
    return false;
  } finally {
    isInstallingUpdate = false;
    syncUpdaterButtons();
  }
}

export async function installUpdateFromLocalFile() {
  if (isInstallingUpdate) return false;
  if (!platform.isDesktopNative()) {
    setUpdateStatus(
      'Instalar desde archivo (.exe) solo está disponible en la aplicación de escritorio (Windows).',
      'neutral'
    );
    showToast('Solo disponible en la aplicación de escritorio.', 'warning');
    return false;
  }

  try {
    const filePath = await platform.pickUpdateInstaller();
    if (!filePath) return false;

    const fileName = filePath.split(/[\\/]/).pop() || filePath;
    const ok = await showAppConfirm({
      title: 'Instalar actualización desde archivo',
      message: `¿Ejecutar "${fileName}" ahora? Keryx se cerrará para completar la instalación. Tus preferencias, bosquejos y Biblias se conservan.`,
      confirmLabel: 'Ejecutar instalador'
    });
    if (!ok) return false;

    setUpdateStatus(`Iniciando ${fileName}...`, 'accent');
    await platform.launchInstallerAndExit(filePath);
    return true;
  } catch (err) {
    setUpdateStatus(`No se pudo iniciar el instalador: ${err?.message || err}`, 'error');
    showToast(`Error: ${err?.message || err}`, 'error');
    return false;
  }
}

export function bindUpdaterEvents() {
  syncUpdaterButtons();
  document.getElementById('btnCheckUpdates')?.addEventListener('click', () => checkForUpdates({ silent: false }));
  document.getElementById('btnDownloadInstallUpdate')?.addEventListener('click', downloadAndInstallPendingUpdate);
  document.getElementById('btnInstallUpdateFromFile')?.addEventListener('click', installUpdateFromLocalFile);
  document.getElementById('cfgAutoCheckUpdates')?.addEventListener('change', (e) => {
    state.autoCheckUpdates = Boolean(e.target.checked);
    saveLocal(state);
  });
}

export function maybeAutoCheckUpdatesOnBoot() {
  if (!state.autoCheckUpdates || !platform.isDesktopNative()) return;
  setTimeout(() => {
    checkForUpdates({ silent: true }).catch(() => {});
  }, 4500);
}
