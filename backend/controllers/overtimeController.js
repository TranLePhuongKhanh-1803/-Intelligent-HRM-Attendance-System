const OvertimeRequest = require('../models/OvertimeRequest');
const LeaveRequest = require('../models/LeaveRequest');
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const Department = require('../models/Department');
const { createNotification } = require('./notificationController');
const { getOTDateTime, calculateValidOTMinutes } = require('../utils/overtimeUtils');
const { getShiftDateTime, resolveScheduleForDate } = require('../utils/timeUtils');

const resolveUserDepartmentDoc = async (user) => {
  if (!user || !user.department) return null;
  const deptRef = user.department._id || user.department;
  if (typeof deptRef === 'object' || /^[0-9a-fA-F]{24}$/.test(String(deptRef))) {
    const byId = await Department.findById(deptRef);
    if (byId) return byId;
  }
  const deptName = user.department.name || String(user.department);
  return await Department.findOne({ name: deptName });
};

// @desc    Get OT gate config of current user's department
// @route   GET /api/overtime/config
// @access  Private
const getDepartmentOtConfig = async (req, res) => {
  try {
    const dept = await resolveUserDepartmentDoc(req.user);
    if (!dept) {
      return res.json({
        otOpen: false,
        otSessionTitle: '',
        otAllowedDate: '',
        otDefaultStartTime: '17:30',
        otDefaultEndTime: '19:30',
        departmentName: 'Chưa phân bổ phòng ban',
      });
    }
    res.json({
      departmentId: dept._id,
      departmentName: dept.name,
      otOpen: Boolean(dept.otOpen),
      otSessionTitle: dept.otSessionTitle || '',
      otAllowedDate: dept.otAllowedDate || '',
      otDefaultStartTime: dept.otDefaultStartTime || '17:30',
      otDefaultEndTime: dept.otDefaultEndTime || '19:30',
      otUpdatedAt: dept.otUpdatedAt,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi tải cấu hình mở OT phòng ban: ' + error.message });
  }
};

// @desc    Open or Close OT registration for department (Manager)
// @route   PUT /api/overtime/config
// @access  Manager/Admin
const updateDepartmentOtConfig = async (req, res) => {
  try {
    const dept = await resolveUserDepartmentDoc(req.user);
    if (!dept) {
      return res.status(400).json({ message: 'Tài khoản của bạn chưa được gán vào phòng ban để mở/đóng OT.' });
    }

    const { otOpen, otSessionTitle, otAllowedDate, otDefaultStartTime, otDefaultEndTime } = req.body;
    if (otOpen !== undefined) dept.otOpen = Boolean(otOpen);
    if (otSessionTitle !== undefined) dept.otSessionTitle = String(otSessionTitle).trim();
    if (otAllowedDate !== undefined) dept.otAllowedDate = String(otAllowedDate).trim();
    if (otDefaultStartTime !== undefined && otDefaultStartTime) dept.otDefaultStartTime = String(otDefaultStartTime).trim();
    if (otDefaultEndTime !== undefined && otDefaultEndTime) dept.otDefaultEndTime = String(otDefaultEndTime).trim();
    dept.otUpdatedBy = req.user._id;
    dept.otUpdatedAt = new Date();
    await dept.save();

    // Notify employees in the department when Manager opens OT
    if (dept.otOpen) {
      const employees = await User.find({ department: dept._id, role: 'employee', isActive: true }).select('_id');
      const io = req.app.get('io');
      employees.forEach(emp => {
        createNotification(io, {
          userId: emp._id,
          type: 'ot_session_opened',
          title: `Mở đăng ký OT — Phòng ${dept.name}`,
          message: `${req.user.name} vừa mở đợt đăng ký Làm thêm giờ (OT)${dept.otSessionTitle ? `: "${dept.otSessionTitle}"` : ''}.`,
          data: { departmentId: dept._id }
        });
      });
    }

    res.json({
      message: dept.otOpen
        ? `Đã MỞ cổng đăng ký Làm thêm giờ (OT) cho phòng ${dept.name}!`
        : `Đã ĐÓNG cổng đăng ký Làm thêm giờ (OT) của phòng ${dept.name}.`,
      config: {
        departmentId: dept._id,
        departmentName: dept.name,
        otOpen: Boolean(dept.otOpen),
        otSessionTitle: dept.otSessionTitle || '',
        otAllowedDate: dept.otAllowedDate || '',
        otDefaultStartTime: dept.otDefaultStartTime || '17:30',
        otDefaultEndTime: dept.otDefaultEndTime || '19:30',
        otUpdatedAt: dept.otUpdatedAt,
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi khi cập nhật trạng thái mở OT: ' + error.message });
  }
};

// @desc    Create OT request
// @route   POST /api/overtime
// @access  Private
const createOvertimeRequest = async (req, res) => {
  try {
    const { date, requestedStartTime, requestedEndTime, reason } = req.body;

    // Kiểm tra Trưởng phòng ban đã mở cổng đăng ký OT chưa
    const deptDoc = await resolveUserDepartmentDoc(req.user);
    if (!deptDoc || !deptDoc.otOpen) {
      return res.status(403).json({
        message: 'Trưởng phòng ban hiện chưa mở đợt đăng ký Làm thêm giờ (OT). Nhân viên chỉ được phép đăng ký khi Trưởng phòng mở cổng OT.'
      });
    }

    const finalDate = deptDoc.otAllowedDate || date;
    const finalReason = (deptDoc.otSessionTitle && deptDoc.otSessionTitle.trim())
      ? deptDoc.otSessionTitle.trim()
      : String(reason || '').trim();

    if (!finalDate || !requestedStartTime || !requestedEndTime || !finalReason) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin.' });
    }

    if (deptDoc.otAllowedDate && deptDoc.otAllowedDate !== finalDate) {
      const [y, m, d] = deptDoc.otAllowedDate.split('-');
      return res.status(400).json({
        message: `Trưởng phòng hiện chỉ mở đăng ký OT cho ngày ${d}/${m}/${y}. Vui lòng chọn đúng ngày được mở.`
      });
    }

    const schedule = resolveScheduleForDate(finalDate);

    // Time validation
    const reqStart = getOTDateTime(finalDate, requestedStartTime, schedule, false);
    const reqEnd = getOTDateTime(finalDate, requestedEndTime, schedule, false);

    if (reqStart >= reqEnd) {
      return res.status(400).json({ message: 'Thời gian bắt đầu OT phải trước thời gian kết thúc.' });
    }

    // Check Leave overlap
    const dateObj = new Date(date);
    const hasLeave = await LeaveRequest.findOne({
      user: req.user._id,
      status: 'approved',
      startDate: { $lte: dateObj },
      endDate: { $gte: dateObj }
    });
    if (hasLeave) {
      return res.status(400).json({ message: 'Bạn không thể đăng ký OT trong ngày đang xin nghỉ phép.' });
    }

    // Check OT duplicate / overlap
    const overlap = await OvertimeRequest.findOne({
      user: req.user._id,
      date,
      status: { $in: ['pending', 'approved'] },
      $or: [
        { requestedStartTime: { $lte: requestedEndTime }, requestedEndTime: { $gte: requestedStartTime } }
      ]
    });
    if (overlap) {
      return res.status(400).json({ message: 'Bạn đã có đơn đăng ký OT khác trùng lặp trong ngày này.' });
    }

    const userDeptId = req.user.department?._id || req.user.department;
    const ot = await OvertimeRequest.create({
      user: req.user._id,
      department: userDeptId,
      date: deptDoc.otAllowedDate || date,
      requestedStartTime,
      requestedEndTime,
      reason: finalReason,
      status: 'pending'
    });

    // Notify Managers
    const managers = await User.find({ 
      $or: [
        { role: 'manager', department: userDeptId },
        { role: 'admin' },
        { permissions: 'manage_hr' }
      ]
    });
    
    const io = req.app.get('io');
    managers.forEach(manager => {
      createNotification(io, {
        userId: manager._id,
        type: 'new_ot_request',
        title: 'Đơn OT mới',
        message: `${req.user.name} đã đăng ký làm thêm giờ ngày ${date}.`,
        data: { otId: ot._id }
      });
    });

    res.status(201).json(ot);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get my OT requests
// @route   GET /api/overtime/my
// @access  Private
const getMyOvertime = async (req, res) => {
  try {
    const ots = await OvertimeRequest.find({ user: req.user._id })
      .populate('approverId', 'name')
      .sort({ createdAt: -1 });
    res.json(ots);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get department OT
// @route   GET /api/overtime/department
// @access  Manager
const getDepartmentOvertime = async (req, res) => {
  try {
    const userDeptId = req.user.department?._id || req.user.department;
    const ots = await OvertimeRequest.find({ department: userDeptId })
      .populate('user', 'name email position')
      .sort({ createdAt: -1 });
    res.json(ots);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get all OT
// @route   GET /api/overtime
// @access  Admin
const getAllOvertime = async (req, res) => {
  try {
    const ots = await OvertimeRequest.find()
      .populate('user', 'name department position')
      .populate('approverId', 'name')
      .sort({ createdAt: -1 });
    res.json(ots);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update OT status (Approve/Reject)
// @route   PUT /api/overtime/:id/status
// @access  Manager/Admin
const updateOvertimeStatus = async (req, res) => {
  try {
    const { status, rejectionReason } = req.body;
    
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ' });
    }

    const ot = await OvertimeRequest.findById(req.params.id).populate('user', 'department');
    if (!ot) return res.status(404).json({ message: 'Không tìm thấy đơn OT.' });

    if (ot.status !== 'pending') return res.status(400).json({ message: 'Đơn này đã được xử lý.' });
    if (req.user._id.equals(ot.user._id)) return res.status(403).json({ message: 'Bạn không thể tự duyệt đơn.' });

    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const hasHRManage = req.user.role === 'admin' ||
      req.user.permissions?.includes('manage_hr') ||
      (req.user.role === 'manager' && (deptName === 'HR' || deptName.toLowerCase().includes('hr') || deptName.toLowerCase().includes('nhân sự')));
    const userDeptId = req.user.department?._id || req.user.department;
    const targetDeptId = ot.user?.department?._id || ot.user?.department;

    if (!hasHRManage && req.user.role === 'manager' && String(targetDeptId) !== String(userDeptId)) {
       return res.status(403).json({ message: 'Không có quyền duyệt cho nhân viên phòng khác.' });
    }

    if (status === 'approved') {
      const schedule = resolveScheduleForDate(ot.date);
      const attendance = await Attendance.findOne({ userId: ot.user._id, date: ot.date });
      const reqStart = getOTDateTime(ot.date, ot.requestedStartTime, schedule.isWorkingDay ? schedule : null);
      const reqEnd = getOTDateTime(ot.date, ot.requestedEndTime, schedule.isWorkingDay ? schedule : null);
      const plannedMinutes = reqStart && reqEnd && reqEnd > reqStart
        ? Math.round((reqEnd.getTime() - reqStart.getTime()) / 60000)
        : 0;

      if (attendance && attendance.checkOut) {
        if (schedule.isWorkingDay && schedule.endTime) {
          const shiftEnd = getShiftDateTime(ot.date, schedule.endTime, false);
          const actualValid = calculateValidOTMinutes(reqStart, reqEnd, attendance.checkOut, shiftEnd, attendance.checkIn);
          ot.validOtMinutes = actualValid > 0 ? actualValid : plannedMinutes;
          ot.actualStartTime = shiftEnd > reqStart ? shiftEnd : reqStart;
          ot.actualEndTime = attendance.checkOut;
        } else {
          // Sunday or Holiday
          const actualValid = calculateValidOTMinutes(reqStart, reqEnd, attendance.checkOut, null, attendance.checkIn);
          ot.validOtMinutes = actualValid > 0 ? actualValid : plannedMinutes;
          ot.actualStartTime = attendance.checkIn > reqStart ? attendance.checkIn : reqStart;
          ot.actualEndTime = attendance.checkOut;
        }
      } else {
        // Nếu duyệt trước khi nhân viên Check-out (hoặc trong khi demo ban ngày), ghi nhận số phút theo khung giờ đăng ký đã được Trưởng phòng duyệt
        ot.validOtMinutes = plannedMinutes;
      }
      
      ot.status = 'approved';
      ot.approvedAt = new Date();
    } else {
      ot.status = 'rejected';
      ot.rejectedAt = new Date();
      ot.rejectionReason = rejectionReason || '';
      ot.validOtMinutes = 0;
    }

    ot.approverId = req.user._id;
    await ot.save();

    const io = req.app.get('io');
    createNotification(io, {
      userId: ot.user._id,
      type: status === 'approved' ? 'ot_approved' : 'ot_rejected',
      title: status === 'approved' ? 'Đơn OT được duyệt' : 'Đơn OT bị từ chối',
      message: `Đơn OT ngày ${ot.date} của bạn đã được ${status === 'approved' ? 'chấp nhận' : 'từ chối'}.`,
      data: { otId: ot._id }
    });

    res.json(ot);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Cancel OT request
// @route   PUT /api/overtime/:id/cancel
// @access  Private
const cancelOvertime = async (req, res) => {
  try {
    const ot = await OvertimeRequest.findById(req.params.id);
    if (!ot) return res.status(404).json({ message: 'Không tìm thấy đơn OT.' });

    const isOwner = ot.user.equals(req.user._id);
    const hasHRManage = req.user.role === 'admin' || req.user.permissions?.includes('manage_hr');

    if (!isOwner && !hasHRManage) return res.status(403).json({ message: 'Không có quyền hủy đơn này.' });
    
    if (isOwner && ot.status !== 'pending') {
      return res.status(400).json({ message: 'Chỉ có thể tự hủy đơn đang chờ duyệt.' });
    }

    ot.status = 'cancelled';
    ot.validOtMinutes = 0;
    await ot.save();

    res.json({ message: 'Đã hủy đơn OT.', ot });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  getDepartmentOtConfig,
  updateDepartmentOtConfig,
  createOvertimeRequest,
  getMyOvertime,
  getDepartmentOvertime,
  getAllOvertime,
  updateOvertimeStatus,
  cancelOvertime
};
