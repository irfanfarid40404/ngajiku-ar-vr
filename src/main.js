import 'aframe';
import 'mind-ar/dist/mindar-image-aframe.prod.js';
import './css/style.css';

import { HIJAIYAH_LETTERS, getLetterById } from './js/hijaiyah.js';
import { playLetterAudio, stopAudio } from './js/audio.js';
import { initARScanner } from './js/ar.js';

const viewSections = {
  home: document.getElementById('view-home'),
  learn: document.getElementById('view-learn'),
  ar: document.getElementById('view-ar'),
};

const navButtons = document.querySelectorAll('[data-nav]');
const hijaiyahGridEl = document.getElementById('hijaiyah-grid');
const searchInputEl = document.getElementById('hijaiyah-search');
const countInfoEl = document.getElementById('hijaiyah-count');
const emptyStateEl = document.getElementById('hijaiyah-empty');
const emptyTextEl = document.getElementById('hijaiyah-empty-text');
const resetSearchBtn = document.getElementById('reset-search-btn');

// Quick try audio di halaman Beranda
const quickTryButtons = document.querySelectorAll('[data-quick-id]');
const quickTryStatusEl = document.getElementById('quick-try-status');

// Elemen Modal Detail Huruf
const modalEl = document.getElementById('letter-modal');
const modalCloseBtn = document.getElementById('modal-close-btn');
const modalArabEl = document.getElementById('modal-letter-arab');
const modalNameEl = document.getElementById('modal-letter-name');
const modalLatinEl = document.getElementById('modal-letter-latin');
const modalMakhrajEl = document.getElementById('modal-letter-makhraj');
const modalPlayAudioBtn = document.getElementById('modal-play-audio-btn');
const modalAudioStatusEl = document.getElementById('modal-audio-status');

let selectedLetter = null;
let lastFocusedElement = null;

// Inisialisasi AR Scanner
const arController = initARScanner({
  mountEl: document.getElementById('ar-scene-mount'),
  placeholderEl: document.getElementById('ar-placeholder'),
  startBtn: document.getElementById('ar-start-btn'),
  stopBtn: document.getElementById('ar-stop-btn'),
  statusBannerEl: document.getElementById('ar-status-banner'),
  modeTextEl: document.getElementById('ar-mode-text'),
  detectedHudEl: document.getElementById('ar-detected-hud'),
  detectedArabEl: document.getElementById('ar-detected-arab'),
  detectedNameEl: document.getElementById('ar-detected-name'),
  detectedSubEl: document.getElementById('ar-detected-sub'),
  playAudioBtn: document.getElementById('ar-play-audio-btn'),
});

function switchView(targetView) {
  if (!viewSections[targetView]) return;

  if (targetView !== 'ar') {
    arController.stopAR();
  } else {
    arController.refreshMarkerInfo();
  }
  stopAudio();

  Object.entries(viewSections).forEach(([key, section]) => {
    section.classList.toggle('active', key === targetView);
  });

  document.querySelectorAll('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === targetView);
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

navButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    switchView(btn.dataset.nav);
  });
});

quickTryButtons.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const letter = getLetterById(btn.dataset.quickId);
    if (!letter) return;
    const result = await playLetterAudio(letter);
    quickTryStatusEl.textContent = result.message;
    quickTryStatusEl.className = `status-banner show ${result.played ? 'info' : 'warning'}`;
  });
});

function openLetterModal(letter, triggerEl) {
  selectedLetter = letter;
  lastFocusedElement = triggerEl || document.activeElement;
  modalArabEl.textContent = letter.arab;
  modalNameEl.textContent = letter.nama;
  modalLatinEl.textContent = `Dibaca: ${letter.latin}`;
  modalMakhrajEl.textContent = letter.makhraj;
  modalAudioStatusEl.textContent = '';
  modalAudioStatusEl.className = 'status-banner';
  modalEl.classList.add('open');
  modalCloseBtn.focus();
}

function closeLetterModal() {
  stopAudio();
  modalEl.classList.remove('open');
  selectedLetter = null;
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
}

modalCloseBtn.addEventListener('click', closeLetterModal);
modalEl.addEventListener('click', (event) => {
  if (event.target === modalEl) {
    closeLetterModal();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modalEl.classList.contains('open')) {
    closeLetterModal();
  }
});

modalPlayAudioBtn.addEventListener('click', async () => {
  if (!selectedLetter) return;
  modalPlayAudioBtn.disabled = true;
  const result = await playLetterAudio(selectedLetter);
  modalPlayAudioBtn.disabled = false;

  modalAudioStatusEl.textContent = result.message;
  modalAudioStatusEl.className = `status-banner show ${result.played ? 'info' : 'warning'}`;
});

function renderHijaiyahGrid(filterQuery = '') {
  const query = filterQuery.trim().toLowerCase();
  const filtered = query
    ? HIJAIYAH_LETTERS.filter(
        (letter) =>
          letter.nama.toLowerCase().includes(query) ||
          letter.latin.toLowerCase().includes(query) ||
          letter.arab.includes(query)
      )
    : HIJAIYAH_LETTERS;

  countInfoEl.textContent = `Menampilkan ${filtered.length} dari ${HIJAIYAH_LETTERS.length} huruf`;

  if (filtered.length === 0) {
    hijaiyahGridEl.innerHTML = '';
    emptyTextEl.textContent = `Huruf "${filterQuery.trim()}" tidak ditemukan. Coba kata kunci lain seperti Alif, Ba, atau Mim.`;
    emptyStateEl.classList.add('show');
    return;
  }

  emptyStateEl.classList.remove('show');
  const fragment = document.createDocumentFragment();

  filtered.forEach((letter) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'letter-card';
    card.setAttribute('role', 'listitem');
    card.setAttribute('aria-label', `Huruf ${letter.nama}, dibaca ${letter.latin}`);

    const arabSpan = document.createElement('span');
    arabSpan.className = 'letter-card-arab arabic-font';
    arabSpan.setAttribute('lang', 'ar');
    arabSpan.textContent = letter.arab;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'letter-card-name';
    nameSpan.textContent = letter.nama;

    const latinSpan = document.createElement('span');
    latinSpan.className = 'letter-card-latin';
    latinSpan.textContent = letter.latin;

    card.append(arabSpan, nameSpan, latinSpan);
    card.addEventListener('click', () => openLetterModal(letter, card));
    fragment.appendChild(card);
  });

  hijaiyahGridEl.innerHTML = '';
  hijaiyahGridEl.appendChild(fragment);
}

searchInputEl.addEventListener('input', (event) => {
  renderHijaiyahGrid(event.target.value);
});

resetSearchBtn.addEventListener('click', () => {
  searchInputEl.value = '';
  renderHijaiyahGrid('');
  searchInputEl.focus();
});

renderHijaiyahGrid();
