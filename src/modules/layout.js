import {
  DEFAULT_SECTION_ORDER,
  DEFAULT_SECTION_WEIGHTS,
  ICON_EYE,
  ICON_EYE_OFF,
  SECTION_LABELS
} from '../config/constants.js';
import { state } from '../core/state.js';
import { getSectionLabel, t } from '../core/i18n.js';
import { saveLocal } from '../core/storage.js';
import { escapeHtml, showToast } from '../core/utils.js';
import { refreshOnboardingPositionIfOpen } from './onboarding.js';
import { rescalePreviewStage } from './stage.js';

const BODY_WRAP_IDS = {
  bible: 'bibleBodyWrap',
  sermon: 'sermonBodyWrap',
  stage: 'stageBodyWrap',
  praise: 'praiseBodyWrap'
};

let suppressNextRailClick = false;
let layoutAbortController = null;
let resizeDrag = null;

function syncPreviewScaleSoon() {
  rescalePreviewStage();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => rescalePreviewStage());
  }
}

export function syncHeaderSectionChips() {
  const nav = document.getElementById('headerSectionNav');
  if (nav) {
    state.sectionOrder.forEach((key) => {
      const chip = nav.querySelector(`[data-header-section="${key}"]`);
      if (chip) nav.appendChild(chip);
    });
  }
  document.querySelectorAll('[data-header-section]').forEach((chip) => {
    const key = chip.dataset.headerSection;
    const label = getSectionLabel(key);
    chip.textContent = label;
    const isHidden = Boolean(state.hiddenSections?.[key]);
    const isCollapsed = Boolean(state.collapsed?.[key]);
    const isFocused = state.activeFocusSection === key && !isHidden && !isCollapsed;

    const nextState = isHidden
      ? 'hidden'
      : isCollapsed
        ? 'collapsed'
        : isFocused
          ? 'focused'
          : 'open';

    chip.dataset.state = nextState;
    chip.setAttribute('aria-pressed', !isHidden && !isCollapsed ? 'true' : 'false');
    chip.title = isHidden
      ? t('chip.restore', { label })
      : isCollapsed
        ? t('chip.open', { label })
        : t('chip.collapse', { label });
  });
  document.querySelectorAll('.collapsible-panel').forEach((sec) => {
    const key = sec.dataset.section;
    const label = getSectionLabel(key);
    const h2 = sec.querySelector('.panel-body h2');
    if (h2) {
      const countSpan = h2.querySelector('#praiseCount');
      if (countSpan) {
        h2.innerHTML = `${escapeHtml(label)} (<span id="praiseCount">${escapeHtml(countSpan.textContent)}</span>)`;
      } else {
        h2.textContent = label;
      }
    }
    const railLbl = sec.querySelector('.collapsed-rail .vertical-label');
    if (railLbl) railLbl.textContent = label;
    const railOpen = sec.querySelector('.collapsed-rail [data-i18n="rail.open"]');
    if (railOpen) railOpen.textContent = t('rail.open');
  });
}

export function setFocusedSection(key) {
  if (!DEFAULT_SECTION_ORDER.includes(key)) return;
  state.activeFocusSection = key;
  document.querySelectorAll('.collapsible-panel').forEach((sec) => {
    sec.classList.toggle('section-focused', sec.dataset.section === key);
  });
  syncHeaderSectionChips();
}

export function toggleSectionVisibility(key, forceVisible = null) {
  if (!DEFAULT_SECTION_ORDER.includes(key)) return;
  if (!state.hiddenSections) {
    state.hiddenSections = { sermon: false, bible: false, stage: false, praise: false };
  }
  const currentlyHidden = Boolean(state.hiddenSections[key]);
  const nextHidden = forceVisible !== null ? !forceVisible : !currentlyHidden;

  if (nextHidden) {
    const visibleCount = state.sectionOrder.filter((k) => !state.hiddenSections[k]).length;
    if (visibleCount <= 1) {
      showToast('Debe quedar al menos una sección visible', 'warning');
      return;
    }
  }
  state.hiddenSections[key] = nextHidden;
  applyPanelCollapseStates();
  renderSectionOrderSettings();
  saveLocal(state);
}

