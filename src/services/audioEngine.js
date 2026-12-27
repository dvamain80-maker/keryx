import { state } from '../core/state.js';
import { idbDelete, idbGet, idbPut, saveLocal } from '../core/storage.js';
import { showToast } from '../core/utils.js';

export const praiseAudio = new Audio();
let activeObjectUrlId = null;
let activeObjectUrl = null;
let praiseFadeTimer = null;
let onRenderPraiseCallback = null;
let onProgressCallback = null;
let isImportingAudio = false;

const AUDIO_INPUT_IDS = ['praiseFileInput', 'praiseAudioFolderInput', 'cfgPraiseFiles', 'cfgPraiseFolder'];

function revokeActiveUrl() {
  if (activeObjectUrl) {
    try {
      URL.revokeObjectURL(activeObjectUrl);
    } catch {
      // Ignorar
    }
    activeObjectUrl = null;
    activeObjectUrlId = null;
  }
}

function setAudioImportInputsDisabled(disabled) {
  AUDIO_INPUT_IDS.forEach((id) => {
    const inp = document.getElementById(id);
    if (!inp) return;
    inp.disabled = disabled;
    const lbl = inp.closest('label');
    if (lbl) {
      lbl.classList.toggle('opacity-50', disabled);
      lbl.classList.toggle('pointer-events-none', disabled);
    }
  });
}

export function setAudioEngineCallbacks({ onRender, onProgress } = {}) {
  onRenderPraiseCallback = onRender;
  onProgressCallback = onProgress;
}

function triggerRender() {
  if (onRenderPraiseCallback) onRenderPraiseCallback();
}

export function probeDuration(file) {
  return new Promise((resolve) => {
    const a = new Audio();
    const u = URL.createObjectURL(file);
    let settled = false;
    let timer = null;
    const done = (d) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      URL.revokeObjectURL(u);
      resolve(d);
    };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(isFinite(a.duration) ? a.duration : 0);
    a.onerror = () => done(0);
    a.src = u;
    timer = setTimeout(() => done(0), 4000);
  });
}

export async function addAudioFiles(fileList) {
  if (isImportingAudio) {
    showToast('Ya hay una importación de audio en curso...', 'warning');
    return;
  }
  const files = Array.from(fileList || []).filter(
    (f) => (f.type || '').startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac|opus|wma)$/i.test(f.name)
  );
  if (!files.length) {
    showToast('Selecciona archivos de audio válidos', 'warning');
    return;
  }

  isImportingAudio = true;
  setAudioImportInputsDisabled(true);
  const progWrap = document.getElementById('audioImportProgressWrap');
  const progText = document.getElementById('audioImportProgressText');
  const progBar = document.getElementById('audioImportProgressBar');
  if (progWrap) progWrap.classList.remove('hidden');

  let added = 0;
  let storageErrors = 0;
  try {
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      if (progText) progText.textContent = `Cargando audio ${i + 1} de ${files.length}: ${f.name}`;
      if (progBar) progBar.style.width = `${Math.round(((i + 1) / files.length) * 100)}%`;

      const rel = String(f.webkitRelativePath || '').replace(/\\/g, '/');
      const relParts = rel.split('/').filter(Boolean);
      if (relParts.length > 1) relParts.pop();
      const folderPath = relParts.length > 0 && rel.includes('/') ? relParts.join('/') : '';

      const dup = state.praise.tracks.find((t) => t.file === f.name && t.size === f.size);
      if (dup) {
        if (folderPath && !dup.folderPath) dup.folderPath = folderPath;
        continue;
      }
      const id = 'tr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
      try {
        await idbPut('audioTracks', id, f);
      } catch {
        storageErrors++;
      }
      const duration = await probeDuration(f);
      state.praise.tracks.push({
        id,
        name: f.name.replace(/\.[^.]+$/, ''),
        file: f.name,
        size: f.size,
        duration,
        folderPath,
        collections: []
      });
      added++;
    }
    saveLocal(state);
    triggerRender();
    if (storageErrors > 0) {
      showToast(`No se pudieron guardar ${storageErrors} archivo(s) de audio en almacenamiento local.`, 'warning');
    }
    showToast(
      added ? `${added} alabanza(s) agregada(s)` : 'Esos archivos ya están en la biblioteca',
      added ? 'success' : 'default'
    );
  } catch (err) {
    showToast('Error al agregar audios: ' + (err?.message || err), 'error');
  } finally {
    isImportingAudio = false;
    setAudioImportInputsDisabled(false);
    if (progWrap) progWrap.classList.add('hidden');
  }
}

export async function getTrackUrl(id) {
  if (activeObjectUrlId === id && activeObjectUrl) return activeObjectUrl;
  let blob = null;
  try {
    blob = await idbGet('audioTracks', id);
  } catch {
    blob = null;
  }
  if (!blob) return null;
  revokeActiveUrl();
  activeObjectUrl = URL.createObjectURL(blob);
  activeObjectUrlId = id;
  return activeObjectUrl;
}

