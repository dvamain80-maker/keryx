import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function blendColor(dst, src, alpha) {
  const a = clamp01(alpha);
  return [
    Math.round(dst[0] * (1 - a) + src[0] * a),
    Math.round(dst[1] * (1 - a) + src[1] * a),
    Math.round(dst[2] * (1 - a) + src[2] * a)
  ];
}

function sdRoundedBox(px, py, halfW, halfH, radius) {
  const dx = Math.abs(px) - (halfW - radius);
  const dy = Math.abs(py) - (halfH - radius);
  const out = Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  const inn = Math.min(Math.max(dx, dy), 0);
  return out + inn - radius;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = clamp01((pax * bax + pay * bay) / (bax * bax + bay * bay));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function sdTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay;
  const e1x = cx - bx, e1y = cy - by;
  const e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay;
  const v1x = px - bx, v1y = py - by;
  const v2x = px - cx, v2y = py - cy;
  const pq0t = clamp01((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y));
  const pq1t = clamp01((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y));
  const pq2t = clamp01((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y));
  const d0x = v0x - e0x * pq0t, d0y = v0y - e0y * pq0t;
  const d1x = v1x - e1x * pq1t, d1y = v1y - e1y * pq1t;
  const d2x = v2x - e2x * pq2t, d2y = v2y - e2y * pq2t;
  const s = Math.sign(e0x * e2y - e0y * e2x);
  const c0 = d0x * d0x + d0y * d0y;
  const c1 = d1x * d1x + d1y * d1y;
  const c2 = d2x * d2x + d2y * d2y;
  const s0 = s * (v0x * e0y - v0y * e0x);
  const s1 = s * (v1x * e1y - v1y * e1x);
  const s2 = s * (v2x * e2y - v2y * e2x);
  const d = Math.min(c0, c1, c2);
  const sd = Math.min(s0, s1, s2);
  return -Math.sqrt(d) * Math.sign(sd);
}

/**
 * Ícono Keryx (del griego κῆρυξ — heraldo / proclamador):
 * Base obsidiana cálida con haz de luz proyectado desde un monograma "K"
 * geométrico y un destello central ámbar-dorado de proclamación.
 */
function sampleKeryxIcon(px, py) {
  const outerD = sdRoundedBox(px, py, 472, 472, 206);
  if (outerD > 2) return [0, 0, 0, 0];

  const boxAlpha = clamp01(1 - (outerD + 0.5) / 2.2);

  // Fondo obsidiana / nogal oscuro con profundidad diagonal
  const tGrad = clamp01((px * 0.4 + py * 0.88 + 540) / 1080);
  let col = [
    Math.round(36 + (14 - 36) * tGrad),
    Math.round(28 + (11 - 28) * tGrad),
    Math.round(23 + (10 - 23) * tGrad)
  ];

  // Cono suave de luz proyectada desde el centro hacia la derecha (se desvanece antes del borde)
  const coneD = sdTriangle(px, py, -135, 0, 420, -280, 420, 280);
  if (coneD < 64) {
    const radialFade = clamp01(1 - Math.hypot(px + 115, py) / 560);
    const beamMask = clamp01(1 - (coneD + 8) / 72);
    col = blendColor(col, [232, 152, 60], beamMask * radialFade * 0.36);
  }

  // Resplandor radial focal en el punto donde nace el haz
  const nexusDist = Math.hypot(px + 125, py);
  const nexusGlow = clamp01(1 - nexusDist / 360);
  col = blendColor(col, [246, 178, 86], nexusGlow * nexusGlow * 0.34);

  // Unión continua de los dos brazos de la "K" (cero costura, nacen del mismo vértice)
  const upperD = sdSegment(px, py, -142, 0, 224, -238) - 52;
  const lowerD = sdSegment(px, py, -142, 0, 224, 238) - 52;
  const armsD = Math.min(upperD, lowerD);

  if (armsD < 2.4) {
    const cov = clamp01(1 - (armsD + 0.6) / 2.8);
    const tx = clamp01((px + 142) / 366);
    const ty = clamp01((py + 238) / 476);
    const armCol = [
      Math.round(252 + (206 - 252) * (tx * 0.72 + ty * 0.28)),
      Math.round(216 + (114 - 216) * (tx * 0.65 + ty * 0.35)),
      Math.round(138 + (42 - 138) * (tx * 0.62 + ty * 0.38))
    ];
    // Sombra sutil hacia abajo-derecha para relieve editorial
    const highlight = clamp01(1 - ty) * 0.14;
    col = blendColor(
      col,
      [
        Math.min(255, Math.round(armCol[0] * (1 + highlight))),
        Math.min(255, Math.round(armCol[1] * (1 + highlight))),
        Math.min(255, Math.round(armCol[2] * (1 + highlight)))
      ],
      cov
    );
  }

  // Asta vertical principal de la "K" (marfil limpio, sólida incluso a 16px)
  const stemD = sdRoundedBox(px + 204, py, 56, 276, 36);
  if (stemD < 2.4) {
    const cov = clamp01(1 - (stemD + 0.6) / 2.8);
    const vt = clamp01((py + 276) / 552);
    const stemCol = [
      Math.round(253 + (232 - 253) * vt),
      Math.round(248 + (222 - 248) * vt),
      Math.round(238 + (206 - 238) * vt)
    ];
    col = blendColor(col, stemCol, cov);
  }

  // Destello sutil en el nacimiento del haz (evoca luz y proclamación)
  const sx = px + 142;
  const sy = py;
  const starDist = Math.abs(sx) * Math.abs(sy) / 520 + Math.hypot(sx, sy);
  if (starDist < 54) {
    const sparkCov = clamp01(1 - starDist / 54);
    col = blendColor(col, [255, 250, 236], sparkCov * sparkCov * 0.55);
  }

  // Borde sutil metálico cálido en el perímetro interior
  const rimD = Math.abs(outerD + 14);
  if (rimD < 10) {
    const rimA = clamp01(1 - rimD / 10) * 0.2;
    const rimHighlight = clamp01(1 - (py + 472) / 944);
    col = blendColor(col, [224, 160, 88], rimA * (0.35 + 0.65 * rimHighlight));
  }

  return [col[0], col[1], col[2], boxAlpha];
}