export function renderSectionOrderSettings() {
  const box = document.getElementById('cfgSectionOrderList');
  if (!box) return;
  box.innerHTML = '';
  let draggingKey = null;

  const clearDropHints = () => {
    box.querySelectorAll('.section-order-pill').forEach((p) => {
      p.classList.remove('ring-2', 'ring-alba-accent', 'opacity-50');
    });
  };

  state.sectionOrder.forEach((key, idx) => {
    const hidden = Boolean(state.hiddenSections?.[key]);
    const pill = document.createElement('div');
    pill.dataset.sectionKey = key;
    pill.className = `section-order-pill inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-grab active:cursor-grabbing select-none ${
      hidden
        ? 'bg-alba-inset/60 border-alba-border opacity-65'
        : 'bg-alba-elevated border-alba-border-strong'
    }`;
    pill.innerHTML = `
      <button type="button" data-ord-mv="-1" ${idx === 0 ? 'disabled' : ''} class="p-0.5 rounded hover:bg-alba-hover disabled:opacity-30 inline-flex items-center justify-center" title="Mover antes" aria-label="Mover antes"><svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg></button>
      <span class="${hidden ? 'line-through' : ''}">${escapeHtml(getSectionLabel(key) || SECTION_LABELS[key] || key)}</span>
      <button type="button" data-ord-mv="1" ${idx === state.sectionOrder.length - 1 ? 'disabled' : ''} class="p-0.5 rounded hover:bg-alba-hover disabled:opacity-30 inline-flex items-center justify-center" title="Mover después" aria-label="Mover después"><svg class="w-3 h-3" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg></button>
      <button type="button" data-ord-vis="${key}" class="ml-0.5 p-1 rounded-md inline-flex items-center justify-center ${
        hidden
          ? 'bg-alba-accent text-alba-accent-ink'
          : 'bg-alba-inset hover:bg-alba-hover text-alba-ink-2'
      }" title="${hidden ? 'Restaurar sección' : 'Ocultar sección'}" aria-label="${hidden ? 'Mostrar' : 'Ocultar'} ${escapeHtml(SECTION_LABELS[key] || key)}">
        ${hidden ? ICON_EYE : ICON_EYE_OFF}
      </button>
    `;
    pill.querySelector('[data-ord-mv="-1"]').addEventListener('click', () => moveSectionRelative(key, -1));
    pill.querySelector('[data-ord-mv="1"]').addEventListener('click', () => moveSectionRelative(key, 1));
    pill.querySelector('[data-ord-vis]').addEventListener('click', () => toggleSectionVisibility(key));

    pill.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      draggingKey = key;
      pill.classList.add('opacity-50');
      let targetKey = null;

      const findTargetPill = (clientX, clientY) => {
        const hit =
          typeof document.elementsFromPoint === 'function'
            ? document.elementsFromPoint(clientX, clientY).find((el) => el.classList?.contains('section-order-pill'))
            : null;
        if (hit && hit.dataset.sectionKey && hit.dataset.sectionKey !== draggingKey) return hit;
        const pills = Array.from(box.querySelectorAll('.section-order-pill'));
        return (
          pills.find((p) => {
            if (p.dataset.sectionKey === draggingKey) return false;
            const r = p.getBoundingClientRect();
            return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
          }) || null
        );
      };

      const onMove = (ev) => {
        clearDropHints();
        pill.classList.add('opacity-50');
        const over = findTargetPill(ev.clientX, ev.clientY);
        targetKey = over ? over.dataset.sectionKey : null;
        if (over) over.classList.add('ring-2', 'ring-alba-accent');
      };

      const cleanup = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', cleanup);
        clearDropHints();
        draggingKey = null;
      };

      const onUp = (ev) => {
        const over = findTargetPill(ev.clientX, ev.clientY);
        const dropKey = over ? over.dataset.sectionKey : targetKey;
        const srcKey = draggingKey;
        cleanup();
        if (srcKey && dropKey && srcKey !== dropKey) {
          const next = [...state.sectionOrder];
          const fromIdx = next.indexOf(srcKey);
          const toIdx = next.indexOf(dropKey);
          if (fromIdx >= 0 && toIdx >= 0) {
            const [moved] = next.splice(fromIdx, 1);
            next.splice(toIdx, 0, moved);
            state.sectionOrder = next;
            applySectionOrder();
            renderSectionOrderSettings();
            saveLocal(state);
          }
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', cleanup);
    });

    box.appendChild(pill);
  });
}

