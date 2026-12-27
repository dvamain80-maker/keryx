document.addEventListener('contextmenu', (e) => e.preventDefault());
const params = new URLSearchParams(window.location.search);
const numEl = document.getElementById('idNum');
const nameEl = document.getElementById('idName');
const resEl = document.getElementById('idRes');
const badgeEl = document.getElementById('idBadge');
if (numEl) numEl.textContent = params.get('num') || '1';
if (nameEl) nameEl.textContent = params.get('name') || 'Pantalla';
if (resEl) resEl.textContent = params.get('res') || '';
if (badgeEl) {
  badgeEl.textContent = params.get('primary') === '1' ? 'Pantalla Principal' : 'Pantalla Secundaria';
}
