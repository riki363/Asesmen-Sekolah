// =========================================================================
// FINAL CODE BACKEND - APLIKASI CBT ASESMEN SEKOLAH (Code.gs)
// Fitur: Template No Peserta Fleksibel, Pembagian Ruang Multi-Jurusan,
//        Daftar Hadir per Ruang, Izin Sisip Gambar per Guru, Isolasi Paket
// =========================================================================

var CACHE_TTL_SECONDS = 1800;

function getSpreadsheetUtama() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) return ss;
  var files = DriveApp.getFilesByName('Asesmen Database');
  if (files.hasNext()) {
    return SpreadsheetApp.open(files.next());
  }
  throw new Error('File Spreadsheet "Asesmen Database" tidak ditemukan.');
}

function getScriptCacheSafe() {
  try {
    return CacheService.getScriptCache();
  } catch (e) {
    return null;
  }
}

function bacaCacheJson(key) {
  var cache = getScriptCacheSafe();
  if (!cache) return null;
  try {
    var raw = cache.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function simpanCacheJson(key, dataObj, ttl) {
  var cache = getScriptCacheSafe();
  if (!cache) return;
  try {
    var str = JSON.stringify(dataObj);
    if (str.length < 95000) {
      cache.put(key, str, ttl || CACHE_TTL_SECONDS);
    }
  } catch (e) {}
}

function hapusCacheKeys(keys) {
  var cache = getScriptCacheSafe();
  if (!cache || !keys || !keys.length) return;
  try {
    cache.removeAll(keys);
  } catch (e) {}
}

function bersihkanCachePaketDanSoal(kodePaket) {
  var keys = ['PAKET_LIST_V3', 'BRANDING_V2', 'AUTH_V2'];
  if (kodePaket) {
    keys.push('SOAL_SISWA_' + kodePaket);
    keys.push('KUNCI_PAKET_' + kodePaket);
  }
  hapusCacheKeys(keys);
}

function bersihkanCacheSiswa() {
  hapusCacheKeys(['SISWA_DATA_V2']);
}

// =========================================================================
// ENTRY POINT WEB APP
// =========================================================================
function doGet(e) {
  var ss = getSpreadsheetUtama();
  inisialisasiSheetJikaBelumAda(ss);

  var branding = ambilKonfigurasiSekolahCached(ss);
  var authData = ambilDataAuthPanelCached(ss);
  var paketList = ambilDaftarPaketUjianCached(ss);
  var siswaData = ambilSemuaDataSiswaDanMapCached(ss);

  var payload = {
    branding: branding,
    adminConfig: branding,
    authData: authData,
    paketList: paketList,
    siswaList: siswaData.list,
    siswaMap: siswaData.map
  };

  var template = HtmlService.createTemplateFromFile('Index');
  template.serverPayloadJson = JSON.stringify(payload);

  return template.evaluate()
    .setTitle(branding.subjudulHeader || 'APLIKASI CBT - Sistem Asesmen SMA/SMK')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function inisialisasiSheetJikaBelumAda(ss) {
  var struktur = {
    'Pengaturan': ['Kunci', 'Nilai'],
    'DataSiswa': ['NISN', 'Nama Lengkap', 'Kelas', 'Jurusan', 'Status Ujian', 'Akses Login', 'Ruang Ujian', 'No Peserta'],
    'DataGuru': ['NIP / Kode', 'Nama Guru', 'Mata Pelajaran', 'PIN Login', 'Izin Gambar'],
    'PaketUjian': ['Kode Paket', 'Judul Naskah', 'Mata Pelajaran', 'Target Kelas', 'Token', 'Durasi', 'NIP Guru', 'Nama Guru', 'Waktu Mulai', 'Waktu Selesai'],
    'Soal': ['Kode Paket', 'Pertanyaan', 'Opsi A', 'Opsi B', 'Opsi C', 'Opsi D', 'Opsi E', 'Kunci', 'Bobot', 'Gambar'],
    'Hasil': ['Waktu Submit', 'NISN', 'Nama Siswa', 'Kelas', 'Jurusan', 'Kode Paket', 'Judul Ujian', 'Nilai Akhir', 'Pelanggaran', 'Status'],
    'SesiAktif': ['Kunci Sesi', 'NISN', 'Nama Siswa', 'Kelas', 'Jurusan', 'Kode Paket', 'Judul Ujian', 'Waktu Mulai', 'Pelanggaran', 'Perintah Admin', 'Pesan Admin']
  };

  for (var namaSheet in struktur) {
    var sh = ss.getSheetByName(namaSheet);
    if (!sh) {
      sh = ss.insertSheet(namaSheet);
      sh.appendRow(struktur[namaSheet]);
      if (namaSheet === 'Pengaturan') {
        sh.appendRow(['NAMA_INSTANSI', 'SISTEM ASESMEN SMA/SMK']);
        sh.appendRow(['SUBJUDUL_HEADER', 'APLIKASI CBT - Asesmen Berbasis Komputer']);
        sh.appendRow(['LOGO_URL', '']);
        sh.appendRow(['JUDUL_UJIAN', 'Asesmen Sekolah']);
        sh.appendRow(['TOKEN_DEFAULT', 'CBT2026']);
        sh.appendRow(['DURASI_DEFAULT', '60']);
        sh.appendRow(['TAMPILKAN_NILAI', 'YA']);
        sh.appendRow(['TEMPLATE_NO_PESERTA', 'CBT-{NO}']);
        sh.appendRow(['PIN_ADMIN', '999888']);
        sh.appendRow(['PIN_GURU_UMUM', '123456']);
        sh.appendRow(['IZIN_GAMBAR_UMUM', 'TIDAK']);
      }
    } else if (namaSheet === 'DataSiswa' && sh.getLastColumn() < 8) {
      if (sh.getLastColumn() < 6) sh.getRange(1, 6).setValue('Akses Login');
      if (sh.getLastColumn() < 7) sh.getRange(1, 7).setValue('Ruang Ujian');
      if (sh.getLastColumn() < 8) sh.getRange(1, 8).setValue('No Peserta');
    } else if (namaSheet === 'DataGuru' && sh.getLastColumn() < 5) {
      sh.getRange(1, 5).setValue('Izin Gambar');
    } else if (namaSheet === 'PaketUjian' && sh.getLastColumn() < 10) {
      sh.getRange(1, 9, 1, 2).setValues([['Waktu Mulai', 'Waktu Selesai']]);
    } else if (namaSheet === 'Soal' && sh.getLastColumn() < 10) {
      sh.getRange(1, 10).setValue('Gambar');
    }
  }
}

function ambilKonfigurasiSekolahCached(ss) {
  var cached = bacaCacheJson('BRANDING_V2');
  if (cached) return cached;

  var sh = ss.getSheetByName('Pengaturan');
  var cfg = {
    namaInstansi: 'SISTEM ASESMEN SMA/SMK',
    subjudulHeader: 'APLIKASI CBT - Asesmen Berbasis Komputer',
    logoUrl: '',
    judulUjian: 'Asesmen Sekolah',
    token: 'CBT2026',
    durasi: 60,
    tampilkanNilai: true,
    templateNoPeserta: 'CBT-{NO}'
  };
  if (sh && sh.getLastRow() >= 2) {
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      var k = String(rows[i][0] || '').trim().toUpperCase();
      var v = rows[i][1];
      if (k === 'NAMA_INSTANSI' && v !== '') cfg.namaInstansi = String(v);
      if (k === 'SUBJUDUL_HEADER' && v !== '') cfg.subjudulHeader = String(v);
      if (k === 'LOGO_URL') cfg.logoUrl = String(v || '');
      if (k === 'JUDUL_UJIAN' && v !== '') cfg.judulUjian = String(v);
      if (k === 'TOKEN_DEFAULT' && v !== '') cfg.token = String(v);
      if (k === 'DURASI_DEFAULT' && v !== '') cfg.durasi = Number(v) || 60;
      if (k === 'TAMPILKAN_NILAI') cfg.tampilkanNilai = (String(v).toUpperCase() === 'YA' || v === true);
      if (k === 'TEMPLATE_NO_PESERTA' && v !== '') cfg.templateNoPeserta = String(v);
    }
  }
  simpanCacheJson('BRANDING_V2', cfg, CACHE_TTL_SECONDS);
  return cfg;
}

function ambilDataAuthPanelCached(ss) {
  var cached = bacaCacheJson('AUTH_V2');
  if (cached) return cached;

  var shCfg = ss.getSheetByName('Pengaturan');
  var pinAdmin = '999888';
  var pinGuruUmum = '123456';
  var izinGambarUmum = false;

  if (shCfg && shCfg.getLastRow() >= 2) {
    var rows = shCfg.getRange(2, 1, shCfg.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < rows.length; i++) {
      var k = String(rows[i][0] || '').trim().toUpperCase();
      if (k === 'PIN_ADMIN' && rows[i][1]) pinAdmin = String(rows[i][1]).trim();
      if (k === 'PIN_GURU_UMUM' && rows[i][1]) pinGuruUmum = String(rows[i][1]).trim();
      if (k === 'IZIN_GAMBAR_UMUM') izinGambarUmum = (String(rows[i][1]).trim().toUpperCase() === 'YA');
    }
  }

  var res = {
    pinAdmin: pinAdmin,
    pinGuruUmum: pinGuruUmum,
    izinGambarUmum: izinGambarUmum,
    guruList: ambilDaftarGuru(ss)
  };
  simpanCacheJson('AUTH_V2', res, CACHE_TTL_SECONDS);
  return res;
}

function identifikasiPenggunaPanel(ss, pin, namaGuruHint) {
  var p = String(pin || '').trim();
  if (!p) return null;
  var auth = ambilDataAuthPanelCached(ss);
  if (p === auth.pinAdmin) {
    return { role: 'ADMIN', nip: 'ADMIN', nama: 'Administrator', izinGambar: true };
  }
  var hint = String(namaGuruHint || '').trim();
  if (hint) {
    for (var j = 0; j < auth.guruList.length; j++) {
      if (p === auth.guruList[j].pin && String(auth.guruList[j].nama).trim().toLowerCase() === hint.toLowerCase()) {
        return {
          role: 'GURU',
          nip: String(auth.guruList[j].nip || '').trim(),
          nama: String(auth.guruList[j].nama || '').trim(),
          izinGambar: !!auth.guruList[j].izinGambar
        };
      }
    }
  }
  for (var i = 0; i < auth.guruList.length; i++) {
    if (p === auth.guruList[i].pin) {
      return {
        role: 'GURU',
        nip: String(auth.guruList[i].nip || '').trim(),
        nama: String(auth.guruList[i].nama || '').trim(),
        izinGambar: !!auth.guruList[i].izinGambar
      };
    }
  }
  if (p === auth.pinGuruUmum) {
    return { role: 'GURU', nip: 'UMUM', nama: 'Guru Mata Pelajaran (Umum)', izinGambar: !!auth.izinGambarUmum };
  }
  return null;
}

function validasiPinPanel(ss, pin) {
  return !!identifikasiPenggunaPanel(ss, pin);
}

function validasiPinAdmin(ss, pin) {
  var user = identifikasiPenggunaPanel(ss, pin);
  return !!(user && user.role === 'ADMIN');
}

function cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint) {
  var user = identifikasiPenggunaPanel(ss, pin, namaGuruHint);
  if (!user) return { ok: false, message: 'PIN tidak valid.' };
  if (user.role === 'ADMIN') return { ok: true, user: user };

  var paketList = ambilDaftarPaketUjianCached(ss);
  var target = null;
  for (var i = 0; i < paketList.length; i++) {
    if (String(paketList[i].kodePaket).trim() === String(kodePaket).trim()) {
      target = paketList[i];
      break;
    }
  }
  if (!target) {
    return { ok: false, message: 'Paket ujian tidak ditemukan. Silakan buat paket ujian Anda terlebih dahulu.' };
  }

  var cocokNip = (user.nip && user.nip !== 'UMUM' && String(target.nipGuru).trim() === user.nip);
  var cocokNama = (String(target.namaGuru).trim().toLowerCase() === user.nama.toLowerCase());
  if (!cocokNip && !cocokNama) {
    return {
      ok: false,
      message: 'AKSES DITOLAK: Paket ujian "' + target.judul + '" milik ' + target.namaGuru + '. Anda hanya dapat mengelola paket ujian milik Anda sendiri.'
    };
  }
  return { ok: true, user: user };
}

// =========================================================================
// DATA SISWA, PEMBAGIAN RUANG UJIAN & TEMPLATE NOMOR PESERTA
// =========================================================================
function ambilSemuaDataSiswaDanMapCached(ss) {
  var cached = bacaCacheJson('SISWA_DATA_V2');
  if (cached) return cached;

  var sh = ss.getSheetByName('DataSiswa');
  var list = [];
  var map = {};
  if (sh && sh.getLastRow() >= 2) {
    var lastCol = Math.max(sh.getLastColumn(), 8);
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();

    for (var i = 0; i < data.length; i++) {
      var rawNisn = String(data[i][0] || '').trim();
      if (!rawNisn) continue;

      var akses = String(data[i][5] || 'AKTIF').trim().toUpperCase();
      if (akses !== 'NONAKTIF') akses = 'AKTIF';

      var item = {
        rowIndex: i + 2,
        nisn: rawNisn,
        nama: String(data[i][1] || '').trim(),
        kelas: String(data[i][2] || '').trim(),
        jurusan: String(data[i][3] || '').trim(),
        status: String(data[i][4] || 'Belum Ujian').trim(),
        akses: akses,
        ruang: String(data[i][6] || '').trim(),
        noPesertaCustom: String(data[i][7] || '').trim()
      };
      list.push(item);

      var tanpaNol = rawNisn.replace(/^0+/, '');
      map[rawNisn] = item;
      if (tanpaNol) map[tanpaNol] = item;
    }
  }
  var result = { list: list, map: map };
  simpanCacheJson('SISWA_DATA_V2', result, CACHE_TTL_SECONDS);
  return result;
}

function cariSiswaByNisnServer(nisnInput) {
  var ss = getSpreadsheetUtama();
  var key = String(nisnInput || '').trim();
  var keyTanpaNol = key.replace(/^0+/, '');
  if (!key) return null;

  var data = ambilSemuaDataSiswaDanMapCached(ss);
  return data.map[key] || (keyTanpaNol ? data.map[keyTanpaNol] : null);
}

function ubahStatusAksesSiswa(pin, rowIndex, statusBaru) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) {
    return { status: 'ERROR', message: 'Akses ditolak! PIN Admin tidak valid.' };
  }

  var sh = ss.getSheetByName('DataSiswa');
  if (!sh) return { status: 'ERROR', message: 'Tab DataSiswa tidak ditemukan.' };

  var statusFinal = (String(statusBaru).toUpperCase() === 'NONAKTIF') ? 'NONAKTIF' : 'AKTIF';
  sh.getRange(Number(rowIndex), 6).setValue(statusFinal);
  bersihkanCacheSiswa();

  var updated = ambilSemuaDataSiswaDanMapCached(ss);
  return {
    status: 'OK',
    message: 'Status akses siswa berhasil diubah menjadi ' + statusFinal,
    daftarSiswa: updated.list,
    siswaMap: updated.map
  };
}

