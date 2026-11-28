const express = require('express');
const controller = require('../controllers/swapController');
const { requireLogin, requireRole } = require('../middleware/auth');
const { requireJson } = require('../utils/http');

const router = express.Router();
const manager = [requireLogin, requireRole('manager')];

// only staff ask for swaps, the manager only decides
router.post('/api/swaps', requireLogin, requireRole('staff'), requireJson, controller.requestSwap);
router.get('/api/swaps', requireLogin, controller.listSwaps);
router.get('/api/swaps/options', requireLogin, controller.swapOptions);
router.patch('/api/swaps/:id/cancel', requireLogin, controller.withdrawSwap);

router.patch('/api/swaps/:id/respond', requireLogin, requireJson, controller.respondToSwap);
router.patch('/api/swaps/:id/decision', manager, requireJson, controller.decideSwap);

router.get('/api/coverage/uncovered', manager, controller.getUncoveredShifts);

module.exports = router;
