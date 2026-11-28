const { HttpError } = require('../errors');
const repository = require('../repositories/swapRepository');
const { scheduling } = require('../clients');
const { checkSwap } = require('./swapRules');

const STATUSES = ['PENDING', 'ACCEPTED', 'APPROVED', 'DECLINED', 'REJECTED'];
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

function usesAssignment(swap, employeeId, shiftId) {
  return (swap.requesterId === employeeId && swap.requesterShiftId === shiftId)
    || (swap.colleagueId === employeeId && swap.colleagueShiftId === shiftId);
}

function isInvolved(swap, employeeId) {
  return swap.requesterId === employeeId || swap.colleagueId === employeeId;
}

function shiftSummary(shift, assignment) {
  return { start: shift.start, end: shift.end, jobRole: assignment.jobRole };
}

async function loadSwap(swapId) {
  const swap = await repository.getSwap(swapId);
  if (!swap) {
    throw new HttpError(404, 'Swap request not found');
  }
  return swap;
}

async function requestSwap(user, authorization, input = {}) {
  const requesterShiftId = requireText(input.requesterShiftId, 'requesterShiftId');
  const colleagueId = requireText(input.colleagueId, 'colleagueId');
  const colleagueShiftId = requireText(input.colleagueShiftId, 'colleagueShiftId');
  const reason = optionalText(input.reason);

  if (colleagueId === user.employeeId) {
    throw new HttpError(400, 'You cannot swap with yourself');
  }
  if (requesterShiftId === colleagueShiftId) {
    throw new HttpError(400, 'The two shifts must be different');
  }

  const swapKeys = { requesterId: user.employeeId, requesterShiftId, colleagueId, colleagueShiftId };
  const checked = await checkSwap(swapKeys, authorization);

  const swaps = await repository.listSwaps();
  const alreadyOpen = swaps.some((swap) => OPEN_STATUSES.includes(swap.status)
    && (usesAssignment(swap, user.employeeId, requesterShiftId) || usesAssignment(swap, colleagueId, colleagueShiftId)));
  if (alreadyOpen) {
    throw new HttpError(409, 'There is already an open swap request for one of these shifts');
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

async function listSwaps(user, query = {}) {
  const { status, employeeId } = query;
  if (status && !STATUSES.includes(status)) {
    throw new HttpError(400, `status must be one of ${STATUSES.join(', ')}`);
  }
  if (user.role !== 'manager' && employeeId && employeeId !== user.employeeId) {
    throw new HttpError(403, 'You can only see your own swap requests');
  }

  const onlyFor = user.role === 'manager' ? employeeId : user.employeeId;
  const swaps = await repository.listSwaps();
  return swaps.filter((swap) => (!status || swap.status === status) && (!onlyFor || isInvolved(swap, onlyFor)));
}

async function getSwap(user, swapId) {
  const swap = await loadSwap(swapId);
  if (user.role !== 'manager' && !isInvolved(swap, user.employeeId)) {
    throw new HttpError(403, 'You cannot see this swap request');
  }
  return swap;
}

async function respondToSwap(user, swapId, input = {}) {
  if (input.decision !== 'ACCEPT' && input.decision !== 'DECLINE') {
    throw new HttpError(400, 'decision must be ACCEPT or DECLINE');
  }

  const swap = await loadSwap(swapId);
  if (swap.colleagueId !== user.employeeId) {
    throw new HttpError(403, 'Only the colleague who was asked can respond');
  }
  if (swap.status !== 'PENDING') {
    throw new HttpError(409, `This request is already ${swap.status}`);
  }

  const newStatus = input.decision === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
  const updated = await repository.recordResponse(swapId, newStatus);
  if (!updated) {
    throw new HttpError(409, 'This request was changed at the same time, reload and try again');
  }
  return updated;
}

async function reviewSwap(user, authorization, swapId, input = {}) {
  if (input.decision !== 'APPROVE' && input.decision !== 'REJECT') {
    throw new HttpError(400, 'decision must be APPROVE or REJECT');
  }

  const swap = await loadSwap(swapId);
  if (swap.status !== 'ACCEPTED') {
    throw new HttpError(409, `Only accepted requests can be reviewed, this one is ${swap.status}`);
  }

  if (input.decision === 'APPROVE') {
    await checkSwap(swap, authorization);
    await scheduling.swapAssignments(
      { shiftId: swap.requesterShiftId, employeeId: swap.requesterId },
      { shiftId: swap.colleagueShiftId, employeeId: swap.colleagueId },
      authorization
    );
  }

  const newStatus = input.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  const updated = await repository.recordReview(swapId, newStatus, user.employeeId, optionalText(input.note));
  if (!updated) {
    throw new HttpError(409, 'This request was changed at the same time, reload and try again');
  }
  return updated;
}

async function withdrawSwap(user, swapId) {
  const swap = await loadSwap(swapId);
  if (swap.requesterId !== user.employeeId) {
    throw new HttpError(403, 'Only the person who asked can withdraw this request');
  }

  const deleted = await repository.deleteSwap(swapId);
  if (!deleted) {
    throw new HttpError(409, `This request is already ${swap.status} and cannot be withdrawn`);
  }
  return { swapId, withdrawn: true };
}

module.exports = { requestSwap, listSwaps, getSwap, respondToSwap, reviewSwap, withdrawSwap };