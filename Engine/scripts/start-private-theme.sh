#!/bin/bash

set -euo pipefail
. "$(cd "$(dirname "$0")" && pwd -P)/common-macos.sh"

record_start_error() {
  local code="$1"
  local line="$2"
  ensure_state_root
  printf '%s exit=%s line=%s\n' "$(/bin/date -u '+%Y-%m-%dT%H:%M:%SZ')" "$code" "$line" >> "$START_ERROR_LOG"
  printf '小小GPT美化工坊: 启动失败（位置 %s，代码 %s）。日志：%s\n' "$line" "$code" "$START_ERROR_LOG" >&2
}
trap 'code=$?; record_start_error "$code" "$LINENO"' ERR

PORT=9341
PORT_EXPLICIT="false"
RESTART_EXISTING="false"
PROMPT_RESTART="false"
FOREGROUND_INJECTOR="false"
while [ "$#" -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:-}"; PORT_EXPLICIT="true"; shift 2 ;;
    --restart-existing) RESTART_EXISTING="true"; shift ;;
    --prompt-restart) PROMPT_RESTART="true"; shift ;;
    --foreground-injector) FOREGROUND_INJECTOR="true"; shift ;;
    *) fail "Unknown start argument: $1" ;;
  esac
done
case "$PORT" in ''|*[!0-9]*) fail "Invalid port: $PORT" ;; esac
[ "$PORT" -ge 1024 ] && [ "$PORT" -le 65535 ] || fail "Port must be between 1024 and 65535."

discover_codex_app
require_macos_runtime
ensure_state_root

if [ "$PORT_EXPLICIT" = "false" ] && [ -f "$STATE_PATH" ]; then
  saved_port="$(state_field port)" || fail "Could not read the existing state port."
  [ -n "$saved_port" ] && PORT="$saved_port"
fi

DEBUG_READY="false"
if verified_cdp_endpoint "$PORT"; then DEBUG_READY="true"; fi

# A running verified loopback session can switch curated themes without repeating
# the slow full overlay compatibility matrix. Reuse the existing safe hot-reload
# path, then require a versioned main-page survival probe. Any miss falls through
# to the original full startup and verification path below.
if [ "$DEBUG_READY" = "true" ]; then
  HOT_PROBE_PATH="/tmp/dream-skin-hot-probe.$$.json"
  if hot_reapply_theme "$PORT" 12000 \
    && "$NODE" "$INJECTOR" --probe-installed --port "$PORT" --theme-dir "$THEME_DIR" --timeout-ms 6000 \
      >"$HOT_PROBE_PATH" 2>/dev/null \
    && /usr/bin/grep -q '"pass": true' "$HOT_PROBE_PATH" 2>/dev/null; then
    /bin/rm -f "$HOT_PROBE_PATH"
    printf '小小GPT美化工坊 主题已快速切换，端口 %s。\n' "$PORT"
    exit 0
  fi
  /bin/rm -f "$HOT_PROBE_PATH"
fi

if codex_is_running && [ "$DEBUG_READY" = "false" ]; then
  if [ "$PROMPT_RESTART" = "true" ] && [ "$RESTART_EXISTING" = "false" ]; then
    /usr/bin/osascript -e 'display dialog "Codex 需要重启一次才能启用小小GPT美化工坊。" buttons {"取消", "重启并应用"} default button "重启并应用" with title "小小GPT美化工坊"' >/dev/null \
      || fail "Theme launch was cancelled."
    RESTART_EXISTING="true"
  fi
  [ "$RESTART_EXISTING" = "true" ] || fail "Codex is already running without the verified skin CDP endpoint. Close it first or pass --restart-existing."
  stop_codex true
fi

