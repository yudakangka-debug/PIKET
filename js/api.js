/**
 * SIPIKET — API Bridge (Google Spreadsheet Apps Script + Demo LocalStorage Fallback)
 * Seluruh logika RBAC dan pencocokan Euclidean 128-D bekerja konsisten di kedua mode.
 */
window.SIPIKET_API = (() => {
  const CFG = window.SIPIKET_CONFIG;

  function getGasUrl() {
    const saved = (localStorage.getItem(CFG.STORAGE_KEYS.GAS_URL) || '').trim();
    return saved || CFG.DEFAULT_GAS_URL;
  }

  function setGasUrl(url) {
    const clean = String(url || '').trim();
    if (clean) {
      localStorage.setItem(CFG.STORAGE_KEYS.GAS_URL, clean);
    } else {
      localStorage.removeItem(CFG.STORAGE_KEYS.GAS_URL);
    }
  }

  function isOnlineMode() {
    return Boolean(getGasUrl());
  }

  function getSession() {
    try {
      return JSON.parse(localStorage.getItem(CFG.STORAGE_KEYS.SESSION) || 'null');
    } catch {
      return null;
    }
  }

  function setSession(sessionObj) {
    if (sessionObj) {
      localStorage.setItem(CFG.STORAGE_KEYS.SESSION, JSON.stringify(sessionObj));
    } else {
      localStorage.removeItem(CFG.STORAGE_KEYS.SESSION);
    }
  }

  function loadDemoDb() {
    try {
      const raw = localStorage.getItem(CFG.STORAGE_KEYS.DEMO_DB);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    const seed = CFG.createDemoSeed();
    saveDemoDb(seed);
    return seed;
  }

  function saveDemoDb(db) {
    localStorage.setItem(CFG.STORAGE_KEYS.DEMO_DB, JSON.stringify(db));
  }

  function resetDemoDb() {
    const seed = CFG.createDemoSeed();
    saveDemoDb(seed);
    return seed;
  }

  function euclideanDistance(a, b) {
    let sum = 0;
    for (let i = 0; i < 128; i++) {
      const d = Number(a[i]) - Number(b[i]);
      sum += d * d;
    }
    return Math.sqrt(sum);
  }

  function safeDemoUser(u) {
    return {
      id: u.id,
      username: u.username,
      nama_lengkap: u.nama_lengkap,
      nip: u.nip || '-',
      jabatan: u.jabatan || '-',
      unit_bidang: u.unit_bidang || '-',
      role: u.role,
      face_enrolled: Array.isArray(u.face_descriptors) && u.face_descriptors.length > 0,
      face_samples_count: Array.isArray(u.face_descriptors) ? u.face_descriptors.length : 0,
      face_enrolled_at: u.face_enrolled_at || '',
      aktif: u.aktif || 'YA',
      last_login: u.last_login || ''
    };
  }

  function genId(prefix) {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const ts = `${String(d.getFullYear()).slice(-2)}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const rnd = Math.floor(100 + Math.random() * 900);
    return `${prefix}-${ts}-${rnd}`;
  }

  function addDemoLog(db, user, aksi, modul, detail, metode) {
    db.logs = db.logs || [];
    db.logs.unshift({
      id: genId('LOG'),
      timestamp: new Date().toISOString(),
      user_id: user ? user.id : '',
      user_nama: user ? user.nama_lengkap : 'Sistem',
      role: user ? user.role : '-',
      aksi,
      modul,
      detail,
      metode_auth: metode || 'SESSION'
    });
    if (db.logs.length > 300) db.logs.length = 300;
  }

  /**
   * Remote call to Google Apps Script Web App
   */
  async function remoteCall(action, payload = {}) {
    const url = getGasUrl();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec/i.test(url)) {
      throw new Error('Format URL salah. Pastikan Anda memasukkan URL Web App Apps Script yang diawali https://script.google.com/macros/s/... dan berakhiran /exec (bukan link Google Sheet).');
    }

    const session = getSession();
    let res;
    try {
      if (action === 'bootstrap_status') {
        const sep = url.includes('?') ? '&' : '?';
        res = await fetch(`${url}${sep}action=bootstrap_status&t=${Date.now()}`, {
          method: 'GET',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow'
        });
      } else {
        res = await fetch(url, {
          method: 'POST',
          mode: 'cors',
          credentials: 'omit',
          redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action,
            payload,
            token: session ? session.token : ''
          })
        });
      }
    } catch (netErr) {
      throw new Error('Gagal terhubung (Failed to fetch / CORS diblokir). Pastikan di Apps Script → Terapkan → Kelola deployment: "Yang memiliki akses" diatur ke "Siapa saja (Anyone)" (bukan Hanya saya), dan URL berakhiran /exec.');
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: Gagal menghubungi Google Apps Script.`);
    }

    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Respons dari Google Apps Script bukan JSON (biasanya karena akses Deployment belum diatur ke "Siapa saja / Anyone" atau versi deployment belum diperbarui).');
    }

    if (!data.ok && data.code === 'UNAUTHORIZED') {
      setSession(null);
    }
    return data;
  }

  /**
   * Local Demo handler (mirrors Code.gs contract 1-to-1)
   */
  async function demoCall(action, payload = {}) {
    const db = loadDemoDb();
    const session = getSession();
    const now = new Date().toISOString();

    if (action === 'bootstrap_status') {
      const enrolled = db.users.filter((u) => u.aktif !== 'TIDAK' && (u.face_descriptors || []).length > 0).length;
      return {
        ok: true,
        mode: 'demo',
        needsSetup: false,
        enrolledFacesCount: enrolled,
        settings: db.settings
      };
    }

    if (action === 'login_password') {
      const uname = String(payload.username || '').trim().toLowerCase();
      const pass = String(payload.password || '');
      const user = db.users.find((u) => u.username.toLowerCase() === uname);
      if (!user || user.aktif === 'TIDAK') {
        return { ok: false, error: 'Username tidak ditemukan atau akun dinonaktifkan.' };
      }
      if (!payload.isDemoShortcut && user.demo_pass && user.demo_pass !== pass) {
        return { ok: false, error: 'Password demo tidak sesuai (coba tombol akses cepat demo atau password: demo123).' };
      }
      user.last_login = now;
      addDemoLog(db, user, 'LOGIN', 'Auth', 'Login Mode Demo (Kredensial)', 'PASSWORD');
      saveDemoDb(db);
      return { ok: true, token: `DEMO.${user.id}`, user: safeDemoUser(user) };
    }

    if (action === 'login_face') {
      const desc = payload.descriptor;
      if (!Array.isArray(desc) || desc.length !== 128) {
        return { ok: false, error: 'Vektor fitur wajah tidak valid.' };
      }
      const threshold = parseFloat(db.settings.face_threshold || '0.45');
      const requireLiveness = String(db.settings.require_liveness || 'true') === 'true';
      if (requireLiveness && !payload.livenessPassed) {
        return { ok: false, error: 'Liveness (kedipan mata) belum terverifikasi.' };
      }

      const activeUsers = db.users.filter((u) => u.aktif !== 'TIDAK' && Array.isArray(u.face_descriptors) && u.face_descriptors.length > 0);
      if (activeUsers.length === 0) {
        return { ok: false, error: 'Belum ada profil wajah terdaftar di Mode Demo. Login dulu lalu daftarkan wajah Anda di menu Pengguna & Face ID.' };
      }

      const scored = activeUsers.map((u) => {
        let minDist = 999;
        let sum = 0;
        u.face_descriptors.forEach((sample) => {
          const d = euclideanDistance(desc, sample);
          if (d < minDist) minDist = d;
          sum += d;
        });
        const avgDist = sum / u.face_descriptors.length;
        return { user: u, minDist, avgDist, score: minDist * 0.7 + avgDist * 0.3 };
      }).sort((a, b) => a.score - b.score);

      const best = scored[0];
      const second = scored[1] || null;
      if (best.minDist > threshold || best.score > threshold + 0.04) {
        return {
          ok: false,
          error: `Wajah tidak cocok dengan profil terdaftar (jarak ${best.minDist.toFixed(3)} > batas ${threshold}).`,
          distance: Number(best.minDist.toFixed(4))
        };
      }
      if (second && (second.score - best.score) < 0.035 && second.minDist <= threshold) {
        return { ok: false, error: 'Deteksi ambigu antara dua profil wajah. Dekatkan wajah dan perbaiki cahaya.' };
      }

      const confidence = Math.max(0, Math.min(99.9, Math.round((1 - best.minDist) * 1000) / 10));
      best.user.last_login = now;
      addDemoLog(db, best.user, 'LOGIN_FACE', 'Auth', `Login Face Recognition akurat (${confidence}%)`, 'FACE_ID');
      saveDemoDb(db);
      return {
        ok: true,
        token: `DEMO.${best.user.id}`,
        user: safeDemoUser(best.user),
        match: { distance: Number(best.minDist.toFixed(4)), confidence }
      };
    }

    // Authenticated actions in Demo Mode
    const currentUser = session ? db.users.find((u) => u.id === session.user.id) : null;
    if (!currentUser) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'Sesi tidak valid. Silakan login kembali.' };
    }

    const canVerify = currentUser.role === 'Admin' || currentUser.role === 'Penanggung Jawab';

    switch (action) {
      case 'get_all_data':
        return {
          ok: true,
          user: safeDemoUser(currentUser),
          piket: db.piket,
          tamu: db.tamu,
          jadwal: db.jadwal,
          absen: db.absen || [],
          settings: db.settings,
          usersSummary: db.users.map(safeDemoUser),
          logs: canVerify ? db.logs : []
        };

      case 'create_piket': {
        const item = {
          id: genId('PKT'),
          tanggal: payload.tanggal || CFG.todayStr(),
          waktu: payload.waktu || '08:00',
          shift: payload.shift || 'Kelompok 1',
          petugas_id: currentUser.id,
          petugas_nama: payload.petugas_nama || currentUser.nama_lengkap,
          unit_bidang: payload.unit_bidang || currentUser.unit_bidang,
          kategori: payload.kategori || 'Pelayanan Publik',
          prioritas: payload.prioritas || 'Sedang',
          lokasi: payload.lokasi || '-',
          uraian_kejadian: String(payload.uraian_kejadian || '').trim(),
          tindak_lanjut: String(payload.tindak_lanjut || '').trim(),
          status: payload.status === 'Terverifikasi' && !canVerify ? 'Selesai' : (payload.status || 'Dilaporkan'),
          verifikasi_oleh: '',
          verifikasi_waktu: '',
          catatan_pj: '',
          area_kejadian: payload.area_kejadian || 'Di Dalam Kantor',
          gps_lat: payload.gps_lat || '',
          gps_lng: payload.gps_lng || '',
          foto_dokumentasi: payload.foto_dokumentasi || '',
          created_at: now,
          updated_at: now
        };
        db.piket.unshift(item);
        addDemoLog(db, currentUser, 'CREATE', 'Buku_Piket', `Mencatat kejadian ${item.id} (${item.area_kejadian})`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item };
      }

      case 'update_piket': {
        const idx = db.piket.findIndex((p) => p.id === payload.id);
        if (idx < 0) return { ok: false, error: 'Data tidak ditemukan.' };
        const existing = db.piket[idx];
        if (currentUser.role === 'Petugas' && (existing.petugas_id !== currentUser.id || existing.status === 'Terverifikasi')) {
          return { ok: false, error: 'Petugas hanya dapat mengubah laporan miliknya sendiri yang belum diverifikasi.' };
        }
        db.piket[idx] = { ...existing, ...payload, updated_at: now };
        addDemoLog(db, currentUser, 'UPDATE', 'Buku_Piket', `Memperbarui kejadian ${existing.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item: db.piket[idx] };
      }

      case 'verify_piket': {
        if (!canVerify) return { ok: false, error: 'Hanya Penanggung Jawab atau Admin yang berwenang memverifikasi.' };
        const idx = db.piket.findIndex((p) => p.id === payload.id);
        if (idx < 0) return { ok: false, error: 'Data tidak ditemukan.' };
        db.piket[idx] = {
          ...db.piket[idx],
          status: payload.status || 'Terverifikasi',
          verifikasi_oleh: `${currentUser.nama_lengkap} (${currentUser.role})`,
          verifikasi_waktu: now,
          catatan_pj: payload.catatan_pj || '',
          updated_at: now
        };
        addDemoLog(db, currentUser, 'VERIFY', 'Buku_Piket', `Verifikasi ${payload.id} -> ${db.piket[idx].status}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item: db.piket[idx] };
      }

      case 'delete_piket': {
        if (currentUser.role !== 'Admin') return { ok: false, error: 'Hanya Admin yang dapat menghapus data.' };
        db.piket = db.piket.filter((p) => p.id !== payload.id);
        addDemoLog(db, currentUser, 'DELETE', 'Buku_Piket', `Menghapus ${payload.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, id: payload.id };
      }

      case 'create_tamu': {
        const item = {
          id: genId('TMU'),
          tanggal: payload.tanggal || CFG.todayStr(),
          jam_masuk: payload.jam_masuk || '08:00',
          jam_keluar: payload.jam_keluar || '',
          nama_tamu: String(payload.nama_tamu || '').trim(),
          instansi_asal: String(payload.instansi_asal || '-').trim(),
          no_hp: String(payload.no_hp || '-').trim(),
          nik_identitas: String(payload.nik_identitas || '-').trim(),
          tujuan_bidang: String(payload.tujuan_bidang || 'Pelayanan Umum').trim(),
          bertemu_dengan: String(payload.bertemu_dengan || '-').trim(),
          keperluan: String(payload.keperluan || '').trim(),
          jumlah_orang: Number(payload.jumlah_orang || 1),
          status: payload.jam_keluar ? 'Selesai' : 'Berkunjung',
          catatan: String(payload.catatan || '').trim(),
          dicatat_oleh: currentUser.nama_lengkap,
          created_at: now,
          updated_at: now
        };
        db.tamu.unshift(item);
        addDemoLog(db, currentUser, 'CREATE', 'Buku_Tamu', `Mencatat tamu ${item.nama_tamu}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item };
      }

      case 'update_tamu': {
        const idx = db.tamu.findIndex((t) => t.id === payload.id);
        if (idx < 0) return { ok: false, error: 'Data tamu tidak ditemukan.' };
        db.tamu[idx] = { ...db.tamu[idx], ...payload, updated_at: now };
        addDemoLog(db, currentUser, 'UPDATE', 'Buku_Tamu', `Memperbarui tamu ${payload.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item: db.tamu[idx] };
      }

      case 'checkout_tamu': {
        const idx = db.tamu.findIndex((t) => t.id === payload.id);
        if (idx < 0) return { ok: false, error: 'Data tamu tidak ditemukan.' };
        const d = new Date();
        const jam = payload.jam_keluar || `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        db.tamu[idx] = { ...db.tamu[idx], jam_keluar: jam, status: 'Selesai', updated_at: now };
        addDemoLog(db, currentUser, 'CHECKOUT', 'Buku_Tamu', `Check-out tamu ${db.tamu[idx].nama_tamu}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item: db.tamu[idx] };
      }

      case 'delete_tamu': {
        if (currentUser.role !== 'Admin') return { ok: false, error: 'Hanya Admin yang dapat menghapus data tamu.' };
        db.tamu = db.tamu.filter((t) => t.id !== payload.id);
        addDemoLog(db, currentUser, 'DELETE', 'Buku_Tamu', `Menghapus tamu ${payload.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, id: payload.id };
      }

      case 'create_jadwal': {
        if (!canVerify) return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat mengelola jadwal.' };
        const item = {
          id: genId('JDW'),
          tanggal: payload.tanggal || CFG.todayStr(),
          hari: payload.hari || CFG.getDayNameId(payload.tanggal),
          shift: payload.shift || 'Piket Harian (08:00 - 16:00)',
          regu_kelompok: payload.regu_kelompok || 'Regu A',
          petugas_nama: payload.petugas_nama || '',
          petugas_id: payload.petugas_id || '',
          jabatan_unit: payload.jabatan_unit || '-',
          penanggung_jawab: payload.penanggung_jawab || '-',
          status_tugas: payload.status_tugas || 'Terjadwal',
          keterangan: payload.keterangan || '',
          meta_json: JSON.stringify(payload.meta_json || {}),
          created_at: now,
          updated_at: now
        };
        db.jadwal.push(item);
        addDemoLog(db, currentUser, 'CREATE', 'Jadwal_Piket', `Tambah jadwal ${item.tanggal} - ${item.petugas_nama}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item };
      }

      case 'bulk_create_jadwal': {
        if (!canVerify) return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat mengimpor jadwal.' };
        const items = (payload.items || []).map((r) => ({
          id: genId('JDW'),
          tanggal: r.tanggal || CFG.todayStr(),
          hari: r.hari || CFG.getDayNameId(r.tanggal),
          shift: r.shift || 'Piket Harian (08:00 - 16:00)',
          regu_kelompok: r.regu_kelompok || 'Regu A',
          petugas_nama: r.petugas_nama || '',
          petugas_id: r.petugas_id || '',
          jabatan_unit: r.jabatan_unit || '-',
          penanggung_jawab: r.penanggung_jawab || '-',
          status_tugas: r.status_tugas || 'Terjadwal',
          keterangan: r.keterangan || '',
          meta_json: '{}',
          created_at: now,
          updated_at: now
        }));
        db.jadwal.push(...items);
        addDemoLog(db, currentUser, 'IMPORT', 'Jadwal_Piket', `Impor ${items.length} baris jadwal CSV`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, items, count: items.length };
      }

      case 'update_jadwal': {
        if (!canVerify) return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat mengubah jadwal.' };
        const idx = db.jadwal.findIndex((j) => j.id === payload.id);
        if (idx < 0) return { ok: false, error: 'Jadwal tidak ditemukan.' };
        db.jadwal[idx] = { ...db.jadwal[idx], ...payload, hari: CFG.getDayNameId(payload.tanggal || db.jadwal[idx].tanggal), updated_at: now };
        addDemoLog(db, currentUser, 'UPDATE', 'Jadwal_Piket', `Perbarui jadwal ${payload.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, item: db.jadwal[idx] };
      }

      case 'delete_jadwal': {
        if (!canVerify) return { ok: false, error: 'Hanya Admin atau Penanggung Jawab yang dapat menghapus jadwal.' };
        db.jadwal = db.jadwal.filter((j) => j.id !== payload.id);
        addDemoLog(db, currentUser, 'DELETE', 'Jadwal_Piket', `Menghapus jadwal ${payload.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, id: payload.id };
      }

      case 'create_absen': {
        db.absen = db.absen || [];
        const today = CFG.todayStr();
        const already = db.absen.find((a) => String(a.tanggal).slice(0, 10) === today && a.user_id === currentUser.id);
        if (already) return { ok: false, error: `Anda sudah absen hadir hari ini pukul ${already.waktu_masuk} WIB.` };
        const d = new Date();
        const item = {
          id: genId('ABS'),
          tanggal: today,
          waktu_masuk: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
          waktu_pulang: '',
          kelompok: payload.kelompok || `Kelompok ${CFG.getKelompokForDate(today)}`,
          user_id: currentUser.id,
          nama_petugas: currentUser.nama_lengkap,
          jabatan: currentUser.jabatan || 'STAFF',
          lat: String(payload.lat || ''),
          lng: String(payload.lng || ''),
          jarak_meter: Number(payload.jarak_meter || 0),
          akurasi_gps: Number(payload.akurasi_gps || 0),
          foto_selfie: 'SELFIE_VERIFIED',
          status: 'Hadir',
          catatan: payload.catatan || '',
          created_at: now,
          updated_at: now
        };
        db.absen.unshift(item);
        addDemoLog(db, currentUser, 'ABSEN_HADIR', 'Daftar_Hadir', `Tercatat Hadir (${item.kelompok}, ${item.jarak_meter}m)`, 'SELFIE_GPS');
        saveDemoDb(db);
        return { ok: true, item };
      }

      case 'mark_absen_status':
      case 'confirm_group_attendance': {
        db.absen = db.absen || [];
        const tgl = payload.tanggal || CFG.todayStr();
        const myName = String(currentUser.nama_lengkap || '').trim().toUpperCase();
        const isPeerAuthorized = tgl === CFG.todayStr() && db.absen.some((a) =>
          String(a.tanggal || '').slice(0, 10) === tgl &&
          (a.user_id === currentUser.id || String(a.nama_petugas || '').trim().toUpperCase() === myName) &&
          (a.status === 'Hadir' || a.status === 'Selesai Piket')
        );
        if (!canVerify && !isPeerAuthorized) {
          return { ok: false, error: 'Hanya Admin, Penanggung Jawab, atau rekan satu kelompok yang sudah absen Hadir hari ini yang dapat mengonfirmasi kehadiran.' };
        }
        const idx = db.absen.findIndex((a) => String(a.tanggal).slice(0, 10) === tgl && String(a.nama_petugas).toUpperCase() === String(payload.nama_petugas || '').toUpperCase());
        const d = new Date();
        const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        const stVal = payload.status || 'Tidak Hadir';
        const noteVal = payload.catatan || `Dikonfirmasi ${stVal} oleh ${currentUser.nama_lengkap}`;
        if (idx >= 0) {
          db.absen[idx] = {
            ...db.absen[idx],
            status: stVal,
            waktu_masuk: (stVal === 'Hadir' && (!db.absen[idx].waktu_masuk || db.absen[idx].waktu_masuk === '-')) ? hhmm : db.absen[idx].waktu_masuk,
            catatan: noteVal,
            updated_at: now
          };
          saveDemoDb(db);
          return { ok: true, item: db.absen[idx] };
        }
        const item = {
          id: genId('ABS'),
          tanggal: tgl,
          waktu_masuk: stVal === 'Hadir' ? hhmm : '-',
          waktu_pulang: '',
          kelompok: payload.kelompok || '-',
          user_id: payload.user_id || '',
          nama_petugas: payload.nama_petugas || '-',
          jabatan: payload.jabatan || 'STAFF',
          lat: '',
          lng: '',
          jarak_meter: 0,
          akurasi_gps: 0,
          foto_selfie: '',
          status: stVal,
          catatan: noteVal,
          created_at: now,
          updated_at: now
        };
        db.absen.unshift(item);
        saveDemoDb(db);
        return { ok: true, item };
      }

      case 'checkout_absen': {
        db.absen = db.absen || [];
        const idx = db.absen.findIndex((a) => a.id === payload.id);
        if (idx < 0) return { ok: false, error: 'Data absen tidak ditemukan.' };
        const d = new Date();
        const jam = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
        db.absen[idx] = { ...db.absen[idx], waktu_pulang: jam, status: 'Selesai Piket', updated_at: now };
        saveDemoDb(db);
        return { ok: true, item: db.absen[idx] };
      }

      case 'delete_absen': {
        if (currentUser.role !== 'Admin') return { ok: false, error: 'Hanya Admin yang dapat menghapus daftar hadir.' };
        db.absen = (db.absen || []).filter((a) => a.id !== payload.id);
        saveDemoDb(db);
        return { ok: true, id: payload.id };
      }

      case 'save_user': {
        if (currentUser.role !== 'Admin') return { ok: false, error: 'Hanya Admin yang dapat mengelola pengguna.' };
        const uname = String(payload.username || '').trim().toLowerCase();
        if (payload.id) {
          const idx = db.users.findIndex((u) => u.id === payload.id);
          if (idx < 0) return { ok: false, error: 'Pengguna tidak ditemukan.' };
          db.users[idx] = {
            ...db.users[idx],
            username: uname,
            nama_lengkap: payload.nama_lengkap,
            nip: payload.nip || '-',
            jabatan: payload.jabatan || '-',
            unit_bidang: payload.unit_bidang || '-',
            role: payload.role,
            aktif: payload.aktif || 'YA',
            demo_pass: payload.password ? payload.password : db.users[idx].demo_pass
          };
          addDemoLog(db, currentUser, 'UPDATE_USER', 'Pengguna', `Ubah akun ${uname}`, 'SESSION');
          saveDemoDb(db);
          return { ok: true, user: safeDemoUser(db.users[idx]) };
        } else {
          if (db.users.some((u) => u.username.toLowerCase() === uname)) {
            return { ok: false, error: 'Username sudah dipakai.' };
          }
          const newUser = {
            id: genId('USR'),
            username: uname,
            nama_lengkap: payload.nama_lengkap,
            nip: payload.nip || '-',
            jabatan: payload.jabatan || '-',
            unit_bidang: payload.unit_bidang || '-',
            role: payload.role || 'Petugas',
            demo_pass: payload.password || 'demo123',
            face_descriptors: [],
            face_enrolled: false,
            face_samples_count: 0,
            face_enrolled_at: '',
            aktif: payload.aktif || 'YA',
            last_login: ''
          };
          db.users.push(newUser);
          addDemoLog(db, currentUser, 'CREATE_USER', 'Pengguna', `Tambah akun ${uname} (${newUser.role})`, 'SESSION');
          saveDemoDb(db);
          return { ok: true, user: safeDemoUser(newUser) };
        }
      }

      case 'enroll_face': {
        const targetId = payload.user_id || currentUser.id;
        if (currentUser.role !== 'Admin' && targetId !== currentUser.id) {
          return { ok: false, error: 'Anda hanya dapat mendaftarkan wajah untuk akun sendiri.' };
        }
        const idx = db.users.findIndex((u) => u.id === targetId);
        if (idx < 0) return { ok: false, error: 'Pengguna tidak ditemukan.' };
        const clean = (payload.descriptors || []).filter((v) => Array.isArray(v) && v.length === 128);
        db.users[idx].face_descriptors = clean;
        db.users[idx].face_enrolled = clean.length > 0;
        db.users[idx].face_samples_count = clean.length;
        db.users[idx].face_enrolled_at = now;
        addDemoLog(db, currentUser, 'ENROLL_FACE', 'Pengguna', `Registrasi Face ID ${db.users[idx].nama_lengkap} (${clean.length} pose)`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, user: safeDemoUser(db.users[idx]) };
      }

      case 'delete_user': {
        if (currentUser.role !== 'Admin') return { ok: false, error: 'Hanya Admin yang dapat menghapus pengguna.' };
        if (payload.id === currentUser.id) return { ok: false, error: 'Tidak dapat menghapus akun sendiri.' };
        db.users = db.users.filter((u) => u.id !== payload.id);
        addDemoLog(db, currentUser, 'DELETE_USER', 'Pengguna', `Hapus pengguna ${payload.id}`, 'SESSION');
        saveDemoDb(db);
        return { ok: true, id: payload.id };
      }

      case 'save_settings': {
        if (currentUser.role !== 'Admin') return { ok: false, error: 'Hanya Admin yang dapat mengubah pengaturan.' };
        db.settings = { ...db.settings, ...payload };
        addDemoLog(db, currentUser, 'UPDATE_SETTINGS', 'Pengaturan', 'Perbarui pengaturan instansi & Face ID', 'SESSION');
        saveDemoDb(db);
        return { ok: true, settings: db.settings };
      }

      default:
        return { ok: false, error: `Aksi demo tidak dikenal: ${action}` };
    }
  }

  async function call(action, payload = {}) {
    if (isOnlineMode()) {
      return remoteCall(action, payload);
    }
    return demoCall(action, payload);
  }

  return {
    getGasUrl,
    setGasUrl,
    isOnlineMode,
    getSession,
    setSession,
    resetDemoDb,
    call
  };
})();
