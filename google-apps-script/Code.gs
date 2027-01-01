/**
 * ============================================================================
 * SIPIKET — Google Apps Script Backend API
 * Aplikasi Buku Piket, Buku Tamu & Jadwal Piket
 * Pemerintah Kecamatan Cikancung, Kabupaten Bandung (Bandung BEDAS)
 * ============================================================================
 *
 * CARA DEPLOY:
 * 1. Buat Google Spreadsheet baru di Google Drive Anda.
 * 2. Klik menu: Ekstensi (Extensions) -> Apps Script.
 * 3. Hapus seluruh isi Code.gs lalu tempelkan seluruh kode ini.
 * 4. Simpan (Ctrl+S), pilih fungsi "setupSpreadsheet" di toolbar, lalu klik "Jalankan" (Run)
 *    untuk membuat 6 sheet otomatis beserta format header.
 * 5. Klik "Terapkan" (Deploy) -> "Deployment baru" (New deployment).
 *    - Jenis: Aplikasi web (Web app)
 *    - Jalankan sebagai: Saya (Me)
 *    - Yang memiliki akses: Siapa saja (Anyone)
 * 6. Salin URL Web App (/exec) dan masukkan ke menu Pengaturan di aplikasi SIPIKET.
 */

const SHEETS = {
  PIKET: 'Buku_Piket',
  TAMU: 'Buku_Tamu',
  JADWAL: 'Jadwal_Piket',
  ABSEN: 'Daftar_Hadir',
  USERS: 'Pengguna',
  SETTINGS: 'Pengaturan',
  LOGS: 'Audit_Logs'
};

const HEADERS = {
  Buku_Piket: [
    'id', 'tanggal', 'waktu', 'shift', 'petugas_id', 'petugas_nama',
    'unit_bidang', 'kategori', 'prioritas', 'lokasi', 'uraian_kejadian',
    'tindak_lanjut', 'status', 'verifikasi_oleh', 'verifikasi_waktu',
    'catatan_pj', 'created_at', 'updated_at',
    'area_kejadian', 'gps_lat', 'gps_lng', 'foto_dokumentasi'
  ],
  Buku_Tamu: [
    'id', 'tanggal', 'jam_masuk', 'jam_keluar', 'nama_tamu', 'instansi_asal',
    'no_hp', 'nik_identitas', 'tujuan_bidang', 'bertemu_dengan', 'keperluan',
    'jumlah_orang', 'status', 'catatan', 'dicatat_oleh', 'created_at', 'updated_at'
  ],
  Jadwal_Piket: [
    'id', 'tanggal', 'hari', 'shift', 'regu_kelompok', 'petugas_nama',
    'petugas_id', 'jabatan_unit', 'penanggung_jawab', 'status_tugas',
    'keterangan', 'meta_json', 'created_at', 'updated_at'
  ],
  Daftar_Hadir: [
    'id', 'tanggal', 'waktu_masuk', 'waktu_pulang', 'kelompok', 'user_id',
    'nama_petugas', 'jabatan', 'lat', 'lng', 'jarak_meter', 'akurasi_gps',
    'foto_selfie', 'status', 'catatan', 'created_at', 'updated_at'
  ],
  Pengguna: [
    'id', 'username', 'nama_lengkap', 'nip', 'jabatan', 'unit_bidang',
    'role', 'password_hash', 'face_descriptors_json', 'face_enrolled_at',
    'face_samples_count', 'aktif', 'last_login', 'created_at', 'updated_at'
  ],
  Pengaturan: ['key', 'value', 'updated_at'],
  Audit_Logs: [
    'id', 'timestamp', 'user_id', 'user_nama', 'role', 'aksi', 'modul', 'detail', 'metode_auth'
  ]
};

const DEFAULT_SETTINGS = {
  pemerintah_daerah: 'PEMERINTAH KABUPATEN BANDUNG',
  nama_instansi: 'KECAMATAN CIKANCUNG',
  alamat_instansi: 'Jl. Raya Cikancung No. 1, Kec. Cikancung, Kab. Bandung, Jawa Barat',
  telepon_instansi: '(022) 794xxxx | kec.cikancung@bandungkab.go.id',
  motto: 'Bandung BEDAS — Bangkit, Edukatif, Dinamis, Agamis, Sejahtera',
  nama_pimpinan: 'AL AZHAR',
  jabatan_pimpinan: 'CAMAT CIKANCUNG',
  nip_pimpinan: 'NIP. 19710526 200701 1 006',
  nama_kaunit: 'TATANG SUARSA, S.PD',
  jabatan_kaunit: 'KAUNIT POL PP CIKANCUNG',
  nip_kaunit: 'NIP. 19711127 199403 1 004',
  kantor_lat: '-6.9922',
  kantor_lng: '107.8275',
  kantor_radius_m: '100',
  jam_batas_absen: '08:00',
  alarm_aktif: 'true',
  face_threshold: '0.45',
  require_liveness: 'true',
  shift_list_json: JSON.stringify([
    'Kelompok 1 (PJ: BONDOD SANTOSO, S.IP)',
    'Kelompok 2 (PJ: MUTIA, SE)',
    'Kelompok 3 (PJ: PIPIT PUJIATI SOBARI, S.Sos, M.M)',
    'Kelompok 4 (PJ: IMAS MASITOH S)',
    'Kelompok 5 (PJ: DEDY CAHYADI, S.IP, M.M)',
    'Kelompok 6 (PJ: TATANG SUARSA, S.PD)'
  ]),
  jadwal_schema_note: 'Format Resmi 6 Kelompok Kecamatan Cikancung (Siklus 6 Hari)'
};

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam

/**
 * Jalankan fungsi ini satu kali dari editor Apps Script untuk membuat seluruh sheet otomatis.
 */
function setupSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HEADERS).forEach(function (sheetName) {
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    }
    const headers = HEADERS[sheetName];
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.getRange(1, 1, 1, headers.length)
        .setBackground('#0f3d3e')
        .setFontColor('#ffffff')
        .setFontWeight('bold')
        .setHorizontalAlignment('center');
      sheet.setFrozenRows(1);
    } else {
      // Auto-migrasi: tambahkan kolom header baru di kanan jika sheet lama belum memilikinya
      const existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
      const missing = headers.filter(function (h) { return existingHeaders.indexOf(h) < 0; });
      if (missing.length > 0) {
        const startCol = existingHeaders.length + 1;
        sheet.getRange(1, startCol, 1, missing.length).setValues([missing])
          .setBackground('#0f3d3e')
          .setFontColor('#ffffff')
          .setFontWeight('bold')
          .setHorizontalAlignment('center');
      }
    }
  });

  // Inisialisasi Pengaturan bawaan jika masih kosong
  const settingsSheet = ss.getSheetByName(SHEETS.SETTINGS);
  if (settingsSheet.getLastRow() <= 1) {
    const now = nowIso_();
    const rows = Object.keys(DEFAULT_SETTINGS).map(function (k) {
      return [k, DEFAULT_SETTINGS[k], now];
    });
    settingsSheet.getRange(2, 1, rows.length, 3).setValues(rows);
  }

  // Pastikan secret key HMAC tersedia di ScriptProperties
  getSecretKey_();
  return 'Setup SIPIKET Spreadsheet selesai! Semua 6 sheet siap digunakan.';
}

/**
 * HTTP GET handler: ping, status sistem, serta pengambilan data read-only bila dibutuhkan.
 */
