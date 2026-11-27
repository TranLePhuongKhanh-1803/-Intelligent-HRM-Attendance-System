const express = require('express');
const router = express.Router();
const { 
  getContracts, 
  getExpiringContracts, 
  getContractById, 
  createContract, 
  updateContract, 
  deleteContract,
  renewContract,
  createAppendix
} = require('../controllers/contractController');
const { protect, adminOrHR } = require('../middleware/authMiddleware');

router.use(protect);

router.route('/')
  .get(getContracts)
  .post(adminOrHR, createContract);

// UC-37: Must be defined before /:id
router.get('/expiring', adminOrHR, getExpiringContracts);

router.route('/:id')
  .get(getContractById)
  .put(adminOrHR, updateContract)
  .delete(adminOrHR, deleteContract);

// UC-35: Renew contract
router.post('/:id/renew', adminOrHR, renewContract);

// UC-36: Add contract appendix
router.post('/:id/appendices', adminOrHR, createAppendix);

module.exports = router;

