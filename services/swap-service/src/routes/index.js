const express = require('express');
const { requireLogin, requireRole } = require('../middleware/auth');
const swapService = require('../services/swapService');
const coverageService = require('../services/coverageService');

const router = express.Router();

router.post('/swaps', requireLogin, requireRole('employee'), async (req, res) => {
  const swap = await swapService.requestSwap(req.user, req.headers.authorization, req.body);
  res.status(201).json(swap);
});

router.get('/swaps', requireLogin, async (req, res) => {
  const swaps = await swapService.listSwaps(req.user, req.query);
  res.json({ swaps });
});

router.get('/swaps/:swapId', requireLogin, async (req, res) => {
  const swap = await swapService.getSwap(req.user, req.params.swapId);
  res.json(swap);
});

router.patch('/swaps/:swapId/respond', requireLogin, async (req, res) => {
  const swap = await swapService.respondToSwap(req.user, req.params.swapId, req.body);
  res.json(swap);
});

router.patch('/swaps/:swapId/review', requireLogin, requireRole('manager'), async (req, res) => {
  const swap = await swapService.reviewSwap(req.user, req.headers.authorization, req.params.swapId, req.body);
  res.json(swap);
});

router.delete('/swaps/:swapId', requireLogin, async (req, res) => {
  const result = await swapService.withdrawSwap(req.user, req.params.swapId);
  res.json(result);
});

router.get('/coverage', requireLogin, requireRole('manager'), async (req, res) => {
  const coverage = await coverageService.getCoverage(req.headers.authorization, req.query.weekStart);
  res.json(coverage);
});

module.exports = router;