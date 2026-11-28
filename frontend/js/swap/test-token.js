const form = document.getElementById('token-form');

function showCurrentUser() {
  const user = currentUser();
  if (user) {
    showMessage(`Using the token of ${user.name} (${user.role}, ${user.employeeId}).`);
  } else {
    showMessage('No token saved.', 'error');
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const token = new FormData(form).get('token').trim();
  localStorage.setItem('token', token);
  form.reset();
  showCurrentUser();
});

document.getElementById('clear-token').addEventListener('click', () => {
  localStorage.removeItem('token');
  showCurrentUser();
});

showCurrentUser();