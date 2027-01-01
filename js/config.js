/**
 * SIPIKET — Konfigurasi Aplikasi, Skema Fleksibel & Data Demo Awal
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

  const KATEGORI_PIKET = [
    'Pelayanan Publik',
    'Keamanan & Ketertiban (Trantibum)',
    'Bencana / Kondisi Darurat',
    'Sarana & Prasarana Kantor',
    'Koordinasi Desa / Instansi',
    'Surat / Dokumen Masuk Penting',
    'Pengaduan Warga',
    'Lainnya'
  ];

  const UNIT_BIDANG = [
    'Sekretariat Kecamatan',
    'Seksi Pemerintahan',
    'Seksi Ketentraman & Ketertiban (Trantibum)',
    'Seksi Pelayanan Publik (PATEN)',
    'Seksi Pemberdayaan Masyarakat (PMD)',
    'Seksi Sosial Budaya',
    'Seksi Pembangunan',
    'Pimpinan / Camat Cikancung',
    'Pos Jaga / Keamanan Kantor'
  ];

  const DEFAULT_SETTINGS = {
    pemerintah_daerah: 'PEMERINTAH KABUPATEN BANDUNG',
    nama_instansi: 'KECAMATAN CIKANCUNG',
    alamat_instansi: 'Jl. Raya Cikancung No. 1, Kec. Cikancung, Kab. Bandung, Jawa Barat',
    telepon_instansi: '(022) 794xxxx | kec.cikancung@bandungkab.go.id',
    motto: 'Bandung BEDAS — Bangkit, Edukatif, Dinamis, Agamis, Sejahtera',
    nama_pimpinan: 'Camat Cikancung',
    jabatan_pimpinan: 'CAMAT CIKANCUNG',
    nip_pimpinan: 'NIP. -',
    face_threshold: '0.45',
    require_liveness: 'true',
    shift_list_json: JSON.stringify([
      'Pagi (07:30 - 14:00)',
      'Siang (14:00 - 20:00)',
      'Malam (20:00 - 07:30)',
      'Piket Harian (08:00 - 16:00)'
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

  function createDemoSeed() {
    const today = todayStr();
    const yesterday = daysAgoStr(1);
    const nowIso = new Date().toISOString();

    return {
      settings: { ...DEFAULT_SETTINGS },
      users: [
        {
          id: 'USR-DEMO-ADMIN',
          username: 'admin',
          nama_lengkap: 'Administrator SIPIKET',
          nip: '198605122010011001',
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
        },
        {
          id: 'USR-DEMO-PJ',
          username: 'pj_piket',
          nama_lengkap: 'H. Asep Saepudin, S.IP',
          nip: '197903182006041008',
          jabatan: 'Kasi Trantibum (Penanggung Jawab)',
          unit_bidang: 'Seksi Ketentraman & Ketertiban (Trantibum)',
          role: 'Penanggung Jawab',
          demo_pass: 'demo123',
          face_descriptors: [],
          face_enrolled: false,
          face_samples_count: 0,
          face_enrolled_at: '',
          aktif: 'YA',
          last_login: ''
        },
        {
          id: 'USR-DEMO-PTG1',
          username: 'petugas1',
          nama_lengkap: 'Rina Marlina',
          nip: '199208212019032005',
          jabatan: 'Staf Piket Pelayanan',
          unit_bidang: 'Seksi Pelayanan Publik (PATEN)',
          role: 'Petugas',
          demo_pass: 'demo123',
          face_descriptors: [],
          face_enrolled: false,
          face_samples_count: 0,
          face_enrolled_at: '',
          aktif: 'YA',
          last_login: ''
        }
      ],
      piket: [
        {
          id: 'PKT-DEMO-001',
          tanggal: today,
          waktu: '08:45',
          shift: 'Pagi (07:30 - 14:00)',
          petugas_id: 'USR-DEMO-PTG1',
          petugas_nama: 'Rina Marlina',
          unit_bidang: 'Seksi Pelayanan Publik (PATEN)',
          kategori: 'Pelayanan Publik',
          prioritas: 'Sedang',
          lokasi: 'Ruang Pelayanan Terpadu Kecamatan',
          uraian_kejadian: 'Antrean layanan perekaman e-KTP dan legalisasi surat keterangan domisili meningkat 35% sejak pukul 08:15 WIB; perangkat antrean sempat restart.',
          tindak_lanjut: 'Sistem antrean telah di-restart kembali normal, dibuka 1 loket bantu tambahan untuk lansia.',
          status: 'Selesai',
          verifikasi_oleh: '',
          verifikasi_waktu: '',
          catatan_pj: '',
          created_at: nowIso,
          updated_at: nowIso
        },
        {
          id: 'PKT-DEMO-002',
          tanggal: today,
          waktu: '10:15',
          shift: 'Pagi (07:30 - 14:00)',
          petugas_id: 'USR-DEMO-PTG1',
          petugas_nama: 'Rina Marlina',
          unit_bidang: 'Seksi Ketentraman & Ketertiban (Trantibum)',
          kategori: 'Koordinasi Desa / Instansi',
          prioritas: 'Tinggi',
          lokasi: 'Desa Cikasungka — Jalur Raya Cikancung',
          uraian_kejadian: 'Laporan dari perangkat Desa Cikasungka terkait pohon rimbun miring di tepi jalan raya pasca hujan semalam yang berpotensi mengganggu lalu lintas.',
          tindak_lanjut: 'Koordinasi dengan Kasi Trantibum, Linmas Desa, dan BPBD Kab. Bandung untuk pemangkasan preventif pukul 13:00 WIB.',
          status: 'Dalam Penanganan',
          verifikasi_oleh: '',
          verifikasi_waktu: '',
          catatan_pj: '',
          created_at: nowIso,
          updated_at: nowIso
        },
        {
          id: 'PKT-DEMO-003',
          tanggal: yesterday,
          waktu: '15:20',
          shift: 'Siang (14:00 - 20:00)',
          petugas_id: 'USR-DEMO-PTG1',
          petugas_nama: 'Rina Marlina',
          unit_bidang: 'Sekretariat Kecamatan',
          kategori: 'Surat / Dokumen Masuk Penting',
          prioritas: 'Rendah',
          lokasi: 'Meja Piket Utama',
          uraian_kejadian: 'Menerima surat undangan Rapat Koordinasi Monitoring Wilayah dari Setda Kabupaten Bandung untuk jadwal besok pukul 09:00 WIB.',
          tindak_lanjut: 'Surat diagendakan dan langsung diserahkan ke Sekretaris Kecamatan serta diinformasikan ke Camat.',
          status: 'Terverifikasi',
          verifikasi_oleh: 'H. Asep Saepudin, S.IP (Penanggung Jawab)',
          verifikasi_waktu: nowIso,
          catatan_pj: 'Sudah ditindaklanjuti dengan baik dan tepat waktu.',
          created_at: nowIso,
          updated_at: nowIso
        }
      ],
      tamu: [
        {
          id: 'TMU-DEMO-001',
          tanggal: today,
          jam_masuk: '09:10',
          jam_keluar: '',
          nama_tamu: 'Dedi Kurniawan',
          instansi_asal: 'Pemerintah Desa Hegarmanah',
          no_hp: '0812-2345-6789',
          nik_identitas: '-',
          tujuan_bidang: 'Seksi Pemberdayaan Masyarakat (PMD)',
          bertemu_dengan: 'Kasi PMD',
          keperluan: 'Konsultasi verifikasi berkas administrasi kegiatan musyawarah desa.',
          jumlah_orang: 2,
          status: 'Berkunjung',
          catatan: 'Membawa bundel proposal tahap II',
          dicatat_oleh: 'Rina Marlina',
          created_at: nowIso,
          updated_at: nowIso
        },
        {
          id: 'TMU-DEMO-002',
          tanggal: today,
          jam_masuk: '08:20',
          jam_keluar: '09:05',
          nama_tamu: 'Siti Nurhaliza',
          instansi_asal: 'Warga Desa Cikancung RW 04',
          no_hp: '0857-9876-5432',
          nik_identitas: '3204xxxxxxxxxxxx',
          tujuan_bidang: 'Seksi Pelayanan Publik (PATEN)',
          bertemu_dengan: 'Petugas Loket PATEN',
          keperluan: 'Pengambilan dokumen rekomendasi surat keterangan ahli waris.',
          jumlah_orang: 1,
          status: 'Selesai',
          catatan: 'Dokumen telah diterima lengkap',
          dicatat_oleh: 'Rina Marlina',
          created_at: nowIso,
          updated_at: nowIso
        }
      ],
      jadwal: [
        {
          id: 'JDW-DEMO-001',
          tanggal: today,
          hari: getDayNameId(today),
          shift: 'Pagi (07:30 - 14:00)',
          regu_kelompok: 'Regu A',
          petugas_nama: 'Rina Marlina',
          petugas_id: 'USR-DEMO-PTG1',
          jabatan_unit: 'Seksi Pelayanan Publik (PATEN)',
          penanggung_jawab: 'H. Asep Saepudin, S.IP',
          status_tugas: 'Hadir / Bertugas',
          keterangan: 'Meja Piket Utama & Pelayanan',
          meta_json: '{}',
          created_at: nowIso,
          updated_at: nowIso
        },
        {
          id: 'JDW-DEMO-002',
          tanggal: today,
          hari: getDayNameId(today),
          shift: 'Siang (14:00 - 20:00)',
          regu_kelompok: 'Regu B',
          petugas_nama: 'H. Asep Saepudin, S.IP',
          petugas_id: 'USR-DEMO-PJ',
          jabatan_unit: 'Seksi Ketentraman & Ketertiban (Trantibum)',
          penanggung_jawab: 'H. Asep Saepudin, S.IP',
          status_tugas: 'Terjadwal',
          keterangan: 'Monitoring & Verifikasi Piket',
          meta_json: '{}',
          created_at: nowIso,
          updated_at: nowIso
        }
      ],
      logs: [
        {
          id: 'LOG-DEMO-001',
          timestamp: nowIso,
          user_id: 'USR-DEMO-ADMIN',
          user_nama: 'Administrator SIPIKET',
          role: 'Admin',
          aksi: 'INIT_DEMO',
          modul: 'Sistem',
          detail: 'Inisialisasi Mode Demo Lokal — siap dihubungkan ke Google Spreadsheet',
          metode_auth: 'SYSTEM'
        }
      ]
    };
  }

  return {
    STORAGE_KEYS,
    DEFAULT_GAS_URL,
    FACE_MODEL_URLS,
    KATEGORI_PIKET,
    UNIT_BIDANG,
    DEFAULT_SETTINGS,
    todayStr,
    daysAgoStr,
    getDayNameId,
    createDemoSeed
  };
})();
