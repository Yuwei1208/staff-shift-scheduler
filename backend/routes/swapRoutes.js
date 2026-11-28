const express = require('express');
const controller = require('../controllers/swapController');
const { requireLogin, requireRole } = require('../middleware/auth');
const { requireJson } = require('../utils/http');

const router = express.Router();
const manager = [requireLogin, requireRole('manager')];

router.post('/api/swaps', requireLogin, requireJson, controller.requestSwap);
router.get('/api/swaps', requireLogin, controller.listSwaps);
router.patch('/api/swaps/:id/cancel', requireLogin, controller.cancelSwap);

router.patch('/api/swaps/:id/respond', requireLogin, requireJson, controller.respondToSwap);
router.patch('/api/swaps/:id/decision', manager, requireJson, controller.decideSwap);

router.get('/api/coverage/uncovered', manager, controller.getUncoveredShifts);

module.exports = router;
