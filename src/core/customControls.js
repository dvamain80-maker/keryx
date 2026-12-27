import { closeAnimatedEl, openAnimatedEl } from './utils.js';

let activeDropdownEl = null;
let activeDropdownOwner = null;
let dropdownOpenedAt = 0;
let globalListenersBound = false;

export function closeCustomSelectDropdown({ returnFocus = false } = {}) {
  if (activeDropdownEl) {
    const el = activeDropdownEl;
    const owner = activeDropdownOwner;
    activeDropdownEl = null;
    activeDropdownOwner = null;
    if (owner) {
      owner.setAttribute('aria-expanded', 'false');
      if (returnFocus) owner.focus();
    }
    closeAnimatedEl(el, { remove: true });
  }
}

export function syncCustomSliderUI(rangeEl) {
  if (!rangeEl) return;
  const min = Number(rangeEl.min) || 0;
  const max = Number(rangeEl.max) || 100;
  const val = Number(rangeEl.value);
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
  rangeEl.style.setProperty('--range-pct', `${pct.toFixed(2)}%`);
  rangeEl.classList.add('alba-range');
}

export function syncCustomSelectUI(selectEl) {
  if (!selectEl) return;
  const btn = selectEl.nextElementSibling?.classList?.contains('alba-select-trigger')
    ? selectEl.nextElementSibling
    : null;
  if (!btn) return;
  const selectedOpt = selectEl.options[selectEl.selectedIndex] || selectEl.options[0];
  const labelEl = btn.querySelector('[data-alba-select-label]');
  if (labelEl) {
    labelEl.textContent = selectedOpt ? selectedOpt.textContent.trim() : '—';
  }
  const disabled = Boolean(selectEl.disabled);
  btn.setAttribute('aria-disabled', disabled ? 'true' : 'false');
  btn.tabIndex = disabled ? -1 : 0;
  btn.classList.toggle('opacity-50', disabled);
  btn.classList.toggle('cursor-not-allowed', disabled);
  btn.classList.toggle('pointer-events-none', disabled);
}

