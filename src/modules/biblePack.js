import JSZip from 'jszip';

const MAX_PACK_ENTRIES = 100;
const MAX_ENTRY_BYTES = 50 * 1024 * 1024;

export function isSafeZipEntryPath(entryName) {
  const raw = String(entryName || '');
  if (!raw || raw.includes('\0')) return false;
  const normalized = raw.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return false;
  if (normalized.startsWith('__MACOSX/') || normalized.includes('/__MACOSX/')) return false;
  const parts = normalized.split('/');
  if (parts.some((seg) => seg === '..' || seg === '.')) return false;
  return true;
}

function getBaseFileName(entryName) {
  const parts = String(entryName || '').replace(/\\/g, '/').split('/');
  return parts[parts.length - 1] || '';
}

function countBooksAndVerses(books) {
  if (!books || typeof books !== 'object') return { booksCount: 0, versesCount: 0 };
  let booksCount = 0;
  let versesCount = 0;
  for (const chMap of Object.values(books)) {
    if (!chMap || typeof chMap !== 'object') continue;
    let bookHasVerse = false;
    for (const vMap of Object.values(chMap)) {
      if (!vMap || typeof vMap !== 'object') continue;
      const n = Object.keys(vMap).length;
      if (n > 0) {
        bookHasVerse = true;
        versesCount += n;
      }
    }
    if (bookHasVerse) booksCount += 1;
  }
  return { booksCount, versesCount };
}

/**
 * Lee un archivo .zip que contenga uno o más archivos .json de Biblias
 * (y opcionalmente un manifest.json con metadatos).
 */
export async function parseBiblePackZip(input, parseBibleJsonFn) {
  const zip = await JSZip.loadAsync(input);
  const allEntries = Object.values(zip.files);
  const items = [];
  const skipped = [];

  if (allEntries.length > MAX_PACK_ENTRIES * 3) {
    throw new Error('El paquete ZIP contiene demasiados archivos.');
  }

  // Cargar manifest.json opcional para enriquecer nombres/idiomas
  const manifestByFile = new Map();
  const manifestEntry = allEntries.find(
    (entry) =>
      !entry.dir &&
      isSafeZipEntryPath(entry.name) &&
      getBaseFileName(entry.name).toLowerCase() === 'manifest.json'
  );
  if (manifestEntry) {
    try {
      const rawManifest = await manifestEntry.async('string');
      const parsedManifest = JSON.parse(rawManifest);
      if (Array.isArray(parsedManifest)) {
        for (const m of parsedManifest) {
          if (m && typeof m === 'object' && m.fileName) {
            manifestByFile.set(getBaseFileName(m.fileName).toLowerCase(), m);
          }
        }
      }
    } catch {
      skipped.push({ file: manifestEntry.name, reason: 'manifest.json inválido (se omitió)' });
    }
  }

  let scanned = 0;
  for (const entry of allEntries) {
    if (entry.dir) continue;
    if (!isSafeZipEntryPath(entry.name)) {
      skipped.push({ file: entry.name, reason: 'Ruta insegura omitida' });
      continue;
    }
    const baseName = getBaseFileName(entry.name);
    if (!baseName.toLowerCase().endsWith('.json')) continue;
    if (baseName.toLowerCase() === 'manifest.json') continue;

    scanned += 1;
    if (scanned > MAX_PACK_ENTRIES) {
      skipped.push({ file: entry.name, reason: `Excede el límite de ${MAX_PACK_ENTRIES} Biblias por paquete` });
      continue;
    }

    try {
      const rawBytes = await entry.async('uint8array');
      if (rawBytes.byteLength > MAX_ENTRY_BYTES) {
        skipped.push({ file: baseName, reason: 'Excede el tamaño máximo de 50 MB' });
        continue;
      }
      const text = new TextDecoder('utf-8').decode(rawBytes);
      const parsed = JSON.parse(text);
      const meta = manifestByFile.get(baseName.toLowerCase()) || {};
      const fallbackName = meta.short || meta.name || baseName.replace(/\.json$/i, '');
      const versionObj = parseBibleJsonFn(parsed, fallbackName, {
        id: parsed?.id || meta.id,
        language: meta.language || parsed?.language || ''
      });
      if (meta.fullName && !versionObj.fullName) versionObj.fullName = meta.fullName;
      if (meta.language && !versionObj.language) versionObj.language = meta.language;

      const { booksCount, versesCount } = countBooksAndVerses(versionObj.books);
      if (booksCount === 0 || versesCount === 0) {
        skipped.push({ file: baseName, reason: 'No contiene libros ni versículos válidos' });
        continue;
      }
      items.push(versionObj);
    } catch (err) {
      skipped.push({ file: baseName, reason: err?.message || 'JSON inválido' });
    }
  }

  return { items, skipped };
}
