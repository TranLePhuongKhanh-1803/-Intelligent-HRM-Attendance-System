const express = require('express');
const {
  createRewardProposal,
  getRewardProposals,
  approveRewardProposal,
  rejectRewardProposal,
} = require('../controllers/rewardController');
const { protect, adminOnly, adminOrManager, adminOrHR } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/', getRewardProposals);
router.post('/', adminOrManager, createRewardProposal);
router.post('/:id/approve', adminOrHR, approveRewardProposal);
router.post('/:id/reject', adminOrHR, rejectRewardProposal);

module.exports = router;
