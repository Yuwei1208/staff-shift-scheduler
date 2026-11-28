const state = {
  token: sessionStorage.getItem('token'),
  user: null
};

const tabLoaders = {};

const loginSection = document.querySelector('#login-section');
const appSection = document.querySelector('#app-section');
const loginForm = document.querySelector('#login-form');
const loginMessage = document.querySelector('#login-message');
const userBox = document.querySelector('#user-box');
const userInfo = document.querySelector('#user-info');
const logoutButton = document.querySelector('#logout-button');
const globalMessage = document.querySelector('#global-message');
const tabButtons = document.querySelectorAll('#tabs button');

let turnstileWidgetId = null;

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(API_BASE_URL + path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });

  let body = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    body = await response.json();
  }

  if (response.status === 401 && state.user) {
    showLogin('Your session has expired. Please log in again.');
  }
  if (!response.ok) {
    throw new Error(body?.error?.message || `Request failed (${response.status})`);
  }
  return body;
}

function el(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, onClick, className) {
  const b = el('button', text, className);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function showMessage(element, text, type) {
  element.textContent = text;
  element.className = `message ${type || ''}`;
}

function option(value, text) {
  const o = el('option', text);
  o.value = value;
  return o;
}

function todayString() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysTo(date, days) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function niceDate(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}


function showLogin(message) {
  state.token = null;
  state.user = null;
  sessionStorage.removeItem('token');
  appSection.classList.add('hidden');
  userBox.classList.add('hidden');
  loginSection.classList.remove('hidden');
  showMessage(loginMessage, message || '', 'error');
}

function showApp() {
  loginSection.classList.add('hidden');
  appSection.classList.remove('hidden');
  userBox.classList.remove('hidden');
  userInfo.textContent = `${state.user.name} (${state.user.role})`;

  let first = null;
  tabButtons.forEach((tab) => {
    const allowed = tab.dataset.role === 'all' || tab.dataset.role === state.user.role;
    tab.classList.toggle('hidden', !allowed);
    if (allowed && !first) first = tab.dataset.tab;
  });
  openTab(first);
}

function openTab(name) {
  showMessage(globalMessage, '');
  tabButtons.forEach((tab) => tab.classList.toggle('active', tab.dataset.tab === name));
  document.querySelectorAll('.tab-page').forEach((page) => {
    page.classList.toggle('hidden', page.id !== `tab-${name}`);
  });
  if (tabLoaders[name]) {
    tabLoaders[name]().catch((error) => showMessage(globalMessage, error.message, 'error'));
  }
}

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();

  const turnstileToken = window.turnstile ? turnstile.getResponse(turnstileWidgetId) : '';
  if (!turnstileToken) {
    showMessage(loginMessage, 'Please wait for the bot check to finish.', 'error');
    return;
  }
  try {
    showMessage(loginMessage, 'Logging in...');
    const result = await apiRequest('/api/auth/login', {
      method: 'POST',
      headers: { 'X-Turnstile-Token': turnstileToken },
      body: {
        email: document.querySelector('#login-email').value.trim(),
        password: document.querySelector('#login-password').value
      }
    });
    state.token = result.token;
    state.user = result.user;
    sessionStorage.setItem('token', result.token);
    loginForm.reset();
    showMessage(loginMessage, '');
    showApp();
  } catch (error) {
    showMessage(loginMessage, error.message, 'error');
  } finally {
    if (window.turnstile) turnstile.reset(turnstileWidgetId);
  }
});

logoutButton.addEventListener('click', async () => {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } catch (error) {
    console.error(error);
  }
  showLogin('');
});

tabButtons.forEach((tab) => tab.addEventListener('click', () => openTab(tab.dataset.tab)));

window.addEventListener('DOMContentLoaded', async () => {
  if (window.turnstile) {
    turnstileWidgetId = turnstile.render('#turnstile-widget', { sitekey: TURNSTILE_SITE_KEY });
  }
  if (!state.token) {
    showLogin('');
    return;
  }
  try {
    state.user = await apiRequest('/api/auth/me');
    showApp();
  } catch (error) {
    showLogin('');
  }
});
