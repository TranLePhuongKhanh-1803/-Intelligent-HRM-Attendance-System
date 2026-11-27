const express = require('express');
const {
  checkIn,
  checkOut,
  getAttendance,
  getMyAttendance,
  getTodayAttendance,
  exportAttendance,
  updateAttendance,
  getAuditTrail,
  getGeofenceConfig,
  updateGeofenceConfig,
  resetMyTodayAttendance,
} = require('../controllers/attendanceController');
const { protect, adminOnly, adminOrManager } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/geofence-config', getGeofenceConfig);
router.put('/geofence-config', adminOnly, updateGeofenceConfig);
router.delete('/today-reset', resetMyTodayAttendance);
router.post('/check-in', checkIn);
router.post('/check-out', checkOut);
router.get('/my', getMyAttendance);
router.get('/today', adminOrManager, getTodayAttendance);
router.get('/export', adminOrManager, exportAttendance);
router.get('/audit-trail', adminOrManager, getAuditTrail);
router.get('/', adminOrManager, getAttendance);
router.put('/:id', adminOrManager, updateAttendance);

module.exports = router;

