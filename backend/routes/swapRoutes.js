const express = require('express');
const controller = require('../controllers/swapController');
const { requireLogin, requireRole } = require('../middleware/auth');
const { requireJson, sendError } = require('../utils/http');
const { HttpError } = require('../utils/errors');

const router = express.Router();
const manager = [requireLogin, requireRole('manager')];

// only staff ask for swaps, the manager only reviews them
router.post('/api/swaps', requireLogin, requireRole('staff'), requireJson, controller.requestSwap);
router.get('/api/swaps', requireLogin, controller.listSwaps);
router.get('/api/swaps/options', requireLogin, controller.swapOptions);
router.patch('/api/swaps/:id/cancel', requireLogin, controller.withdrawSwap);
router.patch('/api/swaps/:id/respond', requireLogin, requireJson, controller.respondToSwap);
router.patch('/api/swaps/:id/decision', manager, requireJson, controller.reviewSwap);

router.get('/api/coverage/uncovered', manager, controller.getCoverage);

// Express 5 passes errors from async handlers here by itself.
// my errors already know their status, anything else goes on to the normal 500 handler
router.use((error, req, res, next) => {
  if (error instanceof HttpError) {
    return sendError(res, error.status, error.code, error.message);
  }
  next(error);
});

module.exports = router;
