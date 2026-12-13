#!/usr/bin/env bash

set -u
set -o pipefail

BASE_URL="${API_BASE_URL:-http://localhost:5000}"
BASE_URL="${BASE_URL%/}"
API="${BASE_URL}/api/v1"
PASSED=0
FAILED=0
RESPONSE_FILE=""
HTTP_STATUS=""
CURL_EXIT=0
REQUEST_BODY=""

finish() {
  local exit_code=$?
  if [[ -n "$RESPONSE_FILE" ]]; then
    rm -f "$RESPONSE_FILE"
  fi
  printf '\nResults: %d passed, %d failed\n' "$PASSED" "$FAILED"
  if (( exit_code != 0 || FAILED != 0 )); then
    exit 1
  fi
}
trap finish EXIT

pass() {
  PASSED=$((PASSED + 1))
  printf '[PASS] %s\n' "$1"
}

fail() {
  FAILED=$((FAILED + 1))
  printf '[FAIL] %s\n' "$1"
}

assert_status() {
  local label="$1"
  local expected="$2"
  if (( CURL_EXIT == 0 )) && [[ "$HTTP_STATUS" == "$expected" ]]; then
    pass "$label"
    return 0
  fi
  fail "$label (expected HTTP $expected, got ${HTTP_STATUS:-no response})"
  return 1
}

assert_json() {
  local label="$1"
  local expression="$2"
  shift 2
  if jq -e "$@" "$expression" "$RESPONSE_FILE" >/dev/null 2>&1; then
    pass "$label"
    return 0
  fi
  fail "$label"
  return 1
}

request() {
  local method="$1"
  local path="$2"
  local token="${3:-}"
  REQUEST_BODY="${4:-}"
  local -a curl_args

  curl_args=(--silent --show-error --connect-timeout 5 --max-time 30 \
    --output "$RESPONSE_FILE" --write-out '%{http_code}' \
    --request "$method" "$API$path" \
    --header 'Accept: application/json')
  if [[ -n "$token" ]]; then
    curl_args+=(--header "Authorization: Bearer $token")
  fi
  if [[ -n "$REQUEST_BODY" ]]; then
    curl_args+=(--header 'Content-Type: application/json' --data "$REQUEST_BODY")
  fi

  HTTP_STATUS="$(curl "${curl_args[@]}" 2>/dev/null)"
  CURL_EXIT=$?
  if (( CURL_EXIT != 0 )); then
    HTTP_STATUS="000"
  fi
}

require_status() {
  assert_status "$1" "$2" || exit 1
}

require_json() {
  local label="$1"
  shift
  local -a jq_args=()
  while (( $# > 0 )); do
    case "$1" in
      --arg|--argjson)
        jq_args+=("$1" "$2" "$3")
        shift 3
        ;;
      *)
        assert_json "$label" "$1" "${jq_args[@]}" || exit 1
        return
        ;;
    esac
  done
  fail "$label (missing jq expression)"
  exit 1
}

if ! command -v jq >/dev/null 2>&1; then
  printf '[FAIL] jq is required but was not found in PATH\n' >&2
  exit 1
fi
pass 'jq is installed'
if ! command -v curl >/dev/null 2>&1; then
  printf '[FAIL] cURL is required but was not found in PATH\n' >&2
  exit 1
fi
pass 'cURL is installed'
if ! command -v date >/dev/null 2>&1; then
  printf '[FAIL] date is required but was not found in PATH\n' >&2
  exit 1
fi
pass 'date is installed'

RESPONSE_FILE="$(mktemp)" || {
  printf '[FAIL] Could not create a temporary response file\n' >&2
  exit 1
}

request GET /events
require_status 'Backend reachable (public event list)' 200
require_json 'Backend returns a successful JSON response' '.success == true and (.data | type == "array")'

RUN_ID="$(date -u +%Y%m%dT%H%M%SZ)-$$-${RANDOM}"
TEST_PASSWORD="EventHive-${RUN_ID}-Pass!"
ORGANIZER_EMAIL="organizer-${RUN_ID}@example.test"
OTHER_ORGANIZER_EMAIL="other-organizer-${RUN_ID}@example.test"
ATTENDEE_ONE_EMAIL="attendee-one-${RUN_ID}@example.test"
ATTENDEE_TWO_EMAIL="attendee-two-${RUN_ID}@example.test"
EVENT_TITLE="EventHive-Smoke-${RUN_ID}"
EVENT_DATE="$(date -u -d '+30 days' +%Y-%m-%dT%H:%M:%SZ)"

