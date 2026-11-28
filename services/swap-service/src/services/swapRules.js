const { HttpError } = require('../errors');
const { staff, scheduling } = require('../clients');
const { fitsAvailability, hasStarted } = require('./time');

function findAssignment(shift, employeeId) {
  return shift.assignments.find((assignment) => assignment.employeeId === employeeId);
}

async function findClash(employeeId, shiftToTake, shiftToGiveAway, authorization) {
  const busy = await scheduling.getShifts(
    { from: shiftToTake.start, to: shiftToTake.end, employeeId },
    authorization
  );
  return busy.find((shift) => shift.shiftId !== shiftToGiveAway.shiftId);
}

async function checkSwap({ requesterId, requesterShiftId, colleagueId, colleagueShiftId }, authorization) {
  const [requester, colleague, requesterShift, colleagueShift] = await Promise.all([
    staff.getEmployee(requesterId, authorization),
    staff.getEmployee(colleagueId, authorization),
    scheduling.getShift(requesterShiftId, authorization),
    scheduling.getShift(colleagueShiftId, authorization)
  ]);

  if (!requester) throw new HttpError(404, `Employee ${requesterId} not found`);
  if (!colleague) throw new HttpError(404, `Employee ${colleagueId} not found`);
  if (!requesterShift) throw new HttpError(404, `Shift ${requesterShiftId} not found`);
  if (!colleagueShift) throw new HttpError(404, `Shift ${colleagueShiftId} not found`);

  if (!requester.active) throw new HttpError(409, `${requester.name} is not an active employee`);
  if (!colleague.active) throw new HttpError(409, `${colleague.name} is not an active employee`);

  const requesterAssignment = findAssignment(requesterShift, requesterId);
  const colleagueAssignment = findAssignment(colleagueShift, colleagueId);
  if (!requesterAssignment) throw new HttpError(409, `${requester.name} is not assigned to ${requesterShiftId}`);
  if (!colleagueAssignment) throw new HttpError(409, `${colleague.name} is not assigned to ${colleagueShiftId}`);

  if (findAssignment(requesterShift, colleagueId)) throw new HttpError(409, `${colleague.name} already works ${requesterShiftId}`);
  if (findAssignment(colleagueShift, requesterId)) throw new HttpError(409, `${requester.name} already works ${colleagueShiftId}`);

  if (hasStarted(requesterShift)) throw new HttpError(409, `${requesterShiftId} has already started`);
  if (hasStarted(colleagueShift)) throw new HttpError(409, `${colleagueShiftId} has already started`);

  if (!colleague.jobRoles.includes(requesterAssignment.jobRole)) {
    throw new HttpError(409, `${colleague.name} cannot work as ${requesterAssignment.jobRole}`);
  }
  if (!requester.jobRoles.includes(colleagueAssignment.jobRole)) {
    throw new HttpError(409, `${requester.name} cannot work as ${colleagueAssignment.jobRole}`);
  }

  const [requesterSlots, colleagueSlots] = await Promise.all([
    staff.getAvailability(requesterId, authorization),
    staff.getAvailability(colleagueId, authorization)
  ]);
  if (!fitsAvailability(colleagueSlots || [], requesterShift)) {
    throw new HttpError(409, `${colleague.name} is not available during ${requesterShiftId}`);
  }
  if (!fitsAvailability(requesterSlots || [], colleagueShift)) {
    throw new HttpError(409, `${requester.name} is not available during ${colleagueShiftId}`);
  }

  const [colleagueClash, requesterClash] = await Promise.all([
    findClash(colleagueId, requesterShift, colleagueShift, authorization),
    findClash(requesterId, colleagueShift, requesterShift, authorization)
  ]);
  if (colleagueClash) throw new HttpError(409, `${colleague.name} already works ${colleagueClash.shiftId} at that time`);
  if (requesterClash) throw new HttpError(409, `${requester.name} already works ${requesterClash.shiftId} at that time`);

  return { requester, colleague, requesterShift, colleagueShift, requesterAssignment, colleagueAssignment };
}

module.exports = { checkSwap };