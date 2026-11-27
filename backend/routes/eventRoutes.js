const express = require('express');
const router = express.Router();
const { protect, adminOrManager, adminOrHR } = require('../middleware/authMiddleware');
const {
  createEvent,
  getAllEvents,
  getUserEvents,
  deleteEvent
} = require('../controllers/eventController');

// All authenticated users can get their specific events; Admin and Managers can create events
router.route('/')
  .get(protect, getUserEvents)
  .post(protect, adminOrManager, createEvent);

// Admin / HR routes
router.route('/all')
  .get(protect, adminOrHR, getAllEvents);

router.route('/:id')
  .delete(protect, adminOrManager, deleteEvent);

module.exports = router;
