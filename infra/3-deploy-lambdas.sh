#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh
set -a; source backend/.env; set +a

(cd backend && npm install && npm run zip) || exit 1

echo "$SERVICES" | while IFS=: read FUNCTION HANDLER ROLE POLICY; do
  ENV_VARS="Variables={NODE_ENV=production,SERVICE_NAME=$FUNCTION,CORS_ORIGINS=http://localhost:4566,TURNSTILE_SECRET_KEY=$TURNSTILE_SECRET_KEY}"

  if aws lambda get-function --function-name "$FUNCTION" >/dev/null 2>&1; then
    aws lambda update-function-code --function-name "$FUNCTION" --zip-file fileb://backend/lambda.zip >/dev/null
    aws lambda wait function-updated-v2 --function-name "$FUNCTION"
    aws lambda update-function-configuration --function-name "$FUNCTION" --environment "$ENV_VARS" >/dev/null
    aws lambda wait function-updated-v2 --function-name "$FUNCTION"
    echo "  $FUNCTION updated"
  else
    aws lambda create-function --function-name "$FUNCTION" \
      --runtime nodejs24.x --handler "$HANDLER" \
      --role arn:aws:iam::$ACCOUNT:role/$ROLE \
      --zip-file fileb://backend/lambda.zip --timeout 10 \
      --environment "$ENV_VARS" >/dev/null
    aws lambda wait function-active-v2 --function-name "$FUNCTION"
    echo "  $FUNCTION created"
  fi
done
