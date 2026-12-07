import React, { useState, useRef, useEffect } from 'react';
import { 
  LuCamera, 
  LuSquare, 
  LuClock, 
  LuScanLine, 
  LuQrCode,
  LuShieldCheck,
  LuCheck,
  LuTriangleAlert,
  LuUserCheck,
  LuLogOut,
  LuMapPin,
  LuRadio,
  LuSparkles,
  LuRefreshCw,
  LuNavigation,
  LuSlidersHorizontal,
  LuUpload
} from 'react-icons/lu';
import { Html5Qrcode } from 'html5-qrcode';
import api from '../services/api';
import { StatusBadge } from '../components/common/StatusBadge';
import PersonalQRModal from '../components/common/PersonalQRModal';
import { useAuth } from '../context/AuthContext';

// Công thức hình cầu Haversine tính khoảng cách đường chim bay (mét) giữa 2 tọa độ GPS
const computeHaversineMeters = (lat1, lon1, lat2, lon2) => {
  if ([lat1, lon1, lat2, lon2].some(v => typeof v !== 'number' || Number.isNaN(v))) return null;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

const EMOTION_PROFILES = {
  happy: {
    emoji: '😀',
    label: 'Vui vẻ & Tích cực',
    color: '#10b981',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(16, 185, 129, 0.28)',
    advice: 'Năng lượng rất tích cực! Chúc bạn một ca làm việc hiệu quả và tràn đầy hứng khởi.'
  },
  neutral: {
    emoji: '😐',
    label: 'Bình tĩnh & Tập trung',
    color: '#3b82f6',
    bg: 'rgba(59, 130, 246, 0.12)',
    border: 'rgba(59, 130, 246, 0.28)',
    advice: 'Trạng thái tâm lý ổn định, sẵn sàng tập trung cao độ cho công việc hôm nay.'
  },
  surprise: {
    emoji: '😲',
    label: 'Hứng khởi & Bất ngờ',
    color: '#f59e0b',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(245, 158, 11, 0.28)',
    advice: 'Tinh thần giàu năng lượng và cởi mở với những nhiệm vụ mới trong ngày.'
  },
  sad: {
    emoji: '😢',
    label: 'Hơi mệt mỏi / Trầm lắng',
    color: '#8b5cf6',
    bg: 'rgba(139, 92, 246, 0.12)',
    border: 'rgba(139, 92, 246, 0.28)',
    advice: 'AI ghi nhận bạn có chút mệt mỏi. Đừng quên uống nước và nghỉ giải lao ngắn giữa giờ nhé!'
  },
  angry: {
    emoji: '😠',
    label: 'Căng thẳng / Áp lực',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.28)',
    advice: 'Phát hiện dấu hiệu căng thẳng. Hãy hít thở sâu và thư giãn vài phút trước khi bắt đầu.'
  },
  fear: {
    emoji: '😨',
    label: 'Lo âu / Căng thẳng',
    color: '#ef4444',
    bg: 'rgba(239, 68, 68, 0.12)',
    border: 'rgba(239, 68, 68, 0.28)',
    advice: 'Hệ thống nhận thấy bạn đang có áp lực. Hãy chia nhỏ công việc và giữ tâm thế thoải mái nhé.'
  },
  disgust: {
    emoji: '🤢',
    label: 'Không thoải mái / Mệt',
    color: '#64748b',
    bg: 'rgba(100, 116, 139, 0.14)',
    border: 'rgba(100, 116, 139, 0.28)',
    advice: 'Hãy chú ý sức khỏe thể chất và điều chỉnh tư thế ngồi làm việc thoải mái nhất.'
  }
};

// Helper function for face cropping (identical to registration pipeline in EmployeeDashboard.jsx)
const createFaceCropBase64 = (videoElement, detection, quality = 0.9) => {
  const box = detection?.detection?.box || detection?.box;
  if (!box || !videoElement?.videoWidth || !videoElement?.videoHeight) {
    return null;
  }

  const paddingX = box.width * 0.35;
  const paddingY = box.height * 0.45;
  const sourceX = Math.max(0, box.x - paddingX);
  const sourceY = Math.max(0, box.y - paddingY);
  const sourceWidth = Math.min(videoElement.videoWidth - sourceX, box.width + paddingX * 2);
  const sourceHeight = Math.min(videoElement.videoHeight - sourceY, box.height + paddingY * 2);

  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 320;

  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(videoElement, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);

  return canvas.toDataURL('image/jpeg', quality);
};

// Capture full uncropped camera frame (640x480) so Server MiniFASNet sees phone bezels, hands & screen reflections
const captureFullFrameBase64 = (videoElement, quality = 0.88) => {
  if (!videoElement?.videoWidth || !videoElement?.videoHeight) return null;
  const targetWidth = Math.min(640, videoElement.videoWidth);
  const scale = targetWidth / videoElement.videoWidth;
  const targetHeight = Math.round(videoElement.videoHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(videoElement, 0, 0, targetWidth, targetHeight);
  return canvas.toDataURL('image/jpeg', quality);
};

// Draw current video frame onto a compact reusable offscreen canvas (240x180) so face-api.js runs 5-7x faster without stuttering the live <video>
const drawToFastCanvas = (videoElement, targetCanvas) => {
  if (!videoElement?.videoWidth || !videoElement?.videoHeight) return null;
  const w = 240;
  const h = Math.max(120, Math.round((videoElement.videoHeight / videoElement.videoWidth) * w));
  if (targetCanvas.width !== w || targetCanvas.height !== h) {
    targetCanvas.width = w;
    targetCanvas.height = h;
  }
  const ctx = targetCanvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoElement, 0, 0, w, h);
  return targetCanvas;
};

// Map detection box from fast 240x180 canvas coordinates back to full video resolution for crisp 320x320 face crop
const scaleDetectionToVideo = (detection, fastCanvas, videoElement) => {
  const box = detection?.detection?.box || detection?.box;
  if (!box || !fastCanvas?.width || !fastCanvas?.height || !videoElement?.videoWidth) return detection;
  const sx = videoElement.videoWidth / fastCanvas.width;
  const sy = videoElement.videoHeight / fastCanvas.height;
  return {
    ...detection,
    box: {
      x: box.x * sx,
      y: box.y * sy,
      width: box.width * sx,
      height: box.height * sy,
    },
    detection: {
      ...detection.detection,
      box: {
        x: box.x * sx,
        y: box.y * sy,
        width: box.width * sx,
        height: box.height * sy,
      },
    },
  };
};

