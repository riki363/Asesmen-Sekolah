import type { SchoolBranding, SiswaItem } from './types';

export function formatNomorPesertaSiswa(
  siswa: SiswaItem,
  urutIndex: number,
  branding: SchoolBranding,
  overrideTemplate?: string
): string {
  if (siswa.noPesertaCustom) return siswa.noPesertaCustom;
  const tpl =
    overrideTemplate && overrideTemplate.trim() !== ''
      ? overrideTemplate.trim()
      : branding.templateNoPeserta || 'CBT-{NO}';

  const no3 = String(urutIndex + 1).padStart(3, '0');
  const no4 = String(urutIndex + 1).padStart(4, '0');
  const kelasClean = String(siswa.kelas || '').replace(/\s+/g, '');
  const jurClean = String(siswa.jurusan || '').replace(/\s+/g, '');
  const ruangClean = String(siswa.ruang || 'R01').replace(/\s+/g, '');

  return tpl
    .replace(/\{NO4\}/gi, no4)
    .replace(/\{NO\}/gi, no3)
    .replace(/\{KELAS\}/gi, kelasClean)
    .replace(/\{JURUSAN\}/gi, jurClean)
    .replace(/\{NISN\}/gi, String(siswa.nisn || ''))
    .replace(/\{RUANG\}/gi, ruangClean);
}

export function compressImageFileToDataUrl(
  file: File,
  maxDim = 650,
  format: 'image/jpeg' | 'image/png' = 'image/jpeg',
  quality = 0.78
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('File gambar tidak valid.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context tidak tersedia.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL(format, quality));
      };
      img.src = String(e.target?.result || '');
    };
    reader.readAsDataURL(file);
  });
}

let audioCtxAlarm: AudioContext | null = null;

export function inisialisasiAudioAlarm(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (AudioCtx && !audioCtxAlarm) {
      audioCtxAlarm = new AudioCtx();
    }
    if (audioCtxAlarm && audioCtxAlarm.state === 'suspended') {
      void audioCtxAlarm.resume();
    }
  } catch {
    // Ignore audio context errors on restricted browsers
  }
}

export function bunyikanAlarmKecurangan(): void {
  try {
    inisialisasiAudioAlarm();
    if (!audioCtxAlarm) return;
    const now = audioCtxAlarm.currentTime;
    for (let i = 0; i < 4; i++) {
      const start = now + i * 0.55;
      const osc = audioCtxAlarm.createOscillator();
      const gain = audioCtxAlarm.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(750, start);
      osc.frequency.exponentialRampToValueAtTime(1450, start + 0.25);
      osc.frequency.exponentialRampToValueAtTime(750, start + 0.5);

      gain.gain.setValueAtTime(0.01, start);
      gain.gain.linearRampToValueAtTime(0.85, start + 0.05);
      gain.gain.setValueAtTime(0.85, start + 0.45);
      gain.gain.linearRampToValueAtTime(0.01, start + 0.52);

      osc.connect(gain);
      gain.connect(audioCtxAlarm.destination);
      osc.start(start);
      osc.stop(start + 0.53);
    }
  } catch {
    // Ignore audio playback errors
  }
}

export function triggerPrintDocument(modeClass: 'print-kartu' | 'print-dh'): void {
  document.body.classList.remove('print-kartu', 'print-dh');
  document.body.classList.add(modeClass);
  window.print();
  setTimeout(() => {
    document.body.classList.remove('print-kartu', 'print-dh');
  }, 600);
}

export function generateRandomToken(length = 6): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let res = '';
  for (let i = 0; i < length; i++) {
    res += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return res;
}
