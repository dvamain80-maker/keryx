import { t } from '../core/i18n.js';
import { state } from '../core/state.js';
import { saveLocal } from '../core/storage.js';
import { closeAnimatedEl, openAnimatedEl } from '../core/utils.js';

export const TOUR_STEPS = [
  {
    selector: '#headerSectionNav',
    titleKey: 'onboarding.workspace.title',
    descKey: 'onboarding.workspace.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '#section-bible',
    sectionKey: 'bible',
    bibleTab: 'read',
    titleKey: 'onboarding.bible.title',
    descKey: 'onboarding.bible.desc',
    placement: 'right',
    pad: 6
  },
  {
    selector: '#btnToggleInterlinear',
    sectionKey: 'bible',
    bibleTab: 'read',
    titleKey: 'onboarding.interlinear.title',
    descKey: 'onboarding.interlinear.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '[data-bible-tab="strong"]',
    sectionKey: 'bible',
    bibleTab: 'strong',
    titleKey: 'onboarding.dictionary.title',
    descKey: 'onboarding.dictionary.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '[data-bible-tab="search"]',
    sectionKey: 'bible',
    bibleTab: 'search',
    titleKey: 'onboarding.search.title',
    descKey: 'onboarding.search.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '[data-bible-tab="saved"]',
    sectionKey: 'bible',
    bibleTab: 'saved',
    titleKey: 'onboarding.saved.title',
    descKey: 'onboarding.saved.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '#section-sermon',
    sectionKey: 'sermon',
    titleKey: 'onboarding.sermon.title',
    descKey: 'onboarding.sermon.desc',
    placement: 'right',
    pad: 6
  },
  {
    selector: '#section-stage',
    sectionKey: 'stage',
    stageTab: 'typo',
    titleKey: 'onboarding.stage.title',
    descKey: 'onboarding.stage.desc',
    placement: 'left',
    pad: 6
  },
  {
    selector: '#stagePane-typo',
    sectionKey: 'stage',
    stageTab: 'typo',
    titleKey: 'onboarding.stageDesign.title',
    descKey: 'onboarding.stageDesign.desc',
    placement: 'left',
    pad: 10
  },
  {
    selector: '#section-praise',
    sectionKey: 'praise',
    titleKey: 'onboarding.praise.title',
    descKey: 'onboarding.praise.desc',
    placement: 'left',
    pad: 6
  },
  {
    selector: '#timerControlGroup',
    titleKey: 'onboarding.timer.title',
    descKey: 'onboarding.timer.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '#presentSplitWrap',
    titleKey: 'onboarding.present.title',
    descKey: 'onboarding.present.desc',
    placement: 'bottom',
    pad: 6
  },
  {
    selector: '#btnOpenSettings',
    titleKey: 'onboarding.settings.title',
    descKey: 'onboarding.settings.desc',
    placement: 'bottom',
    pad: 6
  }
];

let currentStepIndex = 0;
let activeTargetEl = null;
let onboardingHooks = { onPrepareStep: null };
let repositionTimer = null;

export function setOnboardingHooks(hooks = {}) {
  onboardingHooks = { ...onboardingHooks, ...hooks };
}

function clearTargetHighlight() {
  if (activeTargetEl) {
    activeTargetEl.classList.remove('onboarding-highlight-ring');
    activeTargetEl = null;
  }
}

function isOnboardingOpen() {
  const overlay = document.getElementById('onboardingOverlay');
  return Boolean(overlay && !overlay.classList.contains('hidden'));
}

function isElementHidden(el) {
  if (!el) return true;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const cs = window.getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return true;
  }
  const r = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  return r ? r.width === 0 && r.height === 0 : el.classList.contains('hidden');
}

function resolveStepTarget(step) {
  const isSectionHidden = Boolean(step.sectionKey && state.hiddenSections?.[step.sectionKey]);
  const isSectionCollapsed = Boolean(step.sectionKey && !isSectionHidden && state.collapsed?.[step.sectionKey]);

  let targetEl = step.selector ? document.querySelector(step.selector) : null;
  if (isSectionHidden) {
    return { targetEl: null, isSectionHidden, isSectionCollapsed };
  }
  if (isSectionCollapsed) {
    const sec = document.getElementById(`section-${step.sectionKey}`);
    const rail = sec?.querySelector('.collapsed-rail');
    if (rail && !isElementHidden(rail)) {
      return { targetEl: rail, isSectionHidden, isSectionCollapsed };
    }
    targetEl = sec || targetEl;
  }
  if (targetEl && isElementHidden(targetEl)) {
    targetEl = null;
  }
  return { targetEl, isSectionHidden, isSectionCollapsed };
}

