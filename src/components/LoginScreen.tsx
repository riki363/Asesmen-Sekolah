import React, { useState } from 'react';
import {
  Play,
  ShieldCheck,
  Clock,
  MonitorCheck,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  User,
  GraduationCap,
} from 'lucide-react';
import { api } from '../api';
import { inisialisasiAudioAlarm } from '../utils';
import type { ActiveExamData, SchoolBranding, SiswaItem } from '../types';
import { useFeedback } from './FeedbackProvider';

interface LoginScreenProps {
  branding: SchoolBranding;
  siswaLookup: Record<string, SiswaItem>;
  onStartExam: (exam: ActiveExamData) => void;
  onOpenAuth: () => void;
  onCacheSiswaUpdate: (siswa: SiswaItem) => void;
}

export function LoginScreen({
  branding,
  siswaLookup,
  onStartExam,
  onOpenAuth,
  onCacheSiswaUpdate,
}: LoginScreenProps) {
  const { notify } = useFeedback();
  const [nisn, setNisn] = useState('');
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [jurusan, setJurusan] = useState('');
  const [token, setToken] = useState('');
  const [matchedSiswa, setMatchedSiswa] = useState<SiswaItem | null>(null);
  const [loading, setLoading] = useState(false);

  const applySiswaData = (siswa: SiswaItem | null) => {
    setMatchedSiswa(siswa);
    if (siswa) {
      setNama(siswa.nama || '');
      setKelas(siswa.kelas || '');
      setJurusan(siswa.jurusan || '');
    }
  };

  const handleNisnChange = (value: string) => {
    setNisn(value);
    const key = value.trim();
    const noZero = key.replace(/^0+/, '');
    const found = key ? siswaLookup[key] || (noZero ? siswaLookup[noZero] : null) : null;
    applySiswaData(found || null);
  };

  const handleNisnBlur = async () => {
    const key = nisn.trim();
    if (!key) return;
    const noZero = key.replace(/^0+/, '');
    if (siswaLookup[key] || (noZero && siswaLookup[noZero])) return;

    try {
      const res = await api.lookupSiswa(key);
      if (res.siswa) {
        onCacheSiswaUpdate(res.siswa);
        applySiswaData(res.siswa);
      }
    } catch {
      // Ignore silent lookup failures
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !nisn.trim() ||
      !nama.trim() ||
      !kelas.trim() ||
      !jurusan.trim() ||
      !token.trim()
    ) {
      notify(
        'Mohon lengkapi NISN, Nama, Kelas, Jurusan, dan Token Mata Pelajaran!',
        'warning'
      );
      return;
    }

    inisialisasiAudioAlarm();
    setLoading(true);

    try {
      const res = await api.startExam({
        nisn: nisn.trim(),
        nama: nama.trim(),
        kelas: kelas.trim(),
        jurusan: jurusan.trim(),
        token: token.trim().toUpperCase(),
      });

      if (res.status === 'ERROR') {
        notify(res.message, 'error');
        return;
      }

      onStartExam(res);
    } catch {
      notify(
        'Server sedang sibuk atau koneksi terganggu. Silakan klik Mulai Ujian kembali.',
        'error'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 lg:py-12">
      <div className="grid w-full grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        {/* Left: Institutional Portal Info & Integrity Brief */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-900 p-8 text-white lg:col-span-6 lg:p-10">
          <div>
            <p className="text-xs font-semibold tracking-wider text-blue-300 uppercase">
              Portal Peserta Ujian
            </p>
            <h2 className="mt-3 text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {branding.judulUjian || 'Asesmen Sekolah'}
            </h2>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-300">
              Masukkan NISN untuk memuat data peserta secara otomatis, periksa
              kesesuaian identitas, lalu masukkan Token Mata Pelajaran yang
              diberikan oleh pengawas ruang.
            </p>

            <div className="mt-8 space-y-5 border-t border-slate-800 pt-7">
              <div className="flex items-start gap-3.5">
                <MonitorCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Mode Layar Penuh Terawasi
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    Ujian berjalan pada layar penuh. Berpindah tab, membuka
                    pintasan terlarang, atau keluar layar penuh tercatat sebagai
                    pelanggaran.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Sinkronisasi Waktu &amp; Pengawas
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    Sisa waktu berjalan otomatis sesuai jadwal paket ujian dan
                    terhubung langsung dengan panel pengawas ruang.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Integritas Pengerjaan (Maks. 3 Pelanggaran)
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-400">
                    Batas pelanggaran maksimal adalah 3 kali sebelum naskah ujian
                    dikunci dan dikumpulkan secara otomatis.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-10 flex items-center justify-between border-t border-slate-800 pt-5 text-xs text-slate-400">
            <span>{branding.namaInstansi}</span>
            <button
              type="button"
              onClick={onOpenAuth}
              className="font-semibold text-blue-300 hover:text-blue-200 hover:underline"
            >
              Akses Panel Admin / Guru
            </button>
          </div>
        </section>

        {/* Right: Student Login Card */}
        <section className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 lg:col-span-6">
          <div className="mb-6">
            <h3 className="text-xl font-bold text-slate-900">
              Konfirmasi Data Peserta
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Pastikan NISN, kelas, jurusan, dan token sesuai dengan kartu ujian.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-nisn"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <GraduationCap className="h-3.5 w-3.5 text-slate-500" />
                <span>NISN Peserta</span>
              </label>
              <input
                id="login-nisn"
                type="text"
                value={nisn}
                onChange={(e) => handleNisnChange(e.target.value)}
                onBlur={handleNisnBlur}
                placeholder="Ketik NISN Anda (contoh: 26020)..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              {matchedSiswa && (
                <div
                  className={`mt-2 flex items-center gap-1.5 text-xs font-semibold ${
                    matchedSiswa.akses === 'NONAKTIF'
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {matchedSiswa.akses === 'NONAKTIF' ? (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Akun peserta ini dinonaktifkan / diblokir oleh Admin
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        Data peserta ditemukan &amp; terisi otomatis
                        {matchedSiswa.ruang ? ` · ${matchedSiswa.ruang}` : ''}
                      </span>
                    </>
                  )}
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="login-nama"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <User className="h-3.5 w-3.5 text-slate-500" />
                <span>Nama Lengkap</span>
              </label>
              <input
                id="login-nama"
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Terisi otomatis atau ketik Nama Lengkap"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="login-kelas"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Kelas
                </label>
                <input
                  id="login-kelas"
                  type="text"
                  value={kelas}
                  onChange={(e) => setKelas(e.target.value)}
                  placeholder="Contoh: X / XII"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
              <div>
                <label
                  htmlFor="login-jurusan"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Jurusan
                </label>
                <input
                  id="login-jurusan"
                  type="text"
                  value={jurusan}
                  onChange={(e) => setJurusan(e.target.value)}
                  placeholder="Contoh: TKJ / OTO"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-token"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <KeyRound className="h-3.5 w-3.5 text-slate-500" />
                <span>Token Mata Pelajaran</span>
              </label>
              <input
                id="login-token"
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
                placeholder="Masukkan Token dari Guru Mapel"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold tracking-wider text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{loading ? 'Memuat Paket Ujian...' : 'Mulai Ujian'}</span>
            </button>
          </form>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 text-xs text-slate-400">
            <span>Copyright © MG Station 2026</span>
            <span>CBT Assessment System</span>
          </div>
        </section>
      </div>
    </main>
  );
}
