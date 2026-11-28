const swapService = require('../services/swapService');
const shiftService = require('../services/shiftService');
const staffService = require('../services/staffService');
const { checkSwap, hasStarted } = require('../services/swapRules');
const { findUncoveredShifts } = require('../services/coverageService');
const { sendError } = require('../utils/http');
const { isValidDate, today, mondayOf, addDays } = require('../utils/time');

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function shiftSummary(shift, assignment) {
  return { date: shift.date, startTime: shift.startTime, endTime: shift.endTime, jobRole: assignment.jobRole };
}

// errors from swapRules carry their own status and code, anything else is a real 500
function fail(error, res, next) {
  if (error.status) return sendError(res, error.status, error.code, error.message);
  return next(error);
}

function changedMeanwhile(res) {
  return sendError(res, 409, 'INVALID_STATUS', 'This request was changed at the same time. Reload and try again.');
}

// POST /api/swaps (staff only)
// body: requesterShiftId, colleagueId, colleagueShiftId, reason (optional)
async function requestSwap(req, res, next) {
  try {
    const requesterShiftId = text(req.body.requesterShiftId);
    const colleagueId = text(req.body.colleagueId);
    const colleagueShiftId = text(req.body.colleagueShiftId);
    // the reason is optional, I just cut it at 200 characters
    const reason = text(req.body.reason).slice(0, 200);
    if (!requesterShiftId || !colleagueId || !colleagueShiftId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'requesterShiftId, colleagueId and colleagueShiftId are required.');
    }
    if (colleagueId === req.user.userId) return sendError(res, 400, 'VALIDATION_ERROR', 'You cannot swap with yourself.');
    if (requesterShiftId === colleagueShiftId) return sendError(res, 400, 'VALIDATION_ERROR', 'The two shifts must be different.');

    const keys = { requesterId: req.user.userId, requesterShiftId, colleagueId, colleagueShiftId };
    // throws 404/409 with the exact rule that failed
    const checked = await checkSwap(keys);

    // one assignment can only be in one open request, otherwise two swaps could fight over the same shift
    const taken = [checked.requesterAssignment.assignmentId, checked.colleagueAssignment.assignmentId];
    const alreadyOpen = (await swapService.listSwaps()).some((swap) => swapService.OPEN_STATUSES.includes(swap.status)
      && (taken.includes(swap.requesterAssignmentId) || taken.includes(swap.colleagueAssignmentId)));
    if (alreadyOpen) {
      return sendError(res, 409, 'SWAP_ALREADY_OPEN', 'There is already an open swap request for one of these shifts.');
    }

    // names and a short copy of both shifts are saved on the request,
    // so the list pages don't need extra lookups for every row
    const swap = await swapService.createSwap({
      ...keys,
      requesterAssignmentId: checked.requesterAssignment.assignmentId,
      colleagueAssignmentId: checked.colleagueAssignment.assignmentId,
      requesterName: checked.requester.name,
      colleagueName: checked.colleague.name,
      requesterShift: shiftSummary(checked.requesterShift, checked.requesterAssignment),
      colleagueShift: shiftSummary(checked.colleagueShift, checked.colleagueAssignment),
      reason
    });
    res.status(201).json(swap);
  } catch (error) {
    fail(error, res, next);
  }
}

// GET /api/swaps/options?colleagueId=...&weekStart=...
// fills the "their shift" dropdown: the colleague's shifts in that week that haven't started
async function swapOptions(req, res, next) {
  try {
    const colleagueId = text(req.query.colleagueId);
    const date = req.query.weekStart || today();
    if (!colleagueId) return sendError(res, 400, 'VALIDATION_ERROR', 'colleagueId is required.');
    if (!isValidDate(date)) return sendError(res, 400, 'VALIDATION_ERROR', 'weekStart must be a date in the format YYYY-MM-DD.');
    if (colleagueId === req.user.userId) return sendError(res, 400, 'VALIDATION_ERROR', 'You cannot swap with yourself.');
    const colleague = await staffService.getUser(colleagueId);
    if (!colleague) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', 'Colleague not found.');

    const weekStart = mondayOf(date);
    const weekEnd = addDays(weekStart, 6);
    const shifts = [];
    for (const assignment of await shiftService.listAssignmentsForUser(colleagueId)) {
      const shift = await shiftService.getShift(assignment.shiftId);
      if (shift && shift.status === 'Scheduled' && shift.date >= weekStart && shift.date <= weekEnd && !hasStarted(shift)) {
        shifts.push({ shiftId: shift.shiftId, ...shiftSummary(shift, assignment) });
      }
    }
    shifts.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    res.status(200).json({ colleagueId, name: colleague.name, weekStart, weekEnd, shifts });
  } catch (error) {
    fail(error, res, next);
  }
}

