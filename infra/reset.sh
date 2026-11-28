#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh
for API in $(aws apigatewayv2 get-apis --query "Items[?Name=='$API_NAME'].ApiId" --output text); do aws apigatewayv2 delete-api --api-id $API; done
echo "$SERVICES" | while IFS=: read FUNCTION HANDLER ROLE POLICY; do
  aws lambda delete-function --function-name $FUNCTION >/dev/null 2>&1
  aws iam delete-role-policy --role-name $ROLE --policy-name ${ROLE}-policy 2>/dev/null
  aws iam delete-role --role-name $ROLE 2>/dev/null
  aws logs delete-log-group --log-group-name /aws/lambda/$FUNCTION 2>/dev/null
done
for T in SchedulerUsers SchedulerSessions SchedulerJobRoles SchedulerAvailability SchedulerShifts SchedulerAssignments SchedulerSwapRequests; do
  aws dynamodb delete-table --table-name $T >/dev/null 2>&1
done
aws s3 rb s3://$WEB_BUCKET --force >/dev/null 2>&1
echo "Everything deleted. Run bash infra/deploy-all.sh to build it again."
