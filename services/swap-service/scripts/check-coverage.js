const config = require('../src/config');
const { getCoverage } = require('../src/services/coverageService');

const authorization = 'Bearer test';

async function show(title, weekStart) {
  try {
    const result = await getCoverage(authorization, weekStart);
    console.log(`${title}: ${result.totalShifts} shift(s), ${result.uncoveredCount} short of staff`);
    for (const holiday of result.holidays) {
      console.log(`  Public holiday on ${holiday.date}: ${holiday.name}`);
    }
    for (const shift of result.uncoveredShifts) {
      const gaps = shift.gaps.map((gap) => `${gap.jobRole} ${gap.assigned}/${gap.required}`).join(', ');
      const holiday = shift.holiday ? ` (${shift.holiday})` : '';
      console.log(`  ${shift.shiftId} at ${shift.start}: ${gaps}${holiday}`);
    }
  } catch (error) {
    console.log(`${title}: ${error.status || 'ERROR'} ${error.message}`);
  }
}

async function run() {
  if (!config.useMocks) {
    console.log('Set USE_MOCKS=true in .env before running this check');
    return;
  }
  await show('Week of 2026-12-07', '2026-12-07');
  await show('Week of 2026-11-02', '2026-11-02');
  await show('Week with a public holiday', '2027-01-04');
  await show('Week with no shifts', '2027-02-01');
  await show('Wrong format', '07/12/2026');
  await show('Not a real date', '2026-02-30');
  await show('Missing weekStart', undefined);
}

run();