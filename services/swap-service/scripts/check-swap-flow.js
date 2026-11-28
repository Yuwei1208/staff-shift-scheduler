const { DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');
const service = require('../src/services/swapService');
const { scheduling } = require('../src/clients');

const ali = { employeeId: 'emp_001', role: 'employee', name: 'Ali Hassan' };
const sara = { employeeId: 'emp_002', role: 'employee', name: 'Sara Ahmed' };
const mona = { employeeId: 'emp_003', role: 'employee', name: 'Mona Adel' };
const omar = { employeeId: 'emp_009', role: 'manager', name: 'Omar Khaled' };
const authorization = 'Bearer test';
const request = { requesterShiftId: 'shift_101', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' };

function summary(result) {
  if (Array.isArray(result)) return `${result.length} request(s)`;
  if (result.withdrawn) return 'withdrawn';
  return result.status;
}

async function show(title, promise) {
  try {
    const result = await promise;
    console.log(`${title}: ${summary(result)}`);
    return result;
  } catch (error) {
    console.log(`${title}: ${error.status || 'ERROR'} ${error.message}`);
    return null;
  }
}

async function run() {
  if (!config.useMocks) {
    console.log('Set USE_MOCKS=true in .env before running this check');
    return;
  }
  const created = [];

  console.log('--- Withdraw');
  const a = await show('Ali asks Sara', service.requestSwap(ali, authorization, request));
  created.push(a.swapId);
  await show('Mona tries to withdraw it', service.withdrawSwap(mona, a.swapId));
  await show('Ali withdraws it', service.withdrawSwap(ali, a.swapId));
  await show('Ali opens it again', service.getSwap(ali, a.swapId));

  console.log('--- Decline');
  const b = await show('Ali asks Sara', service.requestSwap(ali, authorization, request));
  created.push(b.swapId);
  await show('Sara answers MAYBE', service.respondToSwap(sara, b.swapId, { decision: 'MAYBE' }));
  await show('Sara declines', service.respondToSwap(sara, b.swapId, { decision: 'DECLINE' }));
  await show('Omar tries to approve it', service.reviewSwap(omar, authorization, b.swapId, { decision: 'APPROVE' }));

  console.log('--- Reject');
  const c = await show('Ali asks Sara', service.requestSwap(ali, authorization, request));
  created.push(c.swapId);
  await show('Sara accepts', service.respondToSwap(sara, c.swapId, { decision: 'ACCEPT' }));
  await show('Omar rejects', service.reviewSwap(omar, authorization, c.swapId, { decision: 'REJECT', note: 'Busy day' }));

  console.log('--- Approve');
  const d = await show('Ali asks Sara', service.requestSwap(ali, authorization, request));
  created.push(d.swapId);
  await show('Mona tries to accept it', service.respondToSwap(mona, d.swapId, { decision: 'ACCEPT' }));
  await show('Omar approves too early', service.reviewSwap(omar, authorization, d.swapId, { decision: 'APPROVE' }));
  await show('Sara accepts', service.respondToSwap(sara, d.swapId, { decision: 'ACCEPT' }));
  await show('Sara accepts twice', service.respondToSwap(sara, d.swapId, { decision: 'ACCEPT' }));
  await show('Mona tries to open it', service.getSwap(mona, d.swapId));
  await show('Omar approves', service.reviewSwap(omar, authorization, d.swapId, { decision: 'APPROVE' }));
  const shift101 = await scheduling.getShift('shift_101', authorization);
  const shift202 = await scheduling.getShift('shift_202', authorization);
  console.log(`shift_101 now: ${shift101.assignments.map((x) => x.employeeId).join(', ')}`);
  console.log(`shift_202 now: ${shift202.assignments.map((x) => x.employeeId).join(', ')}`);
  await show('Ali tries to withdraw it', service.withdrawSwap(ali, d.swapId));

  console.log('--- Lists');
  await show('Ali lists his requests', service.listSwaps(ali, {}));
  await show('Mona lists her requests', service.listSwaps(mona, {}));
  await show('Mona lists Ali\'s requests', service.listSwaps(mona, { employeeId: 'emp_001' }));
  await show('Omar lists approved requests', service.listSwaps(omar, { status: 'APPROVED' }));
  await show('Omar uses a wrong status', service.listSwaps(omar, { status: 'DONE' }));

  for (const swapId of created) {
    await dynamo.send(new DeleteCommand({ TableName: config.swapTable, Key: { swapId } }));
  }
  console.log(`Removed ${created.length} test swap(s)`);
}

run().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});