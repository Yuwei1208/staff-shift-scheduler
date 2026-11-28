export AWS_PROFILE=floci AWS_PAGER="" MSYS_NO_PATHCONV=1
API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='shift-scheduler-http-api'].ApiId | [0]" --output text)
if [ "$API_ID" = "None" ] || [ -z "$API_ID" ]; then
  echo "No API named shift-scheduler-http-api found. Run: bash infra/deploy-all.sh"
else
  API_URL=http://$API_ID.execute-api.localhost.floci.io:4566
  echo "API_ID=$API_ID"
  echo "API_URL=$API_URL"
fi
