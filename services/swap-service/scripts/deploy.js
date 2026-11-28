const fs = require('node:fs');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { DescribeTableCommand } = require('@aws-sdk/client-dynamodb');
const { IAMClient, GetRoleCommand, CreateRoleCommand, PutRolePolicyCommand } = require('@aws-sdk/client-iam');
const {
  LambdaClient,
  GetFunctionCommand,
  CreateFunctionCommand,
  UpdateFunctionCodeCommand,
  UpdateFunctionConfigurationCommand,
  AddPermissionCommand,
  waitUntilFunctionActiveV2,
  waitUntilFunctionUpdatedV2
} = require('@aws-sdk/client-lambda');
const {
  APIGatewayClient,
  GetRestApisCommand,
  CreateRestApiCommand,
  GetResourcesCommand,
  CreateResourceCommand,
  PutMethodCommand,
  PutIntegrationCommand,
  CreateDeploymentCommand
} = require('@aws-sdk/client-api-gateway');
const { S3Client, CreateBucketCommand, PutObjectCommand } = require('@aws-sdk/client-s3');
const config = require('../src/config');
const dynamo = require('../src/db/dynamo');

const FUNCTION_NAME = 'swap-service';
const ROLE_NAME = 'swap-service-lambda-role';
const API_NAME = 'swap-service-api';
const STAGE = 'prod';
const BUCKET = 'staff-shift-scheduler-frontend';
const ACCOUNT_ID = '000000000000';
const SERVICE_FOLDER = path.join(__dirname, '..');
const FRONTEND_FOLDER = path.join(SERVICE_FOLDER, '..', '..', 'frontend');
const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.pdf': 'application/pdf'
};

const awsSettings = { region: config.awsRegion, endpoint: config.dynamoEndpoint };
const iam = new IAMClient(awsSettings);
const lambda = new LambdaClient(awsSettings);
const apiGateway = new APIGatewayClient(awsSettings);
const s3 = new S3Client({ ...awsSettings, forcePathStyle: true });

async function checkTable() {
  try {
    await dynamo.send(new DescribeTableCommand({ TableName: config.swapTable }));
  } catch {
    throw new Error(`Table ${config.swapTable} not found. Run npm run create-table first.`);
  }
  console.log(`1. DynamoDB: table ${config.swapTable} is ready`);
}

async function ensureRole() {
  const trustPolicy = {
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' }]
  };
  const accessPolicy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Action: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:Scan'],
        Resource: `arn:aws:dynamodb:${config.awsRegion}:${ACCOUNT_ID}:table/${config.swapTable}`
      },
      {
        Effect: 'Allow',
        Action: ['logs:CreateLogGroup', 'logs:CreateLogStream', 'logs:PutLogEvents'],
        Resource: '*'
      }
    ]
  };

  let role;
  try {
    ({ Role: role } = await iam.send(new GetRoleCommand({ RoleName: ROLE_NAME })));
  } catch {
    ({ Role: role } = await iam.send(new CreateRoleCommand({
      RoleName: ROLE_NAME,
      AssumeRolePolicyDocument: JSON.stringify(trustPolicy)
    })));
  }
  await iam.send(new PutRolePolicyCommand({
    RoleName: ROLE_NAME,
    PolicyName: 'swap-service-access',
    PolicyDocument: JSON.stringify(accessPolicy)
  }));
  console.log(`2. IAM: role ${ROLE_NAME} may use the table and write logs`);
  return role.Arn;
}

function buildZip() {
  const zip = new AdmZip();
  zip.addLocalFolder(path.join(SERVICE_FOLDER, 'src'), 'src');
  zip.addLocalFolder(path.join(SERVICE_FOLDER, 'node_modules'), 'node_modules');
  zip.addLocalFile(path.join(SERVICE_FOLDER, 'package.json'));
  return zip.toBuffer();
}

async function functionExists() {
  try {
    await lambda.send(new GetFunctionCommand({ FunctionName: FUNCTION_NAME }));
    return true;
  } catch (error) {
    if (error.name === 'ResourceNotFoundException') return false;
    throw error;
  }
}

