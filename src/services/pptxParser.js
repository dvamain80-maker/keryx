import JSZip from 'jszip';

const MIME_MAP = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  bmp: 'image/bmp',
  svg: 'image/svg+xml'
};

const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const DEFAULT_SLIDE_W_EMU = 9144000;
const DEFAULT_SLIDE_H_EMU = 6858000;

function getMimeFromPath(filePath) {
  const ext = (filePath.split('.').pop() || '').toLowerCase();
  return MIME_MAP[ext] || 'image/png';
}

function getAttr(el, name, nsUri = null) {
  if (!el) return '';
  if (nsUri && typeof el.getAttributeNS === 'function') {
    const v = el.getAttributeNS(nsUri, name);
    if (v) return v;
  }
  return el.getAttribute(name) || el.getAttribute(`r:${name}`) || '';
}

function findDescendantsByLocalName(root, localName) {
  const out = [];
  if (!root) return out;
  const walk = (node) => {
    if (!node || !node.childNodes) return;
    for (let i = 0; i < node.childNodes.length; i++) {
      const ch = node.childNodes[i];
      if (ch.nodeType === 1) {
        if (ch.localName === localName) out.push(ch);
        walk(ch);
      }
    }
  };
  walk(root);
  return out;
}

function findDirectChildByLocalName(root, localName) {
  if (!root || !root.childNodes) return null;
  for (let i = 0; i < root.childNodes.length; i++) {
    const ch = root.childNodes[i];
    if (ch.nodeType === 1 && ch.localName === localName) return ch;
  }
  return null;
}

function findDirectChildrenByLocalName(root, localName) {
  const out = [];
  if (!root || !root.childNodes) return out;
  for (let i = 0; i < root.childNodes.length; i++) {
    const ch = root.childNodes[i];
    if (ch.nodeType === 1 && ch.localName === localName) out.push(ch);
  }
  return out;
}

function getZipDir(zipPath) {
  const idx = zipPath.lastIndexOf('/');
  return idx >= 0 ? zipPath.slice(0, idx) : '';
}

function getRelsPathForPart(partPath) {
  const idx = partPath.lastIndexOf('/');
  const dir = idx >= 0 ? partPath.slice(0, idx) : '';
  const file = idx >= 0 ? partPath.slice(idx + 1) : partPath;
  return dir ? `${dir}/_rels/${file}.rels` : `_rels/${file}.rels`;
}

function resolveZipTarget(baseDir, target) {
  if (!target) return '';
  if (target.startsWith('/')) return target.slice(1);
  const parts = baseDir.split('/').filter(Boolean);
  const segs = target.split('/');
  for (const s of segs) {
    if (s === '..') parts.pop();
    else if (s && s !== '.') parts.push(s);
  }
  return parts.join('/');
}

function parseRelsMap(relsXmlText, baseDir, Parser) {
  const map = new Map();
  if (!relsXmlText) return map;
  const doc = new Parser().parseFromString(relsXmlText, 'application/xml');
  const rels = findDescendantsByLocalName(doc.documentElement, 'Relationship');
  for (const rel of rels) {
    const id = getAttr(rel, 'Id');
    const target = getAttr(rel, 'Target');
    const type = getAttr(rel, 'Type');
    const targetMode = getAttr(rel, 'TargetMode');
    if (id && target && targetMode !== 'External') {
      map.set(id, { path: resolveZipTarget(baseDir, target), type });
    }
  }
  return map;
}

function parseThemeColors(themeXml, Parser) {
  const colors = {
    dk1: '#000000',
    lt1: '#FFFFFF',
    dk2: '#1F2937',
    lt2: '#F3F4F6',
    tx1: '#000000',
    bg1: '#FFFFFF',
    tx2: '#1F2937',
    bg2: '#F3F4F6'
  };
  if (!themeXml) return colors;
  const doc = new Parser().parseFromString(themeXml, 'application/xml');
  const clrScheme = findDescendantsByLocalName(doc.documentElement, 'clrScheme')[0];
  if (!clrScheme) return colors;
  for (let i = 0; i < clrScheme.childNodes.length; i++) {
    const ch = clrScheme.childNodes[i];
    if (ch.nodeType !== 1) continue;
    const key = ch.localName;
    const srgb = findDirectChildByLocalName(ch, 'srgbClr') || findDescendantsByLocalName(ch, 'srgbClr')[0];
    const sys = findDirectChildByLocalName(ch, 'sysClr') || findDescendantsByLocalName(ch, 'sysClr')[0];
    let hex = null;
    if (srgb) {
      const v = getAttr(srgb, 'val');
      if (/^[0-9A-Fa-f]{6}$/.test(v)) hex = `#${v}`;
    } else if (sys) {
      const v = getAttr(sys, 'lastClr');
      if (/^[0-9A-Fa-f]{6}$/.test(v)) hex = `#${v}`;
    }
    if (hex) colors[key] = hex;
  }
  colors.tx1 = colors.dk1;
  colors.bg1 = colors.lt1;
  colors.tx2 = colors.dk2;
  colors.bg2 = colors.lt2;
  return colors;
}

