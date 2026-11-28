const swapService = require('../services/swapService');
const coverageService = require('../services/coverageService');

// the logic is all in swapService, these only pass the request in and send the answer back.
// errors are thrown and caught by the error handler at the end of swapRoutes.js

async function requestSwap(req, res) {
  const swap = await swapService.requestSwap(req.user, req.body);
  res.status(201).json(swap);
}

async function swapOptions(req, res) {
  const options = await swapService.swapOptions(req.user, req.query);
  res.json(options);
}

async function listSwaps(req, res) {
  const swaps = await swapService.listSwaps(req.user, req.query);
  res.json(swaps);
}

async function withdrawSwap(req, res) {
  const swap = await swapService.withdrawSwap(req.user, req.params.id);
  res.json(swap);
}

async function respondToSwap(req, res) {
  const swap = await swapService.respondToSwap(req.user, req.params.id, req.body);
  res.json(swap);
}

async function reviewSwap(req, res) {
  const swap = await swapService.reviewSwap(req.user, req.params.id, req.body);
  res.json(swap);
}

async function getCoverage(req, res) {
  const coverage = await coverageService.getCoverage(req.query.weekStart);
  res.json(coverage);
}

module.exports = { requestSwap, swapOptions, listSwaps, withdrawSwap, respondToSwap, reviewSwap, getCoverage };
