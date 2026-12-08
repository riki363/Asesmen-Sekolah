import React, { useState } from 'react';
import { GraduationCap, Lock, ArrowLeft, LogOut } from 'lucide-react';
import type { SchoolBranding } from '../types';

interface SchoolHeaderProps {
  branding: SchoolBranding;
  actionMode: 'login' | 'auth' | 'none';
  userEmail?: string | null;
  onOpenAuth?: () => void;
  onBackToLogin?: () => void;
  onSignOutGoogle?: () => void;
}

export function SchoolHeader({
  branding,
  actionMode,
  userEmail,
  onOpenAuth,
  onBackToLogin,
  onSignOutGoogle,
}: SchoolHeaderProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <header className="no-print border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-blue-800">
            {branding.logoUrl && !imgError ? (
              <img
                src={branding.logoUrl}
                alt={`Logo ${branding.namaInstansi}`}
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="h-full w-full object-contain p-1"
              />
            ) : (
              <GraduationCap className="h-6 w-6" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              {branding.namaInstansi || 'SISTEM ASESMEN SMA/SMK'}
            </h1>
            <p className="truncate text-xs text-slate-500">
              {branding.subjudulHeader || 'APLIKASI CBT — Asesmen Berbasis Komputer'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2.5">
          {userEmail && actionMode !== 'none' && (
            <span className="hidden max-w-48 truncate text-xs font-medium text-slate-500 md:inline-block">
              {userEmail}
            </span>
          )}
          {actionMode === 'login' && onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900"
            >
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              <span>Panel Admin / Guru</span>
            </button>
          )}
          {actionMode === 'auth' && onBackToLogin && (
            <button
              type="button"
              onClick={onBackToLogin}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kembali ke Login Siswa</span>
            </button>
          )}
          {userEmail && actionMode !== 'none' && onSignOutGoogle && (
            <button
              type="button"
              onClick={onSignOutGoogle}
              title="Keluar dari akun Google"
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ganti Akun</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
