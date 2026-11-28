const staffService = require('../services/staffService');
const { sendError } = require('../utils/http');

async function requireLogin(req, res, next) {
  try {
    const header = req.get('Authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Please log in first.');
    }
    const session = await staffService.getSession(token);
    if (!session) {
      return sendError(res, 401, 'UNAUTHORIZED', 'Your session has expired. Please log in again.');
    }
    const user = await staffService.getUser(session.userId);
    if (!user) {
      return sendError(res, 401, 'UNAUTHORIZED', 'This account no longer exists.');
    }
    req.user = staffService.publicUser(user);
    req.token = token;
    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return sendError(res, 403, 'FORBIDDEN', `Only a ${role} can do this.`);
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };
