import * as XLSX from 'xlsx';
import type { GuruAdminItem } from './types';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

export interface ParsedSiswaRow {
  rowNumber: number;
  nisn: string;
  nama: string;
  kelas: string;
  jurusan: string;
  ruang: string;
  noPesertaCustom: string;
  akses: 'AKTIF' | 'NONAKTIF';
  error?: string;
}

export interface ParsedGuruRow {
  rowNumber: number;
  nip: string;
  nama: string;
  mapel: string;
  pin: string;
  pinAuto: boolean;
  izinGambar: boolean;
  error?: string;
}

function normalizeHeader(cell: unknown): string {
  return String(cell ?? '')
    .trim()
    .toLowerCase()
    .replace(/[_/()-]+/g, ' ')
    .replace(/\s+/g, ' ');
}

function cleanCell(cell: unknown): string {
  return String(cell ?? '').trim();
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  if (delimiter === '\t') {
    return line.split('\t').map((c) => c.trim());
  }
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

export function parsePastedTextToMatrix(text: string): string[][] {
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) return [];

  const sample = lines[0];
  let delimiter = ',';
  if (sample.includes('\t')) delimiter = '\t';
  else if (sample.includes(';')) delimiter = ';';

  return lines.map((line) => splitDelimitedLine(line, delimiter));
}

export async function readFileToMatrix(file: File): Promise<string[][]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array', raw: false });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const ws = wb.Sheets[firstSheet];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
    header: 1,
    raw: false,
    defval: '',
  });
  return rows
    .map((row) => (Array.isArray(row) ? row.map(cleanCell) : []))
    .filter((row) => row.some((cell) => cell.length > 0));
}

