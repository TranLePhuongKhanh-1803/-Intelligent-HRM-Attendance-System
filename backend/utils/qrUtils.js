const QRCode = require('qrcode');
const crypto = require('crypto');

const QR_PREFIX = 'HRMQR';
const QR_VERSION = 'v1';

const getSigningSecret = () => {
  return process.env.JWT_SECRET || 'hrm_attendance_qr_fallback_secret';
};

// Generate a unique cryptographic QR token for an employee
const generateQRToken = () => {
  return crypto.randomBytes(24).toString('hex');
};

// Compute short HMAC-SHA256 signature to prevent forged QR payloads
const computeQRSignature = (userId, employeeCode, qrToken) => {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${QR_PREFIX}|${QR_VERSION}|${userId}|${employeeCode || ''}|${qrToken}`)
    .digest('hex')
    .slice(0, 16);
};

// Build compact signed QR payload (low density -> fast & reliable camera scanning)
const buildQRPayload = (user) => {
  const uid = String(user._id);
  const code = String(user.employeeCode || '').trim().toUpperCase();
  const token = String(user.qrToken || '');
  const sig = computeQRSignature(uid, code, token);
  return `${QR_PREFIX}|${QR_VERSION}|${uid}|${code}|${token}|${sig}`;
};

// Generate high-contrast QR code PNG data URI
const generateQRCode = async (data) => {
  try {
    const qrDataUri = await QRCode.toDataURL(data, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
    return qrDataUri;
  } catch (error) {
    throw new Error('Không thể tạo mã QR: ' + error.message);
  }
};

/**
 * Ensure the given Mongoose User document has a persistent personal qrToken & qrCode.
 * Pass forceRotate=true to invalidate the old QR code and issue a new one.
 */
const ensureUserQRCode = async (user, { forceRotate = false } = {}) => {
  if (!user) throw new Error('Không tìm thấy người dùng để khởi tạo mã QR.');

  const needsNewToken = forceRotate || !user.qrToken;
  if (needsNewToken) {
    user.qrToken = generateQRToken();
  }

  const payload = buildQRPayload(user);

  // Always regenerate image if token rotated, missing, or previously not generated
  if (needsNewToken || !user.qrCode || !String(user.qrCode).startsWith('data:image/')) {
    user.qrCode = await generateQRCode(payload);
    await user.save({ validateBeforeSave: false });
  }

  return {
    qrToken: user.qrToken,
    qrCode: user.qrCode,
    qrPayload: payload,
  };
};

/**
 * Parse raw scanned QR text into structured fields.
 * Supports:
 * 1) Signed compact format: HRMQR|v1|<userId>|<employeeCode>|<qrToken>|<sig>
 * 2) JSON format: { uid/userId, token/qrToken, code }
 * 3) Raw qrToken hex string (legacy fallback)
 */
const parseQRPayload = (rawData) => {
  if (!rawData || typeof rawData !== 'string') return null;
  const trimmed = rawData.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith(`${QR_PREFIX}|`)) {
    const parts = trimmed.split('|');
    if (parts.length !== 6) return null;
    const [prefix, version, uid, code, token, sig] = parts;
    if (prefix !== QR_PREFIX || version !== QR_VERSION || !uid || !token || !sig) {
      return null;
    }
    return { format: 'signed', uid, code, token, sig };
  }

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      const token = parsed.token || parsed.qrToken;
      if (!token) return null;
      return {
        format: 'json',
        uid: parsed.uid || parsed.userId || null,
        code: parsed.code || parsed.employeeCode || '',
        token: String(token),
        sig: parsed.sig || null,
      };
    } catch {
      return null;
    }
  }

  // Legacy plain token fallback (48-64 hex chars)
  if (/^[a-f0-9]{32,128}$/i.test(trimmed)) {
    return { format: 'raw', uid: null, code: '', token: trimmed, sig: null };
  }

  return null;
};

/**
 * Strictly verify scanned qrData against the authenticated user.
 */
const verifyUserQRData = async (rawQrData, currentUser, UserModel) => {
  const parsed = parseQRPayload(rawQrData);
  if (!parsed) {
    return {
      valid: false,
      code: 'INVALID_FORMAT',
      message: 'Mã QR không đúng định dạng của hệ thống chấm công HRM.',
    };
  }

  if (parsed.format === 'signed') {
    const expectedSig = computeQRSignature(parsed.uid, parsed.code, parsed.token);
    if (parsed.sig !== expectedSig) {
      return {
        valid: false,
        code: 'INVALID_SIGNATURE',
        message: 'Chữ ký bảo mật mã QR không hợp lệ hoặc đã bị chỉnh sửa.',
      };
    }
  }

  // Check if QR belongs to a different user (prevent buddy punching)
  if (parsed.uid && String(parsed.uid) !== String(currentUser._id)) {
    return {
      valid: false,
      code: 'WRONG_USER',
      message: 'Mã QR này thuộc về tài khoản nhân viên khác! Bạn chỉ được dùng mã QR cá nhân của chính mình.',
    };
  }

  if (!currentUser.qrToken) {
    return {
      valid: false,
      code: 'NO_USER_QR',
      message: 'Tài khoản của bạn chưa khởi tạo mã QR cá nhân. Vui lòng mở mục "Xem mã QR của tôi" để tạo mã trước.',
    };
  }

  if (parsed.token !== currentUser.qrToken) {
    // Check whether this token belongs to another employee in DB for clearer message
    if (UserModel) {
      const otherOwner = await UserModel.findOne({ qrToken: parsed.token }).select('_id name employeeCode').lean();
      if (otherOwner && String(otherOwner._id) !== String(currentUser._id)) {
        return {
          valid: false,
          code: 'WRONG_USER',
          message: `Mã QR này thuộc về nhân viên ${otherOwner.name} (${otherOwner.employeeCode || 'khác'}). Không thể chấm công hộ bằng mã QR của người khác!`,
        };
      }
    }
    return {
      valid: false,
      code: 'TOKEN_MISMATCH',
      message: 'Mã QR không khớp hoặc đã hết hiệu lực do bạn vừa làm mới mã QR. Vui lòng tải lại mã QR mới nhất.',
    };
  }

  return { valid: true, parsed };
};

module.exports = {
  generateQRToken,
  generateQRCode,
  buildQRPayload,
  ensureUserQRCode,
  parseQRPayload,
  verifyUserQRData,
};
