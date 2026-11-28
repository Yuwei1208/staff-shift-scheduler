const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, ScanCommand } = require('@aws-sdk/lib-dynamodb');

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true }
});

const TABLES = {
  users: 'SchedulerUsers',
  sessions: 'SchedulerSessions',
  jobRoles: 'SchedulerJobRoles',
  availability: 'SchedulerAvailability',
  shifts: 'SchedulerShifts',
  assignments: 'SchedulerAssignments',
  swaps: 'SchedulerSwapRequests'
};

async function scanAll(params) {
  const items = [];
  let lastKey;
  do {
    const result = await db.send(new ScanCommand({ ...params, ExclusiveStartKey: lastKey }));
    items.push(...(result.Items || []));
    lastKey = result.LastEvaluatedKey;
  } while (lastKey);
  return items;
}

module.exports = { db, TABLES, scanAll };
