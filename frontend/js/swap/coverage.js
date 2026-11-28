requireUser();
const form = document.getElementById('coverage-form');
const content = document.getElementById('content');

function gapText(gap) {
  return `${escapeHtml(gap.jobRole)}: ${gap.assigned} of ${gap.required} assigned`;
}

function holidayText(coverage) {
  if (!coverage.holidaysAvailable) {
    return '<p class="muted">Public holiday information is not available right now.</p>';
  }
  if (coverage.holidays.length === 0) {
    return '<p class="muted">No public holidays this week.</p>';
  }
  const items = coverage.holidays.map((holiday) => `${escapeHtml(holiday.date)}: ${escapeHtml(holiday.name)}`);
  return `<p><strong>Public holidays this week</strong><br>${items.join('<br>')}</p>`;
}

function holidayBadge(shift) {
  return shift.holiday ? `<span class="status status-HOLIDAY">${escapeHtml(shift.holiday)}</span>` : '';
}

function render(coverage) {
  const summary = `<p>${coverage.totalShifts} shift(s) this week, ${coverage.uncoveredCount} short of staff.</p>`;
  if (coverage.uncoveredCount === 0) {
    content.innerHTML = summary + holidayText(coverage);
    return;
  }
  const rows = coverage.uncoveredShifts.map((shift) => `
    <tr>
      <td>${escapeHtml(shift.shiftId)}</td>
      <td>${formatShiftTime(shift)}</td>
      <td>${shift.gaps.map(gapText).join('<br>')}</td>
      <td>${holidayBadge(shift)}</td>
    </tr>`).join('');
  content.innerHTML = `${summary}${holidayText(coverage)}
    <table>
      <thead><tr><th>Shift</th><th>Time</th><th>Missing</th><th>Holiday</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();
  const weekStart = new FormData(form).get('weekStart');
  try {
    const coverage = await api('swap', `/coverage?weekStart=${encodeURIComponent(weekStart)}`);
    render(coverage);
  } catch (error) {
    content.innerHTML = '';
    showMessage(error.message, 'error');
  }
});