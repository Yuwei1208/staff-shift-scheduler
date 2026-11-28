const express = require('express');
const controller = require('../controllers/staffController');
const verifyTurnstile = require('../middleware/turnstile');
const { requireLogin, requireRole } = require('../middleware/auth');
const { requireJson } = require('../utils/http');

const router = express.Router();
const manager = [requireLogin, requireRole('manager')];

router.post('/api/auth/login', requireJson, verifyTurnstile, controller.login);
router.post('/api/auth/logout', requireLogin, controller.logout);
router.get('/api/auth/me', requireLogin, controller.me);

router.get('/api/job-roles', requireLogin, controller.listJobRoles);
router.post('/api/job-roles', manager, requireJson, controller.createJobRole);
router.patch('/api/job-roles/:name', manager, requireJson, controller.updateJobRole);
router.delete('/api/job-roles/:name', manager, controller.deleteJobRole);

router.get('/api/employees', manager, controller.listEmployees);
router.post('/api/employees', manager, requireJson, controller.createEmployee);
router.put('/api/employees/:id', manager, requireJson, controller.updateEmployee);
router.delete('/api/employees/:id', manager, controller.deleteEmployee);
router.get('/api/colleagues', requireLogin, controller.listColleagues);

router.get('/api/availability', manager, controller.listTeamAvailability);
router.get('/api/availability/me', requireLogin, controller.getMyAvailability);
router.put('/api/availability/me', requireLogin, requireJson, controller.setMyAvailability);

router.get('/api/availability/coverage', manager, controller.getCoverage);

module.exports = router;
