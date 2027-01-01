/**
 * Minimal self-contained QR Code (Model 2, Byte mode, EC Level L) SVG builder.
 * Supports payloads up to 134 UTF-8 bytes (Versions 1–6) with zero external
 * dependencies or network requests.
 */

// Version table for EC Level L: [totalCodewords, dataCodewords, ecPerBlock, numBlocks, alignmentCoords]
const VERSION_TABLE = [
  null,
  [26, 19, 7, 1, []],
  [44, 34, 10, 1, [6, 18]],
  [70, 55, 15, 1, [6, 22]],
  [100, 80, 20, 1, [6, 26]],
  [134, 108, 26, 1, [6, 30]],
  [172, 136, 18, 2, [6, 34]]
];

// GF(256) log / exp tables with primitive polynomial 0x11d.
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return Array.from(res);
}

function pickVersion(byteLength) {
  for (let v = 1; v < VERSION_TABLE.length; v++) {
    const dataBytes = VERSION_TABLE[v][1];
    // Byte mode: 4-bit mode + 8-bit count + payload (versions 1–9 use 8-bit length).
    if (Math.ceil((12 + byteLength * 8) / 8) <= dataBytes) return v;
  }
  return null;
}

function encodeData(bytes, version) {
  const [, dataCodewords, ecPerBlock, numBlocks] = VERSION_TABLE[version];
  const bits = [];
  const push = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  push(0b0100, 4); // Byte mode
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);

  const maxBits = dataCodewords * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    data.push(byte);
  }
  const pads = [0xec, 0x11];
  for (let i = 0; data.length < dataCodewords; i++) data.push(pads[i % 2]);

  const blockSize = dataCodewords / numBlocks;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < numBlocks; b++) {
    const slice = data.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, ecPerBlock));
  }

  const out = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < numBlocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < numBlocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

function formatBits(mask) {
  // EC Level L = 0b01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function buildMatrix(version, codewords, mask) {
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  const set = (r, c, val, isFunc = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r][c] = val ? 1 : 0;
    if (isFunc) reserved[r][c] = 1;
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inside && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
          (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        set(r0 + dr, c0 + dc, dark);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const coords = VERSION_TABLE[version][4];
  for (const r of coords) {
    for (const c of coords) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          set(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Dark module & reserve format info strips
  set(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) set(8, i, false);
    if (!reserved[i][8]) set(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8][size - 1 - i]) set(8, size - 1 - i, false);
    if (!reserved[size - 1 - i][8]) set(size - 1 - i, 8, false);
  }

  // Data bit placement (zigzag upward/downward right-to-left)
  const bits = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
  }

  let idx = 0;
  let upward = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const cc = c - dc;
        if (reserved[r][cc]) continue;
        const bit = idx < bits.length ? bits[idx++] : 0;
        const invert = maskBit(mask, r, cc);
        grid[r][cc] = invert ? bit ^ 1 : bit;
      }
    }
    upward = !upward;
  }

  // Write format info
  const fmt = formatBits(mask);
  for (let i = 0; i <= 5; i++) set(8, i, (fmt >> i) & 1);
  set(8, 7, (fmt >> 6) & 1);
  set(8, 8, (fmt >> 7) & 1);
  set(7, 8, (fmt >> 8) & 1);
  for (let i = 9; i <= 14; i++) set(14 - i, 8, (fmt >> i) & 1);
  for (let i = 0; i <= 7; i++) set(size - 1 - i, 8, (fmt >> i) & 1);
  for (let i = 8; i <= 14; i++) set(8, size - 15 + i, (fmt >> i) & 1);

  return grid;
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penalty(grid) {
  const n = grid.length;
  let score = 0;
  // Rule 1: runs of 5+ same color in rows and columns
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r][c] === grid[r][c - 1]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r][c] === grid[r - 1][c]) run++;
      else { if (run >= 5) score += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r][c];
      if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

function utf8Bytes(str) {
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp < 0x80) bytes.push(cp);
    else if (cp < 0x800) bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      cp = 0x10000 + (((cp & 0x3ff) << 10) | (str.charCodeAt(++i) & 0x3ff));
      bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return bytes;
}

/**
 * Create a crisp monochrome `<svg>` QR code element encoding `text`.
 * Returns `null` if `text` is empty or exceeds the Version 6-L byte limit.
 *
 * @param {Document} doc
 * @param {string} text
 * @param {number} [quiet=2]
 * @returns {SVGElement|null}
 */
export function renderQrSvg(doc, text, quiet = 2) {
  const value = String(text || '').trim();
  if (!value) return null;
  const bytes = utf8Bytes(value);
  const version = pickVersion(bytes.length);
  if (!version) return null;

  const codewords = encodeData(bytes, version);
  let best = null;
  let bestScore = Infinity;
  for (let m = 0; m < 8; m++) {
    const candidate = buildMatrix(version, codewords, m);
    const s = penalty(candidate);
    if (s < bestScore) {
      bestScore = s;
      best = candidate;
    }
  }

  const size = best.length;
  const total = size + quiet * 2;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${total} ${total}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Tracking QR Code');
  svg.classList.add('sctk-slip-qr-svg');

  const bg = doc.createElementNS(NS, 'rect');
  bg.setAttribute('width', String(total));
  bg.setAttribute('height', String(total));
  bg.setAttribute('fill', '#ffffff');
  svg.appendChild(bg);

  let d = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (best[r][c] === 1) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
    }
  }
  const path = doc.createElementNS(NS, 'path');
  path.setAttribute('d', d);
  path.setAttribute('fill', '#111111');
  svg.appendChild(path);

  return svg;
}
