const padSequence = (value, length = 4) => String(value).padStart(length, '0');

const getShortYear = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  const fullYear = Number.isNaN(d.getTime()) ? new Date().getFullYear() : d.getFullYear();
  return String(fullYear).slice(-2);
};

/**
 * Chuẩn Mã Nhân Viên Doanh Nghiệp (Ý tưởng 1):
 * Định dạng: NV + 2 số cuối năm gia nhập + 4 chữ số thứ tự tăng dần (VD: NV260001, NV260002)
 * Độc lập với phòng ban để khi luân chuyển phòng ban mã định danh vẫn cố định suốt vòng đời nhân sự.
 */
const buildEmployeeCode = ({ year, sequence }) => {
  const yy = String(year || new Date().getFullYear()).slice(-2);
  return `NV${yy}${padSequence(sequence, 4)}`;
};

const isStandardEnterpriseCode = (code) => {
  if (!code || typeof code !== 'string') return false;
  return /^NV\d{6}$/.test(code.trim().toUpperCase());
};

const buildFallbackEmployeeCode = (user) => {
  if (user?.employeeCode && isStandardEnterpriseCode(user.employeeCode)) {
    return user.employeeCode.trim().toUpperCase();
  }
  const yy = getShortYear(user?.createdAt);
  if (user?._id) {
    const hexTail = String(user._id).slice(-4);
    const numericVal = (parseInt(hexTail, 16) % 9000) + 1000;
    return `NV${yy}${padSequence(numericVal, 4)}`;
  }
  return `NV${yy}0001`;
};

const generateNextEmployeeCode = async ({ User, createdAt }) => {
  const yy = getShortYear(createdAt);
  const prefix = `NV${yy}`;
  const regex = new RegExp(`^${prefix}(\\d{4})$`, 'i');

  const existingUsers = await User.find({
    employeeCode: { $regex: `^${prefix}\\d{4}$`, $options: 'i' },
  })
    .select('employeeCode')
    .lean();

  let maxSeq = 0;
  for (const u of existingUsers) {
    const match = String(u.employeeCode || '').match(regex);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!Number.isNaN(num) && num > maxSeq) {
        maxSeq = num;
      }
    }
  }

  let nextSeq = maxSeq + 1;
  for (let attempt = 0; attempt < 100; attempt++) {
    const candidate = buildEmployeeCode({ year: yy, sequence: nextSeq + attempt });
    const exists = await User.exists({ employeeCode: candidate });
    if (!exists) return candidate;
  }

  throw new Error('Không thể tạo mã nhân viên mới. Vui lòng thử lại.');
};

let hasSyncedLegacyCodes = false;

/**
 * Tự động chuẩn hóa toàn bộ mã nhân viên cũ (GEN-2026-..., IT-2026-..., hoặc rỗng)
 * sang định dạng chuẩn doanh nghiệp NV260001, NV260002... theo thứ tự ngày vào làm.
 */
const ensureStandardizedEmployeeCodes = async (User) => {
  if (hasSyncedLegacyCodes) return;
  try {
    const legacyOrMissing = await User.countDocuments({
      $or: [
        { employeeCode: { $exists: false } },
        { employeeCode: null },
        { employeeCode: '' },
        { employeeCode: { $regex: '^(GEN|IT|HR|ACC|MKT)-', $options: 'i' } },
      ],
    });

    if (legacyOrMissing === 0) {
      hasSyncedLegacyCodes = true;
      return;
    }

    const allUsers = await User.find({})
      .select('_id employeeCode createdAt')
      .sort({ createdAt: 1, _id: 1 })
      .lean();

    const usedCodes = new Set();
    const seqByYear = {};

    // Ghi nhận trước những nhân viên đã có mã chuẩn NVxxxxxx
    for (const u of allUsers) {
      const code = String(u.employeeCode || '').trim().toUpperCase();
      if (/^NV\d{6}$/.test(code)) {
        usedCodes.add(code);
        const yy = code.slice(2, 4);
        const seq = parseInt(code.slice(4), 10);
        if (!seqByYear[yy] || seq > seqByYear[yy]) {
          seqByYear[yy] = seq;
        }
      }
    }

    let Payslip = null;
    try {
      Payslip = require('../models/Payslip');
    } catch (_) {
      // ignore if Payslip model not loaded
    }

    for (const u of allUsers) {
      const currentCode = String(u.employeeCode || '').trim().toUpperCase();
      const isLegacy = !currentCode || /^(GEN|IT|HR|ACC|MKT)-/i.test(currentCode);
      if (!isLegacy) continue;

      const yy = getShortYear(u.createdAt);
      let nextSeq = (seqByYear[yy] || 0) + 1;
      let newCode = `NV${yy}${padSequence(nextSeq, 4)}`;
      while (usedCodes.has(newCode)) {
        nextSeq += 1;
        newCode = `NV${yy}${padSequence(nextSeq, 4)}`;
      }

      seqByYear[yy] = nextSeq;
      usedCodes.add(newCode);

      await User.updateOne({ _id: u._id }, { $set: { employeeCode: newCode } });
      if (Payslip) {
        await Payslip.updateMany({ userId: u._id }, { $set: { employeeCode: newCode } });
      }
    }

    hasSyncedLegacyCodes = true;
  } catch (err) {
    console.error('[EmployeeCodeSync] Lỗi chuẩn hóa mã nhân viên:', err.message);
  }
};

module.exports = {
  buildEmployeeCode,
  buildFallbackEmployeeCode,
  generateNextEmployeeCode,
  ensureStandardizedEmployeeCodes,
  isStandardEnterpriseCode,
};
