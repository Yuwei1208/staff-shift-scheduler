const { DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');
const repository = require('../src/repositories/swapRepository');

const testFields = {
  status: 'PENDING',
  requesterId: 'emp_test_1',
  requesterShiftId: 'shift_test_1',
  colleagueId: 'emp_test_2',
  colleagueShiftId: 'shift_test_2'
};

async function check() {
  const first = await repository.createSwap(testFields);
  console.log('1. Created', first.swapId, 'with status', first.status);

  const loaded = await repository.getSwap(first.swapId);
  console.log('2. Loaded it again:', loaded.requesterId, '->', loaded.colleagueId);

  const all = await repository.listSwaps();
  console.log('3. Swaps in the table:', all.length);

  const accepted = await repository.recordResponse(first.swapId, 'ACCEPTED');
  console.log('4. After the colleague accepts:', accepted.status);

  const again = await repository.recordResponse(first.swapId, 'DECLINED');
  console.log('5. Responding a second time:', again);

  const approved = await repository.recordReview(first.swapId, 'APPROVED', 'emp_test_manager', 'OK');
  console.log('6. After the manager approves:', approved.status, 'by', approved.reviewedBy);

  const deletedApproved = await repository.deleteSwap(first.swapId);
  console.log('7. Withdrawing an approved swap:', deletedApproved);

  const second = await repository.createSwap(testFields);
  const deletedPending = await repository.deleteSwap(second.swapId);
  console.log('8. Withdrawing a pending swap:', deletedPending);
  console.log('9. Loading the withdrawn swap:', await repository.getSwap(second.swapId));

  await dynamo.send(new DeleteCommand({ TableName: config.swapTable, Key: { swapId: first.swapId } }));
  console.log('Test data removed');
}

check().catch((error) => {
  console.error(`Failed: ${error.name}: ${error.message}`);
  process.exit(1);
});