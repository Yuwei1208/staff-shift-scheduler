const { HttpError } = require('../errors');

async function callService(serviceName, baseUrl, path, { method = 'GET', body, authorization } = {}) {
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: authorization },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new HttpError(502, `${serviceName} service is not reachable`);
  }

  const data = await response.json().catch(() => ({}));
  if (method === 'GET' && response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new HttpError(response.status, data.message || `${serviceName} service failed`);
  }
  return data;
}

module.exports = { callService };