const { HttpError } = require('../errors');
const { scheduling } = require('../clients');
const { getHolidays } = require('../clients/holidays');
const { toCairoTime } = require('./time');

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
  return { from: `${weekStart}T00:00:00+02:00`, to: `${dayAfterWeek}T00:00:00+02:00`, dayAfterWeek };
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

async function holidaysBetween(firstDate, dayAfterLast) {
  const years = [...new Set([firstDate.slice(0, 4), dayAfterLast.slice(0, 4)])];
  try {
    const lists = await Promise.all(years.map((year) => getHolidays(year)));
    const holidays = lists.flat().filter((holiday) => holiday.date >= firstDate && holiday.date < dayAfterLast);
    return { available: true, holidays };
  } catch (error) {
    console.error(`Holiday API failed: ${error.message}`);
    return { available: false, holidays: [] };
  }
}

async function getCoverage(authorization, weekStart) {
  const { from, to, dayAfterWeek } = weekRange(weekStart);
  const [shifts, holidayInfo] = await Promise.all([
    scheduling.getShifts({ from, to }, authorization),
    holidaysBetween(weekStart, dayAfterWeek)
  ]);
  const holidayNames = new Map(holidayInfo.holidays.map((holiday) => [holiday.date, holiday.name]));

  const uncoveredShifts = shifts
    .map((shift) => ({
      shiftId: shift.shiftId,
      start: shift.start,
      end: shift.end,
      holiday: holidayNames.get(toCairoTime(shift.start).date) || null,
      gaps: findGaps(shift)
    }))
    .filter((shift) => shift.gaps.length > 0)
    .sort((a, b) => new Date(a.start) - new Date(b.start));

  return {
    weekStart,
    from,
    to,
    holidaysAvailable: holidayInfo.available,
    holidays: holidayInfo.holidays,
    totalShifts: shifts.length,
    uncoveredCount: uncoveredShifts.length,
    uncoveredShifts
  };
}

module.exports = { getCoverage };