if [ "$DEBUG_READY" = "false" ]; then
  PORT="$(select_available_port "$PORT")"
  printf 'Launching Codex with skin debug port %s…\n' "$PORT" >&2
  launch_codex_with_cdp "$PORT"
  # Some builds open the window slowly; also try activating the app once.
  /usr/bin/open -na "$CODEX_BUNDLE" --args --remote-debugging-address=127.0.0.1 --remote-debugging-port="$PORT" >/dev/null 2>&1 || true
  if ! wait_for_cdp "$PORT"; then
    # Last resort: if something already listens and answers HTTP, continue.
    if cdp_http_ready "$PORT"; then
      printf 'CDP HTTP is up on %s; continuing with soft verification.\n' "$PORT" >&2
    else
      fail "Codex did not expose a loopback CDP endpoint on port $PORT within 45 seconds. See $APP_LOG and $APP_ERROR_LOG"
    fi
  fi
fi

if [ -f "$STATE_PATH" ]; then
  stop_recorded_injector
  /bin/rm -f "$STATE_PATH"
fi

if [ "$FOREGROUND_INJECTOR" = "true" ]; then
  exec "$NODE" "$INJECTOR" --watch --port "$PORT" --theme-dir "$THEME_DIR"
fi

INJECTOR_PID="$(launch_injector_daemon "$PORT")"
/bin/sleep 0.8
/bin/kill -0 "$INJECTOR_PID" 2>/dev/null || fail "The injector exited during startup. See $INJECTOR_ERROR_LOG"
INJECTOR_STARTED_AT="$(process_started_at "$INJECTOR_PID")"
[ -n "$INJECTOR_STARTED_AT" ] || fail "Could not record the injector process start time."
CODEX_PID="$(codex_main_pids | /usr/bin/head -n 1)"
write_state "$PORT" "$INJECTOR_PID" "$INJECTOR_STARTED_AT" "$CODEX_PID"

# Soft verify: keep the injector even if secondary selectors differ by Codex version.
# Run expected non-zero probe results in an `if` condition so the global ERR trap
# does not turn a recoverable compatibility miss into a launcher failure.
if "$NODE" "$INJECTOR" --verify --port "$PORT" --theme-dir "$THEME_DIR" --timeout-ms 20000 >/tmp/dream-skin-verify.$$.json 2>/dev/null; then
  verify_code=0
else
  verify_code=$?
fi
if [ "$verify_code" -ne 0 ]; then
  # One more force inject before giving up
  "$NODE" "$INJECTOR" --once --port "$PORT" --theme-dir "$THEME_DIR" --timeout-ms 15000 >/dev/null 2>&1 || true
  if "$NODE" "$INJECTOR" --verify --port "$PORT" --theme-dir "$THEME_DIR" --timeout-ms 12000 >/tmp/dream-skin-verify.$$.json 2>/dev/null; then
    verify_code=0
  else
    verify_code=$?
  fi
fi
if [ "$verify_code" -ne 0 ]; then
  # Detailed compatibility checks may break on a changed optional selector.
  # Keep a correctly versioned live theme and its watch injector instead of
  # making the user's appearance suddenly revert to the official skin.
  if "$NODE" "$INJECTOR" --probe-installed --port "$PORT" --theme-dir "$THEME_DIR" --timeout-ms 6000 \
    >/tmp/dream-skin-probe.$$.json 2>/dev/null; then
    probe_code=0
  else
    probe_code=$?
  fi
  if [ "$probe_code" -eq 0 ] && /usr/bin/grep -q '"pass": true' /tmp/dream-skin-probe.$$.json 2>/dev/null; then
    printf '小小GPT美化工坊已启用（兼容验证），端口 %s。\n' "$PORT"
    /bin/rm -f /tmp/dream-skin-verify.$$.json /tmp/dream-skin-probe.$$.json
    exit 0
  fi
  /bin/launchctl remove "$INJECTOR_JOB_LABEL" >/dev/null 2>&1 || /bin/kill -TERM "$INJECTOR_PID" 2>/dev/null || true
  /bin/rm -f "$STATE_PATH" /tmp/dream-skin-verify.$$.json /tmp/dream-skin-probe.$$.json
  fail "Injection verification failed. The injector was stopped; see $INJECTOR_ERROR_LOG"
fi
/bin/rm -f /tmp/dream-skin-verify.$$.json

printf '小小GPT美化工坊已启用，端口 %s。\n' "$PORT"
