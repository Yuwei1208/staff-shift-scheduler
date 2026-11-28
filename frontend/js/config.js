const FLOCI_API = 'http://a5812909db.execute-api.localhost.floci.io:4566';
const isLocalDev = window.location.port === '8080';
const API_BASE_URL = isLocalDev ? 'http://localhost:3000' : FLOCI_API;

const TURNSTILE_SITE_KEY = '1x00000000000000000000AA';
