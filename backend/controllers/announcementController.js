const Announcement = require('../models/Announcement');
const User = require('../models/User');
const { createNotification } = require('./notificationController');

const getUserDeptName = (user) => {
  if (!user || !user.department) return '';
  if (typeof user.department === 'object' && user.department.name) {
    return user.department.name;
  }
  if (typeof user.department === 'string') {
    return user.department;
  }
  return '';
};

const isHROrAdmin = (user) => {
  if (!user) return false;
  if (user.role === 'admin' || user.permissions?.includes('manage_hr')) return true;
  const deptName = getUserDeptName(user);
  const lower = deptName.toLowerCase();
  return user.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự'));
};

// @desc    Get active announcements for dashboard
// @route   GET /api/announcements/active
// @access  Private (All authenticated users)
const getActiveAnnouncements = async (req, res) => {
  try {
    const query = { isActive: true };
    if (!isHROrAdmin(req.user)) {
      const deptName = getUserDeptName(req.user);
      const cleanDept = deptName.replace(/^phòng\s+/i, '').trim();
      query.$or = deptName
        ? [
            { department: 'All' },
            { department: { $exists: false } },
            { department: '' },
            { department: deptName },
            { department: cleanDept },
            { department: new RegExp(`^${cleanDept}$`, 'i') },
          ]
        : [{ department: 'All' }, { department: { $exists: false } }, { department: '' }];
    }
    const announcements = await Announcement.find(query)
      .populate('author', 'name role')
      .sort({ createdAt: -1 })
      .limit(8);
    res.json(announcements);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get all announcements
// @route   GET /api/announcements
// @access  Private/Admin or Manager
const getAllAnnouncements = async (req, res) => {
  try {
    const query = {};
    if (!isHROrAdmin(req.user) && req.user.role === 'manager') {
      const deptName = getUserDeptName(req.user);
      const cleanDept = deptName.replace(/^phòng\s+/i, '').trim();
      query.$or = deptName
        ? [
            { department: 'All' },
            { department: { $exists: false } },
            { department: '' },
            { department: deptName },
            { department: cleanDept },
            { department: new RegExp(`^${cleanDept}$`, 'i') },
            { author: req.user._id },
          ]
        : [{ department: 'All' }, { author: req.user._id }];
    }
    const announcements = await Announcement.find(query)
      .populate('author', 'name role')
      .sort({ createdAt: -1 });
    res.json(announcements);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Create a new announcement
// @route   POST /api/announcements
// @access  Private/Admin or Manager
const createAnnouncement = async (req, res) => {
  try {
    const { title, content, type, isActive, department } = req.body;

    if (!title || !content) {
      return res.status(400).json({ message: 'Tiêu đề và nội dung là bắt buộc.' });
    }

    let finalDepartment = 'All';
    if (isHROrAdmin(req.user)) {
      finalDepartment = department || 'All';
    } else if (req.user.role === 'manager') {
      finalDepartment = getUserDeptName(req.user) || 'All';
    }

    const announcement = await Announcement.create({
      title: title.trim(),
      content: content.trim(),
      type: type || 'info',
      isActive: isActive !== undefined ? isActive : true,
      department: finalDepartment,
      author: req.user._id,
    });

    const populated = await Announcement.findById(announcement._id).populate('author', 'name role');

    // Phát thông báo thời gian thực (Socket.IO Bell Notification + Live Dashboard Feed) tới nhân sự thuộc phạm vi nhận
    if (announcement.isActive !== false) {
      try {
        const io = req.app.get('io');
        const allActiveUsers = await User.find({ isActive: { $ne: false } })
          .select('_id department')
          .populate('department', 'name')
          .lean();

        const targetClean = String(finalDepartment || 'All').replace(/^phòng\s+/i, '').trim().toLowerCase();
        const recipients = allActiveUsers.filter((u) => {
          if (finalDepartment === 'All' || !finalDepartment) return true;
          const uDept = getUserDeptName(u).replace(/^phòng\s+/i, '').trim().toLowerCase();
          return uDept === targetClean;
        });

        const scopeLabel = finalDepartment === 'All' ? 'Toàn công ty' : `Phòng ${finalDepartment}`;
        const shortMsg = announcement.content.length > 120
          ? `${announcement.content.slice(0, 120)}...`
          : announcement.content;

        await Promise.all(
          recipients.map(async (recipient) => {
            await createNotification(io, {
              userId: recipient._id,
              type: 'general',
              title: `[Bảng tin ${scopeLabel}] ${announcement.title}`,
              message: `${req.user.name}: ${shortMsg}`,
              data: { announcementId: announcement._id, department: finalDepartment },
            });
            if (io) {
              io.to(`user:${recipient._id.toString()}`).emit('announcement:new', populated);
            }
          })
        );
      } catch (notifErr) {
        console.error('Announcement real-time notification error:', notifErr.message);
      }
    }

    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update an announcement
// @route   PUT /api/announcements/:id
// @access  Private/Admin or Manager
const updateAnnouncement = async (req, res) => {
  try {
    const { title, content, type, isActive, department } = req.body;
    let announcement = await Announcement.findById(req.params.id);

    if (!announcement) {
      return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
    }

    const canManageAll = isHROrAdmin(req.user);
    const deptName = getUserDeptName(req.user);
    if (
      !canManageAll &&
      req.user.role === 'manager' &&
      String(announcement.department) !== String(deptName) &&
      String(announcement.author) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Không có quyền sửa thông báo của phòng ban khác.' });
    }

    if (title !== undefined) announcement.title = title.trim();
    if (content !== undefined) announcement.content = content.trim();
    if (type !== undefined) announcement.type = type;
    if (isActive !== undefined) announcement.isActive = isActive;
    if (canManageAll && department !== undefined) {
      announcement.department = department;
    }

    await announcement.save();

    announcement = await Announcement.findById(announcement._id).populate('author', 'name role');
    res.json(announcement);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Delete an announcement
// @route   DELETE /api/announcements/:id
// @access  Private/Admin or Manager
const deleteAnnouncement = async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);

    if (!announcement) {
      return res.status(404).json({ message: 'Không tìm thấy thông báo.' });
    }

    const canManageAll = isHROrAdmin(req.user);
    const deptName = getUserDeptName(req.user);
    if (
      !canManageAll &&
      req.user.role === 'manager' &&
      String(announcement.department) !== String(deptName) &&
      String(announcement.author) !== String(req.user._id)
    ) {
      return res.status(403).json({ message: 'Không có quyền xóa thông báo của phòng ban khác.' });
    }

    await announcement.deleteOne();
    res.json({ message: 'Đã xóa thông báo.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  getActiveAnnouncements,
  getAllAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
};
