const express = require('express');
const router = express.Router();
const {
  createLeaveRequest,
  getMyLeaves,
  getDepartmentLeaves,
  updateLeaveStatus,
  cancelLeave,
  getAllLeaves,
} = require('../controllers/leaveController');
const { protect, adminOnly, adminOrManager, adminOrHR } = require('../middleware/authMiddleware');

// User routes (support both POST /api/leaves and POST /api/leaves/my)
router.route('/my')
  .post(protect, createLeaveRequest)
  .get(protect, getMyLeaves);

// Cancel own leave request
router.route('/:id/cancel').put(protect, cancelLeave);

// Manager routes
router.route('/department')
  .get(protect, adminOrManager, getDepartmentLeaves);

router.route('/:id/status')
  .put(protect, adminOrManager, updateLeaveStatus);

// Root route: POST to create leave request, GET all leave requests for Admin/HR
router.route('/')
  .post(protect, createLeaveRequest)
  .get(protect, adminOrHR, getAllLeaves);

module.exports = router;
