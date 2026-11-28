const jwt = require('jsonwebtoken');
const config = require('../src/config');

const testUsers = [
  { employeeId: 'emp_001', role: 'employee', name: 'Ali Hassan' },
  { employeeId: 'emp_002', role: 'employee', name: 'Sara Ahmed' },
  { employeeId: 'emp_009', role: 'manager', name: 'Omar Khaled' }
];

for (const user of testUsers) {
  const token = jwt.sign(user, config.jwtSecret, { algorithm: 'HS256', expiresIn: '8h' });
  console.log(`${user.name} (${user.role}):`);
  console.log(token);
  console.log('');
}