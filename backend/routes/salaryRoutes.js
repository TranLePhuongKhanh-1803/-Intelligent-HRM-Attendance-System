const express = require('express');
const {
  calculateSalary,
  calculateAllSalaries,
  getAllSalaries,
  getMySalaries,
  updateSalaryBonus,
  lockSalary,
  lockAllSalaries,
  publishSalary,
  publishAllSalaries,
  exportSalariesCsv,
} = require('../controllers/salaryController');
const { protect, adminOnly, adminOrManager, hasPermission, adminOrAccounting } = require('../middleware/authMiddleware');

const router = express.Router();

// Export CSV / Excel
router.get('/export', protect, adminOrAccounting, exportSalariesCsv);

// Accounting Manager / Admin: calculate salaries & edit bonus
router.post('/calculate', protect, adminOrAccounting, calculateSalary);
router.post('/calculate-all', protect, adminOrAccounting, calculateAllSalaries);
router.patch('/:id/bonus', protect, adminOrAccounting, updateSalaryBonus);

// Accounting Manager / Admin: Lock salaries; Super Admin only: Approve & Publish final salaries
router.post('/lock-all', protect, adminOrAccounting, lockAllSalaries);
router.post('/:id/lock', protect, adminOrAccounting, lockSalary);
router.post('/publish-all', protect, adminOnly, publishAllSalaries);
router.post('/:id/publish', protect, adminOnly, publishSalary);

// View: Admin and Accounting sees all
router.get('/', protect, adminOrAccounting, getAllSalaries);
router.get('/me', protect, getMySalaries);

module.exports = router;
