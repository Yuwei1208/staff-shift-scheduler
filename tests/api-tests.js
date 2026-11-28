const fs = require('fs');
const path = require('path');

const BASE = process.argv[2] || 'http://localhost:3000';
const TURNSTILE_TEST_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

const env = {};
fs.readFileSync(path.join(__dirname, '..', 'backend', '.env'), 'utf8').split('\n').forEach((line) => {
  const match = line.match(/^([A-Z_]+)=(.*)$/);
  if (match) env[match[1]] = match[2].trim();
});

const results = [];
const run = Date.now().toString(36);
const letters = Array.from({ length: 5 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');

async function call(method, urlPath, { token, body, headers = {}, raw } = {}) {
  const h = { ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const response = await fetch(BASE + urlPath, {
    method,
    headers: h,
    body: raw !== undefined ? raw : (body !== undefined ? JSON.stringify(body) : undefined)
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch (error) { json = text; }
  return { status: response.status, body: json, headers: response.headers };
}

function short(body) {
  if (body && body.error) return `${body.error.code}: ${body.error.message}`;
  const text = (typeof body === 'string' ? body : JSON.stringify(body)).replace(/"token":"[0-9a-f]{20,}"/g, '"token":"<hidden>"');
  return text.length > 90 ? `${text.slice(0, 90)}...` : text;
}

function record(id, service, scenario, expected, res, pass, actualText) {
  results.push({ id, service, scenario, expected, actual: `${res.status}; ${actualText || short(res.body)}`, pass });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${id}  ${scenario}  -> ${res.status}`);
}

async function check(id, service, scenario, expectedStatus, expectedText, request, extraCheck) {
  const res = await request();
  let pass = res.status === expectedStatus;
  if (pass && extraCheck) pass = Boolean(extraCheck(res));
  record(id, service, scenario, `${expectedStatus}; ${expectedText}`, res, pass);
  return res;
}

async function login(email, password) {
  const res = await call('POST', '/api/auth/login', { body: { email, password }, headers: { 'X-Turnstile-Token': TURNSTILE_TEST_TOKEN } });
  return res.body.token;
}

function addDays(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function testMonday(managerToken) {
  const today = new Date().toISOString().slice(0, 10);
  const day = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  for (let weeks = 2; weeks < 200; weeks += 1) {
    const monday = addDays(addDays(today, -day), weeks * 7);
    const schedule = await call('GET', `/api/shifts?weekStart=${monday}`, { token: managerToken });
    if (schedule.body.shifts.length === 0) return monday;
  }
  throw new Error('No free week found');
}

async function main() {
  const S = 'Staff & Availability';
  const H = 'Shift Scheduling';
  const W = 'Shift Swap & Coverage';
  const E = 'Integrated / API Gateway';
  const monday = await testMonday(await login('manager@shiftscheduler.com', env.SEED_MANAGER_PASSWORD));
  const tuesday = addDays(monday, 1);
  console.log(`Testing ${BASE}  (shift week starting ${monday})\n`);

  await check('T01', E, 'GET /api/health on the deployed API', 200, 'runtime lambda', () => call('GET', '/api/health'),
    (r) => r.body.runtime === 'lambda' || BASE.includes('localhost:3000'));

  await check('S01', S, 'Login without Turnstile token', 403, 'BOT_CHECK_FAILED',
    () => call('POST', '/api/auth/login', { body: { email: 'manager@shiftscheduler.com', password: 'x' } }));
  await check('S02', S, 'Login with an empty Turnstile token', 403, 'BOT_CHECK_FAILED',
    () => call('POST', '/api/auth/login', { body: { email: 'manager@shiftscheduler.com', password: 'x' }, headers: { 'X-Turnstile-Token': '' } }));
  await check('S03', S, 'Login with wrong password', 401, 'INVALID_CREDENTIALS',
    () => call('POST', '/api/auth/login', { body: { email: 'manager@shiftscheduler.com', password: 'wrong-password' }, headers: { 'X-Turnstile-Token': TURNSTILE_TEST_TOKEN } }));
  await check('S04', S, 'Login with invalid email format', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/auth/login', { body: { email: 'not-an-email', password: 'x' }, headers: { 'X-Turnstile-Token': TURNSTILE_TEST_TOKEN } }));
  const managerRes = await check('S05', S, 'Manager logs in', 200, 'token + role manager',
    () => call('POST', '/api/auth/login', { body: { email: 'manager@shiftscheduler.com', password: env.SEED_MANAGER_PASSWORD }, headers: { 'X-Turnstile-Token': TURNSTILE_TEST_TOKEN } }),
    (r) => r.body.token && r.body.user.role === 'manager' && !r.body.user.passwordHash);
  const manager = managerRes.body.token;
  const sara = await login('sara@shiftscheduler.com', env.SEED_STAFF_PASSWORD);
  const omar = await login('omar@shiftscheduler.com', env.SEED_STAFF_PASSWORD);
  const laila = await login('laila@shiftscheduler.com', env.SEED_STAFF_PASSWORD);

  await call('PUT', '/api/availability/me', { token: laila, body: { slots: [] } });

  await check('S06', S, 'Request without a token', 401, 'UNAUTHORIZED', () => call('GET', '/api/employees'));
  await check('S07', S, 'Staff user tries manager-only GET /api/employees', 403, 'FORBIDDEN', () => call('GET', '/api/employees', { token: sara }));
  await check('S08', S, 'Create job role with invalid name "C"', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/job-roles', { token: manager, body: { name: 'C', minHeadcount: 1 } }));
  const roleName = `Barista ${letters}`;
  await check('S09', S, 'Create job role (valid)', 201, 'role returned',
    () => call('POST', '/api/job-roles', { token: manager, body: { name: roleName, minHeadcount: 1 } }), (r) => r.body.name === roleName);
  await check('S10', S, 'Create the same job role again', 400, 'VALIDATION_ERROR (duplicate)',
    () => call('POST', '/api/job-roles', { token: manager, body: { name: roleName, minHeadcount: 1 } }));
  await check('S11', S, 'Update minimum headcount of unknown role', 404, 'JOB_ROLE_NOT_FOUND',
    () => call('PATCH', '/api/job-roles/NoSuchRole', { token: manager, body: { minHeadcount: 2 } }));
  await check('S12', S, 'Update minimum headcount with -1', 400, 'VALIDATION_ERROR',
    () => call('PATCH', `/api/job-roles/${encodeURIComponent(roleName)}`, { token: manager, body: { minHeadcount: -1 } }));
  await check('S13', S, 'Create employee without email', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/employees', { token: manager, body: { name: 'No Email', password: 'Password1', role: 'staff', jobRoles: [] } }));
  await check('S14', S, 'Create employee with unknown job role', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/employees', { token: manager, body: { name: 'Bad Role', email: `bad${run}@test.com`, password: 'Password1', role: 'staff', jobRoles: ['Pilot'] } }));
  const newEmail = `nour${run}@shiftscheduler.com`;
  const created = await check('S15', S, 'Create employee (valid)', 201, 'employee returned without password',
    () => call('POST', '/api/employees', { token: manager, body: { name: 'Nour Test', email: newEmail, password: 'Password1', role: 'staff', jobRoles: [roleName] } }),
    (r) => r.body.userId && !r.body.passwordHash);
  await check('S16', S, 'Create employee with an email that exists', 400, 'VALIDATION_ERROR (duplicate email)',
    () => call('POST', '/api/employees', { token: manager, body: { name: 'Nour Again', email: newEmail, password: 'Password1', role: 'staff', jobRoles: [] } }));
  await check('S17', S, 'Search employees by job role', 200, 'only the new employee', () => call('GET', `/api/employees?jobRole=${encodeURIComponent(roleName)}`, { token: manager }),
    (r) => r.body.length === 1 && r.body[0].email === newEmail);
  await check('S18', S, 'Edit employee that does not exist', 404, 'EMPLOYEE_NOT_FOUND',
    () => call('PUT', '/api/employees/does-not-exist', { token: manager, body: { name: 'Ghost', role: 'staff', jobRoles: [] } }));
  await check('S19', S, 'Edit employee (valid, add Cashier)', 200, 'jobRoles updated',
    () => call('PUT', `/api/employees/${created.body.userId}`, { token: manager, body: { name: 'Nour Test', role: 'staff', jobRoles: [roleName, 'Cashier'] } }),
    (r) => r.body.jobRoles.includes('Cashier'));
  const nour = await login(newEmail, 'Password1');
  await check('S20', S, 'Save availability with overlapping slots', 400, 'VALIDATION_ERROR',
    () => call('PUT', '/api/availability/me', { token: nour, body: { slots: [{ day: 'Mon', start: '09:00', end: '13:00' }, { day: 'Mon', start: '12:00', end: '15:00' }] } }));
  await check('S21', S, 'Save availability with invalid time 25:00', 400, 'VALIDATION_ERROR',
    () => call('PUT', '/api/availability/me', { token: nour, body: { slots: [{ day: 'Mon', start: '09:00', end: '25:00' }] } }));
  await check('S22', S, 'Save availability (valid)', 200, 'slots saved',
    () => call('PUT', '/api/availability/me', { token: nour, body: { slots: [{ day: 'Mon', start: '08:00', end: '18:00' }, { day: 'Tue', start: '08:00', end: '18:00' }] } }),
    (r) => r.body.slots.length === 2);
  await check('S23', S, 'Coverage analysis with from > to', 400, 'VALIDATION_ERROR',
    () => call('GET', '/api/availability/coverage?from=10&to=5', { token: manager }));
  await check('S24', S, 'Coverage analysis 08-22', 200, 'gaps found + Laila listed without availability',
    () => call('GET', '/api/availability/coverage?from=8&to=22', { token: manager }),
    (r) => r.body.gaps.length > 0 && r.body.missingAvailability.some((p) => p.name === 'Laila Hassan'));
  await check('S25', S, 'Delete a job role that employees still use', 400, 'ROLE_IN_USE',
    () => call('DELETE', `/api/job-roles/${encodeURIComponent(roleName)}`, { token: manager }));

  const users = (await call('GET', '/api/employees', { token: manager })).body;
  const id = (email) => users.find((u) => u.email === email).userId;

  await check('H01', H, 'Create shift in the past', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/shifts', { token: manager, body: { date: '2020-01-06', startTime: '09:00', endTime: '17:00', requirements: [{ role: 'Cashier', count: 1 }] } }));
  await check('H02', H, 'Create shift that ends before it starts', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/shifts', { token: manager, body: { date: monday, startTime: '17:00', endTime: '09:00', requirements: [{ role: 'Cashier', count: 1 }] } }));
  await check('H03', H, 'Create shift needing an unknown job role', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/shifts', { token: manager, body: { date: monday, startTime: '09:00', endTime: '17:00', requirements: [{ role: 'Pilot', count: 1 }] } }));
  await check('H04', H, 'Create shift without Content-Type JSON', 415, 'UNSUPPORTED_MEDIA_TYPE',
    () => call('POST', '/api/shifts', { token: manager, raw: 'date=2030-01-01', headers: { 'Content-Type': 'text/plain' } }));
  const shiftRes = await check('H05', H, 'Create shift Mon 09:00-17:00 (2 Cashier, 1 Supervisor)', 201, 'status Scheduled',
    () => call('POST', '/api/shifts', { token: manager, body: { date: monday, startTime: '09:00', endTime: '17:00', requirements: [{ role: 'Cashier', count: 2 }, { role: 'Supervisor', count: 1 }] } }),
    (r) => r.body.status === 'Scheduled');
  const shiftId = shiftRes.body.shiftId;
  await check('H06', H, 'Staff user tries to create a shift', 403, 'FORBIDDEN',
    () => call('POST', '/api/shifts', { token: sara, body: { date: monday, startTime: '09:00', endTime: '17:00', requirements: [{ role: 'Cashier', count: 1 }] } }));
  const omarAssign = await check('H07', H, 'Assign Omar as Cashier (available, has role)', 201, 'assignment created',
    () => call('POST', `/api/shifts/${shiftId}/assignments`, { token: manager, body: { userId: id('omar@shiftscheduler.com'), jobRole: 'Cashier' } }));
  await check('H08', H, 'Assign Laila (no availability submitted)', 400, 'ASSIGNMENT_NOT_ALLOWED (not available)',
    () => call('POST', `/api/shifts/${shiftId}/assignments`, { token: manager, body: { userId: id('laila@shiftscheduler.com'), jobRole: 'Cashier' } }),
    (r) => r.body.error.message.includes('not available'));
  await check('H09', H, 'Assign Omar again to the same shift', 400, 'ASSIGNMENT_NOT_ALLOWED (already assigned)',
    () => call('POST', `/api/shifts/${shiftId}/assignments`, { token: manager, body: { userId: id('omar@shiftscheduler.com'), jobRole: 'Cashier' } }));
  await check('H10', H, 'Assign Nour as Supervisor (does not have the role)', 400, 'ASSIGNMENT_NOT_ALLOWED (missing job role)',
    () => call('POST', `/api/shifts/${shiftId}/assignments`, { token: manager, body: { userId: created.body.userId, jobRole: 'Supervisor' } }));
  await check('H11', H, 'Assign an employee that does not exist', 404, 'EMPLOYEE_NOT_FOUND',
    () => call('POST', `/api/shifts/${shiftId}/assignments`, { token: manager, body: { userId: 'nobody', jobRole: 'Cashier' } }));
  await check('H12', H, 'Assign to a shift that does not exist', 404, 'SHIFT_NOT_FOUND',
    () => call('POST', '/api/shifts/no-such-shift/assignments', { token: manager, body: { userId: id('omar@shiftscheduler.com'), jobRole: 'Cashier' } }));
  const overlap = await call('POST', '/api/shifts', { token: manager, body: { date: monday, startTime: '12:00', endTime: '16:00', requirements: [{ role: 'Cashier', count: 1 }] } });
  await check('H13', H, 'Assign Omar to an overlapping shift (Mon 12:00-16:00)', 400, 'ASSIGNMENT_NOT_ALLOWED (overlap blocked)',
    () => call('POST', `/api/shifts/${overlap.body.shiftId}/assignments`, { token: manager, body: { userId: id('omar@shiftscheduler.com'), jobRole: 'Cashier' } }),
    (r) => r.body.error.message.includes('already works'));
  await check('H14', H, 'Change the time of a shift that has staff', 400, 'SHIFT_HAS_STAFF',
    () => call('PUT', `/api/shifts/${shiftId}`, { token: manager, body: { date: monday, startTime: '10:00', endTime: '17:00', requirements: [{ role: 'Cashier', count: 2 }, { role: 'Supervisor', count: 1 }] } }));
  await check('H15', H, 'Edit requirements of a shift (add 1 Stock)', 200, 'requirements updated',
    () => call('PUT', `/api/shifts/${shiftId}`, { token: manager, body: { date: monday, startTime: '09:00', endTime: '17:00', requirements: [{ role: 'Cashier', count: 2 }, { role: 'Supervisor', count: 1 }, { role: 'Stock', count: 1 }] } }),
    (r) => r.body.requirements.length === 3);
  await check('H16', H, 'Cancel a shift that does not exist', 404, 'SHIFT_NOT_FOUND', () => call('PATCH', '/api/shifts/no-such-shift/cancel', { token: manager }));
  await check('H17', H, 'Cancel the overlapping shift', 200, 'status Cancelled',
    () => call('PATCH', `/api/shifts/${overlap.body.shiftId}/cancel`, { token: manager }), (r) => r.body.status === 'Cancelled');
  await check('H18', H, 'Weekly schedule (manager)', 200, 'shift shows Cashier 1 of 2 assigned',
    () => call('GET', `/api/shifts?weekStart=${tuesday}`, { token: manager }),
    (r) => r.body.weekStart === monday && r.body.shifts.find((s) => s.shiftId === shiftId).roles.find((x) => x.role === 'Cashier').assigned === 1);
  await check('H19', H, 'Weekly schedule with invalid date', 400, 'VALIDATION_ERROR', () => call('GET', '/api/shifts?weekStart=2026-13-45', { token: manager }));
  await check('H20', H, 'Omar views his own shifts', 200, 'contains the Monday shift',
    () => call('GET', `/api/shifts/mine?weekStart=${monday}`, { token: omar }), (r) => r.body.shifts.some((s) => s.shiftId === shiftId));
  await check('H21', H, 'Staff user tries to view the full schedule', 403, 'FORBIDDEN', () => call('GET', `/api/shifts?weekStart=${monday}`, { token: omar }));
  await check('H22', S, 'Delete Omar while he has an upcoming shift (cross-service rule)', 400, 'EMPLOYEE_HAS_SHIFTS',
    () => call('DELETE', `/api/employees/${id('omar@shiftscheduler.com')}`, { token: manager }));

  await check('W01', W, 'Flag uncovered shifts for the test week', 200, 'Monday shift short: Cashier, Supervisor, Stock',
    () => call('GET', `/api/coverage/uncovered?weekStart=${monday}`, { token: manager }),
    (r) => r.body.uncoveredShifts.some((s) => s.shiftId === shiftId && s.gaps.length === 3));

  // Sara needs her own shift (Tuesday) so Omar has something to take in exchange
  const saraShift = await call('POST', '/api/shifts', { token: manager, body: { date: tuesday, startTime: '09:00', endTime: '17:00', requirements: [{ role: 'Cashier', count: 1 }] } });
  const saraShiftId = saraShift.body.shiftId;
  await call('POST', `/api/shifts/${saraShiftId}/assignments`, { token: manager, body: { userId: id('sara@shiftscheduler.com'), jobRole: 'Cashier' } });
  const omarOffer = { requesterShiftId: shiftId, colleagueId: id('sara@shiftscheduler.com'), colleagueShiftId: saraShiftId };

  await check('W02', W, 'Request swap without colleagueShiftId', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/swaps', { token: omar, body: { requesterShiftId: shiftId, colleagueId: id('sara@shiftscheduler.com') } }));
  await check('W03', W, 'Sara offers Omar\'s Monday shift as if it were hers', 409, 'SWAP_NOT_ALLOWED (not assigned)',
    () => call('POST', '/api/swaps', { token: sara, body: { requesterShiftId: shiftId, colleagueId: id('omar@shiftscheduler.com'), colleagueShiftId: saraShiftId } }),
    (r) => r.body.error.message.includes('is not assigned'));
  await check('W04', W, 'Request a swap with yourself', 400, 'VALIDATION_ERROR',
    () => call('POST', '/api/swaps', { token: omar, body: { requesterShiftId: shiftId, colleagueId: id('omar@shiftscheduler.com'), colleagueShiftId: saraShiftId } }));
  await check('W05', W, 'Request a swap for a shift that does not exist', 404, 'SHIFT_NOT_FOUND',
    () => call('POST', '/api/swaps', { token: omar, body: { ...omarOffer, colleagueShiftId: 'no-such-shift' } }));
  await check('W06', W, 'Omar loads Sara\'s shifts for the swap form', 200, 'Sara\'s Tuesday shift listed',
    () => call('GET', `/api/swaps/options?colleagueId=${id('sara@shiftscheduler.com')}&weekStart=${monday}`, { token: omar }),
    (r) => r.body.shifts.some((s) => s.shiftId === saraShiftId));
  const swap = await check('W07', W, 'Omar offers his Monday shift for Sara\'s Tuesday shift', 201, 'status PENDING',
    () => call('POST', '/api/swaps', { token: omar, body: { ...omarOffer, reason: 'Doctor appointment' } }),
    (r) => r.body.status === 'PENDING');
  const swapId = swap.body.swapId;
  await check('W08', W, 'Second request using Omar\'s Monday shift while the first is open', 409, 'SWAP_ALREADY_OPEN',
    () => call('POST', '/api/swaps', { token: omar, body: omarOffer }));
  await check('W09', W, 'Manager approves before Sara has accepted', 409, 'INVALID_STATUS',
    () => call('PATCH', `/api/swaps/${swapId}/decision`, { token: manager, body: { decision: 'APPROVE' } }));
  await check('W10', W, 'Laila answers a request that was not sent to her', 403, 'FORBIDDEN',
    () => call('PATCH', `/api/swaps/${swapId}/respond`, { token: laila, body: { decision: 'ACCEPT' } }));
  await check('W11', W, 'Sara answers with an invalid decision "MAYBE"', 400, 'VALIDATION_ERROR',
    () => call('PATCH', `/api/swaps/${swapId}/respond`, { token: sara, body: { decision: 'MAYBE' } }));
  await check('W12', W, 'Sara accepts the request', 200, 'status ACCEPTED',
    () => call('PATCH', `/api/swaps/${swapId}/respond`, { token: sara, body: { decision: 'ACCEPT' } }), (r) => r.body.status === 'ACCEPTED');
  await check('W13', W, 'Staff user tries to approve as manager', 403, 'FORBIDDEN',
    () => call('PATCH', `/api/swaps/${swapId}/decision`, { token: sara, body: { decision: 'APPROVE' } }));
  await check('W14', W, 'Manager lists accepted requests', 200, 'contains the swap',
    () => call('GET', '/api/swaps?status=ACCEPTED', { token: manager }), (r) => r.body.some((s) => s.swapId === swapId));
  await check('W15', W, 'Manager approves the swap', 200, 'rules checked again, status APPROVED',
    () => call('PATCH', `/api/swaps/${swapId}/decision`, { token: manager, body: { decision: 'APPROVE' } }),
    (r) => r.body.status === 'APPROVED');
  await check('W16', E, 'Schedule updated: Sara now has the Monday shift', 200, 'Monday shift in Sara\'s list',
    () => call('GET', `/api/shifts/mine?weekStart=${monday}`, { token: sara }),
    (r) => r.body.shifts.some((s) => s.shiftId === shiftId) && !r.body.shifts.some((s) => s.shiftId === saraShiftId));
  await check('W17', E, 'Schedule updated: Omar now has Sara\'s Tuesday shift', 200, 'Tuesday shift in Omar\'s list, Monday gone',
    () => call('GET', `/api/shifts/mine?weekStart=${monday}`, { token: omar }),
    (r) => r.body.shifts.some((s) => s.shiftId === saraShiftId) && !r.body.shifts.some((s) => s.shiftId === shiftId));
  await check('W18', W, 'Approve the same request a second time', 409, 'INVALID_STATUS',
    () => call('PATCH', `/api/swaps/${swapId}/decision`, { token: manager, body: { decision: 'APPROVE' } }));
  await check('W19', W, 'Respond to a swap that does not exist', 404, 'SWAP_NOT_FOUND',
    () => call('PATCH', '/api/swaps/no-such-swap/respond', { token: sara, body: { decision: 'ACCEPT' } }));
  await check('W20', W, 'List swaps with an invalid status filter', 400, 'VALIDATION_ERROR', () => call('GET', '/api/swaps?status=Deleted', { token: manager }));

  const saraOffer = { requesterShiftId: shiftId, colleagueId: id('omar@shiftscheduler.com'), colleagueShiftId: saraShiftId };
  const swap2 = await call('POST', '/api/swaps', { token: sara, body: saraOffer });
  await check('W21', W, 'Requester withdraws a new pending request', 200, 'status WITHDRAWN',
    () => call('PATCH', `/api/swaps/${swap2.body.swapId}/cancel`, { token: sara }), (r) => r.body.status === 'WITHDRAWN');
  const swap3 = await call('POST', '/api/swaps', { token: sara, body: saraOffer });
  await check('W22', W, 'Colleague declines a request', 200, 'status DECLINED',
    () => call('PATCH', `/api/swaps/${swap3.body.swapId}/respond`, { token: omar, body: { decision: 'DECLINE' } }), (r) => r.body.status === 'DECLINED');
  await check('W23', W, 'Uncovered shifts after the swap', 200, 'same missing positions as W01 (an exchange keeps the staff per role)',
    () => call('GET', `/api/coverage/uncovered?weekStart=${monday}`, { token: manager }),
    (r) => { const s = r.body.uncoveredShifts.find((x) => x.shiftId === shiftId); return s && s.gaps.length === 3 && s.gaps.find((g) => g.jobRole === 'Cashier').missing === 1; });

  const nourAssign = await call('POST', `/api/shifts/${shiftId}/assignments`, { token: manager, body: { userId: created.body.userId, jobRole: 'Cashier' } });

  await check('G01', E, 'Unknown method/route DELETE /api/shifts', 404, 'stopped by API Gateway or ROUTE_NOT_FOUND',
    () => call('DELETE', '/api/shifts', { token: manager }));
  await check('G02', E, 'Malformed JSON body (trailing comma)', 400, 'VALIDATION_ERROR: body is not valid JSON',
    () => call('POST', '/api/shifts', { token: manager, raw: '{"date":"2030-01-01",}', headers: { 'Content-Type': 'application/json' } }));
  const goodOrigin = 'http://localhost:4566';
  await check('G03', E, 'CORS preflight from our website origin', 204, `Access-Control-Allow-Origin: ${goodOrigin}`,
    () => call('OPTIONS', '/api/shifts', { headers: { Origin: goodOrigin, 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } }),
    (r) => r.headers.get('access-control-allow-origin') === goodOrigin);
  const evil = await call('OPTIONS', '/api/shifts', { headers: { Origin: 'http://evil.example', 'Access-Control-Request-Method': 'POST' } });
  record('G04', E, 'CORS preflight from another origin (evil.example)', 'no Access-Control-Allow-Origin header', evil,
    !evil.headers.get('access-control-allow-origin'), `Access-Control-Allow-Origin: ${evil.headers.get('access-control-allow-origin') || '(none)'}`);

  await check('H23', H, 'Unassign an assignment that is not on this shift', 404, 'ASSIGNMENT_NOT_FOUND',
    () => call('DELETE', `/api/shifts/${shiftId}/assignments/no-such-assignment`, { token: manager }));
  await check('H24', H, 'Unassign Nour from the shift', 200, 'employee removed from the shift',
    () => call('DELETE', `/api/shifts/${shiftId}/assignments/${nourAssign.body.assignmentId}`, { token: manager }));
  await check('S26', S, 'Manager tries to delete their own account', 400, 'VALIDATION_ERROR',
    () => call('DELETE', `/api/employees/${managerRes.body.user.userId}`, { token: manager }));
  await check('S27', S, 'Delete employee Nour (no upcoming shifts now)', 200, 'employee removed',
    () => call('DELETE', `/api/employees/${created.body.userId}`, { token: manager }));
  await check('S28', S, 'Delete job role that nobody uses any more', 200, 'job role deleted',
    () => call('DELETE', `/api/job-roles/${encodeURIComponent(roleName)}`, { token: manager }));
  await check('S29', S, 'Deleted employee cannot use the old token', 401, 'UNAUTHORIZED',
    () => call('GET', '/api/auth/me', { token: nour }));

  await check('G05', S, 'Logout, then use the old token', 401, 'UNAUTHORIZED', async () => {
    await call('POST', '/api/auth/logout', { token: laila });
    return call('GET', '/api/auth/me', { token: laila });
  });

  const passed = results.filter((r) => r.pass).length;
  console.log(`\nResult: ${passed} passed, ${results.length - passed} failed`);

  const lines = [
    '# API Test Results',
    '',
    `Target: \`${BASE}\`  `,
    `Run at: ${new Date().toISOString()}  `,
    `Result: **${passed} passed, ${results.length - passed} failed**`,
    '',
    '| Test ID | Service | Scenario | Expected | Actual | Pass/Fail |',
    '|---|---|---|---|---|---|',
    ...results.map((r) => `| ${r.id} | ${r.service} | ${r.scenario} | ${r.expected} | ${String(r.actual).replace(/\|/g, '/')} | ${r.pass ? 'Pass' : 'Fail'} |`)
  ];
  fs.writeFileSync(path.join(__dirname, '..', 'docs', 'test-results.md'), `${lines.join('\n')}\n`);
  console.log('Saved docs/test-results.md');
  if (passed !== results.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error('Test run stopped:', error);
  process.exit(1);
});
