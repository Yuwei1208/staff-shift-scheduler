const { randomUUID } = require('crypto');
const { GetCommand, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { db, TABLES, scanAll } = require('../db');

// PENDING -> colleague answers -> ACCEPTED or DECLINED
// ACCEPTED -> manager decides -> APPROVED or REJECTED
// WITHDRAWN = the requester took it back before the manager decided
const STATUSES = ['PENDING', 'ACCEPTED', 'DECLINED', 'APPROVED', 'REJECTED', 'WITHDRAWN'];
// while a request is in one of these, its shifts can't be used in another request
const OPEN_STATUSES = ['PENDING', 'ACCEPTED'];

async function createSwap(fields) {
  const now = new Date().toISOString();
  const swap = { swapId: randomUUID(), ...fields, status: 'PENDING', createdAt: now, updatedAt: now };
  await db.send(new PutCommand({
    TableName: TABLES.swaps,
    Item: swap,
    // never overwrite an existing request, even if an id ever repeated
    ConditionExpression: 'attribute_not_exists(swapId)'
  }));
  return swap;
}

async function getSwap(swapId) {
  const result = await db.send(new GetCommand({ TableName: TABLES.swaps, Key: { swapId } }));
  return result.Item || null;
}

// Scan is ok for one shop. With a lot of data an index on status/employee would be better.
async function listSwaps() {
  const swaps = await scanAll({ TableName: TABLES.swaps });
  return swaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// Changes the status only if it is still one of allowedStatuses (checked by DynamoDB itself).
// If two people click at the same moment, one wins and the other gets null -> 409 in the controller.
// "status" is a reserved word in DynamoDB, that's why it goes through #status.
async function changeStatus(swapId, allowedStatuses, newStatus, extra = {}) {
  const names = { '#status': 'status' };
  const values = { ':new': newStatus, ':now': new Date().toISOString() };
  const allowed = allowedStatuses.map((status, i) => {
    values[`:s${i}`] = status;
    return `:s${i}`;
  });
  let expression = 'SET #status = :new, updatedAt = :now';
  // extra fields like respondedAt or reviewedBy are saved in the same update
  Object.keys(extra).forEach((key, i) => {
    names[`#f${i}`] = key;
    values[`:f${i}`] = extra[key];
    expression += `, #f${i} = :f${i}`;
  });
  try {
    const result = await db.send(new UpdateCommand({
      TableName: TABLES.swaps,
      Key: { swapId },
      UpdateExpression: expression,
      ConditionExpression: `#status IN (${allowed.join(', ')})`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes;
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

module.exports = { STATUSES, OPEN_STATUSES, createSwap, getSwap, listSwaps, changeStatus };
