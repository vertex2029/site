// Compact ISO 18004 QR Code encoder (Byte mode, ECC Level M, Versions 1..10)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let j = 255; j < 512; j++) {
    GF_EXP[j] = GF_EXP[j - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(ecCount) {
  let poly = [1];
  for (let i = 0; i < ecCount; i++) {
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

function rsEncode(data, ecCount) {
  const gen = rsGenerator(ecCount);
  const res = new Uint8Array(data.length + ecCount);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// [version, totalDataBytes, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2] for ECC Level M
const VERSION_TABLE_M = [
  null,
  [1, 16, 10, 1, 16, 0, 0],
  [2, 28, 16, 1, 28, 0, 0],
  [3, 44, 26, 1, 44, 0, 0],
  [4, 64, 18, 2, 32, 0, 0],
  [5, 86, 24, 2, 43, 0, 0],
  [6, 108, 16, 4, 27, 0, 0],
  [7, 124, 18, 4, 31, 0, 0],
  [8, 154, 22, 2, 38, 2, 39],
  [9, 182, 22, 3, 36, 2, 37],
  [10, 216, 26, 4, 43, 1, 44],
];

const ALIGN_POS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

function encodeUtf8(text) {
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(text);
  }
  const bytes = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) bytes.push(code);
    else if (code < 0x800) bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  return new Uint8Array(bytes);
}

function pickVersion(byteLength) {
  for (let v = 1; v < VERSION_TABLE_M.length; v++) {
    const countBits = v <= 9 ? 8 : 16;
    const neededBits = 4 + countBits + byteLength * 8;
    if (neededBits <= VERSION_TABLE_M[v][1] * 8) {
      return v;
    }
  }
  throw new Error("QR payload too long (max 213 UTF-8 bytes)");
}

function buildCodewords(bytes, version) {
  const spec = VERSION_TABLE_M[version];
  const [, totalDataBytes, ecPerBlock, g1Blocks, g1Data, g2Blocks, g2Data] = spec;

  const bits = [];
  function pushBits(val, len) {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  }

  pushBits(4, 4);
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (let i = 0; i < bytes.length; i++) {
    pushBits(bytes[i], 8);
  }

  const maxBits = totalDataBytes * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const pad = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxBits) {
    pushBits(pad[padIdx % 2], 8);
    padIdx++;
  }

  const dataBytes = new Uint8Array(totalDataBytes);
  for (let b = 0; b < totalDataBytes; b++) {
    let val = 0;
    for (let k = 0; k < 8; k++) {
      val = (val << 1) | bits[b * 8 + k];
    }
    dataBytes[b] = val;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (let b1 = 0; b1 < g1Blocks; b1++) {
    const slice1 = dataBytes.slice(offset, offset + g1Data);
    offset += g1Data;
    dataBlocks.push(slice1);
    ecBlocks.push(rsEncode(slice1, ecPerBlock));
  }
  for (let b2 = 0; b2 < g2Blocks; b2++) {
    const slice2 = dataBytes.slice(offset, offset + g2Data);
    offset += g2Data;
    dataBlocks.push(slice2);
    ecBlocks.push(rsEncode(slice2, ecPerBlock));
  }

  const result = [];
  const maxDataLen = Math.max(g1Data, g2Data);
  for (let c = 0; c < maxDataLen; c++) {
    for (let d = 0; d < dataBlocks.length; d++) {
      if (c < dataBlocks[d].length) result.push(dataBlocks[d][c]);
    }
  }
  for (let e = 0; e < ecPerBlock; e++) {
    for (let f = 0; f < ecBlocks.length; f++) {
      result.push(ecBlocks[f][e]);
    }
  }
  return new Uint8Array(result);
}

function makeMatrix(version) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const reserved = Array.from({ length: size }, () => new Uint8Array(size));

  function setMod(r, c, dark, isReserved) {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark ? 1 : 0;
    if (isReserved) reserved[r][c] = 1;
  }

  function drawFinder(r0, c0) {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inBox &&
          (dr === 0 ||
            dr === 6 ||
            dc === 0 ||
            dc === 6 ||
            (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setMod(r, c, dark, true);
      }
    }
  }

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i++) {
    setMod(6, i, i % 2 === 0, true);
    setMod(i, 6, i % 2 === 0, true);
  }

  const align = ALIGN_POS[version];
  for (let a = 0; a < align.length; a++) {
    for (let b = 0; b < align.length; b++) {
      const ar = align[a];
      const ac = align[b];
      if (reserved[ar][ac]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isDark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setMod(ar + dr, ac + dc, isDark, true);
        }
      }
    }
  }

  setMod(4 * version + 9, 8, true, true);

  for (let f = 0; f < 9; f++) {
    if (f !== 6) {
      reserved[8][f] = 1;
      reserved[f][8] = 1;
    }
  }
  for (let f2 = 0; f2 < 8; f2++) {
    reserved[8][size - 1 - f2] = 1;
    reserved[size - 1 - f2][8] = 1;
  }

  if (version >= 7) {
    let vInfo = version << 12;
    const g = 0x1f25;
    for (let shift = 5; shift >= 0; shift--) {
      if ((vInfo >> (shift + 12)) & 1) vInfo ^= g << shift;
    }
    const fullV = (version << 12) | vInfo;
    for (let p = 0; p < 18; p++) {
      const bit = ((fullV >> p) & 1) === 1;
      const row = Math.floor(p / 3);
      const col = size - 11 + (p % 3);
      setMod(row, col, bit, true);
      setMod(col, row, bit, true);
    }
  }

  return { size, modules, reserved };
}

