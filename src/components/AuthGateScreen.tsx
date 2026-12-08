import React, { useEffect, useState } from 'react';
import { CheckCircle2, Lock, Shield, ShieldAlert, UserCheck } from 'lucide-react';
import { api } from '../api';
import { auth } from '../firebase';
import type {
  GuruAdminItem,
  GuruPublicOption,
  PaketUjianItem,
  PanelSession,
  SchoolBranding,
  SiswaItem,
} from '../types';
import { useFeedback } from './FeedbackProvider';

interface AuthGateScreenProps {
  guruList: GuruPublicOption[];
  onAuthenticated: (payload: {
    session: PanelSession;
    branding: SchoolBranding;
    daftarGuru?: GuruAdminItem[];
    izinGambarUmum?: boolean;
    pinGuruUmum?: string;
    daftarSiswa?: SiswaItem[];
    daftarPaket: PaketUjianItem[];
  }) => void;
  onCancel: () => void;
}

export function AuthGateScreen({
  guruList,
  onAuthenticated,
  onCancel,
}: AuthGateScreenProps) {
  const { notify } = useFeedback();
  const [role, setRole] = useState<'ADMIN' | 'GURU'>('ADMIN');
  const [guruSelection, setGuruSelection] = useState('UMUM');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [isGoogleAdmin, setIsGoogleAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    void api.checkIsAdmin().then((ok) => {
      if (active) setIsGoogleAdmin(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  const submitLogin = async (pinOverride?: string) => {
    const finalPin = pinOverride ?? pin.trim();
    if (role === 'GURU' && !finalPin) {
      notify('Silakan masukkan PIN keamanan Guru!', 'warning');
      return;
    }

    setLoading(true);
    try {
      const res = await api.loginPanel({
        role,
        guruSelection,
        pin: role === 'ADMIN' && !finalPin ? '__GOOGLE_ADMIN__' : finalPin,
      });

      if (res.status !== 'OK' || !res.session || !res.branding) {
        notify(res.message || 'Autentikasi panel gagal.', 'error');
        setPin('');
        return;
      }

      onAuthenticated({
        session: res.session,
        branding: res.branding,
        daftarGuru: res.daftarGuru,
        izinGambarUmum: res.izinGambarUmum,
        pinGuruUmum: res.pinGuruUmum,
        daftarSiswa: res.daftarSiswa,
        daftarPaket: res.daftarPaket || [],
      });
    } catch {
      notify('Gagal terhubung ke server autentikasi.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin();
  };

  const currentEmail = auth.currentUser?.email || '';

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-10">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-7 shadow-sm sm:p-8">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white">
            <Lock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Autentikasi Panel
            </h2>
            <p className="text-sm text-slate-500">
              Pilih hak akses dan verifikasi akun Anda
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="auth-role"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Shield className="h-3.5 w-3.5 text-slate-500" />
              <span>Masuk Sebagai</span>
            </label>
            <select
              id="auth-role"
              value={role}
              onChange={(e) => {
                setRole(e.target.value as 'ADMIN' | 'GURU');
                setPin('');
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            >
              <option value="ADMIN">
                ADMIN SEKOLAH (Full Akses, Ruang, Kartu, Daftar Hadir &amp; Monitoring)
              </option>
              <option value="GURU">
                GURU MATA PELAJARAN (Paket Sendiri, Jadwal &amp; Soal)
              </option>
            </select>
          </div>

          {role === 'ADMIN' && isGoogleAdmin === true && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                Akun Google <strong>{currentEmail}</strong> terverifikasi sebagai Admin Sekolah. Anda dapat masuk langsung atau memasukkan PIN Admin.
              </span>
            </div>
          )}

          {role === 'ADMIN' && isGoogleAdmin === false && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>
                Akun <strong>{currentEmail}</strong> bukan akun Admin Sekolah. Silakan pilih{' '}
                <strong>GURU MATA PELAJARAN</strong> atau login ulang dengan akun Admin.
              </span>
            </div>
          )}

          {role === 'GURU' && (
            <div>
              <label
                htmlFor="auth-guru"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <UserCheck className="h-3.5 w-3.5 text-slate-500" />
                <span>Pilih Nama Guru</span>
              </label>
              <select
                id="auth-guru"
                value={guruSelection}
                onChange={(e) => setGuruSelection(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              >
                <option value="UMUM">Guru Mata Pelajaran (Umum)</option>
                {guruList.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nama} — {g.mapel || 'Mapel'}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-pin"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              PIN Keamanan {role === 'ADMIN' ? '(Opsional untuk Google Admin)' : ''}
            </label>
            <input
              id="auth-pin"
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder={
                role === 'ADMIN'
                  ? 'Kosongkan atau masukkan PIN Admin (default: 999888)'
                  : 'Masukkan PIN Guru sesuai hak akses'
              }
              autoFocus
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <button
            type="submit"
            disabled={loading || (role === 'ADMIN' && isGoogleAdmin === false)}
            className="w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            {loading ? 'Memverifikasi...' : 'Masuk ke Panel'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-100 pt-4 text-center">
          <button
            type="button"
            onClick={onCancel}
            className="text-xs font-semibold text-blue-700 hover:underline"
          >
            ← Kembali ke Halaman Login Siswa
          </button>
        </div>
      </div>
    </main>
  );
}
