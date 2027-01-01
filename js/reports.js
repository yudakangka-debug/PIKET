/**
 * SIPIKET — Modul Laporan Resmi (Cetak PDF Kop Surat, Direct jsPDF, & Ekspor CSV Excel)
 * Mendukung Rekap Harian, Mingguan, Bulanan, dan Rentang Custom.
 */
window.SIPIKET_REPORTS = (() => {
  function escHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatDateIndo(dateStr) {
    if (!dateStr) return '-';
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const p = String(dateStr).slice(0, 10).split('-');
    if (p.length !== 3) return dateStr;
    const mIdx = Number(p[1]) - 1;
    return `${Number(p[2])} ${months[mIdx] || p[1]} ${p[0]}`;
  }

  function formatMonthIndo(monthStr) {
    if (!monthStr) return '-';
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const p = String(monthStr).split('-');
    if (p.length !== 2) return monthStr;
    return `${months[Number(p[1]) - 1] || p[1]} ${p[0]}`;
  }

  function filterByRange(items, dateField, from, to) {
    return (items || []).filter((item) => {
      const d = String(item[dateField] || '').slice(0, 10);
      if (!d) return false;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    }).sort((a, b) => String(a[dateField]).localeCompare(String(b[dateField])));
  }

  function resolvePeriodRange(period, singleDate, monthVal, customFrom, customTo) {
    const today = window.SIPIKET_CONFIG.todayStr();
    if (period === 'harian') {
      const d = singleDate || today;
      return { from: d, to: d, label: `Harian — ${formatDateIndo(d)}`, slug: `harian_${d}` };
    }
    if (period === 'mingguan') {
      const from = window.SIPIKET_CONFIG.daysAgoStr(6);
      return { from, to: today, label: `Mingguan — ${formatDateIndo(from)} s.d. ${formatDateIndo(today)}`, slug: `mingguan_${from}_${today}` };
    }
    if (period === 'bulanan') {
      const m = monthVal || today.slice(0, 7);
      const [y, mon] = m.split('-').map(Number);
      const lastDay = new Date(y, mon, 0).getDate();
      const from = `${m}-01`;
      const to = `${m}-${String(lastDay).padStart(2, '0')}`;
      return { from, to, label: `Bulanan — ${formatMonthIndo(m)}`, slug: `bulanan_${m}` };
    }
    const f = customFrom || today;
    const t = customTo || today;
    return { from: f, to: t, label: `Periode ${formatDateIndo(f)} s.d. ${formatDateIndo(t)}`, slug: `periode_${f}_${t}` };
  }

  function buildReportDataset({ moduleType, period, singleDate, monthVal, customFrom, customTo, data }) {
    const range = resolvePeriodRange(period, singleDate, monthVal, customFrom, customTo);
    const piket = filterByRange(data.piket, 'tanggal', range.from, range.to);
    const tamu = filterByRange(data.tamu, 'tanggal', range.from, range.to);
    const jadwal = filterByRange(data.jadwal, 'tanggal', range.from, range.to);
    const absen = filterByRange(data.absen || [], 'tanggal', range.from, range.to);

    const titles = {
      gabungan: 'LAPORAN REKAPITULASI BUKU PIKET, DAFTAR HADIR, BUKU TAMU & JADWAL PIKET',
      piket: 'LAPORAN BUKU PIKET (CATATAN KEJADIAN & DOKUMENTASI)',
      absen: 'LAPORAN DAFTAR HADIR PIKET (SELFIE & VERIFIKASI RADIUS 100 M)',
      tamu: 'LAPORAN BUKU TAMU INSTANSI',
      jadwal: 'LAPORAN JADWAL PIKET PETUGAS'
    };

    return {
      moduleType,
      title: titles[moduleType] || titles.gabungan,
      range,
      piket,
      absen,
      tamu,
      jadwal
    };
  }

  function renderPreviewHTML(dataset) {
    const parts = [];
    parts.push(`
      <div class="kpi-grid" style="margin-bottom:4px;">
        <div class="kpi-card kpi-teal"><div class="kpi-label">Total Kejadian Piket</div><div class="kpi-value">${dataset.piket.length}</div><div class="kpi-sub">${dataset.piket.filter(x => x.status === 'Terverifikasi').length} terverifikasi PJ</div></div>
        <div class="kpi-card kpi-amber"><div class="kpi-label">Prioritas Tinggi / Darurat</div><div class="kpi-value">${dataset.piket.filter(x => x.prioritas === 'Tinggi' || x.prioritas === 'Darurat').length}</div><div class="kpi-sub">Perlu atensi pimpinan</div></div>
        <div class="kpi-card kpi-blue"><div class="kpi-label">Total Kunjungan Tamu</div><div class="kpi-value">${dataset.tamu.length}</div><div class="kpi-sub">${dataset.tamu.reduce((a, b) => a + Number(b.jumlah_orang || 1), 0)} total orang</div></div>
        <div class="kpi-card kpi-emerald"><div class="kpi-label">Entri Jadwal Piket</div><div class="kpi-value">${dataset.jadwal.length}</div><div class="kpi-sub">${escHtml(dataset.range.label)}</div></div>
      </div>
    `);

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'piket') {
      parts.push(`<h4 class="sub-heading">A. Rekap Buku Piket (${dataset.piket.length} kejadian)</h4>`);
      if (!dataset.piket.length) {
        parts.push(`<p class="muted">Tidak ada catatan kejadian pada periode ini.</p>`);
      } else {
        parts.push(`
          <div class="table-responsive"><table class="data-table">
            <thead><tr><th>Tanggal / Shift</th><th>Kategori &amp; Prioritas</th><th>Lokasi</th><th>Uraian &amp; Tindak Lanjut</th><th>Petugas</th><th>Status</th></tr></thead>
            <tbody>
              ${dataset.piket.map((p) => `
                <tr>
                  <td><div class="cell-main">${escHtml(p.tanggal)} ${escHtml(p.waktu)}</div><div class="cell-sub">${escHtml(p.shift)}</div></td>
                  <td><div class="cell-main">${escHtml(p.kategori)}</div><div class="cell-sub">Prioritas: ${escHtml(p.prioritas)}</div></td>
                  <td>${escHtml(p.lokasi)}</td>
                  <td><div>${escHtml(p.uraian_kejadian)}</div>${p.tindak_lanjut ? `<div class="cell-sub"><strong>TL:</strong> ${escHtml(p.tindak_lanjut)}</div>` : ''}</td>
                  <td>${escHtml(p.petugas_nama)}</td>
                  <td><span class="badge badge-teal">${escHtml(p.status)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>
        `);
      }
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'absen') {
      const absenList = dataset.absen || [];
      parts.push(`<h4 class="sub-heading">Daftar Hadir Piket Selfie (${absenList.length} kehadiran)</h4>`);
      if (!absenList.length) {
        parts.push(`<p class="muted">Belum ada catatan daftar hadir pada periode ini.</p>`);
      } else {
        parts.push(`
          <div class="table-responsive"><table class="data-table">
            <thead><tr><th>Tanggal &amp; Jam</th><th>Petugas &amp; Jabatan</th><th>Kelompok</th><th>Jarak &amp; Titik GPS</th><th>Status</th></tr></thead>
            <tbody>
              ${absenList.map((a) => `
                <tr>
                  <td><div class="cell-main">${escHtml(a.tanggal)}</div><div class="cell-sub">${escHtml(a.waktu_masuk)} – ${escHtml(a.waktu_pulang || 'Aktif')}</div></td>
                  <td><div class="cell-main">${escHtml(a.nama_petugas)}</div><div class="cell-sub">${escHtml(a.jabatan)}</div></td>
                  <td><span class="badge badge-emerald">${escHtml(a.kelompok)}</span></td>
                  <td>${escHtml(a.jarak_meter)} m (${escHtml(a.lat)}, ${escHtml(a.lng)})</td>
                  <td><span class="badge badge-teal">${escHtml(a.status)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>
        `);
      }
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'tamu') {
      parts.push(`<h4 class="sub-heading">B. Rekap Buku Tamu (${dataset.tamu.length} kunjungan)</h4>`);
      if (!dataset.tamu.length) {
        parts.push(`<p class="muted">Tidak ada catatan kunjungan tamu pada periode ini.</p>`);
      } else {
        parts.push(`
          <div class="table-responsive"><table class="data-table">
            <thead><tr><th>Tanggal &amp; Jam</th><th>Nama Tamu &amp; Instansi</th><th>Tujuan &amp; Bertemu</th><th>Keperluan</th><th>Status</th></tr></thead>
            <tbody>
              ${dataset.tamu.map((t) => `
                <tr>
                  <td><div class="cell-main">${escHtml(t.tanggal)}</div><div class="cell-sub">${escHtml(t.jam_masuk)} - ${escHtml(t.jam_keluar || 'Aktif')}</div></td>
                  <td><div class="cell-main">${escHtml(t.nama_tamu)} (${Number(t.jumlah_orang || 1)} org)</div><div class="cell-sub">${escHtml(t.instansi_asal)}</div></td>
                  <td><div class="cell-main">${escHtml(t.tujuan_bidang)}</div><div class="cell-sub">${escHtml(t.bertemu_dengan)}</div></td>
                  <td>${escHtml(t.keperluan)}</td>
                  <td><span class="badge badge-blue">${escHtml(t.status)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>
        `);
      }
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'jadwal') {
      parts.push(`<h4 class="sub-heading">C. Rekap Jadwal Piket (${dataset.jadwal.length} penugasan)</h4>`);
      if (!dataset.jadwal.length) {
        parts.push(`<p class="muted">Tidak ada jadwal piket pada periode ini.</p>`);
      } else {
        parts.push(`
          <div class="table-responsive"><table class="data-table">
            <thead><tr><th>Tanggal / Hari</th><th>Shift</th><th>Regu</th><th>Petugas</th><th>Penanggung Jawab</th><th>Status</th></tr></thead>
            <tbody>
              ${dataset.jadwal.map((j) => `
                <tr>
                  <td>${escHtml(j.tanggal)} (${escHtml(j.hari || window.SIPIKET_CONFIG.getDayNameId(j.tanggal))})</td>
                  <td>${escHtml(j.shift)}</td>
                  <td>${escHtml(j.regu_kelompok)}</td>
                  <td><div class="cell-main">${escHtml(j.petugas_nama)}</div><div class="cell-sub">${escHtml(j.jabatan_unit)}</div></td>
                  <td>${escHtml(j.penanggung_jawab)}</td>
                  <td>${escHtml(j.status_tugas)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table></div>
        `);
      }
    }

    return parts.join('');
  }

  /**
   * Membangun halaman cetak resmi lengkap Kop Surat & Tanda Tangan lalu memanggil window.print()
   */
  function printOfficialReport(dataset, settings, currentUser) {
    const printEl = document.getElementById('print-area');
    const todayFormatted = formatDateIndo(window.SIPIKET_CONFIG.todayStr());
    const sections = [];

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'piket') {
      sections.push(`
        <div class="print-section-title">I. BUKU PIKET — CATATAN INFORMASI KEJADIAN (${dataset.piket.length} Data)</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:26px;">No</th>
              <th style="width:90px;">Tgl / Jam / Shift</th>
              <th style="width:105px;">Kategori &amp; Prioritas</th>
              <th style="width:100px;">Lokasi</th>
              <th>Uraian Kejadian &amp; Tindak Lanjut</th>
              <th style="width:95px;">Petugas &amp; Status</th>
            </tr>
          </thead>
          <tbody>
            ${dataset.piket.length ? dataset.piket.map((p, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${escHtml(p.tanggal)}<br/>${escHtml(p.waktu)} WIB<br/><small>${escHtml(p.shift)}</small></td>
                <td><strong>${escHtml(p.kategori)}</strong><br/>Prioritas: ${escHtml(p.prioritas)}</td>
                <td>${escHtml(p.lokasi)}${p.area_kejadian === 'Di Luar Kantor' ? '<br/><strong>[Di Luar Kantor]</strong>' : ''}${p.gps_lat && p.gps_lng ? `<br/><small>GPS: ${escHtml(p.gps_lat)}, ${escHtml(p.gps_lng)}</small>` : ''}</td>
                <td>${escHtml(p.uraian_kejadian)}${p.tindak_lanjut ? `<br/><em>Tindak Lanjut:</em> ${escHtml(p.tindak_lanjut)}` : ''}${p.catatan_pj ? `<br/><em>Catatan PJ:</em> ${escHtml(p.catatan_pj)}` : ''}${p.foto_dokumentasi ? `<br/><img src="${p.foto_dokumentasi}" style="max-width:110px; max-height:75px; margin-top:4px; border:1px solid #666;"/>` : ''}</td>
                <td>${escHtml(p.petugas_nama)}<br/><strong>${escHtml(p.status)}</strong>${p.verifikasi_oleh ? `<br/><small>Verif: ${escHtml(p.verifikasi_oleh)}</small>` : ''}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center;">Tidak ada catatan kejadian pada periode ini.</td></tr>'}
          </tbody>
        </table>
      `);
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'absen') {
      const absenList = dataset.absen || [];
      sections.push(`
        <div class="print-section-title">DAFTAR HADIR PIKET — SELFIE &amp; VERIFIKASI RADIUS 100 M (${absenList.length} Kehadiran)</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:26px;">No</th>
              <th style="width:65px;">Foto</th>
              <th style="width:92px;">Tgl / Jam</th>
              <th>Nama Petugas &amp; Jabatan</th>
              <th style="width:82px;">Kelompok</th>
              <th style="width:125px;">Koordinat &amp; Jarak</th>
              <th style="width:76px;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${absenList.length ? absenList.map((a, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td style="text-align:center;">${a.foto_selfie ? `<img src="${a.foto_selfie}" style="width:54px; height:42px; object-fit:cover; border:1px solid #555;"/>` : '-'}</td>
                <td>${escHtml(a.tanggal)}<br/>${escHtml(a.waktu_masuk)} - ${escHtml(a.waktu_pulang || '-')}</td>
                <td><strong>${escHtml(a.nama_petugas)}</strong><br/><small>${escHtml(a.jabatan)}</small></td>
                <td>${escHtml(a.kelompok)}</td>
                <td>${escHtml(a.jarak_meter)} m dari kantor<br/><small>${escHtml(a.lat)}, ${escHtml(a.lng)}</small></td>
                <td>${escHtml(a.status)}</td>
              </tr>
            `).join('') : '<tr><td colspan="7" style="text-align:center;">Belum ada daftar hadir pada periode ini.</td></tr>'}
          </tbody>
        </table>
      `);
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'tamu') {
      sections.push(`
        <div class="print-section-title">II. BUKU TAMU INSTANSI (${dataset.tamu.length} Kunjungan)</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:26px;">No</th>
              <th style="width:88px;">Tgl / Jam</th>
              <th style="width:130px;">Nama &amp; Instansi</th>
              <th style="width:110px;">Tujuan / Bertemu</th>
              <th>Keperluan &amp; Catatan</th>
              <th style="width:72px;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${dataset.tamu.length ? dataset.tamu.map((t, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${escHtml(t.tanggal)}<br/>${escHtml(t.jam_masuk)} - ${escHtml(t.jam_keluar || '-')}</td>
                <td><strong>${escHtml(t.nama_tamu)}</strong> (${Number(t.jumlah_orang || 1)} org)<br/>${escHtml(t.instansi_asal)}<br/><small>${escHtml(t.no_hp)}</small></td>
                <td>${escHtml(t.tujuan_bidang)}<br/><small>${escHtml(t.bertemu_dengan)}</small></td>
                <td>${escHtml(t.keperluan)}${t.catatan ? `<br/><small>Ket: ${escHtml(t.catatan)}</small>` : ''}</td>
                <td>${escHtml(t.status)}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" style="text-align:center;">Tidak ada data tamu pada periode ini.</td></tr>'}
          </tbody>
        </table>
      `);
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'jadwal') {
      sections.push(`
        <div class="print-section-title">III. JADWAL PIKET PETUGAS (${dataset.jadwal.length} Penugasan)</div>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:26px;">No</th>
              <th style="width:100px;">Tanggal / Hari</th>
              <th style="width:115px;">Shift</th>
              <th style="width:75px;">Regu</th>
              <th>Petugas &amp; Unit</th>
              <th style="width:115px;">Penanggung Jawab</th>
              <th style="width:85px;">Status</th>
            </tr>
          </thead>
          <tbody>
            ${dataset.jadwal.length ? dataset.jadwal.map((j, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${escHtml(j.tanggal)}<br/><small>${escHtml(j.hari || window.SIPIKET_CONFIG.getDayNameId(j.tanggal))}</small></td>
                <td>${escHtml(j.shift)}</td>
                <td>${escHtml(j.regu_kelompok)}</td>
                <td><strong>${escHtml(j.petugas_nama)}</strong><br/><small>${escHtml(j.jabatan_unit)}</small></td>
                <td>${escHtml(j.penanggung_jawab)}</td>
                <td>${escHtml(j.status_tugas)}</td>
              </tr>
            `).join('') : '<tr><td colspan="7" style="text-align:center;">Tidak ada jadwal piket pada periode ini.</td></tr>'}
          </tbody>
        </table>
      `);
    }

    printEl.innerHTML = `
      <div class="kop-surat">
        <div class="kop-pemda">${escHtml(settings.pemerintah_daerah)}</div>
        <div class="kop-instansi">${escHtml(settings.nama_instansi)}</div>
        <div class="kop-alamat">${escHtml(settings.alamat_instansi)} | ${escHtml(settings.telepon_instansi)}</div>
        <div class="kop-alamat"><em>${escHtml(settings.motto)}</em></div>
      </div>

      <div class="report-doc-title">${escHtml(dataset.title)}</div>
      <div class="report-doc-period">${escHtml(dataset.range.label)} &bull; Dicetak oleh: ${escHtml(currentUser ? currentUser.nama_lengkap : '-')} (${escHtml(currentUser ? currentUser.role : '-')})</div>

      <div class="print-summary-grid">
        <div class="print-summary-box"><strong>Kejadian Piket:</strong> ${dataset.piket.length} (Terverifikasi: ${dataset.piket.filter(x => x.status === 'Terverifikasi').length})</div>
        <div class="print-summary-box"><strong>Kunjungan Tamu:</strong> ${dataset.tamu.length} (${dataset.tamu.reduce((a, b) => a + Number(b.jumlah_orang || 1), 0)} orang)</div>
        <div class="print-summary-box"><strong>Entri Jadwal:</strong> ${dataset.jadwal.length}</div>
      </div>

      ${sections.join('')}

      <div class="ttd-grid">
        <div>
          <div>Mengetahui,</div>
          <div><strong>${escHtml(settings.jabatan_pimpinan || 'CAMAT CIKANCUNG')}</strong></div>
          <div class="ttd-space"></div>
          <div class="ttd-name">${escHtml(settings.nama_pimpinan || 'Camat Cikancung')}</div>
          <div>${escHtml(settings.nip_pimpinan || '')}</div>
        </div>
        <div>
          <div>Diperiksa oleh,</div>
          <div><strong>Penanggung Jawab Piket</strong></div>
          <div class="ttd-space"></div>
          <div class="ttd-name">( ________________________ )</div>
          <div>NIP. ............................</div>
        </div>
        <div>
          <div>Cikancung, ${todayFormatted}</div>
          <div><strong>Petugas Pencatat</strong></div>
          <div class="ttd-space"></div>
          <div class="ttd-name">${escHtml(currentUser ? currentUser.nama_lengkap : '( ________________________ )')}</div>
          <div>${escHtml(currentUser && currentUser.nip && currentUser.nip !== '-' ? 'NIP. ' + currentUser.nip : currentUser ? currentUser.role : '')}</div>
        </div>
      </div>
    `;

    window.print();
  }

  /**
   * Direct PDF file download using jsPDF + AutoTable (fallback ke printOfficialReport jika offline)
   */
  function downloadDirectPDF(dataset, settings, currentUser) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      printOfficialReport(dataset, settings, currentUser);
      return;
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageW = doc.internal.pageSize.getWidth();

    // Kop Surat
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(String(settings.pemerintah_daerah || 'PEMERINTAH KABUPATEN BANDUNG'), pageW / 2, 13, { align: 'center' });
    doc.setFontSize(15);
    doc.text(String(settings.nama_instansi || 'KECAMATAN CIKANCUNG'), pageW / 2, 19, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${settings.alamat_instansi || ''} | ${settings.telepon_instansi || ''}`, pageW / 2, 24, { align: 'center' });
    doc.setLineWidth(0.7);
    doc.line(14, 27, pageW - 14, 27);
    doc.setLineWidth(0.2);
    doc.line(14, 28.2, pageW - 14, 28.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text(dataset.title, pageW / 2, 35, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`${dataset.range.label}  |  Dicetak: ${formatDateIndo(window.SIPIKET_CONFIG.todayStr())}`, pageW / 2, 40, { align: 'center' });

    let y = 46;

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'piket') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`I. BUKU PIKET — CATATAN KEJADIAN (${dataset.piket.length} data)`, 14, y);
      doc.autoTable({
        startY: y + 2,
        head: [['No', 'Tanggal/Jam', 'Shift', 'Kategori / Prioritas', 'Lokasi', 'Uraian Kejadian & Tindak Lanjut', 'Petugas', 'Status']],
        body: dataset.piket.length
          ? dataset.piket.map((p, i) => [
              i + 1,
              `${p.tanggal} ${p.waktu}`,
              p.shift,
              `${p.kategori} (${p.prioritas})`,
              p.lokasi,
              `${p.uraian_kejadian}${p.tindak_lanjut ? '\nTL: ' + p.tindak_lanjut : ''}`,
              p.petugas_nama,
              p.status
            ])
          : [['-', 'Tidak ada data kejadian pada periode ini', '', '', '', '', '', '']],
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [15, 81, 86], textColor: 255 }
      });
      y = doc.lastAutoTable.finalY + 8;
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'tamu') {
      if (y > 165) { doc.addPage(); y = 18; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`II. BUKU TAMU INSTANSI (${dataset.tamu.length} kunjungan)`, 14, y);
      doc.autoTable({
        startY: y + 2,
        head: [['No', 'Tanggal', 'Masuk - Keluar', 'Nama Tamu', 'Instansi / Asal', 'Tujuan Bidang', 'Keperluan', 'Status']],
        body: dataset.tamu.length
          ? dataset.tamu.map((t, i) => [
              i + 1,
              t.tanggal,
              `${t.jam_masuk} - ${t.jam_keluar || '-'}`,
              `${t.nama_tamu} (${t.jumlah_orang || 1} org)`,
              t.instansi_asal,
              `${t.tujuan_bidang} (${t.bertemu_dengan})`,
              t.keperluan,
              t.status
            ])
          : [['-', 'Tidak ada data tamu pada periode ini', '', '', '', '', '', '']],
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [15, 81, 86], textColor: 255 }
      });
      y = doc.lastAutoTable.finalY + 8;
    }

    if (dataset.moduleType === 'gabungan' || dataset.moduleType === 'jadwal') {
      if (y > 165) { doc.addPage(); y = 18; }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(`III. JADWAL PIKET PETUGAS (${dataset.jadwal.length} penugasan)`, 14, y);
      doc.autoTable({
        startY: y + 2,
        head: [['No', 'Tanggal', 'Hari', 'Shift', 'Regu', 'Petugas Piket', 'Jabatan / Unit', 'Penanggung Jawab', 'Status']],
        body: dataset.jadwal.length
          ? dataset.jadwal.map((j, i) => [
              i + 1,
              j.tanggal,
              j.hari || window.SIPIKET_CONFIG.getDayNameId(j.tanggal),
              j.shift,
              j.regu_kelompok,
              j.petugas_nama,
              j.jabatan_unit,
              j.penanggung_jawab,
              j.status_tugas
            ])
          : [['-', 'Tidak ada data jadwal pada periode ini', '', '', '', '', '', '', '']],
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [15, 81, 86], textColor: 255 }
      });
      y = doc.lastAutoTable.finalY + 10;
    }

    // Tanda tangan
    if (y > 165) { doc.addPage(); y = 24; }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('Mengetahui,', 45, y, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text(String(settings.jabatan_pimpinan || 'CAMAT CIKANCUNG'), 45, y + 5, { align: 'center' });
    doc.text(String(settings.nama_pimpinan || 'Camat Cikancung'), 45, y + 24, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.text(`Cikancung, ${formatDateIndo(window.SIPIKET_CONFIG.todayStr())}`, pageW - 55, y, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.text('Petugas Pencatat', pageW - 55, y + 5, { align: 'center' });
    doc.text(String(currentUser ? currentUser.nama_lengkap : '-'), pageW - 55, y + 24, { align: 'center' });

    doc.save(`SIPIKET_${dataset.moduleType}_${dataset.range.slug}.pdf`);
  }

  /**
   * Ekspor CSV UTF-8 BOM (langsung terbuka rapi di Microsoft Excel & Google Sheets)
   */
  function downloadCSV(filename, headers, rows) {
    const escapeCell = (v) => {
      const s = String(v == null ? '' : v).replace(/\r?\n/g, ' ');
      if (/[",;\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
      return s;
    };
    const lines = [headers.map(escapeCell).join(',')];
    rows.forEach((r) => lines.push(r.map(escapeCell).join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportDatasetCSV(dataset) {
    const slug = dataset.range.slug;
    if (dataset.moduleType === 'piket') {
      downloadCSV(
        `SIPIKET_Buku_Piket_${slug}.csv`,
        ['ID', 'Tanggal', 'Waktu', 'Kelompok/Shift', 'Area Kejadian', 'Petugas', 'Unit Bidang', 'Kategori', 'Prioritas', 'Lokasi', 'GPS Lat', 'GPS Lng', 'Uraian Kejadian', 'Tindak Lanjut', 'Status', 'Verifikasi Oleh', 'Catatan PJ'],
        dataset.piket.map((p) => [p.id, p.tanggal, p.waktu, p.shift, p.area_kejadian || 'Di Dalam Kantor', p.petugas_nama, p.unit_bidang, p.kategori, p.prioritas, p.lokasi, p.gps_lat || '', p.gps_lng || '', p.uraian_kejadian, p.tindak_lanjut, p.status, p.verifikasi_oleh, p.catatan_pj])
      );
    } else if (dataset.moduleType === 'absen') {
      downloadCSV(
        `SIPIKET_Daftar_Hadir_${slug}.csv`,
        ['ID', 'Tanggal', 'Jam Masuk', 'Jam Pulang', 'Kelompok', 'Nama Petugas', 'Jabatan', 'GPS Lat', 'GPS Lng', 'Jarak Kantor (m)', 'Status', 'Catatan'],
        (dataset.absen || []).map((a) => [a.id, a.tanggal, a.waktu_masuk, a.waktu_pulang, a.kelompok, a.nama_petugas, a.jabatan, a.lat, a.lng, a.jarak_meter, a.status, a.catatan])
      );
    } else if (dataset.moduleType === 'tamu') {
      downloadCSV(
        `SIPIKET_Buku_Tamu_${slug}.csv`,
        ['ID', 'Tanggal', 'Jam Masuk', 'Jam Keluar', 'Nama Tamu', 'Instansi/Asal', 'No HP', 'Identitas', 'Tujuan Bidang', 'Bertemu Dengan', 'Keperluan', 'Jumlah Orang', 'Status', 'Catatan', 'Dicatat Oleh'],
        dataset.tamu.map((t) => [t.id, t.tanggal, t.jam_masuk, t.jam_keluar, t.nama_tamu, t.instansi_asal, t.no_hp, t.nik_identitas, t.tujuan_bidang, t.bertemu_dengan, t.keperluan, t.jumlah_orang, t.status, t.catatan, t.dicatat_oleh])
      );
    } else if (dataset.moduleType === 'jadwal') {
      downloadCSV(
        `SIPIKET_Jadwal_Piket_${slug}.csv`,
        ['ID', 'Tanggal', 'Hari', 'Shift', 'Regu/Kelompok', 'Petugas Piket', 'Jabatan/Unit', 'Penanggung Jawab', 'Status Tugas', 'Keterangan'],
        dataset.jadwal.map((j) => [j.id, j.tanggal, j.hari || window.SIPIKET_CONFIG.getDayNameId(j.tanggal), j.shift, j.regu_kelompok, j.petugas_nama, j.jabatan_unit, j.penanggung_jawab, j.status_tugas, j.keterangan])
      );
    } else {
      // Rekap Gabungan dalam 1 CSV terstruktur
      const combined = [];
      dataset.piket.forEach((p) => combined.push(['BUKU PIKET', p.tanggal, p.waktu, p.shift, p.petugas_nama, p.kategori, `${p.lokasi} — ${p.uraian_kejadian}`, p.tindak_lanjut, p.status]));
      dataset.tamu.forEach((t) => combined.push(['BUKU TAMU', t.tanggal, t.jam_masuk, t.tujuan_bidang, t.nama_tamu, t.instansi_asal, t.keperluan, t.catatan, t.status]));
      dataset.jadwal.forEach((j) => combined.push(['JADWAL PIKET', j.tanggal, '-', j.shift, j.petugas_nama, j.regu_kelompok, j.jabatan_unit, `PJ: ${j.penanggung_jawab}`, j.status_tugas]));
      downloadCSV(
        `SIPIKET_Rekap_Gabungan_${slug}.csv`,
        ['Modul', 'Tanggal', 'Waktu', 'Shift/Bidang', 'Nama Petugas/Tamu', 'Kategori/Instansi/Regu', 'Uraian/Keperluan', 'Tindak Lanjut/Keterangan', 'Status'],
        combined
      );
    }
  }

  /**
   * Membangun HTML tabel matriks hijau resmi (NO | NAMA | JABATAN | 1..31 | KET)
   * dipakai baik di layar Jadwal Piket maupun saat Cetak PDF resmi!
   */
  function buildScheduleMatrixHTML(monthStr, jadwalItems, options = {}) {
    const CFG = window.SIPIKET_CONFIG;
    const isPrint = Boolean(options.isPrint);
    const searchQ = String(options.search || '').toLowerCase();
    const onlyMineName = String(options.onlyMineName || '').toLowerCase();
    const today = CFG.todayStr();

    const [y, m] = String(monthStr || today.slice(0, 7)).split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const monthPrefix = `${y}-${String(m).padStart(2, '0')}`;

    // Indeks entri jadwal yang tersimpan di database untuk bulan ini:
    // map[nama_upper] -> Set of day numbers + keterangan
    const monthEntries = (jadwalItems || []).filter((j) => String(j.tanggal || '').slice(0, 7) === monthPrefix);
    const hasSavedMonthData = monthEntries.length > 0;
    const dutyByName = {};
    const ketByName = {};

    monthEntries.forEach((j) => {
      const key = String(j.petugas_nama || '').trim().toUpperCase();
      const dayNum = Number(String(j.tanggal || '').slice(8, 10));
      if (!key || !dayNum) return;
      if (!dutyByName[key]) dutyByName[key] = new Set();
      dutyByName[key].add(dayNum);
      if (j.keterangan && !ketByName[key]) ketByName[key] = j.keterangan;
    });

    // Header tanggal 1..daysInMonth
    const dayHeaders = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthPrefix}-${String(d).padStart(2, '0')}`;
      const isToday = !isPrint && dateStr === today;
      dayHeaders.push(`<th class="${isToday ? 'today-col' : ''}" title="${dateStr}">${d}</th>`);
    }

    const bodyRows = [];
    CFG.OFFICIAL_GROUPS.forEach((grp) => {
      const members = grp.members.filter((mem) => {
        if (onlyMineName && !mem.nama.toLowerCase().includes(onlyMineName)) return false;
        if (searchQ) {
          const hay = `${grp.label} ${mem.nama} ${mem.jabatan} ${grp.pj}`.toLowerCase();
          if (!hay.includes(searchQ)) return false;
        }
        return true;
      });
      if (!members.length) return;

      members.forEach((mem, idx) => {
        const key = mem.nama.toUpperCase();
        const isFirst = idx === 0;
        const isLast = idx === members.length - 1;
        const isPJ = mem.role === 'Penanggung Jawab';
        const rowClass = `${isPJ ? 'is-pj-row' : ''} ${isLast ? 'group-end' : ''}`.trim();

        const cells = [];
        for (let d = 1; d <= daysInMonth; d++) {
          const dateStr = `${monthPrefix}-${String(d).padStart(2, '0')}`;
          const isToday = !isPrint && dateStr === today;
          let isDuty = false;
          if (hasSavedMonthData) {
            isDuty = Boolean(dutyByName[key] && dutyByName[key].has(d));
          } else {
            // Fallback otomatis memakai rotasi siklus 6 hari resmi jika bulan belum di-generate ke Sheet
            isDuty = CFG.getKelompokForDate(dateStr) === grp.kelompok;
          }
          cells.push(`<td class="col-day ${isDuty ? 'duty-green' : ''} ${isToday ? 'today-col' : ''}" title="${escHtml(mem.nama)} • ${dateStr}${isDuty ? ' (PIKET)' : ''}"></td>`);
        }

        const ket = ketByName[key] || '';
        bodyRows.push(`
          <tr class="${rowClass}">
            ${isFirst ? `<td class="col-no" rowspan="${members.length}">${grp.kelompok}</td>` : ''}
            <td class="col-nama">${escHtml(mem.nama)}</td>
            <td class="col-jab">${escHtml(mem.jabatan)}</td>
            ${cells.join('')}
            <td class="col-ket">${escHtml(ket)}</td>
          </tr>
        `);
      });
    });

    const thead = `
      <thead>
        <tr>
          <th>NO</th>
          <th>NAMA</th>
          <th>JABATAN</th>
          ${dayHeaders.join('')}
          <th>KET</th>
        </tr>
      </thead>
    `;
    const tbody = `<tbody>${bodyRows.length ? bodyRows.join('') : `<tr><td colspan="${daysInMonth + 4}" class="empty-state">Tidak ada pegawai yang cocok dengan filter.</td></tr>`}</tbody>`;
    return thead + tbody;
  }

  /**
   * Membangun 1 halaman cetak Matriks Jadwal Piket Resmi untuk 1 bulan
   */
  function buildOfficialMatrixPageHTML(monthStr, jadwalItems, settings) {
    const monthLabel = formatMonthIndo(monthStr).toUpperCase();
    const [y, m] = String(monthStr).split('-').map(Number);
    // Tanggal penandatanganan: akhir bulan sebelumnya (persis seperti "Cikancung, 31 Desember 2026" untuk Januari 2027)
    const prevLastDate = new Date(y, m - 1, 0);
    const signDateStr = `${prevLastDate.getFullYear()}-${String(prevLastDate.getMonth() + 1).padStart(2, '0')}-${String(prevLastDate.getDate()).padStart(2, '0')}`;
    const signDateFormatted = formatDateIndo(signDateStr);
    const tableInner = buildScheduleMatrixHTML(monthStr, jadwalItems, { isPrint: true });

    return `
      <div class="print-page-sheet">
        <div style="text-align:center; margin-bottom:8px;">
          <div style="font-size:12pt; font-weight:800; letter-spacing:0.03em;">JADWAL PIKET KARYAWAN KANTOR ${escHtml(settings.nama_instansi || 'KECAMATAN CIKANCUNG')}</div>
          <div style="font-size:10.5pt; font-weight:700;">BULAN ${escHtml(monthLabel)}</div>
        </div>

        <table class="print-matrix-table">
          ${tableInner}
        </table>

        <div class="ttd-grid" style="grid-template-columns: 1.35fr 1fr 1fr; margin-top:12px; text-align:left; font-size:8.5pt;">
          <div>
            <strong>CATATAN:</strong>
            <ol style="margin:4px 0 0; padding-left:16px;">
              <li>Jadwal piket mengikuti pembagian 6 kelompok dan tanggal yang diberi warna hijau (siklus rotasi 6 hari berlanjut).</li>
              <li>Baris pertama tiap kelompok (Kasi/Kasubag) merupakan Penanggung Jawab piket harian.</li>
              <li>Kolom KET disediakan untuk keterangan tambahan.</li>
            </ol>
          </div>
          <div style="text-align:center;">
            <div>Mengetahui:</div>
            <div><strong>${escHtml(settings.jabatan_pimpinan || 'CAMAT CIKANCUNG')}</strong></div>
            <div class="ttd-space"></div>
            <div class="ttd-name">${escHtml(settings.nama_pimpinan || 'AL AZHAR')}</div>
            <div>${escHtml(settings.nip_pimpinan || 'NIP. 19710526 200701 1 006')}</div>
          </div>
          <div style="text-align:center;">
            <div>Cikancung, ${escHtml(signDateFormatted)}</div>
            <div><strong>${escHtml(settings.jabatan_kaunit || 'KAUNIT POL PP CIKANCUNG')}</strong></div>
            <div class="ttd-space"></div>
            <div class="ttd-name">${escHtml(settings.nama_kaunit || 'TATANG SUARSA, S.PD')}</div>
            <div>${escHtml(settings.nip_kaunit || 'NIP. 19711127 199403 1 004')}</div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Cetak Matriks Jadwal Piket Resmi (1 Bulan)
   */
  function printOfficialScheduleMatrix(monthStr, jadwalItems, settings) {
    const printEl = document.getElementById('print-area');
    printEl.innerHTML = buildOfficialMatrixPageHTML(monthStr, jadwalItems, settings);
    window.print();
  }

  /**
   * Cetak Matriks Jadwal Piket 1 Tahun Penuh (12 Halaman Landscape: Januari - Desember)
   */
  function printFullYearScheduleMatrix(year, jadwalItems, settings) {
    const printEl = document.getElementById('print-area');
    const yr = Number(year) || 2027;
    const pages = [];
    for (let m = 1; m <= 12; m++) {
      const monthStr = `${yr}-${String(m).padStart(2, '0')}`;
      pages.push(buildOfficialMatrixPageHTML(monthStr, jadwalItems, settings));
    }
    printEl.innerHTML = pages.join('');
    window.print();
  }

  return {
    escHtml,
    formatDateIndo,
    formatMonthIndo,
    buildReportDataset,
    renderPreviewHTML,
    buildScheduleMatrixHTML,
    printOfficialScheduleMatrix,
    printFullYearScheduleMatrix,
    printOfficialReport,
    downloadDirectPDF,
    downloadCSV,
    exportDatasetCSV
  };
})();
