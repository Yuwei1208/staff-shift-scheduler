const swapForm = document.querySelector('#swap-form');
const swapMessage = document.querySelector('#swap-message');
const swapWeek = document.querySelector('#swap-week');
const swapShift = document.querySelector('#swap-shift');
const swapColleague = document.querySelector('#swap-colleague');
const swapColleagueShift = document.querySelector('#swap-colleague-shift');
const swapStatusFilter = document.querySelector('#swap-status-filter');
const swapAdminMessage = document.querySelector('#swap-admin-message');
const uncoveredWeek = document.querySelector('#uncovered-week');

let colleagues = [];

const STATUS_TEXT = {
  PENDING: 'Waiting for colleague',
  ACCEPTED: 'Waiting for manager',
  APPROVED: 'Approved',
  REJECTED: 'Rejected by manager',
  DECLINED: 'Declined by colleague',
  WITHDRAWN: 'Withdrawn'
};

function statusBadge(status) {
  let type = 'wait';
  if (status === 'APPROVED') type = 'good';
  if (status === 'REJECTED' || status === 'DECLINED' || status === 'WITHDRAWN') type = 'bad';
  return el('span', STATUS_TEXT[status] || status, `status ${type}`);
}

function shiftText(shift) {
  return `${niceDate(shift.date)} ${shift.startTime}-${shift.endTime} (${shift.jobRole})`;
}

function swapCard(swap, buttons) {
  const card = el('article', null, 'card');
  const title = el('h3', `${swap.requesterName} and ${swap.colleagueName} `);
  title.append(statusBadge(swap.status));
  card.append(
    title,
    el('p', `${swap.requesterName} gives: ${shiftText(swap.requesterShift)}`),
    el('p', `${swap.colleagueName} gives: ${shiftText(swap.colleagueShift)}`)
  );
  if (swap.reason) card.append(el('p', `Reason: ${swap.reason}`));
  if (swap.reviewNote) card.append(el('p', `Manager note: ${swap.reviewNote}`));
  card.append(el('p', `Requested: ${new Date(swap.createdAt).toLocaleString('en-GB')}`, 'hint'));
  if (buttons.length > 0) {
    const actions = el('div', null, 'actions');
    actions.append(...buttons);
    card.append(actions);
  }
  return card;
}

async function loadMyWeekShifts() {
  const result = await apiRequest(`/api/shifts/mine?weekStart=${swapWeek.value || todayString()}`);
  const shifts = result.shifts.filter((s) => s.date >= todayString());
  swapShift.replaceChildren(option('', shifts.length ? 'Choose shift' : 'No upcoming shifts this week'));
  shifts.forEach((s) => swapShift.append(option(s.shiftId, shiftText(s))));
}

// the second dropdown depends on which colleague and which week is picked
async function loadColleagueShifts() {
  swapColleagueShift.replaceChildren(option('', 'Choose a colleague first'));
  if (!swapColleague.value) return;
  const result = await apiRequest(`/api/swaps/options?colleagueId=${encodeURIComponent(swapColleague.value)}&weekStart=${swapWeek.value || todayString()}`);
  swapColleagueShift.replaceChildren(option('', result.shifts.length ? 'Choose their shift' : `${result.name} has no upcoming shifts this week`));
  result.shifts.forEach((s) => swapColleagueShift.append(option(s.shiftId, shiftText(s))));
}

function showError(target) {
  return (error) => showMessage(target, error.message, 'error');
}

swapWeek.addEventListener('change', () => {
  Promise.all([loadMyWeekShifts(), loadColleagueShifts()]).catch(showError(swapMessage));
});
swapColleague.addEventListener('change', () => loadColleagueShifts().catch(showError(swapMessage)));

swapForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const swap = await apiRequest('/api/swaps', {
      method: 'POST',
      body: {
        requesterShiftId: swapShift.value,
        colleagueId: swapColleague.value,
        colleagueShiftId: swapColleagueShift.value,
        reason: document.querySelector('#swap-reason').value.trim()
      }
    });
    showMessage(swapMessage, `Request sent to ${swap.colleagueName}. They have to accept it first.`, 'success');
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

  // requests sent to me: I can only answer while they are PENDING
  swaps.filter((s) => s.colleagueId === state.user.userId).forEach((swap) => {
    const buttons = swap.status === 'PENDING'
      ? [button('Accept', () => respond(swap.swapId, 'ACCEPT')), button('Decline', () => respond(swap.swapId, 'DECLINE'), 'danger')]
      : [];
    received.append(swapCard(swap, buttons));
  });
  swaps.filter((s) => s.requesterId === state.user.userId).forEach((swap) => {
    const buttons = ['PENDING', 'ACCEPTED'].includes(swap.status)
      ? [button('Withdraw', () => withdraw(swap.swapId), 'secondary')]
      : [];
    sent.append(swapCard(swap, buttons));
  });
  if (!received.children.length) received.append(el('p', 'Nobody has sent you a swap request.', 'hint'));
  if (!sent.children.length) sent.append(el('p', 'You have not sent any swap requests.', 'hint'));
}

