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
 * Mengubah ImageData menjadi vektor fitur 48x48 ternormalisasi (terpusat & terblur ringan).
 */
function extractFeatureVector(imageData) {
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

  const mask = new Uint8Array(total);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  let fgCount = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const isFg = invert ? gray[i] > threshold : gray[i] < threshold;
      if (isFg) {
        mask[i] = 1;
        fgCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Tolak jika hampir kosong atau penuh blok
  if (fgCount < 12 || fgCount > total * 0.85 || maxX <= minX || maxY <= minY) {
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

      const vec = extractFeatureVector(ctx.getImageData(0, 0, 128, 128));
      if (vec) vectors.push(vec);
    }
    return { letter, vectors };
  });

  return cachedTemplates;
}

/**
 * Mengenali huruf Hijaiyah dari ImageData kanvas.
 * Mengembalikan kandidat terbaik dan 3 kandidat teratas.
 */
export function recognizeHijaiyahFromImageData(imageData) {
  const inputVec = extractFeatureVector(imageData);
  if (!inputVec) {
    return { matched: false, candidates: [] };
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
  const matched = Boolean(top && top.score >= 0.36);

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
    return { matched: false, candidates: [] };
  }

  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const cropSize = Math.round(Math.min(vw, vh) * 0.56);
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
