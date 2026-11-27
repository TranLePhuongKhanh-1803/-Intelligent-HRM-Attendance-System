const express = require('express');
const router = express.Router();
const { getPositions, getPositionById, createPosition, updatePosition, deletePosition } = require('../controllers/positionController');
const { protect, adminOrHR } = require('../middleware/authMiddleware');

router.use(protect);

router.route('/')
  .get(getPositions)
  .post(adminOrHR, createPosition);

router.route('/:id')
  .get(getPositionById)
  .put(adminOrHR, updatePosition)
  .delete(adminOrHR, deletePosition);

module.exports = router;
