export AWS_PROFILE=floci AWS_PAGER="" MSYS_NO_PATHCONV=1
ACCOUNT=000000000000
REGION=us-east-1
API_NAME=shift-scheduler-http-api
WEB_BUCKET=shift-scheduler-web
SERVICES="staff-availability-service:lambda-staff.handler:staff-service-role:staff-service-policy.json
shift-scheduling-service:lambda-shifts.handler:shift-service-role:shift-service-policy.json
shift-swap-service:lambda-swaps.handler:swap-service-role:swap-service-policy.json"