function tambahDataSiswaManual(pin, siswa) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'PIN Admin tidak valid.' };

  var sh = ss.getSheetByName('DataSiswa');
  if (sh.getLastColumn() < 8) {
    sh.getRange(1, 6, 1, 3).setValues([['Akses Login', 'Ruang Ujian', 'No Peserta']]);
  }
  var nisnClean = String(siswa.nisn || '').trim();
  var lastRow = sh.getLastRow();

  if (lastRow >= 2) {
    var existing = sh.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < existing.length; i++) {
      if (String(existing[i][0]).trim() === nisnClean) {
        return { status: 'ERROR', message: 'NISN ' + nisnClean + ' sudah terdaftar!' };
      }
    }
  }

  var nextRow = lastRow + 1;
  sh.getRange(nextRow, 1).setNumberFormat('@').setValue(nisnClean);
  sh.getRange(nextRow, 2, 1, 7).setValues([[
    String(siswa.nama || '').trim(),
    String(siswa.kelas || '').trim(),
    String(siswa.jurusan || '').trim(),
    'Belum Ujian',
    'AKTIF',
    String(siswa.ruang || '').trim(),
    String(siswa.noPesertaCustom || '').trim()
  ]]);

  bersihkanCacheSiswa();
  var updated = ambilSemuaDataSiswaDanMapCached(ss);
  return {
    status: 'OK',
    message: 'Data siswa berhasil ditambahkan.',
    daftarSiswa: updated.list,
    siswaMap: updated.map
  };
}