signup() {
  local label="$1"
  local name="$2"
  local email="$3"
  local role="$4"
  local body
  body="$(jq -cn --arg name "$name" --arg email "$email" --arg password "$TEST_PASSWORD" --arg role "$role" \
    '{name:$name,email:$email,password:$password,role:$role}')"
  request POST /auth/signup '' "$body"
  local diagnostic identity_result
  diagnostic="$(jq -c --arg submitted_email "$email" --arg submitted_role "$role" \
    '{submitted_email:$submitted_email,submitted_role:$submitted_role,returned_success:(if has("success") then .success else null end),returned_data_id:(if (.data | type) == "object" then (.data.id // null) else null end),returned_data_email:(if (.data | type) == "object" then (.data.email // null) else null end),returned_data_role:(if (.data | type) == "object" then (.data.role // null) else null end)}' \
    "$RESPONSE_FILE" 2>/dev/null)" || diagnostic="$(jq -cn --arg submitted_email "$email" --arg submitted_role "$role" \
      '{submitted_email:$submitted_email,submitted_role:$submitted_role,returned_success:null,returned_data_id:null,returned_data_email:null,returned_data_role:null}')"
  printf '[DIAGNOSTIC] signup identity: %s\n' "$diagnostic"
  identity_result="$(jq -r --arg email "$email" --arg role "$role" '
    def has_identity_fields:
      has("success") and .success != null and
      (.data | type == "object" and has("id") and .id != null and has("email") and .email != null and has("role") and .role != null);
    if (has_identity_fields | not) then "missing response fields"
    elif .data.email != $email then "email mismatch"
    elif .data.role != $role then "role mismatch"
    elif .success != true then "success flag mismatch"
    else "identity matched"
    end
  ' "$RESPONSE_FILE" 2>/dev/null)" || identity_result="missing response fields"
  require_status "$label" 201
  require_json "$name signup returns expected identity ($identity_result)" --arg email "$email" --arg role "$role" '.success == true and .data.email == $email and .data.role == $role'
  require_json "$name signup returns a numeric ID" '.success == true and (.data.id | type == "number")'
  require_json "$name signup has no password field" '.success == true and (.data | has("password") | not)'
  require_json "$name signup does not echo the password" --arg password "$TEST_PASSWORD" '([.. | strings] | index($password) == null)'
}

login() {
  local label="$1"
  local email="$2"
  local body
  body="$(jq -cn --arg email "$email" --arg password "$TEST_PASSWORD" '{email:$email,password:$password}')"
  request POST /auth/login '' "$body"
  require_status "$label" 200
  require_json "$label returns identity without password" --arg email "$email" '.success == true and (.data.token | type == "string" and length > 0) and .data.user.email == $email and (.data.user.id | type == "number") and (.data.user | has("password") | not)'
  require_json "$label does not echo the password" --arg password "$TEST_PASSWORD" '([.. | strings] | index($password) == null)'
  LOGIN_TOKEN="$(jq -er '.data.token' "$RESPONSE_FILE" 2>/dev/null)" || {
    fail "$label response does not contain a token"
    exit 1
  }
}

signup 'Organizer signup' 'Smoke Test Organizer' "$ORGANIZER_EMAIL" organizer
signup 'Second organizer signup' 'Smoke Test Other Organizer' "$OTHER_ORGANIZER_EMAIL" organizer
signup 'First attendee signup' 'Smoke Test Attendee One' "$ATTENDEE_ONE_EMAIL" attendee
signup 'Second attendee signup' 'Smoke Test Attendee Two' "$ATTENDEE_TWO_EMAIL" attendee

login 'Organizer login' "$ORGANIZER_EMAIL"
ORGANIZER_TOKEN="$LOGIN_TOKEN"
login 'Second organizer login' "$OTHER_ORGANIZER_EMAIL"
OTHER_ORGANIZER_TOKEN="$LOGIN_TOKEN"
login 'First attendee login' "$ATTENDEE_ONE_EMAIL"
ATTENDEE_ONE_TOKEN="$LOGIN_TOKEN"
login 'Second attendee login' "$ATTENDEE_TWO_EMAIL"
ATTENDEE_TWO_TOKEN="$LOGIN_TOKEN"

