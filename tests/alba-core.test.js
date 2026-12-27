import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

import { APP_VERSION, STORAGE_KEY } from '../src/config/constants.js';
import { escapeHtml, isDialogOpen, openDialogModal, closeDialogModal } from '../src/core/utils.js';
import { defaultStageConfig, state } from '../src/core/state.js';
import { flushSaveLocal, loadLocal } from '../src/core/storage.js';
import { createOrUpdateProfile, applyProjectionProfile } from '../src/modules/profiles.js';
import { renderStage, syncStageControlsUI } from '../src/modules/stage.js';
import { openSettingsModal, switchSettingsTab } from '../src/modules/settings.js';
import { addSlideToPlaylist, selectPlaylistSlide, renderPlaylist } from '../src/modules/sermon.js';
import { resetTimerFromMinutes } from '../src/modules/timer.js';

const rootDir = path.resolve(import.meta.dirname, '..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

describe('Alba v1.0.0 — Regresiones de auditoría y rediseño', () => {
  beforeEach(() => {
    localStorage.clear();
    document.open();
    document.write(indexHtml);
    document.close();
    state.stage = defaultStageConfig();
    state.projectionProfiles = [];
    state.activeProfileId = null;
    state.playlist = [];
    state.activePlaylistIndex = -1;
    state.liveSlide = null;
  });

  it('escapeHtml escapa comillas simples y caracteres HTML peligrosos', () => {
    expect(escapeHtml(`<img src='x' onerror="alert(1)">&`)).toBe(
      '&lt;img src=&#39;x&#39; onerror=&quot;alert(1)&quot;&gt;&amp;'
    );
  });

  it('forceMaxFontSize muestra el tamaño máximo sin sobrescribir fontSizePx del usuario', () => {
    state.liveSlide = {
      type: 'verse',
      reference: 'Salmos 23:1',
      text: 'El Señor es mi pastor; nada me faltará.'
    };
    state.stage.fontSizePx = 42;
    state.stage.forceMaxFontSize = true;
    syncStageControlsUI();
    renderStage();

    expect(state.stage.fontSizePx).toBe(42);
    expect(state.fitPx).toBeGreaterThan(42);
    expect(document.getElementById('fontSizeSlider').disabled).toBe(true);

    state.stage.forceMaxFontSize = false;
    syncStageControlsUI();
    renderStage();
    expect(state.fitPx).toBe(42);
    expect(document.getElementById('fontSizeSlider').value).toBe('42');
    expect(document.getElementById('fontSizeSlider').disabled).toBe(false);
  });

  it('perfiles clonan profundamente la configuración para evitar mutaciones cruzadas', async () => {
    state.stage.corners.header.text = 'Iglesia Norte';
    const prof = await createOrUpdateProfile({ name: 'Domingo', scope: 'full' });

    state.stage.corners.header.text = 'Texto Modificado';
    expect(prof.config.corners.header.text).toBe('Iglesia Norte');

    await applyProjectionProfile(prof.id);
    expect(state.stage.corners.header.text).toBe('Iglesia Norte');
  });

  it('persiste filtros de organización de Alabanzas y pestaña activa de Proyección', () => {
    state.activeStageTab = 'bg';
    state.praise.pptxViewFilter = 'collections';
    state.praise.activePptxCollectionId = 'col-123';
    state.praise.audioViewFilter = 'folders';
    state.praise.activeAudioFolder = 'Domingo';
    flushSaveLocal(state);

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    expect(saved.activeStageTab).toBe('bg');
    expect(saved.praise.pptxViewFilter).toBe('collections');
    expect(saved.praise.activePptxCollectionId).toBe('col-123');
    expect(saved.praise.audioViewFilter).toBe('folders');
    expect(saved.praise.activeAudioFolder).toBe('Domingo');

    state.activeStageTab = 'typo';
    state.praise.pptxViewFilter = 'all';
    loadLocal(state);
    expect(state.activeStageTab).toBe('bg');
    expect(state.praise.pptxViewFilter).toBe('collections');
  });

  it('usa <dialog> nativos en modales y sidebar en Configuración', () => {
    expect(APP_VERSION).toBe('1.0.1');
    const settingsDialog = document.getElementById('settingsModal');
    expect(settingsDialog.tagName).toBe('DIALOG');

    openSettingsModal('bibles');
    expect(isDialogOpen(settingsDialog)).toBe(true);
    expect(document.getElementById('settingsPane-bibles').classList.contains('hidden')).toBe(false);

    switchSettingsTab('about');
    expect(document.getElementById('settingsPane-about').classList.contains('hidden')).toBe(false);

    closeDialogModal(settingsDialog);
    expect(isDialogOpen(settingsDialog)).toBe(false);

    const customDlg = document.getElementById('customSlideModal');
    openDialogModal(customDlg);
    expect(isDialogOpen(customDlg)).toBe(true);
    closeDialogModal(customDlg);
    expect(isDialogOpen(customDlg)).toBe(false);
  });

  it('ajusta correctamente activePlaylistIndex al eliminar diapositivas en Estudio', () => {
    addSlideToPlaylist({ type: 'custom', reference: '1', text: 'Uno' }, { silent: true });
    addSlideToPlaylist({ type: 'custom', reference: '2', text: 'Dos' }, { silent: true });
    addSlideToPlaylist({ type: 'custom', reference: '3', text: 'Tres' }, { silent: true });
    selectPlaylistSlide(2);
    expect(state.activePlaylistIndex).toBe(2);

    renderPlaylist();
    const firstDel = document.querySelector('[data-playlist-idx="0"] [data-del="1"]');
    firstDel.click();
    expect(state.playlist.length).toBe(2);
    expect(state.activePlaylistIndex).toBe(1);
  });

  it('sincroniza timer.seconds cuando 0:00 se normaliza al mínimo de 0:01', () => {
    document.getElementById('timerMinutesInput').value = '0';
    document.getElementById('timerSecondsInput').value = '0';
    resetTimerFromMinutes();
    expect(state.timer.totalSeconds).toBe(1);
    expect(state.timer.minutes).toBe(0);
    expect(state.timer.seconds).toBe(1);
  });
});
