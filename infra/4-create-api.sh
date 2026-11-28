#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh

API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='$API_NAME'].ApiId | [0]" --output text)
if [ "$API_ID" = "None" ] || [ -z "$API_ID" ]; then
  API_ID=$(aws apigatewayv2 create-api --name $API_NAME --protocol-type HTTP --query ApiId --output text)
  echo "  API $API_NAME created: $API_ID"
else
  echo "  API $API_NAME already exists: $API_ID (routes will be checked)"
fi

STAFF_ROUTES="GET /api/health|POST /api/auth/login|POST /api/auth/logout|GET /api/auth/me|GET /api/job-roles|POST /api/job-roles|PATCH /api/job-roles/{name}|DELETE /api/job-roles/{name}|GET /api/employees|POST /api/employees|PUT /api/employees/{id}|DELETE /api/employees/{id}|GET /api/colleagues|OPTIONS /api/colleagues|GET /api/availability|GET /api/availability/me|PUT /api/availability/me|GET /api/availability/coverage|OPTIONS /api/auth/login|OPTIONS /api/auth/logout|OPTIONS /api/auth/me|OPTIONS /api/job-roles|OPTIONS /api/job-roles/{name}|OPTIONS /api/employees|OPTIONS /api/employees/{id}|OPTIONS /api/availability|OPTIONS /api/availability/me|OPTIONS /api/availability/coverage"
SHIFT_ROUTES="GET /api/shifts|GET /api/shifts/mine|POST /api/shifts|PUT /api/shifts/{id}|PATCH /api/shifts/{id}/cancel|POST /api/shifts/{id}/assignments|DELETE /api/shifts/{id}/assignments/{assignmentId}|OPTIONS /api/shifts|OPTIONS /api/shifts/mine|OPTIONS /api/shifts/{id}|OPTIONS /api/shifts/{id}/cancel|OPTIONS /api/shifts/{id}/assignments|OPTIONS /api/shifts/{id}/assignments/{assignmentId}"
SWAP_ROUTES="GET /api/swaps|POST /api/swaps|GET /api/swaps/options|PATCH /api/swaps/{id}/cancel|PATCH /api/swaps/{id}/respond|PATCH /api/swaps/{id}/decision|GET /api/coverage/uncovered|OPTIONS /api/swaps|OPTIONS /api/swaps/options|OPTIONS /api/swaps/{id}/cancel|OPTIONS /api/swaps/{id}/respond|OPTIONS /api/swaps/{id}/decision|OPTIONS /api/coverage/uncovered"

EXISTING=$(aws apigatewayv2 get-routes --api-id $API_ID --query "Items[].RouteKey" --output text)

connect() {
  FUNCTION=$1
  INTEGRATION_ID=$(aws apigatewayv2 get-integrations --api-id $API_ID \
    --query "Items[?contains(IntegrationUri, ':function:$FUNCTION')].IntegrationId | [0]" --output text)
  if [ "$INTEGRATION_ID" = "None" ] || [ -z "$INTEGRATION_ID" ]; then
    INTEGRATION_ID=$(aws apigatewayv2 create-integration --api-id $API_ID \
      --integration-type AWS_PROXY --payload-format-version 2.0 \
      --integration-uri arn:aws:lambda:$REGION:$ACCOUNT:function:$FUNCTION \
      --query IntegrationId --output text)
  fi
  echo "  $FUNCTION -> integration $INTEGRATION_ID"
  echo "$2" | tr '|' '\n' | while read -r ROUTE; do
    if echo "$EXISTING" | tr '\t' '\n' | grep -qxF "$ROUTE"; then continue; fi
    aws apigatewayv2 create-route --api-id $API_ID --route-key "$ROUTE" \
      --target integrations/$INTEGRATION_ID --query RouteKey --output text | sed 's/^/    route /'
  done
  aws lambda add-permission --function-name $FUNCTION --statement-id apigw-invoke \
    --action lambda:InvokeFunction --principal apigateway.amazonaws.com \
    --source-arn "arn:aws:execute-api:$REGION:$ACCOUNT:$API_ID/*" >/dev/null 2>&1 \
    && echo "    permission apigw-invoke added" || echo "    permission apigw-invoke already exists"
}

connect staff-availability-service "$STAFF_ROUTES"
connect shift-scheduling-service "$SHIFT_ROUTES"
connect shift-swap-service "$SWAP_ROUTES"

if ! aws apigatewayv2 get-stages --api-id $API_ID --query "Items[].StageName" --output text | grep -q default; then
  aws apigatewayv2 create-stage --api-id $API_ID --stage-name '$default' --auto-deploy >/dev/null
fi
echo "  stage \$default published"
echo "API_URL=http://$API_ID.execute-api.localhost.floci.io:4566"
