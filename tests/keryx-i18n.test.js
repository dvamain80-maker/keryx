import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

import { state } from '../src/core/state.js';
import { flushSaveLocal, loadLocal } from '../src/core/storage.js';
import {
  applyTranslationsToDom,
  bindLanguageEvents,
  setLanguageChangeHook,
  setUiLanguage
} from '../src/core/i18n.js';
import { syncHeaderSectionChips } from '../src/modules/layout.js';
import { updateTimerHeaderUI, updateTimerProjectionButtonUI } from '../src/modules/timer.js';
import { syncFreezeButtonUI } from '../src/modules/stage.js';

const rootDir = path.resolve(import.meta.dirname, '..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

describe('Keryx — Logos claro/oscuro, topbar sin texto e i18n (ES/EN)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.open();
    document.write(indexHtml);
    document.close();
    state.uiLanguage = 'es';
    state.timer.isRunning = false;
    state.stage.isFrozen = false;
    state.stage.isTimerProjected = false;
  });

  it('topbar no contiene nombre de la app en <h1> y carga ambos logos (claro y oscuro)', () => {
    const header = document.querySelector('header');
    expect(header).toBeTruthy();
    expect(header.querySelector('h1')).toBeNull();
    const lightLogo = header.querySelector('img[src="/keryx-icon-light.png"]');
    const darkLogo = header.querySelector('img[src="/keryx-icon-dark.png"]');
    expect(lightLogo).toBeTruthy();
    expect(darkLogo).toBeTruthy();
    expect(lightLogo.classList.contains('dark:hidden')).toBe(true);
    expect(darkLogo.classList.contains('dark:block')).toBe(true);
  });

  it('cambia la interfaz completa entre Español e Inglés y persiste la preferencia', () => {
    setLanguageChangeHook(() => {
      syncHeaderSectionChips();
      updateTimerHeaderUI();
      updateTimerProjectionButtonUI();
      syncFreezeButtonUI();
    });
    bindLanguageEvents();
    applyTranslationsToDom();
    syncHeaderSectionChips();

    expect(document.documentElement.lang).toBe('es');
    expect(document.querySelector('[data-header-section="bible"]').textContent).toBe('Biblia');
    expect(document.getElementById('settingsModalTitle').textContent).toBe('Configuración de Keryx');

    // Cambiar a Inglés mediante el botón de la UI
    const enBtn = document.querySelector('#settingsPane-appearance [data-ui-lang="en"]');
    expect(enBtn).toBeTruthy();
    enBtn.click();

    expect(document.documentElement.lang).toBe('en');
    expect(state.uiLanguage).toBe('en');
    expect(document.querySelector('[data-header-section="sermon"]').textContent).toBe('Study');
    expect(document.querySelector('[data-header-section="bible"]').textContent).toBe('Bible');
    expect(document.querySelector('[data-header-section="stage"]').textContent).toBe('Stage');
    expect(document.querySelector('[data-header-section="praise"]').textContent).toBe('Worship');
    expect(document.getElementById('btnTimerToggle').textContent).toBe('Start');
    expect(document.getElementById('btnProjectTimerLabel').textContent).toBe('Show');
    expect(document.getElementById('btnToggleBlackout').textContent).toBe('Blackout');
    expect(document.getElementById('btnToggleClear').textContent).toBe('Clear Text');
    expect(document.getElementById('btnPrevSlide').textContent).toContain('Previous');
    expect(document.getElementById('btnNextSlide').textContent).toContain('Next');
    expect(document.getElementById('btnToggleLaser').textContent).toContain('Laser');
    expect(document.getElementById('btnToggleInterlinear').textContent).toContain('Interlinear');
    expect(document.querySelector('[data-bible-tab="strong"]').textContent).toBe('Dictionary');
    expect(document.getElementById('btnFreezeStageLabel').textContent).toBe('Freeze');
    expect(document.getElementById('settingsModalTitle').textContent).toBe('Keryx Settings');
    expect(document.querySelector('[data-settings-tab="monitors"]').textContent).toBe('Screens');
    expect(document.querySelector('[data-settings-tab="projection"]').textContent).toBe('Stage');
    expect(document.querySelector('[data-settings-tab="bibles"]').textContent).toBe('Bibles');
    expect(document.querySelector('[data-settings-tab="interlinear"]').textContent).toBe('Interlinear');
    expect(document.querySelector('[data-settings-tab="praise"]').textContent).toBe('Worship');
    expect(document.querySelector('[data-stage-tab="typo"]').textContent).toBe('Typography');
    expect(document.querySelector('#settingsPane-about [data-i18n="about.authorHeading"]').textContent).toBe('Author');

    // Verificar persistencia
    flushSaveLocal(state);
    state.uiLanguage = 'es';
    loadLocal(state);
    expect(state.uiLanguage).toBe('en');

    // Volver a Español
    setUiLanguage('es');
    expect(document.documentElement.lang).toBe('es');
    expect(document.querySelector('[data-header-section="bible"]').textContent).toBe('Biblia');
    expect(document.querySelector('[data-header-section="stage"]').textContent).toBe('Proyección');
    expect(document.querySelector('[data-header-section="praise"]').textContent).toBe('Alabanzas');
    expect(document.getElementById('btnTimerToggle').textContent).toBe('Iniciar');
    expect(document.getElementById('btnProjectTimerLabel').textContent).toBe('Proyectar');
    expect(document.getElementById('btnToggleBlackout').textContent).toBe('Negro');
    expect(document.getElementById('btnToggleClear').textContent).toBe('Solo Fondo');
    expect(document.getElementById('btnFreezeStageLabel').textContent).toBe('Congelar');
    setLanguageChangeHook(null);
  });
});
