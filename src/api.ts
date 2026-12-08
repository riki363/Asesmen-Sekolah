import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreErrors';
import type {
  ActiveExamData,
  BootstrapPayload,
  GuruAdminItem,
  GuruPublicOption,
  HasilUjianItem,
  OpsiHuruf,
  PaketUjianItem,
  PanelSession,
  SchoolBranding,
  SesiAktifItem,
  SiswaItem,
  SoalAdminItem,
  SoalSiswaItem,
} from './types';

export const BOOTSTRAP_ADMIN_EMAIL = 'riki363@guru.smk.belajar.id';

const DEFAULT_BRANDING: SchoolBranding = {
  namaInstansi: 'SMK NEGERI 1 NUSANTARA',
  subjudulHeader: 'APLIKASI CBT — Sistem Asesmen Berbasis Komputer',
  logoUrl: '',
  judulUjian: 'Asesmen Sumatif Akhir Semester',
  token: 'CBT2026',
  durasi: 60,
  tampilkanNilai: true,
  templateNoPeserta: 'CBT-{NO}',
};

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

function assertValidId(value: string, label: string): string {
  const clean = String(value || '').trim();
  if (!clean || clean.length > 128 || !VALID_ID_RE.test(clean)) {
    throw new Error(
      `${label} hanya boleh berisi huruf, angka, tanda hubung (-), atau garis bawah (_).`
    );
  }
  return clean;
}

function genId(prefix: string): string {
  const rnd =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function requireVerifiedUser() {
  const u = auth.currentUser;
  if (!u || !u.emailVerified) {
    throw new Error('Silakan masuk dengan akun Google yang terverifikasi terlebih dahulu.');
  }
  return u;
}

// =========================================================================
// TIMEZONE & SCHEDULE HELPERS (WIB / Asia/Jakarta)
// =========================================================================
function formatWibDateTime(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute}:${map.second}`;
}

function parseJadwalToMillis(isoStr: string): number | null {
  const s = String(isoStr || '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) {
    const dt = new Date(s.slice(0, 16) + ':00+07:00');
    if (!Number.isNaN(dt.getTime())) return dt.getTime();
  }
  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime()) ? null : fallback.getTime();
}

function formatTampilJadwalWib(isoStr: string): string {
  const ms = parseJadwalToMillis(isoStr);
  if (!ms) return '-';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(ms));
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.day}/${map.month}/${map.year} ${map.hour}:${map.minute} WIB`;
}

function buildJadwalLabel(waktuMulai: string, waktuSelesai: string): string {
  if (!waktuMulai && !waktuSelesai) return 'Bebas (Kapan Saja)';
  return `${formatTampilJadwalWib(waktuMulai)} s/d ${formatTampilJadwalWib(waktuSelesai)}`;
}

function buildSiswaLookup(list: SiswaItem[]): Record<string, SiswaItem> {
  const map: Record<string, SiswaItem> = {};
  for (const s of list) {
    const raw = s.nisn.trim();
    if (!raw) continue;
    map[raw] = s;
    const stripped = raw.replace(/^0+/, '');
    if (stripped) map[stripped] = s;
  }
  return map;
}

function mapBrandingDoc(data: Record<string, unknown> | undefined): {
  branding: SchoolBranding;
  izinGambarUmum: boolean;
} {
  if (!data) {
    return { branding: { ...DEFAULT_BRANDING }, izinGambarUmum: false };
  }
  return {
    branding: {
      namaInstansi: String(data.namaInstansi || DEFAULT_BRANDING.namaInstansi),
      subjudulHeader: String(data.subjudulHeader || DEFAULT_BRANDING.subjudulHeader),
      logoUrl: String(data.logoUrl || ''),
      judulUjian: String(data.judulUjian || DEFAULT_BRANDING.judulUjian),
      token: String(data.token || DEFAULT_BRANDING.token),
      durasi: Number(data.durasi) || 60,
      tampilkanNilai: data.tampilkanNilai !== false,
      templateNoPeserta: String(data.templateNoPeserta || 'CBT-{NO}'),
    },
    izinGambarUmum: !!data.izinGambarUmum,
  };
}

function mapPaketDoc(id: string, d: Record<string, unknown>): PaketUjianItem {
  const waktuMulai = String(d.waktuMulai || '');
  const waktuSelesai = String(d.waktuSelesai || '');
  return {
    id,
    kodePaket: String(d.kodePaket || id),
    judul: String(d.judul || ''),
    mapel: String(d.mapel || ''),
    targetKelas: String(d.targetKelas || 'Semua Kelas'),
    token: String(d.token || ''),
    durasi: Number(d.durasi) || 60,
    nipGuru: String(d.nipGuru || ''),
    namaGuru: String(d.namaGuru || ''),
    ownerUid: String(d.ownerUid || ''),
    waktuMulai,
    waktuSelesai,
    jadwalLabel: buildJadwalLabel(waktuMulai, waktuSelesai),
    jumlahSoal: Number(d.jumlahSoal) || 0,
  };
}

function mapSoalDoc(id: string, d: Record<string, unknown>): SoalAdminItem {
  const rawKunci = String(d.kunci || 'A').trim().toUpperCase().charAt(0) as OpsiHuruf;
  const kunci: OpsiHuruf = ['A', 'B', 'C', 'D', 'E'].includes(rawKunci) ? rawKunci : 'A';
  return {
    id,
    kodePaket: String(d.kodePaket || ''),
    pertanyaan: String(d.pertanyaan || ''),
    opsiA: String(d.opsiA || ''),
    opsiB: String(d.opsiB || ''),
    opsiC: String(d.opsiC || ''),
    opsiD: String(d.opsiD || ''),
    opsiE: String(d.opsiE || ''),
    kunci,
    bobot: Number(d.bobot) || 1,
    gambar: String(d.gambar || ''),
    ownerUid: String(d.ownerUid || ''),
  };
}

function mapSiswaDoc(id: string, d: Record<string, unknown>): SiswaItem {
  return {
    id,
    nisn: String(d.nisn || id),
    nama: String(d.nama || ''),
    kelas: String(d.kelas || ''),
    jurusan: String(d.jurusan || ''),
    status: String(d.status || 'Belum Ujian'),
    akses: d.akses === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF',
    ruang: String(d.ruang || ''),
    noPesertaCustom: String(d.noPesertaCustom || ''),
  };
}

function makeHasilDocId(uid: string, nisn: string, kodePaket: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 28);
  const safeNisn = nisn.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const safeKode = kodePaket.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return `${safeUid}_${safeNisn}_${safeKode}`;
}

async function fetchAdminCollections() {
  const [settingsSnap, adminSecSnap, guruSnap, siswaSnap, paketSnap] =
    await Promise.all([
      getDoc(doc(db, 'settings', 'public')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/public')
      ),
      getDoc(doc(db, 'admin_settings', 'security')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'admin_settings/security')
      ),
      getDocs(query(collection(db, 'guru'), limit(500))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'guru')
      ),
      getDocs(query(collection(db, 'siswa'), limit(2000))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'siswa')
      ),
      getDocs(query(collection(db, 'paket'), limit(200))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'paket')
      ),
    ]);

  const { branding, izinGambarUmum } = mapBrandingDoc(
    settingsSnap.exists() ? (settingsSnap.data() as Record<string, unknown>) : undefined
  );
  const pinGuruUmum = adminSecSnap.exists()
    ? String(adminSecSnap.data().pinGuruUmum || '123456')
    : '123456';

  const daftarGuru: GuruAdminItem[] = guruSnap.docs
    .filter((d) => d.id !== 'UMUM')
    .map((d) => {
      const data = d.data();
      return {
        id: d.id,
        nip: String(data.nip || ''),
        nama: String(data.nama || ''),
        mapel: String(data.mapel || ''),
        pin: String(data.pin || ''),
        pinHash: String(data.pinHash || ''),
        izinGambar: !!data.izinGambar,
      };
    });

  const daftarSiswa: SiswaItem[] = siswaSnap.docs.map((d) =>
    mapSiswaDoc(d.id, d.data() as Record<string, unknown>)
  );

  const daftarPaket: PaketUjianItem[] = paketSnap.docs.map((d) =>
    mapPaketDoc(d.id, d.data() as Record<string, unknown>)
  );

  return {
    branding,
    izinGambarUmum,
    pinGuruUmum,
    daftarGuru,
    daftarSiswa,
    daftarPaket,
  };
}

async function fetchGuruPublicList(): Promise<GuruPublicOption[]> {
  const snap = await getDocs(
    query(collection(db, 'guru_public'), where('isPublic', '==', true), limit(200))
  ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'guru_public'));

  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      nip: String(data.nip || ''),
      nama: String(data.nama || ''),
      mapel: String(data.mapel || ''),
      izinGambar: !!data.izinGambar,
    };
  });
}

async function fetchVisiblePaketForSession(
  session: PanelSession
): Promise<PaketUjianItem[]> {
  if (session.role === 'ADMIN') {
    const snap = await getDocs(query(collection(db, 'paket'), limit(200))).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'paket')
    );
    return snap.docs.map((d) => mapPaketDoc(d.id, d.data() as Record<string, unknown>));
  }
  const snap = await getDocs(
    query(collection(db, 'paket'), where('ownerUid', '==', session.uid), limit(100))
  ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'paket'));
  return snap.docs.map((d) => mapPaketDoc(d.id, d.data() as Record<string, unknown>));
}

async function fetchSoalList(kodePaket: string): Promise<SoalAdminItem[]> {
  const snap = await getDocs(
    query(collection(db, 'paket', kodePaket, 'soal'), limit(500))
  ).catch((e) =>
    handleFirestoreError(e, OperationType.LIST, `paket/${kodePaket}/soal`)
  );
  return snap.docs.map((d) => mapSoalDoc(d.id, d.data() as Record<string, unknown>));
}