body="$(jq -cn --arg email "$ATTENDEE_ONE_EMAIL" --arg password 'definitely-wrong' '{email:$email,password:$password}')"
request POST /auth/login '' "$body"
require_status 'Invalid credentials rejected' 401
require_json 'Invalid credentials use the API error format' '.success == false and (.message | type == "string") and (has("errors") | not)'
request POST /auth/login '' '{}'
require_status 'Login rejects missing required fields' 400
require_json 'Login missing-fields validation uses field-level errors' '.success == false and .message == "Validation Error" and (.errors | type == "array") and any(.errors[]; .field == "email") and any(.errors[]; .field == "password")'
request POST /auth/signup '' '{"email":"missing-name@example.test","password":"unused"}'
require_status 'Signup validation rejects missing required fields' 400
require_json 'Signup validation uses field-level errors' '.success == false and .message == "Validation Error" and (.errors | type == "array") and any(.errors[]; .field == "name")'
request POST /auth/signup '' '{"name":"Invalid Role","email":"invalid-role@example.test","password":"unused","role":"admin"}'
require_status 'Signup validation rejects unsupported roles' 400
require_json 'Signup role validation uses field-level errors' '.success == false and .message == "Validation Error" and any(.errors[]; .field == "role")'
request POST /auth/login '' '{invalid'
require_status 'Malformed JSON returns validation error' 400
require_json 'Malformed JSON uses field-level errors' '.success == false and .message == "Validation Error" and any(.errors[]; .field == "body")'

request GET /bookings
require_status 'Protected request rejects missing authentication' 401
request GET /bookings 'invalid.invalid.invalid'
require_status 'Protected request rejects invalid JWT' 401

request POST /events "$ORGANIZER_TOKEN" '{"title":"","description":"","category":"","date":"invalid","location":"","total_seats":0,"price":-1}'
require_status 'Event creation rejects invalid fields' 400
require_json 'Event creation validation uses field-level errors' '.success == false and .message == "Validation Error" and (.errors | type == "array") and any(.errors[]; .field == "title") and any(.errors[]; .field == "total_seats") and any(.errors[]; .field == "price")'

event_body="$(jq -cn --arg title "$EVENT_TITLE" --arg date "$EVENT_DATE" \
  '{title:$title,description:"Automated API integration smoke test",category:"Testing",date:$date,location:"EventHive Test Venue",total_seats:8,price:19.5}')"
request POST /events "$ORGANIZER_TOKEN" "$event_body"
require_status 'Organizer event creation' 201
require_json 'New event starts with all seats available' '.success == true and .data.total_seats == 8 and .data.available_seats == 8'
require_json 'Created event IDs are JSON numbers' '.success == true and (.data.id | type == "number") and (.data.organizer_id | type == "number")'
EVENT_ID="$(jq -er '.data.id | tostring' "$RESPONSE_FILE" 2>/dev/null)" || {
  fail 'Event creation response contains an ID'
  exit 1
}
MISSING_EVENT_ID=$((EVENT_ID + 1))
request GET "/events/$MISSING_EVENT_ID"
while [[ "$HTTP_STATUS" == "200" ]]; do
  MISSING_EVENT_ID=$((MISSING_EVENT_ID + 1))
  request GET "/events/$MISSING_EVENT_ID"
done
require_status 'Generated nonexistent event ID returns 404' 404

request GET /events
require_status 'List events' 200
require_json 'Event appears in event list with numeric IDs' --arg event_id "$EVENT_ID" '.success == true and any(.data[]; (.id | tostring) == $event_id and (.id | type == "number") and (.organizer_id | type == "number"))'

request GET "/events?search=$EVENT_TITLE"
require_status 'Search events' 200
require_json 'Search finds the created event' --arg title "$EVENT_TITLE" '.success == true and any(.data[]; .title == $title)'

request GET "/events/$EVENT_ID"
require_status 'Retrieve event by ID' 200
require_json 'Event and nested organizer IDs are JSON numbers' --arg email "$ORGANIZER_EMAIL" '.success == true and (.data.id | type == "number") and (.data.organizer_id | type == "number") and .data.organizer.email == $email and (.data.organizer.id | type == "number") and (.data.organizer | has("name"))'

request GET /events/not-a-number
require_status 'Invalid event ID rejected' 400
require_json 'Invalid event ID uses field-level errors' '.success == false and .message == "Validation Error" and (.errors | type == "array") and any(.errors[]; .field == "id")'

update_body="$(jq -cn --arg title "${EVENT_TITLE}-Updated" '{title:$title,description:"Updated smoke-test event",price:25}')"
request PATCH "/events/$EVENT_ID" "$ORGANIZER_TOKEN" "$update_body"
require_status 'Organizer updates owned event' 200
require_json 'Updated event details are persisted' --arg title "${EVENT_TITLE}-Updated" '.success == true and .data.title == $title and .data.price == "25.00"'
EVENT_TITLE="${EVENT_TITLE}-Updated"

