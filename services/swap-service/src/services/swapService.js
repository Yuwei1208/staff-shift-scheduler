const { HttpError } = require('../errors');
const repository = require('../repositories/swapRepository');
const { checkSwap } = require('./swapRules');

const OPEN_STATUSES = ['PENDING', 'ACCEPTED'];

function requireText(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new HttpError(400, `${fieldName} is required`);
  }
  return value.trim();
}

function usesAssignment(swap, employeeId, shiftId) {
  return (swap.requesterId === employeeId && swap.requesterShiftId === shiftId)
    || (swap.colleagueId === employeeId && swap.colleagueShiftId === shiftId);
}

function shiftSummary(shift, assignment) {
  return { start: shift.start, end: shift.end, jobRole: assignment.jobRole };
}

async function requestSwap(user, authorization, input = {}) {
  const requesterShiftId = requireText(input.requesterShiftId, 'requesterShiftId');
  const colleagueId = requireText(input.colleagueId, 'colleagueId');
  const colleagueShiftId = requireText(input.colleagueShiftId, 'colleagueShiftId');
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 200) : '';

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

module.exports = { requestSwap };