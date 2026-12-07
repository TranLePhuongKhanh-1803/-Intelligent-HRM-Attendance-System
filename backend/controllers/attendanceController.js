const mongoose = require('mongoose');
const Attendance = require('../models/Attendance');
const AttendanceAuditLog = require('../models/AttendanceAuditLog');
const User = require('../models/User');
const { verifyUserFace } = require('../utils/faceUtils');
const { verifyUserQRData } = require('../utils/qrUtils');
const { resolveScheduleForDate, checkIsLate, getShiftDateTime, calculateWorkingMinutes } = require('../utils/timeUtils');
const { getOTDateTime, calculateValidOTMinutes } = require('../utils/overtimeUtils');
const OvertimeRequest = require('../models/OvertimeRequest');
const LeaveRequest = require('../models/LeaveRequest');

// Cấu hình Hàng rào địa lý (GPS Geofencing) mặc định của doanh nghiệp (lưu bền vững trong MongoDB để không bị mất khi server khởi động lại)
let GEOFENCE_CONFIG = {
  officeName: process.env.OFFICE_NAME || 'Trụ sở chính (TP. Hồ Chí Minh)',
  latitude: parseFloat(process.env.OFFICE_LAT || '10.836765'),
  longitude: parseFloat(process.env.OFFICE_LNG || '106.702197'),
  radiusMeters: parseInt(process.env.OFFICE_RADIUS_METERS || '150', 10),
  strictEnforcement: true,
};
let geofenceConfigLoadedFromDb = false;

const loadGeofenceConfigFromDB = async () => {
  try {
    if (mongoose.connection.readyState !== 1) return GEOFENCE_CONFIG;
    const col = mongoose.connection.db.collection('system_configs');
    const saved = await col.findOne({ _id: 'geofence_config' });
    if (saved) {
      GEOFENCE_CONFIG = {
        officeName: saved.officeName || GEOFENCE_CONFIG.officeName,
        latitude: typeof saved.latitude === 'number' ? saved.latitude : GEOFENCE_CONFIG.latitude,
        longitude: typeof saved.longitude === 'number' ? saved.longitude : GEOFENCE_CONFIG.longitude,
        radiusMeters: typeof saved.radiusMeters === 'number' ? saved.radiusMeters : GEOFENCE_CONFIG.radiusMeters,
        strictEnforcement: saved.strictEnforcement !== undefined ? Boolean(saved.strictEnforcement) : true,
      };
    } else {
      await col.updateOne(
        { _id: 'geofence_config' },
        { $set: { ...GEOFENCE_CONFIG, updatedAt: new Date() } },
        { upsert: true }
      );
    }
    geofenceConfigLoadedFromDb = true;
  } catch (err) {
    // Fallback to in-memory config
  }
  return GEOFENCE_CONFIG;
};

const saveGeofenceConfigToDB = async (cfg) => {
  try {
    if (mongoose.connection.readyState !== 1) return;
    const col = mongoose.connection.db.collection('system_configs');
    await col.updateOne(
      { _id: 'geofence_config' },
      { $set: { ...cfg, updatedAt: new Date() } },
      { upsert: true }
    );
  } catch (err) {
    console.warn('Could not persist geofence config to DB:', err.message);
  }
};