function encodePngRgba(width, height, rgbaFn) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = rgbaFn(x, y);
      const off = rowStart + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
}

function writeSquareIconPng(size, destPath) {
  const scale = 1024 / size;
  const png = encodePngRgba(size, size, (x, y) => {
    const px = (x + 0.5) * scale - 512;
    const py = (y + 0.5) * scale - 512;
    return sampleKeryxIcon(px, py);
  });
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, png);
}

function writeBmp24(width, height, rgbFn, destPath) {
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelDataSize = rowStride * height;
  const fileSize = 54 + pixelDataSize;
  const buf = Buffer.alloc(fileSize);

  buf.write('BM', 0, 2, 'ascii');
  buf.writeUInt32LE(fileSize, 2);
  buf.writeUInt32LE(54, 10);
  buf.writeUInt32LE(40, 14);
  buf.writeInt32LE(width, 18);
  buf.writeInt32LE(height, 22);
  buf.writeUInt16LE(1, 26);
  buf.writeUInt16LE(24, 28);
  buf.writeUInt32LE(0, 30);
  buf.writeUInt32LE(pixelDataSize, 34);
  buf.writeInt32LE(2835, 38);
  buf.writeInt32LE(2835, 42);

  for (let y = 0; y < height; y++) {
    const bmpRow = height - 1 - y;
    const rowOffset = 54 + bmpRow * rowStride;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = rgbFn(x, y);
      const off = rowOffset + x * 3;
      buf[off] = b;
      buf[off + 1] = g;
      buf[off + 2] = r;
    }
  }

  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.writeFileSync(destPath, buf);
}

function compositeIconOnBg(x, y, cx, cy, iconSize, bgRgb) {
  const half = iconSize / 2;
  const dx = x + 0.5 - cx;
  const dy = y + 0.5 - cy;
  if (Math.abs(dx) <= half && Math.abs(dy) <= half) {
    const px = (dx / half) * 512;
    const py = (dy / half) * 512;
    const [ir, ig, ib, ia] = sampleKeryxIcon(px, py);
    if (ia > 0.01) return blendColor(bgRgb, [ir, ig, ib], ia);
  }
  return bgRgb;
}

writeSquareIconPng(1024, path.join(rootDir, 'src-tauri', 'app-icon.png'));
writeSquareIconPng(256, path.join(rootDir, 'public', 'keryx-icon.png'));

writeBmp24(
  150,
  57,
  (x, y) => {
    const bg = y >= 55 ? [222, 142, 56] : [244, 241, 234];
    return compositeIconOnBg(x, y, 121, 28, 44, bg);
  },
  path.join(rootDir, 'src-tauri', 'icons', 'nsis-header.bmp')
);

writeBmp24(
  164,
  314,
  (x, y) => {
    const t = y / 313;
    const bg = [
      Math.round(30 + (14 - 30) * t),
      Math.round(23 + (12 - 23) * t),
      Math.round(20 + (11 - 20) * t)
    ];
    return compositeIconOnBg(x, y, 82, 92, 108, bg);
  },
  path.join(rootDir, 'src-tauri', 'icons', 'nsis-sidebar.bmp')
);

console.log('Generated Keryx PNG and NSIS BMP assets.');
