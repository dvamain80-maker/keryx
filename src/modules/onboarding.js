import { state } from '../core/state.js';
import { saveLocal } from '../core/storage.js';
import { closeAnimatedEl, openAnimatedEl } from '../core/utils.js';

const TOUR_STEPS = [
  {
    selector: '#section-sermon',
    sectionKey: 'sermon',
    title: 'Estudio y Bosquejo',
    description:
      'Organiza diapositivas, edita puntos o versículos en vivo, redacta tus notas e importa o exporta tu bosquejo en .json.',
    placement: 'right'
  },
  {
    selector: '#section-bible',
    sectionKey: 'bible',
    title: 'Biblia Offline y Comparación',
    description:
      'Un clic proyecta al instante, el botón + envía al Estudio y puedes comparar hasta 3 versiones o seleccionar múltiples versículos.',
    placement: 'right'
  },
  {
    selector: '#section-stage',
    sectionKey: 'stage',
    title: 'Monitor Fijo e Inspector',
    description:
      'La vista previa permanece siempre fija arriba mientras ajustas Tipografía, Fondo o Salvapantallas en las pestañas inferiores.',
    placement: 'left'
  },
  {
    selector: '#section-praise',
    sectionKey: 'praise',
    title: 'Alabanzas Audio y PPTX',
    description:
      'Reproduce pistas de audio y presenta archivos PowerPoint (.pptx) organizados por carpetas y colecciones locales.',
    placement: 'left'
  },
  {
    selector: '#timerControlGroup',
    title: 'Cronómetro',
    description:
      'Ajusta minutos y segundos sin deriva de reloj. Pulsa Proyectar (o tecla T) para mostrarlo en pantalla.',
    placement: 'bottom'
  },
  {
    selector: '#presentSplitWrap',
    title: 'Presentar en Pantallas',
    description:
      'Usa el botón Presentar (o tecla F) para proyectar en tu pantalla secundaria. Congela la salida al instante con C.',
    placement: 'bottom'
  }
];

let currentStepIndex = 0;
let activeTargetEl = null;

function clearTargetHighlight() {
  if (activeTargetEl) {
    activeTargetEl.classList.remove('onboarding-highlight-ring');
    activeTargetEl = null;
  }
}

function positionTourElements(targetEl) {
  const spotlight = document.getElementById('onboardingSpotlight');
  const card = document.getElementById('onboardingCard');
  if (!card) return;

  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;

  if (!targetEl || typeof targetEl.getBoundingClientRect !== 'function') {
    if (spotlight) spotlight.classList.add('hidden');
    card.style.left = `${Math.max(16, Math.round((vw - 330) / 2))}px`;
    card.style.top = `${Math.max(16, Math.round((vh - 200) / 2))}px`;
    return;
  }

  const r = targetEl.getBoundingClientRect();
  if (!r || (r.width === 0 && r.height === 0)) {
    if (spotlight) spotlight.classList.add('hidden');
    card.style.left = `${Math.max(16, Math.round((vw - 330) / 2))}px`;
    card.style.top = `${Math.max(16, Math.round((vh - 200) / 2))}px`;
    return;
  }

  if (spotlight) {
    spotlight.classList.remove('hidden');
    spotlight.style.left = `${Math.max(4, Math.round(r.left) - 4)}px`;
    spotlight.style.top = `${Math.max(4, Math.round(r.top) - 4)}px`;
    spotlight.style.width = `${Math.round(r.width) + 8}px`;
    spotlight.style.height = `${Math.round(r.height) + 8}px`;
  }

  const cardW = Math.min(330, vw - 24);
  const cardH = card.offsetHeight || 185;
  const step = TOUR_STEPS[currentStepIndex];

  let left = Math.round(r.left);
  let top = Math.round(r.bottom + 12);

  if (step.sectionKey && r.width > 0) {
    const centerX = r.left + r.width / 2;
    const dynamicPlacement = centerX < vw * 0.45 ? 'right' : centerX > vw * 0.55 ? 'left' : step.placement;
    if (dynamicPlacement === 'right' && r.right + cardW + 24 <= vw) {
      left = Math.round(r.right + 14);
      top = Math.max(16, Math.min(vh - cardH - 16, Math.round(r.top + 16)));
    } else if (dynamicPlacement === 'left' && r.left - cardW - 24 >= 0) {
      left = Math.round(r.left - cardW - 14);
      top = Math.max(16, Math.min(vh - cardH - 16, Math.round(r.top + 16)));
    } else if (r.bottom + cardH + 20 <= vh) {
      top = Math.round(r.bottom + 12);
      left = Math.max(12, Math.min(vw - cardW - 12, Math.round(r.left + r.width / 2 - cardW / 2)));
    } else {
      left = Math.max(12, Math.round((vw - cardW) / 2));
      top = Math.max(12, Math.round((vh - cardH) / 2));
    }
  } else if (step.placement === 'bottom' && r.bottom + cardH + 20 <= vh) {
    top = Math.round(r.bottom + 12);
    left = Math.max(12, Math.min(vw - cardW - 12, Math.round(r.left + r.width / 2 - cardW / 2)));
  } else {
    left = Math.max(12, Math.round((vw - cardW) / 2));
    top = Math.max(12, Math.round((vh - cardH) / 2));
  }

  card.style.left = `${Math.max(12, Math.min(vw - cardW - 12, left))}px`;
  card.style.top = `${Math.max(12, Math.min(vh - cardH - 12, top))}px`;
}

