const express = require('express');
const controller = require('../controllers/shiftController');
const { requireLogin, requireRole } = require('../middleware/auth');
const { requireJson } = require('../utils/http');

const router = express.Router();
const manager = [requireLogin, requireRole('manager')];

router.get('/api/shifts', manager, controller.getWeeklySchedule);
router.get('/api/shifts/mine', requireLogin, controller.getMyShifts);

router.post('/api/shifts', manager, requireJson, controller.createShift);
router.put('/api/shifts/:id', manager, requireJson, controller.updateShift);
router.patch('/api/shifts/:id/cancel', manager, controller.cancelShift);

router.post('/api/shifts/:id/assignments', manager, requireJson, controller.assignEmployee);
router.delete('/api/shifts/:id/assignments/:assignmentId', manager, controller.unassignEmployee);

module.exports = router;
