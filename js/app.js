/**
 * SIPIKET — Main Application Controller
 * Mengelola Autentikasi Face Recognition + RBAC (Admin, Penanggung Jawab, Petugas),
 * Buku Piket (Catatan Kejadian), Buku Tamu, Jadwal Piket Fleksibel, Laporan PDF/CSV,
 * Manajemen Pengguna & Biometrik Wajah, Audit Log, serta Pengaturan Spreadsheet.
 */
(() => {
  const CFG = window.SIPIKET_CONFIG;
  const API = window.SIPIKET_API;
  const FACE = window.SIPIKET_FACE;
  const REP = window.SIPIKET_REPORTS;

  const state = {
    user: null,
    settings: { ...CFG.DEFAULT_SETTINGS },
    piket: [],
    tamu: [],
    jadwal: [],
    absen: [],
    users: [],
    logs: [],
    activeView: 'dashboard',
    jadwalMode: 'matrix',
    faceLoginController: null,
    faceEnrollController: null,
    enrollTargetUser: null,
    enrollDescriptors: [null, null, null],
    enrollPoseIndex: 0,
    pendingImportJadwal: [],
    selfieStream: null,
    selfieVerified: false,
    absenGps: null,
    absenMap: null,
    absenMapLayers: null,
    piketPhotoDataUrl: '',
    alarmMuted: false,
    alarmInterval: null,
    alarmAudioCtx: null,
    pjNotifDismissed: false,
    pjToastShown: false
  };

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  /* ==========================================================================
   * UTILITIES
   * ========================================================================== */
  function toast(message, type = 'info') {
    const container = $('#toast-container');
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function currentTimeHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function getShiftList() {
    try {
      const arr = JSON.parse(state.settings.shift_list_json || '[]');
      if (Array.isArray(arr) && arr.length) return arr;
    } catch { /* ignore */ }
    return ['Pagi (07:30 - 14:00)', 'Siang (14:00 - 20:00)', 'Malam (20:00 - 07:30)', 'Piket Harian (08:00 - 16:00)'];
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  function closeAllModals() {
    $$('.modal').forEach((m) => (m.hidden = true));
    stopEnrollCamera();
  }

  function updateClock() {
    const el = $('#live-clock');
    if (!el) return;
    const now = new Date();
    const tgl = now.toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    const jam = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    el.textContent = `${tgl} • ${jam} WIB`;
  }

  function roleBadgeClass(role) {
    if (role === 'Admin') return 'badge-danger';
    if (role === 'Penanggung Jawab') return 'badge-amber';
    return 'badge-teal';
  }

  function priorityBadgeClass(p) {
    if (p === 'Darurat') return 'badge-danger';
    if (p === 'Tinggi') return 'badge-amber';
    if (p === 'Sedang') return 'badge-blue';
    return 'badge-emerald';
  }

  function statusPiketBadgeClass(s) {
    if (s === 'Terverifikasi') return 'badge-emerald';
    if (s === 'Selesai') return 'badge-teal';
    if (s === 'Dalam Penanganan') return 'badge-amber';
    return 'badge-slate';
  }

  /* ==========================================================================
   * CONNECTION STATUS & BOOTSTRAP
   * ========================================================================== */
  function updateConnectionIndicators() {
    const online = API.isOnlineMode();
    const topDot = $('#topbar-db-dot');
    const topText = $('#topbar-db-text');
    if (topDot) topDot.className = 'status-dot status-online';
    if (topText) topText.textContent = online ? 'Cloud Aktif' : 'Sistem Aktif';
  }

  function applyBranding() {
    const s = state.settings;
    if ($('#auth-subheading')) $('#auth-subheading').textContent = `${s.nama_instansi || 'Kecamatan Cikancung'} • Kab. Bandung`;
    if ($('#sidebar-instansi')) $('#sidebar-instansi').textContent = s.nama_instansi || CFG.DEFAULT_SETTINGS.nama_instansi;
    if ($('#chk-login-liveness')) $('#chk-login-liveness').checked = String(s.require_liveness || 'true') === 'true';
  }

  async function initBootstrap() {
    // Pastikan selalu memakai DEFAULT_GAS_URL terbaru (bersihkan URL lama di localStorage jika beda)
    const storedUrl = (localStorage.getItem(CFG.STORAGE_KEYS.GAS_URL) || '').trim();
    if (storedUrl && storedUrl !== CFG.DEFAULT_GAS_URL) {
      API.setGasUrl('');
    }
    updateConnectionIndicators();
    const session = API.getSession();

    try {
      const boot = await API.call('bootstrap_status');
      if (boot.ok) {
        if (boot.settings) state.settings = { ...CFG.DEFAULT_SETTINGS, ...boot.settings };
        applyBranding();

        const hasFaces = Number(boot.enrolledFacesCount || 0) > 0;
        const emptyNotice = $('#face-empty-notice');
        if (emptyNotice) emptyNotice.hidden = hasFaces;
        // Jika belum ada 1 pun wajah terdaftar, otomatis buka tab Username & Password agar langsung bisa login
        if (!hasFaces && !session) {
          switchAuthTab('password');
        }

        if (boot.needsSetup && API.isOnlineMode()) {
          // Spreadsheet baru: tampilkan wizard aktivasi Admin pertama
          showAuthScreen();
          switchAuthTab('setup-admin');
          $('#auth-tabs').hidden = true;
          $('#auth-heading').textContent = 'Aktivasi Admin Pertama';
          $('#auth-subheading').textContent = 'Database Google Spreadsheet siap. Buat akun Administrator utama Anda.';
          return;
        }
      } else if (API.isOnlineMode()) {
        toast(boot.error || 'Gagal terhubung ke Google Apps Script.', 'error');
      }
    } catch (err) {
      if (API.isOnlineMode()) {
        toast(`Koneksi Spreadsheet gagal: ${err.message}`, 'error');
      }
    }

    if (session && session.token) {
      await enterApp();
    } else {
      showAuthScreen();
    }
  }

  /* ==========================================================================
   * AUTH SCREEN & FACE RECOGNITION LOGIN
   * ========================================================================== */
  function showAuthScreen() {
    stopFaceLogin();
    $('#app-shell').hidden = true;
    $('#auth-screen').hidden = false;
    $('#auth-tabs').hidden = false;
    if ($('#auth-heading')) $('#auth-heading').textContent = 'SIPIKET';
    if ($('#auth-subheading')) $('#auth-subheading').textContent = `${state.settings.nama_instansi || 'Kecamatan Cikancung'} • Kab. Bandung`;
    updateConnectionIndicators();
  }

  function switchAuthTab(tabName) {
    if (tabName !== 'face') stopFaceLogin();
    $$('.auth-tab').forEach((b) => b.classList.toggle('active', b.dataset.authTab === tabName));
    $$('.auth-tab-content').forEach((c) => c.classList.toggle('active', c.id === `tab-${tabName}`));
  }

  async function startFaceLogin() {
    const btnStart = $('#btn-start-face-login');
    const btnStop = $('#btn-stop-face-login');
    const statusEl = $('#login-face-status');
    const modelBadge = $('#login-model-badge');
    const livenessBadge = $('#login-liveness-badge');
    const oval = $('#login-face-oval');
    const requireLiveness = $('#chk-login-liveness').checked;

    btnStart.disabled = true;
    btnStart.textContent = 'Menyiapkan Kamera & AI Wajah...';

    try {
      state.faceLoginController = await FACE.startLoginScan({
        videoEl: $('#login-face-video'),
        canvasEl: $('#login-face-canvas'),
        requireLiveness,
        onStatus: (msg) => { statusEl.textContent = msg; },
        onModelBadge: (msg) => { modelBadge.textContent = msg; },
        onLivenessBadge: (msg) => { livenessBadge.textContent = msg; },
        onOvalState: (st) => {
          oval.classList.remove('ok', 'warn');
          if (st) oval.classList.add(st);
        },
        onVerifyDescriptor: async (descriptor, livenessPassed) => {
          const res = await API.call('login_face', { descriptor, livenessPassed });
          if (res.ok) {
            API.setSession({ token: res.token, user: res.user });
            const conf = res.match ? `${res.match.confidence}%` : 'Tinggi';
            toast(`Wajah dikenali! Selamat datang, ${res.user.nama_lengkap} (${res.user.role}) • Akurasi ${conf}`, 'success');
            await enterApp(res.user);
            return true;
          } else {
            statusEl.textContent = res.error || 'Wajah tidak dikenali. Coba posisikan ulang.';
            oval.classList.remove('ok');
            oval.classList.add('warn');
            return false;
          }
        }
      });
      btnStart.hidden = true;
      btnStop.hidden = false;
    } catch (err) {
      statusEl.textContent = err.message;
      toast(err.message, 'error');
      btnStart.disabled = false;
      btnStart.textContent = 'Mulai Pindai Wajah';
    }
  }

  function stopFaceLogin() {
    if (state.faceLoginController) {
      state.faceLoginController.stop();
      state.faceLoginController = null;
    } else {
      FACE.stopCamera();
    }
    const btnStart = $('#btn-start-face-login');
    const btnStop = $('#btn-stop-face-login');
    if (btnStart) {
      btnStart.hidden = false;
      btnStart.disabled = false;
      btnStart.textContent = 'Mulai Pindai Wajah';
    }
    if (btnStop) btnStop.hidden = true;
    const canvas = $('#login-face-canvas');
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx && ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  /* ==========================================================================
   * ENTER APP & LOAD ALL DATA
   * ========================================================================== */
  async function enterApp(prefetchedUser = null) {
    stopFaceLogin();

    // Tampilkan Dashboard secara INSTAN jika profil user baru saja terverifikasi (tidak tunggu 7 detik di layar login!)
    const curSess = API.getSession();
    const immediateUser = prefetchedUser || (curSess ? curSess.user : null);
    if (immediateUser) {
      state.user = immediateUser;
      $('#auth-screen').hidden = true;
      $('#app-shell').hidden = false;
      applyBranding();
      applyRolePermissions();
      populateStaticSelects();
      initDefaultFilterValues();
      renderAll();
      navigateTo(state.activeView || 'dashboard');
      if ($('#topbar-db-text')) $('#topbar-db-text').textContent = 'Menyinkronkan...';
    }

    try {
      const res = await API.call('get_all_data');
      if (!res.ok) {
        if (res.code === 'UNAUTHORIZED') {
          API.setSession(null);
          toast(res.error || 'Sesi berakhir. Silakan login kembali.', 'error');
          showAuthScreen();
        } else {
          toast(res.error || 'Gagal menyinkronkan sebagian data.', 'error');
        }
        return;
      }

      state.user = res.user;
      state.piket = res.piket || [];
      state.tamu = res.tamu || [];
      state.jadwal = res.jadwal || [];
      state.absen = res.absen || [];
      state.users = res.usersSummary || [];
      state.logs = res.logs || [];
      state.settings = { ...CFG.DEFAULT_SETTINGS, ...(res.settings || {}) };

      if (curSess) API.setSession({ ...curSess, user: state.user });

      $('#auth-screen').hidden = true;
      $('#app-shell').hidden = false;
      updateConnectionIndicators();

      applyBranding();
      applyRolePermissions();
      populateStaticSelects();
      initDefaultFilterValues();
      renderAll();
      navigateTo(state.activeView || 'dashboard');
    } catch (err) {
      updateConnectionIndicators();
      if (!immediateUser) {
        toast(`Gagal memuat data: ${err.message}`, 'error');
        showAuthScreen();
      } else {
        toast(`Sinkronisasi tertunda (${err.message}). Klik tombol Sinkron untuk mencoba lagi.`, 'error');
      }
    }
  }

  function applyRolePermissions() {
    const role = state.user.role;
    $('#sidebar-user-name').textContent = state.user.nama_lengkap;
    $('#sidebar-user-role').textContent = role;
    $('#sidebar-avatar').textContent = (state.user.nama_lengkap || 'U').slice(0, 1).toUpperCase();

    // Tampilkan/sembunyikan menu sesuai Role
    $$('[data-roles]').forEach((el) => {
      const allowed = el.dataset.roles.split(',').map((s) => s.trim());
      el.hidden = !allowed.includes(role);
    });

    const hasAdminMenu = role === 'Admin' || role === 'Penanggung Jawab';
    $('#nav-admin-label').hidden = !hasAdminMenu;
    $('#jadwal-manage-actions').hidden = !hasAdminMenu;

    // Pengingat pendaftaran Face ID jika user belum mendaftarkan wajahnya
    $('#banner-face-reminder').hidden = Boolean(state.user.face_enrolled);
  }

  function populateStaticSelects() {
    const shifts = getShiftList();
    const fillSelect = (id, list, keepFirst = false) => {
      const el = document.getElementById(id);
      if (!el) return;
      const first = keepFirst && el.options.length ? el.options[0].outerHTML : '';
      el.innerHTML = first + list.map((v) => `<option value="${REP.escHtml(v)}">${REP.escHtml(v)}</option>`).join('');
    };

    fillSelect('piket-shift', shifts);
    fillSelect('jadwal-shift', shifts);
    fillSelect('piket-kategori', CFG.KATEGORI_PIKET);
    fillSelect('piket-filter-kategori', CFG.KATEGORI_PIKET, true);
    fillSelect('tamu-tujuan', CFG.UNIT_BIDANG);

    // Dropdown pilih petugas di modal jadwal & Laporan Individu
    const selPetugas = $('#jadwal-petugas-select');
    if (selPetugas) {
      selPetugas.innerHTML = '<option value="">-- Ketik Manual --</option>' +
        state.users.map((u) => `<option value="${REP.escHtml(u.id)}" data-nama="${REP.escHtml(u.nama_lengkap)}" data-unit="${REP.escHtml(u.unit_bidang)}">${REP.escHtml(u.nama_lengkap)} (${REP.escHtml(u.role)})</option>`).join('');
    }
    populateReportRoleControls();
  }

  function findMyOfficialGroupLabel() {
    if (!state.user) return '';
    const myName = String(state.user.nama_lengkap || '').trim().toUpperCase();
    for (const grp of CFG.OFFICIAL_GROUPS) {
      if (grp.members.some((m) => m.nama.toUpperCase() === myName)) return grp.label;
    }
    return '';
  }

  function populateReportRoleControls() {
    if (!state.user) return;
    const role = state.user.role;
    const myKel = findMyOfficialGroupLabel();
    const selMod = $('#rep-module');
    const selKel = $('#rep-kelompok');
    const selPet = $('#rep-petugas');

    // Bangun daftar 37 pegawai untuk dropdown Laporan Individu (sesuai peran)
    if (selPet) {
      const options = [];
      CFG.OFFICIAL_GROUPS.forEach((grp) => {
        if (role === 'Penanggung Jawab' && myKel && grp.label !== myKel) return;
        grp.members.forEach((mem) => {
          if (role === 'Petugas' && mem.nama.toUpperCase() !== String(state.user.nama_lengkap || '').trim().toUpperCase()) return;
          options.push(`<option value="${REP.escHtml(mem.nama)}">${REP.escHtml(mem.nama)} — ${REP.escHtml(grp.label)} (${REP.escHtml(mem.jabatan)})</option>`);
        });
      });
      if (role === 'Petugas' && options.length === 0) {
        options.push(`<option value="${REP.escHtml(state.user.nama_lengkap)}">${REP.escHtml(state.user.nama_lengkap)}</option>`);
      }
      selPet.innerHTML = options.join('');
    }

    // Batasi & set default sesuai peran (Admin / PJ / Petugas)
    if (role === 'Petugas') {
      // Petugas fokus ke Laporan Individu pribadinya (sembunyikan rekap semua orang)
      if (selMod) {
        const optRekap = selMod.querySelector('option[value="rekap_kehadiran"]');
        if (optRekap) optRekap.hidden = true;
        if (selMod.value === 'rekap_kehadiran') selMod.value = 'individu';
      }
      if (selPet) selPet.disabled = true;
    } else if (role === 'Penanggung Jawab') {
      if (selMod) {
        const optRekap = selMod.querySelector('option[value="rekap_kehadiran"]');
        if (optRekap) optRekap.hidden = false;
      }
      if (selKel && myKel) {
        selKel.value = myKel;
      }
      if (selPet) selPet.disabled = false;
    } else {
      // Admin: akses penuh semua kelompok & semua individu
      if (selMod) {
        const optRekap = selMod.querySelector('option[value="rekap_kehadiran"]');
        if (optRekap) optRekap.hidden = false;
      }
      if (selPet) selPet.disabled = false;
    }
    syncReportPeriodInputs();
  }

  function initDefaultFilterValues() {
    const today = CFG.todayStr();
    const month = today.slice(0, 7);
    if (!$('#jadwal-filter-month').value) $('#jadwal-filter-month').value = month;
    if (!$('#rep-month').value) $('#rep-month').value = month;
    if (!$('#rep-date-single').value) $('#rep-date-single').value = today;
    if (!$('#rep-date-from').value) $('#rep-date-from').value = `${month}-01`;
    if (!$('#rep-date-to').value) $('#rep-date-to').value = today;
  }

  function navigateTo(viewName) {
    const target = document.getElementById(`view-${viewName}`);
    if (!target) viewName = 'dashboard';
    state.activeView = viewName;

    $$('.view-section').forEach((s) => s.classList.toggle('active', s.id === `view-${viewName}`));
    $$('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === viewName));

    const meta = {
      dashboard: ['Dashboard Operasional', 'Ringkasan Buku Piket, Daftar Hadir, Buku Tamu & Jadwal Piket hari ini'],
      absen: ['Daftar Hadir Piket (Selfie & Radius 100 m)', 'Absen kehadiran khusus petugas terjadwal hari ini di dalam radius 100 meter Kantor'],
      piket: ['Buku Piket (Catatan Kejadian)', 'Pencatatan kejadian di dalam & di luar kantor (GPS + Foto) serta verifikasi PJ'],
      tamu: ['Buku Tamu Instansi', 'Registrasi kunjungan tamu, tujuan bidang & check-out real-time'],
      jadwal: ['Jadwal Piket Petugas', 'Matriks Hijau Resmi 6 Kelompok — Rotasi 1 Tahun Penuh Kecamatan Cikancung'],
      laporan: ['Laporan & Ekspor (PDF / CSV)', 'Cetak laporan resmi berkop surat Kecamatan Cikancung harian & bulanan'],
      users: ['Pengguna & Biometrik Face ID', 'Pengelolaan peran Admin, Penanggung Jawab, Petugas & registrasi 3 pose wajah'],
      logs: ['Audit Log Aktivitas', 'Riwayat login Face ID, absensi, verifikasi & perubahan data sistem'],
      settings: ['Pengaturan Instansi & Face ID', 'Titik koordinat kantor, kalibrasi akurasi wajah, kop laporan PDF & cadangan data']
    };
    const [title, sub] = meta[viewName] || meta.dashboard;
    $('#page-title').textContent = title;
    $('#page-subtitle').textContent = sub;

    if (viewName !== 'absen') stopSelfieCamera();
    if (viewName === 'absen') {
      renderAbsenView();
      setTimeout(() => initOrUpdateAbsenMap(), 120);
      if (!state.absenGps) refreshAbsenGPS();
    }
    if (viewName === 'laporan') renderReportPreview();
    if (viewName === 'settings') fillSettingsForm();

    // Tutup sidebar mobile
    $('#sidebar').classList.remove('open');
    $('#sidebar-backdrop').classList.remove('show');
  }

  /* ==========================================================================
   * RENDER ALL VIEWS
   * ========================================================================== */
  function renderAll() {
    renderDashboard();
    renderAbsenView();
    renderPiketTable();
    renderTamuTable();
    renderJadwalTable();
    renderUsersTable();
    renderLogsTable();
    if (state.activeView === 'laporan') renderReportPreview();
  }

  function renderDashboard() {
    const today = CFG.todayStr();
    const monthPrefix = today.slice(0, 7);

    const piketToday = state.piket.filter((p) => String(p.tanggal).slice(0, 10) === today);
    const piketMonth = state.piket.filter((p) => String(p.tanggal).slice(0, 7) === monthPrefix);
    const piketPending = state.piket.filter((p) => p.status !== 'Terverifikasi');

    const tamuToday = state.tamu.filter((t) => String(t.tanggal).slice(0, 10) === today);
    const tamuActive = state.tamu.filter((t) => t.status === 'Berkunjung');

    const kelToday = CFG.getKelompokForDate(today);
    const grpToday = CFG.OFFICIAL_GROUPS.find((g) => g.kelompok === kelToday);
    const jadwalTodaySaved = state.jadwal.filter((j) => String(j.tanggal).slice(0, 10) === today);
    const jadwalToday = jadwalTodaySaved.length
      ? jadwalTodaySaved
      : (grpToday ? grpToday.members.map((m) => ({
          petugas_nama: m.nama,
          jabatan_unit: m.jabatan,
          regu_kelompok: grpToday.label,
          penanggung_jawab: grpToday.pj,
          status_tugas: 'Terjadwal'
        })) : []);

    $('#kpi-piket-today').textContent = piketToday.length;
    $('#kpi-piket-month').textContent = `${piketMonth.length} kejadian bulan ini`;
    $('#kpi-piket-pending').textContent = piketPending.length;
    const verifiedCount = state.piket.filter((p) => p.status === 'Terverifikasi').length;
    const verifEl = $('#kpi-piket-verif-rate');
    if (verifEl) {
      verifEl.textContent = state.piket.length
        ? `${verifiedCount} dari ${state.piket.length} laporan terverifikasi PJ`
        : 'Belum ada laporan menunggu';
    }
    $('#kpi-tamu-today').textContent = tamuToday.length;
    $('#kpi-tamu-active').textContent = `${tamuActive.length} tamu sedang berkunjung`;
    $('#kpi-jadwal-today').textContent = jadwalToday.length;
    $('#kpi-jadwal-date').textContent = `${CFG.getDayNameId(today)}, ${REP.formatDateIndo(today)}`;

    // Perbarui Hero Banner Dashboard
    const heroDate = $('#dash-hero-date');
    const heroGreet = $('#dash-hero-greeting');
    const heroKel = $('#dash-hero-kelompok');
    if (heroDate) heroDate.textContent = `${CFG.getDayNameId(today)}, ${REP.formatDateIndo(today)} • ${state.settings.nama_instansi || 'KECAMATAN CIKANCUNG'}`;
    if (heroGreet && state.user) {
      const hr = new Date().getHours();
      const salam = hr < 11 ? 'Selamat Pagi' : hr < 15 ? 'Selamat Siang' : hr < 18 ? 'Selamat Sore' : 'Selamat Malam';
      heroGreet.textContent = `${salam}, ${state.user.nama_lengkap}`;
    }
    if (heroKel && grpToday) {
      heroKel.innerHTML = `Bertugas hari ini: <strong>${REP.escHtml(grpToday.label)}</strong> &bull; Penanggung Jawab: <strong>${REP.escHtml(grpToday.pj)}</strong> (${grpToday.members.length} personel)`;
    }

    const bPiket = $('#badge-pending-piket');
    bPiket.textContent = piketPending.length;
    bPiket.hidden = piketPending.length === 0;

    const bTamu = $('#badge-active-tamu');
    bTamu.textContent = tamuActive.length;
    bTamu.hidden = tamuActive.length === 0;

    const absenTodayCount = state.absen.filter((a) => String(a.tanggal || '').slice(0, 10) === today && (a.status === 'Hadir' || a.status === 'Selesai Piket')).length;
    const bAbsen = $('#badge-absen-today');
    if (bAbsen) {
      bAbsen.textContent = absenTodayCount;
      bAbsen.hidden = absenTodayCount === 0;
    }

    // Render Panel Status Kehadiran Kelompok Hari Ini (Hadir vs Belum Absen + Konfirmasi Rekan)
    renderDashboardAttendance();
    evaluateAttendanceAlarmAndPJNotif();

    // Kejadian Terbaru
    const recentPiket = [...state.piket].sort((a, b) => String(b.tanggal + b.waktu).localeCompare(String(a.tanggal + a.waktu))).slice(0, 5);
    $('#dash-recent-piket').innerHTML = recentPiket.length
      ? recentPiket.map((p) => `
        <div class="list-item">
          <div class="list-item-top">
            <span class="list-item-title">${REP.escHtml(p.kategori)} — ${REP.escHtml(p.lokasi)}</span>
            <div class="action-btns">
              <span class="badge ${priorityBadgeClass(p.prioritas)}">${REP.escHtml(p.prioritas)}</span>
              <span class="badge ${statusPiketBadgeClass(p.status)}">${REP.escHtml(p.status)}</span>
            </div>
          </div>
          <p class="list-item-desc">${REP.escHtml(p.uraian_kejadian)}</p>
          <div class="list-item-meta">
            <span>📅 ${REP.escHtml(p.tanggal)} ${REP.escHtml(p.waktu)} WIB</span>
            <span>👤 ${REP.escHtml(p.petugas_nama)}</span>
            <span>🕒 ${REP.escHtml(p.shift)}</span>
          </div>
        </div>
      `).join('')
      : '<div class="empty-state">Belum ada catatan kejadian piket.</div>';

    // Jadwal Piket Hari Ini (Kelompok Aktif)
    $('#dash-today-jadwal').innerHTML = jadwalToday.length
      ? `
        <div class="list-item" style="background:#f2faf3; border-color:#86efac;">
          <div class="list-item-top">
            <span class="list-item-title">${REP.escHtml(jadwalToday[0].regu_kelompok || `Kelompok ${kelToday}`)}</span>
            <span class="badge badge-emerald">PJ: ${REP.escHtml(jadwalToday[0].penanggung_jawab || '-')}</span>
          </div>
          <div class="list-item-meta">
            ${jadwalToday.map((j) => `<span>• <strong>${REP.escHtml(j.petugas_nama)}</strong> (${REP.escHtml(j.jabatan_unit || 'STAFF')})</span>`).join('')}
          </div>
        </div>
      `
      : '<div class="empty-state">Belum ada jadwal piket terdaftar untuk hari ini.</div>';

    // Tamu Sedang Berkunjung
    $('#dash-active-tamu').innerHTML = tamuActive.length
      ? tamuActive.slice(0, 5).map((t) => `
        <div class="list-item">
          <div class="list-item-top">
            <div>
              <div class="list-item-title">${REP.escHtml(t.nama_tamu)} <span class="muted">(${REP.escHtml(t.instansi_asal)})</span></div>
              <div class="list-item-meta">Masuk ${REP.escHtml(t.jam_masuk)} • Tujuan: ${REP.escHtml(t.tujuan_bidang)}</div>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-checkout-tamu="${REP.escHtml(t.id)}">Check-Out</button>
          </div>
        </div>
      `).join('')
      : '<div class="empty-state">Tidak ada tamu yang sedang berkunjung saat ini.</div>';
  }

  function renderPiketTable() {
    const q = ($('#piket-search').value || '').toLowerCase();
    const from = $('#piket-date-from').value;
    const to = $('#piket-date-to').value;
    const kat = $('#piket-filter-kategori').value;
    const st = $('#piket-filter-status').value;

    const filtered = state.piket.filter((p) => {
      const d = String(p.tanggal || '').slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (kat && p.kategori !== kat) return false;
      if (st && p.status !== st) return false;
      if (q) {
        const hay = `${p.uraian_kejadian} ${p.tindak_lanjut} ${p.lokasi} ${p.petugas_nama} ${p.kategori}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => String(b.tanggal + b.waktu).localeCompare(String(a.tanggal + a.waktu)));

    const canVerify = state.user.role === 'Admin' || state.user.role === 'Penanggung Jawab';
    const isAdmin = state.user.role === 'Admin';

    $('#tbody-piket').innerHTML = filtered.length
      ? filtered.map((p) => {
        const canEdit = isAdmin || canVerify || (p.petugas_id === state.user.id && p.status !== 'Terverifikasi');
        return `
          <tr>
            <td>
              <div class="cell-main">${REP.escHtml(p.tanggal)} • ${REP.escHtml(p.waktu)}</div>
              <div class="cell-sub">${REP.escHtml(p.shift)}</div>
            </td>
            <td>
              <div class="cell-main">${REP.escHtml(p.kategori)}</div>
              <div class="cell-sub"><span class="badge ${priorityBadgeClass(p.prioritas)}">${REP.escHtml(p.prioritas)}</span></div>
            </td>
            <td>
              <div class="cell-main">${REP.escHtml(p.lokasi)}</div>
              <div class="cell-sub">
                <span class="badge ${p.area_kejadian === 'Di Luar Kantor' ? 'badge-amber' : 'badge-teal'}">${REP.escHtml(p.area_kejadian || 'Di Dalam Kantor')}</span>
                ${p.unit_bidang ? ` • ${REP.escHtml(p.unit_bidang)}` : ''}
              </div>
              ${p.gps_lat && p.gps_lng ? `<a class="gps-link-chip" href="https://www.google.com/maps?q=${encodeURIComponent(p.gps_lat + ',' + p.gps_lng)}" target="_blank" rel="noopener">📍 ${REP.escHtml(p.gps_lat)}, ${REP.escHtml(p.gps_lng)}</a>` : ''}
            </td>
            <td style="min-width:240px;">
              <div>${REP.escHtml(p.uraian_kejadian)}</div>
              ${p.tindak_lanjut ? `<div class="cell-sub"><strong>Tindak Lanjut:</strong> ${REP.escHtml(p.tindak_lanjut)}</div>` : ''}
              ${p.catatan_pj ? `<div class="cell-sub" style="color:#065f46;"><strong>Catatan PJ:</strong> ${REP.escHtml(p.catatan_pj)}</div>` : ''}
              ${p.foto_dokumentasi ? `<div style="margin-top:6px;"><img class="thumb-photo" src="${p.foto_dokumentasi}" alt="Foto Kejadian" data-preview-photo="${REP.escHtml(p.id)}" data-preview-type="piket" title="Klik untuk memperbesar foto dokumentasi"/></div>` : ''}
            </td>
            <td>
              <div class="cell-main">${REP.escHtml(p.petugas_nama)}</div>
              ${p.verifikasi_oleh ? `<div class="cell-sub">Verif: ${REP.escHtml(p.verifikasi_oleh)}</div>` : ''}
            </td>
            <td><span class="badge ${statusPiketBadgeClass(p.status)}">${REP.escHtml(p.status)}</span></td>
            <td class="text-right">
              <div class="action-btns">
                ${canVerify ? `<button type="button" class="btn btn-secondary btn-xs" data-verify-piket="${REP.escHtml(p.id)}">Verifikasi</button>` : ''}
                ${canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-edit-piket="${REP.escHtml(p.id)}">Edit</button>` : ''}
                ${isAdmin ? `<button type="button" class="btn btn-danger btn-xs" data-del-piket="${REP.escHtml(p.id)}">Hapus</button>` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('')
      : '<tr><td colspan="7" class="empty-state">Tidak ada catatan kejadian Buku Piket yang cocok.</td></tr>';
  }

  function renderTamuTable() {
    const q = ($('#tamu-search').value || '').toLowerCase();
    const from = $('#tamu-date-from').value;
    const to = $('#tamu-date-to').value;
    const st = $('#tamu-filter-status').value;

    const filtered = state.tamu.filter((t) => {
      const d = String(t.tanggal || '').slice(0, 10);
      if (from && d < from) return false;
      if (to && d > to) return false;
      if (st && t.status !== st) return false;
      if (q) {
        const hay = `${t.nama_tamu} ${t.instansi_asal} ${t.keperluan} ${t.tujuan_bidang} ${t.bertemu_dengan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => String(b.tanggal + b.jam_masuk).localeCompare(String(a.tanggal + a.jam_masuk)));

    const isAdmin = state.user.role === 'Admin';

    $('#tbody-tamu').innerHTML = filtered.length
      ? filtered.map((t) => `
        <tr>
          <td>
            <div class="cell-main">${REP.escHtml(t.tanggal)}</div>
            <div class="cell-sub">${REP.escHtml(t.jam_masuk)} – ${REP.escHtml(t.jam_keluar || 'Aktif')}</div>
          </td>
          <td>
            <div class="cell-main">${REP.escHtml(t.nama_tamu)} <span class="badge badge-slate">${Number(t.jumlah_orang || 1)} org</span></div>
            <div class="cell-sub">${REP.escHtml(t.instansi_asal)}</div>
          </td>
          <td>
            <div class="cell-main">${REP.escHtml(t.no_hp || '-')}</div>
            <div class="cell-sub">ID: ${REP.escHtml(t.nik_identitas || '-')}</div>
          </td>
          <td>
            <div class="cell-main">${REP.escHtml(t.tujuan_bidang)}</div>
            <div class="cell-sub">Bertemu: ${REP.escHtml(t.bertemu_dengan || '-')}</div>
          </td>
          <td style="min-width:200px;">
            <div>${REP.escHtml(t.keperluan)}</div>
            ${t.catatan ? `<div class="cell-sub">Ket: ${REP.escHtml(t.catatan)}</div>` : ''}
          </td>
          <td>
            <span class="badge ${t.status === 'Berkunjung' ? 'badge-amber' : 'badge-emerald'}">${REP.escHtml(t.status)}</span>
          </td>
          <td class="text-right">
            <div class="action-btns">
              ${t.status === 'Berkunjung' ? `<button type="button" class="btn btn-primary btn-xs" data-checkout-tamu="${REP.escHtml(t.id)}">Check-Out</button>` : ''}
              <button type="button" class="btn btn-outline btn-xs" data-edit-tamu="${REP.escHtml(t.id)}">Edit</button>
              ${isAdmin ? `<button type="button" class="btn btn-danger btn-xs" data-del-tamu="${REP.escHtml(t.id)}">Hapus</button>` : ''}
            </div>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="7" class="empty-state">Tidak ada data Buku Tamu yang cocok.</td></tr>';
  }

  function renderJadwalTable() {
    const monthVal = $('#jadwal-filter-month').value || CFG.todayStr().slice(0, 7);
    const q = ($('#jadwal-search').value || '').toLowerCase();
    const onlyMine = $('#jadwal-only-mine').checked;
    const canManage = state.user.role === 'Admin' || state.user.role === 'Penanggung Jawab';

    // 0. Render 12-Month Quick Switcher Pills untuk tahun yang sedang dipilih
    const pillsWrap = $('#jadwal-month-pills');
    if (pillsWrap) {
      const selYear = Number(String(monthVal).slice(0, 4)) || 2027;
      const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      pillsWrap.innerHTML = shortMonths.map((label, idx) => {
        const mStr = `${selYear}-${String(idx + 1).padStart(2, '0')}`;
        const startKel = CFG.getKelompokForDate(`${mStr}-01`);
        const isActive = mStr === monthVal;
        return `<button type="button" class="month-pill-btn ${isActive ? 'active' : ''}" data-pick-month="${mStr}">${label} ${selYear}<small>Tgl 1: Kel ${startKel}</small></button>`;
      }).join('');
    }

    // 1. Render Matriks Resmi (1..31 hijau seperti dokumen Kecamatan Cikancung)
    const matrixWrap = $('#jadwal-matrix-wrap');
    const listWrap = $('#jadwal-list-wrap');
    if (matrixWrap && listWrap) {
      matrixWrap.hidden = state.jadwalMode !== 'matrix';
      listWrap.hidden = state.jadwalMode !== 'list';
    }

    const monthLabelEl = $('#jadwal-matrix-month-label');
    if (monthLabelEl) monthLabelEl.textContent = `BULAN ${REP.formatMonthIndo(monthVal).toUpperCase()}`;

    const matrixTable = $('#jadwal-matrix-table');
    if (matrixTable) {
      matrixTable.innerHTML = REP.buildScheduleMatrixHTML(monthVal, state.jadwal, {
        isPrint: false,
        search: q,
        onlyMineName: onlyMine ? state.user.nama_lengkap : ''
      });
    }

    // Perbarui nama pejabat penandatangan di bawah Matriks
    const s = state.settings;
    if ($('#matrix-camat-jabatan')) $('#matrix-camat-jabatan').innerHTML = `<strong>${REP.escHtml(s.jabatan_pimpinan || 'CAMAT CIKANCUNG')}</strong>`;
    if ($('#matrix-camat-nama')) $('#matrix-camat-nama').textContent = s.nama_pimpinan || 'AL AZHAR';
    if ($('#matrix-camat-nip')) $('#matrix-camat-nip').textContent = s.nip_pimpinan || 'NIP. 19710526 200701 1 006';
    if ($('#matrix-kaunit-jabatan')) $('#matrix-kaunit-jabatan').innerHTML = `<strong>${REP.escHtml(s.jabatan_kaunit || 'KAUNIT POL PP CIKANCUNG')}</strong>`;
    if ($('#matrix-kaunit-nama')) $('#matrix-kaunit-nama').textContent = s.nama_kaunit || 'TATANG SUARSA, S.PD';
    if ($('#matrix-kaunit-nip')) $('#matrix-kaunit-nip').textContent = s.nip_kaunit || 'NIP. 19711127 199403 1 004';
    const [my, mm] = String(monthVal).split('-').map(Number);
    const prevEnd = new Date(my, mm - 1, 0);
    const prevEndStr = `${prevEnd.getFullYear()}-${String(prevEnd.getMonth() + 1).padStart(2, '0')}-${String(prevEnd.getDate()).padStart(2, '0')}`;
    if ($('#matrix-sign-date')) $('#matrix-sign-date').textContent = `Cikancung, ${REP.formatDateIndo(prevEndStr)}`;

    // 2. Render Daftar Harian
    const filtered = state.jadwal.filter((j) => {
      if (monthVal && String(j.tanggal || '').slice(0, 7) !== monthVal) return false;
      if (onlyMine) {
        const matchId = j.petugas_id && j.petugas_id === state.user.id;
        const matchName = String(j.petugas_nama || '').toLowerCase().includes(String(state.user.nama_lengkap || '').toLowerCase());
        if (!matchId && !matchName) return false;
      }
      if (q) {
        const hay = `${j.petugas_nama} ${j.regu_kelompok} ${j.shift} ${j.jabatan_unit} ${j.penanggung_jawab} ${j.keterangan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => String(a.tanggal + a.regu_kelompok + a.petugas_nama).localeCompare(String(b.tanggal + b.regu_kelompok + b.petugas_nama)));

    $('#tbody-jadwal').innerHTML = filtered.length
      ? filtered.map((j) => `
        <tr>
          <td>
            <div class="cell-main">${REP.escHtml(j.tanggal)}</div>
            <div class="cell-sub">${REP.escHtml(j.hari || CFG.getDayNameId(j.tanggal))}</div>
          </td>
          <td><span class="badge badge-emerald">${REP.escHtml(j.regu_kelompok)}</span></td>
          <td><div class="cell-main">${REP.escHtml(j.petugas_nama)}</div></td>
          <td>${REP.escHtml(j.jabatan_unit || '-')}</td>
          <td>${REP.escHtml(j.penanggung_jawab || '-')}</td>
          <td>
            <span class="badge ${j.status_tugas === 'Hadir / Bertugas' || j.status_tugas === 'Selesai' ? 'badge-emerald' : 'badge-blue'}">${REP.escHtml(j.status_tugas)}</span>
            ${j.keterangan ? `<div class="cell-sub">${REP.escHtml(j.keterangan)}</div>` : ''}
          </td>
          <td class="text-right">
            <div class="action-btns">
              ${canManage ? `
                <button type="button" class="btn btn-outline btn-xs" data-edit-jadwal="${REP.escHtml(j.id)}">Edit</button>
                <button type="button" class="btn btn-danger btn-xs" data-del-jadwal="${REP.escHtml(j.id)}">Hapus</button>
              ` : '<span class="muted">-</span>'}
            </div>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="7" class="empty-state">Belum ada entri harian tersimpan di database untuk bulan ini. Klik "Generate Rotasi Bulan Ini" untuk menyimpan ke Google Spreadsheet.</td></tr>';
  }

  function renderUsersTable() {
    const isAdmin = state.user.role === 'Admin';
    $('#tbody-users').innerHTML = state.users.length
      ? state.users.map((u) => `
        <tr>
          <td>
            <div class="cell-main">${REP.escHtml(u.nama_lengkap)}</div>
            <div class="cell-sub">@${REP.escHtml(u.username)}</div>
          </td>
          <td>
            <div class="cell-main">${REP.escHtml(u.jabatan || '-')}</div>
            <div class="cell-sub">${REP.escHtml(u.unit_bidang || '-')} • NIP: ${REP.escHtml(u.nip || '-')}</div>
          </td>
          <td><span class="badge ${roleBadgeClass(u.role)}">${REP.escHtml(u.role)}</span></td>
          <td>
            ${u.face_enrolled
              ? `<span class="badge badge-emerald">Terdaftar (${u.face_samples_count} pose)</span>`
              : `<span class="badge badge-amber">Belum Terdaftar</span>`}
          </td>
          <td><span class="badge ${u.aktif !== 'TIDAK' ? 'badge-teal' : 'badge-slate'}">${u.aktif !== 'TIDAK' ? 'Aktif' : 'Nonaktif'}</span></td>
          <td><span class="muted">${u.last_login ? REP.escHtml(String(u.last_login).slice(0, 16).replace('T', ' ')) : '-'}</span></td>
          <td class="text-right">
            <div class="action-btns">
              ${(isAdmin || u.id === state.user.id) ? `<button type="button" class="btn btn-primary btn-xs" data-enroll-user="${REP.escHtml(u.id)}">${u.face_enrolled ? 'Perbarui Wajah' : 'Daftar Wajah'}</button>` : ''}
              ${isAdmin ? `<button type="button" class="btn btn-outline btn-xs" data-edit-user="${REP.escHtml(u.id)}">Edit</button>` : ''}
              ${(isAdmin && u.id !== state.user.id) ? `<button type="button" class="btn btn-danger btn-xs" data-del-user="${REP.escHtml(u.id)}">Hapus</button>` : ''}
            </div>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="7" class="empty-state">Belum ada data pengguna.</td></tr>';
  }

  function renderLogsTable() {
    $('#tbody-logs').innerHTML = state.logs.length
      ? state.logs.map((l) => `
        <tr>
          <td><span class="muted">${REP.escHtml(String(l.timestamp || '').slice(0, 19).replace('T', ' '))}</span></td>
          <td><strong>${REP.escHtml(l.user_nama)}</strong></td>
          <td><span class="badge ${roleBadgeClass(l.role)}">${REP.escHtml(l.role)}</span></td>
          <td><code>${REP.escHtml(l.aksi)}</code> <span class="muted">${REP.escHtml(l.modul)}</span></td>
          <td>${REP.escHtml(l.detail)}</td>
          <td><span class="badge ${l.metode_auth === 'FACE_ID' ? 'badge-emerald' : 'badge-slate'}">${REP.escHtml(l.metode_auth)}</span></td>
        </tr>
      `).join('')
      : '<tr><td colspan="6" class="empty-state">Belum ada catatan Audit Log.</td></tr>';
  }

  /* ==========================================================================
   * DAFTAR HADIR PIKET (SELFIE + RADIUS 100M + VALIDASI JADWAL HARI INI)
   * ========================================================================== */
  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function getOfficeGeoConfig() {
    return {
      lat: parseFloat(state.settings.kantor_lat || '-6.9922'),
      lng: parseFloat(state.settings.kantor_lng || '107.8275'),
      radius: parseFloat(state.settings.kantor_radius_m || '100')
    };
  }

  function getTodayScheduleEligibility() {
    const today = CFG.todayStr();
    const kelNo = CFG.getKelompokForDate(today);
    const grp = CFG.OFFICIAL_GROUPS.find((g) => g.kelompok === kelNo);
    const myName = String(state.user ? state.user.nama_lengkap : '').trim().toUpperCase();
    const myId = String(state.user ? state.user.id : '');

    // 1. Cek di jadwal database hari ini terlebih dahulu
    const todayRows = state.jadwal.filter((j) => String(j.tanggal || '').slice(0, 10) === today);
    let myEntry = todayRows.find((j) =>
      (j.petugas_id && String(j.petugas_id) === myId) ||
      String(j.petugas_nama || '').trim().toUpperCase() === myName
    );

    // 2. Fallback cek roster resmi hari ini jika jadwal hari ini belum disimpan manual
    if (!myEntry && todayRows.length === 0 && grp) {
      const m = grp.members.find((x) => x.nama.toUpperCase() === myName);
      if (m) {
        myEntry = { regu_kelompok: grp.label, petugas_nama: m.nama, jabatan_unit: m.jabatan, penanggung_jawab: grp.pj };
      }
    }

    // Cari jadwal berikutnya jika hari ini tidak bertugas
    let nextDate = '';
    if (!myEntry) {
      const future = state.jadwal
        .filter((j) => String(j.tanggal || '').slice(0, 10) > today && (
          (j.petugas_id && String(j.petugas_id) === myId) ||
          String(j.petugas_nama || '').trim().toUpperCase() === myName
        ))
        .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)));
      if (future.length) nextDate = String(future[0].tanggal).slice(0, 10);
    }

    const myTodayAbsen = state.absen.find((a) =>
      String(a.tanggal || '').slice(0, 10) === today &&
      (String(a.user_id) === myId || String(a.nama_petugas || '').trim().toUpperCase() === myName)
    );

    return {
      today,
      todayGroupLabel: grp ? grp.label : `Kelompok ${kelNo}`,
      todayGroupPJ: grp ? grp.pj : '-',
      eligible: Boolean(myEntry),
      myEntry,
      myTodayAbsen,
      nextDate
    };
  }

  function renderAbsenView() {
    if (!state.user) return;
    const elig = getTodayScheduleEligibility();
    const office = getOfficeGeoConfig();

    const banner = $('#absen-eligibility-banner');
    const bannerText = $('#absen-eligibility-text');
    const kelBadge = $('#absen-kelompok-badge');
    const radiusPill = $('#absen-radius-pill');
    const maxRadiusVal = $('#absen-max-radius-val');
    const coordsText = $('#absen-coords-text');

    if (kelBadge) kelBadge.textContent = elig.myEntry ? elig.myEntry.regu_kelompok : `Hari Ini: ${elig.todayGroupLabel}`;
    if (radiusPill) radiusPill.textContent = `Radius: maks. ${office.radius} m`;
    if (maxRadiusVal) maxRadiusVal.textContent = `${office.radius} m`;
    if (coordsText) coordsText.textContent = `Titik Kantor ${state.settings.nama_instansi || 'Kecamatan Cikancung'}: ${office.lat.toFixed(6)}, ${office.lng.toFixed(6)} (batas ${office.radius} m)`;

    if (elig.myTodayAbsen) {
      banner.className = 'info-banner info-teal';
      bannerText.innerHTML = `<strong>Sudah Absen Hadir Hari Ini ✓</strong> — Tercatat masuk pukul <strong>${REP.escHtml(elig.myTodayAbsen.waktu_masuk)} WIB</strong> (${REP.escHtml(elig.myTodayAbsen.jarak_meter)} m dari kantor).`;
    } else if (elig.eligible) {
      banner.className = 'info-banner info-teal';
      bannerText.innerHTML = `<strong>Anda Terjadwal Piket Hari Ini (${REP.escHtml(elig.myEntry.regu_kelompok)}) ✓</strong> — Silakan pastikan GPS berada dalam radius <strong>${office.radius} m</strong> dari Kantor lalu ambil foto selfie kehadiran.`;
    } else {
      banner.className = 'info-banner info-amber';
      bannerText.innerHTML = `<strong>Anda Tidak Terjadwal Piket Hari Ini.</strong> Hari ini adalah giliran <strong>${REP.escHtml(elig.todayGroupLabel)}</strong> (PJ: ${REP.escHtml(elig.todayGroupPJ)}).${elig.nextDate ? ` Jadwal piket Anda berikutnya: <strong>${REP.formatDateIndo(elig.nextDate)}</strong>.` : ''} Hanya petugas yang terjadwal hari ini yang dapat mengirim absen.`;
    }

    // Box sudah absen / tombol selesai piket
    const alreadyBox = $('#absen-already-box');
    const alreadyText = $('#absen-already-text');
    const btnCheckout = $('#btn-checkout-my-absen');
    if (elig.myTodayAbsen) {
      alreadyBox.hidden = false;
      alreadyText.innerHTML = elig.myTodayAbsen.waktu_pulang
        ? `Kehadiran hari ini lengkap: Masuk <strong>${REP.escHtml(elig.myTodayAbsen.waktu_masuk)} WIB</strong> • Selesai <strong>${REP.escHtml(elig.myTodayAbsen.waktu_pulang)} WIB</strong>.`
        : `Masuk pukul <strong>${REP.escHtml(elig.myTodayAbsen.waktu_masuk)} WIB</strong> • Status: <strong>${REP.escHtml(elig.myTodayAbsen.status)}</strong>.`;
      btnCheckout.hidden = Boolean(elig.myTodayAbsen.waktu_pulang);
      btnCheckout.dataset.absenId = elig.myTodayAbsen.id;
    } else {
      alreadyBox.hidden = true;
    }

    updateAbsenSubmitButtonState();
    renderAbsenTable();
  }

  function updateAbsenSubmitButtonState() {
    const elig = getTodayScheduleEligibility();
    const office = getOfficeGeoConfig();
    const btnSubmit = $('#btn-submit-absen');
    const btnStartCam = $('#btn-start-selfie');
    const withinRadius = Boolean(state.absenGps && state.absenGps.distance <= office.radius);

    if (btnStartCam) btnStartCam.disabled = !elig.eligible || Boolean(elig.myTodayAbsen);
    if (btnSubmit) {
      const canSend = elig.eligible && !elig.myTodayAbsen && withinRadius && Boolean(state.selfieVerified);
      btnSubmit.disabled = !canSend;
      if (elig.myTodayAbsen) btnSubmit.textContent = `Tercatat ${elig.myTodayAbsen.status} Hari Ini ✓`;
      else if (!elig.eligible) btnSubmit.textContent = 'Terkunci — Bukan Jadwal Piket Anda Hari Ini';
      else if (!state.absenGps) btnSubmit.textContent = 'Menunggu Titik Lokasi GPS...';
      else if (!withinRadius) btnSubmit.textContent = `Di Luar Radius (${state.absenGps.distance} m > ${office.radius} m)`;
      else if (!state.selfieVerified) btnSubmit.textContent = 'Klik "Verifikasi Selfie Sekarang" Terlebih Dahulu';
      else btnSubmit.textContent = `Catat Hadir Piket (${state.absenGps.distance} m ✓ — Tanpa Upload Foto)`;
    }
  }

  function initOrUpdateAbsenMap() {
    if (typeof L === 'undefined') return;
    const mapEl = document.getElementById('absen-map');
    if (!mapEl) return;
    const office = getOfficeGeoConfig();

    if (!state.absenMap) {
      state.absenMap = L.map('absen-map', { zoomControl: true }).setView([office.lat, office.lng], 17);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap'
      }).addTo(state.absenMap);
      state.absenMapLayers = L.layerGroup().addTo(state.absenMap);
    }

    state.absenMapLayers.clearLayers();
    // Marker Kantor + Lingkaran Radius 100 m
    L.circle([office.lat, office.lng], {
      radius: office.radius,
      color: '#059669',
      fillColor: '#10b981',
      fillOpacity: 0.18,
      weight: 2.5
    }).addTo(state.absenMapLayers);

    L.circleMarker([office.lat, office.lng], {
      radius: 8,
      color: '#064e3b',
      fillColor: '#0f767c',
      fillOpacity: 1,
      weight: 2
    }).bindPopup(`<strong>${REP.escHtml(state.settings.nama_instansi || 'Kantor Kecamatan Cikancung')}</strong><br/>Radius absen: ${office.radius} m`).addTo(state.absenMapLayers);

    if (state.absenGps) {
      const ok = state.absenGps.distance <= office.radius;
      L.circleMarker([state.absenGps.lat, state.absenGps.lng], {
        radius: 8,
        color: ok ? '#065f46' : '#991b1b',
        fillColor: ok ? '#22c55e' : '#ef4444',
        fillOpacity: 1,
        weight: 2
      }).bindPopup(`Posisi Anda (${state.absenGps.distance} m dari kantor)`).addTo(state.absenMapLayers);

      const bounds = L.latLngBounds([[office.lat, office.lng], [state.absenGps.lat, state.absenGps.lng]]);
      state.absenMap.fitBounds(bounds.pad(0.35), { maxZoom: 17 });
    } else {
      state.absenMap.setView([office.lat, office.lng], 17);
    }
    setTimeout(() => state.absenMap && state.absenMap.invalidateSize(), 150);
  }

  function refreshAbsenGPS() {
    const pill = $('#absen-gps-pill');
    const badge = $('#absen-geo-status-badge');
    const office = getOfficeGeoConfig();
    if (!navigator.geolocation) {
      if (pill) pill.textContent = 'GPS tidak didukung browser';
      toast('Perangkat/browser tidak mendukung GPS Geolocation.', 'error');
      return;
    }
    if (pill) pill.textContent = 'Mengukur GPS presisi...';
    if (badge) { badge.className = 'badge badge-amber'; badge.textContent = 'Mencari GPS...'; }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy || 0);
        const dist = Math.round(haversineMeters(lat, lng, office.lat, office.lng));
        state.absenGps = { lat, lng, accuracy: acc, distance: dist };

        const ok = dist <= office.radius;
        if (pill) pill.textContent = ok ? `GPS: ${dist} m (Valid ✓)` : `GPS: ${dist} m (Di luar ${office.radius} m)`;
        if (badge) {
          badge.className = `badge ${ok ? 'badge-emerald' : 'badge-danger'}`;
          badge.textContent = ok ? `Dalam Radius (${dist} m ✓)` : `Di Luar Radius (${dist} m)`;
        }
        if ($('#absen-distance-val')) $('#absen-distance-val').textContent = `${dist} m`;
        if ($('#absen-accuracy-val')) $('#absen-accuracy-val').textContent = `±${acc} m`;
        initOrUpdateAbsenMap();
        updateAbsenSubmitButtonState();
      },
      (err) => {
        if (pill) pill.textContent = 'GPS Gagal / Ditolak';
        if (badge) { badge.className = 'badge badge-danger'; badge.textContent = 'GPS Tidak Aktif'; }
        toast(`Gagal membaca GPS: ${err.message}. Izinkan akses lokasi pada browser Anda.`, 'error');
        updateAbsenSubmitButtonState();
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  async function startSelfieCamera() {
    stopSelfieCamera();
    try {
      const vid = $('#absen-video');
      vid.hidden = false;
      const stream = await FACE.startCamera(vid);
      state.selfieStream = stream;
      state.selfieVerified = false;
      $('#btn-snap-selfie').disabled = false;
      $('#absen-cam-status').textContent = 'Kamera aktif! Hadap kamera lalu klik "Verifikasi Selfie Sekarang" (foto tidak akan diunggah).';
      updateAbsenSubmitButtonState();
    } catch (err) {
      toast(`Kamera verifikasi gagal dibuka: ${err.message}`, 'error');
    }
  }

  function stopSelfieCamera() {
    if (state.selfieStream) {
      state.selfieStream.getTracks().forEach((t) => t.stop());
      state.selfieStream = null;
    }
  }

  function drawWatermarkedPhoto(sourceCanvas, lines) {
    const ctx = sourceCanvas.getContext('2d');
    const w = sourceCanvas.width;
    const h = sourceCanvas.height;
    const barH = Math.max(46, lines.length * 15 + 14);
    ctx.fillStyle = 'rgba(6, 26, 30, 0.78)';
    ctx.fillRect(0, h - barH, w, barH);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 11px sans-serif';
    lines.forEach((txt, idx) => {
      ctx.fillStyle = idx === 0 ? '#fde68a' : '#ffffff';
      ctx.fillText(txt, 10, h - barH + 15 + idx * 14);
    });
    return sourceCanvas.toDataURL('image/jpeg', 0.72);
  }

  function captureSelfiePhoto() {
    const vid = $('#absen-video');
    if (!vid || !vid.videoWidth) return;
    // Hanya verifikasi live di browser — TIDAK menyimpan/mengunggah file foto ke database
    state.selfieVerified = true;
    stopSelfieCamera();
    $('#btn-snap-selfie').disabled = true;
    $('#absen-cam-status').textContent = 'Verifikasi selfie di tempat berhasil ✓ (foto tidak diunggah). Klik "Catat Hadir Piket" di bawah.';
    toast('Verifikasi selfie berhasil! Silakan klik "Catat Hadir Piket".', 'success');
    updateAbsenSubmitButtonState();
  }

  function absenStatusBadgeClass(st) {
    if (st === 'Hadir' || st === 'Selesai Piket') return 'badge-emerald';
    if (st === 'Tidak Hadir') return 'badge-danger';
    if (st === 'Izin' || st === 'Sakit' || st === 'Dinas Luar') return 'badge-amber';
    return 'badge-slate';
  }

  /* ==========================================================================
   * DASHBOARD ATTENDANCE MONITOR, PEER CONFIRMATION, PJ NOTIF & DANGER ALARM
   * ========================================================================== */
  function getTodayRosterAndAttendance() {
    const today = CFG.todayStr();
    const kelNo = CFG.getKelompokForDate(today);
    const grp = CFG.OFFICIAL_GROUPS.find((g) => g.kelompok === kelNo);
    const todayRows = state.jadwal.filter((j) => String(j.tanggal || '').slice(0, 10) === today);
    const roster = todayRows.length
      ? todayRows.map((j) => ({
          nama: j.petugas_nama,
          jabatan: j.jabatan_unit || 'STAFF',
          kelompok: j.regu_kelompok || (grp ? grp.label : `Kelompok ${kelNo}`),
          pj: j.penanggung_jawab || (grp ? grp.pj : '-'),
          user_id: j.petugas_id || ''
        }))
      : (grp ? grp.members.map((m) => ({
          nama: m.nama,
          jabatan: m.jabatan,
          kelompok: grp.label,
          pj: grp.pj,
          user_id: ''
        })) : []);

    const absenToday = (state.absen || []).filter((a) => String(a.tanggal || '').slice(0, 10) === today);
    const enriched = roster.map((m) => {
      const rec = absenToday.find((a) => String(a.nama_petugas || '').trim().toUpperCase() === m.nama.trim().toUpperCase());
      const status = rec ? rec.status : 'Belum Absen';
      return { ...m, rec, status };
    });

    const hadirList = enriched.filter((x) => x.status === 'Hadir' || x.status === 'Selesai Piket');
    const tidakList = enriched.filter((x) => x.status === 'Tidak Hadir' || x.status === 'Izin' || x.status === 'Sakit' || x.status === 'Dinas Luar');
    const belumList = enriched.filter((x) => x.status === 'Belum Absen');

    // Apakah user yang login berhak mengonfirmasi kehadiran anggota kelompok hari ini?
    // Berhak jika: Admin, Penanggung Jawab, ATAU anggota kelompok hari ini yang SUDAH absen Hadir!
    const myName = String(state.user ? state.user.nama_lengkap : '').trim().toUpperCase();
    const myId = String(state.user ? state.user.id : '');
    const isAdminOrPJ = Boolean(state.user && (state.user.role === 'Admin' || state.user.role === 'Penanggung Jawab'));
    const iAmCheckedInMember = hadirList.some((x) =>
      (x.rec && String(x.rec.user_id) === myId) || x.nama.trim().toUpperCase() === myName
    );
    const canConfirmGroup = isAdminOrPJ || iAmCheckedInMember;

    return {
      today,
      kelNo,
      groupLabel: grp ? grp.label : `Kelompok ${kelNo}`,
      groupPJ: grp ? grp.pj : (roster[0] ? roster[0].pj : '-'),
      enriched,
      hadirList,
      tidakList,
      belumList,
      isAdminOrPJ,
      iAmCheckedInMember,
      canConfirmGroup
    };
  }

  function renderDashboardAttendance() {
    if (!state.user) return;
    const info = getTodayRosterAndAttendance();
    const jamBatas = state.settings.jam_batas_absen || '08:00';

    if ($('#dash-att-title')) {
      $('#dash-att-title').textContent = `Status Kehadiran ${info.groupLabel} Hari Ini (PJ: ${info.groupPJ})`;
    }
    if ($('#dash-att-subtitle')) {
      $('#dash-att-subtitle').textContent = `Jam batas absen: ${jamBatas} WIB • Jika tidak terkonfirmasi s.d. pukul 00:00 WIB otomatis dinyatakan Tidak Hadir`;
    }
    if ($('#dash-att-hadir-pill')) $('#dash-att-hadir-pill').textContent = `${info.hadirList.length} Sudah Absen (Hadir)`;
    if ($('#dash-att-belum-pill')) $('#dash-att-belum-pill').textContent = `${info.belumList.length} Belum Absen`;
    if ($('#dash-att-tidak-pill')) {
      $('#dash-att-tidak-pill').textContent = `${info.tidakList.length} Tidak Hadir / Izin`;
      $('#dash-att-tidak-pill').hidden = info.tidakList.length === 0;
    }

    const peerNote = $('#dash-peer-confirm-note');
    if (peerNote) {
      if (info.iAmCheckedInMember && !info.isAdminOrPJ) {
        peerNote.hidden = false;
        peerNote.innerHTML = `<strong>Hak Konfirmasi Kelompok Aktif ✓</strong> — Karena Anda sudah absen Hadir hari ini, Anda berhak mengonfirmasi rekan satu kelompok (${REP.escHtml(info.groupLabel)}) siapa saja yang <strong>Hadir</strong> atau <strong>Tidak Hadir</strong>.`;
      } else if (!info.canConfirmGroup && info.hadirList.length === 0) {
        peerNote.hidden = false;
        peerNote.innerHTML = `Belum ada anggota kelompok yang absen. Setelah salah satu anggota kelompok absen Hadir di menu <strong>Daftar Hadir</strong>, ia dapat mengonfirmasi kehadiran rekan satu kelompoknya di sini.`;
      } else {
        peerNote.hidden = true;
      }
    }

    const tbody = $('#tbody-dash-attendance');
    if (!tbody) return;
    tbody.innerHTML = info.enriched.length
      ? info.enriched.map((m, idx) => {
          const isHadir = m.status === 'Hadir' || m.status === 'Selesai Piket';
          const badgeCls = isHadir ? 'badge-emerald' : (m.status === 'Tidak Hadir' ? 'badge-danger' : (m.status === 'Belum Absen' ? 'badge-amber' : 'badge-blue'));
          return `
            <tr>
              <td><strong>${idx + 1}</strong></td>
              <td><div class="cell-main">${REP.escHtml(m.nama)}</div></td>
              <td>${REP.escHtml(m.jabatan)}</td>
              <td><span class="badge ${badgeCls}">${REP.escHtml(m.status)}</span></td>
              <td>
                ${m.rec
                  ? `<div class="cell-main">${REP.escHtml(m.rec.waktu_masuk || '-')}${m.rec.waktu_pulang ? ` – ${REP.escHtml(m.rec.waktu_pulang)}` : ''}</div>
                     <div class="cell-sub">${m.rec.lat && m.rec.lng ? `${REP.escHtml(m.rec.jarak_meter)} m dari kantor` : REP.escHtml(m.rec.catatan || '-')}</div>`
                  : '<span class="muted">Menunggu absen / konfirmasi s.d. 00:00 WIB</span>'}
              </td>
              <td class="text-right">
                ${info.canConfirmGroup
                  ? `<div class="action-btns">
                      ${!isHadir ? `<button type="button" class="btn btn-primary btn-xs" data-mark-absen="Hadir" data-mark-nama="${REP.escHtml(m.nama)}" data-mark-jab="${REP.escHtml(m.jabatan)}" data-mark-kel="${REP.escHtml(m.kelompok)}">✓ Konfirmasi Hadir</button>` : ''}
                      ${m.status !== 'Tidak Hadir' ? `<button type="button" class="btn btn-danger btn-xs" data-mark-absen="Tidak Hadir" data-mark-nama="${REP.escHtml(m.nama)}" data-mark-jab="${REP.escHtml(m.jabatan)}" data-mark-kel="${REP.escHtml(m.kelompok)}">✕ Tidak Hadir</button>` : ''}
                    </div>`
                  : '<span class="muted">-</span>'}
              </td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="6" class="empty-state">Tidak ada jadwal kelompok hari ini.</td></tr>';
  }

  function playAlarmBeepOnce() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!state.alarmAudioCtx) state.alarmAudioCtx = new AudioCtx();
      const ctx = state.alarmAudioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});

      const now = ctx.currentTime;
      // Sirine bahaya 2-nada (880Hz -> 660Hz -> 880Hz)
      [[880, 0, 0.18], [660, 0.22, 0.18], [880, 0.44, 0.24]].forEach(([freq, offset, dur]) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now + offset);
        gain.gain.setValueAtTime(0.001, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.16, now + offset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.02);
      });
    } catch { /* browser autoplay blocked until interaction */ }
  }

  function startDangerAlarmLoop() {
    if (state.alarmMuted || state.alarmInterval) return;
    playAlarmBeepOnce();
    state.alarmInterval = setInterval(() => {
      if (!state.alarmMuted) playAlarmBeepOnce();
    }, 3500);
  }

  function stopDangerAlarmLoop() {
    if (state.alarmInterval) {
      clearInterval(state.alarmInterval);
      state.alarmInterval = null;
    }
  }

  function evaluateAttendanceAlarmAndPJNotif() {
    if (!state.user) {
      stopDangerAlarmLoop();
      return;
    }
    const info = getTodayRosterAndAttendance();
    const alarmEnabled = String(state.settings.alarm_aktif || 'true') === 'true';
    const jamBatas = String(state.settings.jam_batas_absen || '08:00');
    const nowHHMM = currentTimeHHMM();
    const pastDeadline = nowHHMM >= jamBatas;
    const zeroCheckedIn = info.hadirList.length === 0 && info.enriched.length > 0;

    // 1. ALARM BAHAYA jika lewat jam batas absen & BELUM ADA 1 pun petugas yang hadir!
    const alarmBanner = $('#global-danger-alarm');
    const triggerDanger = alarmEnabled && pastDeadline && zeroCheckedIn;
    if (alarmBanner) {
      alarmBanner.hidden = !triggerDanger;
      if (triggerDanger) {
        $('#danger-alarm-title').textContent = `ALARM BAHAYA: BELUM ADA PETUGAS ${info.groupLabel.toUpperCase()} YANG MENGABSEN!`;
        $('#danger-alarm-desc').textContent = `Waktu sekarang ${nowHHMM} WIB (melewati batas ${jamBatas} WIB) dan belum ada satu pun petugas yang tercatat Hadir. Penanggung Jawab: ${info.groupPJ}.`;
        $('#btn-alarm-toggle-sound').textContent = state.alarmMuted ? 'Nyalakan Suara Alarm' : 'Matikan Suara';
        startDangerAlarmLoop();
      } else {
        stopDangerAlarmLoop();
      }
    }

    // 2. NOTIFIKASI KHUSUS UNTUK PENANGGUNG JAWAB (dan Admin)
    const pjCard = $('#pj-notif-banner');
    const isPJorAdmin = state.user.role === 'Penanggung Jawab' || state.user.role === 'Admin';
    const yesterday = CFG.daysAgoStr(1);
    const yestAbsent = (state.absen || []).filter((a) => String(a.tanggal || '').slice(0, 10) === yesterday && a.status === 'Tidak Hadir');

    if (pjCard && isPJorAdmin && !state.pjNotifDismissed) {
      const alerts = [];
      if (zeroCheckedIn && pastDeadline) {
        alerts.push(`<strong>DARURAT:</strong> Belum ada satu pun petugas ${REP.escHtml(info.groupLabel)} yang absen melewati pukul ${REP.escHtml(jamBatas)} WIB.`);
      } else if (info.belumList.length > 0) {
        const names = info.belumList.map((x) => x.nama).join(', ');
        alerts.push(`<strong>${info.belumList.length} anggota ${REP.escHtml(info.groupLabel)} belum terkonfirmasi hari ini</strong> (batas 00:00 WIB): ${REP.escHtml(names)}.`);
      }
      if (info.tidakList.length > 0) {
        alerts.push(`<strong>Hari ini Tidak Hadir/Izin (${info.tidakList.length}):</strong> ${REP.escHtml(info.tidakList.map((x) => `${x.nama} (${x.status})`).join(', '))}.`);
      }
      if (yestAbsent.length > 0) {
        alerts.push(`<strong>Cutoff 00:00 Kemarin (${yesterday}):</strong> ${yestAbsent.length} petugas tercatat Tidak Hadir (${REP.escHtml(yestAbsent.map((x) => x.nama_petugas).join(', '))}).`);
      }

      if (alerts.length > 0) {
        pjCard.hidden = false;
        $('#pj-notif-title').textContent = `Notifikasi Penanggung Jawab — ${info.groupLabel} (${REP.formatDateIndo(info.today)})`;
        $('#pj-notif-body').innerHTML = alerts.join('<br/>');
        if (!state.pjToastShown) {
          state.pjToastShown = true;
          toast(`Notifikasi PJ: ${info.belumList.length} anggota ${info.groupLabel} belum terkonfirmasi hari ini.`, zeroCheckedIn && pastDeadline ? 'error' : 'info');
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification('SIPIKET — Notifikasi Penanggung Jawab', {
              body: zeroCheckedIn && pastDeadline
                ? `ALARM BAHAYA: Belum ada petugas ${info.groupLabel} yang absen lewat pukul ${jamBatas} WIB!`
                : `${info.belumList.length} anggota ${info.groupLabel} belum terkonfirmasi hadir hari ini.`
            });
          }
        }
      } else {
        pjCard.hidden = true;
      }
    } else if (pjCard) {
      pjCard.hidden = true;
    }
  }

  function renderAbsenTable() {
    const info = getTodayRosterAndAttendance();
    const today = info.today;
    const canConfirm = info.canConfirmGroup;

    const todayTitle = $('#absen-today-group-title');
    if (todayTitle) todayTitle.textContent = `Daftar Hadir ${info.groupLabel} — ${REP.formatDateIndo(today)}`;

    const tbodyToday = $('#tbody-absen-today');
    if (tbodyToday) {
      tbodyToday.innerHTML = info.enriched.length
        ? info.enriched.map((m, idx) => {
            const isHadir = m.status === 'Hadir' || m.status === 'Selesai Piket';
            return `
              <tr>
                <td><strong>${idx + 1}</strong></td>
                <td><div class="cell-main">${REP.escHtml(m.nama)}</div></td>
                <td>${REP.escHtml(m.jabatan)}</td>
                <td><span class="badge ${absenStatusBadgeClass(m.status)}">${REP.escHtml(m.status)}</span></td>
                <td>
                  ${m.rec
                    ? `<div class="cell-main">${REP.escHtml(m.rec.waktu_masuk || '-')}${m.rec.waktu_pulang ? ` – ${REP.escHtml(m.rec.waktu_pulang)}` : ''}</div>
                       <div class="cell-sub">${m.rec.lat && m.rec.lng ? `${REP.escHtml(m.rec.jarak_meter)} m dari kantor` : (m.rec.catatan || '-')}</div>`
                    : '<span class="muted">Menunggu konfirmasi s.d. 00:00 WIB</span>'}
                </td>
                <td class="text-right">
                  ${canConfirm
                    ? `<div class="action-btns">
                        ${!isHadir ? `<button type="button" class="btn btn-primary btn-xs" data-mark-absen="Hadir" data-mark-nama="${REP.escHtml(m.nama)}" data-mark-jab="${REP.escHtml(m.jabatan)}" data-mark-kel="${REP.escHtml(m.kelompok)}">✓ Hadir</button>` : ''}
                        <button type="button" class="btn btn-danger btn-xs" data-mark-absen="Tidak Hadir" data-mark-nama="${REP.escHtml(m.nama)}" data-mark-jab="${REP.escHtml(m.jabatan)}" data-mark-kel="${REP.escHtml(m.kelompok)}">✕ Tidak Hadir</button>
                        <button type="button" class="btn btn-outline btn-xs" data-mark-absen="Izin" data-mark-nama="${REP.escHtml(m.nama)}" data-mark-jab="${REP.escHtml(m.jabatan)}" data-mark-kel="${REP.escHtml(m.kelompok)}">Izin</button>
                      </div>`
                    : '<span class="muted">-</span>'}
                </td>
              </tr>
            `;
          }).join('')
        : '<tr><td colspan="6" class="empty-state">Tidak ada jadwal kelompok hari ini.</td></tr>';
    }
    const todaySum = $('#absen-today-summary');
    if (todaySum) todaySum.textContent = `${info.hadirList.length} / ${info.enriched.length} Hadir`;

    // 2. Render Riwayat Rekap Daftar Hadir (Tanpa Kolom Foto)
    const fDate = $('#absen-filter-date') ? $('#absen-filter-date').value : '';
    const q = ($('#absen-search') ? $('#absen-search').value : '').toLowerCase();
    const isAdmin = state.user && state.user.role === 'Admin';

    const list = (state.absen || []).filter((a) => {
      if (fDate && String(a.tanggal || '').slice(0, 10) !== fDate) return false;
      if (q) {
        const hay = `${a.nama_petugas} ${a.kelompok} ${a.jabatan} ${a.status} ${a.catatan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => String(b.tanggal + b.waktu_masuk).localeCompare(String(a.tanggal + a.waktu_masuk)));

    const tbody = $('#tbody-absen');
    if (!tbody) return;
    tbody.innerHTML = list.length
      ? list.map((a) => `
        <tr>
          <td>
            <div class="cell-main">${REP.escHtml(a.tanggal)}</div>
            <div class="cell-sub">Masuk: ${REP.escHtml(a.waktu_masuk || '-')} • Pulang: ${REP.escHtml(a.waktu_pulang || '-')}</div>
          </td>
          <td>
            <div class="cell-main">${REP.escHtml(a.nama_petugas)}</div>
            <div class="cell-sub">${REP.escHtml(a.jabatan || 'STAFF')}</div>
          </td>
          <td><span class="badge badge-teal">${REP.escHtml(a.kelompok)}</span></td>
          <td><span class="badge ${absenStatusBadgeClass(a.status)}">${REP.escHtml(a.status)}</span></td>
          <td>
            ${a.lat && a.lng
              ? `<div class="cell-main">${REP.escHtml(a.jarak_meter)} m dari kantor</div>
                 <a class="gps-link-chip" href="https://www.google.com/maps?q=${encodeURIComponent(a.lat + ',' + a.lng)}" target="_blank" rel="noopener">📍 ${REP.escHtml(a.lat)}, ${REP.escHtml(a.lng)}</a>`
              : '<span class="muted">-</span>'}
          </td>
          <td>${REP.escHtml(a.catatan || '-')}</td>
          <td class="text-right">
            <div class="action-btns">
              ${isAdmin ? `<button type="button" class="btn btn-danger btn-xs" data-del-absen="${REP.escHtml(a.id)}">Hapus</button>` : '<span class="muted">-</span>'}
            </div>
          </td>
        </tr>
      `).join('')
      : '<tr><td colspan="7" class="empty-state">Belum ada riwayat kehadiran piket pada filter ini.</td></tr>';
  }

  /* ==========================================================================
   * OUTSIDE-OFFICE INCIDENT PHOTO & GPS HELPERS
   * ========================================================================== */
  function syncPiketOutsideUI() {
    const area = $('#piket-area').value;
    const isOutside = area === 'Di Luar Kantor';
    const box = $('#piket-outside-box');
    const hint = $('#piket-outside-hint');
    if (box) box.classList.toggle('required-active', isOutside);
    if (hint) {
      hint.innerHTML = isOutside
        ? '<strong style="color:#92400e;">WAJIB DIISI:</strong> Laporan kejadian di luar kantor harus menyertakan <strong>Titik Lokasi GPS</strong> dan <strong>Foto Dokumentasi</strong>.'
        : 'Opsional untuk kejadian di dalam kantor; <strong>wajib</strong> untuk kejadian di luar kantor.';
    }
    updatePiketMapsLink();
  }

  function updatePiketMapsLink() {
    const lat = ($('#piket-gps-lat').value || '').trim();
    const lng = ($('#piket-gps-lng').value || '').trim();
    const link = $('#piket-maps-link');
    if (!link) return;
    if (lat && lng) {
      link.href = `https://www.google.com/maps?q=${encodeURIComponent(lat + ',' + lng)}`;
      link.textContent = 'Buka di Google Maps ↗';
      link.style.pointerEvents = 'auto';
      link.style.opacity = '1';
    } else {
      link.href = '#';
      link.textContent = 'Belum ada titik GPS';
      link.style.pointerEvents = 'none';
      link.style.opacity = '0.5';
    }
  }

  function compressAndWatermarkIncidentFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak valid'));
        img.onload = () => {
          const maxW = 480;
          const scale = Math.min(1, maxW / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

          const lat = ($('#piket-gps-lat').value || '').trim();
          const lng = ($('#piket-gps-lng').value || '').trim();
          const lok = ($('#piket-lokasi').value || '').trim() || $('#piket-area').value;
          const lines = [
            `DOKUMENTASI PIKET • ${$('#piket-area').value.toUpperCase()}`,
            `${$('#piket-tanggal').value || CFG.todayStr()} ${$('#piket-waktu').value || currentTimeHHMM()} WIB • ${lok.slice(0, 42)}`,
            lat && lng ? `GPS: ${lat}, ${lng}` : (state.settings.nama_instansi || 'KECAMATAN CIKANCUNG')
          ];
          resolve(drawWatermarkedPhoto(canvas, lines));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  /* ==========================================================================
   * REPORTS VIEW
   * ========================================================================== */
  function getCurrentReportDataset() {
    const mod = $('#rep-module').value;
    const kelFilter = $('#rep-kelompok') ? $('#rep-kelompok').value : '';
    const petFilter = $('#rep-petugas') ? $('#rep-petugas').value : (state.user ? state.user.nama_lengkap : '');
    return REP.buildReportDataset({
      moduleType: mod,
      period: $('#rep-period').value,
      singleDate: $('#rep-date-single').value,
      monthVal: $('#rep-month').value,
      yearVal: $('#rep-year') ? $('#rep-year').value : '2027',
      customFrom: $('#rep-date-from').value,
      customTo: $('#rep-date-to').value,
      kelompokFilter: kelFilter,
      petugasFilter: petFilter,
      data: { piket: state.piket, tamu: state.tamu, jadwal: state.jadwal, absen: state.absen, users: state.users }
    });
  }

  function syncReportPeriodInputs() {
    const p = $('#rep-period').value;
    const mod = $('#rep-module').value;
    $('#rep-date-single-wrap').hidden = p !== 'harian';
    $('#rep-month-wrap').hidden = p !== 'bulanan';
    if ($('#rep-year-wrap')) $('#rep-year-wrap').hidden = p !== 'tahunan';
    $('#rep-date-from-wrap').hidden = p !== 'custom';
    $('#rep-date-to-wrap').hidden = p !== 'custom';
    if ($('#rep-kelompok-wrap')) $('#rep-kelompok-wrap').hidden = mod !== 'rekap_kehadiran';
    if ($('#rep-petugas-wrap')) $('#rep-petugas-wrap').hidden = mod !== 'individu';
    renderReportPreview();
  }

  function renderReportPreview() {
    const ds = getCurrentReportDataset();
    let countLabel = '';
    if (ds.moduleType === 'rekap_kehadiran') {
      countLabel = `${ds.range.label} (${(ds.attendanceSummary || []).length} petugas)`;
    } else if (ds.moduleType === 'individu') {
      const p = (ds.attendanceSummary || [])[0];
      countLabel = p ? `${p.nama} • ${ds.range.label} (${p.hadir}/${p.terlaksana} hadir — ${p.pct}%)` : ds.range.label;
    } else {
      const total = ds.piket.length + ds.tamu.length + ds.jadwal.length + (ds.absen || []).length;
      countLabel = `${ds.range.label} (${total} total baris)`;
    }
    $('#report-preview-count').textContent = countLabel;
    $('#report-preview-body').innerHTML = REP.renderPreviewHTML(ds);
  }

  /* ==========================================================================
   * FACE ENROLLMENT (3-POSE HIGH-ACCURACY REGISTRATION)
   * ========================================================================== */
  const POSE_LABELS = [
    'Pose 1: Hadap Lurus ke Kamera',
    'Pose 2: Miring Sedikit ke Kiri (10-15°)',
    'Pose 3: Miring Sedikit ke Kanan (10-15°)'
  ];

  async function openFaceEnrollModal(userObj) {
    state.enrollTargetUser = userObj;
    state.enrollDescriptors = [null, null, null];
    state.enrollPoseIndex = 0;

    $('#enroll-target-name').textContent = userObj.nama_lengkap;
    $('#enroll-target-role').textContent = userObj.role;
    updateEnrollPoseUI();
    openModal('modal-face-enroll');

    try {
      state.faceEnrollController = await FACE.startEnrollPreview({
        videoEl: $('#enroll-face-video'),
        canvasEl: $('#enroll-face-canvas'),
        onModelBadge: (msg) => { $('#enroll-model-badge').textContent = msg; },
        onFrameState: ({ ready, score, message }) => {
          $('#enroll-quality-badge').textContent = score ? `Deteksi: ${Math.round(score * 100)}%` : 'Kualitas: -';
          $('#enroll-status').textContent = state.enrollPoseIndex < 3
            ? `${POSE_LABELS[state.enrollPoseIndex]} — ${message}`
            : 'Semua 3 pose selesai! Klik "Simpan Face ID ke Database".';
          const oval = $('#enroll-face-oval');
          oval.classList.toggle('ok', ready);
          oval.classList.toggle('warn', !ready);
          $('#btn-capture-pose').disabled = !ready || state.enrollPoseIndex >= 3;
        }
      });
    } catch (err) {
      toast(`Kamera tidak dapat dibuka: ${err.message}`, 'error');
      $('#enroll-status').textContent = err.message;
    }
  }

  function updateEnrollPoseUI() {
    $$('#enroll-pose-list .pose-item').forEach((el, idx) => {
      const done = Boolean(state.enrollDescriptors[idx]);
      el.classList.toggle('done', done);
      el.classList.toggle('active', !done && idx === state.enrollPoseIndex);
      el.querySelector('.pose-status').textContent = done ? 'Terekam ✓' : (idx === state.enrollPoseIndex ? 'Aktif' : 'Menunggu');
    });

    const completed = state.enrollDescriptors.filter(Boolean).length;
    const btnCapture = $('#btn-capture-pose');
    if (completed < 3) {
      btnCapture.textContent = `Ambil Sampel Pose ${state.enrollPoseIndex + 1} / 3`;
    } else {
      btnCapture.textContent = '3 Pose Lengkap ✓';
      btnCapture.disabled = true;
    }
    $('#btn-save-enrollment').disabled = completed < 3;
  }

  function stopEnrollCamera() {
    if (state.faceEnrollController) {
      state.faceEnrollController.stop();
      state.faceEnrollController = null;
    }
  }

  /* ==========================================================================
   * SETTINGS FORM
   * ========================================================================== */
  function fillSettingsForm() {
    const s = state.settings;
    $('#set-face-threshold').value = s.face_threshold || '0.45';
    $('#set-require-liveness').value = String(s.require_liveness || 'true');
    $('#set-kantor-lat').value = s.kantor_lat || '-6.9922';
    $('#set-kantor-lng').value = s.kantor_lng || '107.8275';
    $('#set-kantor-radius').value = s.kantor_radius_m || '100';
    $('#set-jam-batas-absen').value = s.jam_batas_absen || '08:00';
    $('#set-alarm-aktif').value = String(s.alarm_aktif || 'true');
    $('#set-pemda').value = s.pemerintah_daerah || '';
    $('#set-instansi').value = s.nama_instansi || '';
    $('#set-alamat').value = s.alamat_instansi || '';
    $('#set-telepon').value = s.telepon_instansi || '';
    $('#set-motto').value = s.motto || '';
    $('#set-pimpinan-jabatan').value = s.jabatan_pimpinan || 'CAMAT CIKANCUNG';
    $('#set-pimpinan-nama').value = s.nama_pimpinan || 'AL AZHAR';
    $('#set-pimpinan-nip').value = s.nip_pimpinan || 'NIP. 19710526 200701 1 006';
    $('#set-kaunit-jabatan').value = s.jabatan_kaunit || 'KAUNIT POL PP CIKANCUNG';
    $('#set-kaunit-nama').value = s.nama_kaunit || 'TATANG SUARSA, S.PD';
    $('#set-kaunit-nip').value = s.nip_kaunit || 'NIP. 19711127 199403 1 004';
    $('#set-shifts').value = getShiftList().join('\n');
    updateConnectionIndicators();
  }

  /* ==========================================================================
   * CSV IMPORT HELPER FOR JADWAL PIKET
   * ========================================================================== */
  function parseCSVText(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const delimiter = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
    const splitLine = (line) => {
      const out = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (ch === delimiter && !inQuotes) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };

    const headers = splitLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = splitLine(lines[i]);
      if (cols.every((c) => !c)) continue;
      const getCol = (...keys) => {
        for (const k of keys) {
          const idx = headers.findIndex((h) => h.includes(k));
          if (idx >= 0 && cols[idx] !== undefined) return cols[idx];
        }
        return '';
      };
      const tanggal = getCol('tanggal', 'tgl', 'date');
      const petugas = getCol('petugas', 'nama');
      if (!tanggal || !petugas) continue;
      rows.push({
        tanggal,
        hari: getCol('hari') || CFG.getDayNameId(tanggal),
        shift: getCol('shift', 'sesi', 'jam') || 'Piket Harian (08:00 - 16:00)',
        regu_kelompok: getCol('regu', 'kelompok', 'tim') || 'Regu A',
        petugas_nama: petugas,
        jabatan_unit: getCol('jabatan', 'unit', 'bidang') || '-',
        penanggung_jawab: getCol('penanggung', 'pj') || '-',
        status_tugas: getCol('status') || 'Terjadwal',
        keterangan: getCol('ket', 'catatan', 'pos') || ''
      });
    }
    return rows;
  }

  /* ==========================================================================
   * EVENT BINDINGS
   * ========================================================================== */
  function bindEvents() {
    // Auth tabs
    $$('.auth-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
    });

    // Face Login buttons
    $('#btn-start-face-login').addEventListener('click', startFaceLogin);
    $('#btn-stop-face-login').addEventListener('click', stopFaceLogin);

    // Show/Hide Password Toggle
    $('#btn-toggle-login-pass').addEventListener('click', () => {
      const inp = $('#login-password');
      const isHidden = inp.type === 'password';
      inp.type = isHidden ? 'text' : 'password';
      $('#btn-toggle-login-pass').textContent = isHidden ? '🙈' : '👁';
    });

    // Password Login
    $('#form-login-password').addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('#btn-submit-password');
      const errBox = $('#login-error-box');
      if (errBox) { errBox.hidden = true; errBox.textContent = ''; }
      btn.disabled = true;
      btn.textContent = 'Memverifikasi akun...';
      try {
        const res = await API.call('login_password', {
          username: $('#login-username').value.trim().toLowerCase(),
          password: $('#login-password').value.trim()
        });
        if (!res.ok) {
          const msg = res.error || 'Username atau password salah.';
          if (errBox) { errBox.textContent = msg; errBox.hidden = false; }
          toast(msg, 'error');
        } else {
          API.setSession({ token: res.token, user: res.user });
          toast(`Selamat datang, ${res.user.nama_lengkap} (${res.user.role})`, 'success');
          $('#form-login-password').reset();
          btn.textContent = 'Membuka Dashboard...';
          await enterApp(res.user);
        }
      } catch (err) {
        if (errBox) { errBox.textContent = err.message; errBox.hidden = false; }
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Masuk';
      }
    });

    // Demo Role Shortcuts
    $$('[data-demo-user]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const res = await API.call('login_password', { username: btn.dataset.demoUser, password: '', isDemoShortcut: true });
        if (res.ok) {
          API.setSession({ token: res.token, user: res.user });
          toast(`Masuk Demo sebagai ${res.user.nama_lengkap} (${res.user.role})`, 'success');
          await enterApp();
        }
      });
    });

    // First Admin Setup (Online new spreadsheet)
    $('#form-setup-admin').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await API.call('setup_first_admin', {
          nama_lengkap: $('#setup-nama').value.trim(),
          nip: $('#setup-nip').value.trim(),
          username: $('#setup-username').value.trim(),
          password: $('#setup-password').value,
          jabatan: $('#setup-jabatan').value.trim()
        });
        if (!res.ok) return toast(res.error, 'error');
        API.setSession({ token: res.token, user: res.user });
        toast('Admin pertama berhasil diaktifkan! Silakan daftarkan Face ID Anda.', 'success');
        await enterApp();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Sidebar Navigation
    $$('.nav-item[data-view]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.view));
    });
    $$('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => navigateTo(btn.dataset.jump));
    });
    $('#btn-open-sidebar').addEventListener('click', () => {
      $('#sidebar').classList.add('open');
      $('#sidebar-backdrop').classList.add('show');
    });
    const closeSidebar = () => {
      $('#sidebar').classList.remove('open');
      $('#sidebar-backdrop').classList.remove('show');
    };
    $('#btn-close-sidebar').addEventListener('click', closeSidebar);
    $('#sidebar-backdrop').addEventListener('click', closeSidebar);

    // Logout & Sync
    $('#btn-logout').addEventListener('click', () => {
      stopDangerAlarmLoop();
      stopSelfieCamera();
      API.setSession(null);
      state.user = null;
      state.pjNotifDismissed = false;
      state.pjToastShown = false;
      toast('Anda telah keluar dari SIPIKET.', 'info');
      showAuthScreen();
    });
    $('#btn-alarm-go-absen').addEventListener('click', () => navigateTo('absen'));
    $('#btn-alarm-toggle-sound').addEventListener('click', () => {
      state.alarmMuted = !state.alarmMuted;
      $('#btn-alarm-toggle-sound').textContent = state.alarmMuted ? 'Nyalakan Suara Alarm' : 'Matikan Suara';
      if (state.alarmMuted) stopDangerAlarmLoop();
      else startDangerAlarmLoop();
    });
    $('#btn-pj-notif-dismiss').addEventListener('click', () => {
      state.pjNotifDismissed = true;
      $('#pj-notif-banner').hidden = true;
    });
    $('#btn-test-alarm-sound').addEventListener('click', () => {
      playAlarmBeepOnce();
      toast('Suara Alarm Bahaya aktif!', 'error');
    });
    $('#btn-sync-now').addEventListener('click', async () => {
      toast('Menyinkronkan data...', 'info');
      await enterApp();
      toast('Data berhasil diperbarui.', 'success');
    });

    // Self Face Enrollment shortcuts
    $('#btn-my-face-enroll').addEventListener('click', () => openFaceEnrollModal(state.user));
    $('#btn-banner-enroll').addEventListener('click', () => openFaceEnrollModal(state.user));

    // Close modal buttons
    $$('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal');
        if (modal) modal.hidden = true;
      });
    });
    $('#btn-close-enroll').addEventListener('click', () => {
      stopEnrollCamera();
      closeModal('modal-face-enroll');
    });

    // Dashboard Quick Actions
    $('#qa-go-absen').addEventListener('click', () => navigateTo('absen'));
    $('#qa-add-piket').addEventListener('click', () => openPiketForm());
    $('#qa-add-tamu').addEventListener('click', () => openTamuForm());
    $('#qa-print-today').addEventListener('click', () => {
      const ds = REP.buildReportDataset({
        moduleType: 'gabungan',
        period: 'harian',
        singleDate: CFG.todayStr(),
        data: { piket: state.piket, tamu: state.tamu, jadwal: state.jadwal, absen: state.absen }
      });
      REP.printOfficialReport(ds, state.settings, state.user);
    });

    // === DAFTAR HADIR (VERIFIKASI SELFIE TANPA UPLOAD FOTO + 100M GEOFENCING) ===
    $('#btn-refresh-gps').addEventListener('click', refreshAbsenGPS);
    $('#btn-start-selfie').addEventListener('click', startSelfieCamera);
    $('#btn-snap-selfie').addEventListener('click', captureSelfiePhoto);
    $('#btn-submit-absen').addEventListener('click', async () => {
      const elig = getTodayScheduleEligibility();
      const office = getOfficeGeoConfig();
      if (!elig.eligible) return toast('Anda tidak terjadwal piket hari ini.', 'error');
      if (!state.absenGps || state.absenGps.distance > office.radius) {
        return toast(`Anda berada di luar radius ${office.radius} meter dari Kantor Kecamatan Cikancung.`, 'error');
      }
      if (!state.selfieVerified) return toast('Lakukan verifikasi kamera selfie di tempat terlebih dahulu.', 'error');

      const btn = $('#btn-submit-absen');
      btn.disabled = true;
      btn.textContent = 'Menyimpan Kehadiran...';
      try {
        const res = await API.call('create_absen', {
          kelompok: elig.myEntry.regu_kelompok,
          lat: state.absenGps.lat,
          lng: state.absenGps.lng,
          jarak_meter: state.absenGps.distance,
          akurasi_gps: state.absenGps.accuracy,
          selfie_verified: true,
          catatan: $('#absen-catatan').value.trim()
        });
        if (!res.ok) {
          toast(res.error || 'Gagal menyimpan kehadiran.', 'error');
          updateAbsenSubmitButtonState();
          return;
        }
        state.selfieVerified = false;
        $('#absen-catatan').value = '';
        toast('Kehadiran Anda berhasil tercatat (Hadir ✓ — tanpa upload foto)!', 'success');
        await enterApp();
      } catch (err) {
        toast(err.message, 'error');
        updateAbsenSubmitButtonState();
      }
    });
    $('#btn-checkout-my-absen').addEventListener('click', async (e) => {
      const id = e.currentTarget.dataset.absenId;
      if (!id) return;
      const res = await API.call('checkout_absen', { id });
      if (!res.ok) return toast(res.error, 'error');
      toast('Waktu selesai piket berhasil dicatat.', 'success');
      await enterApp();
    });
    ['absen-filter-date', 'absen-search'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderAbsenTable);
      document.getElementById(id).addEventListener('change', renderAbsenTable);
    });

    // === BUKU PIKET (TERMASUK GPS & FOTO KEJADIAN LUAR KANTOR) ===
    $('#piket-area').addEventListener('change', syncPiketOutsideUI);
    $('#piket-gps-lat').addEventListener('input', updatePiketMapsLink);
    $('#piket-gps-lng').addEventListener('input', updatePiketMapsLink);
    $('#btn-piket-get-gps').addEventListener('click', () => {
      if (!navigator.geolocation) return toast('Perangkat tidak mendukung GPS.', 'error');
      const btn = $('#btn-piket-get-gps');
      btn.disabled = true;
      btn.textContent = 'Mencari GPS...';
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          $('#piket-gps-lat').value = pos.coords.latitude.toFixed(6);
          $('#piket-gps-lng').value = pos.coords.longitude.toFixed(6);
          updatePiketMapsLink();
          toast(`Titik lokasi GPS tercatat (±${Math.round(pos.coords.accuracy)} m).`, 'success');
          btn.disabled = false;
          btn.textContent = 'Ambil Titik Lokasi GPS';
        },
        (err) => {
          toast(`Gagal mengambil GPS: ${err.message}`, 'error');
          btn.disabled = false;
          btn.textContent = 'Ambil Titik Lokasi GPS';
        },
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
      );
    });
    $('#piket-foto-input').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const dataUrl = await compressAndWatermarkIncidentFile(file);
        state.piketPhotoDataUrl = dataUrl;
        $('#piket-foto-preview').src = dataUrl;
        $('#piket-foto-preview-wrap').hidden = false;
        $('#btn-piket-clear-foto').hidden = false;
        $('#piket-foto-info').textContent = `Foto siap diunggah (${Math.round(dataUrl.length / 1024)} KB, ber-watermark GPS & waktu)`;
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    $('#btn-piket-clear-foto').addEventListener('click', () => {
      state.piketPhotoDataUrl = '';
      $('#piket-foto-input').value = '';
      $('#piket-foto-preview-wrap').hidden = true;
      $('#btn-piket-clear-foto').hidden = true;
    });

    // === BUKU PIKET ===
    $('#btn-add-piket').addEventListener('click', () => openPiketForm());
    ['piket-search', 'piket-date-from', 'piket-date-to', 'piket-filter-kategori', 'piket-filter-status'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderPiketTable);
      document.getElementById(id).addEventListener('change', renderPiketTable);
    });

    $('#form-piket').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#piket-id').value;
      const area = $('#piket-area').value;
      const gpsLat = $('#piket-gps-lat').value.trim();
      const gpsLng = $('#piket-gps-lng').value.trim();
      if (area === 'Di Luar Kantor') {
        if (!gpsLat || !gpsLng) {
          return toast('Kejadian di luar kantor wajib menyertakan Titik Lokasi GPS (klik "Ambil Titik Lokasi GPS").', 'error');
        }
        if (!state.piketPhotoDataUrl) {
          return toast('Kejadian di luar kantor wajib menyertakan Foto Dokumentasi.', 'error');
        }
      }
      const payload = {
        id,
        tanggal: $('#piket-tanggal').value,
        waktu: $('#piket-waktu').value,
        shift: $('#piket-shift').value,
        kategori: $('#piket-kategori').value,
        prioritas: $('#piket-prioritas').value,
        status: $('#piket-status').value,
        area_kejadian: area,
        gps_lat: gpsLat,
        gps_lng: gpsLng,
        foto_dokumentasi: state.piketPhotoDataUrl || '',
        lokasi: $('#piket-lokasi').value.trim(),
        unit_bidang: $('#piket-unit').value.trim(),
        uraian_kejadian: $('#piket-uraian').value.trim(),
        tindak_lanjut: $('#piket-tindak-lanjut').value.trim()
      };
      const res = await API.call(id ? 'update_piket' : 'create_piket', payload);
      if (!res.ok) return toast(res.error, 'error');
      closeModal('modal-piket');
      toast(id ? 'Catatan Buku Piket diperbarui.' : 'Kejadian baru berhasil dicatat ke Buku Piket.', 'success');
      await enterApp();
    });

    $('#form-verify-piket').addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await API.call('verify_piket', {
        id: $('#verify-piket-id').value,
        status: $('#verify-status').value,
        catatan_pj: $('#verify-catatan').value.trim()
      });
      if (!res.ok) return toast(res.error, 'error');
      closeModal('modal-verify-piket');
      toast('Verifikasi Penanggung Jawab berhasil disimpan.', 'success');
      await enterApp();
    });

    // === BUKU TAMU ===
    $('#btn-add-tamu').addEventListener('click', () => openTamuForm());
    ['tamu-search', 'tamu-date-from', 'tamu-date-to', 'tamu-filter-status'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderTamuTable);
      document.getElementById(id).addEventListener('change', renderTamuTable);
    });

    $('#form-tamu').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#tamu-id').value;
      const jamKeluar = $('#tamu-jam-keluar').value;
      const payload = {
        id,
        tanggal: $('#tamu-tanggal').value,
        jam_masuk: $('#tamu-jam-masuk').value,
        jam_keluar: jamKeluar,
        nama_tamu: $('#tamu-nama').value.trim(),
        instansi_asal: $('#tamu-instansi').value.trim(),
        no_hp: $('#tamu-hp').value.trim(),
        nik_identitas: $('#tamu-nik').value.trim(),
        jumlah_orang: Number($('#tamu-jumlah').value || 1),
        tujuan_bidang: $('#tamu-tujuan').value,
        bertemu_dengan: $('#tamu-bertemu').value.trim(),
        keperluan: $('#tamu-keperluan').value.trim(),
        catatan: $('#tamu-catatan').value.trim(),
        status: jamKeluar ? 'Selesai' : 'Berkunjung'
      };
      const res = await API.call(id ? 'update_tamu' : 'create_tamu', payload);
      if (!res.ok) return toast(res.error, 'error');
      closeModal('modal-tamu');
      toast(id ? 'Data Buku Tamu diperbarui.' : 'Kunjungan tamu berhasil dicatat.', 'success');
      await enterApp();
    });

    // === JADWAL PIKET ===
    $('#btn-add-jadwal').addEventListener('click', () => openJadwalForm());
    $('#btn-print-jadwal-matrix').addEventListener('click', () => {
      const m = $('#jadwal-filter-month').value || CFG.todayStr().slice(0, 7);
      REP.printOfficialScheduleMatrix(m, state.jadwal, state.settings);
    });
    $('#btn-print-jadwal-year').addEventListener('click', () => {
      const m = $('#jadwal-filter-month').value || CFG.todayStr().slice(0, 7);
      const yr = Number(String(m).slice(0, 4)) || 2027;
      REP.printFullYearScheduleMatrix(yr, state.jadwal, state.settings);
    });
    $$('[data-jadwal-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.jadwalMode = btn.dataset.jadwalMode;
        $$('[data-jadwal-mode]').forEach((b) => b.classList.toggle('active', b.dataset.jadwalMode === state.jadwalMode));
        renderJadwalTable();
      });
    });
    $('#btn-generate-month-jadwal').addEventListener('click', async () => {
      const monthVal = $('#jadwal-filter-month').value || CFG.todayStr().slice(0, 7);
      const existingCount = state.jadwal.filter((j) => String(j.tanggal || '').slice(0, 7) === monthVal).length;
      if (existingCount > 0) {
        if (!confirm(`Bulan ${REP.formatMonthIndo(monthVal)} sudah memiliki ${existingCount} entri jadwal. Tetap tambahkan rotasi penuh?`)) return;
      }
      const items = CFG.generateMonthlyScheduleItems(monthVal);
      const btn = $('#btn-generate-month-jadwal');
      btn.disabled = true;
      btn.textContent = 'Menyimpan ke Spreadsheet...';
      try {
        // Kirim bertahap per 35 baris agar cepat & aman terhadap batas waktu Apps Script
        let saved = 0;
        for (let i = 0; i < items.length; i += 35) {
          const chunk = items.slice(i, i + 35);
          const res = await API.call('bulk_create_jadwal', { items: chunk });
          if (!res.ok) throw new Error(res.error || 'Gagal menyimpan jadwal');
          saved += res.count || chunk.length;
        }
        toast(`Berhasil membuat ${saved} entri jadwal rotasi 6 kelompok untuk ${REP.formatMonthIndo(monthVal)}!`, 'success');
        await enterApp();
      } catch (err) {
        toast(`Gagal generate jadwal: ${err.message}`, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = 'Generate Rotasi Bulan Ini';
      }
    });
    ['jadwal-filter-month', 'jadwal-search', 'jadwal-only-mine'].forEach((id) => {
      document.getElementById(id).addEventListener('input', renderJadwalTable);
      document.getElementById(id).addEventListener('change', renderJadwalTable);
    });
    $('#jadwal-petugas-select').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt && opt.value) {
        $('#jadwal-petugas-nama').value = opt.dataset.nama || '';
        if (opt.dataset.unit) $('#jadwal-jabatan').value = opt.dataset.unit;
      }
    });
    $('#form-jadwal').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#jadwal-id').value;
      const tgl = $('#jadwal-tanggal').value;
      const payload = {
        id,
        tanggal: tgl,
        hari: CFG.getDayNameId(tgl),
        shift: $('#jadwal-shift').value,
        regu_kelompok: $('#jadwal-regu').value.trim() || 'Regu A',
        petugas_id: $('#jadwal-petugas-select').value,
        petugas_nama: $('#jadwal-petugas-nama').value.trim(),
        jabatan_unit: $('#jadwal-jabatan').value.trim(),
        penanggung_jawab: $('#jadwal-pj').value.trim(),
        status_tugas: $('#jadwal-status').value,
        keterangan: $('#jadwal-keterangan').value.trim()
      };
      const res = await API.call(id ? 'update_jadwal' : 'create_jadwal', payload);
      if (!res.ok) return toast(res.error, 'error');
      closeModal('modal-jadwal');
      toast(id ? 'Jadwal piket diperbarui.' : 'Jadwal piket ditambahkan.', 'success');
      await enterApp();
    });

    // Impor CSV Jadwal
    $('#btn-import-jadwal-csv').addEventListener('click', () => {
      state.pendingImportJadwal = [];
      $('#input-jadwal-csv').value = '';
      $('#import-jadwal-preview').textContent = '';
      $('#btn-confirm-import-jadwal').disabled = true;
      openModal('modal-import-jadwal');
    });
    $('#btn-download-jadwal-template').addEventListener('click', () => {
      REP.downloadCSV(
        'Template_Jadwal_Piket_SIPIKET.csv',
        ['Tanggal', 'Hari', 'Shift', 'Regu', 'Petugas', 'Jabatan_Unit', 'Penanggung_Jawab', 'Status', 'Keterangan'],
        [
          [CFG.todayStr(), CFG.getDayNameId(CFG.todayStr()), 'Pagi (07:30 - 14:00)', 'Regu A', 'Nama Petugas 1', 'Seksi Pelayanan', 'Nama PJ', 'Terjadwal', 'Meja Utama'],
          [CFG.todayStr(), CFG.getDayNameId(CFG.todayStr()), 'Siang (14:00 - 20:00)', 'Regu B', 'Nama Petugas 2', 'Seksi Trantibum', 'Nama PJ', 'Terjadwal', 'Pos Pelayanan']
        ]
      );
    });
    $('#input-jadwal-csv').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const parsed = parseCSVText(String(reader.result || ''));
        state.pendingImportJadwal = parsed;
        $('#import-jadwal-preview').textContent = parsed.length
          ? `Siap mengimpor ${parsed.length} baris jadwal piket.`
          : 'Tidak ditemukan baris valid. Pastikan kolom "Tanggal" (YYYY-MM-DD) dan "Petugas" tersedia.';
        $('#btn-confirm-import-jadwal').disabled = parsed.length === 0;
      };
      reader.readAsText(file);
    });
    $('#btn-confirm-import-jadwal').addEventListener('click', async () => {
      if (!state.pendingImportJadwal.length) return;
      const res = await API.call('bulk_create_jadwal', { items: state.pendingImportJadwal });
      if (!res.ok) return toast(res.error, 'error');
      closeModal('modal-import-jadwal');
      toast(`Berhasil mengimpor ${res.count} jadwal piket!`, 'success');
      await enterApp();
    });

    // === LAPORAN ===
    $('#rep-period').addEventListener('change', syncReportPeriodInputs);
    $('#rep-module').addEventListener('change', syncReportPeriodInputs);
    ['rep-kelompok', 'rep-petugas', 'rep-date-single', 'rep-month', 'rep-year', 'rep-date-from', 'rep-date-to'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', renderReportPreview);
    });
    $('#btn-report-print').addEventListener('click', () => {
      const ds = getCurrentReportDataset();
      if (ds.moduleType === 'jadwal' && $('#rep-period').value === 'bulanan') {
        REP.printOfficialScheduleMatrix($('#rep-month').value || CFG.todayStr().slice(0, 7), state.jadwal, state.settings);
      } else {
        REP.printOfficialReport(ds, state.settings, state.user);
      }
    });
    $('#btn-report-pdf-direct').addEventListener('click', () => {
      REP.downloadDirectPDF(getCurrentReportDataset(), state.settings, state.user);
      toast('Mengunduh file PDF laporan...', 'success');
    });
    $('#btn-report-csv').addEventListener('click', () => {
      REP.exportDatasetCSV(getCurrentReportDataset());
      toast('File CSV laporan berhasil diunduh.', 'success');
    });

    // === PENGGUNA & FACE ID ===
    $('#btn-add-user').addEventListener('click', () => openUserForm());
    $('#form-user').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = $('#user-id').value;
      const res = await API.call('save_user', {
        id,
        nama_lengkap: $('#user-nama').value.trim(),
        username: $('#user-username').value.trim(),
        role: $('#user-role').value,
        aktif: $('#user-aktif').value,
        nip: $('#user-nip').value.trim(),
        jabatan: $('#user-jabatan').value.trim(),
        unit_bidang: $('#user-unit').value.trim(),
        password: $('#user-password').value
      });
      if (!res.ok) return toast(res.error, 'error');
      closeModal('modal-user');
      toast(id ? 'Data pengguna diperbarui.' : 'Pengguna baru berhasil ditambahkan. Lanjutkan daftar Face ID!', 'success');
      await enterApp();
    });

    // Face Enrollment Modal controls
    $('#btn-capture-pose').addEventListener('click', () => {
      if (!state.faceEnrollController || state.enrollPoseIndex >= 3) return;
      const vec = state.faceEnrollController.captureCurrentDescriptor();
      if (!vec) return toast('Wajah belum terdeteksi dengan jelas. Coba lagi.', 'error');
      state.enrollDescriptors[state.enrollPoseIndex] = vec;
      state.enrollPoseIndex++;
      updateEnrollPoseUI();
      toast(`Sampel Pose ${state.enrollPoseIndex} berhasil direkam!`, 'success');
    });
    $('#btn-reset-poses').addEventListener('click', () => {
      state.enrollDescriptors = [null, null, null];
      state.enrollPoseIndex = 0;
      updateEnrollPoseUI();
    });
    $('#btn-save-enrollment').addEventListener('click', async () => {
      const valid = state.enrollDescriptors.filter(Boolean);
      if (valid.length < 3 || !state.enrollTargetUser) return;
      const btn = $('#btn-save-enrollment');
      btn.disabled = true;
      btn.textContent = 'Menyimpan ke Database...';
      try {
        const res = await API.call('enroll_face', {
          user_id: state.enrollTargetUser.id,
          descriptors: valid
        });
        if (!res.ok) {
          toast(res.error, 'error');
        } else {
          toast(`Face ID (${valid.length} pose) untuk ${state.enrollTargetUser.nama_lengkap} berhasil disimpan!`, 'success');
          stopEnrollCamera();
          closeModal('modal-face-enroll');
          await enterApp();
        }
      } finally {
        btn.textContent = 'Simpan Face ID ke Database';
        btn.disabled = false;
      }
    });

    // === LOGS EXPORT ===
    $('#btn-export-logs-csv').addEventListener('click', () => {
      REP.downloadCSV(
        `SIPIKET_Audit_Log_${CFG.todayStr()}.csv`,
        ['ID', 'Timestamp', 'Pengguna', 'Role', 'Aksi', 'Modul', 'Detail', 'Metode Auth'],
        state.logs.map((l) => [l.id, l.timestamp, l.user_nama, l.role, l.aksi, l.modul, l.detail, l.metode_auth])
      );
      toast('Audit Log CSV diunduh.', 'success');
    });

    // === SETTINGS & BACKUP ===
    $('#btn-backup-json').addEventListener('click', () => {
      const raw = localStorage.getItem(CFG.STORAGE_KEYS.DEMO_DB) || JSON.stringify({
        settings: state.settings,
        piket: state.piket,
        tamu: state.tamu,
        jadwal: state.jadwal,
        users: state.users,
        logs: state.logs
      }, null, 2);
      const blob = new Blob([raw], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `SIPIKET_Backup_${CFG.todayStr()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast('File backup database JSON berhasil diunduh.', 'success');
    });
    $('#input-restore-json').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result || '{}'));
          if (!parsed || (!Array.isArray(parsed.piket) && !Array.isArray(parsed.users))) {
            return toast('Format file backup tidak valid.', 'error');
          }
          localStorage.setItem(CFG.STORAGE_KEYS.DEMO_DB, JSON.stringify(parsed));
          toast('Data backup berhasil dipulihkan!', 'success');
          await enterApp();
        } catch (err) {
          toast(`Gagal memulihkan backup: ${err.message}`, 'error');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file);
    });
    $('#btn-copy-apk-link').addEventListener('click', async () => {
      const apkUrl = 'https://github.com/yudakangka-debug/PIKET/releases/latest/download/SIPIKET-Cikancung.apk';
      try {
        await navigator.clipboard.writeText(apkUrl);
        toast('Link unduhan APK Android berhasil disalin! Siap dibagikan ke WhatsApp.', 'success');
      } catch {
        prompt('Salin link unduhan APK Android berikut:', apkUrl);
      }
    });
    $('#btn-reset-demo').addEventListener('click', async () => {
      if (!confirm('Reset seluruh data ke contoh awal?')) return;
      API.resetDemoDb();
      toast('Data berhasil direset ke kondisi awal.', 'success');
      await enterApp();
    });
    $('#btn-set-office-gps-here').addEventListener('click', () => {
      if (!navigator.geolocation) return toast('Perangkat tidak mendukung GPS.', 'error');
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          $('#set-kantor-lat').value = pos.coords.latitude.toFixed(6);
          $('#set-kantor-lng').value = pos.coords.longitude.toFixed(6);
          toast('Koordinat GPS saat ini diisi! Klik "Simpan Pengaturan Instansi" untuk menyimpan.', 'success');
        },
        (err) => toast(`Gagal membaca GPS: ${err.message}`, 'error'),
        { enableHighAccuracy: true, timeout: 15000 }
      );
    });
    $('#form-app-settings').addEventListener('submit', async (e) => {
      e.preventDefault();
      const shifts = $('#set-shifts').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      const payload = {
        face_threshold: $('#set-face-threshold').value,
        require_liveness: $('#set-require-liveness').value,
        kantor_lat: $('#set-kantor-lat').value.trim() || '-6.9922',
        kantor_lng: $('#set-kantor-lng').value.trim() || '107.8275',
        kantor_radius_m: $('#set-kantor-radius').value.trim() || '100',
        jam_batas_absen: $('#set-jam-batas-absen').value || '08:00',
        alarm_aktif: $('#set-alarm-aktif').value,
        pemerintah_daerah: $('#set-pemda').value.trim(),
        nama_instansi: $('#set-instansi').value.trim(),
        alamat_instansi: $('#set-alamat').value.trim(),
        telepon_instansi: $('#set-telepon').value.trim(),
        motto: $('#set-motto').value.trim(),
        jabatan_pimpinan: $('#set-pimpinan-jabatan').value.trim(),
        nama_pimpinan: $('#set-pimpinan-nama').value.trim(),
        nip_pimpinan: $('#set-pimpinan-nip').value.trim(),
        jabatan_kaunit: $('#set-kaunit-jabatan').value.trim(),
        nama_kaunit: $('#set-kaunit-nama').value.trim(),
        nip_kaunit: $('#set-kaunit-nip').value.trim(),
        shift_list_json: JSON.stringify(shifts.length ? shifts : getShiftList())
      };
      const res = await API.call('save_settings', payload);
      if (!res.ok) return toast(res.error, 'error');
      state.settings = { ...state.settings, ...res.settings };
      applyBranding();
      populateStaticSelects();
      toast('Pengaturan instansi & Face ID berhasil disimpan.', 'success');
    });

    // === DELEGATED TABLE / LIST BUTTONS & PHOTO LIGHTBOX ===
    document.addEventListener('click', async (e) => {
      const thumb = e.target.closest('[data-preview-photo]');
      if (thumb) {
        const id = thumb.dataset.previewPhoto;
        const type = thumb.dataset.previewType;
        if (type === 'absen') {
          const a = state.absen.find((x) => x.id === id);
          if (a && a.foto_selfie) {
            $('#photo-preview-title').textContent = `Foto Selfie Kehadiran — ${a.nama_petugas}`;
            $('#photo-preview-img').src = a.foto_selfie;
            $('#photo-preview-caption').textContent = `${a.tanggal} • Masuk ${a.waktu_masuk} WIB • ${a.kelompok} • Jarak ${a.jarak_meter} m (${a.lat}, ${a.lng})`;
            openModal('modal-photo-preview');
          }
        } else if (type === 'piket') {
          const p = state.piket.find((x) => x.id === id);
          if (p && p.foto_dokumentasi) {
            $('#photo-preview-title').textContent = `Dokumentasi Kejadian — ${p.kategori}`;
            $('#photo-preview-img').src = p.foto_dokumentasi;
            $('#photo-preview-caption').textContent = `${p.tanggal} ${p.waktu} WIB • ${p.area_kejadian || 'Di Dalam Kantor'} — ${p.lokasi}${p.gps_lat && p.gps_lng ? ` (GPS: ${p.gps_lat}, ${p.gps_lng})` : ''}`;
            openModal('modal-photo-preview');
          }
        }
        return;
      }

      const btn = e.target.closest('button');
      if (!btn) return;

      if (btn.dataset.openIndividu) {
        $('#rep-module').value = 'individu';
        if ($('#rep-petugas')) $('#rep-petugas').value = btn.dataset.openIndividu;
        syncReportPeriodInputs();
      } else if (btn.dataset.markAbsen) {
        const st = btn.dataset.markAbsen;
        const nama = btn.dataset.markNama;
        const defaultPrompt = st === 'Hadir'
          ? `Dikonfirmasi Hadir oleh ${state.user.nama_lengkap}`
          : (st === 'Izin' ? 'Izin berhalangan hadir' : 'Tidak hadir piket');
        const ket = prompt(`Konfirmasi ${nama} sebagai "${st}". Catatan:`, defaultPrompt);
        if (ket === null) return;
        const res = await API.call('confirm_group_attendance', {
          tanggal: CFG.todayStr(),
          nama_petugas: nama,
          jabatan: btn.dataset.markJab || 'STAFF',
          kelompok: btn.dataset.markKel || '-',
          status: st,
          catatan: ket.trim()
        });
        if (!res.ok) return toast(res.error, 'error');
        toast(`${nama} berhasil dikonfirmasi: ${st}.`, 'success');
        await enterApp();
      } else if (btn.dataset.delAbsen) {
        if (!confirm('Hapus data kehadiran ini?')) return;
        const res = await API.call('delete_absen', { id: btn.dataset.delAbsen });
        if (!res.ok) return toast(res.error, 'error');
        toast('Data daftar hadir dihapus.', 'success');
        await enterApp();
      } else if (btn.dataset.pickMonth) {
        $('#jadwal-filter-month').value = btn.dataset.pickMonth;
        renderJadwalTable();
      } else if (btn.dataset.editPiket) {
        const item = state.piket.find((x) => x.id === btn.dataset.editPiket);
        if (item) openPiketForm(item);
      } else if (btn.dataset.verifyPiket) {
        const item = state.piket.find((x) => x.id === btn.dataset.verifyPiket);
        if (item) {
          $('#verify-piket-id').value = item.id;
          $('#verify-piket-summary').innerHTML = `<div><strong>${REP.escHtml(item.kategori)}</strong> (${REP.escHtml(item.tanggal)} ${REP.escHtml(item.waktu)})<br/>${REP.escHtml(item.uraian_kejadian)}</div>`;
          $('#verify-status').value = 'Terverifikasi';
          $('#verify-catatan').value = item.catatan_pj || '';
          openModal('modal-verify-piket');
        }
      } else if (btn.dataset.delPiket) {
        if (!confirm('Hapus catatan kejadian Buku Piket ini?')) return;
        const res = await API.call('delete_piket', { id: btn.dataset.delPiket });
        if (!res.ok) return toast(res.error, 'error');
        toast('Catatan Buku Piket dihapus.', 'success');
        await enterApp();
      } else if (btn.dataset.checkoutTamu) {
        const res = await API.call('checkout_tamu', { id: btn.dataset.checkoutTamu, jam_keluar: currentTimeHHMM() });
        if (!res.ok) return toast(res.error, 'error');
        toast('Tamu berhasil di-check-out.', 'success');
        await enterApp();
      } else if (btn.dataset.editTamu) {
        const item = state.tamu.find((x) => x.id === btn.dataset.editTamu);
        if (item) openTamuForm(item);
      } else if (btn.dataset.delTamu) {
        if (!confirm('Hapus data tamu ini?')) return;
        const res = await API.call('delete_tamu', { id: btn.dataset.delTamu });
        if (!res.ok) return toast(res.error, 'error');
        toast('Data Buku Tamu dihapus.', 'success');
        await enterApp();
      } else if (btn.dataset.editJadwal) {
        const item = state.jadwal.find((x) => x.id === btn.dataset.editJadwal);
        if (item) openJadwalForm(item);
      } else if (btn.dataset.delJadwal) {
        if (!confirm('Hapus entri jadwal piket ini?')) return;
        const res = await API.call('delete_jadwal', { id: btn.dataset.delJadwal });
        if (!res.ok) return toast(res.error, 'error');
        toast('Jadwal piket dihapus.', 'success');
        await enterApp();
      } else if (btn.dataset.enrollUser) {
        const u = state.users.find((x) => x.id === btn.dataset.enrollUser);
        if (u) openFaceEnrollModal(u);
      } else if (btn.dataset.editUser) {
        const u = state.users.find((x) => x.id === btn.dataset.editUser);
        if (u) openUserForm(u);
      } else if (btn.dataset.delUser) {
        if (!confirm('Hapus pengguna ini secara permanen?')) return;
        const res = await API.call('delete_user', { id: btn.dataset.delUser });
        if (!res.ok) return toast(res.error, 'error');
        toast('Pengguna dihapus.', 'success');
        await enterApp();
      }
    });
  }

  /* ==========================================================================
   * FORM OPENERS
   * ========================================================================== */
  function openPiketForm(item = null) {
    $('#form-piket').reset();
    $('#modal-piket-title').textContent = item ? 'Edit Catatan Buku Piket' : 'Catat Kejadian Buku Piket';
    $('#piket-id').value = item ? item.id : '';
    const tglVal = item ? item.tanggal : CFG.todayStr();
    $('#piket-tanggal').value = tglVal;
    $('#piket-waktu').value = item ? item.waktu : currentTimeHHMM();
    const shifts = getShiftList();
    const autoKelIdx = Math.max(0, Math.min(shifts.length - 1, CFG.getKelompokForDate(tglVal) - 1));
    $('#piket-shift').value = item ? item.shift : (shifts[autoKelIdx] || shifts[0]);
    $('#piket-kategori').value = item ? item.kategori : CFG.KATEGORI_PIKET[0];
    $('#piket-prioritas').value = item ? item.prioritas : 'Sedang';
    $('#piket-status').value = item ? (item.status === 'Terverifikasi' ? 'Selesai' : item.status) : 'Dilaporkan';
    $('#piket-area').value = item ? (item.area_kejadian || 'Di Dalam Kantor') : 'Di Dalam Kantor';
    $('#piket-gps-lat').value = item ? (item.gps_lat || '') : '';
    $('#piket-gps-lng').value = item ? (item.gps_lng || '') : '';
    state.piketPhotoDataUrl = item ? (item.foto_dokumentasi || '') : '';
    $('#piket-foto-input').value = '';
    if (state.piketPhotoDataUrl) {
      $('#piket-foto-preview').src = state.piketPhotoDataUrl;
      $('#piket-foto-preview-wrap').hidden = false;
      $('#btn-piket-clear-foto').hidden = false;
      $('#piket-foto-info').textContent = 'Foto dokumentasi tersimpan';
    } else {
      $('#piket-foto-preview-wrap').hidden = true;
      $('#btn-piket-clear-foto').hidden = true;
    }
    syncPiketOutsideUI();
    $('#piket-lokasi').value = item ? item.lokasi : '';
    $('#piket-unit').value = item ? item.unit_bidang : (state.user ? state.user.unit_bidang : '');
    $('#piket-uraian').value = item ? item.uraian_kejadian : '';
    $('#piket-tindak-lanjut').value = item ? item.tindak_lanjut : '';
    openModal('modal-piket');
  }

  function openTamuForm(item = null) {
    $('#form-tamu').reset();
    $('#modal-tamu-title').textContent = item ? 'Edit Data Buku Tamu' : 'Catat Tamu Masuk';
    $('#tamu-id').value = item ? item.id : '';
    $('#tamu-tanggal').value = item ? item.tanggal : CFG.todayStr();
    $('#tamu-jam-masuk').value = item ? item.jam_masuk : currentTimeHHMM();
    $('#tamu-jam-keluar').value = item ? (item.jam_keluar || '') : '';
    $('#tamu-nama').value = item ? item.nama_tamu : '';
    $('#tamu-instansi').value = item ? item.instansi_asal : '';
    $('#tamu-hp').value = item ? (item.no_hp || '') : '';
    $('#tamu-nik').value = item ? (item.nik_identitas || '') : '';
    $('#tamu-jumlah').value = item ? Number(item.jumlah_orang || 1) : 1;
    $('#tamu-tujuan').value = item ? item.tujuan_bidang : CFG.UNIT_BIDANG[0];
    $('#tamu-bertemu').value = item ? (item.bertemu_dengan || '') : '';
    $('#tamu-keperluan').value = item ? item.keperluan : '';
    $('#tamu-catatan').value = item ? (item.catatan || '') : '';
    openModal('modal-tamu');
  }

  function openJadwalForm(item = null) {
    $('#form-jadwal').reset();
    $('#modal-jadwal-title').textContent = item ? 'Edit Jadwal Piket' : 'Tambah Jadwal Piket';
    $('#jadwal-id').value = item ? item.id : '';
    $('#jadwal-tanggal').value = item ? item.tanggal : CFG.todayStr();
    $('#jadwal-shift').value = item ? item.shift : getShiftList()[0];
    $('#jadwal-regu').value = item ? item.regu_kelompok : 'Regu A';
    $('#jadwal-petugas-select').value = item ? (item.petugas_id || '') : '';
    $('#jadwal-petugas-nama').value = item ? item.petugas_nama : '';
    $('#jadwal-jabatan').value = item ? (item.jabatan_unit || '') : '';
    $('#jadwal-pj').value = item ? (item.penanggung_jawab || '') : '';
    $('#jadwal-status').value = item ? item.status_tugas : 'Terjadwal';
    $('#jadwal-keterangan').value = item ? (item.keterangan || '') : '';
    openModal('modal-jadwal');
  }

  function openUserForm(u = null) {
    $('#form-user').reset();
    $('#modal-user-title').textContent = u ? 'Edit Pengguna' : 'Tambah Pengguna Baru';
    $('#user-id').value = u ? u.id : '';
    $('#user-nama').value = u ? u.nama_lengkap : '';
    $('#user-username').value = u ? u.username : '';
    $('#user-role').value = u ? u.role : 'Petugas';
    $('#user-aktif').value = u ? (u.aktif || 'YA') : 'YA';
    $('#user-nip').value = u ? (u.nip || '') : '';
    $('#user-jabatan').value = u ? (u.jabatan || '') : '';
    $('#user-unit').value = u ? (u.unit_bidang || '') : '';
    $('#user-password').required = !u;
    $('#user-password-hint').textContent = u ? '(kosongkan jika tidak diubah)' : '(wajib, min. 6 karakter)';
    openModal('modal-user');
  }

  /* ==========================================================================
   * INIT
   * ========================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    // Sembunyikan tombol "Unduh APK" jika sudah dibuka dari dalam aplikasi Android APK
    if (window.SIPIKETAndroid) {
      $$('.web-only-apk').forEach((el) => { el.hidden = true; });
    }
    bindEvents();
    updateClock();
    setInterval(updateClock, 1000);
    setInterval(() => {
      if (state.user) evaluateAttendanceAlarmAndPJNotif();
    }, 15000);
    initBootstrap();

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
