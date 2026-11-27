function rootPath(file) {
  return `${document.body.dataset.root || '.'}/${file}`;
}

function showMessage(text, type = 'success') {
  const box = document.getElementById('message');
  if (!box) return;
  box.textContent = text;
  box.className = `message ${type}`;
  box.hidden = false;
}

function clearMessage() {
  const box = document.getElementById('message');
  if (box) box.hidden = true;
}

function navLinks() {
  return Object.values(NAV_LINKS).flat();
}

function renderHeader() {
  const header = document.getElementById('site-header');
  if (!header) return;
  const links = navLinks()
    .map((link) => {
      const active = window.location.pathname.endsWith(link.href) ? ' class="active"' : '';
      return `<a href="${rootPath(link.href)}"${active}>${escapeHtml(link.label)}</a>`;
    })
    .join('');
  header.innerHTML = `
    <a class="brand" href="${rootPath('index.html')}">Staff Shift Scheduler</a>
    <nav>${links}</nav>
    <div class="account" id="account"></div>`;
}

renderHeader();