export function rebuildSectionSplitters() {
  const grid = document.getElementById('workspaceGrid');
  if (!grid) return;

  grid.querySelectorAll('.section-resizer, .section-spacer').forEach((el) => el.remove());
  const isDesktop = window.innerWidth >= 1024;
  const order = state.sectionOrder.filter((k) => !state.hiddenSections?.[k]);

  if (!isDesktop) {
    state.sectionOrder.forEach((key) => {
      const sec = document.getElementById(`section-${key}`);
      if (!sec) return;
      sec.style.flex = '';
      sec.style.minWidth = '';
    });
    return;
  }

  for (let i = 0; i < order.length; i++) {
    const leftKey = order[i];
    if (i < order.length - 1) {
      const rightKey = order[i + 1];
      const rightSec = document.getElementById(`section-${rightKey}`);
      if (rightSec) {
        const bothExpanded = !state.collapsed[leftKey] && !state.collapsed[rightKey];
        if (bothExpanded) {
          const resizer = document.createElement('div');
          resizer.className = 'section-resizer';
          resizer.dataset.resizeLeft = leftKey;
          resizer.dataset.resizeRight = rightKey;
          resizer.setAttribute('role', 'separator');
          resizer.setAttribute('aria-orientation', 'vertical');
          resizer.title = 'Arrastra para redimensionar • Doble clic restablece';
          resizer.innerHTML = '<div class="section-resizer-bar"></div>';

          resizer.addEventListener('pointerdown', (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            e.preventDefault();
            const lEl = document.getElementById(`section-${leftKey}`);
            const rEl = document.getElementById(`section-${rightKey}`);
            if (!lEl || !rEl) return;
            const lRect = lEl.getBoundingClientRect();
            const rRect = rEl.getBoundingClientRect();
            const wtL = Math.max(0.25, Number(state.sectionWeights?.[leftKey]) || 1);
            const wtR = Math.max(0.25, Number(state.sectionWeights?.[rightKey]) || 1);
            const wL = lRect.width > 0 ? lRect.width : 300;
            const wR = rRect.width > 0 ? rRect.width : 300;
            resizeDrag = {
              resizer,
              leftKey,
              rightKey,
              leftSec: lEl,
              rightSec: rEl,
              startX: e.clientX || 0,
              wL,
              wR,
              totalPx: wL + wR,
              totalWt: wtL + wtR
            };
            resizer.classList.add('resizing');
            grid.classList.add('is-resizing');
            document.body.classList.add('select-none');
          });

          resizer.addEventListener('dblclick', () => {
            state.sectionWeights = { ...DEFAULT_SECTION_WEIGHTS };
            saveLocal(state);
            applyPanelCollapseStates();
            showToast('Anchos de paneles restablecidos');
          });

          grid.insertBefore(resizer, rightSec);
        } else {
          const spacer = document.createElement('div');
          spacer.className = 'section-spacer';
          spacer.setAttribute('aria-hidden', 'true');
          grid.insertBefore(spacer, rightSec);
        }
      }
    }
  }
}

