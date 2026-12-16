import { HIJAIYAH_LETTERS } from './hijaiyah.js';

const GRID_SIZE = 48;
const PADDING = 4;
const TEMPLATE_FONTS = [
  '"Scheherazade New", serif',
  '"Amiri", serif',
  'Tahoma, Arial, sans-serif',
];

let cachedTemplates = null;

/**
 * Menghitung threshold Otsu dari array grayscale (0..255).
 */
function computeOtsuThreshold(gray) {
  const hist = new Uint32Array(256);
  for (let i = 0; i < gray.length; i++) {
    hist[gray[i]]++;
  }

  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);

    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * Segmentasi adaptif berbasis integral image agar tahan terhadap silau layar HP/pencahayaan tidak merata.
 */
function computeAdaptiveMask(gray, width, height, invert) {
  const integral = new Uint32Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      rowSum += gray[y * width + x];
      integral[(y + 1) * (width + 1) + (x + 1)] =
        integral[y * (width + 1) + (x + 1)] + rowSum;
    }
  }

  const radius = Math.max(8, Math.floor(Math.min(width, height) * 0.12));
  const bias = 14;
  const mask = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const area = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[(y2 + 1) * (width + 1) + (x2 + 1)] -
        integral[y1 * (width + 1) + (x2 + 1)] -
        integral[(y2 + 1) * (width + 1) + x1] +
        integral[y1 * (width + 1) + x1];
      const localMean = sum / area;
      const val = gray[y * width + x];
      const isFg = invert ? val > localMean + bias : val < localMean - bias;
      if (isFg) mask[y * width + x] = 1;
    }
  }
  return mask;
}

/**
 * Menghapus komponen yang menempel di tepi luar (misal bingkai layar HP/bayangan)
 * jika masih ada komponen huruf di area tengah.
 */
function stripBorderNoise(mask, width, height) {
  const visited = new Uint8Array(width * height);
  const cleaned = new Uint8Array(mask);
  const queue = new Int32Array(width * height);

  const floodClearFrom = (startIdx) => {
    let head = 0;
    let tail = 0;
    queue[tail++] = startIdx;
    visited[startIdx] = 1;
    const blob = [];

    while (head < tail) {
      const idx = queue[head++];
      blob.push(idx);
      const x = idx % width;
      const y = (idx - x) / width;

      const neighbors = [
        x > 0 ? idx - 1 : -1,
        x < width - 1 ? idx + 1 : -1,
        y > 0 ? idx - width : -1,
        y < height - 1 ? idx + width : -1,
      ];

      for (const n of neighbors) {
        if (n >= 0 && !visited[n] && cleaned[n]) {
          visited[n] = 1;
          queue[tail++] = n;
        }
      }
    }

    // Jika blob menyentuh tepi dan bukan satu-satunya isi, hapus
    if (blob.length < width * height * 0.45) {
      for (const p of blob) cleaned[p] = 0;
    }
  };

  for (let x = 0; x < width; x++) {
    if (cleaned[x] && !visited[x]) floodClearFrom(x);
    const bot = (height - 1) * width + x;
    if (cleaned[bot] && !visited[bot]) floodClearFrom(bot);
  }
  for (let y = 0; y < height; y++) {
    const left = y * width;
    if (cleaned[left] && !visited[left]) floodClearFrom(left);
    const right = y * width + (width - 1);
    if (cleaned[right] && !visited[right]) floodClearFrom(right);
  }

  // Hitung sisa piksel tengah; jika terlalu sedikit, kembalikan mask asli
  let remaining = 0;
  for (let i = 0; i < cleaned.length; i++) if (cleaned[i]) remaining++;
  return remaining >= 20 ? cleaned : mask;
}

/**
 * Mengubah ImageData menjadi vektor fitur 48x48 ternormalisasi.
 */
