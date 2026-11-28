#!/usr/bin/env bash
cd "$(dirname "$0")/.." && source infra/_lib.sh && source infra/vars.sh
sed -i "s#^const FLOCI_API = .*#const FLOCI_API = '$API_URL';#" frontend/js/config.js
aws s3 mb s3://$WEB_BUCKET 2>/dev/null || echo "  bucket $WEB_BUCKET already exists"
aws s3 cp frontend/index.html s3://$WEB_BUCKET/index.html --content-type text/html >/dev/null
aws s3 cp frontend/css s3://$WEB_BUCKET/css --recursive --content-type text/css >/dev/null
aws s3 cp frontend/js s3://$WEB_BUCKET/js --recursive --content-type text/javascript >/dev/null
aws s3 ls s3://$WEB_BUCKET --recursive
echo "Website: http://localhost:4566/$WEB_BUCKET/index.html"
