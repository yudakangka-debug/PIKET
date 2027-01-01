/**
 * SIPIKET — High-Accuracy Face Recognition & Liveness Engine
 * Menggunakan @vladmandic/face-api:
 * - SSD MobileNetV1 (Deteksi wajah presisi tinggi)
 * - FaceLandmark68Net (68 titik landmark + Eye Aspect Ratio Liveness anti-foto)
 * - FaceRecognitionNet (ResNet-34 128-Dimensi face embedding)
 */
window.SIPIKET_FACE = (() => {
  const CFG = window.SIPIKET_CONFIG;
  let modelsLoaded = false;
  let loadingPromise = null;
  let activeStream = null;
  let activeLoopTimer = null;

  function dist2D(p1, p2) {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.hypot(dx, dy);
  }

  /**
   * Menghitung Eye Aspect Ratio (EAR) untuk mendeteksi kedipan mata (Liveness).
   */
  function computeEAR(eyePoints) {
    if (!eyePoints || eyePoints.length < 6) return 0.3;
    const v1 = dist2D(eyePoints[1], eyePoints[5]);
    const v2 = dist2D(eyePoints[2], eyePoints[4]);
    const h = dist2D(eyePoints[0], eyePoints[3]);
    if (h < 1e-4) return 0.3;
    return (v1 + v2) / (2.0 * h);
  }

  function getAvgEAR(landmarks) {
    const leftEye = landmarks.getLeftEye();
    const rightEye = landmarks.getRightEye();
    return (computeEAR(leftEye) + computeEAR(rightEye)) / 2;
  }

  /**
   * Memuat bobot model AI (sekali per sesi browser).
   */
  async function ensureModelsLoaded(onProgress) {
    if (modelsLoaded) return true;
    if (loadingPromise) return loadingPromise;

    loadingPromise = (async () => {
      if (typeof faceapi === 'undefined') {
        throw new Error('Library Face Recognition belum termuat. Pastikan koneksi internet aktif untuk memuat model AI.');
      }

      let lastErr = null;
      for (const baseUrl of CFG.FACE_MODEL_URLS) {
        try {
          if (onProgress) onProgress('Memuat model deteksi wajah (SSD MobileNetV1)...');
          await faceapi.nets.ssdMobilenetv1.loadFromUri(baseUrl);
          if (onProgress) onProgress('Memuat model 68 titik landmark wajah...');
          await faceapi.nets.faceLandmark68Net.loadFromUri(baseUrl);
          if (onProgress) onProgress('Memuat model ResNet-34 128-D...');
          await faceapi.nets.faceRecognitionNet.loadFromUri(baseUrl);
          modelsLoaded = true;
          return true;
        } catch (err) {
          lastErr = err;
        }
      }
      loadingPromise = null;
      throw new Error(`Gagal memuat model AI wajah: ${lastErr ? lastErr.message : 'Cek koneksi internet'}`);
    })();

    return loadingPromise;
  }

  /**
   * Membuka kamera depan secara kompatibel untuk HP Android/iOS, WebView APK & Desktop.
   * Menggunakan fallback constraint bertahap agar tidak gagal OverconstrainedError di HP.
   */
  async function startCamera(videoEl) {
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Browser tidak mendukung akses kamera atau halaman tidak dibuka lewat HTTPS.');
    }

    // Pastikan atribut wajib mobile/iOS/Android WebView aktif sebelum attach stream
    videoEl.setAttribute('playsinline', 'true');
    videoEl.setAttribute('webkit-playsinline', 'true');
    videoEl.setAttribute('autoplay', 'true');
    videoEl.setAttribute('muted', 'true');
    videoEl.muted = true;
    videoEl.playsInline = true;

    const attempts = [
      { video: { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 } }, audio: false },
      { video: { facingMode: 'user' }, audio: false },
      { video: true, audio: false }
    ];

    let stream = null;
    let lastErr = null;
    for (const constraints of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        if (stream) break;
      } catch (err) {
        lastErr = err;
        // Jika izin kamera ditolak oleh pengguna/HP, langsung hentikan & beri pesan jelas
        if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
          throw new Error('Izin kamera ditolak. Buka Pengaturan HP → Aplikasi → SIPIKET Cikancung (atau Chrome) → Izin → Kamera → Izinkan.');
        }
      }
    }

    // Fallback terakhir: pilih perangkat video pertama dari enumerateDevices
    if (!stream && navigator.mediaDevices.enumerateDevices) {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const cams = devices.filter((d) => d.kind === 'videoinput');
        const front = cams.find((c) => /front|user|selfie|depan/i.test(c.label)) || cams[0];
        if (front && front.deviceId) {
          stream = await navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: front.deviceId } }, audio: false });
        }
      } catch (err) {
        lastErr = err;
      }
    }

    if (!stream) {
      throw new Error(`Kamera tidak dapat dibuka di perangkat ini (${lastErr ? lastErr.name || lastErr.message : 'Periksa izin kamera HP'}).`);
    }

    activeStream = stream;
    videoEl.srcObject = stream;

    await new Promise((resolve) => {
      if (videoEl.readyState >= 1) return resolve();
      const onMeta = () => {
        videoEl.removeEventListener('loadedmetadata', onMeta);
        resolve();
      };
      videoEl.addEventListener('loadedmetadata', onMeta);
      setTimeout(resolve, 1500);
    });

    try {
      await videoEl.play();
    } catch {
      // Beberapa WebView otomatis memulai playback tanpa promise resolve
    }
    return stream;
  }

  function stopCamera() {
    if (activeLoopTimer) {
      clearTimeout(activeLoopTimer);
      activeLoopTimer = null;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
  }

  /**
   * Deteksi satu frame lengkap: bounding box + 68 landmarks + 128D descriptor.
   */
  async function detectSingleFace(videoEl) {
    if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return null;
    const options = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.65 });
    const detections = await faceapi
      .detectAllFaces(videoEl, options)
      .withFaceLandmarks()
      .withFaceDescriptors();

    if (!detections || detections.length === 0) return { status: 'NO_FACE' };
    if (detections.length > 1) return { status: 'MULTI_FACE', count: detections.length };

    const det = detections[0];
    const box = det.detection.box;
    const score = det.detection.score;
    const widthRatio = box.width / videoEl.videoWidth;

    return {
      status: 'OK',
      detection: det,
      score,
      widthRatio,
      ear: getAvgEAR(det.landmarks),
      descriptor: Array.from(det.descriptor)
    };
  }

  /**
   * Gambar overlay landmark & kotak deteksi pada canvas.
   */
  function drawOverlay(videoEl, canvasEl, detResult, color = '#10b981') {
    if (!canvasEl || !videoEl || !videoEl.videoWidth) return;
    if (canvasEl.width !== videoEl.videoWidth || canvasEl.height !== videoEl.videoHeight) {
      canvasEl.width = videoEl.videoWidth;
      canvasEl.height = videoEl.videoHeight;
    }
    const ctx = canvasEl.getContext('2d');
    ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);

    if (!detResult || detResult.status !== 'OK') return;
    const { box } = detResult.detection.detection;
    const pts = detResult.detection.landmarks.positions;

    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(box.x, box.y, box.width, box.height);

    ctx.fillStyle = '#f6c453';
    for (let i = 0; i < pts.length; i++) {
      ctx.beginPath();
      ctx.arc(pts[i].x, pts[i].y, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /**
   * Rata-rata beberapa descriptor 128-D (menstabilkan noise pencahayaan kamera).
   */
  function averageDescriptors(list) {
    if (!list.length) return [];
    const out = new Array(128).fill(0);
    for (const vec of list) {
      for (let i = 0; i < 128; i++) out[i] += vec[i];
    }
    return out.map((v) => Math.round((v / list.length) * 100000) / 100000);
  }

  /**
   * Menjalankan loop pemindaian untuk LOGIN WAJAH otomatis dengan Liveness Blink Check.
   */
  async function startLoginScan({
    videoEl,
    canvasEl,
    requireLiveness = true,
    onStatus,
    onModelBadge,
    onLivenessBadge,
    onOvalState,
    onVerifyDescriptor
  }) {
    let running = true;
    let baselineEAR = 0;
    let blinkDipSeen = false;
    let livenessPassed = !requireLiveness;
    let noseHistory = [];
    let collectedDescriptors = [];
    let verifying = false;

    try {
      if (onModelBadge) onModelBadge('Memuat AI Wajah...');
      await ensureModelsLoaded((msg) => onStatus && onStatus(msg));
      if (onModelBadge) onModelBadge('AI Siap (ResNet-34)');
      if (onStatus) onStatus('Membuka kamera perangkat...');
      await startCamera(videoEl);
      if (onLivenessBadge) onLivenessBadge(livenessPassed ? 'Liveness: Bypass' : 'Liveness: Kedipkan mata 1x');
    } catch (err) {
      stopCamera();
      throw err;
    }

    const tick = async () => {
      if (!running || !activeStream) return;
      if (verifying) {
        activeLoopTimer = setTimeout(tick, 250);
        return;
      }

      try {
        const res = await detectSingleFace(videoEl);
        if (!res || res.status === 'NO_FACE') {
          drawOverlay(videoEl, canvasEl, null);
          if (onOvalState) onOvalState('');
          if (onStatus) onStatus('Posisikan wajah Anda di dalam bingkai oval...');
          collectedDescriptors = [];
        } else if (res.status === 'MULTI_FACE') {
          drawOverlay(videoEl, canvasEl, null);
          if (onOvalState) onOvalState('warn');
          if (onStatus) onStatus(`Terdeteksi ${res.count} wajah. Pastikan hanya 1 orang di depan kamera.`);
          collectedDescriptors = [];
        } else if (res.widthRatio < 0.12) {
          drawOverlay(videoEl, canvasEl, res, '#f59e0b');
          if (onOvalState) onOvalState('warn');
          if (onStatus) onStatus('Wajah terlalu jauh. Mohon dekatkan sedikit ke kamera.');
        } else if (res.score < 0.60) {
          drawOverlay(videoEl, canvasEl, res, '#f59e0b');
          if (onOvalState) onOvalState('warn');
          if (onStatus) onStatus('Pencahayaan kurang jelas. Hadapkan wajah lurus ke kamera.');
        } else {
          // Deteksi wajah berkualitas baik
          if (!livenessPassed) {
            // Cek Liveness melalui Eye Aspect Ratio (kedipan mata) atau gerak kepala halus
            const ear = res.ear;
            if (baselineEAR === 0) {
              baselineEAR = ear;
            } else if (ear > baselineEAR) {
              baselineEAR = baselineEAR * 0.7 + ear * 0.3;
            }

            // Cek kedipan: EAR turun >= 16% dari baseline atau < 0.23
            if (ear < Math.min(0.24, baselineEAR * 0.84)) {
              blinkDipSeen = true;
            } else if (blinkDipSeen && ear >= baselineEAR * 0.90) {
              livenessPassed = true;
            }

            // Alternatif Liveness: gerak hidung alami antar frame (>= 14px) agar pengguna berkacamata & HP tetap lancar
            const nose = res.detection.landmarks.getNose()[3];
            noseHistory.push({ x: nose.x, y: nose.y });
            if (noseHistory.length > 8) noseHistory.shift();
            if (!livenessPassed && noseHistory.length >= 3) {
              const xs = noseHistory.map((p) => p.x);
              const spread = Math.max(...xs) - Math.min(...xs);
              if (spread >= 14) {
                livenessPassed = true;
              }
            }

            drawOverlay(videoEl, canvasEl, res, livenessPassed ? '#10b981' : '#f59e0b');
            if (onOvalState) onOvalState(livenessPassed ? 'ok' : 'warn');
            if (livenessPassed) {
              if (onLivenessBadge) onLivenessBadge('Liveness: Terverifikasi ✓');
              if (onStatus) onStatus('Liveness lolos! Memindai vektor 128-D wajah...');
            } else {
              if (onLivenessBadge) onLivenessBadge('Liveness: Kedipkan mata / gerak ringan');
              if (onStatus) onStatus('Wajah terdeteksi! Kedipkan mata 1x (atau anggukkan kepala sedikit) untuk verifikasi.');
            }
          } else {
            drawOverlay(videoEl, canvasEl, res, '#10b981');
            if (onOvalState) onOvalState('ok');
            collectedDescriptors.push(res.descriptor);
            if (onStatus) onStatus(`Mengambil sampel biometrik (${collectedDescriptors.length}/2)...`);

            if (collectedDescriptors.length >= 2) {
              verifying = true;
              const avgVec = averageDescriptors(collectedDescriptors);
              collectedDescriptors = [];
              if (onStatus) onStatus('Mencocokkan wajah dengan database SIPIKET...');
              const matched = await onVerifyDescriptor(avgVec, livenessPassed);
              if (matched) {
                running = false;
                stopCamera();
                return;
              }
              // Jika tidak cocok, beri jeda 1.5 detik lalu izinkan coba lagi
              await new Promise((r) => setTimeout(r, 1500));
              verifying = false;
            }
          }
        }
      } catch (err) {
        if (onStatus) onStatus(`Kesalahan pemindaian: ${err.message}`);
      }

      if (running && activeStream) {
        activeLoopTimer = setTimeout(tick, 220);
      }
    };

    tick();

    return {
      stop() {
        running = false;
        stopCamera();
      }
    };
  }

  /**
   * Menjalankan kamera pratinjau live untuk Enrollment (Registrasi 3 Pose Wajah).
   */
  async function startEnrollPreview({ videoEl, canvasEl, onFrameState, onModelBadge }) {
    let running = true;
    let latestValid = null;

    if (onModelBadge) onModelBadge('Memuat AI Wajah...');
    await ensureModelsLoaded();
    if (onModelBadge) onModelBadge('AI Siap (ResNet-34)');
    await startCamera(videoEl);

    const tick = async () => {
      if (!running || !activeStream) return;
      try {
        const res = await detectSingleFace(videoEl);
        if (res && res.status === 'OK' && res.score >= 0.62 && res.widthRatio >= 0.12) {
          latestValid = res;
          drawOverlay(videoEl, canvasEl, res, '#10b981');
          if (onFrameState) onFrameState({ ready: true, score: res.score, message: 'Wajah jelas & siap diambil!' });
        } else {
          latestValid = null;
          drawOverlay(videoEl, canvasEl, res && res.status === 'OK' ? res : null, '#f59e0b');
          let msg = 'Posisikan wajah di tengah bingkai oval...';
          if (res && res.status === 'MULTI_FACE') msg = 'Terdeteksi lebih dari 1 wajah. Pastikan hanya 1 orang.';
          else if (res && res.status === 'OK' && res.widthRatio < 0.12) msg = 'Dekatkan wajah sedikit ke kamera.';
          else if (res && res.status === 'OK') msg = 'Cahaya kurang jelas, hadapkan wajah lebih stabil.';
          if (onFrameState) onFrameState({ ready: false, score: res && res.score ? res.score : 0, message: msg });
        }
      } catch (err) {
        if (onFrameState) onFrameState({ ready: false, score: 0, message: err.message });
      }
      if (running && activeStream) {
        activeLoopTimer = setTimeout(tick, 240);
      }
    };

    tick();

    return {
      captureCurrentDescriptor() {
        if (!latestValid || !latestValid.descriptor) return null;
        return latestValid.descriptor.map((v) => Math.round(v * 100000) / 100000);
      },
      stop() {
        running = false;
        stopCamera();
      }
    };
  }

  return {
    ensureModelsLoaded,
    startCamera,
    startLoginScan,
    startEnrollPreview,
    stopCamera
  };
})();
