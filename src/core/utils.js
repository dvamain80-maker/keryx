export function normalize(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function debounce(fn, waitMs = 150) {
  let timer = null;
  const wrapped = (...args) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      fn(...args);
    }, waitMs);
  };
  wrapped.cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };
  return wrapped;
}

export function rafThrottle(fn) {
  let scheduled = false;
  return (...args) => {
    if (scheduled) return;
    scheduled = true;
    const run = () => {
      scheduled = false;
      fn(...args);
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(run);
    } else {
      setTimeout(run, 16);
    }
  };
}

export function resolveCorners(cfg) {
  const valid = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
  const src = cfg?.corners && typeof cfg.corners === 'object' ? cfg.corners : null;
  const out = {
    header: {
      enabled: src?.header ? Boolean(src.header.enabled) : Boolean(cfg?.headerEnabled),
      corner: valid.includes(src?.header?.corner)
        ? src.header.corner
        : cfg?.headerPos === 'right'
          ? 'top-right'
          : 'top-left',
      text: String(src?.header?.text ?? cfg?.headerText ?? '')
    },
    timer: {
      enabled: src?.timer ? Boolean(src.timer.enabled) : Boolean(cfg?.timerWithVerse),
      corner: valid.includes(src?.timer?.corner)
        ? src.timer.corner
        : valid.includes(cfg?.timerPos)
          ? cfg.timerPos
          : 'top-right'
    },
    version: {
      enabled: src?.version ? Boolean(src.version.enabled) : true,
      corner: valid.includes(src?.version?.corner) ? src.version.corner : 'bottom-left'
    },
    footer: {
      enabled: src?.footer ? Boolean(src.footer.enabled) : Boolean(cfg?.footerEnabled),
      corner: valid.includes(src?.footer?.corner)
        ? src.footer.corner
        : cfg?.footerPos === 'left'
          ? 'bottom-left'
          : 'bottom-right',
      text: String(src?.footer?.text ?? cfg?.footerText ?? '')
    }
  };

  // Garantizar 4 esquinas únicas si hubo colisión heredada
  const used = new Set();
  ['header', 'timer', 'version', 'footer'].forEach((key) => {
    if (used.has(out[key].corner)) {
      const free = valid.find((c) => !used.has(c));
      if (free) out[key].corner = free;
    }
    used.add(out[key].corner);
  });
  return out;
}

export function formatClock(sec) {
  const neg = sec < 0;
  const abs = Math.abs(sec);
  return `${neg ? '-' : ''}${String(Math.floor(abs / 60)).padStart(2, '0')}:${String(abs % 60).padStart(2, '0')}`;
}

export function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

export function fmtSize(bytes) {
  return bytes > 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function showToast(msg, tone = 'default') {
  const box = document.getElementById('toastContainer');
  if (!box) return;
  const styles = {
    default: 'bg-alba-panel text-alba-ink border-alba-border-strong',
    success: 'bg-alba-accent text-alba-accent-ink border-alba-accent',
    warning: 'bg-amber-800 text-amber-50 border-amber-700',
    error: 'bg-red-800 text-red-50 border-red-700'
  };
  const el = document.createElement('div');
  el.className = `pointer-events-auto px-3 py-2 rounded-lg border text-xs font-medium shadow-lg transition-all duration-200 opacity-0 translate-y-1 ${styles[tone] || styles.default}`;
  el.textContent = msg;
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.remove('opacity-0', 'translate-y-1'));
  setTimeout(() => {
    el.classList.add('opacity-0', 'translate-y-1');
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

export function copyToClipboard(text) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(
      () => showToast('Copiado al portapapeles', 'success'),
      () => fallbackCopy(text)
    );
    return;
  }
  fallbackCopy(text);
}

function fallbackCopy(text) {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast('Copiado al portapapeles', 'success');
  } catch {
    showToast('No se pudo copiar', 'error');
  }
}

