#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh
create_table() {
  if aws dynamodb describe-table --table-name "$1" >/dev/null 2>&1; then
    echo "  table $1 already exists, skipping"
  else
    aws dynamodb create-table --table-name "$1" \
      --attribute-definitions AttributeName=$2,AttributeType=S \
      --key-schema AttributeName=$2,KeyType=HASH \
      --billing-mode PAY_PER_REQUEST --query TableDescription.TableName --output text
  fi
}
echo "Staff & Availability service tables"
create_table SchedulerUsers userId
create_table SchedulerSessions token
create_table SchedulerJobRoles name
create_table SchedulerAvailability userId
echo "Shift Scheduling service tables"
create_table SchedulerShifts shiftId
create_table SchedulerAssignments assignmentId
echo "Shift Swap & Coverage service table"
create_table SchedulerSwapRequests swapId
