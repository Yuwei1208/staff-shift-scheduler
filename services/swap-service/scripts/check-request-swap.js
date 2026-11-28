const { DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');
const { requestSwap } = require('../src/services/swapService');

const ali = { employeeId: 'emp_001', role: 'employee', name: 'Ali Hassan' };
const mona = { employeeId: 'emp_003', role: 'employee', name: 'Mona Adel' };
const authorization = 'Bearer test';

const cases = [
  ['Valid swap', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_002', colleagueShiftId: 'shift_202', reason: 'Doctor appointment' }],
  ['Same request again', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' }],
  ['Missing field', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_002' }],
  ['Swap with yourself', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_001', colleagueShiftId: 'shift_202' }],
  ['Unknown shift', ali, { requesterShiftId: 'shift_999', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' }],
  ['Not your shift', ali, { requesterShiftId: 'shift_102', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' }],
  ['Inactive colleague', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_005', colleagueShiftId: 'shift_302' }],
  ['Shift already started', ali, { requesterShiftId: 'shift_001', colleagueId: 'emp_002', colleagueShiftId: 'shift_202' }],
  ['Colleague already on that shift', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_003', colleagueShiftId: 'shift_202' }],
  ['Wrong job role', mona, { requesterShiftId: 'shift_103', colleagueId: 'emp_004', colleagueShiftId: 'shift_301' }],
  ['Not available', ali, { requesterShiftId: 'shift_101', colleagueId: 'emp_002', colleagueShiftId: 'shift_201' }],
  ['Time clash', mona, { requesterShiftId: 'shift_103', colleagueId: 'emp_002', colleagueShiftId: 'shift_201' }]
];

async function run() {
  if (!config.useMocks) {
    console.log('Set USE_MOCKS=true in .env before running this check');
    return;
  }

  const created = [];
  for (const [title, user, input] of cases) {
    try {
      const swap = await requestSwap(user, authorization, input);
      created.push(swap.swapId);
      console.log(`${title}: created ${swap.swapId} (${swap.status})`);
    } catch (error) {
      console.log(`${title}: ${error.status || 'ERROR'} ${error.message}`);
    }
  }

  for (const swapId of created) {
    await dynamo.send(new DeleteCommand({ TableName: config.swapTable, Key: { swapId } }));
  }
  console.log(`Removed ${created.length} test swap(s)`);
}

run().catch((error) => {
  console.error(`Failed: ${error.message}`);
  process.exit(1);
});