const { HttpError } = require('../errors');
const data = require('./data');

function copy(value) {
  return value === undefined ? null : structuredClone(value);
}

function findShift(shiftId) {
  return data.shifts.find((shift) => shift.shiftId === shiftId);
}

const staff = {
  async getEmployee(employeeId) {
    return copy(data.employees.find((employee) => employee.employeeId === employeeId));
  },

  async getAvailability(employeeId) {
    return copy(data.availability[employeeId]);
  }
};

const scheduling = {
  async getShift(shiftId) {
    return copy(findShift(shiftId));
  },

  async getShifts({ from, to, employeeId }) {
    const matches = data.shifts.filter((shift) => {
      const overlaps = new Date(shift.start) < new Date(to) && new Date(shift.end) > new Date(from);
      const hasEmployee = !employeeId || shift.assignments.some((a) => a.employeeId === employeeId);
      return overlaps && hasEmployee;
    });
    return copy(matches);
  },

  async swapAssignments(first, second) {
    const firstShift = findShift(first.shiftId);
    const secondShift = findShift(second.shiftId);
    if (!firstShift || !secondShift) {
      throw new HttpError(404, 'Shift not found');
    }

    const firstAssignment = firstShift.assignments.find((a) => a.employeeId === first.employeeId);
    const secondAssignment = secondShift.assignments.find((a) => a.employeeId === second.employeeId);
    if (!firstAssignment || !secondAssignment) {
      throw new HttpError(409, 'An employee is no longer assigned to that shift');
    }

    firstAssignment.employeeId = second.employeeId;
    secondAssignment.employeeId = first.employeeId;
    return { first: copy(firstShift), second: copy(secondShift) };
  }
};

module.exports = { staff, scheduling };