function doGet(e) {
  try {
    ensureSheetsExist_();
    const params = (e && e.parameter) || {};
    const action = params.action || 'ping';

    if (action === 'ping' || action === 'bootstrap_status') {
      const users = readSheetAsObjects_(SHEETS.USERS);
      const settings = getSettingsMap_();
      const activeAdmins = users.filter(function (u) {
        return u.role === 'Admin' && String(u.aktif).toUpperCase() !== 'TIDAK';
      });
      const enrolledFacesCount = users.filter(function (u) {
        return String(u.aktif).toUpperCase() !== 'TIDAK' && Number(u.face_samples_count || 0) > 0;
      }).length;

      return jsonResponse_({
        ok: true,
        app: 'SIPIKET Kecamatan Cikancung',
        version: '1.0.0',
        needsSetup: activeAdmins.length === 0,
        enrolledFacesCount: enrolledFacesCount,
        settings: settings,
        serverTime: nowIso_()
      });
    }

    return jsonResponse_({ ok: false, error: 'Gunakan POST untuk aksi API SIPIKET.' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

/**
 * HTTP POST handler: menerima JSON melalui text/plain (bebas masalah preflight CORS).
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    ensureSheetsExist_();

    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || '';
    const payload = body.payload || {};
    const token = body.token || '';

    // 1. Aksi Publik (sebelum login)
    if (action === 'bootstrap_status') {
      return doGet({ parameter: { action: 'bootstrap_status' } });
    }
    if (action === 'setup_first_admin') {
      return jsonResponse_(handleSetupFirstAdmin_(payload));
    }
    if (action === 'login_password') {
      return jsonResponse_(handleLoginPassword_(payload));
    }
    if (action === 'login_face') {
      return jsonResponse_(handleLoginFace_(payload));
    }

    // 2. Verifikasi Token Sesi untuk semua aksi terproteksi
    const session = verifyToken_(token);
    if (!session) {
      return jsonResponse_({ ok: false, code: 'UNAUTHORIZED', error: 'Sesi habis atau tidak valid. Silakan login kembali.' });
    }

    // Pastikan user masih aktif di sheet Pengguna
    const currentUser = findUserById_(session.uid);
    if (!currentUser || String(currentUser.aktif).toUpperCase() === 'TIDAK') {
      return jsonResponse_({ ok: false, code: 'UNAUTHORIZED', error: 'Akun tidak aktif atau tidak ditemukan.' });
    }

    switch (action) {
      case 'get_all_data':
        return jsonResponse_(handleGetAllData_(currentUser));

      // --- BUKU PIKET ---
      case 'create_piket':
        return jsonResponse_(handleCreatePiket_(currentUser, payload));
      case 'update_piket':
        return jsonResponse_(handleUpdatePiket_(currentUser, payload));
      case 'verify_piket':
        return jsonResponse_(handleVerifyPiket_(currentUser, payload));
      case 'delete_piket':
        return jsonResponse_(handleDeletePiket_(currentUser, payload));

      // --- BUKU TAMU ---
      case 'create_tamu':
        return jsonResponse_(handleCreateTamu_(currentUser, payload));
      case 'update_tamu':
        return jsonResponse_(handleUpdateTamu_(currentUser, payload));
      case 'checkout_tamu':
        return jsonResponse_(handleCheckoutTamu_(currentUser, payload));
      case 'delete_tamu':
        return jsonResponse_(handleDeleteTamu_(currentUser, payload));

      // --- JADWAL PIKET ---
      case 'create_jadwal':
        return jsonResponse_(handleCreateJadwal_(currentUser, payload));
      case 'bulk_create_jadwal':
        return jsonResponse_(handleBulkCreateJadwal_(currentUser, payload));
      case 'update_jadwal':
        return jsonResponse_(handleUpdateJadwal_(currentUser, payload));
      case 'delete_jadwal':
        return jsonResponse_(handleDeleteJadwal_(currentUser, payload));

      // --- DAFTAR HADIR (HADIR / TIDAK HADIR + KONFIRMASI REKAN + CUTOFF 00:00) ---
      case 'create_absen':
        return jsonResponse_(handleCreateAbsen_(currentUser, payload));
      case 'mark_absen_status':
      case 'confirm_group_attendance':
        return jsonResponse_(handleMarkAbsenStatus_(currentUser, payload));
      case 'checkout_absen':
        return jsonResponse_(handleCheckoutAbsen_(currentUser, payload));
      case 'delete_absen':
        return jsonResponse_(handleDeleteAbsen_(currentUser, payload));

      // --- MANAJEMEN PENGGUNA & WAJAH ---
      case 'list_users':
        return jsonResponse_(handleListUsers_(currentUser));
      case 'save_user':
        return jsonResponse_(handleSaveUser_(currentUser, payload));
      case 'enroll_face':
        return jsonResponse_(handleEnrollFace_(currentUser, payload));
      case 'delete_user':
        return jsonResponse_(handleDeleteUser_(currentUser, payload));

      // --- PENGATURAN & LOG ---
      case 'save_settings':
        return jsonResponse_(handleSaveSettings_(currentUser, payload));
      case 'list_logs':
        return jsonResponse_(handleListLogs_(currentUser));

      default:
        return jsonResponse_({ ok: false, error: 'Aksi tidak dikenal: ' + action });
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    try { lock.releaseLock(); } catch (ignore) {}
  }
}

/* ============================================================================
 * AUTHENTICATION & FACE RECOGNITION MATCHING (SERVER-SIDE)
 * ============================================================================ */

function handleSetupFirstAdmin_(payload) {
  const users = readSheetAsObjects_(SHEETS.USERS);
  const existingAdmins = users.filter(function (u) {
    return u.role === 'Admin' && String(u.aktif).toUpperCase() !== 'TIDAK';
  });
  if (existingAdmins.length > 0) {
    return { ok: false, error: 'Admin pertama sudah terdaftar. Silakan login menggunakan Wajah atau Password.' };
  }

  const username = String(payload.username || '').trim().toLowerCase();
  const nama = String(payload.nama_lengkap || '').trim();
  const password = String(payload.password || '');
  if (!username || !nama || password.length < 6) {
    return { ok: false, error: 'Username, Nama Lengkap, dan Password (min. 6 karakter) wajib diisi.' };
  }

  const descriptors = Array.isArray(payload.face_descriptors) ? sanitizeDescriptors_(payload.face_descriptors) : [];
  const now = nowIso_();
  const newUser = {
    id: generateId_('USR'),
    username: username,
    nama_lengkap: nama,
    nip: String(payload.nip || '-').trim(),
    jabatan: String(payload.jabatan || 'Administrator Sistem').trim(),
    unit_bidang: String(payload.unit_bidang || 'Sekretariat Kecamatan').trim(),
    role: 'Admin',
    password_hash: hashPassword_(password),
    face_descriptors_json: descriptors.length ? JSON.stringify(descriptors) : '[]',
    face_enrolled_at: descriptors.length ? now : '',
    face_samples_count: descriptors.length,
    aktif: 'YA',
    last_login: now,
    created_at: now,
    updated_at: now
  };

  appendObject_(SHEETS.USERS, newUser);
  logActivity_(newUser, 'SETUP_ADMIN', 'Pengguna', 'Aktivasi akun Admin pertama' + (descriptors.length ? ' + Face ID' : ''), 'SETUP');

  const token = issueToken_(newUser);
  return { ok: true, token: token, user: safeUser_(newUser) };
}

function handleLoginPassword_(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  const password = String(payload.password || '');
  if (!username || !password) {
    return { ok: false, error: 'Username dan password wajib diisi.' };
  }

  const users = readSheetAsObjects_(SHEETS.USERS);
  const found = users.find(function (u) {
    return String(u.username || '').trim().toLowerCase() === username;
  });

  if (!found || String(found.aktif).toUpperCase() === 'TIDAK') {
    return { ok: false, error: 'Username tidak ditemukan atau akun dinonaktifkan.' };
  }

  if (!verifyPassword_(password, String(found.password_hash || ''))) {
    return { ok: false, error: 'Password tidak sesuai.' };
  }

  const now = nowIso_();
  updateObjectById_(SHEETS.USERS, found.id, { last_login: now, updated_at: now });
  logActivity_(found, 'LOGIN', 'Auth', 'Login berhasil menggunakan kredensial', 'PASSWORD');

  const token = issueToken_(found);
  return { ok: true, token: token, user: safeUser_(found) };
}

function handleLoginFace_(payload) {
  const descriptor = payload.descriptor;
  if (!Array.isArray(descriptor) || descriptor.length !== 128) {
    return { ok: false, error: 'Vektor fitur wajah (128-dimensi) tidak valid.' };
  }

  const settings = getSettingsMap_();
  const threshold = Math.min(0.60, Math.max(0.32, parseFloat(settings.face_threshold || '0.45')));
  const requireLiveness = String(settings.require_liveness || 'true') === 'true';
  if (requireLiveness && !payload.livenessPassed) {
    return { ok: false, error: 'Verifikasi keaslian wajah (Liveness / kedipan mata) belum lolos.' };
  }

  const users = readSheetAsObjects_(SHEETS.USERS).filter(function (u) {
    return String(u.aktif).toUpperCase() !== 'TIDAK' && Number(u.face_samples_count || 0) > 0;
  });

  if (users.length === 0) {
    return { ok: false, error: 'Belum ada wajah petugas yang terdaftar di Spreadsheet. Login sebagai Admin terlebih dahulu untuk mendaftarkan wajah.' };
  }

  // Hitung jarak Euclidean terbaik untuk setiap pengguna
  const scored = [];
  users.forEach(function (u) {
    let samples = [];
    try {
      samples = JSON.parse(u.face_descriptors_json || '[]');
    } catch (e) {
      samples = [];
    }
    if (!Array.isArray(samples) || samples.length === 0) return;

    let minDist = 999;
    let avgDist = 0;
    let validCount = 0;
    samples.forEach(function (sample) {
      if (Array.isArray(sample) && sample.length === 128) {
        const d = euclideanDistance_(descriptor, sample);
        if (d < minDist) minDist = d;
        avgDist += d;
        validCount++;
      }
    });

    if (validCount > 0) {
      avgDist = avgDist / validCount;
      // Kombinasi 70% jarak terbaik + 30% jarak rata-rata multi-pose untuk akurasi tinggi
      const combinedScore = (minDist * 0.7) + (avgDist * 0.3);
      scored.push({ user: u, minDist: minDist, avgDist: avgDist, score: combinedScore });
    }
  });

  if (scored.length === 0) {
    return { ok: false, error: 'Data biometrik wajah belum valid.' };
  }

  scored.sort(function (a, b) { return a.score - b.score; });
  const best = scored[0];
  const second = scored.length > 1 ? scored[1] : null;

  // Validasi ambang batas ketat + margin pemisah terhadap kandidat kedua
  if (best.minDist > threshold || best.score > (threshold + 0.04)) {
    return {
      ok: false,
      error: 'Wajah tidak dikenali (kemiripan di bawah ambang keamanan). Pastikan pencahayaan cukup dan wajah lurus ke kamera.',
      distance: Number(best.minDist.toFixed(4))
    };
  }

  if (second && (second.score - best.score) < 0.035 && second.minDist <= threshold) {
    return {
      ok: false,
      error: 'Deteksi ambigu antara dua profil wajah. Mohon posisikan wajah lebih dekat dan pencahayaan lebih jelas.'
    };
  }

  const confidence = Math.max(0, Math.min(99.9, Math.round((1 - best.minDist) * 1000) / 10));
  const now = nowIso_();
  updateObjectById_(SHEETS.USERS, best.user.id, { last_login: now, updated_at: now });
  logActivity_(
    best.user,
    'LOGIN_FACE',
    'Auth',
    'Login Face Recognition berhasil (akurasi ' + confidence + '%, dist=' + best.minDist.toFixed(4) + ')',
    'FACE_ID'
  );

  const token = issueToken_(best.user);
  return {
    ok: true,
    token: token,
    user: safeUser_(best.user),
    match: {
      distance: Number(best.minDist.toFixed(4)),
      confidence: confidence
    }
  };
}

/* ============================================================================
 * DATA READ (ALL MODULES)
 * ============================================================================ */

function handleGetAllData_(user) {
  // Otomatis nyatakan "Tidak Hadir" bagi petugas terjadwal kemarin yang tidak terkonfirmasi s.d. 00:00 WIB
  try {
    autoFinalizePastUnconfirmed_();
  } catch (ignore) {}

  const piket = readSheetAsObjects_(SHEETS.PIKET);
  const tamu = readSheetAsObjects_(SHEETS.TAMU);
  const jadwal = readSheetAsObjects_(SHEETS.JADWAL);
  const absen = readSheetAsObjects_(SHEETS.ABSEN);
  const settings = getSettingsMap_();

  const result = {
    ok: true,
    user: safeUser_(user),
    piket: piket,
    tamu: tamu,
    jadwal: jadwal,
    absen: absen,
    settings: settings,
    usersSummary: readSheetAsObjects_(SHEETS.USERS).map(safeUser_)
  };

  if (user.role === 'Admin' || user.role === 'Penanggung Jawab') {
    result.logs = readSheetAsObjects_(SHEETS.LOGS).slice(-200).reverse();
  }

  return result;
}

/* ============================================================================
 * BUKU PIKET (CATATAN KEJADIAN)
 * ============================================================================ */

function handleCreatePiket_(user, payload) {
  const now = nowIso_();
  const item = {
    id: generateId_('PKT'),
    tanggal: String(payload.tanggal || todayStr_()),
    waktu: String(payload.waktu || timeStr_()),
    shift: String(payload.shift || 'Piket Harian (08:00 - 16:00)'),
    petugas_id: user.id,
    petugas_nama: String(payload.petugas_nama || user.nama_lengkap),
    unit_bidang: String(payload.unit_bidang || user.unit_bidang || 'Kecamatan Cikancung'),
    kategori: String(payload.kategori || 'Pelayanan Publik'),
    prioritas: String(payload.prioritas || 'Sedang'),
    lokasi: String(payload.lokasi || '-'),
    uraian_kejadian: String(payload.uraian_kejadian || '').trim(),
    tindak_lanjut: String(payload.tindak_lanjut || '').trim(),
    status: String(payload.status || 'Dilaporkan'),
    verifikasi_oleh: '',
    verifikasi_waktu: '',
    catatan_pj: '',
    created_at: now,
    updated_at: now,
    area_kejadian: String(payload.area_kejadian || 'Di Dalam Kantor'),
    gps_lat: payload.gps_lat !== undefined && payload.gps_lat !== null ? String(payload.gps_lat) : '',
    gps_lng: payload.gps_lng !== undefined && payload.gps_lng !== null ? String(payload.gps_lng) : '',
    foto_dokumentasi: String(payload.foto_dokumentasi || '').slice(0, 48000)
  };

  if (!item.uraian_kejadian) {
    return { ok: false, error: 'Uraian kejadian wajib diisi.' };
  }

  // Hanya Admin atau PJ yang dapat langsung menetapkan status Terverifikasi
  if (item.status === 'Terverifikasi' && !canVerify_(user)) {
    item.status = 'Selesai';
  }

  appendObject_(SHEETS.PIKET, item);
  logActivity_(user, 'CREATE', 'Buku_Piket', 'Mencatat kejadian ' + item.id + ' (' + item.kategori + ')', 'SESSION');
  return { ok: true, item: item };
}

function handleUpdatePiket_(user, payload) {
  const existing = findObjectById_(SHEETS.PIKET, payload.id);
  if (!existing) return { ok: false, error: 'Data Buku Piket tidak ditemukan.' };

  // Petugas hanya boleh mengubah catatannya sendiri yang belum diverifikasi
  if (user.role === 'Petugas') {
    if (existing.petugas_id !== user.id) {
      return { ok: false, error: 'Petugas hanya dapat mengubah laporan kejadian miliknya sendiri.' };
    }
    if (existing.status === 'Terverifikasi') {
      return { ok: false, error: 'Laporan yang sudah diverifikasi Penanggung Jawab tidak dapat diubah oleh Petugas.' };
    }
  }

  const updates = {
    tanggal: payload.tanggal !== undefined ? String(payload.tanggal) : existing.tanggal,
    waktu: payload.waktu !== undefined ? String(payload.waktu) : existing.waktu,
    shift: payload.shift !== undefined ? String(payload.shift) : existing.shift,
    unit_bidang: payload.unit_bidang !== undefined ? String(payload.unit_bidang) : existing.unit_bidang,
    kategori: payload.kategori !== undefined ? String(payload.kategori) : existing.kategori,
    prioritas: payload.prioritas !== undefined ? String(payload.prioritas) : existing.prioritas,
    lokasi: payload.lokasi !== undefined ? String(payload.lokasi) : existing.lokasi,
    uraian_kejadian: payload.uraian_kejadian !== undefined ? String(payload.uraian_kejadian) : existing.uraian_kejadian,
    tindak_lanjut: payload.tindak_lanjut !== undefined ? String(payload.tindak_lanjut) : existing.tindak_lanjut,
    status: payload.status !== undefined ? String(payload.status) : existing.status,
    area_kejadian: payload.area_kejadian !== undefined ? String(payload.area_kejadian) : (existing.area_kejadian || 'Di Dalam Kantor'),
    gps_lat: payload.gps_lat !== undefined ? String(payload.gps_lat) : (existing.gps_lat || ''),
    gps_lng: payload.gps_lng !== undefined ? String(payload.gps_lng) : (existing.gps_lng || ''),
    foto_dokumentasi: payload.foto_dokumentasi !== undefined ? String(payload.foto_dokumentasi).slice(0, 48000) : (existing.foto_dokumentasi || ''),
    updated_at: nowIso_()
  };

  if (updates.status === 'Terverifikasi' && !canVerify_(user)) {
    updates.status = existing.status;
  }

  const updated = updateObjectById_(SHEETS.PIKET, existing.id, updates);
  logActivity_(user, 'UPDATE', 'Buku_Piket', 'Memperbarui kejadian ' + existing.id, 'SESSION');
  return { ok: true, item: updated };
}

function handleVerifyPiket_(user, payload) {
  if (!canVerify_(user)) {
    return { ok: false, error: 'Hanya Penanggung Jawab atau Admin yang berwenang memverifikasi Buku Piket.' };
  }
  const existing = findObjectById_(SHEETS.PIKET, payload.id);
  if (!existing) return { ok: false, error: 'Data Buku Piket tidak ditemukan.' };

  const now = nowIso_();
  const updated = updateObjectById_(SHEETS.PIKET, existing.id, {
    status: String(payload.status || 'Terverifikasi'),
    verifikasi_oleh: user.nama_lengkap + ' (' + user.role + ')',
    verifikasi_waktu: now,
    catatan_pj: String(payload.catatan_pj || ''),
    updated_at: now
  });

  logActivity_(user, 'VERIFY', 'Buku_Piket', 'Memverifikasi kejadian ' + existing.id + ' -> ' + updated.status, 'SESSION');
  return { ok: true, item: updated };
}

function handleDeletePiket_(user, payload) {
  if (user.role !== 'Admin') {
    return { ok: false, error: 'Hanya Admin yang dapat menghapus catatan Buku Piket.' };
  }
  const deleted = deleteObjectById_(SHEETS.PIKET, payload.id);
  if (!deleted) return { ok: false, error: 'Data Buku Piket tidak ditemukan.' };
  logActivity_(user, 'DELETE', 'Buku_Piket', 'Menghapus kejadian ' + payload.id, 'SESSION');
  return { ok: true, id: payload.id };
}

/* ============================================================================
 * BUKU TAMU
 * ============================================================================ */

function handleCreateTamu_(user, payload) {
  const now = nowIso_();
  const item = {
    id: generateId_('TMU'),
    tanggal: String(payload.tanggal || todayStr_()),
    jam_masuk: String(payload.jam_masuk || timeStr_()),
    jam_keluar: String(payload.jam_keluar || ''),
    nama_tamu: String(payload.nama_tamu || '').trim(),
    instansi_asal: String(payload.instansi_asal || '-').trim(),
    no_hp: String(payload.no_hp || '-').trim(),
    nik_identitas: String(payload.nik_identitas || '-').trim(),
    tujuan_bidang: String(payload.tujuan_bidang || 'Pelayanan Umum').trim(),
    bertemu_dengan: String(payload.bertemu_dengan || '-').trim(),
    keperluan: String(payload.keperluan || '').trim(),
    jumlah_orang: Number(payload.jumlah_orang || 1),
    status: String(payload.jam_keluar ? 'Selesai' : (payload.status || 'Berkunjung')),
    catatan: String(payload.catatan || '').trim(),
    dicatat_oleh: user.nama_lengkap,
    created_at: now,
    updated_at: now
  };

  if (!item.nama_tamu || !item.keperluan) {
    return { ok: false, error: 'Nama tamu dan keperluan wajib diisi.' };
  }

  appendObject_(SHEETS.TAMU, item);
  logActivity_(user, 'CREATE', 'Buku_Tamu', 'Mencatat tamu: ' + item.nama_tamu + ' (' + item.instansi_asal + ')', 'SESSION');
  return { ok: true, item: item };
}

function handleUpdateTamu_(user, payload) {
  const existing = findObjectById_(SHEETS.TAMU, payload.id);
  if (!existing) return { ok: false, error: 'Data Buku Tamu tidak ditemukan.' };

  const updated = updateObjectById_(SHEETS.TAMU, existing.id, {
    tanggal: payload.tanggal !== undefined ? String(payload.tanggal) : existing.tanggal,
    jam_masuk: payload.jam_masuk !== undefined ? String(payload.jam_masuk) : existing.jam_masuk,
    jam_keluar: payload.jam_keluar !== undefined ? String(payload.jam_keluar) : existing.jam_keluar,
    nama_tamu: payload.nama_tamu !== undefined ? String(payload.nama_tamu) : existing.nama_tamu,
    instansi_asal: payload.instansi_asal !== undefined ? String(payload.instansi_asal) : existing.instansi_asal,
    no_hp: payload.no_hp !== undefined ? String(payload.no_hp) : existing.no_hp,
    nik_identitas: payload.nik_identitas !== undefined ? String(payload.nik_identitas) : existing.nik_identitas,
    tujuan_bidang: payload.tujuan_bidang !== undefined ? String(payload.tujuan_bidang) : existing.tujuan_bidang,
    bertemu_dengan: payload.bertemu_dengan !== undefined ? String(payload.bertemu_dengan) : existing.bertemu_dengan,
    keperluan: payload.keperluan !== undefined ? String(payload.keperluan) : existing.keperluan,
    jumlah_orang: payload.jumlah_orang !== undefined ? Number(payload.jumlah_orang) : existing.jumlah_orang,
    status: payload.status !== undefined ? String(payload.status) : existing.status,
    catatan: payload.catatan !== undefined ? String(payload.catatan) : existing.catatan,
    updated_at: nowIso_()
  });

  logActivity_(user, 'UPDATE', 'Buku_Tamu', 'Memperbarui data tamu ' + existing.id, 'SESSION');
  return { ok: true, item: updated };
}

function handleCheckoutTamu_(user, payload) {
  const existing = findObjectById_(SHEETS.TAMU, payload.id);
  if (!existing) return { ok: false, error: 'Data Buku Tamu tidak ditemukan.' };

  const updated = updateObjectById_(SHEETS.TAMU, existing.id, {
    jam_keluar: String(payload.jam_keluar || timeStr_()),
    status: 'Selesai',
    catatan: payload.catatan !== undefined ? String(payload.catatan) : existing.catatan,
    updated_at: nowIso_()
  });

  logActivity_(user, 'CHECKOUT', 'Buku_Tamu', 'Tamu keluar: ' + existing.nama_tamu, 'SESSION');
  return { ok: true, item: updated };
}

function handleDeleteTamu_(user, payload) {
  if (user.role !== 'Admin') {
    return { ok: false, error: 'Hanya Admin yang dapat menghapus data Buku Tamu.' };
  }
  const deleted = deleteObjectById_(SHEETS.TAMU, payload.id);
  if (!deleted) return { ok: false, error: 'Data Buku Tamu tidak ditemukan.' };
  logActivity_(user, 'DELETE', 'Buku_Tamu', 'Menghapus tamu ' + payload.id, 'SESSION');
  return { ok: true, id: payload.id };
}

/* ============================================================================
 * JADWAL PIKET (FLEKSIBEL — SIAP FORMAT CUSTOM)
 * ============================================================================ */

function handleCreateJadwal_(user, payload) {
  if (!canManageSchedule_(user)) {
    return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat menambahkan Jadwal Piket.' };
  }
  const now = nowIso_();
  const item = buildJadwalRecord_(payload, now);
  appendObject_(SHEETS.JADWAL, item);
  logActivity_(user, 'CREATE', 'Jadwal_Piket', 'Menambahkan jadwal ' + item.tanggal + ' - ' + item.petugas_nama, 'SESSION');
  return { ok: true, item: item };
}

function handleBulkCreateJadwal_(user, payload) {
  if (!canManageSchedule_(user)) {
    return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat mengimpor Jadwal Piket.' };
  }
  const rows = Array.isArray(payload.items) ? payload.items : [];
  if (rows.length === 0) return { ok: false, error: 'Tidak ada baris jadwal untuk diimpor.' };

  const now = nowIso_();
  const created = rows.map(function (r) {
    const rec = buildJadwalRecord_(r, now);
    appendObject_(SHEETS.JADWAL, rec);
    return rec;
  });

  logActivity_(user, 'IMPORT', 'Jadwal_Piket', 'Mengimpor ' + created.length + ' entri Jadwal Piket', 'SESSION');
  return { ok: true, items: created, count: created.length };
}

function handleUpdateJadwal_(user, payload) {
  if (!canManageSchedule_(user)) {
    return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat mengubah Jadwal Piket.' };
  }
  const existing = findObjectById_(SHEETS.JADWAL, payload.id);
  if (!existing) return { ok: false, error: 'Data Jadwal Piket tidak ditemukan.' };

  const updated = updateObjectById_(SHEETS.JADWAL, existing.id, {
    tanggal: payload.tanggal !== undefined ? String(payload.tanggal) : existing.tanggal,
    hari: payload.hari !== undefined ? String(payload.hari) : existing.hari,
    shift: payload.shift !== undefined ? String(payload.shift) : existing.shift,
    regu_kelompok: payload.regu_kelompok !== undefined ? String(payload.regu_kelompok) : existing.regu_kelompok,
    petugas_nama: payload.petugas_nama !== undefined ? String(payload.petugas_nama) : existing.petugas_nama,
    petugas_id: payload.petugas_id !== undefined ? String(payload.petugas_id) : existing.petugas_id,
    jabatan_unit: payload.jabatan_unit !== undefined ? String(payload.jabatan_unit) : existing.jabatan_unit,
    penanggung_jawab: payload.penanggung_jawab !== undefined ? String(payload.penanggung_jawab) : existing.penanggung_jawab,
    status_tugas: payload.status_tugas !== undefined ? String(payload.status_tugas) : existing.status_tugas,
    keterangan: payload.keterangan !== undefined ? String(payload.keterangan) : existing.keterangan,
    meta_json: payload.meta_json !== undefined ? (typeof payload.meta_json === 'string' ? payload.meta_json : JSON.stringify(payload.meta_json)) : existing.meta_json,
    updated_at: nowIso_()
  });

  logActivity_(user, 'UPDATE', 'Jadwal_Piket', 'Memperbarui jadwal ' + existing.id, 'SESSION');
  return { ok: true, item: updated };
}

function handleDeleteJadwal_(user, payload) {
  if (!canManageSchedule_(user)) {
    return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat menghapus Jadwal Piket.' };
  }
  const deleted = deleteObjectById_(SHEETS.JADWAL, payload.id);
  if (!deleted) return { ok: false, error: 'Data Jadwal Piket tidak ditemukan.' };
  logActivity_(user, 'DELETE', 'Jadwal_Piket', 'Menghapus jadwal ' + payload.id, 'SESSION');
  return { ok: true, id: payload.id };
}

/* ============================================================================
 * DAFTAR HADIR PIKET (ABSEN SELFIE + GEOFENCING 100M + VALIDASI JADWAL HARI INI)
 * ============================================================================ */

function haversineMeters_(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = function (deg) { return (deg * Math.PI) / 180; };
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function handleCreateAbsen_(user, payload) {
  const today = todayStr_();
  const settings = getSettingsMap_();
  const kantorLat = parseFloat(settings.kantor_lat || '-6.9922');
  const kantorLng = parseFloat(settings.kantor_lng || '107.8275');
  const maxRadius = parseFloat(settings.kantor_radius_m || '100');

  // 1. Validasi apakah user terjadwal piket hari ini
  const jadwalToday = readSheetAsObjects_(SHEETS.JADWAL).filter(function (j) {
    return String(j.tanggal || '').slice(0, 10) === today;
  });
  const mySchedule = jadwalToday.find(function (j) {
    const byId = j.petugas_id && String(j.petugas_id) === String(user.id);
    const byName = String(j.petugas_nama || '').trim().toUpperCase() === String(user.nama_lengkap || '').trim().toUpperCase();
    return byId || byName;
  });
  if (!mySchedule) {
    return { ok: false, error: 'Anda tidak terdaftar pada jadwal piket hari ini (' + today + '). Hanya petugas yang terjadwal hari ini yang berhak absen kehadiran.' };
  }

  // 2. Cek apakah sudah absen masuk hari ini
  const existingAbsen = readSheetAsObjects_(SHEETS.ABSEN).find(function (a) {
    return String(a.tanggal || '').slice(0, 10) === today && String(a.user_id) === String(user.id);
  });
  if (existingAbsen) {
    return { ok: false, error: 'Anda sudah tercatat hadir piket hari ini pada pukul ' + existingAbsen.waktu_masuk + ' WIB.' };
  }

  // 3. Validasi GPS & Radius 100 Meter di sisi server
  const lat = parseFloat(payload.lat);
  const lng = parseFloat(payload.lng);
  if (isNaN(lat) || isNaN(lng)) {
    return { ok: false, error: 'Titik koordinat GPS tidak valid. Aktifkan lokasi/GPS perangkat Anda.' };
  }
  const dist = Math.round(haversineMeters_(lat, lng, kantorLat, kantorLng));
  if (dist > maxRadius) {
    return { ok: false, error: 'Posisi Anda berada ' + dist + ' meter dari Kantor Kecamatan Cikancung (melebihi batas radius ' + maxRadius + ' meter).' };
  }

  // 4. Verifikasi selfie dilakukan di perangkat tanpa mengunggah foto ke database
  if (!payload.selfie_verified) {
    return { ok: false, error: 'Silakan lakukan verifikasi kamera selfie di tempat terlebih dahulu.' };
  }

  const now = nowIso_();
  const item = {
    id: generateId_('ABS'),
    tanggal: today,
    waktu_masuk: timeStr_(),
    waktu_pulang: '',
    kelompok: String(mySchedule.regu_kelompok || payload.kelompok || '-'),
    user_id: user.id,
    nama_petugas: user.nama_lengkap,
    jabatan: String(user.jabatan || mySchedule.jabatan_unit || 'STAFF'),
    lat: String(lat.toFixed(6)),
    lng: String(lng.toFixed(6)),
    jarak_meter: dist,
    akurasi_gps: Math.round(Number(payload.akurasi_gps || 0)),
    foto_selfie: 'SELFIE_VERIFIED',
    status: 'Hadir',
    catatan: String(payload.catatan || '').trim(),
    created_at: now,
    updated_at: now
  };

  appendObject_(SHEETS.ABSEN, item);
  try {
    updateObjectById_(SHEETS.JADWAL, mySchedule.id, { status_tugas: 'Hadir / Bertugas', updated_at: now });
  } catch (ignore) {}

  logActivity_(user, 'ABSEN_HADIR', 'Daftar_Hadir', 'Tercatat Hadir (' + item.kelompok + ', jarak ' + dist + 'm dari kantor)', 'SELFIE_GPS');
  return { ok: true, item: item };
}

function handleMarkAbsenStatus_(user, payload) {
  const tanggal = String(payload.tanggal || todayStr_());
  const namaPetugas = String(payload.nama_petugas || '').trim();
  const statusVal = String(payload.status || 'Tidak Hadir');
  if (!namaPetugas) return { ok: false, error: 'Nama petugas wajib diisi.' };

  const allAbsen = readSheetAsObjects_(SHEETS.ABSEN);
  const allJadwal = readSheetAsObjects_(SHEETS.JADWAL);

  // Cek hak konfirmasi: Admin, Penanggung Jawab, ATAU rekan satu kelompok hari ini yang SUDAH absen Hadir
  let authorized = canManageSchedule_(user);
  let peerLabel = user.role;

  if (!authorized && tanggal === todayStr_()) {
    const myTodayHad = allAbsen.find(function (a) {
      return String(a.tanggal || '').slice(0, 10) === tanggal &&
        (String(a.user_id) === String(user.id) || String(a.nama_petugas || '').trim().toUpperCase() === String(user.nama_lengkap || '').trim().toUpperCase()) &&
        (a.status === 'Hadir' || a.status === 'Selesai Piket');
    });
    const targetScheduledToday = allJadwal.find(function (j) {
      return String(j.tanggal || '').slice(0, 10) === tanggal &&
        String(j.petugas_nama || '').trim().toUpperCase() === namaPetugas.toUpperCase();
    });
    if (myTodayHad && targetScheduledToday &&
        String(myTodayHad.kelompok || '').trim().toUpperCase() === String(targetScheduledToday.regu_kelompok || '').trim().toUpperCase()) {
      authorized = true;
      peerLabel = 'Rekan ' + myTodayHad.kelompok;
    }
  }

  if (!authorized) {
    return { ok: false, error: 'Hanya Admin, Penanggung Jawab, atau rekan satu kelompok yang sudah absen Hadir hari ini yang dapat mengonfirmasi kehadiran.' };
  }

  const existing = allAbsen.find(function (a) {
    return String(a.tanggal || '').slice(0, 10) === tanggal &&
      String(a.nama_petugas || '').trim().toUpperCase() === namaPetugas.toUpperCase();
  });

  const now = nowIso_();
  const defaultNote = 'Dikonfirmasi ' + statusVal + ' oleh ' + user.nama_lengkap + ' (' + peerLabel + ')';
  const noteVal = String(payload.catatan || defaultNote).trim();
  let item;

  if (existing) {
    item = updateObjectById_(SHEETS.ABSEN, existing.id, {
      status: statusVal,
      waktu_masuk: (statusVal === 'Hadir' && (!existing.waktu_masuk || existing.waktu_masuk === '-')) ? timeStr_() : existing.waktu_masuk,
      catatan: noteVal,
      updated_at: now
    });
  } else {
    item = {
      id: generateId_('ABS'),
      tanggal: tanggal,
      waktu_masuk: statusVal === 'Hadir' ? timeStr_() : '-',
      waktu_pulang: '',
      kelompok: String(payload.kelompok || '-'),
      user_id: String(payload.user_id || ''),
      nama_petugas: namaPetugas,
      jabatan: String(payload.jabatan || 'STAFF'),
      lat: '',
      lng: '',
      jarak_meter: 0,
      akurasi_gps: 0,
      foto_selfie: '',
      status: statusVal,
      catatan: noteVal,
      created_at: now,
      updated_at: now
    };
    appendObject_(SHEETS.ABSEN, item);
  }

  // Sinkronkan status pada Jadwal_Piket jika baris jadwalnya ada
  const schedRow = allJadwal.find(function (j) {
    return String(j.tanggal || '').slice(0, 10) === tanggal &&
      String(j.petugas_nama || '').trim().toUpperCase() === namaPetugas.toUpperCase();
  });
  if (schedRow) {
    try {
      updateObjectById_(SHEETS.JADWAL, schedRow.id, {
        status_tugas: statusVal === 'Hadir' ? 'Hadir / Bertugas' : statusVal,
        updated_at: now
      });
    } catch (ignore) {}
  }

  logActivity_(user, 'CONFIRM_ABSEN', 'Daftar_Hadir', namaPetugas + ' dikonfirmasi ' + statusVal + ' (' + tanggal + ')', 'SESSION');
  return { ok: true, item: item };
}

/**
 * Otomatis mencatat "Tidak Hadir" untuk petugas terjadwal pada hari kemarin
 * yang tidak terkonfirmasi sampai lewat pukul 00:00 WIB.
 * Dapat juga dipasang sebagai Trigger Harian Apps Script pukul 00:01 WIB.
 */
function finalizeMidnightAbsence() {
  ensureSheetsExist_();
  return autoFinalizePastUnconfirmed_();
}

function autoFinalizePastUnconfirmed_() {
  const props = PropertiesService.getScriptProperties();
  const today = todayStr_();
  const lastRunDate = props.getProperty('SIPIKET_LAST_CUTOFF_DATE');
  if (lastRunDate === today) return 0;

  // Hitung tanggal kemarin (WIB)
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const yesterday = Utilities.formatDate(d, 'Asia/Jakarta', 'yyyy-MM-dd');

  const jadwalYest = readSheetAsObjects_(SHEETS.JADWAL).filter(function (j) {
    return String(j.tanggal || '').slice(0, 10) === yesterday;
  });
  if (jadwalYest.length === 0) {
    props.setProperty('SIPIKET_LAST_CUTOFF_DATE', today);
    return 0;
  }

  const absenYest = readSheetAsObjects_(SHEETS.ABSEN).filter(function (a) {
    return String(a.tanggal || '').slice(0, 10) === yesterday;
  });
  const confirmedMap = {};
  absenYest.forEach(function (a) {
    confirmedMap[String(a.nama_petugas || '').trim().toUpperCase()] = true;
  });

  const now = nowIso_();
  let marked = 0;
  jadwalYest.forEach(function (j) {
    const key = String(j.petugas_nama || '').trim().toUpperCase();
    if (!key || confirmedMap[key]) return;
    appendObject_(SHEETS.ABSEN, {
      id: generateId_('ABS'),
      tanggal: yesterday,
      waktu_masuk: '-',
      waktu_pulang: '',
      kelompok: String(j.regu_kelompok || '-'),
      user_id: String(j.petugas_id || ''),
      nama_petugas: String(j.petugas_nama || ''),
      jabatan: String(j.jabatan_unit || 'STAFF'),
      lat: '',
      lng: '',
      jarak_meter: 0,
      akurasi_gps: 0,
      foto_selfie: '',
      status: 'Tidak Hadir',
      catatan: 'Otomatis Tidak Hadir (tidak terkonfirmasi s.d. pukul 00:00 WIB)',
      created_at: now,
      updated_at: now
    });
    try {
      updateObjectById_(SHEETS.JADWAL, j.id, { status_tugas: 'Tidak Hadir', updated_at: now });
    } catch (ignore) {}
    marked++;
  });

  props.setProperty('SIPIKET_LAST_CUTOFF_DATE', today);
  if (marked > 0) {
    logActivity_(null, 'AUTO_CUTOFF_00', 'Daftar_Hadir', marked + ' petugas tanggal ' + yesterday + ' otomatis dinyatakan Tidak Hadir (lewat 00:00 WIB)', 'SYSTEM');
  }
  return marked;
}

function handleCheckoutAbsen_(user, payload) {
  const existing = findObjectById_(SHEETS.ABSEN, payload.id);
  if (!existing) return { ok: false, error: 'Data daftar hadir tidak ditemukan.' };
  if (user.role !== 'Admin' && String(existing.user_id) !== String(user.id)) {
    return { ok: false, error: 'Anda hanya dapat mencatat selesai piket untuk akun sendiri.' };
  }
  const now = nowIso_();
  const updated = updateObjectById_(SHEETS.ABSEN, existing.id, {
    waktu_pulang: timeStr_(),
    status: 'Selesai Piket',
    updated_at: now
  });
  logActivity_(user, 'ABSEN_PULANG', 'Daftar_Hadir', 'Selesai piket: ' + existing.nama_petugas, 'SESSION');
  return { ok: true, item: updated };
}

function handleDeleteAbsen_(user, payload) {
  if (user.role !== 'Admin') {
    return { ok: false, error: 'Hanya Admin yang dapat menghapus data daftar hadir.' };
  }
  const deleted = deleteObjectById_(SHEETS.ABSEN, payload.id);
  if (!deleted) return { ok: false, error: 'Data daftar hadir tidak ditemukan.' };
  logActivity_(user, 'DELETE', 'Daftar_Hadir', 'Menghapus absen ' + payload.id, 'SESSION');
  return { ok: true, id: payload.id };
}

function buildJadwalRecord_(payload, now) {
  return {
    id: generateId_('JDW'),
    tanggal: String(payload.tanggal || todayStr_()),
    hari: String(payload.hari || ''),
    shift: String(payload.shift || 'Piket Harian (08:00 - 16:00)'),
    regu_kelompok: String(payload.regu_kelompok || 'Regu A'),
    petugas_nama: String(payload.petugas_nama || '').trim(),
    petugas_id: String(payload.petugas_id || ''),
    jabatan_unit: String(payload.jabatan_unit || '-'),
    penanggung_jawab: String(payload.penanggung_jawab || '-'),
    status_tugas: String(payload.status_tugas || 'Terjadwal'),
    keterangan: String(payload.keterangan || ''),
    meta_json: typeof payload.meta_json === 'string' ? payload.meta_json : JSON.stringify(payload.meta_json || {}),
    created_at: now,
    updated_at: now
  };
}

/* ============================================================================
 * MANAJEMEN PENGGUNA & BIOMETRIK WAJAH (KHUSUS ADMIN)
 * ============================================================================ */

function handleListUsers_(user) {
  if (user.role !== 'Admin' && user.role !== 'Penanggung Jawab') {
    return { ok: false, error: 'Akses ditolak.' };
  }
  const users = readSheetAsObjects_(SHEETS.USERS).map(safeUser_);
  return { ok: true, users: users };
}

function handleSaveUser_(user, payload) {
  if (user.role !== 'Admin') {
    return { ok: false, error: 'Hanya Admin yang dapat mengelola akun pengguna.' };
  }

  const validRoles = ['Admin', 'Penanggung Jawab', 'Petugas'];
  const role = validRoles.indexOf(payload.role) >= 0 ? payload.role : 'Petugas';
  const username = String(payload.username || '').trim().toLowerCase();
  const nama = String(payload.nama_lengkap || '').trim();
  if (!username || !nama) {
    return { ok: false, error: 'Username dan Nama Lengkap wajib diisi.' };
  }

  const now = nowIso_();
  const users = readSheetAsObjects_(SHEETS.USERS);

  if (payload.id) {
    const existing = findObjectById_(SHEETS.USERS, payload.id);
    if (!existing) return { ok: false, error: 'Pengguna tidak ditemukan.' };

    const duplicate = users.find(function (u) {
      return u.id !== existing.id && String(u.username || '').toLowerCase() === username;
    });
    if (duplicate) return { ok: false, error: 'Username sudah dipakai pengguna lain.' };

    const updates = {
      username: username,
      nama_lengkap: nama,
      nip: String(payload.nip || existing.nip || '-'),
      jabatan: String(payload.jabatan || existing.jabatan || '-'),
      unit_bidang: String(payload.unit_bidang || existing.unit_bidang || '-'),
      role: role,
      aktif: payload.aktif !== undefined ? String(payload.aktif) : existing.aktif,
      updated_at: now
    };
    if (payload.password && String(payload.password).length >= 6) {
      updates.password_hash = hashPassword_(String(payload.password));
    }

    const updated = updateObjectById_(SHEETS.USERS, existing.id, updates);
    logActivity_(user, 'UPDATE_USER', 'Pengguna', 'Memperbarui akun ' + username + ' (' + role + ')', 'SESSION');
    return { ok: true, user: safeUser_(updated) };
  } else {
    const duplicate = users.find(function (u) {
      return String(u.username || '').toLowerCase() === username;
    });
    if (duplicate) return { ok: false, error: 'Username sudah terdaftar.' };
    if (!payload.password || String(payload.password).length < 6) {
      return { ok: false, error: 'Password minimal 6 karakter untuk pengguna baru.' };
    }

    const newUser = {
      id: generateId_('USR'),
      username: username,
      nama_lengkap: nama,
      nip: String(payload.nip || '-'),
      jabatan: String(payload.jabatan || '-'),
      unit_bidang: String(payload.unit_bidang || '-'),
      role: role,
      password_hash: hashPassword_(String(payload.password)),
      face_descriptors_json: '[]',
      face_enrolled_at: '',
      face_samples_count: 0,
      aktif: 'YA',
      last_login: '',
      created_at: now,
      updated_at: now
    };
    appendObject_(SHEETS.USERS, newUser);
    logActivity_(user, 'CREATE_USER', 'Pengguna', 'Menambahkan akun ' + username + ' (' + role + ')', 'SESSION');
    return { ok: true, user: safeUser_(newUser) };
  }
}

function handleEnrollFace_(user, payload) {
  const targetId = String(payload.user_id || user.id);
  // Admin dapat mendaftarkan wajah siapa saja; user lain hanya boleh mendaftarkan wajahnya sendiri
  if (user.role !== 'Admin' && targetId !== user.id) {
    return { ok: false, error: 'Anda hanya dapat mendaftarkan wajah untuk akun sendiri.' };
  }

  const existing = findObjectById_(SHEETS.USERS, targetId);
  if (!existing) return { ok: false, error: 'Pengguna tidak ditemukan.' };

  const descriptors = sanitizeDescriptors_(payload.descriptors || []);
  if (descriptors.length < 1) {
    return { ok: false, error: 'Minimal 1 sampel wajah valid (128-dimensi) diperlukan.' };
  }

  const now = nowIso_();
  const updated = updateObjectById_(SHEETS.USERS, existing.id, {
    face_descriptors_json: JSON.stringify(descriptors),
    face_enrolled_at: now,
    face_samples_count: descriptors.length,
    updated_at: now
  });

  logActivity_(user, 'ENROLL_FACE', 'Pengguna', 'Registrasi Face ID untuk ' + existing.nama_lengkap + ' (' + descriptors.length + ' sampel)', 'SESSION');
  return { ok: true, user: safeUser_(updated) };
}

function handleDeleteUser_(user, payload) {
  if (user.role !== 'Admin') {
    return { ok: false, error: 'Hanya Admin yang dapat menghapus pengguna.' };
  }
  if (payload.id === user.id) {
    return { ok: false, error: 'Tidak dapat menghapus akun Admin yang sedang login.' };
  }
  const deleted = deleteObjectById_(SHEETS.USERS, payload.id);
  if (!deleted) return { ok: false, error: 'Pengguna tidak ditemukan.' };
  logActivity_(user, 'DELETE_USER', 'Pengguna', 'Menghapus pengguna ' + payload.id, 'SESSION');
  return { ok: true, id: payload.id };
}

/* ============================================================================
 * PENGATURAN & LOG AUDIT
 * ============================================================================ */

function handleSaveSettings_(user, payload) {
  if (user.role !== 'Admin') {
    return { ok: false, error: 'Hanya Admin yang dapat mengubah Pengaturan.' };
  }
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEETS.SETTINGS);
  const existing = getSettingsMap_();
  const merged = Object.assign({}, DEFAULT_SETTINGS, existing, payload || {});
  const now = nowIso_();

  sheet.clearContents();
  sheet.getRange(1, 1, 1, 3).setValues([HEADERS.Pengaturan]);
  const rows = Object.keys(merged).map(function (k) {
    return [k, String(merged[k]), now];
  });
  if (rows.length > 0) {
    sheet.getRange(2, 1, rows.length, 3).setValues(rows);
  }

  logActivity_(user, 'UPDATE_SETTINGS', 'Pengaturan', 'Memperbarui konfigurasi instansi & Face ID', 'SESSION');
  return { ok: true, settings: merged };
}

function handleListLogs_(user) {
  if (user.role !== 'Admin' && user.role !== 'Penanggung Jawab') {
    return { ok: false, error: 'Hanya Admin dan Penanggung Jawab yang dapat melihat Audit Log.' };
  }
  return { ok: true, logs: readSheetAsObjects_(SHEETS.LOGS).slice(-300).reverse() };
}

/* ============================================================================
 * HELPER FUNCTIONS (SPREADSHEET, CRYPTO, MATH)
 * ============================================================================ */

function canVerify_(user) {
  return user.role === 'Admin' || user.role === 'Penanggung Jawab';
}

function canManageSchedule_(user) {
  return user.role === 'Admin' || user.role === 'Penanggung Jawab';
}

function ensureSheetsExist_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SHEETS.PIKET) || !ss.getSheetByName(SHEETS.USERS) || !ss.getSheetByName(SHEETS.ABSEN)) {
    setupSpreadsheet();
  } else {
    // Pastikan kolom baru Buku_Piket juga otomatis ditambahkan bila belum ada
    const pSheet = ss.getSheetByName(SHEETS.PIKET);
    if (pSheet.getLastColumn() < HEADERS.Buku_Piket.length) {
      setupSpreadsheet();
    }
  }
}

function readSheetAsObjects_(sheetName) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet || sheet.getLastRow() <= 1) return [];
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (row.every(function (v) { return v === '' || v === null; })) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      let val = row[j];
      if (val instanceof Date) {
        val = Utilities.formatDate(val, Session.getScriptTimeZone(), 'yyyy-MM-dd');
      }
      obj[headers[j]] = val;
    }
    rows.push(obj);
  }
  return rows;
}