request PATCH "/events/$EVENT_ID" "$OTHER_ORGANIZER_TOKEN" '{"title":"Unauthorized edit"}'
require_status 'Other organizer cannot update event' 403
request DELETE "/events/$EVENT_ID" "$OTHER_ORGANIZER_TOKEN"
require_status 'Other organizer cannot delete event' 403
request PATCH "/events/$EVENT_ID" "$ATTENDEE_ONE_TOKEN" '{"title":"Attendee edit"}'
require_status 'Attendee cannot update existing event' 403
request DELETE "/events/$EVENT_ID" "$ATTENDEE_ONE_TOKEN"
require_status 'Attendee cannot delete existing event' 403
request PATCH "/events/$MISSING_EVENT_ID" "$ATTENDEE_ONE_TOKEN" '{"title":"Missing attendee edit"}'
require_status 'Attendee cannot update nonexistent event' 404
request DELETE "/events/$MISSING_EVENT_ID" "$ATTENDEE_ONE_TOKEN"
require_status 'Attendee cannot delete nonexistent event' 404
request PATCH "/events/$MISSING_EVENT_ID" "$ORGANIZER_TOKEN" '{"title":"Missing organizer edit"}'
require_status 'Organizer cannot update nonexistent event' 404
request DELETE "/events/$MISSING_EVENT_ID" "$ORGANIZER_TOKEN"
require_status 'Organizer cannot delete nonexistent event' 404
request PATCH "/events/$EVENT_ID" "$ORGANIZER_TOKEN" '{}'
require_status 'Event update rejects an empty body' 400
require_json 'Event update validation uses field-level errors' '.success == false and .message == "Validation Error" and any(.errors[]; .field == "body")'
request PATCH "/events/$EVENT_ID" "$ORGANIZER_TOKEN" '{"price":-1}'
require_status 'Event update rejects invalid price' 400
require_json 'Event price validation uses field-level errors' '.success == false and .message == "Validation Error" and any(.errors[]; .field == "price")'

booking_body="$(jq -cn --arg event_id "$EVENT_ID" '{event_id:($event_id|tonumber),tickets_booked:2}')"
request POST /bookings "$ATTENDEE_ONE_TOKEN" "$booking_body"
require_status 'Attendee books multiple tickets' 201
require_json 'Booking is confirmed with calculated total' '.success == true and .data.status == "confirmed" and .data.tickets_booked == 2 and .data.total_price == "50.00"'
require_json 'Booking IDs are JSON numbers' '.success == true and (.data.id | type == "number") and (.data.event_id | type == "number") and (.data.attendee_id | type == "number")'
BOOKING_ONE_ID="$(jq -er '.data.id | tostring' "$RESPONSE_FILE" 2>/dev/null)" || exit 1

booking_two_body="$(jq -cn --arg event_id "$EVENT_ID" '{event_id:($event_id|tonumber),tickets_booked:1}')"
request POST /bookings "$ATTENDEE_TWO_TOKEN" "$booking_two_body"
require_status 'Second attendee books a ticket' 201
require_json 'Second booking total is calculated' '.success == true and .data.status == "confirmed" and .data.total_price == "25.00"'
BOOKING_TWO_ID="$(jq -er '.data.id | tostring' "$RESPONSE_FILE" 2>/dev/null)" || exit 1

request GET "/events/$EVENT_ID"
require_status 'Retrieve event after bookings' 200
require_json 'Available seats decrease after bookings' '.data.available_seats == 5'

request GET /bookings "$ATTENDEE_ONE_TOKEN"
require_status 'Retrieve attendee booking history' 200
require_json 'History contains numeric booking and nested event IDs' --arg booking_id "$BOOKING_ONE_ID" '.success == true and (.data | length == 1) and ((.data[0].id | tostring) == $booking_id) and (.data[0].id | type == "number") and (.data[0].event.id | type == "number")'
request GET /bookings "$ATTENDEE_TWO_TOKEN"
require_status 'Retrieve second attendee booking history' 200
require_json 'Other attendee cannot see first attendee booking' --arg booking_id "$BOOKING_ONE_ID" '.success == true and all(.data[]; (.id | tostring) != $booking_id)'

