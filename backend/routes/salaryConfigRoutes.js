const express = require('express');
const router = express.Router();
const { protect, adminOrManager } = require('../middleware/authMiddleware');
const { getConfigs, createConfig, updateConfig, deleteConfig } = require('../controllers/salaryConfigController');

// Ensure HR/Admin can access. Manager cannot modify, Employee cannot access.
// Let's create a specific middleware or handle in controller.
const authorizeConfigAccess = (req, res, next) => {
  const deptName = req.user?.department?.name || (typeof req.user?.department === 'string' ? req.user.department : '');
  const lower = deptName.toLowerCase();
  const isHR = req.user?.role === 'manager' && (deptName === 'HR' || lower.includes('hr') || lower.includes('nhân sự'));
  const isAccounting = req.user?.role === 'manager' && (deptName === 'Accounting' || lower.includes('kế toán') || lower.includes('accounting'));

  if (
    req.user?.role === 'admin' ||
    req.user?.permissions?.includes('manage_hr') ||
    req.user?.permissions?.includes('manage_salary') ||
    isHR ||
    isAccounting
  ) {
    return next();
  }
  return res.status(403).json({ message: 'Bạn không có quyền truy cập cấu hình lương.' });
};

router.route('/')
  .get(protect, authorizeConfigAccess, getConfigs)
  .post(protect, authorizeConfigAccess, createConfig);

router.route('/:id')
  .put(protect, authorizeConfigAccess, updateConfig)
  .delete(protect, authorizeConfigAccess, deleteConfig);

module.exports = router;
