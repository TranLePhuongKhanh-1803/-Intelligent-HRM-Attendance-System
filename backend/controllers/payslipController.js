const Payslip = require('../models/Payslip');

// @desc    Get all payslips
// @route   GET /api/payslips
const getAllPayslips = async (req, res) => {
  try {
    const { month, year } = req.query;
    const query = {};

    if (month) query.month = Number(month);
    if (year) query.year = Number(year);

    let isAccounting = false;
    if (req.user && req.user.department) {
      const Department = require('../models/Department');
      const dept = await Department.findById(req.user.department);
      if (dept && dept.name === 'Accounting') isAccounting = true;
    }

    if (req.user.role === 'manager' && !isAccounting) {
      const User = require('../models/User');
      const departmentUsers = await User.find({ department: req.user.department }).select('_id');
      query.userId = { $in: departmentUsers.map(u => u._id) };
    }

    const payslips = await Payslip.find(query).sort({ createdAt: -1 });
    res.json(payslips);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get my payslips
// @route   GET /api/payslips/my
const getMyPayslips = async (req, res) => {
  try {
    const { month, year } = req.query;
    const query = { userId: req.user._id };
    
    if (month) query.month = Number(month);
    if (year) query.year = Number(year);

    const payslips = await Payslip.find(query).sort({ year: -1, month: -1 });
    res.json(payslips);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get single payslip by ID
// @route   GET /api/payslips/:id
const getPayslipById = async (req, res) => {
  try {
    const payslip = await Payslip.findById(req.params.id);
    if (!payslip) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu lương.' });
    }
    
    // Check ownership or Admin / Accounting Manager rights (Line Managers cannot view other employees' payslips)
    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isAccountingOrAdmin =
      req.user.role === 'admin' ||
      Boolean(req.user.permissions?.includes('manage_salary')) ||
      (req.user.role === 'manager' &&
        (deptName === 'Accounting' ||
          deptName.toLowerCase().includes('kế toán') ||
          deptName.toLowerCase().includes('accounting')));

    if (payslip.userId.toString() !== req.user._id.toString() && !isAccountingOrAdmin) {
      return res.status(403).json({ message: 'Bạn không có quyền truy cập phiếu lương của nhân sự khác.' });
    }
    
    // If employee reads it for the first time
    if (payslip.userId.toString() === req.user._id.toString() && payslip.status === 'unread') {
      payslip.status = 'read';
      await payslip.save();
    }
    
    res.json(payslip);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Submit a complaint on payslip
// @route   PUT /api/payslips/:id/complaint
const submitComplaint = async (req, res) => {
  try {
    const { complaintNote } = req.body;
    if (!complaintNote || !complaintNote.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập nội dung khiếu nại / phản hồi.' });
    }

    const payslip = await Payslip.findById(req.params.id);
    if (!payslip) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu lương.' });
    }

    // Must be the owner
    if (payslip.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Bạn chỉ có thể khiếu nại phiếu lương của chính mình.' });
    }

    payslip.status = 'complained';
    payslip.complaintNote = complaintNote.trim();
    payslip.complaintAt = new Date();
    await payslip.save();

    res.json({ message: 'Đã gửi khiếu nại thành công. Kế toán sẽ xem xét và phản hồi sớm.', payslip });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Resolve a complaint on payslip (Accounting / Admin)
// @route   PUT /api/payslips/:id/resolve
const resolveComplaint = async (req, res) => {
  try {
    const { resolutionNote } = req.body;
    if (!resolutionNote || !resolutionNote.trim()) {
      return res.status(400).json({ message: 'Vui lòng nhập nội dung phản hồi / giải quyết.' });
    }

    const payslip = await Payslip.findById(req.params.id);
    if (!payslip) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu lương.' });
    }

    payslip.status = 'resolved';
    payslip.resolutionNote = resolutionNote.trim();
    payslip.resolvedAt = new Date();
    payslip.resolvedBy = req.user._id;
    await payslip.save();

    res.json({ message: 'Đã cập nhật phản hồi giải quyết khiếu nại thành công.', payslip });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  getAllPayslips,
  getMyPayslips,
  getPayslipById,
  submitComplaint,
  resolveComplaint,
};
