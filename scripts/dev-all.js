const { spawn } = require('node:child_process');
const path = require('node:path');
const services = require('./services');
const startFrontend = require('./serve-frontend');

const COLORS = ['\x1b[36m', '\x1b[35m', '\x1b[33m'];
const RESET = '\x1b[0m';

services.forEach((name, index) => {
  const prefix = `${COLORS[index]}[${name}]${RESET} `;
  const child = spawn('npm run dev', {
    cwd: path.join(__dirname, '..', 'services', name),
    shell: true
  });
  const print = (stream) => (data) => {
    data.toString().split(/\r?\n/).filter(Boolean).forEach((line) => stream.write(`${prefix}${line}\n`));
  };
  child.stdout.on('data', print(process.stdout));
  child.stderr.on('data', print(process.stderr));
  child.on('exit', (code) => console.log(`${prefix}stopped (exit code ${code})`));
});

startFrontend(8080);