function simpanPembagianRuangMassalWeb(pin, namaRuang, rowIndexList) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };

  var sh = ss.getSheetByName('DataSiswa');
  if (!sh) return { status: 'ERROR', message: 'Tab DataSiswa tidak ditemukan.' };
  if (sh.getLastColumn() < 8) {
    sh.getRange(1, 6, 1, 3).setValues([['Akses Login', 'Ruang Ujian', 'No Peserta']]);
  }

  var ruangClean = String(namaRuang || '').trim();
  var rows = rowIndexList || [];
  for (var i = 0; i < rows.length; i++) {
    var r = Number(rows[i]);
    if (r >= 2) {
      sh.getRange(r, 7).setValue(ruangClean);
    }
  }

  bersihkanCacheSiswa();
  var updated = ambilSemuaDataSiswaDanMapCached(ss);
  return {
    status: 'OK',
    message: ruangClean
      ? (rows.length + ' peserta berhasil ditempatkan ke "' + ruangClean + '".')
      : (rows.length + ' peserta berhasil dihapus dari pembagian ruang.'),
    daftarSiswa: updated.list,
    siswaMap: updated.map
  };
}

function simpanTemplateNoPesertaWeb(pin, templateStr, customMap) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };

  var tpl = String(templateStr || '').trim() || 'CBT-{NO}';
  var shCfg = ss.getSheetByName('Pengaturan');
  var rowsCfg = shCfg.getLastRow() >= 2 ? shCfg.getRange(2, 1, shCfg.getLastRow() - 1, 2).getValues() : [];
  var ketemu = false;
  for (var i = 0; i < rowsCfg.length; i++) {
    if (String(rowsCfg[i][0]).trim().toUpperCase() === 'TEMPLATE_NO_PESERTA') {
      shCfg.getRange(i + 2, 2).setValue(tpl);
      ketemu = true;
      break;
    }
  }
  if (!ketemu) shCfg.appendRow(['TEMPLATE_NO_PESERTA', tpl]);
  hapusCacheKeys(['BRANDING_V2']);

  if (customMap && typeof customMap === 'object') {
    var shSiswa = ss.getSheetByName('DataSiswa');
    if (shSiswa && shSiswa.getLastColumn() < 8) {
      shSiswa.getRange(1, 6, 1, 3).setValues([['Akses Login', 'Ruang Ujian', 'No Peserta']]);
    }
    for (var rowKey in customMap) {
      var rIdx = Number(rowKey);
      if (rIdx >= 2) {
        shSiswa.getRange(rIdx, 8).setNumberFormat('@').setValue(String(customMap[rowKey] || '').trim());
      }
    }
    bersihkanCacheSiswa();
  }

  var updated = ambilSemuaDataSiswaDanMapCached(ss);
  return {
    status: 'OK',
    message: 'Template Nomor Peserta "' + tpl + '" berhasil disimpan!',
    templateNoPeserta: tpl,
    daftarSiswa: updated.list,
    siswaMap: updated.map
  };
}

// =========================================================================
// DATA GURU, IZIN GAMBAR PER GURU & PANEL ADMIN
// =========================================================================
function ambilDaftarGuru(ss) {
  var sh = ss.getSheetByName('DataGuru');
  if (!sh || sh.getLastRow() < 2) return [];
  var lastCol = Math.max(sh.getLastColumn(), 5);
  var data = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
  var list = [];
  for (var i = 0; i < data.length; i++) {
    if (!data[i][1]) continue;
    var rawIzin = String(data[i][4] || 'TIDAK').trim().toUpperCase();
    var izinBool = (rawIzin === 'YA' || rawIzin === 'TRUE' || data[i][4] === true);
    list.push({
      rowIndex: i + 2,
      nip: String(data[i][0] || '').trim(),
      nama: String(data[i][1] || '').trim(),
      mapel: String(data[i][2] || '').trim(),
      pin: String(data[i][3] || '').trim(),
      izinGambar: izinBool
    });
  }
  return list;
}

function tambahDataGuruManual(pin, guru) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'PIN Admin tidak valid.' };
  var sh = ss.getSheetByName('DataGuru');
  if (sh.getLastColumn() < 5) {
    sh.getRange(1, 5).setValue('Izin Gambar');
  }
  sh.appendRow([
    guru.nip,
    guru.nama,
    guru.mapel,
    guru.pin,
    guru.izinGambar ? 'YA' : 'TIDAK'
  ]);
  hapusCacheKeys(['AUTH_V2']);
  return { status: 'OK', daftarGuru: ambilDaftarGuru(ss) };
}

function ubahIzinGambarGuruWeb(pin, rowIndex, izinkan) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
  var sh = ss.getSheetByName('DataGuru');
  if (!sh) return { status: 'ERROR', message: 'Tab DataGuru tidak ditemukan.' };
  if (sh.getLastColumn() < 5) {
    sh.getRange(1, 5).setValue('Izin Gambar');
  }
  sh.getRange(Number(rowIndex), 5).setValue(izinkan ? 'YA' : 'TIDAK');
  hapusCacheKeys(['AUTH_V2']);
  return { status: 'OK', daftarGuru: ambilDaftarGuru(ss) };
}

function ubahIzinGambarGuruUmumWeb(pin, izinkan) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
  var sh = ss.getSheetByName('Pengaturan');
  var valStr = izinkan ? 'YA' : 'TIDAK';
  var rows = sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
  var ketemu = false;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).trim().toUpperCase() === 'IZIN_GAMBAR_UMUM') {
      sh.getRange(i + 2, 2).setValue(valStr);
      ketemu = true;
      break;
    }
  }
  if (!ketemu) sh.appendRow(['IZIN_GAMBAR_UMUM', valStr]);
  hapusCacheKeys(['AUTH_V2']);
  return { status: 'OK', izinGambarUmum: !!izinkan };
}

function hapusBarisMaster(pin, sheetName, rowIndex) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'PIN Admin tidak valid.' };
  var sh = ss.getSheetByName(sheetName);
  if (sh && Number(rowIndex) >= 2) {
    sh.deleteRow(Number(rowIndex));
  }
  hapusCacheKeys(['AUTH_V2', 'SISWA_DATA_V2']);
  var siswaData = ambilSemuaDataSiswaDanMapCached(ss);
  return {
    status: 'OK',
    daftarGuru: ambilDaftarGuru(ss),
    daftarSiswa: siswaData.list,
    siswaMap: siswaData.map
  };
}

function getAdminTablesData(pin) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'PIN Admin tidak valid.' };
  bersihkanCacheSiswa();
  bersihkanCachePaketDanSoal(null);
  var siswaData = ambilSemuaDataSiswaDanMapCached(ss);
  var auth = ambilDataAuthPanelCached(ss);
  var branding = ambilKonfigurasiSekolahCached(ss);
  return {
    status: 'OK',
    branding: branding,
    daftarGuru: auth.guruList,
    izinGambarUmum: !!auth.izinGambarUmum,
    daftarSiswa: siswaData.list,
    siswaMap: siswaData.map,
    daftarPaket: ambilDaftarPaketUjianCached(ss)
  };
}

function simpanPengaturanAdmin(pin, config) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'PIN Admin tidak valid.' };
  var sh = ss.getSheetByName('Pengaturan');
  var mapKey = {
    'NAMA_INSTANSI': config.namaInstansi,
    'SUBJUDUL_HEADER': config.subjudulHeader,
    'LOGO_URL': config.logoUrl,
    'JUDUL_UJIAN': config.judulUjian,
    'TOKEN_DEFAULT': config.token,
    'DURASI_DEFAULT': config.durasi,
    'TAMPILKAN_NILAI': config.tampilkanNilai ? 'YA' : 'TIDAK',
    'TEMPLATE_NO_PESERTA': config.templateNoPeserta || 'CBT-{NO}'
  };

  var rows = sh.getLastRow() >= 2 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
  for (var k in mapKey) {
    var ketemu = false;
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toUpperCase() === k) {
        sh.getRange(i + 2, 2).setValue(mapKey[k]);
        ketemu = true;
        break;
      }
    }
    if (!ketemu) sh.appendRow([k, mapKey[k]]);
  }
  hapusCacheKeys(['BRANDING_V2']);
  return { status: 'OK', message: 'Pengaturan Sekolah Tersimpan!' };
}

