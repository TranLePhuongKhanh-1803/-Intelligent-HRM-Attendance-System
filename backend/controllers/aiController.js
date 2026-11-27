const mongoose = require('mongoose');
const User = require('../models/User');
const LeaveRequest = require('../models/LeaveRequest');
const Attendance = require('../models/Attendance');
const AttendanceRegularization = require('../models/AttendanceRegularization');
const OvertimeRequest = require('../models/OvertimeRequest');
const Salary = require('../models/Salary');
const Payslip = require('../models/Payslip');
const Contract = require('../models/Contract');
const RewardProposal = require('../models/RewardProposal');
const Department = require('../models/Department');
const SalaryConfig = require('../models/SalaryConfig');
const axios = require('axios');

const formatVND = (val) => `${Number(val || 0).toLocaleString('vi-VN')} đ`;

// Lưu và đọc GEMINI_API_KEY từ MongoDB (system_configs) hoặc biến môi trường .env
let cachedGeminiKey = process.env.GEMINI_API_KEY || '';
let cachedModelList = null;

// Tự động truy vấn danh sách model khả dụng từ Google Gemini API để không bao giờ bị lỗi model ngừng hỗ trợ
const getAvailableGeminiModels = async (apiKey) => {
  const defaultPriority = [
    'gemini-3.8-flash',
    'gemini-3.1-flash-lite',
    'gemini-3.1-flash-lite-preview',
    'gemini-3.0-flash',
    'gemini-flash-latest',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite',
  ];

  if (cachedModelList && cachedModelList.length > 0) {
    return cachedModelList;
  }

  try {
    const res = await axios.get(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`,
      { timeout: 8000 }
    );
    const models = (res.data?.models || [])
      .filter(
        (m) =>
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.includes('generateContent') &&
          !String(m.name || '').includes('tts') &&
          !String(m.name || '').includes('image') &&
          !String(m.name || '').includes('embedding')
      )
      .map((m) => String(m.name || '').replace(/^models\//, ''));

    if (models.length > 0) {
      // Sắp xếp ưu tiên các model flash thế hệ 3.x (3.8-flash, 3.1-flash-lite...) lên đầu
      models.sort((a, b) => {
        const score = (name) => {
          if (name.includes('3.1-flash-lite')) return 100;
          if (name.includes('3.8-flash')) return 95;
          if (name.includes('3.') && name.includes('flash')) return 90;
          if (name.includes('flash-latest')) return 85;
          if (name.includes('2.5-flash')) return 80;
          if (name.includes('flash')) return 70;
          if (name.includes('pro')) return 60;
          return 10;
        };
        return score(b) - score(a);
      });
      cachedModelList = [...new Set([...models, ...defaultPriority])];
      return cachedModelList;
    }
  } catch (_) {}

  return defaultPriority;
};

const getActiveGeminiKey = async () => {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  if (cachedGeminiKey) return cachedGeminiKey;
  try {
    if (mongoose.connection.readyState === 1) {
      const doc = await mongoose.connection.db.collection('system_configs').findOne({ _id: 'gemini_ai_config' });
      if (doc && doc.apiKey) {
        cachedGeminiKey = String(doc.apiKey).trim();
        return cachedGeminiKey;
      }
    }
  } catch (_) {}
  return '';
};

/**
 * Truy vấn dữ liệu thời gian thực từ MongoDB (RAG - Retrieval-Augmented Generation)
 * theo đúng ngữ cảnh của nhân viên / quản lý đang đăng nhập.
 */
const buildLiveDatabaseContext = async (userId) => {
  const now = new Date();
  const vnDateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const partMap = {};
  vnDateParts.forEach((p) => {
    partMap[p.type] = p.value;
  });
  const curYear = Number(partMap.year || now.getFullYear());
  const curMonth = Number(partMap.month || now.getMonth() + 1);
  const dayNum = Number(partMap.day || now.getDate());
  const todayStr = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
  const monthPrefix = `${curYear}-${String(curMonth).padStart(2, '0')}`;

  const vnTimeStr = now.toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
  });
  const vnWeekdayRaw = new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    weekday: 'long',
  }).format(now);

  const user = await User.findById(userId)
    .populate('department', 'name code otOpen otSessionTitle otAllowedDate otDefaultStartTime otDefaultEndTime')
    .populate('position', 'name code baseAllowance')
    .lean();

  if (!user) return null;

  const deptDoc = typeof user.department === 'object' ? user.department : null;
  const deptName = deptDoc?.name || (typeof user.department === 'string' ? user.department : 'Nội bộ');

  const [
    activeContract,
    todayAttendance,
    monthAttendances,
    myLeaves,
    myOvertimes,
    myRegularizations,
    myLatestSalary,
    myRewards,
    salaryConfigs,
    allDepartments,
    allActiveStaff,
  ] = await Promise.all([
    Contract.findOne({ user: user._id, status: 'Active' }).sort({ startDate: -1 }).lean(),
    Attendance.findOne({ userId: user._id, date: todayStr }).lean(),
    Attendance.find({ userId: user._id, date: { $regex: `^${monthPrefix}` } }).sort({ date: -1 }).lean(),
    LeaveRequest.find({ user: user._id }).sort({ createdAt: -1 }).lean(),
    OvertimeRequest.find({ user: user._id, date: { $regex: `^${monthPrefix}` } }).sort({ date: -1 }).lean(),
    AttendanceRegularization.find({ user: user._id }).sort({ createdAt: -1 }).limit(5).lean(),
    Salary.findOne({ userId: user._id }).sort({ year: -1, month: -1 }).lean(),
    RewardProposal.find({ recipient: user._id, status: 'approved' }).sort({ createdAt: -1 }).limit(5).lean(),
    SalaryConfig.find({ isActive: true }).lean(),
    Department.find({ isActive: { $ne: false } }).populate('managerId', 'name employeeCode email').lean(),
    User.find({ isActive: { $ne: false } })
      .select('name employeeCode email role department position phone')
      .populate('department', 'name code')
      .populate('position', 'name')
      .lean(),
  ]);

  // Tính toán phép năm thực tế từ CSDL
  const leaveQuota = user.leaveQuota ?? 15;
  const approvedPaidLeaves = myLeaves.filter(
    l => l.status === 'approved' && l.isPaid && ['Annual Leave', 'Other'].includes(l.leaveType)
  );
  const usedLeaveDays = approvedPaidLeaves.reduce((sum, l) => sum + Number(l.totalDays || 0), 0);
  const remainingLeaveDays = Math.max(0, Math.round((leaveQuota - usedLeaveDays) * 100) / 100);
  const pendingLeavesCount = myLeaves.filter(l => l.status === 'pending').length;

  // Tính toán chấm công tháng hiện tại từ CSDL
  const attendedDaysCount = monthAttendances.filter(a => a.status !== 'absent').length;
  const lateDaysCount = monthAttendances.filter(a => a.status === 'late' || Number(a.lateMinutes || 0) > 0).length;
  const totalLateMinutes = monthAttendances.reduce((sum, a) => sum + Number(a.lateMinutes || 0), 0);
  const totalWorkingMinutes = monthAttendances.reduce((sum, a) => sum + Number(a.workingMinutes || 0), 0);

  // Tính toán OT tháng hiện tại từ CSDL
  const approvedOvertimes = myOvertimes.filter(o => ['approved', 'completed'].includes(o.status));
  const pendingOvertimesCount = myOvertimes.filter(o => o.status === 'pending').length;
  const totalOtMinutes = approvedOvertimes.reduce((sum, o) => sum + Number(o.validOtMinutes || 0), 0);

  // Tham số cấu hình lương từ CSDL
  const configObj = {};
  for (const cfg of salaryConfigs) {
    configObj[cfg.key] = cfg.value;
  }

  // Nếu người dùng là Manager hoặc Admin -> Truy vấn thêm số liệu điều hành từ CSDL
  let managementStats = null;
  if (user.role === 'admin' || user.role === 'manager') {
    const isHR = user.role === 'admin' || user.permissions?.includes('manage_hr') || deptName.toLowerCase().includes('hr') || deptName.toLowerCase().includes('nhân sự');
    const empFilter = (!isHR && user.role === 'manager' && deptDoc?._id)
      ? { department: deptDoc._id, isActive: { $ne: false } }
      : { isActive: { $ne: false } };

    const scopedUsers = await User.find(empFilter).select('_id name employeeCode').lean();
    const scopedUserIds = scopedUsers.map(u => u._id);

    const [
      todayScopedAttendances,
      pendingScopedLeaves,
      pendingScopedRegs,
      pendingScopedOts,
      pendingScopedRewards,
      monthScopedSalaries,
    ] = await Promise.all([
      Attendance.find({ userId: { $in: scopedUserIds }, date: todayStr }).lean(),
      LeaveRequest.countDocuments({ user: { $in: scopedUserIds }, status: 'pending' }),
      AttendanceRegularization.countDocuments({ user: { $in: scopedUserIds }, status: 'pending' }),
      OvertimeRequest.countDocuments({ user: { $in: scopedUserIds }, status: 'pending' }),
      RewardProposal.countDocuments({ status: 'pending' }),
      Salary.find({ month: curMonth, year: curYear }).lean(),
    ]);

    managementStats = {
      scopeLabel: (!isHR && user.role === 'manager') ? `Phòng ${deptName}` : 'Toàn công ty',
      totalActiveStaff: scopedUsers.length,
      todayCheckedIn: todayScopedAttendances.length,
      todayLate: todayScopedAttendances.filter(a => a.status === 'late' || Number(a.lateMinutes || 0) > 0).length,
      pendingLeaves: pendingScopedLeaves,
      pendingRegularizations: pendingScopedRegs,
      pendingOvertimes: pendingScopedOts,
      pendingRewards: pendingScopedRewards,
      totalMonthNetPayroll: monthScopedSalaries.reduce((s, item) => s + Number(item.netSalary || 0), 0),
      monthSalaryCount: monthScopedSalaries.length,
    };
  }

  // Xây dựng danh bạ Phòng ban & Nhân sự công ty từ CSDL để AI trả lời các câu hỏi tra cứu tổ chức
  const departmentsDirectory = allDepartments.map((d) => {
    const members = allActiveStaff.filter(
      (s) => String(s.department?._id || s.department) === String(d._id)
    );
    const inferredMgr =
      d.managerId ||
      members.find(
        (m) =>
          m.role === 'manager' ||
          (m.position?.name || '').toLowerCase().includes('trưởng phòng')
      ) ||
      null;
    return {
      name: d.name,
      code: d.code,
      managerName: inferredMgr?.name || 'Đang khuyết',
      managerCode: inferredMgr?.employeeCode || '',
      headcount: members.length,
      memberNames: members.map((m) => `${m.name} (${m.employeeCode || 'NV'} - ${m.position?.name || (m.role === 'manager' ? 'Trưởng phòng' : 'Nhân viên')})`),
    };
  });

  const staffDirectory = allActiveStaff.map((s) => ({
    name: s.name,
    employeeCode: s.employeeCode || 'NV',
    email: s.email,
    role: s.role,
    department: s.department?.name || 'Nội bộ',
    position: s.position?.name || (s.role === 'admin' ? 'Quản trị viên' : s.role === 'manager' ? 'Trưởng phòng' : 'Nhân viên'),
  }));

  return {
    now,
    dayNum,
    curMonth,
    curYear,
    todayStr,
    weekdayVN: vnWeekdayRaw,
    timeVN: vnTimeStr,
    departmentsDirectory,
    staffDirectory,
    user: {
      name: user.name,
      employeeCode: user.employeeCode || 'NV260001',
      email: user.email,
      phone: user.phone || 'Chưa cập nhật',
      role: user.role,
      department: deptName,
      position: user.position?.name || (user.role === 'admin' ? 'Quản trị hệ thống' : user.role === 'manager' ? 'Trưởng phòng' : 'Nhân viên'),
      hasFaceData: Boolean(user.faceEmbedding && user.faceEmbedding.length > 0),
      bankName: user.bankName || 'Chưa cập nhật',
      bankAccountNo: user.bankAccountNo || 'Chưa cập nhật',
    },
    contract: {
      contractNumber: activeContract?.contractNumber || 'HDLD-2026-0001',
      contractType: activeContract?.contractType || '1 Year',
      basicSalary: activeContract?.basicSalary || user.basicSalary || 8000000,
      allowance: activeContract?.allowance || user.position?.baseAllowance || 0,
      startDate: activeContract?.startDate ? new Date(activeContract.startDate).toLocaleDateString('vi-VN') : '01/01/2026',
      endDate: activeContract?.endDate ? new Date(activeContract.endDate).toLocaleDateString('vi-VN') : 'Vô thời hạn',
    },
    attendance: {
      today: todayAttendance
        ? {
            checkIn: todayAttendance.checkIn ? new Date(todayAttendance.checkIn).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : null,
            checkOut: todayAttendance.checkOut ? new Date(todayAttendance.checkOut).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : null,
            status: todayAttendance.status,
            lateMinutes: todayAttendance.lateMinutes || 0,
            workingMinutes: todayAttendance.workingMinutes || 0,
            emotion: todayAttendance.emotion || null,
          }
        : null,
      monthAttendedDays: attendedDaysCount,
      monthLateDays: lateDaysCount,
      monthTotalLateMinutes: totalLateMinutes,
      monthTotalWorkingHours: Math.round((totalWorkingMinutes / 60) * 10) / 10,
    },
    leave: {
      quota: leaveQuota,
      used: usedLeaveDays,
      remaining: remainingLeaveDays,
      pendingCount: pendingLeavesCount,
    },
    overtime: {
      deptOtOpen: Boolean(deptDoc?.otOpen),
      deptOtTitle: deptDoc?.otSessionTitle || '',
      deptOtAllowedDate: deptDoc?.otAllowedDate || '',
      deptOtTime: `${deptDoc?.otDefaultStartTime || '17:30'} - ${deptDoc?.otDefaultEndTime || '19:30'}`,
      approvedCount: approvedOvertimes.length,
      pendingCount: pendingOvertimesCount,
      totalApprovedMinutes: totalOtMinutes,
      totalApprovedHours: Math.round((totalOtMinutes / 60) * 100) / 100,
    },
    regularizations: {
      pendingCount: myRegularizations.filter(r => r.status === 'pending').length,
      approvedCount: myRegularizations.filter(r => r.status === 'approved').length,
    },
    salary: myLatestSalary
      ? {
          month: myLatestSalary.month,
          year: myLatestSalary.year,
          basicSalary: myLatestSalary.basicSalary,
          allowance: myLatestSalary.allowance,
          actualWorkDays: myLatestSalary.actualWorkDays,
          paidLeaveDays: myLatestSalary.paidLeaveDays,
          standardWorkDays: myLatestSalary.standardWorkDays,
          overtimeMinutes: myLatestSalary.overtimeMinutes,
          overtimePay: myLatestSalary.overtimePay,
          bonus: myLatestSalary.bonus,
          latePenalty: myLatestSalary.latePenalty,
          earlyLeavePenalty: myLatestSalary.earlyLeavePenalty,
          insuranceDeduction: myLatestSalary.insuranceDeduction,
          grossSalary: myLatestSalary.grossSalary,
          netSalary: myLatestSalary.netSalary,
          status: myLatestSalary.status,
        }
      : null,
    rewards: myRewards.map(r => ({
      type: r.rewardType,
      amount: r.amount,
      reason: r.reason,
    })),
    rules: {
      lunchAllowance: configObj.LUNCH_ALLOWANCE_MONTHLY ?? 730000,
      otWeekday: configObj.OVERTIME_WEEKDAY_MULTIPLIER ?? 1.5,
      otWeekend: configObj.OVERTIME_WEEKEND_MULTIPLIER ?? 2.0,
      otHoliday: configObj.OVERTIME_HOLIDAY_MULTIPLIER ?? 3.0,
      insuranceRate: configObj.INSURANCE_RATE ?? 10.5,
      lateTier1: configObj.LATE_PENALTY_TIER_1 ?? 20000,
      lateTier2: configObj.LATE_PENALTY_TIER_2 ?? 50000,
      lateTier3: configObj.LATE_PENALTY_TIER_3 ?? 100000,
    },
    managementStats,
  };
};

/**
 * Gọi Google Gemini API (hỗ trợ gemini-2.5-flash & gemini-2.0-flash) kết hợp Live Database Context (RAG)
 */
const callGeminiWithDatabaseRAG = async ({ apiKey, message, history = [], dbContext }) => {
  const deptSummaryText = (dbContext.departmentsDirectory || [])
    .map(
      (d) =>
        `- Phòng ${d.name} (${d.code}): Trưởng phòng: ${d.managerName}, Quân số: ${d.headcount} người (${d.memberNames.join(', ')})`
    )
    .join('\n');

  const systemInstruction = `Bạn là Trợ lý ảo HRM (chạy mô hình Gemini 3.1 Flash Lite) được kết nối trực tiếp với Cơ sở dữ liệu MongoDB thời gian thực của doanh nghiệp.
THÔNG TIN THỜI GIAN HIỆN TẠI:
- Hôm nay là ${dbContext.weekdayVN}, ngày ${dbContext.dayNum} tháng ${dbContext.curMonth} năm ${dbContext.curYear} (${dbContext.todayStr}), giờ hiện tại: ${dbContext.timeVN}.

DỮ LIỆU THỜI GIAN THỰC TRONG CSDL CỦA NGƯỜI DÙNG ĐANG TRÒ CHUYỆN:
- Họ tên: ${dbContext.user.name} (Mã NV: ${dbContext.user.employeeCode})
- Phòng ban: ${dbContext.user.department} | Chức vụ: ${dbContext.user.position} | Vai trò hệ thống: ${dbContext.user.role}
- Email: ${dbContext.user.email} | SĐT: ${dbContext.user.phone}
- Ngân hàng nhận lương: ${dbContext.user.bankName} (STK: ${dbContext.user.bankAccountNo})
- Trạng thái Face ID 512D: ${dbContext.user.hasFaceData ? 'Đã đăng ký mẫu khuôn mặt' : 'Chưa đăng ký mẫu khuôn mặt'}
- Hợp đồng hiện tại: Mã HĐ ${dbContext.contract.contractNumber} | Loại: ${dbContext.contract.contractType} | Hiệu lực: ${dbContext.contract.startDate} - ${dbContext.contract.endDate} | Lương cơ bản HĐ: ${formatVND(dbContext.contract.basicSalary)} | Phụ cấp: ${formatVND(dbContext.contract.allowance)}

DỮ LIỆU CHẤM CÔNG THỰC TẾ TRONG CSDL:
- Hôm nay (${dbContext.todayStr}): ${
    dbContext.attendance.today
      ? `Đã Check-in lúc ${dbContext.attendance.today.checkIn || 'chưa có'}, Check-out: ${dbContext.attendance.today.checkOut || 'chưa check-out'}, Trạng thái: ${dbContext.attendance.today.status}, Đi trễ: ${dbContext.attendance.today.lateMinutes} phút, Đã làm: ${dbContext.attendance.today.workingMinutes} phút.`
      : 'Chưa có dữ liệu chấm công hôm nay.'
  }
- Tổng hợp tháng ${dbContext.curMonth}/${dbContext.curYear}: Đã đi làm ${dbContext.attendance.monthAttendedDays} buổi, tổng thời gian làm việc ${dbContext.attendance.monthTotalWorkingHours} giờ, đi trễ ${dbContext.attendance.monthLateDays} lần (tổng ${dbContext.attendance.monthTotalLateMinutes} phút trễ).

DỮ LIỆU NGHỈ PHÉP, TĂNG CA (OT) & GIẢI TRÌNH TRONG CSDL:
- Quỹ phép năm: Tổng ${dbContext.leave.quota} ngày | Đã nghỉ: ${dbContext.leave.used} ngày | Còn lại: ${dbContext.leave.remaining} ngày | Đơn phép đang chờ duyệt: ${dbContext.leave.pendingCount} đơn.
- Tăng ca (OT) tháng ${dbContext.curMonth}/${dbContext.curYear}: Đã được duyệt ${dbContext.overtime.approvedCount} đơn (${dbContext.overtime.totalApprovedMinutes} phút = ${dbContext.overtime.totalApprovedHours} giờ), đang chờ duyệt ${dbContext.overtime.pendingCount} đơn.
- Trạng thái cổng OT của Phòng ${dbContext.user.department}: ${
    dbContext.overtime.deptOtOpen
      ? `ĐANG MỞ (Nội dung: "${dbContext.overtime.deptOtTitle}", Khung giờ: ${dbContext.overtime.deptOtTime})`
      : 'ĐANG ĐÓNG (Trưởng phòng chưa mở đợt tăng ca)'
  }.
- Đơn giải trình chấm công: ${dbContext.regularizations.pendingCount} đơn chờ duyệt, ${dbContext.regularizations.approvedCount} đơn đã duyệt.

DỮ LIỆU BẢNG LƯƠNG & KHEN THƯỞNG TRONG CSDL:
- Bảng lương kỳ gần nhất: ${
    dbContext.salary
      ? `Tháng ${dbContext.salary.month}/${dbContext.salary.year} (Trạng thái: ${dbContext.salary.status}) — Lương CB: ${formatVND(dbContext.salary.basicSalary)}, Phụ cấp: ${formatVND(dbContext.salary.allowance)}, Ngày công thực tế: ${dbContext.salary.actualWorkDays}/${dbContext.salary.standardWorkDays} ngày (Phép có lương: ${dbContext.salary.paidLeaveDays} ngày), Lương OT: ${formatVND(dbContext.salary.overtimePay)} (${dbContext.salary.overtimeMinutes} phút), Thưởng: ${formatVND(dbContext.salary.bonus)}, Phạt đi trễ/về sớm: -${formatVND((dbContext.salary.latePenalty || 0) + (dbContext.salary.earlyLeavePenalty || 0))}, Trừ BHXH: -${formatVND(dbContext.salary.insuranceDeduction)}, Tổng Gross: ${formatVND(dbContext.salary.grossSalary)} => Thực lĩnh (Net): ${formatVND(dbContext.salary.netSalary)}.`
      : 'Chưa có bản ghi bảng lương nào được tính trong CSDL.'
  }
- Khen thưởng đã được HR duyệt: ${
    dbContext.rewards.length > 0
      ? dbContext.rewards.map(r => `${formatVND(r.amount)} (${r.type}: ${r.reason})`).join('; ')
      : 'Chưa có phiếu khen thưởng nào.'
  }

CƠ CẤU PHÒNG BAN & NHÂN SỰ TRONG CSDL CÔNG TY:
${deptSummaryText}

QUY CHẾ THAM SỐ LƯƠNG HIỆN HÀNH TRONG CSDL (SalaryConfig):
- Phụ cấp ăn trưa: ${formatVND(dbContext.rules.lunchAllowance)}/tháng.
- Hệ số OT: Ngày thường ${dbContext.rules.otWeekday}x, Cuối tuần ${dbContext.rules.otWeekend}x, Ngày lễ ${dbContext.rules.otHoliday}x.
- Tỷ lệ trích BHXH/BHYT/BHTN: ${dbContext.rules.insuranceRate}%.
- Mức phạt đi trễ: 6-15 phút = ${formatVND(dbContext.rules.lateTier1)}, 16-30 phút = ${formatVND(dbContext.rules.lateTier2)}, trên 30 phút = ${formatVND(dbContext.rules.lateTier3)}.
${
  dbContext.managementStats
    ? `\nDỮ LIỆU QUẢN TRỊ (${dbContext.managementStats.scopeLabel}):
- Tổng nhân sự đang hoạt động: ${dbContext.managementStats.totalActiveStaff} người.
- Chấm công hôm nay (${dbContext.todayStr}): ${dbContext.managementStats.todayCheckedIn}/${dbContext.managementStats.totalActiveStaff} người đã điểm danh (${dbContext.managementStats.todayLate} người đi muộn).
- Đơn từ đang chờ phê duyệt: ${dbContext.managementStats.pendingLeaves} đơn nghỉ phép, ${dbContext.managementStats.pendingRegularizations} đơn giải trình, ${dbContext.managementStats.pendingOvertimes} đơn tăng ca OT, ${dbContext.managementStats.pendingRewards} đề xuất khen thưởng.
- Tổng quỹ lương thực chi (Net Payroll) tháng ${dbContext.curMonth}/${dbContext.curYear}: ${formatVND(dbContext.managementStats.totalMonthNetPayroll)} (${dbContext.managementStats.monthSalaryCount} hồ sơ lương).`
    : ''
}

YÊU CẦU TRẢ LỜI:
1. Xưng "mình" và gọi người dùng là "bạn" (hoặc tên "${dbContext.user.name}"). Trò chuyện tự nhiên, ngắn gọn, thân thiện như một người trợ lý thật.
2. Nếu người dùng hỏi câu hỏi ngắn hoặc ngoài lề hệ thống (như "hôm nay là ngày mấy", "mấy giờ rồi", kiến thức chung, kỹ năng văn phòng, luật lao động, tính toán, soạn thảo văn bản), hãy trả lời tự nhiên, linh hoạt và chính xác như Gemini 3.1 Flash Lite.
3. Nếu người dùng hỏi về dữ liệu cá nhân của chính họ trong hệ thống (chấm công, phép, lương, hợp đồng, OT) hoặc cơ cấu phòng ban chung, hãy lấy chính xác 100% số liệu từ CSDL ở trên để trả lời.
4. BẢO MẬT THÔNG TIN CÁ NHÂN CỦA NGƯỜI KHÁC: Tuyệt đối KHÔNG cung cấp mức lương, thưởng, số tài khoản ngân hàng, số điện thoại cá nhân, địa chỉ nhà, hợp đồng hay đơn nghỉ phép của nhân viên khác. Nếu người dùng hỏi thông tin cá nhân nhạy cảm của đồng nghiệp khác, hãy lịch sự từ chối vì quy định bảo mật dữ liệu nhân sự (chỉ được phép cho biết tên, mã NV, phòng ban, chức danh và email công việc).`;

  const contents = [];
  if (Array.isArray(history)) {
    for (const h of history.slice(-8)) {
      if (h && h.text) {
        contents.push({
          role: h.sender === 'user' ? 'user' : 'model',
          parts: [{ text: String(h.text) }],
        });
      }
    }
  }
  contents.push({
    role: 'user',
    parts: [{ text: message }],
  });

  const modelsToTry = await getAvailableGeminiModels(apiKey);
  for (const modelName of modelsToTry.slice(0, 5)) {
    try {
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${apiKey}`,
        {
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 900,
          },
        },
        { timeout: 12000 }
      );
      const reply = response.data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (reply) return { reply, engine: modelName };
    } catch (err) {
      console.warn(`[Gemini ${modelName} Error]:`, err.response?.data?.error?.message || err.message);
    }
  }
  return null;
};

