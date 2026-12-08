import React, { useState } from 'react';
import { Ban, CheckCircle2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../api';
import { formatNomorPesertaSiswa } from '../../utils';
import type { PanelSession, SchoolBranding, SiswaItem } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabSiswaProps {
  session: PanelSession;
  branding: SchoolBranding;
  siswaList: SiswaItem[];
  onRefresh: () => Promise<void>;
  onUpdated: (list: SiswaItem[], lookup?: Record<string, SiswaItem>) => void;
}

export function TabSiswa({
  session,
  branding,
  siswaList,
  onRefresh,
  onUpdated,
}: TabSiswaProps) {
  const { notify, confirmAction } = useFeedback();
  const [nisn, setNisn] = useState('');
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [jurusan, setJurusan] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nisn.trim() || !nama.trim() || !kelas.trim() || !jurusan.trim()) {
      notify('Semua kolom siswa wajib diisi!', 'warning');
      return;
    }
    setSaving(true);
    try {
      const res = await api.addSiswa(session, {
        nisn: nisn.trim(),
        nama: nama.trim(),
        kelas: kelas.trim(),
        jurusan: jurusan.trim(),
      });
      if (res.status === 'OK' && res.daftarSiswa) {
        onUpdated(res.daftarSiswa, res.siswaLookup);
        setNisn('');
        setNama('');
        setKelas('');
        setJurusan('');
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menambah siswa.', 'error');
      }
    } catch {
      notify('Gagal menghubungi server.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAkses = async (s: SiswaItem) => {
    const nextStatus = s.akses === 'NONAKTIF' ? 'AKTIF' : 'NONAKTIF';
    try {
      const res = await api.toggleAksesSiswa(session, s.id, nextStatus);
      if (res.status === 'OK' && res.daftarSiswa) {
        onUpdated(res.daftarSiswa, res.siswaLookup);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal mengubah akses.', 'error');
      }
    } catch {
      notify('Gagal mengubah akses siswa.', 'error');
    }
  };

  const handleDelete = async (s: SiswaItem) => {
    const ok = await confirmAction(
      'Hapus Data Siswa',
      `Hapus data peserta "${s.nama}" (NISN ${s.nisn})?`,
      { confirmLabel: 'Ya, Hapus', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.deleteSiswa(session, s.id);
      if (res.status === 'OK' && res.daftarSiswa) {
        onUpdated(res.daftarSiswa, res.siswaLookup);
        notify('Data siswa dihapus.', 'success');
      }
    } catch {
      notify('Gagal menghapus data siswa.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <span>
          Gunakan tombol <strong className="text-slate-900">Aktif / Nonaktif</strong> di
          setiap baris untuk mengizinkan atau memblokir siswa mengikuti ujian.
        </span>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Segarkan Data</span>
        </button>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              NISN Siswa
            </label>
            <input
              type="text"
              value={nisn}
              onChange={(e) => setNisn(e.target.value)}
              placeholder="Contoh: 26020"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Nama Lengkap Siswa
            </label>
            <input
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Aqila Azkia"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Kelas
            </label>
            <input
              type="text"
              value={kelas}
              onChange={(e) => setKelas(e.target.value)}
              placeholder="Contoh: X"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Jurusan
            </label>
            <input
              type="text"
              value={jurusan}
              onChange={(e) => setJurusan(e.target.value)}
              placeholder="Contoh: TKJ / OTO"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          <Plus className="h-4 w-4" />
          <span>{saving ? 'Menyimpan...' : 'Tambah Peserta Ujian'}</span>
        </button>
      </form>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-3.5 py-3">No. Peserta</th>
              <th className="px-3.5 py-3">NISN</th>
              <th className="px-3.5 py-3">Nama Lengkap</th>
              <th className="px-3.5 py-3">Kelas</th>
              <th className="px-3.5 py-3">Jurusan</th>
              <th className="px-3.5 py-3">Ruang Ujian</th>
              <th className="px-3.5 py-3">Status Ujian</th>
              <th className="px-3.5 py-3">Akses Login</th>
              <th className="px-3.5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {siswaList.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  Belum ada data siswa terdaftar.
                </td>
              </tr>
            ) : (
              siswaList.map((s, idx) => {
                const noPes = formatNomorPesertaSiswa(s, idx, branding);
                const isAktif = s.akses !== 'NONAKTIF';
                return (
                  <tr
                    key={s.id}
                    className={
                      isAktif ? 'hover:bg-slate-50/70' : 'bg-red-50/40'
                    }
                  >
                    <td className="px-3.5 py-2.5 font-mono text-xs text-slate-700">
                      {noPes}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {s.nisn}
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-900">
                      {s.nama}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">{s.kelas}</td>
                    <td className="px-3.5 py-2.5 text-slate-600">
                      {s.jurusan}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-medium text-slate-700">
                      {s.ruang || '-'}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-slate-600">
                      {s.status}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {isAktif ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          AKTIF
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-red-700">
                          <Ban className="h-3.5 w-3.5" />
                          NONAKTIF
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleAkses(s)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                            isAktif
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {isAktif ? 'Aktif' : 'Nonaktif'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(s)}
                          className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Hapus</span>
                        </button>
                      </div>
                    </td>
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
