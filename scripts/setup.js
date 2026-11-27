const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const services = require('./services');

for (const name of services) {
  const dir = path.join(__dirname, '..', 'services', name);
  console.log(`\n== ${name}`);
  execSync('npm install', { cwd: dir, stdio: 'inherit' });
  const envFile = path.join(dir, '.env');
  if (!fs.existsSync(envFile)) {
    fs.copyFileSync(path.join(dir, '.env.example'), envFile);
    console.log('Created .env from .env.example');
  }
}

console.log('\nDone. Put the team JWT_SECRET in every services/*/.env, then run: npm run dev');