function applyColorTransforms(hex, colorNode) {
  let r = parseInt(hex.slice(1, 3), 16);
  let g = parseInt(hex.slice(3, 5), 16);
  let b = parseInt(hex.slice(5, 7), 16);

  const tintEl = findDirectChildByLocalName(colorNode, 'tint');
  if (tintEl) {
    const t = Math.max(0, Math.min(1, Number(getAttr(tintEl, 'val') || 100000) / 100000));
    r = Math.round(r * t + 255 * (1 - t));
    g = Math.round(g * t + 255 * (1 - t));
    b = Math.round(b * t + 255 * (1 - t));
  }
  const shadeEl = findDirectChildByLocalName(colorNode, 'shade');
  if (shadeEl) {
    const s = Math.max(0, Math.min(1, Number(getAttr(shadeEl, 'val') || 100000) / 100000));
    r = Math.round(r * s);
    g = Math.round(g * s);
    b = Math.round(b * s);
  }
  const lumModEl = findDirectChildByLocalName(colorNode, 'lumMod');
  const lumOffEl = findDirectChildByLocalName(colorNode, 'lumOff');
  if (lumModEl || lumOffEl) {
    const m = lumModEl ? Number(getAttr(lumModEl, 'val') || 100000) / 100000 : 1;
    const o = lumOffEl ? Number(getAttr(lumOffEl, 'val') || 0) / 100000 : 0;
    r = Math.max(0, Math.min(255, Math.round(r * m + 255 * o)));
    g = Math.max(0, Math.min(255, Math.round(g * m + 255 * o)));
    b = Math.max(0, Math.min(255, Math.round(b * m + 255 * o)));
  }

  const toHex = (n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function resolveColorFromFill(fillNode, themeColors) {
  if (!fillNode) return null;
  const srgb = findDirectChildByLocalName(fillNode, 'srgbClr') || findDescendantsByLocalName(fillNode, 'srgbClr')[0];
  if (srgb) {
    const val = getAttr(srgb, 'val');
    if (/^[0-9A-Fa-f]{6}$/.test(val)) return applyColorTransforms(`#${val.toUpperCase()}`, srgb);
  }
  const scheme = findDirectChildByLocalName(fillNode, 'schemeClr') || findDescendantsByLocalName(fillNode, 'schemeClr')[0];
  if (scheme) {
    const key = getAttr(scheme, 'val');
    const base = themeColors[key];
    if (base) return applyColorTransforms(base, scheme);
  }
  return null;
}

function parseBackground(doc, relsMap, themeColors) {
  const cSld = findDirectChildByLocalName(doc.documentElement, 'cSld') || doc.documentElement;
  const bgNode = findDirectChildByLocalName(cSld, 'bg') || findDescendantsByLocalName(doc.documentElement, 'bg')[0];
  if (!bgNode) return null;

  const bgPr = findDirectChildByLocalName(bgNode, 'bgPr');
  const bgRef = findDirectChildByLocalName(bgNode, 'bgRef');
  if (bgRef && !bgPr) {
    const col = resolveColorFromFill(bgRef, themeColors);
    return col ? { bgColor: col, bgGradient: null, bgMediaPath: null, bgOpacity: 1 } : null;
  }
  if (!bgPr) return null;

  let bgColor = null;
  let bgGradient = null;
  let bgMediaPath = null;
  let bgOpacity = 1;

  const solid = findDirectChildByLocalName(bgPr, 'solidFill');
  if (solid) {
    bgColor = resolveColorFromFill(solid, themeColors);
  }

  const grad = findDirectChildByLocalName(bgPr, 'gradFill');
  if (grad) {
    const stops = findDescendantsByLocalName(grad, 'gs')
      .map((gs) => {
        const pos = Math.round(Number(getAttr(gs, 'pos') || 0) / 1000);
        const col = resolveColorFromFill(gs, themeColors);
        return col ? { pos, col } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.pos - b.pos);
    if (stops.length >= 2) {
      const lin = findDirectChildByLocalName(grad, 'lin');
      const ang = lin ? Math.round(Number(getAttr(lin, 'ang') || 0) / 60000 + 90) % 360 : 180;
      bgGradient = `linear-gradient(${ang}deg, ${stops.map((s) => `${s.col} ${s.pos}%`).join(', ')})`;
    } else if (stops.length === 1) {
      bgColor = stops[0].col;
    }
  }

  const blipFill = findDirectChildByLocalName(bgPr, 'blipFill');
  if (blipFill) {
    const blip = findDirectChildByLocalName(blipFill, 'blip') || findDescendantsByLocalName(blipFill, 'blip')[0];
    if (blip) {
      const rId = getAttr(blip, 'embed', REL_NS);
      if (rId && relsMap.has(rId)) {
        bgMediaPath = relsMap.get(rId).path;
      }
      const alphaMod = findDirectChildByLocalName(blip, 'alphaModFix');
      if (alphaMod) {
        const amt = Number(getAttr(alphaMod, 'amt'));
        if (Number.isFinite(amt) && amt >= 0) {
          bgOpacity = Math.max(0, Math.min(1, amt / 100000));
        }
      }
    }
  }

  if (!bgColor && !bgGradient && !bgMediaPath) return null;
  return { bgColor, bgGradient, bgMediaPath, bgOpacity };
}

function readXfrmBox(spPrNode) {
  const xfrm = findDirectChildByLocalName(spPrNode, 'xfrm');
  if (!xfrm) return null;
  const off = findDirectChildByLocalName(xfrm, 'off');
  const ext = findDirectChildByLocalName(xfrm, 'ext');
  if (!off || !ext) return null;
  const x = Number(getAttr(off, 'x') || 0);
  const y = Number(getAttr(off, 'y') || 0);
  const w = Number(getAttr(ext, 'cx') || 0);
  const h = Number(getAttr(ext, 'cy') || 0);
  const rot = Number(getAttr(xfrm, 'rot') || 0) / 60000;
  return { x, y, w, h, rot };
}

function collectPlaceholderXfrms(doc) {
  const map = new Map();
  if (!doc || !doc.documentElement) return map;
  const sps = findDescendantsByLocalName(doc.documentElement, 'sp');
  for (const sp of sps) {
    const nvSpPr = findDirectChildByLocalName(sp, 'nvSpPr');
    const nvPr = nvSpPr ? findDirectChildByLocalName(nvSpPr, 'nvPr') : null;
    const ph = nvPr ? findDirectChildByLocalName(nvPr, 'ph') : null;
    const spPr = findDirectChildByLocalName(sp, 'spPr');
    if (!ph || !spPr) continue;
    const box = readXfrmBox(spPr);
    if (!box) continue;
    const idx = getAttr(ph, 'idx');
    const type = getAttr(ph, 'type');
    if (idx) map.set(`idx:${idx}`, box);
    if (type) map.set(`type:${type}`, box);
  }
  return map;
}

function extractStyledTextBox(spNode, phBox, mapCoords, slideW, slideH, themeColors, defaultPt) {
  const spPr = findDirectChildByLocalName(spNode, 'spPr');
  const nvSpPr = findDirectChildByLocalName(spNode, 'nvSpPr');
  const nvPr = nvSpPr ? findDirectChildByLocalName(nvSpPr, 'nvPr') : null;
  const ph = nvPr ? findDirectChildByLocalName(nvPr, 'ph') : null;

  let box = spPr ? readXfrmBox(spPr) : null;
  if (!box && ph && phBox) {
    const idx = getAttr(ph, 'idx');
    const type = getAttr(ph, 'type');
    box = (idx && phBox.get(`idx:${idx}`)) || (type && phBox.get(`type:${type}`)) || null;
  }

  const mapped = box
    ? mapCoords(box)
    : { x: 0, y: 0, w: slideW, h: slideH, rot: 0 };

  const solidFill = spPr ? findDirectChildByLocalName(spPr, 'solidFill') : null;
  const fillColor = solidFill ? resolveColorFromFill(solidFill, themeColors) : null;

  const txBody = findDirectChildByLocalName(spNode, 'txBody');
  if (!txBody) return null;

  const bodyPr = findDirectChildByLocalName(txBody, 'bodyPr');
  const wrapAttr = getAttr(bodyPr, 'wrap') || 'square';
  const anchorAttr = getAttr(bodyPr, 'anchor') || 't';
  const vAlign = anchorAttr === 'ctr' ? 'center' : anchorAttr === 'b' ? 'flex-end' : 'flex-start';

  const pNodes = findDirectChildrenByLocalName(txBody, 'p');
  const paragraphs = [];
  const plainLines = [];

  for (const pNode of pNodes) {
    const pPr = findDirectChildByLocalName(pNode, 'pPr');
    const algnAttr = getAttr(pPr, 'algn') || '';
    const align =
      algnAttr === 'ctr' ? 'center' : algnAttr === 'r' ? 'right' : algnAttr === 'just' ? 'justify' : 'left';

    let lineHeight = 1.15;
    const lnSpc = pPr ? findDirectChildByLocalName(pPr, 'lnSpc') : null;
    const spcPct = lnSpc ? findDirectChildByLocalName(lnSpc, 'spcPct') : null;
    if (spcPct) {
      const val = Number(getAttr(spcPct, 'val'));
      if (Number.isFinite(val) && val > 0) lineHeight = Math.max(0.8, Math.min(3, val / 100000));
    }

    const endRPr = findDirectChildByLocalName(pNode, 'endParaRPr');
    const fallbackPt = Number(getAttr(endRPr, 'sz')) > 0 ? Number(getAttr(endRPr, 'sz')) / 100 : defaultPt;

    const runs = [];
    let pPlain = '';

    for (let i = 0; i < pNode.childNodes.length; i++) {
      const ch = pNode.childNodes[i];
      if (ch.nodeType !== 1) continue;
      if (ch.localName === 'r' || ch.localName === 'fld') {
        const rPr = findDirectChildByLocalName(ch, 'rPr');
        const tNodes = findDescendantsByLocalName(ch, 't');
        const txt = tNodes.map((t) => t.textContent || '').join('');
        if (!txt) continue;

        const szAttr = getAttr(rPr, 'sz');
        const fontSizePt = Number(szAttr) > 0 ? Number(szAttr) / 100 : fallbackPt;
        const bold = getAttr(rPr, 'b') === '1';
        const italic = getAttr(rPr, 'i') === '1';
        const uAttr = getAttr(rPr, 'u');
        const underline = Boolean(uAttr && uAttr !== 'none');

        const latin = rPr ? findDirectChildByLocalName(rPr, 'latin') : null;
        const typeface = getAttr(latin, 'typeface');
        const fontFamily = typeface && !typeface.startsWith('+') ? typeface : '';

        const runSolid = rPr ? findDirectChildByLocalName(rPr, 'solidFill') : null;
        const color = (runSolid && resolveColorFromFill(runSolid, themeColors)) || null;

        runs.push({ text: txt, fontSizePt, bold, italic, underline, fontFamily, color });
        pPlain += txt;
      } else if (ch.localName === 'br') {
        runs.push({ text: '\n', fontSizePt: fallbackPt, bold: false, italic: false, underline: false, fontFamily: '', color: null });
        pPlain += '\n';
      } else if (ch.localName === 't') {
        const txt = ch.textContent || '';
        if (txt) {
          runs.push({ text: txt, fontSizePt: fallbackPt, bold: false, italic: false, underline: false, fontFamily: '', color: null });
          pPlain += txt;
        }
      }
    }

    if (pPlain.trim().length > 0 || runs.length > 0) {
      paragraphs.push({ align, lineHeight, runs });
      const cleaned = pPlain.replace(/\r/g, '').trimEnd();
      if (cleaned.trim().length > 0) plainLines.push(cleaned);
    }
  }

  const plainText = plainLines.join('\n').trim();
  if (!plainText && !fillColor) return null;

  return {
    kind: 'text',
    xPct: (mapped.x / slideW) * 100,
    yPct: (mapped.y / slideH) * 100,
    wPct: Math.max(0.5, (mapped.w / slideW) * 100),
    hPct: Math.max(0.5, (mapped.h / slideH) * 100),
    rot: mapped.rot || 0,
    fillColor,
    vAlign,
    wrap: wrapAttr,
    plainText,
    paragraphs
  };
}

/**
 * Parsea un archivo .pptx y extrae orden real, texto con formato/posicion, fondos e imagenes Z-ordered.
 * @param {File|Blob|{name:string, arrayBuffer:()=>Promise<ArrayBuffer>}} file
 * @param {{ DOMParser?: typeof DOMParser }} [options]
 */
export async function parsePptxFile(file, options = {}) {
  const fileName = file?.name || 'Presentación.pptx';
  if (/\.ppt$/i.test(fileName)) {
    const err = new Error(`"${fileName}" usa el formato binario antiguo .ppt. Guárdalo como .pptx en PowerPoint para cargarlo aquí.`);
    err.code = 'LEGACY_PPT';
    throw err;
  }

  const Parser = options.DOMParser || globalThis.DOMParser;
  if (!Parser) {
    throw new Error('DOMParser no está disponible en este entorno.');
  }

  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);

  let slidePaths = [];
  let slideWidthEmu = DEFAULT_SLIDE_W_EMU;
  let slideHeightEmu = DEFAULT_SLIDE_H_EMU;
  let defaultFontPt = 18;

  const presFile = zip.file('ppt/presentation.xml');
  const presRelsFile = zip.file('ppt/_rels/presentation.xml.rels');

  if (presFile) {
    const presXml = await presFile.async('string');
    const presDoc = new Parser().parseFromString(presXml, 'application/xml');

    const sldSz = findDescendantsByLocalName(presDoc.documentElement, 'sldSz')[0];
    if (sldSz) {
      const cx = Number(getAttr(sldSz, 'cx'));
      const cy = Number(getAttr(sldSz, 'cy'));
      if (Number.isFinite(cx) && cx > 0) slideWidthEmu = cx;
      if (Number.isFinite(cy) && cy > 0) slideHeightEmu = cy;
    }

    const defStyle = findDescendantsByLocalName(presDoc.documentElement, 'defaultTextStyle')[0];
    const lvl1 = defStyle ? findDirectChildByLocalName(defStyle, 'lvl1pPr') : null;
    const defRPr = lvl1 ? findDirectChildByLocalName(lvl1, 'defRPr') : null;
    if (defRPr) {
      const sz = Number(getAttr(defRPr, 'sz'));
      if (Number.isFinite(sz) && sz > 0) defaultFontPt = sz / 100;
    }

    if (presRelsFile) {
      const presRelsXml = await presRelsFile.async('string');
      const presRels = parseRelsMap(presRelsXml, 'ppt', Parser);
      const sldIds = findDescendantsByLocalName(presDoc.documentElement, 'sldId');

      for (const sldId of sldIds) {
        const rId = getAttr(sldId, 'id', REL_NS);
        const rel = presRels.get(rId);
        if (rel?.path && zip.file(rel.path)) {
          slidePaths.push(rel.path);
        }
      }
    }
  }

  if (slidePaths.length === 0) {
    slidePaths = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/i.test(p))
      .sort((a, b) => {
        const na = Number((a.match(/slide(\d+)\.xml/i) || [0, 0])[1]);
        const nb = Number((b.match(/slide(\d+)\.xml/i) || [0, 0])[1]);
        return na - nb;
      });
  }

  if (slidePaths.length === 0) {
    throw new Error(`No se encontraron diapositivas dentro de "${fileName}".`);
  }

  const themeFile = zip.file('ppt/theme/theme1.xml');
  const themeColors = parseThemeColors(themeFile ? await themeFile.async('string') : '', Parser);

  const partCache = new Map();
  const loadXmlPart = async (partPath) => {
    if (!partPath || !zip.file(partPath)) return null;
    if (partCache.has(partPath)) return partCache.get(partPath);
    const xml = await zip.file(partPath).async('string');
    const doc = new Parser().parseFromString(xml, 'application/xml');
    const relsPath = getRelsPathForPart(partPath);
    const relsFile = zip.file(relsPath);
    const relsXml = relsFile ? await relsFile.async('string') : '';
    const relsMap = parseRelsMap(relsXml, getZipDir(partPath), Parser);
    const bg = parseBackground(doc, relsMap, themeColors);
    const phBox = collectPlaceholderXfrms(doc);
    const entry = { doc, relsMap, bg, phBox };
    partCache.set(partPath, entry);
    return entry;
  };

  const songId = 'pptx-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  const mediaPathToId = new Map();
  const mediaEntries = [];

  const registerMedia = async (zipPath) => {
    if (!zipPath) return null;
    if (mediaPathToId.has(zipPath)) return mediaPathToId.get(zipPath);
    const zf = zip.file(zipPath);
    if (!zf) return null;
    const ext = (zipPath.split('.').pop() || '').toLowerCase();
    if (!MIME_MAP[ext]) return null;
    const u8 = await zf.async('uint8array');
    const mime = getMimeFromPath(zipPath);
    const blob = new Blob([u8], { type: mime });
    const mediaId = `${songId}-m${mediaEntries.length + 1}`;
    mediaPathToId.set(zipPath, mediaId);
    mediaEntries.push({ id: mediaId, blob, mime, path: zipPath });
    return mediaId;
  };

  const slides = [];
  for (let i = 0; i < slidePaths.length; i++) {
    const sPath = slidePaths[i];
    const sXml = await zip.file(sPath).async('string');
    const sDoc = new Parser().parseFromString(sXml, 'application/xml');

    const relsPath = getRelsPathForPart(sPath);
    const relsFile = zip.file(relsPath);
    const relsXml = relsFile ? await relsFile.async('string') : '';
    const relsMap = parseRelsMap(relsXml, getZipDir(sPath), Parser);

    let layoutPart = null;
    let masterPart = null;
    for (const rel of relsMap.values()) {
      if (rel.type.endsWith('/slideLayout') || rel.path.includes('slideLayouts/')) {
        layoutPart = await loadXmlPart(rel.path);
        break;
      }
    }
    if (layoutPart) {
      for (const rel of layoutPart.relsMap.values()) {
        if (rel.type.endsWith('/slideMaster') || rel.path.includes('slideMasters/')) {
          masterPart = await loadXmlPart(rel.path);
          break;
        }
      }
    }

    const slideBg = parseBackground(sDoc, relsMap, themeColors);
    const resolvedBg = slideBg || layoutPart?.bg || masterPart?.bg || null;
    const bgColor = resolvedBg?.bgColor || null;
    const bgGradient = resolvedBg?.bgGradient || null;
    const bgMediaId = await registerMedia(resolvedBg?.bgMediaPath || null);
    const bgOpacity = resolvedBg?.bgOpacity ?? 1;

    const mergedPhBox = new Map();
    if (masterPart?.phBox) masterPart.phBox.forEach((v, k) => mergedPhBox.set(k, v));
    if (layoutPart?.phBox) layoutPart.phBox.forEach((v, k) => mergedPhBox.set(k, v));

    const cSld = findDirectChildByLocalName(sDoc.documentElement, 'cSld') || sDoc.documentElement;
    const spTree = findDirectChildByLocalName(cSld, 'spTree') || findDescendantsByLocalName(cSld, 'spTree')[0];

    const elements = [];
    const imageMediaIds = [];

    const walkTree = async (containerNode, mapCoords) => {
      if (!containerNode || !containerNode.childNodes) return;
      for (let k = 0; k < containerNode.childNodes.length; k++) {
        const ch = containerNode.childNodes[k];
        if (ch.nodeType !== 1) continue;

        if (ch.localName === 'pic') {
          const blipFill = findDirectChildByLocalName(ch, 'blipFill') || findDescendantsByLocalName(ch, 'blipFill')[0];
          const blip = blipFill ? (findDirectChildByLocalName(blipFill, 'blip') || findDescendantsByLocalName(blipFill, 'blip')[0]) : null;
          if (!blip) continue;
          const rId = getAttr(blip, 'embed', REL_NS);
          const rel = rId ? relsMap.get(rId) : null;
          const mId = rel?.path ? await registerMedia(rel.path) : null;
          if (!mId) continue;

          imageMediaIds.push(mId);
          const spPr = findDirectChildByLocalName(ch, 'spPr');
          const box = spPr ? readXfrmBox(spPr) : null;
          const mapped = box ? mapCoords(box) : { x: 0, y: 0, w: slideWidthEmu, h: slideHeightEmu, rot: 0 };

          let opacity = 1;
          const alphaMod = findDirectChildByLocalName(blip, 'alphaModFix');
          if (alphaMod) {
            const amt = Number(getAttr(alphaMod, 'amt'));
            if (Number.isFinite(amt) && amt >= 0) opacity = Math.max(0, Math.min(1, amt / 100000));
          }

          elements.push({
            kind: 'image',
            mediaId: mId,
            xPct: (mapped.x / slideWidthEmu) * 100,
            yPct: (mapped.y / slideHeightEmu) * 100,
            wPct: Math.max(0.5, (mapped.w / slideWidthEmu) * 100),
            hPct: Math.max(0.5, (mapped.h / slideHeightEmu) * 100),
            rot: mapped.rot || 0,
            opacity
          });
        } else if (ch.localName === 'sp') {
          const tbEl = extractStyledTextBox(
            ch,
            mergedPhBox,
            mapCoords,
            slideWidthEmu,
            slideHeightEmu,
            themeColors,
            defaultFontPt
          );
          if (tbEl) elements.push(tbEl);
        } else if (ch.localName === 'grpSp') {
          const grpPr = findDirectChildByLocalName(ch, 'grpSpPr');
          const xfrm = grpPr ? findDirectChildByLocalName(grpPr, 'xfrm') : null;
          let childMap = mapCoords;
          if (xfrm) {
            const off = findDirectChildByLocalName(xfrm, 'off');
            const ext = findDirectChildByLocalName(xfrm, 'ext');
            const chOff = findDirectChildByLocalName(xfrm, 'chOff');
            const chExt = findDirectChildByLocalName(xfrm, 'chExt');
            if (off && ext && chOff && chExt) {
              const gx = Number(getAttr(off, 'x') || 0);
              const gy = Number(getAttr(off, 'y') || 0);
              const gw = Number(getAttr(ext, 'cx') || 1);
              const gh = Number(getAttr(ext, 'cy') || 1);
              const cx = Number(getAttr(chOff, 'x') || 0);
              const cy = Number(getAttr(chOff, 'y') || 0);
              const cw = Number(getAttr(chExt, 'cx') || gw) || 1;
              const chH = Number(getAttr(chExt, 'cy') || gh) || 1;
              const gRot = Number(getAttr(xfrm, 'rot') || 0) / 60000;
              childMap = (innerBox) =>
                mapCoords({
                  x: gx + ((innerBox.x - cx) * gw) / cw,
                  y: gy + ((innerBox.y - cy) * gh) / chH,
                  w: (innerBox.w * gw) / cw,
                  h: (innerBox.h * gh) / chH,
                  rot: (innerBox.rot || 0) + gRot
                });
            }
          }
          await walkTree(ch, childMap);
        }
      }
    };

    await walkTree(spTree, (b) => b);

    // Ordenar bloques de texto de arriba hacia abajo (luego izquierda a derecha) para listas y búsquedas
    const textBlocks = elements
      .filter((el) => el.kind === 'text' && el.plainText)
      .slice()
      .sort((a, b) => (Math.abs(a.yPct - b.yPct) > 1.5 ? a.yPct - b.yPct : a.xPct - b.xPct))
      .map((el) => el.plainText);

    const text = textBlocks.join('\n\n').trim();
    const imageMediaId = imageMediaIds[0] || null;
    const hasImages = imageMediaIds.length > 0;
    const isImageOnly = !text && Boolean(imageMediaId || bgMediaId);

    slides.push({
      index: i,
      text,
      bgColor,
      bgGradient,
      bgMediaId,
      bgOpacity,
      imageMediaId,
      imageMediaIds,
      hasImages,
      isImageOnly,
      slideWidthEmu,
      slideHeightEmu,
      elements
    });
  }

  const title = fileName.replace(/\.pptx$/i, '').trim() || 'Alabanza sin título';
  const song = {
    id: songId,
    parserVersion: 2,
    title,
    fileName,
    slideCount: slides.length,
    addedAt: Date.now(),
    slides
  };

  return { song, mediaEntries };
}
