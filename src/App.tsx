import React, { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertTriangle,
  Check,
  Copy,
  GraduationCap,
  LogIn,
  ShieldCheck,
} from 'lucide-react';
import { api } from './api';
import { auth, googleProvider } from './firebase';
import firebaseConfig from '../firebase-applet-config.json';
import type {
  ActiveExamData,
  GuruAdminItem,
  GuruPublicOption,
  PaketUjianItem,
  PanelSession,
  SchoolBranding,
  SiswaItem,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeedbackProvider, useFeedback } from './components/FeedbackProvider';
import { SchoolHeader } from './components/SchoolHeader';
import { LoginScreen } from './components/LoginScreen';
import { AuthGateScreen } from './components/AuthGateScreen';
import { AdminPanel } from './components/AdminPanel';
import { ExamScreen } from './components/ExamScreen';
import { FinishScreen } from './components/FinishScreen';

type AppScreen = 'login' | 'auth' | 'panel' | 'exam' | 'finish';

const DEFAULT_BRANDING: SchoolBranding = {
  namaInstansi: 'SISTEM ASESMEN SMA/SMK',
  subjudulHeader: 'APLIKASI CBT — Sistem Asesmen Berbasis Komputer',
  logoUrl: '',
  judulUjian: 'Asesmen Sekolah',
  token: 'CBT2026',
  durasi: 60,
  tampilkanNilai: true,
  templateNoPeserta: 'CBT-{NO}',
};

