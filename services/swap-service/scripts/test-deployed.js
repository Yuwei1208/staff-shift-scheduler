const fs = require('node:fs');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { APIGatewayClient, GetRestApisCommand } = require('@aws-sdk/client-api-gateway');
const { DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');

const API_NAME = 'swap-service-api';
const STAGE = 'prod';
const RESULTS_FILE = path.join(__dirname, '..', 'test-results.md');

function tokenFor(employeeId, role, name) {
  return jwt.sign({ employeeId, role, name }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '1h' });
}

const ali = tokenFor('emp_001', 'employee', 'Ali Hassan');
const sara = tokenFor('emp_002', 'employee', 'Sara Ahmed');
const mona = tokenFor('emp_003', 'employee', 'Mona Adel');
const omar = tokenFor('emp_009', 'manager', 'Omar Khaled');

const swapRequest = { requesterShiftId: 'shift_101', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' };
const swapBack = { requesterShiftId: 'shift_202', colleagueId: 'emp_002', colleagueShiftId: 'shift_101' };

const results = [];
const createdIds = [];
let baseUrl;

async function findApiUrl() {
  const apiGateway = new APIGatewayClient({ region: config.awsRegion, endpoint: config.dynamoEndpoint });
  const { items = [] } = await apiGateway.send(new GetRestApisCommand({}));
  const api = items.find((item) => item.name === API_NAME);
  if (!api) {
    throw new Error(`${API_NAME} not found. Run npm run deploy first.`);
  }
  return `${config.dynamoEndpoint}/restapis/${api.id}/${STAGE}/_user_request_`;
}

async function call(method, urlPath, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (data.swapId && method === 'POST') {
    createdIds.push(data.swapId);
  }
  return { status: response.status, data };
}

function summary(data) {
  if (data.message) return data.message;
  if (data.swaps) return `${data.swaps.length} request(s)`;
  if (data.uncoveredShifts) {
    const holidays = data.holidays.map((holiday) => `${holiday.date} ${holiday.name}`).join(', ');
    return `${data.uncoveredCount} shift(s) short of staff${holidays ? `, holiday: ${holidays}` : ''}`;
  }
    if (data.withdrawn) return 'withdrawn';
    return data.status || '';
}

async function test(id, scenario, expectedStatus, request) {
  const { status, data } = await request();
  const passed = status === expectedStatus;
  const actual = `${status} ${summary(data)}`;
  results.push({ id, scenario, expected: expectedStatus, actual, passed });
  console.log(`${passed ? 'PASS' : 'FAIL'} ${id} ${scenario}: ${actual}`);
  return data;
}

async function runTests() {
  await test('TS-01', 'List requests without a token', 401, () => call('GET', '/swaps'));
  await test('TS-02', 'List requests with a fake token', 401, () => call('GET', '/swaps', 'abc.def.ghi'));
  await test('TS-03', 'Manager tries to ask for a swap', 403, () => call('POST', '/swaps', omar, swapRequest));
  await test('TS-04', 'Ask for a swap without colleagueShiftId', 400, () => call('POST', '/swaps', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_002' }));
  await test('TS-05', 'Ask to swap with yourself', 400, () => call('POST', '/swaps', ali, { ...swapRequest, colleagueId: 'emp_001' }));
  await test('TS-06', 'Filter the list by an unknown status', 400, () => call('GET', '/swaps?status=DONE', omar));
  await test('TS-07', 'Ask for a swap with a shift that does not exist', 404, () => call('POST', '/swaps', ali, { ...swapRequest, requesterShiftId: 'shift_999' }));
  await test('TS-08', 'Open a swap request that does not exist', 404, () => call('GET', '/swaps/swap_unknown', omar));
  await test('TS-09', 'Offer a shift you are not assigned to', 409, () => call('POST', '/swaps', ali, { ...swapRequest, requesterShiftId: 'shift_102' }));
  await test('TS-10', 'Ask an inactive colleague', 409, () => call('POST', '/swaps', ali, { ...swapRequest, colleagueId: 'emp_005', colleagueShiftId: 'shift_302' }));
  await test('TS-11', 'Offer a shift that has already started', 409, () => call('POST', '/swaps', ali, { ...swapRequest, requesterShiftId: 'shift_001' }));
  await test('TS-12', 'Colleague already works the offered shift', 409, () => call('POST', '/swaps', ali, { ...swapRequest, colleagueId: 'emp_003' }));
  await test('TS-13', 'Colleague cannot do the job role', 409, () => call('POST', '/swaps', mona, { requesterShiftId: 'shift_103', colleagueId: 'emp_004', colleagueShiftId: 'shift_301' }));
  await test('TS-14', 'Requester is not available for the other shift', 409, () => call('POST', '/swaps', ali, { ...swapRequest, colleagueShiftId: 'shift_201' }));
  await test('TS-15', 'Colleague already works another shift at that time', 409, () => call('POST', '/swaps', mona, { requesterShiftId: 'shift_103', colleagueId: 'emp_002', colleagueShiftId: 'shift_201' }));

  const swap = await test('TS-16', 'Ali asks Sara for a valid swap', 201, () => call('POST', '/swaps', ali, swapRequest));
  await test('TS-17', 'Ali sends the same request again', 409, () => call('POST', '/swaps', ali, swapRequest));
  await test('TS-18', 'Another employee opens the request', 403, () => call('GET', `/swaps/${swap.swapId}`, mona));
  await test('TS-19', 'Another employee tries to accept it', 403, () => call('PATCH', `/swaps/${swap.swapId}/respond`, mona, { decision: 'ACCEPT' }));
  await test('TS-20', 'Colleague sends an unknown decision', 400, () => call('PATCH', `/swaps/${swap.swapId}/respond`, sara, { decision: 'MAYBE' }));
  await test('TS-21', 'Manager reviews before the colleague accepts', 409, () => call('PATCH', `/swaps/${swap.swapId}/review`, omar, { decision: 'APPROVE' }));
  await test('TS-22', 'Sara accepts', 200, () => call('PATCH', `/swaps/${swap.swapId}/respond`, sara, { decision: 'ACCEPT' }));
  await test('TS-23', 'Sara tries to approve her own swap', 403, () => call('PATCH', `/swaps/${swap.swapId}/review`, sara, { decision: 'APPROVE' }));
  await test('TS-24', 'Manager approves and the schedule is updated', 200, () => call('PATCH', `/swaps/${swap.swapId}/review`, omar, { decision: 'APPROVE' }));
  await test('TS-25', 'Ali offers shift_101 again after the swap', 409, () => call('POST', '/swaps', ali, swapRequest));
  await test('TS-26', 'Ali tries to withdraw an approved swap', 409, () => call('DELETE', `/swaps/${swap.swapId}`, ali));
  await test('TS-27', 'Ali lists his requests', 200, () => call('GET', '/swaps', ali));

  const withdrawn = await test('TS-28', 'Ali asks to swap back', 201, () => call('POST', '/swaps', ali, swapBack));
  await test('TS-29', 'Ali withdraws the pending request', 200, () => call('DELETE', `/swaps/${withdrawn.swapId}`, ali));
  await test('TS-30', 'Open the withdrawn request', 404, () => call('GET', `/swaps/${withdrawn.swapId}`, ali));

  const declined = await test('TS-31', 'Ali asks to swap back again', 201, () => call('POST', '/swaps', ali, swapBack));
  await test('TS-32', 'Sara declines', 200, () => call('PATCH', `/swaps/${declined.swapId}/respond`, sara, { decision: 'DECLINE' }));

  const rejected = await test('TS-33', 'Ali asks to swap back again', 201, () => call('POST', '/swaps', ali, swapBack));
  await test('TS-34', 'Sara accepts', 200, () => call('PATCH', `/swaps/${rejected.swapId}/respond`, sara, { decision: 'ACCEPT' }));
  await test('TS-35', 'Manager rejects with a note', 200, () => call('PATCH', `/swaps/${rejected.swapId}/review`, omar, { decision: 'REJECT', note: 'Short of staff that day' }));

  const restored = await test('TS-36', 'Ali asks to swap back a last time', 201, () => call('POST', '/swaps', ali, swapBack));
  await test('TS-37', 'Sara accepts', 200, () => call('PATCH', `/swaps/${restored.swapId}/respond`, sara, { decision: 'ACCEPT' }));
  await test('TS-38', 'Manager approves and the schedule is back as before', 200, () => call('PATCH', `/swaps/${restored.swapId}/review`, omar, { decision: 'APPROVE' }));
  await test('TS-39', 'Manager lists approved requests', 200, () => call('GET', '/swaps?status=APPROVED', omar));

  await test('TS-40', 'Manager checks shifts short of staff', 200, () => call('GET', '/coverage?weekStart=2026-12-07', omar));
  await test('TS-41', 'Employee tries to check shifts short of staff', 403, () => call('GET', '/coverage?weekStart=2026-12-07', ali));
  await test('TS-42', 'Manager checks coverage with a wrong date', 400, () => call('GET', '/coverage?weekStart=tomorrow', omar));
  await test('TS-43', 'Manager checks a week with a public holiday', 200, () => call('GET', '/coverage?weekStart=2027-01-04', omar));
}

function saveResults() {
  const rows = results.map((r) => `| ${r.id} | ${r.scenario} | ${r.expected} | ${r.actual} | ${r.passed ? 'Pass' : 'Fail'} |`);
  const passedCount = results.filter((r) => r.passed).length;
  const text = [
    '# Swap & Coverage service: tests on the deployed API',
    '',
    `API: ${baseUrl}`,
    `Run at: ${new Date().toISOString()}`,
    `Result: ${passedCount} of ${results.length} passed`,
    '',
    '| ID | Scenario | Expected | Actual | Result |',
    '|---|---|---|---|---|',
    ...rows,
    ''
  ].join('\n');
  fs.writeFileSync(RESULTS_FILE, text);
  console.log(`${passedCount} of ${results.length} passed. Saved to test-results.md`);
}

async function removeTestData() {
  for (const swapId of createdIds) {
    await dynamo.send(new DeleteCommand({ TableName: config.swapTable, Key: { swapId } }));
  }
}

async function main() {
  baseUrl = await findApiUrl();
  console.log(`Testing ${baseUrl}`);
  try {
    await runTests();
  } finally {
    await removeTestData();
  }
  saveResults();
}

main().catch((error) => {
  console.error(`Test run failed: ${error.message}`);
  process.exit(1);
});