async function ensureAdminBaselineDocs(uid: string, email: string) {
  const batch = writeBatch(db);
  let hasWrites = false;

  const [adminSnap, settingsSnap, secSnap] = await Promise.all([
    getDoc(doc(db, 'admins', uid)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `admins/${uid}`)
    ),
    getDoc(doc(db, 'settings', 'public')).catch((e) =>
      handleFirestoreError(e, OperationType.GET, 'settings/public')
    ),
    getDoc(doc(db, 'admin_settings', 'security')).catch((e) =>
      handleFirestoreError(e, OperationType.GET, 'admin_settings/security')
    ),
  ]);

  if (!adminSnap.exists()) {
    batch.set(doc(db, 'admins', uid), {
      uid,
      email: email.slice(0, 160),
      createdAt: serverTimestamp(),
    });
    hasWrites = true;
  }

  if (!settingsSnap.exists()) {
    batch.set(doc(db, 'settings', 'public'), {
      ...DEFAULT_BRANDING,
      izinGambarUmum: false,
      updatedAt: serverTimestamp(),
    });
    hasWrites = true;
  }

  const pinUmum = secSnap.exists()
    ? String(secSnap.data().pinGuruUmum || '123456')
    : '123456';
  const pinAdmin = secSnap.exists()
    ? String(secSnap.data().pinAdmin || '999888')
    : '999888';

  if (!secSnap.exists()) {
    batch.set(doc(db, 'admin_settings', 'security'), {
      pinAdmin,
      pinGuruUmum: pinUmum,
      updatedAt: serverTimestamp(),
    });
    hasWrites = true;
  }

  const umumHash = await sha256Hex(`UMUM::${pinUmum}`);
  const umumPinSnap = await getDoc(doc(db, 'panel_pins', umumHash)).catch((e) =>
    handleFirestoreError(e, OperationType.GET, `panel_pins/${umumHash}`)
  );
  if (!umumPinSnap.exists()) {
    const izinUmum = settingsSnap.exists()
      ? !!settingsSnap.data().izinGambarUmum
      : false;
    batch.set(doc(db, 'panel_pins', umumHash), {
      role: 'GURU',
      guruId: 'UMUM',
      nip: 'UMUM',
      nama: 'Guru Mata Pelajaran (Umum)',
      mapel: '',
      izinGambar: izinUmum,
      updatedAt: serverTimestamp(),
    });
    hasWrites = true;
  }

  if (hasWrites) {
    await batch
      .commit()
      .catch((e) => handleFirestoreError(e, OperationType.WRITE, 'admin_bootstrap'));
  }

  return { pinAdmin, pinGuruUmum: pinUmum };
}