export function downloadJson(filename, obj) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const STAGE_FONT_OPTIONS = [
  { value: 'serif', label: 'Merriweather', css: "'Merriweather', Georgia, serif" },
  { value: 'sans', label: 'Inter', css: "'Inter', system-ui, sans-serif" },
  { value: 'display', label: 'Playfair Display', css: "'Playfair Display', Georgia, serif" },
  { value: 'lora', label: 'Lora', css: "'Lora', Georgia, serif" },
  { value: 'libre-baskerville', label: 'Libre Baskerville', css: "'Libre Baskerville', Georgia, serif" },
  { value: 'crimson-pro', label: 'Crimson Pro', css: "'Crimson Pro', Georgia, serif" },
  { value: 'eb-garamond', label: 'EB Garamond', css: "'EB Garamond', Garamond, Georgia, serif" },
  { value: 'cinzel', label: 'Cinzel', css: "'Cinzel', Georgia, serif" },
  { value: 'roboto', label: 'Roboto', css: "'Roboto', Arial, sans-serif" },
  { value: 'open-sans', label: 'Open Sans', css: "'Open Sans', 'Segoe UI', sans-serif" },
  { value: 'montserrat', label: 'Montserrat', css: "'Montserrat', 'Segoe UI', sans-serif" },
  { value: 'lato', label: 'Lato', css: "'Lato', 'Segoe UI', sans-serif" },
  { value: 'poppins', label: 'Poppins', css: "'Poppins', 'Segoe UI', sans-serif" },
  { value: 'oswald', label: 'Oswald', css: "'Oswald', 'Arial Narrow', sans-serif" },
  { value: 'georgia', label: 'Georgia', css: "Georgia, 'Times New Roman', serif" },
  { value: 'cambria', label: 'Cambria', css: 'Cambria, Georgia, serif' },
  { value: 'calibri', label: 'Calibri', css: "Calibri, 'Segoe UI', sans-serif" },
  { value: 'candara', label: 'Candara', css: "Candara, 'Segoe UI', sans-serif" },
  { value: 'constantia', label: 'Constantia', css: 'Constantia, Georgia, serif' },
  { value: 'garamond', label: 'Garamond', css: 'Garamond, Georgia, serif' },
  { value: 'segoe-ui', label: 'Segoe UI', css: "'Segoe UI', system-ui, sans-serif" },
  { value: 'arial', label: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { value: 'verdana', label: 'Verdana', css: 'Verdana, Geneva, sans-serif' },
  { value: 'trebuchet', label: 'Trebuchet MS', css: "'Trebuchet MS', 'Segoe UI', sans-serif" }
];

const STAGE_FONT_MAP = new Map(STAGE_FONT_OPTIONS.map((opt) => [opt.value, opt.css]));

export function getFontFamilyCss(key) {
  return STAGE_FONT_MAP.get(key) || "'Merriweather', Georgia, serif";
}

export function detectMonitorAspectRatio(monitor) {
  const w = Number(monitor?.width) || 0;
  const h = Number(monitor?.height) || 0;
  if (w <= 0 || h <= 0) return '16:9';
  const ratio = w / h;
  const known = [
    ['16:9', 16 / 9],
    ['16:10', 16 / 10],
    ['4:3', 4 / 3],
    ['21:9', 21 / 9],
    ['1:1', 1],
    ['9:16', 9 / 16]
  ];
  let best = null;
  let bestDiff = Infinity;
  for (const [label, target] of known) {
    const diff = Math.abs(ratio - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = label;
    }
  }
  if (best && bestDiff <= 0.08) return best;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const g = gcd(Math.round(w), Math.round(h)) || 1;
  return `${Math.round(w / g)}:${Math.round(h / g)}`;
}

export function getEffectiveAspectRatio(stageCfg, monitor) {
  const raw = stageCfg?.aspectRatio;
  if (!raw || raw === 'auto') {
    return detectMonitorAspectRatio(monitor);
  }
  return raw;
}

export function getAspectRatioCss(ratioStr) {
  const map = { '16:9': '16 / 9', '4:3': '4 / 3', '16:10': '16 / 10', '21:9': '21 / 9', '1:1': '1 / 1', '9:16': '9 / 16' };
  if (map[ratioStr]) return map[ratioStr];
  const [w, h] = String(ratioStr || '16:9').split(':').map(Number);
  return w && h ? `${w} / ${h}` : '16 / 9';
}

export function getNumericAspect(ratioStr) {
  const [w, h] = (ratioStr || '16:9').split(':').map(Number);
  return w && h ? w / h : 16 / 9;
}

export function computeBackgroundCss(cfg) {
  if (cfg.bgMode === 'solid') return cfg.solidColor;
  if (cfg.bgMode === 'gradient') {
    return `linear-gradient(${cfg.gradAngle}deg, ${cfg.gradColor1} 0%, ${cfg.gradColor2} 100%)`;
  }
  return '#111111';
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function isJsdomEnv() {
  return typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent || '');
}

const closingTimers = new WeakMap();

export function openDialogModal(dialogEl) {
  if (!dialogEl) return;
  if (dialogEl.tagName !== 'DIALOG') {
    openAnimatedEl(dialogEl);
    return;
  }
  if (!dialogEl.open) {
    if (typeof dialogEl.showModal === 'function') {
      try {
        dialogEl.showModal();
      } catch {
        dialogEl.setAttribute('open', '');
      }
    } else {
      dialogEl.setAttribute('open', '');
    }
  }
  bindDialogLightDismissFallback(dialogEl);
}

export function closeDialogModal(dialogEl) {
  if (!dialogEl) return;
  if (dialogEl.tagName !== 'DIALOG') {
    closeAnimatedEl(dialogEl);
    return;
  }
  if (dialogEl.open || dialogEl.hasAttribute('open')) {
    if (typeof dialogEl.close === 'function') {
      try {
        dialogEl.close();
      } catch {
        dialogEl.removeAttribute('open');
      }
    } else {
      dialogEl.removeAttribute('open');
    }
  }
}

export function isDialogOpen(dialogEl) {
  if (!dialogEl) return false;
  if (dialogEl.tagName === 'DIALOG') {
    return Boolean(dialogEl.open || dialogEl.hasAttribute('open'));
  }
  return !dialogEl.classList.contains('hidden');
}

function bindDialogLightDismissFallback(dialogEl) {
  if (!dialogEl || dialogEl.dataset.ldBound === '1') return;
  if (dialogEl.getAttribute('closedby') !== 'any') return;
  if (typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype) return;

  dialogEl.dataset.ldBound = '1';
  const outside = (e) => {
    const r = dialogEl.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialogEl.addEventListener('pointerdown', (e) => {
    pressedOutside = outside(e);
  });
  dialogEl.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e)) closeDialogModal(dialogEl);
  });
}

