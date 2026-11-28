const config = require('../config');
const { callService } = require('./http');

function getEmployee(employeeId, authorization) {
  const path = `/employees/${encodeURIComponent(employeeId)}`;
  return callService('Staff', config.services.staff, path, { authorization });
}

async function getAvailability(employeeId, authorization) {
  const path = `/employees/${encodeURIComponent(employeeId)}/availability`;
  const data = await callService('Staff', config.services.staff, path, { authorization });
  return data ? data.slots : null;
}

module.exports = { getEmployee, getAvailability };