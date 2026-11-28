#!/usr/bin/env bash
cd "$(dirname "$0")/.."
curl -s http://localhost:4566/_floci/health >/dev/null || { echo "Floci is not running on :4566"; exit 1; }
[ -f backend/.env ] || { echo "backend/.env is missing: copy backend/.env.example to backend/.env"; exit 1; }
echo "== 1. DynamoDB tables";            bash infra/1-create-tables.sh   || exit 1
echo "== 2. IAM roles and policies";     bash infra/2-create-iam.sh      || exit 1
echo "== 3. Lambda functions";           bash infra/3-deploy-lambdas.sh  || exit 1
echo "== 4. API Gateway HTTP API";       bash infra/4-create-api.sh      || exit 1
echo "== 5. Seed manager, staff, roles"; (cd backend && npm run seed --silent) || exit 1
echo "== 6. Website on S3";              bash infra/5-deploy-frontend.sh || exit 1
