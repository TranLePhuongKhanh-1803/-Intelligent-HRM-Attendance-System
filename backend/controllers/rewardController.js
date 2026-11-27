const RewardProposal = require('../models/RewardProposal');
const User = require('../models/User');
const { createNotification } = require('./notificationController');

const checkIsHRUser = (user) => {
  if (!user) return false;
  if (user.role === 'admin' || user.permissions?.includes('manage_hr')) return true;
  const deptName = user.department?.name || (typeof user.department === 'string' ? user.department : '');
  const lower = deptName.toLowerCase();
  return user.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự'));
};

// @desc    Tạo phiếu đề xuất khen thưởng nhân viên (UC-24)
// @route   POST /api/rewards
const createRewardProposal = async (req, res) => {
  try {
    const { recipientId, rewardType, amount, reason, evidenceUrl } = req.body;

    if (!recipientId || !amount || !reason) {
      return res.status(400).json({ message: 'Vui lòng điền đầy đủ: Nhân viên nhận thưởng, Số tiền và Lý do khen thưởng.' });
    }

    if (Number(amount) <= 0) {
      return res.status(400).json({ message: 'Số tiền thưởng đề xuất phải lớn hơn 0 VNĐ.' });
    }

    const recipient = await User.findById(recipientId);
    if (!recipient) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên được đề xuất.' });
    }

    const isHR = checkIsHRUser(req.user);

    // Manager can only propose for employees in their department (unless HR Manager) and cannot self-reward
    if (req.user.role === 'manager') {
      if (String(recipient._id) === String(req.user._id)) {
        return res.status(400).json({ message: 'Trưởng phòng không thể tự lập phiếu đề xuất khen thưởng cho chính mình.' });
      }
      const userDept = req.user.department?._id || req.user.department;
      const recDept = recipient.department?._id || recipient.department;
      if (!isHR && String(userDept) !== String(recDept)) {
        return res.status(403).json({ message: 'Quản lý chỉ được lập đề xuất khen thưởng cho nhân viên trong phòng ban của mình.' });
      }
    }

    const proposal = await RewardProposal.create({
      proposer: req.user._id,
      recipient: recipient._id,
      department: recipient.department?._id || recipient.department,
      rewardType: rewardType || 'Monthly_Excellence',
      amount: Number(amount),
      reason: reason.trim(),
      evidenceUrl: evidenceUrl || '',
      status: 'pending',
    });

    // Notify admins & HR Managers via Socket.IO
    const io = req.app.get('io');
    const adminsAndHr = await User.find({
      $or: [{ role: 'admin' }, { permissions: 'manage_hr' }, { role: 'manager' }]
    }).populate('department', 'name');
    const targetUsers = adminsAndHr.filter(u => u.role === 'admin' || checkIsHRUser(u));

    for (const target of targetUsers) {
      await createNotification(io, {
        userId: target._id,
        type: 'general',
        title: 'Đề xuất khen thưởng mới (UC-24)',
        message: `${req.user.name} đã đề xuất khen thưởng cho nhân viên ${recipient.name} với số tiền ${Number(amount).toLocaleString('vi-VN')} đ.`,
        data: { proposalId: proposal._id },
      });
    }

    const populated = await RewardProposal.findById(proposal._id)
      .populate('proposer', 'name email employeeCode')
      .populate('recipient', 'name email employeeCode department position')
      .populate('department', 'name');

    res.status(201).json({
      message: 'Tạo phiếu đề xuất thưởng thành công! Đang chờ HR và Kế toán phê duyệt.',
      proposal: populated,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Lấy danh sách đề xuất khen thưởng
// @route   GET /api/rewards
const getRewardProposals = async (req, res) => {
  try {
    const { status, department } = req.query;
    const filter = {};

    if (status) {
      filter.status = status;
    }

    if (department) {
      filter.department = department;
    }

    const isHR = checkIsHRUser(req.user);

    // Role filtering: HR & Admin see all proposals across the company; Line Managers see their department's proposals
    if (req.user.role === 'manager' && !isHR) {
      const userDept = req.user.department?._id || req.user.department;
      filter.$or = [
        { proposer: req.user._id },
        { department: userDept }
      ];
    } else if (req.user.role === 'employee') {
      filter.recipient = req.user._id;
    }

    const proposals = await RewardProposal.find(filter)
      .populate('proposer', 'name email employeeCode')
      .populate('recipient', 'name email employeeCode department position')
      .populate('department', 'name')
      .populate('reviewer', 'name email')
      .sort({ createdAt: -1 });

    res.json(proposals);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Phê duyệt đề xuất khen thưởng
// @route   POST /api/rewards/:id/approve
const approveRewardProposal = async (req, res) => {
  try {
    const { reviewNote } = req.body;
    const proposal = await RewardProposal.findById(req.params.id)
      .populate('proposer', 'name email')
      .populate('recipient', 'name email');

    if (!proposal) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu đề xuất khen thưởng.' });
    }

    if (proposal.status !== 'pending') {
      return res.status(400).json({ message: 'Phiếu này đã được xử lý từ trước.' });
    }

    proposal.status = 'approved';
    proposal.reviewer = req.user._id;
    proposal.reviewNote = reviewNote || 'Đã phê duyệt đề xuất khen thưởng';
    proposal.reviewedAt = new Date();
    await proposal.save();

    // Tự động đồng bộ tiền thưởng vào Bảng lương nháp (draft) của tháng hiện tại (nếu Kế toán đã chạy tính lương trước đó)
    const reviewDate = proposal.reviewedAt;
    const rewardMonth = reviewDate.getMonth() + 1;
    const rewardYear = reviewDate.getFullYear();
    let syncedToDraftSalary = false;
    try {
      const Salary = require('../models/Salary');
      const draftSalary = await Salary.findOne({
        userId: proposal.recipient?._id || proposal.recipient,
        month: rewardMonth,
        year: rewardYear,
        status: { $in: ['draft', 'pending'] }
      });
      if (draftSalary) {
        const rewardAmt = Number(proposal.amount || 0);
        draftSalary.bonus = Number(draftSalary.bonus || 0) + rewardAmt;
        draftSalary.grossSalary = Math.round(Number(draftSalary.grossSalary || 0) + rewardAmt);
        draftSalary.netSalary = Math.max(
          0,
          Math.round(
            draftSalary.grossSalary -
            Number(draftSalary.latePenalty || 0) -
            Number(draftSalary.earlyLeavePenalty || 0) -
            Number(draftSalary.insuranceDeduction || 0) -
            Number(draftSalary.otherDeductions || 0)
          )
        );
        await draftSalary.save();
        syncedToDraftSalary = true;
      }
    } catch (salErr) {
      console.error('Auto-sync reward to salary error:', salErr.message);
    }

    const io = req.app.get('io');

    // Notify Accounting Managers (Trưởng phòng Kế toán) để biết khoản thưởng vừa được duyệt và đã cộng vào bảng lương
    try {
      const managers = await User.find({
        $or: [{ role: 'manager' }, { permissions: 'manage_salary' }]
      }).populate('department', 'name');
      const accountingManagers = managers.filter(u => {
        const dName = (u.department?.name || '').toLowerCase();
        return u.permissions?.includes('manage_salary') || dName.includes('accounting') || dName.includes('kế toán');
      });

      for (const accMgr of accountingManagers) {
        await createNotification(io, {
          userId: accMgr._id,
          type: 'salary_calculated',
          title: 'Khen thưởng mới được HR duyệt (Đồng bộ Lương)',
          message: `HR vừa duyệt thưởng ${Number(proposal.amount).toLocaleString('vi-VN')} đ cho ${proposal.recipient?.name} (${proposal.rewardType}). ${syncedToDraftSalary ? `Đã tự động cộng vào bảng lương nháp T${rewardMonth}/${rewardYear}.` : `Sẽ tự động cộng khi tính bảng lương T${rewardMonth}/${rewardYear}.`}`,
          data: { proposalId: proposal._id, link: '/admin/salary' },
        });
      }
    } catch (accNotifErr) {
      console.error('Notify accounting error:', accNotifErr.message);
    }

    // Notify proposer
    if (proposal.proposer) {
      await createNotification(io, {
        userId: proposal.proposer._id,
        type: 'general',
        title: 'Đề xuất khen thưởng đã được phê duyệt',
        message: `Đề xuất khen thưởng cho nhân viên ${proposal.recipient?.name} đã được phê duyệt thành công.`,
        data: { proposalId: proposal._id },
      });
    }

    // Notify recipient
    if (proposal.recipient) {
      await createNotification(io, {
        userId: proposal.recipient._id,
        type: 'general',
        title: 'Chúc mừng! Bạn nhận được khen thưởng thành tích',
        message: `Bạn được khen thưởng số tiền ${proposal.amount.toLocaleString('vi-VN')} đ cho thành tích: ${proposal.reason}.`,
        data: { proposalId: proposal._id },
      });
    }

    res.json({
      message: 'Phê duyệt đề xuất khen thưởng thành công!',
      proposal,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Từ chối đề xuất khen thưởng
// @route   POST /api/rewards/:id/reject
const rejectRewardProposal = async (req, res) => {
  try {
    const { reviewNote } = req.body;

    if (!reviewNote) {
      return res.status(400).json({ message: 'Vui lòng cung cấp lý do từ chối đề xuất.' });
    }

    const proposal = await RewardProposal.findById(req.params.id).populate('proposer', 'name email');

    if (!proposal) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu đề xuất khen thưởng.' });
    }

    if (proposal.status !== 'pending') {
      return res.status(400).json({ message: 'Phiếu này đã được xử lý từ trước.' });
    }

    proposal.status = 'rejected';
    proposal.reviewer = req.user._id;
    proposal.reviewNote = reviewNote;
    proposal.reviewedAt = new Date();
    await proposal.save();

    const io = req.app.get('io');

    // Notify proposer
    if (proposal.proposer) {
      await createNotification(io, {
        userId: proposal.proposer._id,
        type: 'general',
        title: 'Đề xuất khen thưởng bị từ chối',
        message: `Đề xuất khen thưởng của bạn đã bị từ chối với lý do: ${reviewNote}`,
        data: { proposalId: proposal._id },
      });
    }

    res.json({
      message: 'Đã từ chối đề xuất khen thưởng.',
      proposal,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  createRewardProposal,
  getRewardProposals,
  approveRewardProposal,
  rejectRewardProposal,
};
