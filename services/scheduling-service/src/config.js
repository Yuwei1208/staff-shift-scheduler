require('dotenv').config({ quiet: true });

module.exports = {
  serviceName: 'scheduling-service',
  port: Number(process.env.PORT) || 3002,
  jwtSecret: process.env.JWT_SECRET,
  awsRegion: process.env.AWS_REGION || 'us-east-1',
  dynamoEndpoint: process.env.DYNAMODB_ENDPOINT || undefined,
  corsOrigin: process.env.CORS_ORIGIN || '*',
  services: {
    staff: process.env.STAFF_SERVICE_URL,
    scheduling: process.env.SCHEDULING_SERVICE_URL,
    swap: process.env.SWAP_SERVICE_URL
  }
};
