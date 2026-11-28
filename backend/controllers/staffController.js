const staffService = require('../services/staffService');
const shiftService = require('../services/shiftService');
const { sendError, checkText } = require('../utils/http');
const { DAYS, isValidTime, toMinutes, today } = require('../utils/time');

const USER_ROLES = new Set(['manager', 'staff']);
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const JOB_ROLE_PATTERN = /^[A-Za-z][A-Za-z ]{1,29}$/;

function checkEmail(email) {
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim()) || email.length > 100) {
    return 'A valid email address is required.';
  }
  return null;
}

async function checkJobRoles(jobRoles) {
  if (!Array.isArray(jobRoles) || jobRoles.some((role) => typeof role !== 'string')) {
    return 'Job roles must be a list of role names.';
  }
  const existing = (await staffService.listJobRoles()).map((role) => role.name);
  const unknown = jobRoles.filter((role) => !existing.includes(role));
  if (unknown.length > 0) {
    return `Unknown job role: ${unknown.join(', ')}.`;
  }
  if (new Set(jobRoles).size !== jobRoles.length) {
    return 'A job role is listed twice.';
  }
  return null;
}

function checkHeadcount(value) {
  if (!Number.isInteger(value) || value < 0 || value > 50) {
    return 'Minimum headcount must be a whole number between 0 and 50.';
  }
  return null;
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const problem = checkEmail(email) || (typeof password !== 'string' || password.length === 0 ? 'Password is required.' : null);
    if (problem) {
      return sendError(res, 400, 'VALIDATION_ERROR', problem);
    }
    const user = await staffService.findUserByEmail(email.trim().toLowerCase());
    if (!user || !staffService.checkPassword(password, user)) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
    }
    const session = await staffService.createSession(user);
    res.status(200).json({ token: session.token, expiresAt: session.expiresAt, user: staffService.publicUser(user) });
  } catch (error) {
    next(error);
  }
}

async function logout(req, res, next) {
  try {
    await staffService.deleteSession(req.token);
    res.status(200).json({ message: 'Logged out.' });
  } catch (error) {
    next(error);
  }
}

async function me(req, res) {
  res.status(200).json(req.user);
}

async function listJobRoles(req, res, next) {
  try {
    res.status(200).json(await staffService.listJobRoles());
  } catch (error) {
    next(error);
  }
}

async function createJobRole(req, res, next) {
  try {
    const { name, minHeadcount } = req.body;
    if (typeof name !== 'string' || !JOB_ROLE_PATTERN.test(name.trim())) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'Job role name must be 2-30 letters (spaces allowed).');
    }
    const problem = checkHeadcount(minHeadcount);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);

    const role = await staffService.createJobRole({ name, minHeadcount });
    if (!role) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'A job role with this name already exists.');
    }
    res.status(201).json(role);
  } catch (error) {
    next(error);
  }
}

async function updateJobRole(req, res, next) {
  try {
    const problem = checkHeadcount(req.body.minHeadcount);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);

    const role = await staffService.updateJobRole(req.params.name, req.body.minHeadcount);
    if (!role) return sendError(res, 404, 'JOB_ROLE_NOT_FOUND', 'Job role not found.');
    res.status(200).json(role);
  } catch (error) {
    next(error);
  }
}

async function deleteJobRole(req, res, next) {
  try {
    const name = req.params.name;
    const role = await staffService.getJobRole(name);
    if (!role) return sendError(res, 404, 'JOB_ROLE_NOT_FOUND', 'Job role not found.');

    const users = await staffService.listUsers();
    if (users.some((user) => (user.jobRoles || []).includes(name))) {
      return sendError(res, 400, 'ROLE_IN_USE', 'Remove this job role from all employees before deleting it.');
    }
    const shifts = await shiftService.listShiftsBetween(today(), '9999-12-31');
    if (shifts.some((shift) => shift.status === 'Scheduled' && shift.requirements.some((r) => r.role === name))) {
      return sendError(res, 400, 'ROLE_IN_USE', 'Upcoming shifts still need this job role.');
    }
    await staffService.deleteJobRole(name);
    res.status(200).json({ message: `Job role ${name} deleted.` });
  } catch (error) {
    next(error);
  }
}

async function listEmployees(req, res, next) {
  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const jobRole = String(req.query.jobRole || '').trim();
    let users = await staffService.listUsers();
    if (search) {
      users = users.filter((user) => user.name.toLowerCase().includes(search) || user.email.includes(search));
    }
    if (jobRole) {
      users = users.filter((user) => (user.jobRoles || []).includes(jobRole));
    }
    users.sort((a, b) => a.name.localeCompare(b.name));
    res.status(200).json(users.map(staffService.publicUser));
  } catch (error) {
    next(error);
  }
}

async function createEmployee(req, res, next) {
  try {
    const { name, email, password, role, jobRoles } = req.body;
    let problem = checkText(name, 'Name', 2, 60) || checkEmail(email);
    if (!problem && (typeof password !== 'string' || password.length < 8 || password.length > 64)) {
      problem = 'Password must contain between 8 and 64 characters.';
    }
    if (!problem && !USER_ROLES.has(role)) problem = 'User type must be manager or staff.';
    if (!problem) problem = await checkJobRoles(jobRoles);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);

    if (await staffService.findUserByEmail(email.trim().toLowerCase())) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'An employee with this email already exists.');
    }
    const user = await staffService.createUser({ name, email, password, role, jobRoles });
    res.status(201).json(staffService.publicUser(user));
  } catch (error) {
    next(error);
  }
}

