import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import type { OpsiHuruf } from './src/types';

export interface ParsedSoalPayload {
  pertanyaan: string;
  opsiA: string;
  opsiB: string;
  opsiC: string;
  opsiD: string;
  opsiE: string;
  kunci: OpsiHuruf;
  bobot: number;
  gambar: string;
}

function ekstrakSoalDariTeks(rawText: string): ParsedSoalPayload[] {
  const normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\s+([A-E][.)])\s+/g, '\n$1 ');

  const lines = normalized.split('\n');
  interface DraftSoal {
    pertanyaan: string;
    A: string;
    B: string;
    C: string;
    D: string;
    E: string;
    kunci: OpsiHuruf;
    lastField: 'pertanyaan' | OpsiHuruf;
  }
  const listSoal: DraftSoal[] = [];
  let cur: DraftSoal | null = null;

  function simpanCur() {
    if (cur && cur.pertanyaan && (cur.A || cur.B)) {
      listSoal.push(cur);
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (/^(Jawaban|Kunci)\s*[:-]\s*/i.test(line)) {
      if (cur) {
        const huruf = line
          .replace(/^(Jawaban|Kunci)\s*[:-]\s*/i, '')
          .trim()
          .toUpperCase()
          .charAt(0) as OpsiHuruf;
        if (['A', 'B', 'C', 'D', 'E'].includes(huruf)) {
          cur.kunci = huruf;
        }
        simpanCur();
        cur = null;
      }
      continue;
    }

    if (/^[A-E][.)]\s*/i.test(line)) {
      if (!cur) continue;
      const optLetter = line.charAt(0).toUpperCase() as OpsiHuruf;
      const optText = line.replace(/^[A-E][.)]\s*/i, '').trim();
      cur[optLetter] = optText;
      cur.lastField = optLetter;
      continue;
    }

    if (/^\d+[.)]\s+/.test(line)) {
      simpanCur();
      cur = {
        pertanyaan: line.replace(/^\d+[.)]\s+/, '').trim(),
        A: '',
        B: '',
        C: '',
        D: '',
        E: '',
        kunci: 'A',
        lastField: 'pertanyaan',
      };
      continue;
    }

    if (!cur) {
      cur = {
        pertanyaan: line,
        A: '',
        B: '',
        C: '',
        D: '',
        E: '',
        kunci: 'A',
        lastField: 'pertanyaan',
      };
    } else if (cur.lastField === 'pertanyaan' && !cur.A) {
      if (
        cur.pertanyaan.length > 10 &&
        i + 1 < lines.length &&
        /^B[.)]\s*/i.test(lines[i + 1].trim())
      ) {
        cur.A = line;
        cur.lastField = 'A';
      } else {
        cur.pertanyaan += ' ' + line;
      }
    } else if (['A', 'B', 'C', 'D', 'E'].includes(cur.lastField)) {
      const f = cur.lastField as OpsiHuruf;
      cur[f] += ' ' + line;
    }
  }
  simpanCur();

  return listSoal.map((item) => ({
    pertanyaan: item.pertanyaan.slice(0, 4000),
    opsiA: item.A.slice(0, 1500),
    opsiB: item.B.slice(0, 1500),
    opsiC: item.C.slice(0, 1500),
    opsiD: item.D.slice(0, 1500),
    opsiE: item.E.slice(0, 1500),
    kunci: item.kunci,
    bobot: 1,
    gambar: '',
  }));
}

function parseSpreadsheetRowsToSoal(rows: unknown[][]): ParsedSoalPayload[] {
  const result: ParsedSoalPayload[] = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!r || !String(r[0] || '').trim()) continue;
    const rawKunci = String(r[6] || 'A')
      .trim()
      .toUpperCase()
      .charAt(0) as OpsiHuruf;
    const kunci: OpsiHuruf = ['A', 'B', 'C', 'D', 'E'].includes(rawKunci)
      ? rawKunci
      : 'A';
    const rawBobot = Number(r[7]);
    const bobot = Number.isFinite(rawBobot) && rawBobot > 0 ? Math.min(rawBobot, 1000) : 1;
    result.push({
      pertanyaan: String(r[0] || '').trim().slice(0, 4000),
      opsiA: String(r[1] || '').trim().slice(0, 1500),
      opsiB: String(r[2] || '').trim().slice(0, 1500),
      opsiC: String(r[3] || '').trim().slice(0, 1500),
      opsiD: String(r[4] || '').trim().slice(0, 1500),
      opsiE: String(r[5] || '').trim().slice(0, 1500),
      kunci,
      bobot,
      gambar: String(r[8] || '').trim().slice(0, 250000),
    });
  }
  return result;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // File Question Parser (.docx, .xlsx, .xls, .csv) -> parsed items written to Firestore on client
  app.post('/api/parse-soal-file', async (req: Request, res: Response) => {
    const { fileName, base64Data } = req.body || {};
    try {
      const namaLower = String(fileName || '').toLowerCase();
      const buffer = Buffer.from(String(base64Data || ''), 'base64');
      let items: ParsedSoalPayload[] = [];

      if (namaLower.endsWith('.csv') || namaLower.endsWith('.xlsx') || namaLower.endsWith('.xls')) {
        const workbook = XLSX.read(buffer, { type: 'buffer' });
        const firstSheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
        items = parseSpreadsheetRowsToSoal(rows);
      } else if (namaLower.endsWith('.docx')) {
        const extracted = await mammoth.extractRawText({ buffer });
        items = ekstrakSoalDariTeks(extracted.value);
      } else {
        res.status(400).json({
          status: 'ERROR',
          message: 'Format file tidak didukung. Gunakan .docx, .xlsx, atau .csv.',
        });
        return;
      }

      res.json({ status: 'OK', items });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal membaca isi file.';
      res.status(500).json({ status: 'ERROR', message: `Gagal memproses file: ${msg}` });
    }
  });

  // Google Docs / Sheets Public URL Parser -> parsed items written to Firestore on client
  app.post('/api/parse-soal-url', async (req: Request, res: Response) => {
    const { jenis, url } = req.body || {};
    const match = String(url || '').match(/[-\w]{25,}/);
    if (!match) {
      res.status(400).json({ status: 'ERROR', message: 'Link URL Google tidak valid.' });
      return;
    }
    const fileId = match[0];

    try {
      let items: ParsedSoalPayload[] = [];
      if (jenis === 'SHEETS') {
        const exportUrl = `https://docs.google.com/spreadsheets/d/${fileId}/export?format=csv`;
        const resp = await fetch(exportUrl);
        if (!resp.ok) {
          throw new Error(
            'Pastikan Google Sheets dibagikan dengan akses "Siapa saja yang memiliki link dapat melihat".'
          );
        }
        const csvText = await resp.text();
        const workbook = XLSX.read(csvText, { type: 'string' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
        items = parseSpreadsheetRowsToSoal(rows);
      } else {
        const exportUrl = `https://docs.google.com/document/d/${fileId}/export?format=txt`;
        const resp = await fetch(exportUrl);
        if (!resp.ok) {
          throw new Error(
            'Pastikan Google Docs dibagikan dengan akses "Siapa saja yang memiliki link dapat melihat".'
          );
        }
        const docText = await resp.text();
        items = ekstrakSoalDariTeks(docText);
      }

      res.json({ status: 'OK', items });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal mengakses URL Google.';
      res.status(500).json({ status: 'ERROR', message: msg });
    }
  });

  // Vite Middleware (Dev) or Static Dist (Prod)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server CBT Asesmen berjalan di http://0.0.0.0:${PORT}`);
  });
}

startServer();
