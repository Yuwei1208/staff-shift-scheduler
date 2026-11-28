const shiftForm = document.querySelector('#shift-form');
const shiftFormMessage = document.querySelector('#shift-form-message');
const requirementRows = document.querySelector('#requirement-rows');
const scheduleWeek = document.querySelector('#schedule-week');
const scheduleList = document.querySelector('#schedule-list');
const myWeek = document.querySelector('#my-week');
const myShiftsList = document.querySelector('#my-shifts-list');

let scheduleRoles = [];
let scheduleEmployees = [];

function addRequirementRow(requirement = { role: '', count: 1 }) {
  const row = el('div', null, 'requirement-row');
  const role = el('select');
  scheduleRoles.forEach((r) => role.append(option(r.name, r.name)));
  if (requirement.role) role.value = requirement.role;
  const count = el('input');
  count.type = 'number';
  count.min = 1;
  count.max = 20;
  count.value = requirement.count;
  row.append(role, el('span', 'x'), count, button('Remove', () => row.remove(), 'small secondary'));
  requirementRows.append(row);
}

function readRequirements() {
  return [...requirementRows.querySelectorAll('.requirement-row')].map((row) => ({
    role: row.querySelector('select').value,
    count: Number(row.querySelector('input').value)
  }));
}

function resetShiftForm() {
  shiftForm.reset();
  document.querySelector('#shift-edit-id').value = '';
  document.querySelector('#shift-date').value = scheduleWeek.value || todayString();
  document.querySelector('#shift-form-title').textContent = 'Create Shift';
  document.querySelector('#shift-submit').textContent = 'Create Shift';
  document.querySelector('#shift-cancel-edit').classList.add('hidden');
  requirementRows.replaceChildren();
  addRequirementRow();
}

function startEditShift(shift) {
  document.querySelector('#shift-edit-id').value = shift.shiftId;
  document.querySelector('#shift-date').value = shift.date;
  document.querySelector('#shift-start').value = shift.startTime;
  document.querySelector('#shift-end').value = shift.endTime;
  requirementRows.replaceChildren();
  shift.requirements.forEach((r) => addRequirementRow(r));
  document.querySelector('#shift-form-title').textContent = `Edit shift on ${niceDate(shift.date)}`;
  document.querySelector('#shift-submit').textContent = 'Save Changes';
  document.querySelector('#shift-cancel-edit').classList.remove('hidden');
  shiftForm.scrollIntoView({ behavior: 'smooth' });
}

document.querySelector('#add-requirement').addEventListener('click', () => addRequirementRow());
document.querySelector('#shift-cancel-edit').addEventListener('click', resetShiftForm);

shiftForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const editId = document.querySelector('#shift-edit-id').value;
  const body = {
    date: document.querySelector('#shift-date').value,
    startTime: document.querySelector('#shift-start').value,
    endTime: document.querySelector('#shift-end').value,
    requirements: readRequirements()
  };
  try {
    if (editId) {
      await apiRequest(`/api/shifts/${editId}`, { method: 'PUT', body });
      showMessage(shiftFormMessage, 'Shift updated.', 'success');
    } else {
      await apiRequest('/api/shifts', { method: 'POST', body });
      showMessage(shiftFormMessage, 'Shift created.', 'success');
    }
    scheduleWeek.value = body.date;
    resetShiftForm();
    await loadSchedule();
  } catch (error) {
    showMessage(shiftFormMessage, error.message, 'error');
  }
});

async function loadSchedule() {
  const week = scheduleWeek.value || todayString();
  const schedule = await apiRequest(`/api/shifts?weekStart=${week}`);
  document.querySelector('#schedule-title').textContent =
    `Week ${niceDate(schedule.weekStart)} to ${niceDate(schedule.weekEnd)}: ${schedule.shifts.length} shift(s)`;

  scheduleList.replaceChildren();
  if (schedule.shifts.length === 0) {
    scheduleList.append(el('p', 'No shifts this week yet. Create one above.', 'hint'));
  }
  schedule.shifts.forEach((shift) => scheduleList.append(shiftCard(shift)));
}

