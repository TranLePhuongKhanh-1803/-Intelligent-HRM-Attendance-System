const express = require('express');
const {
  createRecruitmentProposal,
  getRecruitmentProposals,
  approveRecruitmentProposal,
  rejectRecruitmentProposal,
} = require('../controllers/recruitmentController');
const { protect, adminOrManager, adminOrHR } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

// Line managers can view proposals & create proposals for their departments; HR can view all
router.get('/', adminOrManager, getRecruitmentProposals);
router.post('/', adminOrManager, createRecruitmentProposal);

// Only HR Manager (or Admin) can approve or reject proposals
router.post('/:id/approve', adminOrHR, approveRecruitmentProposal);
router.post('/:id/reject', adminOrHR, rejectRecruitmentProposal);

module.exports = router;

