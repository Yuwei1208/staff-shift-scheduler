const { HttpError } = require('../errors');
const { scheduling } = require('../clients');

const DAY_MS = 24 * 60 * 60 * 1000;

function weekRange(weekStart) {
  if (typeof weekStart !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    throw new HttpError(400, 'weekStart must be a date like 2026-12-07');
  }
  const firstDay = new Date(`${weekStart}T00:00:00Z`);
  if (Number.isNaN(firstDay.getTime()) || firstDay.toISOString().slice(0, 10) !== weekStart) {
    throw new HttpError(400, 'weekStart is not a real date');
  }
  const dayAfterWeek = new Date(firstDay.getTime() + 7 * DAY_MS).toISOString().slice(0, 10);
  return { from: `${weekStart}T00:00:00+02:00`, to: `${dayAfterWeek}T00:00:00+02:00` };
}

function findGaps(shift) {
  return shift.requirements
    .map((requirement) => {
      const assigned = shift.assignments.filter((a) => a.jobRole === requirement.jobRole).length;
      return {
        jobRole: requirement.jobRole,
        required: requirement.count,
        assigned,
        missing: requirement.count - assigned
      };
    })
    .filter((gap) => gap.missing > 0);
}

async function getCoverage(authorization, weekStart) {
  const { from, to } = weekRange(weekStart);
  const shifts = await scheduling.getShifts({ from, to }, authorization);

  const uncoveredShifts = shifts
    .map((shift) => ({ shiftId: shift.shiftId, start: shift.start, end: shift.end, gaps: findGaps(shift) }))
    .filter((shift) => shift.gaps.length > 0)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  return {
    weekStart,
    from,
    to,
    totalShifts: shifts.length,
    uncoveredCount: uncoveredShifts.length,
    uncoveredShifts
  };
}

module.exports = { getCoverage };