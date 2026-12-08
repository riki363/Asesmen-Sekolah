import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, AlertTriangle, Square, CheckCircle2 } from 'lucide-react';
import { api } from '../../api';
import type { PanelSession, SesiAktifItem } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabMonitoringProps {
  session: PanelSession;
}

export function TabMonitoring({ session }: TabMonitoringProps) {
  const { notify, confirmAction, promptAction } = useFeedback();
  const [sesi, setSesi] = useState<SesiAktifItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const loadSesi = useCallback(async () => {
    try {
      const res = await api.getMonitoringSesi(session);
      if (res.status === 'OK') {
        setSesi(res.sesi || []);
      } else {
        notify(res.message || 'Gagal memuat sesi aktif.', 'error');
      }
    } catch {
      notify('Koneksi terganggu saat memuat monitoring sesi.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, session]);

  useEffect(() => {
    if (!autoRefresh) {
      void loadSesi();
      return;
    }
    const unsubscribe = api.subscribeMonitoringSesi((list) => {
      setSesi(list);
      setLoading(false);
    });
    return () => {
      unsubscribe();
    };
  }, [autoRefresh, loadSesi]);

  const handlePeringatanCurang = async (item: SesiAktifItem) => {
    const pesan = await promptAction(
      `Peringatan Kecurangan — ${item.nama}`,
      'Pesan akan muncul di layar siswa disertai suara alarm keras dan menambah poin pelanggaran:',
      'TERDETEKSI KECURANGAN OLEH PENGAWAS! Harap fokus pada layar ujian Anda.'
    );
    if (pesan === null) return;

    try {
      const res = await api.sendMonitoringCommand(
        session,
        item.kunciSesi,
        'PERINGATAN_CURANG',
        pesan
      );
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (!autoRefresh) void loadSesi();
    } catch {
      notify('Gagal mengirim peringatan kecurangan.', 'error');
    }
  };

  const handlePaksaSelesaiSatu = async (item: SesiAktifItem) => {
    const ok = await confirmAction(
      'Selesaikan Ujian Siswa',
      `Yakin ingin menghentikan dan menyelesaikan ujian atas nama "${item.nama}" sekarang juga?`,
      { confirmLabel: 'Ya, Selesaikan', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.sendMonitoringCommand(
        session,
        item.kunciSesi,
        'PAKSA_SELESAI',
        'Ujian Anda telah diselesaikan oleh Admin/Pengawas.'
      );
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (!autoRefresh) void loadSesi();
    } catch {
      notify('Gagal mengirim perintah selesai.', 'error');
    }
  };

  const handlePaksaSelesaiSemua = async () => {
    const ok = await confirmAction(
      'Selesaikan Semua Ujian Berjalan',
      'PERINGATAN: Seluruh siswa yang sedang mengerjakan ujian di semua paket akan langsung dihentikan dan dikumpulkan jawabannya sekarang juga. Lanjutkan?',
      { confirmLabel: 'Ya, Selesaikan Semua', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.sendMonitoringCommand(
        session,
        'ALL',
        'PAKSA_SELESAI_SEMUA',
        'Waktu ujian telah diakhiri serentak oleh Admin.'
      );
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (!autoRefresh) void loadSesi();
    } catch {
      notify('Gagal mengirim perintah selesai serentak.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <p className="max-w-2xl text-sm text-slate-600">
          Pantau siswa yang sedang melaksanakan ujian secara langsung. Kirim{' '}
          <strong className="text-slate-900">
            Peringatan Kecurangan (memicu alarm perangkat siswa)
          </strong>{' '}
          atau hentikan ujian secara individual maupun serentak.
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="h-3.5 w-3.5 accent-blue-700"
            />
            <span>Sinkronisasi Live</span>
          </label>
          <button
            type="button"
            onClick={() => void loadSesi()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            onClick={handlePaksaSelesaiSemua}
            disabled={sesi.length === 0}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            <Square className="h-3.5 w-3.5" />
            <span>Selesaikan Semua</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-3.5 py-3">No</th>
              <th className="px-3.5 py-3">NISN</th>
              <th className="px-3.5 py-3">Nama Siswa</th>
              <th className="px-3.5 py-3">Kelas / Jurusan</th>
              <th className="px-3.5 py-3">Paket / Mata Pelajaran</th>
              <th className="px-3.5 py-3">Mulai Ujian</th>
              <th className="px-3.5 py-3">Pelanggaran</th>
              <th className="px-3.5 py-3 text-right">Aksi Kontrol Admin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  Memuat daftar siswa yang sedang ujian...
                </td>
              </tr>
            ) : sesi.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  Tidak ada siswa yang sedang mengerjakan ujian saat ini.
                </td>
              </tr>
            ) : (
              sesi.map((s, idx) => (
                <tr key={s.kunciSesi} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-500">
                    {idx + 1}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                    {s.nisn}
                  </td>
                  <td className="px-3.5 py-2.5 font-medium text-slate-900">
                    {s.nama}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600">
                    {s.kelas} - {s.jurusan}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-700">
                    {s.judulUjian}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                    {s.waktuMulai}
                  </td>
                  <td className="px-3.5 py-2.5">
                    {s.pelanggaran > 0 ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-red-700">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {s.pelanggaran} / 3 Pelanggaran
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        0 / 3 Aman
                      </span>
                    )}
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handlePeringatanCurang(s)}
                        className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        Peringatan Curang
                      </button>
                      <button
                        type="button"
                        onClick={() => void handlePaksaSelesaiSatu(s)}
                        className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        Selesaikan
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
