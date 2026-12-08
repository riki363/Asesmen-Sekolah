import React, { useEffect, useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { formatNomorPesertaSiswa, triggerPrintDocument } from '../../utils';
import type { PaketUjianItem, SchoolBranding, SiswaItem } from '../../types';

interface TabDaftarHadirProps {
  branding: SchoolBranding;
  siswaList: SiswaItem[];
  paketList: PaketUjianItem[];
}

export function TabDaftarHadir({
  branding,
  siswaList,
  paketList,
}: TabDaftarHadirProps) {
  const unikRuang = useMemo(() => {
    const rSet = new Set<string>();
    for (const s of siswaList) {
      if (s.ruang) rSet.add(s.ruang);
    }
    return Array.from(rSet).sort((a, b) => a.localeCompare(b, 'id'));
  }, [siswaList]);

  const [pilihRuang, setPilihRuang] = useState<string>(
    unikRuang[0] || 'SEMUA'
  );
  const [pilihPaket, setPilihPaket] = useState('');
  const [tanggal, setTanggal] = useState('');
  const [sesi, setSesi] = useState('Sesi 1 (07.30 - 09.30 WIB)');

  useEffect(() => {
    if (
      pilihRuang !== 'SEMUA' &&
      pilihRuang !== 'BELUM' &&
      !unikRuang.includes(pilihRuang)
    ) {
      setPilihRuang(unikRuang[0] || 'SEMUA');
    }
  }, [pilihRuang, unikRuang]);

  const globalIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    siswaList.forEach((s, i) => {
      map[s.id] = i;
    });
    return map;
  }, [siswaList]);

  const filteredList = useMemo(() => {
    if (pilihRuang === 'BELUM') return siswaList.filter((s) => !s.ruang);
    if (pilihRuang !== 'SEMUA')
      return siswaList.filter((s) => s.ruang === pilihRuang);
    return siswaList;
  }, [pilihRuang, siswaList]);

  const labelRuangHeader =
    pilihRuang === 'BELUM'
      ? 'Peserta Belum Ditempatkan ke Ruang'
      : pilihRuang === 'SEMUA'
      ? 'Semua Ruang Ujian'
      : pilihRuang;

  const mapelTeks =
    pilihPaket || branding.judulUjian || 'Asesmen Sekolah';

  const unikJurusan = useMemo(() => {
    const set = new Set<string>();
    for (const s of filteredList) {
      set.add(`${s.kelas} ${s.jurusan}`);
    }
    return Array.from(set);
  }, [filteredList]);

  return (
    <div className="space-y-5">
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Pilih Ruang Ujian
            </label>
            <select
              value={pilihRuang}
              onChange={(e) => setPilihRuang(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {unikRuang.map((r) => (
                <option key={r} value={r}>
                  {r} ({siswaList.filter((s) => s.ruang === r).length} Peserta)
                </option>
              ))}
              <option value="BELUM">Peserta Belum Punya Ruang</option>
              <option value="SEMUA">
                Semua Peserta ({siswaList.length} Siswa)
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Mata Pelajaran / Paket Ujian
            </label>
            <select
              value={pilihPaket}
              onChange={(e) => setPilihPaket(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="">-- Sesuai Judul Portal Utama --</option>
              {paketList.map((p) => (
                <option key={p.id} value={`${p.mapel} — ${p.judul}`}>
                  {p.mapel} — {p.judul}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Hari / Tanggal Ujian
            </label>
            <input
              type="text"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              placeholder="Contoh: Senin, 07 Desember 2026"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Sesi / Pukul
            </label>
            <input
              type="text"
              value={sesi}
              onChange={(e) => setSesi(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => triggerPrintDocument('print-dh')}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak / Simpan PDF Daftar Hadir</span>
          </button>
        </div>
      </div>

      <div className="print-only-dh rounded-xl border border-slate-200 bg-white p-6">
        {filteredList.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Tidak ada peserta pada ruang ujian ini. Silakan atur pembagian ruang
            di tab Pembagian Ruang.
          </div>
        ) : (
          <div>
            <div className="flex items-center gap-4 border-b-4 border-double border-slate-900 pb-3">
              {branding.logoUrl && (
                <img
                  src={branding.logoUrl}
                  alt="Logo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-14 shrink-0 object-contain"
                />
              )}
              <div className="flex-1 text-center">
                <h3 className="text-base font-bold text-slate-900 uppercase">
                  {branding.namaInstansi || 'SISTEM ASESMEN SMA/SMK'}
                </h3>
                <p className="mt-0.5 text-xs font-bold text-blue-900 uppercase">
                  DAFTAR HADIR PESERTA ASESMEN BERBASIS KOMPUTER (CBT)
                </p>
              </div>
            </div>

            <table className="mt-4 w-full text-xs text-slate-800">
              <tbody>
                <tr>
                  <td className="w-32 py-0.5 font-semibold">Ruang Ujian</td>
                  <td className="w-2/5 py-0.5 font-bold">
                    : {labelRuangHeader}
                  </td>
                  <td className="w-32 py-0.5 font-semibold">Hari / Tanggal</td>
                  <td className="py-0.5">
                    : {tanggal.trim() || '...................................'}
                  </td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Kelas / Jurusan</td>
                  <td className="py-0.5">: {unikJurusan.join(', ')}</td>
                  <td className="py-0.5 font-semibold">Sesi / Waktu</td>
                  <td className="py-0.5">: {sesi.trim() || '-'}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-semibold">Mata Pelajaran</td>
                  <td className="py-0.5">: {mapelTeks}</td>
                  <td className="py-0.5 font-semibold">Jumlah Peserta</td>
                  <td className="py-0.5 font-mono tabular-nums">
                    : {filteredList.length} Orang
                  </td>
                </tr>
              </tbody>
            </table>

            <table className="mt-4 w-full border-collapse text-xs text-slate-900">
              <thead>
                <tr className="bg-slate-100 text-center font-bold">
                  <th className="w-10 border border-slate-900 px-2 py-2">No</th>
                  <th className="w-32 border border-slate-900 px-2 py-2">
                    Nomor Peserta
                  </th>
                  <th className="w-24 border border-slate-900 px-2 py-2">
                    NISN
                  </th>
                  <th className="border border-slate-900 px-2 py-2">
                    Nama Lengkap Peserta
                  </th>
                  <th className="w-28 border border-slate-900 px-2 py-2">
                    Kelas / Jurusan
                  </th>
                  <th
                    colSpan={2}
                    className="w-56 border border-slate-900 px-2 py-2"
                  >
                    Tanda Tangan Peserta
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredList.map((s, idx) => {
                  const gIdx =
                    globalIndexMap[s.id] !== undefined
                      ? globalIndexMap[s.id]
                      : idx;
                  const noPes = formatNomorPesertaSiswa(s, gIdx, branding);
                  const noUrut = idx + 1;
                  const isOdd = noUrut % 2 === 1;

                  return (
                    <tr key={s.id}>
                      <td className="border border-slate-900 px-2 py-2 text-center font-mono tabular-nums">
                        {noUrut}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 text-center font-mono font-bold">
                        {noPes}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 text-center font-mono tabular-nums">
                        {s.nisn}
                      </td>
                      <td className="border border-slate-900 px-2 py-2">
                        {s.nama}
                      </td>
                      <td className="border border-slate-900 px-2 py-2 text-center">
                        {s.kelas} - {s.jurusan}
                      </td>
                      <td className="w-28 border border-slate-900 px-2 py-2 text-left">
                        {isOdd ? `${noUrut}. ................` : ''}
                      </td>
                      <td className="w-28 border border-slate-900 px-2 py-2 text-left">
                        {!isOdd ? `${noUrut}. ................` : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            <div className="mt-6 flex flex-wrap justify-between gap-6 text-xs text-slate-900">
              <div className="space-y-1">
                <div className="font-semibold">Rekapitulasi Kehadiran:</div>
                <div>
                  Jumlah Peserta Seharusnya :{' '}
                  <strong className="font-mono">{filteredList.length}</strong>{' '}
                  orang
                </div>
                <div>
                  Jumlah Peserta Hadir : ............ orang
                </div>
                <div>
                  Jumlah Peserta Tidak Hadir : ............ orang
                </div>
              </div>

              <div className="min-w-52 text-center">
                <div>Pengawas Ruang Ujian,</div>
                <div className="mt-12 font-bold">
                  ( ________________________________ )
                </div>
                <div className="mt-0.5 text-[11px]">
                  NIP. ........................................
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
