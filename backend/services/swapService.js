const { HttpError } = require('../utils/errors');
const repository = require('./swapRepository');
const shiftService = require('./shiftService');
const staffService = require('./staffService');
const { checkSwap } = require('./swapRules');
const { hasStarted } = require('./swapTime');
const { isValidDate, mondayOf, addDays, today } = require('../utils/time');

// PENDING -> colleague -> ACCEPTED / DECLINED
// ACCEPTED -> manager -> APPROVED / REJECTED
// the requester can withdraw while it is PENDING or ACCEPTED
const STATUSES = ['PENDING', 'ACCEPTED', 'APPROVED', 'DECLINED', 'REJECTED', 'WITHDRAWN'];
const OPEN_STATUSES = ['PENDING', 'ACCEPTED'];

function requireText(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${fieldName} is required`);
  }
  return value.trim();
}

function optionalText(value) {
  return typeof value === 'string' ? value.trim().slice(0, 200) : '';
}

function usesAssignment(swap, userId, shiftId) {
  return (swap.requesterId === userId && swap.requesterShiftId === shiftId)
    || (swap.colleagueId === userId && swap.colleagueShiftId === shiftId);
}

function isInvolved(swap, userId) {
  return swap.requesterId === userId || swap.colleagueId === userId;
}

// a small copy of the shift is saved on the request so the lists don't need extra lookups
function shiftSummary(shift, assignment) {
  return { date: shift.date, startTime: shift.startTime, endTime: shift.endTime, jobRole: assignment.jobRole };
}

async function loadSwap(swapId) {
  const swap = await repository.getSwap(swapId);
  if (!swap) {
    throw new HttpError(404, 'Swap request not found', 'SWAP_NOT_FOUND');
  }
  return swap;
}

async function requestSwap(user, input = {}) {
  const requesterShiftId = requireText(input.requesterShiftId, 'requesterShiftId');
  const colleagueId = requireText(input.colleagueId, 'colleagueId');
  const colleagueShiftId = requireText(input.colleagueShiftId, 'colleagueShiftId');
  const reason = optionalText(input.reason);

  if (colleagueId === user.userId) {
    throw new HttpError(400, 'You cannot swap with yourself');
  }
  if (requesterShiftId === colleagueShiftId) {
    throw new HttpError(400, 'The two shifts must be different');
  }

  const swapKeys = { requesterId: user.userId, requesterShiftId, colleagueId, colleagueShiftId };
  const checked = await checkSwap(swapKeys);

  // one shift of one person can only be in one open request at a time
  const swaps = await repository.listSwaps();
  const alreadyOpen = swaps.some((swap) => OPEN_STATUSES.includes(swap.status)
    && (usesAssignment(swap, user.userId, requesterShiftId) || usesAssignment(swap, colleagueId, colleagueShiftId)));
  if (alreadyOpen) {
    throw new HttpError(409, 'There is already an open swap request for one of these shifts', 'SWAP_ALREADY_OPEN');
  }

  return repository.createSwap({
    ...swapKeys,
    status: 'PENDING',
    requesterName: checked.requester.name,
    colleagueName: checked.colleague.name,
    requesterShift: shiftSummary(checked.requesterShift, checked.requesterAssignment),
    colleagueShift: shiftSummary(checked.colleagueShift, checked.colleagueAssignment),
    reason
  });
}

// for the "their shift" dropdown: the colleague's shifts in that week that haven't started yet
async function swapOptions(user, query = {}) {
  const colleagueId = requireText(query.colleagueId, 'colleagueId');
  const date = query.weekStart || today();
  if (!isValidDate(date)) {
    throw new HttpError(400, 'weekStart must be a date like 2026-12-07');
  }
  if (colleagueId === user.userId) {
    throw new HttpError(400, 'You cannot swap with yourself');
  }
  const colleague = await staffService.getUser(colleagueId);
  if (!colleague) {
    throw new HttpError(404, `Employee ${colleagueId} not found`, 'EMPLOYEE_NOT_FOUND');
  }

  const weekStart = mondayOf(date);
  const weekEnd = addDays(weekStart, 6);
  const shifts = [];
  for (const assignment of await shiftService.listAssignmentsForUser(colleagueId)) {
    const shift = await shiftService.getShift(assignment.shiftId);
    if (shift && shift.status === 'Scheduled' && shift.date >= weekStart && shift.date <= weekEnd && !hasStarted(shift)) {
      shifts.push({ shiftId: shift.shiftId, ...shiftSummary(shift, assignment) });
    }
  }
  shifts.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  return { colleagueId, name: colleague.name, weekStart, weekEnd, shifts };
}

async function listSwaps(user, query = {}) {
  const { status, employeeId } = query;
  if (status && !STATUSES.includes(status)) {
    throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
  }
  if (user.role !== 'manager' && employeeId && employeeId !== user.userId) {
    throw new HttpError(403, 'You can only see your own swap requests');
  }

  // a manager sees everything, staff only see requests they are part of
  const onlyFor = user.role === 'manager' ? employeeId : user.userId;
  const swaps = await repository.listSwaps();
  return swaps.filter((swap) => (!status || swap.status === status) && (!onlyFor || isInvolved(swap, onlyFor)));
}

async function respondToSwap(user, swapId, input = {}) {
  if (input.decision !== 'ACCEPT' && input.decision !== 'DECLINE') {
    throw new HttpError(400, 'decision must be ACCEPT or DECLINE');
  }

  const swap = await loadSwap(swapId);
  if (swap.colleagueId !== user.userId) {
    throw new HttpError(403, 'Only the colleague who was asked can respond');
  }
  if (swap.status !== 'PENDING') {
    throw new HttpError(409, `This request is already ${swap.status}`, 'INVALID_STATUS');
  }

  const newStatus = input.decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
  const updated = await repository.recordResponse(swapId, newStatus);
  if (!updated) {
    throw new HttpError(409, 'This request was changed at the same time, reload and try again', 'INVALID_STATUS');
  }
  return updated;
}

// reassign() only moves an assignment if it still belongs to the person we expect.
// if the second move fails the first one is moved back, so nobody is left half swapped
async function exchangeAssignments(swap, checked) {
  const first = await shiftService.reassign(checked.requesterAssignment.assignmentId, swap.requesterId, swap.colleagueId);
  if (first) {
    const second = await shiftService.reassign(checked.colleagueAssignment.assignmentId, swap.colleagueId, swap.requesterId);
    if (second) return;
    await shiftService.reassign(first.assignmentId, swap.colleagueId, swap.requesterId);
  }
  throw new HttpError(409, 'The schedule changed at the same time, reload and try again');
}

async function reviewSwap(user, swapId, input = {}) {
  if (input.decision !== 'APPROVE' && input.decision !== 'REJECT') {
    throw new HttpError(400, 'decision must be APPROVE or REJECT');
  }

  const swap = await loadSwap(swapId);
  if (swap.status !== 'ACCEPTED') {
    throw new HttpError(409, `Only accepted requests can be reviewed, this one is ${swap.status}`, 'INVALID_STATUS');
  }

  if (input.decision === 'APPROVE') {
    // check everything again, availability or the schedule may have changed since the request
    const checked = await checkSwap(swap);
    await exchangeAssignments(swap, checked);
  }

  const newStatus = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  const updated = await repository.recordReview(swapId, newStatus, user.userId, optionalText(input.note));
  if (!updated) {
    throw new HttpError(409, 'This request was changed at the same time, reload and try again', 'INVALID_STATUS');
  }
  return updated;
}

async function withdrawSwap(user, swapId) {
  const swap = await loadSwap(swapId);
  if (swap.requesterId !== user.userId) {
    throw new HttpError(403, 'Only the person who asked can withdraw this request');
  }

  const updated = await repository.recordWithdraw(swapId);
  if (!updated) {
    throw new HttpError(409, `This request is already ${swap.status} and cannot be withdrawn`, 'INVALID_STATUS');
  }
  return updated;
}

module.exports = { STATUSES, requestSwap, swapOptions, listSwaps, respondToSwap, reviewSwap, withdrawSwap };
