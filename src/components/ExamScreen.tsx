import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  Flag,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../api';
import { bunyikanAlarmKecurangan } from '../utils';
import type { ActiveExamData, ExamFinishStatus, OpsiHuruf } from '../types';
import { useFeedback } from './FeedbackProvider';

interface ExamScreenProps {
  exam: ActiveExamData;
  onFinished: (res: { nilai: number; tampilkanNilai: boolean }) => void;
}

export function ExamScreen({ exam, onFinished }: ExamScreenProps) {
  const { notify, confirmAction } = useFeedback();
  const [indexAktif, setIndexAktif] = useState(0);
  const [jawaban, setJawaban] = useState<Record<string, OpsiHuruf>>({});
  const [ragu, setRagu] = useState<Record<string, boolean>>({});
  const [sisaDetik, setSisaDetik] = useState(exam.durasiDetik);
  const [pelanggaran, setPelanggaran] = useState(0);
  const [warningMsg, setWarningMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const ujianBerjalanRef = useRef(true);
  const pelanggaranRef = useRef(0);
  const jawabanRef = useRef<Record<string, OpsiHuruf>>({});

  useEffect(() => {
    jawabanRef.current = jawaban;
  }, [jawaban]);

  const kumpulkanJawaban = useCallback(
    async (status: ExamFinishStatus) => {
      if (!ujianBerjalanRef.current) return;
      ujianBerjalanRef.current = false;
      setSubmitting(true);

      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => undefined);
      }

      try {
        const res = await api.submitExam({
          nisn: exam.nisn,
          nama: exam.namaSiswa,
          kelas: exam.kelasSiswa,
          jurusan: exam.jurusanSiswa,
          kodePaket: exam.kodePaket,
          judulUjian: exam.judul,
          pelanggaran: pelanggaranRef.current,
          statusUjian: status,
          jawaban: jawabanRef.current,
        });
        onFinished({
          nilai: res.nilai,
          tampilkanNilai: res.tampilkanNilai,
        });
      } catch {
        notify(
          'Gagal mengirim jawaban ke server. Mencoba mengirim ulang...',
          'error'
        );
        ujianBerjalanRef.current = true;
        setSubmitting(false);
      }
    },
    [exam, notify, onFinished]
  );

  const catatPelanggaran = useCallback(
    (pesan: string, ackWarning = false) => {
      if (!ujianBerjalanRef.current) return;
      const nextCount = pelanggaranRef.current + 1;
      pelanggaranRef.current = nextCount;
      setPelanggaran(nextCount);
      setWarningMsg(`PERINGATAN PELANGGARAN (${nextCount}/3): ${pesan}`);
      bunyikanAlarmKecurangan();

      if (nextCount >= 3) {
        notify(
          'Batas maksimal pelanggaran (3x) tercapai! Ujian otomatis dikunci dan dikumpulkan.',
          'error'
        );
        void kumpulkanJawaban('TERKUNCI_CURANG');
      } else {
        void api.syncExamSessionState(exam.kodePaket, nextCount, ackWarning);
      }
    },
    [exam.kodePaket, kumpulkanJawaban, notify]
  );

  // Request Fullscreen & register Anti-Cheat Listeners
  useEffect(() => {
    const el = document.documentElement;
    if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => undefined);
    }

    const onVisChange = () => {
      if (ujianBerjalanRef.current && document.hidden) {
        catatPelanggaran('Dilarang berpindah tab/aplikasi selama ujian!');
      }
    };

    const onFsChange = () => {
      if (ujianBerjalanRef.current && !document.fullscreenElement) {
        catatPelanggaran('Anda keluar dari mode layar penuh!');
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!ujianBerjalanRef.current) return;
      const key = e.key.toLowerCase();
      if (
        e.key === 'F12' ||
        e.key === 'PrintScreen' ||
        (e.ctrlKey && ['c', 'v', 'u', 'p', 's'].includes(key))
      ) {
        e.preventDefault();
        catatPelanggaran('Tombol pintasan terlarang terdeteksi!');
      }
    };

    document.addEventListener('visibilitychange', onVisChange);
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [catatPelanggaran]);

  // Countdown Timer
  useEffect(() => {
    const interval = setInterval(() => {
      if (!ujianBerjalanRef.current) return;
      setSisaDetik((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          void kumpulkanJawaban('WAKTU_HABIS');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [kumpulkanJawaban]);

  // Real-time Admin Command Listener via Firestore onSnapshot
  useEffect(() => {
    const unsubscribe = api.subscribeExamSession(exam.kodePaket, (cmd) => {
      if (!ujianBerjalanRef.current) return;
      if (cmd.perintah === 'PAKSA_SELESAI') {
        notify(
          `PERHATIAN DARI ADMIN / PENGAWAS:\n${
            cmd.pesan || 'Ujian Anda telah diselesaikan oleh Admin.'
          }`,
          'warning'
        );
        void kumpulkanJawaban('SELESAI_ADMIN');
      } else if (cmd.perintah === 'PERINGATAN_CURANG') {
        catatPelanggaran(
          cmd.pesan || 'PERINGATAN KECURANGAN DARI ADMIN / PENGAWAS!',
          true
        );
      }
    });

    return () => {
      unsubscribe();
    };
  }, [catatPelanggaran, exam.kodePaket, kumpulkanJawaban, notify]);

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const d = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(d).padStart(2, '0')}`;
  };

  const soalAktif = exam.soal[indexAktif];
  const jwbAktif = soalAktif ? jawaban[soalAktif.id] : undefined;
  const isRaguAktif = soalAktif ? !!ragu[soalAktif.id] : false;
  const dijawabCount = Object.keys(jawaban).length;
  const belumCount = exam.soal.length - dijawabCount;

  const handleConfirmFinish = async () => {
    const msg =
      belumCount > 0
        ? `Masih ada ${belumCount} soal yang BELUM dijawab.\nApakah Anda yakin ingin mengakhiri ujian dan mengumpulkan jawaban sekarang?`
        : 'Seluruh soal sudah dijawab.\nApakah Anda yakin ingin mengumpulkan jawaban sekarang?';
    const ok = await confirmAction('Kumpulkan Jawaban Ujian', msg, {
      confirmLabel: 'Ya, Kumpulkan Jawaban',
    });
    if (ok) {
      await kumpulkanJawaban('SELESAI');
    }
  };

  if (submitting) {
    return (
      <main className="mx-auto flex w-full max-w-xl flex-1 items-center px-4 py-12">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-blue-700" />
          <h3 className="mt-4 text-lg font-bold text-slate-900">
            Menyimpan &amp; Mengoreksi Jawaban Anda...
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Mohon tunggu sebentar, jangan menutup jendela browser.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className="mx-auto w-full max-w-7xl flex-1 select-none px-4 py-5 sm:px-6"
    >
      {/* Top Exam Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900 px-5 py-3.5 text-white shadow-sm">
        <div className="min-w-0">
          <div className="truncate text-sm font-bold sm:text-base">
            {exam.judul}
          </div>
          <div className="text-xs text-slate-300">
            {exam.namaSiswa} · {exam.kelasSiswa} {exam.jurusanSiswa} · NISN{' '}
            <span className="font-mono">{exam.nisn}</span>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400" />
            <div className="text-xs text-slate-300">Sisa Waktu</div>
            <span className="font-mono text-lg font-bold tabular-nums text-amber-400">
              {formatTimer(sisaDetik)}
            </span>
          </div>

          <div className="flex items-center gap-2 border-l border-slate-700 pl-5">
            <ShieldAlert
              className={`h-4 w-4 ${
                pelanggaran > 0 ? 'text-red-400' : 'text-slate-400'
              }`}
            />
            <span className="text-xs text-slate-300">Pelanggaran</span>
            <span
              className={`font-mono text-sm font-bold tabular-nums ${
                pelanggaran > 0 ? 'text-red-400' : 'text-emerald-400'
              }`}
            >
              {pelanggaran}/3
            </span>
          </div>
        </div>
      </div>

      {/* Warning Alert Banner */}
      {warningMsg && (
        <div className="animate-alarm mb-5 flex items-center gap-3 rounded-xl border-2 border-red-600 px-4 py-3 text-sm font-bold text-red-900">
          <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
          <span>{warningMsg}</span>
        </div>
      )}

      {/* 2-Zone Split Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left: Active Question */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <span className="rounded-md bg-blue-700 px-3 py-1 font-mono text-xs font-bold tracking-wide text-white">
              SOAL NO. {indexAktif + 1} DARI {exam.soal.length}
            </span>
            <span
              className={`text-xs font-semibold ${
                isRaguAktif
                  ? 'text-amber-700'
                  : jwbAktif
                  ? 'text-emerald-700'
                  : 'text-slate-500'
              }`}
            >
              {isRaguAktif
                ? 'Ditandai Ragu-ragu'
                : jwbAktif
                ? `Terjawab: Opsi ${jwbAktif}`
                : 'Belum dijawab'}
            </span>
          </div>

          {soalAktif && (
            <div className="mt-5">
              <div className="text-base leading-relaxed text-slate-900">
                <span className="mr-1.5 font-bold">{indexAktif + 1}.</span>
                {soalAktif.pertanyaan}
              </div>

              {soalAktif.gambar && (
                <div className="my-4">
                  <img
                    src={soalAktif.gambar}
                    alt={`Gambar Soal No ${indexAktif + 1}`}
                    referrerPolicy="no-referrer"
                    className="max-h-72 max-w-full rounded-lg border border-slate-200 bg-white p-1"
                  />
                </div>
              )}

              <div className="mt-5 space-y-2.5">
                {(['A', 'B', 'C', 'D', 'E'] as OpsiHuruf[]).map((huruf) => {
                  const teks = soalAktif.opsi[huruf];
                  if (!teks) return null;
                  const selected = jwbAktif === huruf;

                  return (
                    <label
                      key={huruf}
                      className={`flex cursor-pointer items-start gap-3 rounded-lg border px-4 py-3 transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name={`soal-${soalAktif.id}`}
                        checked={selected}
                        onChange={() =>
                          setJawaban((prev) => ({
                            ...prev,
                            [soalAktif.id]: huruf,
                          }))
                        }
                        className="mt-1 h-4 w-4 accent-blue-700"
                      />
                      <span className="text-sm leading-relaxed text-slate-800">
                        <strong className="mr-1.5 font-semibold text-slate-900">
                          {huruf}.
                        </strong>
                        {teks}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Question Navigation Buttons */}
          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
            <button
              type="button"
              disabled={indexAktif === 0}
              onClick={() => setIndexAktif((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Soal Sebelumnya</span>
            </button>

            <button
              type="button"
              onClick={() =>
                soalAktif &&
                setRagu((prev) => {
                  const copy = { ...prev };
                  if (copy[soalAktif.id]) delete copy[soalAktif.id];
                  else copy[soalAktif.id] = true;
                  return copy;
                })
              }
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                isRaguAktif
                  ? 'border-amber-600 bg-amber-500 text-white hover:bg-amber-600'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              <Flag className="h-4 w-4" />
              <span>{isRaguAktif ? 'Batalkan Ragu-ragu' : 'Ragu-ragu'}</span>
            </button>

            <button
              type="button"
              disabled={indexAktif === exam.soal.length - 1}
              onClick={() =>
                setIndexAktif((i) => Math.min(exam.soal.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Soal Berikutnya</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>

        {/* Right: Sticky Question Navigator */}
        <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-5 lg:col-span-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h3 className="text-sm font-bold text-slate-900">
              Daftar Nomor Soal
            </h3>
            <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
              {exam.soal.length} Soal
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums">
            <span className="text-emerald-700">Dijawab: {dijawabCount}</span>
            <span className="text-slate-400">·</span>
            <span className="text-red-700">Belum: {belumCount}</span>
          </div>

          <div className="mt-4 grid max-h-80 grid-cols-5 gap-2 overflow-y-auto pr-1">
            {exam.soal.map((s, idx) => {
              const jwb = jawaban[s.id];
              const isRagu = !!ragu[s.id];
              const isCurrent = idx === indexAktif;

              let btnStyle =
                'border-slate-300 bg-white text-slate-700 hover:border-blue-500';
              if (isRagu) {
                btnStyle = 'border-amber-600 bg-amber-500 text-white';
              } else if (jwb) {
                btnStyle = 'border-emerald-700 bg-emerald-600 text-white';
              }

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setIndexAktif(idx)}
                  className={`flex aspect-square flex-col items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums transition-transform hover:scale-105 ${btnStyle} ${
                    isCurrent ? 'ring-2 ring-blue-700 ring-offset-2' : ''
                  }`}
                >
                  <span>{idx + 1}</span>
                  {jwb && (
                    <span className="text-[10px] leading-none opacity-95">
                      {jwb}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-xs bg-emerald-600" />
              <span>Sudah dijawab</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-xs bg-amber-500" />
              <span>Ragu-ragu</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-xs border border-slate-300 bg-white" />
              <span>Belum dijawab</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-xs border-2 border-blue-700 bg-white" />
              <span>Soal aktif</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleConfirmFinish}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Selesai &amp; Kumpulkan</span>
            <Send className="h-3.5 w-3.5" />
          </button>
        </aside>
      </div>
    </div>
  );
}
