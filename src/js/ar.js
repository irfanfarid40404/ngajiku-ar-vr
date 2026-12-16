import { HIJAIYAH_LETTERS } from './hijaiyah.js';
import { playLetterAudio, stopAudio } from './audio.js';
import { recognizeFromVideoElement, recognizeFromImageFile } from './hijaiyahRecognizer.js';

const MARKER_SINGLE_ALIF = '/markers/alif.mind';
const MARKER_ALL_28 = '/markers/targets.mind';

let activeSceneEl = null;
let currentDetectedLetter = null;
let isScanning = false;
let autoScanTimer = null;
let mindarTargetActive = false;

/**
 * Mendaftarkan komponen A-Frame kustom `hijaiyah-card` untuk merender huruf Arab
 * ke CanvasTexture agar glyph Arab tampil tajam di atas kartu AR.
 */
function registerHijaiyahAframeComponent() {
  if (typeof window === 'undefined' || !window.AFRAME) return;
  if (window.AFRAME.components['hijaiyah-card']) return;

  window.AFRAME.registerComponent('hijaiyah-card', {
    schema: {
      arab: { type: 'string', default: 'ا' },
      nama: { type: 'string', default: 'Alif' },
      latin: { type: 'string', default: 'A' },
    },
    init() {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');

      // Latar belakang kartu AR putih bersih dengan bingkai Ngajiku Teal (#039B8F)
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(16, 16, 480, 480, 48);
      ctx.fill();

      ctx.lineWidth = 18;
      ctx.strokeStyle = '#039b8f';
      ctx.stroke();

      // Lingkaran aksen di tengah atas (#EBF8F6)
      ctx.fillStyle = '#ebf8f6';
      ctx.beginPath();
      ctx.arc(256, 195, 148, 0, Math.PI * 2);
      ctx.fill();

      // Huruf Arab diperbesar agar tetap jelas saat kartu kecil atau agak jauh
      ctx.fillStyle = '#02665c';
      ctx.font = 'bold 235px "Scheherazade New", "Amiri", "Noto Naskh Arabic", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.data.arab, 256, 195);

      // Nama huruf (Outfit, #0F172A)
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 56px "Outfit", "DM Sans", sans-serif';
      ctx.fillText(this.data.nama, 256, 392);

      // Cara baca (DM Sans, #028379)
      ctx.fillStyle = '#028379';
      ctx.font = '700 32px "DM Sans", sans-serif';
      ctx.fillText(`Dibaca: ${this.data.latin}`, 256, 446);

      const texture = new window.THREE.CanvasTexture(canvas);
      texture.needsUpdate = true;

      const applyTexture = () => {
        const mesh = this.el.getObject3D('mesh');
        if (mesh && mesh.material) {
          mesh.material.map = texture;
          mesh.material.transparent = true;
          mesh.material.needsUpdate = true;
          return true;
        }
        return false;
      };

      if (!applyTexture()) {
        this.el.addEventListener('object3dset', () => {
          applyTexture();
        }, { once: true });
      }
    },
  });
}

async function checkFileExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Menentukan file marker .mind yang tersedia:
 * 1. Prioritaskan `/markers/targets.mind` (sistem 28 huruf).
 * 2. Jika belum ada, gunakan `/markers/alif.mind` (pengujian 1 kartu Alif).
 */
export async function detectAvailableMarkerConfig() {
  const hasAll = await checkFileExists(MARKER_ALL_28);
  if (hasAll) {
    return {
      available: true,
      mode: 'all',
      src: MARKER_ALL_28,
      letters: HIJAIYAH_LETTERS,
      label: 'Mode 28 Huruf Hijaiyah (targets.mind)',
    };
  }

  const hasAlif = await checkFileExists(MARKER_SINGLE_ALIF);
  if (hasAlif) {
    return {
      available: true,
      mode: 'single-alif',
      src: MARKER_SINGLE_ALIF,
      letters: [HIJAIYAH_LETTERS[0]],
      label: 'Mode Uji Kartu Alif (alif.mind)',
    };
  }

  return {
    available: false,
    mode: 'none',
    src: null,
    letters: [],
    label: 'Belum ada file marker (.mind) di public/markers/',
  };
}

