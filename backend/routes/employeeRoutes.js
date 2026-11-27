const express = require('express');
const {
  getEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  updateFaceEmbedding,
  deleteFaceEmbedding,
  toggleLockEmployee,
} = require('../controllers/employeeController');
const { protect, adminOnly, adminOrManager, adminOrHR } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect); // All routes require auth

router.get('/', adminOrManager, getEmployees);
router.get('/:id', adminOrManager, getEmployee);
router.post('/', adminOrHR, createEmployee);
router.put('/:id', adminOrHR, updateEmployee);
router.delete('/:id', adminOnly, deleteEmployee);
router.put('/:id/face', adminOrHR, updateFaceEmbedding);
router.delete('/:id/face', adminOrHR, deleteFaceEmbedding);
router.post('/:id/lock', adminOnly, toggleLockEmployee);

module.exports = router;
