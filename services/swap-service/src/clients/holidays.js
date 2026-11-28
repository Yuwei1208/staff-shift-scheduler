const config = require('../config');

const holidaysByYear = new Map();

async function getHolidays(year) {
  if (holidaysByYear.has(year)) {
    return holidaysByYear.get(year);
  }
  const url = `${config.holidayApiUrl}/PublicHolidays/${year}/${config.holidayCountry}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(3000) });
  if (!response.ok) {
    throw new Error(`Holiday API answered ${response.status}`);
  }
  const holidays = (await response.json()).map((holiday) => ({ date: holiday.date, name: holiday.name }));
  holidaysByYear.set(year, holidays);
  return holidays;
}

module.exports = { getHolidays };