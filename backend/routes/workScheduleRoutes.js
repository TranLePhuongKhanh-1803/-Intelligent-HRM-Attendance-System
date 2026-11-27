const express = require('express');
const router = express.Router();
const { getWorkSchedules, createWorkSchedule, updateWorkSchedule, deleteWorkSchedule } = require('../controllers/workScheduleController');
const { protect, adminOrManager } = require('../middleware/authMiddleware');

router.use(protect);

router.route('/')
  .get(getWorkSchedules)
  .post(adminOrManager, createWorkSchedule);

router.route('/:id')
  .put(adminOrManager, updateWorkSchedule)
  .delete(adminOrManager, deleteWorkSchedule);

module.exports = router;
