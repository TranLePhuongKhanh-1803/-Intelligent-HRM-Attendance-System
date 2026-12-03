const express = require('express');
const { 
  login, 
  register, 
  getMe, 
  updateMyFace, 
  deleteMyFace, 
  updateMe,
  forgotPassword,
  resetPassword,
  getMyQRCode,
  regenerateMyQRCode,
} = require('../controllers/authController');
const { protect, adminOnly } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/login', login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.post('/register', protect, adminOnly, register);
router.get('/me', protect, getMe);
router.put('/me', protect, updateMe);
router.put('/me/face', protect, updateMyFace);
router.delete('/me/face', protect, deleteMyFace);
router.get('/me/qr', protect, getMyQRCode);
router.post('/me/qr/regenerate', protect, regenerateMyQRCode);

module.exports = router;
