const User = require('../models/User');
const Contract = require('../models/Contract');
const Department = require('../models/Department');

const { generateNextEmployeeCode, buildFallbackEmployeeCode, ensureStandardizedEmployeeCodes } = require('../utils/employeeCodeUtils');
const { ensureUserQRCode } = require('../utils/qrUtils');

// Helper: Check if user has company-wide HR management scope (Super Admin or HR Manager / manage_hr)
const checkIsHRUser = (user) => {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.permissions && user.permissions.includes('manage_hr')) return true;
  const deptName = user.department?.name || (typeof user.department === 'string' ? user.department : '');
  const lower = deptName.toLowerCase();
  return user.role === 'manager' && (
    deptName === 'HR' ||
    lower.includes('hr') ||
    lower.includes('nhân sự') ||
    lower.includes('human resource')
  );
};

// Data Minimization / Least Privilege: Non-HR Line Managers only receive basic directory fields (no salary, contract, bank, address, QR secrets)
const serializeEmployeeForViewer = (userDoc, contract, isFullAccess) => {
  const u = typeof userDoc.toObject === 'function' ? userDoc.toObject() : { ...userDoc };
  const employeeCode = u.employeeCode || buildFallbackEmployeeCode(u);
  const hasFaceData = Boolean(u.faceEmbedding && u.faceEmbedding.length > 0);

  if (!isFullAccess) {
    return {
      _id: u._id,
      name: u.name,
      employeeCode,
      email: u.email,
      phone: u.phone || '',
      role: u.role,
      department: u.department,
      position: u.position,
      avatar: u.avatar || '',
      isActive: u.isActive,
      hasFaceData,
    };
  }

  u.employeeCode = employeeCode;
  u.hasFaceData = hasFaceData;
  u.contract = contract || null;
  delete u.faceEmbedding;
  delete u.qrToken;
  delete u.qrCode;
  return u;
};