function generateSixDigitPin(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function parseSiswaMatrix(matrix: string[][]): ParsedSiswaRow[] {
  if (matrix.length === 0) return [];

  const firstRowNorm = matrix[0].map(normalizeHeader);
  const findCol = (aliases: string[]): number =>
    firstRowNorm.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const nisnIdx = findCol(['nisn', 'nis', 'id siswa']);
  const namaIdx = findCol(['nama lengkap', 'nama siswa', 'nama peserta', 'nama']);
  const kelasIdx = findCol(['kelas', 'tingkat', 'rombel']);
  const jurusanIdx = findCol(['jurusan', 'kompetensi', 'prodi', 'program']);
  const ruangIdx = findCol(['ruang ujian', 'ruangan', 'ruang']);
  const noPesIdx = findCol(['no peserta', 'nomor peserta', 'nopeserta']);
  const aksesIdx = findCol(['akses login', 'status akses', 'akses']);

  const hasHeader =
    nisnIdx !== -1 || namaIdx !== -1 || kelasIdx !== -1 || jurusanIdx !== -1;

  const colMap = hasHeader
    ? {
        nisn: nisnIdx !== -1 ? nisnIdx : 0,
        nama: namaIdx !== -1 ? namaIdx : 1,
        kelas: kelasIdx !== -1 ? kelasIdx : 2,
        jurusan: jurusanIdx !== -1 ? jurusanIdx : 3,
        ruang: ruangIdx,
        noPes: noPesIdx,
        akses: aksesIdx,
      }
    : {
        nisn: 0,
        nama: 1,
        kelas: 2,
        jurusan: 3,
        ruang: 4,
        noPes: 5,
        akses: 6,
      };

  const startRow = hasHeader ? 1 : 0;
  const seenNisn = new Set<string>();
  const parsed: ParsedSiswaRow[] = [];

  for (let i = startRow; i < matrix.length; i++) {
    const row = matrix[i];
    if (!row || row.every((c) => !cleanCell(c))) continue;

    const rawNisn = cleanCell(row[colMap.nisn]).replace(/\s+/g, '');
    const nama = cleanCell(row[colMap.nama]).slice(0, 120);
    const kelas = cleanCell(row[colMap.kelas]).slice(0, 30);
    const rawJurusan = cleanCell(row[colMap.jurusan]).slice(0, 50);
    const jurusan = rawJurusan || 'Umum';
    const ruang = colMap.ruang >= 0 ? cleanCell(row[colMap.ruang]).slice(0, 60) : '';
    const noPesertaCustom =
      colMap.noPes >= 0 ? cleanCell(row[colMap.noPes]).slice(0, 60) : '';
    const rawAkses =
      colMap.akses >= 0 ? cleanCell(row[colMap.akses]).toUpperCase() : 'AKTIF';
    const akses: 'AKTIF' | 'NONAKTIF' = ['NONAKTIF', 'NON-AKTIF', 'TIDAK', 'BLOKIR', '0'].includes(
      rawAkses
    )
      ? 'NONAKTIF'
      : 'AKTIF';

    let error: string | undefined;
    if (!rawNisn) {
      error = 'NISN kosong';
    } else if (rawNisn.length > 40 || !VALID_ID_RE.test(rawNisn)) {
      error = 'NISN hanya boleh huruf, angka, -, _';
    } else if (seenNisn.has(rawNisn)) {
      error = 'NISN duplikat di file';
    } else if (!nama) {
      error = 'Nama siswa kosong';
    } else if (!kelas) {
      error = 'Kelas kosong';
    }

    if (rawNisn) seenNisn.add(rawNisn);

    parsed.push({
      rowNumber: i + 1,
      nisn: rawNisn.slice(0, 40),
      nama,
      kelas,
      jurusan,
      ruang,
      noPesertaCustom,
      akses,
      error,
    });
  }

  return parsed;
}

export function parseGuruMatrix(matrix: string[][]): ParsedGuruRow[] {
  if (matrix.length === 0) return [];

  const firstRowNorm = matrix[0].map(normalizeHeader);
  const findCol = (aliases: string[]): number =>
    firstRowNorm.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const nipIdx = findCol(['nip', 'kode guru', 'nuptk', 'kode']);
  const namaIdx = findCol(['nama guru', 'nama lengkap', 'nama']);
  const mapelIdx = findCol(['mata pelajaran', 'mapel', 'pelajaran']);
  const pinIdx = findCol(['pin login', 'pin akses', 'pin', 'password']);
  const izinIdx = findCol(['izin gambar', 'izin sisip gambar', 'gambar']);

  const hasHeader =
    nipIdx !== -1 || namaIdx !== -1 || mapelIdx !== -1 || pinIdx !== -1;

  const colMap = hasHeader
    ? {
        nip: nipIdx !== -1 ? nipIdx : 0,
        nama: namaIdx !== -1 ? namaIdx : 1,
        mapel: mapelIdx !== -1 ? mapelIdx : 2,
        pin: pinIdx !== -1 ? pinIdx : 3,
        izin: izinIdx,
      }
    : {
        nip: 0,
        nama: 1,
        mapel: 2,
        pin: 3,
        izin: 4,
      };

  const startRow = hasHeader ? 1 : 0;
  const parsed: ParsedGuruRow[] = [];

  for (let i = startRow; i < matrix.length; i++) {
    const row = matrix[i];
    if (!row || row.every((c) => !cleanCell(c))) continue;

    const nip = cleanCell(row[colMap.nip]).slice(0, 64);
    const nama = cleanCell(row[colMap.nama]).slice(0, 120);
    const mapel = cleanCell(row[colMap.mapel]).slice(0, 120);
    const rawPin = cleanCell(row[colMap.pin]).slice(0, 40);
    const pinAuto = rawPin.length === 0;
    const pin = pinAuto ? generateSixDigitPin() : rawPin;

    const rawIzin =
      colMap.izin >= 0 ? cleanCell(row[colMap.izin]).toLowerCase() : '';
    const izinGambar = ['ya', 'yes', 'true', '1', 'aktif', 'izinkan'].includes(rawIzin);

    let error: string | undefined;
    if (!nama) {
      error = 'Nama guru kosong';
    }

    parsed.push({
      rowNumber: i + 1,
      nip,
      nama,
      mapel,
      pin,
      pinAuto,
      izinGambar,
      error,
    });
  }

  return parsed;
}

function forceTextColumns(
  ws: XLSX.WorkSheet,
  colIndexes: number[],
  rowCount: number
) {
  for (let r = 1; r < rowCount; r++) {
    for (const c of colIndexes) {
      const ref = XLSX.utils.encode_cell({ r, c });
      const cell = ws[ref];
      if (cell) {
        cell.t = 's';
        cell.v = String(cell.v ?? '');
        cell.z = '@';
      }
    }
  }
}

export function downloadSiswaTemplateXlsx() {
  const rows = [
    ['NISN', 'Nama Lengkap', 'Kelas', 'Jurusan', 'Ruang (Opsional)', 'No Peserta (Opsional)', 'Akses'],
    ['0081234561', 'Aqila Azkia', 'X', 'TKJ', 'Ruang CBT 01', '', 'AKTIF'],
    ['0081234562', 'Bagas Pratama', 'X', 'OTO', 'Ruang CBT 01', '', 'AKTIF'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 16 },
    { wch: 28 },
    { wch: 10 },
    { wch: 16 },
    { wch: 18 },
    { wch: 22 },
    { wch: 12 },
  ];
  forceTextColumns(ws, [0, 5], rows.length);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
  XLSX.writeFile(wb, 'Template_Import_Siswa_CBT.xlsx');
}

export function downloadGuruTemplateXlsx() {
  const rows = [
    ['NIP / Kode', 'Nama Lengkap & Gelar', 'Mata Pelajaran', 'PIN Login (Kosongkan = Acak)', 'Izin Gambar (YA/TIDAK)'],
    ['198501012010012001', 'Diah Indrawati, S.T.', 'Produktif TKJ', '456789', 'YA'],
    ['198804122014021003', 'Ahmad Fauzi, S.Pd.', 'Teknik Otomotif', '', 'TIDAK'],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 24 },
    { wch: 28 },
    { wch: 24 },
    { wch: 26 },
    { wch: 22 },
  ];
  forceTextColumns(ws, [0, 3], rows.length);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template_Guru');
  XLSX.writeFile(wb, 'Template_Import_Guru_CBT.xlsx');
}

export function downloadGuruExportXlsx(guruList: GuruAdminItem[], pinGuruUmum: string) {
  const rows: string[][] = [
    ['NIP / Kode', 'Nama Guru', 'Mata Pelajaran', 'PIN Login', 'Izin Gambar'],
    ['UMUM', 'Guru Mata Pelajaran (Umum)', 'Semua Mapel', pinGuruUmum, 'Sesuai Pengaturan'],
    ...guruList.map((g) => [
      g.nip || '-',
      g.nama,
      g.mapel || '-',
      g.pin,
      g.izinGambar ? 'YA' : 'TIDAK',
    ]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 22 },
    { wch: 28 },
    { wch: 24 },
    { wch: 14 },
    { wch: 16 },
  ];
  forceTextColumns(ws, [0, 3], rows.length);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Daftar_Guru_PIN');
  XLSX.writeFile(wb, 'Daftar_Akun_dan_PIN_Guru_CBT.xlsx');
}
