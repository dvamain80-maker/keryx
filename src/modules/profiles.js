import { EXTRA_FULL_STAGE_KEYS, VISUAL_STAGE_KEYS } from '../config/constants.js';
import { showAppPrompt } from '../core/dialogs.js';
import { state } from '../core/state.js';
import { idbDelete, idbGet, idbPut, saveLocal } from '../core/storage.js';
import { closeAnimatedEl, downloadJson, escapeHtml, openAnimatedEl, showToast } from '../core/utils.js';
import { renderStage, syncStageControlsUI } from './stage.js';

let isSavingProfile = false;
let isApplyingProfile = false;
let isExportingProfiles = false;
let isImportingProfiles = false;
let profileError = '';

function setSaveProfileModalBusy(busy) {
  const saveBtn = document.getElementById('btnSaveProfileConfirm');
  const cancelBtn = document.getElementById('btnCancelProfileModal');
  if (saveBtn) {
    saveBtn.disabled = busy;
    saveBtn.textContent = busy ? 'Guardando...' : 'Guardar perfil';
    saveBtn.classList.toggle('opacity-60', busy);
    saveBtn.classList.toggle('cursor-not-allowed', busy);
  }
  if (cancelBtn) {
    cancelBtn.disabled = busy;
  }
}

function cloneVal(v) {
  if (typeof structuredClone === 'function') {
    try { return structuredClone(v); } catch {}
  }
  return v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
}

function pickKeys(src, keys) {
  const out = {};
  keys.forEach((k) => {
    if (k in src) out[k] = cloneVal(src[k]);
  });
  return out;
}

export async function loadActiveProfileAssetIfNeeded() {
  if (!state.activeProfileId || state.stage.bgMode !== 'image' || state.stage.bgImageDataUrl) return;
  const prof = state.projectionProfiles.find((p) => p.id === state.activeProfileId);
  if (!prof || !prof.bgImageAssetId) return;
  try {
    const dataUrl = await idbGet('profileAssets', prof.bgImageAssetId);
    if (typeof dataUrl === 'string') {
      state.stage.bgImageDataUrl = dataUrl;
    }
  } catch {
    // Ignorar error de lectura
  }
}

export async function createOrUpdateProfile({ name, scope = 'visual', isDefault = false, overwriteId = null }) {
  const keys = scope === 'full' ? [...VISUAL_STAGE_KEYS, ...EXTRA_FULL_STAGE_KEYS] : [...VISUAL_STAGE_KEYS];
  const config = pickKeys(state.stage, keys);

  const id = overwriteId || 'prof-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5);
  let bgImageAssetId = null;

  if (state.stage.bgMode === 'image' && state.stage.bgImageDataUrl) {
    bgImageAssetId = `prof-bg-${id}`;
    try {
      await idbPut('profileAssets', bgImageAssetId, state.stage.bgImageDataUrl);
    } catch {
      bgImageAssetId = null;
      showToast('No se pudo guardar la imagen de fondo del perfil en almacenamiento local.', 'warning');
    }
  }

  if (isDefault) {
    state.projectionProfiles.forEach((p) => {
      p.isDefault = false;
    });
  }

  const existingIdx = state.projectionProfiles.findIndex((p) => p.id === id);
  const record = {
    id,
    name: (name || '').trim() || 'Perfil sin nombre',
    scope,
    isDefault: Boolean(isDefault),
    bgImageAssetId,
    config,
    updatedAt: Date.now()
  };

  if (existingIdx >= 0) {
    const prevAsset = state.projectionProfiles[existingIdx].bgImageAssetId;
    if (prevAsset && !bgImageAssetId) {
      idbDelete('profileAssets', prevAsset).catch(() => {});
    }
    state.projectionProfiles[existingIdx] = record;
  } else {
    state.projectionProfiles.push(record);
  }

  profileError = '';
  state.activeProfileId = id;
  saveLocal(state);
  renderProfilesUI();
  return record;
}

export async function applyProjectionProfile(profileId) {
  if (isApplyingProfile) return false;
  const prof = state.projectionProfiles.find((p) => p.id === profileId);
  if (!prof) return false;

  isApplyingProfile = true;
  try {
    const allowedKeys =
      prof.scope === 'full' ? [...VISUAL_STAGE_KEYS, ...EXTRA_FULL_STAGE_KEYS] : VISUAL_STAGE_KEYS;

    allowedKeys.forEach((k) => {
      if (k in prof.config) {
        state.stage[k] = cloneVal(prof.config[k]);
      }
    });

    if (prof.config.bgMode === 'image' && prof.bgImageAssetId) {
      try {
        const dataUrl = await idbGet('profileAssets', prof.bgImageAssetId);
        if (typeof dataUrl === 'string') {
          state.stage.bgImageDataUrl = dataUrl;
        } else {
          showToast('La imagen de fondo de este perfil ya no está disponible localmente.', 'warning');
        }
      } catch {
        showToast('No se pudo cargar la imagen de fondo del perfil.', 'warning');
      }
    } else if (prof.config.bgMode !== 'image') {
      state.stage.bgImageDataUrl = '';
    }

    state.activeProfileId = prof.id;
    syncStageControlsUI();
    saveLocal(state);
    renderStage();
    renderProfilesUI();
    showToast(`Perfil aplicado: ${prof.name}`, 'success');
    return true;
  } finally {
    isApplyingProfile = false;
  }
}