// =========================================================================
// PAKET UJIAN, JADWAL PELAKSANAAN, TOKEN & SOAL (+ GAMBAR PER SOAL)
// =========================================================================
function formatIsoDateTimeLocal(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm");
  }
  var s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s)) return s.slice(0, 16);
  var d = new Date(s);
  if (!isNaN(d.getTime())) {
    return Utilities.formatDate(d, 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm");
  }
  return '';
}

function parseJadwalToMillis(isoStr) {
  var s = String(isoStr || '').trim();
  if (!s) return null;
  var m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (m) {
    var dt = new Date(s + ':00+07:00');
    if (!isNaN(dt.getTime())) return dt.getTime();
  }
  var fallback = new Date(s);
  return isNaN(fallback.getTime()) ? null : fallback.getTime();
}

function formatTampilJadwalWib(isoStr) {
  var ms = parseJadwalToMillis(isoStr);
  if (!ms) return '-';
  return Utilities.formatDate(new Date(ms), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm') + ' WIB';
}

function hitungJumlahSoalPerPaket(ss) {
  var sh = ss.getSheetByName('Soal');
  var counts = {};
  if (!sh || sh.getLastRow() < 2) return counts;
  var data = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = 0; i < data.length; i++) {
    var kode = String(data[i][0] || '').trim();
    if (kode) counts[kode] = (counts[kode] || 0) + 1;
  }
  return counts;
}

function ambilDaftarPaketUjianCached(ss) {
  var cached = bacaCacheJson('PAKET_LIST_V3');
  if (cached) return cached;

  var sh = ss.getSheetByName('PaketUjian');
  var list = [];
  if (sh && sh.getLastRow() >= 2) {
    var lastCol = Math.max(sh.getLastColumn(), 10);
    var counts = hitungJumlahSoalPerPaket(ss);
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
    for (var i = 0; i < data.length; i++) {
      if (!data[i][0]) continue;
      var kode = String(data[i][0]).trim();
      var wMulai = formatIsoDateTimeLocal(data[i][8]);
      var wSelesai = formatIsoDateTimeLocal(data[i][9]);
      list.push({
        rowIndex: i + 2,
        kodePaket: kode,
        judul: String(data[i][1] || '').trim(),
        mapel: String(data[i][2] || '').trim(),
        targetKelas: String(data[i][3] || '').trim(),
        token: String(data[i][4] || '').trim().toUpperCase(),
        durasi: Number(data[i][5]) || 60,
        nipGuru: String(data[i][6] || '').trim(),
        namaGuru: String(data[i][7] || '').trim(),
        waktuMulai: wMulai,
        waktuSelesai: wSelesai,
        jadwalLabel: (wMulai || wSelesai)
          ? (formatTampilJadwalWib(wMulai) + ' s/d ' + formatTampilJadwalWib(wSelesai))
          : 'Bebas (Kapan Saja)',
        jumlahSoal: counts[kode] || 0
      });
    }
  }
  simpanCacheJson('PAKET_LIST_V3', list, CACHE_TTL_SECONDS);
  return list;
}

function simpanPaketUjianBaru(pin, p) {
  var ss = getSpreadsheetUtama();
  var user = identifikasiPenggunaPanel(ss, pin, p.namaGuru);
  if (!user) return { status: 'ERROR', message: 'PIN Panel tidak valid.' };

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(15000);
  try {
    var sh = ss.getSheetByName('PaketUjian');
    if (sh.getLastColumn() < 10) {
      sh.getRange(1, 9, 1, 2).setValues([['Waktu Mulai', 'Waktu Selesai']]);
    }

    var tokenBaru = String(p.token || '').trim().toUpperCase();
    var wMulai = String(p.waktuMulai || '').trim();
    var wSelesai = String(p.waktuSelesai || '').trim();

    if (wMulai && wSelesai) {
      var msM = parseJadwalToMillis(wMulai);
      var msS = parseJadwalToMillis(wSelesai);
      if (msM && msS && msS <= msM) {
        return { status: 'ERROR', message: 'Waktu Selesai Ujian harus lebih akhir daripada Waktu Mulai Ujian!' };
      }
    }

    var daftarLama = ambilDaftarPaketUjianCached(ss);
    for (var t = 0; t < daftarLama.length; t++) {
      if (daftarLama[t].token === tokenBaru && String(daftarLama[t].rowIndex) !== String(p.rowIndex || '')) {
        return { status: 'ERROR', message: 'Token "' + tokenBaru + '" sudah digunakan paket ujian lain. Gunakan token lain!' };
      }
    }

    if (p.rowIndex) {
      if (p.kodePaket && user.role !== 'ADMIN') {
        var cek = cekHakAksesPaket(ss, pin, p.kodePaket, p.namaGuru);
        if (!cek.ok) return { status: 'ERROR', message: cek.message };
      }
      sh.getRange(Number(p.rowIndex), 2, 1, 5).setValues([[
        p.judul, p.mapel, p.targetKelas, tokenBaru, Number(p.durasi) || 60
      ]]);
      sh.getRange(Number(p.rowIndex), 9, 1, 2).setNumberFormat('@').setValues([[wMulai, wSelesai]]);
    } else {
      var kodeBaru = 'PKT-' + new Date().getTime().toString().slice(-6);
      var nextRow = sh.getLastRow() + 1;
      var nipPembuat = (user.role === 'GURU') ? (user.nip || p.nipGuru || 'UMUM') : (p.nipGuru || 'ADMIN');
      var namaPembuat = (user.role === 'GURU') ? (p.namaGuru || user.nama) : (p.namaGuru || 'Administrator');

      sh.getRange(nextRow, 1, 1, 8).setValues([[
        kodeBaru, p.judul, p.mapel, p.targetKelas, tokenBaru, Number(p.durasi) || 60, nipPembuat, namaPembuat
      ]]);
      sh.getRange(nextRow, 9, 1, 2).setNumberFormat('@').setValues([[wMulai, wSelesai]]);
    }

    bersihkanCachePaketDanSoal(p.kodePaket);
    return { status: 'OK', message: 'Paket Ujian, Jadwal & Token berhasil disimpan!', daftarPaket: ambilDaftarPaketUjianCached(ss) };
  } finally {
    if (locked) lock.releaseLock();
  }
}

function hapusPaketUjianWeb(pin, rowIndex, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var user = identifikasiPenggunaPanel(ss, pin, namaGuruHint);
  if (!user) return { status: 'ERROR', message: 'PIN Panel tidak valid.' };

  var sh = ss.getSheetByName('PaketUjian');
  if (sh && Number(rowIndex) >= 2) {
    var kodePaket = String(sh.getRange(Number(rowIndex), 1).getValue() || '').trim();
    if (user.role !== 'ADMIN') {
      var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
      if (!cek.ok) return { status: 'ERROR', message: cek.message };
    }
    sh.deleteRow(Number(rowIndex));
  }
  bersihkanCachePaketDanSoal(null);
  return { status: 'OK', daftarPaket: ambilDaftarPaketUjianCached(ss) };
}

function getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  var list = [];
  if (sh && sh.getLastRow() >= 2) {
    var lastCol = Math.max(sh.getLastColumn(), 10);
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, lastCol).getValues();
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === String(kodePaket).trim()) {
        list.push({
          rowIndex: i + 2,
          kodePaket: String(data[i][0]).trim(),
          pertanyaan: String(data[i][1] || ''),
          opsiA: String(data[i][2] || ''),
          opsiB: String(data[i][3] || ''),
          opsiC: String(data[i][4] || ''),
          opsiD: String(data[i][5] || ''),
          opsiE: String(data[i][6] || ''),
          kunci: String(data[i][7] || 'A').trim().toUpperCase(),
          bobot: Number(data[i][8]) || 1,
          gambar: String(data[i][9] || '').trim()
        });
      }
    }
  }
  return { status: 'OK', soal: list, izinGambar: !!cek.user.izinGambar };
}

