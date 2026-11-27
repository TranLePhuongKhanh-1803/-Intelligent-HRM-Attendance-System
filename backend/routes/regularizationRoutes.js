const express = require('express');
const router = express.Router();
const {
  createRegularization,
  getMyRegularizations,
  getRegularizations,
  approveRegularization,
  rejectRegularization,
} = require('../controllers/regularizationController');
const { protect, adminOrManager } = require('../middleware/authMiddleware');

router.use(protect);

router.post('/', createRegularization);
router.get('/my', getMyRegularizations);
router.get('/', adminOrManager, getRegularizations);
router.put('/:id/approve', adminOrManager, approveRegularization);
router.put('/:id/reject', adminOrManager, rejectRegularization);

module.exports = router;
