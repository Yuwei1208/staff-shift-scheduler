#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh && source infra/vars.sh >/dev/null
{
echo "# Floci resources for the Staff Shift Scheduler  ($(date -u +%Y-%m-%dT%H:%M:%SZ))"
echo; echo "## Account (Floci)"; aws sts get-caller-identity --query Account --output text
echo; echo "## DynamoDB tables"; aws dynamodb list-tables --output text
echo; echo "## Item counts"; for T in SchedulerUsers SchedulerJobRoles SchedulerAvailability SchedulerShifts SchedulerAssignments SchedulerSwapRequests; do printf "%-24s %s\n" $T "$(aws dynamodb scan --table-name $T --select COUNT --query Count --output text)"; done
echo; echo "## Lambda functions"; aws lambda list-functions --query "Functions[].[FunctionName,Runtime,Handler,Role]" --output table
echo; echo "## Lambda environment variable NAMES (values hidden)"; echo "$SERVICES" | while IFS=: read F H R P; do echo "$F: $(aws lambda get-function-configuration --function-name $F --query 'keys(Environment.Variables)' --output text)"; done
echo; echo "## IAM roles and their policy statements"; echo "$SERVICES" | while IFS=: read F H R P; do echo "$R:"; aws iam get-role-policy --role-name $R --policy-name $R-policy --query "PolicyDocument.Statement[].[Sid,join(',',Action)]" --output text | sed 's/^/   /'; done
echo; echo "## API Gateway"; aws apigatewayv2 get-apis --query "Items[].[Name,ApiId,ProtocolType]" --output table
echo "API_URL=$API_URL"
echo; echo "## Integrations"; aws apigatewayv2 get-integrations --api-id $API_ID --query "Items[].[IntegrationId,IntegrationType,IntegrationUri]" --output text
echo; echo "## Routes ($(aws apigatewayv2 get-routes --api-id $API_ID --query 'length(Items)' --output text))"; aws apigatewayv2 get-routes --api-id $API_ID --query "Items[].RouteKey" --output text | tr '\t' '\n' | sort
echo; echo "## Stages"; aws apigatewayv2 get-stages --api-id $API_ID --query "Items[].StageName" --output text
echo; echo "## S3 website bucket"; aws s3 ls s3://$WEB_BUCKET --recursive
echo; echo "## CloudWatch log groups"; aws logs describe-log-groups --log-group-name-prefix /aws/lambda --query "logGroups[].[logGroupName,retentionInDays]" --output text
echo; echo "## API Gateway stops unknown routes (Lambda never runs)"; echo "DELETE $API_URL/api/shifts -> $(curl -s -X DELETE $API_URL/api/shifts)"
} > evidence/floci-resources.txt 2>&1
{ echo "$SERVICES" | while IFS=: read F H R P; do echo "===== /aws/lambda/$F (first 12 lines of the last 30 minutes)"; aws logs tail /aws/lambda/$F --since 30m --format short | head -12; done; } > evidence/cloudwatch-logs.txt 2>&1
echo "Saved evidence/floci-resources.txt and evidence/cloudwatch-logs.txt"

set -a; source backend/.env; set +a
login() { curl -s -X POST $API_URL/api/auth/login -H "Content-Type: application/json" -H "X-Turnstile-Token: XXXX.DUMMY.TOKEN.XXXX" -d "{\"email\":\"$1\",\"password\":\"$2\"}" | node -pe "JSON.parse(require('fs').readFileSync(0)).token"; }
M=$(login manager@shiftscheduler.com "$SEED_MANAGER_PASSWORD"); O=$(login omar@shiftscheduler.com "$SEED_STAFF_PASSWORD")
WEEK=${1:-2026-12-07}
req() { echo; echo ">>> $1 $2${3:+   body: $3}"; if [ -n "$3" ]; then curl -s -w "\n<<< HTTP %{http_code}\n" -X $1 "$API_URL$2" -H "Authorization: Bearer $4" -H "Content-Type: application/json" -d "$3"; else curl -s -w "\n<<< HTTP %{http_code}\n" -X $1 "$API_URL$2" -H "Authorization: Bearer $4"; fi; }
{
echo "API_URL=$API_URL"
echo; echo ">>> POST /api/auth/login   header X-Turnstile-Token, body {email, password}"
curl -s -w "\n<<< HTTP %{http_code}\n" -X POST $API_URL/api/auth/login -H "Content-Type: application/json" -H "X-Turnstile-Token: XXXX.DUMMY.TOKEN.XXXX" -d "{\"email\":\"manager@shiftscheduler.com\",\"password\":\"$SEED_MANAGER_PASSWORD\"}" | sed -E 's/"token":"[0-9a-f]+"/"token":"<hidden>"/'
echo; echo ">>> POST /api/auth/login   (no X-Turnstile-Token header)"
curl -s -w "\n<<< HTTP %{http_code}\n" -X POST $API_URL/api/auth/login -H "Content-Type: application/json" -d '{"email":"manager@shiftscheduler.com","password":"x"}'
req GET "/api/employees?search=sara" "" $M
req GET /api/employees "" $O
req POST /api/employees '{"name":"X","email":"bad","password":"123","role":"boss","jobRoles":[]}' $M
req PUT /api/availability/me '{"slots":[{"day":"Mon","start":"09:00","end":"13:00"},{"day":"Mon","start":"12:00","end":"16:00"}]}' $O
req GET "/api/availability/coverage?from=21&to=22" "" $M
req GET "/api/shifts?weekStart=$WEEK" "" $M
req GET "/api/swaps?status=Approved" "" $M
req GET "/api/coverage/uncovered?weekStart=$WEEK" "" $M
echo; echo ">>> DELETE /api/shifts   (no such route in API Gateway)"; curl -s -w "\n<<< HTTP %{http_code}\n" -X DELETE $API_URL/api/shifts
} > evidence/api-samples.txt
{ for T in SchedulerUsers SchedulerJobRoles SchedulerAvailability SchedulerShifts SchedulerAssignments SchedulerSwapRequests; do
    echo "===== aws dynamodb scan --table-name $T (first 2 items, DynamoDB JSON)"
    aws dynamodb scan --table-name $T --max-items 2 --output json | node -e "const d=JSON.parse(require('fs').readFileSync(0));for(const i of d.Items){if(i.passwordHash){i.passwordHash={S:'<scrypt hash hidden>'};i.salt={S:'<hidden>'}}};console.log(JSON.stringify(d.Items))"
  done; } > evidence/dynamodb-items.txt
echo "Saved evidence/api-samples.txt and evidence/dynamodb-items.txt"