function simpanSoalDariWeb(pin, dataBaru) {
  var ss = getSpreadsheetUtama();
  if (!dataBaru.kodePaket) return { status: 'ERROR', message: 'Pilih atau buat Paket Ujian Anda terlebih dahulu!' };
  var cek = cekHakAksesPaket(ss, pin, dataBaru.kodePaket, dataBaru.namaGuru);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var gambarFinal = String(dataBaru.gambar || '').trim();
  if (gambarFinal && !cek.user.izinGambar) {
    return { status: 'ERROR', message: 'Anda belum diberi izin oleh Admin untuk menyisipkan gambar pada soal.' };
  }

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(15000);
  try {
    var sh = ss.getSheetByName('Soal');
    if (sh.getLastColumn() < 10) {
      sh.getRange(1, 10).setValue('Gambar');
    }
    sh.appendRow([
      dataBaru.kodePaket,
      dataBaru.pertanyaan,
      dataBaru.opsiA,
      dataBaru.opsiB,
      dataBaru.opsiC,
      dataBaru.opsiD,
      dataBaru.opsiE,
      String(dataBaru.kunci || 'A').toUpperCase(),
      Number(dataBaru.bobot) || 1,
      gambarFinal
    ]);
    bersihkanCachePaketDanSoal(dataBaru.kodePaket);
    var soalRes = getDaftarSoalPerPaket(pin, dataBaru.kodePaket, dataBaru.namaGuru);
    return {
      status: 'OK',
      message: 'Soal Tersimpan ke Paket Anda!',
      soal: soalRes.soal,
      daftarPaket: ambilDaftarPaketUjianCached(ss)
    };
  } finally {
    if (locked) lock.releaseLock();
  }
}

function updateGambarSatuSoalWeb(pin, rowIndex, gambarBaru, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  if (!cek.user.izinGambar) {
    return { status: 'ERROR', message: 'AKSES DITOLAK: Admin belum mengaktifkan izin menyisipkan gambar untuk akun Anda.' };
  }

  var sh = ss.getSheetByName('Soal');
  if (sh.getLastColumn() < 10) {
    sh.getRange(1, 10).setValue('Gambar');
  }
  sh.getRange(Number(rowIndex), 10).setValue(String(gambarBaru || '').trim());
  bersihkanCachePaketDanSoal(kodePaket);

  var res = getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint);
  res.message = gambarBaru ? 'Gambar berhasil disisipkan pada soal!' : 'Gambar berhasil dihapus dari soal!';
  return res;
}

function updateKunciBobotSoalWeb(pin, rowIndex, kunciBaru, bobotBaru, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  sh.getRange(Number(rowIndex), 8, 1, 2).setValues([[String(kunciBaru).toUpperCase(), Number(bobotBaru) || 1]]);
  bersihkanCachePaketDanSoal(kodePaket);
  return getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint);
}

function updateBobotMassalPaketWeb(pin, kodePaket, bobotBaru, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  if (sh && sh.getLastRow() >= 2) {
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === String(kodePaket).trim()) {
        sh.getRange(i + 2, 9).setValue(Number(bobotBaru) || 1);
      }
    }
  }
  bersihkanCachePaketDanSoal(kodePaket);
  var res = getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint);
  res.message = 'Bobot seluruh soal pada paket ini berhasil diubah menjadi ' + bobotBaru;
  return res;
}

function hapusSatuSoalWeb(pin, rowIndex, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  if (sh && Number(rowIndex) >= 2) sh.deleteRow(Number(rowIndex));
  bersihkanCachePaketDanSoal(kodePaket);
  var res = getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint);
  res.daftarPaket = ambilDaftarPaketUjianCached(ss);
  return res;
}

function hapusSoalPerPaket(pin, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  if (sh && sh.getLastRow() >= 2) {
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var i = data.length - 1; i >= 0; i--) {
      if (String(data[i][0]).trim() === String(kodePaket).trim()) {
        sh.deleteRow(i + 2);
      }
    }
  }
  bersihkanCachePaketDanSoal(kodePaket);
  return { status: 'OK', message: 'Seluruh soal pada paket ini telah dikosongkan.', soal: [], daftarPaket: ambilDaftarPaketUjianCached(ss) };
}

// =========================================================================
// PARSER & UPLOAD FILE WORD (.DOCX), EXCEL (.XLSX), CSV (DRIVE API V3)
// =========================================================================
function bacaBarisDariGoogleDoc(doc) {
  var body = doc.getBody();
  var total = body.getNumChildren();
  var barisTeks = [];
  var opsiCounter = 0;
  var hurufOpsi = ['A', 'B', 'C', 'D', 'E'];

  for (var i = 0; i < total; i++) {
    var el = body.getChild(i);
    var tipe = el.getType();
    if (tipe === DocumentApp.ElementType.PARAGRAPH) {
      var pText = el.asParagraph().getText().trim();
      if (pText) {
        opsiCounter = 0;
        barisTeks.push(pText);
      }
    } else if (tipe === DocumentApp.ElementType.LIST_ITEM) {
      var li = el.asListItem();
      var liText = li.getText().trim();
      if (!liText) continue;
      var glyph = li.getGlyphType();
      var isHuruf = (glyph === DocumentApp.GlyphType.LATIN_UPPER || glyph === DocumentApp.GlyphType.LATIN_LOWER);
      if (isHuruf && opsiCounter < 5 && !/^[A-E][\.\)]\s*/i.test(liText)) {
        barisTeks.push(hurufOpsi[opsiCounter] + '. ' + liText);
        opsiCounter++;
      } else {
        opsiCounter = 0;
        barisTeks.push(liText);
      }
    }
  }
  return barisTeks.join('\n');
}

function ekstrakDanSimpanSoalDariTeks(sh, kodePaket, rawText) {
  var normalized = String(rawText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\s+([A-E][\.\)])\s+/g, '\n$1 ');

  var lines = normalized.split('\n');
  var listSoal = [];
  var cur = null;

  function simpanCur() {
    if (cur && cur.pertanyaan && (cur.A || cur.B)) {
      listSoal.push(cur);
    }
  }

  for (var i = 0; i < lines.length; i++) {
    var line = lines[i].trim();
    if (!line) continue;

    if (/^(Jawaban|Kunci)\s*[:\-]\s*/i.test(line)) {
      if (cur) {
        var huruf = line.replace(/^(Jawaban|Kunci)\s*[:\-]\s*/i, '').trim().toUpperCase().charAt(0);
        if (['A', 'B', 'C', 'D', 'E'].indexOf(huruf) !== -1) {
          cur.kunci = huruf;
        }
        simpanCur();
        cur = null;
      }
      continue;
    }

    if (/^[A-E][\.\)]\s*/i.test(line)) {
      if (!cur) continue;
      var optLetter = line.charAt(0).toUpperCase();
      var optText = line.replace(/^[A-E][\.\)]\s*/i, '').trim();
      cur[optLetter] = optText;
      cur.lastField = optLetter;
      continue;
    }

    if (/^\d+[\.\)]\s+/.test(line)) {
      simpanCur();
      cur = {
        pertanyaan: line.replace(/^\d+[\.\)]\s+/, '').trim(),
        A: '', B: '', C: '', D: '', E: '',
        kunci: 'A',
        lastField: 'pertanyaan'
      };
      continue;
    }

    if (!cur) {
      cur = {
        pertanyaan: line,
        A: '', B: '', C: '', D: '', E: '',
        kunci: 'A',
        lastField: 'pertanyaan'
      };
    } else if (cur.lastField === 'pertanyaan' && !cur.A) {
      if (cur.pertanyaan.length > 10 && i + 1 < lines.length && /^B[\.\)]\s*/i.test(lines[i + 1].trim())) {
        cur.A = line;
        cur.lastField = 'A';
      } else {
        cur.pertanyaan += ' ' + line;
      }
    } else if (['A', 'B', 'C', 'D', 'E'].indexOf(cur.lastField) !== -1) {
      cur[cur.lastField] += ' ' + line;
    }
  }
  simpanCur();

  for (var s = 0; s < listSoal.length; s++) {
    var item = listSoal[s];
    sh.appendRow([
      kodePaket,
      item.pertanyaan,
      item.A,
      item.B,
      item.C,
      item.D,
      item.E,
      item.kunci,
      1,
      ''
    ]);
  }
  return listSoal.length;
}

