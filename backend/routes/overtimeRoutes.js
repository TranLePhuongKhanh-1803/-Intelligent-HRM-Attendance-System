const express = require('express');
const router = express.Router();
const { protect, adminOnly, adminOrManager } = require('../middleware/authMiddleware');
const {
  getDepartmentOtConfig,
  updateDepartmentOtConfig,
  createOvertimeRequest,
  getMyOvertime,
  getDepartmentOvertime,
  getAllOvertime,
  updateOvertimeStatus,
  cancelOvertime
} = require('../controllers/overtimeController');

// Department OT Gate Config (Open/Close OT by Department Manager)
router.route('/config')
  .get(protect, getDepartmentOtConfig)
  .put(protect, adminOrManager, updateDepartmentOtConfig);

// Employee routes
router.route('/')
  .post(protect, createOvertimeRequest)
  .get(protect, adminOnly, getAllOvertime);

router.route('/my').get(protect, getMyOvertime);
router.route('/:id/cancel').put(protect, cancelOvertime);

// Manager routes
router.route('/department').get(protect, adminOrManager, getDepartmentOvertime);
router.route('/:id/status').put(protect, adminOrManager, updateOvertimeStatus);

module.exports = router;