export function applySectionOrder() {
  const grid = document.getElementById('workspaceGrid');
  if (!grid) return;

  const isDesktop = window.innerWidth >= 1024;
  const beforeLeft = new Map();
  if (isDesktop) {
    state.sectionOrder.forEach((key) => {
      const sec = document.getElementById(`section-${key}`);
      if (sec && !sec.classList.contains('hidden')) {
        beforeLeft.set(key, sec.getBoundingClientRect().left);
      }
    });
  }

  grid.querySelectorAll('.section-resizer, .section-spacer').forEach((el) => el.remove());
  state.sectionOrder.forEach((key) => {
    const sec = document.getElementById(`section-${key}`);
    if (sec) grid.appendChild(sec);
  });
  rebuildSectionSplitters();
  renderSectionOrderSettings();
  syncHeaderSectionChips();

  // Animación FLIP al reordenar paneles
  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (isDesktop && !prefersReduced && beforeLeft.size > 0) {
    state.sectionOrder.forEach((key) => {
      const sec = document.getElementById(`section-${key}`);
      if (!sec || !beforeLeft.has(key)) return;
      const dx = beforeLeft.get(key) - sec.getBoundingClientRect().left;
      if (Math.abs(dx) < 2) return;
      sec.style.transition = 'none';
      sec.style.transform = `translateX(${dx}px)`;
      requestAnimationFrame(() => {
        sec.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        sec.style.transform = '';
        setTimeout(() => {
          sec.style.transition = '';
        }, 240);
      });
    });
  }

  syncPreviewScaleSoon();
  refreshOnboardingPositionIfOpen();
}

export function applyPanelCollapseStates() {
  const isDesktop = window.innerWidth >= 1024;

  state.sectionOrder.forEach((key) => {
    const sec = document.getElementById(`section-${key}`);
    if (!sec) return;
    const isHidden = Boolean(state.hiddenSections?.[key]);
    sec.classList.toggle('hidden', isHidden);
    if (isHidden) {
      sec.style.flex = '';
      sec.style.minWidth = '';
      return;
    }

    const rail = sec.querySelector('.collapsed-rail');
    const body = sec.querySelector('.panel-body');
    const wrap = document.getElementById(BODY_WRAP_IDS[key]);
    const toggleBtn = sec.querySelector(`[data-toggle-collapse="${key}"]`);
    const isCollapsed = Boolean(state.collapsed[key]);

    if (isDesktop) {
      if (wrap) wrap.classList.remove('hidden');
      if (isCollapsed) {
        sec.classList.remove('flex-1', 'min-w-0');
        sec.classList.add('w-10', 'shrink-0');
        sec.style.flex = '0 0 40px';
        sec.style.minWidth = '40px';
        if (rail) {
          rail.classList.remove('hidden');
          rail.classList.add('grid');
        }
        if (body) body.classList.add('hidden');
      } else {
        const wt = Math.max(0.25, Number(state.sectionWeights?.[key]) || DEFAULT_SECTION_WEIGHTS[key] || 1);
        sec.classList.remove('flex-1', 'w-10', 'w-11', 'shrink-0');
        sec.classList.add('min-w-0');
        sec.style.flex = `${wt} 1 0px`;
        sec.style.minWidth = '230px';
        if (rail) {
          rail.classList.add('hidden');
          rail.classList.remove('grid');
        }
        if (body) body.classList.remove('hidden');
      }
    } else {
      sec.classList.add('flex-1', 'min-w-0');
      sec.classList.remove('w-10', 'w-11', 'shrink-0');
      sec.style.flex = '';
      sec.style.minWidth = '';
      if (rail) {
        rail.classList.add('hidden');
        rail.classList.remove('grid');
      }
      if (body) body.classList.remove('hidden');
      if (wrap) wrap.classList.toggle('hidden', isCollapsed);
    }

    if (toggleBtn) {
      toggleBtn.innerHTML = isCollapsed
        ? '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>'
        : '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20 12H4"/></svg>';
    }
  });

  rebuildSectionSplitters();
  syncHeaderSectionChips();
  syncPreviewScaleSoon();
  refreshOnboardingPositionIfOpen();
}

