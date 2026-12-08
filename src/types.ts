export type PanelRole = 'ADMIN' | 'GURU';

export type OpsiHuruf = 'A' | 'B' | 'C' | 'D' | 'E';

export type ExamFinishStatus =
  | 'SELESAI'
  | 'WAKTU_HABIS'
  | 'TERKUNCI_CURANG'
  | 'SELESAI_ADMIN';

export interface SchoolBranding {
  namaInstansi: string;
  subjudulHeader: string;
  logoUrl: string;
  judulUjian: string;
  token: string;
  durasi: number;
  tampilkanNilai: boolean;
  templateNoPeserta: string;
}

export interface GuruPublicOption {
  id: string;
  nip: string;
  nama: string;
  mapel: string;
  izinGambar: boolean;
}

export interface GuruAdminItem extends GuruPublicOption {
  pin: string;
  pinHash?: string;
}

export interface SiswaItem {
  id: string;
  nisn: string;
  nama: string;
  kelas: string;
  jurusan: string;
  status: string;
  akses: 'AKTIF' | 'NONAKTIF';
  ruang: string;
  noPesertaCustom: string;
}

export interface PaketUjianItem {
  id: string;
  kodePaket: string;
  judul: string;
  mapel: string;
  targetKelas: string;
  token: string;
  durasi: number;
  nipGuru: string;
  namaGuru: string;
  ownerUid?: string;
  waktuMulai: string;
  waktuSelesai: string;
  jadwalLabel: string;
  jumlahSoal: number;
}

export interface SoalAdminItem {
  id: string;
  kodePaket: string;
  pertanyaan: string;
  opsiA: string;
  opsiB: string;
  opsiC: string;
  opsiD: string;
  opsiE: string;
  kunci: OpsiHuruf;
  bobot: number;
  gambar: string;
  ownerUid?: string;
}

export interface SoalSiswaItem {
  id: string;
  pertanyaan: string;
  gambar: string;
  opsi: Record<OpsiHuruf, string>;
}

export interface HasilUjianItem {
  id: string;
  waktu: string;
  nisn: string;
  nama: string;
  kelas: string;
  jurusan: string;
  kodePaket: string;
  judulUjian: string;
  nilai: number;
  pelanggaran: number;
  status: ExamFinishStatus | string;
}

export interface SesiAktifItem {
  kunciSesi: string;
  uid?: string;
  nisn: string;
  nama: string;
  kelas: string;
  jurusan: string;
  kodePaket: string;
  judulUjian: string;
  waktuMulai: string;
  pelanggaran: number;
  perintah: 'BERJALAN' | 'PERINGATAN_CURANG' | 'PAKSA_SELESAI';
  pesanAdmin: string;
}

export interface PanelSession {
  role: PanelRole;
  uid: string;
  pin: string;
  guruId?: string;
  nipGuru: string;
  namaGuru: string;
  mapelGuru: string;
  label: string;
  izinGambar: boolean;
}

export interface BootstrapPayload {
  branding: SchoolBranding;
  guruList: GuruPublicOption[];
  siswaLookup: Record<string, SiswaItem>;
}

export interface ActiveExamData {
  kodePaket: string;
  judul: string;
  durasiDetik: number;
  nisn: string;
  namaSiswa: string;
  kelasSiswa: string;
  jurusanSiswa: string;
  soal: SoalSiswaItem[];
}
