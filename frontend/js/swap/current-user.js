function currentUser() {
  const token = localStorage.getItem('token');
  if (!token) return null;
  try {
    const payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(payload));
  } catch {
    return null;
  }
}

function requireUser() {
  const user = currentUser();
  if (!user) {
    showMessage('No login token found. Open the Test token page first.', 'error');
    return null;
  }
  const who = document.getElementById('who');
  if (who) who.textContent = `Signed in as ${user.name} (${user.role})`;
  return user;
}

function formatShiftTime(shift) {
  const zone = { timeZone: 'Africa/Cairo' };
  const day = new Date(shift.start).toLocaleDateString('en-GB', { ...zone, weekday: 'short', day: 'numeric', month: 'short' });
  const start = new Date(shift.start).toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' });
  const end = new Date(shift.end).toLocaleTimeString('en-GB', { ...zone, hour: '2-digit', minute: '2-digit' });
  return `${day}, ${start}-${end}`;
}