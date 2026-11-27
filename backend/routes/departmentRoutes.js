const express = require('express');
const router = express.Router();
const { 
  getDepartments, 
  getOrgStructure,
  getDepartmentById, 
  createDepartment, 
  updateDepartment, 
  deleteDepartment,
  appointManager 
} = require('../controllers/departmentController');
const { protect, adminOrHR, adminOnly } = require('../middleware/authMiddleware');

router.use(protect);

router.get('/structure/tree', getOrgStructure);

router.route('/')
  .get(getDepartments)
  .post(adminOrHR, createDepartment);

router.route('/:id')
  .get(getDepartmentById)
  .put(adminOrHR, updateDepartment)
  .delete(adminOrHR, deleteDepartment);

// UC-47: Bổ nhiệm hoặc Miễn nhiệm Trưởng phòng (Super Admin)
router.post('/:id/appoint', adminOnly, appointManager);

module.exports = router;

