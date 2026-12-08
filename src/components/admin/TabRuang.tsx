import React, { useMemo, useState } from 'react';
import { CheckSquare, RotateCcw, Save, Trash2 } from 'lucide-react';
import { api } from '../../api';
import { formatNomorPesertaSiswa } from '../../utils';
import type { PanelSession, SchoolBranding, SiswaItem } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabRuangProps {
  session: PanelSession;
  branding: SchoolBranding;
  siswaList: SiswaItem[];
  onUpdated: (list: SiswaItem[], lookup?: Record<string, SiswaItem>) => void;
}

export function TabRuang({
  session,
  branding,
  siswaList,
  onUpdated,
}: TabRuangProps) {
  const { notify, confirmAction } = useFeedback();
  const [filterKelas, setFilterKelas] = useState('SEMUA');
  const [filterJurusan, setFilterJurusan] = useState('SEMUA');
  const [filterStatus, setFilterStatus] = useState<'SEMUA' | 'BELUM' | 'SUDAH'>(
    'SEMUA'
  );
  const [namaRuang, setNamaRuang] = useState('');
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

  const { unikKelas, unikJurusan, unikRuang } = useMemo(() => {
    const kSet = new Set<string>();
    const jSet = new Set<string>();
    const rSet = new Set<string>();
    for (const s of siswaList) {
      if (s.kelas) kSet.add(s.kelas);
      if (s.jurusan) jSet.add(s.jurusan);
      if (s.ruang) rSet.add(s.ruang);
    }
    return {
      unikKelas: Array.from(kSet).sort((a, b) => a.localeCompare(b, 'id')),
      unikJurusan: Array.from(jSet).sort((a, b) => a.localeCompare(b, 'id')),
      unikRuang: Array.from(rSet).sort((a, b) => a.localeCompare(b, 'id')),
    };
  }, [siswaList]);

  const globalIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    siswaList.forEach((s, i) => {
      map[s.id] = i;
    });
    return map;
  }, [siswaList]);

  const visibleSiswa = useMemo(() => {
    return siswaList.filter((s) => {
      if (filterKelas !== 'SEMUA' && s.kelas !== filterKelas) return false;
      if (filterJurusan !== 'SEMUA' && s.jurusan !== filterJurusan) return false;
      if (filterStatus === 'BELUM' && s.ruang) return false;
      if (filterStatus === 'SUDAH' && !s.ruang) return false;
      return true;
    });
  }, [filterJurusan, filterKelas, filterStatus, siswaList]);

  const selectedCount = Object.keys(selectedIds).length;
  const allVisibleSelected =
    visibleSiswa.length > 0 && visibleSiswa.every((s) => !!selectedIds[s.id]);

  const toggleOne = (id: string, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      if (checked) next[id] = true;
      else delete next[id];
      return next;
    });
  };

  const selectAllVisible = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = { ...prev };
      for (const s of visibleSiswa) {
        if (checked) next[s.id] = true;
        else delete next[s.id];
      }
      return next;
    });
  };

  const handleSaveRuang = async (kosongkan: boolean) => {
    const ids = Object.keys(selectedIds);
    if (ids.length === 0) {
      notify('Centang minimal 1 siswa terlebih dahulu!', 'warning');
      return;
    }
    const tujuan = kosongkan ? '' : namaRuang.trim();
    if (!kosongkan && !tujuan) {
      notify(
        'Ketik atau pilih Nama Ruang Tujuan terlebih dahulu (contoh: Ruang CBT 01)!',
        'warning'
      );
      return;
    }

    if (kosongkan) {
      const ok = await confirmAction(
        'Kosongkan Ruang Terpilih',
        `Hapus penempatan ruang untuk ${ids.length} siswa terpilih?`,
        { confirmLabel: 'Ya, Kosongkan', danger: true }
      );
      if (!ok) return;
    }

    setSaving(true);
    try {
      const res = await api.savePembagianRuang(session, tujuan, ids);
      if (res.status === 'OK' && res.daftarSiswa) {
        setSelectedIds({});
        onUpdated(res.daftarSiswa, res.siswaLookup);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menyimpan pembagian ruang.', 'error');
      }
    } catch {
      notify('Gagal menghubungi server.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        Pilih siswa berdasarkan <strong className="text-slate-900">Tingkat Kelas</strong> dan{' '}
        <strong className="text-slate-900">Jurusan</strong>, lalu masukkan ke{' '}
        <strong className="text-slate-900">Ruang Ujian</strong>. Centang lintas jurusan tetap tersimpan saat filter diganti.
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              1. Filter Tingkat Kelas
            </label>
            <select
              value={filterKelas}
              onChange={(e) => setFilterKelas(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="SEMUA">Semua Tingkat Kelas</option>
              {unikKelas.map((k) => (
                <option key={k} value={k}>
                  Kelas {k}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              2. Filter Jurusan (Lintas Jurusan)
            </label>
            <select
              value={filterJurusan}
              onChange={(e) => setFilterJurusan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="SEMUA">Semua Jurusan</option>
              {unikJurusan.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              3. Filter Status Ruang
            </label>
            <select
              value={filterStatus}
              onChange={(e) =>
                setFilterStatus(e.target.value as 'SEMUA' | 'BELUM' | 'SUDAH')
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="SEMUA">Tampilkan Semua Siswa</option>
              <option value="BELUM">Belum Punya Ruang Ujian</option>
              <option value="SUDAH">Sudah Punya Ruang Ujian</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              4. Nama Ruang Tujuan
            </label>
            <input
              type="text"
              list="datalist-ruang-ada"
              value={namaRuang}
              onChange={(e) => setNamaRuang(e.target.value)}
              placeholder="Contoh: Ruang CBT 01"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
            <datalist id="datalist-ruang-ada">
              {unikRuang.map((r) => (
                <option key={r} value={r} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
          <div className="text-xs font-semibold text-slate-700 tabular-nums">
            <span className="text-blue-700">{selectedCount} Siswa Dicentang</span>{' '}
            <span className="text-slate-400">·</span>{' '}
            <span className="font-normal text-slate-500">
              Menampilkan {visibleSiswa.length} peserta
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => selectAllVisible(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Centang Semua Tampil</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds({})}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Centang</span>
            </button>
            <button
              type="button"
              disabled={saving || selectedCount === 0}
              onClick={() => void handleSaveRuang(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Kosongkan Ruang</span>
            </button>
            <button
              type="button"
              disabled={saving || selectedCount === 0}
              onClick={() => void handleSaveRuang(false)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan ke Ruang Tujuan'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="w-11 px-3.5 py-3 text-center">
                <input
                  type="checkbox"
                  checked={allVisibleSelected}
                  onChange={(e) => selectAllVisible(e.target.checked)}
                  className="h-4 w-4 accent-blue-700"
                />
              </th>
              <th className="px-3.5 py-3">No</th>
              <th className="px-3.5 py-3">No. Peserta</th>
              <th className="px-3.5 py-3">NISN</th>
              <th className="px-3.5 py-3">Nama Lengkap</th>
              <th className="px-3.5 py-3">Kelas</th>
              <th className="px-3.5 py-3">Jurusan</th>
              <th className="px-3.5 py-3">Ruang Ujian Saat Ini</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleSiswa.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                  Tidak ada siswa yang sesuai dengan filter kelas/jurusan.
                </td>
              </tr>
            ) : (
              visibleSiswa.map((s, idx) => {
                const checked = !!selectedIds[s.id];
                const gIdx =
                  globalIndexMap[s.id] !== undefined ? globalIndexMap[s.id] : idx;
                const noPes = formatNomorPesertaSiswa(s, gIdx, branding);
                return (
                  <tr
                    key={s.id}
                    className={
                      checked ? 'bg-blue-50/60' : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="px-3.5 py-2.5 text-center">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => toggleOne(s.id, e.target.checked)}
                        className="h-4 w-4 cursor-pointer accent-blue-700"
                      />
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs tabular-nums text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs text-slate-700">
                      {noPes}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {s.nisn}
                    </td>
                    <td className="px-3.5 py-2.5 font-medium text-slate-900">
                      {s.nama}
                    </td>
                    <td className="px-3.5 py-2.5 font-semibold text-slate-800">
                      {s.kelas}
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-600">
                      {s.jurusan}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-700">
                      {s.ruang || (
                        <span className="font-normal text-slate-400 italic">
                          Belum dibagi
                        </span>
                      )}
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