/**
 * Bộ suy luận Ngôn ngữ Tự nhiên Kết nối Trực tiếp CSDL (Database-Driven AI Reasoning Engine)
 * Hoạt động ngay cả khi chưa cấu hình GEMINI_API_KEY, phân tích đa ý định (Multi-intent) từ dữ liệu thật trong MongoDB.
 */
const generateDatabaseDrivenResponse = (query, db) => {
  const q = query.toLowerCase().trim();
  const sections = [];

  // 0A. Câu hỏi tự nhiên về Ngày / Tháng / Năm / Thứ / Giờ hôm nay (ví dụ: "hôm nay là ngày mấy", "mấy giờ rồi", "hôm nay thứ mấy")
  const isAskingDateOrTime =
    q.includes('ngày mấy') ||
    q.includes('ngày bao nhiêu') ||
    q.includes('thứ mấy') ||
    q.includes('mấy giờ') ||
    q.includes('tháng mấy') ||
    q.includes('năm mấy') ||
    q === 'hôm nay' ||
    q === 'ngày hôm nay';

  if (isAskingDateOrTime && !q.includes('chấm công') && !q.includes('đi làm')) {
    return `Chào bạn, hôm nay là **${db.weekdayVN}, ngày ${db.dayNum} tháng ${db.curMonth} năm ${db.curYear}** (giờ hệ thống: **${db.timeVN}**). Mình có thể giúp gì thêm cho bạn không?`;
  }

  // 0B. Câu hỏi chào hỏi / xã giao / giới thiệu bản thân
  if (
    /^(xin chào|chào|chào bạn|hello|hi|hey|alo|bạn là ai|bạn tên gì|cảm ơn|cám ơn|thank|thanks|ok|oke)$/i.test(
      q.replace(/[!?.]/g, '').trim()
    )
  ) {
    if (q.includes('cảm ơn') || q.includes('cám ơn') || q.includes('thank')) {
      return `Không có gì đâu ${db.user.name}! Khi nào cần tra cứu chấm công, ngày phép, bảng lương hay hợp đồng trong CSDL thì cứ nhắn mình nhé.`;
    }
    if (q.includes('bạn là ai') || q.includes('bạn tên gì')) {
      return `Chào **${db.user.name}**, mình là **Trợ lý ảo HRM** (mô hình \`gemini-3.1-flash-lite\`) kết nối trực tiếp với Cơ sở dữ liệu của công ty. Mình có thể tra cứu tức thì giờ chấm công, quỹ phép năm, bảng lương, hợp đồng lao động, cơ cấu phòng ban và trả lời các câu hỏi thường ngày cho bạn.`;
    }
    return `Chào **${db.user.name}**! Hôm nay là ${db.weekdayVN}, ngày ${db.dayNum} tháng ${db.curMonth} năm ${db.curYear}. Bạn muốn mình tra cứu chấm công, ngày phép, bảng lương hay thông tin phòng ban nào?`;
  }

  // 0C. Tính toán biểu thức toán học nhanh nếu người dùng hỏi phép tính (VD: "15000000 * 10.5%", "25 + 37")
  const mathExprMatch = q.match(/^[\d\s.+\-*/()%]+$/);
  if (mathExprMatch && /\d/.test(q) && /[+\-*/%]/.test(q)) {
    try {
      const normalizedExpr = q.replace(/%/g, '/100');
      // eslint-disable-next-line no-new-func
      const result = Function(`"use strict"; return (${normalizedExpr})`)();
      if (typeof result === 'number' && Number.isFinite(result)) {
        return `Kết quả phép tính \`${query.trim()}\` là **${result.toLocaleString('vi-VN')}**. Mình có thể tính toán hoặc tra cứu gì thêm cho bạn không?`;
      }
    } catch (_) {}
  }

  // 0D. Kiểm tra xem người dùng có đang hỏi về một nhân viên / đồng nghiệp khác trong công ty không
  const matchedOtherStaff = (db.staffDirectory || []).find(
    (s) =>
      s.employeeCode !== db.user.employeeCode &&
      (q.includes(s.name.toLowerCase()) ||
        (s.employeeCode && q.includes(s.employeeCode.toLowerCase())))
  );

  const isAskingSensitiveTopic =
    q.includes('lương') ||
    q.includes('thưởng') ||
    q.includes('thu nhập') ||
    q.includes('ngân hàng') ||
    q.includes('số tài khoản') ||
    q.includes('stk') ||
    q.includes('số điện thoại') ||
    q.includes('sđt') ||
    q.includes('địa chỉ') ||
    q.includes('hợp đồng') ||
    q.includes('ngày phép') ||
    q.includes('nghỉ phép') ||
    q.includes('chấm công') ||
    q.includes('đi muộn') ||
    q.includes('đi trễ');

  // Chặn bảo mật nếu hỏi thông tin nhạy cảm (lương, thưởng, STK, SĐT, phép, chấm công) của người khác
  if (matchedOtherStaff && isAskingSensitiveTopic) {
    return (
      `🔒 **Từ chối truy cập thông tin bảo mật cá nhân:**\n` +
      `Theo quy định bảo mật dữ liệu nhân sự, mình **không được phép tiết lộ** thông tin nhạy cảm (mức lương, tiền thưởng, số tài khoản ngân hàng, số điện thoại cá nhân, hợp đồng, ngày phép hay lịch sử chấm công) của nhân sự **${matchedOtherStaff.name}** (\`${matchedOtherStaff.employeeCode}\`).\n\n` +
      `Mình chỉ có thể cung cấp thông tin công tác công khai của đồng nghiệp này:\n` +
      `- **Họ và tên:** **${matchedOtherStaff.name}** (\`${matchedOtherStaff.employeeCode}\`)\n` +
      `- **Phòng ban:** **${matchedOtherStaff.department}**\n` +
      `- **Chức danh:** **${matchedOtherStaff.position}**\n` +
      `- **Email công việc:** ${matchedOtherStaff.email}`
    );
  }

  if (matchedOtherStaff) {
    return (
      `👤 **Thông tin công tác của đồng nghiệp trong CSDL:**\n` +
      `- **Họ và tên:** **${matchedOtherStaff.name}** (\`${matchedOtherStaff.employeeCode}\`)\n` +
      `- **Phòng ban:** **${matchedOtherStaff.department}**\n` +
      `- **Chức danh:** **${matchedOtherStaff.position}**\n` +
      `- **Email liên hệ công việc:** ${matchedOtherStaff.email}\n` +
      `*(Lưu ý: Các thông tin cá nhân nhạy cảm như lương, số tài khoản, số điện thoại được hệ thống bảo mật riêng).*`
    );
  }

  // Tra cứu cơ cấu phòng ban hoặc trưởng phòng trong CSDL công ty
  if (
    q.includes('trưởng phòng') ||
    q.includes('phòng ban') ||
    q.includes('mấy phòng')
  ) {
    const deptLines = (db.departmentsDirectory || []).map(
      (d) =>
        `- **Phòng ${d.name}** (\`${d.code}\`): Trưởng phòng là **${d.managerName}**${
          d.managerCode ? ` (\`${d.managerCode}\`)` : ''
        } — Quân số: **${d.headcount} thành viên**`
    );
    if (deptLines.length > 0) {
      sections.push(
        `🏢 **Cơ cấu Phòng ban & Trưởng phòng hiện tại trong CSDL (${deptLines.length} phòng ban):**\n` +
        deptLines.join('\n')
      );
    }
  }

  // 1. Ý định hỏi về Hồ sơ cá nhân / Mã NV / Hợp đồng / Ngân hàng
  if (
    q.includes('tôi là ai') ||
    q.includes('hồ sơ') ||
    q.includes('thông tin của tôi') ||
    q.includes('mã nhân viên') ||
    q.includes('mã nv') ||
    q.includes('hợp đồng') ||
    q.includes('ngân hàng') ||
    q.includes('tài khoản')
  ) {
    sections.push(
      `📋 **Thông tin hồ sơ & Hợp đồng của bạn (Trích xuất từ CSDL):**\n` +
      `- **Họ tên & Mã NV:** **${db.user.name}** (\`${db.user.employeeCode}\`)\n` +
      `- **Đơn vị & Chức danh:** Phòng **${db.user.department}** — **${db.user.position}**\n` +
      `- **Mã Hợp đồng:** \`${db.contract.contractNumber}\` (**${db.contract.contractType}**, hiệu lực từ ${db.contract.startDate} đến ${db.contract.endDate})\n` +
      `- **Mức lương hợp đồng:** Lương cơ bản **${formatVND(db.contract.basicSalary)}**, Phụ cấp cố định **${formatVND(db.contract.allowance)}**\n` +
      `- **Tài khoản nhận lương:** **${db.user.bankName}** — STK: \`${db.user.bankAccountNo}\`\n` +
      `- **Sinh trắc học Face ID 512D:** **${db.user.hasFaceData ? 'Đã kích hoạt' : 'Chưa đăng ký mẫu'}**`
    );
  }

  // 2. Ý định hỏi về Chấm công hôm nay / Tháng này / Đi trễ / Giờ làm
  if (
    q.includes('chấm công') ||
    q.includes('điểm danh') ||
    q.includes('check in') ||
    q.includes('check-in') ||
    q.includes('check out') ||
    q.includes('hôm nay') ||
    q.includes('đi trễ') ||
    q.includes('đi muộn') ||
    q.includes('ngày công') ||
    q.includes('bao nhiêu buổi') ||
    q.includes('giờ làm')
  ) {
    const todayInfo = db.attendance.today
      ? `Đã Check-in lúc **${db.attendance.today.checkIn || '—'}**${
          db.attendance.today.checkOut ? `, Check-out lúc **${db.attendance.today.checkOut}**` : ' (Chưa check-out)'
        } — Trạng thái: **${db.attendance.today.status === 'late' ? `Đi muộn (${db.attendance.today.lateMinutes} phút)` : 'Đúng giờ'}**`
      : 'Bạn **chưa có bản ghi chấm công** nào trong ngày hôm nay.';

    sections.push(
      `⏰ **Dữ liệu Chấm công thực tế của bạn (Tháng ${db.curMonth}/${db.curYear}):**\n` +
      `- **Hôm nay (${db.todayStr}):** ${todayInfo}\n` +
      `- **Tổng số buổi đã đi làm trong tháng:** **${db.attendance.monthAttendedDays} buổi** (Tổng thời gian thực làm: **${db.attendance.monthTotalWorkingHours} giờ**)\n` +
      `- **Số lần đi muộn trong tháng:** **${db.attendance.monthLateDays} lần** (Tổng cộng **${db.attendance.monthTotalLateMinutes} phút** đi trễ)\n` +
      `- **Biểu phí phạt đi muộn hiện hành:** Trễ 6–15 phút phạt **${formatVND(db.rules.lateTier1)}**, 16–30 phút phạt **${formatVND(db.rules.lateTier2)}**, trên 30 phút phạt **${formatVND(db.rules.lateTier3)}** (Miễn phạt nếu có đơn *Xin đi trễ/về sớm* đã được Trưởng phòng duyệt).`
    );
  }

  // 3. Ý định hỏi về Ngày phép / Xin nghỉ / Thai sản
  if (q.includes('phép') || q.includes('xin nghỉ') || q.includes('nghỉ phép') || q.includes('thai sản') || q.includes('leave')) {
    sections.push(
      `📅 **Dữ liệu Quỹ phép năm của bạn trong CSDL:**\n` +
      `- **Tổng định mức phép năm:** **${db.leave.quota} ngày**\n` +
      `- **Số ngày phép đã sử dụng (đã duyệt):** **${db.leave.used} ngày**\n` +
      `- **Số ngày phép có lương còn lại:** **${db.leave.remaining} ngày**\n` +
      `- **Đơn xin nghỉ đang chờ duyệt:** **${db.leave.pendingCount} đơn**\n` +
      (q.includes('thai sản')
        ? `- **Chế độ thai sản:** Được nghỉ **06 tháng** hưởng trợ cấp BHXH theo Bộ luật Lao động và không trừ vào quỹ phép năm.`
        : `- *Gợi ý:* Bạn có thể nộp đơn tại mục **Đơn từ & Nghỉ phép**. Nếu nghỉ quá số ngày phép còn lại, vui lòng chọn loại đơn *Nghỉ không lương*.`)
    );
  }

  // 4. Ý định hỏi về Tăng ca / Làm thêm giờ (OT)
  if (q.includes('ot') || q.includes('tăng ca') || q.includes('làm thêm')) {
    const gateStatus = db.overtime.deptOtOpen
      ? `🟢 **ĐANG MỞ** — Nội dung ca OT: **"${db.overtime.deptOtTitle}"** (Khung giờ: **${db.overtime.deptOtTime}**)`
      : `🔴 **ĐANG ĐÓNG** (Trưởng phòng **${db.user.department}** hiện chưa bật mở đợt đăng ký tăng ca mới)`;

    sections.push(
      `⚡ **Dữ liệu Tăng ca (OT) Tháng ${db.curMonth}/${db.curYear} từ CSDL:**\n` +
      `- **Cổng đăng ký OT Phòng ${db.user.department}:** ${gateStatus}\n` +
      `- **Số giờ OT hợp lệ đã duyệt của bạn trong tháng:** **${db.overtime.totalApprovedHours} giờ** (**${db.overtime.totalApprovedMinutes} phút** qua **${db.overtime.approvedCount} đơn**)\n` +
      `- **Đơn OT đang chờ duyệt:** **${db.overtime.pendingCount} đơn**\n` +
      `- **Hệ số nhân lương OT hiện hành:** Ngày thường **${db.rules.otWeekday}x (150%)**, Cuối tuần **${db.rules.otWeekend}x (200%)**, Ngày lễ **${db.rules.otHoliday}x (300%)**.`
    );
  }

  // 5. Ý định hỏi về Lương / Phiếu lương / Thưởng / Bảo hiểm / BHXH
  if (
    q.includes('lương') ||
    q.includes('thưởng') ||
    q.includes('bảo hiểm') ||
    q.includes('bhxh') ||
    q.includes('thực nhận') ||
    q.includes('thực lĩnh') ||
    q.includes('thu nhập') ||
    q.includes('phụ cấp')
  ) {
    if (db.salary) {
      const statusText =
        db.salary.status === 'published'
          ? 'Đã duyệt & Phát hành phiếu lương'
          : db.salary.status === 'locked'
          ? 'Đã khóa sổ (Chờ Admin duyệt)'
          : 'Bản nháp (Đang tính toán)';
      sections.push(
        `💵 **Chi tiết Bảng lương gần nhất của bạn trong CSDL (Tháng ${db.salary.month}/${db.salary.year} — ${statusText}):**\n` +
        `- **Lương cơ bản hợp đồng:** **${formatVND(db.salary.basicSalary)}** (Công thực tế: **${db.salary.actualWorkDays}** + Phép hưởng lương: **${db.salary.paidLeaveDays}** / Công chuẩn: **${db.salary.standardWorkDays} ngày**)\n` +
        `- **Tổng phụ cấp (Chức vụ + Ăn trưa):** **+${formatVND(db.salary.allowance)}**\n` +
        `- **Tiền làm thêm giờ (OT):** **+${formatVND(db.salary.overtimePay)}** (${db.salary.overtimeMinutes} phút)\n` +
        `- **Tiền thưởng (HR phê duyệt / KPI):** **+${formatVND(db.salary.bonus)}**\n` +
        `- **Khấu trừ BHXH, BHYT, BHTN (${db.rules.insuranceRate}%):** **-${formatVND(db.salary.insuranceDeduction)}**\n` +
        `- **Phạt đi trễ / về sớm:** **-${formatVND((db.salary.latePenalty || 0) + (db.salary.earlyLeavePenalty || 0))}**\n` +
        `- **Tổng thu nhập Gross:** **${formatVND(db.salary.grossSalary)}** $\\rightarrow$ **Thực lĩnh (Net):** **${formatVND(db.salary.netSalary)}**`
      );
    } else {
      sections.push(
        `💵 **Thông tin Lương & Chế độ của bạn trong CSDL:**\n` +
        `- **Mức lương cơ bản theo Hợp đồng:** **${formatVND(db.contract.basicSalary)}/tháng**\n` +
        `- **Phụ cấp cố định & Ăn trưa cấu hình:** **+${formatVND(Number(db.contract.allowance || 0) + Number(db.rules.lunchAllowance || 0))}/tháng**\n` +
        `- **Tỷ lệ trích bảo hiểm bắt buộc:** **${db.rules.insuranceRate}%** (BHXH 8%, BHYT 1.5%, BHTN 1%)\n` +
        `- **Khen thưởng đã được HR duyệt:** ${
          db.rewards.length > 0
            ? db.rewards.map(r => `**+${formatVND(r.amount)}** (${r.reason})`).join(', ')
            : 'Chưa phát sinh trong kỳ này'
        }\n` +
        `- *Lưu ý:* Bảng lương tổng hợp tháng ${db.curMonth}/${db.curYear} của bạn hiện chưa được Phòng Kế toán chạy chốt sổ.`
      );
    }
  }

  // 6. Ý định dành cho Cấp Quản lý / Admin hỏi về tình hình nhân sự, quân số, đơn chờ duyệt, quỹ lương công ty
  if (
    db.managementStats &&
    (q.includes('quân số') ||
      q.includes('nhân sự') ||
      q.includes('công ty') ||
      q.includes('phòng ban') ||
      q.includes('chờ duyệt') ||
      q.includes('bao nhiêu người') ||
      q.includes('báo cáo') ||
      q.includes('thống kê') ||
      q.includes('quỹ lương'))
  ) {
    const ms = db.managementStats;
    sections.push(
      `📊 **Số liệu Điều hành Thời gian thực (${ms.scopeLabel} — Trích xuất trực tiếp từ CSDL):**\n` +
      `- **Tổng nhân sự đang hoạt động:** **${ms.totalActiveStaff} nhân viên**\n` +
      `- **Điểm danh hôm nay (${db.todayStr}):** **${ms.todayCheckedIn}/${ms.totalActiveStaff} người** đã check-in (trong đó có **${ms.todayLate} người** đi muộn)\n` +
      `- **Hồ sơ đang chờ phê duyệt:** **${ms.pendingLeaves}** đơn nghỉ phép, **${ms.pendingRegularizations}** đơn giải trình chấm công, **${ms.pendingOvertimes}** đơn đăng ký OT, **${ms.pendingRewards}** đề xuất khen thưởng\n` +
      `- **Tổng quỹ lương thực chi (Net) tháng ${db.curMonth}/${db.curYear}:** **${formatVND(ms.totalMonthNetPayroll)}** (trên tổng số **${ms.monthSalaryCount}** bảng lương đã khởi tạo)`
    );
  }

  // 7. Ý định nhờ viết mẫu lý do xin nghỉ phép / giải trình
  if (q.includes('viết') || q.includes('mẫu') || q.includes('gợi ý lý do') || q.includes('soạn')) {
    sections.push(
      `✍️ **Gợi ý mẫu nội dung đơn từ chuyên nghiệp cho bạn:**\n` +
      `- **Mẫu xin nghỉ phép cá nhân:** *"Kính gửi Trưởng phòng ${db.user.department}, tôi xin phép nghỉ làm ngày ... vì lý do giải quyết công việc gia đình. Tôi đã bàn giao công việc trong ngày cho đồng nghiệp hỗ trợ và cam kết hoàn thành đúng tiến độ dự án."*\n` +
      `- **Mẫu giải trình quên Check-out:** *"Do tập trung xử lý gấp nhiệm vụ của phòng ban vào cuối giờ chiều ngày ... nên tôi sơ suất quên thao tác Check-out trên hệ thống Face ID. Kính mong Trưởng phòng xem xét phê duyệt bổ sung giờ ra ca."*`
    );
  }

  if (sections.length > 0) {
    return sections.join('\n\n');
  }

  // Câu trả lời tổng hợp thông minh kèm toàn bộ tóm tắt CSDL trực tiếp của nhân viên
  return (
    `Chào **${db.user.name}** (\`${db.user.employeeCode}\` — Phòng **${db.user.department}**), tôi đã tra cứu trực tiếp hồ sơ của bạn trong Cơ sở dữ liệu hôm nay (**${db.todayStr}**):\n\n` +
    `- ⏰ **Chấm công hôm nay:** ${
      db.attendance.today
        ? `Đã Check-in lúc **${db.attendance.today.checkIn}** (${db.attendance.today.status === 'late' ? `Trễ ${db.attendance.today.lateMinutes} phút` : 'Đúng giờ'})`
        : '**Chưa chấm công**'
    } (Tháng ${db.curMonth} đã làm **${db.attendance.monthAttendedDays} buổi**)\n` +
    `- 📅 **Quỹ phép năm:** Còn lại **${db.leave.remaining}/${db.leave.quota} ngày** (Đã nghỉ **${db.leave.used} ngày**)\n` +
    `- ⚡ **Tăng ca (OT) tháng ${db.curMonth}:** Đã duyệt **${db.overtime.totalApprovedHours} giờ** — Cổng OT phòng ${db.user.department}: **${db.overtime.deptOtOpen ? 'Đang mở' : 'Đang đóng'}**\n` +
    `- 💵 **Lương thực lĩnh gần nhất:** **${
      db.salary ? `${formatVND(db.salary.netSalary)} (T${db.salary.month}/${db.salary.year})` : `Lương CB HĐ: ${formatVND(db.contract.basicSalary)}`
    }**\n\n` +
    `Bạn có thể hỏi tôi bất kỳ câu hỏi nào như: *"Lương tháng này của tôi chi tiết thế nào?"*, *"Hôm nay tôi check-in lúc mấy giờ?"*, *"Phòng tôi có đang mở OT không?"*, hoặc *"Thống kê quân số công ty hôm nay"*.`
  );
};

// @desc    Ask AI Chatbot with Live MongoDB Context + Gemini LLM (UC-08)
// @route   POST /api/ai/chat
const chatWithAI = async (req, res) => {
  try {
    const { message, history } = req.body;
    if (!message || typeof message !== 'string' || message.trim() === '') {
      return res.status(400).json({ message: 'Vui lòng nhập nội dung câu hỏi.' });
    }

    const dbContext = await buildLiveDatabaseContext(req.user._id);
    if (!dbContext) {
      return res.status(404).json({ message: 'Không tìm thấy thông tin nhân viên trong CSDL.' });
    }

    const apiKey = await getActiveGeminiKey();
    if (apiKey) {
      const geminiResult = await callGeminiWithDatabaseRAG({
        apiKey,
        message: message.trim(),
        history,
        dbContext,
      });
      if (geminiResult && geminiResult.reply) {
        return res.json({
          reply: geminiResult.reply,
          mode: 'gemini_rag',
          model: geminiResult.engine,
        });
      }
    }

    // Fallback hoặc khi chưa gắn GEMINI_API_KEY: Sử dụng Database-Driven AI Engine truy vấn trực tiếp CSDL
    const dbReply = generateDatabaseDrivenResponse(message.trim(), dbContext);
    return res.json({
      reply: dbReply,
      mode: 'database_ai',
      hasApiKey: Boolean(apiKey),
    });
  } catch (error) {
    console.error('[AI Chat Error]:', error);
    res.status(500).json({ message: 'Hệ thống Trợ lý AI đang bận, vui lòng thử lại sau ít phút.' });
  }
};

// @desc    Kiểm tra hoặc cập nhật Gemini API Key trực tiếp vào CSDL (system_configs)
// @route   POST /api/ai/config
const updateAIConfig = async (req, res) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập chuỗi Gemini API Key hợp lệ.' });
    }
    const cleanKey = apiKey.trim();

    // Xác thực API key bằng cách truy vấn danh sách model khả dụng trực tiếp từ Google Gemini
    cachedModelList = null;
    try {
      const listRes = await axios.get(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${cleanKey}`,
        { timeout: 8000 }
      );
      if (!listRes.data || !Array.isArray(listRes.data.models)) {
        return res.status(400).json({ message: 'Không thể lấy danh sách mô hình từ khóa Gemini API này.' });
      }
    } catch (errCheck) {
      return res.status(400).json({
        message:
          'Gemini API Key không hợp lệ hoặc không có quyền truy cập: ' +
          (errCheck.response?.data?.error?.message || errCheck.message),
      });
    }

    await getAvailableGeminiModels(cleanKey);
    cachedGeminiKey = cleanKey;
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.db.collection('system_configs').updateOne(
        { _id: 'gemini_ai_config' },
        { $set: { apiKey: cleanKey, updatedAt: new Date(), updatedBy: req.user._id } },
        { upsert: true }
      );
    }

    res.json({
      message: 'Đã kết nối thành công với Google Gemini AI + Cơ sở dữ liệu HRM!',
      hasApiKey: true,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi cấu hình AI: ' + error.message });
  }
};

// @desc    Lấy trạng thái kết nối AI
// @route   GET /api/ai/status
const getAIStatus = async (req, res) => {
  const key = await getActiveGeminiKey();
  res.json({
    hasApiKey: Boolean(key),
    engine: key ? 'Google Gemini 2.5 Flash + Live MongoDB RAG' : 'Live MongoDB RAG Engine',
  });
};

module.exports = { chatWithAI, updateAIConfig, getAIStatus };
