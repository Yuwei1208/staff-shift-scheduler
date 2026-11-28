const { HttpError } = require('../utils/errors');
const shiftService = require('./shiftService');
const staffService = require('./staffService');
const { fitsAvailability, hasStarted } = require('./swapTime');
const { overlaps } = require('../utils/time');

function describe(shift) {
  return `${shift.date} ${shift.startTime}-${shift.endTime}`;
}

function findAssignment(assignments, userId) {
  return assignments.find((assignment) => assignment.userId === userId);
}

// another shift of this person on the same day that overlaps the one they would take.
// the shift they give away is skipped, it won't be theirs after the swap
async function findClash(userId, shiftToTake, shiftToGiveAway) {
  const assignments = await shiftService.listAssignmentsForUser(userId);
  for (const assignment of assignments) {
    if (assignment.shiftId === shiftToGiveAway.shiftId) continue;
    const shift = await shiftService.getShift(assignment.shiftId);
    if (shift && shift.status === 'Scheduled' && shift.date === shiftToTake.date
      && overlaps(shift.startTime, shift.endTime, shiftToTake.startTime, shiftToTake.endTime)) {
      return shift;
    }
  }
  return null;
}

// a swap is an exchange: the requester gives requesterShift and takes colleagueShift,
// the colleague does the opposite, so every rule is checked for both people.
// runs when the request is made and again when the manager approves
async function checkSwap({ requesterId, requesterShiftId, colleagueId, colleagueShiftId }) {
  const [requester, colleague, requesterShift, colleagueShift] = await Promise.all([
    staffService.getUser(requesterId),
    staffService.getUser(colleagueId),
    shiftService.getShift(requesterShiftId),
    shiftService.getShift(colleagueShiftId)
  ]);

  if (!requester) throw new HttpError(404, `Employee ${requesterId} not found`, 'EMPLOYEE_NOT_FOUND');
  if (!colleague) throw new HttpError(404, `Employee ${colleagueId} not found`, 'EMPLOYEE_NOT_FOUND');
  if (!requesterShift) throw new HttpError(404, `Shift ${requesterShiftId} not found`, 'SHIFT_NOT_FOUND');
  if (!colleagueShift) throw new HttpError(404, `Shift ${colleagueShiftId} not found`, 'SHIFT_NOT_FOUND');

  if (requesterShift.status !== 'Scheduled') throw new HttpError(409, `The shift on ${describe(requesterShift)} was cancelled`);
  if (colleagueShift.status !== 'Scheduled') throw new HttpError(409, `The shift on ${describe(colleagueShift)} was cancelled`);

  const [requesterShiftStaff, colleagueShiftStaff] = await Promise.all([
    shiftService.listAssignmentsForShift(requesterShiftId),
    shiftService.listAssignmentsForShift(colleagueShiftId)
  ]);

  const requesterAssignment = findAssignment(requesterShiftStaff, requesterId);
  const colleagueAssignment = findAssignment(colleagueShiftStaff, colleagueId);
  if (!requesterAssignment) throw new HttpError(409, `${requester.name} is not assigned to ${describe(requesterShift)}`);
  if (!colleagueAssignment) throw new HttpError(409, `${colleague.name} is not assigned to ${describe(colleagueShift)}`);

  if (findAssignment(requesterShiftStaff, colleagueId)) throw new HttpError(409, `${colleague.name} already works ${describe(requesterShift)}`);
  if (findAssignment(colleagueShiftStaff, requesterId)) throw new HttpError(409, `${requester.name} already works ${describe(colleagueShift)}`);

  if (hasStarted(requesterShift)) throw new HttpError(409, `${describe(requesterShift)} has already started`);
  if (hasStarted(colleagueShift)) throw new HttpError(409, `${describe(colleagueShift)} has already started`);

  // the job role that matters is the one of the shift you take
  if (!(colleague.jobRoles || []).includes(requesterAssignment.jobRole)) {
    throw new HttpError(409, `${colleague.name} cannot work as ${requesterAssignment.jobRole}`);
  }
  if (!(requester.jobRoles || []).includes(colleagueAssignment.jobRole)) {
    throw new HttpError(409, `${requester.name} cannot work as ${colleagueAssignment.jobRole}`);
  }

  const [requesterAvailability, colleagueAvailability] = await Promise.all([
    staffService.getAvailability(requesterId),
    staffService.getAvailability(colleagueId)
  ]);
  if (!fitsAvailability(colleagueAvailability ? colleagueAvailability.slots : [], requesterShift)) {
    throw new HttpError(409, `${colleague.name} is not available during ${describe(requesterShift)}`);
  }
  if (!fitsAvailability(requesterAvailability ? requesterAvailability.slots : [], colleagueShift)) {
    throw new HttpError(409, `${requester.name} is not available during ${describe(colleagueShift)}`);
  }

  const [colleagueClash, requesterClash] = await Promise.all([
    findClash(colleagueId, requesterShift, colleagueShift),
    findClash(requesterId, colleagueShift, requesterShift)
  ]);
  if (colleagueClash) throw new HttpError(409, `${colleague.name} already works ${describe(colleagueClash)} at that time`);
  if (requesterClash) throw new HttpError(409, `${requester.name} already works ${describe(requesterClash)} at that time`);

  return { requester, colleague, requesterShift, colleagueShift, requesterAssignment, colleagueAssignment };
}

module.exports = { checkSwap };
