require('dotenv').config({ quiet: true });

module.exports = {
  serviceName: 'swap-service',
  port: Number(process.env.PORT) || 3003,
  jwtSecret: process.env.JWT_SECRET,
  awsRegion: process.env.AWS_REGION || 'us-east-1',
  dynamoEndpoint: process.env.DYNAMODB_ENDPOINT || undefined,
  swapTable: process.env.SWAP_TABLE || 'SwapRequests',
  useMocks: process.env.USE_MOCKS === 'true',
  holidayApiUrl: process.env.HOLIDAY_API_URL || 'https://date.nager.at/api/v3',
  holidayCountry: process.env.HOLIDAY_COUNTRY || 'EG',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  services: {
    staff: process.env.STAFF_SERVICE_URL,
    scheduling: process.env.SCHEDULING_SERVICE_URL,
    swap: process.env.SWAP_SERVICE_URL
  }
};
