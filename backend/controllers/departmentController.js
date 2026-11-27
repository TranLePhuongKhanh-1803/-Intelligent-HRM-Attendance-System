const Department = require('../models/Department');
const User = require('../models/User');
const { createNotification } = require('./notificationController');

// Auto-reconcile Department.managerId with Users who have role === 'manager' or position 'Trưởng phòng' in that department
const syncDepartmentManagers = async () => {
  try {
    const [departments, allDeptUsers] = await Promise.all([
      Department.find(),
      User.find({ isActive: { $ne: false }, department: { $ne: null } })
        .select('_id role position department createdAt')
        .populate('position', 'name')
        .sort({ createdAt: 1 })
    ]);

    const managers = [];
    const rolePromoteOps = [];

    for (const u of allDeptUsers) {
      const posName = (u.position?.name || '').toLowerCase();
      const isManagerByPos = posName.includes('trưởng phòng') || posName.includes('manager') || posName.includes('giám đốc');
      if (u.role === 'manager' || (u.role === 'employee' && isManagerByPos)) {
        managers.push(u);
        if (u.role === 'employee' && isManagerByPos) {
          rolePromoteOps.push({
            updateOne: {
              filter: { _id: u._id },
              update: { $set: { role: 'manager' } }
            }
          });
        }
      }
    }

    if (rolePromoteOps.length > 0) {
      await User.bulkWrite(rolePromoteOps);
    }

    const managerByDept = new Map();
    for (const mgr of managers) {
      const deptKey = String(mgr.department);
      // Prefer user who explicitly has role === 'manager' first
      if (!managerByDept.has(deptKey) || mgr.role === 'manager') {
        managerByDept.set(deptKey, mgr._id);
      }
    }

    const bulkOps = [];

    for (const dept of departments) {
      const deptKey = String(dept._id);
      const currentMgrId = dept.managerId ? String(dept.managerId) : null;
      const expectedMgr = managers.find(
        m => String(m._id) === currentMgrId && String(m.department) === deptKey
      );

      if (expectedMgr) {
        continue; // Current managerId is valid and belongs to this department
      }

      const fallbackMgrId = managerByDept.get(deptKey) || null;
      if (String(currentMgrId || '') !== String(fallbackMgrId || '')) {
        bulkOps.push({
          updateOne: {
            filter: { _id: dept._id },
            update: { $set: { managerId: fallbackMgrId } }
          }
        });
      }
    }

    if (bulkOps.length > 0) {
      await Department.bulkWrite(bulkOps);
    }
  } catch (err) {
    console.error('syncDepartmentManagers error:', err.message);
  }
};

