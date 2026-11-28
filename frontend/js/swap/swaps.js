const user = requireUser();
const statusFilter = document.getElementById('status-filter');
const content = document.getElementById('content');

function shiftCell(name, shiftId, shift) {
  return `${escapeHtml(name)}<br>
    <span class="muted">${escapeHtml(shiftId)} · ${escapeHtml(shift.jobRole)}<br>
    ${formatShiftTime(shift)}</span>`;
}

function reasonCell(swap) {
  const reason = escapeHtml(swap.reason || '');
  if (!swap.reviewNote) return reason;
  return `${reason}<br><span class="muted">Manager: ${escapeHtml(swap.reviewNote)}</span>`;
}

function actionButton(swapId, label, action, decision, style = '') {
  return `<button class="${style}" data-swap-id="${escapeHtml(swapId)}" data-action="${action}" data-decision="${decision}">${label}</button>`;
}

function actionsFor(swap) {
  const buttons = [];
  if (swap.status === 'PENDING' && swap.colleagueId === user.employeeId) {
    buttons.push(actionButton(swap.swapId, 'Accept', 'respond', 'ACCEPT'));
    buttons.push(actionButton(swap.swapId, 'Decline', 'respond', 'DECLINE', 'secondary'));
  }
  if (swap.status === 'ACCEPTED' && user.role === 'manager') {
    buttons.push(actionButton(swap.swapId, 'Approve', 'review', 'APPROVE'));
    buttons.push(actionButton(swap.swapId, 'Reject', 'review', 'REJECT', 'danger'));
  }
  if (['PENDING', 'ACCEPTED'].includes(swap.status) && swap.requesterId === user.employeeId) {
    buttons.push(actionButton(swap.swapId, 'Withdraw', 'withdraw', '', 'secondary'));
  }
  return buttons.join('');
}

function render(swaps) {
  if (swaps.length === 0) {
    content.innerHTML = '<p class="muted">No swap requests.</p>';
    return;
  }
  const rows = swaps.map((swap) => `
    <tr>
      <td>${shiftCell(swap.requesterName, swap.requesterShiftId, swap.requesterShift)}</td>
      <td>${shiftCell(swap.colleagueName, swap.colleagueShiftId, swap.colleagueShift)}</td>
      <td>${reasonCell(swap)}</td>
      <td><span class="status status-${escapeHtml(swap.status)}">${escapeHtml(swap.status)}</span></td>
      <td><div class="actions">${actionsFor(swap)}</div></td>
    </tr>`).join('');
  content.innerHTML = `
    <table>
      <thead><tr><th>Asked by</th><th>Asked to</th><th>Reason</th><th>Status</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

async function loadSwaps() {
  const query = statusFilter.value ? `?status=${encodeURIComponent(statusFilter.value)}` : '';
  try {
    const { swaps } = await api('swap', `/swaps${query}`);
    render(swaps);
  } catch (error) {
    content.innerHTML = '';
    showMessage(error.message, 'error');
  }
}

async function runAction(button) {
  const { swapId, action, decision } = button.dataset;
  if (action === 'respond') {
    await api('swap', `/swaps/${swapId}/respond`, { method: 'PATCH', body: { decision } });
    return decision === 'ACCEPT' ? 'You accepted the swap.' : 'You declined the swap.';
  }
  if (action === 'review') {
    const note = decision === 'REJECT' ? prompt('Reason for rejecting (optional)') || '' : '';
    await api('swap', `/swaps/${swapId}/review`, { method: 'PATCH', body: { decision, note } });
    return decision === 'APPROVE' ? 'Swap approved. The schedule has been updated.' : 'Swap rejected.';
  }
  if (!confirm('Withdraw this swap request?')) return null;
  await api('swap', `/swaps/${swapId}`, { method: 'DELETE' });
  return 'Swap request withdrawn.';
}

content.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  clearMessage();
  button.disabled = true;
  try {
    const text = await runAction(button);
    if (text) showMessage(text);
    await loadSwaps();
  } catch (error) {
    button.disabled = false;
    showMessage(error.message, 'error');
  }
});

statusFilter.addEventListener('change', () => {
  clearMessage();
  loadSwaps();
});

if (user) {
  loadSwaps();
}