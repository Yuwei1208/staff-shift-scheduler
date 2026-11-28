const { randomUUID } = require('crypto');
const { GetCommand, PutCommand, UpdateCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const { db, TABLES, scanAll } = require('../db');
const staffService = require('./staffService');
const { overlaps, today, addDays } = require('../utils/time');

async function createShift({ date, startTime, endTime, requirements, createdBy }) {
  const shift = {
    shiftId: randomUUID(),
    date,
    startTime,
    endTime,
    requirements,
    status: 'Scheduled',
    createdBy,
    createdAt: new Date().toISOString()
  };
  await db.send(new PutCommand({ TableName: TABLES.shifts, Item: shift }));
  return shift;
}

async function getShift(shiftId) {
  const result = await db.send(new GetCommand({ TableName: TABLES.shifts, Key: { shiftId } }));
  return result.Item || null;
}

async function listShiftsBetween(fromDate, toDate) {
  const shifts = await scanAll({
    TableName: TABLES.shifts,
    FilterExpression: '#d BETWEEN :from AND :to',
    ExpressionAttributeNames: { '#d': 'date' },
    ExpressionAttributeValues: { ':from': fromDate, ':to': toDate }
  });
  return shifts.sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
}

async function updateShift(shiftId, { date, startTime, endTime, requirements }) {
  const result = await db.send(new UpdateCommand({
    TableName: TABLES.shifts,
    Key: { shiftId },
    UpdateExpression: 'SET #d = :d, startTime = :s, endTime = :e, requirements = :r, updatedAt = :u',
    ConditionExpression: 'attribute_exists(shiftId)',
    ExpressionAttributeNames: { '#d': 'date' },
    ExpressionAttributeValues: { ':d': date, ':s': startTime, ':e': endTime, ':r': requirements, ':u': new Date().toISOString() },
    ReturnValues: 'ALL_NEW'
  }));
  return result.Attributes;
}

async function cancelShift(shiftId) {
  const result = await db.send(new UpdateCommand({
    TableName: TABLES.shifts,
    Key: { shiftId },
    UpdateExpression: 'SET #s = :c, cancelledAt = :u',
    ExpressionAttributeNames: { '#s': 'status' },
    ExpressionAttributeValues: { ':c': 'Cancelled', ':u': new Date().toISOString() },
    ReturnValues: 'ALL_NEW'
  }));
  return result.Attributes;
}

async function getAssignment(assignmentId) {
  const result = await db.send(new GetCommand({ TableName: TABLES.assignments, Key: { assignmentId } }));
  return result.Item || null;
}

async function listAssignments() {
  return scanAll({ TableName: TABLES.assignments });
}

async function listAssignmentsForShift(shiftId) {
  return scanAll({
    TableName: TABLES.assignments,
    FilterExpression: 'shiftId = :s',
    ExpressionAttributeValues: { ':s': shiftId }
  });
}

async function listAssignmentsForUser(userId) {
  return scanAll({
    TableName: TABLES.assignments,
    FilterExpression: 'userId = :u',
    ExpressionAttributeValues: { ':u': userId }
  });
}

async function listUpcomingAssignmentsForUser(userId) {
  const assignments = await listAssignmentsForUser(userId);
  const result = [];
  for (const assignment of assignments) {
    const shift = await getShift(assignment.shiftId);
    if (shift && shift.status === 'Scheduled' && shift.date >= today()) {
      result.push({ ...assignment, shift });
    }
  }
  return result;
}

async function createAssignment({ shiftId, userId, jobRole, assignedBy }) {
  const assignment = {
    assignmentId: randomUUID(),
    shiftId,
    userId,
    jobRole,
    assignedBy,
    createdAt: new Date().toISOString()
  };
  await db.send(new PutCommand({ TableName: TABLES.assignments, Item: assignment }));
  return assignment;
}

async function deleteAssignment(assignmentId) {
  await db.send(new DeleteCommand({ TableName: TABLES.assignments, Key: { assignmentId } }));
}

async function reassign(assignmentId, fromUserId, toUserId) {
  try {
    const result = await db.send(new UpdateCommand({
      TableName: TABLES.assignments,
      Key: { assignmentId },
      UpdateExpression: 'SET userId = :to, swappedFrom = :from, updatedAt = :u',
      ConditionExpression: 'userId = :from',
      ExpressionAttributeValues: { ':to': toUserId, ':from': fromUserId, ':u': new Date().toISOString() },
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes;
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

async function checkEligibility(user, shift, jobRole, options = {}) {
  if (shift.status !== 'Scheduled') {
    return 'This shift has been cancelled.';
  }
  if (!(user.jobRoles || []).includes(jobRole)) {
    return `${user.name} does not have the job role ${jobRole}.`;
  }
  const requirement = shift.requirements.find((r) => r.role === jobRole);
  if (!requirement) {
    return `This shift does not need a ${jobRole}.`;
  }

  const shiftAssignments = await listAssignmentsForShift(shift.shiftId);
  if (shiftAssignments.some((a) => a.userId === user.userId)) {
    return `${user.name} is already assigned to this shift.`;
  }
  if (!options.skipHeadcount) {
    const filled = shiftAssignments.filter((a) => a.jobRole === jobRole).length;
    if (filled >= requirement.count) {
      return `All ${requirement.count} ${jobRole} position(s) on this shift are already filled.`;
    }
  }

  const available = await staffService.isAvailable(user.userId, shift.date, shift.startTime, shift.endTime);
  if (!available) {
    return `${user.name} is not available on ${shift.date} from ${shift.startTime} to ${shift.endTime}.`;
  }

  const userAssignments = await listAssignmentsForUser(user.userId);
  for (const assignment of userAssignments) {
    const other = await getShift(assignment.shiftId);
    if (other && other.shiftId !== shift.shiftId && other.status === 'Scheduled' && other.date === shift.date
      && overlaps(other.startTime, other.endTime, shift.startTime, shift.endTime)) {
      return `${user.name} already works ${other.startTime}-${other.endTime} on ${other.date}.`;
    }
  }
  return null;
}

async function getWeekSchedule(weekStart) {
  const weekEnd = addDays(weekStart, 6);
  const [shifts, assignments, users] = await Promise.all([
    listShiftsBetween(weekStart, weekEnd),
    listAssignments(),
    staffService.listUsers()
  ]);
  const names = {};
  users.forEach((user) => { names[user.userId] = user.name; });

  const schedule = shifts.map((shift) => {
    const staff = assignments
      .filter((a) => a.shiftId === shift.shiftId)
      .map((a) => ({ assignmentId: a.assignmentId, userId: a.userId, name: names[a.userId] || 'Removed employee', jobRole: a.jobRole }));
    const roles = shift.requirements.map((r) => {
      const assigned = staff.filter((s) => s.jobRole === r.role).length;
      return { role: r.role, required: r.count, assigned, missing: Math.max(r.count - assigned, 0) };
    });
    return { ...shift, staff, roles };
  });
  return { weekStart, weekEnd, shifts: schedule };
}

module.exports = {
  createShift,
  getShift,
  listShiftsBetween,
  updateShift,
  cancelShift,
  getAssignment,
  listAssignments,
  listAssignmentsForShift,
  listAssignmentsForUser,
  listUpcomingAssignmentsForUser,
  createAssignment,
  deleteAssignment,
  reassign,
  checkEligibility,
  getWeekSchedule
};
