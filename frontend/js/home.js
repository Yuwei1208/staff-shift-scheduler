const links = navLinks();

document.getElementById('home-links').innerHTML = links.length
  ? links.map((link) => `<a class="card link-card" href="${rootPath(link.href)}">${escapeHtml(link.label)}</a>`).join('')
  : '<p class="muted">No pages yet.</p>';
