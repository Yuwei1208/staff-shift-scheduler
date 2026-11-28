const employees = [
  { employeeId: 'emp_001', name: 'Ali Hassan', email: 'ali@example.com', jobRoles: ['Cashier'], active: true },
  { employeeId: 'emp_002', name: 'Sara Ahmed', email: 'sara@example.com', jobRoles: ['Cashier', 'Supervisor'], active: true },
  { employeeId: 'emp_003', name: 'Mona Adel', email: 'mona@example.com', jobRoles: ['Cashier'], active: true },
  { employeeId: 'emp_004', name: 'Karim Fathy', email: 'karim@example.com', jobRoles: ['Supervisor'], active: true },
  { employeeId: 'emp_005', name: 'Youssef Nabil', email: 'youssef@example.com', jobRoles: ['Cashier'], active: false },
  { employeeId: 'emp_009', name: 'Omar Khaled', email: 'omar@example.com', jobRoles: ['Supervisor'], active: true }
];

const availability = {
  emp_001: [
    { dayOfWeek: 'MON', start: '07:00', end: '17:00' },
    { dayOfWeek: 'WED', start: '12:00', end: '23:00' },
    { dayOfWeek: 'THU', start: '07:00', end: '17:00' }
  ],
  emp_002: [
    { dayOfWeek: 'MON', start: '07:00', end: '23:00' },
    { dayOfWeek: 'TUE', start: '07:00', end: '17:00' },
    { dayOfWeek: 'WED', start: '13:00', end: '23:00' }
  ],
  emp_003: [
    { dayOfWeek: 'MON', start: '07:00', end: '23:00' },
    { dayOfWeek: 'TUE', start: '07:00', end: '17:00' },
    { dayOfWeek: 'WED', start: '13:00', end: '23:00' }
  ],
  emp_004: [
    { dayOfWeek: 'MON', start: '07:00', end: '17:00' },
    { dayOfWeek: 'THU', start: '07:00', end: '17:00' }
  ],
  emp_005: [
    { dayOfWeek: 'THU', start: '07:00', end: '23:00' }
  ],
  emp_009: []
};

const shifts = [
  {
    shiftId: 'shift_001',
    start: '2026-11-02T08:00:00+02:00',
    end: '2026-11-02T16:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 1 }],
    assignments: [{ employeeId: 'emp_001', jobRole: 'Cashier' }]
  },
  {
    shiftId: 'shift_101',
    start: '2026-12-07T08:00:00+02:00',
    end: '2026-12-07T16:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 2 }, { jobRole: 'Supervisor', count: 1 }],
    assignments: [
      { employeeId: 'emp_001', jobRole: 'Cashier' },
      { employeeId: 'emp_003', jobRole: 'Cashier' },
      { employeeId: 'emp_004', jobRole: 'Supervisor' }
    ]
  },
  {
    shiftId: 'shift_102',
    start: '2026-12-07T16:00:00+02:00',
    end: '2026-12-07T23:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 2 }],
    assignments: [{ employeeId: 'emp_002', jobRole: 'Cashier' }]
  },
  {
    shiftId: 'shift_103',
    start: '2026-12-07T18:00:00+02:00',
    end: '2026-12-07T23:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 1 }],
    assignments: [{ employeeId: 'emp_003', jobRole: 'Cashier' }]
  },
  {
    shiftId: 'shift_201',
    start: '2026-12-08T08:00:00+02:00',
    end: '2026-12-08T16:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 1 }, { jobRole: 'Supervisor', count: 1 }],
    assignments: [{ employeeId: 'emp_002', jobRole: 'Cashier' }]
  },
  {
    shiftId: 'shift_202',
    start: '2026-12-09T14:00:00+02:00',
    end: '2026-12-09T22:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 2 }],
    assignments: [
      { employeeId: 'emp_002', jobRole: 'Cashier' },
      { employeeId: 'emp_003', jobRole: 'Cashier' }
    ]
  },
  {
    shiftId: 'shift_301',
    start: '2026-12-10T08:00:00+02:00',
    end: '2026-12-10T16:00:00+02:00',
    requirements: [{ jobRole: 'Supervisor', count: 1 }],
    assignments: [{ employeeId: 'emp_004', jobRole: 'Supervisor' }]
  },
  {
    shiftId: 'shift_302',
    start: '2026-12-10T16:00:00+02:00',
    end: '2026-12-10T23:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 1 }],
    assignments: [{ employeeId: 'emp_005', jobRole: 'Cashier' }]
  },
    {
    shiftId: 'shift_401',
    start: '2027-01-07T08:00:00+02:00',
    end: '2027-01-07T16:00:00+02:00',
    requirements: [{ jobRole: 'Cashier', count: 2 }],
    assignments: [{ employeeId: 'emp_003', jobRole: 'Cashier' }]
  }
];

module.exports = { employees, availability, shifts };