const AttendancePage = () => {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [cameraActive, setCameraActive] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });
  const [processing, setProcessing] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [attendanceType, setAttendanceType] = useState('check-in');
  const [mode, setMode] = useState('face'); // 'face' | 'qr'
  const [todaySummary, setTodaySummary] = useState(null);
  const [lastAiResult, setLastAiResult] = useState(null);

  // GPS & Geofencing state
  const [geofenceConfig, setGeofenceConfig] = useState({
    officeName: 'Trụ sở chính (TP. Hồ Chí Minh)',
    latitude: 10.836765,
    longitude: 106.702197,
    radiusMeters: 150,
    strictEnforcement: true,
  });
  const [remoteExemption, setRemoteExemption] = useState({ hasExemption: false });
  const [gpsState, setGpsState] = useState({
    loading: true,
    latitude: null,
    longitude: null,
    accuracy: null,
    distanceMeters: null,
    source: 'gps', // 'gps' | 'default_office' | 'simulated_out'
    error: null,
  });
  const [showGeoConfigPanel, setShowGeoConfigPanel] = useState(false);
  const [calibratingOffice, setCalibratingOffice] = useState(false);

  // Live QR Scanner & Personal QR Modal states
  const [qrScannerActive, setQrScannerActive] = useState(false);
  const [showMyQrModal, setShowMyQrModal] = useState(false);

  // Active Liveness UI state (live prompt & progress on camera viewport)
  const [livenessUI, setLivenessUI] = useState({
    active: false,
    prompt: '',
    phase: '', // 'baseline' | 'challenge' | 'return' | 'passed' | 'failed'
    progress: 0,
  });

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const fastCanvasRef = useRef(null);
  const faceApiRef = useRef(null);
  const livenessAbortRef = useRef(false);
  const qrScannerRef = useRef(null);
  const qrScanLockRef = useRef(false);
  const qrFileInputRef = useRef(null);
  const attendanceTypeRef = useRef(attendanceType);
  const gpsStateRef = useRef(gpsState);

  useEffect(() => {
    attendanceTypeRef.current = attendanceType;
  }, [attendanceType]);

  useEffect(() => {
    gpsStateRef.current = gpsState;
  }, [gpsState]);

  useEffect(() => {
    fetchTodayStatus();
    initGeofenceAndLocation();
    return () => {
      stopCamera();
      stopQrScanner();
    };
  }, []);

  const initGeofenceAndLocation = async () => {
    let loadedConfig = geofenceConfig;
    try {
      const res = await api.get('/attendance/geofence-config');
      if (res.data?.config) {
        loadedConfig = res.data.config;
        setGeofenceConfig(res.data.config);
      }
      if (res.data?.remoteExemption) {
        setRemoteExemption(res.data.remoteExemption);
      }
    } catch (err) {
      console.warn('Could not fetch geofence config, using default:', err);
    }
    requestCurrentGpsPosition(loadedConfig);
  };

  const requestCurrentGpsPosition = (cfg = geofenceConfig) => {
    setGpsState(prev => ({ ...prev, loading: true, error: null }));

    if (!navigator.geolocation) {
      setGpsState({
        loading: false,
        latitude: cfg.latitude,
        longitude: cfg.longitude,
        accuracy: 15,
        distanceMeters: 0,
        source: 'default_office',
        error: null,
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const acc = Math.round(pos.coords.accuracy || 20);
        const rawDist = computeHaversineMeters(lat, lng, cfg.latitude, cfg.longitude);
        const accuracyMargin = acc ? Math.min(acc, 3000) : 0;
        const dist =
          rawDist !== null && rawDist > cfg.radiusMeters && rawDist <= cfg.radiusMeters + accuracyMargin
            ? Math.max(0, rawDist - accuracyMargin)
            : rawDist;
        setGpsState({
          loading: false,
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          distanceMeters: dist,
          source: 'gps',
          error: null,
        });
      },
      (err) => {
        console.warn('Geolocation fallback to default office coordinates:', err.message);
        setGpsState({
          loading: false,
          latitude: cfg.latitude,
          longitude: cfg.longitude,
          accuracy: 15,
          distanceMeters: 0,
          source: 'default_office',
          error: null,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 7000,
        maximumAge: 15000,
      }
    );
  };

  // Đặt tâm văn phòng về đúng vị trí GPS hiện tại (phục vụ cấu hình thực tế hoặc demo)
  const handleSetCurrentAsOfficeCenter = async () => {
    if (typeof gpsState.latitude !== 'number' || typeof gpsState.longitude !== 'number') return;
    setCalibratingOffice(true);
    try {
      const res = await api.put('/attendance/geofence-config', {
        latitude: gpsState.latitude,
        longitude: gpsState.longitude,
        radiusMeters: geofenceConfig.radiusMeters || 150,
      });
      if (res.data?.config) {
        setGeofenceConfig(res.data.config);
        const newDist = computeHaversineMeters(
          gpsState.latitude,
          gpsState.longitude,
          res.data.config.latitude,
          res.data.config.longitude
        );
        setGpsState(prev => ({
          ...prev,
          distanceMeters: newDist,
          source: prev.source === 'simulated_out' ? 'gps' : prev.source,
        }));
        setStatus({
          type: 'success',
          message: `Đã đặt tọa độ hiện tại (${gpsState.latitude}, ${gpsState.longitude}) làm Tâm văn phòng chấm công (Bán kính ${res.data.config.radiusMeters}m).`,
        });
      }
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Không thể cập nhật tâm tọa độ văn phòng.',
      });
    } finally {
      setCalibratingOffice(false);
    }
  };

  // Mô phỏng đứng ngoài phạm vi văn phòng (~650m) để demo tính năng chặn gian lận vị trí GPS
  const handleSimulateOutOfRange = () => {
    const fakeLat = Number((geofenceConfig.latitude + 0.0058).toFixed(6));
    const fakeLng = Number((geofenceConfig.longitude + 0.0022).toFixed(6));
    const dist = computeHaversineMeters(fakeLat, fakeLng, geofenceConfig.latitude, geofenceConfig.longitude);
    setGpsState({
      loading: false,
      latitude: fakeLat,
      longitude: fakeLng,
      accuracy: 12,
      distanceMeters: dist,
      source: 'simulated_out',
      error: null,
    });
    setStatus({
      type: 'error',
      message: `Đang giả lập vị trí ngoài văn phòng (${dist}m > bán kính ${geofenceConfig.radiusMeters}m). Hãy thử nhấn Chấm công để kiểm chứng cơ chế chặn gian lận GPS!`,
    });
  };

  const fetchTodayStatus = async () => {
    try {
      const res = await api.get('/attendance/my', {
        params: { limit: 5 }
      });
      const records = res.data.records || [];
      const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
      const todayRec = records.find(r => r.date === todayStr);
      setTodaySummary(todayRec || null);
      if (todayRec?.checkIn && !todayRec?.checkOut) {
        setAttendanceType('check-out');
      }
    } catch (err) {
      console.error('Error fetching attendance:', err);
    }
  };

  const handleResetTodayDemo = async () => {
    try {
      const res = await api.delete('/attendance/today-reset');
      setTodaySummary(null);
      setLastAiResult(null);
      setAttendanceType('check-in');
      setStatus({
        type: 'success',
        message: res.data?.message || 'Đã làm mới lượt chấm công hôm nay! Bạn có thể Check-in lại.',
      });
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Không thể làm mới dữ liệu chấm công hôm nay.',
      });
    }
  };

  const loadFaceModels = async () => {
    try {
      if (faceApiRef.current && modelsLoaded) return faceApiRef.current;
      const t0 = performance.now();
      const faceapi = await import('face-api.js');
      const MODEL_URL = '/models';
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      ]);
      // Pre-warm WebGL shaders on a tiny dummy canvas so clicking Check-in never freezes!
      try {
        const warmCanvas = document.createElement('canvas');
        warmCanvas.width = 160;
        warmCanvas.height = 120;
        await faceapi.detectSingleFace(warmCanvas, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 })).withFaceLandmarks();
      } catch {
        // ignore warm-up miss
      }
      faceApiRef.current = faceapi;
      setModelsLoaded(true);
      console.info(`[Attendance Timing] Stage 5a - face-api.js loaded & warmed in ${(performance.now() - t0).toFixed(1)} ms`);
      return faceapi;
    } catch (err) {
      console.warn('[Attendance Timing] Warning loading face-api.js models, fallback to full frame:', err);
      return null;
    }
  };

  const startCamera = async () => {
    const tCamStart = performance.now();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' },
      });
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        streamRef.current = stream;
        setCameraActive(true);
        console.info(`[Attendance Timing] Stage 1 - Camera initialized in ${(performance.now() - tCamStart).toFixed(1)} ms`);
        setStatus({ type: '', message: 'Camera đã kích hoạt. Hãy nhìn thẳng vào khung hình và nhấn Chấm công.' });
      }
      if (!modelsLoaded) {
        loadFaceModels();
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Không thể truy cập camera. Vui lòng cấp quyền truy cập thiết bị.' });
    }
  };

  const stopCamera = () => {
    livenessAbortRef.current = true;
    setLivenessUI({ active: false, prompt: '', phase: '', progress: 0 });
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // Stop live QR scanner safely
  const stopQrScanner = async () => {
    qrScanLockRef.current = false;
    const instance = qrScannerRef.current;
    qrScannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch (err) {
        console.warn('Error stopping QR scanner:', err);
      }
      try {
        instance.clear();
      } catch {
        // Ignore DOM clear errors
      }
    }
    setQrScannerActive(false);
  };

  // Switch between Face ID and QR Scanner cleanly
  const switchMode = async (nextMode) => {
    if (nextMode === mode) return;
    stopCamera();
    await stopQrScanner();
    setStatus({ type: '', message: '' });
    setMode(nextMode);
  };

  // Submit scanned QR data automatically (no manual confirm click required)
  const submitQrAttendance = async (decodedText) => {
    const cleanQr = String(decodedText || '').trim();
    if (!cleanQr) {
      qrScanLockRef.current = false;
      return;
    }

    setProcessing(true);
    setStatus({
      type: '',
      message: 'Đã quét được mã QR! Đang xác thực chữ ký cá nhân & ghi nhận chấm công...',
    });

    try {
      const currentType = attendanceTypeRef.current;
      const currentGps = gpsStateRef.current;
      const endpoint = currentType === 'check-in' ? '/attendance/check-in' : '/attendance/check-out';
      const locationPayload =
        typeof currentGps.latitude === 'number' && typeof currentGps.longitude === 'number'
          ? {
              latitude: currentGps.latitude,
              longitude: currentGps.longitude,
              accuracy: currentGps.accuracy,
              simulated: currentGps.source === 'simulated_out',
            }
          : null;

      const res = await api.post(endpoint, {
        method: 'qr',
        qrData: cleanQr,
        location: locationPayload,
      });

      setStatus({
        type: 'success',
        message: res.data?.message || 'Chấm công bằng mã QR thành công!',
      });
      await fetchTodayStatus();
      await stopQrScanner();
    } catch (err) {
      setStatus({
        type: 'error',
        message:
          err.response?.data?.message ||
          'Không thể xác thực mã QR. Vui lòng kiểm tra đúng mã QR cá nhân của bạn và thử lại.',
      });
      // Cooldown before allowing next auto-scan so scanner doesn't spam error requests
      setTimeout(() => {
        qrScanLockRef.current = false;
      }, 2500);
    } finally {
      setProcessing(false);
    }
  };

  // Start live QR code camera scanner (html5-qrcode)
  const startQrScanner = async () => {
    stopCamera();
    await stopQrScanner();
    setStatus({ type: '', message: 'Đang khởi động Máy quét QR...' });

    try {
      const html5QrCode = new Html5Qrcode('hrm-qr-reader');
      qrScannerRef.current = html5QrCode;
      qrScanLockRef.current = false;

      const scanConfig = {
        fps: 10,
        qrbox: { width: 210, height: 210 },
        aspectRatio: 1.333,
      };

      const onScanSuccess = (decodedText) => {
        if (qrScanLockRef.current) return;
        qrScanLockRef.current = true;
        submitQrAttendance(decodedText);
      };

      const onScanFailure = () => {
        // Normal per-frame miss when no QR is in view
      };

      let started = false;
      try {
        await html5QrCode.start({ facingMode: 'environment' }, scanConfig, onScanSuccess, onScanFailure);
        started = true;
      } catch {
        // Fallback to front camera (common on laptops)
        try {
          await html5QrCode.start({ facingMode: 'user' }, scanConfig, onScanSuccess, onScanFailure);
          started = true;
        } catch {
          const cameras = await Html5Qrcode.getCameras();
          if (cameras && cameras.length > 0) {
            await html5QrCode.start(cameras[0].id, scanConfig, onScanSuccess, onScanFailure);
            started = true;
          }
        }
      }

      if (!started) {
        throw new Error('Không tìm thấy camera khả dụng trên thiết bị.');
      }

      setQrScannerActive(true);
      setStatus({
        type: '',
        message: 'Máy quét QR đã sẵn sàng. Đưa mã QR cá nhân vào khung vuông — hệ thống sẽ tự động chấm công ngay khi quét!',
      });
    } catch (err) {
      await stopQrScanner();
      setStatus({
        type: 'error',
        message:
          'Không thể bật camera cho Máy quét QR. Bạn có thể cấp quyền camera hoặc dùng nút "Quét từ ảnh QR" bên dưới.',
      });
      console.warn('QR Scanner start error:', err);
    }
  };

  // Scan QR code directly from an uploaded image file (fallback when camera is unavailable)
  const handleScanQrImageFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || processing) return;

    await stopQrScanner();
    setProcessing(true);
    setStatus({ type: '', message: 'Đang giải mã hình ảnh QR cá nhân...' });

    let fileScanner = null;
    try {
      fileScanner = new Html5Qrcode('hrm-qr-file-reader');
      const decodedText = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // ignore
      }
      qrScanLockRef.current = true;
      await submitQrAttendance(decodedText);
    } catch (err) {
      try {
        fileScanner?.clear();
      } catch {
        // ignore
      }
      setProcessing(false);
      qrScanLockRef.current = false;
      setStatus({
        type: 'error',
        message: 'Không đọc được mã QR từ hình ảnh vừa chọn. Vui lòng chọn ảnh Thẻ QR cá nhân rõ nét.',
      });
      console.warn('QR file scan error:', err);
    }
  };

  // Face capture (fast 1-tap pre-check on 240x180 canvas + full 640x480 frame sent to Server MiniFASNet & Facenet512)
  const captureFace = async () => {
    if (!videoRef.current || processing) return;
    setProcessing(true);
    setStatus({ type: '', message: 'Đang xác thực chống giả mạo MiniFASNet & đối soát Face ID 512-D...' });

    const tPipelineStart = performance.now();
    try {
      const video = videoRef.current;
      if (!video.videoWidth || !video.videoHeight) {
        setStatus({ type: 'error', message: 'Camera chưa sẵn sàng. Vui lòng đợi trong giây lát.' });
        setProcessing(false);
        return;
      }

      // Fast single-frame face check on compact 240x180 canvas (zero lag)
      const faceapi = faceApiRef.current || (await loadFaceModels());
      if (!faceapi) {
        setStatus({ type: 'error', message: 'Mô hình nhận diện khuôn mặt (face-api.js) chưa tải xong. Vui lòng chờ giây lát và thử lại.' });
        setProcessing(false);
        return;
      }

      if (!fastCanvasRef.current) {
        fastCanvasRef.current = document.createElement('canvas');
      }
      const fastCanvas = fastCanvasRef.current;
      const frame = drawToFastCanvas(video, fastCanvas);
      const detectOpts = new faceapi.SsdMobilenetv1Options({ minConfidence: 0.45 });
      const allFaces = await faceapi.detectAllFaces(frame, detectOpts).withFaceLandmarks();

      if (!allFaces || allFaces.length === 0) {
        setStatus({
          type: 'error',
          message: 'Không phát hiện thấy khuôn mặt rõ nét trong khung hình. Vui lòng nhìn thẳng vào camera và thử lại.',
        });
        setProcessing(false);
        return;
      }
      if (allFaces.length > 1) {
        setStatus({
          type: 'error',
          message: 'Phát hiện nhiều hơn 1 khuôn mặt trong khung hình. Vui lòng chỉ để một người chấm công.',
        });
        setProcessing(false);
        return;
      }

      const det = allFaces[0];
      const box = det.detection.box;
      const frameArea = frame.width * frame.height;
      const faceArea = box.width * box.height;
      if (!frameArea || faceArea / frameArea < 0.04) {
        setStatus({ type: 'error', message: 'Khuôn mặt còn quá xa camera. Vui lòng tiến gần hơn.' });
        setProcessing(false);
        return;
      }
      if (box.width / frame.width > 0.70 || box.height / frame.height > 0.82) {
        setStatus({
          type: 'error',
          message: 'Khuôn mặt hoặc màn hình điện thoại để quá sát ống kính! Vui lòng giữ khoảng cách 35–60cm.',
        });
        setProcessing(false);
        return;
      }

      const scaledDetection = scaleDetectionToVideo(det, frame, video);
      const base64Image = createFaceCropBase64(video, scaledDetection, 0.9);
      const fullFrameImage = captureFullFrameBase64(video, 0.88);
      if (!base64Image || !fullFrameImage) {
        setStatus({ type: 'error', message: 'Không thể trích xuất khung hình khuôn mặt. Vui lòng thử lại.' });
        setProcessing(false);
        return;
      }

      // Send both 320x320 crop and full uncropped 640x480 frame so Server MiniFASNet sees phone bezels/glare/context
      const endpoint = attendanceType === 'check-in' ? '/attendance/check-in' : '/attendance/check-out';
      const locationPayload =
        typeof gpsState.latitude === 'number' && typeof gpsState.longitude === 'number'
          ? {
              latitude: gpsState.latitude,
              longitude: gpsState.longitude,
              accuracy: gpsState.accuracy,
              simulated: gpsState.source === 'simulated_out',
            }
          : null;
      const tReqStart = performance.now();
      const res = await api.post(endpoint, {
        method: 'face',
        image: base64Image,
        fullFrameImage,
        location: locationPayload,
      });
      const tRoundtripMs = performance.now() - tReqStart;

      // Render result
      const finalMsg = res.data.message;
      const att = res.data.attendance;
      const timings = res.data.timings || {};

      if (att) {
        const cosineDist = typeof timings.cosine_distance === 'number' ? timings.cosine_distance : null;
        const similarityPct = cosineDist !== null ? Math.max(0, Math.min(99.9, (1 - cosineDist) * 100)).toFixed(1) : null;
        setLastAiResult({
          emotion: att.emotion || 'neutral',
          emotionConfidence: timings.emotion_confidence || null,
          emotionScores: timings.emotion_scores || null,
          cosineDistance: cosineDist,
          similarityPct,
          antispoofScore: timings.antispoof_score || null,
          latencyMs: timings.backend_to_fastapi_roundtrip_ms || Math.round(tRoundtripMs),
          scannedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        });
      }
      
      setStatus({ type: 'success', message: finalMsg });
      console.info(
        `[Attendance Timing] HTTP Roundtrip=${tRoundtripMs.toFixed(1)}ms | Total=${(performance.now() - tPipelineStart).toFixed(1)}ms`,
        res.data.timings || {}
      );
      fetchTodayStatus();
    } catch (err) {
      console.warn('[Attendance Timing] Failed:', err.response?.data?.message || err.message);
      setStatus({ 
        type: 'error', 
        message: err.response?.data?.message || 'Có sự cố khi kết nối tới server. Vui lòng thử lại.' 
      });
    } finally {
      setProcessing(false);
    }
  };

  const formatTime = (dateStr) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  // Determine current camera / recognition state for StatusBadge
  const getRecognitionBadge = () => {
    if (mode === 'qr') {
      if (processing) {
        return <StatusBadge status="pending" text="Đang xác thực QR" size="sm" />;
      }
      if (qrScannerActive) {
        return <StatusBadge status="active" text="Đang quét QR tự động" size="sm" />;
      }
      return <StatusBadge status="draft" text="Máy quét đang tắt" size="sm" />;
    }

    if (processing) {
      return <StatusBadge status="pending" text="Đang xác thực AI" size="sm" />;
    }
    if (cameraActive) {
      return <StatusBadge status="active" text="Camera sẵn sàng" size="sm" />;
    }
    return <StatusBadge status="draft" text="Camera đang tắt" size="sm" />;
  };

  return (
    <div className="page-container" style={{ maxWidth: '960px', margin: '0 auto', padding: '20px 24px' }}>
      {/* 1. Page Header & Operational Toggle */}
      <div 
        style={{ 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center', 
          flexWrap: 'wrap', 
          gap: '16px',
          marginBottom: '20px'
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: 'var(--text-primary)' }}>
            Điểm danh & Chấm công Sinh trắc học
          </h1>
        </div>

        {/* Check-in / Check-out Tab Toggle */}
        <div 
          style={{ 
            display: 'flex', 
            background: 'var(--bg-surface)', 
            padding: '3px', 
            borderRadius: '6px', 
            border: '1px solid var(--border-subtle)' 
          }}
        >
          <button
            type="button"
            onClick={() => setAttendanceType('check-in')}
            style={{
              padding: '6px 16px',
              borderRadius: '4px',
              border: 'none',
              background: attendanceType === 'check-in' ? 'var(--brand-primary)' : 'transparent',
              color: attendanceType === 'check-in' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'background 0.15s ease'
            }}
          >
            <LuUserCheck size={15} />
            <span>Vào ca (Check-in)</span>
          </button>

          <button
            type="button"
            onClick={() => setAttendanceType('check-out')}
            style={{
              padding: '6px 16px',
              borderRadius: '4px',
              border: 'none',
              background: attendanceType === 'check-out' ? 'var(--status-danger-text)' : 'transparent',
              color: attendanceType === 'check-out' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'background 0.15s ease'
            }}
          >
            <LuLogOut size={15} />
            <span>Tan ca (Check-out)</span>
          </button>
        </div>
      </div>

      {/* 2. Main Two-Column Terminal Layout */}
      <div 
        style={{ 
          display: 'grid', 
          gridTemplateColumns: 'minmax(0, 480px) minmax(0, 1fr)', 
          gap: '20px',
          alignItems: 'start'
        }}
        className="attendance-terminal-grid"
      >
        {/* Left Column: Face ID Camera Terminal */}
        <div 
          style={{ 
            background: 'var(--bg-surface)', 
            borderRadius: '8px', 
            padding: '16px',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center'
          }}
        >
          {/* Terminal Top Info Strip */}
          <div 
            style={{ 
              width: '100%', 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              marginBottom: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <LuRadio
                size={14}
                style={{
                  color: (mode === 'face' ? cameraActive : qrScannerActive)
                    ? 'var(--status-success-text)'
                    : 'var(--text-muted)',
                }}
              />
              <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>
                {mode === 'face' ? 'AI Video Feed' : 'QR Scanner (Tự động chấm công)'}
              </span>
            </div>
            {getRecognitionBadge()}
          </div>

          {/* Camera / QR Scanner Viewport (4:3 aspect ratio, max 480px) */}
          <div 
            style={{ 
              width: '100%', 
              maxWidth: '448px', 
              aspectRatio: '4 / 3', 
              maxHeight: '48vh',
              background: '#070a10', 
              borderRadius: '6px', 
              overflow: 'hidden', 
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: mode === 'qr' && qrScannerActive ? '1px solid #22c55e' : '1px solid var(--border-subtle)'
            }}
          >
            {mode === 'face' ? (
              <>
                <video 
                  ref={videoRef} 
                  autoPlay 
                  playsInline 
                  muted 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                />

                {/* Active Liveness Live Instruction Banner */}
                {cameraActive && livenessUI.active && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '10px',
                      left: '12px',
                      right: '12px',
                      zIndex: 6,
                      background:
                        livenessUI.phase === 'passed'
                          ? 'rgba(16, 185, 129, 0.92)'
                          : 'rgba(15, 23, 42, 0.88)',
                      border: `1px solid ${livenessUI.phase === 'passed' ? '#34d399' : '#38bdf8'}`,
                      borderRadius: '8px',
                      padding: '8px 12px',
                      color: '#ffffff',
                      boxShadow: '0 4px 16px rgba(0,0,0,0.4)',
                      pointerEvents: 'none',
                    }}
                  >
                    <div style={{ fontSize: '12.5px', fontWeight: 700, textAlign: 'center', lineHeight: 1.35 }}>
                      {livenessUI.prompt}
                    </div>
                    <div
                      style={{
                        marginTop: '6px',
                        height: '4px',
                        borderRadius: '999px',
                        background: 'rgba(255,255,255,0.2)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(100, Math.max(8, livenessUI.progress || 0))}%`,
                          height: '100%',
                          background: livenessUI.phase === 'passed' ? '#a7f3d0' : '#38bdf8',
                          transition: 'width 0.15s ease',
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Target Face Oval Frame */}
                {cameraActive && (
                  <div 
                    style={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      width: '210px',
                      height: '250px',
                      border: `2.5px ${livenessUI.phase === 'passed' ? 'solid #22c55e' : livenessUI.active ? 'solid #f59e0b' : 'dashed #38bdf8'}`,
                      borderRadius: '50% 50% 45% 45%',
                      pointerEvents: 'none',
                      boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.45)',
                      transition: 'border-color 0.2s ease'
                    }}
                  >
                    <div 
                      style={{ 
                        position: 'absolute', 
                        bottom: '-24px', 
                        width: '100%', 
                        textAlign: 'center', 
                        color: '#f8fafc', 
                        fontSize: '11px',
                        fontWeight: 600
                      }}
                    >
                      {livenessUI.active ? 'Đang kiểm tra người thật (Active Liveness)...' : 'Giữ khuôn mặt trong khung'}
                    </div>
                  </div>
                )}

                {!cameraActive && (
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '8px', color: 'var(--text-muted)' }}>
                    <div 
                      style={{
                        width: '48px',
                        height: '48px',
                        borderRadius: '50%',
                        background: 'rgba(255, 255, 255, 0.04)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--text-muted)'
                      }}
                    >
                      <LuCamera size={24} />
                    </div>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-secondary)' }}>
                      Nhấn "Bật Camera" để bắt đầu
                    </p>
                  </div>
                )}
              </>
            ) : (
              <>
                {/* Live HTML5 QR Scanner Container */}
                <div id="hrm-qr-reader" className="hrm-qr-reader-box" />

                {/* Corner Scan Reticle & Laser Line Overlay (only when scanning) */}
                {qrScannerActive && (
                  <div
                    style={{
                      position: 'absolute',
                      top: '50%',
                      left: '50%',
                      transform: 'translate(-50%, -50%)',
                      width: '210px',
                      height: '210px',
                      pointerEvents: 'none',
                      zIndex: 4,
                    }}
                  >
                    {/* 4 Bright Corner Brackets */}
                    <div style={{ position: 'absolute', top: 0, left: 0, width: 26, height: 26, borderTop: '3px solid #22c55e', borderLeft: '3px solid #22c55e', borderRadius: '4px 0 0 0' }} />
                    <div style={{ position: 'absolute', top: 0, right: 0, width: 26, height: 26, borderTop: '3px solid #22c55e', borderRight: '3px solid #22c55e', borderRadius: '0 4px 0 0' }} />
                    <div style={{ position: 'absolute', bottom: 0, left: 0, width: 26, height: 26, borderBottom: '3px solid #22c55e', borderLeft: '3px solid #22c55e', borderRadius: '0 0 0 4px' }} />
                    <div style={{ position: 'absolute', bottom: 0, right: 0, width: 26, height: 26, borderBottom: '3px solid #22c55e', borderRight: '3px solid #22c55e', borderRadius: '0 0 4px 0' }} />
                    {!processing && <div className="hrm-qr-scan-line" />}
                    <div
                      style={{
                        position: 'absolute',
                        bottom: '-28px',
                        left: '-30px',
                        right: '-30px',
                        textAlign: 'center',
                        color: '#f8fafc',
                        fontSize: '11px',
                        fontWeight: 600,
                        textShadow: '0 1px 3px rgba(0,0,0,0.8)',
                      }}
                    >
                      {processing
                        ? 'Đang xác thực mã QR...'
                        : `Đưa mã QR cá nhân vào khung (${attendanceType === 'check-in' ? 'Vào ca' : 'Tan ca'})`}
                    </div>
                  </div>
                )}

                {!qrScannerActive && (
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexDirection: 'column',
                      gap: '10px',
                      padding: '20px',
                      textAlign: 'center',
                      color: 'var(--text-muted)',
                      background: 'radial-gradient(circle at center, rgba(37, 99, 235, 0.14), rgba(7, 10, 16, 0.96) 72%)',
                      zIndex: 5,
                    }}
                  >
                    <div
                      style={{
                        width: '56px',
                        height: '56px',
                        borderRadius: '14px',
                        background: 'rgba(37, 99, 235, 0.14)',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#38bdf8',
                      }}
                    >
                      <LuQrCode size={28} />
                    </div>
                    <div style={{ fontSize: '13.5px', fontWeight: 600, color: '#f1f5f9' }}>
                      Máy quét mã QR Chấm công tự động
                    </div>
                    <p style={{ margin: 0, fontSize: '12px', color: '#94a3b8', maxWidth: '300px', lineHeight: 1.45 }}>
                      Nhấn <strong>"Bật Máy quét QR"</strong> rồi đưa mã QR cá nhân vào khung — hệ thống tự động{' '}
                      {attendanceType === 'check-in' ? 'Check-in' : 'Check-out'} ngay khi nhận diện, không cần xác nhận tay.
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          <canvas ref={canvasRef} style={{ display: 'none' }} />
          <div id="hrm-qr-file-reader" style={{ display: 'none' }} />
          <input
            ref={qrFileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleScanQrImageFile}
          />

          {/* Action Button Row */}
          {mode === 'face' ? (
            <div style={{ marginTop: '16px', display: 'flex', gap: '10px', width: '100%', justifyContent: 'center' }}>
              {!cameraActive ? (
                <button 
                  type="button"
                  className="btn btn-primary" 
                  onClick={startCamera}
                  style={{ 
                    display: 'inline-flex', 
                    alignItems: 'center', 
                    gap: '8px', 
                    padding: '8px 20px', 
                    fontSize: '13px', 
                    fontWeight: 600,
                    width: '100%',
                    justifyContent: 'center'
                  }}
                >
                  <LuCamera size={16} />
                  <span>Bật Camera Chấm công</span>
                </button>
              ) : (
                <>
                  <button 
                    type="button"
                    className={`btn ${attendanceType === 'check-in' ? 'btn-primary' : 'btn-danger'}`}
                    onClick={captureFace} 
                    disabled={processing}
                    style={{ 
                      display: 'inline-flex', 
                      alignItems: 'center', 
                      gap: '8px', 
                      padding: '8px 20px', 
                      fontSize: '13px', 
                      fontWeight: 600,
                      flex: 1,
                      justifyContent: 'center'
                    }}
                  >
                    {processing ? (
                      <>
                        <div className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }}></div>
                        <span>Đang xác thực AI...</span>
                      </>
                    ) : (
                      <>
                        <LuScanLine size={16} />
                        <span>Xác nhận {attendanceType === 'check-in' ? 'Check-in' : 'Check-out'}</span>
                      </>
                    )}
                  </button>

                  <button 
                    type="button"
                    className="btn btn-secondary" 
                    onClick={stopCamera}
                    disabled={processing}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '13px' }}
                  >
                    <LuSquare size={14} />
                    <span>Tắt</span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div style={{ marginTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px', width: '100%' }}>
              {/* Primary QR Scanner Toggle Button (Auto-submits on scan) */}
              {!qrScannerActive ? (
                <button
                  type="button"
                  className={`btn ${attendanceType === 'check-in' ? 'btn-primary' : 'btn-danger'}`}
                  onClick={startQrScanner}
                  disabled={processing}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '9px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    width: '100%',
                    justifyContent: 'center',
                  }}
                >
                  {processing ? (
                    <>
                      <div className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }}></div>
                      <span>Đang xác thực mã QR...</span>
                    </>
                  ) : (
                    <>
                      <LuScanLine size={16} />
                      <span>Bật Máy quét QR ({attendanceType === 'check-in' ? 'Tự động Vào ca' : 'Tự động Tan ca'})</span>
                    </>
                  )}
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={stopQrScanner}
                  disabled={processing}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '9px 20px',
                    fontSize: '13px',
                    fontWeight: 600,
                    width: '100%',
                    justifyContent: 'center',
                  }}
                >
                  {processing ? (
                    <>
                      <div className="spinner" style={{ width: '14px', height: '14px', borderWidth: '2px' }}></div>
                      <span>Đang ghi nhận chấm công QR...</span>
                    </>
                  ) : (
                    <>
                      <LuSquare size={14} />
                      <span>Dừng Máy quét QR</span>
                    </>
                  )}
                </button>
              )}

              {/* Secondary QR Utilities: Scan from Image & View My Personal QR */}
              <div style={{ display: 'flex', gap: '8px', width: '100%' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => qrFileInputRef.current?.click()}
                  disabled={processing}
                  style={{
                    flex: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    fontSize: '12.5px',
                  }}
                >
                  <LuUpload size={14} />
                  <span>Quét từ ảnh QR</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowMyQrModal(true)}
                  disabled={processing}
                  style={{
                    flex: 1,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '8px 12px',
                    fontSize: '12.5px',
                  }}
                >
                  <LuQrCode size={14} />
                  <span>Mã QR của tôi</span>
                </button>
              </div>
            </div>
          )}

          {/* Inline Status Message */}
          {status.message && (
            <div 
              style={{ 
                marginTop: '16px', 
                width: '100%',
                padding: '12px 14px', 
                borderRadius: '6px',
                background: status.type === 'error' ? 'var(--status-danger-bg)' : 'var(--status-success-bg)',
                color: status.type === 'error' ? 'var(--status-danger-text)' : 'var(--status-success-text)',
                border: `1px solid ${status.type === 'error' ? 'var(--status-danger-border)' : 'var(--status-success-border)'}`,
                fontSize: '13px',
                whiteSpace: 'pre-wrap',
                lineHeight: 1.4,
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px'
              }}
            >
              {status.type === 'error' ? (
                <LuTriangleAlert size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              ) : (
                <LuCheck size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              )}
              <div style={{ flex: 1 }}>{status.message}</div>
            </div>
          )}
        </div>

        {/* Right Column: Status Panel (~320px) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Section: Recognition & Location Indicators */}
          <div 
            style={{ 
              background: 'var(--bg-surface)', 
              borderRadius: '8px', 
              padding: '16px', 
              border: '1px solid var(--border-subtle)' 
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Kiểm soát vị trí GPS & Thiết bị
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => requestCurrentGpsPosition(geofenceConfig)}
                  title="Làm mới tọa độ GPS"
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    padding: '4px 8px',
                    cursor: 'pointer',
                    color: 'var(--text-secondary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 600
                  }}
                >
                  <LuRefreshCw size={12} />
                  <span>GPS</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowGeoConfigPanel(prev => !prev)}
                    title="Thiết lập tọa độ văn phòng (Chỉ dành cho Admin)"
                    style={{
                      background: showGeoConfigPanel ? 'rgba(59, 130, 246, 0.14)' : 'transparent',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      padding: '4px 8px',
                      cursor: 'pointer',
                      color: showGeoConfigPanel ? 'var(--brand-primary)' : 'var(--text-secondary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      fontWeight: 600
                    }}
                  >
                    <LuSlidersHorizontal size={12} />
                    <span>Geofence</span>
                  </button>
                )}
              </div>
            </div>

            {(() => {
              const dist = gpsState.distanceMeters;
              const radius = geofenceConfig.radiusMeters || 150;
              const isWithin = typeof dist === 'number' ? dist <= radius : true;
              const hasRemote = Boolean(remoteExemption?.hasExemption);

              let badgeStatus = 'approved';
              let badgeText = 'Trong phạm vi';
              if (gpsState.loading) {
                badgeStatus = 'pending';
                badgeText = 'Đang định vị...';
              } else if (isWithin) {
                badgeStatus = 'approved';
                badgeText = typeof dist === 'number' ? `Hợp lệ (${dist}m / ${radius}m)` : 'Trong phạm vi';
              } else if (hasRemote) {
                badgeStatus = 'info';
                badgeText = `Miễn trừ (${remoteExemption.leaveType === 'WFH' ? 'Đơn WFH' : 'Công tác'})`;
              } else {
                badgeStatus = 'rejected';
                badgeText = `Ngoài vùng (${dist}m > ${radius}m)`;
              }

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <LuMapPin size={15} style={{ color: isWithin || hasRemote ? 'var(--status-success-text)' : 'var(--status-danger-text)' }} />
                      Vị trí GPS / Geofence
                    </span>
                    <StatusBadge status={badgeStatus} text={badgeText} size="sm" />
                  </div>

                  {/* Chi tiết tọa độ GPS & khoảng cách Haversine */}
                  <div
                    style={{
                      background: 'var(--bg-elevated, rgba(148, 163, 184, 0.06))',
                      borderRadius: '6px',
                      padding: '8px 10px',
                      border: '1px solid var(--border-subtle)',
                      fontSize: '11.5px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '4px'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                      <span>Điểm chuẩn:</span>
                      <strong style={{ color: 'var(--text-primary)' }}>{geofenceConfig.officeName}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                      <span>Tọa độ thiết bị:</span>
                      <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                        {typeof gpsState.latitude === 'number' && typeof gpsState.longitude === 'number'
                          ? `${gpsState.latitude.toFixed(5)}°N, ${gpsState.longitude.toFixed(5)}°E`
                          : 'Đang lấy tọa độ...'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
                      <span>Khoảng cách Haversine:</span>
                      <span style={{ fontWeight: 700, color: isWithin || hasRemote ? 'var(--status-success-text)' : 'var(--status-danger-text)' }}>
                        {typeof dist === 'number' ? `${dist} mét (Cho phép ≤ ${radius}m)` : '—'}
                      </span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '11px' }}>
                      <span>Trạng thái tín hiệu:</span>
                      <span>
                        {gpsState.source === 'simulated_out'
                          ? 'Giả lập ngoài vùng (Kiểm thử)'
                          : `Định vị GPS trình duyệt (±${gpsState.accuracy || 15}m)`}
                      </span>
                    </div>
                  </div>

                  {/* Bảng điều khiển nhanh Geofence (Chỉ dành riêng cho Admin đặt tâm văn phòng & kiểm thử) */}
                  {isAdmin && showGeoConfigPanel && (
                    <div
                      style={{
                        background: 'rgba(59, 130, 246, 0.06)',
                        border: '1px dashed rgba(59, 130, 246, 0.35)',
                        borderRadius: '6px',
                        padding: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      <div style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Công cụ Hiệu chuẩn & Kiểm thử Chống gian lận GPS:
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={handleSetCurrentAsOfficeCenter}
                          disabled={calibratingOffice}
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            borderRadius: '5px',
                            border: '1px solid var(--brand-primary)',
                            background: 'var(--brand-primary)',
                            color: '#fff',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '5px'
                          }}
                        >
                          <LuNavigation size={12} />
                          <span>Đặt vị trí hiện tại làm Văn phòng</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSimulateOutOfRange}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '5px',
                            border: '1px solid var(--status-danger-border)',
                            background: 'var(--status-danger-bg)',
                            color: 'var(--status-danger-text)',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          Giả lập đứng cách 680m
                        </button>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                        Mẹo Demo: Nhấn <strong>"Giả lập đứng cách 680m"</strong> để chứng minh hệ thống chặn chấm công khi ở ngoài bán kính {radius}m; nhấn <strong>"Đặt vị trí hiện tại làm Văn phòng"</strong> để khớp tọa độ phòng bảo vệ khóa luận.
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <LuShieldCheck size={15} style={{ color: 'var(--brand-primary)' }} />
                      {mode === 'face' ? 'Anti-spoofing Liveness' : 'Xác thực QR cá nhân (HMAC)'}
                    </span>
                    <StatusBadge status="info" text={mode === 'face' ? 'Kích hoạt' : 'Tự động quét'} size="sm" />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Section: AI Emotion & Biometric Recognition Card (Highlight for Thesis Demo) */}
          {(() => {
            const activeEmotionKey = lastAiResult?.emotion || todaySummary?.emotion;
            const emoProfile = activeEmotionKey ? (EMOTION_PROFILES[activeEmotionKey] || EMOTION_PROFILES.neutral) : null;
            const topEmotionBars = lastAiResult?.emotionScores
              ? Object.entries(lastAiResult.emotionScores)
                  .sort((a, b) => b[1] - a[1])
                  .slice(0, 3)
              : [];

            return (
              <div
                style={{
                  background: emoProfile ? emoProfile.bg : 'var(--bg-surface)',
                  borderRadius: '10px',
                  padding: '16px',
                  border: `1px solid ${emoProfile ? emoProfile.border : 'var(--border-subtle)'}`,
                  transition: 'all 0.25s ease'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', fontWeight: 700, color: emoProfile ? emoProfile.color : 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                    <LuSparkles size={14} />
                    <span>Phân tích Cảm xúc & Sinh trắc AI</span>
                  </div>
                  {emoProfile && (
                    <span style={{ fontSize: '10.5px', fontWeight: 700, padding: '2px 8px', borderRadius: '999px', background: 'rgba(255,255,255,0.08)', color: emoProfile.color }}>
                      {lastAiResult?.emotionConfidence ? `Độ tin cậy ${lastAiResult.emotionConfidence}%` : 'DeepFace AI'}
                    </span>
                  )}
                </div>

                {emoProfile ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '12px',
                          background: 'var(--bg-surface)',
                          border: `1px solid ${emoProfile.border}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '26px',
                          flexShrink: 0
                        }}
                      >
                        {emoProfile.emoji}
                      </div>
                      <div>
                        <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                          {emoProfile.label}
                        </div>
                        <div style={{ fontSize: '12px', color: 'var(--text-secondary)', lineHeight: 1.4, marginTop: '2px' }}>
                          {emoProfile.advice}
                        </div>
                      </div>
                    </div>

                    {/* Top 3 Emotion Probability Bars (shown right after live scan) */}
                    {topEmotionBars.length > 0 && (
                      <div style={{ background: 'var(--bg-surface)', borderRadius: '8px', padding: '10px 12px', border: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)' }}>
                          Phân bố xác suất biểu cảm khuôn mặt (CNN Emotion):
                        </div>
                        {topEmotionBars.map(([key, score]) => {
                          const meta = EMOTION_PROFILES[key] || { emoji: '•', label: key, color: '#3b82f6' };
                          return (
                            <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px' }}>
                                <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                                  {meta.emoji} {meta.label}
                                </span>
                                <strong style={{ color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                                  {score}%
                                </strong>
                              </div>
                              <div style={{ height: '5px', borderRadius: '999px', background: 'rgba(148, 163, 184, 0.16)', overflow: 'hidden' }}>
                                <div style={{ width: `${Math.min(100, Math.max(4, score))}%`, height: '100%', background: meta.color, borderRadius: '999px' }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    Khi bạn thực hiện <strong>Check-in / Check-out bằng khuôn mặt</strong>, mô hình DeepFace sẽ đồng thời xác thực chống giả mạo (MiniFASNet), đối sánh vector 512 chiều và nhận diện cảm xúc thời gian thực tại đây.
                  </div>
                )}
              </div>
            );
          })()}

          {/* Section: Today's Attendance Summary */}
          <div 
            style={{ 
              background: 'var(--bg-surface)', 
              borderRadius: '8px', 
              padding: '16px', 
              border: '1px solid var(--border-subtle)' 
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Trạng thái điểm danh hôm nay
              </div>
              {todaySummary && (
                <button
                  type="button"
                  onClick={handleResetTodayDemo}
                  title="Xóa lượt chấm công hôm nay để thử nghiệm / demo lại từ đầu"
                  style={{
                    background: 'transparent',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '6px',
                    padding: '3px 8px',
                    cursor: 'pointer',
                    color: 'var(--brand-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    fontSize: '11px',
                    fontWeight: 600
                  }}
                >
                  <LuRefreshCw size={11} />
                  <span>Chấm công lại hôm nay</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Tình trạng</span>
                <div>
                  {todaySummary ? (
                    todaySummary.checkOut ? (
                      <StatusBadge status="approved" text="Đã hoàn thành" size="sm" />
                    ) : (
                      <StatusBadge status="pending" text="Đã check-in" size="sm" />
                    )
                  ) : (
                    <StatusBadge status="draft" text="Chưa điểm danh" size="sm" />
                  )}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <LuClock size={14} style={{ color: 'var(--status-success-text)' }} />
                  Giờ vào (Check-in)
                </span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(todaySummary?.checkIn)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <LuClock size={14} style={{ color: 'var(--status-danger-text)' }} />
                  Giờ ra (Check-out)
                </span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatTime(todaySummary?.checkOut)}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Tổng giờ công</span>
                <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  {todaySummary?.workingMinutes ? `${Math.floor(todaySummary.workingMinutes / 60)}h ${todaySummary.workingMinutes % 60}p` : '0 phút'}
                </span>
              </div>
            </div>
          </div>

          {/* Section: QR Fallback Entry Point */}
          <div 
            style={{ 
              background: 'var(--bg-surface)', 
              borderRadius: '8px', 
              padding: '14px 16px', 
              border: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: '10px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                  Chấm công dự phòng (QR cá nhân)
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {mode === 'face'
                    ? 'Quét mã QR định danh riêng khi Face ID lỗi'
                    : 'Đang ở chế độ Máy quét QR tự động'}
                </div>
              </div>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => switchMode(mode === 'face' ? 'qr' : 'face')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '6px 12px', fontSize: '12px', flexShrink: 0 }}
              >
                {mode === 'face' ? <LuQrCode size={14} /> : <LuCamera size={14} />}
                <span>{mode === 'face' ? 'Chuyển sang QR' : 'Dùng Face ID'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowMyQrModal(true)}
              style={{
                width: '100%',
                background: 'rgba(37, 99, 235, 0.08)',
                border: '1px dashed rgba(37, 99, 235, 0.35)',
                borderRadius: '6px',
                padding: '7px 12px',
                color: 'var(--brand-primary, #2563eb)',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <LuQrCode size={14} />
              <span>Xem & Tải Thẻ QR Chấm công của tôi</span>
            </button>
          </div>
        </div>
      </div>

      {/* Personal Attendance QR Modal */}
      <PersonalQRModal isOpen={showMyQrModal} onClose={() => setShowMyQrModal(false)} />
    </div>
  );
};

export default AttendancePage;