function extractFeatureVector(imageData, useAdaptive = true) {
  const { width, height, data } = imageData;
  const total = width * height;
  const gray = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const idx = i * 4;
    gray[i] = Math.round(0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]);
  }

  const threshold = computeOtsuThreshold(gray);

  // Deteksi polaritas latar (apakah teks gelap di latar terang atau sebaliknya)
  let darkBorderCount = 0;
  let borderCount = 0;
  for (let x = 0; x < width; x++) {
    borderCount += 2;
    if (gray[x] < threshold) darkBorderCount++;
    if (gray[(height - 1) * width + x] < threshold) darkBorderCount++;
  }
  for (let y = 0; y < height; y++) {
    borderCount += 2;
    if (gray[y * width] < threshold) darkBorderCount++;
    if (gray[y * width + (width - 1)] < threshold) darkBorderCount++;
  }
  const invert = darkBorderCount > borderCount * 0.55;

  let mask;
  if (useAdaptive) {
    mask = computeAdaptiveMask(gray, width, height, invert);
    mask = stripBorderNoise(mask, width, height);
  } else {
    mask = new Uint8Array(total);
    for (let i = 0; i < total; i++) {
      mask[i] = invert ? (gray[i] > threshold ? 1 : 0) : (gray[i] < threshold ? 1 : 0);
    }
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let fgCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (mask[y * width + x]) {
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (fgCount < 16 || fgCount > total * 0.85 || maxX <= minX || maxY <= minY) {
    return null;
  }

  const boxW = maxX - minX + 1;
  const boxH = maxY - minY + 1;
  const targetSpan = GRID_SIZE - PADDING * 2;
  const scale = Math.min(targetSpan / boxW, targetSpan / boxH);
  const drawW = Math.max(1, Math.round(boxW * scale));
  const drawH = Math.max(1, Math.round(boxH * scale));
  const offsetX = Math.floor((GRID_SIZE - drawW) / 2);
  const offsetY = Math.floor((GRID_SIZE - drawH) / 2);

  const norm = new Float32Array(GRID_SIZE * GRID_SIZE);
  for (let ty = 0; ty < drawH; ty++) {
    const sy = minY + Math.min(boxH - 1, Math.floor(ty / scale));
    for (let tx = 0; tx < drawW; tx++) {
      const sx = minX + Math.min(boxW - 1, Math.floor(tx / scale));
      if (mask[sy * width + sx]) {
        norm[(offsetY + ty) * GRID_SIZE + (offsetX + tx)] = 1;
      }
    }
  }

  // Box blur 3x3 ringan untuk toleransi perbedaan font dan kamera
  const blurred = new Float32Array(GRID_SIZE * GRID_SIZE);
  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      let acc = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= GRID_SIZE) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= GRID_SIZE) continue;
          acc += norm[ny * GRID_SIZE + nx];
          count++;
        }
      }
      blurred[y * GRID_SIZE + x] = acc / count;
    }
  }

  return blurred;
}

function cosineSimilarity(a, b) {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

function buildTemplates() {
  if (cachedTemplates) return cachedTemplates;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  cachedTemplates = HIJAIYAH_LETTERS.map((letter) => {
    const vectors = [];
    for (const font of TEMPLATE_FONTS) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#000000';
      ctx.font = `72px ${font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter.arab, 64, 66);

      const vec = extractFeatureVector(ctx.getImageData(0, 0, 128, 128), false);
      if (vec) vectors.push(vec);
    }
    return { letter, vectors };
  });

  return cachedTemplates;
}

/**
 * Mengenali huruf Hijaiyah dari ImageData kanvas.
 */
export function recognizeHijaiyahFromImageData(imageData) {
  const inputVec = extractFeatureVector(imageData, true);
  if (!inputVec) {
    return { matched: false, best: null, candidates: [] };
  }

  const templates = buildTemplates();
  const scored = templates.map(({ letter, vectors }) => {
    let bestScore = 0;
    for (const vec of vectors) {
      const score = cosineSimilarity(inputVec, vec);
      if (score > bestScore) bestScore = score;
    }
    return { letter, score: bestScore };
  });

  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const matched = Boolean(top && top.score >= 0.34);

  return {
    matched,
    best: top || null,
    candidates: scored.slice(0, 3),
  };
}

/**
 * Mengambil area tengah video kamera (kotak fokus scan) dan mengenalinya.
 */
export function recognizeFromVideoElement(videoEl) {
  if (!videoEl || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) {
    return { matched: false, best: null, candidates: [] };
  }

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const cropSize = Math.round(Math.min(vw, vh) * 0.48);
  const sx = Math.floor((vw - cropSize) / 2);
  const sy = Math.floor((vh - cropSize) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, sx, sy, cropSize, cropSize, 0, 0, 160, 160);

  return recognizeHijaiyahFromImageData(ctx.getImageData(0, 0, 160, 160));
}

/**
 * Mengenali huruf Hijaiyah dari file gambar yang diunggah pengguna.
 */
export function recognizeFromImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 180;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, size, size);

        const scale = Math.min(size / img.width, size / img.height);
        const dw = img.width * scale;
        const dh = img.height * scale;
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

        resolve(recognizeHijaiyahFromImageData(ctx.getImageData(0, 0, size, size)));
      };
      img.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      img.src = reader.result;
    };
    reader.onerror = () => reject(new Error('Gagal membuka file gambar.'));
    reader.readAsDataURL(file);
  });
}