export const api = {
  async checkIsAdmin(): Promise<boolean> {
    const u = auth.currentUser;
    if (!u || !u.emailVerified) return false;
    if (u.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
      return true;
    }
    try {
      const snap = await getDoc(doc(db, 'admins', u.uid));
      return snap.exists();
    } catch {
      return false;
    }
  },

  async bootstrap(): Promise<BootstrapPayload> {
    requireVerifiedUser();
    const [settingsSnap, guruList] = await Promise.all([
      getDoc(doc(db, 'settings', 'public')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/public')
      ),
      fetchGuruPublicList(),
    ]);
    const { branding } = mapBrandingDoc(
      settingsSnap.exists() ? (settingsSnap.data() as Record<string, unknown>) : undefined
    );
    return {
      branding,
      guruList,
      siswaLookup: {},
    };
  },

  async lookupSiswa(nisn: string): Promise<{ siswa: SiswaItem | null }> {
    requireVerifiedUser();
    const key = String(nisn || '').trim();
    if (!key || !VALID_ID_RE.test(key) || key.length > 40) {
      return { siswa: null };
    }
    const snap = await getDoc(doc(db, 'siswa', key)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `siswa/${key}`)
    );
    if (snap.exists()) {
      return { siswa: mapSiswaDoc(snap.id, snap.data() as Record<string, unknown>) };
    }
    const noZero = key.replace(/^0+/, '');
    if (noZero && noZero !== key) {
      const snap2 = await getDoc(doc(db, 'siswa', noZero)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `siswa/${noZero}`)
      );
      if (snap2.exists()) {
        return { siswa: mapSiswaDoc(snap2.id, snap2.data() as Record<string, unknown>) };
      }
    }
    return { siswa: null };
  },

  async loginPanel(payload: {
    role: 'ADMIN' | 'GURU';
    guruSelection: string;
    pin: string;
  }): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    session?: PanelSession;
    branding?: SchoolBranding;
    daftarGuru?: GuruAdminItem[];
    izinGambarUmum?: boolean;
    pinGuruUmum?: string;
    daftarSiswa?: SiswaItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    const user = requireVerifiedUser();
    const p = String(payload.pin || '').trim();

    if (payload.role === 'ADMIN') {
      const isAdm = await this.checkIsAdmin();
      if (!isAdm) {
        return {
          status: 'ERROR',
          message: `Akses Admin ditolak. Akun Google (${user.email || user.uid}) belum terdaftar sebagai Admin Sekolah.`,
        };
      }

      const { pinAdmin } = await ensureAdminBaselineDocs(
        user.uid,
        user.email || BOOTSTRAP_ADMIN_EMAIL
      );

      if (p && p !== '__GOOGLE_ADMIN__' && p !== pinAdmin) {
        return { status: 'ERROR', message: 'PIN Admin salah!' };
      }

      const data = await fetchAdminCollections();
      const session: PanelSession = {
        role: 'ADMIN',
        uid: user.uid,
        pin: pinAdmin,
        nipGuru: 'ADMIN',
        namaGuru: 'Administrator Sekolah',
        mapelGuru: 'Semua Mapel',
        label: 'Administrator Sekolah',
        izinGambar: true,
      };
      return {
        status: 'OK',
        session,
        ...data,
      };
    }

    if (payload.role === 'GURU') {
      if (!p) {
        return { status: 'ERROR', message: 'Silakan masukkan PIN keamanan!' };
      }
      const guruId = payload.guruSelection === 'UMUM' ? 'UMUM' : payload.guruSelection;
      if (!VALID_ID_RE.test(guruId)) {
        return { status: 'ERROR', message: 'Pilihan guru tidak valid.' };
      }

      const pinHash = await sha256Hex(`${guruId}::${p}`);
      const pinSnap = await getDoc(doc(db, 'panel_pins', pinHash)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `panel_pins/${pinHash}`)
      );

      if (!pinSnap.exists()) {
        return {
          status: 'ERROR',
          message:
            guruId === 'UMUM'
              ? 'PIN Guru Umum salah atau Admin belum mengaktifkan data sekolah.'
              : 'PIN Guru salah! Pastikan pilihan nama guru & PIN sesuai.',
        };
      }

      const pinData = pinSnap.data();
      const nip = String(pinData.nip || 'UMUM').slice(0, 64);
      const nama = String(pinData.nama || 'Guru Mata Pelajaran (Umum)').slice(0, 120);
      const mapel = String(pinData.mapel || '').slice(0, 120);
      const izinGambar = !!pinData.izinGambar;

      await setDoc(doc(db, 'teachers', user.uid), {
        uid: user.uid,
        nip,
        nama,
        mapel,
        izinGambar,
        pinHash,
        updatedAt: serverTimestamp(),
      }).catch((e) =>
        handleFirestoreError(e, OperationType.WRITE, `teachers/${user.uid}`)
      );

      const settingsSnap = await getDoc(doc(db, 'settings', 'public')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/public')
      );
      const { branding } = mapBrandingDoc(
        settingsSnap.exists() ? (settingsSnap.data() as Record<string, unknown>) : undefined
      );

      const session: PanelSession = {
        role: 'GURU',
        uid: user.uid,
        pin: p,
        guruId,
        nipGuru: nip,
        namaGuru: nama,
        mapelGuru: mapel,
        label:
          guruId === 'UMUM'
            ? 'Guru Mata Pelajaran (Umum)'
            : `${nama} (${mapel || 'Mapel'})`,
        izinGambar,
      };
      const daftarPaket = await fetchVisiblePaketForSession(session);

      return {
        status: 'OK',
        session,
        branding,
        daftarPaket,
      };
    }

    return { status: 'ERROR', message: 'Peran login tidak dikenali.' };
  },

  async refreshAdmin(session: PanelSession): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    branding?: SchoolBranding;
    daftarGuru?: GuruAdminItem[];
    izinGambarUmum?: boolean;
    pinGuruUmum?: string;
    daftarSiswa?: SiswaItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    const data = await fetchAdminCollections();
    return { status: 'OK', ...data };
  },

  async saveSettings(
    session: PanelSession,
    config: SchoolBranding
  ): Promise<{ status: 'OK' | 'ERROR'; message: string; branding?: SchoolBranding }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    const existingSnap = await getDoc(doc(db, 'settings', 'public')).catch((e) =>
      handleFirestoreError(e, OperationType.GET, 'settings/public')
    );
    const izinGambarUmum = existingSnap.exists()
      ? !!existingSnap.data().izinGambarUmum
      : false;

    const cleanBranding: SchoolBranding = {
      namaInstansi: (config.namaInstansi.trim() || 'SISTEM ASESMEN SMA/SMK').slice(0, 160),
      subjudulHeader: (config.subjudulHeader.trim() || 'APLIKASI CBT').slice(0, 200),
      logoUrl: config.logoUrl.trim().slice(0, 250000),
      judulUjian: (config.judulUjian.trim() || 'Asesmen Sekolah').slice(0, 160),
      token: (config.token.trim().toUpperCase() || 'CBT2026').slice(0, 40),
      durasi: Math.min(600, Math.max(5, Number(config.durasi) || 60)),
      tampilkanNilai: !!config.tampilkanNilai,
      templateNoPeserta: (config.templateNoPeserta.trim() || 'CBT-{NO}').slice(0, 80),
    };

    await setDoc(doc(db, 'settings', 'public'), {
      ...cleanBranding,
      izinGambarUmum,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.WRITE, 'settings/public'));

    return {
      status: 'OK',
      message: 'Pengaturan Sekolah Tersimpan ke Cloud Firestore!',
      branding: cleanBranding,
    };
  },

  async addGuru(
    session: PanelSession,
    guru: { nip: string; nama: string; mapel: string; pin: string; izinGambar: boolean }
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    daftarGuru?: GuruAdminItem[];
    guruPublicList?: GuruPublicOption[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    const namaClean = guru.nama.trim().slice(0, 120);
    const pinClean = guru.pin.trim().slice(0, 40);
    if (!namaClean || !pinClean) {
      return { status: 'ERROR', message: 'Nama Guru dan PIN Login wajib diisi!' };
    }

    const id = genId('gur');
    const nipClean = guru.nip.trim().slice(0, 64);
    const mapelClean = guru.mapel.trim().slice(0, 120);
    const pinHash = await sha256Hex(`${id}::${pinClean}`);

    const batch = writeBatch(db);
    batch.set(doc(db, 'guru', id), {
      nip: nipClean,
      nama: namaClean,
      mapel: mapelClean,
      pin: pinClean,
      pinHash,
      izinGambar: !!guru.izinGambar,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'guru_public', id), {
      nip: nipClean,
      nama: namaClean,
      mapel: mapelClean,
      izinGambar: !!guru.izinGambar,
      isPublic: true,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'panel_pins', pinHash), {
      role: 'GURU',
      guruId: id,
      nip: nipClean,
      nama: namaClean,
      mapel: mapelClean,
      izinGambar: !!guru.izinGambar,
      updatedAt: serverTimestamp(),
    });

    await batch
      .commit()
      .catch((e) => handleFirestoreError(e, OperationType.WRITE, 'guru_add_batch'));

    const [{ daftarGuru }, guruPublicList] = await Promise.all([
      fetchAdminCollections(),
      fetchGuruPublicList(),
    ]);
    return { status: 'OK', daftarGuru, guruPublicList };
  },

  async toggleIzinGambarGuru(
    session: PanelSession,
    id: string,
    izinkan: boolean
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    daftarGuru?: GuruAdminItem[];
    izinGambarUmum?: boolean;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
    }

    if (id === 'UMUM') {
      const secSnap = await getDoc(doc(db, 'admin_settings', 'security')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'admin_settings/security')
      );
      const pinUmum = secSnap.exists()
        ? String(secSnap.data().pinGuruUmum || '123456')
        : '123456';
      const umumHash = await sha256Hex(`UMUM::${pinUmum}`);

      const batch = writeBatch(db);
      batch.update(doc(db, 'settings', 'public'), {
        izinGambarUmum: izinkan,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'panel_pins', umumHash), {
        role: 'GURU',
        guruId: 'UMUM',
        nip: 'UMUM',
        nama: 'Guru Mata Pelajaran (Umum)',
        mapel: '',
        izinGambar: izinkan,
        updatedAt: serverTimestamp(),
      });
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.WRITE, 'guru_umum_izin'));
    } else {
      const guruSnap = await getDoc(doc(db, 'guru', id)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `guru/${id}`)
      );
      if (guruSnap.exists()) {
        const g = guruSnap.data();
        const pinHash = String(
          g.pinHash || (await sha256Hex(`${id}::${String(g.pin || '')}`))
        );
        const batch = writeBatch(db);
        batch.update(doc(db, 'guru', id), {
          izinGambar: izinkan,
          updatedAt: serverTimestamp(),
        });
        batch.update(doc(db, 'guru_public', id), {
          izinGambar: izinkan,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'panel_pins', pinHash), {
          role: 'GURU',
          guruId: id,
          nip: String(g.nip || ''),
          nama: String(g.nama || ''),
          mapel: String(g.mapel || ''),
          izinGambar: izinkan,
          updatedAt: serverTimestamp(),
        });
        await batch
          .commit()
          .catch((e) => handleFirestoreError(e, OperationType.WRITE, `guru/${id}`));
      }
    }

    const { daftarGuru, izinGambarUmum } = await fetchAdminCollections();
    return { status: 'OK', daftarGuru, izinGambarUmum };
  },

  async deleteGuru(
    session: PanelSession,
    id: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    daftarGuru?: GuruAdminItem[];
    guruPublicList?: GuruPublicOption[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR' };
    }
    const guruSnap = await getDoc(doc(db, 'guru', id)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `guru/${id}`)
    );
    const batch = writeBatch(db);
    batch.delete(doc(db, 'guru', id));
    batch.delete(doc(db, 'guru_public', id));
    if (guruSnap.exists()) {
      const pinHash = String(
        guruSnap.data().pinHash ||
          (await sha256Hex(`${id}::${String(guruSnap.data().pin || '')}`))
      );
      batch.delete(doc(db, 'panel_pins', pinHash));
    }
    await batch
      .commit()
      .catch((e) => handleFirestoreError(e, OperationType.DELETE, `guru/${id}`));

    const [{ daftarGuru }, guruPublicList] = await Promise.all([
      fetchAdminCollections(),
      fetchGuruPublicList(),
    ]);
    return { status: 'OK', daftarGuru, guruPublicList };
  },

  async bulkImportGuru(
    session: PanelSession,
    rows: Array<{
      nip: string;
      nama: string;
      mapel: string;
      pin: string;
      izinGambar: boolean;
    }>
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    inserted?: number;
    daftarGuru?: GuruAdminItem[];
    guruPublicList?: GuruPublicOption[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }

    const prepared: Array<{
      id: string;
      nip: string;
      nama: string;
      mapel: string;
      pin: string;
      pinHash: string;
      izinGambar: boolean;
    }> = [];

    for (const r of rows) {
      const namaClean = r.nama.trim().slice(0, 120);
      const pinClean = r.pin.trim().slice(0, 40);
      if (!namaClean || !pinClean) continue;
      const id = genId('gur');
      const nipClean = r.nip.trim().slice(0, 64);
      const mapelClean = r.mapel.trim().slice(0, 120);
      const pinHash = await sha256Hex(`${id}::${pinClean}`);
      prepared.push({
        id,
        nip: nipClean,
        nama: namaClean,
        mapel: mapelClean,
        pin: pinClean,
        pinHash,
        izinGambar: !!r.izinGambar,
      });
    }

    if (prepared.length === 0) {
      return {
        status: 'ERROR',
        message: 'Tidak ada baris data guru yang valid untuk diimpor.',
      };
    }

    for (let i = 0; i < prepared.length; i += 120) {
      const chunk = prepared.slice(i, i + 120);
      const batch = writeBatch(db);
      for (const g of chunk) {
        batch.set(doc(db, 'guru', g.id), {
          nip: g.nip,
          nama: g.nama,
          mapel: g.mapel,
          pin: g.pin,
          pinHash: g.pinHash,
          izinGambar: g.izinGambar,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'guru_public', g.id), {
          nip: g.nip,
          nama: g.nama,
          mapel: g.mapel,
          izinGambar: g.izinGambar,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'panel_pins', g.pinHash), {
          role: 'GURU',
          guruId: g.id,
          nip: g.nip,
          nama: g.nama,
          mapel: g.mapel,
          izinGambar: g.izinGambar,
          updatedAt: serverTimestamp(),
        });
      }
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.WRITE, 'guru_bulk_import'));
    }

    const [{ daftarGuru }, guruPublicList] = await Promise.all([
      fetchAdminCollections(),
      fetchGuruPublicList(),
    ]);
    return {
      status: 'OK',
      message: `${prepared.length} data guru berhasil diimpor ke Cloud Firestore.`,
      inserted: prepared.length,
      daftarGuru,
      guruPublicList,
    };
  },

  async addSiswa(
    session: PanelSession,
    siswa: { nisn: string; nama: string; kelas: string; jurusan: string }
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    daftarSiswa?: SiswaItem[];
    siswaLookup?: Record<string, SiswaItem>;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    let nisnClean = '';
    try {
      nisnClean = assertValidId(siswa.nisn, 'NISN').slice(0, 40);
    } catch (err) {
      return {
        status: 'ERROR',
        message: err instanceof Error ? err.message : 'NISN tidak valid.',
      };
    }
    const namaClean = siswa.nama.trim().slice(0, 120);
    const kelasClean = siswa.kelas.trim().slice(0, 30);
    const jurusanClean = siswa.jurusan.trim().slice(0, 50);
    if (!namaClean || !kelasClean || !jurusanClean) {
      return { status: 'ERROR', message: 'Semua kolom siswa wajib diisi!' };
    }

    const existing = await getDoc(doc(db, 'siswa', nisnClean)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `siswa/${nisnClean}`)
    );
    if (existing.exists()) {
      return { status: 'ERROR', message: `NISN ${nisnClean} sudah terdaftar!` };
    }

    await setDoc(doc(db, 'siswa', nisnClean), {
      nisn: nisnClean,
      nama: namaClean,
      kelas: kelasClean,
      jurusan: jurusanClean,
      status: 'Belum Ujian',
      akses: 'AKTIF',
      ruang: '',
      noPesertaCustom: '',
      updatedAt: serverTimestamp(),
    }).catch((e) =>
      handleFirestoreError(e, OperationType.CREATE, `siswa/${nisnClean}`)
    );

    const { daftarSiswa } = await fetchAdminCollections();
    return {
      status: 'OK',
      message: 'Data siswa berhasil ditambahkan ke Cloud Firestore.',
      daftarSiswa,
      siswaLookup: buildSiswaLookup(daftarSiswa),
    };
  },

  async bulkImportSiswa(
    session: PanelSession,
    rows: Array<{
      nisn: string;
      nama: string;
      kelas: string;
      jurusan: string;
      ruang?: string;
      noPesertaCustom?: string;
      akses?: 'AKTIF' | 'NONAKTIF';
    }>,
    overwriteExisting: boolean
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    inserted?: number;
    updated?: number;
    skipped?: number;
    daftarSiswa?: SiswaItem[];
    siswaLookup?: Record<string, SiswaItem>;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }

    const existingSnap = await getDocs(
      query(collection(db, 'siswa'), limit(2000))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'siswa'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));

    type OpsItem = {
      nisn: string;
      nama: string;
      kelas: string;
      jurusan: string;
      ruang: string;
      noPesertaCustom: string;
      akses: 'AKTIF' | 'NONAKTIF';
      isUpdate: boolean;
    };

    const ops: OpsItem[] = [];
    const seen = new Set<string>();
    let skipped = 0;

    for (const r of rows) {
      const nisnClean = String(r.nisn || '').trim().replace(/\s+/g, '').slice(0, 40);
      if (!nisnClean || !VALID_ID_RE.test(nisnClean) || seen.has(nisnClean)) {
        skipped++;
        continue;
      }
      const namaClean = r.nama.trim().slice(0, 120);
      const kelasClean = r.kelas.trim().slice(0, 30);
      const jurusanClean = (r.jurusan.trim() || 'Umum').slice(0, 50);
      if (!namaClean || !kelasClean || !jurusanClean) {
        skipped++;
        continue;
      }
      seen.add(nisnClean);

      const exists = existingIds.has(nisnClean);
      if (exists && !overwriteExisting) {
        skipped++;
        continue;
      }

      ops.push({
        nisn: nisnClean,
        nama: namaClean,
        kelas: kelasClean,
        jurusan: jurusanClean,
        ruang: String(r.ruang || '').trim().slice(0, 60),
        noPesertaCustom: String(r.noPesertaCustom || '').trim().slice(0, 60),
        akses: r.akses === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF',
        isUpdate: exists,
      });
    }

    if (ops.length === 0) {
      return {
        status: 'ERROR',
        message:
          skipped > 0
            ? `Semua (${skipped}) baris dilewati karena NISN sudah terdaftar atau format tidak valid.`
            : 'Tidak ada data siswa yang valid untuk diimpor.',
      };
    }

    let inserted = 0;
    let updated = 0;
    for (let i = 0; i < ops.length; i += 400) {
      const chunk = ops.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const ref = doc(db, 'siswa', item.nisn);
        if (item.isUpdate) {
          updated++;
          batch.update(ref, {
            nama: item.nama,
            kelas: item.kelas,
            jurusan: item.jurusan,
            akses: item.akses,
            ruang: item.ruang,
            noPesertaCustom: item.noPesertaCustom,
            updatedAt: serverTimestamp(),
          });
        } else {
          inserted++;
          batch.set(ref, {
            nisn: item.nisn,
            nama: item.nama,
            kelas: item.kelas,
            jurusan: item.jurusan,
            status: 'Belum Ujian',
            akses: item.akses,
            ruang: item.ruang,
            noPesertaCustom: item.noPesertaCustom,
            updatedAt: serverTimestamp(),
          });
        }
      }
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.WRITE, 'siswa_bulk_import'));
    }

    const { daftarSiswa } = await fetchAdminCollections();
    const parts: string[] = [];
    if (inserted > 0) parts.push(`${inserted} siswa baru ditambahkan`);
    if (updated > 0) parts.push(`${updated} data siswa diperbarui`);
    if (skipped > 0) parts.push(`${skipped} baris dilewati`);

    return {
      status: 'OK',
      message: `Import selesai: ${parts.join(', ')}.`,
      inserted,
      updated,
      skipped,
      daftarSiswa,
      siswaLookup: buildSiswaLookup(daftarSiswa),
    };
  },

  async toggleAksesSiswa(
    session: PanelSession,
    id: string,
    statusBaru: 'AKTIF' | 'NONAKTIF'
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    daftarSiswa?: SiswaItem[];
    siswaLookup?: Record<string, SiswaItem>;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    await updateDoc(doc(db, 'siswa', id), {
      akses: statusBaru,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `siswa/${id}`));

    const { daftarSiswa } = await fetchAdminCollections();
    return {
      status: 'OK',
      message: `Status akses siswa berhasil diubah menjadi ${statusBaru}`,
      daftarSiswa,
      siswaLookup: buildSiswaLookup(daftarSiswa),
    };
  },

  async deleteSiswa(
    session: PanelSession,
    id: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    daftarSiswa?: SiswaItem[];
    siswaLookup?: Record<string, SiswaItem>;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR' };
    }
    await deleteDoc(doc(db, 'siswa', id)).catch((e) =>
      handleFirestoreError(e, OperationType.DELETE, `siswa/${id}`)
    );
    const { daftarSiswa } = await fetchAdminCollections();
    return {
      status: 'OK',
      daftarSiswa,
      siswaLookup: buildSiswaLookup(daftarSiswa),
    };
  },

  async savePembagianRuang(
    session: PanelSession,
    namaRuang: string,
    siswaIds: string[]
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    daftarSiswa?: SiswaItem[];
    siswaLookup?: Record<string, SiswaItem>;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
    }
    const cleanRuang = namaRuang.trim().slice(0, 60);
    for (let i = 0; i < siswaIds.length; i += 400) {
      const chunk = siswaIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const sid of chunk) {
        batch.update(doc(db, 'siswa', sid), {
          ruang: cleanRuang,
          updatedAt: serverTimestamp(),
        });
      }
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.UPDATE, 'siswa_ruang_batch'));
    }

    const { daftarSiswa } = await fetchAdminCollections();
    return {
      status: 'OK',
      message: cleanRuang
        ? `${siswaIds.length} peserta berhasil ditempatkan ke "${cleanRuang}".`
        : `${siswaIds.length} peserta berhasil dihapus dari pembagian ruang.`,
      daftarSiswa,
      siswaLookup: buildSiswaLookup(daftarSiswa),
    };
  },

  async saveTemplateNoPeserta(
    session: PanelSession,
    templateStr: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    templateNoPeserta?: string;
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
    }
    const tpl = (templateStr.trim() || 'CBT-{NO}').slice(0, 80);
    await updateDoc(doc(db, 'settings', 'public'), {
      templateNoPeserta: tpl,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, 'settings/public'));

    return {
      status: 'OK',
      message: `Template Nomor Peserta "${tpl}" berhasil disimpan!`,
      templateNoPeserta: tpl,
    };
  },

  async savePaket(
    session: PanelSession,
    paket: {
      id?: string;
      kodePaket?: string;
      judul: string;
      mapel: string;
      targetKelas: string;
      token: string;
      durasi: number;
      waktuMulai: string;
      waktuSelesai: string;
      nipGuru: string;
      namaGuru: string;
    }
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    daftarPaket?: PaketUjianItem[];
  }> {
    const user = requireVerifiedUser();
    const judul = paket.judul.trim().slice(0, 160);
    let tokenBaru = '';
    try {
      tokenBaru = assertValidId(paket.token.toUpperCase(), 'Token Ujian').slice(0, 40);
    } catch (err) {
      return {
        status: 'ERROR',
        message: err instanceof Error ? err.message : 'Token Ujian tidak valid.',
      };
    }

    if (!judul || !tokenBaru) {
      return { status: 'ERROR', message: 'Judul Naskah Ujian dan Token Ujian wajib diisi!' };
    }

    const wMulai = String(paket.waktuMulai || '').trim().slice(0, 32);
    const wSelesai = String(paket.waktuSelesai || '').trim().slice(0, 32);
    if (wMulai && wSelesai) {
      const msM = parseJadwalToMillis(wMulai);
      const msS = parseJadwalToMillis(wSelesai);
      if (msM && msS && msS <= msM) {
        return {
          status: 'ERROR',
          message: 'Waktu Selesai Ujian harus lebih akhir daripada Waktu Mulai Ujian!',
        };
      }
    }

    const mapel = (paket.mapel.trim() || session.mapelGuru || 'Umum').slice(0, 120);
    const targetKelas = (paket.targetKelas.trim() || 'Semua Kelas').slice(0, 80);
    const durasi = Math.min(600, Math.max(5, Number(paket.durasi) || 60));

    const kodeTarget = paket.kodePaket || paket.id || '';
    const tokenSnap = await getDoc(doc(db, 'paket_tokens', tokenBaru)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket_tokens/${tokenBaru}`)
    );
    if (tokenSnap.exists() && tokenSnap.data().kodePaket !== kodeTarget) {
      return {
        status: 'ERROR',
        message: `Token "${tokenBaru}" sudah digunakan paket ujian lain. Gunakan token lain!`,
      };
    }

    if (kodeTarget) {
      const existingSnap = await getDoc(doc(db, 'paket', kodeTarget)).catch((e) =>
        handleFirestoreError(e, OperationType.GET, `paket/${kodeTarget}`)
      );
      if (!existingSnap.exists()) {
        return { status: 'ERROR', message: 'Paket ujian tidak ditemukan.' };
      }
      const existing = existingSnap.data();
      const oldToken = String(existing.token || '');
      const ownerUid = String(existing.ownerUid || user.uid);

      const batch = writeBatch(db);
      batch.update(doc(db, 'paket', kodeTarget), {
        judul,
        mapel,
        targetKelas,
        token: tokenBaru,
        durasi,
        waktuMulai: wMulai,
        waktuSelesai: wSelesai,
        updatedAt: serverTimestamp(),
      });
      if (oldToken !== tokenBaru) {
        if (oldToken) batch.delete(doc(db, 'paket_tokens', oldToken));
        batch.set(doc(db, 'paket_tokens', tokenBaru), {
          token: tokenBaru,
          kodePaket: kodeTarget,
          ownerUid,
          updatedAt: serverTimestamp(),
        });
      }
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.UPDATE, `paket/${kodeTarget}`));
    } else {
      const kodeBaru = `PKT-${Date.now().toString().slice(-6)}`;
      const nipPembuat = (
        session.role === 'GURU'
          ? session.nipGuru || paket.nipGuru || 'UMUM'
          : paket.nipGuru || 'ADMIN'
      ).slice(0, 64);
      const namaPembuat = (
        session.role === 'GURU'
          ? paket.namaGuru || session.namaGuru
          : paket.namaGuru || 'Administrator'
      ).slice(0, 120);

      const batch = writeBatch(db);
      batch.set(doc(db, 'paket', kodeBaru), {
        kodePaket: kodeBaru,
        judul,
        mapel,
        targetKelas,
        token: tokenBaru,
        durasi,
        nipGuru: nipPembuat,
        namaGuru: namaPembuat,
        ownerUid: user.uid,
        waktuMulai: wMulai,
        waktuSelesai: wSelesai,
        jumlahSoal: 0,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'paket_tokens', tokenBaru), {
        token: tokenBaru,
        kodePaket: kodeBaru,
        ownerUid: user.uid,
        updatedAt: serverTimestamp(),
      });
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.CREATE, `paket/${kodeBaru}`));
    }

    const daftarPaket = await fetchVisiblePaketForSession(session);
    return {
      status: 'OK',
      message: 'Paket Ujian, Jadwal & Token berhasil disimpan ke Cloud Firestore!',
      daftarPaket,
    };
  },

  async deletePaket(
    session: PanelSession,
    id: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    daftarPaket?: PaketUjianItem[];
  }> {
    requireVerifiedUser();
    const paketSnap = await getDoc(doc(db, 'paket', id)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket/${id}`)
    );
    const soalSnap = await getDocs(query(collection(db, 'paket', id, 'soal'), limit(500))).catch(
      (e) => handleFirestoreError(e, OperationType.LIST, `paket/${id}/soal`)
    );

    const soalDocs = soalSnap.docs;
    for (let i = 0; i < soalDocs.length; i += 400) {
      const batch = writeBatch(db);
      for (const sd of soalDocs.slice(i, i + 400)) {
        batch.delete(sd.ref);
      }
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.DELETE, `paket/${id}/soal`));
    }

    const batch = writeBatch(db);
    if (paketSnap.exists() && paketSnap.data().token) {
      batch.delete(doc(db, 'paket_tokens', String(paketSnap.data().token)));
    }
    batch.delete(doc(db, 'paket', id));
    await batch
      .commit()
      .catch((e) => handleFirestoreError(e, OperationType.DELETE, `paket/${id}`));

    const daftarPaket = await fetchVisiblePaketForSession(session);
    return { status: 'OK', daftarPaket };
  },

  async getSoalPaket(
    session: PanelSession,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    soal?: SoalAdminItem[];
    izinGambar?: boolean;
  }> {
    requireVerifiedUser();
    const [soal, izinGambar] = await Promise.all([
      fetchSoalList(kodePaket),
      (async () => {
        if (session.role === 'ADMIN') return true;
        if (session.guruId === 'UMUM') {
          const s = await getDoc(doc(db, 'settings', 'public')).catch(() => null);
          return s?.exists() ? !!s.data().izinGambarUmum : session.izinGambar;
        }
        if (session.guruId) {
          const g = await getDoc(doc(db, 'guru_public', session.guruId)).catch(() => null);
          return g?.exists() ? !!g.data().izinGambar : session.izinGambar;
        }
        return session.izinGambar;
      })(),
    ]);

    return { status: 'OK', soal, izinGambar };
  },

  async addSoal(
    session: PanelSession,
    dataBaru: {
      kodePaket: string;
      namaGuru: string;
      pertanyaan: string;
      gambar: string;
      opsiA: string;
      opsiB: string;
      opsiC: string;
      opsiD: string;
      opsiE: string;
      kunci: OpsiHuruf;
      bobot: number;
    }
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    soal?: SoalAdminItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    const user = requireVerifiedUser();
    const kodePaket = dataBaru.kodePaket.trim();
    if (!kodePaket) {
      return { status: 'ERROR', message: 'Pilih atau buat Paket Ujian Anda terlebih dahulu!' };
    }

    const paketSnap = await getDoc(doc(db, 'paket', kodePaket)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket/${kodePaket}`)
    );
    if (!paketSnap.exists()) {
      return { status: 'ERROR', message: 'Paket ujian tidak ditemukan.' };
    }
    const paketOwnerUid = String(paketSnap.data().ownerUid || user.uid);
    const currentCount = Number(paketSnap.data().jumlahSoal) || 0;

    const soalId = genId('sol');
    const batch = writeBatch(db);
    batch.set(doc(db, 'paket', kodePaket, 'soal', soalId), {
      kodePaket,
      pertanyaan: dataBaru.pertanyaan.trim().slice(0, 4000),
      opsiA: dataBaru.opsiA.trim().slice(0, 1500),
      opsiB: dataBaru.opsiB.trim().slice(0, 1500),
      opsiC: dataBaru.opsiC.trim().slice(0, 1500),
      opsiD: dataBaru.opsiD.trim().slice(0, 1500),
      opsiE: dataBaru.opsiE.trim().slice(0, 1500),
      kunci: dataBaru.kunci,
      bobot: Math.min(1000, Math.max(0.1, Number(dataBaru.bobot) || 1)),
      gambar: dataBaru.gambar.trim().slice(0, 250000),
      ownerUid: paketOwnerUid,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'paket', kodePaket), {
      jumlahSoal: currentCount + 1,
      updatedAt: serverTimestamp(),
    });
    await batch
      .commit()
      .catch((e) =>
        handleFirestoreError(e, OperationType.CREATE, `paket/${kodePaket}/soal/${soalId}`)
      );

    const [soal, daftarPaket] = await Promise.all([
      fetchSoalList(kodePaket),
      fetchVisiblePaketForSession(session),
    ]);
    return { status: 'OK', message: 'Soal Tersimpan ke Paket Anda!', soal, daftarPaket };
  },

  async updateGambarSoal(
    _session: PanelSession,
    id: string,
    gambarBaru: string,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    soal?: SoalAdminItem[];
  }> {
    requireVerifiedUser();
    const cleanImg = gambarBaru.trim().slice(0, 250000);
    await updateDoc(doc(db, 'paket', kodePaket, 'soal', id), {
      gambar: cleanImg,
      updatedAt: serverTimestamp(),
    }).catch((e) =>
      handleFirestoreError(e, OperationType.UPDATE, `paket/${kodePaket}/soal/${id}`)
    );
    const soal = await fetchSoalList(kodePaket);
    return {
      status: 'OK',
      message: cleanImg
        ? 'Gambar berhasil disisipkan pada soal!'
        : 'Gambar berhasil dihapus dari soal!',
      soal,
    };
  },

  async updateKunciBobotSoal(
    _session: PanelSession,
    id: string,
    kunciBaru: OpsiHuruf,
    bobotBaru: number,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    soal?: SoalAdminItem[];
  }> {
    requireVerifiedUser();
    await updateDoc(doc(db, 'paket', kodePaket, 'soal', id), {
      kunci: kunciBaru,
      bobot: Math.min(1000, Math.max(0.1, Number(bobotBaru) || 1)),
      updatedAt: serverTimestamp(),
    }).catch((e) =>
      handleFirestoreError(e, OperationType.UPDATE, `paket/${kodePaket}/soal/${id}`)
    );
    const soal = await fetchSoalList(kodePaket);
    return { status: 'OK', soal };
  },

  async updateBobotMassal(
    _session: PanelSession,
    kodePaket: string,
    bobotBaru: number
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    soal?: SoalAdminItem[];
  }> {
    requireVerifiedUser();
    const bobotVal = Math.min(1000, Math.max(0.1, Number(bobotBaru) || 1));
    const snap = await getDocs(
      query(collection(db, 'paket', kodePaket, 'soal'), limit(500))
    ).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `paket/${kodePaket}/soal`)
    );
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of snap.docs.slice(i, i + 400)) {
        batch.update(d.ref, { bobot: bobotVal, updatedAt: serverTimestamp() });
      }
      await batch
        .commit()
        .catch((e) =>
          handleFirestoreError(e, OperationType.UPDATE, `paket/${kodePaket}/soal`)
        );
    }
    const soal = await fetchSoalList(kodePaket);
    return {
      status: 'OK',
      message: `Bobot seluruh soal pada paket ini berhasil diubah menjadi ${bobotVal}`,
      soal,
    };
  },

  async deleteSoal(
    session: PanelSession,
    id: string,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    soal?: SoalAdminItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    requireVerifiedUser();
    const paketSnap = await getDoc(doc(db, 'paket', kodePaket)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket/${kodePaket}`)
    );
    const prevCount = paketSnap.exists() ? Number(paketSnap.data().jumlahSoal) || 1 : 1;

    const batch = writeBatch(db);
    batch.delete(doc(db, 'paket', kodePaket, 'soal', id));
    if (paketSnap.exists()) {
      batch.update(doc(db, 'paket', kodePaket), {
        jumlahSoal: Math.max(0, prevCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch
      .commit()
      .catch((e) =>
        handleFirestoreError(e, OperationType.DELETE, `paket/${kodePaket}/soal/${id}`)
      );

    const [soal, daftarPaket] = await Promise.all([
      fetchSoalList(kodePaket),
      fetchVisiblePaketForSession(session),
    ]);
    return { status: 'OK', soal, daftarPaket };
  },

  async clearSoalPaket(
    session: PanelSession,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    soal?: SoalAdminItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    requireVerifiedUser();
    const snap = await getDocs(
      query(collection(db, 'paket', kodePaket, 'soal'), limit(500))
    ).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, `paket/${kodePaket}/soal`)
    );
    for (let i = 0; i < snap.docs.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of snap.docs.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch
        .commit()
        .catch((e) =>
          handleFirestoreError(e, OperationType.DELETE, `paket/${kodePaket}/soal`)
        );
    }
    await updateDoc(doc(db, 'paket', kodePaket), {
      jumlahSoal: 0,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `paket/${kodePaket}`));

    const daftarPaket = await fetchVisiblePaketForSession(session);
    return {
      status: 'OK',
      message: 'Seluruh soal pada paket ini telah dikosongkan.',
      soal: [],
      daftarPaket,
    };
  },

  async importSoalFile(
    session: PanelSession,
    fileName: string,
    base64Data: string,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    soal?: SoalAdminItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    const user = requireVerifiedUser();
    const res = await fetch('/api/parse-soal-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName, base64Data }),
    });
    const parsed = (await res.json()) as {
      status: 'OK' | 'ERROR';
      message?: string;
      items?: Omit<SoalAdminItem, 'id' | 'kodePaket'>[];
    };
    if (parsed.status !== 'OK' || !parsed.items) {
      return { status: 'ERROR', message: parsed.message || 'Gagal membaca isi file.' };
    }
    const items = parsed.items;
    if (items.length === 0) {
      return {
        status: 'ERROR',
        message: 'Tidak ada butir soal yang terbaca dari file. Periksa format dokumen.',
      };
    }

    const paketSnap = await getDoc(doc(db, 'paket', kodePaket)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket/${kodePaket}`)
    );
    if (!paketSnap.exists()) {
      return { status: 'ERROR', message: 'Paket ujian tidak ditemukan.' };
    }
    const ownerUid = String(paketSnap.data().ownerUid || user.uid);
    const prevCount = Number(paketSnap.data().jumlahSoal) || 0;

    for (let i = 0; i < items.length; i += 400) {
      const chunk = items.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const sid = genId('sol');
        batch.set(doc(db, 'paket', kodePaket, 'soal', sid), {
          kodePaket,
          pertanyaan: item.pertanyaan.slice(0, 4000),
          opsiA: item.opsiA.slice(0, 1500),
          opsiB: item.opsiB.slice(0, 1500),
          opsiC: item.opsiC.slice(0, 1500),
          opsiD: item.opsiD.slice(0, 1500),
          opsiE: item.opsiE.slice(0, 1500),
          kunci: item.kunci,
          bobot: Math.min(1000, Math.max(0.1, Number(item.bobot) || 1)),
          gambar: session.izinGambar || session.role === 'ADMIN' ? item.gambar.slice(0, 250000) : '',
          ownerUid,
          updatedAt: serverTimestamp(),
        });
      }
      if (i + 400 >= items.length) {
        batch.update(doc(db, 'paket', kodePaket), {
          jumlahSoal: prevCount + items.length,
          updatedAt: serverTimestamp(),
        });
      }
      await batch
        .commit()
        .catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `paket/${kodePaket}/soal`)
        );
    }

    const [soal, daftarPaket] = await Promise.all([
      fetchSoalList(kodePaket),
      fetchVisiblePaketForSession(session),
    ]);
    return {
      status: 'OK',
      message: `Berhasil mengimpor ${items.length} butir soal lengkap dengan opsi A-E dari "${fileName}".`,
      soal,
      daftarPaket,
    };
  },

  async importSoalUrl(
    session: PanelSession,
    jenis: 'DOCS' | 'SHEETS',
    url: string,
    kodePaket: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    soal?: SoalAdminItem[];
    daftarPaket?: PaketUjianItem[];
  }> {
    const user = requireVerifiedUser();
    const res = await fetch('/api/parse-soal-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jenis, url }),
    });
    const parsed = (await res.json()) as {
      status: 'OK' | 'ERROR';
      message?: string;
      items?: Omit<SoalAdminItem, 'id' | 'kodePaket'>[];
    };
    if (parsed.status !== 'OK' || !parsed.items) {
      return { status: 'ERROR', message: parsed.message || 'Gagal mengakses URL Google.' };
    }
    const items = parsed.items;
    if (items.length === 0) {
      return { status: 'ERROR', message: 'Tidak ada soal yang terbaca dari URL tersebut.' };
    }

    const paketSnap = await getDoc(doc(db, 'paket', kodePaket)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket/${kodePaket}`)
    );
    if (!paketSnap.exists()) {
      return { status: 'ERROR', message: 'Paket ujian tidak ditemukan.' };
    }
    const ownerUid = String(paketSnap.data().ownerUid || user.uid);
    const prevCount = Number(paketSnap.data().jumlahSoal) || 0;

    for (let i = 0; i < items.length; i += 400) {
      const chunk = items.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const sid = genId('sol');
        batch.set(doc(db, 'paket', kodePaket, 'soal', sid), {
          kodePaket,
          pertanyaan: item.pertanyaan.slice(0, 4000),
          opsiA: item.opsiA.slice(0, 1500),
          opsiB: item.opsiB.slice(0, 1500),
          opsiC: item.opsiC.slice(0, 1500),
          opsiD: item.opsiD.slice(0, 1500),
          opsiE: item.opsiE.slice(0, 1500),
          kunci: item.kunci,
          bobot: Math.min(1000, Math.max(0.1, Number(item.bobot) || 1)),
          gambar: session.izinGambar || session.role === 'ADMIN' ? item.gambar.slice(0, 250000) : '',
          ownerUid,
          updatedAt: serverTimestamp(),
        });
      }
      if (i + 400 >= items.length) {
        batch.update(doc(db, 'paket', kodePaket), {
          jumlahSoal: prevCount + items.length,
          updatedAt: serverTimestamp(),
        });
      }
      await batch
        .commit()
        .catch((e) =>
          handleFirestoreError(e, OperationType.CREATE, `paket/${kodePaket}/soal`)
        );
    }

    const [soal, daftarPaket] = await Promise.all([
      fetchSoalList(kodePaket),
      fetchVisiblePaketForSession(session),
    ]);
    return {
      status: 'OK',
      message: `Berhasil mengimpor ${items.length} soal lengkap dengan opsi A-E.`,
      soal,
      daftarPaket,
    };
  },

  subscribeMonitoringSesi(
    onData: (sesi: SesiAktifItem[]) => void
  ): Unsubscribe {
    const q = query(collection(db, 'sesi_aktif'), limit(200));
    return onSnapshot(
      q,
      (snap) => {
        const list: SesiAktifItem[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            kunciSesi: d.id,
            uid: String(x.uid || ''),
            nisn: String(x.nisn || ''),
            nama: String(x.nama || ''),
            kelas: String(x.kelas || ''),
            jurusan: String(x.jurusan || ''),
            kodePaket: String(x.kodePaket || ''),
            judulUjian: String(x.judulUjian || ''),
            waktuMulai: String(x.waktuMulai || ''),
            pelanggaran: Number(x.pelanggaran) || 0,
            perintah: (x.perintah as SesiAktifItem['perintah']) || 'BERJALAN',
            pesanAdmin: String(x.pesanAdmin || ''),
          };
        });
        onData(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sesi_aktif')
    );
  },

  async getMonitoringSesi(session: PanelSession): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    sesi?: SesiAktifItem[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
    }
    const snap = await getDocs(query(collection(db, 'sesi_aktif'), limit(200))).catch(
      (e) => handleFirestoreError(e, OperationType.LIST, 'sesi_aktif')
    );
    const sesi: SesiAktifItem[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        kunciSesi: d.id,
        uid: String(x.uid || ''),
        nisn: String(x.nisn || ''),
        nama: String(x.nama || ''),
        kelas: String(x.kelas || ''),
        jurusan: String(x.jurusan || ''),
        kodePaket: String(x.kodePaket || ''),
        judulUjian: String(x.judulUjian || ''),
        waktuMulai: String(x.waktuMulai || ''),
        pelanggaran: Number(x.pelanggaran) || 0,
        perintah: (x.perintah as SesiAktifItem['perintah']) || 'BERJALAN',
        pesanAdmin: String(x.pesanAdmin || ''),
      };
    });
    return { status: 'OK', sesi };
  },

  async sendMonitoringCommand(
    session: PanelSession,
    kunciSesi: string,
    jenisPerintah: 'PERINGATAN_CURANG' | 'PAKSA_SELESAI' | 'PAKSA_SELESAI_SEMUA',
    pesanTeks: string
  ): Promise<{ status: 'OK' | 'ERROR'; message: string }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    const pesanClean = pesanTeks.trim().slice(0, 500);

    if (jenisPerintah === 'PAKSA_SELESAI_SEMUA') {
      const snap = await getDocs(query(collection(db, 'sesi_aktif'), limit(200))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, 'sesi_aktif')
      );
      for (let i = 0; i < snap.docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of snap.docs.slice(i, i + 400)) {
          batch.update(d.ref, {
            perintah: 'PAKSA_SELESAI',
            pesanAdmin: pesanClean || 'Ujian diakhiri serentak oleh Admin.',
            updatedAt: serverTimestamp(),
          });
        }
        await batch
          .commit()
          .catch((e) => handleFirestoreError(e, OperationType.UPDATE, 'sesi_aktif'));
      }
      return {
        status: 'OK',
        message: 'Perintah SELESAI SERENTAK telah dikirim ke seluruh siswa yang sedang ujian!',
      };
    }

    await updateDoc(doc(db, 'sesi_aktif', kunciSesi), {
      perintah: jenisPerintah,
      pesanAdmin: pesanClean,
      updatedAt: serverTimestamp(),
    }).catch((e) =>
      handleFirestoreError(e, OperationType.UPDATE, `sesi_aktif/${kunciSesi}`)
    );

    return {
      status: 'OK',
      message:
        jenisPerintah === 'PAKSA_SELESAI'
          ? 'Perintah paksa selesai telah dikirim ke perangkat siswa.'
          : 'Peringatan kecurangan & alarm telah dikirim ke perangkat siswa.',
    };
  },

  async getHasil(_session: PanelSession): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    hasil?: HasilUjianItem[];
  }> {
    requireVerifiedUser();
    const snap = await getDocs(query(collection(db, 'hasil'), limit(500))).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'hasil')
    );
    const hasil: HasilUjianItem[] = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id,
        waktu: String(x.waktu || ''),
        nisn: String(x.nisn || ''),
        nama: String(x.nama || ''),
        kelas: String(x.kelas || ''),
        jurusan: String(x.jurusan || ''),
        kodePaket: String(x.kodePaket || ''),
        judulUjian: String(x.judulUjian || ''),
        nilai: Number(x.nilai) || 0,
        pelanggaran: Number(x.pelanggaran) || 0,
        status: String(x.status || 'SELESAI'),
      };
    });
    return { status: 'OK', hasil };
  },

  async deleteHasil(
    session: PanelSession,
    id: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message?: string;
    hasil?: HasilUjianItem[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return {
        status: 'ERROR',
        message: 'Akses ditolak! Hanya Admin yang dapat menghapus hasil ujian siswa.',
      };
    }
    await deleteDoc(doc(db, 'hasil', id)).catch((e) =>
      handleFirestoreError(e, OperationType.DELETE, `hasil/${id}`)
    );
    return this.getHasil(session);
  },

  async clearHasil(
    session: PanelSession,
    filterKelas: string
  ): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
    hasil?: HasilUjianItem[];
  }> {
    requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Khusus Admin.' };
    }
    const snap = await getDocs(query(collection(db, 'hasil'), limit(500))).catch((e) =>
      handleFirestoreError(e, OperationType.LIST, 'hasil')
    );
    const toDelete = snap.docs.filter((d) => {
      if (filterKelas === 'SEMUA') return true;
      const h = d.data();
      return `${String(h.kelas || '').trim()} - ${String(h.jurusan || '').trim()}` === filterKelas;
    });

    for (let i = 0; i < toDelete.length; i += 400) {
      const batch = writeBatch(db);
      for (const d of toDelete.slice(i, i + 400)) {
        batch.delete(d.ref);
      }
      await batch
        .commit()
        .catch((e) => handleFirestoreError(e, OperationType.DELETE, 'hasil'));
    }

    const res = await this.getHasil(session);
    return {
      status: 'OK',
      message: 'Data hasil ujian sesuai filter berhasil dibersihkan oleh Admin.',
      hasil: res.hasil,
    };
  },

  async startExam(payload: {
    nisn: string;
    nama: string;
    kelas: string;
    jurusan: string;
    token: string;
  }): Promise<({ status: 'OK' } & ActiveExamData) | { status: 'ERROR'; message: string }> {
    const user = requireVerifiedUser();
    let nisnClean = '';
    let tokenClean = '';
    try {
      nisnClean = assertValidId(payload.nisn, 'NISN').slice(0, 40);
      tokenClean = assertValidId(payload.token.toUpperCase(), 'Token').slice(0, 40);
    } catch (err) {
      return {
        status: 'ERROR',
        message: err instanceof Error ? err.message : 'Format NISN atau Token tidak valid.',
      };
    }

    let namaFinal = payload.nama.trim().slice(0, 120);
    let kelasFinal = payload.kelas.trim().slice(0, 30);
    let jurusanFinal = payload.jurusan.trim().slice(0, 50);

    const { siswa: profil } = await this.lookupSiswa(nisnClean);
    if (profil) {
      if (profil.akses === 'NONAKTIF') {
        return {
          status: 'ERROR',
          message:
            'AKSES DITOLAK: Akun Anda sedang dinonaktifkan / diblokir oleh Admin. Silakan hubungi Panitia Ujian.',
        };
      }
      if (profil.nama) namaFinal = profil.nama;
      if (profil.kelas) kelasFinal = profil.kelas;
      if (profil.jurusan) jurusanFinal = profil.jurusan;
      nisnClean = profil.nisn;
    }

    const tokenSnap = await getDoc(doc(db, 'paket_tokens', tokenClean)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket_tokens/${tokenClean}`)
    );
    if (!tokenSnap.exists()) {
      return {
        status: 'ERROR',
        message: `Token Ujian "${tokenClean}" tidak ditemukan atau salah!`,
      };
    }

    const kodePaket = String(tokenSnap.data().kodePaket || '');
    const paketSnap = await getDoc(doc(db, 'paket', kodePaket)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `paket/${kodePaket}`)
    );
    if (!paketSnap.exists()) {
      return { status: 'ERROR', message: 'Paket ujian tidak ditemukan.' };
    }

    const paketData = paketSnap.data();
    const judulPaket = String(paketData.judul || 'Asesmen');
    const waktuMulai = String(paketData.waktuMulai || '');
    const waktuSelesai = String(paketData.waktuSelesai || '');

    const sekarangMs = Date.now();
    const mulaiMs = parseJadwalToMillis(waktuMulai);
    const selesaiMs = parseJadwalToMillis(waktuSelesai);

    if (mulaiMs && sekarangMs < mulaiMs) {
      return {
        status: 'ERROR',
        message: `UJIAN BELUM DIMULAI!\nJadwal pelaksanaan "${judulPaket}" dimulai pada:\n${formatTampilJadwalWib(
          waktuMulai
        )}`,
      };
    }
    if (selesaiMs && sekarangMs > selesaiMs) {
      return {
        status: 'ERROR',
        message: `WAKTU UJIAN SUDAH BERAKHIR!\nJadwal pelaksanaan "${judulPaket}" telah ditutup pada:\n${formatTampilJadwalWib(
          waktuSelesai
        )}`,
      };
    }

    const existingResultsSnap = await getDocs(
      query(collection(db, 'hasil'), where('uid', '==', user.uid), limit(50))
    ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'hasil'));
    const nisnNoZero = nisnClean.replace(/^0+/, '');
    const alreadySubmitted = existingResultsSnap.docs.some((d) => {
      const h = d.data();
      const hNisn = String(h.nisn || '').trim();
      const hNoZero = hNisn.replace(/^0+/, '');
      const sameStudent = hNisn === nisnClean || (nisnNoZero && hNoZero === nisnNoZero);
      return sameStudent && String(h.kodePaket || '') === kodePaket;
    });
    if (alreadySubmitted) {
      return {
        status: 'ERROR',
        message: `Anda sudah mengumpulkan jawaban untuk ujian "${judulPaket}".`,
      };
    }

    const sesiId = `${user.uid}_${kodePaket}`;
    const waktuMulaiStr = formatWibDateTime(new Date());
    const sesiSnap = await getDoc(doc(db, 'sesi_aktif', sesiId)).catch((e) =>
      handleFirestoreError(e, OperationType.GET, `sesi_aktif/${sesiId}`)
    );

    if (!sesiSnap.exists()) {
      await setDoc(doc(db, 'sesi_aktif', sesiId), {
        uid: user.uid,
        kunciSesi: sesiId,
        nisn: nisnClean,
        nama: namaFinal,
        kelas: kelasFinal,
        jurusan: jurusanFinal,
        kodePaket,
        judulUjian: judulPaket.slice(0, 160),
        waktuMulai: waktuMulaiStr,
        pelanggaran: 0,
        perintah: 'BERJALAN',
        pesanAdmin: '',
        updatedAt: serverTimestamp(),
      }).catch((e) =>
        handleFirestoreError(e, OperationType.CREATE, `sesi_aktif/${sesiId}`)
      );
    }

    const soalList = await fetchSoalList(kodePaket);
    if (soalList.length === 0) {
      await deleteDoc(doc(db, 'sesi_aktif', sesiId)).catch(() => undefined);
      return {
        status: 'ERROR',
        message: `Naskah soal untuk paket "${judulPaket}" belum tersedia.`,
      };
    }

    const soalSiswa: SoalSiswaItem[] = soalList.map((s) => ({
      id: s.id,
      pertanyaan: s.pertanyaan,
      gambar: s.gambar,
      opsi: {
        A: s.opsiA,
        B: s.opsiB,
        C: s.opsiC,
        D: s.opsiD,
        E: s.opsiE,
      },
    }));

    let durasiDetik = (Number(paketData.durasi) || 60) * 60;
    if (selesaiMs) {
      const sisaJadwal = Math.floor((selesaiMs - sekarangMs) / 1000);
      if (sisaJadwal > 0 && sisaJadwal < durasiDetik) {
        durasiDetik = sisaJadwal;
      }
    }

    return {
      status: 'OK',
      kodePaket,
      judul: judulPaket,
      durasiDetik,
      nisn: nisnClean,
      namaSiswa: namaFinal,
      kelasSiswa: kelasFinal,
      jurusanSiswa: jurusanFinal,
      soal: soalSiswa,
    };
  },

  subscribeExamSession(
    kodePaket: string,
    onCommand: (cmd: {
      perintah: 'BERJALAN' | 'PERINGATAN_CURANG' | 'PAKSA_SELESAI';
      pesan: string;
    }) => void
  ): Unsubscribe {
    const user = requireVerifiedUser();
    const sesiId = `${user.uid}_${kodePaket}`;
    return onSnapshot(
      doc(db, 'sesi_aktif', sesiId),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        const perintah = (d.perintah as 'BERJALAN' | 'PERINGATAN_CURANG' | 'PAKSA_SELESAI') || 'BERJALAN';
        if (perintah !== 'BERJALAN') {
          onCommand({ perintah, pesan: String(d.pesanAdmin || '') });
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `sesi_aktif/${sesiId}`)
    );
  },

  async syncExamSessionState(
    kodePaket: string,
    pelanggaran: number,
    ackWarning = false
  ): Promise<void> {
    const user = auth.currentUser;
    if (!user) return;
    const sesiId = `${user.uid}_${kodePaket}`;
    const patch: Record<string, unknown> = {
      pelanggaran: Math.min(10, Math.max(0, Number(pelanggaran) || 0)),
      updatedAt: serverTimestamp(),
    };
    if (ackWarning) {
      patch.perintah = 'BERJALAN';
      patch.pesanAdmin = '';
    }
    await updateDoc(doc(db, 'sesi_aktif', sesiId), patch).catch(() => undefined);
  },

  async submitExam(payload: {
    nisn: string;
    nama: string;
    kelas: string;
    jurusan: string;
    kodePaket: string;
    judulUjian: string;
    pelanggaran: number;
    statusUjian: string;
    jawaban: Record<string, OpsiHuruf>;
  }): Promise<{ status: 'OK'; nilai: number; tampilkanNilai: boolean }> {
    const user = requireVerifiedUser();
    const nisnClean = payload.nisn.trim();
    const kodePaket = payload.kodePaket.trim();

    const [soalList, settingsSnap, siswaSnap] = await Promise.all([
      fetchSoalList(kodePaket),
      getDoc(doc(db, 'settings', 'public')).catch((e) =>
        handleFirestoreError(e, OperationType.GET, 'settings/public')
      ),
      getDoc(doc(db, 'siswa', nisnClean)).catch(() => null),
    ]);

    let totalBobot = 0;
    let bobotBenar = 0;
    for (const s of soalList) {
      const bobot = Number(s.bobot) || 1;
      totalBobot += bobot;
      if (payload.jawaban[s.id] === s.kunci) {
        bobotBenar += bobot;
      }
    }
    const nilaiAkhir =
      totalBobot > 0 ? Math.round((bobotBenar / totalBobot) * 10000) / 100 : 0;

    const tampilkanNilai = settingsSnap.exists()
      ? settingsSnap.data().tampilkanNilai !== false
      : true;

    const hasilId = makeHasilDocId(user.uid, nisnClean, kodePaket);
    const sesiId = `${user.uid}_${kodePaket}`;
    const allowedStatus = ['SELESAI', 'WAKTU_HABIS', 'TERKUNCI_CURANG', 'SELESAI_ADMIN'].includes(
      payload.statusUjian
    )
      ? payload.statusUjian
      : 'SELESAI';

    const batch = writeBatch(db);
    batch.set(doc(db, 'hasil', hasilId), {
      uid: user.uid,
      waktu: formatWibDateTime(new Date()),
      nisn: nisnClean.slice(0, 40),
      nama: payload.nama.trim().slice(0, 120),
      kelas: payload.kelas.trim().slice(0, 30),
      jurusan: payload.jurusan.trim().slice(0, 50),
      kodePaket: kodePaket.slice(0, 64),
      judulUjian: payload.judulUjian.trim().slice(0, 160),
      nilai: Math.min(100, Math.max(0, nilaiAkhir)),
      pelanggaran: Math.min(10, Math.max(0, Number(payload.pelanggaran) || 0)),
      status: allowedStatus,
      createdAt: serverTimestamp(),
    });

    if (siswaSnap?.exists() && siswaSnap.data().akses === 'AKTIF') {
      batch.update(doc(db, 'siswa', nisnClean), {
        status: 'Sudah Ujian',
        updatedAt: serverTimestamp(),
      });
    }

    batch.delete(doc(db, 'sesi_aktif', sesiId));

    await batch
      .commit()
      .catch((e) => handleFirestoreError(e, OperationType.WRITE, `hasil/${hasilId}`));

    return {
      status: 'OK',
      nilai: nilaiAkhir,
      tampilkanNilai,
    };
  },

  async seedSampleData(session: PanelSession): Promise<{
    status: 'OK' | 'ERROR';
    message: string;
  }> {
    const user = requireVerifiedUser();
    if (session.role !== 'ADMIN') {
      return { status: 'ERROR', message: 'Hanya Admin yang dapat memuat data contoh.' };
    }

    const batch = writeBatch(db);
    batch.set(doc(db, 'settings', 'public'), {
      namaInstansi: 'SMK NEGERI 1 NUSANTARA',
      subjudulHeader: 'APLIKASI CBT — Sistem Asesmen Berbasis Komputer',
      logoUrl: '',
      judulUjian: 'Asesmen Sumatif Akhir Semester',
      token: 'CBT2026',
      durasi: 60,
      tampilkanNilai: true,
      templateNoPeserta: 'CBT-{NO}',
      izinGambarUmum: false,
      updatedAt: serverTimestamp(),
    });

    const umumHash = await sha256Hex('UMUM::123456');
    batch.set(doc(db, 'admin_settings', 'security'), {
      pinAdmin: '999888',
      pinGuruUmum: '123456',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'panel_pins', umumHash), {
      role: 'GURU',
      guruId: 'UMUM',
      nip: 'UMUM',
      nama: 'Guru Mata Pelajaran (Umum)',
      mapel: '',
      izinGambar: false,
      updatedAt: serverTimestamp(),
    });

    const sampleStudents = [
      { nisn: '26020', nama: 'Aqila Azkia', kelas: 'X', jurusan: 'TKJ', ruang: 'Ruang CBT 01' },
      { nisn: '26021', nama: 'Bagas Pratama', kelas: 'X', jurusan: 'TKJ', ruang: 'Ruang CBT 01' },
      { nisn: '26022', nama: 'Citra Lestari', kelas: 'X', jurusan: 'OTO', ruang: 'Ruang CBT 01' },
      { nisn: '26023', nama: 'Dimas Saputra', kelas: 'X', jurusan: 'OTO', ruang: '' },
      { nisn: '26024', nama: 'Eka Putri Rahayu', kelas: 'XI', jurusan: 'TKJ', ruang: 'Ruang CBT 02' },
      { nisn: '26025', nama: 'Fajar Nugroho', kelas: 'XI', jurusan: 'OTO', ruang: '' },
    ];
    for (const s of sampleStudents) {
      batch.set(doc(db, 'siswa', s.nisn), {
        nisn: s.nisn,
        nama: s.nama,
        kelas: s.kelas,
        jurusan: s.jurusan,
        status: 'Belum Ujian',
        akses: 'AKTIF',
        ruang: s.ruang,
        noPesertaCustom: '',
        updatedAt: serverTimestamp(),
      });
    }

    const sampleGuru = [
      {
        id: 'gur-1',
        nip: '198501012010012001',
        nama: 'Diah Indrawati, S.T.',
        mapel: 'Produktif TKJ',
        pin: '456789',
        izinGambar: true,
      },
      {
        id: 'gur-2',
        nip: '198804122014021003',
        nama: 'Ahmad Fauzi, S.Pd.',
        mapel: 'Teknik Otomotif',
        pin: '234567',
        izinGambar: false,
      },
    ];
    for (const g of sampleGuru) {
      const pHash = await sha256Hex(`${g.id}::${g.pin}`);
      batch.set(doc(db, 'guru', g.id), {
        nip: g.nip,
        nama: g.nama,
        mapel: g.mapel,
        pin: g.pin,
        pinHash: pHash,
        izinGambar: g.izinGambar,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'guru_public', g.id), {
        nip: g.nip,
        nama: g.nama,
        mapel: g.mapel,
        izinGambar: g.izinGambar,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'panel_pins', pHash), {
        role: 'GURU',
        guruId: g.id,
        nip: g.nip,
        nama: g.nama,
        mapel: g.mapel,
        izinGambar: g.izinGambar,
        updatedAt: serverTimestamp(),
      });
    }

    const kodePaket = 'PKT-100001';
    batch.set(doc(db, 'paket', kodePaket), {
      kodePaket,
      judul: 'Asesmen Dasar Komputer & Jaringan',
      mapel: 'Produktif TKJ',
      targetKelas: 'X TKJ',
      token: 'CBT2026',
      durasi: 60,
      nipGuru: '198501012010012001',
      namaGuru: 'Diah Indrawati, S.T.',
      ownerUid: user.uid,
      waktuMulai: '',
      waktuSelesai: '',
      jumlahSoal: 5,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'paket_tokens', 'CBT2026'), {
      token: 'CBT2026',
      kodePaket,
      ownerUid: user.uid,
      updatedAt: serverTimestamp(),
    });

    const sampleSoal: Array<{
      id: string;
      pertanyaan: string;
      opsiA: string;
      opsiB: string;
      opsiC: string;
      opsiD: string;
      opsiE: string;
      kunci: OpsiHuruf;
    }> = [
      {
        id: 'sol-1',
        pertanyaan:
          'Perangkat jaringan yang berfungsi untuk menghubungkan dua atau lebih jaringan dengan segmen IP yang berbeda adalah...',
        opsiA: 'Hub',
        opsiB: 'Switch Unmanaged',
        opsiC: 'Router',
        opsiD: 'Repeater',
        opsiE: 'Access Point Pasif',
        kunci: 'C',
      },
      {
        id: 'sol-2',
        pertanyaan:
          'Urutan warna kabel UTP standar EIA/TIA 568B pada pin 1 dan pin 2 adalah...',
        opsiA: 'Putih Hijau - Hijau',
        opsiB: 'Putih Oranye - Oranye',
        opsiC: 'Putih Biru - Biru',
        opsiD: 'Putih Cokelat - Cokelat',
        opsiE: 'Oranye - Putih Oranye',
        kunci: 'B',
      },
      {
        id: 'sol-3',
        pertanyaan:
          'Lapisan pada model OSI yang bertanggung jawab dalam pengalamatan logis (IP Address) dan penentuan rute terbaik adalah...',
        opsiA: 'Physical Layer',
        opsiB: 'Data Link Layer',
        opsiC: 'Network Layer',
        opsiD: 'Transport Layer',
        opsiE: 'Application Layer',
        kunci: 'C',
      },
      {
        id: 'sol-4',
        pertanyaan:
          'Perintah pada Command Prompt (Windows) yang digunakan untuk menguji konektivitas jaringan ke sebuah alamat IP adalah...',
        opsiA: 'ipconfig',
        opsiB: 'tracert',
        opsiC: 'netstat',
        opsiD: 'ping',
        opsiE: 'nslookup',
        kunci: 'D',
      },
      {
        id: 'sol-5',
        pertanyaan:
          'Alamat IP kelas C default memiliki subnet mask yang umum digunakan yaitu...',
        opsiA: '255.0.0.0',
        opsiB: '255.255.0.0',
        opsiC: '255.255.255.0',
        opsiD: '255.255.255.128',
        opsiE: '255.255.255.252',
        kunci: 'C',
      },
    ];
    for (const s of sampleSoal) {
      batch.set(doc(db, 'paket', kodePaket, 'soal', s.id), {
        kodePaket,
        pertanyaan: s.pertanyaan,
        opsiA: s.opsiA,
        opsiB: s.opsiB,
        opsiC: s.opsiC,
        opsiD: s.opsiD,
        opsiE: s.opsiE,
        kunci: s.kunci,
        bobot: 1,
        gambar: '',
        ownerUid: user.uid,
        updatedAt: serverTimestamp(),
      });
    }

    await batch
      .commit()
      .catch((e) => handleFirestoreError(e, OperationType.WRITE, 'seed_sample_data'));

    return {
      status: 'OK',
      message:
        'Data contoh (6 siswa NISN 26020–26025, 2 guru, dan Paket CBT2026 berisi 5 soal) berhasil dimuat ke Cloud Firestore!',
    };
  },
};
