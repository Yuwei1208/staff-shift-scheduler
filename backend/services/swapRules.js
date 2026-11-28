const shiftService = require('./shiftService');
const staffService = require('./staffService');
const { overlaps } = require('../utils/time');

// Shifts are saved as a plain date + "HH:MM" in shop time, so "now" has to be
// Cairo time as well. Using the server clock (UTC) would be 2 hours off.
const cairoClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

function cairoNow() {
  const parts = {};
  for (const part of cairoClock.formatToParts(new Date())) {
    parts[part.type] = part.value;
  }
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

// both sides look like "2026-12-14 09:00", so a normal string compare works
function hasStarted(shift) {
  return `${shift.date} ${shift.startTime}` <= cairoNow();
}

function describe(shift) {
  return `${shift.date} ${shift.startTime}-${shift.endTime}`;
}

// the controller turns status + code into the normal error JSON
function swapError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

function notAllowed(message) {
  return swapError(409, 'SWAP_NOT_ALLOWED', message);
}

async function findAssignment(shiftId, userId) {
  const assignments = await shiftService.listAssignmentsForShift(shiftId);
  return assignments.find((assignment) => assignment.userId === userId) || null;
}

// Looks for another shift of this person on the same day that overlaps the one they would take.
// The shift they give away is skipped, it won't be theirs after the swap.
async function findClash(userId, shiftToTake, shiftToGiveAway) {
  const assignments = await shiftService.listAssignmentsForUser(userId);
  for (const assignment of assignments) {
    if (assignment.shiftId === shiftToGiveAway.shiftId || assignment.shiftId === shiftToTake.shiftId) continue;
    const other = await shiftService.getShift(assignment.shiftId);
    if (other && other.status === 'Scheduled' && other.date === shiftToTake.date
      && overlaps(other.startTime, other.endTime, shiftToTake.startTime, shiftToTake.endTime)) {
      return other;
    }
  }
  return null;
}

// A swap is an exchange: the requester gives requesterShift and takes colleagueShift,
// the colleague does the opposite. So every rule is checked for both people.
// Used when the request is made and again when the manager approves.
async function checkSwap({ requesterId, requesterShiftId, colleagueId, colleagueShiftId }) {
  const [requester, colleague, requesterShift, colleagueShift] = await Promise.all([
    staffService.getUser(requesterId),
    staffService.getUser(colleagueId),
    shiftService.getShift(requesterShiftId),
    shiftService.getShift(colleagueShiftId)
  ]);
  if (!requester) throw swapError(404, 'EMPLOYEE_NOT_FOUND', 'The employee who asked no longer exists.');
  if (!colleague) throw swapError(404, 'EMPLOYEE_NOT_FOUND', 'Colleague not found.');
  if (!requesterShift || !colleagueShift) throw swapError(404, 'SHIFT_NOT_FOUND', 'Shift not found.');

  if (requesterShift.status !== 'Scheduled') throw notAllowed(`The shift on ${describe(requesterShift)} has been cancelled.`);
  if (colleagueShift.status !== 'Scheduled') throw notAllowed(`The shift on ${describe(colleagueShift)} has been cancelled.`);

  // each person must really work the shift they offer,
  // and must not already be on the shift they would get
  const [requesterAssignment, colleagueAssignment, colleagueOnRequesterShift, requesterOnColleagueShift] = await Promise.all([
    findAssignment(requesterShiftId, requesterId),
    findAssignment(colleagueShiftId, colleagueId),
    findAssignment(requesterShiftId, colleagueId),
    findAssignment(colleagueShiftId, requesterId)
  ]);
  if (!requesterAssignment) throw notAllowed(`${requester.name} is not assigned to the shift on ${describe(requesterShift)}.`);
  if (!colleagueAssignment) throw notAllowed(`${colleague.name} is not assigned to the shift on ${describe(colleagueShift)}.`);
  if (colleagueOnRequesterShift) throw notAllowed(`${colleague.name} already works the shift on ${describe(requesterShift)}.`);
  if (requesterOnColleagueShift) throw notAllowed(`${requester.name} already works the shift on ${describe(colleagueShift)}.`);

  if (hasStarted(requesterShift)) throw notAllowed(`The shift on ${describe(requesterShift)} has already started.`);
  if (hasStarted(colleagueShift)) throw notAllowed(`The shift on ${describe(colleagueShift)} has already started.`);

  // the job role that matters is the one of the shift you TAKE
  if (!(colleague.jobRoles || []).includes(requesterAssignment.jobRole)) {
    throw notAllowed(`${colleague.name} cannot work as ${requesterAssignment.jobRole}.`);
  }
  if (!(requester.jobRoles || []).includes(colleagueAssignment.jobRole)) {
    throw notAllowed(`${requester.name} cannot work as ${colleagueAssignment.jobRole}.`);
  }

  // same availability check the manager's assignment uses (Staff & Availability service)
  const [colleagueFree, requesterFree] = await Promise.all([
    staffService.isAvailable(colleagueId, requesterShift.date, requesterShift.startTime, requesterShift.endTime),
    staffService.isAvailable(requesterId, colleagueShift.date, colleagueShift.startTime, colleagueShift.endTime)
  ]);
  if (!colleagueFree) throw notAllowed(`${colleague.name} is not available on ${describe(requesterShift)}.`);
  if (!requesterFree) throw notAllowed(`${requester.name} is not available on ${describe(colleagueShift)}.`);

  const [colleagueClash, requesterClash] = await Promise.all([
    findClash(colleagueId, requesterShift, colleagueShift),
    findClash(requesterId, colleagueShift, requesterShift)
  ]);
  if (colleagueClash) throw notAllowed(`${colleague.name} already works ${describe(colleagueClash)}.`);
  if (requesterClash) throw notAllowed(`${requester.name} already works ${describe(requesterClash)}.`);

  return { requester, colleague, requesterShift, colleagueShift, requesterAssignment, colleagueAssignment };
}

module.exports = { checkSwap, hasStarted, swapError };
