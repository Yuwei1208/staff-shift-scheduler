const config = require('../config');
const { callService } = require('./http');

function getShift(shiftId, authorization) {
  const path = `/shifts/${encodeURIComponent(shiftId)}`;
  return callService('Scheduling', config.services.scheduling, path, { authorization });
}

async function getShifts({ from, to, employeeId }, authorization) {
  const query = new URLSearchParams({ from, to });
  if (employeeId) {
    query.set('employeeId', employeeId);
  }
  const data = await callService('Scheduling', config.services.scheduling, `/shifts?${query}`, { authorization });
  return data.shifts;
}

function swapAssignments(first, second, authorization) {
  return callService('Scheduling', config.services.scheduling, '/assignments/swap', {
    method: 'POST',
    body: { first, second },
    authorization
  });
}

module.exports = { getShift, getShifts, swapAssignments };