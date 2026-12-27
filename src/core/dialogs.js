import { closeDialogModal, openDialogModal } from './utils.js';

let activeDialogResolver = null;

function ensureDialogModal() {
  let modal = document.getElementById('appDialogModal');
  if (modal) return modal;

  modal = document.createElement('dialog');
  modal.id = 'appDialogModal';
  modal.className = 'alba-dialog w-[min(420px,94vw)] p-4 space-y-3';
  modal.setAttribute('aria-labelledby', 'appDialogTitle');
  modal.innerHTML = `
    <div class="flex items-center justify-between gap-2">
      <h2 id="appDialogTitle" class="text-sm font-bold text-alba-ink">Confirmar</h2>
      <button id="btnCloseAppDialog" type="button" aria-label="Cerrar" class="p-1 rounded-md text-alba-ink-3 hover:text-alba-ink">×</button>
    </div>
    <p id="appDialogMessage" class="text-xs text-alba-ink-2 leading-relaxed whitespace-pre-line"></p>
    <input id="appDialogInput" type="text" autocomplete="off" class="hidden w-full bg-alba-inset border border-alba-border rounded-lg px-3 py-1.5 text-xs text-alba-ink focus:border-alba-accent focus:outline-none" />
    <div class="flex justify-end gap-2 pt-1">
      <button id="btnCancelAppDialog" type="button" class="px-3 py-1.5 rounded-lg bg-alba-elevated border border-alba-border text-xs font-semibold">Cancelar</button>
      <button id="btnConfirmAppDialog" type="button" class="px-3 py-1.5 rounded-lg bg-alba-accent text-alba-accent-ink text-xs font-semibold">Aceptar</button>
    </div>
  `;
  document.body.appendChild(modal);
  return modal;
}

export function closeActiveAppDialog(fallbackResult = null) {
  if (typeof activeDialogResolver === 'function') {
    const fn = activeDialogResolver;
    activeDialogResolver = null;
    fn(fallbackResult);
  }
}

function openCustomDialog({
  mode = 'confirm',
  title = 'Alba',
  message = '',
  defaultValue = '',
  placeholder = '',
  confirmText = '',
  confirmLabel = '',
  cancelText = 'Cancelar',
  danger = false
}) {
  closeActiveAppDialog(mode === 'prompt' ? null : false);
  const modal = ensureDialogModal();
  const titleEl = modal.querySelector('#appDialogTitle');
  const msgEl = modal.querySelector('#appDialogMessage');
  const inputEl = modal.querySelector('#appDialogInput');
  const closeBtn = modal.querySelector('#btnCloseAppDialog');
  const cancelBtn = modal.querySelector('#btnCancelAppDialog');
  const confirmBtn = modal.querySelector('#btnConfirmAppDialog');

  if (titleEl) titleEl.textContent = title;
  if (msgEl) {
    msgEl.textContent = message;
    msgEl.classList.toggle('hidden', !message);
  }
  if (inputEl) {
    inputEl.classList.toggle('hidden', mode !== 'prompt');
    inputEl.value = defaultValue || '';
    inputEl.placeholder = placeholder || '';
  }
  if (cancelBtn) {
    cancelBtn.classList.toggle('hidden', mode === 'alert');
    cancelBtn.textContent = cancelText;
  }
  if (confirmBtn) {
    confirmBtn.textContent = confirmText || confirmLabel || 'Aceptar';
    confirmBtn.className = danger
      ? 'px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-xs font-semibold text-white'
      : 'px-3 py-1.5 rounded-lg bg-alba-accent hover:bg-alba-accent-hover text-xs font-semibold text-alba-accent-ink';
  }

  openDialogModal(modal);

  return new Promise((resolve) => {
    let settled = false;
    const cleanup = () => {
      modal.removeEventListener('cancel', onCancel);
      modal.removeEventListener('keydown', onKeyDown);
      closeBtn?.removeEventListener('click', onCancel);
      cancelBtn?.removeEventListener('click', onCancel);
      confirmBtn?.removeEventListener('click', onConfirm);
    };

    const finish = (val) => {
      if (settled) return;
      settled = true;
      activeDialogResolver = null;
      cleanup();
      closeDialogModal(modal);
      resolve(val);
    };

    const onCancel = (e) => {
      if (e && e.type === 'cancel') e.preventDefault();
      finish(mode === 'prompt' ? null : false);
    };
    const onConfirm = () => {
      finish(mode === 'prompt' ? (inputEl ? inputEl.value : '') : true);
    };
    const onKeyDown = (e) => {
      if (e.key === 'Enter' && (mode !== 'prompt' || document.activeElement === inputEl)) {
        e.preventDefault();
        e.stopPropagation();
        onConfirm();
      }
    };

    activeDialogResolver = (val) => finish(val);

    modal.addEventListener('cancel', onCancel);
    modal.addEventListener('keydown', onKeyDown);
    closeBtn?.addEventListener('click', onCancel);
    cancelBtn?.addEventListener('click', onCancel);
    confirmBtn?.addEventListener('click', onConfirm);

    if (mode === 'prompt' && inputEl) {
      inputEl.focus();
      inputEl.select?.();
    } else if (danger && cancelBtn && mode !== 'alert') {
      cancelBtn.focus();
    } else {
      confirmBtn?.focus();
    }
  });
}

export function showAppConfirm(opts = {}) {
  return openCustomDialog({ mode: 'confirm', ...opts });
}

export function showAppPrompt(opts = {}) {
  return openCustomDialog({ mode: 'prompt', ...opts });
}

export function showAppAlert(opts = {}) {
  return openCustomDialog({ mode: 'alert', ...opts });
}
