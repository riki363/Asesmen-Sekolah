import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../../api';
import { compressImageFileToDataUrl } from '../../utils';
import type { PanelSession, SchoolBranding } from '../../types';
import { useFeedback } from '../FeedbackProvider';

interface TabBrandingProps {
  session: PanelSession;
  branding: SchoolBranding;
  onUpdated: (b: SchoolBranding) => void;
}

export function TabBranding({
  session,
  branding,
  onUpdated,
}: TabBrandingProps) {
  const { notify } = useFeedback();
  const [form, setForm] = useState<SchoolBranding>(branding);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(branding);
  }, [branding]);

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(
        file,
        150,
        'image/png',
        0.9
      );
      setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
    } catch {
      notify('Gagal memproses file logo.', 'error');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: SchoolBranding = {
        ...form,
        templateNoPeserta: form.templateNoPeserta.trim() || 'CBT-{NO}',
      };
      const res = await api.saveSettings(session, payload);
      if (res.status === 'OK' && res.branding) {
        onUpdated(res.branding);
        notify(res.message, 'success');
      } else {
        notify(res.message || 'Gagal menyimpan pengaturan.', 'error');
      }
    } catch {
      notify('Gagal menyimpan pengaturan sekolah.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Nama Sekolah / Instansi (Teks Header Utama)
          </label>
          <input
            type="text"
            value={form.namaInstansi}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, namaInstansi: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Subjudul Header
          </label>
          <input
            type="text"
            value={form.subjudulHeader}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, subjudulHeader: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Logo Sekolah (Unggah Gambar atau Tempel URL Logo)
          </label>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              type="file"
              accept="image/*"
              onChange={handleLogoFile}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:font-semibold file:text-slate-700"
            />
            <input
              type="text"
              value={form.logoUrl}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, logoUrl: e.target.value }))
              }
              placeholder="Atau tempel URL gambar logo (https://...)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Judul Portal Utama
          </label>
          <input
            type="text"
            value={form.judulUjian}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, judulUjian: e.target.value }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Template Nomor Peserta Ujian
          </label>
          <input
            type="text"
            value={form.templateNoPeserta}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                templateNoPeserta: e.target.value,
              }))
            }
            placeholder="Contoh: CBT-{NO} atau 02-2026-{NO}"
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Tag: <code className="font-mono">{'{NO}'}</code> (001),{' '}
            <code className="font-mono">{'{NO4}'}</code> (0001),{' '}
            <code className="font-mono">{'{KELAS}'}</code>,{' '}
            <code className="font-mono">{'{JURUSAN}'}</code>,{' '}
            <code className="font-mono">{'{NISN}'}</code>,{' '}
            <code className="font-mono">{'{RUANG}'}</code>
          </p>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Token Default
          </label>
          <input
            type="text"
            value={form.token}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                token: e.target.value.toUpperCase(),
              }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm text-slate-900 uppercase focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Durasi Default (Menit)
          </label>
          <input
            type="number"
            min={5}
            value={form.durasi}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                durasi: Number(e.target.value) || 60,
              }))
            }
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 font-mono text-sm tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
            <input
              type="checkbox"
              checked={form.tampilkanNilai}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  tampilkanNilai: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-blue-700"
            />
            <span>
              Tampilkan nilai akhir langsung kepada siswa setelah selesai ujian
            </span>
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
      >
        <Save className="h-4 w-4" />
        <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan Sekolah'}</span>
      </button>
    </form>
  );
}
