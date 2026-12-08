import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FileUp,
  Image as ImageIcon,
  Link2,
  Lock,
  Plus,
  RefreshCw,
  Scale,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api';
import { compressImageFileToDataUrl } from '../../utils';
import type {
  OpsiHuruf,
  PaketUjianItem,
  PanelSession,
  SoalAdminItem,
} from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabSoalImportProps {
  mode: 'soal' | 'import';
  session: PanelSession;
  paketList: PaketUjianItem[];
  onPaketUpdated: (list: PaketUjianItem[]) => void;
  onUpdateSessionIzinGambar: (izin: boolean) => void;
}

export function TabSoalImport({
  mode,
  session,
  paketList,
  onPaketUpdated,
  onUpdateSessionIzinGambar,
}: TabSoalImportProps) {
  const { notify, confirmAction } = useFeedback();

  const ownedPaket = useMemo(() => {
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

  const [selectedKode, setSelectedKode] = useState(
    ownedPaket[0]?.kodePaket || ''
  );
  const [soalList, setSoalList] = useState<SoalAdminItem[]>([]);
  const [loadingSoal, setLoadingSoal] = useState(false);

  // Form Input Soal
  const [pertanyaan, setPertanyaan] = useState('');
  const [gambarUrl, setGambarUrl] = useState('');
  const [opsiA, setOpsiA] = useState('');
  const [opsiB, setOpsiB] = useState('');
  const [opsiC, setOpsiC] = useState('');
  const [opsiD, setOpsiD] = useState('');
  const [opsiE, setOpsiE] = useState('');
  const [kunci, setKunci] = useState<OpsiHuruf>('A');
  const [bobot, setBobot] = useState(1);
  const [savingSoal, setSavingSoal] = useState(false);

  // Import state
  const [impJenis, setImpJenis] = useState<'DOCS' | 'SHEETS'>('DOCS');
  const [impUrl, setImpUrl] = useState('');
  const [importing, setImporting] = useState(false);

  // Inline edits & bulk bobot
  const [bobotMassal, setBobotMassal] = useState('');
  const [inlineDraft, setInlineDraft] = useState<
    Record<string, { kunci: OpsiHuruf; bobot: number }>
  >({});

  // Modal Image Editor
  const [modalSoal, setModalSoal] = useState<SoalAdminItem | null>(null);
  const [modalGambarUrl, setModalGambarUrl] = useState('');
  const [savingModalImg, setSavingModalImg] = useState(false);

  useEffect(() => {
    if (
      ownedPaket.length > 0 &&
      !ownedPaket.some((p) => p.kodePaket === selectedKode)
    ) {
      setSelectedKode(ownedPaket[0].kodePaket);
    } else if (ownedPaket.length === 0) {
      setSelectedKode('');
      setSoalList([]);
    }
  }, [ownedPaket, selectedKode]);

  const loadSoalPaket = useCallback(
    async (kode: string) => {
      if (!kode) {
        setSoalList([]);
        return;
      }
      setLoadingSoal(true);
      try {
        const res = await api.getSoalPaket(session, kode);
        if (res.status === 'OK') {
          const list = res.soal || [];
          setSoalList(list);
          const nextDraft: Record<string, { kunci: OpsiHuruf; bobot: number }> =
            {};
          for (const s of list) {
            nextDraft[s.id] = { kunci: s.kunci, bobot: s.bobot };
          }
          setInlineDraft(nextDraft);
          if (session.role === 'GURU' && typeof res.izinGambar === 'boolean') {
            onUpdateSessionIzinGambar(res.izinGambar);
          }
        }
      } catch {
        notify('Gagal memuat daftar soal.', 'error');
      } finally {
        setLoadingSoal(false);
      }
    },
    [notify, onUpdateSessionIzinGambar, session]
  );

  useEffect(() => {
    if (selectedKode) {
      void loadSoalPaket(selectedKode);
    }
  }, [loadSoalPaket, selectedKode]);

  const bolehGambar = session.role === 'ADMIN' || session.izinGambar;
  const totalBobot = soalList.reduce(
    (acc, item) => acc + (Number(item.bobot) || 1),
    0
  );

  const handleUploadGambarForm = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setGambarUrl(dataUrl);
    } catch {
      notify('Gagal memproses gambar.', 'error');
    }
  };

  const handleSaveSoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKode) {
      notify(
        'Anda belum memiliki Paket Ujian! Buat paket pada tab Paket Ujian & Jadwal terlebih dahulu.',
        'warning'
      );
      return;
    }
    if (!pertanyaan.trim() || !opsiA.trim() || !opsiB.trim()) {
      notify('Pertanyaan, Opsi A, dan Opsi B wajib diisi!', 'warning');
      return;
    }

    setSavingSoal(true);
    try {
      const res = await api.addSoal(session, {
        kodePaket: selectedKode,
        namaGuru: session.namaGuru,
        pertanyaan: pertanyaan.trim(),
        gambar: bolehGambar ? gambarUrl.trim() : '',
        opsiA: opsiA.trim(),
        opsiB: opsiB.trim(),
        opsiC: opsiC.trim(),
        opsiD: opsiD.trim(),
        opsiE: opsiE.trim(),
        kunci,
        bobot: Number(bobot) || 1,
      });
      if (res.status === 'OK') {
        setPertanyaan('');
        setGambarUrl('');
        setOpsiA('');
        setOpsiB('');
        setOpsiC('');
        setOpsiD('');
        setOpsiE('');
        if (res.soal) {
          setSoalList(res.soal);
          const nextDraft: Record<string, { kunci: OpsiHuruf; bobot: number }> =
            {};
          for (const s of res.soal) {
            nextDraft[s.id] = { kunci: s.kunci, bobot: s.bobot };
          }
          setInlineDraft(nextDraft);
        }
        if (res.daftarPaket) onPaketUpdated(res.daftarPaket);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menyimpan soal.', 'error');
      }
    } catch {
      notify('Gagal menyimpan soal.', 'error');
    } finally {
      setSavingSoal(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!selectedKode) {
      e.target.value = '';
      notify('Pilih atau buat Paket Ujian terlebih dahulu!', 'warning');
      return;
    }

    setImporting(true);
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const resultStr = String(ev.target?.result || '');
        const base64Data = resultStr.split(',')[1] || '';
        const res = await api.importSoalFile(
          session,
          file.name,
          base64Data,
          selectedKode
        );
        notify(res.message, res.status === 'OK' ? 'success' : 'error');
        if (res.status === 'OK') {
          if (res.soal) {
            setSoalList(res.soal);
            const nextDraft: Record<
              string,
              { kunci: OpsiHuruf; bobot: number }
            > = {};
            for (const s of res.soal) {
              nextDraft[s.id] = { kunci: s.kunci, bobot: s.bobot };
            }
            setInlineDraft(nextDraft);
          }
          if (res.daftarPaket) onPaketUpdated(res.daftarPaket);
        }
      } catch {
        notify('Gagal mengunggah dan memproses file.', 'error');
      } finally {
        setImporting(false);
        e.target.value = '';
      }
    };
    reader.readAsDataURL(file);
  };

  const handleImportUrl = async () => {
    if (!selectedKode) {
      notify('Pilih atau buat Paket Ujian terlebih dahulu!', 'warning');
      return;
    }
    if (!impUrl.trim()) {
      notify('Silakan tempel link URL Google Docs / Sheets terlebih dahulu!', 'warning');
      return;
    }

    setImporting(true);
    try {
      const res = await api.importSoalUrl(
        session,
        impJenis,
        impUrl.trim(),
        selectedKode
      );
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (res.status === 'OK') {
        setImpUrl('');
        if (res.soal) {
          setSoalList(res.soal);
          const nextDraft: Record<string, { kunci: OpsiHuruf; bobot: number }> =
            {};
          for (const s of res.soal) {
            nextDraft[s.id] = { kunci: s.kunci, bobot: s.bobot };
          }
          setInlineDraft(nextDraft);
        }
        if (res.daftarPaket) onPaketUpdated(res.daftarPaket);
      }
    } catch {
      notify('Gagal mengimpor dari URL.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleClearPaketSoal = async () => {
    if (!selectedKode) return;
    const ok = await confirmAction(
      'Kosongkan Soal Paket',
      'Hapus seluruh butir soal pada paket ujian yang dipilih ini?',
      { confirmLabel: 'Ya, Kosongkan', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.clearSoalPaket(session, selectedKode);
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (res.status === 'OK') {
        setSoalList([]);
        if (res.daftarPaket) onPaketUpdated(res.daftarPaket);
      }
    } catch {
      notify('Gagal mengosongkan soal.', 'error');
    }
  };

  const handleSaveKunciBobot = async (s: SoalAdminItem) => {
    const draft = inlineDraft[s.id] || { kunci: s.kunci, bobot: s.bobot };
    try {
      const res = await api.updateKunciBobotSoal(
        session,
        s.id,
        draft.kunci,
        draft.bobot,
        selectedKode
      );
      if (res.status === 'OK' && res.soal) {
        setSoalList(res.soal);
        notify('Kunci dan bobot soal diperbarui.', 'success');
      } else {
        notify(res.message || 'Gagal memperbarui soal.', 'error');
      }
    } catch {
      notify('Gagal memperbarui kunci/bobot.', 'error');
    }
  };

  const handleBobotMassal = async () => {
    const val = Number(bobotMassal);
    if (!val || val <= 0) {
      notify('Masukkan angka bobot lebih dari 0!', 'warning');
      return;
    }
    if (!selectedKode) return;
    const ok = await confirmAction(
      'Set Bobot Semua Soal',
      `Ubah bobot SEMUA soal pada paket ini menjadi ${val}?`
    );
    if (!ok) return;

    try {
      const res = await api.updateBobotMassal(session, selectedKode, val);
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (res.status === 'OK' && res.soal) {
        setBobotMassal('');
        setSoalList(res.soal);
        const nextDraft: Record<string, { kunci: OpsiHuruf; bobot: number }> =
          {};
        for (const s of res.soal) {
          nextDraft[s.id] = { kunci: s.kunci, bobot: s.bobot };
        }
        setInlineDraft(nextDraft);
      }
    } catch {
      notify('Gagal mengubah bobot massal.', 'error');
    }
  };

  const handleDeleteSoal = async (s: SoalAdminItem) => {
    const ok = await confirmAction(
      'Hapus Butir Soal',
      'Hapus butir soal ini dari naskah?',
      { confirmLabel: 'Ya, Hapus', danger: true }
    );
    if (!ok) return;

    try {
      const res = await api.deleteSoal(session, s.id, selectedKode);
      if (res.status === 'OK') {
        if (res.soal) setSoalList(res.soal);
        if (res.daftarPaket) onPaketUpdated(res.daftarPaket);
        notify('Butir soal dihapus.', 'success');
      }
    } catch {
      notify('Gagal menghapus butir soal.', 'error');
    }
  };

  const handleSaveModalGambar = async (hapus: boolean) => {
    if (!modalSoal) return;
    const finalImg = hapus ? '' : modalGambarUrl.trim();
    if (!hapus && !finalImg) {
      notify(
        'Silakan unggah file gambar atau tempel URL gambar terlebih dahulu!',
        'warning'
      );
      return;
    }
    setSavingModalImg(true);
    try {
      const res = await api.updateGambarSoal(
        session,
        modalSoal.id,
        finalImg,
        selectedKode
      );
      if (res.status === 'OK') {
        setModalSoal(null);
        if (res.soal) setSoalList(res.soal);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menyimpan gambar.', 'error');
      }
    } catch {
      notify('Gagal menyimpan gambar pada soal.', 'error');
    } finally {
      setSavingModalImg(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Packet Selector */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-slate-700">
            Paket Ujian Milik Anda
          </label>
          <span className="font-mono text-xs font-semibold tabular-nums text-emerald-700">
            Total: {soalList.length} Soal · Total Bobot: {totalBobot}
          </span>
        </div>

        <select
          value={selectedKode}
          onChange={(e) => setSelectedKode(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
        >
          {ownedPaket.length === 0 ? (
            <option value="">-- Belum Ada Paket Ujian Milik Anda --</option>
          ) : (
            ownedPaket.map((p) => (
              <option key={p.id} value={p.kodePaket}>
                [{p.token}] {p.judul} — {p.mapel}
                {session.role === 'ADMIN' ? ` [Guru: ${p.namaGuru}]` : ''} (
                {p.jumlahSoal} Soal)
              </option>
            ))
          )}
        </select>

        {ownedPaket.length === 0 && (
          <p className="mt-2 text-xs font-semibold text-red-700">
            Anda belum memiliki paket ujian. Silakan buka tab Paket Ujian &amp;
            Jadwal terlebih dahulu.
          </p>
        )}
      </div>

      {mode === 'soal' ? (
        <form
          onSubmit={handleSaveSoal}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5"
        >
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Pertanyaan
            </label>
            <textarea
              rows={3}
              value={pertanyaan}
              onChange={(e) => setPertanyaan(e.target.value)}
              placeholder="Tulis pertanyaan di sini..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          {bolehGambar ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3.5">
              <label className="mb-2 block text-xs font-semibold text-slate-700">
                Gambar Pendukung Soal (Opsional — Unggah File atau Tempel URL)
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadGambarForm}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:font-semibold"
                />
                <input
                  type="text"
                  value={gambarUrl}
                  onChange={(e) => setGambarUrl(e.target.value)}
                  placeholder="Atau tempel link URL gambar (https://...)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>
              {gambarUrl && (
                <div className="mt-3 flex items-start gap-3">
                  <img
                    src={gambarUrl}
                    alt="Pratinjau Gambar Soal"
                    referrerPolicy="no-referrer"
                    className="max-h-36 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <button
                    type="button"
                    onClick={() => setGambarUrl('')}
                    className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    Hapus Gambar
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                Fitur menyisipkan gambar dinonaktifkan untuk akun Anda. Hubungi
                Admin untuk mengaktifkan Izin Sisip Gambar pada Data Guru.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                ['A', opsiA, setOpsiA],
                ['B', opsiB, setOpsiB],
                ['C', opsiC, setOpsiC],
                ['D', opsiD, setOpsiD],
                ['E', opsiE, setOpsiE],
              ] as const
            ).map(([letter, val, setter]) => (
              <div key={letter} className={letter === 'E' ? 'sm:col-span-2' : ''}>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Opsi {letter}
                </label>
                <input
                  type="text"
                  value={val}
                  onChange={(e) => setter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Kunci Jawaban
              </label>
              <select
                value={kunci}
                onChange={(e) => setKunci(e.target.value as OpsiHuruf)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
              >
                {(['A', 'B', 'C', 'D', 'E'] as OpsiHuruf[]).map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Bobot Nilai
              </label>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={bobot}
                onChange={(e) => setBobot(Number(e.target.value) || 1)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSoal || !selectedKode}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            <span>
              {savingSoal ? 'Menyimpan Soal...' : 'Simpan Soal ke Paket Ujian'}
            </span>
          </button>
        </form>
      ) : (
        <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
          <div className="rounded-lg border border-dashed border-emerald-400 bg-emerald-50/50 p-4">
            <label className="mb-2 flex items-center gap-2 text-sm font-bold text-emerald-900">
              <FileUp className="h-4 w-4" />
              <span>
                Unggah File Langsung dari Komputer (.docx / .xlsx / .csv)
              </span>
            </label>
            <input
              type="file"
              accept=".docx,.xlsx,.xls,.csv"
              disabled={!selectedKode || importing}
              onChange={handleFileUpload}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-emerald-700 file:px-3 py-1.5 file:font-semibold file:text-white"
            />
            <div className="mt-2.5 space-y-1 text-xs text-emerald-800">
              <p>
                <strong>Microsoft Word (.docx):</strong> Tulis nomor soal (
                <code className="font-mono">1. ...</code>), opsi{' '}
                <code className="font-mono">A.</code> s/d{' '}
                <code className="font-mono">E.</code>, dan baris{' '}
                <code className="font-mono">Jawaban: B</code> atau{' '}
                <code className="font-mono">Kunci: B</code>.
              </p>
              <p>
                <strong>Format CSV / Excel (.xlsx):</strong> Kolom A–H
                berurutan:{' '}
                <code className="font-mono">
                  Pertanyaan | Opsi A | Opsi B | Opsi C | Opsi D | Opsi E |
                  Kunci | Bobot
                </code>
                .
              </p>
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <label className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-700">
              <Link2 className="h-4 w-4 text-slate-500" />
              <span>
                Atau Import Melalui Link URL Publik (Google Docs / Google
                Sheets)
              </span>
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                value={impJenis}
                onChange={(e) =>
                  setImpJenis(e.target.value as 'DOCS' | 'SHEETS')
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="DOCS">Link Google Docs</option>
                <option value="SHEETS">Link Google Sheets</option>
              </select>
              <input
                type="text"
                value={impUrl}
                onChange={(e) => setImpUrl(e.target.value)}
                placeholder="Tempel link URL Google Docs/Sheets di sini..."
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 sm:col-span-2"
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                disabled={importing || !selectedKode}
                onClick={() => void handleImportUrl()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Link2 className="h-4 w-4" />
                <span>
                  {importing ? 'Memproses Import...' : 'Import dari Link URL'}
                </span>
              </button>
              <button
                type="button"
                disabled={!selectedKode}
                onClick={() => void handleClearPaketSoal()}
                className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
                <span>Kosongkan Soal Paket Ini</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Naskah Soal Tersimpan */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900">
            Naskah Soal Tersimpan (Sisipkan Gambar, Ubah Kunci &amp; Bobot)
          </h3>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="number"
              min={0.5}
              step={0.5}
              value={bobotMassal}
              onChange={(e) => setBobotMassal(e.target.value)}
              placeholder="Bobot semua"
              className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
            />
            <button
              type="button"
              onClick={() => void handleBobotMassal()}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Set Bobot Semua</span>
            </button>
            <button
              type="button"
              onClick={() => void loadSoalPaket(selectedKode)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="w-12 px-3 py-2.5">No</th>
                <th className="px-3 py-2.5">
                  Butir Pertanyaan, Gambar &amp; Pilihan Jawaban
                </th>
                <th className="w-20 px-3 py-2.5">Kunci</th>
                <th className="w-20 px-3 py-2.5">Bobot</th>
                <th className="w-48 px-3 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingSoal ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Memuat naskah soal...
                  </td>
                </tr>
              ) : soalList.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    Belum ada naskah soal pada paket ujian ini.
                  </td>
                </tr>
              ) : (
                soalList.map((s, idx) => {
                  const draft = inlineDraft[s.id] || {
                    kunci: s.kunci,
                    bobot: s.bobot,
                  };
                  return (
                    <tr key={s.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-3 py-3 font-mono text-xs font-bold tabular-nums text-slate-700">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900">
                          {s.pertanyaan}
                        </div>
                        {s.gambar && (
                          <div className="my-2">
                            <img
                              src={s.gambar}
                              alt={`Gambar Soal ${idx + 1}`}
                              referrerPolicy="no-referrer"
                              className="max-h-28 rounded-md border border-slate-200 bg-white p-0.5"
                            />
                          </div>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                          {s.opsiA && (
                            <span>
                              <strong>A.</strong> {s.opsiA}
                            </span>
                          )}
                          {s.opsiB && (
                            <span>
                              <strong>B.</strong> {s.opsiB}
                            </span>
                          )}
                          {s.opsiC && (
                            <span>
                              <strong>C.</strong> {s.opsiC}
                            </span>
                          )}
                          {s.opsiD && (
                            <span>
                              <strong>D.</strong> {s.opsiD}
                            </span>
                          )}
                          {s.opsiE && (
                            <span>
                              <strong>E.</strong> {s.opsiE}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <select
                          value={draft.kunci}
                          onChange={(e) =>
                            setInlineDraft((prev) => ({
                              ...prev,
                              [s.id]: {
                                ...draft,
                                kunci: e.target.value as OpsiHuruf,
                              },
                            }))
                          }
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold"
                        >
                          {(['A', 'B', 'C', 'D', 'E'] as OpsiHuruf[]).map(
                            (h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            )
                          )}
                        </select>
                      </td>
                      <td className="px-3 py-3">
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={draft.bobot}
                          onChange={(e) =>
                            setInlineDraft((prev) => ({
                              ...prev,
                              [s.id]: {
                                ...draft,
                                bobot: Number(e.target.value) || 1,
                              },
                            }))
                          }
                          className="w-16 rounded-md border border-slate-300 bg-white px-2 py-1 font-mono text-xs font-bold tabular-nums"
                        />
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {bolehGambar && (
                            <button
                              type="button"
                              onClick={() => {
                                setModalSoal(s);
                                setModalGambarUrl(s.gambar || '');
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                            >
                              <ImageIcon className="h-3 w-3" />
                              <span>{s.gambar ? 'Ganti' : 'Gambar'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleSaveKunciBobot(s)}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                          >
                            Simpan
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSoal(s)}
                            className="rounded-md border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                          >
                            Hapus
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

      {/* Modal Sisip / Ganti Gambar */}
      {modalSoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Sisipkan / Ubah Gambar Soal
              </h3>
              <button
                type="button"
                onClick={() => setModalSoal(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Unggah File Gambar dari Perangkat
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const d = await compressImageFileToDataUrl(f);
                      setModalGambarUrl(d);
                    } catch {
                      notify('Gagal membaca file gambar.', 'error');
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Atau Tempel Link URL Gambar
                </label>
                <input
                  type="text"
                  value={modalGambarUrl}
                  onChange={(e) => setModalGambarUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                />
              </div>

              {modalGambarUrl && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-center">
                  <img
                    src={modalGambarUrl}
                    alt="Pratinjau"
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-44 rounded-md"
                  />
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              {modalSoal.gambar && (
                <button
                  type="button"
                  disabled={savingModalImg}
                  onClick={() => void handleSaveModalGambar(true)}
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                >
                  Hapus Gambar
                </button>
              )}
              <button
                type="button"
                onClick={() => setModalSoal(null)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingModalImg}
                onClick={() => void handleSaveModalGambar(false)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {savingModalImg ? 'Menyimpan...' : 'Simpan Gambar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
