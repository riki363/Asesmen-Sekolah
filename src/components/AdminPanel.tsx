import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  ClipboardList,
  CreditCard,
  Database,
  FilePlus2,
  FileUp,
  GraduationCap,
  LogOut,
  Menu,
  School,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import type {
  GuruAdminItem,
  GuruPublicOption,
  PaketUjianItem,
  PanelSession,
  SchoolBranding,
  SiswaItem,
} from '../types';
import { useFeedback } from './FeedbackProvider';
import { TabMonitoring } from './admin/TabMonitoring';
import { TabBranding } from './admin/TabBranding';
import { TabPaket } from './admin/TabPaket';
import { TabGuru } from './admin/TabGuru';
import { TabSiswa } from './admin/TabSiswa';
import { TabRuang } from './admin/TabRuang';
import { TabKartu } from './admin/TabKartu';
import { TabDaftarHadir } from './admin/TabDaftarHadir';
import { TabSoalImport } from './admin/TabSoalImport';
import { TabHasil } from './admin/TabHasil';

export type AdminTabKey =
  | 'monitoring'
  | 'branding'
  | 'paket'
  | 'dataguru'
  | 'datasiswa'
  | 'ruang'
  | 'kartu'
  | 'daftarhadir'
  | 'soal'
  | 'import'
  | 'hasil';