// @desc    Get all employees
// @route   GET /api/employees
const getEmployees = async (req, res) => {
  try {
    await ensureStandardizedEmployeeCodes(User);
    const { search, role, department, page = 1, limit = 20 } = req.query;
    const query = {};

    if (search) {
      const rawKeyword = String(search).trim().slice(0, 100);
      const keyword = rawKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { name: { $regex: keyword, $options: 'i' } },
        { email: { $regex: keyword, $options: 'i' } },
        { employeeCode: { $regex: keyword, $options: 'i' } },
        { phone: { $regex: keyword, $options: 'i' } },
      ];
    }
    if (role) query.role = role;
    
    const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
    const isHR = req.user.role === 'admin' ||
      (req.user.permissions && req.user.permissions.includes('manage_hr')) ||
      (req.user.role === 'manager' && (
        deptName === 'HR' ||
        deptName.toLowerCase().includes('hr') ||
        deptName.toLowerCase().includes('nhân sự') ||
        deptName.toLowerCase().includes('human resource')
      ));

    // Enforce line manager department boundary (except HR manager and Admin who have company-wide scope)
    if (!isHR && req.user.role === 'manager') {
      query.department = req.user.department?._id || req.user.department;
    } else if (department) {
      const Department = require('../models/Department');
      const targetDept = await Department.findOne({ name: department });
      if (targetDept) {
        query.department = targetDept._id;
      } else if (department.match(/^[0-9a-fA-F]{24}$/)) {
        query.department = department;
      }
    }

    const total = await User.countDocuments(query);
    const users = await User.find(query)
      .select('-password')
      .populate('department', 'name')
      .populate('position', 'name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit));

    const contractMap = new Map();
    if (isHR) {
      const userIds = users.map(u => u._id);
      const activeContracts = await Contract.find({
        user: { $in: userIds },
        status: 'Active'
      }).sort({ startDate: -1 });

      activeContracts.forEach(c => {
        if (!contractMap.has(c.user.toString())) {
          contractMap.set(c.user.toString(), c);
        }
      });
    }

    // Apply Least-Privilege projection: full HR fields for Admin/HR; safe directory fields only for other department Managers
    const employees = users.map(user =>
      serializeEmployeeForViewer(user, contractMap.get(user._id.toString()) || null, isHR)
    );

    res.json({
      employees,
      total,
      page: Number(page),
      pages: Math.ceil(total / limit),
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Get single employee
// @route   GET /api/employees/:id
const getEmployee = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password')
      .populate('department', 'name')
      .populate('position', 'name');
    if (!user) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên.' });
    }

    // Enforce department boundary for Line Managers (prevent IDOR across departments)
    const isHR = checkIsHRUser(req.user);
    if (!isHR && req.user.role === 'manager') {
      const reqDeptId = String(req.user.department?._id || req.user.department || '');
      const targetDeptId = String(user.department?._id || user.department || '');
      if (reqDeptId !== targetDeptId) {
        return res.status(403).json({ message: 'Bạn chỉ được phép xem hồ sơ nhân sự thuộc phòng ban của mình.' });
      }
    }

    const activeContract = isHR
      ? await Contract.findOne({ user: user._id, status: 'Active' }).sort({ startDate: -1 })
      : null;

    const employee = serializeEmployeeForViewer(user, activeContract, isHR);
    res.json(employee);
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Create employee
// @route   POST /api/employees
const createEmployee = async (req, res) => {
  try {
    const { 
      name, employeeCode: customEmployeeCode, email, password, role, department, position, phone, 
      basicSalary, bankName, bankAccountNo, bankAccountName, permissions,
      contractType, contractStartDate, contractEndDate
    } = req.body;
    
    let finalDepartment = department;
    let finalRole = role || 'employee';
    const mongoose = require('mongoose');
    const Department = require('../models/Department');
    const Position = require('../models/Position');
    
    if (finalDepartment && !mongoose.Types.ObjectId.isValid(finalDepartment)) {
      const dept = await Department.findOne({ name: finalDepartment });
      if (dept) finalDepartment = dept._id;
    }
    
    let finalPosition = position;
    if (finalPosition && !mongoose.Types.ObjectId.isValid(finalPosition)) {
      const trimmedPos = String(finalPosition).trim();
      let pos = await Position.findOne({ name: { $regex: `^${trimmedPos}$`, $options: 'i' } });
      if (!pos && trimmedPos) {
        const cleanSlug = trimmedPos
          .toUpperCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/Đ/g, 'D')
          .replace(/[^A-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 16);
        const autoCode = `POS_${cleanSlug || 'CHUC_VU'}`;
        pos = await Position.findOne({ code: autoCode }) || await Position.create({ name: trimmedPos, code: autoCode }).catch(() => null);
      }
      finalPosition = pos ? pos._id : null;
    } else if (!finalPosition) {
      finalPosition = null;
    }

    const isHR = checkIsHRUser(req.user);

    // Enforce manager limitations (Line Manager only; HR Manager has company-wide HR scope)
    if (req.user.role === 'manager') {
      if (!isHR) {
        finalDepartment = req.user.department?._id || req.user.department;
        if (finalRole === 'admin' || finalRole === 'manager') {
          return res.status(403).json({ message: 'Quản lý không có quyền tạo chức vụ bằng hoặc cao hơn.' });
        }
      } else if (finalRole === 'admin') {
        return res.status(403).json({ message: 'Chỉ Super Admin mới có thẩm quyền tạo tài khoản Quản trị hệ thống.' });
      }
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'Email đã tồn tại trong hệ thống.' });
    }

    let employeeCode = '';
    if (customEmployeeCode && String(customEmployeeCode).trim()) {
      employeeCode = String(customEmployeeCode).trim().toUpperCase();
      const duplicateCode = await User.findOne({ employeeCode });
      if (duplicateCode) {
        return res.status(400).json({ message: `Mã nhân viên '${employeeCode}' đã tồn tại trong hệ thống.` });
      }
    } else {
      await ensureStandardizedEmployeeCodes(User);
      employeeCode = await generateNextEmployeeCode({ User, createdAt: contractStartDate || new Date() });
    }
    const salaryVal = Number(basicSalary) || 8000000;

    const employee = await User.create({
      name,
      email,
      password: password || 'default123',
      employeeCode,
      role: finalRole,
      department: finalDepartment,
      position: finalPosition,
      phone,
      basicSalary: salaryVal,
      bankName: bankName || '',
      bankAccountNo: bankAccountNo || '',
      bankAccountName: bankAccountName || '',
      permissions: req.user.role === 'admin' ? (permissions || []) : [],
    });

    await ensureUserQRCode(employee).catch((err) => {
      console.warn('Could not pre-generate QR code for employee:', err.message);
    });

    // Sync Department.managerId if employee is created as a department manager
    if (finalRole === 'manager' && finalDepartment) {
      await Department.findByIdAndUpdate(finalDepartment, { managerId: employee._id }).catch(() => null);
    }

    // Automatically create initial active Contract
    const cType = contractType || '1 Year';
    const cStartDate = contractStartDate ? new Date(contractStartDate) : new Date();
    let cEndDate = contractEndDate ? new Date(contractEndDate) : null;
    if (!contractEndDate && cType === '1 Year') {
      cEndDate = new Date(cStartDate);
      cEndDate.setFullYear(cEndDate.getFullYear() + 1);
    } else if (!contractEndDate && cType === '3 Years') {
      cEndDate = new Date(cStartDate);
      cEndDate.setFullYear(cEndDate.getFullYear() + 3);
    } else if (!contractEndDate && cType === 'Probation') {
      cEndDate = new Date(cStartDate);
      cEndDate.setMonth(cEndDate.getMonth() + 2);
    }

    const contract = await Contract.create({
      user: employee._id,
      contractType: cType,
      startDate: cStartDate,
      endDate: cEndDate,
      basicSalary: salaryVal,
      status: 'Active',
      note: 'Hợp đồng khởi tạo khi tuyển dụng'
    });

    res.status(201).json({
      _id: employee._id,
      employeeCode: employee.employeeCode,
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: employee.department,
      position: employee.position,
      phone: employee.phone,
      basicSalary: employee.basicSalary,
      bankName: employee.bankName || '',
      bankAccountNo: employee.bankAccountNo || '',
      bankAccountName: employee.bankAccountName || '',
      permissions: employee.permissions,
      contract,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update employee
// @route   PUT /api/employees/:id
const updateEmployee = async (req, res) => {
  try {
    const { 
      name, employeeCode: customEmployeeCode, email, role, department, position, phone, isActive, basicSalary, 
      bankName, bankAccountNo, bankAccountName, permissions,
      contractType, contractStartDate, contractEndDate
    } = req.body;
    const employee = await User.findById(req.params.id).select('+password');

    if (!employee) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên.' });
    }

    const isHR = checkIsHRUser(req.user);
    const userDeptId = req.user.department?._id || req.user.department;
    const empDeptId = employee.department?._id || employee.department;

    // Manager constraints (Line Manager only; HR Manager can update employees across departments)
    if (req.user.role === 'manager' && !isHR) {
      if (String(empDeptId) !== String(userDeptId)) {
        return res.status(403).json({ message: 'Không thể sửa nhân viên ngoài phòng ban.' });
      }
      if (employee.role === 'admin' || employee.role === 'manager') {
        if (employee._id.toString() !== req.user._id.toString()) {
          return res.status(403).json({ message: 'Không được sửa thông tin của Quản lý khác hoặc Admin.' });
        }
      }
      if (role === 'admin' || role === 'manager') {
        if (employee._id.toString() !== req.user._id.toString()) {
          return res.status(403).json({ message: 'Không có quyền thăng cấp lên Admin hoặc Manager.' });
        }
      }
    }

    // Security & Last Super Admin protections
    const isSelf = employee._id.toString() === req.user._id.toString();
    if (isSelf && req.user.role === 'admin') {
      if (role && role !== 'admin') {
        return res.status(400).json({ message: 'Bạn không thể tự hạ cấp vai trò Super Admin của chính mình.' });
      }
      if (isActive === false) {
        return res.status(400).json({ message: 'Bạn không thể tự vô hiệu hóa tài khoản của chính mình.' });
      }
    }

    if (employee.role === 'admin' && ((role && role !== 'admin') || isActive === false)) {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: { $ne: false } });
      if (activeAdminCount <= 1) {
        return res.status(400).json({ message: 'Không thể hạ quyền hoặc vô hiệu hóa Super Admin cuối cùng của hệ thống.' });
      }
    }

    // Only Super Admin can promote/demote Admin role
    if (req.user.role !== 'admin' && (role === 'admin' || employee.role === 'admin')) {
      return res.status(403).json({ message: 'Chỉ Super Admin mới có thẩm quyền thay đổi vai trò Quản trị hệ thống.' });
    }

    if (email && email !== employee.email) {
      const existing = await User.findOne({ email });
      if (existing) {
        return res.status(400).json({ message: 'Email đã tồn tại.' });
      }
    }

    if (customEmployeeCode && String(customEmployeeCode).trim()) {
      const normalizedCode = String(customEmployeeCode).trim().toUpperCase();
      if (normalizedCode !== employee.employeeCode) {
        const dup = await User.findOne({ employeeCode: normalizedCode, _id: { $ne: employee._id } });
        if (dup) {
          return res.status(400).json({ message: `Mã nhân viên '${normalizedCode}' đã được cấp cho nhân sự khác.` });
        }
        employee.employeeCode = normalizedCode;
        try {
          const Payslip = require('../models/Payslip');
          await Payslip.updateMany({ userId: employee._id }, { $set: { employeeCode: normalizedCode } });
        } catch (_) {}
      }
    } else if (!employee.employeeCode || /^(GEN|IT|HR|ACC|MKT)-/i.test(employee.employeeCode)) {
      await ensureStandardizedEmployeeCodes(User);
      employee.employeeCode = await generateNextEmployeeCode({ User, createdAt: employee.createdAt || new Date() });
    }

    employee.name = name || employee.name;
    employee.email = email || employee.email;
    employee.role = role || employee.role;

    const mongoose = require('mongoose');
    const Department = require('../models/Department');
    const Position = require('../models/Position');

    let finalDepartment = department;
    if (finalDepartment !== undefined && finalDepartment !== null && !mongoose.Types.ObjectId.isValid(finalDepartment)) {
      const dept = await Department.findOne({ name: finalDepartment });
      if (dept) finalDepartment = dept._id;
    }
    
    let finalPosition = position;
    if (finalPosition !== undefined && finalPosition !== null && finalPosition !== '' && !mongoose.Types.ObjectId.isValid(finalPosition)) {
      const trimmedPos = String(finalPosition).trim();
      let pos = await Position.findOne({ name: { $regex: `^${trimmedPos}$`, $options: 'i' } });
      if (!pos && trimmedPos) {
        const cleanSlug = trimmedPos
          .toUpperCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/Đ/g, 'D')
          .replace(/[^A-Z0-9]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .slice(0, 16);
        const autoCode = `POS_${cleanSlug || 'CHUC_VU'}`;
        pos = await Position.findOne({ code: autoCode }) || await Position.create({ name: trimmedPos, code: autoCode }).catch(() => null);
      }
      finalPosition = pos ? pos._id : null;
    } else if (finalPosition === '') {
      finalPosition = null;
    }

    employee.department = (req.user.role === 'manager' && !isHR)
      ? employee.department
      : (finalDepartment !== undefined ? finalDepartment : employee.department);
    employee.position = finalPosition !== undefined ? finalPosition : employee.position;
    employee.phone = phone !== undefined ? phone : employee.phone;
    employee.isActive = isActive !== undefined ? isActive : employee.isActive;
    employee.basicSalary = basicSalary !== undefined ? basicSalary : employee.basicSalary;
    
    if (bankName !== undefined) employee.bankName = bankName;
    if (bankAccountNo !== undefined) employee.bankAccountNo = bankAccountNo;
    if (bankAccountName !== undefined) employee.bankAccountName = bankAccountName;
    
    // Only admin can update permissions
    if (req.user.role === 'admin' && permissions !== undefined) {
      employee.permissions = permissions;
    }

    await employee.save();

    // Sync Department.managerId when role or department changes
    if (employee.role === 'manager' && employee.department) {
      await Department.updateMany(
        { managerId: employee._id, _id: { $ne: employee.department } },
        { $set: { managerId: null } }
      ).catch(() => null);
      await Department.findByIdAndUpdate(employee.department, { managerId: employee._id }).catch(() => null);
    } else {
      await Department.updateMany(
        { managerId: employee._id },
        { $set: { managerId: null } }
      ).catch(() => null);
    }

    // Update active contract if specified
    if (contractType || contractStartDate !== undefined || basicSalary !== undefined) {
      let activeContract = await Contract.findOne({ user: employee._id, status: 'Active' }).sort({ startDate: -1 });
      const salaryVal = Number(basicSalary) || employee.basicSalary;
      const cType = contractType || (activeContract ? activeContract.contractType : '1 Year');
      const cStartDate = contractStartDate ? new Date(contractStartDate) : (activeContract ? activeContract.startDate : new Date());
      let cEndDate = contractEndDate !== undefined ? (contractEndDate ? new Date(contractEndDate) : null) : (activeContract ? activeContract.endDate : null);

      if (activeContract) {
        activeContract.contractType = cType;
        activeContract.startDate = cStartDate;
        activeContract.endDate = cEndDate;
        activeContract.basicSalary = salaryVal;
        await activeContract.save();
      } else {
        await Contract.create({
          user: employee._id,
          contractType: cType,
          startDate: cStartDate,
          endDate: cEndDate,
          basicSalary: salaryVal,
          status: 'Active'
        });
      }
    }

    const updatedContract = await Contract.findOne({ user: employee._id, status: 'Active' }).sort({ startDate: -1 });

    res.json({
      _id: employee._id,
      employeeCode: employee.employeeCode || buildFallbackEmployeeCode(employee),
      name: employee.name,
      email: employee.email,
      role: employee.role,
      department: employee.department,
      position: employee.position,
      phone: employee.phone,
      basicSalary: employee.basicSalary,
      bankName: employee.bankName || '',
      bankAccountNo: employee.bankAccountNo || '',
      bankAccountName: employee.bankAccountName || '',
      isActive: employee.isActive,
      permissions: employee.permissions,
      contract: updatedContract,
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Delete employee
// @route   DELETE /api/employees/:id
const deleteEmployee = async (req, res) => {
  try {
    const employee = await User.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên.' });
    }

    // Prevent self-deletion
    if (employee._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'Bạn không thể tự xóa tài khoản đang đăng nhập của chính mình.' });
    }

    // Prevent deleting the last active Super Admin
    if (employee.role === 'admin') {
      const activeAdminCount = await User.countDocuments({ role: 'admin', isActive: { $ne: false } });
      if (activeAdminCount <= 1) {
        return res.status(400).json({ message: 'Không thể xóa tài khoản Super Admin cuối cùng của hệ thống.' });
      }
    }

    // Manager constraints
    const isHR = checkIsHRUser(req.user);
    if (req.user.role === 'manager' && !isHR) {
      const userDeptId = req.user.department?._id || req.user.department;
      const empDeptId = employee.department?._id || employee.department;
      if (String(empDeptId) !== String(userDeptId)) {
        return res.status(403).json({ message: 'Không được xóa nhân viên ngoài phòng ban.' });
      }
      if (employee.role === 'admin' || employee.role === 'manager') {
        return res.status(403).json({ message: 'Không được xóa tài khoản Quản lý hoặc Admin.' });
      }
    } else if (req.user.role === 'manager' && isHR && employee.role === 'admin') {
      return res.status(403).json({ message: 'Không được xóa tài khoản Quản trị cấp cao.' });
    }

    await Department.updateMany({ managerId: employee._id }, { $set: { managerId: null } }).catch(() => null);
    await User.findByIdAndDelete(req.params.id);
    res.json({ message: 'Đã xóa nhân viên thành công.' });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Update face embedding for employee (supports multi-sample)
// @route   PUT /api/employees/:id/face
const updateFaceEmbedding = async (req, res) => {
  try {
    const { embedding, embeddings } = req.body;
    
    let flatEmbedding = [];
    let sampleList = [];
    
    if (embeddings && Array.isArray(embeddings) && embeddings.length > 0) {
      for (const emb of embeddings) {
        if (!Array.isArray(emb) || emb.length !== 512) {
          return res.status(400).json({ message: 'Mỗi mẫu khuôn mặt phải có đúng 512 chiều.' });
        }
        flatEmbedding.push(...emb);
        sampleList.push(emb);
      }
    } else if (embedding && Array.isArray(embedding)) {
      flatEmbedding = embedding;
      sampleList.push(embedding.slice(0, 512));
    } else {
      return res.status(400).json({ message: 'Dữ liệu khuôn mặt không hợp lệ.' });
    }

    const employee = await User.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên.' });
    }

    // Check for duplicate face
    const { checkDuplicateFace } = require('../utils/faceUtils');
    const allUsers = await User.find({ isActive: true, faceEmbedding: { $exists: true, $ne: [] } });
    
    for (const sample of sampleList) {
      const duplicate = checkDuplicateFace(sample, allUsers, req.params.id);
      if (duplicate) {
        return res.status(400).json({ 
          message: `Khuôn mặt này đã tồn tại trong hệ thống. Mỗi khuôn mặt chỉ được đăng ký cho một tài khoản.` 
        });
      }
    }

    employee.faceEmbedding = flatEmbedding;
    await employee.save();

    const sampleCount = flatEmbedding.length / 512;
    res.json({ message: `Đã lưu ${sampleCount} mẫu khuôn mặt thành công.` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Delete face embedding for employee
// @route   DELETE /api/employees/:id/face
const deleteFaceEmbedding = async (req, res) => {
  try {
    const employee = await User.findById(req.params.id);
    if (!employee) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên.' });
    }

    employee.faceEmbedding = [];
    await employee.save();

    res.json({ message: `Đã xóa dữ liệu khuôn mặt của ${employee.name} thành công.` });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

// @desc    Lock / Unlock employee account with audit reason (UC-30)
// @route   POST /api/employees/:id/lock
const toggleLockEmployee = async (req, res) => {
  try {
    const { lockReason, effectiveDate } = req.body;
    const employee = await User.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({ message: 'Không tìm thấy nhân viên.' });
    }

    if (employee._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'Bạn không thể tự vô hiệu hóa tài khoản đang đăng nhập của chính mình.' });
    }

    // Exception 5a: Thao tác trên tài khoản Super Admin
    if (employee.role === 'admin') {
      return res.status(403).json({ message: 'Không có thẩm quyền vô hiệu hóa tài khoản Quản trị cấp cao.' });
    }

    // Toggle status
    const willBeLocked = employee.isActive;

    if (willBeLocked) {
      if (!lockReason) {
        return res.status(400).json({ message: 'Vui lòng cung cấp lý do vô hiệu hóa tài khoản.' });
      }
      employee.isActive = false;
      employee.lockReason = lockReason;
      employee.lockedAt = effectiveDate ? new Date(effectiveDate) : new Date();
      employee.lockedBy = req.user._id;
    } else {
      employee.isActive = true;
      employee.lockReason = '';
      employee.lockedAt = null;
      employee.lockedBy = null;
    }

    await employee.save();

    // Sync Department.managerId when role or department changes
    if (employee.role === 'manager' && employee.department) {
      await Department.updateMany(
        { managerId: employee._id, _id: { $ne: employee.department } },
        { $set: { managerId: null } }
      ).catch(() => null);
      await Department.findByIdAndUpdate(employee.department, { managerId: employee._id }).catch(() => null);
    } else {
      await Department.updateMany(
        { managerId: employee._id },
        { $set: { managerId: null } }
      ).catch(() => null);
    }

    res.json({
      message: willBeLocked ? 'Khóa tài khoản nhân sự thành công!' : 'Mở khóa tài khoản nhân sự thành công!',
      employee: {
        _id: employee._id,
        name: employee.name,
        isActive: employee.isActive,
        lockReason: employee.lockReason,
        lockedAt: employee.lockedAt
      }
    });
  } catch (error) {
    res.status(500).json({ message: 'Lỗi server: ' + error.message });
  }
};

module.exports = {
  getEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  updateFaceEmbedding,
  deleteFaceEmbedding,
  toggleLockEmployee,
};