async function deployFunction(roleArn) {
  const code = buildZip();
  const settings = {
    FunctionName: FUNCTION_NAME,
    Runtime: 'nodejs22.x',
    Handler: 'src/lambda.handler',
    Role: roleArn,
    Timeout: 30,
    MemorySize: 256,
    Environment: {
      Variables: {
       JWT_SECRET: config.jwtSecret,
        USE_MOCKS: String(config.useMocks),
        SWAP_TABLE: config.swapTable,
        HOLIDAY_API_URL: config.holidayApiUrl,
        HOLIDAY_COUNTRY: config.holidayCountry,
        CORS_ORIGIN: '*'
      }
    }
  };

  let functionArn;
  if (await functionExists()) {
    const updated = await lambda.send(new UpdateFunctionCodeCommand({ FunctionName: FUNCTION_NAME, ZipFile: code }));
    await waitUntilFunctionUpdatedV2({ client: lambda, maxWaitTime: 120 }, { FunctionName: FUNCTION_NAME });
    await lambda.send(new UpdateFunctionConfigurationCommand(settings));
    await waitUntilFunctionUpdatedV2({ client: lambda, maxWaitTime: 120 }, { FunctionName: FUNCTION_NAME });
    functionArn = updated.FunctionArn;
  } else {
    const created = await lambda.send(new CreateFunctionCommand({ ...settings, Code: { ZipFile: code } }));
    await waitUntilFunctionActiveV2({ client: lambda, maxWaitTime: 120 }, { FunctionName: FUNCTION_NAME });
    functionArn = created.FunctionArn;
  }

  const sizeMb = (code.length / 1024 / 1024).toFixed(1);
  console.log(`3. Lambda: function ${FUNCTION_NAME} deployed (${sizeMb} MB zip)`);
  return functionArn;
}

async function deployApi(functionArn) {
  const { items: apis = [] } = await apiGateway.send(new GetRestApisCommand({}));
  let api = apis.find((item) => item.name === API_NAME);
  if (!api) {
    api = await apiGateway.send(new CreateRestApiCommand({ name: API_NAME }));
  }

  const { items: resources } = await apiGateway.send(new GetResourcesCommand({ restApiId: api.id }));
  let proxy = resources.find((resource) => resource.pathPart === '{proxy+}');
  if (!proxy) {
    const root = resources.find((resource) => resource.path === '/');
    proxy = await apiGateway.send(new CreateResourceCommand({ restApiId: api.id, parentId: root.id, pathPart: '{proxy+}' }));
    await apiGateway.send(new PutMethodCommand({
      restApiId: api.id,
      resourceId: proxy.id,
      httpMethod: 'ANY',
      authorizationType: 'NONE'
    }));
  }

  await apiGateway.send(new PutIntegrationCommand({
    restApiId: api.id,
    resourceId: proxy.id,
    httpMethod: 'ANY',
    type: 'AWS_PROXY',
    integrationHttpMethod: 'POST',
    uri: `arn:aws:apigateway:${config.awsRegion}:lambda:path/2015-03-31/functions/${functionArn}/invocations`
  }));

  try {
    await lambda.send(new AddPermissionCommand({
      FunctionName: FUNCTION_NAME,
      StatementId: 'allow-api-gateway',
      Action: 'lambda:InvokeFunction',
      Principal: 'apigateway.amazonaws.com'
    }));
  } catch (error) {
    if (error.name !== 'ResourceConflictException') throw error;
  }

  await apiGateway.send(new CreateDeploymentCommand({ restApiId: api.id, stageName: STAGE }));
  const apiUrl = `${config.dynamoEndpoint}/restapis/${api.id}/${STAGE}/_user_request_`;
  console.log(`4. API Gateway: ${apiUrl}`);
  return apiUrl;
}

function frontendFiles() {
  return fs.readdirSync(FRONTEND_FOLDER, { recursive: true })
    .filter((file) => !path.basename(file).startsWith('.'))
    .filter((file) => fs.statSync(path.join(FRONTEND_FOLDER, file)).isFile());
}

async function deployFrontend(apiUrl) {
  try {
    await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
  } catch (error) {
    if (error.name !== 'BucketAlreadyOwnedByYou' && error.name !== 'BucketAlreadyExists') throw error;
  }

  const files = frontendFiles();
  for (const file of files) {
    const key = file.split(path.sep).join('/');
    let body = fs.readFileSync(path.join(FRONTEND_FOLDER, file));
    if (key === 'js/config.js') {
      body = body.toString().replace(/swap:\s*'[^']*'/, `swap: '${apiUrl}'`);
    }
    await s3.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ContentType: CONTENT_TYPES[path.extname(key)] || 'application/octet-stream'
    }));
  }
  console.log(`5. S3: ${files.length} frontend files uploaded`);
  console.log(`Open ${config.dynamoEndpoint}/${BUCKET}/index.html`);
}

async function deploy() {
  await checkTable();
  const roleArn = await ensureRole();
  const functionArn = await deployFunction(roleArn);
  const apiUrl = await deployApi(functionArn);
  await deployFrontend(apiUrl);
}

deploy().catch((error) => {
  console.error(`Deploy failed: ${error.name}: ${error.message}`);
  process.exit(1);
});