async function respond(swapId, decision) {
  try {
    await apiRequest(`/api/swaps/${swapId}/respond`, { method: 'PATCH', body: { decision } });
    showMessage(swapMessage, decision === 'ACCEPT' ? 'Accepted. The manager has to approve it now.' : 'Request declined.', 'success');
    await loadMySwaps();
  } catch (error) {
    showMessage(swapMessage, error.message, 'error');
  }
}

async function withdraw(swapId) {
  try {
    await apiRequest(`/api/swaps/${swapId}/cancel`, { method: 'PATCH' });
    showMessage(swapMessage, 'Request withdrawn.', 'success');
    await loadMySwaps();
  } catch (error) {
    showMessage(swapMessage, error.message, 'error');
  }
}

tabLoaders['my-swaps'] = async () => {
  showMessage(swapMessage, '');
  if (!swapWeek.value) swapWeek.value = todayString();
  colleagues = await apiRequest('/api/colleagues');
  swapColleague.replaceChildren(option('', 'Choose colleague'));
  colleagues.forEach((c) => swapColleague.append(option(c.userId, `${c.name} (${c.jobRoles.join(', ')})`)));
  await loadMyWeekShifts();
  await loadColleagueShifts();
  await loadMySwaps();
};

async function loadSwapAdmin() {
  const status = swapStatusFilter.value;
  const swaps = await apiRequest(`/api/swaps${status ? `?status=${status}` : ''}`);
  const list = document.querySelector('#swap-admin-list');
  list.replaceChildren();
  if (swaps.length === 0) list.append(el('p', 'No swap requests with this status.', 'hint'));
  swaps.forEach((swap) => {
    // Approve/Reject only show up after the colleague has accepted
    const buttons = swap.status === 'ACCEPTED'
      ? [button('Approve', () => decide(swap.swapId, 'APPROVE')), button('Reject', () => decide(swap.swapId, 'REJECT'), 'danger')]
      : [];
    list.append(swapCard(swap, buttons));
  });
}

async function decide(swapId, decision) {
  try {
    await apiRequest(`/api/swaps/${swapId}/decision`, { method: 'PATCH', body: { decision } });
    showMessage(swapAdminMessage, decision === 'APPROVE' ? 'Approved. Both schedules were updated.' : 'Request rejected.', 'success');
    await loadSwapAdmin();
    await loadUncovered();
  } catch (error) {
    showMessage(swapAdminMessage, error.message, 'error');
  }
}

swapStatusFilter.addEventListener('change', () => loadSwapAdmin().catch(showError(swapAdminMessage)));

async function loadUncovered() {
  const result = await apiRequest(`/api/coverage/uncovered?weekStart=${uncoveredWeek.value || todayString()}`);
  const summary = document.querySelector('#uncovered-summary');
  summary.replaceChildren(el('p',
    `Week ${niceDate(result.weekStart)} to ${niceDate(result.weekEnd)}: ${result.uncoveredCount} of ${result.totalShifts} shift(s) are short, ${result.missingPositions} position(s) missing.`,
    result.uncoveredCount > 0 ? 'message error' : 'message success'));

  const list = document.querySelector('#uncovered-list');
  list.replaceChildren();
  result.shifts.forEach((shift) => {
    const card = el('article', null, 'card warning');
    card.append(el('h3', `${niceDate(shift.date)}  ${shift.startTime} - ${shift.endTime}`));
    shift.gaps.forEach((gap) => card.append(el('p', `${gap.jobRole}: ${gap.assigned} of ${gap.required} assigned, ${gap.missing} missing`)));
    list.append(card);
  });
}

document.querySelector('#uncovered-check').addEventListener('click', () => loadUncovered().catch(showError(swapAdminMessage)));

tabLoaders['swap-admin'] = async () => {
  showMessage(swapAdminMessage, '');
  if (!uncoveredWeek.value) uncoveredWeek.value = todayString();
  await loadUncovered();
  await loadSwapAdmin();
};
