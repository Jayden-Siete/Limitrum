#!/usr/bin/env bash
# Disposable stack. Build the gateway image before calling this script.
set -euo pipefail
umask 077
root="$(mktemp -d "$PWD/../limitrum-edge-XXXXXXXX")"
export LIMITRUM_STORE_DIR="$root/clients"
export LIMITRUM_TLS_DIR="$root/tls"
export LIMITRUM_MICROSOFT_ACTIONS=tool:quote
export LIMITRUM_BIND_IP=127.0.0.1
export LIMITRUM_TLS_PORT="${LIMITRUM_TLS_PORT:-19443}"
compose() {
  docker compose -f docker-compose.tenants.yml -p "limitrum-check-$$" "$@"
}
finish() {
  compose down --volumes --timeout 3 >/dev/null
  rm -rf "$root"
}
trap finish EXIT
node scripts/tenant-init.mjs "$LIMITRUM_STORE_DIR" alpha beta
mv "$LIMITRUM_STORE_DIR"/*.key "$root/"
mkdir "$LIMITRUM_TLS_DIR"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=localhost \
  -addext 'subjectAltName=IP:127.0.0.1,DNS:localhost' \
  -keyout "$LIMITRUM_TLS_DIR/privkey.pem" -out "$LIMITRUM_TLS_DIR/fullchain.pem" 2>/dev/null
compose up -d --wait --wait-timeout 60
base="https://127.0.0.1:$LIMITRUM_TLS_PORT"
request() {
  local name="$1" amount="$2" status="$3" decision="$4"
  local -a headers=()
  if [[ "$name" != none ]]; then
    printf 'Authorization: Bearer %s\n' "$(cat "$root/$name.key")" > "$root/header"
    headers=(-H "@$root/header")
  fi
  local code
  code="$(curl -sS --max-time 8 --cacert "$LIMITRUM_TLS_DIR/fullchain.pem" \
    "${headers[@]}" -H "Content-Type: application/json" -o "$root/result" -w '%{http_code}' \
    -d "{\"agentId\":\"agent_local\",\"action\":\"tool:quote\",\"target\":\"api.stripe.com/v1/prices\",\"amount\":$amount}" \
    "$base/v1/verify-intent")"
  echo "$name $amount HTTP $code"
  [[ "$code" == "$status" ]]
  if [[ "$status" == 200 ]]; then
    node -e 'const data=JSON.parse(require("node:fs").readFileSync(process.argv[1])); if (data.decision !== process.argv[2] || !data.auditChainHash) throw Error("Unexpected verdict")' "$root/result" "$decision"
  fi
}
request none 1 401 denied
request alpha 30 200 allowed
request beta 30 200 allowed
compose stop -t 3 gateway-a
request alpha 30 200 blocked
request beta 5 200 allowed
compose up -d --wait --wait-timeout 45 gateway-a
compose stop -t 3 gateway-b
request beta 20 200 blocked
echo "Verified TLS, authentication, tenant budgets and failover across both gateway containers."