// GET /api/swaps?status=...&employeeId=...
// a manager sees everything, staff only see requests where they are one of the two people
async function listSwaps(req, res, next) {
  try {
    const { status, employeeId } = req.query;
    if (status !== undefined && !swapService.STATUSES.includes(status)) {
      return sendError(res, 400, 'VALIDATION_ERROR', `status must be one of ${swapService.STATUSES.join(', ')}.`);
    }
    if (req.user.role !== 'manager' && employeeId && employeeId !== req.user.userId) {
      return sendError(res, 403, 'FORBIDDEN', 'You can only see your own swap requests.');
    }
    const onlyFor = req.user.role === 'manager' ? employeeId : req.user.userId;
    const swaps = (await swapService.listSwaps()).filter((swap) => (!status || swap.status === status)
      && (!onlyFor || swap.requesterId === onlyFor || swap.colleagueId === onlyFor));
    res.status(200).json(swaps);
  } catch (error) {
    fail(error, res, next);
  }
}

// PATCH /api/swaps/:id/cancel
// not deleted, it stays as WITHDRAWN so there is still a history
async function withdrawSwap(req, res, next) {
  try {
    const swap = await swapService.getSwap(req.params.id);
    if (!swap) return sendError(res, 404, 'SWAP_NOT_FOUND', 'Swap request not found.');
    if (swap.requesterId !== req.user.userId) {
      return sendError(res, 403, 'FORBIDDEN', 'Only the person who asked can withdraw this request.');
    }
    const updated = await swapService.changeStatus(swap.swapId, swapService.OPEN_STATUSES, 'WITHDRAWN',
      { withdrawnAt: new Date().toISOString() });
    if (!updated) return sendError(res, 409, 'INVALID_STATUS', `This request is already ${swap.status} and cannot be withdrawn.`);
    res.status(200).json(updated);
  } catch (error) {
    fail(error, res, next);
  }
}

// PATCH /api/swaps/:id/respond  { decision: ACCEPT | DECLINE }
// only the colleague who was asked, and only while it is PENDING
async function respondToSwap(req, res, next) {
  try {
    const { decision } = req.body;
    if (decision !== 'ACCEPT' && decision !== 'DECLINE') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'decision must be ACCEPT or DECLINE.');
    }
    const swap = await swapService.getSwap(req.params.id);
    if (!swap) return sendError(res, 404, 'SWAP_NOT_FOUND', 'Swap request not found.');
    if (swap.colleagueId !== req.user.userId) {
      return sendError(res, 403, 'FORBIDDEN', 'Only the colleague who was asked can respond.');
    }
    if (swap.status !== 'PENDING') return sendError(res, 409, 'INVALID_STATUS', `This request is already ${swap.status}.`);

    const updated = await swapService.changeStatus(swap.swapId, ['PENDING'], decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED',
      { respondedAt: new Date().toISOString() });
    if (!updated) return changedMeanwhile(res);
    res.status(200).json(updated);
  } catch (error) {
    fail(error, res, next);
  }
}

// reassign() only moves an assignment if it still belongs to the expected person.
// If the second move fails I move the first one back, so nobody is left half swapped.
async function exchangeAssignments(swap, checked) {
  const first = await shiftService.reassign(checked.requesterAssignment.assignmentId, swap.requesterId, swap.colleagueId);
  if (!first) return false;
  const second = await shiftService.reassign(checked.colleagueAssignment.assignmentId, swap.colleagueId, swap.requesterId);
  if (!second) {
    await shiftService.reassign(first.assignmentId, swap.colleagueId, swap.requesterId);
    return false;
  }
  return true;
}

// PATCH /api/swaps/:id/decision  { decision: APPROVE | REJECT, note }
// only accepted requests reach the manager
async function decideSwap(req, res, next) {
  try {
    const { decision } = req.body;
    if (decision !== 'APPROVE' && decision !== 'REJECT') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'decision must be APPROVE or REJECT.');
    }
    const swap = await swapService.getSwap(req.params.id);
    if (!swap) return sendError(res, 404, 'SWAP_NOT_FOUND', 'Swap request not found.');
    if (swap.status !== 'ACCEPTED') {
      return sendError(res, 409, 'INVALID_STATUS', `Only accepted requests can be decided, this one is ${swap.status}.`);
    }

    if (decision === 'APPROVE') {
      // check every rule again, availability or the schedule may have changed since the request
      const checked = await checkSwap(swap);
      if (!(await exchangeAssignments(swap, checked))) {
        return sendError(res, 409, 'SWAP_NOT_ALLOWED', 'The schedule changed at the same time. Reload and try again.');
      }
    }

    const updated = await swapService.changeStatus(swap.swapId, ['ACCEPTED'], decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', {
      reviewedBy: req.user.userId,
      reviewNote: text(req.body.note).slice(0, 200),
      reviewedAt: new Date().toISOString()
    });
    if (!updated) return changedMeanwhile(res);
    res.status(200).json(updated);
  } catch (error) {
    fail(error, res, next);
  }
}

// GET /api/coverage/uncovered?weekStart=YYYY-MM-DD (manager), any day of the week works
async function getUncoveredShifts(req, res, next) {
  try {
    const date = req.query.weekStart;
    if (!isValidDate(date)) return sendError(res, 400, 'VALIDATION_ERROR', 'weekStart must be a date in the format YYYY-MM-DD.');
    res.status(200).json(await findUncoveredShifts(mondayOf(date)));
  } catch (error) {
    fail(error, res, next);
  }
}

module.exports = { requestSwap, swapOptions, listSwaps, withdrawSwap, respondToSwap, decideSwap, getUncoveredShifts };