export function openAnimatedEl(el) {
  if (!el) return;
  if (el.tagName === 'DIALOG') {
    openDialogModal(el);
    return;
  }
  const prevTimer = closingTimers.get(el);
  if (prevTimer) {
    clearTimeout(prevTimer);
    closingTimers.delete(el);
  }
  el.classList.remove('is-closing', 'hidden');
}

export function closeAnimatedEl(el, { remove = false } = {}) {
  if (!el) return;
  if (el.tagName === 'DIALOG') {
    closeDialogModal(el);
    if (remove) el.remove();
    return;
  }
  const prevTimer = closingTimers.get(el);
  if (prevTimer) {
    clearTimeout(prevTimer);
    closingTimers.delete(el);
  }
  if (el.classList.contains('hidden')) {
    if (remove) el.remove();
    return;
  }
  if (isJsdomEnv()) {
    el.classList.remove('is-closing');
    if (remove) el.remove();
    else el.classList.add('hidden');
    return;
  }
  el.classList.add('is-closing');
  const t = setTimeout(() => {
    closingTimers.delete(el);
    el.classList.remove('is-closing');
    if (remove) el.remove();
    else el.classList.add('hidden');
  }, 125);
  closingTimers.set(el, t);
}

let openMenuEl = null;

export function closeFloatingMenu() {
  if (openMenuEl) {
    const el = openMenuEl;
    openMenuEl = null;
    closeAnimatedEl(el, { remove: true });
  }
}

export function openFloatingMenu(anchor, items) {
  if (openMenuEl) {
    openMenuEl.remove();
    openMenuEl = null;
  }
  const menu = document.createElement('div');
  menu.className = 'floating-context-menu fixed z-[95] min-w-[172px] py-1 rounded-xl border bg-alba-panel border-alba-border-strong shadow-xl';
  items.forEach((it) => {
    if (it.divider) {
      const hr = document.createElement('div');
      hr.className = 'my-1 border-t border-alba-border';
      menu.appendChild(hr);
      return;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `w-full text-left px-3 py-1.5 text-xs font-medium flex items-center gap-2 ${
      it.danger
        ? 'text-alba-danger hover:bg-alba-danger-soft'
        : 'text-alba-ink hover:bg-alba-hover'
    }`;
    if (it.icon) {
      const iconSpan = document.createElement('span');
      iconSpan.className = 'inline-flex items-center justify-center opacity-80 shrink-0';
      iconSpan.innerHTML = it.icon;
      btn.appendChild(iconSpan);
    }
    const lblSpan = document.createElement('span');
    lblSpan.className = 'truncate';
    lblSpan.textContent = it.label;
    btn.appendChild(lblSpan);

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeFloatingMenu();
      it.run();
    });
    menu.appendChild(btn);
  });
  document.body.appendChild(menu);
  const mw = menu.offsetWidth || 180;
  const mh = menu.offsetHeight || 160;
  let targetLeft = 8;
  let targetTop = 8;
  if (anchor && typeof anchor.getBoundingClientRect === 'function') {
    const r = anchor.getBoundingClientRect();
    targetLeft = r.right - mw;
    targetTop = r.bottom + mh + 8 > window.innerHeight ? r.top - mh - 4 : r.bottom + 4;
  } else if (anchor && typeof anchor.clientX === 'number' && typeof anchor.clientY === 'number') {
    targetLeft = anchor.clientX + mw + 8 > window.innerWidth ? anchor.clientX - mw : anchor.clientX;
    targetTop = anchor.clientY + mh + 8 > window.innerHeight ? anchor.clientY - mh : anchor.clientY;
  }
  menu.style.left = `${Math.max(8, Math.min(window.innerWidth - mw - 8, targetLeft))}px`;
  menu.style.top = `${Math.max(8, Math.min(window.innerHeight - mh - 8, targetTop))}px`;
  openMenuEl = menu;
}
