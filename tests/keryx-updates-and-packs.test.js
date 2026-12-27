import { describe, it, expect, beforeEach } from 'vitest';
import JSZip from 'jszip';
import fs from 'fs';
import path from 'path';

import { state } from '../src/core/state.js';
import { isSafeZipEntryPath, parseBiblePackZip } from '../src/modules/biblePack.js';
import { handleBiblePackZipImport, parseBibleJsonObject } from '../src/modules/bible.js';
import { bindUpdaterEvents, checkForUpdates, installUpdateFromLocalFile } from '../src/modules/updater.js';

const rootDir = path.resolve(import.meta.dirname, '..');
const indexHtml = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');

describe('Keryx — Paquetes de Biblias (.ZIP) y Actualizador', () => {
  beforeEach(() => {
    localStorage.clear();
    document.open();
    document.write(indexHtml);
    document.close();
    state.versions = [];
    state.selectedVersionIds = [];
    state.autoCheckUpdates = false;
  });

  it('valida rutas seguras dentro de archivos ZIP', () => {
    expect(isSafeZipEntryPath('RVR1960.json')).toBe(true);
    expect(isSafeZipEntryPath('bibles/NVI.json')).toBe(true);
    expect(isSafeZipEntryPath('../evil.json')).toBe(false);
    expect(isSafeZipEntryPath('/abs/path.json')).toBe(false);
    expect(isSafeZipEntryPath('C:\\Windows\\win.json')).toBe(false);
    expect(isSafeZipEntryPath('__MACOSX/._RVR.json')).toBe(false);
  });

  it('importa múltiples Biblias desde un .ZIP con manifest.json y omite entradas inválidas', async () => {
    const zip = new JSZip();
    zip.file(
      'manifest.json',
      JSON.stringify([
        { id: 'v1', short: 'T1', name: 'Test 1', fullName: 'Traducción Prueba 1', language: 'es', fileName: 'T1.json' },
        { id: 'v2', short: 'T2', name: 'Test 2', fullName: 'Traducción Prueba 2', language: 'en', fileName: 'T2.json' }
      ])
    );
    zip.file('T1.json', JSON.stringify({ books: { Juan: { '3': { '16': 'Porque de tal manera amó Dios...' } } } }));
    zip.file('bibles/T2.json', JSON.stringify({ books: { John: { '3': { '16': 'For God so loved the world...' } } } }));
    zip.file('rota.json', '{ invalid json');
    zip.file('vacia.json', JSON.stringify({ id: 'empty', name: 'Empty', books: {} }));
    zip.file('notas.txt', 'ignorar');

    const buffer = await zip.generateAsync({ type: 'arraybuffer' });
    const parsed = await parseBiblePackZip(buffer, parseBibleJsonObject);
    expect(parsed.items).toHaveLength(2);
    expect(parsed.items[0].name).toBe('T1');
    expect(parsed.items[1].language).toBe('en');
    expect(parsed.skipped.length).toBe(2);

    const res = await handleBiblePackZipImport(buffer);
    expect(res.imported).toEqual(['T1', 'T2']);
    expect(state.versions).toHaveLength(2);
    expect(document.getElementById('biblePackImportStatus').textContent).toContain('2 importada(s)');

    // Reimportar actualiza sin duplicar
    const res2 = await handleBiblePackZipImport(buffer);
    expect(res2.updated).toEqual(['T1', 'T2']);
    expect(state.versions).toHaveLength(2);
  });

  it('muestra mensajes claros en modo web y persiste preferencia de comprobación automática', async () => {
    bindUpdaterEvents();
    const statusEl = document.getElementById('updateStatusMsg');
    const chk = document.getElementById('cfgAutoCheckUpdates');

    expect(chk.checked).toBe(false);
    chk.checked = true;
    chk.dispatchEvent(new Event('change'));
    expect(state.autoCheckUpdates).toBe(true);

    await checkForUpdates({ silent: false });
    expect(statusEl.textContent).toContain('escritorio');

    const offlineRes = await installUpdateFromLocalFile();
    expect(offlineRes).toBe(false);
    expect(statusEl.textContent).toContain('.exe');
  });
});
