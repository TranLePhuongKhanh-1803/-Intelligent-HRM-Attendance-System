const Event = require('../models/Event');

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
  if (user.role === 'admin' || (user.permissions && user.permissions.includes('manage_hr'))) return true;
  const deptName = getUserDeptName(user);
  const lower = deptName.toLowerCase();
  return user.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự'));
};

// @desc    Create a new event
// @route   POST /api/events
// @access  Private/Admin or Manager
const createEvent = async (req, res) => {
  try {
    const { title, description, date, target } = req.body;

    if (!title || !date) {
      return res.status(400).json({ message: 'Vui lòng cung cấp đủ tiêu đề và ngày diễn ra.' });
    }

    const deptName = getUserDeptName(req.user);
    const finalTarget = isHROrAdmin(req.user)
      ? (target || 'All')
      : (deptName || target || 'All');

    const event = await Event.create({
      title: title.trim(),
      description: (description || 'Lịch làm việc / Sự kiện nội bộ').trim(),
      date,
      target: finalTarget,
      createdBy: req.user._id,
    });

    const populated = await Event.findById(event._id).populate('createdBy', 'name role');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Get all events (for Admin/Management view)
// @route   GET /api/events/all
// @access  Private/Admin or Manager
const getAllEvents = async (req, res) => {
  try {
    const events = await Event.find()
      .populate('createdBy', 'name role')
      .sort({ date: 1 });
    res.json(events);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Get user-specific events
// @route   GET /api/events
// @access  Private
const getUserEvents = async (req, res) => {
  try {
    const deptName = getUserDeptName(req.user);
    const cleanDept = deptName.replace(/^phòng\s+/i, '').trim();

    let filter = {
      $or: [
        { target: 'All' },
        { target: { $exists: false } },
        { target: '' },
      ]
    };

    if (deptName) {
      filter.$or.push(
        { target: deptName },
        { target: cleanDept },
        { target: new RegExp(`^${cleanDept}$`, 'i') }
      );
    }

    if (isHROrAdmin(req.user)) {
      filter = {}; // Admin and HR Manager see all events
    }

    const events = await Event.find(filter)
      .populate('createdBy', 'name role')
      .sort({ date: 1 });
      
    res.json(events);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

// @desc    Delete event
// @route   DELETE /api/events/:id
// @access  Private/Admin or Manager
const deleteEvent = async (req, res) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) {
      return res.status(404).json({ message: 'Không tìm thấy sự kiện' });
    }
    const deptName = getUserDeptName(req.user);
    if (
      !isHROrAdmin(req.user) &&
      String(event.createdBy) !== String(req.user._id) &&
      String(event.target) !== String(deptName)
    ) {
      return res.status(403).json({ message: 'Bạn không có quyền xóa sự kiện của đơn vị khác.' });
    }
    await event.deleteOne();
    res.json({ message: 'Đã xóa sự kiện' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

module.exports = {
  createEvent,
  getAllEvents,
  getUserEvents,
  deleteEvent
};