/**
 * Memeriksa dukungan browser dan konteks aman sebelum MindAR membuka kamera.
 * Tidak membuka & menutup stream lebih dulu agar kamera tidak terkunci ganda.
 */
function ensureCameraSupported() {
  if (!window.isSecureContext) {
    throw new Error(
      'Kamera hanya bisa diakses melalui HTTPS atau localhost. Buka aplikasi lewat https:// atau http://localhost.'
    );
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error(
      'Browser ini tidak mendukung akses kamera. Gunakan browser modern (Chrome/Safari) versi terbaru.'
    );
  }
}

function formatCameraError(error) {
  if (!error) return 'Gagal mengakses kamera.';
  if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
    return 'Izin kamera ditolak. Mohon izinkan akses kamera pada pengaturan browser Anda, lalu coba lagi.';
  }
  if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
    return 'Kamera tidak ditemukan pada perangkat ini.';
  }
  if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
    return 'Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi lain lalu coba lagi.';
  }
  return error.message || 'Terjadi kendala saat membuka kamera.';
}

export function initARScanner(elements) {
  const {
    mountEl,
    placeholderEl,
    reticleEl,
    startBtn,
    freeScanBtn,
    uploadBtn,
    uploadInput,
    stopBtn,
    statusBannerEl,
    candidatesRowEl,
    modeTextEl,
    detectedHudEl,
    detectedArabEl,
    detectedNameEl,
    detectedSubEl,
    playAudioBtn,
  } = elements;

  function showStatus(message, type = 'info') {
    statusBannerEl.textContent = message;
    statusBannerEl.className = `status-banner show ${type}`;
  }

  function clearStatus() {
    statusBannerEl.textContent = '';
    statusBannerEl.className = 'status-banner';
  }

  function clearCandidates() {
    if (!candidatesRowEl) return;
    candidatesRowEl.innerHTML = '';
    candidatesRowEl.classList.remove('visible');
  }

  function renderCandidates(candidates) {
    if (!candidatesRowEl) return;
    candidatesRowEl.innerHTML = '';
    if (!candidates || candidates.length === 0) {
      candidatesRowEl.classList.remove('visible');
      return;
    }

    const label = document.createElement('span');
    label.className = 'ar-candidates-label';
    label.textContent = 'Kemungkinan huruf:';
    candidatesRowEl.appendChild(label);

    candidates.forEach(({ letter, score }) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'ar-candidate-chip';
      const pct = Math.round(score * 100);
      chip.innerHTML = `<span class="arabic-font" lang="ar">${letter.arab}</span><span>${letter.nama} (${pct}%)</span>`;
      chip.addEventListener('click', async () => {
        showDetectedHud(letter);
        const audioRes = await playLetterAudio(letter);
        showStatus(audioRes.message, audioRes.played ? 'info' : 'warning');
      });
      candidatesRowEl.appendChild(chip);
    });

    candidatesRowEl.classList.add('visible');
  }

  function applyRecognitionResult(result, sourceLabel) {
    if (!result || !result.best) {
      clearCandidates();
      showStatus(
        'Huruf belum terlihat jelas di dalam kotak. Pastikan huruf cukup besar, terang, dan kontras dengan latar.',
        'warning'
      );
      return;
    }

    const { best, candidates, matched } = result;
    const pct = Math.round(best.score * 100);
    showDetectedHud(best.letter);
    renderCandidates(candidates);

    if (matched) {
      showStatus(
        `${sourceLabel}: terdeteksi huruf ${best.letter.nama} (${best.letter.arab}, kecocokan ${pct}%).`,
        'info'
      );
    } else {
      showStatus(
        `${sourceLabel}: hasil terdekat ${best.letter.nama} (${pct}%). Pilih kandidat lain di bawah jika kurang tepat.`,
        'warning'
      );
    }
  }

  function hideDetectedHud() {
    currentDetectedLetter = null;
    detectedHudEl.classList.remove('visible');
  }

  function showDetectedHud(letter) {
    currentDetectedLetter = letter;
    detectedArabEl.textContent = letter.arab;
    detectedNameEl.textContent = letter.nama;
    detectedSubEl.textContent = `Dibaca: ${letter.latin}`;
    detectedHudEl.classList.add('visible');
  }

  async function refreshMarkerInfo() {
    const config = await detectAvailableMarkerConfig();
    modeTextEl.textContent = config.label;
    return config;
  }

  async function stopAR() {
    stopAudio();
    if (autoScanTimer) {
      clearInterval(autoScanTimer);
      autoScanTimer = null;
    }
    mindarTargetActive = false;
    hideDetectedHud();
    clearCandidates();

    if (activeSceneEl) {
      try {
        const mindarSystem = activeSceneEl.systems?.['mindar-image-system'];
        if (mindarSystem && typeof mindarSystem.stop === 'function') {
          mindarSystem.stop();
        }
      } catch {
        // Abaikan error saat membersihkan instance AR
      }
      activeSceneEl = null;
    }

    // Hentikan video stream tersisa jika masih aktif
    mountEl.querySelectorAll('video').forEach((video) => {
      if (video.srcObject) {
        video.srcObject.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
      }
    });

    mountEl.innerHTML = '';
    placeholderEl.classList.remove('hidden');
    reticleEl?.classList.remove('visible');
    isScanning = false;
    startBtn.disabled = false;
    if (freeScanBtn) freeScanBtn.disabled = true;
    stopBtn.disabled = true;
  }

  async function startAR() {
    if (isScanning) return;
    clearStatus();
    hideDetectedHud();

    if (!window.AFRAME) {
      showStatus(
        'Library A-Frame belum termuat. Pastikan koneksi atau bundle Vite berjalan normal.',
        'error'
      );
      return;
    }

    const markerConfig = await refreshMarkerInfo();
    if (!markerConfig.available) {
      showStatus(
        'Marker AR belum tersedia. Tambahkan file alif.mind (uji 1 kartu) atau targets.mind (28 huruf) ke folder public/markers/. Lihat README untuk panduan.',
        'warning'
      );
      return;
    }

    startBtn.disabled = true;
    showStatus('Meminta izin kamera dan menyiapkan MindAR...', 'info');

    try {
      ensureCameraSupported();
    } catch (err) {
      startBtn.disabled = false;
      showStatus(formatCameraError(err), 'error');
      return;
    }

    registerHijaiyahAframeComponent();

    // Bangun A-Frame scene dengan MindAR image tracking
    // warmupTolerance lebih rendah & missTolerance lebih tinggi agar kartu kecil/sekilas tetap mudah terdeteksi
    const scene = document.createElement('a-scene');
    scene.setAttribute(
      'mindar-image',
      `imageTargetSrc: ${markerConfig.src}; autoStart: true; uiLoading: no; uiScanning: no; uiError: no; filterMinCF: 0.0001; filterBeta: 0.001; warmupTolerance: 3; missTolerance: 10;`
    );
    scene.setAttribute('color-space', 'sRGB');
    scene.setAttribute('renderer', 'colorManagement: true, physicallyCorrectLights: true');
    scene.setAttribute('vr-mode-ui', 'enabled: false');
    scene.setAttribute('device-orientation-permission-ui', 'enabled: false');
    scene.setAttribute('embedded', '');

    const camera = document.createElement('a-camera');
    camera.setAttribute('position', '0 0 0');
    camera.setAttribute('look-controls', 'enabled: false');
    scene.appendChild(camera);

    markerConfig.letters.forEach((letter) => {
      const targetEntity = document.createElement('a-entity');
      targetEntity.setAttribute('mindar-image-target', `targetIndex: ${letter.index}`);

      // Kartu visual AR 3D di atas marker (diperbesar agar jelas meski kartu kecil)
      const plane = document.createElement('a-plane');
      plane.setAttribute('position', '0 0 0.12');
      plane.setAttribute('width', '1.35');
      plane.setAttribute('height', '1.35');
      plane.setAttribute('material', 'transparent: true; side: double;');
      plane.setAttribute(
        'hijaiyah-card',
        `arab: ${letter.arab}; nama: ${letter.nama}; latin: ${letter.latin}`
      );
      plane.setAttribute(
        'animation',
        'property: position; to: 0 0.06 0.16; dir: alternate; dur: 1400; loop: true; easing: easeInOutSine'
      );

      targetEntity.appendChild(plane);

      targetEntity.addEventListener('targetFound', () => {
        mindarTargetActive = true;
        clearCandidates();
        showDetectedHud(letter);
        showStatus(`Kartu ${letter.nama} (${letter.arab}) terdeteksi!`, 'info');
      });

      targetEntity.addEventListener('targetLost', () => {
        mindarTargetActive = false;
        if (currentDetectedLetter && currentDetectedLetter.id === letter.id) {
          hideDetectedHud();
          showStatus('Arahkan kamera ke kartu atau huruf Hijaiyah untuk memindai.', 'info');
        }
      });

      scene.appendChild(targetEntity);
    });

    scene.addEventListener('arReady', () => {
      placeholderEl.classList.add('hidden');
      reticleEl?.classList.add('visible');
      isScanning = true;
      stopBtn.disabled = false;
      if (freeScanBtn) freeScanBtn.disabled = false;

      // Pastikan elemen video dari MindAR tampil di atas background & aktif di Safari/mobile
      mountEl.querySelectorAll('video').forEach((video) => {
        video.setAttribute('playsinline', '');
        video.muted = true;
        video.style.zIndex = '1';
        if (video.paused) {
          video.play().catch(() => {});
        }
      });

      showStatus(
        `Kamera aktif (${markerConfig.label}). Arahkan huruf ke dalam kotak fokus untuk scan otomatis, atau tekan "Kenali Huruf (Bebas)".`,
        'info'
      );

      // Jalankan scan otomatis berkala agar gambar huruf dari Google/buku langsung terbaca tanpa klik
      if (autoScanTimer) clearInterval(autoScanTimer);
      autoScanTimer = setInterval(() => {
        if (!isScanning || mindarTargetActive) return;
        const videoEl = mountEl.querySelector('video');
        if (!videoEl || videoEl.readyState < 2) return;

        const result = recognizeFromVideoElement(videoEl);
        if (result.matched && result.best && result.best.score >= 0.46) {
          applyRecognitionResult(result, 'Deteksi otomatis');
        }
      }, 850);
    });

    scene.addEventListener('arError', (event) => {
      const detailError = event?.detail?.error;
      const reason =
        detailError === 'VIDEO_FAIL'
          ? 'Gagal membuka kamera. Pastikan izin kamera diizinkan dan kamera tidak dipakai aplikasi lain.'
          : 'MindAR gagal memuat kamera atau file marker (.mind). Periksa izin kamera dan file marker.';
      showStatus(reason, 'error');
      stopAR();
    });

    mountEl.innerHTML = '';
    mountEl.appendChild(scene);
    activeSceneEl = scene;
  }

  startBtn.addEventListener('click', startAR);
  stopBtn.addEventListener('click', stopAR);

  freeScanBtn?.addEventListener('click', () => {
    const videoEl = mountEl.querySelector('video');
    if (!videoEl) {
      showStatus('Aktifkan kamera terlebih dahulu sebelum memindai huruf.', 'warning');
      return;
    }
    const result = recognizeFromVideoElement(videoEl);
    applyRecognitionResult(result, 'Scan kamera bebas');
  });

  uploadBtn?.addEventListener('click', () => {
    uploadInput?.click();
  });

  uploadInput?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      showStatus('Menganalisis gambar huruf Hijaiyah...', 'info');
      const result = await recognizeFromImageFile(file);
      applyRecognitionResult(result, 'Upload gambar');
    } catch (err) {
      clearCandidates();
      showStatus(err?.message || 'Gagal menganalisis gambar.', 'error');
    } finally {
      uploadInput.value = '';
    }
  });

  playAudioBtn.addEventListener('click', async () => {
    if (!currentDetectedLetter) return;
    const result = await playLetterAudio(currentDetectedLetter);
    showStatus(result.message, result.played ? 'info' : 'warning');
  });

  refreshMarkerInfo();

  return {
    stopAR,
    refreshMarkerInfo,
  };
}