interface NavTabItem {
  key: AdminTabKey;
  label: string;
  adminOnly?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_TABS: NavTabItem[] = [
  {
    key: 'monitoring',
    label: 'Monitoring Ujian',
    adminOnly: true,
    icon: Activity,
  },
  {
    key: 'branding',
    label: 'Identitas Sekolah',
    adminOnly: true,
    icon: School,
  },
  { key: 'paket', label: 'Paket Ujian & Jadwal', icon: Ticket },
  { key: 'dataguru', label: 'Data Guru', adminOnly: true, icon: Users },
  {
    key: 'datasiswa',
    label: 'Data Siswa',
    adminOnly: true,
    icon: GraduationCap,
  },
  { key: 'ruang', label: 'Pembagian Ruang', adminOnly: true, icon: Building2 },
  { key: 'kartu', label: 'Kartu Ujian', adminOnly: true, icon: CreditCard },
  {
    key: 'daftarhadir',
    label: 'Daftar Hadir',
    adminOnly: true,
    icon: ClipboardList,
  },
  { key: 'soal', label: 'Input Soal (A - E)', icon: FilePlus2 },
  { key: 'import', label: 'Import / Upload File', icon: FileUp },
  { key: 'hasil', label: 'Hasil Akhir Ujian', icon: BarChart3 },
];

interface AdminPanelProps {
  session: PanelSession;
  branding: SchoolBranding;
  guruList: GuruAdminItem[];
  izinGambarUmum: boolean;
  pinGuruUmum: string;
  siswaList: SiswaItem[];
  paketList: PaketUjianItem[];
  onUpdateBranding: (b: SchoolBranding) => void;
  onUpdateGuru: (
    list: GuruAdminItem[],
    izinUmum: boolean,
    publicList?: GuruPublicOption[]
  ) => void;
  onUpdateSiswa: (
    list: SiswaItem[],
    lookup?: Record<string, SiswaItem>
  ) => void;
  onUpdatePaket: (list: PaketUjianItem[]) => void;
  onUpdateSessionIzinGambar: (izin: boolean) => void;
  onLogout: () => void;
}

export function AdminPanel({
  session,
  branding,
  guruList,
  izinGambarUmum,
  pinGuruUmum,
  siswaList,
  paketList,
  onUpdateBranding,
  onUpdateGuru,
  onUpdateSiswa,
  onUpdatePaket,
  onUpdateSessionIzinGambar,
  onLogout,
}: AdminPanelProps) {
  const { notify, confirmAction } = useFeedback();
  const isAdmin = session.role === 'ADMIN';
  const [activeTab, setActiveTab] = useState<AdminTabKey>(
    isAdmin ? 'monitoring' : 'paket'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const visibleTabs = NAV_TABS.filter((t) => !t.adminOnly || isAdmin);
  const activeTabMeta =
    visibleTabs.find((t) => t.key === activeTab) || visibleTabs[0];

  const handleRefreshAll = async (silent = false) => {
    try {
      const res = await api.refreshAdmin(session);
      if (res.status === 'OK') {
        if (res.branding) onUpdateBranding(res.branding);
        if (res.daftarGuru) {
          onUpdateGuru(res.daftarGuru, !!res.izinGambarUmum);
        }
        if (res.daftarSiswa) onUpdateSiswa(res.daftarSiswa);
        if (res.daftarPaket) onUpdatePaket(res.daftarPaket);
        if (!silent) {
          notify('Data berhasil disegarkan dari Cloud Firestore.', 'success');
        }
      } else if (!silent) {
        notify(res.message || 'Gagal menyegarkan data.', 'error');
      }
    } catch {
      if (!silent) {
        notify('Gagal menyegarkan data.', 'error');
      }
    }
  };

  const handleSeedSampleData = async () => {
    const ok = await confirmAction(
      'Muat Data Contoh ke Firestore',
      'Sistem akan mengisi data contoh awal: 6 siswa (NISN 26020–26025), 2 guru, serta Paket PKT-100001 (Token: CBT2026) berisi 5 soal latihan. Lanjutkan?',
      { confirmLabel: 'Ya, Muat Data Contoh' }
    );
    if (!ok) return;
    setSeeding(true);
    try {
      const res = await api.seedSampleData(session);
      notify(res.message, res.status === 'OK' ? 'success' : 'error');
      if (res.status === 'OK') {
        await handleRefreshAll(true);
      }
    } catch {
      notify('Gagal memuat data contoh.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col lg:flex-row">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold tracking-wider text-blue-700 uppercase">
              {isAdmin ? 'Admin Full Akses' : 'Panel Guru Mapel'}
            </div>
            <div className="mt-0.5 truncate text-sm font-bold text-slate-900">
              {session.label}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="text-slate-400 hover:text-slate-700 lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setMobileMenuOpen(false);
                }}
                className={`flex w-full items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? 'text-white' : 'text-slate-500'
                  }`}
                />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-slate-200 p-3">
          {isAdmin && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedSampleData()}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-60"
            >
              <Database className="h-3.5 w-3.5" />
              <span>{seeding ? 'Memuat Contoh...' : 'Muat Data Contoh'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar / Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace */}
      <main className="min-w-0 flex-1 bg-slate-50 px-4 py-6 sm:px-6 lg:px-8">
        {/* Workspace Header */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 lg:hidden"
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {activeTabMeta.label}
              </h2>
              <p className="text-xs text-slate-500">
                {branding.judulUjian || 'Asesmen Sekolah'} ·{' '}
                {branding.namaInstansi}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 lg:hidden"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'monitoring' && isAdmin && (
          <TabMonitoring session={session} />
        )}

        {activeTab === 'branding' && isAdmin && (
          <TabBranding
            session={session}
            branding={branding}
            onUpdated={onUpdateBranding}
          />
        )}

        {activeTab === 'paket' && (
          <TabPaket
            session={session}
            paketList={paketList}
            onPaketUpdated={onUpdatePaket}
          />
        )}

        {activeTab === 'dataguru' && isAdmin && (
          <TabGuru
            session={session}
            guruList={guruList}
            izinGambarUmum={izinGambarUmum}
            pinGuruUmum={pinGuruUmum}
            onUpdated={onUpdateGuru}
          />
        )}

        {activeTab === 'datasiswa' && isAdmin && (
          <TabSiswa
            session={session}
            branding={branding}
            siswaList={siswaList}
            onRefresh={() => handleRefreshAll(false)}
            onUpdated={onUpdateSiswa}
          />
        )}

        {activeTab === 'ruang' && isAdmin && (
          <TabRuang
            session={session}
            branding={branding}
            siswaList={siswaList}
            onUpdated={onUpdateSiswa}
          />
        )}

        {activeTab === 'kartu' && isAdmin && (
          <TabKartu
            session={session}
            branding={branding}
            siswaList={siswaList}
            onTemplateUpdated={(tpl) =>
              onUpdateBranding({ ...branding, templateNoPeserta: tpl })
            }
          />
        )}

        {activeTab === 'daftarhadir' && isAdmin && (
          <TabDaftarHadir
            branding={branding}
            siswaList={siswaList}
            paketList={paketList}
          />
        )}

        {(activeTab === 'soal' || activeTab === 'import') && (
          <TabSoalImport
            mode={activeTab}
            session={session}
            paketList={paketList}
            onPaketUpdated={onUpdatePaket}
            onUpdateSessionIzinGambar={onUpdateSessionIzinGambar}
          />
        )}

        {activeTab === 'hasil' && <TabHasil session={session} />}
      </main>
    </div>
  );
}