export function deleteProjectionProfile(profileId) {
  const prof = state.projectionProfiles.find((p) => p.id === profileId);
  if (prof?.bgImageAssetId) {
    idbDelete('profileAssets', prof.bgImageAssetId).catch(() => {});
  }
  state.projectionProfiles = state.projectionProfiles.filter((p) => p.id !== profileId);
  if (state.activeProfileId === profileId) {
    state.activeProfileId = null;
  }
  saveLocal(state);
  renderProfilesUI();
  showToast('Perfil eliminado');
}

export function setDefaultProjectionProfile(profileId) {
  state.projectionProfiles.forEach((p) => {
    p.isDefault = p.id === profileId;
  });
  saveLocal(state);
  renderProfilesUI();
  showToast('Perfil marcado como predeterminado', 'success');
}

export async function applyDefaultProfileOnBoot() {
  const def = state.projectionProfiles.find((p) => p.isDefault);
  if (!def) {
    await loadActiveProfileAssetIfNeeded();
    return;
  }
  const allowedKeys =
    def.scope === 'full' ? [...VISUAL_STAGE_KEYS, ...EXTRA_FULL_STAGE_KEYS] : VISUAL_STAGE_KEYS;
  allowedKeys.forEach((k) => {
    if (k in def.config) state.stage[k] = cloneVal(def.config[k]);
  });
  if (def.config.bgMode === 'image' && def.bgImageAssetId) {
    try {
      const dataUrl = await idbGet('profileAssets', def.bgImageAssetId);
      if (typeof dataUrl === 'string') state.stage.bgImageDataUrl = dataUrl;
    } catch {
      // Ignorar
    }
  }
  state.activeProfileId = def.id;
}

