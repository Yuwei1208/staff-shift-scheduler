const { CreateTableCommand, DescribeTableCommand } = require('@aws-sdk/client-dynamodb');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');

async function createTable() {
  try {
    await dynamo.send(new CreateTableCommand({
      TableName: config.swapTable,
      AttributeDefinitions: [{ AttributeName: 'swapId', AttributeType: 'S' }],
      KeySchema: [{ AttributeName: 'swapId', KeyType: 'HASH' }],
      BillingMode: 'PAY_PER_REQUEST'
    }));
    console.log(`Created table ${config.swapTable}`);
  } catch (error) {
    if (error.name !== 'ResourceInUseException') throw error;
    console.log(`Table ${config.swapTable} already exists`);
  }

  const { Table } = await dynamo.send(new DescribeTableCommand({ TableName: config.swapTable }));
  console.log(`Status: ${Table.TableStatus}`);
}

createTable().catch((error) => {
  console.error(`Could not create table: ${error.message}`);
  process.exit(1);
});