export function renderOnboardingStep() {
  const overlay = document.getElementById('onboardingOverlay');
  if (!overlay) return;

  clearTargetHighlight();
  const step = TOUR_STEPS[currentStepIndex] || TOUR_STEPS[0];
  const isSectionHidden = Boolean(step.sectionKey && state.hiddenSections?.[step.sectionKey]);
  const isSectionCollapsed = Boolean(step.sectionKey && !isSectionHidden && state.collapsed?.[step.sectionKey]);

  let targetEl = step.selector ? document.querySelector(step.selector) : null;
  if (isSectionHidden || (targetEl && targetEl.classList.contains('hidden'))) {
    targetEl = null;
  } else if (isSectionCollapsed && targetEl) {
    const rail = targetEl.querySelector('.collapsed-rail');
    if (rail && !rail.classList.contains('hidden')) {
      targetEl = rail;
    }
  }

  if (targetEl) {
    activeTargetEl = targetEl;
    targetEl.classList.add('onboarding-highlight-ring');
    targetEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  const noticeEl = document.getElementById('onboardingHiddenNotice');
  if (noticeEl) {
    if (isSectionHidden) {
      noticeEl.textContent = 'Esta sección está oculta. Puedes restaurarla en Configuración → General.';
      noticeEl.classList.remove('hidden');
    } else if (isSectionCollapsed) {
      noticeEl.textContent = 'Esta sección está colapsada. Haz clic en su chip superior o riel lateral para abrirla.';
      noticeEl.classList.remove('hidden');
    } else {
      noticeEl.textContent = '';
      noticeEl.classList.add('hidden');
    }
  }

  const badge = document.getElementById('onboardingStepBadge');
  const title = document.getElementById('onboardingStepTitle');
  const desc = document.getElementById('onboardingStepDesc');
  const prevBtn = document.getElementById('btnOnboardingPrev');
  const nextBtn = document.getElementById('btnOnboardingNext');

  if (badge) badge.textContent = `Paso ${currentStepIndex + 1} de ${TOUR_STEPS.length}`;
  if (title) title.textContent = step.title;
  if (desc) desc.textContent = step.description;
  if (prevBtn) prevBtn.disabled = currentStepIndex === 0;
  if (nextBtn) nextBtn.textContent = currentStepIndex >= TOUR_STEPS.length - 1 ? 'Finalizar' : 'Siguiente';

  positionTourElements(targetEl);
}

export function closeOnboardingTour({ markCompleted = true } = {}) {
  clearTargetHighlight();
  const overlay = document.getElementById('onboardingOverlay');
  if (overlay) closeAnimatedEl(overlay);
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
    const overlay = document.getElementById('onboardingOverlay');
    if (overlay && !overlay.classList.contains('hidden')) {
      renderOnboardingStep();
    }
  });
}