export function renderProfilesUI() {
  const select = document.getElementById('stageProfileSelect');
  const btnUpdate = document.getElementById('btnUpdateCurrentProfile');

  if (select) {
    const opts = ['<option value="">— Perfil de proyección —</option>'];
    state.projectionProfiles.forEach((p) => {
      const tag = p.scope === 'full' ? 'Completo' : 'Visual';
      const star = p.isDefault ? ' ★' : '';
      opts.push(
        `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${tag})${star}</option>`
      );
    });
    select.innerHTML = opts.join('');
    select.value = state.activeProfileId && state.projectionProfiles.some((p) => p.id === state.activeProfileId)
      ? state.activeProfileId
      : '';
  }

  if (btnUpdate) {
    const hasActive = Boolean(
      state.activeProfileId && state.projectionProfiles.some((p) => p.id === state.activeProfileId)
    );
    btnUpdate.disabled = !hasActive || isSavingProfile;
    btnUpdate.textContent = isSavingProfile && hasActive ? 'Guardando...' : 'Actualizar';
    btnUpdate.classList.toggle('opacity-40', !hasActive || isSavingProfile);
    btnUpdate.classList.toggle('cursor-not-allowed', !hasActive || isSavingProfile);
  }

  const listEl = document.getElementById('cfgProfilesList');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (profileError) {
    const errBanner = document.createElement('div');
    errBanner.className =
      'p-2.5 rounded-xl border border-red-300 dark:border-red-800 bg-red-50/90 dark:bg-red-950/50 text-xs text-red-800 dark:text-red-200 break-words';
    errBanner.textContent = profileError;
    listEl.appendChild(errBanner);
  }

  if (state.projectionProfiles.length === 0) {
    const emptyMsg = document.createElement('p');
    emptyMsg.className = 'text-xs text-alba-ink-3 text-center py-4';
    emptyMsg.textContent = 'Aún no has guardado perfiles de proyección. Crea uno desde "Guardar actual".';
    listEl.appendChild(emptyMsg);
    return;
  }

  state.projectionProfiles.forEach((p) => {
    const isActive = p.id === state.activeProfileId;
    const row = document.createElement('div');
    row.className = `p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${
      isActive
        ? 'bg-alba-accent-soft border-alba-accent'
        : 'bg-alba-elevated border-alba-border'
    }`;

    const scopeLabel = p.scope === 'full' ? 'Configuración completa' : 'Solo aspecto visual';
    const aspect = p.config?.aspectRatio || '16:9';

    row.innerHTML = `
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5">
          <p class="text-xs font-bold text-alba-ink truncate">${escapeHtml(p.name)}</p>
          ${p.isDefault ? '<span class="px-1.5 py-0.5 rounded bg-alba-accent text-alba-accent-ink text-[9px] font-bold">PREDETERMINADO</span>' : ''}
          ${isActive ? '<span class="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[9px] font-bold">ACTIVO</span>' : ''}
        </div>
        <p class="text-[11px] text-alba-ink-3">${scopeLabel} • ${escapeHtml(aspect)}</p>
      </div>
      <div class="flex flex-wrap items-center gap-1.5 shrink-0">
        <button type="button" data-p-act="apply" class="px-2.5 py-1 rounded-lg bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[11px] font-semibold">Aplicar</button>
        <button type="button" data-p-act="update" class="px-2 py-1 rounded-lg bg-alba-inset hover:bg-alba-hover text-[11px] font-medium">Sobrescribir</button>
        <button type="button" data-p-act="rename" class="px-2 py-1 rounded-lg bg-alba-inset hover:bg-alba-hover text-[11px] font-medium">Renombrar</button>
        ${!p.isDefault ? '<button type="button" data-p-act="def" class="px-2 py-1 rounded-lg bg-alba-inset hover:bg-alba-hover text-[11px] font-medium">Predeterminar</button>' : ''}
        <button type="button" data-p-act="del" class="px-2 py-1 rounded-lg bg-alba-danger-soft text-alba-danger text-[11px] font-semibold hover:bg-red-200">Eliminar</button>
      </div>
    `;

    row.querySelector('[data-p-act="apply"]').addEventListener('click', () => applyProjectionProfile(p.id));
    row.querySelector('[data-p-act="update"]').addEventListener('click', async (e) => {
      if (isSavingProfile) return;
      const btn = e.currentTarget;
      isSavingProfile = true;
      btn.disabled = true;
      btn.textContent = 'Guardando...';
      try {
        await createOrUpdateProfile({
          name: p.name,
          scope: p.scope,
          isDefault: p.isDefault,
          overwriteId: p.id
        });
        showToast(`Perfil "${p.name}" actualizado`, 'success');
      } catch (err) {
        profileError = 'No se pudo actualizar el perfil: ' + (err?.message || err);
        renderProfilesUI();
        showToast(profileError, 'error');
      } finally {
        isSavingProfile = false;
        renderProfilesUI();
      }
    });
    row.querySelector('[data-p-act="rename"]').addEventListener('click', async () => {
      const nextName = await showAppPrompt({
        title: 'Renombrar perfil',
        message: 'Escribe el nuevo nombre para este perfil de proyección:',
        defaultValue: p.name,
        confirmText: 'Guardar'
      });
      if (!nextName || !nextName.trim()) return;
      p.name = nextName.trim();
      saveLocal(state);
      renderProfilesUI();
    });
    const defBtn = row.querySelector('[data-p-act="def"]');
    if (defBtn) defBtn.addEventListener('click', () => setDefaultProjectionProfile(p.id));
    row.querySelector('[data-p-act="del"]').addEventListener('click', () => deleteProjectionProfile(p.id));

    listEl.appendChild(row);
  });
}

export function openSaveProfileModal() {
  const modal = document.getElementById('saveProfileModal');
  if (!modal) return;
  document.getElementById('profileNameInput').value = '';
  document.querySelector('input[name="profileScope"][value="visual"]').checked = true;
  document.getElementById('profileDefaultCheckbox').checked = false;
  openAnimatedEl(modal);
  document.getElementById('profileNameInput').focus();
}

export function closeSaveProfileModal() {
  const modal = document.getElementById('saveProfileModal');
  if (modal) closeAnimatedEl(modal);
}

export async function exportProfilesJson() {
  if (isExportingProfiles) return;
  if (state.projectionProfiles.length === 0) {
    showToast('No hay perfiles guardados para exportar', 'warning');
    return;
  }
  isExportingProfiles = true;
  try {
    const exported = [];
    for (const p of state.projectionProfiles) {
      let inlineBgDataUrl = null;
      if (p.bgImageAssetId) {
        try {
          inlineBgDataUrl = await idbGet('profileAssets', p.bgImageAssetId);
        } catch {
          inlineBgDataUrl = null;
        }
      }
      exported.push({ ...p, inlineBgDataUrl });
    }
    downloadJson('perfiles_proyeccion_alba.json', { version: 6, profiles: exported });
    showToast('Perfiles exportados', 'success');
  } catch (err) {
    showToast('Error al exportar perfiles: ' + (err?.message || err), 'error');
  } finally {
    isExportingProfiles = false;
  }
}

