const shiftService = require('../services/shiftService');
const staffService = require('../services/staffService');
const { sendError } = require('../utils/http');
const { isValidDate, isValidTime, toMinutes, today, mondayOf, addDays } = require('../utils/time');

async function validateShift({ date, startTime, endTime, requirements }) {
  if (!isValidDate(date)) return 'Date must be a real date in the format YYYY-MM-DD.';
  if (date < today()) return 'A shift cannot be created in the past.';
  if (!isValidTime(startTime) || !isValidTime(endTime)) return 'Start and end times must use the HH:MM format.';
  const length = toMinutes(endTime) - toMinutes(startTime);
  if (length <= 0) return 'The end time must be after the start time (shifts cannot go past midnight).';
  if (length < 60 || length > 12 * 60) return 'A shift must last between 1 and 12 hours.';

  if (!Array.isArray(requirements) || requirements.length === 0 || requirements.length > 10) {
    return 'A shift needs between 1 and 10 role requirements.';
  }
  const roleNames = (await staffService.listJobRoles()).map((role) => role.name);
  const seen = new Set();
  for (const requirement of requirements) {
    if (!requirement || !roleNames.includes(requirement.role)) {
      return `Unknown job role: ${requirement && requirement.role}.`;
    }
    if (!Number.isInteger(requirement.count) || requirement.count < 1 || requirement.count > 20) {
      return `Staff needed for ${requirement.role} must be a whole number between 1 and 20.`;
    }
    if (seen.has(requirement.role)) return `${requirement.role} is listed twice.`;
    seen.add(requirement.role);
  }
  return null;
}

function cleanRequirements(requirements) {
  return requirements.map((r) => ({ role: r.role, count: r.count }));
}

async function createShift(req, res, next) {
  try {
    const problem = await validateShift(req.body);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);

    const { date, startTime, endTime, requirements } = req.body;
    const shift = await shiftService.createShift({
      date, startTime, endTime, requirements: cleanRequirements(requirements), createdBy: req.user.userId
    });
    res.status(201).json(shift);
  } catch (error) {
    next(error);
  }
}

async function updateShift(req, res, next) {
  try {
    const shift = await shiftService.getShift(req.params.id);
    if (!shift) return sendError(res, 404, 'SHIFT_NOT_FOUND', 'Shift not found.');
    if (shift.status !== 'Scheduled') return sendError(res, 400, 'SHIFT_CANCELLED', 'A cancelled shift cannot be edited.');

    const problem = await validateShift(req.body);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);
    const { date, startTime, endTime } = req.body;
    const requirements = cleanRequirements(req.body.requirements);

    const assignments = await shiftService.listAssignmentsForShift(shift.shiftId);
    if (assignments.length > 0 && (date !== shift.date || startTime !== shift.startTime || endTime !== shift.endTime)) {
      return sendError(res, 400, 'SHIFT_HAS_STAFF', 'Unassign the staff before changing the date or time of this shift.');
    }
    for (const requirement of shift.requirements) {
      const assigned = assignments.filter((a) => a.jobRole === requirement.role).length;
      const newRequirement = requirements.find((r) => r.role === requirement.role);
      if (assigned > 0 && (!newRequirement || newRequirement.count < assigned)) {
        return sendError(res, 400, 'SHIFT_HAS_STAFF', `${assigned} ${requirement.role}(s) are already assigned. Unassign them first.`);
      }
    }

    const updated = await shiftService.updateShift(shift.shiftId, { date, startTime, endTime, requirements });
    res.status(200).json(updated);
  } catch (error) {
    next(error);
  }
}

async function cancelShift(req, res, next) {
  try {
    const shift = await shiftService.getShift(req.params.id);
    if (!shift) return sendError(res, 404, 'SHIFT_NOT_FOUND', 'Shift not found.');
    if (shift.status === 'Cancelled') return sendError(res, 400, 'SHIFT_CANCELLED', 'This shift is already cancelled.');
    res.status(200).json(await shiftService.cancelShift(shift.shiftId));
  } catch (error) {
    next(error);
  }
}

async function assignEmployee(req, res, next) {
  try {
    const { userId, jobRole } = req.body;
    if (typeof userId !== 'string' || userId.trim() === '' || typeof jobRole !== 'string' || jobRole.trim() === '') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Employee and job role are required.');
    }
    const shift = await shiftService.getShift(req.params.id);
    if (!shift) return sendError(res, 404, 'SHIFT_NOT_FOUND', 'Shift not found.');
    const user = await staffService.getUser(userId);
    if (!user) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.');

    const problem = await shiftService.checkEligibility(user, shift, jobRole);
    if (problem) return sendError(res, 400, 'ASSIGNMENT_NOT_ALLOWED', problem);

    const assignment = await shiftService.createAssignment({
      shiftId: shift.shiftId, userId, jobRole, assignedBy: req.user.userId
    });
    res.status(201).json({ ...assignment, name: user.name });
  } catch (error) {
    next(error);
  }
}

async function unassignEmployee(req, res, next) {
  try {
    const assignment = await shiftService.getAssignment(req.params.assignmentId);
    if (!assignment || assignment.shiftId !== req.params.id) {
      return sendError(res, 404, 'ASSIGNMENT_NOT_FOUND', 'Assignment not found on this shift.');
    }
    await shiftService.deleteAssignment(assignment.assignmentId);
    res.status(200).json({ message: 'Employee removed from the shift.' });
  } catch (error) {
    next(error);
  }
}

async function getWeeklySchedule(req, res, next) {
  try {
    const date = req.query.weekStart || today();
    if (!isValidDate(date)) return sendError(res, 400, 'VALIDATION_ERROR', 'weekStart must be a date in the format YYYY-MM-DD.');
    res.status(200).json(await shiftService.getWeekSchedule(mondayOf(date)));
  } catch (error) {
    next(error);
  }
}

async function getMyShifts(req, res, next) {
  try {
    const date = req.query.weekStart || today();
    if (!isValidDate(date)) return sendError(res, 400, 'VALIDATION_ERROR', 'weekStart must be a date in the format YYYY-MM-DD.');
    const weekStart = mondayOf(date);
    const weekEnd = addDays(weekStart, 6);

    const assignments = await shiftService.listAssignmentsForUser(req.user.userId);
    const shifts = [];
    for (const assignment of assignments) {
      const shift = await shiftService.getShift(assignment.shiftId);
      if (shift && shift.status === 'Scheduled' && shift.date >= weekStart && shift.date <= weekEnd) {
        shifts.push({
          assignmentId: assignment.assignmentId,
          jobRole: assignment.jobRole,
          shiftId: shift.shiftId,
          date: shift.date,
          startTime: shift.startTime,
          endTime: shift.endTime
        });
      }
    }
    shifts.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    res.status(200).json({ weekStart, weekEnd, shifts });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  createShift,
  updateShift,
  cancelShift,
  assignEmployee,
  unassignEmployee,
  getWeeklySchedule,
  getMyShifts
};