exports.getDepartments = async (req, res) => {
  try {
    await syncDepartmentManagers();
    const [departments, counts] = await Promise.all([
      Department.find().populate('managerId', 'name email role employeeCode avatar'),
      User.aggregate([
        { $match: { department: { $ne: null } } },
        { $group: { _id: '$department', count: { $sum: 1 } } }
      ])
    ]);

    const countMap = new Map(counts.map(c => [String(c._id), c.count]));
    const enriched = departments.map((dept) => ({
      ...dept.toObject(),
      employeeCount: countMap.get(String(dept._id)) || 0
    }));

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getOrgStructure = async (req, res) => {
  try {
    await syncDepartmentManagers();
    const departments = await Department.find({ isActive: true })
      .populate('managerId', 'name email role employeeCode avatar phone');

    const tree = await Promise.all(departments.map(async (dept) => {
      const employees = await User.find({ department: dept._id })
        .select('name email role employeeCode avatar position isActive phone')
        .populate('position', 'name');

      return {
        _id: dept._id,
        name: dept.name,
        code: dept.code,
        description: dept.description,
        manager: dept.managerId,
        headcount: employees.length,
        employees
      };
    }));

    res.json(tree);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

exports.getDepartmentById = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id).populate('managerId', 'name email role');
    if (!department) return res.status(404).json({ message: 'Không tìm thấy phòng ban' });
    res.json(department);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.createDepartment = async (req, res) => {
  try {
    const { name, code, managerId, description, isActive } = req.body;
    const department = await Department.create({ name, code, managerId, description, isActive });
    res.status(201).json(department);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.updateDepartment = async (req, res) => {
  try {
    const { name, code, managerId, description, isActive } = req.body;
    const department = await Department.findByIdAndUpdate(
      req.params.id,
      { name, code, managerId, description, isActive },
      { new: true, runValidators: true }
    );
    if (!department) return res.status(404).json({ message: 'Không tìm thấy phòng ban' });
    res.json(department);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Appoint or Dismiss Department Manager - UC-47
// @route   POST /api/departments/:id/appoint
exports.appointManager = async (req, res) => {
  try {
    const department = await Department.findById(req.params.id);
    if (!department) {
      return res.status(404).json({ message: 'Không tìm thấy phòng ban' });
    }

    const { managerId } = req.body; // Can be user ObjectId or null (to dismiss)

    const oldManagerId = department.managerId;

    if (managerId) {
      const candidate = await User.findById(managerId);
      if (!candidate) {
        return res.status(400).json({ message: 'Nhân sự không tồn tại' });
      }

      // Exception 5a: Nhân sự chưa đủ điều kiện/đã thôi việc
      if (!candidate.isActive) {
        return res.status(400).json({ message: 'Không thể bổ nhiệm nhân sự đang ở trạng thái không hoạt động' });
      }

      // Appoint new manager
      candidate.role = 'manager';
      candidate.department = department._id;
      await candidate.save();

      // Revoke old manager role if not managing other departments
      if (oldManagerId && String(oldManagerId) !== String(candidate._id)) {
        const otherDepts = await Department.find({ managerId: oldManagerId, _id: { $ne: department._id } });
        if (otherDepts.length === 0) {
          await User.findByIdAndUpdate(oldManagerId, { role: 'employee' });
        }
      }

      department.managerId = candidate._id;
      await department.save();

      // Send notification via Socket.IO with valid Notification schema
      try {
        const io = req.app.get('io');
        await createNotification(io, {
          userId: candidate._id,
          type: 'general',
          title: 'Quyết định bổ nhiệm Trưởng phòng (UC-47)',
          message: `Chúc mừng bạn đã được Ban Giám đốc bổ nhiệm làm Trưởng phòng ${department.name}.`,
          data: { departmentId: department._id, link: '/profile' }
        });
      } catch (notifErr) {
        console.error(notifErr);
      }

      const populated = await Department.findById(department._id).populate('managerId', 'name email role employeeCode');
      return res.json({
        message: `Bổ nhiệm ${candidate.name} làm Trưởng phòng ${department.name} thành công!`,
        department: populated
      });
    } else {
      // Dismiss current manager
      if (oldManagerId) {
        const otherDepts = await Department.find({ managerId: oldManagerId, _id: { $ne: department._id } });
        if (otherDepts.length === 0) {
          await User.findByIdAndUpdate(oldManagerId, { role: 'employee' });
        }
      }
      department.managerId = null;
      await department.save();

      return res.json({
        message: `Đã miễn nhiệm Trưởng phòng của ${department.name}`,
        department
      });
    }
  } catch (error) {
    res.status(500).json({ message: 'Lỗi máy chủ: ' + error.message });
  }
};

exports.deleteDepartment = async (req, res) => {
  try {
    const userCount = await User.countDocuments({ department: req.params.id });
    if (userCount > 0) {
      return res.status(400).json({ message: `Không thể xóa phòng ban đang có ${userCount} nhân viên. Vui lòng chuyển nhân viên sang phòng ban khác trước.` });
    }
    
    const department = await Department.findByIdAndDelete(req.params.id);
    if (!department) return res.status(404).json({ message: 'Không tìm thấy phòng ban' });
    res.json({ message: 'Đã xóa phòng ban' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