export function enhanceCustomSelect(selectEl) {
  if (!selectEl || selectEl.dataset.albaEnhanced === '1') {
    syncCustomSelectUI(selectEl);
    return;
  }
  selectEl.dataset.albaEnhanced = '1';
  selectEl.classList.add('hidden');
  selectEl.tabIndex = -1;
  selectEl.setAttribute('aria-hidden', 'true');

  const trigger = document.createElement('div');
  trigger.setAttribute('role', 'combobox');
  trigger.tabIndex = selectEl.disabled ? -1 : 0;

  const widthClasses = [
    selectEl.className.includes('w-full') ? 'w-full' : '',
    selectEl.className.includes('flex-1') ? 'flex-1' : '',
    selectEl.className.includes('mt-1') ? 'mt-1' : ''
  ]
    .filter(Boolean)
    .join(' ');

  const ariaLbl = selectEl.getAttribute('aria-label');
  if (ariaLbl) trigger.setAttribute('aria-label', ariaLbl);

  trigger.className = `alba-select-trigger inline-flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-[11px] font-medium min-w-0 ${widthClasses}`;
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.innerHTML = `
    <span data-alba-select-label class="truncate text-left flex-1 min-w-0"></span>
    <svg class="alba-select-chevron w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-150" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
      <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
    </svg>
  `;

  selectEl.insertAdjacentElement('afterend', trigger);
  syncCustomSelectUI(selectEl);

  // Conectar <label for="id"> con el trigger accesible
  if (selectEl.id) {
    document.querySelectorAll(`label[for="${selectEl.id}"]`).forEach((lbl) => {
      if (lbl.dataset.albaLabelBound === '1') return;
      lbl.dataset.albaLabelBound = '1';
      lbl.addEventListener('click', (e) => {
        e.preventDefault();
        trigger.focus();
      });
    });
  }

  const openMenu = () => {
    if (selectEl.disabled) return;
    if (activeDropdownOwner === trigger) {
      closeCustomSelectDropdown({ returnFocus: true });
      return;
    }
    closeCustomSelectDropdown();

    const menu = document.createElement('div');
    menu.className =
      'floating-context-menu alba-select-menu fixed z-[95] rounded-xl border bg-alba-panel border-alba-border-strong shadow-xl overflow-hidden box-border';

    const list = document.createElement('div');
    list.setAttribute('role', 'listbox');
    list.className = 'alba-select-list max-h-60 overflow-y-auto py-1';

    const optionEls = [];
    let focusedIdx = Math.max(0, selectEl.selectedIndex);

    const setFocusedOption = (nextIdx) => {
      if (!optionEls.length) return;
      focusedIdx = (nextIdx + optionEls.length) % optionEls.length;
      optionEls.forEach((el, idx) => {
        el.classList.toggle('bg-alba-hover', idx === focusedIdx && el.getAttribute('aria-selected') !== 'true');
      });
      optionEls[focusedIdx].focus({ preventScroll: true });
      optionEls[focusedIdx].scrollIntoView?.({ block: 'nearest' });
    };

    const opts = Array.from(selectEl.options);
    opts.forEach((opt, idx) => {
      const item = document.createElement('div');
      item.setAttribute('role', 'option');
      item.tabIndex = -1;
      const isSelected = selectEl.selectedIndex === idx;
      item.setAttribute('aria-selected', isSelected ? 'true' : 'false');
      item.className = `alba-select-option w-full text-left px-3 py-1.5 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer select-none focus:outline-none ${
        isSelected
          ? 'bg-alba-accent text-alba-accent-ink font-semibold'
          : 'text-alba-ink hover:bg-alba-hover'
      }`;
      const lbl = document.createElement('span');
      lbl.className = 'truncate';
      lbl.textContent = opt.textContent.trim();
      item.appendChild(lbl);
      if (isSelected) {
        const chk = document.createElement('span');
        chk.innerHTML =
          '<svg class="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>';
        item.appendChild(chk);
      }

      const chooseOption = () => {
        selectEl.value = opt.value;
        syncCustomSelectUI(selectEl);
        closeCustomSelectDropdown({ returnFocus: true });
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      };

      item.addEventListener('click', (e) => {
        e.stopPropagation();
        chooseOption();
      });
      item.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setFocusedOption(idx + 1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setFocusedOption(idx - 1);
        } else if (e.key === 'Home') {
          e.preventDefault();
          setFocusedOption(0);
        } else if (e.key === 'End') {
          e.preventDefault();
          setFocusedOption(optionEls.length - 1);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          chooseOption();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeCustomSelectDropdown({ returnFocus: true });
        }
      });

      list.appendChild(item);
      optionEls.push(item);
    });

    menu.appendChild(list);
    // Montar dentro del dialog si está dentro de un modal abierto (top-layer!)
    const parentDialog = trigger.closest('dialog[open]');
    (parentDialog || document.body).appendChild(menu);

    const r = trigger.getBoundingClientRect();
    const exactW = r.width > 0 ? Math.min(window.innerWidth - 16, Math.max(r.width, 110)) : 160;
    menu.style.width = `${exactW}px`;
    const mh = menu.offsetHeight || 160;
    menu.style.left = `${Math.max(8, Math.min(window.innerWidth - exactW - 8, r.left))}px`;
    menu.style.top = `${r.bottom + mh + 8 > window.innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4}px`;

    openAnimatedEl(menu);
    activeDropdownEl = menu;
    activeDropdownOwner = trigger;
    dropdownOpenedAt = Date.now();
    trigger.setAttribute('aria-expanded', 'true');
    setFocusedOption(focusedIdx);
  };

  trigger.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openMenu();
  });
  trigger.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      openMenu();
    } else if (e.key === 'Escape') {
      closeCustomSelectDropdown();
    }
  });

  if (selectEl.dataset.albaSelectBound !== '1') {
    selectEl.dataset.albaSelectBound = '1';
    selectEl.addEventListener('click', (e) => e.stopPropagation());
    selectEl.addEventListener('change', () => syncCustomSelectUI(selectEl));
  }
}

export function enhanceAllCustomControls(root = document) {
  if (!globalListenersBound && typeof document !== 'undefined') {
    globalListenersBound = true;
    document.addEventListener('click', (e) => {
      if (e.target?.tagName === 'SELECT') return;
      if (!e.target.closest('.alba-select-trigger') && !e.target.closest('.alba-select-menu')) {
        closeCustomSelectDropdown();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeCustomSelectDropdown();
    });
    window.addEventListener('resize', () => closeCustomSelectDropdown());
    document.addEventListener(
      'scroll',
      (e) => {
        if (!activeDropdownEl) return;
        if (Date.now() - dropdownOpenedAt < 180) return;
        const target = e.target;
        if (target?.classList?.contains?.('alba-select-list') || target?.closest?.('.alba-select-list')) {
          return;
        }
        closeCustomSelectDropdown();
      },
      true
    );
  }

  root.querySelectorAll('select').forEach((sel) => enhanceCustomSelect(sel));
  root.querySelectorAll('input[type="range"]').forEach((rng) => {
    if (rng.dataset.albaRangeBound !== '1') {
      rng.dataset.albaRangeBound = '1';
      rng.addEventListener('input', () => syncCustomSliderUI(rng));
      rng.addEventListener('change', () => syncCustomSliderUI(rng));
    }
    syncCustomSliderUI(rng);
  });
}

export function syncAllCustomControls(root = document) {
  root.querySelectorAll('select[data-alba-enhanced="1"]').forEach((sel) => syncCustomSelectUI(sel));
  root.querySelectorAll('input[type="range"]').forEach((rng) => syncCustomSliderUI(rng));
}
