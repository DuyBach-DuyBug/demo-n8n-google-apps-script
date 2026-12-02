#!/usr/bin/env bash
# Sends test requests to the n8n webhook and prints the responses.
#
# Usage:
#   ./test/test-requests.sh                        # uses the n8n Test URL on localhost
#   WEBHOOK_URL=http://localhost:5678/webhook/cong-viec-moi ./test/test-requests.sh   # Production URL
#
# For the Test URL, click "Test workflow" in n8n before EACH request
# (the test webhook only listens for one call at a time).

WEBHOOK_URL="${WEBHOOK_URL:-http://localhost:5678/webhook-test/cong-viec-moi}"

send() {
  local title="$1" payload="$2"
  echo "=== $title ==="
  curl -s -w "\nHTTP %{http_code}\n\n" -X POST "$WEBHOOK_URL" \
    -H "Content-Type: application/json" \
    -d "$payload"
}

send "1. Valid request (expect HTTP 200, status=saved)" \
  '{"ten":"  Hoa ","email":"HOA@Example.com","congViec":"Điểm danh lớp học"}'

send "2. Missing email (expect HTTP 400)" \
  '{"ten":"Nam","congViec":"Cập nhật hồ sơ"}'

send "3. Invalid email (expect HTTP 400)" \
  '{"ten":"Lan","email":"lan-at-example","congViec":"Nộp báo cáo"}'

send "4. Empty task (expect HTTP 400)" \
  '{"ten":"Minh","email":"minh@example.com","congViec":"   "}'

send "5. Formula injection attempt (expect HTTP 200, saved as plain text)" \
  '{"ten":"=HYPERLINK(\"http://evil\")","email":"test@example.com","congViec":"Kiểm tra bảo mật"}'
