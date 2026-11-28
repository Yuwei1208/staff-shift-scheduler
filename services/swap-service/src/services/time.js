const cairoFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

function toCairoTime(isoString) {
  const parts = {};
  for (const part of cairoFormat.formatToParts(new Date(isoString))) {
    parts[part.type] = part.value;
  }
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    day: parts.weekday.toUpperCase(),
    time: `${parts.hour}:${parts.minute}`
  };
}

function fitsAvailability(slots, shift) {
  const start = toCairoTime(shift.start);
  const end = toCairoTime(shift.end);
  if (start.date !== end.date) {
    return false;
  }
  return slots.some((slot) => slot.dayOfWeek === start.day && slot.start <= start.time && end.time <= slot.end);
}

function hasStarted(shift) {
  return new Date(shift.start) <= new Date();
}

module.exports = { toCairoTime, fitsAvailability, hasStarted };