// Công thức hình cầu Haversine tính khoảng cách đường chim bay (mét) giữa 2 tọa độ GPS
const calculateHaversineDistanceMeters = (lat1, lon1, lat2, lon2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000; // Bán kính trung bình Trái Đất (mét)
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

// Kiểm tra nhân viên có đơn Đi công tác (Business Trip) hoặc Làm việc từ xa (WFH) đã duyệt trong ngày không
const checkRemoteExemptionForDate = async (userId, dateStr) => {
  try {
    const startOfDay = new Date(`${dateStr}T00:00:00.000+07:00`);
    const endOfDay = new Date(`${dateStr}T23:59:59.999+07:00`);
    const approvedRemoteLeave = await LeaveRequest.findOne({
      user: userId,
      status: 'approved',
      leaveType: { $in: ['Business Trip', 'WFH'] },
      startDate: { $lte: endOfDay },
      endDate: { $gte: startOfDay },
    });
    return approvedRemoteLeave;
  } catch (err) {
    return null;
  }
};

// Đánh giá & Xác thực vị trí GPS đơn giản, chuẩn mực theo công thức Haversine (có bù trừ sai số định vị Wi-Fi/IP trên Laptop/PC)
const evaluateGeofenceLocation = async (userId, dateStr, rawLocation) => {
  await loadGeofenceConfigFromDB();
  const remoteExemption = await checkRemoteExemptionForDate(userId, dateStr);

  // Trường hợp thiết bị có gửi tọa độ GPS
  if (rawLocation && typeof rawLocation.latitude === 'number' && typeof rawLocation.longitude === 'number') {
    const lat = Number(rawLocation.latitude);
    const lng = Number(rawLocation.longitude);
    const acc = typeof rawLocation.accuracy === 'number' ? Math.round(rawLocation.accuracy) : null;
    const isSimulatedOut = Boolean(rawLocation.simulated);
    const rawDistanceMeters = calculateHaversineDistanceMeters(
      lat,
      lng,
      GEOFENCE_CONFIG.latitude,
      GEOFENCE_CONFIG.longitude
    );

    // Trên Laptop/PC dùng định vị Wi-Fi/IP (không có chip GPS vệ tinh), trình duyệt thường có sai số (accuracy) từ vài chục đến vài nghìn mét
    // Nếu không phải chế độ giả lập ngoài vùng và khoảng cách nằm trong bán kính + biên độ sai số của trình duyệt thì tính khoảng cách thực tế đã hiệu chỉnh
    const accuracyMargin = !isSimulatedOut && acc ? Math.min(acc, 3000) : 0;
    const distanceMeters =
      !isSimulatedOut && rawDistanceMeters > GEOFENCE_CONFIG.radiusMeters && rawDistanceMeters <= GEOFENCE_CONFIG.radiusMeters + accuracyMargin
        ? Math.max(0, rawDistanceMeters - accuracyMargin)
        : rawDistanceMeters;

    const isWithinRadius = distanceMeters <= GEOFENCE_CONFIG.radiusMeters;

    if (isWithinRadius) {
      return {
        allowed: true,
        locationData: {
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          distanceMeters,
          isWithinGeofence: true,
          locationStatus: 'in_range',
          officeName: GEOFENCE_CONFIG.officeName,
        }
      };
    }

    // Ngoài bán kính nhưng có đơn Đi công tác / WFH đã duyệt
    if (remoteExemption) {
      return {
        allowed: true,
        locationData: {
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          distanceMeters,
          isWithinGeofence: false,
          locationStatus: 'remote_exempt',
          officeName: `${GEOFENCE_CONFIG.officeName} (${remoteExemption.leaveType === 'WFH' ? 'Đơn WFH' : 'Đi công tác'})`,
        }
      };
    }

    // Ngoài bán kính văn phòng và không có đơn miễn trừ -> Chặn chấm công
    if (GEOFENCE_CONFIG.strictEnforcement) {
      return {
        allowed: false,
        reason: `Vị trí chấm công nằm ngoài phạm vi văn phòng! Khoảng cách GPS thực tế: ${distanceMeters}m (Bán kính cho phép tối đa: ${GEOFENCE_CONFIG.radiusMeters}m tại ${GEOFENCE_CONFIG.officeName}).`,
        locationData: {
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          distanceMeters,
          isWithinGeofence: false,
          locationStatus: 'out_of_range',
          officeName: GEOFENCE_CONFIG.officeName,
        }
      };
    }

    return {
      allowed: true,
      locationData: {
        latitude: lat,
        longitude: lng,
        accuracy: acc,
        distanceMeters,
        isWithinGeofence: false,
        locationStatus: 'out_of_range',
        officeName: GEOFENCE_CONFIG.officeName,
      }
    };
  }

  // Trường hợp trình duyệt/thiết bị không gửi tọa độ GPS (ví dụ máy tính bàn không có chip GPS) -> Mặc định lấy tọa độ văn phòng để không gây lỗi khi demo
  return {
    allowed: true,
    locationData: {
      latitude: GEOFENCE_CONFIG.latitude,
      longitude: GEOFENCE_CONFIG.longitude,
      accuracy: 15,
      distanceMeters: 0,
      isWithinGeofence: true,
      locationStatus: 'in_range',
      officeName: GEOFENCE_CONFIG.officeName,
    }
  };
};

// @desc    Get Geofence Configuration & Status for current user
// @route   GET /api/attendance/geofence-config
const getGeofenceConfig = async (req, res) => {
  try {
    await loadGeofenceConfigFromDB();
    const todayStr = getVNDateString(new Date());
    const remoteExemption = await checkRemoteExemptionForDate(req.user._id, todayStr);
    res.json({
      config: GEOFENCE_CONFIG,
      remoteExemption: remoteExemption
        ? {
            hasExemption: true,
            leaveType: remoteExemption.leaveType,
            reason: remoteExemption.reason,
          }
        : { hasExemption: false },
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi khi tải cấu hình định vị GPS: ' + err.message });
  }
};

// @desc    Update Geofence Configuration (Admin / HR / Demo calibration)
// @route   PUT /api/attendance/geofence-config
const updateGeofenceConfig = async (req, res) => {
  try {
    await loadGeofenceConfigFromDB();
    const { officeName, latitude, longitude, radiusMeters, strictEnforcement } = req.body;
    if (officeName !== undefined && String(officeName).trim()) {
      GEOFENCE_CONFIG.officeName = String(officeName).trim();
    }
    if (latitude !== undefined && !Number.isNaN(Number(latitude))) {
      GEOFENCE_CONFIG.latitude = Number(Number(latitude).toFixed(6));
    }
    if (longitude !== undefined && !Number.isNaN(Number(longitude))) {
      GEOFENCE_CONFIG.longitude = Number(Number(longitude).toFixed(6));
    }
    if (radiusMeters !== undefined && !Number.isNaN(Number(radiusMeters))) {
      GEOFENCE_CONFIG.radiusMeters = Math.max(20, Math.min(5000, Number(radiusMeters)));
    }
    if (strictEnforcement !== undefined) {
      GEOFENCE_CONFIG.strictEnforcement = Boolean(strictEnforcement);
    }

    await saveGeofenceConfigToDB(GEOFENCE_CONFIG);

    res.json({
      message: 'Cập nhật cấu hình định vị GPS văn phòng thành công!',
      config: GEOFENCE_CONFIG,
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi khi cập nhật cấu hình GPS: ' + err.message });
  }
};

const getDeepFaceErrorMessage = (err, fallbackMessage) => {
  return err.response?.data?.detail || err.response?.data?.message || fallbackMessage;
};

// Helper: Get today's date string in Vietnam timezone (YYYY-MM-DD)
const getVNDateString = (date = new Date()) => {
  return date.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
};

// Helper: Get current hour in Vietnam timezone
const getVNHour = (date = new Date()) => {
  return parseInt(date.toLocaleTimeString('en-US', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', hour12: false }));
};

// Helper: Check if user has company-wide HR or Accounting scope
const checkCompanyScope = (user) => {
  if (!user) return { isHR: false, isAccounting: false };
  if (user.role === 'admin') return { isHR: true, isAccounting: true };
  const deptName = user.department?.name || (typeof user.department === 'string' ? user.department : '');
  const lower = deptName.toLowerCase();
  const isHR =
    Boolean(user.permissions?.includes('manage_hr')) ||
    (user.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự') || lower.includes('human resource')));
  const isAccounting =
    Boolean(user.permissions?.includes('manage_salary')) ||
    (user.role === 'manager' && (deptName === 'Accounting' || lower.includes('kế toán') || lower.includes('accounting')));
  return { isHR, isAccounting };
};

// Xác thực bằng chứng Active Liveness (chống ảnh tĩnh / ảnh điện thoại ở tầng API)
const validateActiveLivenessProof = (proof) => {
  if (!proof || typeof proof !== 'object' || proof.verified !== true) {
    return {
      valid: false,
      message:
        'Chưa vượt qua bước xác thực thực thể sống (Active Liveness)! Vui lòng dùng khuôn mặt thật và thực hiện đúng thao tác chống giả mạo trước camera.',
    };
  }

  const allowedTypes = ['blink', 'head_turn', 'mouth_open'];
  if (!allowedTypes.includes(proof.challengeType)) {
    return { valid: false, message: 'Loại thử thách chống giả mạo (Active Liveness) không hợp lệ.' };
  }

  const frames = Number(proof.framesAnalyzed || 0);
  const duration = Number(proof.durationMs || 0);
  if (frames < 3 || duration < 150 || duration > 15000) {
    return {
      valid: false,
      message: 'Dữ liệu kiểm tra thực thể sống không hợp lệ (nghi vấn ảnh tĩnh / giả mạo request). Vui lòng thử lại.',
    };
  }

  if (proof.challengeType === 'blink') {
    const earDrop = Number(proof.earDrop || 0);
    const minEar = Number(proof.minEar || 1);
    if (earDrop < 0.032 && minEar > 0.215) {
      return {
        valid: false,
        message: 'Phát hiện nghi vấn giả mạo! Không ghi nhận phản xạ nháy mắt sinh học hợp lệ.',
      };
    }
  } else if (proof.challengeType === 'head_turn') {
    const yawDelta = Number(proof.yawDelta || 0);
    if (yawDelta < 0.17) {
      return {
        valid: false,
        message: 'Phát hiện nghi vấn giả mạo (ảnh 2D)! Không ghi nhận góc xoay khuôn mặt 3D hợp lệ.',
      };
    }
  } else if (proof.challengeType === 'mouth_open') {
    const marDelta = Number(proof.marDelta || 0);
    if (marDelta < 0.105) {
      return {
        valid: false,
        message: 'Phát hiện nghi vấn giả mạo! Không ghi nhận chuyển động cơ miệng tự nhiên.',
      };
    }
  }

  return { valid: true };
};

// @desc    Check-in
// @route   POST /api/attendance/check-in
const checkIn = async (req, res) => {
  const tBackendStart = performance.now();
  try {
    const { method, image, fullFrameImage, challengeFrameImage, livenessProof, qrData, location } = req.body;
    let analyzeData = {};
    const stageTimings = {};

    // Stage 9: Query employee embedding data from DB
    const tDbUserStart = performance.now();
    const user = await User.findById(req.user._id);
    stageTimings.db_user_query_ms = Number((performance.now() - tDbUserStart).toFixed(2));
    if (!user || !user.isActive) {
      return res.status(403).json({ message: 'Tài khoản đã bị vô hiệu hóa.' });
    }

    // Kiểm tra vị trí định vị GPS & Hàng rào địa lý (Geofencing)
    const todayForGeo = getVNDateString(new Date());
    const geoEval = await evaluateGeofenceLocation(user._id, todayForGeo, location);
    if (!geoEval.allowed) {
      return res.status(400).json({
        message: geoEval.reason,
        locationError: true,
        locationData: geoEval.locationData,
      });
    }

    if (method === 'face') {
      if (!image) {
        return res.status(400).json({ message: 'Dữ liệu khuôn mặt không hợp lệ.' });
      }
      if (livenessProof) {
        const livenessCheck = validateActiveLivenessProof(livenessProof);
        if (!livenessCheck.valid) {
          return res.status(403).json({ message: livenessCheck.message, antiSpoofBlocked: true });
        }
      }
      if (!user.faceEmbedding || user.faceEmbedding.length === 0) {
        return res.status(400).json({ message: 'Bạn chưa đăng ký khuôn mặt. Vui lòng đăng ký trước khi chấm công.' });
      }

      // Stage 4: Backend request reception & preprocessing check (log payload size only, never raw image)
      stageTimings.payload_kb = Number((Buffer.byteLength(image, 'utf8') / 1024).toFixed(2));

      // Stage 6, 7, 8: Extract face vector from the image via DeepFace FastAPI service
      let faceVector;
      const axios = require('axios');
      const tDeepFaceStart = performance.now();
      try {
        const response = await axios.post('http://127.0.0.1:8000/represent', {
          image_base64: image,
          full_image_base64: fullFrameImage || null,
          challenge_image_base64: challengeFrameImage || null,
          analyze: true
        });
        stageTimings.backend_to_fastapi_roundtrip_ms = Number((performance.now() - tDeepFaceStart).toFixed(2));
        if (response.data.timings) {
          stageTimings.fastapi = response.data.timings;
        }
        faceVector = response.data.embedding;

        if (response.data.emotion) analyzeData.emotion = response.data.emotion;
        if (response.data.age) analyzeData.age = response.data.age;
        if (response.data.gender) analyzeData.gender = response.data.gender;
        if (response.data.emotion_confidence !== undefined) stageTimings.emotion_confidence = response.data.emotion_confidence;
        if (response.data.emotion_scores) stageTimings.emotion_scores = response.data.emotion_scores;
        if (response.data.antispoof_score !== undefined) stageTimings.antispoof_score = response.data.antispoof_score;
      } catch (err) {
        stageTimings.backend_to_fastapi_roundtrip_ms = Number((performance.now() - tDeepFaceStart).toFixed(2));
        console.error(`[DeepFace CheckIn] Error after ${stageTimings.backend_to_fastapi_roundtrip_ms}ms:`, err.response?.data || err.message);
        const statusCode = err.response?.status === 403 ? 403 : 400;
        return res.status(statusCode).json({
          message: getDeepFaceErrorMessage(err, 'Không nhận diện được khuôn mặt. Vui lòng đảm bảo ánh sáng đủ và nhìn thẳng vào camera.')
        });
      }

      // Stage 10: Cosine distance 1:1 verification
      const tVerifyStart = performance.now();
      const result = verifyUserFace(faceVector, user);
      stageTimings.cosine_verify_ms = Number((performance.now() - tVerifyStart).toFixed(2));
      stageTimings.cosine_distance = Number(result.distance.toFixed(4));
      stageTimings.backend_total_ms = Number((performance.now() - tBackendStart).toFixed(2));

      console.log(`[CheckIn Timing] user=${user.employeeCode || user._id} | payload=${stageTimings.payload_kb}KB | dbQuery=${stageTimings.db_user_query_ms}ms | fastApiRoundtrip=${stageTimings.backend_to_fastapi_roundtrip_ms}ms | cosineVerify=${stageTimings.cosine_verify_ms}ms | dist=${stageTimings.cosine_distance} | verified=${result.verified}`);

      if (!result.verified) {
        if (result.reason === 'invalid_dimension') {
          return res.status(400).json({
            message: 'Dữ liệu khuôn mặt đã đăng ký thuộc định dạng cũ (không phải 512 chiều). Vui lòng xóa và đăng ký lại Face ID mới.'
          });
        }
        return res.status(400).json({
          message: `Khuôn mặt không khớp với tài khoản của bạn (Độ lệch Cosine: ${Number.isFinite(result.distance) ? result.distance.toFixed(3) : 'N/A'}). Vui lòng nhìn thẳng vào camera hoặc đăng ký lại Face ID nếu đổi thiết bị/ánh sáng.`
        });
      }
      console.log(`[CheckIn] Face verified: ${user.name} (distance: ${result.distance.toFixed(4)})`);
    } else if (method === 'qr') {
      if (!qrData) return res.status(400).json({ message: 'Vui lòng quét mã QR cá nhân hợp lệ.' });
      const qrVerify = await verifyUserQRData(qrData, user, User);
      if (!qrVerify.valid) {
        return res.status(qrVerify.code === 'WRONG_USER' ? 403 : 400).json({ message: qrVerify.message });
      }
      console.log(`[CheckIn] QR verified: ${user.name} (${user.employeeCode || user._id})`);
    } else {
      return res.status(400).json({ message: 'Phương thức chấm công không hợp lệ.' });
    }

    const now = new Date();
    const todayStr = getVNDateString(now);
    const schedule = resolveScheduleForDate(todayStr);

    // Handle forgotten checkouts for previous dates
    const openAttendances = await Attendance.find({ userId: user._id, checkOut: null, status: { $ne: 'incomplete' } });
    for (const oldAtt of openAttendances) {
      if (oldAtt.date !== todayStr) {
        oldAtt.status = 'incomplete';
        oldAtt.note = (oldAtt.note ? oldAtt.note + ' | ' : '') + 'Quên check-out ngày cũ.';
        await oldAtt.save();
      }
    }

    // Check if already checked in for today
    const existingAttendance = await Attendance.findOne({ userId: user._id, date: todayStr });
    if (existingAttendance) {
      if (!existingAttendance.checkOut) {
        return res.status(400).json({ message: 'Nhân viên đã check-in.' });
      } else {
        return res.status(400).json({ message: 'Bạn đã hoàn thành lượt chấm công hôm nay.' });
      }
    }

    // Determine late status based on schedule
    let lateMinutes = 0;
    let status = 'present';

    if (schedule.isWorkingDay && schedule.startTime) {
      const { isLate, minutesDiff } = checkIsLate(now, todayStr, schedule.startTime, schedule.gracePeriodMinutes || 5, false);
      if (isLate && minutesDiff > 0) {
        lateMinutes = minutesDiff;
        status = 'late';
      }
    }

    // Re-check right before insert to narrow race window, and rely on unique index { userId: 1, date: 1 }
    const duplicateCheck = await Attendance.findOne({ userId: user._id, date: todayStr });
    if (duplicateCheck) {
      return res.status(400).json({ message: 'Nhân viên đã check-in.' });
    }

    const attendance = await Attendance.create({
      userId: user._id,
      date: todayStr,
      checkIn: now,
      method: method,
      status: status,
      lateMinutes: lateMinutes,
      checkInLocation: geoEval.locationData,
      ...analyzeData
    });

    const populatedAttendance = await Attendance.findById(attendance._id)
      .populate('userId', 'name email department position avatar');

    // Emit Socket.IO event
    const io = req.app.get('io');
    if (io) {
      io.emit('attendance:new', {
        type: 'check-in',
        attendance: populatedAttendance,
      });
    }

    const dayDesc = schedule.isHoliday ? 'Ngày lễ' : (schedule.isOff ? 'Chủ nhật' : schedule.dayName);
    stageTimings.backend_total_ms = Number((performance.now() - tBackendStart).toFixed(2));
    return res.status(201).json({
      message: `Check-in thành công (${dayDesc})`,
      attendance: populatedAttendance,
      timings: stageTimings,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Bạn đã chấm công hôm nay.' });
    }
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Check-out
// @route   POST /api/attendance/check-out
const checkOut = async (req, res) => {
  const tBackendStart = performance.now();
  try {
    const { method, image, fullFrameImage, challengeFrameImage, livenessProof, qrData, location } = req.body;
    const stageTimings = {};

    const tDbUserStart = performance.now();
    const user = await User.findById(req.user._id);
    stageTimings.db_user_query_ms = Number((performance.now() - tDbUserStart).toFixed(2));
    if (!user || !user.isActive) {
      return res.status(403).json({ message: 'Tài khoản đã bị vô hiệu hóa.' });
    }

    // Kiểm tra vị trí định vị GPS & Hàng rào địa lý (Geofencing) khi Check-out
    const todayForGeo = getVNDateString(new Date());
    const geoEval = await evaluateGeofenceLocation(user._id, todayForGeo, location);
    if (!geoEval.allowed) {
      return res.status(400).json({
        message: geoEval.reason,
        locationError: true,
        locationData: geoEval.locationData,
      });
    }

    let checkoutAnalyzeData = {};

    if (method === 'face') {
      if (!image) return res.status(400).json({ message: 'Dữ liệu khuôn mặt không hợp lệ.' });
      if (livenessProof) {
        const livenessCheck = validateActiveLivenessProof(livenessProof);
        if (!livenessCheck.valid) {
          return res.status(403).json({ message: livenessCheck.message, antiSpoofBlocked: true });
        }
      }
      if (!user.faceEmbedding || user.faceEmbedding.length === 0) return res.status(400).json({ message: 'Bạn chưa đăng ký khuôn mặt.' });

      stageTimings.payload_kb = Number((Buffer.byteLength(image, 'utf8') / 1024).toFixed(2));

      let faceVector;
      const axios = require('axios');
      const tDeepFaceStart = performance.now();
      try {
        const response = await axios.post('http://127.0.0.1:8000/represent', {
          image_base64: image,
          full_image_base64: fullFrameImage || null,
          challenge_image_base64: challengeFrameImage || null,
          analyze: true
        });
        stageTimings.backend_to_fastapi_roundtrip_ms = Number((performance.now() - tDeepFaceStart).toFixed(2));
        if (response.data.timings) {
          stageTimings.fastapi = response.data.timings;
        }
        faceVector = response.data.embedding;
        if (response.data.emotion) checkoutAnalyzeData.emotion = response.data.emotion;
        if (response.data.emotion_confidence !== undefined) stageTimings.emotion_confidence = response.data.emotion_confidence;
        if (response.data.emotion_scores) stageTimings.emotion_scores = response.data.emotion_scores;
        if (response.data.antispoof_score !== undefined) stageTimings.antispoof_score = response.data.antispoof_score;
      } catch (err) {
        stageTimings.backend_to_fastapi_roundtrip_ms = Number((performance.now() - tDeepFaceStart).toFixed(2));
        const statusCode = err.response?.status === 403 ? 403 : 400;
        return res.status(statusCode).json({ message: getDeepFaceErrorMessage(err, 'Không nhận diện được khuôn mặt.') });
      }

      const tVerifyStart = performance.now();
      const result = verifyUserFace(faceVector, user);
      stageTimings.cosine_verify_ms = Number((performance.now() - tVerifyStart).toFixed(2));
      stageTimings.cosine_distance = Number(result.distance.toFixed(4));
      console.log(`[CheckOut Timing] user=${user.employeeCode || user._id} | payload=${stageTimings.payload_kb}KB | dbQuery=${stageTimings.db_user_query_ms}ms | fastApiRoundtrip=${stageTimings.backend_to_fastapi_roundtrip_ms}ms | cosineVerify=${stageTimings.cosine_verify_ms}ms | dist=${stageTimings.cosine_distance} | verified=${result.verified}`);
      if (!result.verified) {
        if (result.reason === 'invalid_dimension') {
          return res.status(400).json({
            message: 'Dữ liệu khuôn mặt đã đăng ký thuộc định dạng cũ (không phải 512 chiều). Vui lòng xóa và đăng ký lại Face ID mới.'
          });
        }
        return res.status(400).json({
          message: `Khuôn mặt không khớp với tài khoản của bạn (Độ lệch Cosine: ${Number.isFinite(result.distance) ? result.distance.toFixed(3) : 'N/A'}).`
        });
      }
    } else if (method === 'qr') {
      if (!qrData) return res.status(400).json({ message: 'Vui lòng quét mã QR cá nhân hợp lệ.' });
      const qrVerify = await verifyUserQRData(qrData, user, User);
      if (!qrVerify.valid) {
        return res.status(qrVerify.code === 'WRONG_USER' ? 403 : 400).json({ message: qrVerify.message });
      }
      console.log(`[CheckOut] QR verified: ${user.name} (${user.employeeCode || user._id})`);
    } else {
      return res.status(400).json({ message: 'Phương thức không hợp lệ.' });
    }

    // Find the currently open attendance record, or today's record (to allow re-checkout during live demos)
    const todayStr = getVNDateString(new Date());
    let attendance = await Attendance.findOne({ userId: user._id, checkOut: null, status: { $ne: 'incomplete' } })
      .sort({ checkIn: -1 });

    if (!attendance) {
      attendance = await Attendance.findOne({ userId: user._id, date: todayStr });
    }

    if (!attendance) {
      return res.status(404).json({ message: 'Bạn chưa thực hiện Check-in (Vào ca) hôm nay. Vui lòng chọn tab "Vào ca (Check-in)" trước khi Tan ca.' });
    }

    const schedule = resolveScheduleForDate(attendance.date);
    const now = new Date();

    if (schedule.isWorkingDay && schedule.endTime) {
      const shiftEnd = getShiftDateTime(attendance.date, schedule.endTime, false);
      // Handle forgot checkout: if checkout is > 12 hours after scheduled end
      if (shiftEnd && now.getTime() > shiftEnd.getTime() + 12 * 3600 * 1000) {
        attendance.status = 'incomplete';
        attendance.note = (attendance.note ? attendance.note + ' | ' : '') + 'Quá hạn check-out.';
        await attendance.save();
        return res.status(400).json({ message: 'Lượt chấm công trước đó đã hết hạn và bị đánh dấu Thiếu giờ.' });
      }

      attendance.checkOut = now;
      attendance.workingMinutes = calculateWorkingMinutes(
        attendance.checkIn,
        now,
        {
          startTime: schedule.startTime,
          endTime: schedule.endTime,
          breakStartTime: schedule.breakStartTime,
          breakEndTime: schedule.breakEndTime
        },
        attendance.date
      );

      // Calculate early leave
      if (shiftEnd) {
        const earlyLeaveDiffMs = shiftEnd.getTime() - now.getTime();
        attendance.earlyLeaveMinutes = earlyLeaveDiffMs > 0 ? Math.floor(earlyLeaveDiffMs / 60000) : 0;
      }

      // Calculate Valid OT if there is an approved OT Request
      const otRequest = await OvertimeRequest.findOne({ user: user._id, date: attendance.date, status: 'approved' });
      if (otRequest && shiftEnd) {
        const reqStart = getOTDateTime(otRequest.date, otRequest.requestedStartTime, schedule);
        const reqEnd = getOTDateTime(otRequest.date, otRequest.requestedEndTime, schedule);
        const plannedMins = reqStart && reqEnd && reqEnd > reqStart
          ? Math.round((reqEnd.getTime() - reqStart.getTime()) / 60000)
          : 0;
        const computedValid = calculateValidOTMinutes(reqStart, reqEnd, now, shiftEnd, attendance.checkIn);
        otRequest.validOtMinutes = computedValid > 0 ? computedValid : (otRequest.validOtMinutes || plannedMins);
        otRequest.actualStartTime = shiftEnd > reqStart ? shiftEnd : reqStart;
        otRequest.actualEndTime = now;
        await otRequest.save();
      }
    } else {
      // Sunday or Holiday check-out
      attendance.checkOut = now;
      attendance.workingMinutes = Math.max(0, Math.floor((now.getTime() - attendance.checkIn.getTime()) / 60000));
      attendance.earlyLeaveMinutes = 0;

      const otRequest = await OvertimeRequest.findOne({ user: user._id, date: attendance.date, status: 'approved' });
      if (otRequest) {
        const reqStart = getOTDateTime(otRequest.date, otRequest.requestedStartTime, null);
        const reqEnd = getOTDateTime(otRequest.date, otRequest.requestedEndTime, null);
        const plannedMins = reqStart && reqEnd && reqEnd > reqStart
          ? Math.round((reqEnd.getTime() - reqStart.getTime()) / 60000)
          : 0;
        const computedValid = calculateValidOTMinutes(reqStart, reqEnd, now, null, attendance.checkIn);
        otRequest.validOtMinutes = computedValid > 0 ? computedValid : (otRequest.validOtMinutes || plannedMins);
        otRequest.actualStartTime = attendance.checkIn > reqStart ? attendance.checkIn : reqStart;
        otRequest.actualEndTime = now;
        await otRequest.save();
      }
    }

    if (!attendance.emotion && typeof checkoutAnalyzeData !== 'undefined' && checkoutAnalyzeData.emotion) {
      attendance.emotion = checkoutAnalyzeData.emotion;
    }
    attendance.checkOutLocation = geoEval.locationData;

    await attendance.save();

    const populatedAttendance = await Attendance.findById(attendance._id)
      .populate('userId', 'name email department position avatar');
    const responseAttendance = populatedAttendance ? populatedAttendance.toObject() : attendance.toObject();
    if (typeof checkoutAnalyzeData !== 'undefined' && checkoutAnalyzeData.emotion) {
      responseAttendance.emotion = checkoutAnalyzeData.emotion;
    }

    const io = req.app.get('io');
    if (io) {
      io.emit('attendance:new', {
        type: 'check-out',
        attendance: responseAttendance,
      });
    }

    stageTimings.backend_total_ms = Number((performance.now() - tBackendStart).toFixed(2));
    return res.json({
      message: `Check-out thành công cho ${user.name}`,
      attendance: responseAttendance,
      timings: stageTimings,
    });

  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get attendance records
// @route   GET /api/attendance
const getAttendance = async (req, res) => {
  try {
    const { startDate, endDate, userId, method, page = 1, limit = 20 } = req.query;
    const query = {};

    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    } else if (startDate) {
      query.date = { $gte: startDate };
    } else if (endDate) {
      query.date = { $lte: endDate };
    }

    if (userId) query.userId = userId;
    if (method) query.method = method;

    // Manager constraints (Line Manager & Accounting Manager are scoped to their own department; only HR Manager and Admin monitor company-wide attendance)
    const { isHR } = checkCompanyScope(req.user);
    if (req.user && req.user.role === 'manager' && !isHR) {
      const userDeptId = req.user.department?._id || req.user.department;
      const departmentUsers = await User.find({ department: userDeptId }).select('_id');
      const departmentUserIds = departmentUsers.map(u => u._id);

      if (query.userId) {
        if (!departmentUserIds.some(id => id.toString() === query.userId.toString())) {
          return res.status(403).json({ message: 'Không có quyền truy cập dữ liệu chấm công của phòng ban khác.' });
        }
      } else {
        query.userId = { $in: departmentUserIds };
      }
    }

    const total = await Attendance.countDocuments(query);
    const records = await Attendance.find(query)
      .populate({
        path: 'userId',
        select: 'name email employeeCode department position avatar',
        populate: { path: 'department', select: 'name' }
      })
      .populate('shift')
      .sort({ date: -1, checkIn: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({
      records,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get current user's attendance
// @route   GET /api/attendance/my
const getMyAttendance = async (req, res) => {
  try {
    const { startDate, endDate, page = 1, limit = 20 } = req.query;
    const query = { userId: req.user._id };

    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    }

    const total = await Attendance.countDocuments(query);
    const records = await Attendance.find(query)
      .populate('shift')
      .sort({ date: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    res.json({
      records,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get today's attendance
// @route   GET /api/attendance/today
const getTodayAttendance = async (req, res) => {
  try {
    const today = getVNDateString();
    let userQuery = { role: { $in: ['employee', 'manager'] }, isActive: true };
    const attendanceQuery = { date: today };

    const { isHR } = checkCompanyScope(req.user);
    if (req.user && req.user.role === 'manager' && !isHR) {
      userQuery.department = req.user.department?._id || req.user.department;
      const departmentUsers = await User.find(userQuery).select('_id');
      const departmentUserIds = departmentUsers.map(u => u._id);
      attendanceQuery.userId = { $in: departmentUserIds };
    }

    const records = await Attendance.find(attendanceQuery)
      .populate({
        path: 'userId',
        select: 'name email department position avatar',
        populate: { path: 'department', select: 'name' }
      })
      .populate('shift')
      .sort({ checkIn: -1 });

    const totalEmployees = await User.countDocuments(userQuery);
    const presentCount = records.length;
    const lateCount = records.filter(r => r.status === 'late').length;

    const schedule = resolveScheduleForDate(today);
    const absentCount = schedule.isWorkingDay ? Math.max(0, totalEmployees - presentCount) : 0;

    res.json({
      records,
      stats: {
        totalEmployees,
        presentCount,
        lateCount,
        absentCount,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Export attendance as CSV
// @route   GET /api/attendance/export
const exportAttendance = async (req, res) => {
  try {
    const { startDate, endDate, method } = req.query;
    const query = {};

    if (method) query.method = method;
    if (startDate && endDate) {
      query.date = { $gte: startDate, $lte: endDate };
    }

    const { isHR } = checkCompanyScope(req.user);
    if (req.user && req.user.role === 'manager' && !isHR) {
      const userDeptId = req.user.department?._id || req.user.department;
      const departmentUsers = await User.find({ department: userDeptId }).select('_id');
      query.userId = { $in: departmentUsers.map(u => u._id) };
    }

    const records = await Attendance.find(query)
      .populate({
        path: 'userId',
        select: 'name email department',
        populate: { path: 'department', select: 'name' }
      })
      .populate('shift')
      .sort({ date: -1 });

    let csv = 'Tên,Email,Phòng ban,Ngày,Giờ vào,Giờ ra,Phương thức,Trạng thái\n';
    records.forEach(r => {
      const deptName = r.userId?.department?.name || (typeof r.userId?.department === 'string' ? r.userId.department : '');
      csv += `"${r.userId?.name || ''}","${r.userId?.email || ''}","${deptName}","${r.date}","${r.checkIn ? new Date(r.checkIn).toLocaleTimeString('vi-VN') : ''}","${r.checkOut ? new Date(r.checkOut).toLocaleTimeString('vi-VN') : ''}","${r.method}","${r.status}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename=attendance-report.csv');
    res.send('\uFEFF' + csv);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Admin manually update attendance record (with Audit Trail - UC-33)
// @route   PUT /api/attendance/:id
const updateAttendance = async (req, res) => {
  try {
    const { checkIn, checkOut, status, note, reason } = req.body;
    const attendance = await Attendance.findById(req.params.id);

    if (!attendance) {
      return res.status(404).json({ message: 'Không tìm thấy bản ghi chấm công.' });
    }

    const { isHR } = checkCompanyScope(req.user);
    if (req.user && req.user.role === 'manager' && !isHR) {
      const targetUser = await User.findById(attendance.userId);
      const userDeptId = req.user.department?._id || req.user.department;
      const targetDeptId = targetUser?.department?._id || targetUser?.department;
      if (String(targetDeptId) !== String(userDeptId)) {
        return res.status(403).json({ message: 'Không có quyền truy cập dữ liệu của nhân viên này.' });
      }
    }

    const oldCheckIn = attendance.checkIn;
    const oldCheckOut = attendance.checkOut;
    const oldStatus = attendance.status;

    if (checkIn !== undefined) attendance.checkIn = checkIn ? new Date(checkIn) : null;
    if (checkOut !== undefined) {
      attendance.checkOut = checkOut ? new Date(checkOut) : null;
      
      const schedule = resolveScheduleForDate(attendance.date);
      const otRequest = await OvertimeRequest.findOne({ user: attendance.userId, date: attendance.date, status: 'approved' });
      
      if (otRequest) {
        if (!attendance.checkOut) {
          otRequest.validOtMinutes = 0;
          otRequest.actualStartTime = null;
          otRequest.actualEndTime = null;
        } else {
          const shiftEnd = schedule.isWorkingDay && schedule.endTime ? getShiftDateTime(otRequest.date, schedule.endTime, false) : null;
          const reqStart = getOTDateTime(otRequest.date, otRequest.requestedStartTime, schedule);
          const reqEnd = getOTDateTime(otRequest.date, otRequest.requestedEndTime, schedule);
          
          otRequest.validOtMinutes = calculateValidOTMinutes(reqStart, reqEnd, attendance.checkOut, shiftEnd, attendance.checkIn);
          otRequest.actualStartTime = (shiftEnd && shiftEnd > reqStart) ? shiftEnd : (attendance.checkIn || reqStart);
          otRequest.actualEndTime = attendance.checkOut;
        }
        await otRequest.save();
      }
    }

    // Recalculate workingMinutes, lateMinutes, earlyLeaveMinutes whenever checkIn or checkOut changes
    if (checkIn !== undefined || checkOut !== undefined) {
      const schedule = resolveScheduleForDate(attendance.date);
      if (attendance.checkIn && schedule.isWorkingDay && schedule.startTime) {
        const lateCheck = checkIsLate(
          attendance.checkIn,
          attendance.date,
          schedule.startTime,
          schedule.gracePeriodMinutes || 0,
          false
        );
        attendance.lateMinutes = lateCheck.isLate ? Math.max(0, lateCheck.minutesDiff) : 0;
      } else {
        attendance.lateMinutes = 0;
      }

      if (attendance.checkIn && attendance.checkOut) {
        attendance.workingMinutes = calculateWorkingMinutes(attendance.checkIn, attendance.checkOut, schedule, attendance.date);
        let earlyLeaveMinutes = 0;
        if (schedule.isWorkingDay && schedule.endTime) {
          const shiftEnd = getShiftDateTime(attendance.date, schedule.endTime, false);
          if (attendance.checkOut < shiftEnd) {
            const diffMins = Math.floor((shiftEnd - attendance.checkOut) / 60000);
            if (diffMins >= 1) earlyLeaveMinutes = diffMins;
          }
        }
        attendance.earlyLeaveMinutes = earlyLeaveMinutes;
      } else {
        attendance.workingMinutes = 0;
        attendance.earlyLeaveMinutes = 0;
      }

      if (status === undefined) {
        attendance.status = attendance.lateMinutes > 0 ? 'late' : 'present';
      }
    }
    
    if (status !== undefined) attendance.status = status;
    if (note !== undefined) attendance.note = note;

    await attendance.save();

    // UC-33: Create immutable audit trail entry
    try {
      await AttendanceAuditLog.create({
        attendanceId: attendance._id,
        userId: attendance.userId,
        modifiedBy: req.user._id,
        oldCheckIn,
        newCheckIn: attendance.checkIn,
        oldCheckOut,
        newCheckOut: attendance.checkOut,
        oldStatus,
        newStatus: attendance.status,
        reason: reason || 'Điều chỉnh thủ công từ bảng quản trị'
      });
    } catch (auditErr) {
      console.error('Audit trail logging error:', auditErr);
    }

    const populatedAttendance = await Attendance.findById(attendance._id)
      .populate('userId', 'name email department position avatar');
    res.json({
      message: 'Cập nhật chấm công và ghi nhận Audit Trail thành công',
      attendance: populatedAttendance
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get attendance audit trail history (UC-33)
// @route   GET /api/attendance/audit-trail
const getAuditTrail = async (req, res) => {
  try {
    const filter = {};
    if (req.query.attendanceId) {
      filter.attendanceId = req.query.attendanceId;
    }
    if (req.query.userId) {
      filter.userId = req.query.userId;
    }

    const { isHR } = checkCompanyScope(req.user);
    if (req.user && req.user.role === 'manager' && !isHR) {
      const userDeptId = req.user.department?._id || req.user.department;
      const departmentUsers = await User.find({ department: userDeptId }).select('_id');
      const departmentUserIds = departmentUsers.map(u => u._id);
      if (filter.userId) {
        if (!departmentUserIds.some(id => id.toString() === filter.userId.toString())) {
          return res.status(403).json({ message: 'Không có quyền truy cập dữ liệu của phòng ban khác.' });
        }
      } else {
        filter.userId = { $in: departmentUserIds };
      }
    }

    const logs = await AttendanceAuditLog.find(filter)
      .populate('modifiedBy', 'name email role')
      .populate('userId', 'name email employeeCode department position')
      .populate('attendanceId', 'date method')
      .sort({ createdAt: -1 })
      .limit(100);

    res.json(logs);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Reset today's attendance record for current user (for repeated thesis demo)
// @route   DELETE /api/attendance/today-reset
const resetMyTodayAttendance = async (req, res) => {
  try {
    const todayStr = getVNDateString(new Date());
    const deleted = await Attendance.findOneAndDelete({
      userId: req.user._id,
      date: todayStr,
    });
    res.json({
      message: deleted
        ? 'Đã làm mới lượt chấm công hôm nay! Bạn có thể thực hiện Check-in và Check-out lại từ đầu.'
        : 'Hôm nay chưa có dữ liệu chấm công, bạn có thể Check-in ngay.',
    });
  } catch (err) {
    res.status(500).json({ message: 'Lỗi khi làm mới lượt chấm công hôm nay: ' + err.message });
  }
};

module.exports = {
  checkIn,
  checkOut,
  getAttendance,
  getMyAttendance,
  getTodayAttendance,
  exportAttendance,
  updateAttendance,
  getAuditTrail,
  getGeofenceConfig,
  updateGeofenceConfig,
  resetMyTodayAttendance,
};