export function getSortedTracks() {
  const list = state.praise.tracks.slice();
  if (state.praise.sort === 'name') {
    list.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }
  return list;
}

function fadeVolume(target, sec, done) {
  clearInterval(praiseFadeTimer);
  praiseFadeTimer = null;
  if (!sec) {
    praiseAudio.volume = target;
    if (done) done();
    return;
  }
  const start = praiseAudio.volume;
  const steps = Math.max(1, Math.round(sec * 20));
  let i = 0;
  praiseFadeTimer = setInterval(() => {
    i++;
    praiseAudio.volume = Math.max(0, Math.min(1, start + (target - start) * (i / steps)));
    if (i >= steps) {
      clearInterval(praiseFadeTimer);
      praiseFadeTimer = null;
      if (done) done();
    }
  }, 50);
}

export async function playTrack(id, opts = {}) {
  const p = state.praise;
  const t = p.tracks.find((x) => x.id === id);
  if (!t) return;
  const url = await getTrackUrl(id);
  if (!url) {
    showToast('Archivo no disponible. Vuelve a agregarlo a la biblioteca.', 'warning');
    return;
  }
  if (p.currentId && p.currentId !== id && !opts.fromPrev) {
    p.hist.push(p.currentId);
  }
  p.currentId = id;
  clearInterval(praiseFadeTimer);
  praiseFadeTimer = null;
  praiseAudio.src = url;
  praiseAudio.volume = p.fadeSec > 0 ? 0 : p.volume;
  try {
    await praiseAudio.play();
  } catch {
    showToast('No se pudo reproducir este archivo', 'error');
    return;
  }
  fadeVolume(p.volume, p.fadeSec);
  triggerRender();
}

export function pickNextId(auto) {
  const p = state.praise;
  if (p.queueNext.length) return p.queueNext.shift();
  const list = getSortedTracks();
  if (!list.length) return null;
  if (p.shuffle) {
    const pool = list.filter((t) => t.id !== p.currentId);
    return (pool.length ? pool[Math.floor(Math.random() * pool.length)] : list[0]).id;
  }
  const i = list.findIndex((t) => t.id === p.currentId);
  if (i < 0) return list[0].id;
  if (i + 1 < list.length) return list[i + 1].id;
  return p.repeat === 'all' || !auto ? list[0].id : null;
}

export function togglePraisePlay() {
  const p = state.praise;
  if (!p.currentId) {
    const id = pickNextId(false);
    if (id) playTrack(id);
    else showToast('Agrega alabanzas a la biblioteca', 'warning');
    return;
  }
  if (praiseAudio.paused) {
    praiseAudio.volume = p.fadeSec > 0 ? 0 : p.volume;
    praiseAudio
      .play()
      .then(() => fadeVolume(p.volume, p.fadeSec))
      .catch(() => {
        showToast('No se pudo reanudar este audio', 'error');
      });
  } else {
    fadeVolume(0, p.fadeSec, () => {
      praiseAudio.pause();
      praiseAudio.volume = p.volume;
    });
  }
}

export function prevPraise() {
  const p = state.praise;
  if (praiseAudio.currentTime > 3 || !p.hist.length) {
    praiseAudio.currentTime = 0;
    return;
  }
  playTrack(p.hist.pop(), { fromPrev: true });
}

export function nextPraise() {
  const id = pickNextId(false);
  if (id) playTrack(id);
}

export function stopPraise() {
  const p = state.praise;
  fadeVolume(0, p.fadeSec, () => {
    praiseAudio.pause();
    praiseAudio.currentTime = 0;
    praiseAudio.volume = p.volume;
    triggerRender();
    if (onProgressCallback) onProgressCallback();
  });
}

export function onPraiseEnded() {
  const p = state.praise;
  if (p.repeat === 'one') {
    praiseAudio.currentTime = 0;
    praiseAudio.play().catch(() => {
      showToast('No se pudo repetir este archivo de audio', 'error');
    });
    return;
  }
  if (!p.autoNext && !p.queueNext.length) {
    triggerRender();
    return;
  }
  const id = pickNextId(true);
  if (id) playTrack(id);
  else triggerRender();
}

export function removeTrack(id) {
  const p = state.praise;
  if (p.currentId === id) {
    clearInterval(praiseFadeTimer);
    praiseFadeTimer = null;
    praiseAudio.pause();
    praiseAudio.removeAttribute('src');
    praiseAudio.load();
    p.currentId = null;
  }
  if (activeObjectUrlId === id) {
    revokeActiveUrl();
  }
  idbDelete('audioTracks', id).catch(() => {});
  p.tracks = p.tracks.filter((t) => t.id !== id);
  p.queueNext = p.queueNext.filter((x) => x !== id);
  p.hist = p.hist.filter((x) => x !== id);
  saveLocal(state);
  triggerRender();
  if (onProgressCallback) onProgressCallback();
}

export function setPraiseVolume(v) {
  state.praise.volume = Math.max(0, Math.min(1, v));
  if (!praiseFadeTimer || !state.praise.fadeSec) {
    praiseAudio.volume = state.praise.volume;
  }
  saveLocal(state);
}