function appendObject_(sheetName, obj) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  const headers = HEADERS[sheetName];
  const row = headers.map(function (h) {
    return obj[h] !== undefined && obj[h] !== null ? obj[h] : '';
  });
  sheet.appendRow(row);
}

function findObjectById_(sheetName, id) {
  const all = readSheetAsObjects_(sheetName);
  return all.find(function (r) { return String(r.id) === String(id); }) || null;
}

function findUserById_(id) {
  return findObjectById_(SHEETS.USERS, id);
}

function updateObjectById_(sheetName, id, updates) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  if (idCol < 0) return null;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idCol]) === String(id)) {
      const merged = {};
      headers.forEach(function (h, idx) {
        merged[h] = updates[h] !== undefined ? updates[h] : data[i][idx];
      });
      const newRow = headers.map(function (h) {
        return merged[h] !== undefined && merged[h] !== null ? merged[h] : '';
      });
      sheet.getRange(i + 1, 1, 1, headers.length).setValues([newRow]);
      return merged;
    }
  }
  return null;
}

function deleteObjectById_(sheetName, id) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  const data = sheet.getDataRange().getValues();
  const headers = data[0];
  const idCol = headers.indexOf('id');
  if (idCol < 0) return false;

  for (let i = 1; i < data.length; i++) {
    if (String(data[i][idCol]) === String(id)) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

function getSettingsMap_() {
  const rows = readSheetAsObjects_(SHEETS.SETTINGS);
  const map = Object.assign({}, DEFAULT_SETTINGS);
  rows.forEach(function (r) {
    if (r.key) map[String(r.key)] = String(r.value !== undefined ? r.value : '');
  });
  return map;
}

function logActivity_(user, aksi, modul, detail, metodeAuth) {
  try {
    appendObject_(SHEETS.LOGS, {
      id: generateId_('LOG'),
      timestamp: nowIso_(),
      user_id: user ? user.id : '',
      user_nama: user ? user.nama_lengkap : 'Sistem',
      role: user ? user.role : '-',
      aksi: aksi,
      modul: modul,
      detail: detail,
      metode_auth: metodeAuth || 'SESSION'
    });
  } catch (ignore) {}
}

function safeUser_(u) {
  return {
    id: u.id,
    username: u.username,
    nama_lengkap: u.nama_lengkap,
    nip: u.nip || '-',
    jabatan: u.jabatan || '-',
    unit_bidang: u.unit_bidang || '-',
    role: u.role,
    face_enrolled: Number(u.face_samples_count || 0) > 0,
    face_samples_count: Number(u.face_samples_count || 0),
    face_enrolled_at: u.face_enrolled_at || '',
    aktif: String(u.aktif || 'YA'),
    last_login: u.last_login || ''
  };
}

function sanitizeDescriptors_(descriptors) {
  if (!Array.isArray(descriptors)) return [];
  const clean = [];
  descriptors.slice(0, 6).forEach(function (vec) {
    if (Array.isArray(vec) && vec.length === 128) {
      clean.push(vec.map(function (v) { return Math.round(Number(v) * 100000) / 100000; }));
    }
  });
  return clean;
}

function euclideanDistance_(a, b) {
  let sum = 0;
  for (let i = 0; i < 128; i++) {
    const diff = Number(a[i]) - Number(b[i]);
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function getSecretKey_() {
  const props = PropertiesService.getScriptProperties();
  let key = props.getProperty('SIPIKET_SECRET_KEY');
  if (!key) {
    key = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('SIPIKET_SECRET_KEY', key);
  }
  return key;
}

function hashPassword_(password) {
  const salt = Utilities.getUuid().replace(/-/g, '').substring(0, 16);
  const digest = sha256Hex_(salt + ':' + password);
  return 'sha256$' + salt + '$' + digest;
}

function verifyPassword_(password, stored) {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'sha256') return false;
  const candidate = sha256Hex_(parts[1] + ':' + password);
  return candidate === parts[2];
}

function sha256Hex_(text) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const hex = (b < 0 ? b + 256 : b).toString(16);
    return hex.length === 1 ? '0' + hex : hex;
  }).join('');
}

function issueToken_(user) {
  const payload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS
  };
  const encoded = Utilities.base64EncodeWebSafe(JSON.stringify(payload));
  const sig = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(encoded, getSecretKey_())
  );
  return encoded + '.' + sig;
}

function verifyToken_(token) {
  if (!token || token.indexOf('.') < 0) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const expectedSig = Utilities.base64EncodeWebSafe(
    Utilities.computeHmacSha256Signature(parts[0], getSecretKey_())
  );
  if (parts[1] !== expectedSig) return null;
  try {
    const decoded = Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString();
    const payload = JSON.parse(decoded);
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch (e) {
    return null;
  }
}

function generateId_(prefix) {
  const ts = Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyMMddHHmmss');
  const rnd = Math.floor(100 + Math.random() * 900);
  return prefix + '-' + ts + '-' + rnd;
}

function nowIso_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', "yyyy-MM-dd'T'HH:mm:ss+07:00");
}

function todayStr_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd');
}

function timeStr_() {
  return Utilities.formatDate(new Date(), 'Asia/Jakarta', 'HH:mm');
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
