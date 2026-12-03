const jwt = require('jsonwebtoken');
const User = require('../models/User');

const { generateNextEmployeeCode, buildFallbackEmployeeCode, ensureStandardizedEmployeeCodes } = require('../utils/employeeCodeUtils');
const { ensureUserQRCode } = require('../utils/qrUtils');

const getDeepFaceErrorMessage = (err, fallbackMessage) => {
  return err.response?.data?.detail || err.response?.data?.message || fallbackMessage;
};

// Generate JWT token
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRE || '7d',
  });
};

// @desc    Login user
// @route   POST /api/auth/login
const login = async (req, res) => {
  try {
    await ensureStandardizedEmployeeCodes(User);
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Vui lòng nhập email và mật khẩu.' });
    }

    const emailNormalized = email.toLowerCase().trim();
    const user = await User.findOne({ email: emailNormalized })
      .select('+password')
      .populate('department', 'name')
      .populate('position', 'name');

    if (!user) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng.' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Email hoặc mật khẩu không đúng.' });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        message: 'Tài khoản của bạn đã bị khóa hoặc ngừng hoạt động. Vui lòng liên hệ Quản trị viên.'
      });
    }

    const Contract = require('../models/Contract');
    const activeContract = await Contract.findOne({ user: user._id, status: 'Active' })
      .sort({ startDate: -1 })
      .lean();

    const token = generateToken(user._id);
    res.json({
      token,
      user: {
        _id: user._id,
        employeeCode: user.employeeCode || buildFallbackEmployeeCode(user),
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        position: user.position,
        phone: user.phone || '',
        address: user.address || '',
        avatar: user.avatar || '',
        basicSalary: activeContract?.basicSalary || user.basicSalary || 8000000,
        leaveQuota: user.leaveQuota ?? 15,
        contractType: activeContract?.contractType || '1 Year',
        contractNumber: activeContract?.contractNumber || '',
        bankName: user.bankName || '',
        bankAccountNo: user.bankAccountNo || '',
        bankAccountName: user.bankAccountName || '',
        hasFaceData: user.faceEmbedding && user.faceEmbedding.length > 0,
        permissions: user.permissions || [],
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Register new user (admin only creates via employee mgmt)
// @route   POST /api/auth/register
const register = async (req, res) => {
  try {
    const { name, email, password, role, department, position, phone } = req.body;
    const finalDepartment = department || 'IT';

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email đã tồn tại trong hệ thống.' });
    }

    const employeeCode = await generateNextEmployeeCode({ User, department: finalDepartment, createdAt: new Date() });

    const user = await User.create({
      name,
      email,
      password,
      role: role || 'employee',
      employeeCode,
      department: finalDepartment,
      position,
      phone,
    });
    await ensureUserQRCode(user);

    const token = generateToken(user._id);
    res.status(201).json({
      token,
      user: {
        _id: user._id,
        employeeCode: user.employeeCode,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        position: user.position,
        bankName: user.bankName || '',
        bankAccountNo: user.bankAccountNo || '',
        bankAccountName: user.bankAccountName || '',
        hasFaceData: user.faceEmbedding && user.faceEmbedding.length > 0,
        permissions: user.permissions || [],
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
const getMe = async (req, res) => {
  try {
    await ensureStandardizedEmployeeCodes(User);
    const user = await User.findById(req.user._id)
      .populate('department', 'name code')
      .populate('position', 'name code baseAllowance');
    const Contract = require('../models/Contract');
    const activeContract = await Contract.findOne({ user: user._id, status: 'Active' })
      .sort({ startDate: -1 })
      .lean();

    res.json({
      _id: user._id,
      employeeCode: user.employeeCode || buildFallbackEmployeeCode(user),
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      position: user.position,
      phone: user.phone,
      address: user.address,
      avatar: user.avatar,
      basicSalary: activeContract?.basicSalary || user.basicSalary || 8000000,
      leaveQuota: user.leaveQuota ?? 15,
      contractType: activeContract?.contractType || '1 Year',
      contractNumber: activeContract?.contractNumber || '',
      bankName: user.bankName || '',
      bankAccountNo: user.bankAccountNo || '',
      bankAccountName: user.bankAccountName || '',
      hasFaceData: user.faceEmbedding && user.faceEmbedding.length > 0,
      hasQrCode: Boolean(user.qrToken && user.qrCode),
      permissions: user.permissions || [],
      createdAt: user.createdAt,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update current user's face embedding (supports multi-sample with DeepFace)
// @route   PUT /api/auth/me/face
// Body: { image: "base64..." }          — single sample
//    or: { images: ["base64...", ...] }  — multiple samples (recommended)
const updateMyFace = async (req, res) => {
  try {
    const { image, images } = req.body;

    let imagesToProcess = [];
    if (images && Array.isArray(images) && images.length > 0) {
      imagesToProcess = images;
    } else if (image && typeof image === 'string') {
      imagesToProcess = [image];
    } else {
      return res.status(400).json({ message: 'Dữ liệu hình ảnh khuôn mặt không hợp lệ.' });
    }

    const axios = require('axios');
    let flatEmbedding = [];
    let sampleList = [];

    // Extract embeddings using FastAPI DeepFace service
    for (const imgBase64 of imagesToProcess) {
      try {
        const response = await axios.post('http://127.0.0.1:8000/represent', {
          image_base64: imgBase64
        });
        const embedding = response.data.embedding;
        if (!Array.isArray(embedding) || embedding.length !== 512) {
          return res.status(500).json({ message: 'Lỗi cấu trúc mô hình từ server AI (Yêu cầu 512 chiều).' });
        }
        flatEmbedding.push(...embedding);
        sampleList.push(embedding);
      } catch (err) {
        console.error("[DeepFace] Error extracting face:", err.response?.data || err.message);
        return res.status(400).json({
          message: getDeepFaceErrorMessage(err, 'Không thể nhận diện khuôn mặt trong ảnh cung cấp. Vui lòng thử lại.')
        });
      }
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    // Check for duplicate face: ensure this face doesn't belong to another user
    const { checkDuplicateFace } = require('../utils/faceUtils');
    const allUsers = await User.find({ isActive: true, faceEmbedding: { $exists: true, $ne: [] } });

    for (const sample of sampleList) {
      const duplicate = checkDuplicateFace(sample, allUsers, req.user._id);
      if (duplicate) {
        return res.status(400).json({
          message: `Khuôn mặt này đã tồn tại trong hệ thống. Mỗi khuôn mặt chỉ được đăng ký cho một tài khoản.`
        });
      }
    }

    user.faceEmbedding = flatEmbedding;
    await user.save();

    res.json({ message: `Đã lưu ${sampleList.length} mẫu khuôn mặt thành công bằng DeepFace.` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Delete current user's face embedding
// @route   DELETE /api/auth/me/face
const deleteMyFace = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    user.faceEmbedding = [];
    await user.save();

    res.json({ message: 'Đã xóa dữ liệu khuôn mặt thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update current user profile
// @route   PUT /api/auth/me
const updateMe = async (req, res) => {
  try {
    const { name, email, phone, address, avatar, bankName, bankAccountNo, bankAccountName, password, currentPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    if (email && email !== user.email) {
      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(400).json({ message: 'Email đã được sử dụng bởi tài khoản khác.' });
      }
      user.email = email;
    }

    if (name !== undefined) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (address !== undefined) user.address = address;
    if (avatar !== undefined) user.avatar = avatar;
    if (bankName !== undefined) user.bankName = bankName;
    if (bankAccountNo !== undefined) user.bankAccountNo = bankAccountNo;
    if (bankAccountName !== undefined) user.bankAccountName = bankAccountName;
    if (password) {
      if (!currentPassword) {
        return res.status(400).json({ message: 'Vui lòng nhập mật khẩu hiện tại.' });
      }
      const isMatch = await user.matchPassword(currentPassword);
      if (!isMatch) {
        return res.status(401).json({ message: 'Mật khẩu hiện tại không đúng.' });
      }
      if (password.length < 6) {
        return res.status(400).json({ message: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
      }
      user.password = password;
    }

    await user.save();

    res.json({
      _id: user._id,
      employeeCode: user.employeeCode || buildFallbackEmployeeCode(user),
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      position: user.position,
      phone: user.phone,
      address: user.address,
      avatar: user.avatar,
      bankName: user.bankName || '',
      bankAccountNo: user.bankAccountNo || '',
      bankAccountName: user.bankAccountName || '',
      permissions: user.permissions || [],
      createdAt: user.createdAt,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Request password reset OTP (UC-03)
// @route   POST /api/auth/forgot-password
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Vui lòng cung cấp địa chỉ Email.' });
    }

    const emailNormalized = email.toLowerCase().trim();
    const user = await User.findOne({ email: emailNormalized });

    if (!user) {
      return res.status(404).json({ message: 'Email không tồn tại trong hệ thống.' });
    }

    if (!user.isActive) {
      return res.status(403).json({ message: 'Tài khoản của bạn đã bị vô hiệu hóa. Vui lòng liên hệ bộ phận Nhân sự.' });
    }

    // Generate 6-digit cryptographic OTP
    const crypto = require('crypto');
    const otp = crypto.randomInt(100000, 999999).toString();
    const otpHash = crypto.createHash('sha256').update(otp).digest('hex');

    // OTP valid for 10 minutes (per specification)
    user.resetPasswordOTP = otpHash;
    user.resetPasswordExpire = Date.now() + 10 * 60 * 1000;
    await user.save({ validateBeforeSave: false });

    // Console output for development / local testing
    console.log(`[AUTH OTP] Mã OTP đặt lại mật khẩu cho ${user.email}: ${otp} (Hiệu lực: 10 phút)`);

    const hasSmtpCredentials = Boolean(
      process.env.SMTP_USER &&
      process.env.SMTP_PASS &&
      process.env.SMTP_PASS.trim().length > 0
    );
    const isDemoEmail = user.email.endsWith('@hrm.com');

    // Nếu là email thật (VD: @gmail.com) và đã cấu hình SMTP_USER + SMTP_PASS -> Gửi email thật qua Gmail SMTP
    if (!isDemoEmail && hasSmtpCredentials) {
      try {
        const { sendOtpEmail } = require('../utils/emailUtils');
        await sendOtpEmail({
          to: user.email,
          userName: user.name,
          otp,
        });
        return res.json({
          message: `Mã xác thực OTP gồm 6 chữ số đã được gửi tới hộp thư ${user.email} (hiệu lực trong 10 phút).`,
        });
      } catch (mailError) {
        console.error('[SMTP OTP ERROR]:', mailError.message);
        return res.status(500).json({
          message: `Không thể gửi email OTP tới ${user.email}. Vui lòng kiểm tra cấu hình SMTP_PASS (Mật khẩu ứng dụng Gmail 16 ký tự). Chi tiết: ${mailError.message}`
        });
      }
    }

    // Nếu tài khoản thuộc tên miền mẫu (@hrm.com) hoặc chưa điền SMTP_PASS,
    // hiển thị mã OTP 6 số trong thông báo hướng dẫn để Giảng viên / Người kiểm thử nhập tay vào ô xác thực.
    res.json({
      message: `Mã xác thực OTP gồm 6 chữ số đã được khởi tạo. (Mã OTP kiểm thử cho ${user.email}: ${otp} — Hiệu lực 10 phút)`,
      demoOtpHint: otp
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// Track failed OTP attempts in memory to prevent 6-digit OTP brute-forcing
const otpAttemptMap = new Map();

// @desc    Reset password using OTP (UC-03)
// @route   POST /api/auth/reset-password
const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ Email, mã OTP và Mật khẩu mới.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Mật khẩu mới phải chứa ít nhất 6 ký tự.' });
    }

    const emailNormalized = email.toLowerCase().trim();
    const attempts = otpAttemptMap.get(emailNormalized) || 0;
    if (attempts >= 5) {
      await User.updateOne(
        { email: emailNormalized },
        { $set: { resetPasswordOTP: null, resetPasswordExpire: null } }
      );
      otpAttemptMap.delete(emailNormalized);
      return res.status(429).json({
        message: 'Bạn đã nhập sai OTP quá 5 lần. Mã OTP đã bị hủy để bảo mật, vui lòng yêu cầu mã mới.'
      });
    }

    const crypto = require('crypto');
    const otpHash = crypto.createHash('sha256').update(String(otp).trim()).digest('hex');

    const user = await User.findOne({
      email: emailNormalized,
      resetPasswordOTP: otpHash,
      resetPasswordExpire: { $gt: Date.now() },
    }).select('+resetPasswordOTP +resetPasswordExpire');

    if (!user) {
      otpAttemptMap.set(emailNormalized, attempts + 1);
      return res.status(400).json({ message: 'Mã xác thực OTP không chính xác hoặc đã hết hiệu lực (10 phút).' });
    }

    otpAttemptMap.delete(emailNormalized);

    // Set new password (pre-save hook will hash it with Bcrypt)
    user.password = newPassword;
    user.resetPasswordOTP = null;
    user.resetPasswordExpire = null;
    await user.save();

    res.json({ message: 'Đổi mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get (or auto-generate) current user's personal attendance QR code
// @route   GET /api/auth/me/qr
const getMyQRCode = async (req, res) => {
  try {
    await ensureStandardizedEmployeeCodes(User);
    const user = await User.findById(req.user._id)
      .populate('department', 'name code')
      .populate('position', 'name code');

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    if (!user.employeeCode) {
      user.employeeCode = buildFallbackEmployeeCode(user);
    }

    const { qrCode, qrPayload } = await ensureUserQRCode(user, { forceRotate: false });

    res.json({
      qrCode,
      qrPayload,
      employeeCode: user.employeeCode,
      name: user.name,
      email: user.email,
      department: user.department?.name || (typeof user.department === 'string' ? user.department : 'Chưa phân bổ'),
      position: user.position?.name || (typeof user.position === 'string' ? user.position : ''),
      updatedAt: user.updatedAt,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khởi tạo mã QR cá nhân: ' + error.message });
  }
};

// @desc    Regenerate (rotate) current user's personal attendance QR code (invalidates old QR)
// @route   POST /api/auth/me/qr/regenerate
const regenerateMyQRCode = async (req, res) => {
  try {
    const user = await User.findById(req.user._id)
      .populate('department', 'name code')
      .populate('position', 'name code');

    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy người dùng.' });
    }

    if (!user.employeeCode) {
      user.employeeCode = buildFallbackEmployeeCode(user);
    }

    const { qrCode, qrPayload } = await ensureUserQRCode(user, { forceRotate: true });

    res.json({
      message: 'Đã làm mới mã QR cá nhân thành công! Mã QR cũ đã bị vô hiệu hóa.',
      qrCode,
      qrPayload,
      employeeCode: user.employeeCode,
      name: user.name,
      email: user.email,
      department: user.department?.name || (typeof user.department === 'string' ? user.department : 'Chưa phân bổ'),
      position: user.position?.name || (typeof user.position === 'string' ? user.position : ''),
      updatedAt: new Date(),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi làm mới mã QR cá nhân: ' + error.message });
  }
};

module.exports = {
  login,
  register,
  getMe,
  updateMyFace,
  deleteMyFace,
  updateMe,
  forgotPassword,
  resetPassword,
  getMyQRCode,
  regenerateMyQRCode,
};
