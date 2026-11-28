const swapForm = document.querySelector('#swap-form');
const swapMessage = document.querySelector('#swap-message');
const swapWeek = document.querySelector('#swap-week');
const swapShift = document.querySelector('#swap-shift');
const swapColleague = document.querySelector('#swap-colleague');
const swapStatusFilter = document.querySelector('#swap-status-filter');
const swapAdminMessage = document.querySelector('#swap-admin-message');
const uncoveredWeek = document.querySelector('#uncovered-week');

let myWeekShifts = [];
let colleagues = [];

const STATUS_TEXT = {
  PendingColleague: 'Waiting for colleague',
  PendingManager: 'Waiting for manager',
  Approved: 'Approved',
  Rejected: 'Rejected by manager',
  Declined: 'Declined by colleague',
  Cancelled: 'Cancelled'
};

function statusBadge(status) {
  let type = 'wait';
  if (status === 'Approved') type = 'good';
  if (status === 'Rejected' || status === 'Declined' || status === 'Cancelled') type = 'bad';
  return el('span', STATUS_TEXT[status] || status, `status ${type}`);
}

function swapCard(swap, buttons) {
  const card = el('article', null, 'card');
  const title = el('h3', swap.shift
    ? `${niceDate(swap.shift.date)}  ${swap.shift.startTime} - ${swap.shift.endTime} (${swap.jobRole}) `
    : `Shift removed (${swap.jobRole}) `);
  title.append(statusBadge(swap.status));
  card.append(title, el('p', `${swap.fromName} asks ${swap.toName} to take this shift.`));
  if (swap.reason) card.append(el('p', `Reason: ${swap.reason}`));
  card.append(el('p', `Requested: ${new Date(swap.createdAt).toLocaleString('en-GB')}`, 'hint'));
  if (buttons.length > 0) {
    const actions = el('div', null, 'actions');
    actions.append(...buttons);
    card.append(actions);
  }
  return card;
}

function fillColleagues() {
  const shift = myWeekShifts.find((s) => s.assignmentId === swapShift.value);
  swapColleague.replaceChildren(option('', 'Choose colleague'));
  colleagues
    .filter((c) => !shift || c.jobRoles.includes(shift.jobRole))
    .forEach((c) => swapColleague.append(option(c.userId, `${c.name} (${c.jobRoles.join(', ')})`)));
}

async function loadMyWeekShifts() {
  const result = await apiRequest(`/api/shifts/mine?weekStart=${swapWeek.value || todayString()}`);
  myWeekShifts = result.shifts.filter((s) => s.date >= todayString());
  swapShift.replaceChildren(option('', myWeekShifts.length ? 'Choose shift' : 'No upcoming shifts this week'));
  myWeekShifts.forEach((s) => swapShift.append(option(s.assignmentId, `${niceDate(s.date)} ${s.startTime}-${s.endTime} (${s.jobRole})`)));
  fillColleagues();
}

swapWeek.addEventListener('change', () => loadMyWeekShifts().catch((e) => showMessage(swapMessage, e.message, 'error')));
swapShift.addEventListener('change', fillColleagues);

swapForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await apiRequest('/api/swaps', {
      method: 'POST',
      body: {
        assignmentId: swapShift.value,
        toUserId: swapColleague.value,
        reason: document.querySelector('#swap-reason').value.trim()
      }
    });
    showMessage(swapMessage, 'Swap request sent. Your colleague must accept it first.', 'success');
    document.querySelector('#swap-reason').value = '';
    await loadMySwaps();
  } catch (error) {
    showMessage(swapMessage, error.message, 'error');
  }
});

async function loadMySwaps() {
  const swaps = await apiRequest('/api/swaps');
  const received = document.querySelector('#swaps-received');
  const sent = document.querySelector('#swaps-sent');
  received.replaceChildren();
  sent.replaceChildren();

  swaps.filter((s) => s.toUserId === state.user.userId).forEach((swap) => {
    const buttons = swap.status === 'PendingColleague'
      ? [button('Accept', () => respond(swap.swapId, 'accept')), button('Decline', () => respond(swap.swapId, 'decline'), 'danger')]
      : [];
    received.append(swapCard(swap, buttons));
  });
  swaps.filter((s) => s.fromUserId === state.user.userId).forEach((swap) => {
    const buttons = ['PendingColleague', 'PendingManager'].includes(swap.status)
      ? [button('Cancel request', () => cancelSwap(swap.swapId), 'secondary')]
      : [];
    sent.append(swapCard(swap, buttons));
  });
  if (!received.children.length) received.append(el('p', 'Nobody has asked you to take a shift.', 'hint'));
  if (!sent.children.length) sent.append(el('p', 'You have not sent any swap requests.', 'hint'));
}

