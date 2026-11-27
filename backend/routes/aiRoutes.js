const express = require('express');
const { chatWithAI, updateAIConfig, getAIStatus } = require('../controllers/aiController');
const { protect, adminOrManager } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/status', protect, getAIStatus);
router.post('/chat', protect, chatWithAI);
router.post('/config', protect, adminOrManager, updateAIConfig);

module.exports = router;