function positionTourElements(targetEl, step = TOUR_STEPS[currentStepIndex]) {
  const overlay = document.getElementById('onboardingOverlay');
  const spotlight = document.getElementById('onboardingSpotlight');
  const card = document.getElementById('onboardingCard');
  if (!card) return;

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;

  if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function') {
    if (spotlight) spotlight.classList.add('hidden');
    if (overlay) overlay.classList.add('is-no-target');
    card.style.left = `${Math.max(16, Math.round((vw - 330) / 2))}px`;
    card.style.top = `${Math.max(16, Math.round((vh - 200) / 2))}px`;
    return;
  }

  const r = targetEl.getBoundingClientRect();
  if (!r || (r.width === 0 && r.height === 0)) {
    if (spotlight) spotlight.classList.add('hidden');
    if (overlay) overlay.classList.add('is-no-target');
    card.style.left = `${Math.max(16, Math.round((vw - 330) / 2))}px`;
    card.style.top = `${Math.max(16, Math.round((vh - 200) / 2))}px`;
    return;
  }

  const pad = Number.isFinite(step?.pad) ? step.pad : 8;
  const leftEdge = Math.max(4, Math.round(r.left) - pad);
  const topEdge = Math.max(4, Math.round(r.top) - pad);
  const rightEdge = Math.min(vw - 4, Math.round(r.right) + pad);
  const bottomEdge = Math.min(vh - 4, Math.round(r.bottom) + pad);

  if (overlay) overlay.classList.remove('is-no-target');
  if (spotlight) {
    spotlight.classList.remove('hidden');
    spotlight.style.left = `${leftEdge}px`;
    spotlight.style.top = `${topEdge}px`;
    spotlight.style.width = `${Math.max(16, rightEdge - leftEdge)}px`;
    spotlight.style.height = `${Math.max(16, bottomEdge - topEdge)}px`;
  }

  const cardW = Math.min(330, vw - 24);
  const cardH = card.offsetHeight || 185;

  let left = Math.round(r.left);
  let top = Math.round(bottomEdge + 12);

  if (step?.sectionKey && r.width > 0) {
    const centerX = r.left + r.width / 2;
    const dynamicPlacement = centerX < vw * 0.45 ? 'right' : centerX > vw * 0.55 ? 'left' : step.placement;
    if (dynamicPlacement === 'right' && rightEdge + cardW + 20 <= vw) {
      left = Math.round(rightEdge + 14);
      top = Math.max(16, Math.min(vh - cardH - 16, Math.round(r.top + 16)));
    } else if (dynamicPlacement === 'left' && leftEdge - cardW - 20 >= 0) {
      left = Math.round(leftEdge - cardW - 14);
      top = Math.max(16, Math.min(vh - cardH - 16, Math.round(r.top + 16)));
    } else if (bottomEdge + cardH + 20 <= vh) {
      top = Math.round(bottomEdge + 12);
      left = Math.max(12, Math.min(vw - cardW - 12, Math.round(r.left + r.width / 2 - cardW / 2)));
    } else if (topEdge - cardH - 20 >= 0) {
      top = Math.round(topEdge - cardH - 12);
      left = Math.max(12, Math.min(vw - cardW - 12, Math.round(r.left + r.width / 2 - cardW / 2)));
    } else {
      left = Math.max(12, Math.round((vw - cardW) / 2));
      top = Math.max(12, Math.round((vh - cardH) / 2));
    }
  } else if (step?.placement === 'bottom' && bottomEdge + cardH + 20 <= vh) {
    top = Math.round(bottomEdge + 12);
    left = Math.max(12, Math.min(vw - cardW - 12, Math.round(r.left + r.width / 2 - cardW / 2)));
  } else if (topEdge - cardH - 20 >= 0) {
    top = Math.round(topEdge - cardH - 12);
    left = Math.max(12, Math.min(vw - cardW - 12, Math.round(r.left + r.width / 2 - cardW / 2)));
  } else {
    left = Math.max(12, Math.round((vw - cardW) / 2));
    top = Math.max(12, Math.round((vh - cardH) / 2));
  }

  card.style.left = `${Math.max(12, Math.min(vw - cardW - 12, left))}px`;
  card.style.top = `${Math.max(12, Math.min(vh - cardH - 12, top))}px`;
}

function updateOnboardingNotice({ isSectionHidden, isSectionCollapsed }) {
  const noticeEl = document.getElementById('onboardingHiddenNotice');
  if (!noticeEl) return;
  if (isSectionHidden) {
    noticeEl.textContent = t('onboarding.sectionHidden');
    noticeEl.classList.remove('hidden');
  } else if (isSectionCollapsed) {
    noticeEl.textContent = t('onboarding.sectionCollapsed');
    noticeEl.classList.remove('hidden');
  } else {
    noticeEl.textContent = '';
    noticeEl.classList.add('hidden');
  }
}

