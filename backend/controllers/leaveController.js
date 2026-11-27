const LeaveRequest = require('../models/LeaveRequest');
const User = require('../models/User');
const { createNotification } = require('./notificationController');
const { resolveScheduleForDate } = require('../utils/timeUtils');

/**
 * Calculate working leave days based on Weekly Fixed Schedule Resolver
 * Mon-Fri = 1.0, Sat = 0.5, Sun = 0, Holiday = 0
 */
const calculateWorkingDaysBySchedule = (startDate, endDate) => {
  let current = new Date(startDate);
  current.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);

  let totalDays = 0;
  while (current <= end) {
    const yearStr = current.getFullYear();
    const monthStr = String(current.getMonth() + 1).padStart(2, '0');
    const dayStr = String(current.getDate()).padStart(2, '0');
    const dateKey = `${yearStr}-${monthStr}-${dayStr}`;

    const schedule = resolveScheduleForDate(dateKey);
    if (schedule.isWorkingDay) {
      totalDays += schedule.workdayValue;
    }

    current.setDate(current.getDate() + 1);
  }

  return Math.round(totalDays * 100) / 100;
};

// @desc    Create a new leave request
// @route   POST /api/leaves
// @access  Private
const createLeaveRequest = async (req, res) => {
  try {
    const { startDate, endDate, reason, leaveType } = req.body;
    
    if (!startDate || !endDate || !reason || !leaveType) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đầy đủ thông tin' });
    }

    if (new Date(startDate) > new Date(endDate)) {
      return res.status(400).json({ message: 'Ngày bắt đầu không thể sau ngày kết thúc.' });
    }

    // Dynamic calculation using Weekly Fixed Schedule
    let totalDays = calculateWorkingDaysBySchedule(startDate, endDate);
    if (leaveType === 'Late/Early Permission') {
      totalDays = 0;
    } else if (totalDays <= 0) {
      return res.status(400).json({ message: 'Khoảng thời gian này rơi vào ngày nghỉ/ngày lễ, không cần xin nghỉ phép.' });
    }

    // Determine isPaid flag
    const isPaid = !(leaveType === 'Unpaid Leave' || leaveType === 'Maternity' || req.body.isPaid === false);

    // Validate leave quota (only for paid annual leave)
    if (leaveType === 'Annual Leave' || (isPaid && leaveType !== 'Late/Early Permission' && leaveType !== 'Sick Leave')) {
      const leaveQuota = req.user.leaveQuota || 15;
      const approvedLeaves = await LeaveRequest.find({ 
        user: req.user._id, 
        status: 'approved',
        leaveType: { $in: ['Annual Leave', 'Other'] },
        isPaid: true
      });
      const usedDays = approvedLeaves.reduce((acc, l) => acc + l.totalDays, 0);

      if (usedDays + totalDays > leaveQuota) {
        const remaining = leaveQuota - usedDays;
        return res.status(400).json({ 
          message: `Bạn chỉ còn ${Math.max(0, remaining)} ngày phép khả dụng (đã dùng: ${usedDays}). Vui lòng chọn loại đơn 'Nghỉ không lương'.` 
        });
      }
    }

    // Check overlapping dates
    const overlap = await LeaveRequest.findOne({
      user: req.user._id,
      status: { $in: ['pending', 'approved'] },
      $or: [
        { startDate: { $lte: new Date(endDate) }, endDate: { $gte: new Date(startDate) } }
      ]
    });

    if (overlap) {
      return res.status(400).json({ 
        message: 'Bạn đã có đơn nghỉ phép trùng khoảng thời gian này (đang chờ hoặc đã duyệt).' 
      });
    }

    // Also check Attendance (Cannot request leave if already attended)
    const startStr = new Date(startDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const endStr = new Date(endDate).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
    const Attendance = require('../models/Attendance');
    const existingAttendance = await Attendance.findOne({
      userId: req.user._id,
      date: { $gte: startStr, $lte: endStr }
    });
    if (existingAttendance) {
      return res.status(400).json({ message: 'Bạn đã có dữ liệu chấm công trong khoảng thời gian này.' });
    }

    const userDeptId = req.user.department?._id || req.user.department;
    const leave = await LeaveRequest.create({
      user: req.user._id,
      department: userDeptId,
      leaveType,
      isPaid,
      totalDays,
      startDate,
      endDate,
      reason,
      status: 'pending'
    });

    // Notify managers in the department or Admin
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
        type: 'new_leave_request',
        title: 'Đơn nghỉ phép mới',
        message: `${req.user.name} đã gửi đơn xin nghỉ phép ${totalDays} ngày.`,
        data: { leaveId: leave._id }
      });
    });

    res.status(201).json(leave);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get current user's leave requests