export function importProfilesJson(file) {
  if (!file || isImportingProfiles) return;
  isImportingProfiles = true;
  const reader = new FileReader();
  reader.onerror = () => {
    isImportingProfiles = false;
    profileError = 'No se pudo leer el archivo de perfiles seleccionado.';
    renderProfilesUI();
    showToast(profileError, 'error');
  };
  reader.onload = async (e) => {
    try {
      const parsed = JSON.parse(e.target.result);
      const list = Array.isArray(parsed.profiles) ? parsed.profiles : Array.isArray(parsed) ? parsed : [];
      if (!list.length) throw new Error('Archivo sin perfiles válidos.');
      let imported = 0;
      for (const raw of list) {
        if (!raw || !raw.config) continue;
        const newId = 'prof-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6);
        let bgImageAssetId = null;
        if (raw.inlineBgDataUrl && typeof raw.inlineBgDataUrl === 'string') {
          bgImageAssetId = `prof-bg-${newId}`;
          await idbPut('profileAssets', bgImageAssetId, raw.inlineBgDataUrl).catch(() => {});
        }
        state.projectionProfiles.push({
          id: newId,
          name: String(raw.name || 'Perfil importado'),
          scope: raw.scope === 'full' ? 'full' : 'visual',
          isDefault: false,
          bgImageAssetId,
          config: raw.config,
          updatedAt: Date.now()
        });
        imported++;
      }
      profileError = '';
      saveLocal(state);
      renderProfilesUI();
      showToast(`${imported} perfil(es) importado(s)`, 'success');
    } catch (err) {
      profileError = 'Error al importar perfiles: ' + (err?.message || err);
      renderProfilesUI();
      showToast(profileError, 'error');
    } finally {
      isImportingProfiles = false;
    }
  };
  reader.readAsText(file);
}

export function bindProfileEvents() {
  document.getElementById('stageProfileSelect')?.addEventListener('change', (e) => {
    const id = e.target.value;
    if (id) applyProjectionProfile(id);
  });

  document.getElementById('btnOpenSaveProfile')?.addEventListener('click', openSaveProfileModal);
  document.getElementById('btnCfgNewProfile')?.addEventListener('click', openSaveProfileModal);

  document.getElementById('btnUpdateCurrentProfile')?.addEventListener('click', async () => {
    if (isSavingProfile) return;
    const active = state.projectionProfiles.find((p) => p.id === state.activeProfileId);
    if (!active) return;
    isSavingProfile = true;
    renderProfilesUI();
    try {
      await createOrUpdateProfile({
        name: active.name,
        scope: active.scope,
        isDefault: active.isDefault,
        overwriteId: active.id
      });
      showToast(`Perfil "${active.name}" actualizado`, 'success');
    } catch (err) {
      showToast('Error al actualizar perfil: ' + (err?.message || err), 'error');
    } finally {
      isSavingProfile = false;
      renderProfilesUI();
    }
  });

  document.getElementById('btnCloseProfileModal')?.addEventListener('click', closeSaveProfileModal);
  document.getElementById('btnCancelProfileModal')?.addEventListener('click', closeSaveProfileModal);

  const submitSaveProfile = async () => {
    if (isSavingProfile) return;
    const name = document.getElementById('profileNameInput').value.trim();
    if (!name) {
      showToast('Escribe un nombre para el perfil', 'warning');
      return;
    }
    const scopeEl = document.querySelector('input[name="profileScope"]:checked');
    const scope = scopeEl ? scopeEl.value : 'visual';
    const isDefault = document.getElementById('profileDefaultCheckbox').checked;

    isSavingProfile = true;
    setSaveProfileModalBusy(true);
    try {
      await createOrUpdateProfile({ name, scope, isDefault });
      closeSaveProfileModal();
      showToast(`Perfil "${name}" guardado`, 'success');
    } catch (err) {
      profileError = 'No se pudo guardar el perfil: ' + (err?.message || err);
      renderProfilesUI();
      showToast(profileError, 'error');
    } finally {
      isSavingProfile = false;
      setSaveProfileModalBusy(false);
    }
  };

  document.getElementById('btnSaveProfileConfirm')?.addEventListener('click', submitSaveProfile);
  document.getElementById('profileNameInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitSaveProfile();
    }
  });

  document.getElementById('btnExportProfiles')?.addEventListener('click', exportProfilesJson);
  document.getElementById('importProfilesInput')?.addEventListener('change', (e) => {
    if (e.target.files?.[0]) {
      importProfilesJson(e.target.files[0]);
      e.target.value = '';
    }
  });
}