function AppContent() {
  const { notify } = useFeedback();
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<{
    code: string;
    title: string;
    detail: string;
    domainToAuthorize?: string;
  } | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const [screen, setScreen] = useState<AppScreen>('login');
  const [loadingBoot, setLoadingBoot] = useState(false);

  const [branding, setBranding] = useState<SchoolBranding>(DEFAULT_BRANDING);
  const [guruPublicList, setGuruPublicList] = useState<GuruPublicOption[]>([]);
  const [siswaLookup, setSiswaLookup] = useState<Record<string, SiswaItem>>(
    {}
  );

  // Panel State
  const [panelSession, setPanelSession] = useState<PanelSession | null>(null);
  const [guruAdminList, setGuruAdminList] = useState<GuruAdminItem[]>([]);
  const [izinGambarUmum, setIzinGambarUmum] = useState(false);
  const [pinGuruUmum, setPinGuruUmum] = useState('123456');
  const [siswaList, setSiswaList] = useState<SiswaItem[]>([]);
  const [paketList, setPaketList] = useState<PaketUjianItem[]>([]);

  // Active Exam & Finish State
  const [activeExam, setActiveExam] = useState<ActiveExamData | null>(null);
  const [finishResult, setFinishResult] = useState<{
    nilai: number;
    tampilkanNilai: boolean;
  } | null>(null);

  const refreshBootstrap = useCallback(async () => {
    if (!auth.currentUser || !auth.currentUser.emailVerified) return;
    setLoadingBoot(true);
    try {
      const data = await api.bootstrap();
      setBranding(data.branding);
      setGuruPublicList(data.guruList || []);
    } catch {
      // Keep default branding on transient error
    } finally {
      setLoadingBoot(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.emailVerified) {
        void refreshBootstrap();
      } else {
        setPanelSession(null);
        setActiveExam(null);
        setFinishResult(null);
        setScreen('login');
      }
    });
    return () => unsub();
  }, [refreshBootstrap]);

  useEffect(() => {
    document.title =
      branding.subjudulHeader || 'Sistem Asesmen Sekolah CBT — SMA/SMK';
  }, [branding.subjudulHeader]);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';

      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        return;
      }

      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        const host = window.location.hostname;
        setAuthError({
          code: 'auth/unauthorized-domain',
          title: `Domain "${host}" belum terdaftar di Firebase`,
          detail:
            'Firebase memblokir login Google karena alamat website ini belum ditambahkan ke daftar Authorized Domains di Firebase Console.',
          domainToAuthorize: host,
        });
        notify(
          `Domain "${host}" belum diizinkan di Firebase Console (auth/unauthorized-domain).`,
          'error'
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError({
          code: 'auth/popup-blocked',
          title: 'Jendela Pop-up Google Diblokir Browser',
          detail:
            'Klik ikon pop-up terblokir di pojok kanan atas bilah alamat browser, pilih "Selalu izinkan pop-up dan pengalihan", lalu tekan Masuk dengan Google kembali.',
        });
        notify('Pop-up login Google diblokir oleh browser Anda.', 'error');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError({
          code: 'auth/operation-not-allowed',
          title: 'Login Google Belum Diaktifkan',
          detail:
            'Aktifkan provider Google di Firebase Console → Authentication → Sign-in method.',
        });
        notify('Provider Google Sign-In belum aktif di Firebase Console.', 'error');
      } else {
        setAuthError({
          code: code || 'auth/error',
          title: 'Gagal Masuk dengan Akun Google',
          detail: `${msg}${code ? ` (${code})` : ''}`,
        });
        notify(`Gagal masuk dengan akun Google (${code || 'error'}).`, 'error');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleGoogleSignOut = async () => {
    try {
      await signOut(auth);
    } catch {
      notify('Gagal keluar dari akun Google.', 'error');
    }
  };

  const handleCacheSiswaUpdate = (siswa: SiswaItem) => {
    setSiswaLookup((prev) => {
      const next = { ...prev, [siswa.nisn]: siswa };
      const stripped = siswa.nisn.replace(/^0+/, '');
      if (stripped) next[stripped] = siswa;
      return next;
    });
  };

  if (!authReady || loadingBoot) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-blue-700" />
        <p className="mt-3 text-sm font-medium text-slate-600">
          {!authReady
            ? 'Memeriksa sesi autentikasi...'
            : 'Menyinkronkan data CBT dari Cloud...'}
        </p>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        <SchoolHeader branding={branding} actionMode="none" />
        <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-10">
          <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white">
                <GraduationCap className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Portal Asesmen Sekolah (CBT)
                </h2>
                <p className="text-sm text-slate-500">
                  Masuk dengan Akun Google untuk melanjutkan
                </p>
              </div>
            </div>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
              <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-800">
                <ShieldCheck className="h-4 w-4 text-blue-700" />
                <span>Sinkronisasi Multi-Perangkat Terpusat</span>
              </div>
              <p>
                Siswa, Guru Mapel, dan Admin Sekolah wajib masuk menggunakan
                akun Google aktif agar pengawasan ujian, pengumpulan nilai, dan
                pengelolaan soal tersinkronisasi aman di Cloud Firestore.
              </p>
            </div>

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              <LogIn className="h-4 w-4" />
              <span>
                {signingIn ? 'Membuka Login Google...' : 'Masuk dengan Google'}
              </span>
            </button>

            {authError && (
              <div className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="font-bold text-red-950">{authError.title}</p>
                    <p className="leading-relaxed text-red-800">
                      {authError.detail}
                    </p>
                    {authError.domainToAuthorize && (
                      <div className="space-y-2 rounded-lg border border-red-200 bg-white p-3 text-slate-700">
                        <p className="font-semibold text-slate-900">
                          Cara Mengatasi (Sekali Saja):
                        </p>
                        <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
                          <li>
                            Buka{' '}
                            <a
                              href={`https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-blue-700 underline hover:text-blue-800"
                            >
                              Firebase Console → Authentication → Settings
                            </a>
                            .
                          </li>
                          <li>
                            Pilih tab <strong>Authorized domains</strong> lalu klik{' '}
                            <strong>Add domain</strong>.
                          </li>
                          <li>Masukkan nama domain berikut lalu simpan:</li>
                        </ol>
                        <div className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                          <code className="truncate font-mono text-xs font-bold text-slate-900">
                            {authError.domainToAuthorize}
                          </code>
                          <button
                            type="button"
                            onClick={() => {
                              void navigator.clipboard?.writeText(
                                authError.domainToAuthorize || ''
                              );
                              setCopiedDomain(true);
                              setTimeout(() => setCopiedDomain(false), 2000);
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                          >
                            {copiedDomain ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>Disalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Salin</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <SchoolHeader
        branding={branding}
        userEmail={firebaseUser.email}
        actionMode={
          screen === 'login' ? 'login' : screen === 'auth' ? 'auth' : 'none'
        }
        onOpenAuth={() => setScreen('auth')}
        onBackToLogin={() => setScreen('login')}
        onSignOutGoogle={() => void handleGoogleSignOut()}
      />

      {screen === 'login' && (
        <LoginScreen
          branding={branding}
          siswaLookup={siswaLookup}
          onStartExam={(exam) => {
            setActiveExam(exam);
            setScreen('exam');
          }}
          onOpenAuth={() => setScreen('auth')}
          onCacheSiswaUpdate={handleCacheSiswaUpdate}
        />
      )}

      {screen === 'auth' && (
        <AuthGateScreen
          guruList={guruPublicList}
          onAuthenticated={(payload) => {
            setPanelSession(payload.session);
            setBranding(payload.branding);
            setGuruAdminList(payload.daftarGuru || []);
            setIzinGambarUmum(!!payload.izinGambarUmum);
            setPinGuruUmum(payload.pinGuruUmum || '123456');
            setSiswaList(payload.daftarSiswa || []);
            setPaketList(payload.daftarPaket || []);
            setScreen('panel');
          }}
          onCancel={() => setScreen('login')}
        />
      )}

      {screen === 'panel' && panelSession && (
        <AdminPanel
          session={panelSession}
          branding={branding}
          guruList={guruAdminList}
          izinGambarUmum={izinGambarUmum}
          pinGuruUmum={pinGuruUmum}
          siswaList={siswaList}
          paketList={paketList}
          onUpdateBranding={(b) => setBranding(b)}
          onUpdateGuru={(list, izinUmum, publicList) => {
            setGuruAdminList(list);
            setIzinGambarUmum(izinUmum);
            if (publicList) setGuruPublicList(publicList);
          }}
          onUpdateSiswa={(list, lookup) => {
            setSiswaList(list);
            if (lookup) setSiswaLookup(lookup);
          }}
          onUpdatePaket={(list) => setPaketList(list)}
          onUpdateSessionIzinGambar={(izin) =>
            setPanelSession((prev) =>
              prev ? { ...prev, izinGambar: izin } : null
            )
          }
          onLogout={() => {
            setPanelSession(null);
            setScreen('login');
            void refreshBootstrap();
          }}
        />
      )}

      {screen === 'exam' && activeExam && (
        <ExamScreen
          exam={activeExam}
          onFinished={(res) => {
            setFinishResult(res);
            setActiveExam(null);
            setScreen('finish');
          }}
        />
      )}

      {screen === 'finish' && finishResult && (
        <FinishScreen
          nilai={finishResult.nilai}
          tampilkanNilai={finishResult.tampilkanNilai}
          onBackToLogin={() => {
            setFinishResult(null);
            setScreen('login');
            void refreshBootstrap();
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FeedbackProvider>
        <AppContent />
      </FeedbackProvider>
    </ErrorBoundary>
  );
}
