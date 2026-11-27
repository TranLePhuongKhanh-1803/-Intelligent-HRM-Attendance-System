const express = require('express');
const router = express.Router();
const { getShifts, getShiftById, createShift, updateShift, deleteShift } = require('../controllers/shiftController');
const { protect, adminOrHR } = require('../middleware/authMiddleware');

router.use(protect);

router.route('/')
  .get(getShifts)
  .post(adminOrHR, createShift);

router.route('/:id')
  .get(getShiftById)
  .put(adminOrHR, updateShift)
  .delete(adminOrHR, deleteShift);

module.exports = router;
