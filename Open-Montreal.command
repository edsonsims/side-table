#!/bin/zsh
# Finder starts .command files in the user's home directory.
emulate -L zsh
unsetopt BG_NICE
cd -- "${0:A:h}" || exit 1
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
export BIND_HOST=127.0.0.1
ports=(4177 4175 4174 4173 5173 5174 5175 8080)
standalone="$PWD/public/montreal.html"
server_pid=""
check_only=false
require_cloud=false
[[ "${1-}" == "--realtime" ]] && require_cloud=true
[[ "${1-}" == "--check" ]] && check_only=true

function show_montreal {
  print -r -- "Side Table · $1"
  if ! $check_only; then
    /usr/bin/open "$1" || print -u2 -r -- "Open $1 in your browser."
  fi
}

function montreal_available {
  # The previous app can answer a probe while the new process is still
  # starting up, before Node reports EADDRINUSE. Check who owns the socket.
  if [[ -n "$server_pid" ]]; then
    /usr/sbin/lsof -nP -a -p "$server_pid" -iTCP:"$port" -sTCP:LISTEN -t >/dev/null 2>&1 || return 1
  fi
  # Do not open an unrelated service that happens to use this port.
  local page
  page="$(curl --noproxy '*' --fail --silent --max-time 2 "$base/montreal")" || return 1
  [[ "$page" == *"<title>Side Table · Montréal</title>"* ]] || return 1
  local config
  config="$(curl --noproxy '*' --fail --silent --max-time 2 "$base/api/mtl/config")" || return 1
  [[ "$config" == *'"routes":'* ]] || return 1
  [[ "$config" == *'"catalogVersion":2'* ]] || return 1
  # One server can support both Realtime and on-device speech.
  if [[ "$config" == *'"voice":true'* && ( "$config" == *'"realtimeTest":true'* || "$config" == *'"voiceState":"online"'* || "$config" == *'"voiceState":"external"'* ) ]]; then
    if [[ "$config" == *'"conciergeProtocol":3'* ]]; then
      return 0
    fi
    # Do not reuse a relay without the navigation and greeting protocol on a live launch.
    if ! $require_cloud && [[ -z "$legacy_base" ]]; then
      legacy_base="$base"
    fi
    return 1
  fi
  if $require_cloud; then
    # A newly started agent may still be connecting. Let the readiness loop wait.
    [[ -z "$server_pid" ]] || waiting_for_voice=true
    return 1
  fi
  [[ -n "$server_pid" ]] && return 0
  # Keep looking for a running Realtime server before opening a fallback.
  if [[ "$config" == *'"deviceSpeech":true'* ]]; then
    [[ -n "$device_base" ]] || device_base="$base"
  elif [[ -z "$preview_base" && ! -s .journey-local/montreal.env && ! -s .journey-local/whisper-ct2/model.bin ]]; then
    preview_base="$base"
  fi
  return 1
}

function stop_our_server {
  if [[ -n "$server_pid" ]]; then
    kill "$server_pid" 2>/dev/null
    wait "$server_pid" 2>/dev/null
    server_pid=""
  fi
}

function standalone_preview {
  if $require_cloud; then
    print -u2 -r -- "No Realtime server is available. Check the launcher output and the voice setup in MONTREAL.md."
    exit 1
  fi
  if [[ -s "$standalone" ]]; then
    print -r -- "Using the standalone preview. Live services require the local server."
    show_montreal "$standalone"
    exit 0
  fi
  print -u2 -r -- "No preview is built. See MONTREAL.md for setup."
  exit 1
}

legacy_base=""
device_base=""
preview_base=""
for port in "${ports[@]}"; do
  base="http://$BIND_HOST:$port"
  if montreal_available; then
    show_montreal "$base/montreal?area=centre&view=3d"
    exit 0
  fi
done
fallback_base="${legacy_base:-${device_base:-$preview_base}}"
if [[ -n "$fallback_base" ]]; then
  show_montreal "$fallback_base/montreal?area=centre&view=3d"
  exit 0
fi
if ! command -v npm >/dev/null || ! command -v node >/dev/null; then
  print -u2 -r -- "Node.js and npm are unavailable."
  standalone_preview
fi

function montreal_build_current {
  local source
  [[ -s "$standalone" && -s dist/server.js && -s dist/montreal/realtime.js && -s public/montreal-catalog.json ]] || return 1
  for source in src/**/*.(ts|tsx|json)(N) montreal/**/*.(ts|tsx|css|json)(N) scripts/build-montreal.mjs scripts/export-montreal.cjs package.json package-lock.json tsconfig*.json public/montreal-updates.json; do
    [[ "$source" -nt "$standalone" || "$source" -nt dist/server.js ]] && return 1
  done
  return 0
}

if ! montreal_build_current; then
  print -r -- "Preparing Side Table…"
  npm run build || standalone_preview
fi
trap 'stop_our_server; exit 0' INT TERM HUP
for port in "${ports[@]}"; do
  base="http://$BIND_HOST:$port"
  /usr/sbin/lsof -nP -iTCP@"$BIND_HOST":"$port" -sTCP:LISTEN -t >/dev/null 2>&1 && continue
  waiting_for_voice=false
  PORT=$port node --import ./scripts/montreal-env.mjs dist/server.js &
  server_pid=$!
  for attempt in {1..60}; do
    kill -0 "$server_pid" 2>/dev/null || break
    if montreal_available; then
      show_montreal "$base/montreal?area=centre&view=3d"
      if $check_only; then
        stop_our_server
        exit 0
      fi
      print -r -- "Keep this window open. Press Control-C to stop Side Table."
      wait "$server_pid"
      exit $?
    fi
    sleep 0.2
  done
  stop_our_server
  if $waiting_for_voice; then
    print -u2 -r -- "Side Table started without Realtime. Check the dedicated voice configuration in MONTREAL.md."
    exit 1
  fi
done
standalone_preview
