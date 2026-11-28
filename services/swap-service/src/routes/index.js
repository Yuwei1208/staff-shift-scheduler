const express = require('express');
const { requireLogin, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/auth-check', requireLogin, (req, res) => {
  res.json(req.user);
});

router.get('/auth-check/manager', requireLogin, requireRole('manager'), (req, res) => {
  res.json(req.user);
});

module.exports = router;