#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh
echo "$SERVICES" | while IFS=: read FUNCTION HANDLER ROLE POLICY; do
  if aws iam get-role --role-name "$ROLE" >/dev/null 2>&1; then
    echo "  role $ROLE already exists"
  else
    aws iam create-role --role-name "$ROLE" \
      --assume-role-policy-document file://infra/iam/trust-policy.json --query Role.Arn --output text
  fi
  aws iam put-role-policy --role-name "$ROLE" --policy-name "${ROLE}-policy" \
    --policy-document file://infra/iam/$POLICY
  echo "  policy ${ROLE}-policy attached to $ROLE"
done
