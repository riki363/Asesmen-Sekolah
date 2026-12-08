import React, { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { GraduationCap, LogIn, ShieldCheck } from 'lucide-react';
import { api } from './api';
import { auth, googleProvider } from './firebase';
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
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (!msg.includes('popup-closed-by-user')) {
        notify(
          'Gagal masuk dengan akun Google. Pastikan pop-up tidak diblokir.',
          'error'
        );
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
