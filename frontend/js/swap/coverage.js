requireUser();
const form = document.getElementById('coverage-form');
const content = document.getElementById('content');

function gapText(gap) {
  return `${escapeHtml(gap.jobRole)}: ${gap.assigned} of ${gap.required} assigned`;
}

function render(coverage) {
  const summary = `<p>${coverage.totalShifts} shift(s) this week, ${coverage.uncoveredCount} short of staff.</p>`;
  if (coverage.uncoveredCount === 0) {
    content.innerHTML = summary;
    return;
  }
  const rows = coverage.uncoveredShifts.map((shift) => `
    <tr>
      <td>${escapeHtml(shift.shiftId)}</td>
      <td>${formatShiftTime(shift)}</td>
      <td>${shift.gaps.map(gapText).join('<br>')}</td>
    </tr>`).join('');
  content.innerHTML = `${summary}
    <table>
      <thead><tr><th>Shift</th><th>Time</th><th>Missing</th></tr></thead>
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