function placeData(matrix, codewords) {
  const size = matrix.size;
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let up = true;
  for (let col = size - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = up ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = col - dx;
        if (matrix.reserved[row][c]) continue;
        let dark = false;
        if (bitIdx < totalBits) {
          dark = ((codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
          bitIdx++;
        }
        matrix.modules[row][c] = dark ? 1 : 0;
      }
    }
    up = !up;
  }
}

function maskCondition(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function writeFormatInfo(modules, size, mask) {
  const data = (0 << 3) | mask;
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  for (let k = 0; k < 15; k++) {
    const bit = ((bits >> k) & 1) === 1 ? 1 : 0;
    if (k < 6) modules[k][8] = bit;
    else if (k < 8) modules[k + 1][8] = bit;
    else modules[size - 15 + k][8] = bit;

    if (k < 8) modules[8][size - 1 - k] = bit;
    else if (k < 9) modules[8][7] = bit;
    else modules[8][14 - k] = bit;
  }
}

function penaltyScore(modules, size) {
  let score = 0;
  for (let r = 0; r < size; r++) {
    let runColor = modules[r][0];
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (modules[r][c] === runColor) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runColor = modules[r][c];
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c2 = 0; c2 < size; c2++) {
    let runColor2 = modules[0][c2];
    let runLen2 = 1;
    for (let r2 = 1; r2 < size; r2++) {
      if (modules[r2][c2] === runColor2) {
        runLen2++;
      } else {
        if (runLen2 >= 5) score += 3 + (runLen2 - 5);
        runColor2 = modules[r2][c2];
        runLen2 = 1;
      }
    }
    if (runLen2 >= 5) score += 3 + (runLen2 - 5);
  }
  for (let r3 = 0; r3 < size - 1; r3++) {
    for (let c3 = 0; c3 < size - 1; c3++) {
      const v = modules[r3][c3];
      if (v === modules[r3][c3 + 1] && v === modules[r3 + 1][c3] && v === modules[r3 + 1][c3 + 1]) {
        score += 3;
      }
    }
  }
  return score;
}

export function createQrMatrix(text) {
  const bytes = encodeUtf8(text);
  const version = pickVersion(bytes.length);
  const codewords = buildCodewords(bytes, version);
  const base = makeMatrix(version);
  placeData(base, codewords);

  let bestMask = 0;
  let bestScore = Infinity;
  let bestModules = null;

  for (let m = 0; m < 8; m++) {
    const copy = base.modules.map((row) => new Uint8Array(row));
    for (let r = 0; r < base.size; r++) {
      for (let c = 0; c < base.size; c++) {
        if (!base.reserved[r][c] && maskCondition(m, r, c)) {
          copy[r][c] ^= 1;
        }
      }
    }
    writeFormatInfo(copy, base.size, m);
    const score = penaltyScore(copy, base.size);
    if (score < bestScore) {
      bestScore = score;
      bestMask = m;
      bestModules = copy;
    }
  }

  return { size: base.size, modules: bestModules, version, mask: bestMask };
}

export function renderQrToCanvas(canvas, text) {
  let baseSize = Number(canvas.getAttribute("data-qr-size"));
  if (!baseSize || !Number.isFinite(baseSize)) {
    baseSize = canvas.width || 240;
    canvas.setAttribute("data-qr-size", String(baseSize));
  }

  const qr = createQrMatrix(text);
  const quiet = 4;
  const total = qr.size + quiet * 2;
  const scale = Math.max(2, Math.floor(baseSize / total));
  const pixelSize = total * scale;
  canvas.width = pixelSize;
  canvas.height = pixelSize;

  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, pixelSize, pixelSize);
  ctx.fillStyle = "#000000";

  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
  return qr;
}
