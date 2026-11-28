const { randomUUID } = require('node:crypto');
const { PutCommand, GetCommand, ScanCommand, UpdateCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const config = require('../config');
const dynamo = require('../db/dynamo');

async function sendIfStatusMatches(command) {
  try {
    return await dynamo.send(command);
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

async function createSwap(fields) {
  const now = new Date().toISOString();
  const swap = { swapId: `swap_${randomUUID()}`, ...fields, createdAt: now, updatedAt: now };
  await dynamo.send(new PutCommand({
    TableName: config.swapTable,
    Item: swap,
    ConditionExpression: 'attribute_not_exists(swapId)'
  }));
  return swap;
}

async function getSwap(swapId) {
  const { Item } = await dynamo.send(new GetCommand({
    TableName: config.swapTable,
    Key: { swapId }
  }));
  return Item || null;
}

async function listSwaps() {
  const swaps = [];
  let startKey;
  do {
    const page = await dynamo.send(new ScanCommand({
      TableName: config.swapTable,
      ExclusiveStartKey: startKey
    }));
    swaps.push(...page.Items);
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return swaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function recordResponse(swapId, newStatus) {
  const now = new Date().toISOString();
  const result = await sendIfStatusMatches(new UpdateCommand({
    TableName: config.swapTable,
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
    TableName: config.swapTable,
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

async function deleteSwap(swapId) {
  const result = await sendIfStatusMatches(new DeleteCommand({
    TableName: config.swapTable,
    Key: { swapId },
    ConditionExpression: '#status IN (:pending, :accepted)',
    ExpressionAttributeNames: { '#status': 'status' },
    ExpressionAttributeValues: { ':pending': 'PENDING', ':accepted': 'ACCEPTED' }
  }));
  return result !== null;
}

module.exports = { createSwap, getSwap, listSwaps, recordResponse, recordReview, deleteSwap };