async function respond(swapId, decision) {
  try {
    await apiRequest(`/api/swaps/${swapId}/respond`, { method: 'PATCH', body: { decision } });
    showMessage(swapMessage, decision === 'accept' ? 'Accepted. The manager must approve it now.' : 'Request declined.', 'success');
    await loadMySwaps();
  } catch (error) {
    showMessage(swapMessage, error.message, 'error');
  }
}

async function cancelSwap(swapId) {
  try {
    await apiRequest(`/api/swaps/${swapId}/cancel`, { method: 'PATCH' });
    showMessage(swapMessage, 'Request cancelled.', 'success');
    await loadMySwaps();
  } catch (error) {
    showMessage(swapMessage, error.message, 'error');
  }
}

tabLoaders['my-swaps'] = async () => {
  showMessage(swapMessage, '');
  if (!swapWeek.value) swapWeek.value = todayString();
  colleagues = await apiRequest('/api/colleagues');
  await loadMyWeekShifts();
  await loadMySwaps();
};

async function loadSwapAdmin() {
  const status = swapStatusFilter.value;
  const swaps = await apiRequest(`/api/swaps${status ? `?status=${status}` : ''}`);
  const list = document.querySelector('#swap-admin-list');
  list.replaceChildren();
  if (swaps.length === 0) list.append(el('p', 'No swap requests with this status.', 'hint'));
  swaps.forEach((swap) => {
    const buttons = swap.status === 'PendingManager'
      ? [button('Approve', () => decide(swap.swapId, 'approve')), button('Reject', () => decide(swap.swapId, 'reject'), 'danger')]
      : [];
    list.append(swapCard(swap, buttons));
  });
}

async function decide(swapId, decision) {
  try {
    await apiRequest(`/api/swaps/${swapId}/decision`, { method: 'PATCH', body: { decision } });
    showMessage(swapAdminMessage, decision === 'approve' ? 'Approved. The schedule was updated.' : 'Request rejected.', 'success');
    await loadSwapAdmin();
    await loadUncovered();
  } catch (error) {
    showMessage(swapAdminMessage, error.message, 'error');
  }
}

swapStatusFilter.addEventListener('change', () => loadSwapAdmin().catch((e) => showMessage(swapAdminMessage, e.message, 'error')));

async function loadUncovered() {
  const result = await apiRequest(`/api/coverage/uncovered?weekStart=${uncoveredWeek.value || todayString()}`);
  const summary = document.querySelector('#uncovered-summary');
  summary.replaceChildren(el('p',
    `Week ${niceDate(result.weekStart)} to ${niceDate(result.weekEnd)}: ${result.uncoveredShifts} of ${result.totalShifts} shift(s) are short, ${result.missingPositions} position(s) missing.`,
    result.uncoveredShifts > 0 ? 'message error' : 'message success'));

  const list = document.querySelector('#uncovered-list');
  list.replaceChildren();
  result.shifts.forEach((shift) => {
    const card = el('article', null, 'card warning');
    card.append(el('h3', `${niceDate(shift.date)}  ${shift.startTime} - ${shift.endTime}`));
    shift.shortages.forEach((s) => card.append(el('p', `${s.role}: ${s.assigned} of ${s.required} assigned, ${s.missing} missing`)));
    if (shift.pendingSwaps > 0) card.append(el('p', `${shift.pendingSwaps} swap request(s) pending for this shift`, 'hint'));
    list.append(card);
  });
}

document.querySelector('#uncovered-check').addEventListener('click', () => loadUncovered().catch((e) => showMessage(swapAdminMessage, e.message, 'error')));

tabLoaders['swap-admin'] = async () => {
  showMessage(swapAdminMessage, '');
  if (!uncoveredWeek.value) uncoveredWeek.value = todayString();
  await loadUncovered();
  await loadSwapAdmin();
};