export function moveSectionRelative(key, dir) {
  const idx = state.sectionOrder.indexOf(key);
  const nextIdx = idx + dir;
  if (idx < 0 || nextIdx < 0 || nextIdx >= state.sectionOrder.length) return;
  const copy = [...state.sectionOrder];
  [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
  state.sectionOrder = copy;
  applySectionOrder();
  saveLocal(state);
}

export function resetSectionOrder() {
  state.sectionOrder = [...DEFAULT_SECTION_ORDER];
  state.sectionWeights = { ...DEFAULT_SECTION_WEIGHTS };
  state.hiddenSections = { sermon: false, bible: false, stage: false, praise: false };
  state.collapsed = { sermon: false, bible: false, stage: false, praise: true };
  applySectionOrder();
  applyPanelCollapseStates();
  saveLocal(state);
  showToast('Orden, visibilidad y tamaños restablecidos', 'success');
}

function clearDropHighlights() {
  document.querySelectorAll('.collapsible-panel').forEach((sec) => {
    sec.classList.remove('panel-dragging', 'panel-drop-before', 'panel-drop-after', 'panel-drop-top', 'panel-drop-bottom');
  });
}

function removeGhost(ghostEl) {
  if (ghostEl && ghostEl.parentNode) ghostEl.parentNode.removeChild(ghostEl);
}

export function bindLayoutEvents() {
  if (layoutAbortController) layoutAbortController.abort();
  layoutAbortController = new AbortController();
  const { signal } = layoutAbortController;
  suppressNextRailClick = false;
  resizeDrag = null;

  // Chips de sección en la barra superior (clic: colapsar/abrir; arrastre: reordenar)
  let suppressNextChipClick = false;
  const clearChipDropHints = () => {
    document.querySelectorAll('[data-header-section]').forEach((c) => {
      c.classList.remove('is-chip-dragging', 'is-chip-drop-before', 'is-chip-drop-after');
    });
  };

  document.querySelectorAll('[data-header-section]').forEach((chip) => {
    chip.addEventListener(
      'pointerdown',
      (e) => {
        if (e.button !== undefined && e.button !== 0) return;
        const srcKey = chip.dataset.headerSection;
        if (!srcKey) return;
        const startX = e.clientX || 0;
        let dragging = false;
        let targetKey = null;
        let dropPos = 'before';

        const onChipMove = (ev) => {
          const cx = ev.clientX || 0;
          if (!dragging) {
            if (Math.abs(cx - startX) < 6) return;
            dragging = true;
            document.body.classList.add('select-none');
          }
          clearChipDropHints();
          chip.classList.add('is-chip-dragging');
          const allChips = Array.from(document.querySelectorAll('[data-header-section]'));
          let hovered = null;
          for (const c of allChips) {
            if (c.dataset.headerSection === srcKey) continue;
            const r = c.getBoundingClientRect();
            if (cx >= r.left - 4 && cx <= r.right + 4) {
              hovered = c;
              break;
            }
          }
          if (hovered) {
            const r = hovered.getBoundingClientRect();
            dropPos = cx < r.left + r.width / 2 ? 'before' : 'after';
            targetKey = hovered.dataset.headerSection;
            hovered.classList.add(dropPos === 'before' ? 'is-chip-drop-before' : 'is-chip-drop-after');
          } else {
            targetKey = null;
          }
        };

        const cleanupChip = () => {
          window.removeEventListener('pointermove', onChipMove);
          window.removeEventListener('pointerup', onChipUp);
          window.removeEventListener('pointercancel', cleanupChip);
          clearChipDropHints();
          document.body.classList.remove('select-none');
        };

        const onChipUp = () => {
          cleanupChip();
          if (!dragging) return;
          suppressNextChipClick = true;
          setTimeout(() => {
            suppressNextChipClick = false;
          }, 120);
          if (targetKey && targetKey !== srcKey) {
            const next = state.sectionOrder.filter((k) => k !== srcKey);
            let insertIdx = next.indexOf(targetKey);
            if (dropPos === 'after') insertIdx += 1;
            next.splice(insertIdx, 0, srcKey);
            state.sectionOrder = next;
            applySectionOrder();
            saveLocal(state);
          }
        };

        window.addEventListener('pointermove', onChipMove, { signal });
        window.addEventListener('pointerup', onChipUp, { signal });
        window.addEventListener('pointercancel', cleanupChip, { signal });
      },
      { signal }
    );

    chip.addEventListener(
      'click',
      (e) => {
        if (suppressNextChipClick) {
          suppressNextChipClick = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        const key = chip.dataset.headerSection;
        if (state.hiddenSections?.[key]) {
          state.hiddenSections[key] = false;
          state.collapsed[key] = false;
          setFocusedSection(key);
        } else if (state.collapsed?.[key]) {
          state.collapsed[key] = false;
          setFocusedSection(key);
        } else {
          state.collapsed[key] = true;
        }
        applyPanelCollapseStates();
        renderSectionOrderSettings();
        saveLocal(state);
      },
      { signal }
    );
  });

  // Foco visual y contextual de teclado al dar clic en cualquier sección
  document.querySelectorAll('.collapsible-panel').forEach((sec) => {
    sec.addEventListener(
      'pointerdown',
      (e) => {
        if (e.target.closest('[data-toggle-collapse]')) return;
        setFocusedSection(sec.dataset.section);
      },
      { signal }
    );
  });
  setFocusedSection(state.activeFocusSection || 'bible');

  document.querySelectorAll('[data-toggle-collapse]').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        const key = btn.dataset.toggleCollapse;
        state.collapsed[key] = !state.collapsed[key];
        saveLocal(state);
        applyPanelCollapseStates();
      },
      { signal }
    );
  });

  document.querySelectorAll('[data-hide-section]').forEach((btn) => {
    btn.addEventListener(
      'click',
      (e) => {
        e.stopPropagation();
        const key = btn.dataset.hideSection;
        toggleSectionVisibility(key, false);
        showToast(`Sección "${SECTION_LABELS[key] || key}" ocultada. Restáurala arriba o en Configuración.`);
      },
      { signal }
    );
  });

  document.querySelectorAll('[data-expand]').forEach((rail) => {
    const expandAction = (e) => {
      if (suppressNextRailClick) {
        suppressNextRailClick = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.target.closest('[data-move-section]')) return;
      const key = rail.dataset.expand;
      state.collapsed[key] = false;
      setFocusedSection(key);
      saveLocal(state);
      applyPanelCollapseStates();
    };
    rail.addEventListener('click', expandAction, { signal });
    rail.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          expandAction(e);
        }
      },
      { signal }
    );
  });

  let drag = null;
  const grid = document.getElementById('workspaceGrid');
  const getSections = () => (grid ? Array.from(grid.querySelectorAll('.collapsible-panel')) : []);

  const beginPointerDrag = (e, key, isRail) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target.closest('button, input, select, textarea, label')) return;
    suppressNextRailClick = false;
    drag = {
      key,
      isRail,
      startX: e.clientX || 0,
      startY: e.clientY || 0,
      active: false,
      targetKey: null,
      dropPos: 'before',
      ghost: null
    };
  };

  getSections().forEach((sec) => {
    const key = sec.dataset.section;
    const grip = sec.querySelector('[data-drag-handle]');
    const rail = sec.querySelector('.collapsed-rail');
    if (grip) grip.addEventListener('pointerdown', (e) => beginPointerDrag(e, key, false), { signal });
    if (rail) rail.addEventListener('pointerdown', (e) => beginPointerDrag(e, key, true), { signal });
  });

  const onPointerMove = (e) => {
    if (resizeDrag) {
      const cx = e.clientX || 0;
      const dx = cx - resizeDrag.startX;
      const minW = Math.min(230, resizeDrag.totalPx * 0.35);
      const nextL = Math.max(minW, Math.min(resizeDrag.totalPx - minW, resizeDrag.wL + dx));
      const ratioL = nextL / Math.max(1, resizeDrag.totalPx);
      const wtL = Number((resizeDrag.totalWt * ratioL).toFixed(4));
      const wtR = Number(Math.max(0.25, resizeDrag.totalWt - wtL).toFixed(4));

      state.sectionWeights[resizeDrag.leftKey] = wtL;
      state.sectionWeights[resizeDrag.rightKey] = wtR;
      resizeDrag.leftSec.style.flex = `${wtL} 1 0px`;
      resizeDrag.rightSec.style.flex = `${wtR} 1 0px`;
      rescalePreviewStage();
      return;
    }

    if (!drag) return;
    const cx = e.clientX || 0;
    const cy = e.clientY || 0;

    if (!drag.active) {
      if (Math.hypot(cx - drag.startX, cy - drag.startY) < 6) return;
      drag.active = true;
      document.body.classList.add('select-none');
      const srcEl = document.getElementById(`section-${drag.key}`);
      if (srcEl) srcEl.classList.add('panel-dragging');

      const ghost = document.createElement('div');
      ghost.className =
        'fixed z-[90] pointer-events-none px-3 py-1.5 rounded-lg bg-alba-accent text-alba-accent-ink text-xs font-bold shadow-xl';
      ghost.textContent = `Mover: ${SECTION_LABELS[drag.key] || drag.key}`;
      document.body.appendChild(ghost);
      drag.ghost = ghost;
    }

    if (drag.ghost) {
      drag.ghost.style.left = `${cx + 12}px`;
      drag.ghost.style.top = `${cy + 12}px`;
    }

    const isDesktop = window.innerWidth >= 1024;
    const sections = getSections();
    let hovered = null;

    for (const sec of sections) {
      const r = sec.getBoundingClientRect();
      if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) {
        hovered = sec;
        break;
      }
    }

    clearDropHighlights();
    const srcEl = document.getElementById(`section-${drag.key}`);
    if (srcEl) srcEl.classList.add('panel-dragging');

    if (hovered && hovered.dataset.section !== drag.key) {
      const r = hovered.getBoundingClientRect();
      const ratio = isDesktop ? (cx - r.left) / Math.max(1, r.width) : (cy - r.top) / Math.max(1, r.height);
      const pos = ratio < 0.5 ? 'before' : 'after';
      drag.targetKey = hovered.dataset.section;
      drag.dropPos = pos;
      hovered.classList.add(
        isDesktop
          ? pos === 'before'
            ? 'panel-drop-before'
            : 'panel-drop-after'
          : pos === 'before'
            ? 'panel-drop-top'
            : 'panel-drop-bottom'
      );
    } else {
      drag.targetKey = null;
    }
  };

  const finishDrag = () => {
    if (resizeDrag) {
      resizeDrag.resizer.classList.remove('resizing');
      grid?.classList.remove('is-resizing');
      resizeDrag = null;
      document.body.classList.remove('select-none');
      saveLocal(state);
      syncPreviewScaleSoon();
      return;
    }
    if (!drag) return;
    const current = drag;
    drag = null;
    document.body.classList.remove('select-none');
    removeGhost(current.ghost);
    clearDropHighlights();
    if (!current.active) return;

    if (current.isRail) {
      suppressNextRailClick = true;
      setTimeout(() => {
        suppressNextRailClick = false;
      }, 150);
    }

    if (current.targetKey && current.targetKey !== current.key) {
      const next = state.sectionOrder.filter((k) => k !== current.key);
      let insertIdx = next.indexOf(current.targetKey);
      if (current.dropPos === 'after') insertIdx += 1;
      next.splice(insertIdx, 0, current.key);
      state.sectionOrder = next;
      applySectionOrder();
      saveLocal(state);
    }
  };

  window.addEventListener('pointermove', onPointerMove, { signal });
  window.addEventListener('pointerup', finishDrag, { signal });
  window.addEventListener('pointercancel', finishDrag, { signal });
}
