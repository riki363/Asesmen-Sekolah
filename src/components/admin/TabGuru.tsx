import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../api';
import type { GuruAdminItem, GuruPublicOption, PanelSession } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabGuruProps {
  session: PanelSession;
  guruList: GuruAdminItem[];
  izinGambarUmum: boolean;
  pinGuruUmum: string;
  onUpdated: (
    guruList: GuruAdminItem[],
    izinGambarUmum: boolean,
    publicList?: GuruPublicOption[]
  ) => void;
}

export function TabGuru({
  session,
  guruList,
  izinGambarUmum,
  pinGuruUmum,
  onUpdated,
}: TabGuruProps) {
  const { notify, confirmAction } = useFeedback();
  const [nip, setNip] = useState('');
  const [nama, setNama] = useState('');
  const [mapel, setMapel] = useState('');
  const [pin, setPin] = useState('');
  const [izinGambar, setIzinGambar] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nama.trim() || !pin.trim()) {
      notify('Nama Guru dan PIN Login wajib diisi!', 'warning');
      return;
    }
    setSaving(true);
    try {
      const res = await api.addGuru(session, {
        nip: nip.trim(),
        nama: nama.trim(),
        mapel: mapel.trim(),
        pin: pin.trim(),
        izinGambar,
      });
      if (res.status === 'OK' && res.daftarGuru) {
        onUpdated(res.daftarGuru, izinGambarUmum, res.guruPublicList);
        setNip('');
        setNama('');
        setMapel('');
        setPin('');
        setIzinGambar(false);
        notify('Data guru berhasil ditambahkan.', 'success');
      } else {
        notify(res.message || 'Gagal menambah guru.', 'error');
      }
    } catch {
      notify('Gagal menghubungi server.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleIzin = async (id: string, checked: boolean) => {
    try {
      const res = await api.toggleIzinGambarGuru(session, id, checked);
      if (res.status === 'OK') {
        onUpdated(
          res.daftarGuru || guruList,
          typeof res.izinGambarUmum === 'boolean'
            ? res.izinGambarUmum
            : izinGambarUmum
        );
      } else {
        notify(res.message || 'Gagal mengubah izin gambar.', 'error');
      }
    } catch {
      notify('Gagal mengubah izin gambar.', 'error');
    }
  };

  const handleDelete = async (g: GuruAdminItem) => {
    const ok = await confirmAction(
      'Hapus Data Guru',
      `Hapus data guru "${g.nama}"?`,
      { confirmLabel: 'Ya, Hapus', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.deleteGuru(session, g.id);
      if (res.status === 'OK' && res.daftarGuru) {
        onUpdated(res.daftarGuru, izinGambarUmum, res.guruPublicList);
        notify('Data guru dihapus.', 'success');
      }
    } catch {
      notify('Gagal menghapus data guru.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Daftarkan akun guru beserta <strong className="text-slate-900">PIN Akses Individual</strong>.
        Aktifkan centang <strong className="text-slate-900">Izin Sisip Gambar</strong> pada baris guru agar guru tersebut berhak menyisipkan gambar pada naskah soal.
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              NIP / Kode Guru
            </label>
            <input
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              placeholder="Contoh: 198501012010011001"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Nama Lengkap &amp; Gelar
            </label>
            <input
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Diah Indrawati, S.T."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Mata Pelajaran
            </label>
            <input
              type="text"
              value={mapel}
              onChange={(e) => setMapel(e.target.value)}
              placeholder="Contoh: Produktif TKJ"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              PIN Login Guru
            </label>
            <input
              type="text"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Buat PIN unik"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={izinGambar}
              onChange={(e) => setIzinGambar(e.target.checked)}
              className="h-4 w-4 accent-blue-700"
            />
            <span>Izinkan guru ini menyisipkan gambar pada naskah soal</span>
          </label>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>{saving ? 'Menyimpan...' : 'Tambah Data Guru'}</span>
          </button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-3.5 py-3">NIP / Kode</th>
              <th className="px-3.5 py-3">Nama Guru</th>
              <th className="px-3.5 py-3">Mata Pelajaran</th>
              <th className="px-3.5 py-3">PIN Login</th>
              <th className="px-3.5 py-3">Izin Sisip Gambar</th>
              <th className="px-3.5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            <tr className="bg-slate-50/70">
              <td className="px-3.5 py-2.5 font-mono text-xs text-slate-600">
                UMUM
              </td>
              <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                Guru Mata Pelajaran (Umum)
              </td>
              <td className="px-3.5 py-2.5 text-slate-600">
                Semua Mapel (PIN Umum)
              </td>
              <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-800">
                {pinGuruUmum}
              </td>
              <td className="px-3.5 py-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={izinGambarUmum}
                    onChange={(e) =>
                      void handleToggleIzin('UMUM', e.target.checked)
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span
                    className={
                      izinGambarUmum ? 'text-emerald-700' : 'text-slate-500'
                    }
                  >
                    {izinGambarUmum ? 'Aktif' : 'Nonaktif'}
                  </span>
                </label>
              </td>
              <td className="px-3.5 py-2.5 text-right text-xs text-slate-400">
                Akun Bawaan
              </td>
            </tr>

            {guruList.map((g) => (
              <tr key={g.id} className="hover:bg-slate-50/70">
                <td className="px-3.5 py-2.5 font-mono text-xs text-slate-600">
                  {g.nip || '-'}
                </td>
                <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                  {g.nama}
                </td>
                <td className="px-3.5 py-2.5 text-slate-600">{g.mapel}</td>
                <td className="px-3.5 py-2.5 font-mono text-xs font-semibold text-slate-800">
                  {g.pin}
                </td>
                <td className="px-3.5 py-2.5">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
                    <input
                      type="checkbox"
                      checked={g.izinGambar}
                      onChange={(e) =>
                        void handleToggleIzin(g.id, e.target.checked)
                      }
                      className="h-4 w-4 accent-emerald-600"
                    />
                    <span
                      className={
                        g.izinGambar ? 'text-emerald-700' : 'text-slate-500'
                      }
                    >
                      {g.izinGambar ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </label>
                </td>
                <td className="px-3.5 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => void handleDelete(g)}
                    className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Hapus</span>
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
