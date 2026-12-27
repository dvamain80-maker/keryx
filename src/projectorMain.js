import './styles/fonts.css';
import './styles/main.css';

import { platform } from './core/platform.js';
import { getEffectiveAspectRatio, getNumericAspect } from './core/utils.js';
import { renderStageIntoDom } from './modules/stageRenderer.js';
import { initProjectorSync, sendLaserSync } from './services/sync.js';

let lastPayload = null;
let hintTimer = null;

function getElements() {
  return {
    stageEl: document.getElementById('projStage'),
    bgImg: document.getElementById('projBgImage'),
    bgOv: document.getElementById('projBgOverlay'),
    pptxImg: document.getElementById('projPptxImage'),
    pptxLayer: document.getElementById('projPptxLayer'),
    topBar: document.getElementById('projTopBar'),
    slotTopLeft: document.getElementById('projSlotTopLeft'),
    slotTopRight: document.getElementById('projSlotTopRight'),
    headerEl: document.getElementById('projHeader'),
    bottomBar: document.getElementById('projBottomBar'),
    slotBottomLeft: document.getElementById('projSlotBottomLeft'),
    slotBottomRight: document.getElementById('projSlotBottomRight'),
    footerEl: document.getElementById('projFooter'),
    centerZone: document.getElementById('projCenterZone'),
    slideWrap: document.getElementById('projSlideContent'),
    timerWrap: document.getElementById('projTimerContent'),
    refTop: document.getElementById('projRefTop'),
    refBot: document.getElementById('projRefBottom'),
    textCont: document.getElementById('projTextContainer'),
    miniTimer: document.getElementById('projMiniTimer'),
    versionCorner: document.getElementById('projVersionCorner'),
    laserDot: document.getElementById('projLaserDot'),
    timerLabel: document.getElementById('projTimerLabel'),
    timerClock: document.getElementById('projTimerClock'),
    timerBar: document.getElementById('projTimerBar'),
    blackout: document.getElementById('projBlackout')
  };
}

function fitAspectFrame(ratioStr) {
  const ratio = getNumericAspect(ratioStr);
  const frame = document.getElementById('projAspectFrame');
  if (!frame) return 1280;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let w;
  if (vw / vh > ratio) {
    w = Math.round(vh * ratio);
    frame.style.height = '100vh';
    frame.style.width = `${w}px`;
  } else {
    w = vw;
    frame.style.width = '100vw';
    frame.style.height = `${Math.round(vw / ratio)}px`;
  }
  return w;
}

function applyLaserState(laser) {
  const frame = document.getElementById('projAspectFrame');
  if (frame) frame.dataset.laserActive = laser?.enabled ? 'true' : 'false';
  const dot = document.getElementById('projLaserDot');
  if (!dot) return;
  const show = Boolean(laser?.enabled && laser?.visible);
  dot.classList.toggle('hidden', !show);
  if (show) {
    dot.style.left = `${Number(laser.xPct) || 50}%`;
    dot.style.top = `${Number(laser.yPct) || 50}%`;
  }
}

function render(payload) {
  lastPayload = payload;
  const s = payload.stage;
  const effAspect = getEffectiveAspectRatio(s, payload.targetMonitor || { width: window.innerWidth, height: window.innerHeight });
  const frameWidth = fitAspectFrame(effAspect);
  const els = getElements();
  renderStageIntoDom(els, { ...payload, stage: { ...s, effectiveAspectRatio: effAspect } }, frameWidth);
  if (payload.laser) applyLaserState(payload.laser);

  const outerBg = s.frameEnabled
    ? s.frameColor
    : els.stageEl.style.background || '#000000';
  document.documentElement.style.background = outerBg;
  document.body.style.background = outerBg;
}

function enterFullscreen() {
  if (platform.isDesktopNative()) {
    platform.setProjectorFullscreen(true).catch((err) => console.error('setProjectorFullscreen error:', err));
    return;
  }
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().catch(() => {});
  }
}

function showFsHintBriefly() {
  if (platform.isDesktopNative()) return;
  const hint = document.getElementById('projFsHint');
  if (!hint || document.fullscreenElement) return;
  hint.classList.remove('hidden', 'opacity-0');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => {
    hint.classList.add('opacity-0');
    setTimeout(() => hint.classList.add('hidden'), 300);
  }, 4500);
}

window.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  initProjectorSync({
    onSync: (payload) => render(payload),
    onLaserSync: (laser) => {
      if (lastPayload) lastPayload.laser = laser;
      applyLaserState(laser);
    },
    onRequestFs: () => enterFullscreen()
  });

  const frame = document.getElementById('projAspectFrame');
  if (frame) {
    frame.addEventListener('pointermove', (e) => {
      if (!lastPayload?.laser?.enabled) return;
      const r = frame.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const xPct = Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100));
      const yPct = Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100));
      const next = { enabled: true, xPct, yPct, visible: true };
      applyLaserState(next);
      sendLaserSync(next);
    });
    frame.addEventListener('pointerleave', () => {
      if (!lastPayload?.laser?.enabled) return;
      const next = { enabled: true, xPct: 50, yPct: 50, visible: false };
      applyLaserState(next);
      sendLaserSync(next);
    });
  }

  window.addEventListener('resize', () => {
    if (lastPayload) render(lastPayload);
  });

  document.body.addEventListener('dblclick', () => {
    if (platform.isDesktopNative()) {
      platform.toggleProjectorFullscreen().catch((err) => console.error('toggleProjectorFullscreen error:', err));
    } else {
      enterFullscreen();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'f') {
      if (platform.isDesktopNative()) {
        platform.toggleProjectorFullscreen().catch((err) => console.error('toggleProjectorFullscreen error:', err));
      } else {
        enterFullscreen();
      }
    } else if (e.key === 'Escape' && platform.isDesktopNative()) {
      platform.setProjectorFullscreen(false).catch((err) => console.error('setProjectorFullscreen error:', err));
    }
  });

  document.addEventListener('fullscreenchange', () => {
    const hint = document.getElementById('projFsHint');
    if (hint && document.fullscreenElement) {
      hint.classList.add('hidden');
    }
  });

  showFsHintBriefly();
});
