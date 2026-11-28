require('dotenv').config({ quiet: true });
const staffService = require('../services/staffService');

const managerPassword = process.env.SEED_MANAGER_PASSWORD;
const staffPassword = process.env.SEED_STAFF_PASSWORD;

const jobRoles = [
  { name: 'Cashier', minHeadcount: 2 },
  { name: 'Supervisor', minHeadcount: 1 },
  { name: 'Stock', minHeadcount: 1 }
];

const people = [
  { name: 'Mona Manager', email: 'manager@shiftscheduler.com', role: 'manager', jobRoles: ['Supervisor'], password: managerPassword },
  { name: 'Sara Ahmed', email: 'sara@shiftscheduler.com', role: 'staff', jobRoles: ['Cashier', 'Supervisor'], password: staffPassword },
  { name: 'Omar Khaled', email: 'omar@shiftscheduler.com', role: 'staff', jobRoles: ['Cashier'], password: staffPassword },
  { name: 'Laila Hassan', email: 'laila@shiftscheduler.com', role: 'staff', jobRoles: ['Cashier', 'Stock'], password: staffPassword }
];

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

async function main() {
  if (!managerPassword || managerPassword.length < 8 || !staffPassword || staffPassword.length < 8) {
    throw new Error('Set SEED_MANAGER_PASSWORD and SEED_STAFF_PASSWORD (8+ characters) in backend/.env');
  }
  for (const role of jobRoles) {
    const created = await staffService.createJobRole(role);
    console.log(created ? `job role ${role.name} created` : `job role ${role.name} already exists, skipping`);
  }
  for (const person of people) {
    if (await staffService.findUserByEmail(person.email)) {
      console.log(`${person.email} already exists, skipping`);
      continue;
    }
    const user = await staffService.createUser(person);

    if (person.email === 'sara@shiftscheduler.com') {
      await staffService.saveAvailability(user.userId, weekdays.map((day) => ({ day, start: '08:00', end: '22:00' })));
    }
    if (person.email === 'omar@shiftscheduler.com') {
      await staffService.saveAvailability(user.userId, weekdays.slice(0, 5).map((day) => ({ day, start: '09:00', end: '17:00' })));
    }
    console.log(`${person.email} created (${person.role})`);
  }
  console.log('Seed finished.');
}

main().catch((error) => {
  console.error('Seed failed:', error.message);
  process.exit(1);
});
