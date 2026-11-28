const shiftService = require('./shiftService');

// Uses the same weekly schedule as the Weekly Schedule page, so the numbers always match it.
// A shift counts as uncovered when at least one job role has fewer people than it needs.
async function findUncoveredShifts(weekStart) {
  const schedule = await shiftService.getWeekSchedule(weekStart);
  const active = schedule.shifts.filter((shift) => shift.status === 'Scheduled');

  const shifts = active
    .map((shift) => ({
      shiftId: shift.shiftId,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      gaps: shift.roles
        .filter((role) => role.missing > 0)
        .map((role) => ({ jobRole: role.role, required: role.required, assigned: role.assigned, missing: role.missing }))
    }))
    .filter((shift) => shift.gaps.length > 0);

  return {
    weekStart: schedule.weekStart,
    weekEnd: schedule.weekEnd,
    totalShifts: active.length,
    uncoveredCount: shifts.length,
    missingPositions: shifts.reduce((sum, shift) => sum + shift.gaps.reduce((s, gap) => s + gap.missing, 0), 0),
    shifts
  };
}

module.exports = { findUncoveredShifts };
