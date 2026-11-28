const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const roleForm = document.querySelector('#role-form');
const roleMessage = document.querySelector('#role-message');
const roleList = document.querySelector('#role-list');
const employeeForm = document.querySelector('#employee-form');
const employeeMessage = document.querySelector('#employee-message');
const employeeList = document.querySelector('#employee-list');
const employeeRoles = document.querySelector('#employee-roles');
const employeeSearch = document.querySelector('#employee-search');
const searchRole = document.querySelector('#search-role');
const coverageForm = document.querySelector('#coverage-form');
const coverageMessage = document.querySelector('#coverage-message');
const availabilityForm = document.querySelector('#availability-form');
const availabilityRows = document.querySelector('#availability-rows');
const availabilityMessage = document.querySelector('#availability-message');

let jobRolesCache = [];

async function loadJobRoles() {
  jobRolesCache = await apiRequest('/api/job-roles');
  roleList.replaceChildren();
  jobRolesCache.forEach((role) => {
    const row = el('tr');
    const minInput = el('input');
    minInput.type = 'number';
    minInput.min = 0;
    minInput.max = 50;
    minInput.value = role.minHeadcount;
    const actions = el('td');
    actions.append(
      button('Save', () => updateJobRole(role.name, minInput.value), 'small secondary'),
      ' ',
      button('Delete', () => deleteJobRole(role.name), 'small danger')
    );
    const minCell = el('td');
    minCell.append(minInput);
    row.append(el('td', role.name), minCell, actions);
    roleList.append(row);
  });

  employeeRoles.replaceChildren();
  jobRolesCache.forEach((role) => {
    const label = el('label');
    const box = el('input');
    box.type = 'checkbox';
    box.value = role.name;
    label.append(box, role.name);
    employeeRoles.append(label);
  });
  const selected = searchRole.value;
  searchRole.replaceChildren(option('', 'All roles'));
  jobRolesCache.forEach((role) => searchRole.append(option(role.name, role.name)));
  searchRole.value = selected;
}

roleForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await apiRequest('/api/job-roles', {
      method: 'POST',
      body: {
        name: document.querySelector('#role-name').value.trim(),
        minHeadcount: Number(document.querySelector('#role-min').value)
      }
    });
    roleForm.reset();
    showMessage(roleMessage, 'Job role added.', 'success');
    await loadJobRoles();
  } catch (error) {
    showMessage(roleMessage, error.message, 'error');
  }
});

async function updateJobRole(name, minHeadcount) {
  try {
    await apiRequest(`/api/job-roles/${encodeURIComponent(name)}`, { method: 'PATCH', body: { minHeadcount: Number(minHeadcount) } });
    showMessage(roleMessage, `${name} updated.`, 'success');
    await loadJobRoles();
  } catch (error) {
    showMessage(roleMessage, error.message, 'error');
  }
}

async function deleteJobRole(name) {
  if (!confirm(`Delete the job role ${name}?`)) return;
  try {
    await apiRequest(`/api/job-roles/${encodeURIComponent(name)}`, { method: 'DELETE' });
    showMessage(roleMessage, `${name} deleted.`, 'success');
    await loadJobRoles();
  } catch (error) {
    showMessage(roleMessage, error.message, 'error');
  }
}

async function loadEmployees() {
  const params = new URLSearchParams();
  const text = document.querySelector('#search-text').value.trim();
  if (text) params.set('search', text);
  if (searchRole.value) params.set('jobRole', searchRole.value);
  const employees = await apiRequest(`/api/employees?${params.toString()}`);

  employeeList.replaceChildren();
  if (employees.length === 0) {
    const row = el('tr');
    const cell = el('td', 'No employees match the search.');
    cell.colSpan = 5;
    row.append(cell);
    employeeList.append(row);
  }
  employees.forEach((employee) => {
    const row = el('tr');
    const actions = el('td');
    actions.append(
      button('Edit', () => startEditEmployee(employee), 'small secondary'),
      ' ',
      button('Delete', () => deleteEmployee(employee), 'small danger')
    );
    row.append(
      el('td', employee.name),
      el('td', employee.email),
      el('td', employee.role),
      el('td', (employee.jobRoles || []).join(', ') || '-'),
      actions
    );
    employeeList.append(row);
  });
}

function selectedRoles() {
  return [...employeeRoles.querySelectorAll('input:checked')].map((box) => box.value);
}

function resetEmployeeForm() {
  employeeForm.reset();
  document.querySelector('#employee-edit-id').value = '';
  document.querySelector('#employee-form-title').textContent = 'Add Employee';
  document.querySelector('#employee-submit').textContent = 'Add Employee';
  document.querySelector('#employee-email').disabled = false;
  document.querySelector('#employee-password').disabled = false;
  document.querySelector('#employee-cancel-edit').classList.add('hidden');
}

function startEditEmployee(employee) {
  document.querySelector('#employee-edit-id').value = employee.userId;
  document.querySelector('#employee-name').value = employee.name;
  document.querySelector('#employee-email').value = employee.email;
  document.querySelector('#employee-email').disabled = true;
  document.querySelector('#employee-password').value = '';
  document.querySelector('#employee-password').disabled = true;
  document.querySelector('#employee-type').value = employee.role;
  employeeRoles.querySelectorAll('input').forEach((box) => {
    box.checked = (employee.jobRoles || []).includes(box.value);
  });
  document.querySelector('#employee-form-title').textContent = `Edit ${employee.name}`;
  document.querySelector('#employee-submit').textContent = 'Save Changes';
  document.querySelector('#employee-cancel-edit').classList.remove('hidden');
  employeeForm.scrollIntoView({ behavior: 'smooth' });
}

