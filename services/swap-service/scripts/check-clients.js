const jwt = require('jsonwebtoken');
const config = require('../src/config');
const { staff, scheduling } = require('../src/clients');

const token = jwt.sign(
  { employeeId: 'emp_009', role: 'manager', name: 'Omar Khaled' },
  config.jwtSecret,
  { algorithm: 'HS256', expiresIn: '1h' }
);
const authorization = `Bearer ${token}`;

async function check() {
  console.log(config.useMocks ? 'Using mock data' : 'Using the real Staff and Scheduling services');

  const employee = await staff.getEmployee('emp_002', authorization);
  console.log('Employee emp_002:', employee.name, employee.jobRoles);

  const slots = await staff.getAvailability('emp_002', authorization);
  console.log('Availability of emp_002:', slots.length, 'slots');

  const shift = await scheduling.getShift('shift_101', authorization);
  console.log('Shift shift_101 starts at', shift.start);

  const missing = await scheduling.getShift('shift_999', authorization);
  console.log('Shift shift_999:', missing);

  const week = await scheduling.getShifts(
    { from: '2026-12-07T00:00:00+02:00', to: '2026-12-14T00:00:00+02:00', employeeId: 'emp_002' },
    authorization
  );
  console.log('Shifts of emp_002 that week:', week.map((s) => s.shiftId));

  const result = await scheduling.swapAssignments(
    { shiftId: 'shift_101', employeeId: 'emp_001' },
    { shiftId: 'shift_202', employeeId: 'emp_002' },
    authorization
  );
  console.log('After swap, shift_101:', result.first.assignments.map((a) => a.employeeId));
  console.log('After swap, shift_202:', result.second.assignments.map((a) => a.employeeId));
}

check().catch((error) => {
  console.error(`Failed: ${error.status || ''} ${error.message}`);
  process.exit(1);
});