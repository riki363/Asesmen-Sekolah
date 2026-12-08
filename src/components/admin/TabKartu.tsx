import React, { useEffect, useMemo, useState } from 'react';
import { GraduationCap, Printer, Save } from 'lucide-react';
import { api } from '../../api';
import { formatNomorPesertaSiswa, triggerPrintDocument } from '../../utils';
import type { PanelSession, SchoolBranding, SiswaItem } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabKartuProps {
  session: PanelSession;
  branding: SchoolBranding;
  siswaList: SiswaItem[];
  onTemplateUpdated: (tpl: string) => void;
}

export function TabKartu({
  session,
  branding,
  siswaList,
  onTemplateUpdated,
}: TabKartuProps) {
  const { notify } = useFeedback();
  const [templateNopes, setTemplateNopes] = useState(
    branding.templateNoPeserta || 'CBT-{NO}'
  );
  const [filterVal, setFilterVal] = useState('SEMUA');
  const [ruangDefault, setRuangDefault] = useState('Ruang CBT 01');
  const [savingTpl, setSavingTpl] = useState(false);

  useEffect(() => {
    setTemplateNopes(branding.templateNoPeserta || 'CBT-{NO}');
  }, [branding.templateNoPeserta]);

  const { unikRuang, unikKelas } = useMemo(() => {
    const rSet = new Set<string>();
    const kSet = new Set<string>();
    for (const s of siswaList) {
      if (s.ruang) rSet.add(s.ruang);
      kSet.add(`${s.kelas} - ${s.jurusan}`);
    }
    return {
      unikRuang: Array.from(rSet).sort((a, b) => a.localeCompare(b, 'id')),
      unikKelas: Array.from(kSet).sort((a, b) => a.localeCompare(b, 'id')),
    };
  }, [siswaList]);

  const globalIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    siswaList.forEach((s, i) => {
      map[s.id] = i;
    });
    return map;
  }, [siswaList]);

  const filteredList = useMemo(() => {
    if (filterVal.startsWith('RUANG::')) {
      const target = filterVal.replace('RUANG::', '');
      return siswaList.filter((s) => s.ruang === target);
    }
    if (filterVal.startsWith('KELAS::')) {
      const target = filterVal.replace('KELAS::', '');
      return siswaList.filter((s) => `${s.kelas} - ${s.jurusan}` === target);
    }
    return siswaList;
  }, [filterVal, siswaList]);

  const handleSaveTemplate = async () => {
    const tpl = templateNopes.trim() || 'CBT-{NO}';
    setSavingTpl(true);
    try {
      const res = await api.saveTemplateNoPeserta(session, tpl);
      if (res.status === 'OK') {
        onTemplateUpdated(res.templateNoPeserta || tpl);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menyimpan template.', 'error');
      }
    } catch {
      notify('Gagal menyimpan template nomor peserta.', 'error');
    } finally {
      setSavingTpl(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="no-print rounded-xl border border-slate-200 bg-white p-5">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Template Nomor Peserta (Dapat Diubah Kapan Saja)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={templateNopes}
                onChange={(e) => setTemplateNopes(e.target.value)}
                placeholder="Contoh: CBT-{NO} atau 02-26-{KELAS}-{NO}"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
              <button
                type="button"
                disabled={savingTpl}
                onClick={() => void handleSaveTemplate()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingTpl ? 'Menyimpan...' : 'Simpan Template'}</span>
              </button>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Variabel: <code className="font-mono">{'{NO}'}</code> (001),{' '}
              <code className="font-mono">{'{NO4}'}</code> (0001),{' '}
              <code className="font-mono">{'{KELAS}'}</code>,{' '}
              <code className="font-mono">{'{JURUSAN}'}</code>,{' '}
              <code className="font-mono">{'{NISN}'}</code>,{' '}
              <code className="font-mono">{'{RUANG}'}</code>
            </p>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Filter Ruang / Kelas
            </label>
            <select
              value={filterVal}
              onChange={(e) => setFilterVal(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              <option value="SEMUA">
                Semua Peserta ({siswaList.length} Siswa)
              </option>
              {unikRuang.length > 0 && (
                <optgroup label="Berdasarkan Ruang Ujian">
                  {unikRuang.map((r) => (
                    <option key={r} value={`RUANG::${r}`}>
                      {r} ({siswaList.filter((s) => s.ruang === r).length} Siswa)
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label="Berdasarkan Kelas & Jurusan">
                {unikKelas.map((k) => (
                  <option key={k} value={`KELAS::${k}`}>
                    {k} (
                    {
                      siswaList.filter(
                        (s) => `${s.kelas} - ${s.jurusan}` === k
                      ).length
                    }{' '}
                    Siswa)
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Ruang Default (Jika Belum Dibagi)
            </label>
            <input
              type="text"
              value={ruangDefault}
              onChange={(e) => setRuangDefault(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => triggerPrintDocument('print-kartu')}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak / Simpan PDF Kartu Ujian</span>
          </button>
        </div>
      </div>

      {filteredList.length === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Belum ada data peserta ujian untuk dicetak.
        </div>
      ) : (
        <div className="print-only-kartu grid grid-cols-1 gap-4 md:grid-cols-2">
          {filteredList.map((s, idx) => {
            const gIdx =
              globalIndexMap[s.id] !== undefined ? globalIndexMap[s.id] : idx;
            const noPeserta = formatNomorPesertaSiswa(
              s,
              gIdx,
              branding,
              templateNopes
            );
            const ruangTampil = s.ruang || ruangDefault || 'Ruang CBT';

            return (
              <div
                key={s.id}
                className="kartu-ujian-item rounded-lg border-2 border-slate-800 bg-white p-4"
              >
                <div className="flex items-center gap-3 border-b-2 border-slate-800 pb-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-300 bg-slate-50 text-slate-800">
                    {branding.logoUrl ? (
                      <img
                        src={branding.logoUrl}
                        alt="Logo"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-contain p-0.5"
                      />
                    ) : (
                      <GraduationCap className="h-5 w-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-xs font-bold tracking-wide text-slate-900 uppercase">
                      KARTU PESERTA ASESMEN (CBT)
                    </h4>
                    <p className="truncate text-[11px] font-semibold text-slate-600 uppercase">
                      {branding.namaInstansi || 'SEKOLAH MENENGAH KEJURUAN'}
                    </p>
                  </div>
                </div>

                <table className="mt-3 w-full text-xs text-slate-800">
                  <tbody>
                    <tr>
                      <td className="w-28 py-0.5 text-slate-600">
                        No. Peserta
                      </td>
                      <td className="py-0.5 font-mono font-bold text-slate-900">
                        : {noPeserta}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 text-slate-600">NISN</td>
                      <td className="py-0.5 font-mono font-semibold text-slate-900">
                        : {s.nisn}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 text-slate-600">Nama Peserta</td>
                      <td className="py-0.5 font-semibold text-slate-900">
                        : {s.nama}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 text-slate-600">Kelas / Jurusan</td>
                      <td className="py-0.5">
                        : {s.kelas} / {s.jurusan}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-0.5 text-slate-600">Ruang Ujian</td>
                      <td className="py-0.5 font-semibold text-slate-900">
                        : {ruangTampil}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="mt-3 flex items-end justify-between border-t border-dashed border-slate-300 pt-2.5 text-[11px] text-slate-500">
                  <span className="italic">*Token dibagikan oleh Pengawas</span>
                  <div className="text-center text-slate-700">
                    <div>Panitia Ujian,</div>
                    <div className="mt-5 font-semibold">
                      ( ________________ )
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
