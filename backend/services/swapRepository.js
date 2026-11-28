const { randomUUID } = require('crypto');
const { PutCommand, GetCommand, ScanCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { db, TABLES } = require('../db');

// the updates below only run if the status is still the one we expect.
// if someone changed it in the meantime DynamoDB refuses and we return null -> 409
async function sendIfStatusMatches(command) {
  try {
    return await db.send(command);
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

async function createSwap(fields) {
  const now = new Date().toISOString();
  const swap = { swapId: `swap_${randomUUID()}`, ...fields, createdAt: now, updatedAt: now };
  await db.send(new PutCommand({
    TableName: TABLES.swaps,
    Item: swap,
    ConditionExpression: 'attribute_not_exists(swapId)'
  }));
  return swap;
}

async function getSwap(swapId) {
  const { Item } = await db.send(new GetCommand({
    TableName: TABLES.swaps,
    Key: { swapId }
  }));
  return Item || null;
}

// a scan returns at most 1 MB, so keep reading pages until there is no LastEvaluatedKey
async function listSwaps() {
  const swaps = [];
  let startKey;
  do {
    const page = await db.send(new ScanCommand({
      TableName: TABLES.swaps,
      ExclusiveStartKey: startKey
    }));
    swaps.push(...page.Items);
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return swaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

// "status" is a reserved word in DynamoDB, that's why it is written as #status
async function recordResponse(swapId, newStatus) {
  const now = new Date().toISOString();
  const result = await sendIfStatusMatches(new UpdateCommand({
    TableName: TABLES.swaps,
    Key: { swapId },
    UpdateExpression: 'SET #status = :newStatus, respondedAt = :now, updatedAt = :now',
    ConditionExpression: '#status = :pending',
    ExpressionAttributeNames: { '#status': 'status' },
    ExpressionAttributeValues: { ':newStatus': newStatus, ':now': now, ':pending': 'PENDING' },
    ReturnValues: 'ALL_NEW'
  }));
  return result ? result.Attributes : null;
}

async function recordReview(swapId, newStatus, managerId, note) {
  const now = new Date().toISOString();
  const result = await sendIfStatusMatches(new UpdateCommand({
    TableName: TABLES.swaps,
    Key: { swapId },
    UpdateExpression: 'SET #status = :newStatus, reviewedBy = :managerId, reviewNote = :note, reviewedAt = :now, updatedAt = :now',
    ConditionExpression: '#status = :accepted',
    ExpressionAttributeNames: { '#status': 'status' },
    ExpressionAttributeValues: {
      ':newStatus': newStatus,
      ':managerId': managerId,
      ':note': note || '',
      ':now': now,
      ':accepted': 'ACCEPTED'
    },
    ReturnValues: 'ALL_NEW'
  }));
  return result ? result.Attributes : null;
}

// withdrawn requests are kept (not deleted) so they still show in the history
async function recordWithdraw(swapId) {
  const now = new Date().toISOString();
  const result = await sendIfStatusMatches(new UpdateCommand({
    TableName: TABLES.swaps,
    Key: { swapId },
    UpdateExpression: 'SET #status = :withdrawn, withdrawnAt = :now, updatedAt = :now',
    ConditionExpression: '#status IN (:pending, :accepted)',
    ExpressionAttributeNames: { '#status': 'status' },
    ExpressionAttributeValues: { ':withdrawn': 'WITHDRAWN', ':now': now, ':pending': 'PENDING', ':accepted': 'ACCEPTED' },
    ReturnValues: 'ALL_NEW'
  }));
  return result ? result.Attributes : null;
}

module.exports = { createSwap, getSwap, listSwaps, recordResponse, recordReview, recordWithdraw };