function uploadDanImportFileLokal(pin, fileName, mimeType, base64Data, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  if (!kodePaket) return { status: 'ERROR', message: 'Pilih atau buat Paket Ujian Anda terlebih dahulu!' };
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  var namaLower = String(fileName || '').toLowerCase();
  var jumlahMasuk = 0;

  if (namaLower.endsWith('.csv')) {
    var csvText = Utilities.newBlob(Utilities.base64Decode(base64Data)).getDataAsString();
    var rows = Utilities.parseCsv(csvText);
    for (var i = 1; i < rows.length; i++) {
      if (!rows[i][0]) continue;
      sh.appendRow([
        kodePaket, rows[i][0], rows[i][1] || '', rows[i][2] || '', rows[i][3] || '',
        rows[i][4] || '', rows[i][5] || '', String(rows[i][6] || 'A').trim().toUpperCase(), Number(rows[i][7]) || 1, rows[i][8] || ''
      ]);
      jumlahMasuk++;
    }
  } else if (namaLower.endsWith('.docx') || namaLower.endsWith('.doc')) {
    var blobDoc = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
    var resourceDoc = {
      name: 'TEMP_DOC_' + fileName,
      mimeType: MimeType.GOOGLE_DOCS
    };
    var tempDocFile = Drive.Files.create(resourceDoc, blobDoc);
    var doc = DocumentApp.openById(tempDocFile.id);
    var teksLengkap = bacaBarisDariGoogleDoc(doc);

    jumlahMasuk = ekstrakDanSimpanSoalDariTeks(sh, kodePaket, teksLengkap);
    DriveApp.getFileById(tempDocFile.id).setTrashed(true);
  } else if (namaLower.endsWith('.xlsx') || namaLower.endsWith('.xls')) {
    var blobXls = Utilities.newBlob(Utilities.base64Decode(base64Data), mimeType, fileName);
    var resourceXls = {
      name: 'TEMP_XLS_' + fileName,
      mimeType: MimeType.GOOGLE_SHEETS
    };
    var tempXlsFile = Drive.Files.create(resourceXls, blobXls);
    var tempSs = SpreadsheetApp.openById(tempXlsFile.id);
    var tempData = tempSs.getSheets()[0].getDataRange().getValues();
    for (var r = 1; r < tempData.length; r++) {
      if (!tempData[r][0]) continue;
      sh.appendRow([
        kodePaket, tempData[r][0], tempData[r][1] || '', tempData[r][2] || '', tempData[r][3] || '',
        tempData[r][4] || '', tempData[r][5] || '', String(tempData[r][6] || 'A').trim().toUpperCase(), Number(tempData[r][7]) || 1, tempData[r][8] || ''
      ]);
      jumlahMasuk++;
    }
    DriveApp.getFileById(tempXlsFile.id).setTrashed(true);
  } else {
    return { status: 'ERROR', message: 'Format file tidak didukung. Gunakan .docx, .xlsx, atau .csv.' };
  }

  bersihkanCachePaketDanSoal(kodePaket);
  var res = getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint);
  res.message = 'Berhasil mengimpor ' + jumlahMasuk + ' butir soal lengkap dengan opsi A-E dari "' + fileName + '".';
  res.daftarPaket = ambilDaftarPaketUjianCached(ss);
  return res;
}

function importSoalDariWeb(pin, jenis, url, modeGform, kodePaket, namaGuruHint) {
  var ss = getSpreadsheetUtama();
  if (!kodePaket) return { status: 'ERROR', message: 'Pilih atau buat Paket Ujian Anda terlebih dahulu!' };
  var cek = cekHakAksesPaket(ss, pin, kodePaket, namaGuruHint);
  if (!cek.ok) return { status: 'ERROR', message: cek.message };

  var sh = ss.getSheetByName('Soal');
  var match = String(url).match(/[-\w]{25,}/);
  if (!match) return { status: 'ERROR', message: 'Link URL Google tidak valid.' };
  var fileId = match[0];
  var jumlah = 0;

  if (jenis === 'SHEETS') {
    var extSs = SpreadsheetApp.openById(fileId);
    var rows = extSs.getSheets()[0].getDataRange().getValues();
    for (var i = 1; i < rows.length; i++) {
      if (!rows[i][0]) continue;
      sh.appendRow([
        kodePaket, rows[i][0], rows[i][1] || '', rows[i][2] || '', rows[i][3] || '',
        rows[i][4] || '', rows[i][5] || '', String(rows[i][6] || 'A').trim().toUpperCase(), Number(rows[i][7]) || 1, rows[i][8] || ''
      ]);
      jumlah++;
    }
  } else if (jenis === 'DOCS') {
    var doc = DocumentApp.openById(fileId);
    var teksLengkap = bacaBarisDariGoogleDoc(doc);
    jumlah = ekstrakDanSimpanSoalDariTeks(sh, kodePaket, teksLengkap);
  }

  bersihkanCachePaketDanSoal(kodePaket);
  var res = getDaftarSoalPerPaket(pin, kodePaket, namaGuruHint);
  res.message = 'Berhasil mengimpor ' + jumlah + ' soal lengkap dengan opsi A-E.';
  res.daftarPaket = ambilDaftarPaketUjianCached(ss);
  return res;
}

// =========================================================================
// CACHE SOAL & KUNCI JAWABAN UNTUK 250+ SISWA SERENTAK
// =========================================================================
function ambilPaketSoalDanKunciCached(ss, kodePaket) {
  var keySiswa = 'SOAL_SISWA_' + kodePaket;
  var keyKunci = 'KUNCI_PAKET_' + kodePaket;

  var cachedSoal = bacaCacheJson(keySiswa);
  var cachedKunci = bacaCacheJson(keyKunci);
  if (cachedSoal && cachedKunci) {
    return { soalSiswa: cachedSoal, mapKunci: cachedKunci };
  }

  var shSoal = ss.getSheetByName('Soal');
  var soalSiswa = [];
  var mapKunci = {};

  if (shSoal && shSoal.getLastRow() >= 2) {
    var lastCol = Math.max(shSoal.getLastColumn(), 10);
    var rowsSoal = shSoal.getRange(2, 1, shSoal.getLastRow() - 1, lastCol).getValues();
    for (var s = 0; s < rowsSoal.length; s++) {
      if (String(rowsSoal[s][0]).trim() === String(kodePaket).trim()) {
        var idSoal = 'S_' + (s + 2);
        soalSiswa.push({
          id: idSoal,
          pertanyaan: String(rowsSoal[s][1] || ''),
          gambar: String(rowsSoal[s][9] || '').trim(),
          opsi: {
            A: String(rowsSoal[s][2] || ''),
            B: String(rowsSoal[s][3] || ''),
            C: String(rowsSoal[s][4] || ''),
            D: String(rowsSoal[s][5] || ''),
            E: String(rowsSoal[s][6] || '')
          }
        });
        mapKunci[idSoal] = {
          kunci: String(rowsSoal[s][7] || 'A').trim().toUpperCase(),
          bobot: Number(rowsSoal[s][8]) || 1
        };
      }
    }
  }

  simpanCacheJson(keySiswa, soalSiswa, CACHE_TTL_SECONDS);
  simpanCacheJson(keyKunci, mapKunci, CACHE_TTL_SECONDS);
  return { soalSiswa: soalSiswa, mapKunci: mapKunci };
}

// =========================================================================
// MONITORING SESI UJIAN BERJALAN, PERINTAH ADMIN & PESAN KECURANGAN
// =========================================================================
function catatSesiAktifSiswa(ss, dataSesi) {
  var sh = ss.getSheetByName('SesiAktif');
  if (!sh) return;
  var kunci = dataSesi.nisn + '_' + dataSesi.kodePaket;
  var waktuStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');

  var lock = LockService.getScriptLock();
  var locked = lock.tryLock(10000);
  try {
    var lastRow = sh.getLastRow();
    var foundRow = -1;
    if (lastRow >= 2) {
      var keys = sh.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < keys.length; i++) {
        if (String(keys[i][0]).trim() === kunci) {
          foundRow = i + 2;
          break;
        }
      }
    }
    if (foundRow >= 2) {
      sh.getRange(foundRow, 2, 1, 10).setValues([[
        dataSesi.nisn, dataSesi.nama, dataSesi.kelas, dataSesi.jurusan,
        dataSesi.kodePaket, dataSesi.judulUjian, waktuStr, 0, 'BERJALAN', ''
      ]]);
    } else {
      sh.appendRow([
        kunci, dataSesi.nisn, dataSesi.nama, dataSesi.kelas, dataSesi.jurusan,
        dataSesi.kodePaket, dataSesi.judulUjian, waktuStr, 0, 'BERJALAN', ''
      ]);
    }
  } finally {
    if (locked) lock.releaseLock();
  }
}

