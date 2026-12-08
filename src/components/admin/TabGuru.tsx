import React, { useMemo, useState } from 'react';
import {
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../api';
import {
  downloadGuruExportXlsx,
  downloadGuruTemplateXlsx,
  parseGuruMatrix,
  parsePastedTextToMatrix,
  readFileToMatrix,
  type ParsedGuruRow,
} from '../../bulkImport';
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
  const [inputMode, setInputMode] = useState<'single' | 'bulk'>('single');
  const [nip, setNip] = useState('');
  const [nama, setNama] = useState('');
  const [mapel, setMapel] = useState('');
  const [pin, setPin] = useState('');
  const [izinGambar, setIzinGambar] = useState(false);
  const [saving, setSaving] = useState(false);

  // Bulk import state
  const [pasteText, setPasteText] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedGuruRow[]>([]);
  const [importing, setImporting] = useState(false);

  const validRows = useMemo(
    () => parsedRows.filter((r) => !r.error),
    [parsedRows]
  );
  const invalidCount = parsedRows.length - validRows.length;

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

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const matrix = await readFileToMatrix(file);
      const rows = parseGuruMatrix(matrix);
      setParsedRows(rows);
      setPasteText('');
      if (rows.length === 0) {
        notify('Tidak ada baris data guru yang terbaca dari file.', 'warning');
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
    setParsedRows(parseGuruMatrix(matrix));
  };

  const handleCommitBulk = async () => {
    if (validRows.length === 0) {
      notify('Belum ada data guru yang valid untuk disimpan.', 'warning');
      return;
    }
    setImporting(true);
    try {
      const res = await api.bulkImportGuru(
        session,
        validRows.map((r) => ({
          nip: r.nip,
          nama: r.nama,
          mapel: r.mapel,
          pin: r.pin,
          izinGambar: r.izinGambar,
        }))
      );
      if (res.status === 'OK' && res.daftarGuru) {
        onUpdated(res.daftarGuru, izinGambarUmum, res.guruPublicList);
        setParsedRows([]);
        setPasteText('');
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal mengimpor data guru.', 'error');
      }
    } catch {
      notify('Gagal mengimpor data guru secara massal.', 'error');
    } finally {
      setImporting(false);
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
        <span>
          Total:{' '}
          <strong className="font-mono tabular-nums text-slate-900">
            {guruList.length}
          </strong>{' '}
          akun guru individual · Gunakan mode{' '}
          <strong className="text-slate-900">Import Massal</strong> untuk
          memasukkan seluruh data guru sekaligus via Excel, CSV, atau tempel tabel.
        </span>
        <button
          type="button"
          onClick={() => downloadGuruExportXlsx(guruList, pinGuruUmum)}
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Unduh Daftar &amp; PIN Guru (.xlsx)</span>
        </button>
      </div>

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
              onClick={downloadGuruTemplateXlsx}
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
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                <span>{saving ? 'Menyimpan...' : 'Tambah Data Guru'}</span>
              </button>
            </div>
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
                  Urutan kolom:{' '}
                  <code className="font-mono text-slate-900">
                    NIP / Kode | Nama Lengkap &amp; Gelar | Mata Pelajaran | PIN Login | Izin Gambar (YA/TIDAK)
                  </code>
                  . Jika kolom <strong>PIN Login</strong> dikosongkan, sistem otomatis membuat PIN 6 digit.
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
                    'Blok baris data guru di Excel / Google Sheets lalu Ctrl+C dan Ctrl+V di sini...\nContoh:\n198501012010012001\tDiah Indrawati, S.T.\tProduktif TKJ\t456789\tYA\n198804122014021003\tAhmad Fauzi, S.Pd.\tTeknik Otomotif\t\tTIDAK'
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>
            </div>

            {parsedRows.length > 0 && (
              <div className="space-y-3 border-t border-slate-200 pt-4">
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

                <div className="max-h-64 overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600">
                      <tr className="border-b border-slate-200">
                        <th className="px-3 py-2">Baris</th>
                        <th className="px-3 py-2">NIP / Kode</th>
                        <th className="px-3 py-2">Nama Guru</th>
                        <th className="px-3 py-2">Mata Pelajaran</th>
                        <th className="px-3 py-2">PIN Login</th>
                        <th className="px-3 py-2">Izin Gambar</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsedRows.slice(0, 100).map((r) => (
                        <tr
                          key={`${r.rowNumber}-${r.nama}`}
                          className={r.error ? 'bg-red-50/60' : 'bg-white'}
                        >
                          <td className="px-3 py-1.5 font-mono tabular-nums text-slate-500">
                            {r.rowNumber}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-slate-700">
                            {r.nip || '-'}
                          </td>
                          <td className="px-3 py-1.5 font-medium text-slate-900">
                            {r.nama || '-'}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">
                            {r.mapel || '-'}
                          </td>
                          <td className="px-3 py-1.5 font-mono font-semibold text-slate-900">
                            {r.pin}{' '}
                            {r.pinAuto && (
                              <span className="font-sans font-normal text-slate-400">
                                (Otomatis)
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-slate-700">
                            {r.izinGambar ? 'YA' : 'TIDAK'}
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
                        : `Simpan ${validRows.length} Guru ke Firestore`}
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

