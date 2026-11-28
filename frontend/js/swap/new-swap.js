requireUser();
const form = document.getElementById('swap-form');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();
  const body = Object.fromEntries(new FormData(form));
  try {
    const swap = await api('swap', '/swaps', { method: 'POST', body });
    form.reset();
    showMessage(`Request sent to ${swap.colleagueName}. Status: ${swap.status}.`);
  } catch (error) {
    showMessage(error.message, 'error');
  }
});