import React, { useMemo, useState } from 'react';
import { Dices, Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../../api';
import { generateRandomToken } from '../../utils';
import type { PaketUjianItem, PanelSession } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabPaketProps {
  session: PanelSession;
  paketList: PaketUjianItem[];
  onPaketUpdated: (list: PaketUjianItem[]) => void;
}

export function TabPaket({
  session,
  paketList,
  onPaketUpdated,
}: TabPaketProps) {
  const { notify, confirmAction } = useFeedback();
  const [editId, setEditId] = useState('');
  const [editKode, setEditKode] = useState('');
  const [judul, setJudul] = useState('');
  const [mapel, setMapel] = useState(
    session.role === 'GURU' ? session.mapelGuru : ''
  );
  const [targetKelas, setTargetKelas] = useState('');
  const [token, setToken] = useState('');
  const [durasi, setDurasi] = useState(60);
  const [waktuMulai, setWaktuMulai] = useState('');
  const [waktuSelesai, setWaktuSelesai] = useState('');
  const [saving, setSaving] = useState(false);

  const visiblePaket = useMemo(() => {
    if (session.role === 'ADMIN') return paketList;
    return paketList.filter((p) => {
      if (p.ownerUid && p.ownerUid === session.uid) return true;
      const cocokNip =
        session.nipGuru &&
        session.nipGuru !== 'UMUM' &&
        p.nipGuru.trim() === session.nipGuru.trim();
      const cocokNama =
        p.namaGuru.trim().toLowerCase() ===
        session.namaGuru.trim().toLowerCase();
      return cocokNip || cocokNama;
    });
  }, [paketList, session]);

  const resetForm = () => {
    setEditId('');
    setEditKode('');
    setJudul('');
    if (session.role === 'ADMIN') setMapel('');
    else setMapel(session.mapelGuru || '');
    setTargetKelas('');
    setToken('');
    setDurasi(60);
    setWaktuMulai('');
    setWaktuSelesai('');
  };

  const handleEdit = (p: PaketUjianItem) => {
    setEditId(p.id);
    setEditKode(p.kodePaket);
    setJudul(p.judul);
    setMapel(p.mapel);
    setTargetKelas(p.targetKelas);
    setToken(p.token);
    setDurasi(p.durasi);
    setWaktuMulai(p.waktuMulai || '');
    setWaktuSelesai(p.waktuSelesai || '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!judul.trim() || !token.trim()) {
      notify('Judul Naskah Ujian dan Token Ujian wajib diisi!', 'warning');
      return;
    }

    setSaving(true);
    try {
      const res = await api.savePaket(session, {
        id: editId || undefined,
        kodePaket: editKode || undefined,
        judul: judul.trim(),
        mapel: mapel.trim() || session.mapelGuru || 'Umum',
        targetKelas: targetKelas.trim() || 'Semua Kelas',
        token: token.trim().toUpperCase(),
        durasi: Number(durasi) || 60,
        waktuMulai,
        waktuSelesai,
        nipGuru: session.nipGuru,
        namaGuru: session.namaGuru,
      });

      if (res.status === 'OK' && res.daftarPaket) {
        onPaketUpdated(res.daftarPaket);
        resetForm();
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menyimpan paket ujian.', 'error');
      }
    } catch {
      notify('Koneksi terganggu saat menyimpan paket ujian.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: PaketUjianItem) => {
    const ok = await confirmAction(
      'Hapus Paket Ujian',
      `Hapus paket ujian "${p.judul}" beserta token "${p.token}"?`,
      { confirmLabel: 'Ya, Hapus', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.deletePaket(session, p.id);
      if (res.status === 'OK' && res.daftarPaket) {
        onPaketUpdated(res.daftarPaket);
        notify('Paket ujian berhasil dihapus.', 'success');
      } else {
        notify(res.message || 'Gagal menghapus paket.', 'error');
      }
    } catch {
      notify('Gagal menghapus paket ujian.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        {session.role === 'ADMIN' ? (
          <span>
            Anda login sebagai <strong className="text-slate-900">Admin (Full Akses)</strong>.
            Anda dapat melihat dan mengelola seluruh paket ujian, jadwal
            pelaksanaan, dan soal dari semua guru.
          </span>
        ) : (
          <span>
            Anda login sebagai{' '}
            <strong className="text-slate-900">{session.namaGuru}</strong>.
            Sistem hanya menampilkan paket ujian milik Anda sendiri agar
            terisolasi dari paket guru lain.
          </span>
        )}
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-slate-200 bg-white p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Judul Naskah Ujian
            </label>
            <input
              type="text"
              value={judul}
              onChange={(e) => setJudul(e.target.value)}
              placeholder="Contoh: SAS Komputer & Jaringan"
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
              Target Kelas / Jurusan
            </label>
            <input
              type="text"
              value={targetKelas}
              onChange={(e) => setTargetKelas(e.target.value)}
              placeholder="Contoh: X TKJ"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Token Ujian (Unik)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value.toUpperCase())}
                placeholder="Contoh: TKJX26"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm font-semibold text-slate-900 uppercase focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              <button
                type="button"
                onClick={() => setToken(generateRandomToken())}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Dices className="h-3.5 w-3.5" />
                <span>Acak</span>
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Durasi Pengerjaan (Menit)
            </label>
            <input
              type="number"
              min={5}
              value={durasi}
              onChange={(e) => setDurasi(Number(e.target.value) || 60)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Jadwal Mulai (Opsional)
            </label>
            <input
              type="datetime-local"
              value={waktuMulai}
              onChange={(e) => setWaktuMulai(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Jadwal Selesai (Opsional)
            </label>
            <input
              type="datetime-local"
              value={waktuSelesai}
              onChange={(e) => setWaktuSelesai(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            <span>
              {saving
                ? 'Menyimpan...'
                : editId
                ? 'Simpan Perubahan Paket & Jadwal'
                : 'Simpan Paket Ujian, Jadwal & Token'}
            </span>
          </button>

          {editId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal Edit
            </button>
          )}
        </div>
      </form>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-3.5 py-3">Token</th>
              <th className="px-3.5 py-3">Judul Naskah Ujian</th>
              <th className="px-3.5 py-3">Mapel</th>
              <th className="px-3.5 py-3">Target Kelas</th>
              <th className="px-3.5 py-3">Guru Pengampu</th>
              <th className="px-3.5 py-3">Jadwal Pelaksanaan</th>
              <th className="px-3.5 py-3">Soal</th>
              <th className="px-3.5 py-3">Durasi</th>
              <th className="px-3.5 py-3 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visiblePaket.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  Belum ada paket ujian yang Anda buat. Silakan buat paket
                  ujian baru di atas.
                </td>
              </tr>
            ) : (
              visiblePaket.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-3.5 py-2.5 font-mono text-xs font-bold tracking-wider text-blue-800">
                    {p.token}
                  </td>
                  <td className="px-3.5 py-2.5 font-semibold text-slate-900">
                    {p.judul}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600">{p.mapel}</td>
                  <td className="px-3.5 py-2.5 text-slate-600">
                    {p.targetKelas}
                  </td>
                  <td className="px-3.5 py-2.5 text-slate-600">{p.namaGuru}</td>
                  <td className="px-3.5 py-2.5 text-xs text-slate-600">
                    {p.jadwalLabel}
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-xs font-semibold tabular-nums text-emerald-700">
                    {p.jumlahSoal} Soal
                  </td>
                  <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-600">
                    {p.durasi} mnt
                  </td>
                  <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEdit(p)}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Hapus</span>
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
