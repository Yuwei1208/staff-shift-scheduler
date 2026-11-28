require('dotenv').config({ quiet: true });

const { createApp } = require('./app');
const staffRoutes = require('./routes/staffRoutes');
const shiftRoutes = require('./routes/shiftRoutes');
const swapRoutes = require('./routes/swapRoutes');

const app = createApp([staffRoutes, shiftRoutes, swapRoutes]);
const PORT = Number(process.env.PORT) || 3000;

app.listen(PORT, () => {
  console.log(`Staff Shift Scheduler API listening on http://localhost:${PORT} (${process.env.NODE_ENV || 'development'})`);
});

module.exports = app;
