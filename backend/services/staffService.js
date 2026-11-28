const crypto = require('crypto');
const { GetCommand, PutCommand, UpdateCommand, DeleteCommand } = require('@aws-sdk/lib-dynamodb');
const { db, TABLES, scanAll } = require('../db');
const { DAYS, toMinutes, dayName } = require('../utils/time');

const SESSION_HOURS = 8;

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function checkPassword(password, user) {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.passwordHash, 'hex'));
}

function publicUser(user) {
  const { passwordHash, salt, ...rest } = user;
  return rest;
}

async function listUsers() {
  return scanAll({ TableName: TABLES.users });
}

async function getUser(userId) {
  const result = await db.send(new GetCommand({ TableName: TABLES.users, Key: { userId } }));
  return result.Item || null;
}

async function findUserByEmail(email) {
  const items = await scanAll({
    TableName: TABLES.users,
    FilterExpression: 'email = :e',
    ExpressionAttributeValues: { ':e': email }
  });
  return items[0] || null;
}

async function createUser({ name, email, password, role, jobRoles }) {
  const { salt, hash } = hashPassword(password);
  const user = {
    userId: crypto.randomUUID(),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    role,
    jobRoles,
    salt,
    passwordHash: hash,
    createdAt: new Date().toISOString()
  };
  await db.send(new PutCommand({ TableName: TABLES.users, Item: user }));
  return user;
}

async function updateUser(userId, { name, role, jobRoles }) {
  try {
    const result = await db.send(new UpdateCommand({
      TableName: TABLES.users,
      Key: { userId },
      UpdateExpression: 'SET #n = :n, #r = :r, jobRoles = :j, updatedAt = :u',
      ConditionExpression: 'attribute_exists(userId)',
      ExpressionAttributeNames: { '#n': 'name', '#r': 'role' },
      ExpressionAttributeValues: { ':n': name.trim(), ':r': role, ':j': jobRoles, ':u': new Date().toISOString() },
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes;
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

async function deleteUser(userId) {
  await db.send(new DeleteCommand({ TableName: TABLES.users, Key: { userId } }));
  await db.send(new DeleteCommand({ TableName: TABLES.availability, Key: { userId } }));
}

async function createSession(user) {
  const session = {
    token: crypto.randomBytes(32).toString('hex'),
    userId: user.userId,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + SESSION_HOURS * 60 * 60 * 1000).toISOString()
  };
  await db.send(new PutCommand({ TableName: TABLES.sessions, Item: session }));
  return session;
}

async function getSession(token) {
  const result = await db.send(new GetCommand({ TableName: TABLES.sessions, Key: { token } }));
  const session = result.Item;
  if (!session || session.expiresAt < new Date().toISOString()) return null;
  return session;
}

async function deleteSession(token) {
  await db.send(new DeleteCommand({ TableName: TABLES.sessions, Key: { token } }));
}

async function listJobRoles() {
  const roles = await scanAll({ TableName: TABLES.jobRoles });
  return roles.sort((a, b) => a.name.localeCompare(b.name));
}

async function getJobRole(name) {
  const result = await db.send(new GetCommand({ TableName: TABLES.jobRoles, Key: { name } }));
  return result.Item || null;
}

async function createJobRole({ name, minHeadcount }) {
  const role = { name: name.trim(), minHeadcount, createdAt: new Date().toISOString() };
  try {
    await db.send(new PutCommand({
      TableName: TABLES.jobRoles,
      Item: role,
      ConditionExpression: 'attribute_not_exists(#n)',
      ExpressionAttributeNames: { '#n': 'name' }
    }));
    return role;
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

async function updateJobRole(name, minHeadcount) {
  try {
    const result = await db.send(new UpdateCommand({
      TableName: TABLES.jobRoles,
      Key: { name },
      UpdateExpression: 'SET minHeadcount = :m',
      ConditionExpression: 'attribute_exists(#n)',
      ExpressionAttributeNames: { '#n': 'name' },
      ExpressionAttributeValues: { ':m': minHeadcount },
      ReturnValues: 'ALL_NEW'
    }));
    return result.Attributes;
  } catch (error) {
    if (error.name === 'ConditionalCheckFailedException') return null;
    throw error;
  }
}

async function deleteJobRole(name) {
  await db.send(new DeleteCommand({ TableName: TABLES.jobRoles, Key: { name } }));
}

async function getAvailability(userId) {
  const result = await db.send(new GetCommand({ TableName: TABLES.availability, Key: { userId } }));
  return result.Item || null;
}

async function listAvailability() {
  return scanAll({ TableName: TABLES.availability });
}

async function saveAvailability(userId, slots) {
  const item = { userId, slots, updatedAt: new Date().toISOString() };
  await db.send(new PutCommand({ TableName: TABLES.availability, Item: item }));
  return item;
}

function slotsCover(slots, day, startMinutes, endMinutes) {
  return slots.some((slot) => slot.day === day
    && toMinutes(slot.start) <= startMinutes
    && toMinutes(slot.end) >= endMinutes);
}

async function isAvailable(userId, date, start, end) {
  const availability = await getAvailability(userId);
  if (!availability) return false;
  return slotsCover(availability.slots, dayName(date), toMinutes(start), toMinutes(end));
}

async function analyseCoverage(fromHour, toHour) {
  const [users, roles, availabilityList] = await Promise.all([listUsers(), listJobRoles(), listAvailability()]);
  const slotsByUser = {};
  availabilityList.forEach((item) => { slotsByUser[item.userId] = item.slots; });

  const grid = [];
  const gaps = [];

  DAYS.forEach((day) => {
    for (let hour = fromHour; hour < toHour; hour += 1) {
      const counts = {};
      roles.forEach((role) => {
        const available = users.filter((user) => (user.jobRoles || []).includes(role.name)
          && slotsByUser[user.userId]
          && slotsCover(slotsByUser[user.userId], day, hour * 60, (hour + 1) * 60));
        counts[role.name] = available.length;
        if (available.length < role.minHeadcount) {
          gaps.push({
            day,
            hour,
            role: role.name,
            available: available.length,
            minimum: role.minHeadcount,
            level: available.length === 0 ? 'nobody' : 'below-minimum'
          });
        }
      });
      grid.push({ day, hour, counts });
    }
  });

  const missingAvailability = users
    .filter((user) => !slotsByUser[user.userId] || slotsByUser[user.userId].length === 0)
    .map((user) => ({ userId: user.userId, name: user.name, email: user.email }));

  return {
    fromHour,
    toHour,
    roles: roles.map((role) => ({ name: role.name, minHeadcount: role.minHeadcount })),
    grid,
    gaps,
    missingAvailability
  };
}

module.exports = {
  hashPassword,
  checkPassword,
  publicUser,
  listUsers,
  getUser,
  findUserByEmail,
  createUser,
  updateUser,
  deleteUser,
  createSession,
  getSession,
  deleteSession,
  listJobRoles,
  getJobRole,
  createJobRole,
  updateJobRole,
  deleteJobRole,
  getAvailability,
  listAvailability,
  saveAvailability,
  isAvailable,
  analyseCoverage
};
