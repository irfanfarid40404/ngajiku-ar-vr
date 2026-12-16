/**
 * Pengelola HTML5 Audio untuk pelafalan huruf Hijaiyah.
 * Tidak menghasilkan audio palsu; memverifikasi keberadaan file MP3
 * dan melaporkan status yang jujur kepada UI.
 */

let currentAudio = null;

export function stopAudio() {
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
}

/**
 * Memeriksa apakah file audio MP3 benar-benar tersedia di server/public.
 * Menggunakan HEAD request agar tidak mengunduh file berulang kali.
 */
export async function checkAudioExists(audioPath) {
  try {
    const response = await fetch(audioPath, { method: 'HEAD' });
    if (!response.ok) return false;
    const contentType = response.headers.get('content-type') || '';
    // Vite dev server mengembalikan index.html (text/html) jika file di public tidak ada
    if (contentType.includes('text/html')) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Memutar file audio MP3 huruf Hijaiyah menggunakan HTML5 Audio.
 * Mengembalikan objek hasil { played: boolean, message: string }.
 */
export async function playLetterAudio(letter) {
  if (!letter || !letter.audioPath) {
    return {
      played: false,
      message: 'Data audio untuk huruf ini tidak ditemukan.',
    };
  }

  stopAudio();

  const exists = await checkAudioExists(letter.audioPath);
  if (!exists) {
    return {
      played: false,
      message: `File audio belum tersedia (${letter.audioPath}). Silakan tambahkan file MP3 ke folder public/audio/.`,
    };
  }

  return new Promise((resolve) => {
    const audio = new Audio(letter.audioPath);
    currentAudio = audio;

    audio.addEventListener(
      'canplaythrough',
      async () => {
        try {
          await audio.play();
          resolve({
            played: true,
            message: `Memutar pelafalan huruf ${letter.nama}.`,
          });
        } catch (err) {
          resolve({
            played: false,
            message: `Gagal memutar audio ${letter.nama}: ${err.message}`,
          });
        }
      },
      { once: true }
    );

    audio.addEventListener(
      'error',
      () => {
        resolve({
          played: false,
          message: `File audio ${letter.audioPath} tidak dapat diputar atau format tidak didukung.`,
        });
      },
      { once: true }
    );

    audio.load();
  });
}