export function refreshOnboardingPositionIfOpen() {
  if (!isOnboardingOpen()) return;
  const step = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  clearTargetHighlight();
  const resolved = resolveStepTarget(step);
  if (resolved.targetEl) {
    activeTargetEl = resolved.targetEl;
    resolved.targetEl.classList.add('onboarding-highlight-ring');
  }
  updateOnboardingNotice(resolved);
  positionTourElements(resolved.targetEl, step);

  if (repositionTimer) clearTimeout(repositionTimer);
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => {
      if (!isOnboardingOpen()) return;
      const again = resolveStepTarget(TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0]);
      updateOnboardingNotice(again);
      positionTourElements(again.targetEl, TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0]);
    });
  }
  repositionTimer = setTimeout(() => {
    repositionTimer = null;
    if (!isOnboardingOpen()) return;
    const settled = resolveStepTarget(TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0]);
    if (settled.targetEl !== activeTargetEl) {
      clearTargetHighlight();
      if (settled.targetEl) {
        activeTargetEl = settled.targetEl;
        settled.targetEl.classList.add('onboarding-highlight-ring');
      }
    }
    updateOnboardingNotice(settled);
    positionTourElements(settled.targetEl, TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0]);
  }, 240);
}

export function renderOnboardingStep() {
  const overlay = document.getElementById('onboardingOverlay');
  if (!overlay) return;

  const step = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  if (typeof onboardingHooks.onPrepareStep === 'function') {
    onboardingHooks.onPrepareStep(step, currentStepIndex);
  }

  clearTargetHighlight();
  const resolved = resolveStepTarget(step);
  if (resolved.targetEl) {
    activeTargetEl = resolved.targetEl;
    resolved.targetEl.classList.add('onboarding-highlight-ring');
    resolved.targetEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }
  updateOnboardingNotice(resolved);

  const badge = document.getElementById('onboardingStepBadge');
  const title = document.getElementById('onboardingStepTitle');
  const desc = document.getElementById('onboardingStepDesc');
  const prevBtn = document.getElementById('btnOnboardingPrev');
  const nextBtn = document.getElementById('btnOnboardingNext');

  if (badge) badge.textContent = t('onboarding.stepBadge', { current: currentStepIndex + 1, total: TOUR_STEPS.length });
  if (title) title.textContent = t(step.titleKey);
  if (desc) desc.textContent = t(step.descKey);
  if (prevBtn) {
    prevBtn.textContent = t('common.prev');
    prevBtn.disabled = currentStepIndex === 0;
  }
  if (nextBtn) nextBtn.textContent = currentStepIndex >= TOUR_STEPS.length - 1 ? t('common.finish') : t('common.next');
  const skipBtn = document.getElementById('btnSkipOnboarding');
  if (skipBtn) skipBtn.textContent = t('onboarding.skip');

  positionTourElements(resolved.targetEl, step);
  refreshOnboardingPositionIfOpen();
}

export function closeOnboardingTour({ markCompleted = true } = {}) {
  if (repositionTimer) {
    clearTimeout(repositionTimer);
    repositionTimer = null;
  }
  clearTargetHighlight();
  const overlay = document.getElementById('onboardingOverlay');
  if (overlay) {
    overlay.classList.remove('is-no-target');
    closeAnimatedEl(overlay);
  }
  if (markCompleted) {
    state.onboardingCompleted = true;
    saveLocal(state);
  }
}

export function startOnboardingTour({ stepIndex = 0 } = {}) {
  const overlay = document.getElementById('onboardingOverlay');
  if (!overlay) return false;
  currentStepIndex = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
  openAnimatedEl(overlay);
  renderOnboardingStep();
  return true;
}

export function maybeStartFirstRunTour() {
  if (state.onboardingCompleted) return false;
  return startOnboardingTour({ stepIndex: 0 });
}

export function bindOnboardingEvents() {
  document.getElementById('btnSkipOnboarding')?.addEventListener('click', () => {
    closeOnboardingTour({ markCompleted: true });
  });
  document.getElementById('btnOnboardingPrev')?.addEventListener('click', () => {
    if (currentStepIndex > 0) {
      currentStepIndex -= 1;
      renderOnboardingStep();
    }
  });
  document.getElementById('btnOnboardingNext')?.addEventListener('click', () => {
    if (currentStepIndex >= TOUR_STEPS.length - 1) {
      closeOnboardingTour({ markCompleted: true });
    } else {
      currentStepIndex += 1;
      renderOnboardingStep();
    }
  });
  window.addEventListener('resize', () => {
    refreshOnboardingPositionIfOpen();
  });
}
