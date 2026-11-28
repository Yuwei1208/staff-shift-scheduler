const jwt = require('jsonwebtoken');
const { DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');
const app = require('../src/app');

function tokenFor(employeeId, role, name) {
  const token = jwt.sign({ employeeId, role, name }, config.jwtSecret, { algorithm: 'HS256', expiresIn: '1h' });
  return `Bearer ${token}`;
}

const ali = tokenFor('emp_001', 'employee', 'Ali Hassan');
const sara = tokenFor('emp_002', 'employee', 'Sara Ahmed');
const mona = tokenFor('emp_003', 'employee', 'Mona Adel');
const omar = tokenFor('emp_009', 'manager', 'Omar Khaled');
const request = { requesterShiftId: 'shift_101', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' };

function describe(data) {
  if (data.message) return data.message;
  if (data.swaps) return `${data.swaps.length} request(s)`;
  if (data.uncoveredShifts) return `${data.uncoveredCount} shift(s) short of staff`;
  if (data.withdrawn) return 'withdrawn';
  return data.status;
}

async function call(baseUrl, title, method, path, token, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = token;
  }
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const data = await response.json();
  console.log(`${title}: ${response.status} ${describe(data)}`);
  return data;
}

async function run() {
  if (!config.useMocks) {
    console.log('Set USE_MOCKS=true in .env before running this check');
    return;
  }

  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://localhost:${server.address().port}`;

  await call(baseUrl, 'List without a token', 'GET', '/swaps');
  await call(baseUrl, 'Manager asks for a swap', 'POST', '/swaps', omar, request);
  await call(baseUrl, 'Ali sends an empty body', 'POST', '/swaps', ali, {});
  const swap = await call(baseUrl, 'Ali asks Sara', 'POST', '/swaps', ali, request);
  await call(baseUrl, 'Ali lists his requests', 'GET', '/swaps', ali);
  await call(baseUrl, 'Mona opens Ali\'s request', 'GET', `/swaps/${swap.swapId}`, mona);
  await call(baseUrl, 'Sara accepts', 'PATCH', `/swaps/${swap.swapId}/respond`, sara, { decision: 'ACCEPT' });
  await call(baseUrl, 'Sara tries to approve', 'PATCH', `/swaps/${swap.swapId}/review`, sara, { decision: 'APPROVE' });
  await call(baseUrl, 'Omar approves', 'PATCH', `/swaps/${swap.swapId}/review`, omar, { decision: 'APPROVE', note: 'OK' });
  await call(baseUrl, 'Ali tries to withdraw', 'DELETE', `/swaps/${swap.swapId}`, ali);
  await call(baseUrl, 'Ali opens coverage', 'GET', '/coverage?weekStart=2026-12-07', ali);
  await call(baseUrl, 'Omar opens coverage', 'GET', '/coverage?weekStart=2026-12-07', omar);
  await call(baseUrl, 'Omar uses a bad date', 'GET', '/coverage?weekStart=tomorrow', omar);
  await call(baseUrl, 'Unknown path', 'GET', '/nothing', omar);

  await dynamo.send(new DeleteCommand({ TableName: config.swapTable, Key: { swapId: swap.swapId } }));
  server.close();
  console.log('Test data removed');
}

run().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});