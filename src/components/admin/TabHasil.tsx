import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api } from '../../api';
import type { HasilUjianItem, PanelSession } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabHasilProps {
  session: PanelSession;
}

export function TabHasil({ session }: TabHasilProps) {
  const { notify, confirmAction } = useFeedback();
  const [hasil, setHasil] = useState<HasilUjianItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKelas, setFilterKelas] = useState('SEMUA');
  const [sortMode, setSortMode] = useState<
    'KELAS_ASC' | 'KELAS_DESC' | 'NILAI_DESC' | 'NILAI_ASC'
  >('KELAS_ASC');

  const isAdmin = session.role === 'ADMIN';

  const loadHasil = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getHasil(session);
      if (res.status === 'OK') {
        setHasil(res.hasil || []);
      } else {
        notify(res.message || 'Gagal memuat hasil ujian.', 'error');
      }
    } catch {
      notify('Gagal menghubungi server.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, session]);

  useEffect(() => {
    void loadHasil();
  }, [loadHasil]);

  const kelasUnik = useMemo(() => {
    const set = new Set<string>();
    for (const h of hasil) {
      set.add(`${h.kelas} - ${h.jurusan}`);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [hasil]);

  const filteredSorted = useMemo(() => {
    let list = hasil.slice();
    if (filterKelas !== 'SEMUA') {
      list = list.filter((d) => `${d.kelas} - ${d.jurusan}` === filterKelas);
    }
    list.sort((a, b) => {
      if (sortMode === 'KELAS_ASC')
        return (
          a.kelas.localeCompare(b.kelas, 'id') ||
          a.nama.localeCompare(b.nama, 'id')
        );
      if (sortMode === 'KELAS_DESC')
        return (
          b.kelas.localeCompare(a.kelas, 'id') ||
          a.nama.localeCompare(b.nama, 'id')
        );
      if (sortMode === 'NILAI_DESC') return b.nilai - a.nilai;
      return a.nilai - b.nilai;
    });
    return list;
  }, [filterKelas, hasil, sortMode]);

  const handleDeleteOne = async (row: HasilUjianItem) => {
    if (!isAdmin) return;
    const ok = await confirmAction(
      'Hapus Hasil Ujian',
      `Hapus hasil ujian atas nama "${row.nama}"?`,
      { confirmLabel: 'Ya, Hapus', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.deleteHasil(session, row.id);
      if (res.status === 'OK') {
        setHasil(res.hasil || []);
        notify('Hasil ujian dihapus.', 'success');
      } else {
        notify(res.message || 'Gagal menghapus hasil.', 'error');
      }
    } catch {
      notify('Gagal menghapus hasil.', 'error');
    }
  };

  const handleClearFiltered = async () => {
    if (!isAdmin) return;
    const ok = await confirmAction(
      'Bersihkan Hasil Ujian',
      `Yakin ingin membersihkan hasil ujian sesuai filter (${
        filterKelas === 'SEMUA' ? 'Semua Kelas' : filterKelas
      })?`,
      { confirmLabel: 'Ya, Bersihkan', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.clearHasil(session, filterKelas);
      if (res.status === 'OK') {
        setHasil(res.hasil || []);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal membersihkan hasil.', 'error');
      }
    } catch {
      notify('Gagal membersihkan hasil.', 'error');
    }
  };

  const handleExportCsv = () => {
    if (filteredSorted.length === 0) return;
    const headers = [
      'No',
      'Kelas',
      'Jurusan',
      'NISN',
      'Nama Siswa',
      'Judul Ujian',
      'Nilai Akhir',
      'Pelanggaran',
      'Status',
      'Waktu Submit',
    ];
    const rows = filteredSorted.map((r, i) => [
      i + 1,
      r.kelas,
      r.jurusan,
      r.nisn,
      r.nama,
      r.judulUjian,
      r.nilai,
      r.pelanggaran,
      r.status,
      r.waktu,
    ]);
    const csv = [headers, ...rows]
      .map((line) =>
        line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hasil-asesmen-${filterKelas.replace(/\s+/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap gap-3">
          <div className="min-w-48">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Filter Kelas / Jurusan
            </label>
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="SEMUA">
                Semua Kelas &amp; Jurusan ({hasil.length} Peserta)
              </option>
              {kelasUnik.map((k) => (
                <option key={k} value={k}>
                  {k} (
                  {hasil.filter((x) => `${x.kelas} - ${x.jurusan}` === k).length}{' '}
                  Siswa)
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-52">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Urutkan Berdasarkan
            </label>
            <select
              value={sortMode}
              onChange={(e) =>
                setSortMode(
                  e.target.value as
                    | 'KELAS_ASC'
                    | 'KELAS_DESC'
                    | 'NILAI_DESC'
                    | 'NILAI_ASC'
                )
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="KELAS_ASC">Kelas &amp; Jurusan (A → Z)</option>
              <option value="KELAS_DESC">Kelas &amp; Jurusan (Z → A)</option>
              <option value="NILAI_DESC">Nilai Tertinggi → Terendah</option>
              <option value="NILAI_ASC">Nilai Terendah → Tertinggi</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadHasil()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            disabled={filteredSorted.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh CSV</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              disabled={filteredSorted.length === 0}
              onClick={() => void handleClearFiltered()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Bersihkan Hasil Filter</span>
            </button>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-3.5 py-3">No</th>
              <th className="px-3.5 py-3">Kelas</th>
              <th className="px-3.5 py-3">Jurusan</th>
              <th className="px-3.5 py-3">NISN</th>
              <th className="px-3.5 py-3">Nama Siswa</th>
              <th className="px-3.5 py-3">Judul / Mapel Ujian</th>
              <th className="px-3.5 py-3 text-right">Nilai Akhir</th>
              <th className="px-3.5 py-3">Status</th>
              <th className="px-3.5 py-3">Waktu Submit</th>
              {isAdmin && <th className="px-3.5 py-3 text-right">Aksi</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td
                  colSpan={isAdmin ? 10 : 9}
                  className="px-4 py-8 text-center text-slate-500"
                >
                  Memuat hasil akhir ujian...
                </td>
              </tr>
            ) : filteredSorted.length === 0 ? (
              <tr>
                <td
                  colSpan={isAdmin ? 10 : 9}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  Belum ada data hasil ujian peserta.
                </td>
              </tr>
            ) : (
              filteredSorted.map((row, idx) => {
                const isCurang = row.status === 'TERKUNCI_CURANG';
                return (
                  <tr key={row.id} className="hover:bg-slate-50/70">
                    <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                      {row.kelas}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600">
                      {row.jurusan}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-700">
                      {row.nisn}
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-900">
                      {row.nama}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">
                      {row.judulUjian}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono text-sm font-bold tabular-nums text-emerald-700">
                      {row.nilai}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {isCurang ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          {row.status}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {row.status}
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                      {row.waktu}
                    </td>
                    {isAdmin && (
                      <td className="px-3.5 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDeleteOne(row)}
                          className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          Hapus
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
