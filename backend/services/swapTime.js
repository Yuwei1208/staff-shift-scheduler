const { dayName } = require('../utils/time');

// shifts are saved as a date + "HH:MM" in shop time, but the server clock is UTC,
// so "now" has to be turned into Cairo time first
const cairoFormat = new Intl.DateTimeFormat('en-GB', {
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
  for (const part of cairoFormat.formatToParts(new Date())) {
    parts[part.type] = part.value;
  }
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

// both look like "2026-12-14 09:00" so comparing the strings is enough
function hasStarted(shift) {
  return `${shift.date} ${shift.startTime}` <= cairoNow();
}

// the whole shift has to fit inside one slot on that weekday
function fitsAvailability(slots, shift) {
  const day = dayName(shift.date);
  return slots.some((slot) => slot.day === day && slot.start <= shift.startTime && shift.endTime <= slot.end);
}

module.exports = { cairoNow, hasStarted, fitsAvailability };
