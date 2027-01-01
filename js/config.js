/**
 * SIPIKET — Konfigurasi Aplikasi, Roster Resmi 6 Kelompok (37 Pegawai) & Rotasi Siklus 6 Hari
 * Pemerintah Kecamatan Cikancung, Kabupaten Bandung (Bandung BEDAS)
 */
window.SIPIKET_CONFIG = (() => {
  const STORAGE_KEYS = {
    GAS_URL: 'sipiket_gas_url_v1',
    SESSION: 'sipiket_session_v1',
    DEMO_DB: 'sipiket_demo_db_v1'
  };

  // URL Google Apps Script default (terhubung permanen ke Google Spreadsheet SIPIKET)
  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbxdASXScWpKtk5NDvieFny1m-nuLbhe1u4FEfUCnWLRrI4sYloev6UHwX9_W0Sw8hcf1A/exec';

  const FACE_MODEL_URLS = [
    'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model',
    'https://unpkg.com/@vladmandic/face-api@1.7.14/model'
  ];

  // Tanggal acuan siklus 6 hari: 1 Januari 2027 = Kelompok 1
  const ROTATION_ANCHOR_DATE = '2027-01-01';

  /**
   * Roster Resmi Karyawan Kantor Kecamatan Cikancung (6 Kelompok — 37 Pegawai)
   * Baris pertama tiap kelompok = Penanggung Jawab (Kasi/Kasubag), lainnya = Petugas (STAFF)
   */
  const OFFICIAL_GROUPS = [
    {
      kelompok: 1,
      label: 'Kelompok 1',
      pj: 'BONDOD SANTOSO, S.IP',
      members: [
        { nama: 'BONDOD SANTOSO, S.IP', jabatan: 'KASI PEMERINTAHAN', role: 'Penanggung Jawab', username: 'bondod.santoso' },
        { nama: 'URIP MAHMUDIN', jabatan: 'STAFF', role: 'Petugas', username: 'urip.mahmudin' },
        { nama: 'ASEP JAJULI', jabatan: 'STAFF', role: 'Petugas', username: 'asep.jajuli' },
        { nama: 'DIKI ROHMAT', jabatan: 'STAFF', role: 'Petugas', username: 'diki.rohmat' },
        { nama: 'IYEP ROHIM', jabatan: 'STAFF', role: 'Petugas', username: 'iyep.rohim' },
        { nama: 'ENDE YAYA', jabatan: 'STAFF', role: 'Petugas', username: 'ende.yaya' }
      ]
    },
    {
      kelompok: 2,
      label: 'Kelompok 2',
      pj: 'MUTIA, SE',
      members: [
        { nama: 'MUTIA, SE', jabatan: 'KASI PEMBERDAYAAN', role: 'Penanggung Jawab', username: 'mutia' },
        { nama: 'HARIS MULYANA, S.H', jabatan: 'STAFF', role: 'Petugas', username: 'haris.mulyana' },
        { nama: 'FIRMAN RUDIANSYAH', jabatan: 'STAFF', role: 'Petugas', username: 'firman.rudiansyah' },
        { nama: 'UJANG HENDRA', jabatan: 'STAFF', role: 'Petugas', username: 'ujang.hendra' },
        { nama: 'IRWAN WAHYUDIN', jabatan: 'STAFF', role: 'Petugas', username: 'irwan.wahyudin' },
        { nama: 'DUDI ISKANDAR', jabatan: 'STAFF', role: 'Petugas', username: 'dudi.iskandar' }
      ]
    },
    {
      kelompok: 3,
      label: 'Kelompok 3',
      pj: 'PIPIT PUJIATI SOBARI, S.Sos, M.M',
      members: [
        { nama: 'PIPIT PUJIATI SOBARI, S.Sos, M.M', jabatan: 'KASUBAG UMPEG', role: 'Penanggung Jawab', username: 'pipit.pujiati' },
        { nama: 'ASEP UUS KUSNADI', jabatan: 'STAFF', role: 'Petugas', username: 'asep.uus' },
        { nama: 'YUDA ARIA KANGKA, SE', jabatan: 'STAFF', role: 'Petugas', username: 'yuda.aria' },
        { nama: 'AAM AMRILAH', jabatan: 'STAFF', role: 'Petugas', username: 'aam.amrilah' },
        { nama: 'GILANG PERKASA', jabatan: 'STAFF', role: 'Petugas', username: 'gilang.perkasa' },
        { nama: 'TEDI KURNIADI', jabatan: 'STAFF', role: 'Petugas', username: 'tedi.kurniadi' }
      ]
    },
    {
      kelompok: 4,
      label: 'Kelompok 4',
      pj: 'IMAS MASITOH S',
      members: [
        { nama: 'IMAS MASITOH S', jabatan: 'KASUBAG KEUANGAN', role: 'Penanggung Jawab', username: 'imas.masitoh' },
        { nama: 'KOMARUDIN', jabatan: 'STAFF', role: 'Petugas', username: 'komarudin' },
        { nama: 'NENDAR ANDINI ANWAR, S.Ak', jabatan: 'STAFF', role: 'Petugas', username: 'nendar.andini' },
        { nama: 'ADIT R CAHYANI', jabatan: 'STAFF', role: 'Petugas', username: 'adit.cahyani' },
        { nama: 'JAJANG NURJAMAN', jabatan: 'STAFF', role: 'Petugas', username: 'jajang.nurjaman' },
        { nama: 'CECEP WAHYU', jabatan: 'STAFF', role: 'Petugas', username: 'cecep.wahyu' }
      ]
    },
    {
      kelompok: 5,
      label: 'Kelompok 5',
      pj: 'DEDY CAHYADI, S.IP, M.M',
      members: [
        { nama: 'DEDY CAHYADI, S.IP, M.M', jabatan: 'KASI PEMBANGUNAN', role: 'Penanggung Jawab', username: 'dedy.cahyadi' },
        { nama: 'RYANA RAHMAN', jabatan: 'STAFF', role: 'Petugas', username: 'ryana.rahman' },
        { nama: 'ASEP LESMANA HUDA', jabatan: 'STAFF', role: 'Petugas', username: 'asep.lesmana' },
        { nama: 'ABDUL HAQI, S.Pd', jabatan: 'STAFF', role: 'Petugas', username: 'abdul.haqi' },
        { nama: 'WINDI ISWANTO, A.Md.', jabatan: 'STAFF', role: 'Petugas', username: 'windi.iswanto' },
        { nama: 'ASEP SAEPUL BAHRI', jabatan: 'STAFF', role: 'Petugas', username: 'asep.saepul' }
      ]
    },
    {
      kelompok: 6,
      label: 'Kelompok 6',
      pj: 'TATANG SUARSA, S.PD',
      members: [
        { nama: 'TATANG SUARSA, S.PD', jabatan: 'KASI TRANTIB', role: 'Penanggung Jawab', username: 'tatang.suarsa' },
        { nama: 'RIJAL GOZALI', jabatan: 'STAFF', role: 'Petugas', username: 'rijal.gozali' },
        { nama: 'ILHAM AINUN NADZIB', jabatan: 'STAFF', role: 'Petugas', username: 'ilham.ainun' },
        { nama: 'ASEP HERI PERMANA, SE', jabatan: 'STAFF', role: 'Petugas', username: 'asep.heri' },
        { nama: 'RADEN SARIPUDIN', jabatan: 'STAFF', role: 'Petugas', username: 'raden.saripudin' },
        { nama: 'IMAM ABU HASAN', jabatan: 'STAFF', role: 'Petugas', username: 'imam.abuhasan' },
        { nama: 'WAWAN DIANA', jabatan: 'STAF', role: 'Petugas', username: 'wawan.diana' }
      ]
    }
  ];

  const KATEGORI_PIKET = [
    'Pelayanan Publik',
    'Keamanan & Ketertiban (Trantib)',
    'Bencana / Kondisi Darurat',
    'Sarana & Prasarana Kantor',
    'Koordinasi Desa / Instansi',
    'Surat / Dokumen Masuk Penting',
    'Pengaduan Warga',
    'Lainnya'
  ];

  const UNIT_BIDANG = [
    'Seksi Pemerintahan',
    'Seksi Pemberdayaan',
    'Sub Bagian Umum & Kepegawaian (UMPEG)',
    'Sub Bagian Keuangan',
    'Seksi Pembangunan',
    'Seksi Ketentraman & Ketertiban (Trantib / Pol PP)',
    'Seksi Pelayanan Publik (PATEN)',
    'Pimpinan / Camat Cikancung',
    'Kantor Kecamatan Cikancung'
  ];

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
    ])
  };

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function daysAgoStr(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getDayNameId(dateStr) {
    if (!dateStr) return '-';
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return '-';
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return isNaN(d.getTime()) ? '-' : days[d.getDay()];
  }

  /**
   * Menghitung nomor Kelompok (1..6) untuk tanggal tertentu berdasarkan rotasi siklus 6 hari
   * dimulai dari 2027-01-01 = Kelompok 1.
   */
  function getKelompokForDate(dateStr, startGroupOverride = null) {
    const parts = String(dateStr || todayStr()).slice(0, 10).split('-').map(Number);
    if (parts.length !== 3) return 1;
    if (startGroupOverride) {
      const dayNum = parts[2];
      return (((startGroupOverride - 1) + (dayNum - 1)) % 6) + 1;
    }
    const anchorParts = ROTATION_ANCHOR_DATE.split('-').map(Number);
    const utcTarget = Date.UTC(parts[0], parts[1] - 1, parts[2]);
    const utcAnchor = Date.UTC(anchorParts[0], anchorParts[1] - 1, anchorParts[2]);
    const diffDays = Math.round((utcTarget - utcAnchor) / 86400000);
    return (((diffDays % 6) + 6) % 6) + 1;
  }

  /**
   * Generate entri jadwal harian satu bulan penuh (format siklus 6 hari resmi Kecamatan Cikancung)
   */
  function generateMonthlyScheduleItems(monthStr, startGroupOverride = null) {
    const [y, m] = String(monthStr || todayStr().slice(0, 7)).split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const items = [];
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const kelNum = getKelompokForDate(dateStr, startGroupOverride);
      const grp = OFFICIAL_GROUPS.find((g) => g.kelompok === kelNum);
      if (!grp) continue;
      const hari = getDayNameId(dateStr);
      grp.members.forEach((mem) => {
        items.push({
          tanggal: dateStr,
          hari,
          shift: `Piket Harian (${grp.label})`,
          regu_kelompok: grp.label,
          petugas_nama: mem.nama,
          petugas_id: '',
          jabatan_unit: mem.jabatan,
          penanggung_jawab: grp.pj,
          status_tugas: 'Terjadwal',
          keterangan: '',
          meta_json: JSON.stringify({ kelompok_no: grp.kelompok, role_kelompok: mem.role })
        });
      });
    }
    return items;
  }

  function createDemoSeed() {
    const today = todayStr();
    const nowIso = new Date().toISOString();
    const demoUsers = [
      {
        id: 'USR-DEMO-ADMIN',
        username: 'admin',
        nama_lengkap: 'Administrator Kecamatan Cikancung',
        nip: '-',
        jabatan: 'Administrator Sistem',
        unit_bidang: 'Sekretariat Kecamatan',
        role: 'Admin',
        demo_pass: 'demo123',
        face_descriptors: [],
        face_enrolled: false,
        face_samples_count: 0,
        face_enrolled_at: '',
        aktif: 'YA',
        last_login: nowIso
      }
    ];
    OFFICIAL_GROUPS.forEach((g) => {
      g.members.forEach((m, idx) => {
        demoUsers.push({
          id: `USR-K${g.kelompok}-${idx + 1}`,
          username: m.username,
          nama_lengkap: m.nama,
          nip: '-',
          jabatan: m.jabatan,
          unit_bidang: `Kelompok ${g.kelompok}`,
          role: m.role,
          demo_pass: 'demo123',
          face_descriptors: [],
          face_enrolled: false,
          face_samples_count: 0,
          face_enrolled_at: '',
          aktif: 'YA',
          last_login: ''
        });
      });
    });

    const jadwalJan = generateMonthlyScheduleItems(today.slice(0, 7)).map((item, i) => ({
      id: `JDW-SEED-${i + 1}`,
      ...item,
      created_at: nowIso,
      updated_at: nowIso
    }));

    return {
      settings: { ...DEFAULT_SETTINGS },
      users: demoUsers,
      piket: [],
      tamu: [],
      jadwal: jadwalJan,
      absen: [],
      logs: []
    };
  }

  return {
    STORAGE_KEYS,
    DEFAULT_GAS_URL,
    FACE_MODEL_URLS,
    ROTATION_ANCHOR_DATE,
    OFFICIAL_GROUPS,
    KATEGORI_PIKET,
    UNIT_BIDANG,
    DEFAULT_SETTINGS,
    todayStr,
    daysAgoStr,
    getDayNameId,
    getKelompokForDate,
    generateMonthlyScheduleItems,
    createDemoSeed
  };
})();