function shiftCard(shift) {
  const cancelled = shift.status === 'Cancelled';
  const short = shift.roles.some((r) => r.missing > 0);
  const card = el('article', null, `card ${cancelled ? 'cancelled' : ''} ${!cancelled && short ? 'warning' : ''}`);

  const title = el('h3', `${niceDate(shift.date)}  ${shift.startTime} - ${shift.endTime} `);
  title.append(el('span', cancelled ? 'Cancelled' : (short ? 'Short of staff' : 'Fully staffed'),
    `status ${cancelled ? '' : (short ? 'bad' : 'good')}`));
  card.append(title);

  shift.roles.forEach((r) => {
    card.append(el('p', `${r.role}: ${r.assigned} of ${r.required} assigned`));
  });

  shift.staff.forEach((person) => {
    const line = el('p', `- ${person.name} (${person.jobRole}) `);
    if (!cancelled) {
      line.append(button('Unassign', () => unassign(shift.shiftId, person), 'small secondary'));
    }
    card.append(line);
  });

  if (!cancelled) {
    const actions = el('div', null, 'actions');
    const employeeSelect = el('select');
    employeeSelect.append(option('', 'Choose employee'));
    const neededRoles = shift.requirements.map((r) => r.role);
    scheduleEmployees
      .filter((e) => (e.jobRoles || []).some((role) => neededRoles.includes(role)))
      .forEach((e) => employeeSelect.append(option(e.userId, `${e.name} (${e.jobRoles.join(', ')})`)));
    const roleSelect = el('select');
    neededRoles.forEach((role) => roleSelect.append(option(role, role)));
    const message = el('p', '', 'message');

    actions.append(
      employeeSelect,
      roleSelect,
      button('Assign', () => assign(shift.shiftId, employeeSelect.value, roleSelect.value, message)),
      button('Edit', () => startEditShift(shift), 'secondary'),
      button('Cancel shift', () => cancelShift(shift), 'danger')
    );
    card.append(actions, message);
  }
  return card;
}

async function assign(shiftId, userId, jobRole, message) {
  if (!userId) {
    showMessage(message, 'Choose an employee first.', 'error');
    return;
  }
  try {
    const result = await apiRequest(`/api/shifts/${shiftId}/assignments`, { method: 'POST', body: { userId, jobRole } });
    showMessage(globalMessage, `${result.name} assigned as ${result.jobRole}.`, 'success');
    await loadSchedule();
  } catch (error) {
    showMessage(message, error.message, 'error');
  }
}

async function unassign(shiftId, person) {
  try {
    await apiRequest(`/api/shifts/${shiftId}/assignments/${person.assignmentId}`, { method: 'DELETE' });
    showMessage(globalMessage, `${person.name} removed from the shift.`, 'success');
    await loadSchedule();
  } catch (error) {
    showMessage(globalMessage, error.message, 'error');
  }
}

async function cancelShift(shift) {
  if (!confirm(`Cancel the shift on ${niceDate(shift.date)} ${shift.startTime}-${shift.endTime}?`)) return;
  try {
    await apiRequest(`/api/shifts/${shift.shiftId}/cancel`, { method: 'PATCH' });
    showMessage(globalMessage, 'Shift cancelled.', 'success');
    await loadSchedule();
  } catch (error) {
    showMessage(globalMessage, error.message, 'error');
  }
}

scheduleWeek.addEventListener('change', () => loadSchedule().catch((e) => showMessage(globalMessage, e.message, 'error')));
document.querySelector('#schedule-prev').addEventListener('click', () => {
  scheduleWeek.value = addDaysTo(scheduleWeek.value || todayString(), -7);
  loadSchedule().catch((e) => showMessage(globalMessage, e.message, 'error'));
});
document.querySelector('#schedule-next').addEventListener('click', () => {
  scheduleWeek.value = addDaysTo(scheduleWeek.value || todayString(), 7);
  loadSchedule().catch((e) => showMessage(globalMessage, e.message, 'error'));
});

tabLoaders.schedule = async () => {
  if (!scheduleWeek.value) scheduleWeek.value = todayString();
  [scheduleRoles, scheduleEmployees] = await Promise.all([apiRequest('/api/job-roles'), apiRequest('/api/employees')]);
  showMessage(shiftFormMessage, '');
  resetShiftForm();
  await loadSchedule();
};

async function loadMyShifts() {
  const week = myWeek.value || todayString();
  const result = await apiRequest(`/api/shifts/mine?weekStart=${week}`);
  document.querySelector('#my-shifts-title').textContent =
    `Week ${niceDate(result.weekStart)} to ${niceDate(result.weekEnd)}: ${result.shifts.length} shift(s)`;
  myShiftsList.replaceChildren();
  if (result.shifts.length === 0) {
    myShiftsList.append(el('p', 'You have no shifts this week.', 'hint'));
  }
  result.shifts.forEach((shift) => {
    const card = el('article', null, 'card');
    card.append(
      el('h3', `${niceDate(shift.date)}  ${shift.startTime} - ${shift.endTime}`),
      el('p', `Job role: ${shift.jobRole}`)
    );
    myShiftsList.append(card);
  });
}

myWeek.addEventListener('change', () => loadMyShifts().catch((e) => showMessage(globalMessage, e.message, 'error')));
document.querySelector('#my-prev').addEventListener('click', () => {
  myWeek.value = addDaysTo(myWeek.value || todayString(), -7);
  loadMyShifts().catch((e) => showMessage(globalMessage, e.message, 'error'));
});
document.querySelector('#my-next').addEventListener('click', () => {
  myWeek.value = addDaysTo(myWeek.value || todayString(), 7);
  loadMyShifts().catch((e) => showMessage(globalMessage, e.message, 'error'));
});

tabLoaders['my-shifts'] = async () => {
  if (!myWeek.value) myWeek.value = todayString();
  await loadMyShifts();
};