// @route   GET /api/leaves/my
// @access  Private
const getMyLeaves = async (req, res) => {
  try {
    const leaves = await LeaveRequest.find({ user: req.user._id })
      .populate('approverId', 'name')
      .sort({ createdAt: -1 });

    const used = leaves.filter(l => l.status === 'approved').reduce((acc, curr) => acc + curr.totalDays, 0);
    const pending = leaves.filter(l => l.status === 'pending').length;
    const leaveQuota = req.user.leaveQuota || 15;

    res.json({
      leaves,
      stats: {
        total: leaveQuota,
        used: Math.round(used * 100) / 100,
        remaining: Math.round(Math.max(0, leaveQuota - used) * 100) / 100,
        pending
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get leave requests for manager's department
// @route   GET /api/leaves/department
// @access  Manager
const getDepartmentLeaves = async (req, res) => {
  try {
    const userDeptId = req.user.department?._id || req.user.department;
    const deptUsers = await User.find({ department: userDeptId }).select('_id').lean();
    const deptUserIds = deptUsers.map(u => u._id);
    const leaves = await LeaveRequest.find({
      $or: [
        { department: String(userDeptId) },
        { user: { $in: deptUserIds } }
      ]
    })
      .populate({
        path: 'user',
        select: 'name email employeeCode role department position',
        populate: [
          { path: 'department', select: 'name code' },
          { path: 'position', select: 'name' }
        ]
      })
      .populate('approverId', 'name role')
      .sort({ createdAt: -1 });
    res.json(leaves);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Approve or reject a leave request
// @route   PUT /api/leaves/:id/status
// @access  Manager/Admin
const updateLeaveStatus = async (req, res) => {
  try {
    const { status, rejectionReason, comment } = req.body;
    const finalRejectionReason = rejectionReason !== undefined ? rejectionReason : (comment || '');

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Trạng thái không hợp lệ' });
    }

    const leave = await LeaveRequest.findById(req.params.id).populate('user', 'name role department leaveQuota');
    
    if (!leave) {
      return res.status(404).json({ message: 'Không tìm thấy đơn xin nghỉ phép' });
    }

    if (leave.status !== 'pending') {
      return res.status(400).json({ message: 'Đơn này đã được xử lý.' });
    }

    if (req.user._id.equals(leave.user._id)) {
      return res.status(403).json({ message: 'Bạn không thể tự duyệt đơn của chính mình. Đơn của Trưởng phòng do Ban Giám đốc (Super Admin) phê duyệt.' });
    }

    // Phân cấp thẩm quyền duyệt đơn:
    // 1. Trưởng phòng chuyên môn (manager): Chỉ duyệt đơn cho nhân viên (employee) trong phòng mình; không duyệt đơn của Trưởng phòng khác.
    // 2. Super Admin (Ban Giám đốc): Duyệt đơn của các cấp Trưởng phòng, hoặc duyệt thay cho các phòng ban đang khuyết Trưởng phòng.
    const userDeptId = req.user.department?._id || req.user.department;
    const targetDeptId = leave.user?.department?._id || leave.user?.department;

    if (req.user.role === 'manager') {
      if (leave.user?.role === 'manager' || leave.user?.role === 'admin') {
        return res.status(403).json({
          message: 'Đơn xin nghỉ của cấp Trưởng phòng thuộc thẩm quyền phê duyệt trực tiếp của Ban Giám đốc (Super Admin).'
        });
      }
      if (String(targetDeptId) !== String(userDeptId)) {
        return res.status(403).json({ message: 'Trưởng phòng chuyên môn chỉ có quyền duyệt đơn cho nhân viên thuộc phòng ban của mình.' });
      }
    }

    if (status === 'approved') {
      // Validate Quota again during approval (only for paid annual/other leave that consumes quota)
      if (leave.leaveType === 'Annual Leave' || (leave.isPaid && leave.leaveType !== 'Late/Early Permission' && leave.leaveType !== 'Sick Leave')) {
        const leaveQuota = leave.user.leaveQuota || 15;
        const approvedLeaves = await LeaveRequest.find({
          user: leave.user._id,
          status: 'approved',
          leaveType: { $in: ['Annual Leave', 'Other'] },
          isPaid: true
        });
        const usedDays = approvedLeaves.reduce((acc, l) => acc + l.totalDays, 0);

        if (usedDays + leave.totalDays > leaveQuota) {
          return res.status(400).json({ message: `Nhân viên chỉ còn ${Math.max(0, leaveQuota - usedDays)} ngày phép, không đủ để duyệt ${leave.totalDays} ngày.` });
        }
      }
      
      leave.status = 'approved';
      leave.approvedAt = new Date();
    } else if (status === 'rejected') {
      leave.status = 'rejected';
      leave.rejectedAt = new Date();
      leave.rejectionReason = finalRejectionReason;
    }

    leave.approverId = req.user._id;

    await leave.save();
    
    const io = req.app.get('io');
    createNotification(io, {
      userId: leave.user._id,
      type: status === 'approved' ? 'leave_approved' : 'leave_rejected',
      title: status === 'approved' ? 'Đơn nghỉ phép được duyệt' : 'Đơn nghỉ phép bị từ chối',
      message: `Đơn xin nghỉ phép của bạn từ ${new Date(leave.startDate).toLocaleDateString('vi-VN')} đã được ${status === 'approved' ? 'chấp nhận' : 'từ chối'}.`,
      data: { leaveId: leave._id }
    });

    res.json(leave);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Employee cancel own leave request
// @route   PUT /api/leaves/:id/cancel
// @access  Private
const cancelLeave = async (req, res) => {
  try {
    const leave = await LeaveRequest.findById(req.params.id);
    if (!leave) return res.status(404).json({ message: 'Không tìm thấy đơn nghỉ phép.' });

    const isOwner = leave.user.equals(req.user._id);
    const hasHRManage = req.user.role === 'admin' || req.user.permissions?.includes('manage_hr');

    if (!isOwner && !hasHRManage) {
      return res.status(403).json({ message: 'Bạn không có quyền hủy đơn này.' });
    }

    if (leave.status === 'rejected' || leave.status === 'cancelled') {
      return res.status(400).json({ message: 'Đơn này không thể hủy.' });
    }

    const now = new Date();
    if (isOwner && leave.status === 'approved' && new Date(leave.startDate) <= now) {
      return res.status(400).json({ message: 'Không thể tự hủy đơn đã đến/qua ngày bắt đầu nghỉ. Vui lòng liên hệ HR.' });
    }

    leave.status = 'cancelled';
    await leave.save();

    res.json({ message: 'Đã hủy đơn nghỉ phép.', leave });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get all leave requests
// @route   GET /api/leaves
// @access  Admin/HR
const getAllLeaves = async (req, res) => {
  try {
    const Department = require('../models/Department');
    const [leaves, departments, activeManagers] = await Promise.all([
      LeaveRequest.find()
        .populate({
          path: 'user',
          select: 'name email employeeCode role department position',
          populate: [
            { path: 'department', select: 'name code managerId' },
            { path: 'position', select: 'name' }
          ]
        })
        .populate('approverId', 'name role')
        .sort({ createdAt: -1 }),
      Department.find().select('_id name managerId').lean(),
      User.find({ role: 'manager', isActive: { $ne: false } }).select('_id department').lean()
    ]);

    const deptsWithManager = new Set();
    departments.forEach(d => {
      if (d.managerId) deptsWithManager.add(String(d._id));
    });
    activeManagers.forEach(m => {
      if (m.department) deptsWithManager.add(String(m.department));
    });

    const enriched = leaves.map(l => {
      const obj = l.toObject();
      const userDeptId = obj.user?.department?._id || obj.user?.department;
      const isDeptVacant = !userDeptId || !deptsWithManager.has(String(userDeptId));
      obj.isManagerRequest = obj.user?.role === 'manager';
      obj.isVacantDeptRequest = isDeptVacant;
      return obj;
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  createLeaveRequest,
  getMyLeaves,
  getDepartmentLeaves,
  updateLeaveStatus,
  cancelLeave,
  getAllLeaves,
};
