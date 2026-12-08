import React from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';

interface FinishScreenProps {
  nilai: number;
  tampilkanNilai: boolean;
  onBackToLogin: () => void;
}

export function FinishScreen({
  nilai,
  tampilkanNilai,
  onBackToLogin,
}: FinishScreenProps) {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-2xl font-bold text-slate-900">
          Asesmen Selesai
        </h2>

        {tampilkanNilai ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-6">
            <p className="text-sm text-slate-600">
              Jawaban berhasil disimpan. Nilai Akhir Anda:
            </p>
            <div className="mt-2 font-mono text-4xl font-bold tabular-nums text-emerald-700">
              {nilai}
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Jawaban Anda telah berhasil direkam. Terima kasih telah mengikuti
            asesmen dengan jujur.
          </p>
        )}

        <button
          type="button"
          onClick={onBackToLogin}
          className="mt-7 inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RotateCcw className="h-4 w-4" />
          <span>Kembali ke Halaman Utama</span>
        </button>
      </div>
    </main>
  );
}
