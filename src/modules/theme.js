import { state } from '../core/state.js';
import { saveLocal } from '../core/storage.js';

export function isDarkThemeActive() {
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  return state.uiThemeMode === 'dark' || (state.uiThemeMode === 'system' && prefersDark);
}

let themeSwitchRaf1 = 0;
let themeSwitchRaf2 = 0;

export function applyUiTheme() {
  const isDark = isDarkThemeActive();
  const root = document.documentElement;
  const prevDark = root.classList.contains('dark');
  const changed = prevDark !== isDark;

  if (changed) {
    if (typeof cancelAnimationFrame === 'function') {
      if (themeSwitchRaf1) cancelAnimationFrame(themeSwitchRaf1);
      if (themeSwitchRaf2) cancelAnimationFrame(themeSwitchRaf2);
      themeSwitchRaf1 = 0;
      themeSwitchRaf2 = 0;
    }
    root.classList.add('alba-theme-switching');
  }

  root.classList.toggle('dark', isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';

  if (changed) {
    void root.offsetHeight;
    if (typeof requestAnimationFrame === 'function') {
      themeSwitchRaf1 = requestAnimationFrame(() => {
        themeSwitchRaf1 = 0;
        themeSwitchRaf2 = requestAnimationFrame(() => {
          themeSwitchRaf2 = 0;
          root.classList.remove('alba-theme-switching');
        });
      });
    } else {
      root.classList.remove('alba-theme-switching');
    }
  }

  document.querySelectorAll('.theme-mode-card').forEach((card) => {
    const active = card.dataset.themeMode === state.uiThemeMode;
    card.dataset.active = active ? 'true' : 'false';
    card.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const quickBtn = document.getElementById('btnQuickTheme');
  if (quickBtn) {
    quickBtn.setAttribute('aria-label', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    quickBtn.title = isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  }
}

export function toggleQuickTheme() {
  state.uiThemeMode = isDarkThemeActive() ? 'light' : 'dark';
  applyUiTheme();
  saveLocal(state);
}

export function bindThemeEvents() {
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.uiThemeMode === 'system') applyUiTheme();
    });
  }

  document.querySelectorAll('.theme-mode-card').forEach((card) => {
    card.addEventListener('click', () => {
      state.uiThemeMode = card.dataset.themeMode;
      applyUiTheme();
      saveLocal(state);
    });
  });

  document.getElementById('btnQuickTheme')?.addEventListener('click', toggleQuickTheme);
}
