const express = require('express');
const {
  getAllPayslips,
  getMyPayslips,
  getPayslipById,
  submitComplaint,
  resolveComplaint,
} = require('../controllers/payslipController');
const { protect, adminOrAccounting } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/my', protect, getMyPayslips);
router.get('/:id', protect, getPayslipById);
router.put('/:id/complaint', protect, submitComplaint);
router.put('/:id/resolve', protect, adminOrAccounting, resolveComplaint);
router.get('/', protect, adminOrAccounting, getAllPayslips);

module.exports = router;