function hapusSesiAktifSiswa(ss, nisn, kodePaket) {
  var sh = ss.getSheetByName('SesiAktif');
  if (!sh || sh.getLastRow() < 2) return;
  var kunci = String(nisn).trim() + '_' + String(kodePaket).trim();
  var keys = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
  for (var i = keys.length - 1; i >= 0; i--) {
    if (String(keys[i][0]).trim() === kunci) {
      sh.deleteRow(i + 2);
    }
  }
  hapusCacheKeys(['CMD_SESI_' + kunci]);
}

function getDaftarSesiAktifAdmin(pin) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'Akses ditolak! Khusus Admin.' };
  var sh = ss.getSheetByName('SesiAktif');
  var list = [];
  if (sh && sh.getLastRow() >= 2) {
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, 11).getValues();
    for (var i = 0; i < data.length; i++) {
      if (!data[i][0]) continue;
      list.push({
        rowIndex: i + 2,
        kunciSesi: String(data[i][0] || ''),
        nisn: String(data[i][1] || ''),
        nama: String(data[i][2] || ''),
        kelas: String(data[i][3] || ''),
        jurusan: String(data[i][4] || ''),
        kodePaket: String(data[i][5] || ''),
        judulUjian: String(data[i][6] || ''),
        waktuMulai: String(data[i][7] || ''),
        pelanggaran: Number(data[i][8]) || 0,
        perintah: String(data[i][9] || 'BERJALAN'),
        pesanAdmin: String(data[i][10] || '')
      });
    }
  }
  return { status: 'OK', sesi: list };
}

function kirimPerintahAdminKeSiswa(pin, kunciSesi, jenisPerintah, pesanTeks) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) return { status: 'ERROR', message: 'PIN Admin tidak valid.' };

  var sh = ss.getSheetByName('SesiAktif');
  var payloadCmd = {
    perintah: jenisPerintah,
    pesan: String(pesanTeks || '').trim(),
    ts: new Date().getTime()
  };

  if (jenisPerintah === 'PAKSA_SELESAI_SEMUA') {
    if (sh && sh.getLastRow() >= 2) {
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < rows.length; i++) {
        var k = String(rows[i][0] || '').trim();
        if (k) {
          sh.getRange(i + 2, 10, 1, 2).setValues([['PAKSA_SELESAI', payloadCmd.pesan || 'Ujian diakhiri serentak oleh Admin.']]);
          simpanCacheJson('CMD_SESI_' + k, {
            perintah: 'PAKSA_SELESAI',
            pesan: payloadCmd.pesan || 'Ujian diakhiri serentak oleh Admin.',
            ts: payloadCmd.ts
          }, 600);
        }
      }
    }
    return { status: 'OK', message: 'Perintah SELESAI SERENTAK telah dikirim ke seluruh siswa yang sedang ujian!' };
  }

  if (sh && sh.getLastRow() >= 2) {
    var keys = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
    for (var j = 0; j < keys.length; j++) {
      if (String(keys[j][0]).trim() === String(kunciSesi).trim()) {
        sh.getRange(j + 2, 10, 1, 2).setValues([[jenisPerintah, payloadCmd.pesan]]);
        break;
      }
    }
  }

  simpanCacheJson('CMD_SESI_' + kunciSesi, payloadCmd, 600);
  return {
    status: 'OK',
    message: (jenisPerintah === 'PAKSA_SELESAI')
      ? 'Perintah paksa selesai telah dikirim ke perangkat siswa.'
      : 'Peringatan kecurangan & alarm telah dikirim ke perangkat siswa.'
  };
}

function cekStatusSesiSiswa(nisn, kodePaket, pelanggaranSekarang) {
  var kunci = String(nisn).trim() + '_' + String(kodePaket).trim();
  var cmd = bacaCacheJson('CMD_SESI_' + kunci);

  if (Number(pelanggaranSekarang) > 0) {
    var lastSentKey = 'PLG_SYNC_' + kunci;
    var lastSent = bacaCacheJson(lastSentKey) || 0;
    if (Number(pelanggaranSekarang) > Number(lastSent)) {
      simpanCacheJson(lastSentKey, Number(pelanggaranSekarang), 1800);
      try {
        var ss = getSpreadsheetUtama();
        var sh = ss.getSheetByName('SesiAktif');
        if (sh && sh.getLastRow() >= 2) {
          var keys = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues();
          for (var i = 0; i < keys.length; i++) {
            if (String(keys[i][0]).trim() === kunci) {
              sh.getRange(i + 2, 9).setValue(Number(pelanggaranSekarang));
              break;
            }
          }
        }
      } catch (e) {}
    }
  }

  if (cmd && cmd.perintah === 'PERINGATAN_CURANG') {
    hapusCacheKeys(['CMD_SESI_' + kunci]);
  }
  return cmd || { perintah: 'BERJALAN', pesan: '' };
}

// =========================================================================
// VALIDASI LOGIN SISWA (CEK BLOKIR, TOKEN, JADWAL MULAI/SELESAI & SOAL)
// =========================================================================
function getExamData(nisn, nama, kelas, jurusan, token) {
  var ss = getSpreadsheetUtama();
  var nisnClean = String(nisn || '').trim();
  var nisnTanpaNol = nisnClean.replace(/^0+/, '');
  var tokenClean = String(token || '').trim().toUpperCase();

  var namaFinal = String(nama || '').trim();
  var kelasFinal = String(kelas || '').trim();
  var jurusanFinal = String(jurusan || '').trim();

  var siswaData = ambilSemuaDataSiswaDanMapCached(ss);
  var profilSiswa = siswaData.map[nisnClean] || (nisnTanpaNol ? siswaData.map[nisnTanpaNol] : null);

  if (profilSiswa) {
    if (String(profilSiswa.akses || 'AKTIF').toUpperCase() === 'NONAKTIF') {
      return {
        status: 'ERROR',
        message: 'AKSES DITOLAK: Akun Anda sedang dinonaktifkan / diblokir oleh Admin. Silakan hubungi Panitia Ujian.'
      };
    }
    if (profilSiswa.nama) namaFinal = profilSiswa.nama;
    if (profilSiswa.kelas) kelasFinal = profilSiswa.kelas;
    if (profilSiswa.jurusan) jurusanFinal = profilSiswa.jurusan;
  }

  var paketList = ambilDaftarPaketUjianCached(ss);
  var paketCocok = null;
  for (var p = 0; p < paketList.length; p++) {
    if (paketList[p].token === tokenClean) {
      paketCocok = paketList[p];
      break;
    }
  }

  if (!paketCocok) {
    return { status: 'ERROR', message: 'Token Ujian "' + tokenClean + '" tidak ditemukan atau salah!' };
  }

  var sekarangMs = new Date().getTime();
  var mulaiMs = parseJadwalToMillis(paketCocok.waktuMulai);
  var selesaiMs = parseJadwalToMillis(paketCocok.waktuSelesai);

  if (mulaiMs && sekarangMs < mulaiMs) {
    return {
      status: 'ERROR',
      message: 'UJIAN BELUM DIMULAI!\nJadwal pelaksanaan "' + paketCocok.judul + '" dimulai pada:\n' + formatTampilJadwalWib(paketCocok.waktuMulai)
    };
  }
  if (selesaiMs && sekarangMs > selesaiMs) {
    return {
      status: 'ERROR',
      message: 'WAKTU UJIAN SUDAH BERAKHIR!\nJadwal pelaksanaan "' + paketCocok.judul + '" telah ditutup pada:\n' + formatTampilJadwalWib(paketCocok.waktuSelesai)
    };
  }

  var cacheSubmitKey = 'SUBMITTED_' + paketCocok.kodePaket + '_' + (nisnTanpaNol || nisnClean);
  if (bacaCacheJson(cacheSubmitKey)) {
    return { status: 'ERROR', message: 'Anda sudah mengumpulkan jawaban untuk ujian "' + paketCocok.judul + '".' };
  }

  var shHasil = ss.getSheetByName('Hasil');
  if (shHasil && shHasil.getLastRow() >= 2) {
    var rowsHasil = shHasil.getRange(2, 2, shHasil.getLastRow() - 1, 5).getValues();
    for (var h = 0; h < rowsHasil.length; h++) {
      var hNisn = String(rowsHasil[h][0] || '').trim();
      var hKode = String(rowsHasil[h][4] || '').trim();
      if ((hNisn === nisnClean || (nisnTanpaNol && hNisn.replace(/^0+/, '') === nisnTanpaNol)) && hKode === paketCocok.kodePaket) {
        simpanCacheJson(cacheSubmitKey, true, CACHE_TTL_SECONDS);
        return { status: 'ERROR', message: 'Anda sudah mengumpulkan jawaban untuk ujian "' + paketCocok.judul + '".' };
      }
    }
  }

  var paketSoalObj = ambilPaketSoalDanKunciCached(ss, paketCocok.kodePaket);
  var soalList = paketSoalObj.soalSiswa;

  if (!soalList || !soalList.length) {
    return { status: 'ERROR', message: 'Naskah soal untuk paket "' + paketCocok.judul + '" belum tersedia.' };
  }

  var durasiDetik = (Number(paketCocok.durasi) || 60) * 60;
  if (selesaiMs) {
    var sisaJadwalDetik = Math.floor((selesaiMs - sekarangMs) / 1000);
    if (sisaJadwalDetik > 0 && sisaJadwalDetik < durasiDetik) {
      durasiDetik = sisaJadwalDetik;
    }
  }

  catatSesiAktifSiswa(ss, {
    nisn: nisnClean,
    nama: namaFinal,
    kelas: kelasFinal,
    jurusan: jurusanFinal,
    kodePaket: paketCocok.kodePaket,
    judulUjian: paketCocok.judul
  });

  return {
    status: 'OK',
    kodePaket: paketCocok.kodePaket,
    judul: paketCocok.judul,
    durasiDetik: durasiDetik,
    namaSiswa: namaFinal,
    kelasSiswa: kelasFinal,
    jurusanSiswa: jurusanFinal,
    soal: soalList
  };
}