async function updateEmployee(req, res, next) {
  try {
    const { name, role, jobRoles } = req.body;
    let problem = checkText(name, 'Name', 2, 60);
    if (!problem && !USER_ROLES.has(role)) problem = 'User type must be manager or staff.';
    if (!problem) problem = await checkJobRoles(jobRoles);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);

    if (req.params.id === req.user.userId && role !== 'manager') {
      return sendError(res, 400, 'VALIDATION_ERROR', 'You cannot remove your own manager access.');
    }
    const user = await staffService.updateUser(req.params.id, { name, role, jobRoles });
    if (!user) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.');
    res.status(200).json(staffService.publicUser(user));
  } catch (error) {
    next(error);
  }
}

async function deleteEmployee(req, res, next) {
  try {
    const userId = req.params.id;
    if (userId === req.user.userId) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'You cannot delete your own account.');
    }
    const user = await staffService.getUser(userId);
    if (!user) return sendError(res, 404, 'EMPLOYEE_NOT_FOUND', 'Employee not found.');

    const upcoming = await shiftService.listUpcomingAssignmentsForUser(userId);
    if (upcoming.length > 0) {
      return sendError(res, 400, 'EMPLOYEE_HAS_SHIFTS', `This employee still has ${upcoming.length} upcoming shift(s). Unassign them first.`);
    }
    await staffService.deleteUser(userId);
    res.status(200).json({ message: `${user.name} was removed.` });
  } catch (error) {
    next(error);
  }
}

function checkSlots(slots) {
  if (!Array.isArray(slots) || slots.length > 21) {
    return 'Availability must be a list of at most 21 time slots.';
  }
  for (const slot of slots) {
    if (!slot || !DAYS.includes(slot.day)) return 'Each slot needs a day: Mon, Tue, Wed, Thu, Fri, Sat or Sun.';
    if (!isValidTime(slot.start) || !isValidTime(slot.end)) return 'Times must use the HH:MM format, for example 09:00.';
    if (toMinutes(slot.start) >= toMinutes(slot.end)) return `On ${slot.day} the start time must be before the end time.`;
  }

  for (const day of DAYS) {
    const daySlots = slots.filter((slot) => slot.day === day)
      .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    for (let i = 1; i < daySlots.length; i += 1) {
      if (toMinutes(daySlots[i].start) < toMinutes(daySlots[i - 1].end)) {
        return `Two time slots on ${day} overlap.`;
      }
    }
  }
  return null;
}

async function getMyAvailability(req, res, next) {
  try {
    const availability = await staffService.getAvailability(req.user.userId);
    res.status(200).json(availability || { userId: req.user.userId, slots: [], updatedAt: null });
  } catch (error) {
    next(error);
  }
}

async function setMyAvailability(req, res, next) {
  try {
    const problem = checkSlots(req.body.slots);
    if (problem) return sendError(res, 400, 'VALIDATION_ERROR', problem);
    const slots = req.body.slots.map((slot) => ({ day: slot.day, start: slot.start, end: slot.end }));
    const saved = await staffService.saveAvailability(req.user.userId, slots);
    res.status(200).json(saved);
  } catch (error) {
    next(error);
  }
}

async function listTeamAvailability(req, res, next) {
  try {
    const [users, availabilityList] = await Promise.all([staffService.listUsers(), staffService.listAvailability()]);
    const byUser = {};
    availabilityList.forEach((item) => { byUser[item.userId] = item; });
    const team = users
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((user) => ({
        userId: user.userId,
        name: user.name,
        jobRoles: user.jobRoles || [],
        slots: byUser[user.userId] ? byUser[user.userId].slots : [],
        submitted: Boolean(byUser[user.userId] && byUser[user.userId].slots.length > 0),
        updatedAt: byUser[user.userId] ? byUser[user.userId].updatedAt : null
      }));
    res.status(200).json(team);
  } catch (error) {
    next(error);
  }
}

async function getCoverage(req, res, next) {
  try {
    const fromHour = req.query.from === undefined ? 8 : Number(req.query.from);
    const toHour = req.query.to === undefined ? 22 : Number(req.query.to);
    if (!Number.isInteger(fromHour) || !Number.isInteger(toHour) || fromHour < 0 || toHour > 23 || fromHour >= toHour) {
      return sendError(res, 400, 'VALIDATION_ERROR', 'from and to must be whole hours between 0 and 23, with from before to.');
    }
    res.status(200).json(await staffService.analyseCoverage(fromHour, toHour));
  } catch (error) {
    next(error);
  }
}

module.exports = {
  login,
  logout,
  me,
  listJobRoles,
  createJobRole,
  updateJobRole,
  deleteJobRole,
  listEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  getMyAvailability,
  setMyAvailability,
  listTeamAvailability,
  getCoverage
};

async function listColleagues(req, res, next) {
  try {
    const users = await staffService.listUsers();
    const colleagues = users
      .filter((user) => user.userId !== req.user.userId)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((user) => ({ userId: user.userId, name: user.name, jobRoles: user.jobRoles || [] }));
    res.status(200).json(colleagues);
  } catch (error) {
    next(error);
  }
}

module.exports.listColleagues = listColleagues;