request POST /bookings "$ORGANIZER_TOKEN" "$booking_two_body"
require_status 'Organizer cannot book own event' 403
insufficient_body="$(jq -cn --arg event_id "$EVENT_ID" '{event_id:($event_id|tonumber),tickets_booked:6}')"
request POST /bookings "$ATTENDEE_ONE_TOKEN" "$insufficient_body"
require_status 'Booking rejects insufficient available seats' 400
require_json 'Insufficient seats is a business-rule error without validation details' '.success == false and (has("errors") | not)'
missing_event_body="$(jq -cn --arg event_id "$MISSING_EVENT_ID" '{event_id:$event_id,tickets_booked:1}')"
request POST /bookings "$ATTENDEE_ONE_TOKEN" "$missing_event_body"
require_status 'Booking rejects nonexistent event' 404
invalid_quantity_body="$(jq -cn --arg event_id "$EVENT_ID" '{event_id:($event_id|tonumber),tickets_booked:0}')"
request POST /bookings "$ATTENDEE_ONE_TOKEN" "$invalid_quantity_body"
require_status 'Booking rejects invalid ticket quantity' 400
require_json 'Ticket quantity validation uses field-level errors' '.success == false and .message == "Validation Error" and any(.errors[]; .field == "tickets_booked")'
request POST /bookings "$ATTENDEE_ONE_TOKEN" "$(jq -cn --arg event_id "$EVENT_ID" '{event_id:($event_id|tonumber)}')"
require_status 'Booking rejects missing ticket quantity' 400
require_json 'Missing ticket quantity uses field-level errors' '.success == false and .message == "Validation Error" and any(.errors[]; .field == "tickets_booked")'
request POST /bookings "$ATTENDEE_ONE_TOKEN" '{"event_id":0,"tickets_booked":1}'
require_status 'Booking rejects invalid event ID' 400
require_json 'Invalid booking event_id uses field-level errors' '.success == false and .message == "Validation Error" and (.errors | type == "array") and any(.errors[]; .field == "event_id")'
request PATCH /bookings/not-a-number/cancel "$ATTENDEE_ONE_TOKEN"
require_status 'Cancellation rejects invalid booking ID' 400
require_json 'Invalid booking cancellation ID uses field-level errors' '.success == false and .message == "Validation Error" and (.errors | type == "array") and any(.errors[]; .field == "id")'

request PATCH "/events/$EVENT_ID" "$ORGANIZER_TOKEN" '{"total_seats":2}'
require_status 'Event cannot shrink below confirmed tickets sold' 400
request DELETE "/events/$EVENT_ID" "$ORGANIZER_TOKEN"
require_status 'Event with confirmed bookings cannot be deleted' 400

request PATCH "/bookings/$BOOKING_ONE_ID/cancel" "$ATTENDEE_TWO_TOKEN"
require_status 'Another attendee cannot cancel booking' 403
request PATCH "/bookings/$BOOKING_ONE_ID/cancel" "$ATTENDEE_ONE_TOKEN"
require_status 'Attendee cancels own booking' 200
require_json 'Cancelled booking status is updated' '.success == true and .data.status == "cancelled"'
require_json 'Cancelled booking IDs are JSON numbers' '.success == true and (.data.id | type == "number") and (.data.event_id | type == "number") and (.data.attendee_id | type == "number")'
request GET "/events/$EVENT_ID"
require_status 'Retrieve event after cancellation' 200
require_json 'Cancellation restores available seats' '.data.available_seats == 7'
request PATCH "/bookings/$BOOKING_ONE_ID/cancel" "$ATTENDEE_ONE_TOKEN"
require_status 'Repeated cancellation returns conflict' 409
request PATCH "/bookings/$BOOKING_TWO_ID/cancel" "$ATTENDEE_TWO_TOKEN"
require_status 'Second attendee cancels own booking' 200
require_json 'Second booking cancellation changes status' '.success == true and .data.status == "cancelled"'
request GET "/events/$EVENT_ID"
require_status 'Retrieve event after all cancellations' 200
require_json 'All cancellations restore total seat count' '.data.available_seats == 8'

request DELETE "/events/$EVENT_ID" "$ORGANIZER_TOKEN"
require_status 'Organizer deletes event after confirmed bookings are cancelled' 200
require_json 'Successful deletion returns null data' '.success == true and .data == null'
request GET "/events/$EVENT_ID"
require_status 'Deleted event returns 404' 404
request DELETE "/events/$MISSING_EVENT_ID" "$ORGANIZER_TOKEN"
require_status 'Deleting nonexistent event returns 404' 404

if (( FAILED != 0 )); then
  exit 1
fi