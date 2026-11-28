const { randomUUID } = require('crypto');
const { GetCommand, PutCommand, UpdateCommand } = require('@aws-sdk/lib-dynamodb');
const { db, TABLES, scanAll } = require('../db');
const shiftService = require('./shiftService');

const STATUSES = ['PendingColleague', 'PendingManager', 'Approved', 'Rejected', 'Declined', 'Cancelled'];
const PENDING = ['PendingColleague', 'PendingManager'];

async function createSwap({ assignmentId, shiftId, jobRole, fromUserId, toUserId, reason }) {
  const swap = {
    swapId: randomUUID(),
    assignmentId,
    shiftId,
    jobRole,
    fromUserId,
    toUserId,
    reason,
    status: 'PendingColleague',
    createdAt: new Date().toISOString()
  };
  await db.send(new PutCommand({ TableName: TABLES.swaps, Item: swap }));
  return swap;
}

async function getSwap(swapId) {
  const result = await db.send(new GetCommand({ TableName: TABLES.swaps, Key: { swapId } }));
  return result.Item || null;
}

async function listSwaps() {
  const swaps = await scanAll({ TableName: TABLES.swaps });
  return swaps.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

async function changeStatus(swapId, expectedStatus, newStatus, extra = {}) {
  const names = { '#s': 'status' };
  const values = { ':old': expectedStatus, ':new': newStatus, ':u': new Date().toISOString() };
  let expression = 'SET #s = :new, updatedAt = :u';
  Object.keys(extra).forEach((key, i) => {
    names[`#k${i}`] = key;
    values[`:v${i}`] = extra[key];
    expression += `, #k${i} = :v${i}`;
  });
  try {
    const result = await db.send(new UpdateCommand({
      TableName: TABLES.swaps,
      Key: { swapId },
      UpdateExpression: expression,
      ConditionExpression: '#s = :old',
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

async function findUncoveredShifts(weekStart) {
  const schedule = await shiftService.getWeekSchedule(weekStart);
  const pendingSwaps = (await listSwaps()).filter((swap) => PENDING.includes(swap.status));

  const uncovered = schedule.shifts
    .filter((shift) => shift.status === 'Scheduled')
    .map((shift) => ({
      shiftId: shift.shiftId,
      date: shift.date,
      startTime: shift.startTime,
      endTime: shift.endTime,
      shortages: shift.roles.filter((r) => r.missing > 0),
      pendingSwaps: pendingSwaps.filter((swap) => swap.shiftId === shift.shiftId).length
    }))
    .filter((shift) => shift.shortages.length > 0);

  const missingTotal = uncovered.reduce((sum, shift) => sum + shift.shortages.reduce((s, r) => s + r.missing, 0), 0);
  return {
    weekStart: schedule.weekStart,
    weekEnd: schedule.weekEnd,
    totalShifts: schedule.shifts.filter((shift) => shift.status === 'Scheduled').length,
    uncoveredShifts: uncovered.length,
    missingPositions: missingTotal,
    shifts: uncovered
  };
}

module.exports = { STATUSES, PENDING, createSwap, getSwap, listSwaps, changeStatus, findUncoveredShifts };