document.querySelector('#employee-cancel-edit').addEventListener('click', resetEmployeeForm);

employeeForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const editId = document.querySelector('#employee-edit-id').value;
  const body = {
    name: document.querySelector('#employee-name').value.trim(),
    role: document.querySelector('#employee-type').value,
    jobRoles: selectedRoles()
  };
  try {
    if (editId) {
      await apiRequest(`/api/employees/${editId}`, { method: 'PUT', body });
      showMessage(employeeMessage, 'Employee updated.', 'success');
    } else {
      body.email = document.querySelector('#employee-email').value.trim();
      body.password = document.querySelector('#employee-password').value;
      await apiRequest('/api/employees', { method: 'POST', body });
      showMessage(employeeMessage, 'Employee added.', 'success');
    }
    resetEmployeeForm();
    await loadEmployees();
  } catch (error) {
    showMessage(employeeMessage, error.message, 'error');
  }
});

async function deleteEmployee(employee) {
  if (!confirm(`Remove ${employee.name}?`)) return;
  try {
    const result = await apiRequest(`/api/employees/${employee.userId}`, { method: 'DELETE' });
    showMessage(employeeMessage, result.message, 'success');
    await loadEmployees();
  } catch (error) {
    showMessage(employeeMessage, error.message, 'error');
  }
}

employeeSearch.addEventListener('submit', (event) => {
  event.preventDefault();
  loadEmployees().catch((error) => showMessage(employeeMessage, error.message, 'error'));
});

tabLoaders.employees = async () => {
  resetEmployeeForm();
  await loadJobRoles();
  await loadEmployees();
};

async function loadTeamAvailability() {
  const team = await apiRequest('/api/availability');
  const list = document.querySelector('#team-availability-list');
  list.replaceChildren();
  team.forEach((member) => {
    const row = el('tr');
    const slotsText = member.submitted
      ? member.slots.map((s) => `${s.day} ${s.start}-${s.end}`).join(', ')
      : 'Not submitted yet';
    const slotCell = el('td', slotsText, member.submitted ? '' : 'gap');
    row.append(el('td', member.name), el('td', member.jobRoles.join(', ') || '-'), slotCell);
    list.append(row);
  });
}

async function loadCoverage() {
  const from = document.querySelector('#coverage-from').value;
  const to = document.querySelector('#coverage-to').value;
  const result = await apiRequest(`/api/availability/coverage?from=${from}&to=${to}`);

  const summary = document.querySelector('#coverage-summary');
  summary.replaceChildren();
  summary.append(el('p', `${result.gaps.length} hour slot(s) are below the minimum headcount. Red cells show the problems.`));
  if (result.missingAvailability.length > 0) {
    summary.append(el('p', `No availability submitted: ${result.missingAvailability.map((p) => p.name).join(', ')}`, 'message error'));
  }

  const table = document.querySelector('#coverage-table');
  table.replaceChildren();
  const head = el('tr');
  head.append(el('th', 'Day'), el('th', 'Role (min)'));
  for (let hour = result.fromHour; hour < result.toHour; hour += 1) {
    head.append(el('th', `${String(hour).padStart(2, '0')}:00`));
  }
  table.append(head);

  DAY_NAMES.forEach((day) => {
    result.roles.forEach((role) => {
      const row = el('tr');
      row.append(el('td', day), el('td', `${role.name} (${role.minHeadcount})`));
      result.grid.filter((cell) => cell.day === day).forEach((cell) => {
        const count = cell.counts[role.name];
        row.append(el('td', String(count), count < role.minHeadcount ? 'gap' : ''));
      });
      table.append(row);
    });
  });
}

coverageForm.addEventListener('submit', (event) => {
  event.preventDefault();
  showMessage(coverageMessage, '');
  loadCoverage().catch((error) => showMessage(coverageMessage, error.message, 'error'));
});

tabLoaders['team-availability'] = async () => {
  await loadTeamAvailability();
  await loadCoverage();
};

function addSlotRow(slot = { day: 'Mon', start: '09:00', end: '17:00' }) {
  const row = el('div', null, 'slot-row');
  const day = el('select');
  DAY_NAMES.forEach((name) => day.append(option(name, name)));
  day.value = slot.day;
  const start = el('input');
  start.type = 'time';
  start.value = slot.start;
  const end = el('input');
  end.type = 'time';
  end.value = slot.end;
  row.append(day, start, el('span', 'to'), end, button('Remove', () => row.remove(), 'small secondary'));
  availabilityRows.append(row);
}

document.querySelector('#add-slot').addEventListener('click', () => addSlotRow());

availabilityForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const slots = [...availabilityRows.querySelectorAll('.slot-row')].map((row) => {
    const [day, start, end] = row.querySelectorAll('select, input');
    return { day: day.value, start: start.value, end: end.value };
  });
  try {
    await apiRequest('/api/availability/me', { method: 'PUT', body: { slots } });
    showMessage(availabilityMessage, 'Availability saved.', 'success');
  } catch (error) {
    showMessage(availabilityMessage, error.message, 'error');
  }
});

tabLoaders['my-availability'] = async () => {
  showMessage(availabilityMessage, '');
  const availability = await apiRequest('/api/availability/me');
  availabilityRows.replaceChildren();
  availability.slots.forEach((slot) => addSlotRow(slot));
  if (availability.slots.length === 0) {
    showMessage(availabilityMessage, 'You have not submitted your availability yet.', 'error');
  }
};