// =========================================================================
// SUBMIT JAWABAN DENGAN LOCKSERVICE
// =========================================================================
function submitUjian(payload) {
  var ss = getSpreadsheetUtama();

  var paketSoalObj = ambilPaketSoalDanKunciCached(ss, payload.kodePaket);
  var mapKunci = paketSoalObj.mapKunci || {};
  var totalBobot = 0;
  var bobotBenar = 0;

  for (var idSoal in mapKunci) {
    var info = mapKunci[idSoal];
    totalBobot += info.bobot;
    if (payload.jawaban && payload.jawaban[idSoal] === info.kunci) {
      bobotBenar += info.bobot;
    }
  }

  var nilaiAkhir = totalBobot > 0 ? Math.round((bobotBenar / totalBobot) * 10000) / 100 : 0;
  var waktuStr = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'dd/MM/yyyy HH:mm:ss');
  var cfg = ambilKonfigurasiSekolahCached(ss);

  var lock = LockService.getScriptLock();
  var berhasilLock = lock.tryLock(25000);

  try {
    var nisnClean = String(payload.nisn || '').trim();
    var nisnTanpaNol = nisnClean.replace(/^0+/, '');
    var cacheSubmitKey = 'SUBMITTED_' + payload.kodePaket + '_' + (nisnTanpaNol || nisnClean);

    if (bacaCacheJson(cacheSubmitKey)) {
      hapusSesiAktifSiswa(ss, nisnClean, payload.kodePaket);
      return {
        status: 'OK',
        nilai: nilaiAkhir,
        tampilkanNilai: cfg.tampilkanNilai
      };
    }

    var shHasil = ss.getSheetByName('Hasil');
    shHasil.appendRow([
      waktuStr,
      nisnClean,
      payload.nama,
      payload.kelas,
      payload.jurusan,
      payload.kodePaket,
      payload.judulUjian,
      nilaiAkhir,
      payload.pelanggaran || 0,
      payload.statusUjian || 'SELESAI'
    ]);

    simpanCacheJson(cacheSubmitKey, true, CACHE_TTL_SECONDS);
    hapusSesiAktifSiswa(ss, nisnClean, payload.kodePaket);

    var siswaData = ambilSemuaDataSiswaDanMapCached(ss);
    var profil = siswaData.map[nisnClean] || (nisnTanpaNol ? siswaData.map[nisnTanpaNol] : null);
    if (profil && profil.rowIndex >= 2) {
      var shSiswa = ss.getSheetByName('DataSiswa');
      if (shSiswa) {
        shSiswa.getRange(profil.rowIndex, 5).setValue('Sudah Ujian');
      }
    }
  } finally {
    if (berhasilLock) {
      lock.releaseLock();
    }
  }

  return {
    status: 'OK',
    nilai: nilaiAkhir,
    tampilkanNilai: cfg.tampilkanNilai
  };
}

function getHasilUjianPanel(pin) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinPanel(ss, pin)) return { status: 'ERROR', message: 'PIN tidak valid.' };
  var sh = ss.getSheetByName('Hasil');
  var list = [];
  if (sh && sh.getLastRow() >= 2) {
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues();
    for (var i = 0; i < data.length; i++) {
      if (!data[i][1]) continue;
      list.push({
        rowIndex: i + 2,
        waktu: String(data[i][0] || ''),
        nisn: String(data[i][1] || ''),
        nama: String(data[i][2] || ''),
        kelas: String(data[i][3] || ''),
        jurusan: String(data[i][4] || ''),
        kodePaket: String(data[i][5] || ''),
        judulUjian: String(data[i][6] || ''),
        nilai: Number(data[i][7]) || 0,
        pelanggaran: Number(data[i][8]) || 0,
        status: String(data[i][9] || 'SELESAI')
      });
    }
  }
  return { status: 'OK', hasil: list };
}

function hapusSatuHasilWeb(pin, rowIndex, nisn) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) {
    return { status: 'ERROR', message: 'Akses ditolak! Hanya Admin yang dapat menghapus hasil ujian siswa.' };
  }
  var sh = ss.getSheetByName('Hasil');
  if (sh && Number(rowIndex) >= 2) {
    var kodePaket = String(sh.getRange(Number(rowIndex), 6).getValue() || '').trim();
    var nisnClean = String(nisn || '').trim();
    var nisnTanpaNol = nisnClean.replace(/^0+/, '');
    hapusCacheKeys(['SUBMITTED_' + kodePaket + '_' + (nisnTanpaNol || nisnClean)]);
    sh.deleteRow(Number(rowIndex));
  }
  return getHasilUjianPanel(pin);
}

function bersihkanHasilTerfilterWeb(pin, filterKelas) {
  var ss = getSpreadsheetUtama();
  if (!validasiPinAdmin(ss, pin)) {
    return { status: 'ERROR', message: 'Akses ditolak! Hanya Admin yang dapat membersihkan hasil ujian siswa.' };
  }
  var sh = ss.getSheetByName('Hasil');
  if (sh && sh.getLastRow() >= 2) {
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, 6).getValues();
    var cacheKeysToClear = [];
    for (var i = data.length - 1; i >= 0; i--) {
      var label = String(data[i][3] || '').trim() + ' - ' + String(data[i][4] || '').trim();
      if (filterKelas === 'SEMUA' || label === filterKelas) {
        var nisnClean = String(data[i][1] || '').trim();
        var nisnTanpaNol = nisnClean.replace(/^0+/, '');
        var kodePaket = String(data[i][5] || '').trim();
        cacheKeysToClear.push('SUBMITTED_' + kodePaket + '_' + (nisnTanpaNol || nisnClean));
        sh.deleteRow(i + 2);
      }
    }
    hapusCacheKeys(cacheKeysToClear);
  }
  var res = getHasilUjianPanel(pin);
  res.message = 'Data hasil ujian sesuai filter berhasil dibersihkan oleh Admin.';
  return res;
}