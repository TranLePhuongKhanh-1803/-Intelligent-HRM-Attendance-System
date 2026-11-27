const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Protect routes - verify JWT
const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({ message: 'Không có quyền truy cập. Vui lòng đăng nhập.' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id)
      .select('-password')
      .populate('department', 'name')
      .populate('position', 'name');

    if (!req.user) {
      return res.status(401).json({ message: 'Token không hợp lệ.' });
    }
    if (req.user.isActive === false) {
      return res.status(403).json({ message: 'Tài khoản của bạn đã bị khóa hoặc vô hiệu hóa.' });
    }
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token không hợp lệ hoặc đã hết hạn.' });
  }
};

// Admin only middleware
const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Chỉ Admin mới có quyền truy cập.' });
  }
};

// Admin or Manager middleware
const adminOrManager = (req, res, next) => {
  if (req.user && (req.user.role === 'admin' || req.user.role === 'manager')) {
    next();
  } else {
    res.status(403).json({ message: 'Bạn không có quyền quản lý để truy cập.' });
  }
};

// Check specific permission
const hasPermission = (permission) => {
  return (req, res, next) => {
    if (req.user && (req.user.role === 'admin' || (req.user.permissions && req.user.permissions.includes(permission)))) {
      next();
    } else {
      res.status(403).json({ message: `Bạn không có quyền: ${permission}` });
    }
  };
};

// Admin or Accounting Manager
const adminOrAccounting = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Không có quyền truy cập.' });
  }

  const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
  const isAccounting = req.user.role === 'admin' ||
    (req.user.permissions && req.user.permissions.includes('manage_salary')) ||
    (req.user.role === 'manager' && (
      deptName === 'Accounting' ||
      deptName.toLowerCase().includes('kế toán') ||
      deptName.toLowerCase().includes('accounting')
    ));

  if (isAccounting) {
    return next();
  }

  res.status(403).json({ message: 'Bạn không có quyền truy cập chức năng tài chính/kế toán này.' });
};

// Admin or HR Manager
const adminOrHR = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Không có quyền truy cập.' });
  }

  const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
  const isHR = req.user.role === 'admin' ||
    (req.user.permissions && req.user.permissions.includes('manage_hr')) ||
    (req.user.role === 'manager' && (
      deptName === 'HR' ||
      deptName.toLowerCase().includes('hr') ||
      deptName.toLowerCase().includes('nhân sự') ||
      deptName.toLowerCase().includes('human resource')
    ));

  if (isHR) {
    return next();
  }

  res.status(403).json({ message: 'Bạn không có quyền quản trị nhân sự để thực hiện hành động này.' });
};

// HR Manager only (or HR permission)
const hrOnly = async (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ message: 'Không có quyền truy cập.' });
  }

  const deptName = req.user.department?.name || (typeof req.user.department === 'string' ? req.user.department : '');
  const isHRManager = (req.user.permissions && req.user.permissions.includes('manage_hr')) ||
    (req.user.role === 'manager' && (
      deptName === 'HR' ||
      deptName.toLowerCase().includes('hr') ||
      deptName.toLowerCase().includes('nhân sự') ||
      deptName.toLowerCase().includes('human resource')
    )) || req.user.role === 'admin';

  if (isHRManager) {
    return next();
  }

  res.status(403).json({ message: 'Chức năng này chỉ dành riêng cho Trưởng phòng Nhân sự (HR Manager).' });
};

module.exports = { protect, adminOnly, adminOrManager, hasPermission, adminOrAccounting, adminOrHR, hrOnly };

