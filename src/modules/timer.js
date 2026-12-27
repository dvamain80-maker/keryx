import { t } from '../core/i18n.js';
import { state } from '../core/state.js';
import { formatClock } from '../core/utils.js';
import { renderStage } from './stage.js';

let onTimerToggleExtra = null;

export function setTimerExtraHook(fn) {
  onTimerToggleExtra = fn;
}

export function updateTimerHeaderUI() {
  const disp = document.getElementById('timerDisplay');
  const dot = document.getElementById('timerDot');
  const btn = document.getElementById('btnTimerToggle');
  if (!disp || !dot || !btn) return;

  disp.textContent = formatClock(state.timer.remainingSeconds);
  btn.textContent = state.timer.isRunning ? t('header.timerPause') : t('header.timerStart');

  if (state.timer.remainingSeconds <= 0) {
    disp.className = 'font-mono text-sm font-bold text-alba-live tabular-nums px-1.5 min-w-[54px] text-center whitespace-nowrap';
    dot.className = 'w-2 h-2 rounded-full bg-alba-live shrink-0';
  } else if (state.timer.isRunning) {
    disp.className = 'font-mono text-sm font-bold text-alba-ink tabular-nums px-1.5 min-w-[54px] text-center whitespace-nowrap';
    dot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
  } else {
    disp.className = 'font-mono text-sm font-bold text-alba-ink tabular-nums px-1.5 min-w-[54px] text-center whitespace-nowrap';
    dot.className = 'w-2 h-2 rounded-full bg-alba-muted shrink-0';
  }
}

export function updateTimerProjectionButtonUI() {
  const btn = document.getElementById('btnProjectTimer');
  const lbl = document.getElementById('btnProjectTimerLabel');
  if (!btn || !lbl) return;

  if (state.stage.isTimerProjected) {
    btn.className =
      'h-6 px-2 rounded-md border border-alba-accent bg-alba-accent hover:bg-alba-accent-hover text-alba-accent-ink text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap';
    lbl.textContent = t('header.timerHide');
  } else {
    btn.className =
      'h-6 px-2 rounded-md border border-alba-border-strong bg-alba-elevated hover:bg-alba-hover text-alba-ink text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap';
    lbl.textContent = t('header.timerProject');
  }
}

export function toggleTimerRunning() {
  if (state.timer.isRunning) {
    clearInterval(state.timer.intervalId);
    state.timer.intervalId = null;
    state.timer.isRunning = false;
  } else {
    state.timer.isRunning = true;
    state.timer.targetEndMs = Date.now() + state.timer.remainingSeconds * 1000;
    state.timer.intervalId = setInterval(() => {
      const nextRemaining = Math.round((state.timer.targetEndMs - Date.now()) / 1000);
      if (nextRemaining !== state.timer.remainingSeconds) {
        state.timer.remainingSeconds = nextRemaining;
        updateTimerHeaderUI();
        if (state.stage.isTimerProjected || state.stage.corners?.timer?.enabled) {
          renderStage();
        }
      }
    }, 250);
  }
  updateTimerHeaderUI();
}

export function resetTimerFromMinutes() {
  clearInterval(state.timer.intervalId);
  state.timer.intervalId = null;
  state.timer.isRunning = false;
  const minInput = document.getElementById('timerMinutesInput');
  const secInput = document.getElementById('timerSecondsInput');

  const rawMin = Number(minInput?.value);
  const rawSec = Number(secInput?.value);
  const mins = Number.isFinite(rawMin) ? Math.max(0, Math.min(180, Math.floor(rawMin))) : 5;
  const secs = secInput && Number.isFinite(rawSec) ? Math.max(0, Math.min(59, Math.floor(rawSec))) : 0;

  let total = mins * 60 + secs;
  if (total < 1) {
    total = 1;
  }
  const finalMins = Math.floor(total / 60);
  const finalSecs = total % 60;
  if (minInput) minInput.value = String(finalMins);
  if (secInput) secInput.value = String(finalSecs).padStart(2, '0');

  state.timer.minutes = finalMins;
  state.timer.seconds = finalSecs;
  state.timer.totalSeconds = total;
  state.timer.remainingSeconds = total;
  state.timer.targetEndMs = 0;
  updateTimerHeaderUI();
  if (state.stage.isTimerProjected || state.stage.corners?.timer?.enabled) {
    renderStage();
  }
}

export function toggleProjectTimer() {
  state.stage.isTimerProjected = !state.stage.isTimerProjected;
  state.stage.isBlackout = false;
  state.stage.isClearText = false;
  updateTimerProjectionButtonUI();
  if (onTimerToggleExtra) onTimerToggleExtra();
  renderStage();
}

export function bindTimerEvents() {
  document.getElementById('timerSectionInput')?.addEventListener('input', (e) => {
    state.timer.label = e.target.value;
    if (state.stage.isTimerProjected || state.stage.corners?.timer?.enabled) {
      renderStage();
    }
  });
  document.getElementById('timerMinutesInput')?.addEventListener('change', resetTimerFromMinutes);
  document.getElementById('timerSecondsInput')?.addEventListener('change', resetTimerFromMinutes);
  document.getElementById('btnTimerToggle')?.addEventListener('click', toggleTimerRunning);
  document.getElementById('btnTimerReset')?.addEventListener('click', resetTimerFromMinutes);
  document.getElementById('btnProjectTimer')?.addEventListener('click', toggleProjectTimer);
}
