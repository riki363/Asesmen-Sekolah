import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../api';
import {
  downloadSiswaTemplateXlsx,
  parsePastedTextToMatrix,
  parseSiswaMatrix,
  readFileToMatrix,
  type ParsedSiswaRow,
} from '../../bulkImport';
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
  const [inputMode, setInputMode] = useState<'single' | 'bulk'>('single');
  const [nisn, setNisn] = useState('');
  const [nama, setNama] = useState('');
  const [kelas, setKelas] = useState('');
  const [jurusan, setJurusan] = useState('');
  const [saving, setSaving] = useState(false);

  // Bulk import state
  const [pasteText, setPasteText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedSiswaRow[]>([]);
  const [overwriteExisting, setOverwriteExisting] = useState(true);
  const [importing, setImporting] = useState(false);

  // Table search
  const [searchTerm, setSearchTerm] = useState('');

  const validRows = useMemo(
    () => parsedRows.filter((r) => !r.error),
    [parsedRows]
  );
  const invalidCount = parsedRows.length - validRows.length;

  const globalIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    siswaList.forEach((s, i) => {
      map[s.id] = i;
    });
    return map;
  }, [siswaList]);

  const filteredSiswa = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return siswaList;
    return siswaList.filter(
      (s) =>
        s.nisn.toLowerCase().includes(q) ||
        s.nama.toLowerCase().includes(q) ||
        s.kelas.toLowerCase().includes(q) ||
        s.jurusan.toLowerCase().includes(q) ||
        (s.ruang || '').toLowerCase().includes(q)
    );
  }, [searchTerm, siswaList]);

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

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const matrix = await readFileToMatrix(file);
      const rows = parseSiswaMatrix(matrix);
      setParsedRows(rows);
      setPasteText('');
      if (rows.length === 0) {
        notify('Tidak ada baris data siswa yang terbaca dari file.', 'warning');
      } else {
        notify(
          `Terbaca ${rows.length} baris dari "${file.name}". Periksa pratinjau lalu klik Simpan.`,
          'info'
        );
      }
    } catch {
      notify('Gagal membaca file Excel / CSV. Pastikan format file valid.', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handlePasteChange = (val: string) => {
    setPasteText(val);
    if (!val.trim()) {
      setParsedRows([]);
      return;
    }
    const matrix = parsePastedTextToMatrix(val);
    setParsedRows(parseSiswaMatrix(matrix));
  };

  const handleCommitBulk = async () => {
    if (validRows.length === 0) {
      notify('Belum ada data siswa yang valid untuk disimpan.', 'warning');
      return;
    }
    setImporting(true);
    try {
      const res = await api.bulkImportSiswa(
        session,
        validRows.map((r) => ({
          nisn: r.nisn,
          nama: r.nama,
          kelas: r.kelas,
          jurusan: r.jurusan,
          ruang: r.ruang,
          noPesertaCustom: r.noPesertaCustom,
          akses: r.akses,
        })),
        overwriteExisting
      );
      if (res.status === 'OK' && res.daftarSiswa) {
        onUpdated(res.daftarSiswa, res.siswaLookup);
        setParsedRows([]);
        setPasteText('');
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal mengimpor data siswa.', 'error');
      }
    } catch {
      notify('Gagal menyimpan data siswa secara massal.', 'error');
    } finally {
      setImporting(false);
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
          Total terdaftar:{' '}
          <strong className="font-mono tabular-nums text-slate-900">
            {siswaList.length}
          </strong>{' '}
          peserta · Gunakan mode{' '}
          <strong className="text-slate-900">Import Massal</strong> untuk
          mengunggah Excel/CSV atau menempel daftar langsung dari Excel/Dapodik.
        </span>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Segarkan Data</span>
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setInputMode('single')}
              className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                inputMode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Input Satuan
            </button>
            <button
              type="button"
              onClick={() => setInputMode('bulk')}
              className={`whitespace-nowrap rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                inputMode === 'bulk'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Import Massal (Excel / CSV / Tempel)
            </button>
          </div>

          {inputMode === 'bulk' && (
            <button
              type="button"
              onClick={downloadSiswaTemplateXlsx}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh Template Excel (.xlsx)</span>
            </button>
          )}
        </div>

        {inputMode === 'single' ? (
          <form onSubmit={handleAdd}>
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
              className="mt-4 inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              <span>{saving ? 'Menyimpan...' : 'Tambah Peserta Ujian'}</span>
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="rounded-lg border border-dashed border-emerald-400 bg-emerald-50/40 p-4">
                <label className="mb-2 flex items-center gap-2 text-xs font-bold text-emerald-900">
                  <FileSpreadsheet className="h-4 w-4" />
                  <span>Cara 1: Unggah File Excel / CSV (.xlsx, .xls, .csv)</span>
                </label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  disabled={importing}
                  onChange={handleFileImport}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-700 file:px-3 file:py-1.5 file:font-semibold file:text-white"
                />
                <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
                  Urutan kolom: <code className="font-mono text-slate-900">NISN | Nama Lengkap | Kelas | Jurusan | Ruang (Opsional) | No Peserta (Opsional) | Akses</code>.
                  Jika kolom <strong>Ruang</strong> diisi di Excel, pembagian ruang ikut tersimpan otomatis.
                </p>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <label className="mb-2 flex items-center gap-2 text-xs font-bold text-slate-800">
                  <ClipboardPaste className="h-4 w-4 text-slate-600" />
                  <span>Cara 2: Salin &amp; Tempel Langsung dari Excel / Google Sheets</span>
                </label>
                <textarea
                  rows={4}
                  value={pasteText}
                  onChange={(e) => handlePasteChange(e.target.value)}
                  placeholder={
                    'Blok baris data di Excel / Google Sheets lalu Ctrl+C dan Ctrl+V di sini...\nContoh:\n26030\tBudi Santoso\tX\tTKJ\tRuang CBT 01\n26031\tSiti Aminah\tX\tOTO\tRuang CBT 01'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            {parsedRows.length > 0 && (
              <div className="space-y-3 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-slate-600 tabular-nums">
                    Pratinjau:{' '}
                    <strong className="text-slate-900">{parsedRows.length}</strong>{' '}
                    baris <span aria-hidden="true">·</span>{' '}
                    <strong className="text-emerald-700">{validRows.length}</strong>{' '}
                    siap impor
                    {invalidCount > 0 && (
                      <>
                        {' '}
                        <span aria-hidden="true">·</span>{' '}
                        <strong className="text-red-700">{invalidCount}</strong>{' '}
                        baris bermasalah (akan dilewati)
                      </>
                    )}
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={overwriteExisting}
                      onChange={(e) => setOverwriteExisting(e.target.checked)}
                      className="h-4 w-4 accent-blue-700"
                    />
                    <span>Perbarui data jika NISN sudah terdaftar</span>
                  </label>
                </div>

                <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600">
                      <tr className="border-b border-slate-200">
                        <th className="px-3 py-2">Baris</th>
                        <th className="px-3 py-2">NISN</th>
                        <th className="px-3 py-2">Nama Lengkap</th>
                        <th className="px-3 py-2">Kelas</th>
                        <th className="px-3 py-2">Jurusan</th>
                        <th className="px-3 py-2">Ruang</th>
                        <th className="px-3 py-2">Status Validasi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.slice(0, 100).map((r) => (
                        <tr
                          key={`${r.rowNumber}-${r.nisn}`}
                          className={r.error ? 'bg-red-50/60' : 'bg-white'}
                        >
                          <td className="px-3 py-1.5 font-mono tabular-nums text-slate-500">
                            {r.rowNumber}
                          </td>
                          <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                            {r.nisn || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-slate-900">
                            {r.nama || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-slate-700">
                            {r.kelas || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">{r.jurusan}</td>
                          <td className="px-3 py-1.5 text-slate-600">
                            {r.ruang || '-'}
                          </td>
                          <td className="px-3 py-1.5">
                            {r.error ? (
                              <span className="font-semibold text-red-700">
                                {r.error}
                              </span>
                            ) : (
                              <span className="font-semibold text-emerald-700">
                                Siap impor
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {parsedRows.length > 100 && (
                  <p className="text-xs text-slate-500">
                    Menampilkan 100 baris pertama di pratinjau. Seluruh{' '}
                    {validRows.length} baris valid akan disimpan.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={importing || validRows.length === 0}
                    onClick={() => void handleCommitBulk()}
                    className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Upload className="h-4 w-4" />
                    <span>
                      {importing
                        ? 'Menyimpan Massal...'
                        : `Simpan ${validRows.length} Siswa ke Firestore`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={() => {
                      setParsedRows([]);
                      setPasteText('');
                    }}
                    className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Bersihkan Pratinjau
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Table Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari NISN, nama, kelas, jurusan, atau ruang..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>
        <div className="text-xs text-slate-500 tabular-nums">
          Menampilkan <strong className="text-slate-800">{filteredSiswa.length}</strong>{' '}
          dari {siswaList.length} siswa
        </div>
      </div>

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
            {filteredSiswa.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  {siswaList.length === 0
                    ? 'Belum ada data siswa terdaftar.'
                    : 'Tidak ada data siswa yang sesuai dengan kata kunci pencarian.'}
                </td>
              </tr>
            ) : (
              filteredSiswa.map((s, idx) => {
                const gIdx =
                  globalIndexMap[s.id] !== undefined ? globalIndexMap[s.id] : idx;
                const noPes = formatNomorPesertaSiswa(s, gIdx, branding);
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

