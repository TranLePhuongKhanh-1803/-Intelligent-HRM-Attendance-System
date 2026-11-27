const AttendanceRegularization = require('../models/AttendanceRegularization');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const { createNotification } = require('./notificationController');
const {
  resolveScheduleForDate,
  checkIsLate,
  getShiftDateTime,
  calculateWorkingMinutes
} = require('../utils/timeUtils');

// Helper to normalize date to start of day
const normalizeDate = (d) => {
  const date = new Date(d);
  date.setHours(0, 0, 0, 0);
  return date;
};

// Helper to convert Date or ISO string to Vietnam 'YYYY-MM-DD'
const toVNDateString = (d) => {
  const dateObj = new Date(d);
  return dateObj.toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
};

// @desc    Submit attendance regularization request (UC-14)
// @route   POST /api/regularizations
// @access  Private (Employee)
exports.createRegularization = async (req, res) => {
  try {
    const { date, reasonType, proposedCheckIn, proposedCheckOut, reason, evidenceUrl } = req.body;

    if (!date || !reasonType || !reason) {
      return res.status(400).json({ message: 'Vui lòng cung cấp Ngày giải trình, Loại giải trình và Lý do chi tiết' });
    }

    const regDate = normalizeDate(date);
    const now = new Date();
    
    // Exception 4b: Quá hạn nộp giải trình (quá 30 ngày)
    const diffTime = Math.abs(now - regDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays > 30) {
      return res.status(400).json({ message: 'Đã quá thời hạn nộp đơn giải trình cho ngày công này (tối đa 30 ngày)' });
    }

    // Exception 4a: Nộp trùng đơn giải trình đang chờ duyệt
    const existing = await AttendanceRegularization.findOne({
      user: req.user._id,
      date: {
        $gte: regDate,
        $lt: new Date(regDate.getTime() + 24 * 60 * 60 * 1000)
      },
      status: 'pending'
    });

    if (existing) {
      return res.status(400).json({ message: 'Ngày này đã có đơn giải trình đang chờ xử lý' });
    }

    const userDeptId = req.user.department?._id || req.user.department || null;

    const regularization = await AttendanceRegularization.create({
      user: req.user._id,
      department: userDeptId,
      date: regDate,
      reasonType,
      proposedCheckIn: proposedCheckIn ? new Date(proposedCheckIn) : null,
      proposedCheckOut: proposedCheckOut ? new Date(proposedCheckOut) : null,
      reason,
      evidenceUrl: evidenceUrl || '',
      status: 'pending'
    });

    // Notify Line Manager or HR via real-time Socket.IO + Notification schema
    try {
      const managers = await User.find({
        $or: [
          { role: 'admin' },
          { permissions: 'manage_hr' },
          ...(userDeptId ? [{ role: 'manager', department: userDeptId }] : [])
        ]
      }).select('_id');

      const io = req.app.get('io');
      for (const m of managers) {
        await createNotification(io, {
          userId: m._id,
          type: 'general',
          title: 'Đơn giải trình chấm công mới',
          message: `${req.user.name} đã gửi đơn giải trình chấm công ngày ${new Date(date).toLocaleDateString('vi-VN')}`,
          data: { regularizationId: regularization._id, link: '/leave?tab=regularizations' }
        });
      }
    } catch (notifErr) {
      console.error('Notification error:', notifErr);
    }

    res.status(201).json({
      message: 'Gửi đơn giải trình thành công. Vui lòng chờ Trưởng phòng phê duyệt.',
      regularization
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Get my regularization requests
// @route   GET /api/regularizations/my
// @access  Private
exports.getMyRegularizations = async (req, res) => {
  try {
    const list = await AttendanceRegularization.find({ user: req.user._id })
      .populate('reviewer', 'name email role')
      .sort({ createdAt: -1 });
    res.json(list);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Get all regularization requests (for Manager / Admin)
// @route   GET /api/regularizations
// @access  Private (Admin / Manager)
exports.getRegularizations = async (req, res) => {
  try {
    const filter = {};
    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isHR = req.user.role === 'admin' ||
      req.user.permissions?.includes('manage_hr') ||
      (req.user.role === 'manager' && (deptName === 'HR' || deptName.toLowerCase().includes('hr') || deptName.toLowerCase().includes('nhân sự')));

    if (req.user.role === 'manager' && !isHR) {
      filter.department = req.user.department?._id || req.user.department;
    }

    if (req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }

    const list = await AttendanceRegularization.find(filter)
      .populate('user', 'name email employeeCode department position avatar')
      .populate('reviewer', 'name email')
      .sort({ createdAt: -1 });

    res.json(list);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Approve regularization request
// @route   PUT /api/regularizations/:id/approve
// @access  Private (Admin / Manager)
exports.approveRegularization = async (req, res) => {
  try {
    const { reviewNote } = req.body;
    const regularization = await AttendanceRegularization.findById(req.params.id)
      .populate('user', 'name email department');

    if (!regularization) {
      return res.status(404).json({ message: 'Không tìm thấy đơn giải trình' });
    }

    if (regularization.status !== 'pending') {
      return res.status(400).json({ message: 'Đơn này đã được xử lý trước đó' });
    }

    if (String(regularization.user?._id || regularization.user) === String(req.user._id)) {
      return res.status(403).json({ message: 'Bạn không thể tự duyệt đơn giải trình của chính mình' });
    }

    // Manager authority check
    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isHR = req.user.role === 'admin' ||
      req.user.permissions?.includes('manage_hr') ||
      (req.user.role === 'manager' && (deptName === 'HR' || deptName.toLowerCase().includes('hr') || deptName.toLowerCase().includes('nhân sự')));
    const userDeptId = req.user.department?._id || req.user.department;
    const targetDeptId = regularization.user?.department?._id || regularization.user?.department;

    if (req.user.role === 'manager' && !isHR) {
      if (String(targetDeptId) !== String(userDeptId)) {
        return res.status(403).json({ message: 'Không có quyền duyệt đơn của nhân viên ngoài phòng ban' });
      }
    }

    regularization.status = 'approved';
    regularization.reviewer = req.user._id;
    regularization.reviewNote = reviewNote || '';
    regularization.reviewedAt = new Date();
    await regularization.save();

    // Normalized YYYY-MM-DD date string matching Attendance.date schema
    const dateStr = toVNDateString(regularization.date);
    const schedule = resolveScheduleForDate(dateStr);

    let attendance = await Attendance.findOne({
      userId: regularization.user._id,
      date: dateStr
    });

    const defaultStartStr = schedule.startTime || '08:00';
    const defaultEndStr = schedule.endTime || (schedule.isHalfDay ? '12:00' : '17:30');

    const finalCheckIn = regularization.proposedCheckIn
      ? new Date(regularization.proposedCheckIn)
      : (attendance?.checkIn || getShiftDateTime(dateStr, defaultStartStr, false));
    const finalCheckOut = regularization.proposedCheckOut
      ? new Date(regularization.proposedCheckOut)
      : (attendance?.checkOut || getShiftDateTime(dateStr, defaultEndStr, false));

    let workingMinutes = 0;
    let lateMinutes = 0;
    let earlyLeaveMinutes = 0;
    let finalStatus = 'present';

    if (finalCheckIn && finalCheckOut) {
      workingMinutes = calculateWorkingMinutes(
        finalCheckIn,
        finalCheckOut,
        schedule.isWorkingDay
          ? {
              startTime: schedule.startTime,
              endTime: schedule.endTime,
              breakStartTime: schedule.breakStartTime,
              breakEndTime: schedule.breakEndTime
            }
          : null,
        dateStr
      );
    }

    if (schedule.isWorkingDay && schedule.startTime && finalCheckIn) {
      const { isLate, minutesDiff } = checkIsLate(
        finalCheckIn,
        dateStr,
        schedule.startTime,
        schedule.gracePeriodMinutes || 5,
        false
      );
      if (isLate && minutesDiff > 0) {
        lateMinutes = minutesDiff;
        finalStatus = 'late';
      }
    }

    if (schedule.isWorkingDay && schedule.endTime && finalCheckOut) {
      const shiftEnd = getShiftDateTime(dateStr, schedule.endTime, false);
      if (shiftEnd) {
        const earlyDiff = Math.floor((shiftEnd.getTime() - finalCheckOut.getTime()) / 60000);
        earlyLeaveMinutes = earlyDiff > 0 ? earlyDiff : 0;
      }
    }

    const oldCheckIn = attendance ? attendance.checkIn : null;
    const oldCheckOut = attendance ? attendance.checkOut : null;
    const oldStatus = attendance ? attendance.status : 'absent';
    const noteAdd = `Đã duyệt giải trình (${regularization.reasonType}): ${regularization.reason}`;

    if (attendance) {
      attendance.date = dateStr;
      attendance.checkIn = finalCheckIn;
      attendance.checkOut = finalCheckOut;
      attendance.workingMinutes = workingMinutes;
      attendance.lateMinutes = lateMinutes;
      attendance.earlyLeaveMinutes = earlyLeaveMinutes;
      attendance.status = finalStatus;
      attendance.updatedBy = req.user._id;
      attendance.note = attendance.note ? `${attendance.note} | ${noteAdd}` : noteAdd;
      await attendance.save();
    } else {
      attendance = await Attendance.findOneAndUpdate(
        { userId: regularization.user._id, date: dateStr },
        {
          $set: {
            checkIn: finalCheckIn,
            checkOut: finalCheckOut,
            workingMinutes,
            lateMinutes,
            earlyLeaveMinutes,
            status: finalStatus,
            updatedBy: req.user._id,
            note: noteAdd
          },
          $setOnInsert: {
            method: 'face'
          }
        },
        { upsert: true, new: true }
      );
    }

    // Record Audit Trail in AttendanceAuditLog
    try {
      const AttendanceAuditLog = require('../models/AttendanceAuditLog');
      await AttendanceAuditLog.create({
        attendanceId: attendance._id,
        userId: regularization.user._id,
        modifiedBy: req.user._id,
        oldCheckIn,
        newCheckIn: finalCheckIn,
        oldCheckOut,
        newCheckOut: finalCheckOut,
        oldStatus,
        newStatus: finalStatus,
        reason: noteAdd
      });
    } catch (auditErr) {
      console.error('Audit log creation error:', auditErr.message);
    }

    // Send Notification to Employee via Socket.IO + Notification schema
    try {
      const io = req.app.get('io');
      await createNotification(io, {
        userId: regularization.user._id,
        type: 'attendance_checked',
        title: 'Đơn giải trình chấm công đã được duyệt',
        message: `Đơn giải trình ngày ${new Date(regularization.date).toLocaleDateString('vi-VN')} của bạn đã được phê duyệt thành công. Giờ công (${workingMinutes} phút) đã được cập nhật.`,
        data: { regularizationId: regularization._id, attendanceId: attendance?._id, link: '/leave?tab=regularizations' }
      });
    } catch (notifErr) {
      console.error(notifErr);
    }

    res.json({
      message: 'Phê duyệt đơn giải trình thành công và đã cập nhật giờ công.',
      regularization,
      attendance
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Reject regularization request
// @route   PUT /api/regularizations/:id/reject
// @access  Private (Admin / Manager)
exports.rejectRegularization = async (req, res) => {
  try {
    const { reviewNote } = req.body;
    const regularization = await AttendanceRegularization.findById(req.params.id)
      .populate('user', 'name email department');

    if (!regularization) {
      return res.status(404).json({ message: 'Không tìm thấy đơn giải trình' });
    }

    if (regularization.status !== 'pending') {
      return res.status(400).json({ message: 'Đơn này đã được xử lý trước đó' });
    }

    if (String(regularization.user?._id || regularization.user) === String(req.user._id)) {
      return res.status(403).json({ message: 'Bạn không thể tự từ chối đơn giải trình của chính mình' });
    }

    if (!reviewNote) {
      return res.status(400).json({ message: 'Vui lòng nhập lý do từ chối giải trình' });
    }

    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isHR = req.user.role === 'admin' ||
      req.user.permissions?.includes('manage_hr') ||
      (req.user.role === 'manager' && (deptName === 'HR' || deptName.toLowerCase().includes('hr') || deptName.toLowerCase().includes('nhân sự')));
    const userDeptId = req.user.department?._id || req.user.department;
    const targetDeptId = regularization.user?.department?._id || regularization.user?.department;

    if (req.user.role === 'manager' && !isHR) {
      if (String(targetDeptId) !== String(userDeptId)) {
        return res.status(403).json({ message: 'Không có quyền từ chối đơn của nhân viên ngoài phòng ban' });
      }
    }

    regularization.status = 'rejected';
    regularization.reviewer = req.user._id;
    regularization.reviewNote = reviewNote;
    regularization.reviewedAt = new Date();
    await regularization.save();

    // Send Notification to Employee
    try {
      const io = req.app.get('io');
      await createNotification(io, {
        userId: regularization.user._id,
        type: 'general',
        title: 'Đơn giải trình chấm công bị từ chối',
        message: `Đơn giải trình ngày ${new Date(regularization.date).toLocaleDateString('vi-VN')} của bạn đã bị từ chối với lý do: ${reviewNote}`,
        data: { regularizationId: regularization._id, link: '/leave?tab=regularizations' }
      });
    } catch (notifErr) {
      console.error(notifErr);
    }

    res.json({
      message: 'Đã từ chối đơn giải trình.',
      regularization
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};
