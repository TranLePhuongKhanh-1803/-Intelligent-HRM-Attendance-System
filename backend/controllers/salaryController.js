const Salary = require('../models/Salary');
const Payslip = require('../models/Payslip');
const User = require('../models/User');
const Position = require('../models/Position');
const Contract = require('../models/Contract');
const Attendance = require('../models/Attendance');
const LeaveRequest = require('../models/LeaveRequest');
const OvertimeRequest = require('../models/OvertimeRequest');
const WorkSchedule = require('../models/WorkSchedule');
const { getMonthlyConfigMap } = require('../utils/salaryConfigUtils');
const { calculatePayrollForUser } = require('../services/payrollEngine');
const { HOLIDAY_DATES } = require('../config/holidays');

const getMonthDateRange = (month, year) => {
  const start = new Date(year, month - 1, 1);
  start.setHours(0, 0, 0, 0);
  const end = new Date(year, month, 0);
  end.setHours(23, 59, 59, 999);
  
  const startStr = `${year}-${String(month).padStart(2, '0')}-01`;
  const endStr = `${year}-${String(month).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
  
  return { start, end, startStr, endStr };
};

// Batch DataLoader & Engine Runner
const processSalariesBatch = async (users, month, year, configMap) => {
  const { start, end, startStr, endStr } = getMonthDateRange(month, year);
  const userIds = users.map(u => u._id);
  
  // 1. Fetch Existing Salaries to skip locked/published ones & preserve draft bonus/deductions
  const existingSalaries = await Salary.find({ userId: { $in: userIds }, month, year });
  const lockedOrPublished = new Set();
  const existingDraftMap = new Map();
  existingSalaries.forEach(s => {
    if (s.status === 'locked' || s.status === 'published') {
      lockedOrPublished.add(s.userId.toString());
    } else {
      existingDraftMap.set(s.userId.toString(), s);
    }
  });

  // Filter out users who are already locked
  const validUsers = users.filter(u => !lockedOrPublished.has(u._id.toString()));
  const validUserIds = validUsers.map(u => u._id);

  if (validUsers.length === 0) {
    return { success: [], failed: [], skippedCount: users.length };
  }

  // 2. Batch Queries (Avoid N+1)
  const RewardProposal = require('../models/RewardProposal');
  const [contracts, attendances, leaves, overtimes, workSchedules, approvedRewards] = await Promise.all([
    Contract.find({
      user: { $in: validUserIds },
      status: 'Active',
      startDate: { $lte: end },
      $or: [{ endDate: null }, { endDate: { $gte: start } }]
    }).sort({ startDate: -1 }),
    Attendance.find({
      userId: { $in: validUserIds },
      date: { $gte: startStr, $lte: endStr }
    }),
    LeaveRequest.find({
      user: { $in: validUserIds },
      status: 'approved',
      startDate: { $lte: end },
      endDate: { $gte: start }
    }),
    OvertimeRequest.find({
      user: { $in: validUserIds },
      status: { $in: ['approved', 'completed'] },
      date: { $gte: startStr, $lte: endStr }
    }),
    WorkSchedule.find({
      user: { $in: validUserIds },
      date: { $gte: startStr, $lte: endStr }
    }),
    RewardProposal.find({
      recipient: { $in: validUserIds },
      status: 'approved',
      $or: [
        { reviewedAt: { $gte: start, $lte: end } },
        { reviewedAt: null, updatedAt: { $gte: start, $lte: end } }
      ]
    }).catch(() => [])
  ]);

  const approvedRewardMap = new Map();
  approvedRewards.forEach(rw => {
    const uid = String(rw.recipient);
    approvedRewardMap.set(uid, (approvedRewardMap.get(uid) || 0) + Number(rw.amount || 0));
  });

  // 3. Group by UserId
  const userMap = new Map();
  validUsers.forEach(u => {
    userMap.set(u._id.toString(), {
      user: u,
      contract: null,
      attendances: [],
      leaves: [],
      overtimes: [],
      workSchedules: []
    });
  });

  // Handle Contracts - prioritize most recent start date (sorted above)
  contracts.forEach(c => {
    const uData = userMap.get(c.user.toString());
    if (uData && !uData.contract) {
      uData.contract = c; // picks the first one due to sort desc
    }
  });

  attendances.forEach(a => userMap.get(a.userId.toString())?.attendances.push(a));
  leaves.forEach(l => userMap.get(l.user.toString())?.leaves.push(l));
  overtimes.forEach(o => userMap.get(o.user.toString())?.overtimes.push(o));
  workSchedules.forEach(w => userMap.get(w.user.toString())?.workSchedules.push(w));

  const successEmployees = [];
  const failedEmployees = [];
  const bulkOps = [];

  for (const [userIdStr, data] of userMap.entries()) {
    try {
      const effectiveContract = data.contract || {
        basicSalary: data.user.basicSalary || 8000000,
        allowance: 0
      };

      const existingDraft = existingDraftMap.get(userIdStr);
      const rewardBonus = approvedRewardMap.get(userIdStr) || 0;
      const preservedBonus = existingDraft ? Math.max(Number(existingDraft.bonus || 0), rewardBonus) : rewardBonus;
      const preservedDeductions = existingDraft ? Number(existingDraft.otherDeductions || 0) : 0;

      const salaryPayload = calculatePayrollForUser({
        user: data.user,
        contract: effectiveContract,
        attendances: data.attendances,
        leaves: data.leaves,
        overtimes: data.overtimes,
        workSchedules: data.workSchedules,
        configMap,
        month,
        year,
        holidays: HOLIDAY_DATES,
        bonus: preservedBonus,
        otherDeductions: preservedDeductions
      });

      bulkOps.push({
        updateOne: {
          filter: { userId: data.user._id, month, year },
          update: { $set: salaryPayload },
          upsert: true
        }
      });
      successEmployees.push(data.user);
    } catch (err) {
      failedEmployees.push({ userId: data.user._id, name: data.user.name, error: err.message });
    }
  }

  // 4. Bulk Write
  if (bulkOps.length > 0) {
    try {
      await Salary.bulkWrite(bulkOps, { ordered: false });
    } catch (bulkErr) {
      console.error('BulkWrite Error (Might be partial E11000):', bulkErr);
      // We ignore E11000 in unordered bulk write, the successful ones still commit.
    }
  }

  return { success: successEmployees, failed: failedEmployees, skippedCount: lockedOrPublished.size };
};

// @desc    Calculate salary for a single employee
// @route   POST /api/salary/calculate
const calculateSalary = async (req, res) => {
  try {
    const { userId, month, year } = req.body;
    if (!userId || !month || !year) {
      return res.status(400).json({ message: 'Vui lòng cung cấp userId, month và year.' });
    }

    const user = await User.findById(userId).populate('position');
    if (!user || !user.isActive) {
      return res.status(404).json({ message: 'Người dùng không tồn tại hoặc đã vô hiệu hóa.' });
    }

    const configMap = await getMonthlyConfigMap(month, year);
    const result = await processSalariesBatch([user], month, year, configMap);

    if (result.failed.length > 0) {
      return res.status(400).json({ message: result.failed[0].error });
    }
    if (result.skippedCount > 0) {
      return res.status(400).json({ message: 'Bảng lương đã bị khóa (locked) hoặc phát hành (published), không thể tính lại.' });
    }

    const salary = await Salary.findOne({ userId, month, year })
      .populate('userId', 'name email department position');
    res.json(salary);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Calculate salary for all active employees
// @route   POST /api/salary/calculate-all
const calculateAllSalaries = async (req, res) => {
  try {
    const { month, year } = req.body;
    if (!month || !year) {
      return res.status(400).json({ message: 'Vui lòng cung cấp month và year.' });
    }

    const users = await User.find({ isActive: true, role: { $in: ['employee', 'manager'] } }).populate('position');
    if (users.length === 0) {
      return res.json({ message: 'Không tìm thấy nhân viên hợp lệ.', count: 0 });
    }

    const configMap = await getMonthlyConfigMap(month, year);
    const result = await processSalariesBatch(users, month, year, configMap);

    res.json({
      message: `Đã tính lương xong. Thành công: ${result.success.length}, Thất bại: ${result.failed.length}, Bỏ qua (Đã khóa): ${result.skippedCount}.`,
      successCount: result.success.length,
      failedCount: result.failed.length,
      skippedCount: result.skippedCount,
      failedEmployees: result.failed,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get all salaries
// @route   GET /api/salary
const getAllSalaries = async (req, res) => {
  try {
    const { month, year } = req.query;
    const query = {};

    if (month) query.month = Number(month);
    if (year) query.year = Number(year);

    const deptName = req.user?.department?.name || (typeof req.user?.department === 'string' ? req.user.department : '');
    const lowerDept = deptName.toLowerCase();
    const isAccounting =
      req.user?.role === 'admin' ||
      Boolean(req.user?.permissions?.includes('manage_salary')) ||
      (req.user?.role === 'manager' && (deptName === 'Accounting' || lowerDept.includes('kế toán') || lowerDept.includes('accounting')));

    if (req.user.role === 'manager' && !isAccounting) {
      const userDeptId = req.user.department?._id || req.user.department;
      const departmentUsers = await User.find({ department: userDeptId }).select('_id');
      query.userId = { $in: departmentUsers.map(u => u._id) };
    }

    let salaries = await Salary.find(query)
      .populate({
        path: 'userId',
        select: 'name employeeCode email department position role',
        populate: { path: 'department', select: 'name' }
      })
      .sort({ updatedAt: -1, createdAt: -1 });

    salaries = salaries.filter(s => s.userId && s.userId.name);

    // Deduplicate by userId + month + year (prioritize published > locked > draft)
    const statusRank = { published: 3, locked: 2, draft: 1, pending: 0 };
    const uniqueMap = new Map();
    const duplicateIdsToRemove = [];
    for (const sal of salaries) {
      const key = `${sal.userId._id}_${sal.month}_${sal.year}`;
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, sal);
      } else {
        const existing = uniqueMap.get(key);
        if ((statusRank[sal.status] || 0) > (statusRank[existing.status] || 0)) {
          duplicateIdsToRemove.push(existing._id);
          uniqueMap.set(key, sal);
        } else {
          duplicateIdsToRemove.push(sal._id);
        }
      }
    }
    if (duplicateIdsToRemove.length > 0) {
      await Salary.deleteMany({ _id: { $in: duplicateIdsToRemove } }).catch(() => {});
    }

    res.json(Array.from(uniqueMap.values()));
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get my salaries
// @route   GET /api/salary/me
const getMySalaries = async (req, res) => {
  try {
    const { month, year } = req.query;
    const query = { userId: req.user._id };
    if (month) query.month = Number(month);
    if (year) query.year = Number(year);

    const salaries = await Salary.find(query).sort({ year: -1, month: -1 });
    res.json(salaries);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update salary bonus & deductions (Accounting Manager / Admin)
// @route   PATCH /api/salary/:id/bonus
const updateSalaryBonus = async (req, res) => {
  try {
    const { bonus, otherDeductions } = req.body;
    const salary = await Salary.findById(req.params.id);

    if (!salary) return res.status(404).json({ message: 'Không tìm thấy bản ghi lương.' });
    if (salary.status === 'locked' || salary.status === 'published') {
      return res.status(400).json({ message: 'Lương đã khóa hoặc công bố, không thể chỉnh sửa thưởng/khấu trừ.' });
    }
    if (bonus === undefined && otherDeductions === undefined) {
      return res.status(400).json({ message: 'Vui lòng cung cấp giá trị thưởng hoặc khấu trừ.' });
    }

    if (bonus !== undefined) {
      const bonusDiff = Number(bonus) - (salary.bonus || 0);
      salary.bonus = Number(bonus);
      salary.grossSalary = Math.round((salary.grossSalary || 0) + bonusDiff);
    }

    if (otherDeductions !== undefined) {
      salary.otherDeductions = Number(otherDeductions);
    }

    salary.netSalary = Math.max(
      0,
      Math.round(
        (salary.grossSalary || 0) -
        (salary.latePenalty || 0) -
        (salary.earlyLeavePenalty || 0) -
        (salary.insuranceDeduction || 0) -
        (salary.otherDeductions || 0)
      )
    );
    await salary.save();

    const populated = await Salary.findById(salary._id).populate('userId', 'name email department position');
    res.json(populated);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Lock a single salary (draft -> locked)
// @route   POST /api/salary/:id/lock
const lockSalary = async (req, res) => {
  try {
    const salary = await Salary.findOneAndUpdate(
      { _id: req.params.id, status: 'draft' },
      { $set: { status: 'locked' } },
      { new: true }
    );
    if (!salary) {
      return res.status(400).json({ message: 'Bảng lương không tồn tại hoặc không ở trạng thái draft.' });
    }
    res.json({ message: 'Khóa bảng lương thành công.', salary });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Lock all draft salaries in month/year
// @route   POST /api/salary/lock-all
const lockAllSalaries = async (req, res) => {
  try {
    const { month, year } = req.body;
    if (!month || !year) return res.status(400).json({ message: 'Vui lòng cung cấp month và year.' });
    
    // Safety fallback: pending to draft
    await Salary.updateMany({ month, year, status: 'pending' }, { $set: { status: 'draft' } });
    
    const draftCount = await Salary.countDocuments({ month, year, status: 'draft' });
    const result = await Salary.updateMany(
      { month, year, status: 'draft' },
      { $set: { status: 'locked' } }
    );
    const failedCount = Math.max(0, draftCount - result.modifiedCount);
    
    res.json({ 
      message: `Đã khóa ${result.modifiedCount} bảng lương. Lỗi/Bỏ qua: ${failedCount}.`, 
      count: result.modifiedCount,
      failed: failedCount 
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

const createPayslipFromSalary = async (salary) => {
  const user = await User.findById(salary.userId)
    .populate('department', 'name')
    .populate('position', 'name');
  const deptName = typeof user?.department === 'object' ? (user.department?.name || '') : (user?.department || '');
  const snapshotPayload = {
    basicSalary: salary.basicSalary,
    allowance: salary.allowance,
    standardWorkDays: salary.standardWorkDays,
    actualWorkDays: salary.actualWorkDays,
    paidLeaveDays: salary.paidLeaveDays,
    unpaidLeaveDays: salary.unpaidLeaveDays,
    overtimeMinutes: salary.overtimeMinutes,
    overtimePay: salary.overtimePay,
    latePenalty: salary.latePenalty,
    earlyLeavePenalty: salary.earlyLeavePenalty,
    insuranceDeduction: salary.insuranceDeduction,
    otherDeductions: salary.otherDeductions,
    bonus: salary.bonus,
    grossSalary: salary.grossSalary,
    netSalary: salary.netSalary,
  };

  return await Payslip.findOneAndUpdate(
    { userId: salary.userId, month: salary.month, year: salary.year },
    {
      $set: {
        salaryId: salary._id,
        employeeCode: user?.employeeCode || '',
        name: user?.name || '',
        department: deptName,
        position: user?.position?.name || '',
        dataSnapshot: snapshotPayload,
        publishedAt: new Date(),
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

// @desc    Publish a single draft/locked salary (draft/locked -> published)
// @route   POST /api/salary/:id/publish
const publishSalary = async (req, res) => {
  try {
    const salary = await Salary.findOne({ _id: req.params.id, status: { $in: ['draft', 'pending', 'locked'] } });
    if (!salary) {
      return res.status(400).json({ message: 'Bảng lương không tồn tại hoặc đã được phát hành.' });
    }
    
    // Create/Update Payslip snapshot
    await createPayslipFromSalary(salary);
    
    // Update status to published
    const updatedSalary = await Salary.findByIdAndUpdate(
      salary._id,
      { $set: { status: 'published' } },
      { new: true }
    );
    
    res.json({ message: 'Duyệt & phát hành phiếu lương thành công.', salary: updatedSalary });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Approve, lock and publish all draft/locked salaries in 1 click
// @route   POST /api/salary/publish-all
const publishAllSalaries = async (req, res) => {
  try {
    const { month, year } = req.body;
    if (!month || !year) return res.status(400).json({ message: 'Vui lòng cung cấp month và year.' });
    
    const salariesToPublish = await Salary.find({
      month: Number(month),
      year: Number(year),
      status: { $in: ['draft', 'pending', 'locked'] }
    });
    if (salariesToPublish.length === 0) {
      return res.json({ message: 'Tất cả bảng lương trong kỳ này đã được duyệt và phát hành.', count: 0 });
    }
    
    let successCount = 0;
    let failCount = 0;
    for (const salary of salariesToPublish) {
      try {
        await createPayslipFromSalary(salary);
        await Salary.findByIdAndUpdate(
          salary._id,
          { $set: { status: 'published' } },
          { new: true }
        );
        successCount++;
      } catch (err) {
        failCount++;
      }
    }

    res.json({
      message: `Đã duyệt nhanh & phát hành thành công ${successCount} bảng lương tháng ${month}/${year}.${failCount > 0 ? ` Thất bại: ${failCount}` : ''}`,
      count: successCount,
      failed: failCount,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Export Salaries to CSV / Excel
// @route   GET /api/salaries/export
const exportSalariesCsv = async (req, res) => {
  try {
    const { month, year } = req.query;
    if (!month || !year) {
      return res.status(400).json({ message: 'Vui lòng cung cấp tháng và năm.' });
    }

    const salaries = await Salary.find({ month: Number(month), year: Number(year) })
      .populate({
        path: 'userId',
        select: 'name employeeCode email department position bankName bankAccountNo bankAccountName',
        populate: [
          { path: 'department', select: 'name' },
          { path: 'position', select: 'name' }
        ]
      })
      .sort({ createdAt: -1 });

    // UTF-8 BOM for Excel to open Vietnamese characters properly
    let csv = '\uFEFF';
    csv += 'Mã NV,Họ và Tên,Phòng Ban,Chức Vụ,Lương Cơ Bản,Công Chuẩn,Công Thực Tế,Nghỉ Có Lương,Tổng Công Tính Lương,Phụ Cấp,Làm Thêm Giờ (OT),Thưởng,Phạt Đi Muộn,Phạt Về Sớm,Trừ BHXH (10.5%),Tổng Lương Gross,Thực Nhận (Net),Trạng Thái,Số Tài Khoản,Ngân Hàng\n';

    salaries.forEach(s => {
      const u = s.userId || {};
      const dept = typeof u.department === 'object' ? (u.department?.name || '') : (u.department || '');
      const pos = typeof u.position === 'object' ? (u.position?.name || '') : (u.position || '');
      const code = u.employeeCode || s.employeeCode || '';
      const name = `"${(u.name || s.name || '').replace(/"/g, '""')}"`;
      const bankNo = `"${u.bankAccountNo || ''}"`;
      const bank = `"${u.bankName || ''}"`;

      csv += [
        code,
        name,
        `"${dept}"`,
        `"${pos}"`,
        s.basicSalary || 0,
        s.standardWorkDays || 0,
        s.actualWorkDays || 0,
        s.paidLeaveDays || 0,
        (s.actualWorkDays || 0) + (s.paidLeaveDays || 0),
        s.allowance || 0,
        s.overtimePay || 0,
        s.bonus || 0,
        s.latePenalty || 0,
        s.earlyLeavePenalty || 0,
        s.insuranceDeduction || 0,
        s.grossSalary || 0,
        s.netSalary || 0,
        s.status || 'draft',
        bankNo,
        bank
      ].join(',') + '\n';
    });

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename=Bang_Luong_T${month}_${year}.csv`);
    return res.status(200).send(csv);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  calculateSalary,
  calculateAllSalaries,
  getAllSalaries,
  getMySalaries,
  updateSalaryBonus,
  lockSalary,
  lockAllSalaries,
  publishSalary,
  publishAllSalaries,
  exportSalariesCsv,
};
