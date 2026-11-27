const RecruitmentProposal = require('../models/RecruitmentProposal');
const User = require('../models/User');
const { createNotification } = require('./notificationController');

const checkIsHRUser = (user) => {
  if (!user) return false;
  if (user.role === 'admin' || user.permissions?.includes('manage_hr')) return true;
  const deptName = user.department?.name || (typeof user.department === 'string' ? user.department : '');
  const lower = deptName.toLowerCase();
  return user.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự'));
};

// @desc    Lập phiếu đề xuất tuyển dụng (UC-26)
// @route   POST /api/recruitments
const createRecruitmentProposal = async (req, res) => {
  try {
    const { positionTitle, department, quantity, expectedSalary, reason, requirements, expectedStartDate } = req.body;

    const isHR = checkIsHRUser(req.user);
    let targetDept = department;
    if (req.user.role === 'manager' && !isHR) {
      const userDept = req.user.department?._id || req.user.department;
      if (department && String(department) !== String(userDept)) {
        return res.status(403).json({ message: 'Trưởng phòng chỉ được lập đề xuất tuyển dụng cho phòng ban của mình.' });
      }
      targetDept = userDept;
    } else if (!targetDept && req.user.department) {
      targetDept = req.user.department?._id || req.user.department;
    }

    if (!positionTitle || !targetDept) {
      return res.status(400).json({ message: 'Vui lòng điền chức danh/vị trí và phòng ban cần tuyển.' });
    }

    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      return res.status(400).json({ message: 'Số lượng nhân sự cần tuyển phải lớn hơn 0.' });
    }

    const proposal = await RecruitmentProposal.create({
      proposer: req.user._id,
      department: targetDept,
      positionTitle: positionTitle.trim(),
      quantity: qty,
      expectedSalary: Number(expectedSalary) || 0,
      reason: reason || 'Expansion',
      requirements: requirements || '',
      expectedStartDate: expectedStartDate ? new Date(expectedStartDate) : null,
      status: 'pending',
    });

    // Notify HR Managers and Admins via Socket.IO
    const io = req.app.get('io');
    const hrUsers = await User.find({
      $or: [
        { role: 'admin' },
        { permissions: 'manage_hr' },
        { role: 'manager' }
      ]
    }).populate('department', 'name');

    const targetUsers = hrUsers.filter(u => u.role === 'admin' || checkIsHRUser(u));
    const uniqueTargets = Array.from(new Set(targetUsers.map(u => String(u._id))));

    for (const targetId of uniqueTargets) {
      await createNotification(io, {
        userId: targetId,
        type: 'general',
        title: 'Đề xuất tuyển dụng mới từ Trưởng phòng',
        message: `${req.user.name} đã đề xuất tuyển ${qty} vị trí "${positionTitle}". Vui lòng thẩm định và phê duyệt.`,
        data: { proposalId: proposal._id },
      });
    }

    const populated = await RecruitmentProposal.findById(proposal._id)
      .populate('proposer', 'name email employeeCode')
      .populate('department', 'name');

    res.status(201).json({
      message: 'Gửi đề xuất tuyển dụng thành công! Đã chuyển tiếp đến Trưởng phòng Nhân sự (HR) để thẩm định và phê duyệt.',
      proposal: populated,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Lấy danh sách đề xuất tuyển dụng
// @route   GET /api/recruitments
const getRecruitmentProposals = async (req, res) => {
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

    // Line managers (excluding HR Manager) only see their department's requisitions or requisitions they created
    if (req.user.role === 'manager' && !isHR) {
      const userDept = req.user.department?._id || req.user.department;
      filter.$or = [
        { proposer: req.user._id },
        { department: userDept }
      ];
    }

    const proposals = await RecruitmentProposal.find(filter)
      .populate('proposer', 'name email employeeCode')
      .populate('department', 'name')
      .populate('reviewer', 'name email')
      .sort({ createdAt: -1 });

    res.json(proposals);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Phê duyệt đề xuất tuyển dụng (UC-27)
// @route   POST /api/recruitments/:id/approve
const approveRecruitmentProposal = async (req, res) => {
  try {
    const { reviewNote } = req.body;
    const proposal = await RecruitmentProposal.findById(req.params.id)
      .populate('proposer', 'name email');

    if (!proposal) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu đề xuất tuyển dụng.' });
    }

    if (proposal.status !== 'pending') {
      return res.status(400).json({ message: 'Phiếu đề xuất này đã được xử lý hoặc bị hủy bỏ từ trước.' });
    }

    proposal.status = 'approved';
    proposal.reviewer = req.user._id;
    proposal.reviewNote = reviewNote || 'Đã phê duyệt đề xuất tuyển dụng';
    proposal.reviewedAt = new Date();
    await proposal.save();

    const io = req.app.get('io');
    if (proposal.proposer) {
      await createNotification(io, {
        userId: proposal.proposer._id,
        type: 'general',
        title: 'Đề xuất tuyển dụng đã được phê duyệt',
        message: `Đề xuất tuyển dụng "${proposal.positionTitle}" (Số lượng: ${proposal.quantity}) đã được thông qua. Kế hoạch tuyển dụng sẽ sớm được triển khai.`,
        data: { proposalId: proposal._id },
      });
    }

    res.json({
      message: 'Phê duyệt đề xuất tuyển dụng thành công!',
      proposal,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Từ chối đề xuất tuyển dụng (UC-27)
// @route   POST /api/recruitments/:id/reject
const rejectRecruitmentProposal = async (req, res) => {
  try {
    const { reviewNote } = req.body;

    if (!reviewNote) {
      return res.status(400).json({ message: 'Vui lòng cung cấp lý do từ chối đề xuất tuyển dụng.' });
    }

    const proposal = await RecruitmentProposal.findById(req.params.id)
      .populate('proposer', 'name email');

    if (!proposal) {
      return res.status(404).json({ message: 'Không tìm thấy phiếu đề xuất tuyển dụng.' });
    }

    if (proposal.status !== 'pending') {
      return res.status(400).json({ message: 'Phiếu đề xuất này đã được xử lý hoặc bị hủy bỏ từ trước.' });
    }

    proposal.status = 'rejected';
    proposal.reviewer = req.user._id;
    proposal.reviewNote = reviewNote;
    proposal.reviewedAt = new Date();
    await proposal.save();

    const io = req.app.get('io');
    if (proposal.proposer) {
      await createNotification(io, {
        userId: proposal.proposer._id,
        type: 'general',
        title: 'Đề xuất tuyển dụng bị từ chối',
        message: `Đề xuất tuyển "${proposal.positionTitle}" đã bị từ chối với lý do: ${reviewNote}`,
        data: { proposalId: proposal._id },
      });
    }

    res.json({
      message: 'Đã từ chối đề xuất tuyển dụng.',
      proposal,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  createRecruitmentProposal,
  getRecruitmentProposals,
  approveRecruitmentProposal,
  rejectRecruitmentProposal,
};
