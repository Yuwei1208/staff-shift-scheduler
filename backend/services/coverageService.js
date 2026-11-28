const { HttpError } = require('../utils/errors');
const shiftService = require('./shiftService');
const { mondayOf, addDays } = require('../utils/time');

// the rest of the app works in Monday-Sunday weeks, so any date is moved back to its Monday
function weekRange(weekStart) {
  if (typeof weekStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    throw new HttpError(400, 'weekStart must be a date like 2026-12-07');
  }
  const day = new Date(`${weekStart}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== weekStart) {
    throw new HttpError(400, 'weekStart is not a real date');
  }
  const monday = mondayOf(weekStart);
  return { from: monday, to: addDays(monday, 6) };
}

// a gap = a job role that has fewer people assigned than the shift needs
function findGaps(shift, assignments) {
  return shift.requirements
    .map((requirement) => {
      const assigned = assignments.filter((a) => a.jobRole === requirement.role).length;
      return {
        jobRole: requirement.role,
        required: requirement.count,
        assigned,
        missing: requirement.count - assigned
      };
    })
    .filter((gap) => gap.missing > 0);
}

async function getCoverage(weekStart) {
  const { from, to } = weekRange(weekStart);
  const [allShifts, assignments] = await Promise.all([
    shiftService.listShiftsBetween(from, to),
    shiftService.listAssignments()
  ]);
  // cancelled shifts don't need anyone
  const shifts = allShifts.filter((shift) => shift.status === 'Scheduled');

  const uncoveredShifts = shifts
    .map((shift) => ({
      shiftId: shift.shiftId,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      gaps: findGaps(shift, assignments.filter((a) => a.shiftId === shift.shiftId))
    }))
    .filter((shift) => shift.gaps.length > 0);

  return {
    weekStart: from,
    weekEnd: to,
    totalShifts: shifts.length,
    uncoveredCount: uncoveredShifts.length,
    uncoveredShifts
  };
}

module.exports = { getCoverage };
