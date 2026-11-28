const config = require('../config');

if (config.useMocks) {
  module.exports = require('../mocks/clients');
} else {
  module.exports = {
    staff: require('./staff'),
    scheduling: require('./scheduling')
  };
}